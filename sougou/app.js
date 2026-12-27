// ぷにっと パンだね 総合サイト：3D の 場面。
// キャラの 動きは アニメと 同じ 毎秒12コマ。カメラと 名札だけ なめらかに 動かす。
import * as THREE from 'three';
import { GLTFLoader } from './GLTFLoader.js';

THREE.ColorManagement.enabled = false;   // 色は アニメと 同じ 数字（sRGB）の まま 使う
const INK = 0x2A1F4A;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const Q = new URLSearchParams(location.search);   // ためし見用（?t=秒&sel=名前&yaw=角度&pose=名前）
const TEST = Q.has('t');

const stage = document.getElementById('stage');
const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: TEST });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xFFEFC9);
const camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 60);
const uL = { value: new THREE.Vector3() };
const LW = new THREE.Vector3(-0.45, 0.75, 0.55).normalize();

// ---------- ぬり（2だんの 影）と 線 ----------
const VERT = `
#include <common>
#include <skinning_pars_vertex>
#ifdef USE_REST
attribute vec3 _rest;
varying vec3 vR; varying vec3 vON;
#endif
#ifdef USE_ONRM
attribute vec3 onrm;
#endif
uniform float uW;
varying vec3 vN; varying vec3 vVP;
void main(){
  #include <beginnormal_vertex>
  #ifdef USE_ONRM
  #ifdef OUTLINE
  objectNormal = onrm;
  #endif
  #endif
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  #include <project_vertex>
  vN = normalize(transformedNormal);
  #ifdef USE_REST
  vR = _rest; vON = normal;
  #endif
  #ifdef OUTLINE
  mvPosition.xyz -= vN * uW;   // うら面は 向きが 逆に なって いる（FLIP_SIDED）
  gl_Position = projectionMatrix * mvPosition;
  #endif
  vVP = mvPosition.xyz;
}`;
const FRAG = `
uniform vec3 uBase; uniform vec3 uShade; uniform vec3 uL; uniform float uTh;
uniform sampler2D tA; uniform sampler2D tB; uniform sampler2D tC;
varying vec3 vN; varying vec3 vVP;
#ifdef USE_REST
varying vec3 vR; varying vec3 vON;
#endif
vec3 hx(int h){ return vec3(float((h/65536)), float((h/256) - (h/65536)*256), float(h - (h/256)*256)) / 255.; }
float inside(vec2 uv){ return step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.); }
float panSh(vec2 p, float hx_, float hy, float lb){
  float d = max(abs(p.x)-hx_, abs(p.y)-hy);
  for(int i=0;i<2;i++){ float sg = i==0 ? -1. : 1.;
    vec2 q = vec2((p.x - sg*hx_*.46)/(hx_*.70), (p.y-hy)/lb); d = min(d, (length(q)-1.)*lb*.9); }
  return d;
}
void main(){
  #ifdef OUTLINE
  gl_FragColor = vec4(uBase, 1.); return;
  #endif
  vec3 n = normalize(vN);
  float ndl = dot(n, uL);
  float lit = smoothstep(uTh-.012, uTh+.012, ndl);
  vec3 base = uBase; vec3 shade = uShade;
  #ifdef K_FACE
  vec2 uv = (vR.xy - vec2(-.62,-.72)) / 1.24;
  float front = step(.05, vR.z) * inside(uv);
  lit *= 1. - front * step(.5, texture2D(tC, uv).r);
  #endif
  #ifdef K_PAN
  float qy = vR.y/.24 - .7073; float qx = vR.x/.24;
  float cr = smoothstep(-.46, -.02, qy + vON.y*.10);
  base = mix(hx(0xFFE4A8), hx(0xE9A04A), cr); shade = mix(hx(0xE2AC6C), hx(0xB0652C), cr);
  #endif
  vec3 col = mix(shade, base, lit);
  #ifdef K_GRAD
  float g = smoothstep(.10, .72, ndl*.5+.5);
  col = mix(uShade, uBase, g);
  vec3 v = normalize(-vVP);
  col += hx(0xFFB3C6) * .16 * pow(1. - max(dot(n, v), 0.), 2.);
  float sp = pow(max(dot(n, normalize(uL + v)), 0.), 46.);
  col = mix(col, vec3(1.), smoothstep(.35, .75, sp) * .85);
  #endif
  #ifdef K_FACE
  vec4 t = texture2D(tA, uv); col = mix(col, t.rgb, t.a * front);
  #endif
  #ifdef K_HAIR
  vec2 uv = (vR.xy - vec2(-.62,-.72)) / 1.24;
  vec4 t = texture2D(tB, uv); col = mix(col, t.rgb, t.a * step(.05, vR.z) * inside(uv));
  #endif
  #ifdef K_APRON
  float bibv = panSh(vec2(vR.x, vR.y-1.205), .112, .115, .060);
  float tr4 = max(step(1.30, vR.y)*step(.016, bibv), step(vR.z, 0.)*step(1.0, vR.y));
  float hemv = abs(cos(atan(vR.x, vR.z)*6.))*.016 + .655;
  float up = step(1.12, vR.y);
  float f = (1.-tr4) * max(up*step(-.012, bibv), (1.-up)*step(vR.y, hemv+.018));
  col = mix(col, mix(hx(0xE3BE95), hx(0xFFF1D2), lit), f);
  #endif
  #ifdef K_POCKET
  float f = step(-.013, panSh(vec2(vR.x, vR.y-.845), .112, .070, .048));
  col = mix(col, hx(0xFFF1D2), f*.95);
  #endif
  #ifdef K_ONI
  vec3 o = vR - vec3(-.425, .300, .600);
  float cs = cos(-.22), sn = sin(-.22); vec2 r = vec2(cs*o.x - sn*o.y, sn*o.x + cs*o.y);
  col = mix(col, hx(0x2E3A35), step(abs(r.x), .066) * step(r.y, .022));
  #endif
  #ifdef K_PAN
  #ifndef NOFACE
  vec2 uv = (vec2(qx, qy + .33) + .75) / 1.5;
  vec4 t = texture2D(tA, uv); col = mix(col, t.rgb, t.a * step(0., vR.z) * step(.05, vON.z) * inside(uv));
  #endif
  #endif
  #ifdef K_PUKU
  vec2 uv = vR.xy + .5;
  vec4 t = texture2D(tA, uv); col = mix(col, t.rgb, t.a * step(.05, vON.z) * inside(uv));
  #endif
  gl_FragColor = vec4(col, 1.);
}`;
function mat(base, shade, o = {}) {
  const defines = {}; (o.defs || []).forEach(d => defines[d] = 1);
  return new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, defines,
    uniforms: { uBase: { value: new THREE.Color(base) }, uShade: { value: new THREE.Color(shade) }, uL, uTh: { value: o.th ?? 0.08 }, uW: { value: 0 },
      tA: { value: o.tA || null }, tB: { value: o.tB || null }, tC: { value: o.tC || null } }
  });
}
const OUT_W = +(Q.get('w') || 0.0105);
function outMat(defs = []) {
  const m = mat(INK, INK, { defs: ['OUTLINE', ...defs] }); m.side = THREE.BackSide; m.uniforms.uW.value = OUT_W; return m;
}
const outA = outMat(), outB = outMat(['USE_ONRM']);
function addOutline(mesh, useOnrm) {
  let o;
  if (mesh.isSkinnedMesh) { o = new THREE.SkinnedMesh(mesh.geometry, outA); o.bind(mesh.skeleton, mesh.bindMatrix); }
  else o = new THREE.Mesh(mesh.geometry, useOnrm ? outB : outA);
  o.frustumCulled = false; mesh.frustumCulled = false; mesh.add(o); return o;
}
// かどの ある 形：線の ために、同じ 場所の 点の 向きを ならした 物を 持たせる
function withOnrm(geo) {
  const p = geo.attributes.position, n = geo.attributes.normal, acc = new Map(), key = i => [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(4)).join(',');
  for (let i = 0; i < p.count; i++) { const k = key(i), a = acc.get(k) || [0, 0, 0]; a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i); acc.set(k, a); }
  const out = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const a = acc.get(key(i)), l = Math.hypot(a[0], a[1], a[2]) || 1; out.set([a[0] / l, a[1] / l, a[2] / l], i * 3); }
  geo.setAttribute('onrm', new THREE.BufferAttribute(out, 3)); return geo;
}
function prop(geo, base, shade, x, y, z, parent = scene, o = {}) {
  const m = new THREE.Mesh(withOnrm(geo), mat(base, shade, o)); m.position.set(x, y, z); addOutline(m, true); parent.add(m); return m;
}
const box = (w, h, d, base, shade, x, y, z, parent) => prop(new THREE.BoxGeometry(w, h, d), base, shade, x, y, z, parent);

const TL = new THREE.TextureLoader();
THREE.DefaultLoadingManager.onLoad = () => { texDone = true; };
const tex = f => { const t = TL.load('./' + f); t.colorSpace = THREE.NoColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; return t; };
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; return t;
}

// ---------- お店 ----------
const flags = [];
function buildShop() {
  // ゆか（木の 板）
  const ft = canvasTex(1024, 512, (g, w, h) => {
    g.fillStyle = '#E9C79C'; g.fillRect(0, 0, w, h);
    for (let r = 0; r < 8; r++) {
      g.fillStyle = r % 2 ? '#E2BC8C' : '#EDCEA6'; g.fillRect(0, r * 64, w, 64);
      g.fillStyle = '#B98452'; g.fillRect(0, r * 64, w, 3);
      for (let k = 0; k < 3; k++) g.fillRect(((r * 373 + k * 340) % w), r * 64, 3, 64);
    }
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 8), new THREE.MeshBasicMaterial({ map: ft })); floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 1.5); scene.add(floor);
  // かべ と こし板
  // かべは 明るい クリームの しま。こし板は ミントで、パン屋らしく 楽しい 色に
  const wt = canvasTex(1024, 64, (g, w, h) => { for (let i = 0; i < 32; i++) { g.fillStyle = i % 2 ? '#FFE7B5' : '#FFF3D6'; g.fillRect(i * 32, 0, 32, h); } });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(14, 6), new THREE.MeshBasicMaterial({ map: wt })); wall.position.set(0, 3, -1.6); scene.add(wall);
  box(14, 0.9, 0.08, 0x8ED6B4, 0x5FB08E, 0, 0.45, -1.56);
  // ガーランド（三角の はた）。たなの 手前の 空中に つるす（たなや パンに 当たらない）
  const FL = [0xF07B33, 0xFF8FB1, 0xFFD45C, 0x8EDBB0, 0x6CC4EA];
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-0.125, 0, 0, 0.125, 0, 0, 0, -0.29, 0], 3));
  let fi = 0;
  for (const [x0, x1] of [[-3.3, 0], [0, 3.3]]) {
    const pts = [];
    for (let i = 0; i <= 12; i++) { const u = i / 12, x = x0 + (x1 - x0) * u, y = 2.84 - Math.sin(u * Math.PI) * 0.2; pts.push(new THREE.Vector3(x, y, -1.08));
      if (i > 0 && i < 12) { const f = new THREE.Mesh(tri, new THREE.MeshBasicMaterial({ color: FL[fi++ % 5], side: THREE.DoubleSide })); f.position.set(x, y - 0.01, -1.08); f.rotation.z = Math.cos(u * Math.PI) * -0.18; scene.add(f); flags.push(f); } }
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x8A5A33 })));
  }
  box(14, 0.09, 0.14, 0xD79A5C, 0xA8703E, 0, 0.93, -1.53);
  // まど（空と 木）
  const sky = canvasTex(512, 448, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#5DB4F5'); gr.addColorStop(1, '#CDEBFF'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff'; [[120, 120, 60], [180, 105, 48], [240, 128, 54], [380, 210, 40], [430, 200, 34]].forEach(([x, y, r]) => { g.beginPath(); g.ellipse(x, y, r * 1.3, r * .7, 0, 0, 7); g.fill(); });
    g.fillStyle = '#3E9A45'; [[60, 420, 110], [200, 440, 120], [340, 410, 110], [470, 430, 100]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); });
    g.fillStyle = '#5CBF55'; [[90, 400, 60], [230, 410, 70], [360, 385, 60], [460, 405, 50]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); });
  });
  const W = new THREE.Group(); W.position.set(-2.15, 2.15, -1.58); scene.add(W);
  const sk = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.3), new THREE.MeshBasicMaterial({ map: sky })); sk.position.z = 0.01; W.add(sk);
  const fc = [0xFFFDF5, 0xCFC8E6];
  box(1.72, 0.11, 0.12, ...fc, 0, 0.70, 0.06, W); box(1.72, 0.11, 0.12, ...fc, 0, -0.70, 0.06, W);
  box(0.11, 1.3, 0.12, ...fc, -0.805, 0, 0.06, W); box(0.11, 1.3, 0.12, ...fc, 0.805, 0, 0.06, W);
  box(0.06, 1.3, 0.06, ...fc, 0, 0, 0.05, W); box(1.5, 0.06, 0.06, ...fc, 0, 0.1, 0.05, W);
  box(1.9, 0.07, 0.3, 0xD79A5C, 0xA8703E, 0, -0.79, 0.15, W);
  // たな と パン
  const S = new THREE.Group(); S.position.set(2.2, 0, -1.56); scene.add(S);
  for (const y of [1.55, 2.3]) {
    box(1.9, 0.07, 0.4, 0xB9793F, 0x8A5A33, 0, y, 0.2, S);
    for (const x of [-0.75, 0.75]) box(0.07, 0.22, 0.3, 0x8A5A33, 0x6B4326, x, y - 0.145, 0.15, S);
  }
  const bun = (x, y, s = 1) => prop(new THREE.SphereGeometry(1, 24, 14).scale(0.19 * s, 0.125 * s, 0.17 * s), 0xE9A04A, 0xB0652C, x, y + 0.125 * s, 0.2, S);
  bun(-0.62, 1.585); bun(-0.18, 1.585, 0.9); bun(0.62, 2.335); bun(0.22, 2.335, 0.92);
  return S;
}

// ---------- むぎこ ----------
const COL = {
  hada: [0xFFD9C2, 0xFFBFAE], hada_te: [0xFFD9C2, 0xFFBFAE], mimi: [0xFFD9C2, 0xFFBFAE], kubi: [0xFFD9C2, 0xFFBFAE],
  kami: [0xD9843C, 0xAE5A2C], ahoge: [0xD9843C, 0xAE5A2C], kurowassan0: [0xD9843C, 0xAE5A2C], kurowassan1: [0xD9843C, 0xAE5A2C],
  shushu: [0xFFD62E, 0xF59A23], onigiri: [0xFFFFFF, 0xE4DFF2], torena: [0xFFF7E8, 0xDFD1E0], sode0: [0xFFF7E8, 0xDFD1E0], sode1: [0xFFF7E8, 0xDFD1E0],
  sodeguchi0: [0xFFF7E8, 0xDCCDDC], sodeguchi1: [0xFFF7E8, 0xDCCDDC], eri: [0xFFF7E8, 0xDCCDDC], epuron: [0x4A86EA, 0x3160C0],
  koshihimo: [0x7DB0FA, 0x5A88DC], ribon0: [0x7DB0FA, 0x5A88DC], ribon1: [0x7DB0FA, 0x5A88DC], poketto: [0x7DB0FA, 0x5A88DC],
  zubon: [0xDCC39C, 0xB4937A], kutsu0: [0xFFD62E, 0xF59A23], kutsu1: [0xFFD62E, 0xF59A23], soko: [0xFFFFFF, 0xCBC6EE]
};
const KIND = { hada: 'K_FACE', kami: 'K_HAIR', epuron: 'K_APRON', poketto: 'K_POCKET', onigiri: 'K_ONI' };
const M = { root: new THREE.Group(), bones: {}, rest: {}, cur: {}, faces: {}, faceMat: null, pose: 'tachi', poses: {} };
const bq = (w, x, y, z) => new THREE.Quaternion(x, y, z, w);          // Blender の 骨の 向き → ここの 向き
const AX = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
function qAng(mae, hin, yoko) {   // ugokasu.py の _q と 同じ 順（X(曲げ)・Z(横)・Y(ひねり)）
  const r = THREE.MathUtils.degToRad, a = new THREE.Quaternion().setFromAxisAngle(AX.x, r(mae)), b = new THREE.Quaternion().setFromAxisAngle(AX.z, r(-yoko)), c = new THREE.Quaternion().setFromAxisAngle(AX.y, r(hin));
  const q = a.multiply(b).multiply(c); return bq(q.w, q.x, q.y, q.z);
}
async function loadMugiko(gltf, poses) {
  for (const e of ['open', 'toji', 'nikko']) for (const m of ['c', 'o']) M.faces[e + '_' + m] = tex(`m_kao_${e}_${m}.png`);
  const tMayu = tex('m_mayu.png'), tKage = tex('m_okao_kage.png');
  const meshes = [];
  gltf.scene.traverse(o => { if (o.isBone) { M.bones[o.name] = o; M.rest[o.name] = o.quaternion.clone(); M.cur[o.name] = new THREE.Quaternion(); } if (o.isMesh) meshes.push(o); });
  for (const o of meshes) {
    const name = o.material.name.replace(/^x_/, ''), c = COL[name] || [0xff00ff, 0x880088], k = KIND[name], hasRest = !!o.geometry.attributes._rest;
    const defs = []; if (k) defs.push(k, 'USE_REST');
    o.material = mat(c[0], c[1], { defs, th: name === 'hada' ? -0.06 : 0.08, tA: name === 'hada' ? M.faces.open_c : null, tB: tMayu, tC: tKage });
    if (name === 'hada') M.faceMat = o.material;
    addOutline(o);
  }
  for (const [k, p] of Object.entries(poses)) { M.poses[k] = {}; for (const [b, q] of Object.entries(p)) if (b[0] !== '_') M.poses[k][b] = bq(...q); }
  gltf.scene.position.x = 1.425; M.root.add(gltf.scene); scene.add(M.root); if (Q.get('dbg')) { const bx = new THREE.Box3().setFromObject(gltf.scene); console.log('BBOX', JSON.stringify(bx), Object.keys(M.bones).join(' ')); }
}
const ID = new THREE.Quaternion();
function tickMugiko(t, k) {   // 12コマごとに 1回
  const P = M.poses[M.pose] || {};
  const extra = {};
  const lk = M.pose === 'koshi_te2' ? 0 : 1;
  const ly = Math.min(look.y, 0);   // 上は 向かない（頭を うしろへ たおすと、髪が えりに 当たる）
  extra.kubi = qAng(-ly * 5 * lk, look.x * 17 * lk, 0); extra.atama = qAng(-ly * 6 * lk, look.x * 17 * lk, 0);
  // 胸は 動かさない（手を 前に そろえた 時、手のひらが 体に 1mm 入る と 点検で 出た）
  extra.ahoge = qAng(0, 0, Math.sin(t * 2.3) * 7);
  for (const b in M.bones) {
    M.cur[b].slerp(P[b] || ID, k);
    const q = M.bones[b].quaternion.copy(M.rest[b]).multiply(M.cur[b]);
    if (extra[b]) q.multiply(extra[b]);
  }
}

// ---------- ぷく ----------
const PK = { root: new THREE.Group(), body: null, wings: [], faces: {}, mat: null, base: new THREE.Vector3(-1.08, 1.72, 0.55), spin: 0 };
function buildPuku() {
  for (const k of ['maru', 'nikko', 'nikko_toji', 'bikkuri']) PK.faces[k] = tex(`k_${k}.png`);
  const g = new THREE.Group(); g.scale.setScalar(0.42); g.rotation.z = 0.12; PK.root.add(g); PK.inner = g;
  const ell = (rx, ry, rz, base, shade, defs, x, y, z, parent = g, seg = 40) => {
    const geo = new THREE.SphereGeometry(1, seg, seg / 2).scale(rx, ry, rz);
    geo.setAttribute('_rest', geo.attributes.position.clone());
    const m = new THREE.Mesh(geo, mat(base, shade, { defs: ['USE_REST', ...defs] })); m.position.set(x, y, z); addOutline(m); parent.add(m); return m;
  };
  for (const s of [-1, 1]) {   // 羽は 先に（体の うしろ）
    const piv = new THREE.Group(); piv.position.set(s * 0.36, 0.06, -0.12); g.add(piv);
    const w = ell(0.29, 0.155, 0.05, 0xBDF0FF, 0x84C6F2, [], s * 0.24, 0.10, 0, piv); w.rotation.z = s * 0.62; PK.wings.push({ piv, s });
    const l = ell(0.185, 0.085, 0.045, 0x55DB3A, 0x158F5C, ['K_GRAD'], s * 0.17, 0.66, 0); l.rotation.z = s * 0.42;
    ell(0.085, 0.115, 0.09, 0xFFFCF2, 0xBFA9E8, ['K_GRAD'], s * 0.17, -0.46, 0.05, g, 24);
  }
  const stem = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.2, 6, 12), mat(0x55DB3A, 0x158F5C, { defs: ['K_GRAD'] })); stem.position.set(0, 0.5, 0); addOutline(stem); g.add(stem);
  PK.body = ell(0.46, 0.44, 0.44, 0xFFFCF2, 0xBFA9E8, ['K_GRAD', 'K_PUKU'], 0, 0, 0, g, 56);
  PK.mat = PK.body.material; PK.mat.uniforms.tA.value = PK.faces.maru;
  PK.root.position.copy(PK.base); scene.add(PK.root);
}

// ---------- パン ----------
const PN = { root: new THREE.Group(), faces: {}, mat: null, base: new THREE.Vector3(1.2, 0.945, 0.42) };
function buildPan(gltf, shelf) {
  for (const k of ['jito', 'jito_a', 'jito_aa', 'toji', 'nikko', 'batsu']) PN.faces[k] = tex(`p_${k}.png`);
  let geo; gltf.scene.traverse(o => { if (o.isMesh) geo = o.geometry; });
  const m = new THREE.Mesh(geo, mat(0xFFE4A8, 0xE2AC6C, { defs: ['USE_REST', 'K_PAN'], tA: PN.faces.jito })); addOutline(m);
  PN.mat = m.material; PN.inner = new THREE.Group(); PN.inner.add(m); PN.inner.scale.setScalar(1.45); PN.inner.rotation.y = -0.22;
  PN.root.add(PN.inner); PN.root.position.copy(PN.base); scene.add(PN.root);
  // たなの 食パン（顔なし）
  for (const [x, y, ry] of [[0.45, 1.585, 0.15], [-0.45, 2.335, -0.2]]) {
    const l = new THREE.Mesh(geo, mat(0xFFE4A8, 0xE2AC6C, { defs: ['USE_REST', 'K_PAN', 'NOFACE'] })); addOutline(l);
    l.position.set(x, y, 0.2); l.rotation.y = ry; l.scale.setScalar(1.05); shelf.add(l);
  }
  // カウンター
  box(1.0, 0.86, 0.74, 0xC98A52, 0x9A6238, 1.2, 0.43, 0.38);
  box(1.12, 0.08, 0.86, 0xE8B981, 0xBD8752, 1.2, 0.90, 0.38);
}
function blob(x, z, rx, rz, a = 0.16) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(1, 32), new THREE.MeshBasicMaterial({ color: INK, transparent: true, opacity: a, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.scale.set(rx, rz, 1); m.position.set(x, 0.012, z); scene.add(m); return m;
}

// ---------- せりふ ----------
const L = {
  mugiko: [['App Store で 遊ぶ（無料）', 'https://apps.apple.com/jp/app/id6846736517', 1], ['English 版（Dough Fairy）', 'https://apps.apple.com/app/id6846736517'], ['遊び方を 見る（公式サイト）', 'https://punipandane.github.io/']],
  puku: [['YouTube で アニメを 見る', 'https://www.youtube.com/playlist?list=PLJCtyqu8PRy8', 1], ['ゲームの プレイ動画', 'https://www.youtube.com/playlist?list=PLfP0cxfJok9U'], ['チャンネルを 見る', 'https://www.youtube.com/@punipandane']],
  pan: [['X', 'https://x.com/punipandane', 1], ['Instagram', 'https://www.instagram.com/punipandane/', 1], ['TikTok', 'https://www.tiktok.com/@punipandane', 1]]
};
const TALK = {
  hello: { c: 'mugiko', who: 'むぎこ', text: 'い、いらっしゃいませ！ ゲームは ここから 遊べます！', sub: '妖精さんを ぷにぷにして、 パンを 焼く iPhone の ゲームです。' },
  mugiko: { c: 'mugiko', who: 'むぎこ', text: 'ゲームは ここから 遊べます！', sub: '妖精さんを ぷにぷにして、 パンを 焼く iPhone の ゲームです。' },
  puku: { c: 'puku', who: 'ぷく', text: 'ぷく！ ぷくぷく〜！', sub: 'パン「アニメは YouTube で 見られる、 だって」' },
  pan: { c: 'pan', who: 'パン', text: '…SNS は ここ。 新しい アニメの おしらせが 出るよ。', sub: '名前は どれも @punipandane です。' }
};
const elWho = document.getElementById('who'), elLine = document.getElementById('line'), elBtns = document.getElementById('btns');
const say = { key: 'hello', n: 0, total: 0, spans: [] };
// 文は 空白の 所でだけ 折り返す（言葉の 途中で 切らない）
function phrases(el, text) {
  const out = [];
  for (const w of text.split(' ')) { const sp = document.createElement('span'); sp.className = 'ph'; sp.textContent = w; el.append(sp, ' '); out.push(sp); }
  return out;
}
document.querySelectorAll('[data-ph]').forEach(el => { const t = el.textContent.trim(); el.textContent = ''; phrases(el, t); });
function setTalk(key) {
  const T = TALK[key]; say.key = key;
  elWho.textContent = T.who; elWho.dataset.c = T.c; elBtns.textContent = ''; elLine.textContent = '';
  say.spans = phrases(elLine, T.text);
  if (T.sub) { const s = document.createElement('span'); s.className = 'sub'; elLine.append(s); say.spans.push(...phrases(s, T.sub)); }
  say.total = say.spans.length; say.n = reduce ? say.total : 0;
  for (const [lab, href, main] of L[T.c]) {
    const a = document.createElement('a'); a.className = 'btn' + (main ? ' main' : ''); a.href = href; a.target = '_blank'; a.rel = 'noopener';
    phrases(a, lab); const s = document.createElement('span'); s.className = 'ext'; s.textContent = '↗'; a.append(s); elBtns.append(a);
  }
  elBtns.dataset.c = T.c; drawLine();
}
function drawLine() { say.spans.forEach((sp, i) => sp.style.visibility = i < say.n ? 'visible' : 'hidden'); }
const talking = () => say.n < say.total;

// ---------- 動きの きっかけ ----------
const look = { x: 0, y: 0, tx: 0, ty: 0, force: null, until: 0 };
const act = { hopM: -9, hopP: -9, spin: -9, seq: [], waveUntil: 0, turn: 0, idleAt: 1e9, idleN: 0 };
// カメラは じわじわ 動かさない。カット（切りかえ）で 見る 向きを 変える
const SHOTS = {
  wide: [0.06, 1.86, 0, 3.5, 2.2, 0, 0.25],
  mugiko: [0.02, 1.93, 0, 1.6, 1.45, 0.14, 0.12],
  puku: [-1.14, 1.86, 0.55, 1.15, 1.2, 0.05, 0.1],
  pan: [1.2, 1.2, 0.42, 0.98, 0.8, -0.5, 0.3],
  mpuku: [-0.5, 1.9, 0.2, 2.3, 1.5, -0.42, 0.15],
  mpan: [0.62, 1.62, 0.2, 2.5, 1.75, 0.12, 0.25]
};
let shot = 'wide';
const cut = name => () => { shot = name; setDist(); };
let now = 0;
function plan(list) { act.seq = list.map(([dt, fn]) => [now + dt, fn]); }
function select(key) {
  if (!ready) return;
  setTalk(key); act.waveUntil = 0;
  const c = TALK[key].c;
  document.querySelectorAll('.tag,.tab').forEach(e => { const on = e.dataset.c === c; e.classList.toggle('on', on); if (e.classList.contains('tab')) e.setAttribute('aria-pressed', on); });
  act.turn = 0; act.idleAt = 1e9; look.until = 0;
  const idle = dt => [dt, () => { M.pose = 'te_mae'; act.turn = 0; act.idleAt = now + 2.5; }];
  if (key === 'hello') { act.waveUntil = now + 2.6; M.pose = 'te_furu'; cut(reduce ? 'wide' : 'mugiko')(); plan([[1.5, cut('wide')], idle(2.6)]); }
  if (key === 'mugiko') { act.hopM = now; M.pose = 'bikkuri'; cut(reduce ? 'wide' : 'mugiko')(); plan([[0.5, () => M.pose = 'yubisashi'], [2.4, cut('wide')], idle(6)]); }
  if (key === 'puku') { act.spin = now; M.pose = 'tachi'; act.turn = 0; look.force = [-1, 0]; look.until = now + 4.2; cut(reduce ? 'wide' : 'puku')(); plan([[1.3, cut(reduce ? 'wide' : 'mpuku')], [3.4, cut('wide')], idle(4.2)]); }
  if (key === 'pan') { act.hopP = now; M.pose = 'koshi_te2'; act.turn = 0.45; cut(reduce ? 'wide' : 'pan')(); plan([[1.4, cut(reduce ? 'wide' : 'mpan')], [3.8, cut('wide')], idle(5)]); }
}
document.querySelectorAll('.tag,.tab').forEach(e => e.addEventListener('click', ev => { ev.stopPropagation(); select(e.dataset.c); }));

// ---------- 画面 ----------
const view = { yaw: 0, pitch: 0, tyaw: 0, tpitch: 0, dist: 7 };
const TARGET = new THREE.Vector3(0.06, 1.75, 0);
function setDist() {
  const S = SHOTS[shot], tn = Math.tan(THREE.MathUtils.degToRad(15));
  TARGET.set(S[0], S[1], S[2]); view.dist = Math.max(S[4] / (2 * tn), S[3] / camera.aspect / (2 * tn));
}
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
  renderer.setSize(w, h, false); camera.aspect = w / h; setDist(); camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stage);
const ray = new THREE.Raycaster(), hits = [];
function hitBox(name, w, h, d, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ visible: false })); m.position.set(x, y, z); m.userData.c = name; scene.add(m); hits.push(m); return m;
}
function pick(ev) {
  const r = canvas.getBoundingClientRect(), p = new THREE.Vector2((ev.clientX - r.left) / r.width * 2 - 1, -((ev.clientY - r.top) / r.height * 2 - 1));
  ray.setFromCamera(p, camera); const h = ray.intersectObjects(hits)[0]; return h ? h.object.userData.c : null;
}
let drag = null;
stage.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, yaw: view.tyaw, pitch: view.tpitch, moved: 0 }; });
addEventListener('pointermove', e => {
  const r = canvas.getBoundingClientRect();
  look.tx = THREE.MathUtils.clamp((e.clientX - r.left) / r.width * 2 - 1, -1, 1); look.ty = THREE.MathUtils.clamp(-((e.clientY - r.top) / r.height * 2 - 1), -1, 1);
  if (drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.moved = Math.max(drag.moved, Math.abs(dx), Math.abs(dy));
    view.tyaw = THREE.MathUtils.clamp(drag.yaw - dx * 0.005, -0.36, 0.36); view.tpitch = THREE.MathUtils.clamp(drag.pitch + dy * 0.003, -0.05, 0.16);
  } else if (e.target === canvas) stage.classList.toggle('pointing', !!pick(e));
});
addEventListener('pointerup', e => { if (drag && drag.moved < 8 && e.target === canvas) { const c = pick(e); if (c) select(c); } drag = null; });
addEventListener('pointercancel', () => drag = null);

const tags = { mugiko: [document.getElementById('tag-mugiko'), new THREE.Vector3(0, 2.56, 0)], puku: [document.getElementById('tag-puku'), new THREE.Vector3()], pan: [document.getElementById('tag-pan'), new THREE.Vector3()] };
const tmp = new THREE.Vector3();
function placeTags() {
  tags.puku[1].copy(PK.root.position).add(tmp.set(0, 0.42, 0)); tags.pan[1].copy(PN.root.position).add(tmp.set(0, 0.58, 0));
  const w = stage.clientWidth, h = stage.clientHeight;
  for (const [el, p] of Object.values(tags)) { tmp.copy(p).project(camera); el.style.left = ((tmp.x + 1) / 2 * w) + 'px'; el.style.top = ((1 - tmp.y) / 2 * h - 4) + 'px'; }
}

// ---------- 毎コマ ----------
let done1 = false, testN = 0, texDone = false, ready = false, lastTick = -1, blinkAt = 2, pBlink = 3.1, kBlink = 4.3;
const hop = (t0, h, d = 0.42) => { const u = (now - t0) / d; return u > 0 && u < 1 ? Math.sin(u * Math.PI) * h : 0; };
function tick(t) {   // 12コマの 1コマ
  while (act.seq.length && act.seq[0][0] <= t) act.seq.shift()[1]();
  if (act.waveUntil > t) M.pose = Math.floor(t * 12 / 3) % 2 ? 'te_furu2' : 'te_furu';
  if (talking() && Math.floor(t * 12) % 2 === 0) { say.n++; drawLine(); }
  const f = look.until > t && look.force; look.x += ((f ? f[0] : look.tx) - look.x) * 0.4; look.y += ((f ? f[1] : look.ty) - look.y) * 0.4;
  // 待っている 間：ぷくを 見る → 前 → パンを 見る → 腰に 手 …と、じっと しない
  if (!reduce && t >= act.idleAt) {
    const k = act.idleN++ % 4; act.idleAt = t + 3.2;
    if (k === 0) { act.waveUntil = t + 1.7; act.hopM = t; act.seq.push([t + 1.7, () => M.pose = 'te_mae']); }
    if (k === 1) { act.turn = 0; M.pose = 'te_mae'; act.hopP = t; }
    if (k === 2) { look.force = [-1, 0]; look.until = t + 1.6; act.turn = 0; M.pose = 'te_mae'; act.spin = t; }
    if (k === 3) { act.turn = 0.3; M.pose = 'koshi_te2'; act.hopP = t; }
  }
  tickMugiko(t, 0.5);
  M.root.position.y = reduce ? 0 : hop(act.hopM, 0.16);
  M.root.rotation.y += ((reduce ? 0 : act.turn) - M.root.rotation.y) * 0.5;
  // 顔
  const fr = Math.floor(t * 12), flap = talking() && fr % 4 < 2, c = TALK[say.key].c;
  if (t > blinkAt + 0.17) blinkAt = t + 2 + Math.random() * 3;
  const mEye = M.pose === 'bikkuri' ? 'open' : (act.waveUntil > t) ? 'nikko' : (t > blinkAt ? 'toji' : 'open');
  M.faceMat.uniforms.tA.value = M.faces[mEye + '_' + ((c === 'mugiko' && flap) || M.pose === 'bikkuri' ? 'o' : 'c')];
  if (t > kBlink + 0.17) kBlink = t + 2.5 + Math.random() * 3;
  const sp = (t - act.spin) / 0.9;
  PK.mat.uniforms.tA.value = PK.faces[sp > 0 && sp < 0.35 ? 'bikkuri' : c === 'puku' ? (flap ? 'nikko' : 'nikko_toji') : (t > kBlink ? 'nikko_toji' : 'maru')];
  if (t > pBlink + 0.17) pBlink = t + 3 + Math.random() * 3;
  const hp = (t - act.hopP);
  PN.mat.uniforms.tA.value = PN.faces[hp > 0 && hp < 0.4 ? 'batsu' : c === 'pan' ? (flap ? 'jito_a' : 'jito') : (t > pBlink ? 'toji' : 'jito')];
  if (!reduce) flags.forEach((f, i) => f.rotation.x = Math.sin(t * 2 + i * 0.7) * 0.22);
  // ぷく：ふわふわ、羽、くるっ
  const bob = reduce ? 0 : Math.sin(t * 2.2) * 0.06;
  const wx = reduce ? 0 : Math.sin(t * 0.8) * 0.1 - 0.08, wy = reduce ? 0 : Math.sin(t * 1.3 + 1) * 0.07;
  PK.root.position.set(PK.base.x + wx, PK.base.y + bob + wy + hop(act.spin, 0.18, 0.9), PK.base.z);
  PK.root.rotation.y = 0.18 + (sp > 0 && sp < 1 && !reduce ? sp * Math.PI * 2 : 0);
  PK.root.rotation.z = reduce ? 0 : -Math.cos(t * 0.8) * 0.16;
  shadows.puku.position.x = PK.base.x + wx;
  for (const w of PK.wings) w.piv.rotation.z = w.s * (reduce ? 0 : Math.sin(t * 14) * 0.28);
  shadows.puku.scale.setScalar(0.26 - bob * 0.4);
  // パン：ぷにっ と はねる
  const ph = reduce ? 0 : hop(act.hopP, 0.2, 0.4), sq = reduce ? 0 : Math.sin(t * 2.6) * 0.02 + (hp > 0.4 && hp < 0.6 ? -0.12 : 0);
  PN.root.position.y = PN.base.y + ph; PN.inner.scale.set(1.45 * (1 - sq * 0.6), 1.45 * (1 + sq), 1.45 * (1 - sq * 0.6));
}
const shadows = {};
function frame(ms) {
  now = TEST ? +Q.get('t') : ms / 1000;
  const fr = Math.floor(now * 12);
  if (TEST) { if (!done1 && (done1 = true)) for (let i = 0; i <= fr; i++) { now = i / 12; tick(now); } }
  else if (fr !== lastTick) { lastTick = fr; tick(fr / 12); }
  view.yaw += (view.tyaw + (drag ? 0 : look.tx * 0.04) - view.yaw) * 0.12; view.pitch += (view.tpitch - view.pitch) * 0.12;
  const cy = Math.cos(view.pitch), S = SHOTS[shot], yw = view.yaw + S[5];
  camera.position.set(TARGET.x + Math.sin(yw) * cy * view.dist, TARGET.y + Math.sin(view.pitch) * view.dist + S[6], TARGET.z + Math.cos(yw) * cy * view.dist);
  camera.lookAt(TARGET); camera.updateMatrixWorld();
  uL.value.copy(LW).transformDirection(camera.matrixWorldInverse);
  placeTags(); renderer.render(scene, camera);
  if (TEST && texDone && ++testN > 3) document.title = 'READY';
  requestAnimationFrame(frame);
}

(async () => {
  const GL = new GLTFLoader();
  // 形の データは、だれでも 読みこめる ように .json の 中に 入れて ある
  const glb = async f => { const j = await (await fetch('./' + f)).json(), bin = atob(j.glb), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); return GL.parseAsync(u8.buffer, './'); };
  const [gm, gp, poses] = await Promise.all([glb('mugiko.json'), glb('pan.json'), fetch('./poses.json').then(r => r.json())]);
  const shelf = buildShop(); await loadMugiko(gm, poses); buildPuku(); buildPan(gp, shelf);
  shadows.mugiko = blob(0, 0.02, 0.42, 0.26); shadows.puku = blob(PK.base.x, PK.base.z, 0.26, 0.26, 0.12);
  hitBox('mugiko', 1.1, 2.4, 0.7, 0, 1.2, 0); hitBox('puku', 0.85, 0.75, 0.6, PK.base.x, PK.base.y + 0.05, PK.base.z); hitBox('pan', 0.8, 0.55, 0.5, PN.base.x, PN.base.y + 0.22, PN.base.z);
  resize(); ready = true; document.getElementById('load').hidden = true;
  if (TEST) { view.yaw = view.tyaw = +(Q.get('yaw') || 0); const p = Q.get('pose'); now = 0; select(Q.get('sel') || 'hello'); if (p) { act.seq = []; act.waveUntil = 0; M.pose = p; } }
  else select('hello');
  requestAnimationFrame(frame);
})().catch(e => { document.getElementById('load').textContent = '3D を 読みこめませんでした。下の リンクは 使えます。'; console.error(e); });
