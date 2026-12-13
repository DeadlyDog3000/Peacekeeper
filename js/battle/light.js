// PEACEKEEPER — the village's light, baked as it loads (the Cinematic setting).
//
// What a real day does that a game's plain lights don't: a room under a roof is dim though the sun is high; the eaves,
// the alleys between the houses and the foot of a wall are darker than the open street, because less of the sky reaches
// them; and the walls in shade are not grey but warm, lit back by the sunlit ground in front of them.
//
// So, before the curtain lifts, a volume of light probes is worked out over the whole village (one every half metre
// across, every 0.6 m up from the ground, to 11 m): for each, how much of the sky it sees and from which side (48 looks
// out from it, each one a depth picture of the village from that way), and how much sunlit ground it sees below and
// round it (16 looks down, each ground point found asked of the sun's own picture whether the sun is on it). Both kept as
// a level and a direction (first-order spherical harmonics), so a wall facing a neighbour's wall gets less sky than the
// one facing the field. All of it on the graphics card, in about a second.
//
// Then every lit thing in the battle (houses, ground, men, machines) reads its point of the volume as it is drawn: the
// sky's light and the reflections cut down where the sky is hidden, the ground's warm bounce added where it shines.
import * as THREE from "three";
import { addHook } from "../rk/core.js";

const CELL = 0.5, DY = 0.6, LAYERS = 20, Y0 = -0.6, TILE = 2048;
const L_VIS = 7, L_GND = 8;
export const GI = {
  on: false,
  u: {
    giA: { value: null }, giB: { value: null }, giH: { value: null },
    giOrg: { value: new THREE.Vector2() }, giSize: { value: new THREE.Vector2(1, 1) },
    giY: { value: new THREE.Vector2(Y0, DY * LAYERS) }, giK: { value: 0 },
    giBounce: { value: new THREE.Color() }, giFloor: { value: 0.16 }, giDbg: { value: 0 },
  },
};

const VERT = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// (directions spread evenly over the sphere, or the lower half of it)
function fib(n, lowOnly) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const y = lowOnly ? -0.04 - (i + 0.5) / n * 0.96 : 1 - 2 * (i + 0.5) / n, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.399963;
    out.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r).normalize());
  }
  return out;
}

// an orthographic look at the box along -d (from +d's side), fitted to it
function orthoFor(d, box) {
  const c = box.getCenter(new THREE.Vector3()), cam = new THREE.OrthographicCamera();
  cam.position.copy(c).addScaledVector(d, 900);
  cam.up.set(Math.abs(d.y) > 0.95 ? 1 : 0, Math.abs(d.y) > 0.95 ? 0 : 1, 0);
  cam.lookAt(c); cam.updateMatrixWorld();
  const inv = cam.matrixWorldInverse, lo = new THREE.Vector3(1e9, 1e9, 1e9), hi = new THREE.Vector3(-1e9, -1e9, -1e9), v = new THREE.Vector3();
  for (let i = 0; i < 8; i++) { v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(inv); lo.min(v); hi.max(v); }
  cam.left = lo.x - 2; cam.right = hi.x + 2; cam.bottom = lo.y - 2; cam.top = hi.y + 2;
  // (far enough back to take in whatever stands out beyond the box toward the eye: hills, the far houses)
  cam.near = Math.max(1, -hi.z - 400); cam.far = -lo.z + 60;
  cam.layers.set(L_VIS);
  cam.updateProjectionMatrix();
  return cam;
}

const bakeM = new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3,
  uniforms: {
    tD: { value: null }, tSun: { value: null }, tH: { value: null }, n: { value: 0 }, mode: { value: 0 },
    VP: { value: [0, 1, 2, 3].map(() => new THREE.Matrix4()) }, IVP: { value: [0, 1, 2, 3].map(() => new THREE.Matrix4()) },
    dir: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) }, tile: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) },
    bias: { value: [0, 0, 0, 0] }, sunVP: { value: new THREE.Matrix4() }, sunBias: { value: 0 },
    org: { value: new THREE.Vector2() }, cell: { value: CELL }, y: { value: 0 }, w0: { value: 0 }, w1: { value: 0 },
  },
  vertexShader: `out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: `precision highp float;
    in vec2 vUv; out vec4 outC;
    uniform sampler2D tD, tSun, tH; uniform int n, mode; uniform mat4 VP[4], IVP[4], sunVP; uniform vec3 dir[4]; uniform vec4 tile[4];
    uniform float bias[4]; uniform float sunBias, cell, y, w0, w1; uniform vec2 org;
    void main() {
      vec2 xz = org + (gl_FragCoord.xy) * cell;
      vec3 p = vec3(xz.x, texture(tH, vUv).r + y, xz.y);
      vec4 acc = vec4(0.0);
      for (int i = 0; i < 4; i++) {
        if (i >= n) break;
        vec4 c = VP[i] * vec4(p, 1.0); vec3 nd = c.xyz / c.w * 0.5 + 0.5;
        if (any(lessThan(nd, vec3(0.0))) || any(greaterThan(nd, vec3(1.0)))) { if (mode == 0) acc += vec4(w0, dir[i] * w1); continue; }
        float s = texture(tD, tile[i].xy + nd.xy * tile[i].zw).r;
        if (mode == 0) {
          // the sky: open that way unless something stands beyond the point
          float v = s < nd.z - bias[i] ? 0.0 : 1.0;
          acc += vec4(v * w0, dir[i] * v * w1);
        } else {
          // the ground that way: where it is, and whether the sun is on it (a hit far off counts for less)
          if (s >= 0.99999 || s > nd.z - bias[i]) continue;
          vec4 q = IVP[i] * vec4(nd.xy * 2.0 - 1.0, s * 2.0 - 1.0, 1.0); q /= q.w;
          vec4 sc = sunVP * q; vec3 sn = sc.xyz / sc.w * 0.5 + 0.5;
          float lit = 0.0;
          if (all(greaterThan(sn, vec3(0.0))) && all(lessThan(sn, vec3(1.0)))) lit = texture(tSun, sn.xy).r < sn.z - sunBias ? 0.0 : 1.0;
          lit *= exp(-distance(q.xyz, p) / 28.0);
          acc += vec4(lit * w0, dir[i] * lit * w1);
        }
      }
      outC = acc;
    }`,
  depthTest: false, depthWrite: false,
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
});

// visibility: 48 looks; bounce: 16
export function bakeLight(scene, renderer, { height, sun, vis, ground, box, bounce = [0.36, 0.31, 0.22] }) {
  const t0 = performance.now();
  const W = Math.ceil((box.max.x - box.min.x) / CELL), H = Math.ceil((box.max.z - box.min.z) / CELL);
  // the ground's height under each column of probes
  const hd = new Float32Array(W * H);
  let ylo = 1e9, yhi = -1e9;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const h = height(box.min.x + (i + 0.5) * CELL, box.min.z + (j + 0.5) * CELL); hd[j * W + i] = h; ylo = Math.min(ylo, h); yhi = Math.max(yhi, h); }
  const tH = new THREE.DataTexture(hd, W, H, THREE.RedFormat, THREE.FloatType); tH.minFilter = tH.magFilter = THREE.LinearFilter; tH.needsUpdate = true;
  const B3 = new THREE.Box3(new THREE.Vector3(box.min.x, ylo + Y0 - 1, box.min.z), new THREE.Vector3(box.max.x, yhi + Y0 + DY * LAYERS + 10, box.max.z));

  for (const o of vis) o.layers.enable(L_VIS);
  for (const o of ground) o.layers.enable(L_GND);
  const atlas = new THREE.WebGLRenderTarget(TILE * 2, TILE * 2, { depthTexture: new THREE.DepthTexture(TILE * 2, TILE * 2, THREE.UnsignedIntType) });
  atlas.depthTexture.minFilter = atlas.depthTexture.magFilter = THREE.NearestFilter;
  const sunRT = new THREE.WebGLRenderTarget(4096, 4096, { depthTexture: new THREE.DepthTexture(4096, 4096, THREE.UnsignedIntType) });
  sunRT.depthTexture.minFilter = sunRT.depthTexture.magFilter = THREE.NearestFilter;
  const mk = () => { const t = new THREE.WebGL3DRenderTarget(W, H, LAYERS, { type: THREE.HalfFloatType, depthBuffer: false });
    t.texture.minFilter = t.texture.magFilter = THREE.LinearFilter; t.texture.wrapS = t.texture.wrapT = t.texture.wrapR = THREE.ClampToEdgeWrapping; return t; };
  const A = mk(), Bt = mk();

  const keep = { bg: scene.background, ov: scene.overrideMaterial, fog: scene.fog, rt: renderer.getRenderTarget(), auto: renderer.autoClear, sh: renderer.shadowMap.autoUpdate };
  const depthM = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  scene.background = null; scene.overrideMaterial = depthM; scene.fog = null; renderer.shadowMap.autoUpdate = false;
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bakeM); quad.frustumCulled = false;
  const qs = new THREE.Scene(); qs.add(quad); const qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const U = bakeM.uniforms; U.tH.value = tH; U.org.value.set(box.min.x, box.min.z);

  for (const t of [A, Bt]) for (let l = 0; l < LAYERS; l++) { renderer.setRenderTarget(t, l); renderer.setClearColor(0x000000, 0); renderer.clear(true, false, false); }

  // the sun's own picture of the village and the ground
  const sd = sun.position.clone().sub(sun.target.position).normalize(), sunCam = orthoFor(sd, B3); sunCam.layers.set(L_GND); sunCam.layers.enable(L_VIS);
  renderer.setRenderTarget(sunRT); renderer.clear(); renderer.render(scene, sunCam);
  U.tSun.value = sunRT.depthTexture; U.sunVP.value.multiplyMatrices(sunCam.projectionMatrix, sunCam.matrixWorldInverse); U.sunBias.value = 0.25 / (sunCam.far - sunCam.near);

  const run = (dirs, mode) => {
    const N = dirs.length;
    for (let b = 0; b < N; b += 4) {
      renderer.setRenderTarget(atlas); renderer.autoClear = false; renderer.clear();
      const k = Math.min(4, N - b);
      for (let i = 0; i < k; i++) {
        const d = dirs[b + i], cam = orthoFor(d, B3);
        if (mode === 1) { cam.layers.set(L_GND); cam.layers.enable(L_VIS); }
        const tx = (i & 1) * TILE, ty = (i >> 1) * TILE;
        atlas.viewport.set(tx, ty, TILE, TILE); atlas.scissor.set(tx, ty, TILE, TILE); atlas.scissorTest = true;
        renderer.setRenderTarget(atlas); renderer.render(scene, cam);
        U.VP.value[i].multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); U.IVP.value[i].copy(U.VP.value[i]).invert();
        U.dir.value[i].copy(d); U.tile.value[i].set(tx / (TILE * 2), ty / (TILE * 2), 0.5, 0.5);
        U.bias.value[i] = 0.3 / (cam.far - cam.near);
      }
      atlas.viewport.set(0, 0, TILE * 2, TILE * 2); atlas.scissor.set(0, 0, TILE * 2, TILE * 2); atlas.scissorTest = false;
      U.tD.value = atlas.depthTexture; U.n.value = k; U.mode.value = mode;
      // (a level and a direction: the sphere's average, and three times its average direction; for the ground's, the
      //  upper half counted in as nothing, so the same reading serves both)
      U.w0.value = mode === 0 ? 1 / N : 0.5 / N; U.w1.value = mode === 0 ? 3 / N : 1.5 / N;
      const T = mode === 0 ? A : Bt;
      for (let l = 0; l < LAYERS; l++) { U.y.value = Y0 + (l + 0.5) * DY; renderer.setRenderTarget(T, l); renderer.render(qs, qc); }
    }
  };
  try {
    run(fib(48, false), 0);
    run(fib(16, true), 1);
  } finally {
    scene.background = keep.bg; scene.overrideMaterial = keep.ov; scene.fog = keep.fog; renderer.autoClear = keep.auto; renderer.shadowMap.autoUpdate = keep.sh; renderer.shadowMap.needsUpdate = true;
    renderer.setRenderTarget(keep.rt);
    atlas.dispose(); sunRT.dispose(); depthM.dispose();
    for (const o of vis) o.layers.disable(L_VIS);
    for (const o of ground) o.layers.disable(L_GND);
  }
  const u = GI.u;
  u.giA.value = A.texture; u.giB.value = Bt.texture; u.giH.value = tH;
  u.giOrg.value.set(box.min.x, box.min.z); u.giSize.value.set(W * CELL, H * CELL);
  // the ground's light thrown back: its colour, by the sun's strength on it
  u.giBounce.value.setRGB(...bounce).multiply(sun.color).multiplyScalar(sun.intensity * Math.max(0.2, sd.y));
  B0.copy(u.giBounce.value); u.giBounce.value.multiplyScalar(BK);
  u.giK.value = 1; GI.on = true;
  GI.ms = Math.round(performance.now() - t0); GI.dims = [W, H, LAYERS];
  return GI;
}

// every lit material: read the volume
const PARS = `
uniform highp sampler3D giA, giB; uniform sampler2D giH; uniform vec2 giOrg, giSize, giY; uniform float giK, giFloor, giDbg; uniform vec3 giBounce;
varying vec3 vGIp; float giSeen = -1.0;`;
const READ = `
#include <lights_fragment_maps>
if (giK > 0.0) {
  vec3 giN = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
  vec3 giP = vGIp + giN * 0.3;
  vec2 giUV = (giP.xz - giOrg) / giSize;
  vec2 giE = smoothstep(vec2(0.0), vec2(0.04), giUV) * (1.0 - smoothstep(vec2(0.96), vec2(1.0), giUV));
  float giIn = giE.x * giE.y;
  float giW = (giP.y - texture2D(giH, giUV).r - giY.x) / giY.y;
  giIn *= 1.0 - smoothstep(0.9, 1.0, giW);
  if (giIn > 0.0) {
    vec3 giT = vec3(giUV, clamp(giW, 0.0, 1.0));
    vec4 gA = texture(giA, giT), gB = texture(giB, giT);
    float giV = clamp(gA.r + 0.6667 * dot(gA.gba, giN), 0.0, 1.0);
    float giS = mix(1.0, mix(giFloor, 1.0, giV), giIn * giK);
    irradiance *= giS;
    #if defined( STANDARD )
    iblIrradiance *= giS; radiance *= mix(1.0, giS, 0.8);
    #endif
    irradiance += giBounce * max(0.0, gB.r + 0.6667 * dot(gB.gba, giN)) * giIn * giK;
    // (for looking at the bake itself: 1 the sky seen, 2 the ground's bounce)
    giSeen = giDbg < 1.5 ? giV : max(0.0, gB.r + 0.6667 * dot(gB.gba, giN));
  }
}`;
export function lightMaterial(m) {
  if (!m || !(m.isMeshStandardMaterial || m.isMeshPhysicalMaterial || m.isMeshLambertMaterial)) return m;
  return addHook(m, sh => {
    if (!sh.fragmentShader.includes("#include <lights_fragment_maps>")) return;
    Object.assign(sh.uniforms, GI.u);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vGIp;")
      .replace("#include <project_vertex>", `#include <project_vertex>
        { vec4 gw = vec4(transformed, 1.0);
          #ifdef USE_BATCHING
          gw = batchingMatrix * gw;
          #endif
          #ifdef USE_INSTANCING
          gw = instanceMatrix * gw;
          #endif
          vGIp = (modelMatrix * gw).xyz; }`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>" + PARS).replace("#include <lights_fragment_maps>", READ)
      .replace("#include <dithering_fragment>", "#include <dithering_fragment>\n if (giDbg > 0.5) gl_FragColor = vec4(giSeen < 0.0 ? vec3(1.0, 0.0, 1.0) : vec3(giSeen), 1.0);");
  }, "gi");
}
const seen = new WeakSet();
export function lightScene(root) {
  if (!GI.on) return 0;
  let n = 0;
  root.traverse(o => { if (!o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m && !seen.has(m)) { seen.add(m); lightMaterial(m); n++; } });
  return n;
}
// (the sun's bounced light as the sun goes down: daylight.js)
const B0 = new THREE.Color(); let BK = 1;
export function giBounceScale(k) { BK = k; if (GI.on) GI.u.giBounce.value.copy(B0).multiplyScalar(k); }
