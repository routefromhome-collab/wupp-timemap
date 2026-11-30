// Образцовые точки для прототипа «Wuppertal damals».
// ВАЖНО: координаты приблизительные (проверить на карте), фото ещё не подобраны.
// Правило MVP: точка получает img только после проверки лицензии.
// Поля img/author/license/source заполняются из Wikimedia Commons.
window.POINTS = [
  { id: "hbf",        lat: 51.2543, lng: 7.1497, year: 1900, title: { ru: "Главный вокзал / Döppersberg", de: "Hauptbahnhof / Döppersberg", en: "Main station / Döppersberg" } },
  { id: "kluse",      lat: 51.2616, lng: 7.1422, year: 1901, title: { ru: "Станция Schwebebahn «Kluse»", de: "Schwebebahn-Haltestelle Kluse", en: "Schwebebahn stop Kluse" } },
  { id: "laurentius", lat: 51.2589, lng: 7.1465, year: 1910, title: { ru: "Церковь Св. Лаврентия, Elberfeld", de: "Laurentiuskirche, Elberfeld", en: "St. Laurentius, Elberfeld" } },
  { id: "wupper-e",   lat: 51.2580, lng: 7.1380, year: 1905, title: { ru: "Wupper в Elberfeld", de: "Die Wupper in Elberfeld", en: "The Wupper in Elberfeld" } },
  { id: "neumarkt",   lat: 51.2598, lng: 7.1520, year: 1920, title: { ru: "Площадь в центре Elberfeld", de: "Platz in der Elberfelder Mitte", en: "Square in central Elberfeld" } },
  { id: "rathaus-b",  lat: 51.2738, lng: 7.2004, year: 1925, title: { ru: "Ратуша Barmen", de: "Rathaus Barmen", en: "Barmen town hall" } },
  { id: "alter-markt",lat: 51.2736, lng: 7.1990, year: 1930, title: { ru: "Alter Markt, Barmen", de: "Alter Markt, Barmen", en: "Alter Markt, Barmen" } },
  { id: "engels",     lat: 51.2700, lng: 7.1890, year: 1950, title: { ru: "Район Friedrich-Engels-Allee", de: "Friedrich-Engels-Allee", en: "Friedrich-Engels-Allee area" } },
  { id: "wupper-b",   lat: 51.2715, lng: 7.1930, year: 1960, title: { ru: "Wupper в Barmen", de: "Die Wupper in Barmen", en: "The Wupper in Barmen" } },
  { id: "schwebe-b",  lat: 51.2745, lng: 7.2050, year: 1975, title: { ru: "Schwebebahn в Barmen", de: "Schwebebahn in Barmen", en: "Schwebebahn in Barmen" } }
].map(p => Object.assign({ img: null, author: null, license: null, source: null, status: "placeholder" }, p));
