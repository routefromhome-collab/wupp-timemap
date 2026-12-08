'use strict';
/* Texte (DE / RU / EN) und Wettercodes. Neue Sprache = neuer Block mit denselben Schluesseln. */
const T = {
 de: {temp:'Temperatur', precip:'Niederschlag', wind:'Wind', pressure:'Luftdruck', radar:'📡 Radar',
  feels:'Gefühlt', hi:'Max', lo:'Min', gust:'Böen', valley:'Tal', hills:'Höhen', pts:'Punkte',
  vsLine:'Höhen gegenüber Tal', nc:'Nächste 2 Stunden', hourly:'Nächste Stunden', daily:'Nächste Tage', today:'Heute', now:'Jetzt',
  ncDry:'Kein Niederschlag in den nächsten 2 Stunden.', ncStart:'Niederschlag beginnt in ca. {m} Min.',
  ncEnd:'Niederschlag jetzt, endet in ca. {m} Min.', ncLong:'Niederschlag hält die nächsten 2 Stunden an.',
  vh:'Tal gegen Höhen',
  vhInfo:'Wuppertal liegt im engen Tal der Wupper (Elberfeld, Barmen: etwa 150–200 m), ringsum liegen Höhenzüge (Ronsdorf, Cronenberg, Küllenhahn: etwa 250–330 m). Pro 100 m Höhe ist es im Schnitt rund 0,6 °C kälter und windiger, und bei Frost fällt oben Schnee, während es unten noch regnet.',
  avgW:'Wind Ø', avgP:'Niederschlag Ø', diff:'Höhen minus Tal',
  snow:'❄️ Im Tal Regen oder knapp über 0 °C, auf den Höhen Frost: dort kann es schneien oder glatt werden.',
  official:'Nicht amtlich. Amtliche Warnungen:', dwd:'DWD',
  pInfo:'Farbfläche: Luftdruck auf Meereshöhe. Weiße Linien: Isobaren (alle 4 hPa). H und T markieren Hoch- und Tiefdruckgebiete, die weißen Striche zeigen den Wind. Tiefs bringen meist Wolken, Wind und Niederschlag, Hochs eher ruhiges, trockenes Wetter. Der Regler zeigt die nächsten 48 Stunden.',
  radInfo:'Regenradar (DWD): Farbige Flächen zeigen, wo es regnet oder schneit, je kräftiger die Farbe, desto stärker. Mit dem Regler wählst du den Zeitpunkt: links bis 2 Stunden zurück, rechts die Prognose. Keine Farbe heißt trocken.',
  obs:'Beobachtung', fc:'Prognose', ago:'vor {m} Min.', inn:'in {m} Min.',
  how:'ⓘ So liest du die Karte',
  share:'Teilen', copied:'Text kopiert.', until:'bis {t}', warnSrc:'Quelle: Deutscher Wetterdienst (DWD) via Bright Sky.',
  mapHint:'Karte mit zwei Fingern verschieben.', hi_:'H', lo_:'T', wupp:'Wuppertal',
  locFail:'Standort nicht verfügbar.', locOut:'Du bist nicht in Wuppertal. Zeige {n}.',
  demo:'Demo-Daten (synthetisch). Echte Werte erscheinen, sobald weather.json vorliegt (GitHub-Action „Update weather“ starten).',
  stale:'Daten sind älter als {h} Stunden.', partial:'Stunden- und Tagesprognose sind gerade nicht verfügbar.',
  live:'weather.json fehlt (GitHub-Action „Update weather“ prüfen). Aktuelle Werte direkt von Open-Meteo, ohne Stunden- und Tagesprognose.',
  mixed:'weather.json ist {h} Std. alt (GitHub-Action „Update weather“ prüfen). Aktuelle Werte live von Open-Meteo, Stunden- und Tagesprognose aus der Datei.',
  demoGrid:'Demo-Druckfeld (synthetisch). Echte Daten erscheinen, sobald grid.json vorliegt.', noGrid:'Druckdaten konnten nicht geladen werden.',
  windInfo:'Die bewegten Linien zeigen, woher der Wind weht und wie stark. Sie sind zwischen den Messpunkten aus Modelldaten (DWD ICON) berechnet, also eine Näherung. Länge und Dichte wachsen mit der Windstärke. Die Zahlen in den Punkten sind km/h.', windErr:'Winddaten konnten nicht geladen werden.', pmFc:'Prognose', pmRad:'Radar', fcTag:'Modell', lgRain:'Regen', lgSnow:'Schnee', inh:'in {h} h', fcNone:'In den nächsten 24 Stunden ist hier kein nennenswerter Niederschlag zu erwarten.', fcPeak:'Am meisten {k}: {t} Uhr (bis {v} {u}/h)', fcInfo:'Die Flächen zeigen den vom Modell (DWD ICON) vorhergesagten Niederschlag, zwischen den Punkten berechnet. Blau bis violett = Regen, hell bis lila = Schnee (ab 0 °C abwärts, dazwischen Mischfarben). Je dunkler, desto mehr. Auf den Höhen kann Schnee liegen, während es im Tal regnet. Modellrechnung, keine Messung. Der Regler reicht 24 Stunden voraus.', rwide:'🔍 Weiter raus', rcity:'📍 Stadt', rnote:'Hintergrund: gemessener DWD-Regenradar. Punkte: Modellprognose in mm. Keine Farbe im Hintergrund heißt trocken.', radarErr:'Radar konnte nicht geladen werden (DWD-Dienst).', upd:'Stand',
  foot:'Modellprognose, keine Messung. Daten: DWD ICON via Open-Meteo.com (CC BY 4.0). Radar: Deutscher Wetterdienst. Karte: © OpenStreetMap. Inoffizielles Projekt.',
  u:{kmh:'km/h', mm:'mm', m:'m', min:'Min.', h:'Std.'},
  wx:{clear:'Klar', mclear:'Überwiegend klar', pcloud:'Teils bewölkt', cloud:'Bedeckt', fog:'Nebel', drizzle:'Nieselregen', rain:'Regen',
   frain:'Gefrierender Regen', snow:'Schnee', shower:'Schauer', sshower:'Schneeschauer', thunder:'Gewitter'}},
 ru: {temp:'Температура', precip:'Осадки', wind:'Ветер', pressure:'Давление', radar:'📡 Радар',
  feels:'Ощущается', hi:'Макс', lo:'Мин', gust:'Порывы', valley:'Долина', hills:'Холмы', pts:'точек',
  vsLine:'Холмы относительно долины', nc:'Ближайшие 2 часа', hourly:'Ближайшие часы', daily:'Ближайшие дни', today:'Сегодня', now:'Сейчас',
  ncDry:'Осадков в ближайшие 2 часа не ожидается.', ncStart:'Осадки начнутся примерно через {m} мин.',
  ncEnd:'Сейчас осадки, закончатся примерно через {m} мин.', ncLong:'Осадки продлятся все ближайшие 2 часа.',
  vh:'Долина против холмов',
  vhInfo:'Вупперталь лежит в узкой долине реки Вуппер (Эльберфельд, Бармен: около 150–200 м), а вокруг холмы (Ронсдорф, Кроненберг, Кюленхан: около 250–330 м). На каждые 100 м высоты в среднем примерно на 0,6 °C холоднее и ветреннее, а при морозе наверху идёт снег, пока внизу ещё дождь.',
  avgW:'Ветер, ср.', avgP:'Осадки, ср.', diff:'Холмы минус долина',
  snow:'❄️ В долине дождь или чуть выше 0 °C, на холмах мороз: наверху возможен снег или гололёд.',
  official:'Неофициально. Официальные предупреждения:', dwd:'DWD',
  pInfo:'Цвет: давление, приведённое к уровню моря. Белые линии: изобары (через 4 гПа). В и Н отмечают области высокого и низкого давления, белые штрихи показывают ветер. Низкое давление чаще приносит облака, ветер и осадки, высокое: спокойную сухую погоду. Ползунок показывает ближайшие 48 часов.',
  radInfo:'Радар осадков (DWD): цветные пятна показывают, где идёт дождь или снег, чем ярче, тем сильнее. Ползунок выбирает момент времени: слева до 2 часов назад, справа прогноз. Нет цвета: сухо.',
  obs:'Наблюдение', fc:'Прогноз', ago:'{m} мин назад', inn:'через {m} мин',
  how:'ⓘ Как читать карту',
  share:'Поделиться', copied:'Текст скопирован.', until:'до {t}', warnSrc:'Источник: Deutscher Wetterdienst (DWD) через Bright Sky. Текст предупреждения на английском.',
  mapHint:'Двигайте карту двумя пальцами.', hi_:'В', lo_:'Н', wupp:'Вупперталь',
  locFail:'Не удалось определить местоположение.', locOut:'Вы не в Вуппертале. Показываю: {n}.',
  demo:'Демо-данные (синтетические). Реальные значения появятся, когда будет weather.json (запустите Action «Update weather»).',
  stale:'Данные старше {h} ч.', partial:'Прогноз по часам и дням сейчас недоступен.',
  live:'weather.json не найден (проверьте Action «Update weather»). Текущие значения напрямую из Open-Meteo, без прогноза по часам и дням.',
  mixed:'weather.json устарел на {h} ч (проверьте Action «Update weather»). Текущие значения live из Open-Meteo, прогноз по часам и дням из файла.',
  demoGrid:'Демо-поле давления (синтетическое). Реальные данные появятся, когда будет grid.json.', noGrid:'Не удалось загрузить данные о давлении.',
  windInfo:'Движущиеся линии показывают, откуда дует ветер и насколько сильно. Они рассчитаны между точками по данным модели (DWD ICON), то есть это приближение. Чем сильнее ветер, тем длиннее и ярче линии. Числа в точках: км/ч.', windErr:'Данные о ветре не загрузились.', pmFc:'Прогноз', pmRad:'Радар', fcTag:'Модель', lgRain:'Дождь', lgSnow:'Снег', inh:'через {h} ч', fcNone:'В ближайшие 24 часа здесь заметных осадков не ожидается.', fcPeak:'Больше всего ({k}): {t} (до {v} {u}/ч)', fcInfo:'Зоны показывают осадки по прогнозу модели (DWD ICON), рассчитанные между точками. От синего до фиолетового: дождь, от светлого до лилового: снег (около 0 °C и ниже, между ними смешанные цвета). Чем темнее, тем больше. На холмах может идти снег, пока в долине дождь. Это расчёт модели, а не измерение. Ползунок на 24 часа вперёд.', rwide:'🔍 Шире', rcity:'📍 Город', rnote:'Фон: измеренный радар DWD. Точки: прогноз модели в мм. Нет цвета на фоне значит сухо.', radarErr:'Радар не загрузился (сервис DWD).', upd:'Обновлено',
  foot:'Модельный прогноз, не измерение. Данные: DWD ICON через Open-Meteo.com (CC BY 4.0). Радар: Deutscher Wetterdienst. Карта: © OpenStreetMap. Неофициальный проект.',
  u:{kmh:'км/ч', mm:'мм', m:'м', min:'мин', h:'ч'},
  wx:{clear:'Ясно', mclear:'Преимущественно ясно', pcloud:'Переменная облачность', cloud:'Пасмурно', fog:'Туман', drizzle:'Морось', rain:'Дождь',
   frain:'Ледяной дождь', snow:'Снег', shower:'Ливень', sshower:'Снегопад', thunder:'Гроза'}},
 en: {temp:'Temperature', precip:'Precipitation', wind:'Wind', pressure:'Pressure', radar:'📡 Radar',
  feels:'Feels like', hi:'High', lo:'Low', gust:'Gusts', valley:'Valley', hills:'Hills', pts:'points',
  vsLine:'Hills vs valley', nc:'Next 2 hours', hourly:'Next hours', daily:'Next days', today:'Today', now:'Now',
  ncDry:'No precipitation in the next 2 hours.', ncStart:'Precipitation starts in about {m} min.',
  ncEnd:'Precipitation now, ending in about {m} min.', ncLong:'Precipitation continues for the next 2 hours.',
  vh:'Valley vs hills',
  vhInfo:'Wuppertal sits in the narrow Wupper valley (Elberfeld, Barmen: about 150–200 m) surrounded by hills (Ronsdorf, Cronenberg, Küllenhahn: about 250–330 m). Every 100 m of height is on average about 0.6 °C colder and windier, and in frost it snows up top while it still rains below.',
  avgW:'Wind avg', avgP:'Precipitation avg', diff:'Hills minus valley',
  snow:'❄️ Rain or just above 0 °C in the valley, frost on the hills: snow or ice possible up there.',
  official:'Not official. Official warnings:', dwd:'DWD',
  pInfo:'Colour: sea-level pressure. White lines: isobars (every 4 hPa). H and L mark high- and low-pressure systems, the white streaks show the wind. Lows usually bring cloud, wind and rain, highs calmer, drier weather. The slider shows the next 48 hours.',
  radInfo:'Rain radar (DWD): coloured areas show where it rains or snows, the stronger the colour, the heavier. The slider picks the moment: left is up to 2 hours back, right is the forecast. No colour means dry.',
  obs:'Observed', fc:'Forecast', ago:'{m} min ago', inn:'in {m} min',
  how:'ⓘ How to read the map',
  share:'Share', copied:'Text copied.', until:'until {t}', warnSrc:'Source: Deutscher Wetterdienst (DWD) via Bright Sky.',
  mapHint:'Move the map with two fingers.', hi_:'H', lo_:'L', wupp:'Wuppertal',
  locFail:'Location not available.', locOut:'You are not in Wuppertal. Showing {n}.',
  demo:'Demo data (synthetic). Real values appear once weather.json exists (run the “Update weather” action).',
  stale:'Data is older than {h} hours.', partial:'Hourly and daily forecast are not available right now.',
  live:'weather.json is missing (check the “Update weather” action). Current values straight from Open-Meteo, without hourly and daily forecast.',
  mixed:'weather.json is {h} h old (check the “Update weather” action). Current values live from Open-Meteo, hourly and daily forecast from the file.',
  demoGrid:'Demo pressure field (synthetic). Real data appears once grid.json exists.', noGrid:'Pressure data could not be loaded.',
  windInfo:'The moving lines show where the wind comes from and how strong it is. They are interpolated between points from model data (DWD ICON), so they are an approximation. Stronger wind means longer, brighter lines. Numbers in the dots are km/h.', windErr:'Wind data could not be loaded.', pmFc:'Forecast', pmRad:'Radar', fcTag:'Model', lgRain:'Rain', lgSnow:'Snow', inh:'in {h} h', fcNone:'No significant precipitation expected here in the next 24 hours.', fcPeak:'Most ({k}): {t} (up to {v} {u}/h)', fcInfo:'The areas show precipitation predicted by the model (DWD ICON), interpolated between points. Blue to violet = rain, light to purple = snow (0 °C and colder, mixed colours in between). Darker means more. Snow can fall on the hills while the valley gets rain. Model calculation, not a measurement. The slider covers the next 24 hours.', rwide:'🔍 Zoom out', rcity:'📍 City', rnote:'Background: measured DWD rain radar. Dots: model forecast in mm. No colour in the background means dry.', radarErr:'Radar failed to load (DWD service).', upd:'Updated',
  foot:'Model forecast, not a measurement. Data: DWD ICON via Open-Meteo.com (CC BY 4.0). Radar: Deutscher Wetterdienst. Map: © OpenStreetMap. Unofficial project.',
  u:{kmh:'km/h', mm:'mm', m:'m', min:'min', h:'h'},
  wx:{clear:'Clear', mclear:'Mostly clear', pcloud:'Partly cloudy', cloud:'Overcast', fog:'Fog', drizzle:'Drizzle', rain:'Rain',
   frain:'Freezing rain', snow:'Snow', shower:'Showers', sshower:'Snow showers', thunder:'Thunderstorm'}}
};

/* WMO-Wettercode -> [Emoji, Textschluessel]; day===0 = Nacht */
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
