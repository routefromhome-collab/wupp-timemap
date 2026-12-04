#!/usr/bin/env python3
"""Aktuelle Werte fuer Staedte der Region (Kontext fuer die Radar-Weitansicht). Schreibt region.json."""
import json
import sys
import urllib.parse
import urllib.request
from datetime import datetime, timezone

pts = json.load(open("region_points.json", encoding="utf-8"))["points"]
q = {"latitude": ",".join(str(p["lat"]) for p in pts), "longitude": ",".join(str(p["lon"]) for p in pts),
     "current": "temperature_2m,precipitation,wind_speed_10m,wind_gusts_10m,weather_code",
     "wind_speed_unit": "kmh", "timezone": "Europe/Berlin"}
req = urllib.request.Request("https://api.open-meteo.com/v1/dwd-icon?" + urllib.parse.urlencode(q), headers={"User-Agent": "wuppertal-wetter (GitHub Actions)"})
d = json.load(urllib.request.urlopen(req, timeout=60))
if not isinstance(d, list):
    d = [d]
if len(d) != len(pts):
    sys.exit("unerwartete Antwort")
out = {"updated": datetime.now(timezone.utc).isoformat(), "points": [
    {"id": p["id"], "temp": x["current"]["temperature_2m"], "precip": x["current"]["precipitation"], "wind": x["current"]["wind_speed_10m"],
     "gust": x["current"]["wind_gusts_10m"], "code": x["current"]["weather_code"]} for p, x in zip(pts, d)]}
json.dump(out, open("region.json", "w"), separators=(",", ":"))
print("ok", len(pts))
