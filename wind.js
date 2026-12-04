'use strict';
/* Wind-Ansicht: bewegte Linien, die Richtung und Staerke des Windes zeigen.
   Das Feld wird aus Modellwerten an wenigen Punkten (Stadtteile + Staedte der Region) interpoliert (IDW),
   es ist also eine Naeherung und keine Messung. */
class WindView {
  constructor(map) {
    this.map = map; this.pts = []; this.active = false; this.parts = []; this._raf = 0;
    this.pane = map.createPane ? map.createPane('wv') : map.getContainer();
    if (this.pane.style) { this.pane.style.zIndex = 250; this.pane.style.pointerEvents = 'none'; }
    this.cv = document.createElement('canvas'); this.cv.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none';
    this.pane.appendChild(this.cv); this.ctx = this.cv.getContext('2d');
    map.on('movestart zoomstart', () => { if (this.active) this._clear(); });
    map.on('moveend zoomend resize', () => { if (this.active) this._layout(); });
  }
  setPoints(p) { this.pts = p.filter(x => x.spd != null && x.dir != null); if (this.active) this._layout(); }
  show() { if (this.active) { this._layout(); return; } this.active = true; this._layout(); this._start(); }
  hide() { this.active = false; cancelAnimationFrame(this._raf); this._raf = 0; this._clear(); }
  _clear() { if (this.ctx) this.ctx.clearRect(0, 0, this.cv.width, this.cv.height); }
  _layout() {
    const m = this.map, s = m.getSize(), dpr = Math.min(2, window.devicePixelRatio || 1);
    this.W = s.x; this.H = s.y;
    this.cv.width = s.x * dpr; this.cv.height = s.y * dpr; this.cv.style.width = s.x + 'px'; this.cv.style.height = s.y + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (window.L && L.DomUtil && L.DomUtil.setPosition) L.DomUtil.setPosition(this.cv, m.containerPointToLayerPoint([0, 0]));
    // grobes Raster aus Containerpunkten -> Windvektor (Pixel pro Bild)
    const C = 28; this.C = C; this.nx = Math.ceil(s.x / C) + 1; this.ny = Math.ceil(s.y / C) + 1;
    this.gu = new Float32Array(this.nx * this.ny); this.gv = new Float32Array(this.nx * this.ny);
    const P = this.pts;
    for (let j = 0; j < this.ny; j++) for (let i = 0; i < this.nx; i++) {
      const ll = m.containerPointToLatLng([i * C, j * C]);
      let sw = 0, su = 0, sv = 0;
      for (const p of P) {
        const dx = (p.lon - ll.lng) * Math.cos(ll.lat * Math.PI / 180), dy = p.lat - ll.lat, d2 = dx * dx + dy * dy + 1e-5, w = 1 / (d2 * d2);
        const a = p.dir * Math.PI / 180;                     // Windrichtung = woher er weht
        su += w * (-Math.sin(a)) * p.spd; sv += w * (-Math.cos(a)) * p.spd; sw += w;
      }
      const k = (j * this.nx + i);
      if (sw > 0) { this.gu[k] = su / sw; this.gv[k] = sv / sw; }     // km/h, u nach Osten, v nach Norden
    }
    const n = Math.min(1100, Math.round(s.x * s.y / 520));
    this.parts = Array.from({length: n}, () => this._spawn({}));
    this._clear();
  }
  _spawn(p) { p.x = Math.random() * this.W; p.y = Math.random() * this.H; p.age = Math.floor(Math.random() * 60); p.max = 50 + Math.random() * 70; p.px = p.x; p.py = p.y; return p; }
  _vec(x, y) {
    const C = this.C, fx = x / C, fy = y / C, i = Math.min(this.nx - 2, Math.max(0, Math.floor(fx))), j = Math.min(this.ny - 2, Math.max(0, Math.floor(fy))), tx = fx - i, ty = fy - j, nx = this.nx;
    const g = a => { const k = j * nx + i; return (a[k] * (1 - tx) + a[k + 1] * tx) * (1 - ty) + (a[k + nx] * (1 - tx) + a[k + nx + 1] * tx) * ty; };
    return [g(this.gu), g(this.gv)];
  }
  _start() {
    const loop = () => {
      if (!this.active) return;
      const c = this.ctx;
      c.globalCompositeOperation = 'destination-out'; c.fillStyle = 'rgba(0,0,0,.10)'; c.fillRect(0, 0, this.W, this.H);
      c.globalCompositeOperation = 'source-over'; c.lineCap = 'round';
      for (const p of this.parts) {
        const [u, v] = this._vec(p.x, p.y), sp = Math.hypot(u, v), k = 0.035;
        p.px = p.x; p.py = p.y; p.x += u * k; p.y -= v * k; p.age++;
        if (p.age > p.max || p.x < 0 || p.y < 0 || p.x > this.W || p.y > this.H) { this._spawn(p); continue; }
        c.strokeStyle = `rgba(16,52,120,${Math.min(0.85, 0.3 + sp / 60)})`; c.lineWidth = 1 + Math.min(1.4, sp / 40);
        c.beginPath(); c.moveTo(p.px, p.py); c.lineTo(p.x, p.y); c.stroke();
      }
      this._raf = requestAnimationFrame(loop);
    };
    this._raf = requestAnimationFrame(loop);
  }
}
