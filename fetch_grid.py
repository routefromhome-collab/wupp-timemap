#!/usr/bin/env python3
"""Holt Luftdruck und Wind fuer ein grobes Raster ueber Europa (DWD ICON via Open-Meteo)
fuer die naechsten 48 Stunden (alle 3 Stunden) und schreibt grid.json."""
import json
import math
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

LAT0, DLAT, NY = 34, 3, 12     # 34..67 N
LON0, DLON, NX = -20, 4, 16     # -20..40 E
STEP, FRAMES = 3, 17            # alle 3 h, 17 Bilder = 48 h
CHUNK = 48                      # Orte pro Anfrage

lats = [LAT0 + j * DLAT for j in range(NY)]
lons = [LON0 + i * DLON for i in range(NX)]
locs = [(la, lo) for la in lats for lo in lons]


def fetch(chunk):
    q = {
        "latitude": ",".join(str(a) for a, _ in chunk),
        "longitude": ",".join(str(b) for _, b in chunk),
        "hourly": "pressure_msl,wind_speed_10m,wind_direction_10m",
        "wind_speed_unit": "ms",
        "timezone": "Europe/Berlin",
        "forecast_days": 3,
    }
    url = "https://api.open-meteo.com/v1/dwd-icon?" + urllib.parse.urlencode(q)
    req = urllib.request.Request(url, headers={"User-Agent": "wuppertal-wetter (GitHub Actions)"})
    last = None
    for attempt in range(3):
        try:
            d = json.load(urllib.request.urlopen(req, timeout=60))
            return d if isinstance(d, list) else [d]
        except Exception as e:  # noqa: BLE001
            last = e
            time.sleep(5 * (attempt + 1))
    raise last


results = []
for k in range(0, len(locs), CHUNK):
    results += fetch(locs[k:k + CHUNK])
if len(results) != len(locs):
    sys.exit(f"Unerwartete Antwort: {len(results)} statt {len(locs)} Orte")

times = results[0]["hourly"]["time"]
now = datetime.now(ZoneInfo("Europe/Berlin")).strftime("%Y-%m-%dT%H:00")
start = times.index(now) if now in times else datetime.now(ZoneInfo("Europe/Berlin")).hour
idx = [start + k * STEP for k in range(FRAMES) if start + k * STEP < len(times)]

P, U, V = [], [], []
for ix in idx:
    p, u, v = [], [], []
    for r in results:
        h = r["hourly"]
        pr = h["pressure_msl"][ix]
        sp = h["wind_speed_10m"][ix]
        di = h["wind_direction_10m"][ix]
        p.append(round(pr if pr is not None else 1013.0, 1))
        if sp is None or di is None:
            u.append(0.0)
            v.append(0.0)
        else:
            rad = math.radians(di)       # Richtung, AUS der der Wind kommt
            u.append(round(-sp * math.sin(rad), 1))
            v.append(round(-sp * math.cos(rad), 1))
    P.append(p)
    U.append(u)
    V.append(v)

out = {
    "updated": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    "source": "DWD ICON via Open-Meteo.com",
    "meta": {"lat0": LAT0, "dlat": DLAT, "ny": NY, "lon0": LON0, "dlon": DLON, "nx": NX},
    "times": [times[i] for i in idx],
    "p": P, "u": U, "v": V,
}
with open("grid.json", "w", encoding="utf-8") as f:
    json.dump(out, f, separators=(",", ":"))
print("OK", len(locs), "Orte,", len(idx), "Zeitschritte")
