/* pressure.js: Luftdruckfeld, Isobaren, Hoch/Tief und Windstroemung auf einer Leaflet-Karte.
   Daten: grid.json (siehe fetch_grid.py). Keine weiteren Abhaengigkeiten. */
(function (root) {
'use strict';

const STOPS = [[975,'#6a2c91'],[990,'#3a5fb0'],[1003,'#3c9fb5'],[1013,'#58a77a'],[1022,'#c9c15a'],[1032,'#e0873a'],[1045,'#c0392b']];
const RGB = STOPS.map(([p, h]) => [p, parseInt(h.slice(1,3),16), parseInt(h.slice(3,5),16), parseInt(h.slice(5,7),16)]);

function colorAt(p) {
  if (p <= RGB[0][0]) return [RGB[0][1], RGB[0][2], RGB[0][3]];
  for (let i = 1; i < RGB.length; i++) {
    if (p <= RGB[i][0]) {
      const a = RGB[i-1], b = RGB[i], t = (p - a[0]) / (b[0] - a[0]);
      return [a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t, a[3]+(b[3]-a[3])*t];
    }
  }
  const l = RGB[RGB.length-1];
  return [l[1], l[2], l[3]];
}

/* ---- Interpolation ---- */
function cr(p0, p1, p2, p3, t) {
  return p1 + 0.5*t*(p2 - p0 + t*(2*p0 - 5*p1 + 4*p2 - p3 + t*(3*(p1 - p2) + p3 - p0)));
}
function sampleCubic(a, nx, ny, x, y) {
  x = Math.max(0, Math.min(nx-1, x)); y = Math.max(0, Math.min(ny-1, y));
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const c = [0, 0, 0, 0];
  for (let dj = -1; dj <= 2; dj++) {
    const j = Math.max(0, Math.min(ny-1, iy+dj)) * nx;
    const i0 = Math.max(0, Math.min(nx-1, ix-1)), i1 = Math.max(0, Math.min(nx-1, ix));
    const i2 = Math.max(0, Math.min(nx-1, ix+1)), i3 = Math.max(0, Math.min(nx-1, ix+2));
    c[dj+1] = cr(a[j+i0], a[j+i1], a[j+i2], a[j+i3], fx);
  }
  return cr(c[0], c[1], c[2], c[3], fy);
}
function bilinear(a, nx, ny, x, y) {
  const ix = Math.max(0, Math.min(nx-2, Math.floor(x))), iy = Math.max(0, Math.min(ny-2, Math.floor(y)));
  const fx = Math.max(0, Math.min(1, x-ix)), fy = Math.max(0, Math.min(1, y-iy)), k = iy*nx + ix;
  return (a[k]*(1-fx) + a[k+1]*fx)*(1-fy) + (a[k+nx]*(1-fx) + a[k+nx+1]*fx)*fy;
}
function blendInto(G, t, out) {
  const n = G.p.length, N = G.nx*G.ny;
  t = Math.max(0, Math.min(n-1, t));
  const i = Math.min(Math.max(n-2, 0), Math.floor(t)), j = Math.min(n-1, i+1), f = n > 1 ? t - i : 0;
  for (const key of ['p', 'u', 'v']) {
    const A = G[key][i], B = G[key][j], O = out[key];
    for (let q = 0; q < N; q++) O[q] = A[q] + (B[q] - A[q]) * f;
  }
}

/* ---- Isolinien (marching squares) ---- */
const EDGES = {1:[[3,0]],2:[[0,1]],3:[[3,1]],4:[[1,2]],5:[[3,0],[1,2]],6:[[0,2]],7:[[3,2]],
  8:[[2,3]],9:[[0,2]],10:[[0,1],[2,3]],11:[[1,2]],12:[[1,3]],13:[[0,1]],14:[[3,0]]};
function contours(F, nx, ny, level) {
  const segs = [];
  for (let j = 0; j < ny-1; j++) for (let i = 0; i < nx-1; i++) {
    const v0 = F[j*nx+i], v1 = F[j*nx+i+1], v2 = F[(j+1)*nx+i+1], v3 = F[(j+1)*nx+i];
    const c = (v0 >= level ? 1 : 0) | (v1 >= level ? 2 : 0) | (v2 >= level ? 4 : 0) | (v3 >= level ? 8 : 0);
    if (c === 0 || c === 15) continue;
    const e = [
      [i + (level-v0)/(v1-v0), j],
      [i+1, j + (level-v1)/(v2-v1)],
      [i + (level-v3)/(v2-v3), j+1],
      [i, j + (level-v0)/(v3-v0)]
    ];
    for (const [a, b] of EDGES[c]) segs.push([e[a][0], e[a][1], e[b][0], e[b][1]]);
  }
  return segs;
}

/* ---- Hoch/Tief: lokale Extrema ---- */
function extrema(F, nx, ny, R, M, hiMin, loMax) {
  const out = [];
  for (let j = M; j < ny-M; j++) for (let i = M; i < nx-M; i++) {
    const idx = j*nx + i, v = F[idx];
    let isMax = v >= hiMin, isMin = v <= loMax;
    if (!isMax && !isMin) continue;
    for (let dj = -R; dj <= R && (isMax || isMin); dj++) {
      const jj = j + dj;
      if (jj < 0 || jj >= ny) continue;
      for (let di = -R; di <= R; di++) {
        const ii = i + di;
        if (ii < 0 || ii >= nx || (!di && !dj)) continue;
        const k = jj*nx + ii, w = F[k];
        if (isMax && (w > v || (w === v && k < idx))) isMax = false;
        if (isMin && (w < v || (w === v && k < idx))) isMin = false;
        if (!isMax && !isMin) break;
      }
    }
    if (isMax) out.push({i, j, v, type: 'H'});
    else if (isMin) out.push({i, j, v, type: 'L'});
  }
  return out;
}

/* ---- Karten-Ansicht ---- */
class PressureView {
  constructor(map, opts) {
    this.map = map;
    this.opts = Object.assign({hl: ['H', 'L'], interval: 4, frameMs: 1500, speedScale: 0.22, maxAge: 90}, opts || {});
    this.pane = map.createPane ? map.createPane('pv') : map.getContainer();
    if (this.pane.style) this.pane.style.zIndex = 250;
    const mk = () => {
      const c = document.createElement('canvas');
      c.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;transition:opacity .2s;opacity:0';
      this.pane.appendChild(c);
      return c;
    };
    this.cf = mk(); this.cp = mk();
    this.low = document.createElement('canvas');
    this.t = 0; this.active = false; this.playing = false; this.G = null; this.onTick = null;
    this._dirty = false; this._lastField = 0; this._last = 0; this._raf = 0;
    map.on('zoomstart', () => { this.cf.style.opacity = 0; this.cp.style.opacity = 0; });
    map.on('moveend zoomend resize', () => { if (this.active) this._layout(); });
  }

  setData(g, keepT) {
    const f32 = a => Float32Array.from(a);
    const m = g.meta;
    this.G = {nx: m.nx, ny: m.ny, lat0: m.lat0, dlat: m.dlat, lon0: m.lon0, dlon: m.dlon,
      p: g.p.map(f32), u: g.u.map(f32), v: g.v.map(f32), times: g.times || []};
    const N = m.nx * m.ny;
    this.cur = {p: new Float32Array(N), u: new Float32Array(N), v: new Float32Array(N)};
    this.frames = this.G.p.length;
    this.t = keepT ? Math.min(this.t, this.frames - 1) : 0;
    blendInto(this.G, this.t, this.cur);
    if (this.active) this._layout();
  }

  show() { this.active = true; this._layout(); this._start(); }
  hide() { this.active = false; this.pause(); cancelAnimationFrame(this._raf); this._raf = 0;
    this.cf.style.opacity = 0; this.cp.style.opacity = 0; }
  play() { this.playing = true; }
  pause() { this.playing = false; }
  setTime(t) {
    this.t = t;
    if (!this.G) return;
    blendInto(this.G, t, this.cur);
    this._dirty = true;
  }
  redraw() { if (this.active) this._drawField(); }

  /* Projektion (Web-Mercator, Kachelgroesse 256) */
  _geom() {
    const map = this.map, sc = 256 * Math.pow(2, map.getZoom()), b = map.getPixelBounds();
    this.sc = sc; this.ox = b.min.x; this.oy = b.min.y;
  }
  _ll2px(lat, lon) {
    const s = Math.sin(lat * Math.PI / 180);
    return [(lon + 180) / 360 * this.sc - this.ox,
            (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * this.sc - this.oy];
  }

  _layout() {
    const G = this.G, map = this.map, s = map.getSize(), w = s.x, h = s.y;
    if (!G || !w || !h) return;
    this._geom();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = w; this.h = h; this.dpr = dpr;
    const tl = map.containerPointToLayerPoint ? map.containerPointToLayerPoint([0, 0]) : {x: 0, y: 0};
    for (const c of [this.cf, this.cp]) {
      c.style.width = w + 'px'; c.style.height = h + 'px';
      c.style.transform = 'translate3d(' + tl.x + 'px,' + tl.y + 'px,0)';
    }
    this.cf.width = w * dpr; this.cf.height = h * dpr;
    this.cp.width = w; this.cp.height = h;
    this.cfx = this.cf.getContext('2d'); this.cpx = this.cp.getContext('2d');
    // niedrig aufgeloeste Farbflaeche
    const S = 4, lw = Math.ceil(w / S), lh = Math.ceil(h / S);
    this.S = S; this.lw = lw; this.lh = lh;
    this.low.width = lw; this.low.height = lh;
    this.lctx = this.low.getContext('2d');
    this.limg = this.lctx.createImageData(lw, lh);
    this.gx = new Float32Array(lw * lh); this.gy = new Float32Array(lw * lh); this.ga = new Float32Array(lw * lh);
    for (let j = 0; j < lh; j++) for (let i = 0; i < lw; i++) {
      const wx = this.ox + (i + 0.5) * S, wy = this.oy + (j + 0.5) * S;
      const lon = wx / this.sc * 360 - 180;
      const lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * wy / this.sc))) * 180 / Math.PI;
      const gx = (lon - G.lon0) / G.dlon, gy = (lat - G.lat0) / G.dlat;
      const k = j * lw + i;
      this.gx[k] = gx; this.gy[k] = gy;
      const e = Math.min(gx, G.nx - 1 - gx, gy, G.ny - 1 - gy);
      this.ga[k] = e <= 0 ? 0 : Math.min(1, e / 1.2);
    }
    this._initParticles();
    this._drawField();
    this.cf.style.opacity = 1; this.cp.style.opacity = 1;
  }

  _drawField() {
    const G = this.G;
    if (!G || !this.gx) return;
    const ctx = this.cfx, w = this.w, h = this.h, p = this.cur.p, nx = G.nx, ny = G.ny;
    const d = this.limg.data, n = this.lw * this.lh;
    for (let k = 0; k < n; k++) {
      const a = this.ga[k];
      if (a <= 0) { d[4*k+3] = 0; continue; }
      const c = colorAt(sampleCubic(p, nx, ny, this.gx[k], this.gy[k]));
      d[4*k] = c[0]; d[4*k+1] = c[1]; d[4*k+2] = c[2]; d[4*k+3] = a * 150;
    }
    this.lctx.putImageData(this.limg, 0, 0);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.low, 0, 0, this.lw, this.lh, 0, 0, this.lw * this.S, this.lh * this.S);

    // feines Raster fuer Isobaren und Extrema
    const f = 5, fnx = (nx - 1) * f + 1, fny = (ny - 1) * f + 1;
    if (!this.F || this.F.length !== fnx * fny) this.F = new Float32Array(fnx * fny);
    const F = this.F;
    let mn = Infinity, mx = -Infinity;
    for (let j = 0; j < fny; j++) for (let i = 0; i < fnx; i++) {
      const v = sampleCubic(p, nx, ny, i / f, j / f);
      F[j * fnx + i] = v;
      if (v < mn) mn = v;
      if (v > mx) mx = v;
    }
    const toPx = (x, y) => this._ll2px(G.lat0 + y / f * G.dlat, G.lon0 + x / f * G.dlon);
    const iv = this.opts.interval, labels = [];
    ctx.lineJoin = 'round';
    for (let L = Math.ceil(mn / iv) * iv; L <= mx; L += iv) {
      const segs = contours(F, fnx, fny, L);
      if (!segs.length) continue;
      const major = L % 20 === 0;
      ctx.beginPath();
      for (const s of segs) {
        const a = toPx(s[0], s[1]), b = toPx(s[2], s[3]);
        ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
      }
      ctx.lineWidth = major ? 2 : 1;
      ctx.strokeStyle = 'rgba(255,255,255,' + (major ? 0.95 : 0.7) + ')';
      ctx.stroke();
      if (segs.length > 30) for (const fr of [0.3, 0.7]) {
        const s = segs[Math.floor(segs.length * fr)];
        const a = toPx((s[0] + s[2]) / 2, (s[1] + s[3]) / 2);
        if (a[0] > 20 && a[0] < w - 20 && a[1] > 12 && a[1] < h - 12) labels.push([L, a[0], a[1]]);
      }
    }
    ctx.font = '600 10px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.fillStyle = '#fff';
    for (const [L, x, y] of labels) { ctx.strokeText(L, x, y); ctx.fillText(L, x, y); }

    // Hoch / Tief
    for (const e of extrema(F, fnx, fny, 12, 10, 1016, 1010)) {
      const a = toPx(e.i, e.j);
      if (a[0] < 20 || a[0] > w - 20 || a[1] < 20 || a[1] > h - 20) continue;
      const hi = e.type === 'H';
      ctx.font = '800 28px system-ui,sans-serif'; ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.fillStyle = hi ? '#9fd0ff' : '#ff9a9a';
      const letter = this.opts.hl[hi ? 0 : 1];
      ctx.strokeText(letter, a[0], a[1] - 8); ctx.fillText(letter, a[0], a[1] - 8);
      ctx.font = '700 12px system-ui,sans-serif'; ctx.lineWidth = 3; ctx.fillStyle = '#fff';
      const t = String(Math.round(e.v));
      ctx.strokeText(t, a[0], a[1] + 14); ctx.fillText(t, a[0], a[1] + 14);
    }
  }

  /* ---- Windteilchen ---- */
  _initParticles() {
    const n = Math.max(350, Math.min(1800, Math.round(this.w * this.h / 800)));
    this.np = n;
    this.px = new Float32Array(n); this.py = new Float32Array(n); this.pa = new Uint16Array(n);
    for (let i = 0; i < n; i++) this._respawn(i, true);
    this.cpx.clearRect(0, 0, this.w, this.h);
  }
  _respawn(i, randAge) {
    this.px[i] = Math.random() * this.w; this.py[i] = Math.random() * this.h;
    this.pa[i] = randAge ? Math.floor(Math.random() * this.opts.maxAge) : 0;
  }
  _step() {
    const G = this.G;
    if (!G || !this.px) return;
    const ctx = this.cpx, w = this.w, h = this.h, nx = G.nx, ny = G.ny, K = this.opts.speedScale;
    const U = this.cur.u, V = this.cur.v, sc = this.sc, ox = this.ox, oy = this.oy;
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = 'rgba(0,0,0,0.86)';
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < this.np; i++) {
      const x = this.px[i], y = this.py[i];
      const lon = (ox + x) / sc * 360 - 180;
      const lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (oy + y) / sc))) * 57.29578;
      const gx = (lon - G.lon0) / G.dlon, gy = (lat - G.lat0) / G.dlat;
      if (++this.pa[i] > this.opts.maxAge || gx < 0 || gy < 0 || gx > nx - 1 || gy > ny - 1) { this._respawn(i, false); continue; }
      const u = bilinear(U, nx, ny, gx, gy), v = bilinear(V, nx, ny, gx, gy);
      const x2 = x + u * K, y2 = y - v * K;
      if (x2 < 0 || y2 < 0 || x2 > w || y2 > h) { this._respawn(i, false); continue; }
      ctx.moveTo(x, y); ctx.lineTo(x2, y2);
      this.px[i] = x2; this.py[i] = y2;
    }
    ctx.stroke();
  }

  _start() {
    if (this._raf) return;
    const loop = ts => {
      if (!this.active) { this._raf = 0; return; }
      const dt = Math.min(100, ts - (this._last || ts));
      this._last = ts;
      if (this.playing && this.frames > 1) {
        this.t += dt / this.opts.frameMs;
        if (this.t >= this.frames - 1) this.t = 0;
        blendInto(this.G, this.t, this.cur);
        this._dirty = true;
        if (this.onTick) this.onTick(this.t);
      }
      if (this._dirty && ts - this._lastField > 90) { this._drawField(); this._dirty = false; this._lastField = ts; }
      if (this.cp.style.opacity !== '0') this._step();
      this._raf = requestAnimationFrame(loop);
    };
    this._raf = requestAnimationFrame(loop);
  }
}

const api = {PressureView, STOPS, colorAt, sampleCubic, bilinear, blendInto, contours, extrema};
if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.PF = api;
})(typeof window !== 'undefined' ? window : globalThis);
