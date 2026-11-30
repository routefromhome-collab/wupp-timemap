// Конфигурация исторических слоёв (Geobasis NRW). Проверено 2026-11-30 по документам сервисов:
// - Uraufnahme: слой nw_uraufnahme_rw, лицензия dl-de/zero-2-0, максимальный масштаб 1:50 000 (приближай карту).
// - WMS-T аэрофото: слой nw_hist_dop, TIME 1951/2024/P1Y.
// - Neuaufnahme: слой nw_neuaufnahme, лицензия dl-de/zero-2-0 (по GetCapabilities от владельца).
// - Tranchot: слой nw_tranchot, dl-de/zero-2-0. Это ручной монтаж в листы TK25; охват Вупперталя
//   (к востоку от Рейна) не подтверждён, возможно, там пусто.
window.HIST_LAYERS = [
  { id: "tranchot", from: 1801, to: 1835, label: "Tranchot / v. Müffling 1801–1828",
    url: "https://www.wms.nrw.de/geobasis/wms_nw_tranchot",
    layers: "nw_tranchot", attribution: "Geobasis NRW (dl-de/zero-2-0)" },
  { id: "uraufnahme", from: 1836, to: 1890, label: "Uraufnahme 1836–1850",
    url: "https://www.wms.nrw.de/geobasis/wms_nw_uraufnahme",
    layers: "nw_uraufnahme_rw", attribution: "Geobasis NRW (dl-de/zero-2-0)" },
  { id: "neuaufnahme", from: 1891, to: 1950, label: "Neuaufnahme 1891–1912",
    url: "https://www.wms.nrw.de/geobasis/wms_nw_neuaufnahme",
    layers: "nw_neuaufnahme", attribution: "Geobasis NRW (dl-de/zero-2-0)" },
  // 1951–1969: dl-de/by-2-0, подпись обязательна именно в таком виде.
  { id: "dop-1951", from: 1951, to: 1969, label: "Аэрофото 1951–1969",
    url: "https://www.wms.nrw.de/geobasis/wms-t_nw_hist_dop",
    layers: "nw_hist_dop", timeParam: true,
    attribution: "Geobasis NRW, Hansa Luftbild AG, Landesarchiv NRW, Bestand RW 0230 (dl-de/by-2-0)" },
  // с 1970: dl-de/zero-2-0.
  { id: "dop-1970", from: 1970, to: 2024, label: "Аэрофото с 1970",
    url: "https://www.wms.nrw.de/geobasis/wms-t_nw_hist_dop",
    layers: "nw_hist_dop", timeParam: true,
    attribution: "Geobasis NRW (dl-de/zero-2-0)" }
];
