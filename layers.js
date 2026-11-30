// Конфигурация исторических слоёв. Заполняется после проверки в браузере.
// url: null или layers: "" => слой не настроен, прототип покажет заметку.
// Как проверить: открыть в браузере
// https://www.wms.nrw.de/geobasis/wms-t_nw_hist_dop?REQUEST=GetCapabilities&SERVICE=WMS&VERSION=1.3.0
// и найти <Name> слоя, <Dimension name="time"> (годы) и покрытие Вупперталя.
window.HIST_LAYERS = [
  { id: "tranchot",   from: 1801, to: 1849, label: "Tranchot / v. Müffling 1801–1828", url: null, layers: "", attribution: "Geobasis NRW (лицензию уточнить)" },
  { id: "uraufnahme", from: 1836, to: 1890, label: "Uraufnahme 1836–1850",              url: null, layers: "", attribution: "Geobasis NRW (лицензию уточнить)" },
  { id: "neuaufnahme",from: 1891, to: 1949, label: "Neuaufnahme 1891–1912",             url: null, layers: "", attribution: "Geobasis NRW (лицензию уточнить)" },
  // WMS-T: слой nw_hist_dop, TIME 1951/2024/P1Y. Покрытие по годам неполное (до 1978 снимали по заказам).
  // 1951–1969: dl-de/by-2-0, подпись обязательна именно в таком виде.
  { id: "dop-1951", from: 1951, to: 1969, label: "Аэрофото 1951–1969 (WMS-T)",
    url: "https://www.wms.nrw.de/geobasis/wms-t_nw_hist_dop",
    layers: "nw_hist_dop", timeParam: true,
    attribution: "Geobasis NRW, Hansa Luftbild AG, Landesarchiv NRW, Bestand RW 0230 (dl-de/by-2-0)" },
  // с 1970: dl-de/zero-2-0, подпись не обязательна, но указываем источник.
  { id: "dop-1970", from: 1970, to: 2024, label: "Аэрофото с 1970 (WMS-T)",
    url: "https://www.wms.nrw.de/geobasis/wms-t_nw_hist_dop",
    layers: "nw_hist_dop", timeParam: true,
    attribution: "Geobasis NRW (dl-de/zero-2-0)" }
];
