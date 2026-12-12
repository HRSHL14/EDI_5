// Run with Playwright available to Node: node tests/weather-browser.cjs [--live]
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { chromium } = require("playwright");

const live = process.argv.includes("--live");
const cities = {
  pune: [18.5204, 73.8567], ahmedabad: [23.0225, 72.5714], mumbai: [19.076, 72.8777],
  delhi: [28.6139, 77.209], bengaluru: [12.9716, 77.5946], chennai: [13.0827, 80.2707],
  hyderabad: [17.385, 78.4867], kolkata: [22.5726, 88.3639], jaipur: [26.9124, 75.7873],
  nagpur: [21.1458, 79.0882], solapur: [17.6599, 75.9064]
};
const coordinates = Object.values(cities);
const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" });
const dates = Array.from({ length: 7 }, (_, i) =>
  new Date(Date.parse(today + "T00:00:00Z") + i * 86400000).toISOString().slice(0, 10));

function fixture(lat, lon) {
  const index = coordinates.findIndex(([a, b]) => a === lat && b === lon);
  const temp = index === -1 ? 17 + Math.round(lat % 10) : 21 + index;
  const humidity = 42 + temp;
  return {
    current: { time: dates[0] + "T10:15", temperature_2m: temp, relative_humidity_2m: humidity,
      apparent_temperature: temp + 1, weather_code: 2, is_day: 1, wind_speed_10m: 12,
      wind_direction_10m: 210, surface_pressure: 980 },
    daily: {
      time: dates, temperature_2m_max: dates.map((_, i) => temp + 5 + i),
      temperature_2m_min: dates.map((_, i) => temp - 7 + i),
      rain_sum: dates.map((_, i) => index === 0 ? 0 : index === 1 && i === 2 ? null : i),
      showers_sum: dates.map(() => 0), cloud_cover_mean: dates.map(() => 32),
      precipitation_probability_max: dates.map(() => 12), weather_code: dates.map(() => 2),
      sunrise: dates.map(date => date + "T06:30"), sunset: dates.map(date => date + "T18:00"),
      uv_index_max: dates.map(() => 6)
    },
    hourly: {
      time: dates.flatMap(date => Array.from({ length: 24 }, (_, i) =>
        `${date}T${String(i).padStart(2, "0")}:00`)),
      temperature_2m: Array(168).fill(temp), relative_humidity_2m: Array(168).fill(humidity),
      precipitation_probability: Array(168).fill(12), precipitation: Array(168).fill(0),
      weather_code: Array(168).fill(2)
    }
  };
}

function serveFrontend() {
  const root = path.resolve(__dirname, "../frontend");
  const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
    ".png": "image/png", ".json": "application/json", ".geojson": "application/geo+json" };
  const server = http.createServer((req, res) => {
    const route = new URL(req.url, "http://localhost").pathname;
    const file = path.resolve(root, "." + (route === "/" ? "/index.html" : route));
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404).end();
      return;
    }
    res.setHeader("Content-Type", types[path.extname(file)] || "application/octet-stream");
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(resolve => server.listen(0, "127.0.0.1", () => resolve(server)));
}

const fmt = (n, unit) => n == null ? "—" : `${n}${unit}`;
function rain(raw, i) {
  const a = raw.daily.rain_sum[i];
  const b = raw.daily.showers_sum[i];
  return a == null || b == null ? null : +(a + b).toFixed(2);
}

async function choose(page, selector, name) {
  const dropdown = page.locator(`.custom-select-wrapper:has(+ #${selector})`);
  await dropdown.locator(".custom-select-trigger").click();
  await dropdown.locator("input").fill(name);
  await dropdown.locator(".custom-select-option").first().click();
}

async function waitForCity(page, id) {
  await page.waitForFunction(city => WEATHER_STATE.location.id === city &&
    ["ready", "cached", "stale"].includes(WEATHER_STATE.status), id);
}

async function checkWeather(page, raw, i = 0) {
  const result = await page.evaluate(() => ({
    current: document.getElementById("dialog-cur-temp").textContent,
    forecastCurrent: document.getElementById("fc-current-val").textContent,
    dashboardMax: document.getElementById("kpi-max-val").textContent,
    dashboardMin: document.getElementById("kpi-min-val").textContent,
    dashboardRain: document.getElementById("dialog-cur-rain").textContent,
    currentHumidity: document.getElementById("kpi-hum-val").textContent,
    forecastMax: document.getElementById("fc-max-val").textContent,
    forecastMin: document.getElementById("fc-min-val").textContent,
    forecastRain: document.getElementById("fc-rain-val").textContent,
    dailyHumidity: document.getElementById("fc-hum-val").textContent,
    maxTrend: Chart.getChart("forecastTempChart")?.data.datasets[0].data,
    minTrend: Chart.getChart("forecastTempChart")?.data.datasets[1].data,
    rainTrend: Chart.getChart("forecastRainChart")?.data.datasets[0].data,
    dayLabels: [...document.querySelectorAll("#forecast-calendar button")].map(button => button.dataset.date),
    hourly: Chart.getChart("wxHourlyChart")?.data.labels.length
  }));
  const temp = fmt(raw.current.temperature_2m, "°C");
  const high = fmt(raw.daily.temperature_2m_max[i], "°C");
  const low = fmt(raw.daily.temperature_2m_min[i], "°C");
  const rainfall = fmt(rain(raw, i), " mm");
  assert.equal(result.current, temp);
  assert.equal(result.forecastCurrent, "Current " + temp);
  assert.equal(result.dashboardMax, fmt(raw.daily.temperature_2m_max[0], "°C"));
  assert.equal(result.forecastMax, high);
  assert.equal(result.dashboardMin, fmt(raw.daily.temperature_2m_min[0], "°C"));
  assert.equal(result.forecastMin, low);
  assert.equal(result.dashboardRain, fmt(rain(raw, 0), " mm"));
  assert.equal(result.forecastRain, rainfall);
  assert.equal(result.currentHumidity, fmt(raw.current.relative_humidity_2m, "%"));
  const humidity = raw.hourly.relative_humidity_2m.slice(i * 24, (i + 1) * 24);
  assert.equal(result.dailyHumidity, fmt(humidity.every(Number.isFinite)
    ? Math.round(humidity.reduce((a, b) => a + b, 0) / 24) : null, "%"));
  assert.deepEqual(result.dayLabels, raw.daily.time);
  assert.deepEqual(result.maxTrend, raw.daily.temperature_2m_max);
  assert.deepEqual(result.minTrend, raw.daily.temperature_2m_min);
  assert.deepEqual(result.rainTrend, raw.daily.time.map((_, j) => rain(raw, j)));
  assert.equal(result.hourly, 24);
  return { current: temp, high, low, rainfall, humidity: result.currentHumidity };
}

async function loadedOverlay(page) {
  await page.waitForFunction(() => {
    const image = document.querySelector(".spatial-forecast-overlay");
    return image?.complete && image.naturalWidth > 0;
  });
}

async function mapPixels(page, coordinates) {
  await loadedOverlay(page);
  return page.evaluate(points => {
    const image = document.querySelector(".spatial-forecast-overlay");
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(image, 0, 0);
    const northwest = map.project(spatialForecastBounds.getNorthWest(), 0);
    const extent = map.project(spatialForecastBounds.getSouthEast(), 0).subtract(northwest);
    return points.map(point => {
      const projected = map.project(point, 0).subtract(northwest);
      return [...ctx.getImageData(Math.floor(projected.x * canvas.width / extent.x),
        Math.floor(projected.y * canvas.height / extent.y), 1, 1).data];
    });
  }, coordinates);
}

async function run() {
  const server = process.env.RIT_BASE_URL ? null : await serveFrontend();
  let browser;
  try {
    browser = await chromium.launch({ channel: process.env.RIT_BROWSER_CHANNEL || "msedge", headless: true });
    const page = await browser.newPage({ viewport: { width: 1550, height: 1120 }, timezoneId: "Asia/Kolkata" });
    const url = process.env.RIT_BASE_URL || `http://127.0.0.1:${server.address().port}/`;
    const errors = [];
    const failures = new Set();
    const delays = new Map();
    const requests = [];
    let mapRainMode = "mixed";
    let breakGeo = false;
    let failSpatial = false;
    let omitHourly = false;
    const assetResponses = new Map();
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", message => {
      if (message.type() === "error" && !message.text().startsWith("Failed to load resource:")) errors.push(message.text());
    });
    page.on("response", response => {
      const pathname = new URL(response.url()).pathname;
      if (response.url().startsWith(url)) assetResponses.set(pathname, response.status());
    });
    page.on("request", request => {
      const query = new URL(request.url());
      if (query.hostname === "api.open-meteo.com" && query.searchParams.has("current") && query.searchParams.has("hourly")) {
        requests.push(query);
      }
    });
    // Isolate only independent services in the regression run. Leave the real integration unmodified.
    await page.route("https://server.arcgisonline.com/**", async route => {
      if (!live) {
        await route.fulfill({ body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64"), contentType: "image/png" });
      } else {
        await route.continue();
      }
    });
    if (!live) {
      await page.route("**/india.geojson", route => breakGeo ? route.fulfill({ status: 404 }) : route.continue());
      await page.route("https://api.open-meteo.com/v1/forecast?*", async route => {
        const q = new URL(route.request().url()).searchParams;
        const lats = q.get("latitude").split(",").map(Number);
        const lons = q.get("longitude").split(",").map(Number);
        const key = `${lats[0]},${lons[0]}`;
        if (failSpatial && lats.length > 1) {
          await route.fulfill({ status: 503, json: { error: true } });
          return;
        }
        if (failures.has(key) && lats.length === 1) {
          await route.fulfill({ status: 503, json: { error: true } });
          return;
        }
        if (delays.has(key)) await new Promise(resolve => setTimeout(resolve, delays.get(key)));
        const rows = lats.map((lat, i) => fixture(lat, lons[i]));
        if (omitHourly && lats.length === 1 && key === cities.pune.join(",")) delete rows[0].hourly;
        if (lats.length > 1) {
          rows.forEach((row, i) => {
            row.daily.rain_sum[0] = mapRainMode === "missing" && lons[i] < 76 ? null :
              mapRainMode === "mixed" && lons[i] > 83 ? 24 : 0;
          });
        }
        await route.fulfill({ json: rows.length > 1 ? rows : rows[0] });
      });
      await page.route("https://climate-api.open-meteo.com/**", route => route.fulfill({ status: 503, json: {} }));
    }

    const bootPune = page.waitForResponse(response => {
      const u = new URL(response.url());
      return u.hostname === "api.open-meteo.com" && u.searchParams.has("hourly") &&
        Number(u.searchParams.get("latitude")) === cities.pune[0];
    });
    await page.goto(url);
    const puneResponse = await bootPune;
    assert.equal(puneResponse.status(), 200);
    const puneRaw = await puneResponse.json();
    await waitForCity(page, "pune");
    await checkWeather(page, puneRaw);
    await page.waitForFunction(() => WEATHER_STATE.mapStatus === "ready" && Boolean(indiaGeoData));
    if (live) for (const asset of ["/weather.js", "/national-weather.js", "/weather-ui.js",
      "/india.geojson", "/styles.css"]) assert.equal(assetResponses.get(asset), 200, asset);
    assert.equal(await page.locator("#forecast-date").isVisible(), false);
    const inland = [[23.5, 77], [26.2, 92.5]];
    const offshore = [17.5, 69];
    const maxPixels = await mapPixels(page, [...inland, offshore]);
    assert.equal(maxPixels[0][3], 255, "inland maximum forecast visible");
    assert.notDeepEqual(maxPixels[0], maxPixels[1], "spatial temperature varies");
    assert.equal(maxPixels[2][3], 0, "offshore pixels masked by India GeoJSON");
    await page.locator('[data-layer="min_temp"]').click();
    const minPixels = await mapPixels(page, inland);
    assert.notDeepEqual(minPixels, maxPixels.slice(0, 2));
    assert.match(await page.locator("#map-legend-title").textContent(), /Minimum temperature/);
    assert.match(await page.locator("#legend-labels").textContent(), /°C/);
    await page.locator('[data-layer="rainfall"]').click();
    const rainPixels = await mapPixels(page, [[23.0225, 72.5714], [26.2, 92.5]]);
    if (!live) assert.deepEqual(rainPixels[0], [220, 226, 231, 255], "zero rain is colored light grey");
    assert.notDeepEqual(rainPixels[0], rainPixels[1], "dry and wet regions use different colors");
    assert.match(await page.locator("#legend-labels").textContent(), /mm/);
    const raster = await page.locator(".spatial-forecast-overlay").getAttribute("src");
    await page.locator(".leaflet-control-zoom-in").click();
    await page.evaluate(() => map.panBy([40, 25], { animate: false }));
    assert.equal(await page.locator(".spatial-forecast-overlay").getAttribute("src"), raster);
    await page.evaluate(() => map.setView([22.5, 79], 5));
    await page.locator("#btn-toggle-clouds").click();
    assert.equal(await page.locator("#btn-toggle-clouds").getAttribute("aria-pressed"), "false");
    await page.locator("#btn-toggle-clouds").click();
    assert.equal(await page.locator("#btn-toggle-clouds").getAttribute("aria-pressed"), "true");
    await page.locator("#btn-toggle-hud").click();
    assert.equal(await page.locator("#map-legend").isVisible(), false);
    await page.locator("#btn-toggle-hud").click();
    assert.equal(await page.locator("#map-legend").isVisible(), true);
    await page.locator('[data-layer="max_temp"]').click();
    const registry = await page.evaluate(() => Object.keys(MASTER_CITIES).filter(id => id !== "all").map(operationalLocation));
    assert.equal(new Set(registry.map(city => `${city.lat},${city.lon}`)).size, registry.length);
    assert.ok(registry.every(city => city.lat >= 7 && city.lat <= 37 && city.lon >= 68 && city.lon <= 98));
    await choose(page, "dashboard-city-select", "All India");
    assert.match(await page.locator("#wx-national-coverage").textContent(), /48 of 48 grid cells/);
    const national = await page.evaluate(() => {
      const samples = INDIA_FORECAST_GRID.map(cell => ({
        weight: cell.areaWeight,
        sample: [...WEATHER_STATE.mapSamples.values()].find(p => p.lat === cell.lat && p.lon === cell.lon)
      }));
      const avg = getter => {
        const rows = samples.map(({ sample, weight }) => [getter(sample), weight]).filter(([n]) => Number.isFinite(n));
        return (rows.reduce((sum, [n, weight]) => sum + n * weight, 0) / rows.reduce((sum, [, weight]) => sum + weight, 0)).toFixed(1);
      };
      return {
        high: avg(sample => sample.daily[0]?.max),
        low: avg(sample => sample.daily[0]?.min),
        rain: avg(sample => sample.daily[0]?.rain),
        chart: Chart.getChart("wxNationalChart").data.labels.length
      };
    });
    assert.equal(await page.locator("#kpi-max-val").textContent(), Number(national.high) + "°C");
    assert.equal(await page.locator("#kpi-min-val").textContent(), Number(national.low) + "°C");
    assert.equal(await page.locator("#dialog-cur-rain").textContent(), Number(national.rain) + " mm");
    assert.equal(national.chart, 7);
    await page.locator('[data-page="forecast"]').click();
    assert.equal(await page.locator("#forecast-date").isVisible(), true);
    assert.equal(await page.locator("#fc-max-val").textContent(), Number(national.high) + "°C");
    assert.equal(requests.length, 1, "All India uses grid samples without requesting a city");
    await page.locator('[data-page="dashboard"]').click();
    const comparison = [];

    for (const [name, [lat, lon]] of Object.entries(cities)) {
      const providerResponse = name === "pune" ? Promise.resolve(puneResponse) : page.waitForResponse(response => {
        const u = new URL(response.url());
        return u.hostname === "api.open-meteo.com" && u.searchParams.has("current") && u.searchParams.has("hourly") &&
          Number(u.searchParams.get("latitude")) === lat && Number(u.searchParams.get("longitude")) === lon;
      });
      const before = requests.length;
      await choose(page, "dashboard-city-select", name === "delhi" ? "New Delhi" : name);
      const response = await providerResponse;
      assert.equal(response.status(), 200, `${name} provider HTTP status`);
      const raw = name === "pune" ? puneRaw : await response.json();
      const query = new URL(response.url()).searchParams;
      assert.equal(query.get("timezone"), "Asia/Kolkata");
      assert.equal(query.get("temperature_unit"), "celsius");
      assert.equal(query.get("precipitation_unit"), "mm");
      await waitForCity(page, name);
      const result = await checkWeather(page, raw);
      comparison.push({ city: name, coordinates: [lat, lon], timeIST: raw.current.time, ...result });
      await page.locator('[data-page="forecast"]').click();
      assert.equal(await page.locator("#forecast-city-select").inputValue(), name);
      await page.locator('[data-page="dashboard"]').click();
      await choose(page, "dashboard-city-select", "All India");
      const marker = page.locator(`[data-weather-location="${name}"]`);
      await marker.hover();
      assert.match(await page.locator("#map-hover-info").textContent(), /Open-Meteo.*Point forecast/);
      assert.equal(await page.locator("#dashboard-city-select").inputValue(), "all");
      if (name === "pune") {
        for (const [layer, label] of [["min_temp", "Minimum temperature"], ["rainfall", "Rainfall"], ["max_temp", "Maximum temperature"]]) {
          await page.locator(`[data-layer="${layer}"]`).click();
          await marker.hover();
          assert.match(await page.locator("#map-hover-info").textContent(), new RegExp(label));
          assert.equal(await page.locator("#map-hover-info").evaluate(el => getComputedStyle(el).backgroundColor), "rgb(255, 255, 255)");
        }
      }
      await marker.click();
      await waitForCity(page, name);
      await checkWeather(page, raw);
      assert.equal(await page.locator("#region-select").inputValue(), name);
      assert.equal(requests.length - before, name === "pune" ? 0 : 1, `${name} view, map click and tab switch should share the cached response`);
    }
    console.log(JSON.stringify(comparison, null, 2));

    if (!live) {
      await choose(page, "dashboard-city-select", "Pune");
      await waitForCity(page, "pune");
      assert.equal(await page.locator("#fc-rain-note").textContent(), "No rainfall forecast for the next 7 days.");
      assert.equal(await page.evaluate(() => Chart.getChart("forecastRainChart").config.type), "line");
      await choose(page, "dashboard-city-select", "Ahmedabad");
      await waitForCity(page, "ahmedabad");
      await page.locator("#dashboard-week button").nth(2).click();
      assert.equal(await page.locator("#page-forecast").isVisible(), true);
      assert.equal(await page.locator("#forecast-date").inputValue(), dates[2]);
      await checkWeather(page, fixture(...cities.ahmedabad), 2);
      await page.locator("#forecast-date").fill(dates[1]);
      await page.locator("#forecast-date").dispatchEvent("change");
      await checkWeather(page, fixture(...cities.ahmedabad), 1);
      assert.equal(await page.evaluate(() => renderedMapDate), dates[1]);
      await page.locator('[data-page="dashboard"]').click();
      assert.equal(await page.locator("#forecast-date").isVisible(), false);
      assert.equal(await page.evaluate(() => renderedMapDate), dates[0]);
      await page.locator('[data-page="forecast"]').click();
      assert.equal(await page.locator("#forecast-date").inputValue(), dates[1]);
      assert.equal(await page.evaluate(() => renderedMapDate), dates[1]);
      await page.locator('[data-page="dashboard"]').click();
      const beforeReload = requests.length;
      await page.reload();
      await waitForCity(page, "ahmedabad");
      assert.equal(requests.length, beforeReload, "reload reuses the correctly keyed persisted forecast");
      assert.match(await page.locator("#dialog-api-badge").textContent(), /cached/);

      failures.add(cities.ahmedabad.join(","));
      await page.locator("#btn-refresh").click();
      await page.waitForFunction(() => WEATHER_STATE.status === "stale");
      assert.match(await page.locator("#dashboard-weather-status").textContent(), /last successful forecast/);
      await checkWeather(page, fixture(...cities.ahmedabad));

      failures.add("26.84,80.94");
      await choose(page, "dashboard-city-select", "Lucknow");
      await page.waitForFunction(() => WEATHER_STATE.status === "error");
      assert.equal(await page.locator("#dialog-cur-temp").textContent(), "—");
      assert.equal(await page.locator("#fc-max-val").textContent(), "—");
      assert.equal(await page.evaluate(() => Boolean(Chart.getChart("forecastTempChart"))), false);
      failures.clear();
      await page.locator("#btn-refresh").click();
      await waitForCity(page, "lucknow");

      delays.set("25.59,85.13", 800);
      await choose(page, "dashboard-city-select", "Patna");
      assert.equal(await page.locator("#dialog-cur-temp").textContent(), "—");
      await choose(page, "dashboard-city-select", "Pune");
      await waitForCity(page, "pune");
      await page.waitForFunction(() => weatherRequests.size === 0);
      await checkWeather(page, fixture(...cities.pune));

      // Exercise a polygon click at a real map coordinate between city markers.
      const point = await page.evaluate(() => {
        map.setView([23.5, 77], 5);
        const p = map.latLngToContainerPoint([23.5, 77]);
        const bounds = map.getContainer().getBoundingClientRect();
        return [bounds.x + p.x, bounds.y + p.y];
      });
      await page.mouse.move(...point);
      assert.match(await page.locator("#map-hover-info").textContent(), /Interpolated estimate/);
      await page.mouse.click(...point);
      await page.waitForFunction(() => WEATHER_STATE.location.id.startsWith("point:") && WEATHER_STATE.status === "ready");
      const pointId = await page.locator("#dashboard-city-select").inputValue();
      assert.equal(await page.locator("#forecast-city-select").inputValue(), pointId);
      assert.equal(await page.locator("#region-select").inputValue(), pointId);
      assert.equal(await page.locator(".wx-map-marker-selected").getAttribute("data-weather-location"), pointId);

      await choose(page, "dashboard-city-select", "Pune");
      await waitForCity(page, "pune");
      await page.locator('[data-layer="rainfall"]').click();
      mapRainMode = "dry";
      await page.evaluate(() => { mapRefreshAllowedAt = 0; });
      await page.locator("#btn-refresh").click();
      await page.waitForFunction(() => document.getElementById("map-data-status").textContent.includes("No rain forecast"));
      assert.deepEqual((await mapPixels(page, [[23.0225, 72.5714]]))[0], [220, 226, 231, 255]);
      mapRainMode = "missing";
      await page.evaluate(() => { mapRefreshAllowedAt = 0; });
      await page.locator("#btn-refresh").click();
      await page.waitForFunction(() => WEATHER_STATE.mapStatus === "ready");
      const missing = await mapPixels(page, [[23.0225, 72.5714], [26.2, 92.5]]);
      assert.equal(missing[0][3], 0, "missing rainfall remains unshaded");
      assert.deepEqual(missing[1], [220, 226, 231, 255]);
      await page.locator("#wx-compare summary").click();
      await page.waitForFunction(() => Boolean(Chart.getChart("wxCompareChart")));
      assert.match(await page.locator("#wx-compare-table").textContent(), /Pune.*Ahmedabad/);

      await page.locator('[data-page="whatif"]').click();
      await page.waitForFunction(() => whatifLiveBase !== null);
      await page.locator("#run-sim-btn").click();
      await page.waitForFunction(() => WI_ENSEMBLE_N === 40 && whatifLastEnsemble.series.length === 14);
      await page.locator('[data-page="prediction"]').click();
      assert.equal(await page.locator("#page-prediction").isVisible(), true);
      await page.waitForFunction(() => Boolean(Chart.getChart("predictionChart")));
      assert.equal(await page.evaluate(() => !!REAL_MODEL_DATA && !!REAL_WHATIF_DATA && !!REAL_TREND_DATA), true);

      breakGeo = true;
      await page.reload();
      await page.waitForFunction(() => mapGeometryStatus === "error" && WEATHER_STATE.national?.data.daily.length === 7);
      await waitForCity(page, "pune");
      assert.match(await page.locator("#map-data-status").textContent(), /India boundary unavailable/);
      await choose(page, "dashboard-city-select", "All India");
      assert.notEqual(await page.locator("#kpi-max-val").textContent(), "—");
      breakGeo = false;
      await page.locator("#btn-refresh").click();
      await loadedOverlay(page);
      failSpatial = true;
      await choose(page, "dashboard-city-select", "Pune");
      await page.evaluate(() => {
        Object.keys(localStorage).filter(key => key.startsWith(SPATIAL_CACHE_PREFIX)).forEach(key => localStorage.removeItem(key));
      });
      await page.reload();
      await page.waitForFunction(() => WEATHER_STATE.mapStatus === "error");
      await waitForCity(page, "pune");
      await checkWeather(page, puneRaw);
      omitHourly = true;
      await page.locator("#btn-refresh").click();
      await page.waitForFunction(() => WEATHER_STATE.status === "ready" && WEATHER_STATE.data.hourly.length === 0);
      assert.equal(await page.locator("#dialog-cur-temp").textContent(), "21°C");
      assert.equal(await page.locator("#dashboard-week button").count(), 7);
      assert.match(await page.locator("#wx-hour-note").textContent(), /unavailable/i);
      omitHourly = false;
      await page.locator("#btn-refresh").click();
      await page.waitForFunction(() => WEATHER_STATE.status === "ready" && WEATHER_STATE.data.hourly.length > 0);
    }

    await page.locator('[data-page="dashboard"]').click();
    await choose(page, "dashboard-city-select", "Pune");
    await waitForCity(page, "pune");
    const screenshots = process.env.RIT_WEATHER_SCREENSHOTS;
    if (screenshots) {
      fs.mkdirSync(screenshots, { recursive: true });
      await page.evaluate(() => map.fitBounds(spatialForecastBounds, { padding: [18, 18] }));
      for (const [layer, file] of [["max_temp", "india-map-maximum-temperature"],
        ["min_temp", "india-map-minimum-temperature"], ["rainfall", "india-map-rainfall"]]) {
        await page.locator(`[data-layer="${layer}"]`).click();
        await loadedOverlay(page);
        if (layer === "rainfall") await page.locator('.wx-map-marker-selected[data-weather-location="pune"]').hover();
        await page.screenshot({ path: path.join(screenshots, "localhost-" + file + ".png") });
      }
      await page.locator('[data-layer="max_temp"]').click();
      await loadedOverlay(page);
      await page.screenshot({ path: path.join(screenshots, "localhost-dashboard.png") });
      await page.locator('[data-page="forecast"]').click();
      await loadedOverlay(page);
      await page.screenshot({ path: path.join(screenshots, "localhost-forecast.png") });
      await page.locator('[data-page="dashboard"]').click();
      await choose(page, "dashboard-city-select", "All India");
      await page.screenshot({ path: path.join(screenshots, "localhost-all-india.png") });
    }
    await page.setViewportSize({ width: 390, height: 844 });
    for (const name of ["dashboard", "forecast"]) {
      await page.locator(`[data-page="${name}"]`).click();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, `${name} mobile width`);
    }
    assert.deepEqual(errors, []);
    console.log(`${live ? "Live integration" : "Mocked regression"} passed in Edge.`);
  } finally {
    await browser?.close();
    server?.close();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
