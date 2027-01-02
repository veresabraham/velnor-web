/* Velnor – „Nézd meg a saját telkeden”
   A látogató megadja a hosszt, a magasságot és a kerítést; ebből a böngészőben épül fel egy valódi méretű
   3D-modell (glTF), amit a <model-viewer> a telefon kamerájában a földre tesz (Android: WebXR / Scene Viewer,
   iPhone: Quick Look – a USDZ-t itt, a böngészőben készítjük el előre, hogy a gombnyomásra azonnal induljon). */
import * as THREE from 'three';
import { GLTFExporter } from '../../js/vendor/GLTFExporter.js';
import { USDZExporter } from '../../js/vendor/USDZExporter.js';
import { mergeGeometries } from '../../js/vendor/BufferGeometryUtils.js';

const $ = (s) => document.querySelector(s);
const mv = $('#arv');
const form = $('#arform');
const info = $('#arinfo');
const loader = new THREE.TextureLoader();
const tex = (url, srgb = true) => new Promise((res) => loader.load(url, (t) => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; res(t); }, undefined, () => res(null)));

const TEX = {};
const ready = Promise.all([
  tex('../tex/wall_g.jpg').then((t) => (TEX.zsalu = t)),
  tex('../tex/ar_lezer.png').then((t) => { if (t) { t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; } TEX.lezer = t; }),
]);

const stoneCache = {};
const stoneTex = (k) => (stoneCache[k] ||= tex('../tex/modern_' + k + '.jpg'));

const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.6, metalness: 0 }, o));
function materials(o) {
  return {
    antr: std({ name: 'Antracit acél', color: 0x2b2e31, roughness: 0.45, metalness: 0.35 }),
    cap: std({ name: 'Fedlap antracit', color: 0x34373b, roughness: 0.55, metalness: 0.2 }),
    mko: std({ name: 'Modern kő', map: o.stoneTex, color: o.stoneTex ? 0xffffff : 0x9e8a74, roughness: 0.85 }),
    zsalu: std({ name: 'Színezett zsalukő', map: TEX.zsalu, color: TEX.zsalu ? 0xffffff : 0xe4e0d8, roughness: 0.9 }),
    beton: std({ name: 'Beton lábazat', color: 0x8d8b86, roughness: 0.9 }),
    wood: std({ name: 'WPC', color: 0x6e4a31, roughness: 0.7 }),
    teak: std({ name: 'WPC teak', color: 0x8a5d3b, roughness: 0.7 }),
    trapez: std({ name: 'Trapézlemez', color: 0x383b3f, roughness: 0.5, metalness: 0.45, }),
    lezer: std({ name: 'Lézervágott lemez', map: TEX.lezer, color: TEX.lezer ? 0xffffff : 0x24211f, roughness: 0.45, metalness: 0.3, alphaTest: 0.5, transparent: false }),
    antr2: std({ name: 'Antracit lamella', color: 0x2e3135, roughness: 0.5, metalness: 0.3 }),
    wire: std({ name: '3D drót', color: 0x30343a, roughness: 0.45, metalness: 0.4 }),
  };
}

// collect geometries per material, merge at the end (few draw calls, small file)
// Egyoldalú felületek (lemezek) hátoldala: tükrözött másolat, fordított normálissal.
// Az iPhone (USDZ / Quick Look) nem ismeri a kétoldalas anyagot, ezért a hátoldalt külön lapként adjuk hozzá.
function withBack(g) {
  const a = g.index ? g.toNonIndexed() : g.clone(), b = a.clone();
  for (const name of ['position', 'normal', 'uv']) {
    const at = b.attributes[name]; if (!at) continue;
    for (let i = 0; i < at.count; i += 3) for (let k = 0; k < at.itemSize; k++) {   // háromszög 2. és 3. csúcsa felcserélve
      const t = at.array[(i + 1) * at.itemSize + k]; at.array[(i + 1) * at.itemSize + k] = at.array[(i + 2) * at.itemSize + k]; at.array[(i + 2) * at.itemSize + k] = t;
    }
  }
  const n = b.attributes.normal; for (let i = 0; i < n.array.length; i++) n.array[i] = -n.array[i];
  return mergeGeometries([a, b], false);
}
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
function seg(bag, mat, x, ya, za, yb, zb) {
  const len = Math.hypot(yb - ya, zb - za), g = new THREE.BoxGeometry(0.005, len, 0.005);
  g.rotateX(Math.atan2(zb - za, yb - ya)); g.translate(x, (ya + yb) / 2, (za + zb) / 2); bag.add(mat, g);
}
function plane(bag, mat, w, h, cx, cy, cz, ur, vr) {
  const g = new THREE.PlaneGeometry(w, h); const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ur, uv.getY(i) * vr);
  g.translate(cx, cy, cz); bag.add(mat, withBack(g));
}
function trapezSheet(bag, mat, x0, x1, y0, y1, z) {
  // T18 kerítés-trapézlemez: 137,5 mm-es bordaosztás, 18 mm bordamagasság, egyenes élek, lapos (nem lekerekített) felületek
  const P = 0.1375, H = 0.018, prof = [[0, 0], [0.072, 0], [0.084, H], [0.1255, H], [0.1375, 0]];
  const pts = [];
  for (let base = x0; base < x1 - 1e-6; base += P)
    for (const [dx, dz] of prof) { const x = base + dx; if (x > x1 + 1e-6) break; pts.push([x, z + dz]); }
  if (pts[pts.length - 1][0] < x1 - 1e-4) pts.push([x1, pts[pts.length - 1][1]]);
  const pos = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [xa, za] = pts[i], [xb, zb] = pts[i + 1];
    if (xb - xa < 1e-5) continue;
    pos.push(xa, y0, za, xb, y0, zb, xa, y1, za,  xa, y1, za, xb, y0, zb, xb, y1, zb);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(pos.length / 3 * 2).fill(0), 2));
  g.computeVertexNormals();          // nem indexelt: minden lap saját normálist kap, éles bordák
  bag.add(mat, withBack(g));
}


// ---- modern kő: valódi, egész kövekből rakott pillér és lábazat ----
// Egy kő 40 cm hosszú, 20 cm magas, 20 cm mély; a pillér és a lábazat alapból egy kő mély (20 cm). A színes textúra (0,8 × 0,8 m) 4 sorban 2-2 követ mutat;
// ezekből a teljes kövekből választunk egyet-egyet minden kőhöz, hogy ne ismétlődjön.
const BLK_L = 0.4, BLK_H = 0.2;
const CROPS = [[0, 0], [512, 0], [256, 256], [0, 512], [512, 512], [256, 768]];   // bal felső sarok px-ben, 512 × 256 px-es kő
const hash = (a, b) => { let h = (a * 73856093) ^ (b * 19349663); h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0); };
function stone(bag, mat, x0, x1, y0, y1, z0, z1, crop, f0, f1) {
  // f0..f1: a kő hosszának melyik része látszik elöl (vágott kőnél kevesebb)
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const [cx, cy] = crop, p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  const U = (t) => (cx + t * 512) / 1024, V = (t) => 1 - (cy + 256 - t * 256) / 1024;
  for (let i = 0; i < p.count; i++) {
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i));
    const ty = (p.getY(i) - y0) / (y1 - y0);
    let tu;
    if (nx > 0.5) tu = (p.getZ(i) - z0) / BLK_L;                                  // oldallap: a kő 20 cm-es vége
    else if (ny > 0.5) {                                                            // alsó és felső lap: itt is látszanak a fugák
      tu = (p.getX(i) - x0) / (x1 - x0);
      uv.setXY(i, U(f0 + tu * (f1 - f0)), V((p.getZ(i) - z0) / BLK_H)); continue;
    }
    else tu = f0 + ((p.getX(i) - x0) / (x1 - x0)) * (f1 - f0);
    uv.setXY(i, U(tu), V(ty));
  }
  bag.add(mat, g);
}
function stonePillar(bag, mat, x, from, courses, pw, pd, seed) {
  for (let c = from; c < courses; c++)
    stone(bag, mat, x - pw / 2, x + pw / 2, c * BLK_H, (c + 1) * BLK_H, -pd / 2, pd / 2, CROPS[hash(seed, c) % CROPS.length], 0, 1);
}
function stoneWall(bag, mat, a, b, courses, d, seed) {
  for (let c = 0; c < courses; c++) {
    let x = a - (c % 2 ? BLK_L / 2 : 0), k = 0;                                    // kötésben rakva: minden második sor fél kővel eltolva
    while (x < b - 1e-6) {
      const s0 = Math.max(x, a), s1 = Math.min(x + BLK_L, b);
      if (s1 - s0 > 0.005) stone(bag, mat, s0, s1, c * BLK_H, (c + 1) * BLK_H, -d / 2, d / 2, CROPS[hash(seed * 31 + c, k) % CROPS.length], (s0 - x) / BLK_L, (s1 - x) / BLK_L);
      x += BLK_L; k++;
    }
  }
}

// ---- kerítésmező kitöltése (a mezőkben és a kapuszárnyakban is ugyanaz) ----
function infill(bag, M, type, a, b, y0, y1) {
  const w = b - a, cx = (a + b) / 2, h = y1 - y0, cy = (y0 + y1) / 2;
  const rail = (yy) => box(bag, M.antr, w, 0.04, 0.04, cx, yy, 0);
  switch (type) {
    case 'lec': {   // fém kerítésléc 8 cm, 2 cm hézag, két vízszintes tartóra csavarozva
      rail(y0 + 0.15); rail(y1 - 0.15);
      const k = Math.max(1, Math.floor((w + 0.02) / 0.1)); const off = (w - (k * 0.1 - 0.02)) / 2;
      for (let j = 0; j < k; j++) box(bag, M.antr, 0.08, h, 0.015, a + off + j * 0.1 + 0.04, cy, 0.0275);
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
      trapezSheet(bag, M.trapez, a + 0.005, b - 0.005, y0, y1, 0.022);
      box(bag, M.antr, w - 0.01, 0.03, 0.05, cx, y1 - 0.01, 0.03);   // felső U-záróprofil
      break;
    }
    case 'lamella': { // Classic: vízszintes fém lamella keretben: 13 cm-es lécek, 2 cm hézag
      box(bag, M.antr, 0.04, h, 0.04, a + 0.03, cy, 0); box(bag, M.antr, 0.04, h, 0.04, b - 0.03, cy, 0);
      box(bag, M.antr, w - 0.02, 0.04, 0.04, cx, y1 - 0.02, 0); box(bag, M.antr, w - 0.02, 0.04, 0.04, cx, y0 + 0.02, 0);
      const k = Math.max(1, Math.floor((h - 0.08 + 0.02) / 0.15)), gap = (h - 0.08 - k * 0.13) / Math.max(1, k - 1);
      for (let j = 0; j < k; j++) box(bag, M.antr2, w - 0.1, 0.13, 0.018, cx, y0 + 0.04 + 0.065 + j * (0.13 + gap), 0);
      break;
    }
    case '3d': {    // 3D táblás kerítés: drótháló, 5 cm-es függőleges és 20 cm-es vízszintes osztás, V-hajlításokkal
      const r = 0.0025, bends = h >= 1.9 ? 4 : h >= 1.4 ? 3 : 2, bh = 0.1, bd = 0.045;
      const bc = Array.from({ length: bends }, (_, q) => y0 + (h * (q + 0.5)) / bends);
      const wires = Math.max(2, Math.round((w - 0.04) / 0.05) + 1), dx = (w - 0.04) / (wires - 1);
      for (let q = 0; q < wires; q++) {
        const x = a + 0.02 + q * dx; let yy = y0;
        for (const c of bc) {
          box(bag, M.wire, r * 2, c - bh / 2 - yy, r * 2, x, (yy + c - bh / 2) / 2, 0);
          seg(bag, M.wire, x, c - bh / 2, 0, c, bd); seg(bag, M.wire, x, c, bd, c + bh / 2, 0);
          yy = c + bh / 2;
        }
        box(bag, M.wire, r * 2, y1 - yy, r * 2, x, (yy + y1) / 2, 0);
      }
      for (let yy = y0 + 0.02; yy <= y1 + 1e-6; yy += 0.2) {
        const c = bc.find((c) => Math.abs(c - yy) < bh / 2);
        box(bag, M.wire, w - 0.02, r * 2.4, r * 2.4, cx, yy, c === undefined ? 0 : bd * (1 - Math.abs(c - yy) / (bh / 2)));
      }
      break;
    }
  }
}

// egy Bag tartalmából összevont hálók egy csoportba
function meshes(bag, parent) {
  for (const [mat, gs] of bag.m) {
    const g = mergeGeometries(gs.map((x) => x.index ? x.toNonIndexed() : x), false);
    const mesh = new THREE.Mesh(g, mat); mesh.name = mat.name; parent.add(mesh);
  }
}

// kapuszárny: keret + ugyanaz a kitöltés, mint a kerítésen; a helyi origó a zsanér/indulási pont
function leaf(M, type, len, y0, y1, name, tail = 0) {
  const bag = Bag(), g = new THREE.Group(); g.name = name;
  const h = y1 - y0, cy = (y0 + y1) / 2;
  box(bag, M.antr, 0.05, h, 0.05, 0.025, cy, 0); box(bag, M.antr, 0.05, h, 0.05, len - 0.025, cy, 0);        // keret
  box(bag, M.antr, len, 0.05, 0.05, len / 2, y1 - 0.025, 0); box(bag, M.antr, len + tail, 0.06, 0.06, (len + tail) / 2, y0 + 0.03, 0);
  infill(bag, M, type, 0.05, len - 0.05, y0 + 0.06, y1 - 0.05);
  if (tail) {   // tolókapu ellensúly-farka: alsó gerenda + ferde merevítő a szárny mögött
    const d = Math.hypot(tail, h - 0.1), ang = Math.atan2(h - 0.1, tail);
    const gg = new THREE.BoxGeometry(d, 0.04, 0.04); gg.rotateZ(-ang); gg.translate(len + tail / 2, y0 + 0.06 + (h - 0.1) / 2, 0); bag.add(M.antr, gg);
    box(bag, M.antr, 0.05, h, 0.05, len + 0.025, cy, 0);
  }
  meshes(bag, g);
  return g;
}

export function build(o) {
  const M = materials(o), bag = Bag(), scene = new THREE.Scene();
  const L = o.length;
  // modern kőnél a magasság egész kövekből jön ki (20 cm-es sorok); a fedlap ezen felül van
  const H = o.pillar === 'mko' ? Math.max(4, Math.round(o.height / BLK_H)) * BLK_H : o.height;
  const stone = o.pillar !== 'acel';
  const pw = stone ? 0.4 : 0.08;          // pillér szélessége (utca felől)
  const pd = stone ? 0.2 : 0.08;          // pillér és lábazat mélysége: alapból 20 cm
  const gpw = stone ? 0.4 : 0.12;         // kapuoszlop: acélnál erősebb (12 cm) zártszelvény
  const pm = o.pillar === 'mko' ? M.mko : o.pillar === 'zsalu' ? M.zsalu : M.antr;
  const pUV = o.pillar === 'mko' ? [0.8, 0.8] : o.pillar === 'zsalu' ? [2.4, 0.4] : null;
  const hb = o.base ? (stone ? (H >= 1.4 ? 0.6 : 0.4) : 0.3) : 0;
  const bm = stone ? pm : M.beton;

  // kiosztás balról jobbra: [kiskapu] [nagykapu] kerítésmezők
  const pillars = [];   // { x, w, fence: a kerítés oldalán áll-e (ott fut alatta a lábazat) }
  const gates = [];     // { kind, a, b }
  let cur = -L / 2;     // a következő pillér bal széle
  const addPillar = (w, fence) => { pillars.push({ x: cur + w / 2, w, fence }); cur += w; };
  if (o.small) { addPillar(gpw, false); gates.push({ kind: 'small', a: cur, b: cur + o.smallW }); cur += o.smallW; }
  if (o.big !== 'nincs') { addPillar(gpw, false); gates.push({ kind: o.big, a: cur, b: cur + o.bigW }); cur += o.bigW; }
  const fenceStart = cur;
  const rest = L / 2 - fenceStart;                 // ennyi marad a kerítésmezőknek (pillérekkel)
  if (gates.length && rest < pw + 1.0) return { error: `Including the gates you need at least ${(L - rest + pw + 1).toLocaleString(document.documentElement.lang || 'hu', { maximumFractionDigits: 1 })} m of length.` };
  const n = Math.max(1, Math.round((rest - pw) / (2.5 + pw)));
  const s = (rest - pw) / n;
  for (let i = 0; i <= n; i++) pillars.push({ x: fenceStart + pw / 2 + i * s, w: i === 0 && gates.length ? Math.max(pw, gpw) : pw, fence: true });
  const baseCourses = Math.round(hb / BLK_H);

  // modern kő lábazat: végigfut a kerítésoldali pillérek alatt is, kötésben rakva
  if (o.pillar === 'mko' && o.base) stoneWall(bag, pm, fenceStart, L / 2, baseCourses, pd, 101);
  pillars.forEach((p, i) => {
    if (o.pillar === 'mko') {
      stonePillar(bag, pm, p.x, o.base && p.fence ? baseCourses : 0, Math.round(H / BLK_H), p.w, pd, i + 1);
      box(bag, M.cap, p.w + 0.08, 0.05, pd + 0.08, p.x, H + 0.025, 0);
    } else if (stone) {
      box(bag, pm, p.w, H, pd, p.x, H / 2, 0, pUV);
      box(bag, M.cap, p.w + 0.08, 0.05, pd + 0.08, p.x, H + 0.025, 0);
    } else {
      box(bag, M.antr, p.w, H, p.w, p.x, H / 2, 0);
      box(bag, M.antr, p.w + 0.02, 0.01, p.w + 0.02, p.x, H + 0.005, 0);
    }
  });
  // kerítésmezők
  const fp = pillars.filter((p) => p.fence);
  for (let i = 0; i < fp.length - 1; i++) {
    const a = fp[i].x + fp[i].w / 2, b = fp[i + 1].x - fp[i + 1].w / 2, w = b - a, cx = (a + b) / 2;
    if (o.base) {
      if (o.pillar !== 'mko') box(bag, bm, w, hb, stone ? pd : 0.2, cx, hb / 2, 0, stone ? pUV : null);
      if (stone) box(bag, M.cap, w, 0.05, pd + 0.08, cx, hb + 0.025, 0);   // a lábazat fedlapja 4 cm-t lóg ki
    }
    const y0 = o.base ? hb + (stone ? 0.07 : 0.04) : 0.06;
    infill(bag, M, o.front, a, b, y0, H - 0.02);
  }
  meshes(bag, scene);

  // kapuk: mozgatható csoportok + nyitás animáció
  const tracks = [], T = 3;
  const gy0 = 0.05, gy1 = H - 0.02, gap = 0.015;
  for (const g of gates) {
    const W = g.b - g.a;
    if (g.kind === 'small' || g.kind === 'nyilo') {
      const two = g.kind === 'nyilo', lw = two ? W / 2 - gap * 1.5 : W - gap * 2;
      const parts = two ? [['L', g.a + gap, 1], ['R', g.b - gap, -1]] : [['L', g.a + gap, 1]];
      for (const [side, hx, dir] of parts) {
        const lf = leaf(M, o.front, lw, gy0, gy1, (g.kind === 'small' ? 'Side gate' : 'Main gate') + side);
        const grp = new THREE.Group(); grp.name = lf.name + '_zsaner'; grp.position.set(hx, 0, 0);
        // jobb szárny tükrözve, zsanér a jobb oldalon
        if (dir < 0) { lf.traverse((m) => { if (m.isMesh) { m.geometry = m.geometry.clone(); m.geometry.scale(-1, 1, 1); flipWinding(m.geometry); } }); }
        grp.add(lf); scene.add(grp);
        const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), dir * Math.PI / 2 * 0.95);
        tracks.push({ node: grp, open: () => grp.quaternion.copy(q1), close: () => grp.quaternion.copy(q0),
          track: (t0, t1) => new THREE.QuaternionKeyframeTrack(grp.name + '.quaternion', [0, T], [...(t0 ? q1 : q0).toArray(), ...(t0 ? q0 : q1).toArray()]) });
      }
    } else if (g.kind === 'tolo') {
      // tolókapu: a kerítés belső oldalán fut, nyitáskor a kerítés mögé csúszik
      const z = -(pd / 2 + 0.06), tail = W * 0.4;
      const lf = leaf(M, o.front, W + 0.1, gy0, gy1, 'Tolokapu', tail);
      const grp = new THREE.Group(); grp.name = 'Tolokapu_sin'; grp.position.set(g.a - 0.05, 0, z);
      grp.add(lf); scene.add(grp);
      const p0 = grp.position.clone(), p1 = p0.clone().add(new THREE.Vector3(W, 0, 0));
      tracks.push({ node: grp, open: () => grp.position.copy(p1), close: () => grp.position.copy(p0),
        track: (t0) => new THREE.VectorKeyframeTrack(grp.name + '.position', [0, T], [...(t0 ? p1 : p0).toArray(), ...(t0 ? p0 : p1).toArray()]) });
    }
  }
  const clips = tracks.length ? [
    new THREE.AnimationClip('Nyitas', T, tracks.map((t) => t.track(false))),
    new THREE.AnimationClip('Zaras', T, tracks.map((t) => t.track(true))),
  ] : [];
  const setOpen = (v) => { tracks.forEach((t) => (v ? t.open() : t.close())); scene.updateMatrixWorld(true); };
  return { scene, clips, setOpen, hasGates: gates.length > 0, n, s, pillars: pillars.length, bayW: s - pw, H, courses: Math.round(H / BLK_H), baseCourses };
}
function flipWinding(g) {
  const a = g.attributes.position; if (g.index) return;
  for (const name of ['position', 'normal', 'uv']) {
    const at = g.attributes[name]; if (!at) continue;
    for (let i = 0; i < at.count; i += 3) for (let k = 0; k < at.itemSize; k++) {
      const t = at.array[(i + 1) * at.itemSize + k]; at.array[(i + 1) * at.itemSize + k] = at.array[(i + 2) * at.itemSize + k]; at.array[(i + 2) * at.itemSize + k] = t;
    }
  }
}

let lastUrl = null, lastUsdz = null, seq = 0, gatesOpen = false, current = null, opt = null;
const num = (v, d, lo, hi) => Math.min(hi, Math.max(lo, parseFloat(String(v).replace(',', '.')) || d));
async function update() {
  const my = ++seq;
  await ready;
  const fd = new FormData(form);
  const o = {
    length: num(fd.get('hossz'), 10, 2, 80), height: num(fd.get('magassag'), 1.6, 0.8, 2.2),
    front: fd.get('front'), pillar: fd.get('piller'), base: fd.get('labazat') === 'on', stone: fd.get('szin') || 'barna',
    small: fd.get('kiskapu') === 'on', smallW: num(fd.get('kiskapuW'), 1, 0.8, 1.5),
    big: fd.get('nagykapu') || 'nincs', bigW: num(fd.get('nagykapuW'), 3.5, 2.5, 6),
  };
  $('#szinfld').hidden = o.pillar !== 'mko';
  $('#kiskapuWfld').hidden = !o.small;
  $('#nagykapuWfld').hidden = o.big === 'nincs';
  if (o.pillar === 'mko') o.stoneTex = await stoneTex(o.stone);
  const r = build(o);
  if (r.error) { if (my === seq) { info.textContent = r.error; $('#arstart').disabled = true; } return; }
  $('#arstart').disabled = false;
  r.setOpen(false);
  const glb = await new GLTFExporter().parseAsync(r.scene, { binary: true, animations: r.clips });
  if (my !== seq) return;
  current = r; opt = o; gatesOpen = false;
  if (lastUrl) URL.revokeObjectURL(lastUrl);
  lastUrl = URL.createObjectURL(new Blob([glb], { type: 'model/gltf-binary' }));
  mv.src = lastUrl;
  $('#gatebtn').hidden = !r.hasGates; $('#gatebtn').textContent = 'Open the gates';
  $('#argate').classList.toggle('on', r.hasGates); $('#argate').textContent = 'Open the gates';
  await makeUsdz(my);
  const near = Math.min(o.length, 8);
  mv.cameraTarget = `${(-o.length / 2 + near / 2).toFixed(2)}m ${(o.height / 2).toFixed(2)}m 0m`;
  mv.cameraOrbit = `-32deg 76deg ${(near * 1.25 + 2).toFixed(1)}m`;
  mv.maxCameraOrbit = `auto auto ${(o.length * 1.6 + 4).toFixed(0)}m`;
  const fmt = (v) => v.toLocaleString(document.documentElement.lang || 'hu', { maximumFractionDigits: 2 });
  const gateTxt = [o.small ? `${fmt(o.smallW)} m side gate` : '', o.big !== 'nincs' ? `${fmt(o.bigW)} m ${o.big === 'tolo' ? 'sliding gate' : 'double-leaf swing gate'}` : ''].filter(Boolean).join(' and ');
  info.textContent = (o.pillar === 'mko' && Math.abs(r.H - o.height) > 0.001 ? `Modern stone is laid in 20 cm courses, so we used a height of ${fmt(r.H)} m. ` : '') + `${fmt(o.length)} m long, ${fmt(r.H)} m high fence${gateTxt ? ' (including a ' + gateTxt + ')' : ''}: ${r.n} fence bays, each about ${fmt(r.bayW)} m.` + (o.pillar === 'mko' ? ` Per pillar: ${r.courses} stones${o.base ? `, base wall ${r.baseCourses} courses` : ''}, capped on top.` : '');
  const q = new URLSearchParams({ front: form.querySelector('[name=front] option:checked').textContent, hossz: String(o.length), magassag: String(o.height) });
  if (gateTxt) q.set('kapu', gateTxt);
  $('#arask').href = 'ajanlatkeres.html?' + q.toString();
}
// iPhone: a USDZ-t előre elkészítjük (a kapuk aktuális állásában), így a gombnyomásra azonnal megnyílik
async function makeUsdz(my) {
  if (!current) return;
  current.setOpen(gatesOpen);
  const data = await new USDZExporter().parse(current.scene, { quickLookCompatible: true });
  if (my !== undefined && my !== seq) return;
  if (lastUsdz) URL.revokeObjectURL(lastUsdz);
  lastUsdz = URL.createObjectURL(new Blob([data], { type: 'model/vnd.usdz+zip' }));
  mv.iosSrc = lastUsdz;
}
// kapunyitás: a 3D nézetben és Androidon a kamerás nézetben is lejátssza; iPhone-on a következő megnyitáskor már nyitott kapuval jelenik meg
async function toggleGates() {
  if (!current || !current.hasGates) return;
  gatesOpen = !gatesOpen;
  mv.animationName = gatesOpen ? 'Nyitas' : 'Zaras';
  mv.currentTime = 0;
  mv.play({ repetitions: 1 });
  $('#gatebtn').textContent = gatesOpen ? 'Close the gates' : 'Open the gates';
  const fab = $('#argate'); if (fab) fab.textContent = $('#gatebtn').textContent;
  await makeUsdz();
}

form.addEventListener('submit', (e) => { e.preventDefault(); update(); });
form.addEventListener('input', (e) => { if (e.target.type === 'number') { clearTimeout(form._t); form._t = setTimeout(update, 600); } });
// A 3D táblás kerítés rendszerként, saját acél oszloppal kapható: kőpillérrel nem választható
function syncSystem(changed) {
  const f = form.elements.front, pl = form.elements.piller;
  if (changed === f && f.value === '3d') pl.value = 'acel';
  if (changed === pl && pl.value !== 'acel' && f.value === '3d') f.value = 'lec';
  [...pl.options].forEach((op) => { op.disabled = f.value === '3d' && op.value !== 'acel'; });
  $('#sysnote').hidden = f.value !== '3d';
}
form.addEventListener('change', (e) => { syncSystem(e.target); update(); });
// a modell már kész: a gombnyomás azonnal indítja a kamerát (nem várunk újraépítésre, különben az iPhone üres fájlt nyit)
$('#arstart').addEventListener('click', () => {
  if (mv.canActivateAR && mv.loaded) mv.activateAR();
  else if (!mv.canActivateAR) $('#arnote').hidden = false;
});
$('#gatebtn').addEventListener('click', toggleGates);
$('#argate')?.addEventListener('click', toggleGates);
// előválasztás a linkből, pl. telek.html?front=lamella&piller=acel&labazat=0 (Classic csomag)
{
  const q = new URLSearchParams(location.search), F = form.elements;
  if (q.get('front') && [...F.front.options].some((op) => op.value === q.get('front'))) F.front.value = q.get('front');
  if (q.get('piller') && [...F.piller.options].some((op) => op.value === q.get('piller'))) F.piller.value = q.get('piller');
  if (q.get('labazat') === '0') F.labazat.checked = false;
  if (q.get('hossz')) F.hossz.value = q.get('hossz');
  if (q.get('magassag')) F.magassag.value = q.get('magassag');
  if (q.get('kiskapu') === '1') F.kiskapu.checked = true;
  if (['nyilo', 'tolo'].includes(q.get('nagykapu'))) F.nagykapu.value = q.get('nagykapu');
  syncSystem(F.front);
}
update();
