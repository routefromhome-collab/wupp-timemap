#!/usr/bin/env python3
"""Morgendliche Wetter-Zusammenfassung per Telegram (Kanal oder Chat).
Liest weather.json und alerts.json. Zugangsdaten NUR ueber Umgebungsvariablen (GitHub Secrets):
  TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID      Pflicht zum Senden
  MINIAPP_URL                               Link zur Mini App (optional)
  NOTIFY_LANGS                              z. B. "de,ru" (Standard) oder "de"
  FORCE=true                                Test: sendet sofort, egal welche Uhrzeit
  DRY_RUN=1                                 nur ausgeben, nichts senden
Gesendet wird einmal pro Tag, sobald es in Berlin 7 Uhr oder spaeter (bis 10 Uhr) ist. GitHub startet Cron-Laeufe oft
verspaetet oder ueberspringt sie; deshalb laeuft der Job mehrfach, und last_notify.txt merkt sich den Tag."""
import html
import json
import os
import sys
import urllib.parse
import urllib.request
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

TZ = ZoneInfo("Europe/Berlin")
LANGS = [x.strip() for x in (os.environ.get("NOTIFY_LANGS") or "de,ru").split(",") if x.strip() in ("de", "ru", "en")] or ["de"]
TOKEN = os.environ.get("TELEGRAM_BOT_TOKEN", "")
CHAT = os.environ.get("TELEGRAM_CHAT_ID", "")
LINK = os.environ.get("MINIAPP_URL", "")
DRY = os.environ.get("DRY_RUN") == "1"
FORCE = os.environ.get("FORCE", "").lower() in ("1", "true", "yes")
VALLEY_REF, HILLS_REF = "elberfeld", "ronsdorf"

WD = {"de": ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"], "ru": ["пн", "вт", "ср", "чт", "пт", "сб", "вс"], "en": ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]}
MON = {"de": ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"],
       "ru": ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"],
       "en": ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]}
TXT = {
    "de": {"title": "Wuppertal heute", "valley": "Tal", "hills": "Höhen", "dry": "Kein nennenswerter Niederschlag erwartet.",
           "rain": "Niederschlag ab {h} Uhr, zusammen ca. {mm} mm.", "snow": "Auf den Höhen als Schnee möglich.",
           "ice": "❄️ Auf den Höhen kann es glatt werden (Frost und Niederschlag).", "frost": "🧊 Frost möglich (Tiefstwert {t}°).",
           "open": "Wetter öffnen", "src": "Inoffiziell · Modelldaten DWD ICON via Open-Meteo", "until": "bis {t}"},
    "ru": {"title": "Вупперталь сегодня", "valley": "Долина", "hills": "Холмы", "dry": "Заметных осадков не ожидается.",
           "rain": "Осадки с {h}:00, всего около {mm} мм.", "snow": "На холмах возможен снег.",
           "ice": "❄️ На холмах может быть скользко (мороз и осадки).", "frost": "🧊 Возможен мороз (минимум {t}°).",
           "open": "Открыть погоду", "src": "Неофициально · модель DWD ICON через Open-Meteo", "until": "до {t}"},
    "en": {"title": "Wuppertal today", "valley": "Valley", "hills": "Hills", "dry": "No significant precipitation expected.",
           "rain": "Precipitation from {h}:00, about {mm} mm in total.", "snow": "Possibly snow on the hills.",
           "ice": "❄️ Hills may be icy (frost and precipitation).", "frost": "🧊 Frost possible (low {t}°).",
           "open": "Open the weather", "src": "Unofficial · DWD ICON model data via Open-Meteo", "until": "until {t}"},
}


def load(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def emoji(code):
    if code is None:
        return "🌡️"
    if code == 0:
        return "☀️"
    if code in (1, 2):
        return "🌤️"
    if code == 3:
        return "☁️"
    if code in (45, 48):
        return "🌫️"
    if 51 <= code <= 67 or 80 <= code <= 82:
        return "🌧️"
    if 71 <= code <= 77 or code in (85, 86):
        return "🌨️"
    if code >= 95:
        return "⛈️"
    return "🌡️"


def deg(x):
    return f"{round(x):d}".replace("-", "−")


now = datetime.now(TZ)
STATE = "last_notify.txt"
try:
    last = open(STATE, encoding="utf-8").read().strip()
except OSError:
    last = ""
if not (FORCE or DRY):
    if not (7 <= now.hour < 10):
        print(f"Berlin {now:%H:%M}: ausserhalb 7-10 Uhr, nichts zu tun.")
        sys.exit(0)
    if last == now.strftime("%Y-%m-%d"):
        print("Heute schon gesendet.")
        sys.exit(0)
if not DRY and not (TOKEN and CHAT):
    print("TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID fehlen (GitHub Secrets), nichts gesendet.")
    sys.exit(0)

w = load("weather.json")
age = now - datetime.fromisoformat(w["updated"]).astimezone(TZ)
if age > timedelta(hours=8) and not DRY:
    sys.exit(f"weather.json ist {age} alt, es wird nichts gesendet.")
pts = {p["id"]: p for p in w["points"]}
try:
    alerts = [a for a in load("alerts.json").get("alerts", []) if not a.get("expires") or datetime.fromisoformat(a["expires"]) > now]
except (OSError, ValueError, KeyError):
    alerts = []
today = now.strftime("%Y-%m-%d")
cur_hour = now.strftime("%Y-%m-%dT%H:00")


def day(p):
    d = p["daily"]
    i = d["t"].index(today)
    return {"tmax": d["tmax"][i], "tmin": d["tmin"][i], "code": d["code"][i]}


def rest(p):
    h = p["hourly"]
    return [(t, h["temp"][i], h["precip"][i]) for i, t in enumerate(h["t"]) if cur_hour <= t[:13] + ":00" and t.startswith(today)]


def compose(lang):
    L = TXT[lang]
    v, h = pts[VALLEY_REF], pts[HILLS_REF]
    dv, dh = day(v), day(h)
    head = f"{emoji(dv['code'])} <b>{L['title']}</b> · {WD[lang][now.weekday()]}, {now.day}. {MON[lang][now.month - 1]}"
    out = [head, f"{L['valley']}: {deg(dv['tmin'])}…{deg(dv['tmax'])}° · {L['hills']}: {deg(dh['tmin'])}…{deg(dh['tmax'])}°"]
    rv = rest(v)
    wet = [(t, p) for t, _, p in rv if p >= 0.1]
    if wet:
        mm = f"{sum(p for _, p in wet):.1f}"
        out.append(L["rain"].format(h=wet[0][0][11:13], mm=mm if lang == "en" else mm.replace(".", ",")))
    else:
        out.append(L["dry"])
    icy = any(tmp <= 0 and p >= 0.05 for _, tmp, p in rest(h))
    if icy:
        out.append(L["ice"])
    elif dh["tmin"] <= 0 or dv["tmin"] <= 0:
        out.append(L["frost"].format(t=deg(min(dh["tmin"], dv["tmin"]))))
    for a in alerts:
        title = a.get("headline_de") if lang == "de" else a.get("headline_en")
        title = title or a.get("event_en") or a.get("event_de") or ""
        until = ""
        if a.get("expires"):
            e = datetime.fromisoformat(a["expires"]).astimezone(TZ)
            until = " (" + L["until"].format(t=f"{WD[lang][e.weekday()]} {e:%H:%M}") + ")"
        out.append(f"⚠️ <b>{html.escape(title)}</b>{html.escape(until)}")
    if LINK:
        out.append(f'<a href="{html.escape(LINK, quote=True)}">{L["open"]}</a>')
    out.append(f"<i>{L['src']}</i>")
    return "\n".join(out)


text = "\n\n———\n\n".join(compose(lang) for lang in LANGS)
if DRY:
    print(text)
    sys.exit(0)
data = urllib.parse.urlencode({"chat_id": CHAT, "text": text, "parse_mode": "HTML", "disable_web_page_preview": "true"}).encode()
resp = json.load(urllib.request.urlopen(urllib.request.Request(f"https://api.telegram.org/bot{TOKEN}/sendMessage", data=data), timeout=30))
print("gesendet:", resp.get("ok"))
if resp.get("ok") and not FORCE:
    with open(STATE, "w", encoding="utf-8") as f:
        f.write(now.strftime("%Y-%m-%d"))
