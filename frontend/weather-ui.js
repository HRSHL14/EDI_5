const weatherCharts = new Map();
const operationalSelectors = ["region-select", "dashboard-city-select", "forecast-city-select"];
const weatherStatFields = [
  ["kpi-max-val", "Maximum", "thermometer-sun", "°C"],
  ["kpi-min-val", "Minimum", "thermometer-snowflake", "°C"],
  ["kpi-hum-val", "Humidity now", "droplets", "%"],
  ["dialog-cur-rain", "Daily rainfall", "cloud-rain", " mm"],
  ["wx-probability", "Peak precip. chance", "umbrella", "%"],
  ["dialog-cur-wind", "Wind speed now", "wind", " km/h"],
  ["wx-direction", "Wind direction now", "compass", "°"],
  ["wx-pressure", "Surface pressure now", "gauge", " hPa"],
  ["wx-uv", "Peak UV index", "sun", ""],
  ["wx-apparent", "Feels like now", "thermometer", "°C"]
];

function weatherValue(value, unit = "") {
  return Number.isFinite(value) ? `${value}${unit}` : "—";
}

function weatherDateLabel(date, options = { weekday: "short", day: "numeric", month: "short" }) {
  if (!date) return "—";
  return new Date(`${date}T12:00:00+05:30`).toLocaleDateString("en-IN", { timeZone: WEATHER_ZONE, ...options });
}

function weatherClock(local) {
  return local?.slice(11, 16) || "—";
}

function weatherStatus(state) {
  if (state.location.id === "all") {
    if (state.status === "loading" || state.status === "idle") return "Loading the All India forecast grid…";
    if (state.status === "error") return `National forecasts are temporarily unavailable. Select a city for its point forecast. ${state.mapError ?? ""}`;
    if (state.status === "stale") return "Open-Meteo is temporarily unavailable. Showing the last successful national forecast batches.";
    if (state.national?.coverage < MIN_NATIONAL_COVERAGE) return "Coverage is too sparse for one or more national averages. Available regional readings are shown below.";
    if (state.status === "partial") return "Some forecast batches are unavailable. Averages use the available grid cells.";
  }
  switch (state.status) {
    case "loading": return "Fetching weather from Open-Meteo…";
    case "error": return `Weather is unavailable for this location. ${state.error || ""} Use Refresh weather to retry.`;
    case "stale": return "Open-Meteo is temporarily unavailable. Showing the last successful forecast for this location.";
    default: return "";
  }
}

function syncOperationalSelectors(location) {
  for (const id of operationalSelectors) {
    const select = document.getElementById(id);
    for (const option of [...select.options].filter(o => o.dataset.mapPoint && o.value !== location.id)) {
      option.remove();
    }
    if (location.id.startsWith("point:") && ![...select.options].some(o => o.value === location.id)) {
      const option = new Option(location.name, location.id);
      option.dataset.mapPoint = "true";
      select.add(option);
    }
    select.value = location.id;
    select.dispatchEvent(new Event("sync-ui"));
  }
}

function initOperationalWeather() {
  document.getElementById("wx-stats").innerHTML = weatherStatFields.map(([id, label, icon]) =>
    `<div class="wx-stat"><i data-lucide="${icon}" aria-hidden="true"></i><div><span>${label}</span><strong id="${id}">—</strong></div></div>`
  ).join("");
  for (const id of operationalSelectors) {
    wireCitySelect(id, value => selectOperationalWeather(operationalLocation(value)));
  }
  document.querySelectorAll(".layer-btn").forEach(button =>
    button.addEventListener("click", () => switchLayer(button.dataset.layer)));
  const date = document.getElementById("forecast-date");
  date.addEventListener("change", () => {
    if (!setOperationalDate(date.value)) date.value = WEATHER_STATE.selectedDate;
  });
  const refresh = () => {
    selectOperationalWeather(WEATHER_STATE.location, { refresh: true, origin: "refresh" });
    loadIndiaBoundaries();
    loadOperationalMapSamples(operationalMapSamples(), true);
    if (document.getElementById("wx-compare").open) renderCityComparison(true);
  };
  document.getElementById("btn-refresh").addEventListener("click", refresh);
  setInterval(() => { if (!document.hidden) refresh(); }, WEATHER_TTL);
  initCityComparison();
  subscribeWeather(renderOperationalWeather);
  subscribeWeather((state, event) => {
    try {
      if (["boot", "selector", "map-click"].includes(event)) markOperationalLocation(state.location, event);
      renderOperationalMapState();
    } catch (error) {
      setText("map-data-status", "The forecast overlay could not render.");
      console.warn("Map rendering:", error.message);
    }
  });

  let location = operationalLocation("pune");
  try {
    const saved = JSON.parse(sessionStorage.getItem("rit-weather-location"));
    if (saved?.id.startsWith("point:") && Math.abs(saved.lat) <= 90 && Math.abs(saved.lon) <= 180) {
      location = operationalMapPoint(String(saved.name), saved.lat, saved.lon);
    } else if (saved) {
      location = operationalLocation(saved.id) || location;
    }
  } catch {}
  WEATHER_STATE.selectedDate = istToday();
  selectOperationalWeather(location, { origin: "boot" });
  loadOperationalMapSamples(operationalMapSamples());
}

function renderOperationalWeather(state, event) {
  const { location, selectedDate } = state;
  if (!location) return;
  const national = location.id === "all";
  if (event === "map" && !national) return;
  const data = national ? state.national?.data : state.data;
  const status = national ? state.mapStatus : state.status;
  if (event === "boot" || event === "selector" || event === "map-click") {
    syncOperationalSelectors(location);
  }
  const dateInput = document.getElementById("forecast-date");
  const dates = data?.daily ?? [];
  dateInput.min = dates[0]?.date ?? "";
  dateInput.max = dates.at(-1)?.date ?? "";
  dateInput.value = selectedDate;
  dateInput.disabled = !dates.length;
  const current = data?.current;
  const todayDate = istToday();
  const today = data?.daily.find(day => day.date === todayDate);
  const day = data?.daily.find(day => day.date === selectedDate);
  const source = status === "cached" ? "Open-Meteo · cached" : status === "stale" ? "Open-Meteo · stale" : state.provider;
  setText("dialog-location-name", location.name);
  setText("dialog-api-badge", source);
  setText("dashboard-date-sub", `${location.name} · ${weatherDateLabel(todayDate)}`);
  setText("nav-date", `${weatherDateLabel(todayDate)} · IST`);
  const currentLabel = national ? "Area-weighted current temperature" : "Current conditions";
  setText("wx-current-time", current?.time ? `${currentLabel} · ${weatherDateLabel(current.time.slice(0, 10))} · ${weatherClock(current.time)} IST` : national ? currentLabel : "");
  setText("dialog-cur-temp", weatherValue(current?.temperature, "°C"));
  setText("dialog-condition-pill", national ? "" : current?.condition?.text ?? "—");
  setText("wx-current-icon", current?.condition?.icon ?? "");
  setText("wx-feels", !national && current?.time ? `Feels like ${weatherValue(current.feelsLike, "°C")}` : "");
  setText("wx-today-range", today ? `${national ? "Average high" : "Today's high"} ${weatherValue(today.max, "°C")} · ${national ? "Average low" : "Low"} ${weatherValue(today.min, "°C")}` : "");
  const fetchedAt = national ? state.national?.fetchedAt : state.lastUpdated;
  const updated = fetchedAt && new Date(fetchedAt).toLocaleString("en-IN", {
    timeZone: WEATHER_ZONE, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  });
  const age = fetchedAt ? ` · ${Math.max(0, Math.floor((Date.now() - fetchedAt) / 60000))} min old` : "";
  setText("wx-updated", updated ? `${national ? "Oldest forecast batch" : "Last successful update"} ${updated} IST${age}` : "");
  setText("last-updated", updated ? `${updated} IST` : "—");
  const view = { ...state, data, status };
  setText("dashboard-weather-status", weatherStatus(view));
  const loading = status === "loading";
  for (const id of ["dashboard-status-dialog", "wx-stats", "forecast-kpi-row"]) {
    const element = document.getElementById(id);
    element.classList.toggle("wx-loading", loading);
    element.setAttribute("aria-busy", String(loading));
  }
  const values = [today?.max, today?.min, current?.humidity, today?.rain, today?.probability,
    current?.wind, current?.direction, current?.pressure, today?.uv, current?.feelsLike];
  setText("wx-stat-heading", `${national ? "Area-weighted averages" : "Weather details"} · ${weatherDateLabel(todayDate)}`);
  weatherStatFields.forEach(([id, label, , unit], index) => {
    const field = document.getElementById(id);
    field.closest(".wx-stat").hidden = national && index > 3;
    field.previousElementSibling.textContent = national
      ? ["Average maximum", "Average minimum", "Average humidity now", "Average daily rainfall"][index] ?? label
      : label;
    field.textContent = weatherValue(values[index], unit);
  });
  renderWeatherWeek("dashboard-week", data?.daily ?? [], todayDate, date => {
    setOperationalDate(date);
    showPage("forecast");
    document.getElementById("forecast-selected-header").focus({ preventScroll: true });
  });
  setText("wx-summary", national ? "" : summarizeWeather(location, data?.daily ?? []));
  document.getElementById("wx-hour-section").hidden = national;
  document.getElementById("wx-daylight-section").hidden = national;
  renderNationalOverview(national, state.national);
  renderDaylight(today);
  renderHourlyWeather(data);
  renderForecastWeather(view, source, day);
}

function renderWeatherWeek(id, rows, selected, onSelect) {
  const container = document.getElementById(id);
  const focused = container.contains(document.activeElement) ? document.activeElement.dataset.date : null;
  container.replaceChildren(...rows.map(day => {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.date = day.date;
    button.className = "wx-week-day";
    button.setAttribute("aria-pressed", String(day.date === selected));
    button.title = day.condition?.text ?? "Area-weighted forecast";
    button.innerHTML = `<strong>${weatherDateLabel(day.date, { weekday: "short" })}</strong>
      <span>${weatherDateLabel(day.date, { month: "short", day: "numeric" })}</span>
      ${day.condition ? `<span class="wx-week-icon" role="img" aria-label="${day.condition.text}">${day.condition.icon}</span>` : ""}
      <span class="wx-week-range"><b>${weatherValue(day.max, "°")}</b> <span>${weatherValue(day.min, "°")}</span></span>
      ${day.condition ? `<span aria-label="Peak precipitation chance ${weatherValue(day.probability, "%")}">☂ ${weatherValue(day.probability, "%")}</span>` :
        `<span>${weatherValue(day.rain, " mm")}</span>`}`;
    button.addEventListener("click", () => onSelect(day.date));
    return button;
  }));
  if (focused) [...container.children].find(button => button.dataset.date === focused)?.focus({ preventScroll: true });
}

function renderForecastWeather(state, source, day) {
  const national = state.location.id === "all";
  const rows = state.data?.daily ?? [];
  setText("forecast-weather-status", weatherStatus(state));
  setText("forecast-model-tag", source);
  setText("fc-city-desc", state.location.name);
  setText("fc-sel-label", day ? weatherDateLabel(day.date) : "Daily forecast");
  setText("fc-sel-cond", national ? "Area-weighted grid estimates" : day?.condition?.text ?? "—");
  setText("fc-sel-icon", day?.condition?.icon ?? "");
  setText("fc-current-val", `${national ? "Current average" : "Current"} ${weatherValue(state.data?.current.temperature, "°C")}`);
  setText("fc-max-val", weatherValue(day?.max, "°C"));
  setText("fc-min-val", weatherValue(day?.min, "°C"));
  setText("fc-rain-val", weatherValue(day?.rain, " mm"));
  setText("fc-hum-val", weatherValue(day?.humidity, "%"));
  document.getElementById("fc-hum-val").closest(".kpi-card").hidden = national;
  renderWeatherWeek("forecast-calendar", rows, state.selectedDate, setOperationalDate);
  const labels = rows.map(row => weatherDateLabel(row.date));
  drawWeatherChart("forecastTempChart", labels, [
    weatherDataset("Maximum", rows.map(row => row.max), "#bd4631"),
    weatherDataset("Minimum", rows.map(row => row.min), "#176aaf")
  ], "°C");
  const dryWeek = rows.length === 7 && rows.every(row => row.rain === 0);
  drawWeatherChart("forecastRainChart", labels, [
    weatherDataset("Rainfall", rows.map(row => row.rain), "#168184")
  ], " mm", { type: dryWeek ? "line" : "bar", beginAtZero: true });
  const rainNote = dryWeek
    ? "No rainfall forecast for the next 7 days."
    : rows.some(row => row.rain === null) ? "Rainfall is unavailable on dates with missing provider readings." : "";
  setText("fc-rain-note", rainNote);
}

function renderNationalOverview(visible, overview) {
  document.getElementById("wx-national-overview").hidden = !visible;
  if (!visible) return;
  setText("wx-national-coverage", overview ?
    `${overview.count} of ${overview.expected} grid cells supplied daily readings. At least ${Math.floor(100 * overview.coverage + 1e-6)}% weighted coverage across today's headline metrics. Distribution percentages describe reporting cells.` :
    "Forecast grid coverage is pending.");
  const distributions = [
    ["Maximum temperature", ["≤10°C", "10–20°C", "20–30°C", "30–40°C", ">40°C"], overview?.temperature.distribution],
    ["Daily rainfall", ["0 mm", ">0–2.5 mm", "2.5–10 mm", "10–35 mm", ">35 mm"], overview?.rainfall.distribution]
  ];
  document.getElementById("wx-national-distributions").innerHTML = distributions.map(([label, bands, values]) =>
    `<div><h3>${label}</h3>${values?.length ? `<table class="wx-table"><tbody>${bands.map((band, i) =>
      `<tr><th scope="row">${band}</th><td>${values[i].toFixed(1)}%</td></tr>`).join("")}</tbody></table>` :
      '<p class="wx-muted">Distribution unavailable.</p>'}</div>`).join("");
  const regions = document.getElementById("wx-national-regions");
  const rows = overview?.regional ?? [];
  regions.hidden = !rows.length || overview.coverage >= MIN_NATIONAL_COVERAGE;
  regions.innerHTML = regions.hidden ? "" : `<h3>Available regional point forecasts</h3>
    <table class="wx-table"><thead><tr><th>Region</th><th>High</th><th>Low</th><th>Rainfall</th></tr></thead>
    <tbody>${rows.map(row => `<tr><th scope="row">${row.name}</th><td>${weatherValue(row.max, "°C")}</td><td>${weatherValue(row.min, "°C")}</td><td>${weatherValue(row.rain, " mm")}</td></tr>`).join("")}</tbody></table>`;
  const days = overview?.data.daily ?? [];
  drawWeatherChart("wxNationalChart", days.map(day => weatherDateLabel(day.date)), [
    weatherDataset("Average maximum", days.map(day => day.max), "#bd4631"),
    weatherDataset("Average minimum", days.map(day => day.min), "#176aaf")
  ], "°C");
}

function weatherDataset(label, data, color) {
  return { label, data, borderColor: color, backgroundColor: color, borderWidth: 2, pointRadius: 2, tension: 0.2 };
}

function drawWeatherChart(id, labels, datasets, unit, { type = "line", beginAtZero = false, hourly = [] } = {}) {
  const canvas = document.getElementById(id);
  const chart = weatherCharts.get(id);
  if (chart) {
    chart.destroy();
    weatherCharts.delete(id);
  }
  const hasData = datasets.some(dataset => dataset.data.some(Number.isFinite));
  canvas.parentElement.hidden = !hasData || typeof Chart === "undefined";
  if (canvas.parentElement.hidden) return;
  weatherCharts.set(id, new Chart(canvas, {
    type, data: { labels, datasets },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false, spanGaps: false,
      interaction: { mode: "index", intersect: false },
      scales: {
        x: { grid: { display: false }, ticks: { color: "#40546c", maxRotation: 0 } },
        y: { beginAtZero, ticks: { color: "#40546c", callback: value => `${value}${unit}` } }
      },
      plugins: {
        legend: { display: datasets.length > 1, labels: { color: "#243b54" } },
        tooltip: {
          callbacks: {
            label: item => `${item.dataset.label} ${weatherValue(item.parsed.y, unit)}`,
            afterBody: items => {
              const hour = hourly[items[0]?.dataIndex];
              return hour ? [hour.condition.text, `Humidity ${weatherValue(hour.humidity, "%")}`,
                `Precipitation chance ${weatherValue(hour.probability, "%")}`] : [];
            }
          }
        }
      }
    }
  }));
}

function renderHourlyWeather(data) {
  const time = data?.current.time ?? `${istToday()}T${new Date().toLocaleTimeString("en-GB", {
    timeZone: WEATHER_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  })}`;
  const next = data?.hourly.filter(hour => hour.time >= time).slice(0, 24) ?? [];
  const labels = next.map(hour => `${weatherDateLabel(hour.time.slice(0, 10), { day: "numeric", month: "short" })} ${weatherClock(hour.time)}`);
  setText("wx-hour-note", next.length ? `Next ${next.length} hours` : "Hourly forecast unavailable.");
  document.getElementById("wx-hour-details").hidden = !next.length;
  document.getElementById("wx-hour-table").innerHTML = next.length ? `<table class="wx-table">
    <thead><tr><th scope="col">Time (IST)</th><th scope="col">Temp.</th><th scope="col">Condition</th><th scope="col">Precip. chance</th><th scope="col">Humidity</th></tr></thead>
    <tbody>${next.map((h, i) => `<tr><th scope="row">${labels[i]}</th><td>${weatherValue(h.temperature, "°C")}</td>
      <td>${h.condition.icon} ${h.condition.text}</td><td>${weatherValue(h.probability, "%")}</td><td>${weatherValue(h.humidity, "%")}</td></tr>`).join("")}</tbody></table>` : "";
  drawWeatherChart("wxHourlyChart", labels, [
    weatherDataset("Temperature", next.map(hour => hour.temperature), "#176aaf")
  ], "°C", { hourly: next });
}

function renderDaylight(day) {
  const minutes = day?.sunrise && day?.sunset
    ? (new Date(day.sunset + "+05:30") - new Date(day.sunrise + "+05:30")) / 60000 : null;
  const duration = Number.isFinite(minutes) && minutes >= 0 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : "—";
  document.getElementById("wx-daylight").innerHTML = `
    <div><span>Sunrise</span><strong>${weatherClock(day?.sunrise)}</strong></div>
    <div><span>Sunset</span><strong>${weatherClock(day?.sunset)}</strong></div>
    <div><span>Daylight duration</span><strong>${duration}</strong></div>`;
}

function summarizeWeather(location, days) {
  if (!days.length) return "Weekly outlook unavailable.";
  const high = days.map(day => day.max).filter(Number.isFinite);
  const low = days.map(day => day.min).filter(Number.isFinite);
  const rainDays = days.filter(day => day.rain > 0).length;
  const range = values => values.length ? `${Math.min(...values)}–${Math.max(...values)}°C` : "unavailable";
  const counts = new Map();
  for (const { condition } of days) {
    if (condition.icon === "—") continue;
    counts.set(condition.text, (counts.get(condition.text) ?? 0) + 1);
  }
  const mostFrequent = [...counts].sort((a, b) => b[1] - a[1])[0];
  const condition = mostFrequent?.[1] > days.length / 2 ? ` ${mostFrequent[0]} is forecast on ${mostFrequent[1]} days.` : "";
  const rain = days.some(day => day.rain === null) ? "Some rainfall totals are unavailable." :
    rainDays ? `Rainfall is forecast on ${rainDays} of ${days.length} days.` : "No rainfall is forecast.";
  return `${location.name} · Forecast highs ${range(high)}, lows ${range(low)}.${condition} ${rain}`;
}

function renderClimateIntelligence() {
  const trends = REAL_TREND_DATA;
  const monsoon = REAL_SEASONAL_METRICS;
  document.getElementById("wx-climate-intelligence").innerHTML = `
    <h3>IMD historical trends · 1951–2025</h3>
    <p class="wx-muted">Mean slopes across the project's ${trends?.Mean_Tmax?.total_grid_cells ?? "—"} analysed grid cells.</p>
    <div class="wx-daylight">
      <div><span>Annual mean maximum temperature</span><strong>${weatherValue(trends?.Mean_Tmax?.avg_slope, " °C/yr")}</strong></div>
      <div><span>Annual mean minimum temperature</span><strong>${weatherValue(trends?.Mean_Tmin?.avg_slope, " °C/yr")}</strong></div>
      <div><span>Annual rainfall totals</span><strong>${weatherValue(trends?.Annual_Rainfall?.avg_slope, " mm/yr")}</strong></div>
      <div><span>Consecutive dry days</span><strong>${weatherValue(trends?.CDD?.avg_slope, " days/yr")}</strong></div>
    </div>
    <h3>June–September monsoon model · validation</h3>
    <p class="wx-muted">Mean absolute error · onset ${weatherValue(monsoon?.Onset_Date_MAE_days, " days")} · withdrawal ${weatherValue(monsoon?.Withdrawal_Date_MAE_days, " days")}. Seasonal rainfall R² ${weatherValue(monsoon?.JJAS_Seasonal_Rainfall?.R2)}.</p>
    <p class="wx-muted">Location-specific anomalies, drought stress, heatwave and heavy-rain risk require validated local baselines or risk products. These are unavailable in the dashboard data.</p>`;
}

function initCityComparison() {
  for (const [id, initial] of [["wx-compare-first", "pune"], ["wx-compare-second", "ahmedabad"]]) {
    const select = document.getElementById(id);
    for (const [key, city] of Object.entries(MASTER_CITIES)) {
      if (key !== "all") select.add(new Option(city.name, key));
    }
    select.value = initial;
    select.addEventListener("change", () => renderCityComparison());
  }
  document.getElementById("wx-compare").addEventListener("toggle", event => {
    if (event.target.open) renderCityComparison();
  });
}

let comparisonRequest = 0;
async function renderCityComparison(refresh = false) {
  const request = ++comparisonRequest;
  const cities = ["wx-compare-first", "wx-compare-second"].map(id =>
    operationalLocation(document.getElementById(id).value));
  const table = document.getElementById("wx-compare-table");
  table.replaceChildren();
  drawWeatherChart("wxCompareChart", [], [], "°C");
  setText("wx-compare-status", "Loading city forecasts…");
  const results = await Promise.allSettled(cities.map(city => getOperationalWeather(city, refresh)));
  if (request !== comparisonRequest) return;
  const data = results.map(result => result.value?.data);
  const statuses = results.map((result, i) => result.status === "rejected" ? `${cities[i].name} unavailable` :
    result.value.status === "stale" ? `${cities[i].name} showing last forecast` : "").filter(Boolean);
  setText("wx-compare-status", ["Open-Meteo · Today's high, low and rainfall", ...statuses].join(" · "));
  const metrics = [
    ["Current temperature", "°C", d => d?.current.temperature],
    ["Daily maximum", "°C", d => d?.daily[0].max],
    ["Daily minimum", "°C", d => d?.daily[0].min],
    ["Current humidity", "%", d => d?.current.humidity],
    ["Daily rainfall", " mm", d => d?.daily[0].rain],
    ["Current wind speed", " km/h", d => d?.current.wind]
  ];
  table.innerHTML = `<table class="wx-table"><thead><tr><th scope="col">Metric</th>${cities.map(city =>
    `<th scope="col">${city.name}</th>`).join("")}</tr></thead>
    <tbody>${metrics.map(([label, unit, value]) => `<tr><th scope="row">${label}</th>${data.map(d =>
    `<td>${weatherValue(value(d), unit)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  const dates = [...new Set(data.flatMap(d => d?.daily.map(day => day.date) ?? []))].sort();
  drawWeatherChart("wxCompareChart", dates.map(date => weatherDateLabel(date)), cities.flatMap((city, i) => {
    const color = ["#176aaf", "#bd4631"][i];
    return ["max", "min"].map(metric => ({
      ...weatherDataset(`${city.name.split(",")[0]} ${metric}`,
        dates.map(date => data[i]?.daily.find(day => day.date === date)?.[metric] ?? null), color),
      borderDash: metric === "min" ? [5, 4] : []
    }));
  }), "°C");
}
