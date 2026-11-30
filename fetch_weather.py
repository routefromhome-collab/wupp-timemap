#!/usr/bin/env python3
"""Holt aktuelle Werte fuer alle Punkte aus points.json (DWD ICON-D2 via Open-Meteo)
und schreibt weather.json. Bei Fehler: Exit-Code 1, die alte Datei bleibt erhalten."""
import json
import sys
import urllib.parse
import urllib.request
from datetime import datetime, timezone

pts = json.load(open("points.json", encoding="utf-8"))["points"]
params = {
    "latitude": ",".join(str(p["lat"]) for p in pts),
    "longitude": ",".join(str(p["lon"]) for p in pts),
    "current": "temperature_2m,apparent_temperature,precipitation,wind_speed_10m,wind_gusts_10m",
    "wind_speed_unit": "kmh",
    "timezone": "Europe/Berlin",
}
url = "https://api.open-meteo.com/v1/dwd-icon?" + urllib.parse.urlencode(params)
req = urllib.request.Request(url, headers={"User-Agent": "wuppertal-wetter (GitHub Actions)"})
data = json.load(urllib.request.urlopen(req, timeout=40))
if isinstance(data, dict):
    data = [data]
if len(data) != len(pts):
    sys.exit(f"Unerwartete Antwort: {len(data)} statt {len(pts)} Punkte")

out = []
for p, d in zip(pts, data):
    c = d["current"]
    out.append({
        "id": p["id"],
        "elev": d.get("elevation"),
        "temp": c["temperature_2m"],
        "feels": c["apparent_temperature"],
        "precip": c["precipitation"],
        "wind": c["wind_speed_10m"],
        "gust": c["wind_gusts_10m"],
        "time": c["time"],
    })

res = {
    "updated": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    "source": "DWD ICON-D2 via Open-Meteo.com",
    "points": out,
}
json.dump(res, open("weather.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("OK", len(out), "Punkte")
