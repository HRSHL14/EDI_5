/* Operational weather. Research snapshots and simulations use data.js. */
const WEATHER_PROVIDER = "Open-Meteo";
const WEATHER_ZONE = "Asia/Kolkata";
const WEATHER_TTL = 15 * 60 * 1000;
const WEATHER_STALE_LIMIT = 6 * 60 * 60 * 1000;
const WEATHER_CACHE_PREFIX = "rit-forecast-v4:";
const weatherRequests = new Map();
const weatherCache = new Map();
const weatherListeners = new Set();
const mapLocations = new Map();
const WEATHER_STATE = {
  location: null,
  selectedDate: null,
  data: null,
  provider: WEATHER_PROVIDER,
  status: "idle",
  error: null,
  lastUpdated: null,
  mapSamples: new Map(),
  mapStatus: "idle",
  mapError: null,
  mapUpdatedAt: null,
  national: null
};

const IST_DAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: WEATHER_ZONE, year: "numeric", month: "2-digit", day: "2-digit"
});

function istToday() {
  const parts = Object.fromEntries(IST_DAY.formatToParts().map(p => [p.type, p.value]));
  return [parts.year, parts.month, parts.day].join("-");
}

function operationalLocation(id) {
  if (mapLocations.has(id)) return mapLocations.get(id);
  if (!Object.hasOwn(MASTER_CITIES, id)) return null;
  const { name, state, lat, lon } = MASTER_CITIES[id];
  return id === "all" ? { id, name, state, lat: null, lon: null } : { id, name, state, lat, lon };
}

function operationalMapPoint(name, lat, lon) {
  lat = Number(lat.toFixed(4));
  lon = Number(lon.toFixed(4));
  const id = `point:${lat},${lon}`;
  const location = { id, name, lat, lon };
  mapLocations.set(id, location);
  return location;
}

function subscribeWeather(listener) {
  weatherListeners.add(listener);
}

function publishWeather(event) {
  for (const listener of weatherListeners) {
    try {
      listener(WEATHER_STATE, event);
    } catch (error) {
      console.error("Weather view update failed:", error);
    }
  }
}

function weatherNumber(value) {
  return Number.isFinite(value) ? value : null;
}

function forecastRain(daily, index) {
  const rain = weatherNumber(daily.rain_sum?.[index]);
  const showers = weatherNumber(daily.showers_sum?.[index]);
  return rain === null || showers === null ? null : Number((rain + showers).toFixed(2));
}

function weatherCondition(code, daylight) {
  if (!Number.isInteger(code) || !Object.hasOwn(WMO_WEATHER_MAP, code)) {
    return { text: "Condition unavailable", icon: "—" };
  }
  if (daylight === 0 && code <= 1) return { text: WMO_WEATHER_MAP[code].text, icon: "🌙" };
  return WMO_WEATHER_MAP[code];
}

const MAP_DAILY_FIELDS = "temperature_2m_max,temperature_2m_min,rain_sum,showers_sum,cloud_cover_mean";

function weatherUrl(locations, mapOnly = false) {
  const params = new URLSearchParams({
    latitude: locations.map(city => city.lat).join(","),
    longitude: locations.map(city => city.lon).join(","),
    daily: mapOnly ? MAP_DAILY_FIELDS :
      MAP_DAILY_FIELDS + ",precipitation_sum,precipitation_probability_max,weather_code,sunrise,sunset,uv_index_max",
    timezone: WEATHER_ZONE,
    temperature_unit: "celsius",
    precipitation_unit: "mm",
    wind_speed_unit: "kmh",
    forecast_days: "7"
  });
  if (!mapOnly) {
    params.set("current", "temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,wind_direction_10m,surface_pressure,is_day");
    params.set("hourly", "temperature_2m,relative_humidity_2m,precipitation_probability,precipitation,weather_code,is_day");
  } else {
    params.set("current", "temperature_2m,relative_humidity_2m");
  }
  return `https://api.open-meteo.com/v1/forecast?${params}`;
}

async function requestWeather(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(12000), cache: "no-store" });
  if (!response.ok) {
    const error = new Error(`Open-Meteo returned HTTP ${response.status}.`);
    error.status = response.status;
    throw error;
  }
  const raw = await response.json();
  if (raw?.error) throw new Error("Open-Meteo could not provide this forecast.");
  return raw;
}

function normalizeDaily(daily) {
  if (!Array.isArray(daily?.time)) return [];
  return daily.time.map((date, index) => ({
    date,
    max: weatherNumber(daily.temperature_2m_max?.[index]),
    min: weatherNumber(daily.temperature_2m_min?.[index]),
    rain: forecastRain(daily, index),
    cloud: weatherNumber(daily.cloud_cover_mean?.[index]),
    probability: weatherNumber(daily.precipitation_probability_max?.[index]),
    uv: weatherNumber(daily.uv_index_max?.[index]),
    condition: weatherCondition(daily.weather_code?.[index]),
    sunrise: daily.sunrise?.[index] ?? null,
    sunset: daily.sunset?.[index] ?? null
  })).filter(row => /^\d{4}-\d{2}-\d{2}$/.test(row.date));
}

function normalizeWeather(raw) {
  const daily = normalizeDaily(raw.daily);
  const current = raw.current ?? {};
  const hourly = raw.hourly ?? {};
  const hourlyRows = (Array.isArray(hourly.time) ? hourly.time : []).map((time, index) => ({
    time,
    temperature: weatherNumber(hourly.temperature_2m?.[index]),
    humidity: weatherNumber(hourly.relative_humidity_2m?.[index]),
    probability: weatherNumber(hourly.precipitation_probability?.[index]),
    precipitation: weatherNumber(hourly.precipitation?.[index]),
    condition: weatherCondition(hourly.weather_code?.[index], hourly.is_day?.[index])
  }));
  if (!daily.length && !current.time && !hourlyRows.length) {
    throw new Error("Open-Meteo returned no usable forecast periods.");
  }
  for (const day of daily) {
    const readings = hourlyRows.filter(hour => hour.time.startsWith(day.date))
      .map(hour => hour.humidity).filter(Number.isFinite);
    day.humidity = readings.length === 24 ? Math.round(readings.reduce((sum, n) => sum + n, 0) / 24) : null;
  }
  return {
    provider: WEATHER_PROVIDER,
    fetchedAt: Date.now(),
    current: {
      time: current.time,
      temperature: weatherNumber(current.temperature_2m),
      feelsLike: weatherNumber(current.apparent_temperature),
      humidity: weatherNumber(current.relative_humidity_2m),
      wind: weatherNumber(current.wind_speed_10m),
      direction: weatherNumber(current.wind_direction_10m),
      pressure: weatherNumber(current.surface_pressure),
      condition: weatherCondition(current.weather_code, current.is_day)
    },
    hourly: hourlyRows,
    daily
  };
}

function cachedWeather(key) {
  if (weatherCache.has(key)) return weatherCache.get(key);
  try {
    const data = JSON.parse(localStorage.getItem(key));
    if (data?.daily?.[0]?.date === istToday() && Number.isFinite(data.fetchedAt)) {
      weatherCache.set(key, data);
      return data;
    }
  } catch {}
  return null;
}

async function getOperationalWeather(location, refresh = false) {
  const url = weatherUrl([location]);
  const key = WEATHER_CACHE_PREFIX + url;
  if (weatherRequests.has(key)) return weatherRequests.get(key);
  const cached = cachedWeather(key);
  const usable = cached?.daily[0]?.date === istToday() && Date.now() - cached.fetchedAt <= WEATHER_STALE_LIMIT;
  if (!refresh && usable && Date.now() - cached.fetchedAt < WEATHER_TTL) return { data: cached, status: "cached" };

  const request = requestWeather(url).then(normalizeWeather).then(data => {
    weatherCache.set(key, data);
    // Persist supported cities only to bound storage after arbitrary map clicks.
    if (Object.hasOwn(MASTER_CITIES, location.id)) {
      try { localStorage.setItem(key, JSON.stringify(data)); } catch {}
    }
    return { data, status: "ready" };
  }).catch(error => {
    if (usable) return { data: cached, status: "stale", error: error.message };
    throw error;
  }).finally(() => weatherRequests.delete(key));
  weatherRequests.set(key, request);
  return request;
}

let selectedWeatherRequest = 0;
async function selectOperationalWeather(location, { refresh = false, origin = "selector" } = {}) {
  if (!location || (!refresh && WEATHER_STATE.location?.id === location.id)) return;
  const request = ++selectedWeatherRequest;
  Object.assign(WEATHER_STATE, {
    location, data: null, status: "loading",
    error: null, lastUpdated: null
  });
  try {
    sessionStorage.setItem("rit-weather-location", JSON.stringify(location));
  } catch {}
  publishWeather(origin);
  if (location.id === "all") return;

  try {
    const result = await getOperationalWeather(location, refresh);
    if (request !== selectedWeatherRequest) return;
    Object.assign(WEATHER_STATE, {
      data: result.data, status: result.status, error: result.error ?? null,
      lastUpdated: result.data.fetchedAt
    });
    WEATHER_STATE.selectedDate = result.data.daily.some(day => day.date === WEATHER_STATE.selectedDate)
      ? WEATHER_STATE.selectedDate : result.data.daily[0]?.date ?? istToday();
  } catch (error) {
    if (request !== selectedWeatherRequest) return;
    WEATHER_STATE.status = "error";
    WEATHER_STATE.error = error.message;
  }
  publishWeather("data");
}

function setOperationalDate(date) {
  const days = WEATHER_STATE.data?.daily ?? WEATHER_STATE.national?.data?.daily ?? [];
  if (!days.some(day => day.date === date) || date === WEATHER_STATE.selectedDate) return false;
  WEATHER_STATE.selectedDate = date;
  publishWeather("date");
  return true;
}

const SPATIAL_CACHE_PREFIX = "rit-spatial-v1:";
const SPATIAL_TTL = 30 * 60 * 1000;
const SPATIAL_BATCH_SIZE = 32;
let mapSampleRequest;
let mapRefreshAllowedAt = 0;

function normalizeSpatialBatch(raw, locations) {
  const results = Array.isArray(raw) ? raw : [raw];
  if (results.length !== locations.length) throw new Error("Unexpected number of spatial forecast rows.");
  const byId = new Map(results.map((row, index) => [row?.location_id ?? index, row]));
  return locations.map((location, index) => {
    const row = byId.get(index);
    return {
      ...location,
      daily: normalizeDaily(row?.daily),
      current: {
        time: row?.current?.time,
        temperature: weatherNumber(row?.current?.temperature_2m),
        humidity: weatherNumber(row?.current?.relative_humidity_2m)
      }
    };
  });
}

async function loadSpatialBatch(locations, refresh, rateLimited = false) {
  const url = weatherUrl(locations, true);
  const key = SPATIAL_CACHE_PREFIX + url;
  let cached;
  try { cached = JSON.parse(localStorage.getItem(key)); } catch {}
  const usable = cached?.samples?.some(sample => sample.daily.some(day => day.date === istToday())) &&
    Date.now() - cached.updatedAt < WEATHER_STALE_LIMIT;
  if (usable && (rateLimited || (!refresh && Date.now() - cached.updatedAt < SPATIAL_TTL))) {
    return { ...cached, status: rateLimited ? "stale" : "cached" };
  }
  if (rateLimited) return { samples: [], status: "error" };
  try {
    const samples = normalizeSpatialBatch(await requestWeather(url), locations);
    if (!samples.some(sample => sample.daily.some(day => [day.max, day.min, day.rain].some(Number.isFinite)))) {
      throw new Error("No usable daily values in a spatial forecast batch.");
    }
    const result = { samples, updatedAt: Date.now() };
    try { localStorage.setItem(key, JSON.stringify(result)); } catch {}
    return { ...result, status: "ready" };
  } catch (error) {
    if (usable) return { ...cached, status: "stale", error };
    return { samples: [], status: "error", error };
  }
}

function loadOperationalMapSamples(locations, refresh = false) {
  if (!locations.length || mapSampleRequest || Date.now() < mapRefreshAllowedAt) return mapSampleRequest;
  if (!refresh && WEATHER_STATE.mapUpdatedAt && Date.now() - WEATHER_STATE.mapUpdatedAt < SPATIAL_TTL) return;
  // Limit repeated manual refreshes independently of single-location requests.
  mapRefreshAllowedAt = Date.now() + 60_000;
  WEATHER_STATE.mapStatus = "loading";
  WEATHER_STATE.mapError = null;
  mapSampleRequest = (async () => {
    publishWeather("map");
    const batches = [];
    let rateLimited = false;
    for (let index = 0; index < locations.length; index += SPATIAL_BATCH_SIZE) {
      const batch = await loadSpatialBatch(locations.slice(index, index + SPATIAL_BATCH_SIZE), refresh, rateLimited);
      batches.push(batch);
      if (batch.error?.status === 429) rateLimited = true;
    }
    const samples = batches.flatMap(batch => batch.samples);
    const issues = batches.filter(batch => batch.error);
    if (rateLimited) mapRefreshAllowedAt = Date.now() + SPATIAL_TTL;
    WEATHER_STATE.mapSamples = new Map(samples.map(sample => [sample.id, sample]));
    WEATHER_STATE.mapUpdatedAt = samples.length
      ? Math.min(...batches.map(batch => batch.updatedAt).filter(Number.isFinite)) : null;
    WEATHER_STATE.mapError = issues[0]?.error.message ?? null;
    WEATHER_STATE.mapStatus = !samples.length ? "error" : issues.length
      ? samples.length < locations.length ? "partial" : "stale"
      : batches.every(batch => batch.status === "cached") ? "cached" : "ready";
    WEATHER_STATE.national = summarizeNationalForecast(locations, WEATHER_STATE);
    if (WEATHER_STATE.location?.id === "all") {
      const days = WEATHER_STATE.national?.data?.daily ?? [];
      if (!days.some(day => day.date === WEATHER_STATE.selectedDate)) {
        WEATHER_STATE.selectedDate = days[0]?.date ?? istToday();
      }
    }
    publishWeather("map");
  })().finally(() => { mapSampleRequest = null; });
  return mapSampleRequest;
}
