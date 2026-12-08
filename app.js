'use strict';
/* ===== Konfiguration ===== */
const RADAR_URL = 'https://maps.dwd.de/geoserver/dwd/wms';
const RADAR_LAYER = 'dwd:Niederschlagsradar';
const STALE_HOURS = 3, REFRESH_MIN = 10, RADAR_STEP = 10 * 60e3;
const LOC = {de: 'de-DE', ru: 'ru-RU', en: 'en-GB'};
const DEFAULT_ID = 'elberfeld';
const SHARE_URL = '';   // z. B. 'https://t.me/dowXbot/wetter' (Mini-App-Link); leer = Adresse dieser Seite
const DEBUG = /[?&#]debug/.test(location.href);   // technische Hinweise nur mit ?debug

/* ===== Telegram ===== */
const tg = window.Telegram && window.Telegram.WebApp;
const inTg = !!(tg && tg.initData);
const hasCloud = () => { try { return inTg && tg.CloudStorage && tg.isVersionAtLeast('6.9'); } catch (e) { return false; } };
const haptic = () => { try { if (inTg && tg.HapticFeedback) tg.HapticFeedback.selectionChanged(); } catch (e) {} };
if (tg) {
  try { tg.ready(); tg.expand(); } catch (e) {}
  try { tg.setHeaderColor('secondary_bg_color'); } catch (e) {}
  try { tg.disableVerticalSwipes(); } catch (e) {}
}
const store = {
  get(k) {
    return new Promise(res => {
      if (hasCloud()) { tg.CloudStorage.getItem(k, (e, v) => res(e ? null : (v || null))); setTimeout(() => res(null), 1500); return; }
      try { res(localStorage.getItem(k)); } catch (e) { res(null); }
    });
  },
  set(k, v) {
    if (hasCloud()) { try { tg.CloudStorage.setItem(k, v); } catch (e) {} return; }
    try { localStorage.setItem(k, v); } catch (e) {}
  }
};

/* ===== Zustand und Helfer ===== */
const $ = id => document.getElementById(id);
let lang = 'de', metric = 'temp', sel = DEFAULT_ID, radarOn = false;   // Radar gehoert zur Ansicht "Niederschlag" und ist kein eigener Schalter
let DATA = null, STATE = '', WHY = '', GRID = null, GRIDSTATE = '', cityBounds = null, ALERTS = [];
const U = () => T[lang].u;
const fx = window.HeroFX ? new HeroFX($('fx')) : null;
const esc = x => String(x == null ? '' : x).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

function guessLang() {
  const c = ((tg && tg.initDataUnsafe && tg.initDataUnsafe.user && tg.initDataUnsafe.user.language_code) || navigator.language || 'de').slice(0, 2);
  return T[c] ? c : 'de';
}
function berlin() {
  const o = {};
  new Intl.DateTimeFormat('en-CA', {timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'})
    .formatToParts(new Date()).forEach(x => { o[x.type] = x.value; });
  const d = `${o.year}-${o.month}-${o.day}`, q = String(Math.floor(+o.minute / 15) * 15).padStart(2, '0');
  return {today: d, hour: `${d}T${o.hour}:00`, q: `${d}T${o.hour}:${q}`};
}
const fmt1 = v => new Intl.NumberFormat(LOC[lang], {minimumFractionDigits: 1, maximumFractionDigits: 1}).format(v);
const sg = x => (Math.round(x * 10) === 0 ? '' : x > 0 ? '+' : '−') + fmt1(Math.abs(x));
const deg = v => (Math.round(v) < 0 ? '−' : '') + Math.abs(Math.round(v)) + '°';
const half = h => (Number.isInteger(h) ? String(h) : fmt1(h));

/* ===== Farbskalen ===== */
const M = {
  temp: {key: 'temp', fmt: v => Math.round(v),
    stops: [[-10, '#3b4cc0'], [0, '#6fa8dc'], [5, '#9fd3c7'], [10, '#f4e37a'], [15, '#f4b860'], [20, '#e8743b'], [30, '#b40426']]},
  precip: {key: 'precip', fmt: v => v.toFixed(1),
    stops: [[0, '#eef2f5'], [0.1, '#a6d4ff'], [1, '#4a90e2'], [5, '#1e3a8a']]},
  wind: {key: 'wind', fmt: v => Math.round(v),
    stops: [[0, '#e8f5e9'], [15, '#c5e1a5'], [30, '#ffd54f'], [50, '#ff8a65'], [80, '#c62828']]},
  pressure: {stops: PF.STOPS}
};
const unit = m => (m === 'temp' ? '°C' : m === 'precip' ? U().mm : m === 'wind' ? U().kmh : 'hPa');
const hex = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
function mix(a, b, t) { const x = hex(a), y = hex(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); }
function col(m, v) {
  const s = M[m].stops;
  if (v <= s[0][0]) return s[0][1];
  for (let i = 1; i < s.length; i++) if (v <= s[i][0]) return mix(s[i - 1][1], s[i][1], (v - s[i - 1][0]) / (s[i][0] - s[i - 1][0]));
  return s[s.length - 1][1];
}
function txt(c) { const [r, g, b] = hex(c); return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? '#111' : '#fff'; }

/* ===== Daten ===== */
async function getJSON(u) { const r = await fetch(u + '?t=' + Date.now()); if (!r.ok) throw new Error(u); return r.json(); }
async function fetchLive(pts) {
  const q = new URLSearchParams({latitude: pts.map(p => p.lat).join(','), longitude: pts.map(p => p.lon).join(','),
    current: 'temperature_2m,apparent_temperature,precipitation,wind_speed_10m,wind_gusts_10m,weather_code,is_day',
    wind_speed_unit: 'kmh', timezone: 'Europe/Berlin'});
  let d = await (await fetch('https://api.open-meteo.com/v1/dwd-icon?' + q)).json();
  if (!Array.isArray(d)) d = [d];
  if (d.length !== pts.length || !d[0].current) throw new Error('bad');
  return {updated: new Date().toISOString(), points: d.map((x, i) => ({id: pts[i].id, elev: x.elevation, temp: x.current.temperature_2m,
    feels: x.current.apparent_temperature, precip: x.current.precipitation, wind: x.current.wind_speed_10m, gust: x.current.wind_gusts_10m,
    code: x.current.weather_code, day: x.current.is_day}))};
}
let REGION = [], REGION_PTS = [], WINDF = null, windAt = 0, RH = {}, rhAt = 0, pmode = 'fc';
async function loadRegion() {
  try {
    const pts = (await getJSON('region_points.json')).points;
    REGION_PTS = pts;
    let w = null;
    try { w = await getJSON('region.json'); if ((Date.now() - new Date(w.updated)) / 3600e3 > STALE_HOURS) w = null; } catch (e) {}
    if (!w) w = await fetchLive(pts);
    const by = Object.fromEntries(w.points.map(p => [p.id, p]));
    REGION = pts.map(p => ({...p, ...by[p.id]}));
  } catch (e) { REGION = []; }
}
/* Windfeld: aktuelle Windrichtung/-staerke fuer Stadtteile und Regionsstaedte direkt von Open-Meteo (frisch, auch wenn die Dateien aelter sind) */
async function loadWindField() {
  if (WINDF && Date.now() - windAt < 10 * 60e3) return WINDF;
  if (!REGION_PTS.length) { try { REGION_PTS = (await getJSON('region_points.json')).points; } catch (e) {} }
  const pts = DATA.pts.concat(REGION_PTS);
  const q = new URLSearchParams({latitude: pts.map(p => p.lat).join(','), longitude: pts.map(p => p.lon).join(','),
    current: 'wind_speed_10m,wind_direction_10m', wind_speed_unit: 'kmh', timezone: 'Europe/Berlin'});
  let d = await (await fetch('https://api.open-meteo.com/v1/dwd-icon?' + q)).json();
  if (!Array.isArray(d)) d = [d];
  if (d.length !== pts.length || !d[0].current) throw new Error('bad');
  WINDF = pts.map((p, i) => ({lat: p.lat, lon: p.lon, spd: d[i].current.wind_speed_10m, dir: d[i].current.wind_direction_10m}));
  windAt = Date.now();
  return WINDF;
}
async function updateWind() {
  if (metric !== 'wind') { wv.hide(); return; }
  try { const f = await loadWindField(); if (metric === 'wind') { wv.setPoints(f); wv.show(); } }
  catch (e) { if (metric === 'wind') showMsg(T[lang].windErr); }
}
/* ---- Niederschlags-Flaechen (Ansicht Niederschlag, Modus Prognose) ---- */
const FC = {h: 0, playing: false, raf: 0, hold: 0, base: 0, N: 24};
async function loadRegionHourly() {
  if (Date.now() - rhAt < 30 * 60e3 && Object.keys(RH).length) return;
  if (!REGION_PTS.length) { try { REGION_PTS = (await getJSON('region_points.json')).points; } catch (e) { return; } }
  const q = new URLSearchParams({latitude: REGION_PTS.map(p => p.lat).join(','), longitude: REGION_PTS.map(p => p.lon).join(','),
    hourly: 'precipitation,temperature_2m', forecast_days: 2, timezone: 'Europe/Berlin'});
  let d = await (await fetch('https://api.open-meteo.com/v1/dwd-icon?' + q)).json();
  if (!Array.isArray(d)) d = [d];
  if (d.length !== REGION_PTS.length || !d[0].hourly) throw new Error('bad');
  RH = {};
  REGION_PTS.forEach((p, i) => {
    const h = d[i].hourly, o = {p: {}, T: {}};
    h.time.forEach((t, k) => { const key = t.slice(0, 13) + ':00'; o.p[key] = h.precipitation[k]; o.T[key] = h.temperature_2m[k]; });
    RH[p.id] = o;
  });
  rhAt = Date.now();
}
function fcKeys() { FC.base = Math.floor(Date.now() / 3600e3) * 3600e3; return Array.from({length: FC.N + 1}, (_, i) => hourKey(FC.base + i * 3600e3)); }
function fcPoints() {
  const keys = fcKeys(), out = [];
  const ser = (t, a) => keys.map(k => { const i = t.indexOf(k); return i >= 0 ? a[i] : null; });
  DATA.pts.forEach(p => { if (p.hourly) out.push({id: p.id, lat: p.lat, lon: p.lon, p: ser(p.hourly.t, p.hourly.precip), t: ser(p.hourly.t, p.hourly.temp)}); });
  REGION_PTS.forEach(p => { const r = RH[p.id]; if (r) out.push({id: p.id, lat: p.lat, lon: p.lon, p: keys.map(k => r.p[k] ?? null), t: keys.map(k => r.T[k] ?? null)}); });
  return out;
}
function fcSummary() {
  const p = cur(), t = T[lang];
  const keys = fcKeys(), i0 = p.hourly ? p.hourly.t.indexOf(keys[0]) : -1;
  if (i0 < 0) return '';
  let mx = 0, at = -1;
  for (let i = 0; i <= FC.N; i++) { const v = p.hourly.precip[i0 + i]; if (v != null && v > mx) { mx = v; at = i; } }
  if (mx < 0.05) return t.fcNone;
  const snow = p.hourly.temp[i0 + at] <= 0.5;
  return t.fcPeak.replace('{t}', new Date(FC.base + at * 3600e3).toLocaleTimeString(LOC[lang], {hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin'}))
    .replace('{v}', fmt1(mx)).replace('{u}', U().mm).replace('{k}', snow ? t.lgSnow : t.lgRain);
}
function setFcHour(h) {
  h = Math.max(0, Math.min(FC.N, h)); FC.h = h;
  $('fslider').value = h; pf.setHour(h);
  const ms = FC.base + h * 3600e3, t = T[lang], mins = Math.round(h * 60);
  $('fclock').textContent = new Date(ms).toLocaleTimeString(LOC[lang], {hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin'});
  $('frel').textContent = mins < 20 ? t.now : mins < 180 ? t.inn.replace('{m}', Math.round(mins / 5) * 5) : t.inh.replace('{h}', Math.round(h));
  const key = Math.round(h) === 0 ? null : hourKey(FC.base + Math.round(h) * 3600e3);
  if (key !== PIN_KEY) { PIN_KEY = key; if (metric === 'precip' && pmode === 'fc') drawMarkers(); }
}
function stopFc() { FC.playing = false; cancelAnimationFrame(FC.raf); $('fplay').textContent = '▶'; }
function playFc() {
  if (FC.playing) return stopFc();
  FC.playing = true; $('fplay').textContent = '⏸';
  let last = 0;
  const step = ts => {
    if (!FC.playing) return;
    const dt = Math.min(100, ts - (last || ts)); last = ts;
    if (FC.hold > 0) { FC.hold -= dt; if (FC.hold <= 0) setFcHour(0); }
    else { const h = FC.h + dt / 1000 * 1.6; if (h >= FC.N) { setFcHour(FC.N); FC.hold = 1200; } else setFcHour(h); }
    FC.raf = requestAnimationFrame(step);
  };
  FC.raf = requestAnimationFrame(step);
}
async function updateField() {
  const on = metric === 'precip' && pmode === 'fc';
  if (!on) { stopFc(); pf.hide(); return; }
  if (!DATA) return;
  try { await loadRegionHourly(); } catch (e) {}
  if (!(metric === 'precip' && pmode === 'fc')) return;
  pf.setPoints(fcPoints()); pf.show(); $('fsum').textContent = fcSummary(); setFcHour(FC.h);
}
function regVal(p) {
  if (metric !== 'precip' || !PIN_KEY) return p[M[metric].key];
  if (p.hourly) return pinVal(p);
  const r = RH[p.id]; return r && r.p[PIN_KEY] != null ? r.p[PIN_KEY] : p[M[metric].key];
}
function drawRegion() {
  const m = M[metric];
  const add = (p, name, big) => {
    const v = regVal(p);
    if (v == null) return;
    const c = col(metric, v), s = big ? 34 : 28;
    const icon = L.divIcon({className: '', iconSize: [70, 54], iconAnchor: [35, 20],
      html: `<div class="rp"><div class="pin reg${big ? ' sel' : ''}" style="width:${s}px;height:${s}px;background:${c};color:${txt(c)}">${m.fmt(v)}</div><span>${name}</span></div>`});
    L.marker([p.lat, p.lon], {icon, zIndexOffset: big ? 1000 : 0, interactive: false}).addTo(markers);
  };
  REGION.forEach(p => add(p, p.name, false));
  const w = DATA.pts.find(p => p.id === 'elberfeld') || DATA.pts[0];
  add({...w, lat: 51.256, lon: 7.15}, 'Wuppertal', true);
}
async function loadData() {
  const pts = (await getJSON('points.json')).points;
  let w = null, live = null; STATE = ''; WHY = '';
  try { w = await getJSON('weather.json'); STATE = 'file'; } catch (e) {}
  const age = w ? (Date.now() - new Date(w.updated)) / 3600e3 : 0;
  if (!w || age > STALE_HOURS) { try { live = await fetchLive(pts); } catch (e) {} }
  if (live) {
    if (w) {   // veraltete Datei: Stunden-/Tagesprognose behalten, aktuelle Werte live
      const old = Object.fromEntries(w.points.map(p => [p.id, p]));
      live.points = live.points.map(p => ({...p, hourly: (old[p.id] || {}).hourly, daily: (old[p.id] || {}).daily}));
      STATE = 'mixed'; WHY = String(Math.round(age));
    } else STATE = 'live';
    w = live;
  }
  if (!w) { w = await getJSON('sample.json'); STATE = 'demo'; }
  const by = Object.fromEntries(w.points.map(p => [p.id, p]));
  DATA = {updated: w.updated, pts: pts.map(p => ({...p, ...by[p.id]}))};
  loadRegion().then(() => { if (map && map.getZoom() <= 9) drawMarkers(); });
}
async function loadGrid() {
  try { GRID = await getJSON('grid.json'); GRIDSTATE = 'file'; }
  catch (e) { try { GRID = await getJSON('sample_grid.json'); GRIDSTATE = 'demo'; } catch (e2) { GRID = null; GRIDSTATE = ''; } }
}
const cur = () => DATA && (DATA.pts.find(p => p.id === sel) || DATA.pts[0]);

/* ===== Karte ===== */
const map = L.map('map', {dragging: !L.Browser.mobile, tap: false}).setView([51.255, 7.15], 12);
const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom: 18, attribution: '© OpenStreetMap'}).addTo(map);
const dark = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom: 12, className: 'dark-tiles', attribution: '© OpenStreetMap'});
const markers = L.layerGroup().addTo(map);
const radarGroup = L.layerGroup().addTo(map);
const wupp = L.circleMarker([51.256, 7.15], {radius: 5, color: '#fff', weight: 2, fillColor: '#1f6feb', fillOpacity: 1});
const pv = new PF.PressureView(map);
const wv = new WindView(map);
const pf = new PrecipView(map);

/* Pins wachsen mit dem Zoom: Uebersicht = kleine Punkte, nah = Zahlen. Der gewaehlte Ort ist immer gross. */
function pinSize() { const z = map.getZoom(); return z <= 10 ? 12 : z === 11 ? 16 : z === 12 ? 28 : 34; }
/* Punkte in der Ansicht Niederschlag folgen dem Radar-Regler: in der Zukunft zeigen sie die Modell-Stundenwerte fuer diese Stunde */
let PIN_KEY = null;
const hourKey = ms => new Date(ms).toLocaleString('sv-SE', {timeZone: 'Europe/Berlin'}).slice(0, 13).replace(' ', 'T') + ':00';
function pinVal(p) {
  if (metric === 'precip' && PIN_KEY && p.hourly) { const i = p.hourly.t.indexOf(PIN_KEY); if (i >= 0) return p.hourly.precip[i]; }
  return p[M[metric].key];
}
function drawMarkers() {
  markers.clearLayers();
  if (!DATA || metric === 'pressure') return;
  if ((radarOn || metric === 'wind' || (metric === 'precip' && pmode === 'fc')) && map.getZoom() <= 9) { drawRegion(); return; }          // Regionsansicht: Staedte der Umgebung statt Stadtteile
  const m = M[metric], base = pinSize();
  DATA.pts.forEach(p => {
    const v = pinVal(p);
    if (v == null) return;
    const on = p.id === sel, s = on ? Math.max(base, 30) : base, c = col(metric, v);
    const icon = L.divIcon({className: '', iconSize: [s + 14, s + 14],
      html: `<div class="pw"><div class="pin ${p.group}${on ? ' sel' : ''}" style="width:${s}px;height:${s}px;font-size:${s >= 30 ? 13 : 11}px;background:${c};color:${txt(c)}">${s >= 24 ? m.fmt(v) : ''}</div></div>`});
    L.marker([p.lat, p.lon], {icon, zIndexOffset: on ? 1000 : 0}).addTo(markers).on('click', () => selectDistrict(p.id));
  });
}
map.on('zoomend', drawMarkers);
function drawLegend() {
  const s = M[metric].stops;
  $('legend').style.background = 'linear-gradient(90deg,' + s.map(x => x[1]).join(',') + ')';
  $('lg-a').textContent = s[0][0] + ' ' + unit(metric);
  $('lg-b').textContent = s[s.length - 1][0] + ' ' + unit(metric);
}
function fitCity() { map.invalidateSize(); if (cityBounds) map.fitBounds(cityBounds, {animate: false, maxZoom: 12, padding: [4, 4]}); else map.setView([51.255, 7.15], 11, {animate: false}); }
if (tg) { try { tg.onEvent('viewportChanged', () => map.invalidateSize()); } catch (e) {} }

/* ===== Radar-Schleife ===== */
const R = {layers: [], times: [], idx: 0, nowIdx: 0, timer: null, ok: 0, err: 0};
/* Laut DWD-Capabilities reicht die Zeitachse bis ca. 2 h in die Zukunft (RV-Produkt, 5 min). Proben ueber GetMap waren auf dem
   Handy unzuverlaessig; deshalb wird der Zeitstrahl direkt aus der Uhr gebaut, Kacheln ohne Daten bleiben einfach leer. */
async function radarTimeline() {
  const now = Date.now(), base = Math.floor(now / 300e3) * 300e3, times = [];
  for (let k = -12; k <= 11; k++) times.push(base + k * RADAR_STEP);
  let nowIdx = 0;
  times.forEach((t, i) => { if (t <= now) nowIdx = i; });
  return {times, nowIdx};
}
function radarEnds() {
  const n = R.times.length, u = U();
  if (!n) return;
  const now = Date.now(), back = Math.round((now - R.times[0]) / 1800e3) / 2, fwd = Math.round((R.times[n - 1] - now) / 1800e3) / 2;
  $('rstart').textContent = '−' + half(back) + ' ' + u.h;
  $('rend').textContent = fwd >= 0.5 ? '+' + half(fwd) + ' ' + u.h : T[lang].now;
  const pct = n > 1 ? R.nowIdx / (n - 1) : 0;
  $('rnow').style.left = `calc(${pct * 100}% + ${(0.5 - pct) * 16}px)`;
}
function showRadarFrame(t) {
  const n = R.layers.length; if (!n) return;
  t = Math.max(0, Math.min(n - 1, t)); R.idx = t;
  const i = Math.floor(t), f = t - i;
  R.layers.forEach((l, k) => l.setOpacity(k === i ? 0.72 * (1 - f) : k === i + 1 ? 0.72 * f : 0));   // weich ueberblenden
  $('rslider').value = Math.round(t);
  const tm = R.times[Math.round(t)]; if (tm == null) return;
  const tt = T[lang], d = Math.round((tm - Date.now()) / 300e3) * 5, fc = d > 5;
  $('rclock').textContent = new Date(tm).toLocaleTimeString(LOC[lang], {hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin'});
  $('rrel').textContent = Math.abs(d) <= 5 ? tt.now : (d < 0 ? tt.ago : tt.inn).replace('{m}', Math.abs(d));
  $('rtag').textContent = fc ? tt.fc : tt.obs;
  $('rtag').classList.toggle('fc', fc);
  const key = fc && metric === 'precip' ? hourKey(tm) : null;
  if (key !== PIN_KEY) { PIN_KEY = key; if (metric === 'precip') drawMarkers(); }
}
let rafId = 0;
function stopRadar() { cancelAnimationFrame(rafId); rafId = 0; R.playing = false; $('rplay').textContent = '▶'; }
function playRadar() {
  if (R.playing) return stopRadar();
  if (R.layers.length < 2) return;
  R.playing = true; $('rplay').textContent = '⏸';
  let last = 0, hold = 0;
  const step = ts => {
    if (!R.playing) return;
    const dt = Math.min(100, ts - (last || ts)); last = ts;
    const n = R.layers.length;
    if (hold > 0) { hold -= dt; if (hold <= 0) showRadarFrame(0); }
    else { let t = R.idx + dt / 900; while (t < n - 1 && R.layers[Math.floor(t)] && R.layers[Math.floor(t)].err >= 2 && !R.layers[Math.floor(t)].ok) t = Math.floor(t) + 1; if (t >= n - 1) { showRadarFrame(n - 1); hold = 1200; } else showRadarFrame(t); }
    rafId = requestAnimationFrame(step);
  };
  rafId = requestAnimationFrame(step);
}
async function buildRadar() {
  stopRadar();
  radarGroup.clearLayers(); R.layers = []; R.ok = 0; R.err = 0;
  const {times, nowIdx} = await radarTimeline();
  R.times = times; R.nowIdx = nowIdx;
  times.forEach((t, k) => {
    const l = L.tileLayer.wms(RADAR_URL, {layers: RADAR_LAYER, format: 'image/png', transparent: true, version: '1.3.0',
      time: new Date(t).toISOString().replace('.000', ''), opacity: 0, className: 'radar-tiles', attribution: k === 0 ? 'Radar © DWD' : ''});
    l.ok = 0; l.err = 0;
    l.on('tileload', () => { l.ok++; if (++R.ok === 1) statusMsg(); if (DEBUG) texts2(); });
    l.on('tileerror', () => { l.err++; if (++R.err >= 10 && R.ok === 0) showMsg(T[lang].radarErr); if (DEBUG) texts2(); });
    radarGroup.addLayer(l); R.layers.push(l);
  });
  $('rslider').max = Math.max(0, times.length - 1);
  const lg = $('rleg');
  lg.classList.add('hide'); lg.onload = () => lg.classList.remove('hide'); lg.onerror = () => lg.classList.add('hide');
  lg.src = RADAR_URL + '?service=WMS&version=1.3.0&request=GetLegendGraphic&format=image/png&layer=' + RADAR_LAYER + '&legend_options=layout:horizontal;fontAntiAliasing:true';
  R.wide = false; texts2();
  layout(); radarEnds(); showRadarFrame(nowIdx);
}
function texts2() { const t = T[lang]; $('rwide').textContent = R.wide ? t.rcity : t.rwide; $('rnote').textContent = t.rnote + (DEBUG ? ` [${R.times.length} frames, tiles ok ${R.ok} err ${R.err}]` : ''); }
function toggleWide() { R.wide = !R.wide; drawMarkers(); if (R.wide) map.setView([51.3, 7.3], 8, {animate: false}); else fitCity(); drawMarkers(); texts2(); if (DEBUG) setTimeout(texts2, 2500); }
function setRadar(on) {
  radarOn = on;
  if (on && metric !== 'pressure') { if (!map.hasLayer(radarGroup)) radarGroup.addTo(map); buildRadar(); }
  else { stopRadar(); map.removeLayer(radarGroup); }
  layout();
}

/* ===== Druck-Ansicht (Europa) ===== */
function fmtTime(t) {
  const ts = GRID && GRID.times; if (!ts || !ts.length) return '';
  const i = Math.min(ts.length - 1, Math.floor(t)), j = Math.min(ts.length - 1, i + 1), f = t - i;
  const a = new Date(ts[i]).getTime(), b = new Date(ts[j]).getTime();
  return new Date(a + (b - a) * f).toLocaleString(LOC[lang], {weekday: 'short', hour: '2-digit', minute: '2-digit'});
}
function showTime(t) { $('tslider').value = t; $('tlabel').textContent = fmtTime(t); }
pv.onTick = showTime;
async function enterEurope() {
  stopRadar(); map.removeLayer(radarGroup);
  map.removeLayer(osm); dark.addTo(map); map.removeLayer(markers);
  wupp.addTo(map).bindTooltip(T[lang].wupp, {permanent: true, direction: 'right', offset: [6, 0], className: 'wup'});
  map.invalidateSize();
  map.setView([51, 8], window.innerWidth < 600 ? 4 : 5, {animate: false});
  if (!GRID) await loadGrid();
  if (metric !== 'pressure') return;
  if (GRID) { pv.opts.hl = [T[lang].hi_, T[lang].lo_]; pv.setData(GRID); pv.show(); $('tslider').max = GRID.p.length - 1; showTime(0); }
  statusMsg();
}
function leaveEurope() {
  pv.hide(); $('play').textContent = '▶';
  map.removeLayer(dark); osm.addTo(map); map.removeLayer(wupp); markers.addTo(map);
  fitCity();
  if (radarOn) { radarGroup.addTo(map); buildRadar(); }
}
async function setMetric(m) {
  const was = metric; metric = m; haptic();
  const ro = m === 'precip' && pmode === 'radar';
  if (m !== 'precip') PIN_KEY = null;
  if (m !== 'pressure' && was !== 'pressure') {            // Ebene wechseln: Radar nur in der Ansicht Niederschlag
    if (ro && !radarOn) setRadar(true);
    else if (!ro && radarOn) { setRadar(false); if (R.wide) { R.wide = false; fitCity(); } }
  } else radarOn = ro;
  refresh();
  if (m === 'pressure' && was !== 'pressure') await enterEurope();
  else if (m !== 'pressure' && was === 'pressure') { leaveEurope(); refresh(); }
  updateWind();
  updateField();
}
function applyPrecipMode() {
  PIN_KEY = null; stopFc();
  const ro = metric === 'precip' && pmode === 'radar';
  if (ro && !radarOn) setRadar(true);
  else if (!ro && radarOn) { setRadar(false); if (R.wide) { R.wide = false; fitCity(); } }
  updateField(); refresh();
}

/* ===== Orte ===== */
function fillSelect() {
  const s = $('dist'), t = T[lang];
  s.innerHTML = '';
  ['valley', 'hills'].forEach(g => {
    const og = document.createElement('optgroup'); og.label = t[g];
    DATA.pts.filter(p => p.group === g).forEach(p => { const o = document.createElement('option'); o.value = p.id; o.textContent = p.name; og.appendChild(o); });
    s.appendChild(og);
  });
  s.value = sel;
}
function selectDistrict(id) {
  sel = id; store.set('dist', id); haptic();
  $('dist').value = id;
  renderCards(); drawMarkers();
}
function nearest(lat, lon) {
  let best = null, bd = 1e9;
  DATA.pts.forEach(p => {
    const dx = (p.lon - lon) * Math.cos(lat * Math.PI / 180) * 111.3, dy = (p.lat - lat) * 111.3, d = Math.hypot(dx, dy);
    if (d < bd) { bd = d; best = p; }
  });
  return {p: best, km: bd};
}
function onPosition(lat, lon) {
  const {p, km} = nearest(lat, lon);
  selectDistrict(p.id);
  if (km > 15) showMsg(T[lang].locOut.replace('{n}', p.name)); else statusMsg();
}
let locBusy = false, lmReady = false;
function locate() {
  if (locBusy) return;
  locBusy = true;
  const btn = $('loc');
  btn.classList.add('busy');
  let done = false;
  const end = () => { done = true; locBusy = false; btn.classList.remove('busy'); };
  const fail = () => { if (done) return; end(); showMsg(T[lang].locFail); };
  const ok = (la, lo) => { if (done) return; end(); onPosition(la, lo); };
  setTimeout(() => { if (!done) fail(); }, 12000);          // nie haengen bleiben
  const web = () => {
    if (navigator.geolocation) navigator.geolocation.getCurrentPosition(p => ok(p.coords.latitude, p.coords.longitude), fail, {timeout: 9000, maximumAge: 0});
    else fail();
  };
  try {
    if (inTg && tg.LocationManager && tg.isVersionAtLeast('8.0')) {
      const get = () => tg.LocationManager.getLocation(l => (l ? ok(l.latitude, l.longitude) : web()));
      if (lmReady || tg.LocationManager.isInited) get();
      else tg.LocationManager.init(() => { lmReady = true; get(); });
      return;
    }
  } catch (e) {}
  web();
}

/* ===== Karten der Oberflaeche ===== */
const avg = a => a.reduce((s, v) => s + v, 0) / a.length;
function stats(g) {
  const a = DATA.pts.filter(p => p.group === g && p.temp != null);
  return {n: a.length, t: avg(a.map(p => p.temp)), w: avg(a.map(p => p.wind)), p: avg(a.map(p => p.precip)), e: avg(a.map(p => p.elev ?? 0))};
}
/* ein gemeinsamer Blick auf "jetzt": Nowcast und Wettercode duerfen sich nicht widersprechen */
function ncSeries(p) {
  const n = p.nowcast;
  if (!n || !n.precip || !n.t) return [];
  const k = STATE === 'demo' ? 0 : n.t.findIndex(x => x >= berlin().q);
  return k >= 0 ? n.precip.slice(k).map(x => x || 0) : [];
}
function effCodeOf(p) {
  const c = p.code;
  if (c == null) return c;
  const wet = (c >= 51 && c <= 67) || (c >= 71 && c <= 77) || (c >= 80 && c <= 86) || c >= 95;
  if (!wet) return c;
  const a = ncSeries(p);
  const dry = a.length ? a.slice(0, 2).every(x => x < 0.05) : (p.precip || 0) < 0.1;
  return dry ? 3 : c;
}
function renderHeroBase(v, h) {
  const p = cur(), t = T[lang], u = U();
  const ec = effCodeOf(p), [, key] = wx(ec, p.day);
  const di = p.daily ? (STATE === 'demo' ? 0 : p.daily.t.indexOf(berlin().today)) : -1, d0 = di >= 0 ? p.daily : null;
  $('hero-body').innerHTML =
    `<div class="hname">${p.name}<span class="badge">${t[p.group]} · ${p.elev != null ? Math.round(p.elev) : '–'} ${u.m}</span></div>` +
    `<div class="hmain"><div class="htemp">${deg(p.temp)}</div><div class="hwx"><div class="hemo">${ico(ec, p.day, 60)}</div><div>${key ? t.wx[key] : ''}</div></div></div>` +
    `<div class="hmeta"><span>${t.feels} ${deg(p.feels)}</span>` + (d0 ? `<span>${t.hi} ${deg(d0.tmax[di])}</span><span>${t.lo} ${deg(d0.tmin[di])}</span>` : '') +
    `<span>${t.gust} ${Math.round(p.gust)}\u00a0${u.kmh}</span></div>` +
    `<div class="hvs">⛰️ ${t.vsLine}: ${sg(h.t - v.t)} °C</div>`;
}
function renderHero(v, h) {
  renderHeroBase(v, h);
  const p = cur(), row = $('hero-body').querySelector('.hname');
  if (row) row.insertAdjacentHTML('beforeend', `<button class="share" type="button" aria-label="${T[lang].share}">↗</button>`);
  setFx(p);
}
function setFx(p) {
  if (!fx) return;
  const c = effCodeOf(p), pr = p.precip || 0;
  let mode = null;
  if (c != null) { if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c >= 95) mode = 'rain'; else if ((c >= 71 && c <= 77) || c === 85 || c === 86) mode = 'snow'; }
  else if (pr >= 0.1 && !ncSeries(p).slice(0, 2).every(x => x < 0.05)) mode = p.temp <= 0.5 ? 'snow' : 'rain';
  fx.set(mode, pr);
}
function share() {
  const p = cur(), t = T[lang], v = stats('valley'), h = stats('hills'), [emo, key] = wx(effCodeOf(p), p.day);
  const text = `${emo} ${p.name}: ${deg(p.temp)}${key ? ', ' + t.wx[key] : ''}\n⛰️ ${t.vsLine}: ${sg(h.t - v.t)} °C`;
  const url = SHARE_URL || location.href.split(/[?#]/)[0];
  try { if (inTg) { tg.openTelegramLink('https://t.me/share/url?url=' + encodeURIComponent(url) + '&text=' + encodeURIComponent(text)); return; } } catch (e) {}
  if (navigator.share) { navigator.share({title: 'Wuppertal Wetter', text, url}).catch(() => {}); return; }
  if (navigator.clipboard) navigator.clipboard.writeText(text + '\n' + url).then(() => showMsg(t.copied)).catch(() => {});
}
function renderNowcast() {
  const p = cur(), t = T[lang], a = ncSeries(p);
  $('nc-card').classList.toggle('hide', !a.length);
  if (!a.length) return;
  const TH = 0.05, first = a.findIndex(x => x >= TH);
  let s;
  if (first === -1) s = t.ncDry;
  else if (first === 0) { const end = a.findIndex((x, i) => i > 0 && x < TH); s = end === -1 ? t.ncLong : t.ncEnd.replace('{m}', end * 15); }
  else s = t.ncStart.replace('{m}', first * 15);
  $('nc-sum').textContent = s;
  $('nc-card').classList.toggle('dry', first === -1);          // trocken: nur die Zeile, ohne leere Balken
  const mx = Math.max(0.6, ...a);
  $('nc-bars').innerHTML = a.map(x => `<i class="${x < TH ? 'z' : ''}" style="height:${x < TH ? 4 : Math.max(8, Math.round(x / mx * 100))}%" title="${fmt1(x)} ${U().mm}"></i>`).join('');
  $('nc-axis').innerHTML = a.map((x, i) => `<span>${i % 2 === 0 ? (i === 0 ? t.now : '+' + i * 15) : ''}</span>`).join('');
}
function renderHourly() {
  const p = cur(), h = p.hourly;
  $('hr-card').classList.toggle('hide', !h);
  if (!h) return;
  const i0 = STATE === 'demo' ? 0 : h.t.findIndex(x => x >= berlin().hour);
  if (i0 < 0) { $('hr-card').classList.add('hide'); return; }
  const out = [];
  for (let i = i0; i < Math.min(h.t.length, i0 + 24); i++) {
    const hr = +h.t[i].slice(11, 13), pr = h.precip[i];
    let hc = h.code[i];
    if (i === i0) hc = effCodeOf(Object.assign({}, p, {code: hc}));
    out.push(`<div class="hh"><span class="t0">${i === i0 ? T[lang].now : h.t[i].slice(11, 13)}</span><div class="e">${ico(hc, isNight(hr) ? 0 : 1, 30)}</div><b>${deg(h.temp[i])}</b><div class="p">${pr >= 0.1 ? fmt1(pr) + ' ' + U().mm : ''}</div></div>`);
  }
  $('hourly').innerHTML = out.join('');
}
function renderDaily() {
  const p = cur(), d = p.daily;
  $('dy-card').classList.toggle('hide', !d);
  if (!d) return;
  const today = berlin().today, s0 = STATE === 'demo' ? 0 : d.t.indexOf(today);
  if (s0 < 0) { $('dy-card').classList.add('hide'); return; }
  const gmin = Math.min(...d.tmin), gmax = Math.max(...d.tmax), span = Math.max(1, gmax - gmin);
  $('daily').innerHTML = d.t.map((day, i) => {
    if (i < s0) return '';
    const name = i === s0 ? T[lang].today : new Date(day + 'T12:00').toLocaleDateString(LOC[lang], {weekday: 'short'});
    const l = (d.tmin[i] - gmin) / span * 100, w = Math.max(4, (d.tmax[i] - d.tmin[i]) / span * 100);
    return `<div class="dr"><span>${name}</span><span>${ico(d.code[i], 1, 26)}</span><span class="lo">${deg(d.tmin[i])}</span>` +
      `<div class="track"><i style="left:${l}%;width:${w}%"></i></div><b>${deg(d.tmax[i])}</b><span class="pr">${d.precip[i] >= 0.1 ? fmt1(d.precip[i]) + ' ' + U().mm : ''}</span></div>`;
  }).join('');
}
function card(g, s) {
  const t = T[lang], u = U();
  return `<h3>${t[g]}</h3><div class="sub">${s.n} ${t.pts} · Ø ${Math.round(s.e)} ${u.m}</div><div class="big">${fmt1(s.t)} °C</div>` +
    `<div class="row"><span>${t.avgW}</span><b>${Math.round(s.w)} ${u.kmh}</b></div><div class="row"><span>${t.avgP}</span><b>${fmt1(s.p)} ${u.mm}</b></div>`;
}
async function loadAlerts() {
  try {
    const j = await getJSON('alerts.json');
    ALERTS = (Date.now() - new Date(j.updated)) < 6 * 3600e3 && Array.isArray(j.alerts) ? j.alerts : [];
  } catch (e) { ALERTS = []; }
}
function renderWarns() {
  const t = T[lang], box = $('warns'), de = lang === 'de', now = Date.now();
  const list = ALERTS.filter(a => !a.expires || Date.parse(a.expires) > now);
  box.innerHTML = list.map(a => {
    const ev = (de ? a.event_de : a.event_en) || a.event_en || a.event_de || '', title = (de ? a.headline_de : a.headline_en) || '';
    const until = a.expires ? t.until.replace('{t}', new Date(a.expires).toLocaleString(LOC[lang], {weekday: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin'})) : '';
    const desc = (de ? a.description_de : a.description_en) || '';
    return `<details class="warn sev-${esc(a.severity || 'minor')}"><summary><b>⚠️ ${esc(ev || title)}</b><span>${esc(until)}</span></summary>` +
      (title ? `<p>${esc(title)}</p>` : '') + (desc ? `<p>${esc(desc)}</p>` : '') + `<p class="src">${t.warnSrc}</p></details>`;
  }).join('');
  box.classList.toggle('hide', !list.length);
}
function renderCards() {
  if (!DATA) return;
  const t = T[lang], u = U(), v = stats('valley'), h = stats('hills');
  renderHero(v, h); renderNowcast(); renderHourly(); renderDaily(); renderWarns();
  $('c-valley').innerHTML = card('valley', v);
  $('c-hills').innerHTML = card('hills', h);
  $('diff').innerHTML = `<b>${t.diff}:</b> ${sg(h.t - v.t) || '0,0'} °C · ${sg(h.w - v.w) || '0'} ${u.kmh} · ${sg(h.p - v.p) || '0'} ${u.mm}`;
  const ice = v.t >= 1 && h.t <= 0 && (v.p > 0.05 || h.p > 0.05);
  $('alert').classList.toggle('hide', !ice);
  $('alert').innerHTML = ice ? `${t.snow} <span>${t.official} <a href="https://www.dwd.de/DE/wetter/warnungen/warnWetter_node.html" target="_blank" rel="noopener">${t.dwd}</a></span>` : '';
}

/* ===== UI ===== */
function showMsg(s) { const e = $('msg'); e.textContent = s; e.classList.toggle('hide', !s); }
function statusMsg() {
  const t = T[lang]; let s = '';
  if (metric === 'pressure') s = !GRID ? t.noGrid : GRIDSTATE === 'demo' ? t.demoGrid : '';
  else if (STATE === 'demo') s = t.demo;
  else if (STATE === 'live') s = DEBUG ? t.live : t.partial;
  else if (STATE === 'mixed') s = DEBUG ? t.mixed.replace('{h}', WHY) : '';
  else if (DATA && (Date.now() - new Date(DATA.updated)) > STALE_HOURS * 3600e3) s = t.stale.replace('{h}', STALE_HOURS);
  showMsg(s);
}
function layout() {
  const eu = metric === 'pressure';
  $('tbar').classList.toggle('hide', !eu);
  $('rbar').classList.toggle('hide', eu || !radarOn || !R.times.length);
  $('pmode').classList.toggle('hide', metric !== 'precip');
  $('fbar').classList.toggle('hide', !(metric === 'precip' && pmode === 'fc'));
}
function texts() {
  const t = T[lang], eu = metric === 'pressure';
  document.documentElement.lang = lang;
  if (R.times && R.times.length) texts2();
  document.querySelectorAll('[data-t]').forEach(e => { e.textContent = t[e.dataset.t]; });
  document.querySelectorAll('#chips [data-m]').forEach(b => b.classList.toggle('on', b.dataset.m === metric));
  document.querySelectorAll('#pmode [data-pm]').forEach(b => b.classList.toggle('on', b.dataset.pm === pmode));
  $('fend').textContent = '+' + FC.N + ' h';
  if (metric === 'precip' && pmode === 'fc' && DATA) { $('fsum').textContent = fcSummary(); setFcHour(FC.h); }
  document.querySelectorAll('.lang button').forEach(b => b.classList.toggle('on', b.dataset.l === lang));
  $('mapinfo').textContent = (eu ? t.pInfo : metric === 'wind' ? t.windInfo : metric === 'precip' && pmode === 'fc' ? t.fcInfo : t.radInfo) + (L.Browser.mobile ? ' ' + t.mapHint : '');
  $('how').classList.toggle('hide', !eu && !radarOn && metric !== 'wind' && !(metric === 'precip' && pmode === 'fc'));
  pv.opts.hl = [t.hi_, t.lo_];
  if (eu && GRID) { $('tlabel').textContent = fmtTime(pv.t); pv.redraw(); }
  if (R.times.length) { radarEnds(); showRadarFrame(R.idx); }
  let f = t.foot;
  const up = eu ? (GRID && GRIDSTATE !== 'demo' ? GRID.updated : null) : (DATA && STATE !== 'demo' ? DATA.updated : null);
  if (up) f = t.upd + ': ' + new Date(up).toLocaleString(LOC[lang]) + '. ' + f;
  $('foot').textContent = f;
}
function refresh() {
  texts(); layout(); drawLegend();
  if (DATA) { fillSelect(); renderCards(); drawMarkers(); }
  statusMsg();
}

/* ===== Ereignisse ===== */
$('chips').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.m && b.dataset.m !== metric) setMetric(b.dataset.m);
};
document.querySelector('.lang').onclick = e => { const l = e.target.dataset.l; if (l) { lang = l; store.set('lang', l); refresh(); } };
$('dist').onchange = e => selectDistrict(e.target.value);
$('loc').onclick = locate;
$('rwide').onclick = toggleWide;
$('pmode').onclick = e => { const b = e.target.closest('[data-pm]'); if (!b || b.dataset.pm === pmode) return; haptic(); pmode = b.dataset.pm; store.set('pmode', pmode); applyPrecipMode(); };
$('fplay').onclick = playFc;
$('fslider').oninput = e => { stopFc(); setFcHour(+e.target.value); };
$('hero').onclick = e => { if (e.target.closest('.share')) { haptic(); share(); } };
$('rplay').onclick = playRadar;
$('rslider').oninput = e => { stopRadar(); showRadarFrame(+e.target.value); };
$('play').onclick = () => { if (pv.playing) { pv.pause(); $('play').textContent = '▶'; } else { pv.play(); $('play').textContent = '⏸'; } };
$('tslider').oninput = e => { pv.pause(); $('play').textContent = '▶'; const t = +e.target.value; pv.setTime(t); showTime(t); pv.redraw(); };

/* ===== Start ===== */
(async function start() {
  const [l, d, pm] = await Promise.all([store.get('lang'), store.get('dist'), store.get('pmode')]);
  lang = T[l] ? l : guessLang();
  if (pm === 'fc' || pm === 'radar') pmode = pm;
  if (d) sel = d;
  texts(); layout(); drawLegend();
  try {
    await Promise.all([loadData(), loadAlerts()]);
    if (!DATA.pts.some(p => p.id === sel)) sel = DEFAULT_ID;
    cityBounds = L.latLngBounds(DATA.pts.map(p => [p.lat, p.lon]));
    fitCity();
    refresh();
  } catch (e) { showMsg('Fehler beim Laden der Daten: ' + e.message); }
  if (radarOn) buildRadar(); else map.removeLayer(radarGroup);
  layout();
  setInterval(async () => {
    try {
      await Promise.all([loadData(), loadAlerts()]);
      if (metric === 'pressure') { await loadGrid(); if (GRID) { pv.setData(GRID, true); $('tslider').max = GRID.p.length - 1; } }
      refresh();
      if (radarOn && metric !== 'pressure' && !document.hidden) buildRadar();
      if (metric === 'wind') updateWind();
    } catch (e) {}
  }, REFRESH_MIN * 60 * 1000);
})();
