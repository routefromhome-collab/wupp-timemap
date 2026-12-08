'use strict';
/* Niederschlags-Flaechen: aus den Modellwerten an den Punkten (Stadtteile + Staedte der Region) wird ein weiches Feld interpoliert,
   Regen blau bis violett, Schnee hell bis lila (<= 0 C, bis 1.5 C weicher Uebergang). Zeit in Stunden ab jetzt, dazwischen linear. */
class PrecipView {
  constructor(map) {
    this.map = map; this.pts = []; this.active = false; this.h = 0;
    this.pane = map.createPane ? map.createPane('pf') : map.getContainer();
    if (this.pane.style) { this.pane.style.zIndex = 240; this.pane.style.pointerEvents = 'none'; }
    this.cv = document.createElement('canvas'); this.cv.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;filter:blur(1.2px)';
    this.pane.appendChild(this.cv); this.ctx = this.cv.getContext('2d'); this.off = document.createElement('canvas');
    map.on('movestart zoomstart', () => { if (this.active) this.cv.style.opacity = 0; });
    map.on('moveend zoomend resize', () => { if (this.active) this._layout(); });
  }
  /* pts: [{lat, lon, p: [mm/h je Stunde], t: [°C je Stunde]}] */
  setPoints(pts) { this.pts = pts.filter(p => p.p && p.p.length); if (this.active) this._layout(); }
  show() { this.active = true; this._layout(); }
  hide() { this.active = false; this.cv.style.opacity = 0; if (this.ctx) this.ctx.clearRect(0, 0, this.cv.width, this.cv.height); }
  setHour(h) { this.h = h; if (this.active) this._paint(); }
  _layout() {
    const m = this.map, s = m.getSize(), P = this.pts, CELL = 6;
    this.W = s.x; this.H = s.y; this.gw = Math.ceil(s.x / CELL); this.gh = Math.ceil(s.y / CELL);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.cv.width = s.x * dpr; this.cv.height = s.y * dpr; this.cv.style.width = s.x + 'px'; this.cv.style.height = s.y + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (window.L && L.DomUtil && L.DomUtil.setPosition) L.DomUtil.setPosition(this.cv, m.containerPointToLayerPoint([0, 0]));
    this.off.width = this.gw; this.off.height = this.gh;
    const n = this.gw * this.gh, k = P.length;
    this.w = new Float32Array(n * k); this.cov = new Float32Array(n);
    for (let j = 0; j < this.gh; j++) for (let i = 0; i < this.gw; i++) {
      const ll = m.containerPointToLatLng([(i + .5) * CELL, (j + .5) * CELL]), idx = j * this.gw + i, c = Math.cos(ll.lat * Math.PI / 180);
      let sw = 0, dmin = 1e9;
      for (let q = 0; q < k; q++) {
        const dx = (P[q].lon - ll.lng) * c, dy = P[q].lat - ll.lat, d2 = dx * dx + dy * dy + 2e-5;
        if (d2 < dmin) dmin = d2;
        const w = 1 / (d2 * Math.sqrt(d2));                     // Shepard, Potenz 3: glatt, aber lokal genug fuer Tal/Hoehen
        this.w[idx * k + q] = w; sw += w;
      }
      for (let q = 0; q < k; q++) this.w[idx * k + q] /= sw;
      this.cov[idx] = 1 - Math.min(1, Math.max(0, (Math.sqrt(dmin) - 0.12) / 0.25));   // weit weg von jedem Punkt: ausblenden
    }
    this._paint();
  }
  _vals(arr, h) { const i = Math.max(0, Math.min(arr.length - 1, Math.floor(h))), f = h - i, a = arr[i], b = arr[Math.min(arr.length - 1, i + 1)]; return (a == null ? 0 : a) * (1 - f) + (b == null ? 0 : b) * f; }
  _paint() {
    if (!this.w) return;
    const P = this.pts, k = P.length, n = this.gw * this.gh, pv = new Float32Array(k), tv = new Float32Array(k);
    for (let q = 0; q < k; q++) { pv[q] = this._vals(P[q].p, this.h); tv[q] = P[q].t ? this._vals(P[q].t, this.h) : 5; }
    const img = this.off.getContext('2d').createImageData(this.gw, this.gh), d = img.data;
    for (let idx = 0; idx < n; idx++) {
      let p = 0, t = 0; const o = idx * k;
      for (let q = 0; q < k; q++) { const w = this.w[o + q]; p += w * pv[q]; t += w * tv[q]; }
      const c = PrecipView.color(p, t), a = c[3] * this.cov[idx];
      d[idx * 4] = c[0]; d[idx * 4 + 1] = c[1]; d[idx * 4 + 2] = c[2]; d[idx * 4 + 3] = Math.round(a * 255);
    }
    this.off.getContext('2d').putImageData(img, 0, 0);
    const c = this.ctx; c.clearRect(0, 0, this.W, this.H); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    c.drawImage(this.off, 0, 0, this.gw, this.gh, 0, 0, this.W, this.H);
    this.cv.style.opacity = 1;
  }
  static _ramp(S, p) {
    const x = Math.log10(p / 0.03) / Math.log10(10 / 0.03);          // 0.03 mm/h ... 10 mm/h logarithmisch
    const v = Math.min(1, Math.max(0, x)) * (S.length - 1), i = Math.min(S.length - 2, Math.floor(v)), f = v - i, a = S[i], b = S[i + 1];
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, a[3] + (b[3] - a[3]) * f];
  }
  static color(p, t) {
    if (p < 0.03) return [0, 0, 0, 0];
    const m = Math.min(1, Math.max(0, t / 1.5)),                       // <= 0 C Schnee, >= 1.5 C Regen, dazwischen weicher Uebergang (Schneeregen)
      r = PrecipView._ramp(PrecipView.RAIN, p), s = PrecipView._ramp(PrecipView.SNOW, p), k = 1 - m;
    return [s[0] * k + r[0] * m, s[1] * k + r[1] * m, s[2] * k + r[2] * m, Math.min(1, (s[3] * k + r[3] * m) * Math.min(1, p / 0.08))];
  }
}
PrecipView.RAIN = [[130, 205, 255, .55], [70, 160, 245, .65], [40, 110, 225, .72], [75, 70, 205, .8], [165, 45, 170, .86]];
PrecipView.SNOW = [[205, 225, 255, .72], [195, 210, 255, .78], [160, 150, 250, .84], [125, 95, 225, .88], [95, 55, 190, .9]];
