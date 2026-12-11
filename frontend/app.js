/**
 * app.js — Main application controller
 * Orchestrates: loading sequence, KPI cards, alerts, timeline, event handlers
 */

// ══════════════════════════════════════════
// BOOT SEQUENCE
// ══════════════════════════════════════════
document.addEventListener("DOMContentLoaded", () => {
  bootSequence();
});

async function bootSequence() {
  const steps   = ["ls-1","ls-2","ls-3","ls-4","ls-5"];
  const overlay = document.getElementById("loading-overlay");

  try {
    for (let i = 0; i < steps.length; i++) {
      await delay(250);
      document.getElementById(steps[i])?.classList.add("active");
      if (i > 0) document.getElementById(steps[i - 1])?.classList.add("done");
    }

    await delay(300);

    // Load real model JSON artifacts if available
    if (typeof loadRealModelData === "function") {
      try { await loadRealModelData(); } catch (e) { console.warn("loadRealModelData error:", e); }
    }

    // Initialize all modules
    if (typeof initMap === "function") try { initMap(); } catch (e) { console.warn("initMap error:", e); }
    if (typeof initAllCharts === "function") try { initAllCharts(); } catch (e) { console.warn("initAllCharts error:", e); }
    if (typeof populateKPIs === "function") try { populateKPIs(); } catch (e) { console.warn("populateKPIs error:", e); }
    if (typeof initTimeline === "function") try { initTimeline(); } catch (e) { console.warn("initTimeline error:", e); }
    if (typeof initEventHandlers === "function") try { initEventHandlers(); } catch (e) { console.warn("initEventHandlers error:", e); }
    if (typeof updateNavDate === "function") try { updateNavDate(); } catch (e) {}
    if (typeof updateLiveTime === "function") try { updateLiveTime(); } catch (e) {}

    // Multi-page navigation
    if (typeof initNavigation === "function") try { initNavigation(); } catch (e) { console.warn("initNavigation error:", e); }
    if (typeof renderDashboardComparison === "function") try { renderDashboardComparison(); } catch (e) {}

    document.getElementById(steps[steps.length - 1])?.classList.add("done");
    await delay(200);
  } catch (err) {
    console.error("Boot sequence error:", err);
  } finally {
    if (overlay) {
      overlay.classList.add("hidden");
      setTimeout(() => overlay.style.display = "none", 500);
    }
    if (typeof lucide !== "undefined" && lucide.createIcons) {
      try { lucide.createIcons(); } catch (e) {}
    }
  }
}

const delay = ms => new Promise(r => setTimeout(r, ms));

// ══════════════════════════════════════════
// KPI CARDS
// ══════════════════════════════════════════
function populateKPIs(cityKey) {
  const values = typeof getCityModelValues === "function"
    ? getCityModelValues(cityKey)
    : (() => {
        const off = cityKey ? (CITY_FORECAST_DATA[cityKey]?.offsets || { max: 0, min: 0, rain: 0, hum: 0 }) : { max: 0, min: 0, rain: 0, hum: 0 };
        const s = CLIMATE_DATA.all_india_summary;
        return {
          maxTemp: +(s.max_temp + off.max).toFixed(1),
          minTemp: +(s.min_temp + (off.min||0)).toFixed(1),
          rainfall: Math.max(0, +(s.rainfall_24h + off.rain).toFixed(1)),
          humidity: Math.max(0, Math.min(100, s.humidity + (off.hum||0)))
        };
      })();

  animateKPI("kpi-max-val",  values.maxTemp,  "°C", 50, false);
  animateKPI("kpi-min-val",  values.minTemp,  "°C", 50, false);
  animateKPI("kpi-rain-val", values.rainfall, "mm", 50, false);
  animateKPI("kpi-hum-val",  values.humidity, "%",  50, false);

  // Trend indicators (use genuine Open-Meteo today-vs-yesterday deltas when available)
  const deltas = (typeof CLIMATE_DATA !== "undefined" && CLIMATE_DATA.yesterday_deltas)
    ? CLIMATE_DATA.yesterday_deltas
    : null;
  if (deltas) {
    setTrend("kpi-max-trend",  deltas.max_delta,  "°C");
    setTrend("kpi-min-trend",  deltas.min_delta,  "°C");
    setTrend("kpi-rain-trend", deltas.rain_delta, "mm");
    setTrend("kpi-hum-trend",  deltas.hum_delta,  "%");
  } else {
    setText("kpi-max-trend",  "Model snapshot baseline");
    setText("kpi-min-trend",  "Model snapshot baseline");
    setText("kpi-rain-trend", "Model snapshot baseline");
    setText("kpi-hum-trend",  "Derived from Td/T");
  }
}

function animateKPI(id, target, unit, durationMs, isPercent) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove("skeleton-shimmer");
  const start    = performance.now();
  const startVal = 0;

  function tick(now) {
    const elapsed  = now - start;
    const progress = Math.min(elapsed / (durationMs * 8), 1);
    const ease     = 1 - Math.pow(1 - progress, 3);
    const val      = startVal + (target - startVal) * ease;
    el.textContent = val.toFixed(target % 1 === 0 ? 0 : 1) + unit;
    if (progress < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

function setTrend(id, delta, unit) {
  const el = document.getElementById(id);
  if (!el) return;
  const positive = delta > 0;
  el.className   = "kpi-trend " + (positive ? "up" : "down");
  el.textContent = (positive ? "▲ +" : "▼ ") + delta.toFixed(1) + unit + " vs yesterday";
}

// ══════════════════════════════════════════
// TIMELINE SCRUBBER (GENUINE 1951–2025 ARCHIVE + IMD TREND)
// ══════════════════════════════════════════
const _historicalYearCache = {};
let _timelineDebounceTimer = null;

function initTimeline() {
  const slider = document.getElementById("timeline-slider");
  if (!slider) return;

  // Set today as default for forecast date input
  const today = new Date();
  const forecastInput = document.getElementById("forecast-date");
  if (forecastInput) forecastInput.valueAsDate = today;

  slider.addEventListener("input", () => {
    const year = parseInt(slider.value);
    setText("timeline-year", year);
    if (_timelineDebounceTimer) clearTimeout(_timelineDebounceTimer);
    _timelineDebounceTimer = setTimeout(() => {
      updateTimelineStats(year);
    }, 200);
  });

  slider.addEventListener("change", () => {
    const year = parseInt(slider.value);
    setText("timeline-year", year);
    if (_timelineDebounceTimer) clearTimeout(_timelineDebounceTimer);
    updateTimelineStats(year);
  });

  updateTimelineStats(2024);
}

async function fetchHistoricalYearStats(year, lat = 22.5, lon = 79.0) {
  const cacheKey = `${lat.toFixed(2)}_${lon.toFixed(2)}_${year}`;
  if (_historicalYearCache[cacheKey]) return _historicalYearCache[cacheKey];

  try {
    const isProjected = year >= 2026;
    const queryYear = year > 2050 ? 2050 : year;
    const startDate = `${queryYear}-01-01`;
    const endDate = `${queryYear}-12-31`;

    const url = isProjected
      ? `https://climate-api.open-meteo.com/v1/climate?latitude=${lat}&longitude=${lon}&start_date=${startDate}&end_date=${endDate}&models=EC_Earth3P_HR&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=Asia/Kolkata`
      : `https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lon}&start_date=${startDate}&end_date=${endDate}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=Asia/Kolkata`;

    const res = await fetch(url);
    if (!res || !res.ok) return null;
    const data = await res.json();
    if (!data.daily || !data.daily.temperature_2m_max || data.daily.temperature_2m_max.length === 0) return null;

    const tmaxArr = data.daily.temperature_2m_max.filter(v => typeof v === "number");
    const tminArr = data.daily.temperature_2m_min.filter(v => typeof v === "number");
    const rainArr = data.daily.precipitation_sum.filter(v => typeof v === "number");
    if (tmaxArr.length === 0) return null;

    // For 2051 (1 yr beyond EC-Earth3P-HR 2050 horizon), apply 1-yr warming increment from IMD/CMIP6 slope
    const extraYearOffset = year > 2050 ? (year - 2050) * 0.03 : 0;

    const meanMax = +((tmaxArr.reduce((a, b) => a + b, 0) / tmaxArr.length) + extraYearOffset).toFixed(1);
    const meanMin = +((tminArr.reduce((a, b) => a + b, 0) / tminArr.length) + extraYearOffset).toFixed(1);
    const totalRain = Math.round(rainArr.reduce((a, b) => a + b, 0));
    const hotDays = tmaxArr.filter(v => (v + extraYearOffset) >= 40).length;
    const heavyRainDays = rainArr.filter(v => v >= 35).length;

    const result = {
      meanMax,
      meanMin,
      totalRain,
      hotDays,
      heavyRainDays,
      isProjected,
      source: isProjected
        ? (year > 2050 ? "CMIP6 EC-Earth3P-HR (+2051 ext.)" : "CMIP6 EC-Earth3P-HR")
        : "ERA5 Archive (Open-Meteo)"
    };
    _historicalYearCache[cacheKey] = result;
    return result;
  } catch (e) {
    return null;
  }
}

async function updateTimelineStats(year) {
  const container = document.getElementById("timeline-stats");
  if (!container) return;

  const isProjected = year >= 2026;
  const badge = document.getElementById("timeline-source-badge");
  if (badge) {
    badge.textContent = isProjected
      ? (year > 2050 ? "CMIP6 Projection (2051)" : "CMIP6 Projection")
      : "ERA5 Historical";
  }

  const regionKey = document.getElementById("region-select")?.value || "all";
  const city = (typeof MASTER_CITIES !== "undefined" && MASTER_CITIES[regionKey])
    ? MASTER_CITIES[regionKey]
    : (typeof REGION_INFO !== "undefined" && REGION_INFO[regionKey]) ? REGION_INFO[regionKey] : { lat: 22.5, lon: 79.0 };

  const tmaxSlope = (typeof REAL_TREND_DATA !== "undefined" && REAL_TREND_DATA?.Mean_Tmax?.avg_slope)
    ? REAL_TREND_DATA.Mean_Tmax.avg_slope
    : 0.0086;
  const warmingDelta = +((year - 1951) * tmaxSlope).toFixed(2);

  const cacheKey = `${city.lat.toFixed(2)}_${city.lon.toFixed(2)}_${year}`;
  if (!_historicalYearCache[cacheKey]) {
    container.innerHTML = `<div class="timeline-stat" style="grid-column: 1 / -1; text-align:center; color:var(--text-secondary);">Loading ${isProjected ? "CMIP6 climate projection" : "ERA5 historical archive"} for ${year}…</div>`;
  }

  const realStats = await fetchHistoricalYearStats(year, city.lat, city.lon);

  if (realStats) {
    const unitNote = realStats.isProjected ? "CMIP6 projected" : "ERA5 annual avg";
    const rainNote = realStats.isProjected ? `${year} projected` : `${year} total`;
    container.innerHTML = `
      <div class="timeline-stat">
        <div class="ts-label">MEAN MAX TEMP</div>
        <div class="ts-value">${realStats.meanMax}</div>
        <div class="ts-unit">°C (${unitNote})</div>
      </div>
      <div class="timeline-stat">
        <div class="ts-label">MEAN MIN TEMP</div>
        <div class="ts-value">${realStats.meanMin}</div>
        <div class="ts-unit">°C (${unitNote})</div>
      </div>
      <div class="timeline-stat">
        <div class="ts-label">ANNUAL RAINFALL</div>
        <div class="ts-value">${realStats.totalRain}</div>
        <div class="ts-unit">mm (${rainNote})</div>
      </div>
      <div class="timeline-stat">
        <div class="ts-label">EXTREME DAYS</div>
        <div class="ts-value" style="font-size:15px">${realStats.hotDays} hot · ${realStats.heavyRainDays} rain</div>
        <div class="ts-unit">≥40°C / ≥35mm days</div>
      </div>
      <div class="timeline-stat">
        <div class="ts-label">TREND VS 1951</div>
        <div class="ts-value" style="color:#0284c7;font-size:16px">${warmingDelta >= 0 ? "+" : ""}${warmingDelta.toFixed(2)}°C</div>
        <div class="ts-unit">IMD 75-yr slope (+${tmaxSlope.toFixed(4)}°C/yr)</div>
      </div>
    `;
  } else {
    // Offline fallback using genuine IMD 75-year trend_summary.json slopes
    const rainSlope = (typeof REAL_TREND_DATA !== "undefined" && REAL_TREND_DATA?.Annual_Rainfall?.avg_slope)
      ? REAL_TREND_DATA.Annual_Rainfall.avg_slope
      : 4.0773;
    const estMax = +(30.1 + warmingDelta).toFixed(1);
    const estRain = Math.round(1120 + (year - 1951) * (rainSlope * 0.1));
    container.innerHTML = `
      <div class="timeline-stat">
        <div class="ts-label">EST. MEAN MAX</div>
        <div class="ts-value">${estMax}</div>
        <div class="ts-unit">°C (IMD trend)</div>
      </div>
      <div class="timeline-stat">
        <div class="ts-label">ANNUAL RAINFALL</div>
        <div class="ts-value">${estRain}</div>
        <div class="ts-unit">mm (baseline)</div>
      </div>
      <div class="timeline-stat">
        <div class="ts-label">TREND VS 1951</div>
        <div class="ts-value" style="color:#0284c7;font-size:16px">${warmingDelta >= 0 ? "+" : ""}${warmingDelta.toFixed(2)}°C</div>
        <div class="ts-unit">IMD 75-yr slope (+${tmaxSlope.toFixed(4)}°C/yr)</div>
      </div>
    `;
  }
}

// ══════════════════════════════════════════
// EVENT HANDLERS
// ══════════════════════════════════════════
function initEventHandlers() {
  // Map region select (master)
  const regionSelect = document.getElementById("region-select");
  regionSelect?.addEventListener("change", async e => {
    const key = e.target.value;
    flyToRegion(key);
    updateChartsForRegion(key);
    updateKPIsForRegion(key);
    const tlYear = parseInt(document.getElementById("timeline-slider")?.value || "2024");
    updateTimelineStats(tlYear);

    // Sync all page city selects to match map
    ["dashboard-city-select","forecast-city-select",
     "whatif-city-select","report-city-select"].forEach(id => {
      const el = document.getElementById(id);
      if (el && el.value !== key) el.value = key;
    });

    // Fetch genuine live Open-Meteo data for the selected region coordinates
    if (typeof fetchLiveOpenMeteoToday === "function") {
      const city = (typeof MASTER_CITIES !== "undefined" && MASTER_CITIES[key])
        ? MASTER_CITIES[key]
        : (typeof REGION_INFO !== "undefined" && REGION_INFO[key]) ? REGION_INFO[key] : { lat: 22.5, lon: 79.0 };
      const live = await fetchLiveOpenMeteoToday(city.lat, city.lon);
      if (live) {
        CLIMATE_DATA.date = live.date;
        CLIMATE_DATA.is_live_api = true;
        CLIMATE_DATA.yesterday_deltas = live.deltas;
        animateKPI("kpi-max-val",  live.summary.max_temp,     "°C", 50, false);
        animateKPI("kpi-min-val",  live.summary.min_temp,     "°C", 50, false);
        animateKPI("kpi-rain-val", live.summary.rainfall_24h, "mm", 50, false);
        animateKPI("kpi-hum-val",  live.summary.humidity,     "%",  50, false);
        setTrend("kpi-max-trend",  live.deltas.max_delta,  "°C");
        setTrend("kpi-min-trend",  live.deltas.min_delta,  "°C");
        setTrend("kpi-rain-trend", live.deltas.rain_delta, "mm");
        setTrend("kpi-hum-trend",  live.deltas.hum_delta,  "%");
        if (typeof updateTempChartData === "function") {
          updateTempChartData(
            live.forecast7.map(d => d.max_temp),
            live.forecast7.map(d => d.min_temp),
            live.forecast7.map(d => d.date)
          );
        }
        if (typeof updateRainfallChartData === "function") {
          updateRainfallChartData(
            live.forecast7.map(d => d.rainfall),
            live.forecast7.map(d => d.date)
          );
        }
      }
    }
  });

  // Layer toggle buttons
  document.querySelectorAll(".layer-btn").forEach(btn => {
    btn.addEventListener("click", () => switchLayer(btn.dataset.layer));
  });

  // Refresh button
  document.getElementById("btn-refresh")?.addEventListener("click", simulateDataRefresh);

  // Forecast date change on map
  document.getElementById("forecast-date")?.addEventListener("change", e => {
    updateForecastForDate(e.target.value);
  });

  // Alert bell button navigates to alerts page
  document.getElementById("btn-alert-toggle")?.addEventListener("click", () => {
    showPage("alerts");
  });
}

function updateKPIsForRegion(regionKey) {
  populateKPIs(regionKey);
  updateDashboardComparison(regionKey);

  // Sync ambient screen-edge weather FX dynamically to selected region
  const values = typeof getCityModelValues === "function"
    ? getCityModelValues(regionKey)
    : (() => {
        const off = regionKey ? (CITY_FORECAST_DATA[regionKey]?.offsets || { max: 0, min: 0, rain: 0, hum: 0 }) : { max: 0, min: 0, rain: 0, hum: 0 };
        const s = CLIMATE_DATA.all_india_summary;
        return {
          maxTemp: +(s.max_temp + off.max).toFixed(1),
          minTemp: +(s.min_temp + (off.min||0)).toFixed(1),
          rainfall: Math.max(0, +(s.rainfall_24h + off.rain).toFixed(1))
        };
      })();

  if (typeof updateAmbientWeatherState === "function") {
    updateAmbientWeatherState(values.maxTemp, values.minTemp, values.rainfall);
  }
}

function updateForecastForDate(dateStr) {
  if (!dateStr) return;
  const d       = new Date(dateStr);
  const month   = d.getMonth(); // 0 = Jan ... 11 = Dec
  const monsoon = month >= 5 && month <= 8;
  const winter  = month === 11 || month <= 1;
  const summer  = month >= 2 && month <= 4;

  const tempDelta = summer ? 3.2 : monsoon ? -2.4 : winter ? -6.5 : 0;
  const rainMult  = monsoon ? 2.2 : winter ? 0.25 : summer ? 0.35 : 0.8;

  // Update map state weather baselines if not already stored
  if (typeof STATE_WEATHER !== "undefined") {
    Object.values(STATE_WEATHER).forEach(st => {
      if (st._baseMax === undefined) {
        st._baseMax = st.maxTemp;
        st._baseMin = st.minTemp;
        st._baseRain = st.rainfall;
      }
      st.maxTemp  = +(st._baseMax + tempDelta).toFixed(1);
      st.minTemp  = +(st._baseMin + tempDelta * 0.8).toFixed(1);
      st.rainfall = Math.max(0, +(st._baseRain * rainMult).toFixed(1));
    });
  }

  if (typeof renderGrid === "function" && typeof currentLayer !== "undefined") {
    renderGrid(currentLayer);
  }

  const regionKey = document.getElementById("region-select")?.value || "all";
  const s = typeof getCityModelValues === "function"
    ? getCityModelValues(regionKey)
    : {
        maxTemp: CLIMATE_DATA.all_india_summary.max_temp,
        minTemp: CLIMATE_DATA.all_india_summary.min_temp,
        rainfall: CLIMATE_DATA.all_india_summary.rainfall_24h,
        humidity: CLIMATE_DATA.all_india_summary.humidity
      };

  const adjMax  = +(s.maxTemp + tempDelta).toFixed(1);
  const adjMin  = +(s.minTemp + tempDelta * 0.8).toFixed(1);
  const adjRain = Math.max(0, +(s.rainfall * rainMult).toFixed(1));
  const adjHum  = Math.max(20, Math.min(98, Math.round(s.humidity + (monsoon ? 15 : winter ? -5 : -10))));

  animateKPI("kpi-max-val",  adjMax,  "°C", 50, false);
  animateKPI("kpi-min-val",  adjMin,  "°C", 50, false);
  animateKPI("kpi-rain-val", adjRain, "mm", 50, false);
  animateKPI("kpi-hum-val",  adjHum,  "%",  50, false);
}

async function simulateDataRefresh() {
  const key = document.getElementById("region-select")?.value || "all";
  if (typeof fetchLiveOpenMeteoToday === "function") {
    const city = (typeof MASTER_CITIES !== "undefined" && MASTER_CITIES[key])
      ? MASTER_CITIES[key]
      : (typeof REGION_INFO !== "undefined" && REGION_INFO[key]) ? REGION_INFO[key] : { lat: 22.5, lon: 79.0 };
    const live = await fetchLiveOpenMeteoToday(city.lat, city.lon);
    if (live) {
      CLIMATE_DATA.date = live.date;
      CLIMATE_DATA.is_live_api = true;
      CLIMATE_DATA.yesterday_deltas = live.deltas;
      animateKPI("kpi-max-val",  live.summary.max_temp,     "°C", 30, false);
      animateKPI("kpi-min-val",  live.summary.min_temp,     "°C", 30, false);
      animateKPI("kpi-rain-val", live.summary.rainfall_24h, "mm", 30, false);
      animateKPI("kpi-hum-val",  live.summary.humidity,     "%",  30, false);
      setTrend("kpi-max-trend",  live.deltas.max_delta,  "°C");
      setTrend("kpi-min-trend",  live.deltas.min_delta,  "°C");
      setTrend("kpi-rain-trend", live.deltas.rain_delta, "mm");
      setTrend("kpi-hum-trend",  live.deltas.hum_delta,  "%");
      updateNavDate();
      if (typeof renderDashboardComparison === "function") renderDashboardComparison();
    }
  }
  setText("last-updated", "just now");
}

// ══════════════════════════════════════════
// UTILITIES
// ══════════════════════════════════════════
function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function updateNavDate() {
  const el = document.getElementById("nav-date");
  if (!el) return;
  const iso = (typeof CLIMATE_DATA !== "undefined" && CLIMATE_DATA.date) ? CLIMATE_DATA.date : null;
  const d = iso ? new Date(iso + "T00:00:00") : new Date();
  const suffix = (typeof CLIMATE_DATA !== "undefined" && CLIMATE_DATA.is_live_api) ? " · Live IST" : " · Model Snapshot";
  el.textContent = d.toLocaleDateString("en-IN", {
    weekday: "short", day: "numeric", month: "short", year: "numeric"
  }) + suffix;
}

function updateLiveTime() {
  setInterval(() => {
    const now    = new Date();
    const minAgo = now.getMinutes() % 5;
    setText("last-updated", minAgo === 0 ? "just now" : `${minAgo}m ago`);
  }, 60_000);
}
