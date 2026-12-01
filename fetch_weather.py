#!/usr/bin/env python3
"""Holt Wetterdaten fuer alle Punkte aus points.json (DWD ICON via Open-Meteo):
aktuell, naechste 48 Stunden, naechste 2 Stunden (15-Minuten-Takt) und 7 Tage.
Schreibt weather.json. Bei Fehler: Exit-Code 1, die alte Datei bleibt erhalten."""
import json
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

pts = json.load(open("points.json", encoding="utf-8"))["points"]

BASE = {
    "latitude": ",".join(str(p["lat"]) for p in pts),
    "longitude": ",".join(str(p["lon"]) for p in pts),
    "current": "temperature_2m,apparent_temperature,precipitation,wind_speed_10m,wind_gusts_10m,weather_code,is_day",
    "hourly": "temperature_2m,precipitation,weather_code,wind_gusts_10m",
    "daily": "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum",
    "forecast_days": 7,
    "wind_speed_unit": "kmh",
    "timezone": "Europe/Berlin",
}


def fetch(extra):
    q = dict(BASE, **extra)
    url = "https://api.open-meteo.com/v1/dwd-icon?" + urllib.parse.urlencode(q)
    req = urllib.request.Request(url, headers={"User-Agent": "wuppertal-wetter (GitHub Actions)"})
    d = json.load(urllib.request.urlopen(req, timeout=60))
    return d if isinstance(d, list) else [d]


try:
    data = fetch({"minutely_15": "precipitation", "forecast_minutely_15": 16})
except urllib.error.HTTPError as e:
    print("Anfrage mit minutely_15 abgelehnt:", e.code, e.read()[:300], "- weiter ohne")
    data = fetch({})
if len(data) != len(pts):
    sys.exit(f"Unerwartete Antwort: {len(data)} statt {len(pts)} Punkte")

now = datetime.now(ZoneInfo("Europe/Berlin"))
now_hour = now.strftime("%Y-%m-%dT%H:00")
now_q = now.replace(minute=now.minute // 15 * 15).strftime("%Y-%m-%dT%H:%M")


def first_at_or_after(times, ref):
    for i, t in enumerate(times):
        if t >= ref:
            return i
    return 0


out = []
for p, d in zip(pts, data):
    c = d["current"]
    item = {
        "id": p["id"],
        "elev": d.get("elevation"),
        "temp": c["temperature_2m"],
        "feels": c["apparent_temperature"],
        "precip": c["precipitation"],
        "wind": c["wind_speed_10m"],
        "gust": c["wind_gusts_10m"],
        "code": c.get("weather_code"),
        "day": c.get("is_day"),
        "time": c["time"],
    }
    # Zusatzdaten sind optional: fehlt etwas, bleibt der Rest trotzdem erhalten
    try:
        h = d["hourly"]
        i0 = first_at_or_after(h["time"], now_hour)
        sl = slice(i0, i0 + 48)
        item["hourly"] = {
            "t": h["time"][sl],
            "temp": h["temperature_2m"][sl],
            "precip": h["precipitation"][sl],
            "code": h["weather_code"][sl],
            "gust": h["wind_gusts_10m"][sl],
        }
    except KeyError as e:
        print("hourly unvollstaendig:", e)
    try:
        m = d.get("minutely_15")
        if m and m.get("time"):
            j0 = first_at_or_after(m["time"], now_q)
            item["nowcast"] = {"t": m["time"][j0:j0 + 8], "precip": m["precipitation"][j0:j0 + 8]}
    except KeyError as e:
        print("minutely_15 unvollstaendig:", e)
    try:
        dy = d["daily"]
        item["daily"] = {
            "t": dy["time"],
            "tmax": dy["temperature_2m_max"],
            "tmin": dy["temperature_2m_min"],
            "precip": dy["precipitation_sum"],
            "code": dy["weather_code"],
        }
    except KeyError as e:
        print("daily unvollstaendig:", e)
    out.append(item)

res = {
    "updated": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    "source": "DWD ICON via Open-Meteo.com",
    "points": out,
}
with open("weather.json", "w", encoding="utf-8") as f:
    json.dump(res, f, ensure_ascii=False, separators=(",", ":"))
print("OK", len(out), "Punkte, Nowcast:", sum(1 for o in out if "nowcast" in o))
