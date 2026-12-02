#!/usr/bin/env python3
"""Holt amtliche DWD-Warnungen fuer Wuppertal ueber Bright Sky (offene DWD-Daten) und
schreibt alerts.json. Bei Fehler: Exit-Code 1, die alte Datei bleibt erhalten."""
import json
import sys
import urllib.parse
import urllib.request
from datetime import datetime, timezone

URL = "https://api.brightsky.dev/alerts?" + urllib.parse.urlencode({"lat": 51.256, "lon": 7.15, "tz": "Europe/Berlin"})
KEYS = ("event_de", "event_en", "headline_de", "headline_en", "description_de", "description_en", "severity", "onset", "expires")

req = urllib.request.Request(URL, headers={"User-Agent": "wuppertal-wetter (GitHub Actions)"})
d = json.load(urllib.request.urlopen(req, timeout=30))
if not isinstance(d, dict) or "alerts" not in d:
    sys.exit("Unerwartete Antwort von Bright Sky: " + str(d)[:200])

alerts = [{k: a.get(k) for k in KEYS} for a in d["alerts"] if isinstance(a, dict)]
with open("alerts.json", "w", encoding="utf-8") as f:
    json.dump({"updated": datetime.now(timezone.utc).isoformat(timespec="seconds"), "alerts": alerts},
              f, ensure_ascii=False, separators=(",", ":"))
print("OK", len(alerts), "Warnungen")
