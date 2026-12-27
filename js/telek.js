/* Velnor – „Nézd meg a saját telkeden”
   A látogató megadja a hosszt, a magasságot és a kerítést; ebből a böngészőben épül fel egy valódi méretű
   3D-modell (glTF), amit a <model-viewer> a telefon kamerájában a földre tesz (Android: WebXR / Scene Viewer,
   iPhone: Quick Look – a USDZ-t a model-viewer maga készíti el). */
import * as THREE from 'three';
import { GLTFExporter } from './vendor/GLTFExporter.js';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';

const $ = (s) => document.querySelector(s);
const mv = $('#arv');
const form = $('#arform');
const info = $('#arinfo');
const loader = new THREE.TextureLoader();
const tex = (url, srgb = true) => new Promise((res) => loader.load(url, (t) => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; res(t); }, undefined, () => res(null)));

const TEX = {};
const ready = Promise.all([
  tex('tex/wall_g.jpg').then((t) => (TEX.zsalu = t)),
  tex('tex/ar_lezer.png').then((t) => { if (t) { t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; } TEX.lezer = t; }),
  tex('tex/ar_3dpanel.png').then((t) => (TEX.panel = t)),
]);

const stoneCache = {};
const stoneTex = (k) => (stoneCache[k] ||= tex('tex/modern_' + k + '.jpg'));

// fedlap: a kő színének világosabb, sima változata (mint a valódi képen)
const CAP_HEX = { barna: 0xb7a58d, mokka: 0x7d6a5a, beige: 0xcfbfa3, agyagszurke: 0xa29f99, jegszurke: 0xc6c9c9, tortfeher: 0xe0dbd0 };

const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.6, metalness: 0 }, o));
function materials(o) {
  return {
    antr: std({ name: 'Antracit acél', color: 0x2b2e31, roughness: 0.45, metalness: 0.35 }),
    cap: o.pillar === 'mko'
      ? std({ name: 'Fedlap kő', color: CAP_HEX[o.stone] || 0xb8a990, roughness: 0.85 })
      : std({ name: 'Fedlap antracit', color: 0x34373b, roughness: 0.55, metalness: 0.2 }),
    mko: std({ name: 'Modern kő', map: o.stoneTex, color: o.stoneTex ? 0xffffff : 0x9e8a74, roughness: 0.85 }),
    zsalu: std({ name: 'Színezett zsalukő', map: TEX.zsalu, color: TEX.zsalu ? 0xffffff : 0xe4e0d8, roughness: 0.9 }),
    beton: std({ name: 'Beton lábazat', color: 0x8d8b86, roughness: 0.9 }),
    wood: std({ name: 'WPC', color: 0x6e4a31, roughness: 0.7 }),
    teak: std({ name: 'WPC teak', color: 0x8a5d3b, roughness: 0.7 }),
    trapez: std({ name: 'Trapézlemez', color: 0x2f3236, roughness: 0.4, metalness: 0.4, side: THREE.DoubleSide }),
    lezer: std({ name: 'Lézervágott lemez', map: TEX.lezer, color: TEX.lezer ? 0xffffff : 0x24211f, roughness: 0.45, metalness: 0.3, alphaTest: 0.5, transparent: false, side: THREE.DoubleSide }),
    panel: std({ name: '3D panel', map: TEX.panel, color: TEX.panel ? 0xffffff : 0x2e342d, roughness: 0.5, metalness: 0.3, alphaTest: 0.5, transparent: false, side: THREE.DoubleSide }),
  };
}

// collect geometries per material, merge at the end (few draw calls, small file)
function Bag() { const m = new Map(); return { add(mat, g) { if (!m.has(mat)) m.set(mat, []); m.get(mat).push(g); }, m }; }

// box centred at (cx, cy, cz); uv: null = default, or [metres per texture width, metres per texture height]
function box(bag, mat, w, h, d, cx, cy, cz, uvm) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(cx, cy, cz);
  if (uvm) {
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i));
      let u, v;
      if (ny > 0.5) { u = p.getX(i); v = p.getZ(i); }
      else if (nx > 0.5) { u = p.getZ(i); v = p.getY(i); }
      else { u = p.getX(i); v = p.getY(i); }
      uv.setXY(i, u / uvm[0], v / uvm[1]);
    }
  }
  bag.add(mat, g);
}
function plane(bag, mat, w, h, cx, cy, cz, ur, vr) {
  const g = new THREE.PlaneGeometry(w, h); const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ur, uv.getY(i) * vr);
  g.translate(cx, cy, cz); bag.add(mat, g);
}
function trapezSheet(bag, mat, x0, x1, y0, y1, z) {
  const period = 0.2, depth = 0.025, pts = [];
  for (let x = x0; x <= x1 + 1e-6; x += period / 4) {
    const k = Math.round((x - x0) / (period / 4)) % 4;
    pts.push([Math.min(x, x1), z + (k === 1 || k === 2 ? depth : 0)]);
  }
  const pos = [], idx = [];
  pts.forEach(([x, zz]) => { pos.push(x, y0, zz, x, y1, zz); });
  for (let i = 0; i < pts.length - 1; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(pos.length / 3 * 2).fill(0), 2));
  g.setIndex(idx); g.computeVertexNormals(); bag.add(mat, g);
}

export function build(o) {
  const M = materials(o), bag = Bag();
  const L = o.length, H = o.height;
  const stone = o.pillar !== 'acel';
  const pw = stone ? 0.4 : 0.08;
  const pm = o.pillar === 'mko' ? M.mko : o.pillar === 'zsalu' ? M.zsalu : M.antr;
  const pUV = o.pillar === 'mko' ? [0.8, 0.8] : o.pillar === 'zsalu' ? [2.4, 0.4] : null;
  const n = Math.max(1, Math.round((L - pw) / (2.5 + pw)));
  const s = (L - pw) / n;
  const xs = Array.from({ length: n + 1 }, (_, i) => -L / 2 + pw / 2 + i * s);
  const hb = o.base ? (stone ? (H >= 1.4 ? 0.6 : 0.4) : 0.3) : 0;
  const bm = stone ? pm : M.beton;

  // pillars
  xs.forEach((x) => {
    if (stone) {
      box(bag, pm, pw, H + 0.05, pw, x, (H + 0.05) / 2, 0, pUV);
      box(bag, M.cap, pw + 0.06, 0.05, pw + 0.06, x, H + 0.075, 0);
    } else {
      box(bag, M.antr, pw, H, pw, x, H / 2, 0);
      box(bag, M.antr, pw + 0.02, 0.01, pw + 0.02, x, H + 0.005, 0);
    }
  });
  // bays
  for (let i = 0; i < n; i++) {
    const a = xs[i] + pw / 2, b = xs[i + 1] - pw / 2, w = b - a, cx = (a + b) / 2;
    if (o.base) {
      box(bag, bm, w, hb, stone ? pw : 0.2, cx, hb / 2, 0, stone ? pUV : null);
      if (stone) box(bag, M.cap, w, 0.05, pw + 0.06, cx, hb + 0.025, 0);
    }
    const y0 = o.base ? hb + (stone ? 0.07 : 0.04) : 0.06, y1 = H - 0.02, h = y1 - y0, cy = (y0 + y1) / 2;
    const rail = (yy) => box(bag, M.antr, w, 0.04, 0.04, cx, yy, 0);
    switch (o.front) {
      case 'lec': {   // fém kerítésléc 8 cm, 2 cm hézag
        rail(y0 + 0.15); rail(y1 - 0.15);
        const k = Math.max(1, Math.floor((w + 0.02) / 0.1)); const off = (w - (k * 0.1 - 0.02)) / 2;
        for (let j = 0; j < k; j++) box(bag, M.antr, 0.08, h, 0.015, a + off + j * 0.1 + 0.04, cy, 0.03);
        break;
      }
      case 'wpcf': {  // függőleges WPC deszka 14 cm, 1 cm hézag
        rail(y0 + 0.15); rail(y1 - 0.15);
        const k = Math.max(1, Math.floor((w + 0.01) / 0.15)); const off = (w - (k * 0.15 - 0.01)) / 2;
        for (let j = 0; j < k; j++) box(bag, M.wood, 0.14, h, 0.02, a + off + j * 0.15 + 0.07, cy, 0.03);
        break;
      }
      case 'wpcv': {  // vízszintes WPC deszka 14 cm, 1 cm hézag, oldalt U-profil
        const k = Math.max(1, Math.floor((h + 0.01) / 0.15));
        for (let j = 0; j < k; j++) box(bag, M.teak, w - 0.02, 0.14, 0.025, cx, y0 + j * 0.15 + 0.07, 0);
        box(bag, M.antr, 0.04, h, 0.04, a + 0.02, cy, 0); box(bag, M.antr, 0.04, h, 0.04, b - 0.02, cy, 0);
        break;
      }
      case 'lezer': { // lézervágott lemez kerettel
        rail(y0 + 0.02); rail(y1 - 0.02);
        box(bag, M.antr, 0.04, h, 0.04, a + 0.02, cy, 0); box(bag, M.antr, 0.04, h, 0.04, b - 0.02, cy, 0);
        plane(bag, M.lezer, w - 0.08, h - 0.08, cx, cy, 0, 1, 1);
        break;
      }
      case 'trapez': {
        rail(y0 + 0.1); rail(y1 - 0.1);
        trapezSheet(bag, M.trapez, a, b, y0, y1, 0.025);
        break;
      }
      case '3d': {    // 3D táblás kerítés: hálós panel (5×20 cm), alul-felül peremmel
        rail(y0 + 0.02); rail(y1 - 0.02);
        plane(bag, M.panel, w, h, cx, cy, 0, w / 0.2, h / 0.2);
        break;
      }
    }
  }
  const scene = new THREE.Scene();
  for (const [mat, gs] of bag.m) {
    const g = mergeGeometries(gs.map((x) => x.index ? x.toNonIndexed() : x), false);
    const mesh = new THREE.Mesh(g, mat); mesh.name = mat.name; scene.add(mesh);
  }
  return { scene, n, s, pillars: n + 1, bayW: s - pw };
}

let lastUrl = null, seq = 0;
async function update() {
  const my = ++seq;
  await ready;
  const fd = new FormData(form);
  const o = {
    length: Math.min(80, Math.max(2, parseFloat(String(fd.get('hossz')).replace(',', '.')) || 10)),
    height: Math.min(2.2, Math.max(0.8, parseFloat(String(fd.get('magassag')).replace(',', '.')) || 1.6)),
    front: fd.get('front'), pillar: fd.get('piller'), base: fd.get('labazat') === 'on', stone: fd.get('szin') || 'barna',
  };
  $('#szinfld').hidden = o.pillar !== 'mko';
  if (o.pillar === 'mko') o.stoneTex = await stoneTex(o.stone);
  const r = build(o);
  const glb = await new GLTFExporter().parseAsync(r.scene, { binary: true });
  if (my !== seq) return;
  if (lastUrl) URL.revokeObjectURL(lastUrl);
  lastUrl = URL.createObjectURL(new Blob([glb], { type: 'model/gltf-binary' }));
  mv.src = lastUrl;
  const near = Math.min(o.length, 8);
  mv.cameraTarget = `${(-o.length / 2 + near / 2).toFixed(2)}m ${(o.height / 2).toFixed(2)}m 0m`;
  mv.cameraOrbit = `-32deg 76deg ${(near * 1.25 + 2).toFixed(1)}m`;
  mv.maxCameraOrbit = `auto auto ${(o.length * 1.6 + 4).toFixed(0)}m`;
  const fmt = (v) => v.toLocaleString('hu-HU', { maximumFractionDigits: 2 });
  info.textContent = `${fmt(o.length)} m hosszú, ${fmt(o.height)} m magas kerítés: ${r.pillars} ${o.pillar === 'acel' ? 'oszlop' : 'pillér'}, ${r.n} mező, egy mező kb. ${fmt(r.bayW)} m.`;
  const q = new URLSearchParams({ front: form.querySelector('[name=front] option:checked').textContent, hossz: String(o.length), magassag: String(o.height) });
  $('#arask').href = 'ajanlatkeres.html?' + q.toString();
}

form.addEventListener('submit', (e) => { e.preventDefault(); update(); });
form.addEventListener('change', () => update());
$('#arstart').addEventListener('click', async () => {
  await update();
  if (mv.canActivateAR) mv.activateAR();
  else $('#arnote').hidden = false;
});
update();
