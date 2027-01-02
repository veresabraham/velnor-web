/* Velnor – 3D kerítésszakasz (WebGL, külső könyvtár nélkül) */
(() => {
  // self-contained WebGL viewer: no outside library, so nothing can fail to load
  const host = document.getElementById('v3d');
  const cv = document.createElement('canvas');
  host.prepend(cv);
  const gl = cv.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: false });
  if (!gl) { host.insertAdjacentHTML('beforeend', '<div class="err">Dieser Browser kann kein 3D anzeigen.</div>'); return; }

  const VS = `attribute vec3 p; attribute vec3 n; attribute vec2 uv;
    uniform mat4 mvp; varying vec3 vn; varying vec2 vuv; varying vec3 vp;
    void main(){ vn=n; vuv=uv; vp=p; gl_Position=mvp*vec4(p,1.0); }`;
  const FS = `precision mediump float; varying vec3 vn; varying vec2 vuv; varying vec3 vp;
    uniform sampler2D tex; uniform float cut; uniform float emit; uniform vec3 sunDir; uniform vec4 lamps[3]; uniform float alpha;
    void main(){
      vec4 c = texture2D(tex, vuv);
      if (c.a < cut) discard;
      vec3 N = normalize(vn);
      float d = max(dot(N, normalize(sunDir)), 0.0);
      float sky = 0.5 + 0.5 * N.y;
      vec3 light = vec3(0.42,0.41,0.40) + vec3(0.18,0.19,0.22)*sky + vec3(0.95,0.86,0.72)*d;
      for (int i=0;i<3;i++){ vec3 L = lamps[i].xyz - vp; float dist=length(L);
        float below = clamp((lamps[i].y - vp.y)/1.2, 0.0, 1.0);
        float fall = lamps[i].w * below * exp(-dist*dist*1.8) * max(dot(N, normalize(L)) , 0.0);
        light += vec3(1.0,0.72,0.4) * fall; }
      vec3 col = mix(c.rgb*light, c.rgb, emit);
      gl_FragColor = vec4(col, c.a*alpha);
    }`;
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw gl.getShaderInfoLog(o); return o; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); gl.useProgram(prog);
  const A = { p: gl.getAttribLocation(prog, 'p'), n: gl.getAttribLocation(prog, 'n'), uv: gl.getAttribLocation(prog, 'uv') };
  const U = {}; ['mvp', 'tex', 'cut', 'emit', 'sunDir', 'lamps', 'alpha'].forEach((k) => U[k] = gl.getUniformLocation(prog, k));
  gl.uniform3f(U.sunDir, 0.45, 0.75, 0.55);

  let dirty = true;
  // ---------- textures ----------
  const mkTex = (src) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 128, 255]));
    const up = (img) => {
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      dirty = true;
    };
    if (typeof src === 'string') { const im = new Image(); im.onload = () => up(im); im.src = src; } else up(src);
    return t;
  };
  const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };
  const flat = (col) => mkTex(canvas(4, 4, (g) => { g.fillStyle = col; g.fillRect(0, 0, 4, 4); }));
  const LINES = [[20,108,200,18],[20,45,470,380],[60,105,165,375],[28,305,600,100],[350,15,545,105],[590,15,630,130],[620,85,705,58],[575,125,700,178],[640,160,695,345],[320,362,670,308]];
  const laser = (wm, hm) => mkTex(canvas(Math.round(wm * 300), Math.round(hm * 300), (g, w, h) => {
    g.fillStyle = '#17171a'; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'destination-out'; g.lineWidth = 0.015 * 300; const m = 0.06 * 300;
    LINES.forEach(([a, b, c, d]) => { g.beginPath(); g.moveTo(m + a / 730 * (w - 2 * m), m + b / 405 * (h - 2 * m)); g.lineTo(m + c / 730 * (w - 2 * m), m + d / 405 * (h - 2 * m)); g.stroke(); });
  }));
  const shade = (hex, f) => { const n = parseInt(hex.slice(1), 16); return 'rgb(' + [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.min(255, Math.round(v * f))).join(',') + ')'; };
  const slats = (wm, hm, horiz, slat, gap, color, wood) => mkTex(canvas(Math.round(wm * 200), Math.round(hm * 200), (g, w, h) => {
    const pitch = (slat + gap) * 200, sp = slat * 200, len = horiz ? h : w;
    for (let q = 0; q < len; q += pitch) {
      const gr = horiz ? g.createLinearGradient(0, q, 0, q + sp) : g.createLinearGradient(q, 0, q + sp, 0);
      gr.addColorStop(0, shade(color, 1.2)); gr.addColorStop(0.15, color); gr.addColorStop(0.85, color); gr.addColorStop(1, shade(color, 0.7));
      g.fillStyle = gr; if (horiz) g.fillRect(0, q, w, sp); else g.fillRect(q, 0, sp, h);
      if (wood) { g.globalAlpha = 0.2; for (let k = 0; k < 12; k++) { g.strokeStyle = k % 2 ? '#3c2412' : '#c48a5a'; g.lineWidth = 1 + (k % 3); g.beginPath();
        if (horiz) { const y = q + ((k * 37) % 100) / 100 * sp; g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + 3, w * 0.6, y - 3, w, y + 1); }
        else { const x = q + ((k * 37) % 100) / 100 * sp; g.moveTo(x, 0); g.bezierCurveTo(x + 3, h * 0.3, x - 3, h * 0.6, x + 1, h); }
        g.stroke(); } g.globalAlpha = 1; }
    }
  }));
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const speckle = (g, w, h, n, cols, size) => { for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; const r = size * (0.4 + rnd()); g.fillRect(rnd() * w, rnd() * h, r, r); } };
  const T = {
    pillar: mkTex('../tex/pillar.jpg'), wall: mkTex('../tex/wall.jpg'), coping: mkTex('../tex/coping.jpg'),
    pillarG: mkTex('../tex/pillar_g.jpg'), wallG: mkTex('../tex/wall_g.jpg'), copingG: mkTex('../tex/coping_g.jpg'),
    steel: flat('#202226'), grass: flat('#556140'), walk: flat('#a4a29c'), glow: flat('#ffd9a0'),
    concrete: mkTex(canvas(256, 256, (g, w, h) => { g.fillStyle = '#9d9a94'; g.fillRect(0, 0, w, h); speckle(g, w, h, 2600, ['#b3b0a9', '#86837d', '#a8a59e', '#77746f'], 2.5); })),
    bolt: flat('#4a4e55'),
    shadow: mkTex(canvas(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 4, 32, 32, 32); r.addColorStop(0, 'rgba(0,0,0,0.5)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }))
  };

  // ---------- geometry ----------
  let batches = [];
  const quad = (list, tex, pts, nrm, uvs, cut = 0, emit = 0) => list.push({ tex, pts, nrm, uvs, cut, emit });
  function box(list, w, h, d, x, y, z, side, top) {
    const x0 = x - w / 2, x1 = x + w / 2, y0 = y - h / 2, y1 = y + h / 2, z0 = z - d / 2, z1 = z + d / 2;
    const uv = [[0, 1], [1, 1], [1, 0], [0, 0]];
    quad(list, side, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], uv);
    quad(list, side, [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], uv);
    quad(list, side, [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], uv);
    quad(list, side, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], uv);
    quad(list, top || side, [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], uv);
  }
  // an infill with real thickness: a 40 mm steel frame round it, and the sheet or slats drawn
  // on both faces of the frame's depth, so from above it reads as a solid element, not paper
  function framedPanel(list, tex, w, h, x, y, thick, z = 0) {
    const f = 0.04, d = Math.max(0.04, thick);
    box(list, w, f, d, x, y + h / 2 - f / 2, z, T.steel);
    box(list, w, f, d, x, y - h / 2 + f / 2, z, T.steel);
    box(list, f, h - 2 * f, d, x - w / 2 + f / 2, y, z, T.steel);
    box(list, f, h - 2 * f, d, x + w / 2 - f / 2, y, z, T.steel);
    const iw = w - 2 * f + 0.004, ih = h - 2 * f + 0.004;
    plane(list, tex, iw, ih, x, y, z + thick / 2, 0.5);
    if (thick > 0.008) plane(list, tex, iw, ih, x, y, z - thick / 2, 0.5);
  }
  function plane(list, tex, w, h, x, y, z, cut) {
    const uv = [[0, 1], [1, 1], [1, 0], [0, 0]];
    quad(list, tex, [[x - w / 2, y - h / 2, z], [x + w / 2, y - h / 2, z], [x + w / 2, y + h / 2, z], [x - w / 2, y + h / 2, z]], [0, 0, 1], uv, cut);
    quad(list, tex, [[x + w / 2, y - h / 2, z - 0.001], [x - w / 2, y - h / 2, z - 0.001], [x - w / 2, y + h / 2, z - 0.001], [x + w / 2, y + h / 2, z - 0.001]], [0, 0, -1], [[1, 1], [0, 1], [0, 0], [1, 0]], cut);
  }
  // the scene stands on a cut-out block of garden, like an architect's section model:
  // lawn and paved walk on top, soil layers on the sides, the concrete foundation showing in the cut
  const SL = { z0: -1.0, z1: 2.0, y0: -0.9, walk: [0.25, 1.85] };
  const slabTex = {};
  function slabTop(wm) {
    return slabTex['top' + wm] = slabTex['top' + wm] || mkTex(canvas(1024, 512, (g, w, h) => {
      g.fillStyle = '#56663a'; g.fillRect(0, 0, w, h);
      speckle(g, w, h, 14000, ['#687b43', '#4a5831', '#7a8d4f', '#3f4b2b'], 2.2);
      const zr = (z) => (z - SL.z0) / (SL.z1 - SL.z0) * h, a = zr(SL.walk[0]), b = zr(SL.walk[1]);
      g.fillStyle = '#7d7a73'; g.fillRect(0, a - 5, w, b - a + 10);
      const px = w / wm, bw = 0.2 * px, bh = 0.1 * px;
      for (let y = a, row = 0; y < b; y += bh, row++) for (let x = (row % 2) * -bw / 2; x < w; x += bw) {
        const t = 0.9 + rnd() * 0.18; g.fillStyle = shade('#a39c8f', t); g.fillRect(x + 1, y + 1, bw - 2, Math.min(bh, b - y) - 2);
      }
    }));
  }
  function slabSide(key, wm, cut) {
    return slabTex[key] = slabTex[key] || mkTex(canvas(512, 256, (g, w, h) => {
      const depth = -SL.y0, py = (m) => m / depth * h;
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#3a2a1d'); gr.addColorStop(0.28, '#4d3726'); gr.addColorStop(0.55, '#6a4e35'); gr.addColorStop(1, '#7a6047');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      speckle(g, w, h, 1800, ['#8a755d', '#2e2118', '#9b8a72', '#5b4330'], 3);
      g.globalAlpha = 0.25; g.fillStyle = '#2a1d14'; for (let i = 0; i < 6; i++) g.fillRect(0, py(0.18 + i * 0.12) + rnd() * 6, w, 2); g.globalAlpha = 1;
      if (cut) { // the walk in section: pavers on a sand bed on compacted gravel
        const u = (z) => cut > 0 ? (SL.z1 - z) / (SL.z1 - SL.z0) * w : (z - SL.z0) / (SL.z1 - SL.z0) * w;
        const x0 = Math.min(u(SL.walk[0]), u(SL.walk[1])), x1 = Math.max(u(SL.walk[0]), u(SL.walk[1]));
        g.fillStyle = '#8d8a80'; g.fillRect(x0, py(0.11), x1 - x0, py(0.2));
        speckle(g, x1 - x0, py(0.2), 500, ['#a9a69c', '#6c6a63', '#c2bfb5'], 3); 
        g.fillStyle = '#cdb98e'; g.fillRect(x0, py(0.06), x1 - x0, py(0.05));
        g.fillStyle = '#b4ad9f'; g.fillRect(x0, 0, x1 - x0, py(0.06));
      }
      g.fillStyle = '#56663a'; g.fillRect(0, 0, w, 5);
    }));
  }
  function slab(list, half) {
    const x0 = -half, x1 = half, { z0, z1, y0 } = SL, y1 = 0, wm = 2 * half, k = 'side' + wm;
    const uv = [[0, 1], [1, 1], [1, 0], [0, 0]];
    quad(list, slabTop(wm), [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], uv);
    quad(list, slabSide(k + 'f', wm, 0), [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], uv);
    quad(list, slabSide(k + 'b', wm, 0), [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], uv);
    quad(list, slabSide(k + 'r', wm, 1), [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], uv);
    quad(list, slabSide(k + 'l', wm, -1), [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], uv);
  }
  // how an infill is held: steel tabs bolted through the panel frame on both faces,
  // on masonry fixed to an anchor plate with two dowel bolts into the pillar
  function fixing(list, faceX, dir, y, z, thick, anchor) {
    const fz = Math.max(0.04, thick) / 2 + 0.002;
    [1, -1].forEach((sd) => {
      box(list, 0.045, 0.035, 0.004, faceX + dir * 0.0225, y, z + sd * fz, T.steel);
      box(list, 0.009, 0.009, 0.004, faceX + dir * 0.032, y, z + sd * (fz + 0.004), T.bolt);
    });
    if (anchor) {
      box(list, 0.004, 0.05, 2 * fz + 0.04, faceX + dir * 0.002, y, z, T.steel);
      [1, -1].forEach((sd) => box(list, 0.004, 0.009, 0.009, faceX + dir * 0.006, y, z + sd * (fz + 0.011), T.bolt));
    }
  }
  const ground = (list, tex, w, d, x, y, z) => quad(list, tex, [[x - w / 2, y, z + d / 2], [x + w / 2, y, z + d / 2], [x + w / 2, y, z - d / 2], [x - w / 2, y, z - d / 2]], [0, 1, 0], [[0, 1], [1, 1], [1, 0], [0, 0]]);
  const panelTex = {};
  let lampPos = [];
  function build(kind) {
    const L = [], blend = [];
    lampPos = [];
    const stone = kind === 'exclusive' || kind === 'premium', half = stone ? 3.0 : 2.54;
    slab(L, half);
    ground(blend, T.shadow, 2 * half + 1.6, 4.4, 0, SL.y0 - 0.002, 0.5);
    ground(blend, T.shadow, 2 * half + 0.6, 1.1, 0, 0.006, 0.05);
    if (kind === 'exclusive' || kind === 'premium') {
      const g = kind === 'premium', pt = g ? T.pillarG : T.pillar, wt = g ? T.wallG : T.wall, ct = g ? T.copingG : T.coping;
      const xs = [-2.8, 0, 2.8];
      box(L, 2 * half + 0.008, 0.79, 0.4, 0, -0.405, 0, T.concrete); // strip foundation, 40 cm wide, to frost depth
      xs.forEach((x) => { box(L, 0.4, 1.4, 0.2, x, 0.7, 0, pt, ct); box(L, 0.46, 0.05, 0.26, x, 1.425, 0, ct); });
      for (let i = 0; i < 2; i++) {
        const cx = (xs[i] + xs[i + 1]) / 2, w = 2.4;
        // pillars use the same 40×20 blocks as the wall, so both share one plane
        const wz = 0;
        box(L, w, 0.4, 0.2, cx, 0.2, wz, wt, ct);
        box(L, w, 0.05, 0.26, cx, 0.425, wz, ct);
        const key = kind + i;
        panelTex[key] = panelTex[key] || (g ? slats(w, 0.9, true, 0.14, 0.012, '#7a4e31', true) : laser(w, 0.9));
        const th = g ? 0.03 : 0.006;
        framedPanel(L, panelTex[key], w - 0.04, 0.9, cx, 0.92, th, wz);
        [0.62, 1.22].forEach((y) => { fixing(L, xs[i] + 0.2, 1, y, wz, th, true); fixing(L, xs[i + 1] - 0.2, -1, y, wz, th, true); });
      }
      if (!g) xs.forEach((x) => { box(L, 0.09, 0.09, 0.05, x, 1.18, 0.125, T.steel); quad(L, T.glow, [[x - 0.03, 1.134, 0.15], [x + 0.03, 1.134, 0.15], [x + 0.03, 1.134, 0.1], [x - 0.03, 1.134, 0.1]], [0, -1, 0], [[0, 1], [1, 1], [1, 0], [0, 0]], 0, 1); lampPos.push([x, 1.12, 0.22, 0.9]); });
    } else {
      const H = 1.6, xs = [-2.5, 0, 2.5];
      xs.forEach((x) => {
        box(L, 0.08, H + 0.04, 0.08, x, (H + 0.04) / 2, 0, T.steel);
        const fx0 = Math.max(-half - 0.004, x - 0.15), fx1 = Math.min(half + 0.004, x + 0.15); // concreted post footing
        box(L, fx1 - fx0, 0.79, 0.3, (fx0 + fx1) / 2, -0.405, 0, T.concrete);
      });
      for (let i = 0; i < 2; i++) {
        const cx = (xs[i] + xs[i + 1]) / 2, w = 2.42, key = kind + i;
        panelTex[key] = panelTex[key] || (kind === 'plus' ? slats(w, H - 0.05, false, 0.14, 0.012, '#7a4e31', true) : slats(w, H - 0.05, true, 0.1, 0.018, '#2a2c31', false));
        const th = kind === 'plus' ? 0.024 : 0.02;
        framedPanel(L, panelTex[key], w, H - 0.05, cx, 0.05 + (H - 0.05) / 2, th);
        [0.35, 1.3].forEach((y) => { fixing(L, xs[i] + 0.04, 1, y, 0, th, false); fixing(L, xs[i + 1] - 0.04, -1, y, 0, th, false); });
        box(L, w, 0.04, 0.04, cx, H - 0.02, 0, T.steel);
        box(L, w, 0.04, 0.04, cx, 0.07, 0, T.steel);
      }
    }
    batches.forEach((b) => gl.deleteBuffer(b.buf));
    batches = [];
    const pack = (list, blended) => {
      const byKey = new Map();
      list.forEach((q) => { const k = q.tex; if (!byKey.has(k)) byKey.set(k, []); byKey.get(k).push(q); });
      byKey.forEach((qs, tex) => {
        const data = [];
        qs.forEach((q) => [0, 1, 2, 0, 2, 3].forEach((i) => data.push(...q.pts[i], ...q.nrm, ...q.uvs[i])));
        const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
        batches.push({ buf, tex, count: data.length / 8, cut: qs[0].cut, emit: qs[0].emit, blended });
      });
    };
    pack(L, false); pack(blend, true);
    const lp = new Float32Array(12); lampPos.forEach((l, i) => lp.set(l, i * 4)); gl.uniform4fv(U.lamps, lp);
    dirty = true;
  }

  // ---------- camera ----------
  const persp = (fov, a, n, f) => { const t = 1 / Math.tan(fov / 2); return [t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]; };
  const look = (e, c) => {
    let z = [e[0] - c[0], e[1] - c[1], e[2] - c[2]]; const zl = Math.hypot(...z); z = z.map((v) => v / zl);
    let x = [z[2], 0, -z[0]]; const xl = Math.hypot(...x); x = x.map((v) => v / xl);
    const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    const d = (a) => -(a[0] * e[0] + a[1] * e[1] + a[2] * e[2]);
    return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, d(x), d(y), d(z), 1];
  };
  const mul = (a, b) => { const o = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) o[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k]; return o; };
  let yaw = 0.55, pitch = 0.3, dist = 8.4, auto = true, idleT = 0;
  // after the visitor lets go, the model starts turning again by itself
  const hold = () => { auto = false; clearTimeout(idleT); idleT = setTimeout(() => { auto = true; }, 2500); };
  const target = [0, 0.15, 0];

  const ptrs = new Map(); let pinch = 0;
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]); hold(); document.getElementById('v3dHint').hidden = true; });
  cv.addEventListener('pointermove', (e) => {
    if (!ptrs.has(e.pointerId)) return;
    const [px, py] = ptrs.get(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) dist = Math.max(2.4, Math.min(11, dist * pinch / d)); pinch = d; }
    else { yaw -= (e.clientX - px) * 0.008; pitch = Math.max(0.02, Math.min(1.35, pitch + (e.clientY - py) * 0.006)); }
    hold(); dirty = true;
  });
  const up = (e) => { ptrs.delete(e.pointerId); pinch = 0; hold(); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', (e) => { /* at the zoom limit the page simply scrolls on */ if ((e.deltaY > 0 && dist >= 11 - 1e-3) || (e.deltaY < 0 && dist <= 2.4 + 1e-3)) return; e.preventDefault(); dist = Math.max(2.4, Math.min(11, dist * (1 + Math.sign(e.deltaY) * 0.08))); hold(); dirty = true; }, { passive: false });

  let visible = true;
  new IntersectionObserver((en) => { const was = visible; visible = en[0].isIntersecting; if (visible && !was) { clearTimeout(idleT); auto = true; } }).observe(host);
  const size = () => { const r = Math.min(2, window.devicePixelRatio || 1); cv.width = Math.round(host.clientWidth * r); cv.height = Math.round(host.clientHeight * r); dirty = true; };
  new ResizeObserver(size).observe(host); size();

  gl.enable(gl.DEPTH_TEST);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  function frame() {
    requestAnimationFrame(frame);
    if (!visible) return;
    const now = performance.now(), dt = Math.min(0.05, (now - (frame.t || now)) / 1000); frame.t = now;
    if (auto) { yaw += dt * 0.32; dirty = true; }
    if (!dirty) return; dirty = false;
    gl.viewport(0, 0, cv.width, cv.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const eye = [target[0] + dist * Math.sin(yaw) * Math.cos(pitch), target[1] + dist * Math.sin(pitch), target[2] + dist * Math.cos(yaw) * Math.cos(pitch)];
    gl.uniformMatrix4fv(U.mvp, false, new Float32Array(mul(persp(0.62, cv.width / cv.height, 0.1, 60), look(eye, target))));
    for (const pass of [false, true]) {
      if (pass) { gl.enable(gl.BLEND); gl.depthMask(false); } else { gl.disable(gl.BLEND); gl.depthMask(true); }
      for (const b of batches) {
        if (b.blended !== pass) continue;
        gl.bindBuffer(gl.ARRAY_BUFFER, b.buf);
        gl.enableVertexAttribArray(A.p); gl.vertexAttribPointer(A.p, 3, gl.FLOAT, false, 32, 0);
        gl.enableVertexAttribArray(A.n); gl.vertexAttribPointer(A.n, 3, gl.FLOAT, false, 32, 12);
        gl.enableVertexAttribArray(A.uv); gl.vertexAttribPointer(A.uv, 2, gl.FLOAT, false, 32, 24);
        gl.bindTexture(gl.TEXTURE_2D, b.tex);
        gl.uniform1f(U.cut, b.cut); gl.uniform1f(U.emit, b.emit); gl.uniform1f(U.alpha, 1);
        gl.drawArrays(gl.TRIANGLES, 0, b.count);
      }
    }
    gl.depthMask(true);
  }

  document.querySelectorAll('#forgasd .chip').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('#forgasd .chip').forEach((c) => c.setAttribute('aria-pressed', c === b ? 'true' : 'false'));
    build(b.dataset.pk);
  }));
  build('exclusive');
  frame();
})();
