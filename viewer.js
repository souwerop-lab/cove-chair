// 3D-вид кресла Cove: модель Tripo (assets/model/chair.glb, одна сетка и одна текстура).
// Ткань, ножки и ширина меняются в шейдере: ткань = цвет × рельеф исходной текстуры, ножки = всё ниже y 0.21.
// Грузится только по нажатию «3D» (three.js не мешает первому экрану).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { getFabric, getLegs, getSize } from './data.js';

const KIND = {            // как ведёт себя ткань: контраст рельефа, шероховатость, сила нормали
  boucle: { con: .5, rough: .96, nrm: 1 },
  linen: { con: .8, rough: .92, nrm: .8 },
  wool: { con: .85, rough: .93, nrm: .85 },
  velvet: { con: .3, rough: .7, nrm: .25, sheen: .95, grain: .22, gs: 160, mot: .05, rmot: .1 },   // grain/gs: мелкий рельеф (ворс, поры кожи), mot: пятнистость цвета, rmot: пятнистость блеска
  leather: { con: .22, rough: .46, nrm: .2, sheen: .1, grain: .5, gs: 110, mot: .08, rmot: .16 },
};
const LEG = {             // ножки: цвет (null = исходная текстура), металл, шероховатость
  oak: { c: null, m: 0, r: .62 }, walnut: { c: '#5C3B27', m: 0, r: .55 },
  steel: { c: '#3A3A40', m: .75, r: .34 }, brass: { c: '#DDB36A', m: .8, r: .28 },
};

export async function createViewer(host, cfg, { reduced = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = .8;
  host.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
  scene.environmentIntensity = .62;
  const key = new THREE.DirectionalLight('#fff4e6', 1.0); key.position.set(-2.4, 3.4, 2.6); scene.add(key);
  const camera = new THREE.PerspectiveCamera(26, 1, .1, 30);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableZoom = false; controls.enablePan = false; controls.enableDamping = true; controls.dampingFactor = .09; controls.rotateSpeed = .8;
  controls.target.set(0, .43, 0);
  controls.minPolarAngle = controls.maxPolarAngle = 1.34;
  controls.minAzimuthAngle = -1.05; controls.maxAzimuthAngle = 1.05;   // сзади у модели Tripo шов, спину не показываем
  renderer.domElement.style.touchAction = 'pan-y';   // вертикальный свайп листает страницу

  // v3 (по умолчанию): заглушка GLB с текстурами (ПК 4K / телефон 2K) + геометрия отдельным сжатым файлом, ?model=v2 — прежняя модель
  const v2 = new URLSearchParams(location.search).get('model') === 'v2';
  const small = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 700 || (navigator.deviceMemory || 8) <= 4;
  const base = new URL('./assets/model/', import.meta.url).href;
  const gltfP = new GLTFLoader().loadAsync(base + (v2 ? 'chair.glb' : small ? 'chair-v3-m.glb' : 'chair-v3-pc.glb'));
  const geoP = v2 ? null : loadGeometry(base + 'chair-v3-geo.bin.gz');
  const gltf = await gltfP;
  const mesh = gltf.scene.getObjectByProperty('isMesh', true), mat = mesh.material;
  if (geoP) { mesh.geometry.dispose(); mesh.geometry = await geoP; }
  mat.map.anisotropy = small ? 2 : 4;
  const U = { uFab: { value: new THREE.Color() }, uLeg: { value: new THREE.Color() }, uLegMix: { value: 0 }, uCon: { value: 1 }, uRough: { value: .95 }, uLegR: { value: .6 }, uLegM: { value: 0 }, uSheen: { value: 0 }, uSX: { value: 1 }, uSZ: { value: 1 }, uGrain: { value: 0 }, uGS: { value: 300 }, uMot: { value: 0 }, uRMot: { value: 0 } };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vLeg; uniform float uSX; uniform float uSZ;')
      .replace('#include <begin_vertex>', `vec3 transformed = vec3(position);
        float lm = 1.0 - smoothstep(0.205, 0.215, position.y); vLeg = lm;
        vec3 bp = vec3(position.x * uSX, position.y, position.z * uSZ);
        vec3 lp = vec3(position.x + sign(position.x) * 0.24 * (uSX - 1.0), position.y, position.z + (position.z > 0.07 ? 0.309 : -0.173) * (uSZ - 1.0));
        transformed = mix(bp, lp, lm);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying float vLeg; uniform vec3 uFab; uniform vec3 uLeg; uniform float uLegMix, uCon, uRough, uLegR, uLegM, uSheen, uGrain, uGS, uMot, uRMot;
        float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
        float grainH(vec2 uv){ return (1.0 - abs(2.0 * vn(uv * uGS) - 1.0)) * 0.65 + vn(uv * uGS * 2.7) * 0.35; }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float lum = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));
        float loc = max(dot(textureLod(map, vMapUv, 5.0).rgb, vec3(.2126, .7152, .0722)), .05);
        float rel = pow(max(lum / loc, 0.0), uCon);
        float mot = (vn(vMapUv * 9.0) - 0.5) + 0.5 * (vn(vMapUv * 31.0) - 0.5);
        float gr = uGrain > 0.001 ? grainH(vMapUv) - 0.5 : 0.0;
        vec3 fab = uFab * rel * (1.0 + uMot * 2.0 * mot + uGrain * 0.5 * gr);
        vec3 legc = mix(diffuseColor.rgb, uLeg * pow(rel, .7), uLegMix);
        diffuseColor.rgb = mix(fab, legc, vLeg);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uFab * uSheen * (1.0 - vLeg) * pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 2.5);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(uRough * (1.0 + uRMot * 2.0 * (vn(vMapUv * 14.0) - 0.5) - uGrain * 0.5 * (grainH(vMapUv) - 0.5)), uLegR, vLeg);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(0.0, uLegM, vLeg);');
  };
  mat.customProgramCacheKey = () => 'cove';
  mat.needsUpdate = true;
  scene.add(gltf.scene);
  // мягкая тень на полу
  const sc = document.createElement('canvas'); sc.width = sc.height = 128; const g = sc.getContext('2d');
  const rg = g.createRadialGradient(64, 64, 0, 64, 64, 64); rg.addColorStop(0, 'rgba(0,0,0,.34)'); rg.addColorStop(.3, 'rgba(0,0,0,.12)'); rg.addColorStop(.62, 'rgba(0,0,0,.015)'); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.35), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = .002; scene.add(shadow);

  // состояние: целевые значения и текущие (плавный переход)
  const cur = { fab: new THREE.Color(), leg: new THREE.Color(), con: 1, rough: .95, legR: .6, legM: 0, legMix: 0, sx: 1, sz: 1, nrm: 1, sheen: 0, grain: 0, gs: 300, mot: 0, rmot: 0 };
  const to = { fab: new THREE.Color(), leg: new THREE.Color(), con: 1, rough: .95, legR: .6, legM: 0, legMix: 0, sx: 1, sz: 1, nrm: 1, sheen: 0, grain: 0, gs: 300, mot: 0, rmot: 0 };
  function aim(c) {
    const f = getFabric(c.fabric), l = getLegs(c.legs), s = getSize(c.size), k = KIND[f.kind] || KIND.wool, lg = LEG[l.id] || LEG.oak;
    to.fab.set(f.tone); if (f.id === 'moss') to.fab.multiplyScalar(.86); if (f.id === 'plum') to.fab.multiply(new THREE.Color(.9, .92, .96)); to.sheen = k.sheen || .04; to.con = k.con; to.rough = k.rough; to.nrm = k.nrm; to.grain = k.grain || 0; to.gs = k.gs || 300; to.mot = k.mot || 0; to.rmot = k.rmot || 0;
    to.legMix = lg.c ? 1 : 0; if (lg.c) to.leg.set(lg.c); to.legR = lg.r; to.legM = lg.m; to.sx = s.sx; to.sz = s.sz;
    // ширина: шире кресло — дальше камера
    to.dist = 3.05 + (s.sx - 1) * .45; need = 30;
  }
  let need = 60, running = false, visible = true, dist = 3.5;
  function sync() {
    const k = reduced ? 1 : .16;
    cur.fab.lerp(to.fab, k); cur.leg.lerp(to.leg, k);
    for (const n of ['con', 'rough', 'legR', 'legM', 'legMix', 'sx', 'sz', 'nrm', 'sheen', 'grain', 'gs', 'mot', 'rmot']) cur[n] += (to[n] - cur[n]) * k;
    dist += (to.dist - dist) * k;
    U.uFab.value.copy(cur.fab); U.uLeg.value.copy(cur.leg); U.uCon.value = cur.con; U.uRough.value = cur.rough; U.uLegR.value = cur.legR; U.uLegM.value = cur.legM; U.uLegMix.value = cur.legMix; U.uSheen.value = cur.sheen; U.uGrain.value = cur.grain; U.uGS.value = cur.gs; U.uMot.value = cur.mot; U.uRMot.value = cur.rmot; U.uSX.value = cur.sx; U.uSZ.value = cur.sz;
    mat.normalScale.set(cur.nrm, cur.nrm);
    shadow.scale.set(cur.sx, cur.sz, 1);
    const off = camera.position.clone().sub(controls.target).setLength(dist); camera.position.copy(controls.target).add(off);
    const d = Math.abs(cur.fab.r - to.fab.r) + Math.abs(cur.fab.g - to.fab.g) + Math.abs(cur.fab.b - to.fab.b) + Math.abs(cur.sx - to.sx) + Math.abs(cur.sz - to.sz) + Math.abs(cur.legMix - to.legMix) + Math.abs(cur.leg.r - to.leg.r) + Math.abs(cur.legM - to.legM) + Math.abs(dist - to.dist);
    if (d > .002) need = Math.max(need, 2);
  }
  function frame() {
    running = false; if (!visible || document.hidden) return;
    sync(); controls.update(); renderer.render(scene, camera);
    if (--need > 0 || drag) { running = true; requestAnimationFrame(frame); }
  }
  const kick = () => { if (!running && visible && !document.hidden) { running = true; requestAnimationFrame(frame); } };
  let drag = false;
  controls.addEventListener('change', () => { need = Math.max(need, 40); kick(); });
  controls.addEventListener('start', () => { drag = true; need = 40; kick(); }); controls.addEventListener('end', () => { drag = false; need = 40; kick(); });
  function resize() {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px';
    camera.aspect = w / h; camera.fov = w / h < .9 ? 34 : 26; camera.updateProjectionMatrix(); need = 6; kick();
  }
  new ResizeObserver(resize).observe(host);
  new IntersectionObserver(es => { visible = es[0].isIntersecting; kick(); }).observe(host);
  document.addEventListener('visibilitychange', kick);
  // старт: взгляд с трёх четвертей, как на фото
  camera.position.set(Math.sin(-.62) * 3.05, .43 + .55, Math.cos(-.62) * 3.05); dist = 3.05; to.dist = 3.05;
  aim(cfg); Object.assign(cur, { sx: to.sx, sz: to.sz, con: to.con, rough: to.rough, legR: to.legR, legM: to.legM, legMix: to.legMix, nrm: to.nrm, grain: to.grain, gs: to.gs, mot: to.mot, rmot: to.rmot }); cur.fab.copy(to.fab); cur.leg.copy(to.leg); dist = to.dist;
  resize();
  function turn(a) {
    const off = camera.position.clone().sub(controls.target); let az = Math.atan2(off.x, off.z) + a;
    az = Math.max(controls.minAzimuthAngle, Math.min(controls.maxAzimuthAngle, az));
    const r = Math.hypot(off.x, off.z); camera.position.set(controls.target.x + Math.sin(az) * r, camera.position.y, controls.target.z + Math.cos(az) * r); need = 30; kick();
  }
  return { turn, update: c => { aim(c); kick(); }, show: () => { resize(); need = 20; kick(); }, canvas: renderer.domElement, controls };
}

// геометрия v3: 262 423 вершины, 491 992 треугольника, форма не упрощена. Позиции и UV 16 бит, нормали 8 бит, дельты + gzip.
async function loadGeometry(url) {
  const r = await fetch(url); if (!r.ok) throw new Error('geo ' + r.status);
  const buf = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const dv = new DataView(buf), N = dv.getUint32(0, true), M = dv.getUint32(4, true), mn = [], mx = [];
  for (let i = 0; i < 3; i++) { mn.push(dv.getFloat32(8 + i * 4, true)); mx.push(dv.getFloat32(20 + i * 4, true)); }
  const u = new Uint8Array(buf); let o = 32;
  const un = (z, bits) => (z >> 1) ^ -(z & 1);
  const pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), uv = new Float32Array(N * 2), idx = new Uint32Array(M);
  for (let k = 0; k < 3; k++) { const lo = o, hi = o + N; o += 2 * N; let pv = 0; const sc = (mx[k] - mn[k]) / 65535; for (let i = 0; i < N; i++) { pv = (pv + un(u[lo + i] | u[hi + i] << 8)) & 65535; pos[i * 3 + k] = mn[k] + pv * sc; } }
  for (let k = 0; k < 3; k++) { let pv = 0; for (let i = 0; i < N; i++) { pv = ((pv + un(u[o + i]) + 128) & 255) - 128; nor[i * 3 + k] = pv / 127; } o += N; }
  for (let k = 0; k < 2; k++) { const lo = o, hi = o + N; o += 2 * N; let pv = 0; for (let i = 0; i < N; i++) { pv = (pv + un(u[lo + i] | u[hi + i] << 8)) & 65535; uv[i * 2 + k] = pv / 65535; } }
  { const a = o, b = o + M, c = o + 2 * M; let h = -1; for (let i = 0; i < M; i++) { const v = h + 1 - (u[a + i] | u[b + i] << 8 | u[c + i] << 16); idx[i] = v; if (v > h) h = v; } }
  for (let i = 0; i < N; i++) { const x = nor[i * 3], y = nor[i * 3 + 1], z = nor[i * 3 + 2], l = Math.hypot(x, y, z) || 1; nor[i * 3] = x / l; nor[i * 3 + 1] = y / l; nor[i * 3 + 2] = z / l; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere(); return g;
}
