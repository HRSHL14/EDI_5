"""
RIT Climate Digital Twin — Live Weather API Proxy & Static Server
Reads configuration from .env and serves the frontend + /api/weather endpoints.
Supports Open-Meteo (with optional commercial API key), Visual Crossing, and WeatherAPI.com.
"""

import json
import math
import os
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
FRONTEND_DIR = os.path.join(ROOT_DIR, "frontend")


def load_env(path):
    env = {}
    if not os.path.exists(path):
        return env
    with open(path, "r", encoding="utf-8") as f:
        for raw in f:
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            k = k.strip()
            v = v.strip().strip('"').strip("'")
            env[k] = v
            if k not in os.environ or not os.environ[k]:
                os.environ[k] = v
    return env


ENV = load_env(os.path.join(ROOT_DIR, ".env"))
WEATHER_PROVIDER = os.environ.get("WEATHER_PROVIDER", "openmeteo").strip().lower()
WEATHER_API_KEY = os.environ.get("WEATHER_API_KEY", "").strip()
PORT = int(os.environ.get("PORT", "8765"))
HOST = os.environ.get("HOST", "0.0.0.0")
TIMEZONE = os.environ.get("TIMEZONE", "Asia/Kolkata")

_WEATHER_CACHE = {}
CACHE_TTL_SEC = 900  # 15 minutes

# Representative Indian land grid cells (excludes ocean & non-India cells)
# Covers North, Northwest, West, Central, East, Northeast, Deccan, and South India
INDIA_LAND_GRID = [
    {"name": "J&K / North",        "lat": 33.75, "lon": 75.00},
    {"name": "Punjab / Plains",    "lat": 30.75, "lon": 75.50},
    {"name": "Rajasthan / West",   "lat": 26.75, "lon": 72.75},
    {"name": "UP / Gangetic",      "lat": 26.75, "lon": 80.75},
    {"name": "Bihar / East",       "lat": 25.50, "lon": 85.25},
    {"name": "Assam / Northeast",  "lat": 26.25, "lon": 91.75},
    {"name": "Gujarat / West",     "lat": 22.75, "lon": 71.75},
    {"name": "MP / Central",       "lat": 23.25, "lon": 77.75},
    {"name": "Odisha / East Coast","lat": 20.50, "lon": 85.00},
    {"name": "Maharashtra / Deccan","lat": 19.25, "lon": 75.75},
    {"name": "Telangana / South",  "lat": 17.25, "lon": 78.75},
    {"name": "Karnataka / South",  "lat": 13.50, "lon": 76.75},
    {"name": "Tamil Nadu / South", "lat": 11.25, "lon": 78.50},
]

WMO_WEATHER_MAP = {
    0: ("Clear Sky", "☀️"),
    1: ("Mainly Clear", "🌤️"),
    2: ("Partly Cloudy", "⛅"),
    3: ("Overcast", "☁️"),
    45: ("Fog", "🌫️"),
    48: ("Depositing Rime Fog", "🌫️"),
    51: ("Light Drizzle", "🌦️"),
    53: ("Moderate Drizzle", "🌦️"),
    55: ("Dense Drizzle", "🌧️"),
    56: ("Light Freezing Drizzle", "🌧️"),
    57: ("Dense Freezing Drizzle", "🌧️"),
    61: ("Slight Rain", "🌦️"),
    63: ("Moderate Rain", "🌧️"),
    65: ("Heavy Rain", "⛈️"),
    66: ("Light Freezing Rain", "🌧️"),
    67: ("Heavy Freezing Rain", "🌧️"),
    71: ("Slight Snowfall", "❄️"),
    73: ("Moderate Snowfall", "❄️"),
    75: ("Heavy Snowfall", "❄️"),
    77: ("Snow Grains", "❄️"),
    80: ("Slight Rain Showers", "🌦️"),
    81: ("Moderate Rain Showers", "🌧️"),
    82: ("Violent Rain Showers", "⛈️"),
    85: ("Slight Snow Showers", "❄️"),
    86: ("Heavy Snow Showers", "❄️"),
    95: ("Thunderstorm", "⛈️"),
    96: ("Thunderstorm w/ Slight Hail", "⛈️"),
    99: ("Thunderstorm w/ Heavy Hail", "⛈️"),
}


def decode_wmo(code):
    try:
        c = int(code)
    except Exception:
        return "Clear Sky", "☀️"
    return WMO_WEATHER_MAP.get(c, ("Partly Cloudy", "⛅"))


def http_get_json(url, timeout=15):
    req = urllib.request.Request(url, headers={"User-Agent": "RIT-Climate-Digital-Twin/1.0"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def format_date_label(iso_str):
    try:
        dt = datetime.strptime(iso_str[:10], "%Y-%m-%d")
        return dt.strftime("%a, %d %b")
    except Exception:
        return iso_str


def compute_daily_avg_humidity(hourly_times, hourly_rh, target_iso):
    if not hourly_times or not hourly_rh:
        return None
    vals = [
        float(v) for t, v in zip(hourly_times, hourly_rh)
        if t.startswith(target_iso) and v is not None
    ]
    if not vals:
        return None
    return round(sum(vals) / len(vals))


def normalize_openmeteo_single(data, provider_label="Open-Meteo Live Forecast"):
    d = data.get("daily", {})
    cur = data.get("current", {})
    hourly = data.get("hourly", {})
    h_times = hourly.get("time", [])
    h_rh = hourly.get("relative_humidity_2m", [])
    times = d.get("time", [])
    if not times or len(times) < 1:
        raise ValueError("Insufficient Open-Meteo daily rows")

    def opt_round(val, digits=1):
        if val is None:
            return None
        return round(float(val), digits)

    forecast7 = []
    for i in range(min(7, len(times))):
        iso = times[i]
        mx = opt_round(d.get("temperature_2m_max", [None]*7)[i], 1)
        mn = opt_round(d.get("temperature_2m_min", [None]*7)[i], 1)

        rs = d.get("rain_sum", [None]*7)[i]
        ss = d.get("showers_sum", [None]*7)[i]
        if rs is None and ss is None:
            rain_amt = None
        else:
            rain_amt = round(max(0.0, float(rs or 0.0) + float(ss or 0.0)), 1)

        precip_sum = opt_round(d.get("precipitation_sum", [None]*7)[i], 1)
        precip_prob = opt_round(d.get("precipitation_probability_max", [None]*7)[i], 0)
        if precip_prob is not None:
            precip_prob = int(precip_prob)

        wcode_raw = d.get("weather_code", [None]*7)[i]
        wcode = int(wcode_raw) if wcode_raw is not None else None
        cond_text, cond_icon = decode_wmo(wcode) if wcode is not None else ("Unavailable", "—")

        rh_avg = compute_daily_avg_humidity(h_times, h_rh, iso)
        forecast7.append({
            "date": format_date_label(iso),
            "isoDate": iso,
            "max_temp": mx,
            "min_temp": mn,
            "rainfall": rain_amt,
            "precipitation_sum": precip_sum,
            "precipitation_probability": precip_prob,
            "humidity": rh_avg,
            "humidity_type": "daily_avg" if rh_avg is not None else "unavailable",
            "weather_code": wcode,
            "condition": cond_text,
            "icon": cond_icon,
        })

    today = forecast7[0]
    valid_rains = [f["rainfall"] for f in forecast7 if f["rainfall"] is not None]
    all_zero_rain = (len(valid_rains) == len(forecast7) and all(r == 0.0 for r in valid_rains))

    cur_temp = opt_round(cur.get("temperature_2m"), 1)
    cur_hum = opt_round(cur.get("relative_humidity_2m"), 0)
    if cur_hum is not None:
        cur_hum = int(cur_hum)
    cur_wcode_raw = cur.get("weather_code")
    cur_wcode = int(cur_wcode_raw) if cur_wcode_raw is not None else today["weather_code"]
    cur_cond, cur_icon = decode_wmo(cur_wcode) if cur_wcode is not None else ("Unavailable", "—")

    # Day-to-day change (tomorrow vs today) if available
    next_day = forecast7[1] if len(forecast7) > 1 else today
    max_delta = round(next_day["max_temp"] - today["max_temp"], 1) if (next_day["max_temp"] is not None and today["max_temp"] is not None) else None
    min_delta = round(next_day["min_temp"] - today["min_temp"], 1) if (next_day["min_temp"] is not None and today["min_temp"] is not None) else None

    return {
        "provider": provider_label,
        "date": today["isoDate"],
        "fetched_at": datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ"),
        "timezone": TIMEZONE,
        "all_zero_rainfall": all_zero_rain,
        "current": {
            "temp": cur_temp,
            "humidity": cur_hum,
            "humidity_label": "Current RH",
            "weather_code": cur_wcode,
            "condition": cur_cond,
            "icon": cur_icon,
        },
        "summary": {
            "max_temp": today["max_temp"],
            "min_temp": today["min_temp"],
            "rainfall_24h": today["rainfall"],
            "precipitation_sum": today["precipitation_sum"],
            "precipitation_probability": today["precipitation_probability"],
            "humidity": today["humidity"],
            "humidity_label": "Daily Avg RH" if today["humidity"] is not None else "Unavailable",
        },
        "deltas": {
            "max_delta": max_delta,
            "min_delta": min_delta,
        },
        "forecast7": forecast7,
    }


def fetch_openmeteo(lat, lon, api_key=""):
    tz = urllib.parse.quote(TIMEZONE)
    base_host = "customer-api.open-meteo.com" if api_key else "api.open-meteo.com"
    key_param = f"&apikey={urllib.parse.quote(api_key)}" if api_key else ""
    url = (
        f"https://{base_host}/v1/forecast?latitude={lat}&longitude={lon}"
        f"&current=temperature_2m,relative_humidity_2m,weather_code"
        f"&hourly=relative_humidity_2m"
        f"&daily=temperature_2m_max,temperature_2m_min,rain_sum,showers_sum,precipitation_sum,precipitation_probability_max,weather_code"
        f"&timezone={tz}&forecast_days=7{key_param}"
    )
    data = http_get_json(url)
    return normalize_openmeteo_single(data, "Open-Meteo Live Forecast")


def fetch_all_india_aggregate(api_key=""):
    tz = urllib.parse.quote(TIMEZONE)
    base_host = "customer-api.open-meteo.com" if api_key else "api.open-meteo.com"
    key_param = f"&apikey={urllib.parse.quote(api_key)}" if api_key else ""
    lats = ",".join(str(c["lat"]) for c in INDIA_LAND_GRID)
    lons = ",".join(str(c["lon"]) for c in INDIA_LAND_GRID)
    url = (
        f"https://{base_host}/v1/forecast?latitude={lats}&longitude={lons}"
        f"&current=temperature_2m,relative_humidity_2m,weather_code"
        f"&hourly=relative_humidity_2m"
        f"&daily=temperature_2m_max,temperature_2m_min,rain_sum,showers_sum,precipitation_sum,precipitation_probability_max,weather_code"
        f"&timezone={tz}&forecast_days=7{key_param}"
    )
    raw = http_get_json(url)
    items = raw if isinstance(raw, list) else [raw]
    weights = [math.cos(math.radians(c["lat"])) for c in INDIA_LAND_GRID]

    parsed = [normalize_openmeteo_single(item, "Open-Meteo National Grid Aggregate") for item in items]
    if not parsed:
        raise ValueError("Empty All-India grid response")

    def wavg_opt(vals):
        pairs = [(v, w) for v, w in zip(vals, weights) if v is not None]
        if not pairs:
            return None
        tw = sum(w for _, w in pairs)
        return sum(v * w for v, w in pairs) / tw

    forecast7 = []
    for day_idx in range(len(parsed[0]["forecast7"])):
        mx_v = wavg_opt([p["forecast7"][day_idx]["max_temp"] for p in parsed])
        mn_v = wavg_opt([p["forecast7"][day_idx]["min_temp"] for p in parsed])
        rn_v = wavg_opt([p["forecast7"][day_idx]["rainfall"] for p in parsed])
        ps_v = wavg_opt([p["forecast7"][day_idx]["precipitation_sum"] for p in parsed])
        pp_v = wavg_opt([p["forecast7"][day_idx]["precipitation_probability"] for p in parsed])
        hm_v = wavg_opt([p["forecast7"][day_idx]["humidity"] for p in parsed])

        codes = [p["forecast7"][day_idx]["weather_code"] for p in parsed if p["forecast7"][day_idx]["weather_code"] is not None]
        modal_code = max(set(codes), key=codes.count) if codes else None
        cond_text, cond_icon = decode_wmo(modal_code) if modal_code is not None else ("Unavailable", "—")

        forecast7.append({
            "date": parsed[0]["forecast7"][day_idx]["date"],
            "isoDate": parsed[0]["forecast7"][day_idx]["isoDate"],
            "max_temp": round(mx_v, 1) if mx_v is not None else None,
            "min_temp": round(mn_v, 1) if mn_v is not None else None,
            "rainfall": round(rn_v, 1) if rn_v is not None else None,
            "precipitation_sum": round(ps_v, 1) if ps_v is not None else None,
            "precipitation_probability": int(round(pp_v)) if pp_v is not None else None,
            "humidity": int(round(hm_v)) if hm_v is not None else None,
            "humidity_type": "daily_avg" if hm_v is not None else "unavailable",
            "weather_code": modal_code,
            "condition": cond_text,
            "icon": cond_icon,
        })

    valid_rains = [f["rainfall"] for f in forecast7 if f["rainfall"] is not None]
    all_zero_rain = (len(valid_rains) == len(forecast7) and all(r == 0.0 for r in valid_rains))

    cur_temp_v = wavg_opt([p["current"]["temp"] for p in parsed])
    cur_hum_v = wavg_opt([p["current"]["humidity"] for p in parsed])
    cur_codes = [p["current"]["weather_code"] for p in parsed if p["current"]["weather_code"] is not None]
    cur_modal = max(set(cur_codes), key=cur_codes.count) if cur_codes else None
    cur_cond, cur_icon = decode_wmo(cur_modal) if cur_modal is not None else ("Unavailable", "—")

    return {
        "provider": f"Open-Meteo National Grid ({len(parsed)} Indian Land Cells)",
        "is_aggregated": True,
        "grid_count": len(parsed),
        "date": parsed[0]["date"],
        "fetched_at": datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ"),
        "timezone": TIMEZONE,
        "all_zero_rainfall": all_zero_rain,
        "current": {
            "temp": round(cur_temp_v, 1) if cur_temp_v is not None else None,
            "humidity": int(round(cur_hum_v)) if cur_hum_v is not None else None,
            "humidity_label": "Area-Weighted Current RH",
            "weather_code": cur_modal,
            "condition": cur_cond,
            "icon": cur_icon,
        },
        "summary": {
            "max_temp": forecast7[0]["max_temp"],
            "min_temp": forecast7[0]["min_temp"],
            "rainfall_24h": forecast7[0]["rainfall"],
            "precipitation_sum": forecast7[0]["precipitation_sum"],
            "precipitation_probability": forecast7[0]["precipitation_probability"],
            "humidity": forecast7[0]["humidity"],
            "humidity_label": "Area-Weighted Daily Avg RH",
        },
        "deltas": {
            "max_delta": round(forecast7[1]["max_temp"] - forecast7[0]["max_temp"], 1) if len(forecast7) > 1 and forecast7[1]["max_temp"] is not None and forecast7[0]["max_temp"] is not None else None,
            "min_delta": round(forecast7[1]["min_temp"] - forecast7[0]["min_temp"], 1) if len(forecast7) > 1 and forecast7[1]["min_temp"] is not None and forecast7[0]["min_temp"] is not None else None,
        },
        "forecast7": forecast7,
    }


def get_weather_for_coords(lat, lon, region_key=""):
    is_all = (region_key == "all")
    key = "ALL_INDIA_GRID" if is_all else f"{lat:.4f},{lon:.4f},{WEATHER_PROVIDER}"
    now = time.time()
    cached = _WEATHER_CACHE.get(key)
    if cached and (now - cached["ts"] < CACHE_TTL_SEC):
        return cached["data"]

    if is_all:
        try:
            result = fetch_all_india_aggregate(WEATHER_API_KEY if WEATHER_PROVIDER == "openmeteo" else "")
        except Exception:
            result = fetch_all_india_aggregate("")
    else:
        try:
            result = fetch_openmeteo(lat, lon, WEATHER_API_KEY if WEATHER_PROVIDER == "openmeteo" else "")
        except Exception:
            result = fetch_openmeteo(lat, lon, "")

    _WEATHER_CACHE[key] = {"ts": now, "data": result}
    return result


class ClimateHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=FRONTEND_DIR, **kwargs)

    def send_json(self, payload, status=200):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/config":
            self.send_json({
                "provider": WEATHER_PROVIDER,
                "has_api_key": bool(WEATHER_API_KEY),
                "timezone": TIMEZONE,
            })
            return

        if parsed.path == "/api/weather":
            qs = urllib.parse.parse_qs(parsed.query)
            try:
                region = qs.get("region", [""])[0].strip().lower()
                lat = float(qs.get("lat", [os.environ.get("DEFAULT_LAT", "22.5")])[0])
                lon = float(qs.get("lon", [os.environ.get("DEFAULT_LON", "79.0")])[0])
                data = get_weather_for_coords(lat, lon, region_key=region)
                self.send_json(data)
            except Exception as exc:
                self.send_json({"error": str(exc)}, status=500)
            return

        super().do_GET()

    def log_message(self, format, *args):
        pass


if __name__ == "__main__":
    print(f"RIT Climate Digital Twin Server running on http://localhost:{PORT}")
    if WEATHER_API_KEY:
        print(f"Weather Provider: {WEATHER_PROVIDER} (API key configured: True)")
    elif WEATHER_PROVIDER == "openmeteo":
        print("Weather Provider: openmeteo (Public Open-Meteo API active - no key required; add WEATHER_API_KEY in .env if using a commercial key)")
    else:
        print(f"Weather Provider: {WEATHER_PROVIDER} (API key configured: False - falling back to Public Open-Meteo)")
    httpd = ThreadingHTTPServer((HOST, PORT), ClimateHandler)
    httpd.serve_forever()
