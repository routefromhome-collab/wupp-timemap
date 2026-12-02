'use strict';
/* Atmosphaere im Kopfbereich: fallender Regen oder Schnee (Canvas).
   Spart Energie: pausiert bei verstecktem Tab, respektiert "Bewegung reduzieren". */
class HeroFX {
  constructor(canvas) {
    this.c = canvas; this.x = canvas.getContext('2d');
    this.mode = null; this.mm = 0; this.ps = []; this.raf = 0; this.w = 0; this.h = 0;
    this.reduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => this._size()).observe(canvas.parentElement);
    document.addEventListener('visibilitychange', () => { if (document.hidden) this._stop(); else this._start(); });
  }
  _size() {
    const r = this.c.parentElement.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2);
    if (!r.width || !r.height) return;
    this.w = r.width; this.h = r.height;
    this.c.width = Math.round(r.width * d); this.c.height = Math.round(r.height * d);
    this.x.setTransform(d, 0, 0, d, 0, 0);
    this._seed();
  }
  /* mode: 'rain' | 'snow' | null, mm = aktuelle Intensitaet in mm */
  set(mode, mm) {
    this.mode = mode; this.mm = mm || 0;
    this._seed();
    if (mode && !this.reduce) this._start(); else { this._stop(); this.x.clearRect(0, 0, this.w, this.h); }
  }
  _seed() {
    if (!this.w || !this.mode) { this.ps = []; return; }
    const base = this.mode === 'rain' ? 70 : 50, k = Math.min(2.2, 0.6 + this.mm * 1.2);
    const n = Math.max(12, Math.round(base * k * (this.w * this.h / 60000)));
    this.ps = Array.from({length: n}, () => this._p(true));
  }
  _p(init) {
    const rain = this.mode === 'rain';
    return {x: Math.random() * (this.w + 40) - 20, y: init ? Math.random() * this.h : -12,
      v: rain ? 7 + Math.random() * 6 : 0.7 + Math.random() * 1.1, r: rain ? 8 + Math.random() * 10 : 1.1 + Math.random() * 1.8,
      ph: Math.random() * 6.28, a: 0.35 + Math.random() * 0.5};
  }
  _start() {
    if (this.raf || !this.mode || this.reduce || document.hidden || !this.w) return;
    let last = 0;
    const loop = ts => {
      if (!this.mode) { this.raf = 0; return; }
      const k = Math.min(3, (ts - (last || ts)) / 16.7); last = ts;
      this._draw(k);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }
  _stop() { cancelAnimationFrame(this.raf); this.raf = 0; }
  _draw(k) {
    const g = this.x, rain = this.mode === 'rain';
    g.clearRect(0, 0, this.w, this.h);
    if (rain) { g.lineWidth = 1.1; g.lineCap = 'round'; }
    for (const p of this.ps) {
      if (rain) {
        g.strokeStyle = 'rgba(100,150,255,' + p.a.toFixed(2) + ')';
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.r * 0.22, p.y + p.r); g.stroke();
        p.y += p.v * k; p.x -= p.v * 0.22 * k;
      } else {
        g.fillStyle = 'rgba(150,185,235,' + p.a.toFixed(2) + ')';
        g.beginPath(); g.arc(p.x + Math.sin(p.ph) * 6, p.y, p.r, 0, 6.2832); g.fill();
        p.y += p.v * k; p.ph += 0.02 * k;
      }
      if (p.y > this.h + 12 || p.x < -24) Object.assign(p, this._p(false));
    }
  }
}
window.HeroFX = HeroFX;
