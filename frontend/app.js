document.addEventListener("DOMContentLoaded", async () => {
  const overlay = document.getElementById("loading-overlay");
  try {
    initNavigation();
    initOperationalWeather();
    try {
      if (typeof L === "undefined") throw new Error("Leaflet could not load.");
      initMap();
    } catch (error) {
      setText("map-data-status", "The map could not load. Weather readings are still available.");
      console.warn("Map initialization:", error.message);
    }
    document.getElementById("btn-alert-toggle")?.addEventListener("click", () => showPage("alerts"));
    window.lucide?.createIcons();
  } finally {
    overlay?.classList.add("hidden");
  }

  await loadRealModelData();
  populateValidationBenchmarks();
  renderClimateIntelligence();
  initTimeline();
});

const _historicalYearCache = {};
let _timelineDebounceTimer = null;

function initTimeline() {
  const slider = document.getElementById("timeline-slider");
  if (!slider) return;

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

  updateTimelineStats(Number(slider.value));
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
function populateValidationBenchmarks() {
  if (typeof REAL_METRICS_DATA !== "undefined" && REAL_METRICS_DATA) {
    const m = REAL_METRICS_DATA;
    if (m.max_temp) {
      setText("val-tmax-r2", `${(m.max_temp.R2 * 100).toFixed(2)}%`);
      setText("val-tmax-mae", `${m.max_temp.MAE}°C`);
    }
    if (m.min_temp) {
      setText("val-tmin-r2", `${(m.min_temp.R2 * 100).toFixed(2)}%`);
      setText("val-tmin-mae", `${m.min_temp.MAE}°C`);
    }
  }
  if (typeof REAL_RAINFALL_METRICS !== "undefined" && REAL_RAINFALL_METRICS) {
    const r = REAL_RAINFALL_METRICS;
    if (r.classifier) {
      setText("val-rain-acc", `${(r.classifier.accuracy * 100).toFixed(1)}%`);
      setText("val-rain-f1", `${(r.classifier.f1_score * 100).toFixed(1)}%`);
    }
    if (r.combined_cascade) {
      setText("val-rain-mae", `${r.combined_cascade.MAE} mm`);
    }
  }
  if (typeof REAL_INSAT_VALIDATION !== "undefined" && REAL_INSAT_VALIDATION) {
    const iv = REAL_INSAT_VALIDATION;
    if (iv.model_performance) {
      setText("val-insat-r2", `${(iv.model_performance.R2 * 100).toFixed(2)}%`);
      setText("val-insat-mae", `${iv.model_performance.MAE_C}°C`);
    }
    if (iv.data_coverage) {
      setText("val-insat-tifs", `${iv.data_coverage.total_tif_files}`);
      setText("val-insat-records", `${iv.data_coverage.matched_records}`);
    }
  }
  if (typeof REAL_TREND_DATA !== "undefined" && REAL_TREND_DATA?.Mean_Tmax?.avg_slope) {
    setText("val-imd-slope", `+${REAL_TREND_DATA.Mean_Tmax.avg_slope.toFixed(4)}°C/yr`);
  }
}

function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}
