'use strict';
/* ===== Konfiguration ===== */
const RADAR_URL = 'https://maps.dwd.de/geoserver/dwd/wms';
const RADAR_LAYER = 'dwd:Niederschlagsradar';
const STALE_HOURS = 3, REFRESH_MIN = 10, RADAR_STEP = 10 * 60e3;
const LOC = {de: 'de-DE', ru: 'ru-RU', en: 'en-GB'};
const DEFAULT_ID = 'elberfeld';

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

/* ===== Texte ===== */
const T = {
 de: {temp:'Temperatur', precip:'Regen', wind:'Wind', pressure:'Luftdruck', radar:'📡 Radar',
  feels:'Gefühlt', hi:'Max', lo:'Min', gust:'Böen', elev:'Höhe', valley:'Tal', hills:'Höhen', pts:'Punkte',
  vsLine:'Höhen gegenüber Tal', nc:'Nächste 2 Stunden', hourly:'Nächste Stunden', daily:'Nächste Tage', today:'Heute', now:'Jetzt',
  ncDry:'Kein Niederschlag in den nächsten 2 Stunden.', ncStart:'Niederschlag beginnt in ca. {m} Min.',
  ncEnd:'Niederschlag jetzt, endet in ca. {m} Min.', ncLong:'Niederschlag hält die nächsten 2 Stunden an.',
  vh:'Tal gegen Höhen',
  vhInfo:'Wuppertal liegt im engen Tal der Wupper (Elberfeld, Barmen: etwa 150–200 m), ringsum liegen Höhenzüge (Ronsdorf, Cronenberg, Küllenhahn: etwa 250–330 m). Pro 100 m Höhe ist es im Schnitt rund 0,6 °C kälter und windiger, und bei Frost fällt oben Schnee, während es unten noch regnet.',
  avgW:'Wind Ø', avgP:'Niederschlag Ø', diff:'Höhen minus Tal',
  snow:'❄️ Im Tal Regen oder knapp über 0 °C, auf den Höhen Frost: dort kann es schneien oder glatt werden.',
  official:'Nicht amtlich. Amtliche Warnungen:', dwd:'DWD',
  pTitle:'Luftdruck über Europa',
  pInfo:'Farbfläche: Luftdruck auf Meereshöhe. Weiße Linien: Isobaren (alle 4 hPa). H und T markieren Hoch- und Tiefdruckgebiete, die weißen Striche zeigen den Wind. Tiefs bringen meist Wolken, Wind und Niederschlag, Hochs eher ruhiges, trockenes Wetter.',
  radInfo:'Regenradar (DWD): farbige Flächen zeigen, wo es regnet oder schneit; je kräftiger die Farbe, desto stärker. Ältere Bilder links, Prognose rechts.',
  mapHint:'Karte mit zwei Fingern verschieben.', min:'Min', fc:'Prognose', hi_:'H', lo_:'T', wupp:'Wuppertal',
  locFail:'Standort nicht verfügbar.', locOut:'Du bist nicht in Wuppertal. Zeige {n}.',
  demo:'Demo-Daten (synthetisch). Echte Werte erscheinen, sobald weather.json vorliegt (GitHub-Action „Update weather“ starten).',
  stale:'Daten sind älter als {h} Stunden.', live:'Aktuelle Werte direkt von Open-Meteo geladen (weather.json fehlt oder ist veraltet), ohne Stunden- und Tagesprognose.',
  demoGrid:'Demo-Druckfeld (synthetisch). Echte Daten erscheinen, sobald grid.json vorliegt.', noGrid:'Druckdaten konnten nicht geladen werden.',
  radarErr:'Radar konnte nicht geladen werden (DWD-Dienst).', upd:'Stand',
  foot:'Modellprognose, keine Messung. Daten: DWD ICON via Open-Meteo.com (CC BY 4.0). Radar: Deutscher Wetterdienst. Karte: © OpenStreetMap. Inoffizielles Projekt.',
  wx:{clear:'Klar', mclear:'Überwiegend klar', pcloud:'Teils bewölkt', cloud:'Bedeckt', fog:'Nebel', drizzle:'Nieselregen', rain:'Regen',
   frain:'Gefrierender Regen', snow:'Schnee', shower:'Schauer', sshower:'Schneeschauer', thunder:'Gewitter'}},
 ru: {temp:'Температура', precip:'Дождь', wind:'Ветер', pressure:'Давление', radar:'📡 Радар',
  feels:'Ощущается', hi:'Макс', lo:'Мин', gust:'Порывы', elev:'Высота', valley:'Долина', hills:'Холмы', pts:'точек',
  vsLine:'Холмы относительно долины', nc:'Ближайшие 2 часа', hourly:'Ближайшие часы', daily:'Ближайшие дни', today:'Сегодня', now:'Сейчас',
  ncDry:'Осадков в ближайшие 2 часа не ожидается.', ncStart:'Осадки начнутся примерно через {m} мин.',
  ncEnd:'Сейчас осадки, закончатся примерно через {m} мин.', ncLong:'Осадки продлятся все ближайшие 2 часа.',
  vh:'Долина против холмов',
  vhInfo:'Вупперталь лежит в узкой долине реки Вуппер (Эльберфельд, Бармен: около 150–200 м), а вокруг холмы (Ронсдорф, Кроненберг, Кюленхан: около 250–330 м). На каждые 100 м высоты в среднем примерно на 0,6 °C холоднее и ветреннее, а при морозе наверху идёт снег, пока внизу ещё дождь.',
  avgW:'Ветер, ср.', avgP:'Осадки, ср.', diff:'Холмы минус долина',
  snow:'❄️ В долине дождь или чуть выше 0 °C, на холмах мороз: наверху возможен снег или гололёд.',
  official:'Неофициально. Официальные предупреждения:', dwd:'DWD',
  pTitle:'Давление над Европой',
  pInfo:'Цвет: давление, приведённое к уровню моря. Белые линии: изобары (через 4 гПа). В и Н отмечают области высокого и низкого давления, белые штрихи показывают ветер. Низкое давление чаще приносит облака, ветер и осадки, высокое: спокойную сухую погоду.',
  radInfo:'Радар осадков (DWD): цветные пятна показывают, где идёт дождь или снег; чем ярче, тем сильнее. Слева прошлые кадры, справа прогноз.',
  mapHint:'Двигайте карту двумя пальцами.', min:'мин', fc:'прогноз', hi_:'В', lo_:'Н', wupp:'Вупперталь',
  locFail:'Не удалось определить местоположение.', locOut:'Вы не в Вуппертале. Показываю: {n}.',
  demo:'Демо-данные (синтетические). Реальные значения появятся, когда будет weather.json (запустите Action «Update weather»).',
  stale:'Данные старше {h} ч.', live:'Текущие значения загружены напрямую из Open-Meteo (weather.json нет или он устарел), без прогноза по часам и дням.',
  demoGrid:'Демо-поле давления (синтетическое). Реальные данные появятся, когда будет grid.json.', noGrid:'Не удалось загрузить данные о давлении.',
  radarErr:'Радар не загрузился (сервис DWD).', upd:'Обновлено',
  foot:'Модельный прогноз, не измерение. Данные: DWD ICON через Open-Meteo.com (CC BY 4.0). Радар: Deutscher Wetterdienst. Карта: © OpenStreetMap. Неофициальный проект.',
  wx:{clear:'Ясно', mclear:'Преимущественно ясно', pcloud:'Переменная облачность', cloud:'Пасмурно', fog:'Туман', drizzle:'Морось', rain:'Дождь',
   frain:'Ледяной дождь', snow:'Снег', shower:'Ливень', sshower:'Снегопад', thunder:'Гроза'}},
 en: {temp:'Temperature', precip:'Rain', wind:'Wind', pressure:'Pressure', radar:'📡 Radar',
  feels:'Feels like', hi:'High', lo:'Low', gust:'Gusts', elev:'Elevation', valley:'Valley', hills:'Hills', pts:'points',
  vsLine:'Hills vs valley', nc:'Next 2 hours', hourly:'Next hours', daily:'Next days', today:'Today', now:'Now',
  ncDry:'No precipitation in the next 2 hours.', ncStart:'Precipitation starts in about {m} min.',
  ncEnd:'Precipitation now, ending in about {m} min.', ncLong:'Precipitation continues for the next 2 hours.',
  vh:'Valley vs hills',
  vhInfo:'Wuppertal sits in the narrow Wupper valley (Elberfeld, Barmen: about 150–200 m) surrounded by hills (Ronsdorf, Cronenberg, Küllenhahn: about 250–330 m). Every 100 m of height is on average about 0.6 °C colder and windier, and in frost it snows up top while it still rains below.',
  avgW:'Wind avg', avgP:'Precipitation avg', diff:'Hills minus valley',
  snow:'❄️ Rain or just above 0 °C in the valley, frost on the hills: snow or ice possible up there.',
  official:'Not official. Official warnings:', dwd:'DWD',
  pTitle:'Pressure over Europe',
  pInfo:'Colour: sea-level pressure. White lines: isobars (every 4 hPa). H and L mark high- and low-pressure systems, the white streaks show the wind. Lows usually bring cloud, wind and rain, highs calmer, drier weather.',
  radInfo:'Rain radar (DWD): coloured areas show where it rains or snows; the stronger the colour, the heavier. Past frames on the left, forecast on the right.',
  mapHint:'Move the map with two fingers.', min:'min', fc:'forecast', hi_:'H', lo_:'L', wupp:'Wuppertal',
  locFail:'Location not available.', locOut:'You are not in Wuppertal. Showing {n}.',
  demo:'Demo data (synthetic). Real values appear once weather.json exists (run the “Update weather” action).',
  stale:'Data is older than {h} hours.', live:'Current values loaded directly from Open-Meteo (weather.json missing or outdated), without hourly and daily forecast.',
  demoGrid:'Demo pressure field (synthetic). Real data appears once grid.json exists.', noGrid:'Pressure data could not be loaded.',
  radarErr:'Radar failed to load (DWD service).', upd:'Updated',
  foot:'Model forecast, not a measurement. Data: DWD ICON via Open-Meteo.com (CC BY 4.0). Radar: Deutscher Wetterdienst. Map: © OpenStreetMap. Unofficial project.',
  wx:{clear:'Clear', mclear:'Mostly clear', pcloud:'Partly cloudy', cloud:'Overcast', fog:'Fog', drizzle:'Drizzle', rain:'Rain',
   frain:'Freezing rain', snow:'Snow', shower:'Showers', sshower:'Snow showers', thunder:'Thunderstorm'}}
};

/* WMO-Code -> [Emoji, Textschluessel] */
function wx(code, day) {
  const n = day === 0;
  if (code == null) return ['🌡️', null];
  if (code === 0) return [n ? '🌙' : '☀️', 'clear'];
  if (code === 1) return [n ? '🌙' : '🌤️', 'mclear'];
  if (code === 2) return [n ? '☁️' : '⛅', 'pcloud'];
  if (code === 3) return ['☁️', 'cloud'];
  if (code === 45 || code === 48) return ['🌫️', 'fog'];
  if (code >= 51 && code <= 55) return ['🌦️', 'drizzle'];
  if (code === 56 || code === 57 || code === 66 || code === 67) return ['🌧️', 'frain'];
  if (code >= 61 && code <= 65) return ['🌧️', 'rain'];
  if (code >= 71 && code <= 77) return ['🌨️', 'snow'];
  if (code >= 80 && code <= 82) return ['🌦️', 'shower'];
  if (code === 85 || code === 86) return ['🌨️', 'sshower'];
  if (code >= 95) return ['⛈️', 'thunder'];
  return ['🌡️', null];
}

/* ===== Zustand ===== */
const $ = id => document.getElementById(id);
let lang = 'de', metric = 'temp', sel = DEFAULT_ID, radarOn = true;
let DATA = null, STATE = '', GRID = null, GRIDSTATE = '', cityBounds = null;

function guessLang() {
  const c = ((tg && tg.initDataUnsafe && tg.initDataUnsafe.user && tg.initDataUnsafe.user.language_code) || navigator.language || 'de').slice(0, 2);
  return T[c] ? c : 'de';
}
function berlin() {
  const o = {};
  new Intl.DateTimeFormat('en-CA', {timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'})
    .formatToParts(new Date()).forEach(x => { o[x.type] = x.value; });
  return {today: `${o.year}-${o.month}-${o.day}`, hour: `${o.year}-${o.month}-${o.day}T${o.hour}:00`};
}
const fmt1 = v => (Math.round(v * 10) / 10).toFixed(1);
const sg = x => (x > 0 ? '+' : '') + fmt1(x);

/* ===== Farbskalen ===== */
const M = {
  temp: {unit: '°C', fmt: v => Math.round(v), key: 'temp',
    stops: [[-10, '#3b4cc0'], [0, '#6fa8dc'], [5, '#9fd3c7'], [10, '#f4e37a'], [15, '#f4b860'], [20, '#e8743b'], [30, '#b40426']]},
  precip: {unit: 'mm', fmt: v => v.toFixed(1), key: 'precip',
    stops: [[0, '#eef2f5'], [0.1, '#a6d4ff'], [1, '#4a90e2'], [5, '#1e3a8a']]},
  wind: {unit: 'km/h', fmt: v => Math.round(v), key: 'wind',
    stops: [[0, '#e8f5e9'], [15, '#c5e1a5'], [30, '#ffd54f'], [50, '#ff8a65'], [80, '#c62828']]},
  pressure: {unit: 'hPa', stops: PF.STOPS}
};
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
async function loadData() {
  const pts = (await getJSON('points.json')).points;
  let w = null; STATE = '';
  try { w = await getJSON('weather.json'); STATE = 'file'; } catch (e) {}
  if (!w || (Date.now() - new Date(w.updated)) > STALE_HOURS * 3600e3) {
    try { w = await fetchLive(pts); STATE = 'live'; } catch (e) {}
  }
  if (!w) { w = await getJSON('sample.json'); STATE = 'demo'; }
  const by = Object.fromEntries(w.points.map(p => [p.id, p]));
  DATA = {updated: w.updated, pts: pts.map(p => ({...p, ...by[p.id]}))};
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

function drawMarkers() {
  markers.clearLayers();
  if (!DATA || metric === 'pressure') return;
  const m = M[metric];
  DATA.pts.forEach(p => {
    if (p[m.key] == null) return;
    const c = col(metric, p[m.key]);
    const icon = L.divIcon({className: '', iconSize: [34, 34],
      html: `<div class="pin ${p.group}${p.id === sel ? ' sel' : ''}" style="background:${c};color:${txt(c)}">${m.fmt(p[m.key])}</div>`});
    L.marker([p.lat, p.lon], {icon}).addTo(markers).on('click', () => selectDistrict(p.id));
  });
}
function drawLegend() {
  const m = M[metric], s = m.stops;
  $('legend').style.background = 'linear-gradient(90deg,' + s.map(x => x[1]).join(',') + ')';
  $('lg-a').textContent = s[0][0] + ' ' + m.unit;
  $('lg-b').textContent = s[s.length - 1][0] + ' ' + m.unit;
}

/* ===== Radar-Schleife ===== */
const R = {layers: [], times: [], idx: 0, nowIdx: 0, timer: null, ok: 0, err: 0};
async function radarTimeline() {
  const now = Date.now();
  let start = null, end = null;
  try {
    const x = await (await fetch(RADAR_URL + '?service=WMS&version=1.3.0&request=GetCapabilities')).text();
    const i = x.indexOf('<Name>' + RADAR_LAYER + '</Name>');
    if (i >= 0) {
      const m = x.slice(i, i + 400000).match(/(\d{4}-\d\d-\d\dT[\d:.]+Z)\/(\d{4}-\d\d-\d\dT[\d:.]+Z)\/PT5M/);
      if (m) { start = Date.parse(m[1]); end = Date.parse(m[2]); }
    }
  } catch (e) {}
  if (!end) end = now - 12 * 60e3;          // ohne Capabilities nur Beobachtung
  end = Math.floor(end / 300e3) * 300e3;
  const t0 = Math.max(now - 2 * 3600e3, start || 0);
  const times = [];
  for (let t = end; t >= t0; t -= RADAR_STEP) times.unshift(t);
  let nowIdx = 0;
  times.forEach((t, i) => { if (t <= now) nowIdx = i; });
  return {times, nowIdx};
}
function radarLabel(t) {
  const d = Math.round((t - Date.now()) / 300e3) * 5, T_ = T[lang];
  if (Math.abs(d) <= 5) return T_.now;
  return (d > 0 ? '+' : '−') + Math.abs(d) + ' ' + T_.min + (d > 0 ? ' · ' + T_.fc : '');
}
function showRadarFrame(i) {
  R.idx = i;
  R.layers.forEach((l, k) => l.setOpacity(k === i ? 0.7 : 0));
  $('rslider').value = i;
  $('rlabel').textContent = R.times.length ? radarLabel(R.times[i]) : '';
}
function stopRadar() { clearInterval(R.timer); R.timer = null; $('rplay').textContent = '▶'; }
function playRadar() {
  if (R.timer) return stopRadar();
  $('rplay').textContent = '⏸';
  R.timer = setInterval(() => showRadarFrame((R.idx + 1) % R.layers.length), 700);
}
async function buildRadar() {
  stopRadar();
  radarGroup.clearLayers(); R.layers = []; R.ok = 0; R.err = 0;
  const {times, nowIdx} = await radarTimeline();
  R.times = times;
  times.forEach((t, k) => {
    const l = L.tileLayer.wms(RADAR_URL, {layers: RADAR_LAYER, format: 'image/png', transparent: true, version: '1.3.0',
      time: new Date(t).toISOString().replace('.000', ''), opacity: 0, attribution: k === 0 ? 'Radar © DWD' : ''});
    l.on('tileload', () => { R.ok++; });
    l.on('tileerror', () => { if (++R.err >= 10 && R.ok === 0) showMsg(T[lang].radarErr); });
    radarGroup.addLayer(l); R.layers.push(l);
  });
  $('rslider').max = Math.max(0, times.length - 1);
  showRadarFrame(nowIdx);
}
function setRadar(on) {
  radarOn = on; store.set('radar', on ? '1' : '0');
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
  map.setView([51, 8], window.innerWidth < 600 ? 4 : 5, {animate: false});
  if (!GRID) await loadGrid();
  if (metric !== 'pressure') return;
  if (GRID) { pv.opts.hl = [T[lang].hi_, T[lang].lo_]; pv.setData(GRID); pv.show(); $('tslider').max = GRID.p.length - 1; showTime(0); }
  statusMsg();
}
function leaveEurope() {
  pv.hide(); $('play').textContent = '▶';
  map.removeLayer(dark); osm.addTo(map); map.removeLayer(wupp); markers.addTo(map);
  if (cityBounds) map.fitBounds(cityBounds, {animate: false}); else map.setView([51.255, 7.15], 12, {animate: false});
  if (radarOn) { radarGroup.addTo(map); buildRadar(); }
}
async function setMetric(m) {
  const was = metric; metric = m; haptic();
  refresh();
  if (m === 'pressure' && was !== 'pressure') await enterEurope();
  else if (m !== 'pressure' && was === 'pressure') { leaveEurope(); refresh(); }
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
function locate() {
  const fail = () => showMsg(T[lang].locFail);
  try {
    if (inTg && tg.LocationManager && tg.isVersionAtLeast('8.0')) {
      tg.LocationManager.init(() => tg.LocationManager.getLocation(l => (l ? onPosition(l.latitude, l.longitude) : fail())));
      return;
    }
  } catch (e) {}
  if (navigator.geolocation) navigator.geolocation.getCurrentPosition(p => onPosition(p.coords.latitude, p.coords.longitude), fail, {timeout: 8000});
  else fail();
}

/* ===== Karten der Oberflaeche ===== */
const avg = a => a.reduce((s, v) => s + v, 0) / a.length;
function stats(g) {
  const a = DATA.pts.filter(p => p.group === g && p.temp != null);
  return {n: a.length, t: avg(a.map(p => p.temp)), w: avg(a.map(p => p.wind)), p: avg(a.map(p => p.precip)), e: avg(a.map(p => p.elev ?? 0))};
}
function renderHero(v, h) {
  const p = cur(), t = T[lang];
  const [emo, key] = wx(p.code, p.day);
  const d0 = p.daily;
  const vs = h.t - v.t;
  $('hero').innerHTML =
    `<div class="hname">${p.name}<span class="badge">${t[p.group]} · ${p.elev != null ? Math.round(p.elev) : '–'} m</span></div>` +
    `<div class="hmain"><div class="htemp">${Math.round(p.temp)}°</div><div class="hwx"><div class="hemo">${emo}</div><div>${key ? t.wx[key] : ''}</div></div></div>` +
    `<div class="hmeta">${t.feels} ${Math.round(p.feels)}°` + (d0 ? ` · ${t.hi} ${Math.round(d0.tmax[0])}° · ${t.lo} ${Math.round(d0.tmin[0])}°` : '') +
    ` · ${t.gust} ${Math.round(p.gust)} km/h</div>` +
    `<div class="hvs">⛰️ ${t.vsLine}: ${sg(vs)} °C</div>`;
}
function renderNowcast() {
  const p = cur(), t = T[lang], n = p.nowcast;
  $('nc-card').classList.toggle('hide', !n || !n.precip || !n.precip.length);
  if (!n || !n.precip) return;
  const a = n.precip.map(x => x || 0), TH = 0.05;
  const first = a.findIndex(x => x >= TH);
  let s;
  if (first === -1) s = t.ncDry;
  else if (first === 0) { const end = a.findIndex((x, i) => i > 0 && x < TH); s = end === -1 ? t.ncLong : t.ncEnd.replace('{m}', end * 15); }
  else s = t.ncStart.replace('{m}', first * 15);
  $('nc-sum').textContent = s;
  const mx = Math.max(0.6, ...a);
  $('nc-bars').innerHTML = a.map(x => `<i class="${x < TH ? 'z' : ''}" style="height:${x < TH ? 4 : Math.max(8, Math.round(x / mx * 100))}%" title="${x} mm"></i>`).join('');
  $('nc-axis').innerHTML = a.map((x, i) => `<span>${i % 2 === 0 ? (i === 0 ? t.now : '+' + i * 15) : ''}</span>`).join('');
}
function renderHourly() {
  const p = cur(), h = p.hourly;
  $('hr-card').classList.toggle('hide', !h);
  if (!h) return;
  let i0 = h.t.findIndex(x => x >= berlin().hour); if (i0 < 0) i0 = 0;
  const out = [];
  for (let i = i0; i < Math.min(h.t.length, i0 + 24); i++) {
    const [emo] = wx(h.code[i], 1), pr = h.precip[i];
    out.push(`<div class="hh"><span class="t0">${i === i0 ? T[lang].now : h.t[i].slice(11, 13)}</span><div class="e">${emo}</div><b>${Math.round(h.temp[i])}°</b><div class="p">${pr >= 0.1 ? fmt1(pr) + ' mm' : ''}</div></div>`);
  }
  $('hourly').innerHTML = out.join('');
}
function renderDaily() {
  const p = cur(), d = p.daily;
  $('dy-card').classList.toggle('hide', !d);
  if (!d) return;
  const gmin = Math.min(...d.tmin), gmax = Math.max(...d.tmax), span = Math.max(1, gmax - gmin), today = berlin().today;
  $('daily').innerHTML = d.t.map((day, i) => {
    const name = day === today ? T[lang].today : new Date(day + 'T12:00').toLocaleDateString(LOC[lang], {weekday: 'short'});
    const l = (d.tmin[i] - gmin) / span * 100, w = Math.max(4, (d.tmax[i] - d.tmin[i]) / span * 100);
    return `<div class="dr"><span>${name}</span><span>${wx(d.code[i], 1)[0]}</span><span class="lo">${Math.round(d.tmin[i])}°</span>` +
      `<div class="track"><i style="left:${l}%;width:${w}%"></i></div><b>${Math.round(d.tmax[i])}°</b><span class="pr">${d.precip[i] >= 0.1 ? fmt1(d.precip[i]) + ' mm' : ''}</span></div>`;
  }).join('');
}
function card(g, s) {
  const t = T[lang];
  return `<h3>${t[g]} · ${s.n} ${t.pts} · Ø ${Math.round(s.e)} m</h3><div class="big">${fmt1(s.t)} °C</div>` +
    `<div class="row"><span>${t.avgW}</span><b>${Math.round(s.w)} km/h</b></div><div class="row"><span>${t.avgP}</span><b>${fmt1(s.p)} mm</b></div>`;
}
function renderCards() {
  if (!DATA) return;
  const t = T[lang], v = stats('valley'), h = stats('hills');
  renderHero(v, h); renderNowcast(); renderHourly(); renderDaily();
  $('c-valley').innerHTML = card('valley', v);
  $('c-hills').innerHTML = card('hills', h);
  $('diff').innerHTML = `<div><b>${t.diff}:</b> ${sg(h.t - v.t)} °C · ${sg(h.w - v.w)} km/h · ${sg(h.p - v.p)} mm</div>`;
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
  else if (STATE === 'live') s = t.live;
  else if (DATA && (Date.now() - new Date(DATA.updated)) > STALE_HOURS * 3600e3) s = t.stale.replace('{h}', STALE_HOURS);
  showMsg(s);
}
function layout() {
  const eu = metric === 'pressure';
  $('tbar').classList.toggle('hide', !eu);
  $('rbar').classList.toggle('hide', eu || !radarOn);
  $('radchip').classList.toggle('hide', eu);
  $('radchip').classList.toggle('on', radarOn && !eu);
}
function texts() {
  const t = T[lang], eu = metric === 'pressure';
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-t]').forEach(e => { e.textContent = t[e.dataset.t]; });
  document.querySelectorAll('#chips [data-m]').forEach(b => b.classList.toggle('on', b.dataset.m === metric));
  document.querySelectorAll('.lang button').forEach(b => b.classList.toggle('on', b.dataset.l === lang));
  $('mapinfo').textContent = (eu ? t.pInfo : t.radInfo) + (L.Browser.mobile ? ' ' + t.mapHint : '');
  pv.opts.hl = [t.hi_, t.lo_];
  if (eu && GRID) { $('tlabel').textContent = fmtTime(pv.t); pv.redraw(); }
  if (R.times.length) $('rlabel').textContent = radarLabel(R.times[R.idx]);
  let f = t.foot;
  const u = eu ? (GRID && GRIDSTATE !== 'demo' ? GRID.updated : null) : (DATA && STATE !== 'demo' ? DATA.updated : null);
  if (u) f = t.upd + ': ' + new Date(u).toLocaleString(LOC[lang]) + '. ' + f;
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
  if (b.id === 'radchip') { haptic(); setRadar(!radarOn); return; }
  if (b.dataset.m && b.dataset.m !== metric) setMetric(b.dataset.m);
};
document.querySelector('.lang').onclick = e => { const l = e.target.dataset.l; if (l) { lang = l; store.set('lang', l); refresh(); } };
$('dist').onchange = e => selectDistrict(e.target.value);
$('loc').onclick = locate;
$('rplay').onclick = playRadar;
$('rslider').oninput = e => { stopRadar(); showRadarFrame(+e.target.value); };
$('play').onclick = () => { if (pv.playing) { pv.pause(); $('play').textContent = '▶'; } else { pv.play(); $('play').textContent = '⏸'; } };
$('tslider').oninput = e => { pv.pause(); $('play').textContent = '▶'; const t = +e.target.value; pv.setTime(t); showTime(t); pv.redraw(); };

/* ===== Start ===== */
(async function start() {
  const [l, d, r] = await Promise.all([store.get('lang'), store.get('dist'), store.get('radar')]);
  lang = T[l] ? l : guessLang();
  if (d) sel = d;
  if (r === '0') radarOn = false;
  texts(); layout(); drawLegend();
  try {
    await loadData();
    if (!DATA.pts.some(p => p.id === sel)) sel = DEFAULT_ID;
    cityBounds = L.latLngBounds(DATA.pts.map(p => [p.lat, p.lon])).pad(0.1);
    map.fitBounds(cityBounds);
    refresh();
  } catch (e) { showMsg('Fehler beim Laden der Daten: ' + e.message); }
  if (radarOn) buildRadar(); else map.removeLayer(radarGroup);
  layout();
  setInterval(async () => {
    try {
      await loadData();
      if (metric === 'pressure') { await loadGrid(); if (GRID) { pv.setData(GRID, true); $('tslider').max = GRID.p.length - 1; } }
      refresh();
      if (radarOn && metric !== 'pressure' && !document.hidden) buildRadar();
    } catch (e) {}
  }, REFRESH_MIN * 60 * 1000);
})();
