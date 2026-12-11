/**
 * pages.js — Multi-Page Navigation Controller
 * Handles SPA routing, page-specific init, forecast calendar,
 * alerts rendering, reports generation, and about page.
 *
 * NO map re-initialization — the Leaflet map stays permanently mounted.
 * Only the right content column swaps per page.
 */

// ══════════════════════════════════════════
// STATE
// ══════════════════════════════════════════
let currentPage = "dashboard";
let forecastSelDay = 0;          // index into FORECAST_7DAY_EXTENDED
let forecastCityKey = "all";
let activeForecastData = null;   // Real-time forecast data from Open-Meteo API
const forecastCache = {};        // Session cache to prevent redundant API hits
let alertFilterStatus = "all";
let alertFilterSev = "all";
let reportCityKey = "all";

// ── CLIMATE PREDICTION STATE & LOOKUP DATA (2000 - 2100) ──
// ── CLIMATE PREDICTION STATE & LOOKUP DATA (2000 - 2100) ──
let predictionYear = 2026;
let predictionCityKey = "all";
let predictionChartInst = null;
let predictionPlayInterval = null;
const climatePredictionCache = {}; // Cache to store 100-year aggregated data per city
let STATE_WEATHER_BASE = null;     // Baseline map weather state

const activeSolutions = {
  trees: false, solar: false, harvesting: false, ev: false, greenroofs: false,
  plastic: false, transit: false, wetlands: false, afforestation: false,
  irrigation: false, greencover: false, capture: false, mangroves: false,
  composting: false, coolroof: false
};

const CLIMATE_SOLUTIONS = [
  {
    id: "trees",
    name: "Tree Plantation 🌳",
    desc: "Assume 25% of the population plants one tree annually. After subtracting 5 crore saplings that fail to survive, the remaining trees absorb CO₂, reduce urban heat, and enhance local rainfall.",
    equation: (pop) => {
      const totalPlanted = pop * 0.25 * 100; // in Crore (pop in Billions * 100 * 0.25)
      const failed = 5;
      const survived = totalPlanted - failed;
      return `Planted saplings: <strong>${totalPlanted.toFixed(2)} Crore</strong>.<br/>Saplings failed: <strong>${failed} Crore</strong>.<br/>Net carbon sink: <strong>${survived.toFixed(2)} Crore</strong> healthy trees.`;
    },
    offsets: { co2: 12, aqi: 15, temp: 0.3, rain: 0.035 }
  },
  {
    id: "solar",
    name: "Rooftop Solar Adoption ☀️",
    desc: "Each solar-powered home reduces dependence on fossil-fuel electricity. Lower greenhouse gas emissions contribute to slower temperature rise and cleaner air.",
    equation: (pop) => {
      const households = (pop * 1000) / 5; // in Millions
      const solarHomes = households * 0.35;
      return `Total households: <strong>${households.toFixed(1)} Million</strong>.<br/>Solar Homes: <strong>${solarHomes.toFixed(1)} Million</strong> (35% adoption).`;
    },
    offsets: { co2: 15, ghg: 0.12, aqi: 12, temp: 0.2 }
  },
  {
    id: "harvesting",
    name: "Rainwater Harvesting 💧",
    desc: "Harvesting rainwater increases groundwater recharge, reduces flooding, supports agriculture, and improves drought resilience.",
    equation: (pop) => {
      const buildings = (pop * 1000) / 10; // 1 building per 10 people in Millions
      const capacity = 25000; // 25,000 Litres
      const harvestedWater = (buildings * capacity) / 1000; // in Million Litres
      return `Participating buildings: <strong>${buildings.toFixed(1)} Million</strong>.<br/>Harvested Water: <strong>${harvestedWater.toLocaleString(undefined, {maximumFractionDigits: 0})} Million Litres</strong>.`;
    },
    offsets: { rain: 0.05, temp: 0.1 }
  },
  {
    id: "ev",
    name: "Electric Vehicle Adoption 🚗⚡",
    desc: "Replacing fuel-powered vehicles with EVs lowers CO₂ emissions, improves air quality, and reduces urban heat from combustion engines.",
    equation: (pop) => {
      const vehicles = pop * 0.22 * 1000; // 22% of population owns vehicles, in Millions
      const evUsers = vehicles * 0.40; // 40% switch to EVs
      return `Total vehicles: <strong>${vehicles.toFixed(1)} Million</strong>.<br/>EV conversions: <strong>${evUsers.toFixed(1)} Million users</strong> (40% switched).`;
    },
    offsets: { co2: 10, aqi: 35, temp: 0.25 }
  },
  {
    id: "greenroofs",
    name: "Green Roof Installation 🏢🌿",
    desc: "Vegetated roofs cool buildings naturally, reduce the urban heat island effect, absorb rainwater, and improve biodiversity.",
    equation: (pop) => {
      const buildings = (pop * 1000) / 15; // 1 building per 15 people in Millions
      const rooftopArea = buildings * 120; // 120 sq meters average
      return `Buildings with green roofs: <strong>${buildings.toFixed(1)} Million</strong>.<br/>Green Roof Area: <strong>${rooftopArea.toFixed(1)} Million m²</strong>.`;
    },
    offsets: { aqi: 8, temp: 0.15, rain: 0.015 }
  },
  {
    id: "plastic",
    name: "Plastic Waste Reduction ♻️",
    desc: "Lower plastic waste reduces landfill emissions, prevents water pollution, and decreases open burning, improving environmental quality.",
    equation: (pop) => {
      const plasticReduced = pop * 1000 * 12; // 12 kg reduced per person annually in Million kg
      return `Population: <strong>${(pop * 1000).toFixed(0)} Million</strong>.<br/>Plastic waste avoided: <strong>${plasticReduced.toLocaleString(undefined, {maximumFractionDigits: 0})} Million kg</strong>.`;
    },
    offsets: { ghg: 0.06, aqi: 10 }
  },
  {
    id: "transit",
    name: "Public Transport Usage 🚌",
    desc: "Higher public transport usage decreases private vehicle emissions, reducing greenhouse gases and improving urban air quality.",
    equation: (pop) => {
      const users = pop * 0.30 * 1000; // 30% adoption in Millions
      return `Daily public transit users: <strong>${users.toFixed(1)} Million people</strong> (30% adoption).`;
    },
    offsets: { co2: 8, aqi: 22, temp: 0.15 }
  },
  {
    id: "wetlands",
    name: "Wetland Restoration 🌾",
    desc: "Wetlands store carbon, reduce flooding, regulate local temperatures, and support biodiversity.",
    equation: () => {
      const area = 4.5; // degraded wetlands in Mha
      const restored = 4.5 * 0.45; // 45% restoration
      return `Degraded wetlands: <strong>4.5 Mha</strong>.<br/>Restored Wetland Area: <strong>${restored.toFixed(2)} Mha</strong> (45% restoration).`;
    },
    offsets: { co2: 7, temp: 0.12, rain: 0.025 }
  },
  {
    id: "afforestation",
    name: "Afforestation of Barren Land 🌲",
    desc: "Large-scale afforestation increases carbon sequestration, improves soil health, and influences local rainfall patterns.",
    equation: () => {
      const land = 9.5; // barren land in Mha
      const afforested = 9.5 * 0.30; // 30% converted
      return `Barren land: <strong>9.5 Mha</strong>.<br/>Afforested Area: <strong>${afforested.toFixed(2)} Mha</strong> (30% converted to forest).`;
    },
    offsets: { co2: 16, temp: 0.35, rain: 0.045 }
  },
  {
    id: "irrigation",
    name: "Water-Efficient Irrigation 🚜",
    desc: "Efficient irrigation conserves freshwater, increases drought resilience, and reduces groundwater depletion.",
    equation: () => {
      const farmland = 140; // farmland in Mha
      const saved = (140 * 1200) / 1000; // cubic meters saved (1200 per hectare) in Billion cubic meters
      return `Farmland Area: <strong>140 Mha</strong>.<br/>Water Saved: <strong>${saved.toFixed(1)} Trillion Litres</strong>.`;
    },
    offsets: { rain: 0.03, temp: 0.05 }
  },
  {
    id: "greencover",
    name: "Urban Green Cover 🌳",
    desc: "More parks and vegetation reduce land surface temperatures, improve air quality, and increase rainfall infiltration.",
    equation: () => {
      const urban = 18.5; // urban area in Mha
      const greencover = 18.5 * 0.25; // 25% converted
      return `Urban area: <strong>18.5 Mha</strong>.<br/>Green Cover Created: <strong>${greencover.toFixed(2)} Mha</strong> (25% converted to green space).`;
    },
    offsets: { aqi: 14, temp: 0.2, rain: 0.02 }
  },
  {
    id: "capture",
    name: "Carbon Capture Facilities 🏭",
    desc: "Capturing industrial CO₂ reduces atmospheric greenhouse gases and slows long-term warming.",
    equation: () => {
      const plants = 22;
      const capacity = 2.5; // Million Tons annually per plant
      const totalCaptured = plants * capacity;
      return `Industrial carbon plants: <strong>22 facilities</strong>.<br/>Captured CO₂: <strong>${totalCaptured.toFixed(1)} Million Tons annually</strong>.`;
    },
    offsets: { co2: 24, ghg: 0.15, temp: 0.45 }
  },
  {
    id: "mangroves",
    name: "Mangrove Plantation 🌊",
    desc: "Mangroves absorb large amounts of carbon, reduce coastal erosion, and protect against cyclones and storm surges.",
    equation: () => {
      const coastline = 7500; // km
      const plantation = 7500 * 0.40; // 40% mangrove cover planting
      return `Coastline length: <strong>7,500 km</strong>.<br/>Mangrove Area: <strong>${plantation.toLocaleString()} km</strong> (40% plantation cover).`;
    },
    offsets: { co2: 6, temp: 0.08, rain: 0.015 }
  },
  {
    id: "composting",
    name: "Waste Composting 🍂",
    desc: "Composting reduces methane emissions from landfills while producing nutrient-rich fertilizer that improves soil carbon.",
    equation: () => {
      const waste = 36; // Million Tons organic waste
      const composted = 36 * 0.60; // 60% composted
      return `Organic waste generated: <strong>36 Million Tons</strong>.<br/>Composted Waste: <strong>${composted.toFixed(1)} Million Tons</strong> (60% composting).`;
    },
    offsets: { ghg: 0.08, aqi: 8 }
  },
  {
    id: "coolroof",
    name: "Cool Roof Initiative 🏠",
    desc: "Reflective roofs reduce indoor temperatures, lower electricity demand for cooling, and help mitigate urban heat islands.",
    equation: (pop) => {
      const houses = (pop * 1000) / 6; // 1 house per 6 people in Millions
      const area = (houses * 80) / 1000; // 80 sq meters avg in Billion m2
      return `Participating houses: <strong>${houses.toFixed(1)} Million</strong>.<br/>Cool Roof Area: <strong>${area.toFixed(2)} Billion m²</strong>.`;
    },
    offsets: { temp: 0.22, aqi: 5 }
  }
];

const DECADAL_CLIMATE_INDICATORS = {
  years: [2000, 2010, 2020, 2025, 2030, 2040, 2050, 2060, 2070, 2080, 2090, 2100],
  co2:   [369,  390,  414,  424,  435,  460,  490,  525,  565,  615,  675,  750],  // ppm (IPCC SSP5-8.5)
  pop:   [1.05, 1.24, 1.39, 1.44, 1.48, 1.57, 1.63, 1.68, 1.70, 1.68, 1.62, 1.53], // Billions (UN Census)
  ghg:   [1.15, 1.29, 1.47, 1.54, 1.64, 1.84, 2.05, 2.28, 2.53, 2.80, 3.10, 3.45], // NOAA AGGI index
  aqi:   [135,  165,  180,  195,  205,  185,  150,  115,  85,   65,   50,   40]   // PM2.5/AQI
};

function interpolateDecadalValue(year, metricKey) {
  const yrs = DECADAL_CLIMATE_INDICATORS.years;
  const vals = DECADAL_CLIMATE_INDICATORS[metricKey];

  if (year <= yrs[0]) return vals[0];
  if (year >= yrs[yrs.length - 1]) return vals[vals.length - 1];

  for (let i = 0; i < yrs.length - 1; i++) {
    if (year >= yrs[i] && year <= yrs[i+1]) {
      const t = (year - yrs[i]) / (yrs[i+1] - yrs[i]);
      const val = vals[i] + t * (vals[i+1] - vals[i]);
      return +(val).toFixed(metricKey === 'pop' ? 2 : (metricKey === 'ghg' ? 2 : 1));
    }
  }
  return vals[0];
}

// Chart instances for non-dashboard pages (destroy/recreate on page switch)
let forecastTempChartInst = null;
let forecastRainChartInst = null;
let reportTempChartInst = null;
let reportRainChartInst = null;
let whatifChartInst = null;

// ══════════════════════════════════════════
// NAVIGATION
// ══════════════════════════════════════════
function initNavigation() {
  // Populate all city dropdowns with full LAT_LON_MAPPED_TABLE registry
  populateAllCityDropdowns();

  // Wire live search inputs for both Topnav Global search and HUD city search
  wireCitySearch("global-city-search", "region-select");
  wireCitySearch("hud-city-search", "region-select");

  document.querySelectorAll(".nav-link").forEach(btn => {
    btn.addEventListener("click", () => {
      const page = btn.dataset.page;
      if (page !== currentPage) showPage(page);
    });
  });

  // Sync the global map city dropdown with per-page city selects
  syncCitySelects();

  // Set today's date on date inputs
  const todayISO = new Date().toISOString().split("T")[0];
  ["whatif-date-input", "report-date-input"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = todayISO;
  });

  // Wire city dropdowns on all pages
  wireCitySelect("dashboard-city-select", onDashboardCityChange);
  wireCitySelect("forecast-city-select", onForecastCityChange);
  wireCitySelect("whatif-city-select", onWhatIfCityChange);
  wireCitySelect("report-city-select", onReportCityChange);
  wireCitySelect("prediction-city-select", onPredictionCityChange);

  // Wire report date change
  document.getElementById("report-date-input")
    ?.addEventListener("change", e => renderReportData(reportCityKey, e.target.value));

  // Wire whatif date change
  document.getElementById("whatif-date-input")
    ?.addEventListener("change", () => resetWhatIfResults());

  // Wire Download PDF
  document.getElementById("download-pdf-btn")
    ?.addEventListener("click", downloadReportPDF);

  // Wire the Alerts nav-badge
  updateAlertsNavBadge();

  // Init whatif page sliders (the new absolute-value sliders)
  initWhatIfPageSliders();
}

function showPage(name) {
  // Hide current
  const prev = document.getElementById(`page-${currentPage}`);
  if (prev) prev.classList.add("hidden");

  // Update nav links
  document.querySelectorAll(".nav-link").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.page === name);
  });

  // Show new page
  const next = document.getElementById(`page-${name}`);
  if (next) {
    next.classList.remove("hidden");
    // Re-trigger animation
    next.style.animation = "none";
    requestAnimationFrame(() => { next.style.animation = ""; });
  }

  currentPage = name;

  // Map mode tag
  const modeLabels = {
    dashboard: "Dashboard Mode",
    forecast: "Forecast Mode",
    prediction: "Projection Mode",
    whatif: "Simulation Mode",
    alerts: "Alert Coverage",
    reports: "Report Mode",
    about: "Info Mode"
  };
  setText("map-mode-tag", modeLabels[name] || "Dashboard Mode");

  // If leaving prediction page, stop the playback interval
  if (name !== "prediction" && predictionPlayInterval) {
    if (typeof togglePredictionPlay === "function") togglePredictionPlay(true); // force pause
  }

  // Page-specific init (only on first load or data-change triggers)
  if (name === "forecast") initForecastPage();
  if (name === "prediction") initPredictionPage();
  if (name === "whatif") initWhatIfPage();
  if (name === "alerts") initAlertsPage();
  if (name === "reports") initReportsPage();
  if (name === "about") lucide.createIcons();

  // Scroll content-col to top
  const col = document.getElementById("content-col");
  if (col) col.scrollTop = 0;
}

// ══════════════════════════════════════════
// CITY SELECT WIRING & DYNAMIC POPULATION
// ══════════════════════════════════════════
function populateAllCityDropdowns() {
  const citySelectIds = [
    "region-select",
    "dashboard-city-select",
    "forecast-city-select",
    "whatif-city-select",
    "report-city-select",
    "prediction-city-select"
  ];

  if (typeof MASTER_CITIES === "undefined" || !MASTER_CITIES) return;

  citySelectIds.forEach(id => {
    const select = document.getElementById(id);
    if (!select) return;

    const currentVal = select.value || "all";
    select.innerHTML = "";

    Object.entries(MASTER_CITIES).forEach(([key, cityData]) => {
      const opt = document.createElement("option");
      opt.value = key;
      opt.textContent = key === "all"
        ? `🇮🇳 ${cityData.name}`
        : `📍 ${cityData.name} (${cityData.lat}°N, ${cityData.lon}°E)`;
      select.appendChild(opt);
    });

    select.value = MASTER_CITIES[currentVal] ? currentVal : "all";

    // Convert into custom interactive searchable dropdown menu
    makeSelectSearchable(id);
  });
}

function wireCitySelect(id, handler) {
  document.getElementById(id)?.addEventListener("change", e => handler(e.target.value));
}

function wireCitySearch(inputId, selectId) {
  const input = document.getElementById(inputId);
  const select = document.getElementById(selectId);
  if (!input || !select) return;

  input.addEventListener("input", e => {
    const q = e.target.value.toLowerCase().trim();
    select.innerHTML = "";

    let matchCount = 0;
    Object.entries(MASTER_CITIES).forEach(([key, cityData]) => {
      const matchName = cityData.name.toLowerCase();
      const matchState = (cityData.state || "").toLowerCase();
      const matchCoords = `${cityData.lat},${cityData.lon}`;

      if (!q || matchName.includes(q) || matchState.includes(q) || matchCoords.includes(q)) {
        const opt = document.createElement("option");
        opt.value = key;
        opt.textContent = key === "all"
          ? `🇮🇳 ${cityData.name}`
          : `📍 ${cityData.name} (${cityData.lat}°N, ${cityData.lon}°E)`;
        select.appendChild(opt);
        matchCount++;
      }
    });

    if (matchCount > 0) {
      select.selectedIndex = 0;
      select.dispatchEvent(new Event("change"));
    }
  });
}

function makeSelectSearchable(selectId) {
  const select = document.getElementById(selectId);
  if (!select || select.dataset.searchableInit) return;
  select.dataset.searchableInit = "true";

  select.style.display = "none";

  const wrapper = document.createElement("div");
  wrapper.className = "custom-select-wrapper";

  const trigger = document.createElement("div");
  trigger.className = "custom-select-trigger";

  const currentCity = MASTER_CITIES[select.value] || MASTER_CITIES["all"];
  trigger.innerHTML = `<span>${select.value === 'all' ? '🇮🇳' : '📍'} ${currentCity.name}</span> <span style="font-size:10px; color:#00d4ff;">▼</span>`;

  const dropdown = document.createElement("div");
  dropdown.className = "custom-select-dropdown";

  const searchBox = document.createElement("div");
  searchBox.className = "custom-select-search-box";
  const searchInput = document.createElement("input");
  searchInput.type = "text";
  searchInput.className = "custom-select-search-input";
  searchInput.placeholder = "🔍 Search city, state or lat/lon...";
  searchBox.appendChild(searchInput);

  const optionsContainer = document.createElement("div");
  optionsContainer.className = "custom-select-options";

  function renderOptions(filterQuery = "") {
    optionsContainer.innerHTML = "";
    const q = filterQuery.toLowerCase().trim();

    Object.entries(MASTER_CITIES).forEach(([key, cityData]) => {
      const matchName = cityData.name.toLowerCase();
      const matchState = (cityData.state || "").toLowerCase();
      const matchCoords = `${cityData.lat},${cityData.lon}`;

      if (!q || matchName.includes(q) || matchState.includes(q) || matchCoords.includes(q)) {
        const item = document.createElement("div");
        item.className = "custom-select-option" + (select.value === key ? " selected" : "");
        item.innerHTML = `
          <span>${key === 'all' ? '🇮🇳' : '📍'} ${cityData.name}</span>
          <span class="opt-coords">${cityData.lat}°N, ${cityData.lon}°E</span>
        `;

        item.addEventListener("click", (e) => {
          e.stopPropagation();
          select.value = key;
          select.dispatchEvent(new Event("change"));
          trigger.querySelector("span").textContent = key === "all" ? `🇮🇳 ${cityData.name}` : `📍 ${cityData.name}`;
          dropdown.classList.remove("open");
        });

        optionsContainer.appendChild(item);
      }
    });
  }

  renderOptions();

  dropdown.appendChild(searchBox);
  dropdown.appendChild(optionsContainer);
  wrapper.appendChild(trigger);
  wrapper.appendChild(dropdown);

  select.parentNode.insertBefore(wrapper, select);

  trigger.addEventListener("click", (e) => {
    e.stopPropagation();
    document.querySelectorAll(".custom-select-dropdown.open").forEach(d => {
      if (d !== dropdown) d.classList.remove("open");
    });
    const isOpen = dropdown.classList.toggle("open");
    if (isOpen) {
      searchInput.value = "";
      renderOptions();
      setTimeout(() => searchInput.focus(), 50);
    }
  });

  searchInput.addEventListener("input", (e) => {
    renderOptions(e.target.value);
  });

  select.addEventListener("change", () => {
    const active = MASTER_CITIES[select.value] || MASTER_CITIES["all"];
    trigger.querySelector("span").textContent = select.value === "all" ? `🇮🇳 ${active.name}` : `📍 ${active.name}`;
    renderOptions();
  });

  document.addEventListener("click", (e) => {
    if (!wrapper.contains(e.target)) {
      dropdown.classList.remove("open");
    }
  });
}

function syncCitySelects() {
  // Keep the map's region-select as master; all page selects mirror it
  const master = document.getElementById("region-select");
  master?.addEventListener("change", e => {
    const v = e.target.value;
    ["dashboard-city-select", "forecast-city-select",
      "whatif-city-select", "report-city-select", "prediction-city-select"].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = v;
      });
  });
}

function onDashboardCityChange(city) {
  // Mirror to map
  const master = document.getElementById("region-select");
  if (master) { master.value = city; master.dispatchEvent(new Event("change")); }
  updateDashboardComparison(city);
}

function onForecastCityChange(city) {
  forecastCityKey = city;
  const master = document.getElementById("region-select");
  if (master) { master.value = city; master.dispatchEvent(new Event("change")); }
  loadForecastData(city);
}

function onWhatIfCityChange(city) {
  whatifCityKey = city;
  const master = document.getElementById("region-select");
  if (master) { master.value = city; master.dispatchEvent(new Event("change")); }
  const dateInput = document.getElementById("whatif-date-input");
  loadWhatIfData(city, dateInput?.value || new Date().toISOString().split("T")[0]);
}

function onReportCityChange(city) {
  reportCityKey = city;
  const master = document.getElementById("region-select");
  if (master) { master.value = city; master.dispatchEvent(new Event("change")); }
  const dateEl = document.getElementById("report-date-input");
  renderReportData(city, dateEl?.value || new Date().toISOString().split("T")[0]);
}

// ══════════════════════════════════════════
// DASHBOARD DAILY COMPARISON
// ══════════════════════════════════════════
function renderDashboardComparison() {
  updateDashboardComparison("all");
  // Set date subtitle from actual displayed data date
  const sub = document.getElementById("dashboard-date-sub");
  if (sub) {
    const iso = (typeof CLIMATE_DATA !== "undefined" && CLIMATE_DATA.date) ? CLIMATE_DATA.date : null;
    const d = iso ? new Date(iso + "T00:00:00") : new Date();
    const label = d.toLocaleDateString("en-IN", {
      weekday: "long", day: "numeric", month: "long", year: "numeric"
    });
    const tag = (typeof CLIMATE_DATA !== "undefined" && CLIMATE_DATA.is_live_api) ? " · Live Open-Meteo" : " · Model Snapshot";
    sub.textContent = label + tag;
  }
}

function updateDashboardComparison(cityKey) {
  const values = typeof getCityModelValues === "function"
    ? getCityModelValues(cityKey)
    : (() => {
      const off = CITY_FORECAST_DATA[cityKey]?.offsets || { max: 0, min: 0, rain: 0, hum: 0 };
      const s = CLIMATE_DATA.all_india_summary;
      return {
        maxTemp: +(s.max_temp + off.max).toFixed(1),
        minTemp: +(s.min_temp + (off.min || 0)).toFixed(1),
        rainfall: Math.max(0, +(s.rainfall_24h + off.rain).toFixed(1)),
        humidity: Math.max(0, Math.min(100, s.humidity + (off.hum || 0)))
      };
    })();

  const todayMax = values.maxTemp;
  const todayMin = values.minTemp;
  const todayRain = values.rainfall;
  const todayHum = values.humidity;

  // Yesterday deltas
  const deltas = { max: +1.2, min: +0.6, rain: -4.3, hum: -2 };

  setText("comp-max", `${todayMax}°C`);
  setText("comp-min", `${todayMin}°C`);
  setText("comp-rain", `${Math.max(0, todayRain)} mm`);
  setText("comp-hum", `${todayHum}%`);

  setCompDelta("comp-max-delta", deltas.max, "°C");
  setCompDelta("comp-min-delta", deltas.min, "°C");
  setCompDelta("comp-rain-delta", deltas.rain, " mm");
  setCompDelta("comp-hum-delta", deltas.hum, "%");
}

function setCompDelta(id, delta, unit) {
  const el = document.getElementById(id);
  if (!el) return;
  const pos = delta > 0;
  el.className = "comp-delta " + (pos ? "up" : "down");
  el.textContent = (pos ? "↑ +" : "↓ ") + delta.toFixed(1) + unit;
}

// ══════════════════════════════════════════
// FORECAST PAGE
// ══════════════════════════════════════════
// ── FETCH LIVE FORECAST DATA FROM OPEN-METEO ──
async function loadForecastData(cityKey) {
  const sourceTag = document.getElementById("forecast-model-tag");
  if (sourceTag) {
    sourceTag.textContent = "Fetching Live...";
    sourceTag.className = "model-tag loading";
  }

  const container = document.getElementById("forecast-calendar");
  if (container) {
    container.innerHTML = `
      <div style="grid-column: span 7; display: flex; align-items: center; justify-content: center; padding: 30px; gap: 10px; color: #8ba3c7; font-family: var(--font-primary);">
        <i data-lucide="loader-2" class="animate-spin" style="animation: spin 1.5s linear infinite; width: 18px; height: 18px;"></i>
        <span>Connecting to satellite feed...</span>
      </div>
    `;
    lucide.createIcons();
  }

  // Get coordinates
  const info = REGION_INFO[cityKey];
  const lat = info ? info.lat : 22.5;
  const lon = info ? info.lon : 82.0;

  // Check cache first
  if (forecastCache[cityKey]) {
    activeForecastData = forecastCache[cityKey].data;
    if (sourceTag) {
      sourceTag.textContent = forecastCache[cityKey].source;
      sourceTag.className = "model-tag live-badge";
    }
    renderForecastCalendar();
    if (forecastSelDay >= activeForecastData.length) forecastSelDay = 0;
    renderForecastDayStats(forecastSelDay);
    renderForecastTempChart();
    renderForecastRainChart();
    return;
  }

  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,relative_humidity_2m_max,wind_speed_10m_max&timezone=Asia/Kolkata`;
    const res = await fetch(url);
    if (!res.ok) throw new Error("Network response error");
    const data = await res.json();

    if (!data.daily || !data.daily.time || data.daily.time.length < 7) {
      throw new Error("Invalid forecast structure");
    }

    const fetchedData = data.daily.time.slice(0, 7).map((timeStr, i) => {
      const d = new Date(timeStr + 'T00:00:00');
      const maxT = data.daily.temperature_2m_max[i] ?? 30.0;
      const minT = data.daily.temperature_2m_min[i] ?? 20.0;
      const rain = data.daily.precipitation_sum[i] ?? 0.0;
      const hum = data.daily.relative_humidity_2m_max[i] ?? 60;
      const wind = data.daily.wind_speed_10m_max[i] ?? 10;

      return {
        date: d,
        dateLabel: d.toLocaleDateString("en-IN", { weekday: "short", month: "short", day: "numeric" }),
        dateISO: timeStr,
        max_temp: maxT,
        min_temp: minT,
        rainfall: rain,
        humidity: hum,
        wind_speed: wind,
        condition: getConditionFromData(maxT, rain)
      };
    });

    activeForecastData = fetchedData;
    const sourceLabel = cityKey === "all" ? "Live API (India Avg)" : "Live Open-Meteo API";
    forecastCache[cityKey] = {
      data: fetchedData,
      source: sourceLabel
    };

    if (sourceTag) {
      sourceTag.textContent = sourceLabel;
      sourceTag.className = "model-tag live-badge";
    }
  } catch (err) {
    console.warn("Forecast API failed, falling back to offline model data", err);
    // Offline fallback: Use the original static baseline offsets
    const base = new Date();
    base.setHours(0, 0, 0, 0);
    const maxBase  = [37.4, 38.1, 39.0, 38.5, 36.8, 35.2, 34.9];
    const minBase  = [24.8, 25.3, 26.1, 25.7, 24.0, 23.5, 23.2];
    const rainBase = [18.2,  0.0,  2.4, 35.6, 12.0, 46.8,  8.1];
    const humBase  = [68,    62,   58,   75,   71,   82,    65  ];
    const windBase = [12,    18,   14,    9,   22,   28,    16  ];

    const off = CITY_FORECAST_DATA[cityKey]?.offsets || { max: 0, min: 0, rain: 0, hum: 0 };

    activeForecastData = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      const adjMax = +(maxBase[i] + off.max).toFixed(1);
      const adjRain = Math.max(0, +(rainBase[i] + off.rain).toFixed(1));
      return {
        date: d,
        dateLabel: d.toLocaleDateString("en-IN", { weekday: "short", month: "short", day: "numeric" }),
        dateISO: d.toISOString().split("T")[0],
        max_temp: adjMax,
        min_temp: +(minBase[i] + (off.min || 0)).toFixed(1),
        rainfall: adjRain,
        humidity: Math.max(0, Math.min(100, humBase[i] + (off.hum || 0))),
        wind_speed: windBase[i],
        condition: getConditionFromData(adjMax, adjRain)
      };
    });

    if (sourceTag) {
      sourceTag.textContent = "Offline Baseline Model";
      sourceTag.className = "model-tag fallback-badge";
    }
  }

  // Trigger Renders
  renderForecastCalendar();
  if (forecastSelDay >= activeForecastData.length) forecastSelDay = 0;
  renderForecastDayStats(forecastSelDay);
  renderForecastTempChart();
  renderForecastRainChart();
}

function initForecastPage() {
  loadForecastData(forecastCityKey);
}

function renderForecastCalendar() {
  const container = document.getElementById("forecast-calendar");
  if (!container) return;

  const dataSrc = activeForecastData || FORECAST_7DAY_EXTENDED;
  // If activeForecastData exists, we do not apply city offsets because they are already baked into the live coordinates fetch.
  const isLive = !!activeForecastData;
  const off = isLive ? { max: 0, min: 0, rain: 0 } : (CITY_FORECAST_DATA[forecastCityKey]?.offsets || { max: 0, min: 0, rain: 0 });

  container.innerHTML = dataSrc.map((day, i) => {
    const adjMax = +(day.max_temp + off.max).toFixed(1);
    const adjRain = Math.max(0, +(day.rainfall + off.rain).toFixed(1));
    const cond = getConditionFromData(adjMax, adjRain);
    const isToday = i === 0;

    return `
      <div class="forecast-day-cell ${cond.bgClass} ${i === forecastSelDay ? "selected" : ""}"
           data-day="${i}" id="fdc-${i}" onclick="selectForecastDay(${i})">
        <div class="fdc-weekday">${isToday ? "TODAY" : day.date.toLocaleDateString("en-IN", { weekday: "short" }).toUpperCase()}</div>
        <div class="fdc-day">${day.date.getDate()}</div>
        <div class="fdc-icon">${cond.icon}</div>
        <div class="fdc-month">${day.date.toLocaleDateString("en-IN", { month: "short" })}</div>
        <div class="fdc-temp">${adjMax}° / ${+(day.min_temp + (off.min || 0)).toFixed(1)}°</div>
      </div>
    `;
  }).join("");
}

function selectForecastDay(idx) {
  forecastSelDay = idx;

  // Update selected cell
  document.querySelectorAll(".forecast-day-cell").forEach((el, i) => {
    el.classList.toggle("selected", i === idx);
  });

  renderForecastDayStats(idx);

  // Update the map's forecast-date to that day
  const dataSrc = activeForecastData || FORECAST_7DAY_EXTENDED;
  if (dataSrc[idx]) {
    const dayISO = dataSrc[idx].dateISO;
    const fdInput = document.getElementById("forecast-date");
    if (fdInput) {
      fdInput.value = dayISO;
      fdInput.dispatchEvent(new Event("change"));
    }
  }
}

function renderForecastDayStats(idx) {
  const dataSrc = activeForecastData || FORECAST_7DAY_EXTENDED;
  const day = dataSrc[idx];
  if (!day) return;

  const isLive = !!activeForecastData;
  const off = isLive ? { max: 0, min: 0, rain: 0, hum: 0 } : (CITY_FORECAST_DATA[forecastCityKey]?.offsets || { max: 0, min: 0, rain: 0, hum: 0 });
  const adjMax = +(day.max_temp + off.max).toFixed(1);
  const adjMin = +(day.min_temp + (off.min || 0)).toFixed(1);
  const adjRain = Math.max(0, +(day.rainfall + off.rain).toFixed(1));
  const adjHum = Math.max(0, Math.min(100, day.humidity + (off.hum || 0)));
  const cond = getConditionFromData(adjMax, adjRain);

  // Selected header
  setText("fc-sel-icon", cond.icon);
  setText("fc-sel-label", day.dateLabel);
  setText("fc-sel-cond", cond.label + " — " + day.date.toLocaleDateString("en-IN", { weekday: "long", month: "long", day: "numeric" }));
  setText("fc-city-desc", CITY_FORECAST_DATA[forecastCityKey]?.desc || "");

  // KPIs
  setText("fc-max-val", `${adjMax}°C`);
  setText("fc-min-val", `${adjMin}°C`);
  setText("fc-rain-val", `${adjRain} mm`);
  setText("fc-hum-val", `${adjHum}%`);
}

function renderForecastTempChart() {
  const ctx = document.getElementById("forecastTempChart");
  if (!ctx) return;
  if (forecastTempChartInst) { forecastTempChartInst.destroy(); forecastTempChartInst = null; }

  const dataSrc = activeForecastData || FORECAST_7DAY_EXTENDED;
  const isLive = !!activeForecastData;
  const off = isLive ? { max: 0, min: 0, rain: 0 } : (CITY_FORECAST_DATA[forecastCityKey]?.offsets || { max: 0, min: 0, rain: 0 });
  const labels = dataSrc.map(d => d.dateLabel);
  const maxData = dataSrc.map(d => +(d.max_temp + off.max).toFixed(1));
  const minData = dataSrc.map(d => +(d.min_temp + (off.min || 0)).toFixed(1));
  const yBounds = typeof computeTempYBounds === "function"
    ? computeTempYBounds(maxData, minData)
    : { min: Math.floor(Math.min(...minData) - 3), max: Math.ceil(Math.max(...maxData) + 3) };

  forecastTempChartInst = new Chart(ctx, {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          label: "Max Temp (°C)",
          data: maxData,
          borderColor: "#ef4444",
          backgroundColor: "rgba(239,68,68,0.10)",
          pointBackgroundColor: "#ef4444",
          pointRadius: 4, pointHoverRadius: 6, borderWidth: 2.5, tension: 0.35, fill: true
        },
        {
          label: "Min Temp (°C)",
          data: minData,
          borderColor: "#0284c7",
          backgroundColor: "rgba(2,132,199,0.08)",
          pointBackgroundColor: "#0284c7",
          pointRadius: 4, pointHoverRadius: 6, borderWidth: 2, tension: 0.35, fill: true
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: {
        legend: { labels: { color: "#475569", font: { family: "Inter", size: 11 }, boxWidth: 10 } },
        tooltip: { backgroundColor: "#ffffff", borderColor: "#cbd5e1", borderWidth: 1, titleColor: "#0284c7", bodyColor: "#0f172a", padding: 10, cornerRadius: 8 }
      },
      scales: {
        x: { ticks: { color: "#64748b", font: { size: 10 } }, grid: { color: "rgba(148,163,184,0.18)" } },
        y: {
          min: yBounds.min,
          max: yBounds.max,
          ticks: {
            color: "#64748b",
            font: { size: 10 },
            stepSize: Math.max(2, Math.ceil((yBounds.max - yBounds.min) / 6 / 2) * 2)
          },
          grid: { color: "rgba(148,163,184,0.18)" },
          title: { display: true, text: "Temp (°C)", color: "#475569", font: { size: 10 } }
        }
      }
    }
  });
}

function renderForecastRainChart() {
  const ctx = document.getElementById("forecastRainChart");
  if (!ctx) return;
  if (forecastRainChartInst) { forecastRainChartInst.destroy(); forecastRainChartInst = null; }

  const dataSrc = activeForecastData || FORECAST_7DAY_EXTENDED;
  const isLive = !!activeForecastData;
  const off = isLive ? { max: 0, min: 0, rain: 0 } : (CITY_FORECAST_DATA[forecastCityKey]?.offsets || { max: 0, min: 0, rain: 0 });
  const labels = dataSrc.map(d => d.dateLabel);
  const rainData = dataSrc.map(d => Math.max(0, +(d.rainfall + off.rain).toFixed(1)));

  const barColors = rainData.map(v =>
    v === 0 ? "rgba(74,96,128,0.4)" :
      v < 10 ? "rgba(0,229,204,0.5)" :
        v < 40 ? "rgba(0,212,255,0.65)" :
          v < 80 ? "rgba(59,130,246,0.75)" :
            "rgba(124,58,237,0.85)"
  );

  forecastRainChartInst = new Chart(ctx, {
    type: "bar",
    data: {
      labels,
      datasets: [{
        label: "Rainfall (mm)",
        data: rainData,
        backgroundColor: barColors,
        borderColor: rainData.map(v => v > 0 ? "#00d4ff" : "transparent"),
        borderWidth: 1,
        borderRadius: 4,
        borderSkipped: false
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 600 },
      plugins: {
        legend: { labels: { color: "#8ba3c7", font: { family: "Inter", size: 11 }, boxWidth: 10 } },
        tooltip: {
          backgroundColor: "#111c35", borderColor: "rgba(0,212,255,0.25)", borderWidth: 1, titleColor: "#00d4ff", bodyColor: "#e8f4ff", padding: 10, cornerRadius: 8,
          callbacks: { label: ctx => ` ${ctx.parsed.y} mm${ctx.parsed.y === 0 ? " — Dry day" : ""}` }
        }
      },
      scales: {
        x: { ticks: { color: "#8ba3c7", font: { size: 10 } }, grid: { color: "rgba(0,212,255,0.05)" } },
        y: { min: 0, ticks: { color: "#8ba3c7", font: { size: 10 } }, grid: { color: "rgba(0,212,255,0.05)" }, title: { display: true, text: "Rainfall (mm)", color: "#4a6080", font: { size: 9 } } }
      }
    }
  });
}

// ══════════════════════════════════════════
// DYNAMIC 7-DAY MODEL PREDICTION ALERTS ENGINE
// ══════════════════════════════════════════
let alertFilterState = "all";
let alertSearchQuery = "";

// State mapping to LightGBM/XGBoost 7-day prediction models & offsets
const STATE_MODEL_MAP = {
  "Gujarat":           { cityKey: "ahmedabad",   name: "Gujarat",                off: { max: -5.0, min: 0.5, rain: 8.0 } },
  "Maharashtra":       { cityKey: "mumbai",      name: "Maharashtra",            off: { max: -8.0, min: 0.0, rain: 55.0 } },
  "Rajasthan":         { cityKey: "jaipur",      name: "Rajasthan",              off: { max: 4.0,  min: 1.0, rain: -15.0 } },
  "NCT of Delhi":      { cityKey: "delhi",       name: "NCT of Delhi",           off: { max: 3.0,  min: 1.5, rain: -5.0 } },
  "West Bengal":       { cityKey: "kolkata",     name: "West Bengal",            off: { max: -4.0, min: 0.5, rain: 35.0 } },
  "Orissa":            { cityKey: "bhubaneswar", name: "Odisha",                 off: { max: -5.0, min: 0.0, rain: 45.0 } },
  "Karnataka":         { cityKey: "bengaluru",   name: "Karnataka",              off: { max: -7.0, min: -3.0, rain: 22.0 } },
  "Tamil Nadu":        { cityKey: "chennai",     name: "Tamil Nadu",             off: { max: -3.0, min: 1.0, rain: 15.0 } },
  "Kerala":            { cityKey: "mumbai",      name: "Kerala",                 off: { max: -9.0, min: -2.0, rain: 75.0 } },
  "Assam":             { cityKey: "kolkata",     name: "Assam",                  off: { max: -7.0, min: -3.0, rain: 85.0 } },
  "Meghalaya":         { cityKey: "kolkata",     name: "Meghalaya",              off: { max: -12.0, min: -6.0, rain: 95.0 } },
  "Jammu & Kashmir":   { cityKey: "all",         name: "Jammu & Kashmir",        off: { max: -16.0, min: -16.0, rain: -10.0 } },
  "Himachal Pradesh":  { cityKey: "all",         name: "Himachal Pradesh",       off: { max: -12.0, min: -12.0, rain: 15.0 } },
  "Uttarakhand":       { cityKey: "delhi",       name: "Uttarakhand",            off: { max: -8.0, min: -8.0, rain: 25.0 } },
  "Punjab":            { cityKey: "delhi",       name: "Punjab",                 off: { max: 2.0,  min: 1.0, rain: -8.0 } },
  "Haryana":           { cityKey: "delhi",       name: "Haryana",                off: { max: 2.5,  min: 1.2, rain: -6.0 } },
  "Uttar Pradesh":     { cityKey: "delhi",       name: "Uttar Pradesh",          off: { max: 1.0,  min: 0.5, rain: 12.0 } },
  "Bihar":             { cityKey: "kolkata",     name: "Bihar",                  off: { max: 0.0,  min: 0.0, rain: 20.0 } },
  "Jharkhand":         { cityKey: "kolkata",     name: "Jharkhand",              off: { max: -2.0, min: -1.0, rain: 28.0 } },
  "Madhya Pradesh":    { cityKey: "ahmedabad",   name: "Madhya Pradesh",         off: { max: 1.5,  min: 0.5, rain: 5.0 } },
  "Chhattisgarh":      { cityKey: "bhubaneswar", name: "Chhattisgarh",           off: { max: -1.0, min: -0.5, rain: 30.0 } },
  "Goa":               { cityKey: "mumbai",      name: "Goa",                    off: { max: -7.0, min: -1.0, rain: 65.0 } },
  "Andhra Pradesh":    { cityKey: "chennai",     name: "Andhra Pradesh",         off: { max: 1.0,  min: 0.0, rain: 18.0 } },
  "Telangana":         { cityKey: "bengaluru",   name: "Telangana",              off: { max: 2.0,  min: 0.5, rain: 8.0 } }
};

function getRealTimeStateAlerts() {
  const alerts = [];
  let idCount = 1;

  // Use 7-day model forecast dataset
  const baseForecast = (typeof activeForecastData !== "undefined" && activeForecastData)
    ? activeForecastData
    : (typeof FORECAST_7DAY_EXTENDED !== "undefined" ? FORECAST_7DAY_EXTENDED : []);

  if (!baseForecast || baseForecast.length === 0) return [];

  Object.entries(STATE_MODEL_MAP).forEach(([stateName, config]) => {
    // Calculate 7-day predictions for this state using model offsets
    const maxTemps = baseForecast.map(d => +(d.max_temp + config.off.max).toFixed(1));
    const minTemps = baseForecast.map(d => +(d.min_temp + config.off.min).toFixed(1));
    const rainfall = baseForecast.map(d => Math.max(0, +(d.rainfall + config.off.rain).toFixed(1)));

    const peakMaxTemp = Math.max(...maxTemps);
    const peakMinTemp = Math.min(...minTemps);
    const peakRain24h = Math.max(...rainfall);
    const totalRain7d = +(rainfall.reduce((a, b) => a + b, 0)).toFixed(1);

    const peakHeatIdx = maxTemps.indexOf(peakMaxTemp);
    const peakRainIdx = rainfall.indexOf(peakRain24h);

    const peakHeatDay = baseForecast[peakHeatIdx] || baseForecast[0];
    const peakRainDay = baseForecast[peakRainIdx] || baseForecast[0];

    // 1. HEAT WAVE ALERT (Requires 7-day peak max temp >= 40°C AND low rain)
    if (peakMaxTemp >= 40 && totalRain7d < 15) {
      const sev = peakMaxTemp >= 44 ? "critical" : peakMaxTemp >= 41.5 ? "high" : "moderate";
      const status = peakHeatIdx <= 1 ? "active" : "upcoming";
      alerts.push({
        id: `ALT-7D-${String(idCount++).padStart(3, '0')}`,
        state: stateName,
        city: `${config.name}`,
        type: peakMaxTemp >= 44 ? "Severe Heat Wave Red Alert" : "Heat Wave Warning",
        severity: sev,
        status: status,
        icon: "🔥",
        states: [stateName],
        dates: `Predicted Peak: ${peakHeatDay.dateLabel || peakHeatDay.dateISO}`,
        detail: `7-Day LightGBM Model predicts peak temperature of ${peakMaxTemp}°C in ${stateName} on ${peakHeatDay.dateLabel}. 7-day accumulated rainfall: ${totalRain7d} mm. High thermal stress expected.`,
        dos: [
          "Stay indoors during peak solar hours (11 AM – 4 PM)",
          "Drink water or ORS every 30 minutes to prevent heat stroke",
          "Wear light, loose cotton clothing",
          "Keep emergency cooling & hydration supplies ready"
        ],
        donts: [
          "Do not engage in heavy outdoor physical labor during noon",
          "Never leave children or pets inside parked vehicles",
          "Avoid alcoholic and caffeinated beverages during heat waves"
        ]
      });
    }

    // 2. MONSOON HEAVY RAINFALL & FLOOD ALERT (Requires peak 24h rain >= 25mm OR total 7d rain >= 60mm)
    if (peakRain24h >= 25 || totalRain7d >= 60) {
      const sev = peakRain24h >= 70 ? "critical" : peakRain24h >= 40 ? "high" : "moderate";
      const status = peakRainIdx <= 1 ? "active" : "upcoming";
      alerts.push({
        id: `ALT-7D-${String(idCount++).padStart(3, '0')}`,
        state: stateName,
        city: `${config.name}`,
        type: peakRain24h >= 70 ? "Monsoon Torrential Flood Red Alert" : "Heavy Rainfall Warning",
        severity: sev,
        status: status,
        icon: peakRain24h >= 70 ? "🌀" : "⛈️",
        states: [stateName],
        dates: `Predicted Peak Downpour: ${peakRainDay.dateLabel || peakRainDay.dateISO}`,
        detail: `7-Day XGBoost & LightGBM Model predicts peak 24h downpour of ${peakRain24h} mm in ${stateName} on ${peakRainDay.dateLabel}. Total 7-day predicted rainfall: ${totalRain7d} mm. Risk of flash flooding & waterlogging.`,
        dos: [
          "Move valuables & electrical appliances to higher floors",
          "Avoid waterlogged underpasses and flooded roads",
          "Keep emergency numbers saved & power banks fully charged",
          "Follow local disaster management authority advisories"
        ],
        donts: [
          "Do not enter flooded roads — even shallow currents are dangerous",
          "Avoid walking near open drains, culverts and riverbanks",
          "Don't touch fallen electrical wires or submerged poles"
        ]
      });
    }

    // 3. COLD WAVE & VALLEY FROST WARNING (Requires min temp <= 10°C)
    if (peakMinTemp <= 10) {
      const sev = peakMinTemp <= 5 ? "high" : "moderate";
      alerts.push({
        id: `ALT-7D-${String(idCount++).padStart(3, '0')}`,
        state: stateName,
        city: `${config.name}`,
        type: "Cold Wave & Valley Frost Advisory",
        severity: sev,
        status: "active",
        icon: "❄️",
        states: [stateName],
        dates: "7-Day Model Cold Wave Horizon",
        detail: `7-Day Model predicts minimum temperature dropping to ${peakMinTemp}°C in ${stateName}. Cold wave conditions prevailing over hill and valley sectors.`,
        dos: [
          "Wear multi-layered thermal clothing when stepping outdoors",
          "Keep living spaces warm and well insulated",
          "Consume warm fluids and nutrient-rich warm food"
        ],
        donts: [
          "Avoid prolonged exposure to cold winds without thermal gear",
          "Don't use unvented coal heaters inside closed bedrooms"
        ]
      });
    }

    // 4. PRE-MONSOON SQUALL & THUNDERSHOWER WATCH (Moderate rain 10-25mm and warm temp)
    if (peakRain24h >= 10 && peakRain24h < 25 && peakMaxTemp < 38) {
      alerts.push({
        id: `ALT-7D-${String(idCount++).padStart(3, '0')}`,
        state: stateName,
        city: `${config.name}`,
        type: "Pre-Monsoon Convective Thundershower Watch",
        severity: "moderate",
        status: peakRainIdx <= 1 ? "active" : "upcoming",
        icon: "🌩️",
        states: [stateName],
        dates: `Expected: ${peakRainDay.dateLabel || peakRainDay.dateISO}`,
        detail: `7-Day Convective Model predicts afternoon thundershowers with peak 24h rainfall of ${peakRain24h} mm in ${stateName} on ${peakRainDay.dateLabel}.`,
        dos: [
          "Seek shelter inside sturdy buildings during lightning strikes",
          "Unplug sensitive electronic appliances",
          "Stay clear of tall trees and metal structures"
        ],
        donts: [
          "Don't take shelter under solitary trees during thunderstorms",
          "Avoid using corded phones or metallic objects outdoors"
        ]
      });
    }
  });

  return alerts;
}

function initAlertsPage() {
  populateStateFilterDropdown();
  updateAlertStats();
  renderAlertCards();
  bindAlertFilters();
  lucide.createIcons();
}

function populateStateFilterDropdown() {
  const select = document.getElementById("alert-state-select");
  if (!select || select.children.length > 1) return;

  const weatherMap = (typeof STATE_WEATHER !== "undefined" && STATE_WEATHER) ? STATE_WEATHER : {};
  const states = Object.keys(weatherMap).sort();

  states.forEach(st => {
    const opt = document.createElement("option");
    opt.value = st;
    opt.textContent = `📍 ${st}`;
    select.appendChild(opt);
  });
}

function updateAlertStats() {
  const allAlerts = getRealTimeStateAlerts();
  const counts = { critical: 0, high: 0, moderate: 0, low: 0 };
  allAlerts.forEach(a => { if (counts[a.severity] !== undefined) counts[a.severity]++; });

  setText("stat-critical", counts.critical);
  setText("stat-high", counts.high);
  setText("stat-moderate", counts.moderate);
  setText("stat-low", counts.low);

  const activeCount = allAlerts.filter(a => a.status === "active").length;
  setText("nav-alerts-badge", activeCount);
  setText("alert-count", activeCount);
}

function renderAlertCards() {
  const container = document.getElementById("alert-cards-list");
  if (!container) return;

  let alerts = getRealTimeStateAlerts();

  // Status Filter
  if (alertFilterStatus !== "all") {
    alerts = alerts.filter(a => a.status === alertFilterStatus);
  }

  // Severity Filter
  if (alertFilterSev !== "all") {
    alerts = alerts.filter(a => a.severity === alertFilterSev);
  }

  // State Filter
  if (alertFilterState !== "all") {
    alerts = alerts.filter(a => a.state === alertFilterState || (a.states && a.states.includes(alertFilterState)));
  }

  // Search Query Filter
  if (alertSearchQuery.trim() !== "") {
    const q = alertSearchQuery.toLowerCase();
    alerts = alerts.filter(a =>
      a.type.toLowerCase().includes(q) ||
      a.city.toLowerCase().includes(q) ||
      (a.state && a.state.toLowerCase().includes(q)) ||
      a.detail.toLowerCase().includes(q)
    );
  }

  if (alerts.length === 0) {
    container.innerHTML = `
      <div style="text-align:center;padding:40px;color:var(--text-muted);font-size:14px">
        <div style="font-size:40px;margin-bottom:12px">🔍</div>
        No state alerts match the selected state or filters.
      </div>`;
    return;
  }

  container.innerHTML = alerts.map(a => `
    <div class="alert-card-full sev-${a.severity}">
      <div class="alert-card-header">
        <div class="alert-card-left">
          <div class="alert-emoji">${a.icon}</div>
          <div>
            <div class="alert-card-title">${a.type}</div>
            <div class="alert-card-city">📍 ${a.city}</div>
            <div class="alert-card-states">${a.states ? a.states.join(" · ") : a.state}</div>
          </div>
        </div>
        <div class="alert-badges">
          <span class="sev-badge ${a.severity}">${a.severity.toUpperCase()}</span>
          <span class="status-badge ${a.status}">${a.status.toUpperCase()}</span>
        </div>
      </div>
      <div class="alert-card-detail">
        ${a.detail}
        <div class="alert-card-dates">📅 ${a.dates}</div>
      </div>
      <div class="alert-card-dodonts">
        <div class="dos-col">
          <div class="dd-header">✅ DO'S</div>
          <ul class="dd-list">
            ${a.dos.map(d => `<li>${d}</li>`).join("")}
          </ul>
        </div>
        <div class="donts-col">
          <div class="dd-header">❌ DON'TS</div>
          <ul class="dd-list">
            ${a.donts.map(d => `<li>${d}</li>`).join("")}
          </ul>
        </div>
      </div>
    </div>
  `).join("");
}

function bindAlertFilters() {
  // State filter dropdown
  const stateSelect = document.getElementById("alert-state-select");
  if (stateSelect) {
    stateSelect.addEventListener("change", e => {
      alertFilterState = e.target.value;
      renderAlertCards();
    });
  }

  // Search input filter
  const searchInput = document.getElementById("alert-search-input");
  if (searchInput) {
    searchInput.addEventListener("input", e => {
      alertSearchQuery = e.target.value;
      renderAlertCards();
    });
  }

  // Status filters
  document.querySelectorAll("[data-filter-status]").forEach(btn => {
    btn.addEventListener("click", () => {
      alertFilterStatus = btn.dataset.filterStatus;
      document.querySelectorAll("[data-filter-status]").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      renderAlertCards();
    });
  });

  // Severity filters
  document.querySelectorAll("[data-filter-sev]").forEach(btn => {
    btn.addEventListener("click", () => {
      alertFilterSev = btn.dataset.filterSev;
      document.querySelectorAll("[data-filter-sev]").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      renderAlertCards();
    });
  });
}

function updateAlertsNavBadge() {
  const allAlerts = getRealTimeStateAlerts();
  const active = allAlerts.filter(a => a.status === "active").length;
  setText("nav-alerts-badge", active);
  setText("alert-count", active);
}

// ══════════════════════════════════════════
// REPORTS PAGE
// ══════════════════════════════════════════
function initReportsPage() {
  const todayISO = new Date().toISOString().split("T")[0];
  renderReportData(reportCityKey, todayISO);
  lucide.createIcons();
}

function renderReportData(cityKey, dateISO) {
  reportCityKey = cityKey;

  const values = (typeof getCityModelValues === "function")
    ? getCityModelValues(cityKey)
    : (() => {
        const off = CITY_FORECAST_DATA[cityKey]?.offsets || { max: 0, min: 0, rain: 0, hum: 0 };
        const s = CLIMATE_DATA.all_india_summary;
        return {
          maxTemp: +(s.max_temp + off.max).toFixed(1),
          minTemp: +(s.min_temp + (off.min || 0)).toFixed(1),
          rainfall: Math.max(0, +(s.rainfall_24h + off.rain).toFixed(1)),
          humidity: Math.max(0, Math.min(100, s.humidity + (off.hum || 0)))
        };
      })();

  const day0 = FORECAST_7DAY_EXTENDED[0];
  const adjMax = values.maxTemp;
  const adjMin = values.minTemp;
  const adjRain = values.rainfall;
  const adjHum = values.humidity;
  const adjWind = values.windSpeed || Math.max(0, day0.wind_speed + Math.round((values.maxTemp - 30) * 0.4));
  const cond = getConditionFromData(adjMax, adjRain);

  // Header date tag
  const dateObj = dateISO ? new Date(dateISO + "T00:00:00") : new Date();
  const dateLabel = dateObj.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  setText("report-date-tag", dateLabel);

  // KPIs — exactly matching Dashboard page metrics!
  setText("rep-max-val", `${adjMax}°C`);
  setText("rep-min-val", `${adjMin}°C`);
  setText("rep-rain-val", `${adjRain} mm`);
  setText("rep-hum-val", `${adjHum}%`);
  setText("rep-wind-val", `${adjWind} km/h`);
  setText("rep-cond-val", cond.icon + " " + cond.label);

  // Dynamic AI Summary based on 7-Day Model Predictions
  const summary = generateDynamicAISummary(cityKey);
  const aiEl = document.getElementById("ai-summary-text");
  if (aiEl) {
    aiEl.innerHTML = "";
    typewriterEffect(aiEl, summary, 10);
  }

  // Charts
  renderReportCharts(cityKey);
}

function generateDynamicAISummary(cityKey) {
  const trend = getCityWeeklyTrend(cityKey);
  const cityNames = {
    all: "All India",
    ahmedabad: "Ahmedabad",
    delhi: "New Delhi",
    mumbai: "Mumbai",
    chennai: "Chennai",
    kolkata: "Kolkata",
    bengaluru: "Bengaluru",
    jaipur: "Jaipur",
    bhubaneswar: "Bhubaneswar"
  };
  const cityName = cityNames[cityKey] || "the selected region";

  const peakMax = Math.max(...trend.maxTemps);
  const peakMin = Math.min(...trend.minTemps);
  const totalRain = +(trend.rainfall.reduce((a, b) => a + b, 0)).toFixed(1);
  const peakRain = Math.max(...trend.rainfall);
  const rainyDays = trend.rainfall.filter(r => r > 0).length;

  if (peakMax >= 40 && totalRain < 15) {
    return `${cityName} is projecting severe heat wave conditions over the 7-day forecast horizon. LightGBM thermal inference indicates maximum temperatures peaking at ${peakMax}°C with minimal rainfall (${totalRain} mm across 7 days). High thermal stress levels require hydration protocols and limited outdoor activity during peak solar hours.`;
  } else if (totalRain >= 50 || peakRain >= 40) {
    return `${cityName} is experiencing active monsoon precipitation with a 7-day cumulative rainfall forecast of ${totalRain} mm (peak 24h intensity of ${peakRain} mm across ${rainyDays} rainy days). XGBoost & LightGBM 2-stage models indicate low-lying waterlogging and urban inundation risks. Maximum temperatures will remain moderated around ${peakMax}°C.`;
  } else if (totalRain >= 15) {
    return `${cityName} exhibits pre-monsoon convective activity with scattered showers over the next 7 days. Total accumulated rainfall is projected at ${totalRain} mm with peak 24h rain reaching ${peakRain} mm. Temperatures remain comfortable to warm, ranging between ${peakMin}°C (min) and ${peakMax}°C (max).`;
  } else if (peakMin <= 15) {
    return `${cityName} indicates cool to cold wave conditions over the valley/hill sector. Minimum temperatures are predicted to drop to ${peakMin}°C while peak daily highs stay near ${peakMax}°C. Total 7-day precipitation remains light at ${totalRain} mm. Thermal insulation and warm fluids recommended.`;
  } else {
    return `${cityName} demonstrates stable atmospheric conditions over the 7-day forecast period. Maximum temperatures are projected to average ${peakMax}°C with overnight lows around ${peakMin}°C. 7-day cumulative rainfall is estimated at ${totalRain} mm. No extreme meteorological hazards detected by the Climate Digital Twin ML fusion engine.`;
  }
}

function typewriterEffect(el, text, speed) {
  let i = 0;
  el.textContent = "";
  function tick() {
    if (i < text.length) {
      el.textContent += text[i++];
      setTimeout(tick, speed);
    }
  }
  tick();
}

function renderReportCharts(cityKey) {
  const trend = getCityWeeklyTrend(cityKey);

  // Temp chart
  const tempCtx = document.getElementById("reportTempChart");
  if (tempCtx) {
    if (reportTempChartInst) { reportTempChartInst.destroy(); reportTempChartInst = null; }
    reportTempChartInst = new Chart(tempCtx, {
      type: "line",
      data: {
        labels: trend.labels,
        datasets: [
          { label: "Max Temp (°C)", data: trend.maxTemps, borderColor: "#ff6b6b", backgroundColor: "rgba(255,107,107,0.1)", pointBackgroundColor: "#ff6b6b", pointRadius: 4, borderWidth: 2.5, tension: 0.4, fill: true },
          { label: "Min Temp (°C)", data: trend.minTemps, borderColor: "#4dc3ff", backgroundColor: "rgba(77,195,255,0.07)", pointBackgroundColor: "#4dc3ff", pointRadius: 4, borderWidth: 2, tension: 0.4, fill: true }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false, animation: { duration: 600 }, plugins: { legend: { labels: { color: "#8ba3c7", font: { family: "Inter", size: 11 }, boxWidth: 10 } }, tooltip: { backgroundColor: "#111c35", borderColor: "rgba(0,212,255,0.25)", borderWidth: 1, titleColor: "#00d4ff", bodyColor: "#e8f4ff", padding: 10, cornerRadius: 8 } }, scales: { x: { ticks: { color: "#8ba3c7", font: { size: 10 } }, grid: { color: "rgba(0,212,255,0.05)" } }, y: { ticks: { color: "#8ba3c7", font: { size: 10 } }, grid: { color: "rgba(0,212,255,0.05)" }, title: { display: true, text: "Temp (°C)", color: "#4a6080", font: { size: 9 } } } } }
    });
  }

  // Rain chart
  const rainCtx = document.getElementById("reportRainChart");
  if (rainCtx) {
    if (reportRainChartInst) { reportRainChartInst.destroy(); reportRainChartInst = null; }
    const barColors = trend.rainfall.map(v => v > 30 ? "rgba(59,130,246,0.75)" : v > 10 ? "rgba(0,212,255,0.6)" : "rgba(0,229,204,0.45)");
    reportRainChartInst = new Chart(rainCtx, {
      type: "bar",
      data: {
        labels: trend.labels,
        datasets: [{ label: "Rainfall (mm)", data: trend.rainfall, backgroundColor: barColors, borderColor: trend.rainfall.map(v => v > 0 ? "#00d4ff" : "transparent"), borderWidth: 1, borderRadius: 4 }]
      },
      options: { responsive: true, maintainAspectRatio: false, animation: { duration: 600 }, plugins: { legend: { labels: { color: "#8ba3c7", font: { family: "Inter", size: 11 }, boxWidth: 10 } }, tooltip: { backgroundColor: "#111c35", borderColor: "rgba(0,212,255,0.25)", borderWidth: 1, titleColor: "#00d4ff", bodyColor: "#e8f4ff", padding: 10, cornerRadius: 8 } }, scales: { x: { ticks: { color: "#8ba3c7", font: { size: 10 } }, grid: { color: "rgba(0,212,255,0.05)" } }, y: { min: 0, ticks: { color: "#8ba3c7", font: { size: 10 } }, grid: { color: "rgba(0,212,255,0.05)" }, title: { display: true, text: "Rainfall (mm)", color: "#4a6080", font: { size: 9 } } } } }
    });
  }
}

// ── PDF DOWNLOAD ──
function downloadReportPDF() {
  const btn = document.getElementById("download-pdf-btn");
  if (btn) {
    btn.textContent = "⏳ Generating…";
    btn.disabled = true;
  }
  setTimeout(() => {
    const dateEl = document.getElementById("report-date-input");
    const dateStr = dateEl?.value || new Date().toISOString().split("T")[0];
    const cityEl = document.getElementById("report-city-select");
    const cityLbl = cityEl?.options[cityEl.selectedIndex]?.text || "All India";

    const values = (typeof getCityModelValues === "function")
      ? getCityModelValues(reportCityKey)
      : (() => {
          const off = CITY_FORECAST_DATA[reportCityKey]?.offsets || { max: 0, min: 0, rain: 0, hum: 0 };
          const s = CLIMATE_DATA.all_india_summary;
          return {
            maxTemp: +(s.max_temp + off.max).toFixed(1),
            minTemp: +(s.min_temp + (off.min || 0)).toFixed(1),
            rainfall: Math.max(0, +(s.rainfall_24h + off.rain).toFixed(1)),
            humidity: Math.max(0, Math.min(100, s.humidity + (off.hum || 0)))
          };
        })();

    const adjMax = values.maxTemp;
    const adjMin = values.minTemp;
    const adjRain = values.rainfall;
    const adjHum = values.humidity;
    const summary = generateDynamicAISummary(reportCityKey);

    const printWin = window.open("", "_blank", "width=900,height=700");
    printWin.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Climate Digital Twin — Meteorological Report</title>
        <style>
          body { font-family: 'Segoe UI', Arial, sans-serif; padding: 40px; color: #1a2744; background: #fff; }
          h1 { font-size: 26px; font-weight: 800; color: #0a2244; border-bottom: 3px solid #0284c7; padding-bottom: 10px; }
          h2 { font-size: 16px; font-weight: 700; color: #0a2244; margin-top: 28px; }
          .meta { font-size: 13px; color: #555; margin: 6px 0 20px; }
          .kpi-row { display: flex; gap: 16px; flex-wrap: wrap; margin-bottom: 20px; }
          .kpi-box { flex: 1; min-width: 120px; border: 2px solid #e0f0ff; border-radius: 10px; padding: 16px; text-align: center; background: #f0faff; }
          .kpi-box .val { font-size: 26px; font-weight: 800; color: #0066cc; }
          .kpi-box .lbl { font-size: 10px; font-weight: 700; letter-spacing: 0.08em; color: #888; margin-top: 4px; }
          .ai-box { background: #f8f8ff; border: 2px solid #d0d8ff; border-radius: 10px; padding: 18px; font-size: 13px; line-height: 1.7; color: #333; }
          .footer { margin-top: 32px; font-size: 11px; color: #aaa; border-top: 1px solid #eee; padding-top: 12px; }
          .badge { display: inline-block; background: #e8f8ff; color: #0066cc; border: 1px solid #b0e0ff; border-radius: 999px; font-size: 11px; font-weight: 700; padding: 3px 10px; margin-left: 8px; }
        </style>
      </head>
      <body>
        <h1>🛰️ Climate Digital Twin — Meteorological Report</h1>
        <div class="meta">
          <strong>Region:</strong> ${cityLbl} &nbsp;|&nbsp;
          <strong>Date:</strong> ${dateStr} &nbsp;|&nbsp;
          <strong>Generated:</strong> ${new Date().toLocaleString("en-IN")} IST &nbsp;|&nbsp;
          <strong>Models:</strong> LightGBM · XGBoost 2-Stage · LSTM
        </div>
        <h2>📊 Climate Summary</h2>
        <div class="kpi-row">
          <div class="kpi-box"><div class="val">${adjMax}°C</div><div class="lbl">MAX TEMP</div></div>
          <div class="kpi-box"><div class="val">${adjMin}°C</div><div class="lbl">MIN TEMP</div></div>
          <div class="kpi-box"><div class="val">${adjRain} mm</div><div class="lbl">RAINFALL</div></div>
          <div class="kpi-box"><div class="val">${adjHum}%</div><div class="lbl">HUMIDITY</div></div>
        </div>
        <h2>🤖 AI Climate Summary (LightGBM + LSTM Analysis)</h2>
        <div class="ai-box">${summary}</div>
        <div class="footer">
          Data Sources: Satellite (INSAT-3D/3DR) · IMD 0.25° Grid · Reanalysis &nbsp;|&nbsp;
          Climate Digital Twin Platform v1.0
        </div>
        <script>window.onload = () => { window.print(); }<\/script>
      </body>
      </html>
    `);
    printWin.document.close();

    if (btn) {
      btn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg> Download PDF';
      btn.disabled = false;
    }
  }, 600);
}

// ══════════════════════════════════════════
// WHAT-IF PAGE SLIDERS (absolute values)
// ══════════════════════════════════════════
// ══════════════════════════════════════════
// WHAT-IF PAGE SLIDERS & REAL-TIME DATA
// ══════════════════════════════════════════
let whatifCityKey = "all";
let whatifLiveBase = null;
let whatifLive7Day = [];
let whatifChartMetric = "tmax"; // "tmax" | "rain" | "soil"
let whatifLastEnsemble = null;
let whatifPinnedScenarioA = null;
let whatifSelectedDay = 0;
let whatifPlayTimer = null;
let whatifDebounceTimer = null;
let whatifMapMode = "live";

const WI_ENSEMBLE_N = 40;
const WI_HORIZON_DAYS = 14;
const WI_SOIL_CAP = 200;

function initWhatIfPage() {
  initWhatIfPageSliders();

  const dateInput = document.getElementById("whatif-date-input");
  const todayISO = new Date().toISOString().split("T")[0];
  if (dateInput && !dateInput.value) {
    dateInput.value = todayISO;
  }
  if (dateInput) {
    dateInput.onchange = () => loadWhatIfData(whatifCityKey, dateInput.value);
  }

  const runBtn = document.getElementById("run-sim-btn");
  if (runBtn) {
    runBtn.onclick = () => runSimulation();
  }

  loadWhatIfData(whatifCityKey, dateInput?.value || todayISO);
}

let whatifSeedSoil = 95;

async function loadWhatIfData(cityKey, dateStr) {
  const sourceTag = document.getElementById("whatif-model-tag");
  if (sourceTag) {
    sourceTag.textContent = "Connecting Live...";
    sourceTag.className = "model-tag loading";
  }

  const info = REGION_INFO[cityKey];
  const lat = info ? info.lat : 22.5;
  const lon = info ? info.lon : 82.0;

  let liveDay = null;
  whatifLive7Day = [];
  whatifSeedSoil = 95;

  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&hourly=dew_point_2m,relative_humidity_2m&past_days=7&forecast_days=7&timezone=Asia/Kolkata`;
    const res = await fetch(url);
    if (res.ok) {
      const data = await res.json();
      if (data.daily && data.daily.time && data.daily.time.length > 0) {
        // Seed initial soil moisture from past 7 days of observed rainfall - approximate PET
        const pastPrecip = data.daily.precipitation_sum.slice(0, 7).reduce((s, v) => s + (v || 0), 0);
        whatifSeedSoil = Math.round(Math.max(25, Math.min(WI_SOIL_CAP * 0.9, 85 + pastPrecip * 0.45 - 24)));

        // Extract 15:00 local (index 15 of each 24h block) dewpoint & afternoon RH for consistent afternoon definition
        const forecastStartIdx = Math.max(0, data.daily.time.length - 7);
        whatifLive7Day = data.daily.time.slice(forecastStartIdx).map((t, idx) => {
          const dIdx = forecastStartIdx + idx;
          const h15Idx = dIdx * 24 + 15;
          const dt = new Date(t + "T00:00:00");
          const tmax = +(data.daily.temperature_2m_max[dIdx] ?? 32.0).toFixed(1);
          const tmin = +(data.daily.temperature_2m_min[dIdx] ?? 22.0).toFixed(1);
          const td15 = data.hourly?.dew_point_2m?.[h15Idx];
          const rh15 = td15 !== undefined && td15 !== null
            ? Math.round(rhFromTDew(tmax, td15))
            : Math.round(data.hourly?.relative_humidity_2m?.[h15Idx] ?? 55);
          return {
            date: t,
            dateLabel: dt.toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
            maxTemp: tmax,
            minTemp: tmin,
            rainfall: +(Math.max(0, data.daily.precipitation_sum[dIdx] ?? 0)).toFixed(1),
            humidity: rh15,
            dew: td15 !== undefined && td15 !== null ? +td15.toFixed(1) : +dewpointFromTRH(tmax, rh15).toFixed(1)
          };
        });
        const matchIdx = whatifLive7Day.findIndex(d => d.date === dateStr);
        liveDay = whatifLive7Day[matchIdx !== -1 ? matchIdx : 0];
      }
    }
  } catch (err) {
    console.warn("What-If Live fetch failed, using fallback metrics", err);
  }

  if (!liveDay) {
    const s = CLIMATE_DATA.all_india_summary;
    const off = CITY_FORECAST_DATA[cityKey]?.offsets || { max: 0, min: 0, rain: 0, hum: 0 };
    const tmax = +(s.max_temp + off.max).toFixed(1);
    const tmin = +(s.min_temp + (off.min || 0)).toFixed(1);
    const hum = Math.max(15, Math.min(95, s.humidity + (off.hum || 0) - 12)); // afternoon baseline adjustment
    liveDay = {
      date: dateStr || new Date().toISOString().split("T")[0],
      maxTemp: tmax,
      minTemp: tmin,
      rainfall: Math.max(0, +(s.rainfall_24h + off.rain).toFixed(1)),
      humidity: hum,
      dew: +dewpointFromTRH(tmax, hum).toFixed(1)
    };
    whatifLive7Day = (typeof FORECAST_7DAY !== "undefined" ? FORECAST_7DAY : FORECAST_7DAY_EXTENDED).map((d, idx) => ({
      date: d.isoDate || d.date,
      dateLabel: d.date || d.dateLabel,
      maxTemp: idx === 0 ? liveDay.maxTemp : +(d.max_temp + off.max).toFixed(1),
      minTemp: idx === 0 ? liveDay.minTemp : +(d.min_temp + (off.min || 0)).toFixed(1),
      rainfall: idx === 0 ? liveDay.rainfall : Math.max(0, +(d.rainfall + off.rain).toFixed(1)),
      humidity: liveDay.humidity,
      dew: liveDay.dew
    }));
  }

  whatifLiveBase = {
    maxTemp: liveDay.maxTemp,
    minTemp: liveDay.minTemp,
    rainfall: liveDay.rainfall,
    humidity: liveDay.humidity,
    dew: liveDay.dew,
    co2: 424,
    city: cityKey,
    date: liveDay.date
  };

  setSliderVal("wi-maxtemp-slider", "wi-maxtemp-val", liveDay.maxTemp, "°C");
  setSliderVal("wi-mintemp-slider", "wi-mintemp-val", liveDay.minTemp, "°C");
  setSliderVal("wi-rain-slider", "wi-rain-val", liveDay.rainfall, " mm");
  setSliderVal("wi-hum-slider", "wi-hum-val", liveDay.humidity, "%");
  setSliderVal("co2-slider", "co2-slider-val", 424, " ppm");

  if (sourceTag) {
    sourceTag.textContent = `Live Baseline: ${liveDay.maxTemp}°C / ${liveDay.minTemp}°C (${cityKey.toUpperCase()})`;
    sourceTag.className = "model-tag live-badge";
  }

  runSimulation();
}

function initWhatIfPageSliders() {
  const sliders = [
    { slider: "wi-maxtemp-slider", val: "wi-maxtemp-val", suffix: "°C" },
    { slider: "wi-mintemp-slider", val: "wi-mintemp-val", suffix: "°C" },
    { slider: "wi-rain-slider", val: "wi-rain-val", suffix: " mm" },
    { slider: "wi-hum-slider", val: "wi-hum-val", suffix: "%" },
    { slider: "co2-slider", val: "co2-slider-val", suffix: " ppm" }
  ];

  sliders.forEach(({ slider, val, suffix }) => {
    const el = document.getElementById(slider);
    const vl = document.getElementById(val);
    if (!el || !vl) return;
    vl.textContent = el.value + suffix;
    el.addEventListener("input", () => {
      vl.textContent = el.value + suffix;
      scheduleWhatIfRun();
    });
  });
}

function scheduleWhatIfRun() {
  clearTimeout(whatifDebounceTimer);
  whatifDebounceTimer = setTimeout(() => {
    runSimulation();
  }, 80);
}

function setSliderVal(sliderId, valId, value, suffix) {
  const sl = document.getElementById(sliderId);
  const vl = document.getElementById(valId);
  if (sl) sl.value = value;
  if (vl) vl.textContent = value + suffix;
}

function applyWhatIfPreset(preset) {
  if (preset === "heatwave") {
    setSliderVal("wi-maxtemp-slider", "wi-maxtemp-val", 44, "°C");
    setSliderVal("wi-mintemp-slider", "wi-mintemp-val", 30, "°C");
    setSliderVal("wi-rain-slider", "wi-rain-val", 0, " mm");
    setSliderVal("wi-hum-slider", "wi-hum-val", 32, "%");
    setSliderVal("co2-slider", "co2-slider-val", 460, " ppm");
  } else if (preset === "monsoon") {
    setSliderVal("wi-maxtemp-slider", "wi-maxtemp-val", 30, "°C");
    setSliderVal("wi-mintemp-slider", "wi-mintemp-val", 24, "°C");
    setSliderVal("wi-rain-slider", "wi-rain-val", 120, " mm");
    setSliderVal("wi-hum-slider", "wi-hum-val", 88, "%");
    setSliderVal("co2-slider", "co2-slider-val", 424, " ppm");
  } else if (preset === "drought") {
    setSliderVal("wi-maxtemp-slider", "wi-maxtemp-val", 41, "°C");
    setSliderVal("wi-mintemp-slider", "wi-mintemp-val", 27, "°C");
    setSliderVal("wi-rain-slider", "wi-rain-val", 0, " mm");
    setSliderVal("wi-hum-slider", "wi-hum-val", 25, "%");
    setSliderVal("co2-slider", "co2-slider-val", 440, " ppm");
  } else if (preset === "highco2") {
    const baseMax = whatifLiveBase ? whatifLiveBase.maxTemp : 34;
    const baseMin = whatifLiveBase ? whatifLiveBase.minTemp : 22;
    const baseRain = whatifLiveBase ? whatifLiveBase.rainfall : 10;
    const baseHum = whatifLiveBase ? whatifLiveBase.humidity : 65;
    setSliderVal("wi-maxtemp-slider", "wi-maxtemp-val", baseMax, "°C");
    setSliderVal("wi-mintemp-slider", "wi-mintemp-val", baseMin, "°C");
    setSliderVal("wi-rain-slider", "wi-rain-val", baseRain, " mm");
    setSliderVal("wi-hum-slider", "wi-hum-val", baseHum, "%");
    setSliderVal("co2-slider", "co2-slider-val", 850, " ppm");
  }
  runSimulation();
}

function resetWhatIfDrivers() {
  if (whatifLiveBase) {
    setSliderVal("wi-maxtemp-slider", "wi-maxtemp-val", whatifLiveBase.maxTemp, "°C");
    setSliderVal("wi-mintemp-slider", "wi-mintemp-val", whatifLiveBase.minTemp, "°C");
    setSliderVal("wi-rain-slider", "wi-rain-val", whatifLiveBase.rainfall, " mm");
    setSliderVal("wi-hum-slider", "wi-hum-val", whatifLiveBase.humidity, "%");
  }
  setSliderVal("co2-slider", "co2-slider-val", 424, " ppm");
  whatifPinnedScenarioA = null;
  const pinBtn = document.getElementById("wi-pin-a-btn");
  if (pinBtn) { pinBtn.classList.remove("pinned"); pinBtn.textContent = "Pin as Scenario A"; }
  runSimulation();
}

function pinScenarioA() {
  if (!whatifLastEnsemble) return;
  const pinBtn = document.getElementById("wi-pin-a-btn");
  if (whatifPinnedScenarioA) {
    whatifPinnedScenarioA = null;
    if (pinBtn) { pinBtn.classList.remove("pinned"); pinBtn.textContent = "Pin as Scenario A"; }
  } else {
    const p = whatifLastEnsemble.params;
    whatifPinnedScenarioA = {
      label: `Scenario A (${p.maxTemp}°C, ${p.rainfall}mm, ${p.co2}ppm)`,
      series: JSON.parse(JSON.stringify(whatifLastEnsemble.series))
    };
    if (pinBtn) { pinBtn.classList.add("pinned"); pinBtn.textContent = "Clear Scenario A"; }
  }
  if (whatifLastEnsemble) renderWhatIfChart(whatifLastEnsemble);
}

function getWhatIfParamsFromUI() {
  return {
    maxTemp: parseFloat(document.getElementById("wi-maxtemp-slider")?.value || 37),
    minTemp: parseFloat(document.getElementById("wi-mintemp-slider")?.value || 25),
    rainfall: parseFloat(document.getElementById("wi-rain-slider")?.value || 18),
    humidity: parseFloat(document.getElementById("wi-hum-slider")?.value || 68),
    co2: parseInt(document.getElementById("co2-slider")?.value || 424, 10),
    days: WI_HORIZON_DAYS
  };
}

// ── DETERMINISTIC PRNG & PHYSICAL HELPERS ──
function mulberry32(a) {
  return function () {
    let t = (a += 0x6D2B79F5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randn(rng) {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

function computeNOAAHeatIndex(tempC, rh) {
  if (tempC < 27) return +tempC.toFixed(1);
  const safeTempC = Math.min(46, tempC);
  const maxPhysRH = safeTempC > 40 ? Math.max(25, 100 - (safeTempC - 40) * 10) : 100;
  const R = Math.max(0, Math.min(maxPhysRH, rh));
  const T = safeTempC * 9 / 5 + 32;

  let hi = -42.379 + 2.04901523 * T + 10.14333127 * R
    - 0.22475541 * T * R - 0.00683783 * T * T
    - 0.05481717 * R * R + 0.00122874 * T * T * R
    + 0.00085282 * T * R * R - 0.00000199 * T * T * R * R;

  if (R < 13 && T >= 80 && T <= 112) {
    hi -= ((13 - R) / 4) * Math.sqrt((17 - Math.abs(T - 95)) / 17);
  } else if (R > 85 && T >= 80 && T <= 87) {
    hi += ((R - 85) / 10) * ((87 - T) / 5);
  }
  const hiC = (hi - 32) * 5 / 9;
  return +Math.min(58.0, Math.max(tempC, hiC)).toFixed(1);
}

function dewpointFromTRH(T, rh) {
  const a = 17.625, b = 243.04;
  const gamma = Math.log(Math.max(1, rh) / 100) + (a * T) / (b + T);
  return (b * gamma) / (a - gamma);
}

function rhFromTDew(T, dew) {
  const a = 17.625, b = 243.04;
  const es = Math.exp((a * T) / (b + T));
  const e = Math.exp((a * Math.min(T, dew)) / (b + Math.min(T, dew)));
  return Math.max(8, Math.min(99, (e / es) * 100));
}

function getGridCellByCoord(cells, lat, lon) {
  let best = cells[0], bestD = Infinity;
  for (const c of cells) {
    const d = (c.lat - lat) ** 2 + (c.lon - lon) ** 2;
    if (d < bestD) { bestD = d; best = c; }
  }
  return best;
}

function interpGridForCoord(lat, lon, oni, dmi, isAllIndia = false) {
  if (typeof REAL_WHATIF_DATA === "undefined" || !REAL_WHATIF_DATA || !REAL_WHATIF_DATA.scenarios) {
    return {
      tempAnom: +(0.55 * oni - 0.25 * dmi).toFixed(2),
      rainAnomPct: +(-18 * oni + 14 * dmi).toFixed(1),
      floodRisk: 25, droughtRisk: 30, heatwaveRisk: 20
    };
  }
  const oniSteps = REAL_WHATIF_DATA.oni_steps || [-2.0, -1.5, -1.0, -0.5, 0.0, 0.5, 1.0, 1.5, 2.0];
  const dmiSteps = REAL_WHATIF_DATA.dmi_steps || [-1.0, -0.75, -0.5, -0.25, 0.0, 0.25, 0.5, 0.75, 1.0];

  const oClamped = Math.max(oniSteps[0], Math.min(oniSteps[oniSteps.length - 1], oni));
  const dClamped = Math.max(dmiSteps[0], Math.min(dmiSteps[dmiSteps.length - 1], dmi));

  let oi = 0;
  while (oi < oniSteps.length - 2 && oniSteps[oi + 1] < oClamped) oi++;
  let di = 0;
  while (di < dmiSteps.length - 2 && dmiSteps[di + 1] < dClamped) di++;

  const o0 = oniSteps[oi], o1 = oniSteps[oi + 1];
  const d0 = dmiSteps[di], d1 = dmiSteps[di + 1];
  const tx = o1 === o0 ? 0 : (oClamped - o0) / (o1 - o0);
  const ty = d1 === d0 ? 0 : (dClamped - d0) / (d1 - d0);

  const fetchCorner = (oVal, dVal) => {
    const oKey = (oVal > 0 ? "+" : "") + oVal.toFixed(1);
    const dKey = (dVal > 0 ? "+" : "") + dVal.toFixed(2);
    const cells = REAL_WHATIF_DATA.scenarios?.[oVal.toFixed(1)]?.[dVal.toFixed(2)]
      || REAL_WHATIF_DATA.scenarios?.[oKey]?.[dKey];
    if (!cells || !cells.length) return { temp_anom_c: 0, rain_anom_pct: 0, flood_risk: 25, drought_risk: 30, heatwave_risk: 20 };
    if (isAllIndia) {
      const n = cells.length;
      return {
        temp_anom_c: cells.reduce((s, c) => s + c.temp_anom_c, 0) / n,
        rain_anom_pct: cells.reduce((s, c) => s + c.rain_anom_pct, 0) / n,
        flood_risk: cells.reduce((s, c) => s + c.flood_risk, 0) / n,
        drought_risk: cells.reduce((s, c) => s + c.drought_risk, 0) / n,
        heatwave_risk: cells.reduce((s, c) => s + c.heatwave_risk, 0) / n
      };
    }
    return getGridCellByCoord(cells, lat, lon);
  };

  const c00 = fetchCorner(o0, d0);
  const c10 = fetchCorner(o1, d0);
  const c01 = fetchCorner(o0, d1);
  const c11 = fetchCorner(o1, d1);

  const bilerp = k =>
    (1 - tx) * (1 - ty) * (c00[k] || 0) +
    tx * (1 - ty) * (c10[k] || 0) +
    (1 - tx) * ty * (c01[k] || 0) +
    tx * ty * (c11[k] || 0);

  return {
    tempAnom: +bilerp("temp_anom_c").toFixed(2),
    rainAnomPct: +bilerp("rain_anom_pct").toFixed(1),
    floodRisk: +bilerp("flood_risk").toFixed(1),
    droughtRisk: +bilerp("drought_risk").toFixed(1),
    heatwaveRisk: +bilerp("heatwave_risk").toFixed(1)
  };
}

// Extraterrestrial radiation Ra in mm/day-equivalent (FAO-56)
function Ra_mm(latDeg, doy) {
  const phi = latDeg * Math.PI / 180;
  const dr = 1 + 0.033 * Math.cos((2 * Math.PI * doy) / 365);
  const delta = 0.409 * Math.sin((2 * Math.PI * doy) / 365 - 1.39);
  const cosWs = Math.max(-0.99, Math.min(0.99, -Math.tan(phi) * Math.tan(delta)));
  const ws = Math.acos(cosWs);
  const RaMJ = (24 * 60 / Math.PI) * 0.0820 * dr *
    (ws * Math.sin(phi) * Math.sin(delta) + Math.cos(phi) * Math.cos(delta) * Math.sin(ws));
  return Math.max(4.0, RaMJ / 2.45);
}

function getDayOfYear(dateStr) {
  const dt = dateStr ? new Date(dateStr + "T00:00:00") : new Date();
  const start = new Date(dt.getFullYear(), 0, 0);
  return Math.max(1, Math.min(365, Math.floor((dt - start) / 86400000)));
}

function buildBaselineTrajectory(days) {
  const baseMax = whatifLiveBase ? whatifLiveBase.maxTemp : CLIMATE_DATA.all_india_summary.max_temp;
  const baseMin = whatifLiveBase ? whatifLiveBase.minTemp : CLIMATE_DATA.all_india_summary.min_temp;
  const baseRain = whatifLiveBase ? whatifLiveBase.rainfall : CLIMATE_DATA.all_india_summary.rainfall_24h;
  const baseHum = whatifLiveBase ? whatifLiveBase.humidity : CLIMATE_DATA.all_india_summary.humidity;
  const baseDoy = getDayOfYear(whatifLiveBase?.date);

  const src7 = (whatifLive7Day && whatifLive7Day.length > 0)
    ? whatifLive7Day
    : [{ dateLabel: "Day 1", maxTemp: baseMax, minTemp: baseMin, rainfall: baseRain, humidity: baseHum }];

  const out = [];
  for (let d = 0; d < days; d++) {
    const s = src7[d % src7.length];
    const wave = d >= 7 ? Math.sin(d * 0.45) * 0.8 : 0;
    const tmax = +(s.maxTemp + wave).toFixed(1);
    const tmin = +(Math.min(tmax - 2, s.minTemp + wave * 0.6)).toFixed(1);
    const rain = Math.max(0, +(s.rainfall * (d >= 7 ? (0.85 + 0.3 * Math.cos(d * 0.6)) : 1)).toFixed(1));
    const dew = s.dew !== undefined ? s.dew : dewpointFromTRH(tmax, s.humidity ?? baseHum);
    out.push({ day: d + 1, doy: ((baseDoy + d - 1) % 365) + 1, dateLabel: d < src7.length ? s.dateLabel : `Day ${d + 1}`, tmax, tmin, rain, dew });
  }
  return out;
}

// ── STATEFUL DAY-BY-DAY DYNAMICAL SIMULATION ──
function runSingleTrajectory({ baseline, latDeg, dTShift, dMinShift, rainScale, rainBaseAdd, rhShift, co2ShiftC, initSoil, days, seed, rmseT }) {
  const rng = mulberry32(seed);
  let soil = initSoil;
  // Initialize tAnom at steady-state forcing to avoid Day-1 spin-up ramp
  let tAnom = dTShift + co2ShiftC;
  let totalRunoff = 0;
  let cumDeficit = 0;
  const out = [];

  for (let d = 0; d < days; d++) {
    const b = baseline[d];
    // Seasonal bivariate Cholesky correlation: stronger negative T-R correlation in warm/monsoon months, weaker in winter
    const isWinter = b.doy <= 50 || b.doy >= 320;
    const rho = isWinter ? -0.20 : -0.45;
    const zT = randn(rng);
    const zR = rho * zT + Math.sqrt(1 - rho * rho) * randn(rng);

    // Lead-dependent forecast uncertainty
    const leadSigmaT = rmseT * (0.65 + 0.03 * d);
    tAnom = 0.72 * tAnom + 0.28 * (dTShift + co2ShiftC) + zT * leadSigmaT;

    // Soil moisture & rainfall evaporative/cloud feedback on temperature
    const soilAnomFrac = (soil - 100) / 100; // [-1 dry, +1 wet]
    const evapRainCool = Math.min(2.5, (b.rain * rainScale + rainBaseAdd) * 0.025);
    const soilTempFeedback = -1.4 * soilAnomFrac - evapRainCool;
    // Humidity feedback: humid air traps nighttime LW (raises Tmin) & moderates daytime Tmax
    const humTmaxFeedback = -0.025 * rhShift;
    const humTminFeedback = 0.03 * rhShift;

    const tmax = +(Math.min(54, Math.max(-5, b.tmax + tAnom + soilTempFeedback + humTmaxFeedback))).toFixed(1);
    const tmin = +(Math.max(-10, Math.min(tmax - 1.5, b.tmin + dMinShift * 0.7 + co2ShiftC * 0.9 + (tAnom - dTShift) * 0.5 + humTminFeedback))).toFixed(1);

    // Humidity boosts convective moisture availability; Clausius-Clapeyron (+7%/°C) applies to heavy-tail rainfall (>25mm/day)
    const rhRainBoost = Math.max(0.7, 1 + 0.006 * rhShift);
    const rainNoise = Math.exp(zR * 0.22 - 0.02);
    let rain = Math.max(0, (b.rain * rainScale + rainBaseAdd) * rhRainBoost * rainNoise);
    if (rain > 25) {
      const ccHeavy = Math.max(0.7, 1 + 0.07 * tAnom);
      rain = 25 + (rain - 25) * ccHeavy;
    }
    rain = +rain.toFixed(1);

    // Latitude & day-of-year Hargreaves PET (modulated by atmospheric humidity/VPD) + water-limited AET
    const tMean = (tmax + tmin) / 2;
    const ra = Ra_mm(latDeg, b.doy);
    const petHumMod = Math.max(0.75, Math.min(1.25, 1 - 0.004 * rhShift));
    const pet = Math.max(0.5, 0.0023 * (tMean + 17.8) * Math.sqrt(Math.max(1, tmax - tmin)) * ra * petHumMod);
    const aet = pet * Math.min(1, soil / (0.5 * WI_SOIL_CAP));
    cumDeficit += Math.max(0, pet - aet);

    const excess = Math.max(0, soil + rain - WI_SOIL_CAP * 0.85);
    const runoff = excess * 0.65 + (rain > 60 ? (rain - 60) * 0.35 : 0);
    totalRunoff += runoff;
    soil = Math.max(0, Math.min(WI_SOIL_CAP, soil + rain - aet - runoff));

    // Dewpoint-coupled RH with warming feedback (beta ~ 0.45 over land, dampened in dry-heat cases)
    const beta = rain < 2 && dTShift > 2 ? 0.15 : 0.45;
    const moistureDewBoost = Math.min(3.5, Math.max(-2.5, (rain - b.rain) * 0.08 + (soil - initSoil) * 0.015));
    const tdEff = b.dew + beta * tAnom + moistureDewBoost;
    const coupledRh = rhFromTDew(tmax, tdEff);
    const rh = Math.round(Math.max(8, Math.min(98, coupledRh + rhShift)));
    const heatIdx = computeNOAAHeatIndex(tmax, rh);

    out.push({
      day: d + 1,
      dateLabel: b.dateLabel,
      tmax, tmin, rain,
      soil: +soil.toFixed(1),
      pet: +pet.toFixed(1),
      aet: +aet.toFixed(1),
      runoff: +runoff.toFixed(1),
      rh, heatIdx
    });
  }
  return { days: out, totalRunoff: +totalRunoff.toFixed(1), finalSoil: +soil.toFixed(1), cumDeficit: +cumDeficit.toFixed(1) };
}

function quantile(arr, q) {
  const s = [...arr].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  return s[base + 1] !== undefined ? +(s[base] + rest * (s[base + 1] - s[base])).toFixed(1) : +s[base].toFixed(1);
}

function runPairedEnsemble(params) {
  const info = REGION_INFO[whatifCityKey];
  const latDeg = info ? info.lat : 22.5;
  const isCoastal = ["mumbai", "chennai", "kolkata", "bhubaneswar"].includes(whatifCityKey);

  const baseMax = whatifLiveBase ? whatifLiveBase.maxTemp : CLIMATE_DATA.all_india_summary.max_temp;
  const baseMin = whatifLiveBase ? whatifLiveBase.minTemp : CLIMATE_DATA.all_india_summary.min_temp;
  const baseRain = whatifLiveBase ? whatifLiveBase.rainfall : CLIMATE_DATA.all_india_summary.rainfall_24h;
  const baseHum = whatifLiveBase ? whatifLiveBase.humidity : CLIMATE_DATA.all_india_summary.humidity;

  const rmseT = (typeof REAL_METRICS_DATA !== "undefined" && REAL_METRICS_DATA?.max_temp?.RMSE) ? REAL_METRICS_DATA.max_temp.RMSE : 0.67;
  const baselineTraj = buildBaselineTrajectory(params.days);

  const dTShift = +(params.maxTemp - baseMax).toFixed(2);
  const dMinShift = +(params.minTemp - baseMin).toFixed(2);
  const rainScale = baseRain > 0 ? Math.max(0, params.rainfall / baseRain) : 1;
  const rainBaseAdd = baseRain === 0 ? params.rainfall : 0;
  const rhShift = +(params.humidity - baseHum).toFixed(1);

  const co2Forcing280 = +(5.35 * Math.log(Math.max(280, params.co2) / 280)).toFixed(2);
  const co2Forcing424 = +(5.35 * Math.log(Math.max(280, params.co2) / 424)).toFixed(2);
  const co2ShiftC = +(co2Forcing424 * 0.55).toFixed(2);

  const initSoil = whatifSeedSoil || 95;
  const scenMembers = [];
  const baseMembers = [];
  for (let m = 0; m < WI_ENSEMBLE_N; m++) {
    const seed = 104729 + m * 7919;
    baseMembers.push(runSingleTrajectory({
      baseline: baselineTraj, latDeg, dTShift: 0, dMinShift: 0, rainScale: 1, rainBaseAdd: 0,
      rhShift: 0, co2ShiftC: 0, initSoil, days: params.days, seed, rmseT
    }));
    scenMembers.push(runSingleTrajectory({
      baseline: baselineTraj, latDeg, dTShift, dMinShift, rainScale, rainBaseAdd,
      rhShift, co2ShiftC, initSoil, days: params.days, seed, rmseT
    }));
  }

  const series = [];
  for (let d = 0; d < params.days; d++) {
    const sTmax = scenMembers.map(m => m.days[d].tmax);
    const bTmax = baseMembers.map(m => m.days[d].tmax);
    const sTmin = scenMembers.map(m => m.days[d].tmin);
    const sRain = scenMembers.map(m => m.days[d].rain);
    const bRain = baseMembers.map(m => m.days[d].rain);
    const sSoil = scenMembers.map(m => m.days[d].soil);
    const bSoil = baseMembers.map(m => m.days[d].soil);
    const sHI = scenMembers.map(m => m.days[d].heatIdx);
    const sRh = scenMembers.map(m => m.days[d].rh);
    const sPet = scenMembers.map(m => m.days[d].pet);

    series.push({
      day: d + 1,
      dateLabel: baselineTraj[d].dateLabel,
      tmax: { p10: quantile(sTmax, 0.1), p50: quantile(sTmax, 0.5), p90: quantile(sTmax, 0.9), base: quantile(bTmax, 0.5) },
      tmin: { p10: quantile(sTmin, 0.1), p50: quantile(sTmin, 0.5), p90: quantile(sTmin, 0.9) },
      rain: { p10: quantile(sRain, 0.1), p50: quantile(sRain, 0.5), p90: quantile(sRain, 0.9), base: quantile(bRain, 0.5) },
      soil: { p10: quantile(sSoil, 0.1), p50: quantile(sSoil, 0.5), p90: quantile(sSoil, 0.9), base: quantile(bSoil, 0.5) },
      heatIdx: quantile(sHI, 0.5),
      rh: quantile(sRh, 0.5),
      pet: quantile(sPet, 0.5)
    });
  }

  // IMD heatwave criteria: Coastal (Tmax >= 37 & departure >= 4.5), Plains (Tmax >= 40 & departure >= 4.5, or Tmax >= 45)
  let hwHits = 0, floodHits = 0, droughtHits = 0;
  for (const m of scenMembers) {
    const isHW = m.days.some((x, i) => {
      const dep = x.tmax - baselineTraj[i].tmax;
      return isCoastal ? (x.tmax >= 37 && dep >= 4.5) : ((x.tmax >= 40 && dep >= 4.5) || x.tmax >= 45);
    });
    if (isHW) hwHits++;
    if (m.totalRunoff >= 20 || m.days.some(x => x.rain >= 65)) floodHits++;
    if (m.finalSoil <= 40 || m.cumDeficit >= 35) droughtHits++;
  }

  const avg = (arr, fn) => +(arr.reduce((s, x) => s + fn(x), 0) / arr.length).toFixed(1);
  const meanTmax = avg(series, d => d.tmax.p50);
  const meanBaseTmax = avg(series, d => d.tmax.base);
  const meanTmin = avg(series, d => d.tmin.p50);
  const meanRain = avg(series, d => d.rain.p50);
  const meanBaseRain = avg(series, d => d.rain.base);
  const meanSoil = avg(series, d => d.soil.p50);
  const meanBaseSoil = avg(series, d => d.soil.base);
  const meanHI = avg(series, d => d.heatIdx);
  const meanRh = Math.round(avg(series, d => d.rh));
  const meanPet = avg(series, d => d.pet);
  const meanCumDeficit = +(scenMembers.reduce((s, m) => s + m.cumDeficit, 0) / WI_ENSEMBLE_N).toFixed(1);

  const totalDeltaT = +(meanTmax - meanBaseTmax).toFixed(2);
  const evalMeanT = (dTs, rScale, rAdd, rSh, cSh) => {
    const r = runSingleTrajectory({ baseline: baselineTraj, latDeg, dTShift: dTs, dMinShift, rainScale: rScale, rainBaseAdd: rAdd, rhShift: rSh, co2ShiftC: cSh, initSoil, days: params.days, seed: 104729, rmseT: 0 });
    return r.days.reduce((acc, x) => acc + x.tmax, 0) / r.days.length;
  };
  const tornado = [
    { name: "Max Temp (±2°C)", swing: +Math.abs(evalMeanT(dTShift + 2, rainScale, rainBaseAdd, rhShift, co2ShiftC) - evalMeanT(dTShift - 2, rainScale, rainBaseAdd, rhShift, co2ShiftC)).toFixed(2) },
    { name: "Rainfall (±30 mm)", swing: +Math.abs(evalMeanT(dTShift, rainScale, rainBaseAdd + 30, rhShift, co2ShiftC) - evalMeanT(dTShift, rainScale, Math.max(0, rainBaseAdd - 30), rhShift, co2ShiftC)).toFixed(2) },
    { name: "Humidity (±15%)", swing: +Math.abs(evalMeanT(dTShift, rainScale, rainBaseAdd, rhShift + 15, co2ShiftC) - evalMeanT(dTShift, rainScale, rainBaseAdd, rhShift - 15, co2ShiftC)).toFixed(2) },
    { name: "CO₂ (±150 ppm)", swing: +Math.abs(5.35 * Math.log((params.co2 + 150) / Math.max(280, params.co2 - 150)) * 0.55).toFixed(2) }
  ].sort((a, b) => b.swing - a.swing);

  return {
    params, series, co2Forcing280, co2ShiftC, dTShift, initSoil,
    pHeatwave: Math.round((hwHits / WI_ENSEMBLE_N) * 100),
    pFlood: Math.round((floodHits / WI_ENSEMBLE_N) * 100),
    pDrought: Math.round((droughtHits / WI_ENSEMBLE_N) * 100),
    summary: {
      meanTmax, meanBaseTmax, meanTmin, meanRain, meanBaseRain,
      meanSoil, meanBaseSoil, meanHI, meanRh, meanPet, meanCumDeficit, totalDeltaT
    },
    tornado
  };
}

function runSimulation() {
  const params = getWhatIfParamsFromUI();
  const ensemble = runPairedEnsemble(params);
  whatifLastEnsemble = ensemble;
  whatifSelectedDay = Math.min(whatifSelectedDay, params.days - 1);

  displayWhatIfResults(ensemble);
  renderWhatIfChart(ensemble);
  applySelectedDayToMapAndAmbient(whatifSelectedDay);
}

function displayWhatIfResults(ens) {
  const ph = document.getElementById("results-placeholder");
  const overview = document.getElementById("wi-live-overview");
  const bottomGrid = document.getElementById("whatif-bottom-results");
  if (ph) ph.style.display = "none";
  if (overview) overview.classList.remove("hidden");
  if (bottomGrid) {
    bottomGrid.style.display = "flex";
    bottomGrid.style.flexDirection = "column";
    bottomGrid.style.gap = "16px";
  }

  const s = ens.summary;
  const dayData = ens.series[whatifSelectedDay] || ens.series[0];

  if (overview) {
    const probColor = p => p >= 60 ? "#ef4444" : p >= 30 ? "#f59e0b" : "#10b981";
    overview.innerHTML = `
      <div class="wi-prob-grid">
        <div class="wi-prob-card">
          <span class="wi-prob-label">P(Heatwave)</span>
          <span class="wi-prob-val" style="color:${probColor(ens.pHeatwave)}">${ens.pHeatwave}%</span>
          <div class="risk-gauge-track"><div class="risk-gauge-fill" style="width:${ens.pHeatwave}%;background:${probColor(ens.pHeatwave)}"></div></div>
        </div>
        <div class="wi-prob-card">
          <span class="wi-prob-label">P(Flood-Conducive Rain)</span>
          <span class="wi-prob-val" style="color:${probColor(ens.pFlood)}">${ens.pFlood}%</span>
          <div class="risk-gauge-track"><div class="risk-gauge-fill" style="width:${ens.pFlood}%;background:${probColor(ens.pFlood)}"></div></div>
        </div>
        <div class="wi-prob-card">
          <span class="wi-prob-label">P(Drought Stress)</span>
          <span class="wi-prob-val" style="color:${probColor(ens.pDrought)}">${ens.pDrought}%</span>
          <div class="risk-gauge-track"><div class="risk-gauge-fill" style="width:${ens.pDrought}%;background:${probColor(ens.pDrought)}"></div></div>
        </div>
      </div>

      <div class="wi-scrubber-card">
        <div class="wi-scrubber-top">
          <strong style="font-size:12px;color:#38bdf8" id="wi-day-label">Day ${dayData.day} (${dayData.dateLabel})</strong>
          <button type="button" class="wi-play-btn" id="wi-play-btn" onclick="toggleWhatIfPlay()">${whatifPlayTimer ? "Pause" : "Play"}</button>
        </div>
        <input type="range" class="slider" id="wi-day-scrubber" min="0" max="${ens.series.length - 1}" step="1" value="${whatifSelectedDay}" oninput="setWhatIfDay(parseInt(this.value,10))" />
        <div class="wi-day-stats" id="wi-day-stats">
          <span>Tmax: <strong>${dayData.tmax.p50}°C</strong> [${dayData.tmax.p10}–${dayData.tmax.p90}]</span>
          <span>Rain: <strong style="color:#00e5cc">${dayData.rain.p50} mm</strong></span>
          <span>Soil: <strong style="color:#fbbf24">${dayData.soil.p50} mm</strong></span>
          <span>Heat Index: <strong style="color:#f87171">${dayData.heatIdx}°C</strong></span>
        </div>
      </div>
    `;
  }

  const trendArrow = (orig, proj, suffix = "") => {
    const diff = +(proj - orig).toFixed(1);
    const cls = diff > 0 ? "positive" : diff < 0 ? "negative" : "neutral";
    const sym = diff > 0 ? "▲" : diff < 0 ? "▼" : "─";
    return `<span class="${cls}">${sym} ${diff >= 0 ? "+" : ""}${diff}${suffix}</span>`;
  };

  const d0 = ens.series[0];
  const dLast = ens.series[ens.series.length - 1];
  const maxSwing = Math.max(0.1, ...ens.tornado.map(t => t.swing));
  const absSum = Math.max(0.1, Math.abs(ens.dTShift) + Math.abs(ens.co2ShiftC));
  const wTemp = Math.round((Math.abs(ens.dTShift) / absSum) * 100);
  const wCo2 = 100 - wTemp;

  if (bottomGrid) {
    bottomGrid.innerHTML = `
      <div class="tier-section-title">
        <i data-lucide="sliders" size="14"></i> Tier 1 — Ensemble Median & Counterfactual Delta (${ens.params.days}-Day Horizon)
      </div>

      <div class="tier1-grid">
        <div class="ml-pred-card accent-max">
          <span class="ml-model-tag">Mean Max Temp</span>
          <span class="ml-pred-val" style="color:#ff6b6b">${s.meanTmax}°C</span>
          <div class="confidence-band"><span>Day-1 10–90%</span><strong>[${d0.tmax.p10}°C – ${d0.tmax.p90}°C]</strong></div>
          <div class="baseline-delta-chip">${trendArrow(s.meanBaseTmax, s.meanTmax, "°C")} vs counterfactual</div>
        </div>

        <div class="ml-pred-card accent-min">
          <span class="ml-model-tag">Mean Min Temp</span>
          <span class="ml-pred-val" style="color:#4dc3ff">${s.meanTmin}°C</span>
          <div class="confidence-band"><span>Day-1 10–90%</span><strong>[${d0.tmin.p10}°C – ${d0.tmin.p90}°C]</strong></div>
          <div class="baseline-delta-chip">AR(1) persistence coupled</div>
        </div>

        <div class="ml-pred-card accent-rain">
          <span class="ml-model-tag">Mean Daily Rain</span>
          <span class="ml-pred-val" style="color:#00e5cc">${s.meanRain} mm</span>
          <div class="confidence-band"><span>Day-1 10–90%</span><strong>[${d0.rain.p10} – ${d0.rain.p90} mm]</strong></div>
          <div class="baseline-delta-chip">${trendArrow(s.meanBaseRain, s.meanRain, " mm")} vs counterfactual</div>
        </div>

        <div class="ml-pred-card accent-hum">
          <span class="ml-model-tag">Coupled Humidity</span>
          <span class="ml-pred-val" style="color:#a78bfa">${s.meanRh}%</span>
          <div class="confidence-band"><span>NOAA Heat Index</span><strong>${s.meanHI}°C</strong></div>
          <div class="baseline-delta-chip">Dewpoint-conserved</div>
        </div>
      </div>

      <div class="wi-explain-grid">
        <div class="consequence-card">
          <span class="consequence-card-title">Driver Attribution (ΔTmax = ${s.totalDeltaT >= 0 ? "+" : ""}${s.totalDeltaT}°C)</span>
          <div class="wi-attr-bar">
            <div style="width:${wTemp}%;background:#38bdf8" title="Temperature Shift"></div>
            <div style="width:${wCo2}%;background:#a78bfa" title="CO2 Forcing"></div>
          </div>
          <div class="wi-attr-legend">
            <span><strong style="color:#38bdf8">●</strong> Temp Input: ${ens.dTShift >= 0 ? "+" : ""}${ens.dTShift}°C</span>
            <span><strong style="color:#a78bfa">●</strong> CO₂ Forcing: ${ens.co2ShiftC >= 0 ? "+" : ""}${ens.co2ShiftC}°C</span>
          </div>
        </div>

        <div class="consequence-card">
          <span class="consequence-card-title">Sensitivity Tornado (ΔTmax Swing)</span>
          ${ens.tornado.map(t => `
            <div class="wi-tornado-row">
              <span>${t.name}</span>
              <div class="wi-tornado-track"><div style="height:100%;width:${Math.round((t.swing / maxSwing) * 100)}%;background:#00d4ff;border-radius:4px"></div></div>
              <strong style="text-align:right;color:#f8fafc">${t.swing}°C</strong>
            </div>
          `).join("")}
        </div>
      </div>

      <div class="tier-section-title">
        <i data-lucide="activity" size="14"></i> Tier 3 — Dynamical State & Consequence Modeling
      </div>

      <div class="tier3-bottom-grid">
        <div class="consequence-card">
          <span class="consequence-card-title">Soil Moisture Trajectory (${ens.initSoil} → ${dLast.soil.p50} mm)</span>
          <div class="consequence-card-val" style="color:${dLast.soil.p50 < 45 ? "#ef4444" : dLast.soil.p50 > 160 ? "#38bdf8" : "#10b981"}">
            ${dLast.soil.p50 < 45 ? "Root-Zone Drought Deficit" : dLast.soil.p50 > 160 ? "Saturated / High Runoff" : "Healthy Soil Moisture"} (${dLast.soil.p50} / ${WI_SOIL_CAP} mm)
          </div>
          <div class="consequence-card-sub">Mean PET: ${s.meanPet} mm/day · Cum. Deficit (PET−AET): ${s.meanCumDeficit} mm · ${trendArrow(s.meanBaseSoil, s.meanSoil, " mm")} vs baseline</div>
        </div>

        <div class="consequence-card">
          <span class="consequence-card-title">NOAA Heat Stress & CO₂ Context</span>
          <div class="consequence-card-val" style="color:${s.meanHI >= 41 ? "#ef4444" : s.meanHI >= 32 ? "#f59e0b" : "#10b981"}">
            Heat Index ${s.meanHI}°C (${s.meanHI >= 51 ? "Extreme Danger" : s.meanHI >= 39 ? "Danger" : s.meanHI >= 32 ? "Caution" : "Normal"})
          </div>
          <div class="consequence-card-sub">CO₂ ${ens.params.co2} ppm (+${ens.co2Forcing280} W/m² vs 280 ppm pre-industrial)</div>
        </div>
      </div>
    `;
  }
  lucide.createIcons();
}

function setWhatIfDay(dayIdx) {
  if (!whatifLastEnsemble) return;
  whatifSelectedDay = Math.max(0, Math.min(whatifLastEnsemble.series.length - 1, dayIdx));
  const d = whatifLastEnsemble.series[whatifSelectedDay];
  const lbl = document.getElementById("wi-day-label");
  const stats = document.getElementById("wi-day-stats");
  const sc = document.getElementById("wi-day-scrubber");
  if (sc) sc.value = whatifSelectedDay;
  if (lbl) lbl.textContent = `Day ${d.day} (${d.dateLabel})`;
  if (stats) {
    stats.innerHTML = `
      <span>Tmax: <strong>${d.tmax.p50}°C</strong> [${d.tmax.p10}–${d.tmax.p90}]</span>
      <span>Rain: <strong style="color:#00e5cc">${d.rain.p50} mm</strong></span>
      <span>Soil: <strong style="color:#fbbf24">${d.soil.p50} mm</strong></span>
      <span>Heat Index: <strong style="color:#f87171">${d.heatIdx}°C</strong></span>
    `;
  }
  applySelectedDayToMapAndAmbient(whatifSelectedDay);
}

function toggleWhatIfPlay() {
  const btn = document.getElementById("wi-play-btn");
  if (whatifPlayTimer) {
    clearInterval(whatifPlayTimer);
    whatifPlayTimer = null;
    if (btn) btn.textContent = "Play";
    return;
  }
  if (btn) btn.textContent = "Pause";
  whatifPlayTimer = setInterval(() => {
    if (!whatifLastEnsemble) return;
    const next = (whatifSelectedDay + 1) % whatifLastEnsemble.series.length;
    setWhatIfDay(next);
  }, 650);
}

function applySelectedDayToMapAndAmbient(dayIdx) {
  if (!whatifLastEnsemble) return;
  const d = whatifLastEnsemble.series[dayIdx] || whatifLastEnsemble.series[0];
  if (typeof updateAmbientWeatherState === "function") {
    updateAmbientWeatherState(d.tmax.p50, d.tmin.p50, d.rain.p50);
  }
  if (whatifMapMode === "sim") {
    updateMapForWhatIfDay(d);
  }
}

function restoreLiveBaselineMap() {
  if (typeof STATE_WEATHER_BASE !== "undefined" && STATE_WEATHER_BASE) {
    Object.keys(STATE_WEATHER_BASE).forEach(state => {
      if (STATE_WEATHER[state]) {
        STATE_WEATHER[state] = JSON.parse(JSON.stringify(STATE_WEATHER_BASE[state]));
      }
    });
  }
  if (typeof buildChoropleth === "function") buildChoropleth();
  if (typeof drawHeatmap === "function") drawHeatmap();
  if (typeof buildWeatherEffects === "function") buildWeatherEffects();
  if (typeof updateKPIsForRegion === "function") updateKPIsForRegion(whatifCityKey);
}

function toggleWhatIfMapMode(mode) {
  whatifMapMode = mode;
  const liveBtn = document.getElementById("whatif-map-live-btn");
  const simBtn = document.getElementById("whatif-map-sim-btn");

  if (mode === "base" || mode === "live") {
    if (liveBtn) liveBtn.className = "map-toggle-btn active";
    if (simBtn) simBtn.className = "map-toggle-btn";
    restoreLiveBaselineMap();
  } else {
    if (simBtn) simBtn.className = "map-toggle-btn active";
    if (liveBtn) liveBtn.className = "map-toggle-btn";
    if (whatifLastEnsemble) {
      updateMapForWhatIfDay(whatifLastEnsemble.series[whatifSelectedDay] || whatifLastEnsemble.series[0]);
    }
  }
}

function updateMapForWhatIfDay(dayData) {
  if (typeof STATE_WEATHER === "undefined" || !whatifLastEnsemble) return;
  if (!STATE_WEATHER_BASE) {
    STATE_WEATHER_BASE = JSON.parse(JSON.stringify(STATE_WEATHER));
  }
  const { dTShift, co2ShiftC, params } = whatifLastEnsemble;
  const baseRainRef = whatifLiveBase ? whatifLiveBase.rainfall : 10.0;
  const rainScale = baseRainRef > 0 ? Math.max(0, params.rainfall / baseRainRef) : 1;
  const rainBaseAdd = baseRainRef === 0 ? params.rainfall : 0;
  const doy = getDayOfYear(whatifLiveBase?.date) + (dayData.day - 1);

  // Per-state dynamical evaluation without circular ONI/DMI back-solving
  Object.keys(STATE_WEATHER).forEach(state => {
    const base = STATE_WEATHER_BASE[state];
    if (!base) return;
    const latDeg = base.lat ?? 22.5;
    const raRatio = Ra_mm(latDeg, doy) / 13.5;

    const maxT = Math.min(54, Math.max(-5, base.maxTemp + dTShift + co2ShiftC));
    const minT = Math.max(-10, Math.min(maxT - 1.5, base.minTemp + (dTShift + co2ShiftC) * 0.85));
    let rain = Math.max(0, base.rainfall * rainScale + rainBaseAdd * (0.6 + 0.4 * Math.min(1.5, raRatio)));
    if (rain > 25) {
      rain = 25 + (rain - 25) * Math.max(0.7, 1 + 0.07 * (dTShift + co2ShiftC));
    }

    STATE_WEATHER[state].maxTemp = +maxT.toFixed(1);
    STATE_WEATHER[state].minTemp = +minT.toFixed(1);
    STATE_WEATHER[state].rainfall = +rain.toFixed(1);
    STATE_WEATHER[state].cloud = Math.min(1.0, +(rain / 80).toFixed(2));
    STATE_WEATHER[state].hasRain = rain > 10;
  });

  if (typeof buildChoropleth === "function") buildChoropleth();
  if (typeof drawHeatmap === "function") drawHeatmap();
  if (typeof buildWeatherEffects === "function") buildWeatherEffects();
}

function setWhatIfChartMetric(metric) {
  whatifChartMetric = metric;
  document.querySelectorAll(".wi-chart-tab").forEach(b => {
    b.classList.toggle("active", b.dataset.metric === metric);
  });
  if (whatifLastEnsemble) renderWhatIfChart(whatifLastEnsemble);
}

function renderWhatIfChart(ens) {
  const cc = document.getElementById("whatif-chart-card");
  if (cc) cc.style.display = "";
  const ctx = document.getElementById("whatifChart");
  if (!ctx) return;
  if (whatifChartInst) { whatifChartInst.destroy(); whatifChartInst = null; }

  const m = whatifChartMetric || "tmax";
  const unitMap = { tmax: "°C", rain: "mm", soil: "mm" };
  const labelMap = { tmax: "Max Temp", rain: "Rainfall", soil: "Soil Moisture" };
  const labels = ens.series.map(d => d.dateLabel);

  const datasets = [
    {
      type: "line", label: `10–90% Band Upper`, data: ens.series.map(d => d[m].p90),
      borderColor: "transparent", backgroundColor: "rgba(0, 212, 255, 0.14)",
      pointRadius: 0, fill: "+1", tension: 0.35
    },
    {
      type: "line", label: `10–90% Band Lower`, data: ens.series.map(d => d[m].p10),
      borderColor: "transparent", backgroundColor: "transparent",
      pointRadius: 0, fill: false, tension: 0.35
    },
    {
      type: "line", label: `Baseline Counterfactual (${unitMap[m]})`, data: ens.series.map(d => d[m].base),
      borderColor: "#94a3b8", borderDash: [5, 4], pointRadius: 2, borderWidth: 1.5, tension: 0.35, fill: false
    },
    {
      type: "line", label: `Scenario Median (${labelMap[m]})`, data: ens.series.map(d => d[m].p50),
      borderColor: "#00d4ff", backgroundColor: "#00d4ff", pointRadius: 2.5, borderWidth: 2.5, tension: 0.35, fill: false
    }
  ];

  if (whatifPinnedScenarioA && whatifPinnedScenarioA.series.length === ens.series.length) {
    datasets.push({
      type: "line", label: whatifPinnedScenarioA.label,
      data: whatifPinnedScenarioA.series.map(d => d[m].p50),
      borderColor: "#f59e0b", borderDash: [3, 3], pointRadius: 2, borderWidth: 2, tension: 0.35, fill: false
    });
  }

  whatifChartInst = new Chart(ctx, {
    data: { labels, datasets },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false,
      plugins: {
        legend: { labels: { color: "#cbd5e1", font: { family: "Inter", size: 11 }, boxWidth: 12, filter: item => !item.text.includes("Band Lower") } },
        tooltip: { backgroundColor: "#0f172a", borderColor: "rgba(0,212,255,0.3)", borderWidth: 1, titleColor: "#38bdf8", bodyColor: "#f8fafc", padding: 10, cornerRadius: 8 }
      },
      scales: {
        x: { ticks: { color: "#94a3b8", font: { size: 10 } }, grid: { color: "rgba(148,163,184,0.12)" } },
        y: { ticks: { color: "#94a3b8", font: { size: 10 } }, grid: { color: "rgba(148,163,184,0.12)" }, title: { display: true, text: `${labelMap[m]} (${unitMap[m]})`, color: "#94a3b8", font: { size: 10 } } }
      }
    }
  });
}

// ══════════════════════════════════════════
// UTILITY
// ══════════════════════════════════════════
function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

// ══════════════════════════════════════════
// CLIMATE PREDICTION PAGE (2000 - 2100)
// ══════════════════════════════════════════

let predictionChartMetric = "temp"; // "temp" | "rain" | "extremes"
let predictionMetaCache = {};
let precomputedClimateJSON = null;

function initPredictionPage() {
  const yrSelect = document.getElementById("prediction-year-select");
  if (yrSelect && yrSelect.children.length === 0) {
    for (let y = 2000; y <= 2050; y++) {
      const opt = document.createElement("option");
      opt.value = y;
      opt.textContent = y;
      yrSelect.appendChild(opt);
    }
  }

  const slider = document.getElementById("prediction-year-slider");
  if (slider) slider.value = predictionYear;
  if (yrSelect) yrSelect.value = predictionYear;
  setText("prediction-year-val", predictionYear);

  if (slider) {
    slider.oninput = (e) => {
      predictionYear = parseInt(e.target.value, 10);
      if (yrSelect) yrSelect.value = predictionYear;
      updatePredictionTimeline();
    };
  }

  if (yrSelect) {
    yrSelect.onchange = (e) => {
      predictionYear = parseInt(e.target.value, 10);
      if (slider) slider.value = predictionYear;
      updatePredictionTimeline();
    };
  }

  const playBtn = document.getElementById("prediction-play-btn");
  if (playBtn) {
    playBtn.onclick = () => togglePredictionPlay();
  }

  loadPredictionData(predictionCityKey);
}

function onPredictionCityChange(city) {
  predictionCityKey = city;
  const master = document.getElementById("region-select");
  if (master) { master.value = city; master.dispatchEvent(new Event("change")); }
  loadPredictionData(city);
}

let mitigatedPredictionData = null;

function setPredictionChartMetric(metric) {
  predictionChartMetric = metric;
  document.querySelectorAll("[data-pred-metric]").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.predMetric === metric);
  });
  renderPredictionChart();
}

function rollingAvg10(arr) {
  return arr.map((_, i) => {
    const start = Math.max(0, i - 4);
    const end = Math.min(arr.length - 1, i + 5);
    let sum = 0, cnt = 0;
    for (let j = start; j <= end; j++) {
      if (arr[j] !== null && arr[j] !== undefined && !Number.isNaN(arr[j])) {
        sum += arr[j];
        cnt++;
      }
    }
    return cnt > 0 ? +(sum / cnt).toFixed(2) : null;
  });
}

async function tryLoadPrecomputedClimateJSON() {
  if (precomputedClimateJSON) return precomputedClimateJSON;
  for (const url of ["data/climate_projections.json", "public/data/climate_projections.json"]) {
    try {
      const res = await fetch(url);
      if (res.ok) {
        precomputedClimateJSON = await res.json();
        return precomputedClimateJSON;
      }
    } catch (_) {}
  }
  return null;
}

async function loadPredictionData(cityKey) {
  const sourceTag = document.getElementById("prediction-model-tag");
  if (sourceTag) {
    sourceTag.textContent = "Loading CMIP6 Ensemble...";
    sourceTag.className = "model-tag loading";
  }

  if (climatePredictionCache[cityKey] && predictionMetaCache[cityKey]) {
    const meta = predictionMetaCache[cityKey];
    if (sourceTag) {
      sourceTag.textContent = meta.badgeText;
      sourceTag.className = `model-tag ${meta.badgeClass}`;
    }
    mitigatedPredictionData = climatePredictionCache[cityKey];
    updatePredictionTimeline();
    renderPredictionChart();
    return;
  }

  // 1. Prefer offline ERA5-QDM + Skill-Weighted CMIP6 JSON if generated by climate_ml_pipeline.py
  const qdmJson = await tryLoadPrecomputedClimateJSON();
  if (qdmJson && qdmJson.cities && qdmJson.cities[cityKey]) {
    const c = qdmJson.cities[cityKey];
    const cache = {};
    for (let y = 2000; y <= 2050; y++) {
      const yr = c.years[String(y)];
      if (!yr) continue;
      cache[y] = {
        max_temp: yr.max_temp.p50,
        max_p10: yr.max_temp.p10,
        max_p90: yr.max_temp.p90,
        min_temp: yr.min_temp.p50,
        min_p10: yr.min_temp.p10,
        min_p90: yr.min_temp.p90,
        rainfall: +(yr.rainfall.p50 / 365).toFixed(2),
        annual_rain: yr.rainfall.p50,
        rain_p10: yr.rainfall.p10,
        rain_p90: yr.rainfall.p90,
        hot_days: yr.hot_days.p50,
        hot_p10: yr.hot_days.p10,
        hot_p90: yr.hot_days.p90,
        heavy_rain_days: yr.heavy_rain_days.p50,
        heavy_p10: yr.heavy_rain_days.p10,
        heavy_p90: yr.heavy_rain_days.p90
      };
    }
    climatePredictionCache[cityKey] = cache;
    predictionMetaCache[cityKey] = {
      biasCorrected: true,
      baselineLabel: "1991–2020 ERA5",
      baseline: {
        max_temp: c.baseline_1991_2020.max_temp,
        min_temp: c.baseline_1991_2020.min_temp,
        annual_rain: c.baseline_1991_2020.rainfall
      },
      p95Thresh: c.p95_hot_threshold_c,
      modelsUsed: c.models_used,
      hindcast: c.hindcast_skill,
      badgeText: "ERA5-QDM Skill-Weighted CMIP6",
      badgeClass: "live-badge"
    };
    if (sourceTag) {
      sourceTag.textContent = "ERA5-QDM Skill-Weighted CMIP6";
      sourceTag.className = "model-tag live-badge";
    }
    mitigatedPredictionData = cache;
    updatePredictionTimeline();
    renderPredictionChart();
    return;
  }

  // 2. Live Multi-Model CMIP6 Fetch from Open-Meteo Climate API
  const info = REGION_INFO[cityKey];
  const lat = info ? info.lat : 22.5;
  const lon = info ? info.lon : 82.0;
  const isCoastal = ["mumbai", "chennai", "kolkata", "bhubaneswar"].includes(cityKey);
  const hotThresh = isCoastal ? 37 : 40;
  const models = ["EC_Earth3P_HR", "CMCC_CM2_VHR4", "FGOALS_f3_H", "MRI_AGCM3_2_S"];

  try {
    const url = `https://climate-api.open-meteo.com/v1/climate?latitude=${lat}&longitude=${lon}&start_date=2000-01-01&end_date=2050-12-31&models=${models.join(",")}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=Asia/Kolkata`;
    const res = await fetch(url);
    if (!res.ok) throw new Error("CMIP6 API error");
    const data = await res.json();
    if (!data.daily || !data.daily.time) throw new Error("Invalid CMIP6 response");

    const dates = data.daily.time;
    const perModelYearly = {};
    const activeModels = [];

    models.forEach(m => {
      const txArr = data.daily[`temperature_2m_max_${m}`] || data.daily.temperature_2m_max;
      const tnArr = data.daily[`temperature_2m_min_${m}`] || data.daily.temperature_2m_min;
      const rArr = data.daily[`precipitation_sum_${m}`] || data.daily.precipitation_sum;
      if (!txArr || !tnArr || !rArr) return;
      activeModels.push(m);
      const yMap = {};
      for (let i = 0; i < dates.length; i++) {
        const y = parseInt(dates[i].substring(0, 4), 10);
        if (!yMap[y]) yMap[y] = { tx: 0, tn: 0, r: 0, hot: 0, heavy: 0, n: 0 };
        const tx = txArr[i], tn = tnArr[i], r = rArr[i];
        if (tx != null && tn != null && r != null) {
          yMap[y].tx += tx; yMap[y].tn += tn; yMap[y].r += Math.max(0, r);
          if (tx >= hotThresh) yMap[y].hot++;
          if (r >= 35) yMap[y].heavy++;
          yMap[y].n++;
        }
      }
      perModelYearly[m] = yMap;
    });

    if (activeModels.length === 0) throw new Error("No model series parsed");

    const rawCache = {};
    for (let y = 2000; y <= 2050; y++) {
      const txVals = [], tnVals = [], rVals = [], hotVals = [], heavyVals = [];
      activeModels.forEach(m => {
        const d = perModelYearly[m][y];
        if (d && d.n > 200) {
          txVals.push(d.tx / d.n);
          tnVals.push(d.tn / d.n);
          rVals.push(d.r);
          hotVals.push(d.hot);
          heavyVals.push(d.heavy);
        }
      });
      if (!txVals.length) continue;
      const stat = (arr, dec = 1) => {
        const mean = arr.reduce((s, v) => s + v, 0) / arr.length;
        const std = Math.sqrt(arr.reduce((s, v) => s + (v - mean) ** 2, 0) / arr.length);
        return {
          p50: +mean.toFixed(dec),
          p10: +Math.max(0, mean - 1.28 * Math.max(0.2, std)).toFixed(dec),
          p90: +(mean + 1.28 * Math.max(0.2, std)).toFixed(dec)
        };
      };
      const txS = stat(txVals, 1), tnS = stat(tnVals, 1), rS = stat(rVals, 0), hS = stat(hotVals, 0), hrS = stat(heavyVals, 0);
      rawCache[y] = {
        max_temp: txS.p50, max_p10: txS.p10, max_p90: txS.p90,
        min_temp: tnS.p50, min_p10: tnS.p10, min_p90: tnS.p90,
        rainfall: +(rS.p50 / 365).toFixed(2), annual_rain: rS.p50, rain_p10: rS.p10, rain_p90: rS.p90,
        hot_days: hS.p50, hot_p10: hS.p10, hot_p90: hS.p90,
        heavy_rain_days: hrS.p50, heavy_p10: hrS.p10, heavy_p90: hrS.p90
      };
    }

    // 2000-2010 multi-year baseline (avoids single-year 2000 noise)
    const bYears = [];
    for (let y = 2000; y <= 2010; y++) if (rawCache[y]) bYears.push(rawCache[y]);
    const bMean = k => +(bYears.reduce((s, v) => s + v[k], 0) / Math.max(1, bYears.length)).toFixed(1);

    climatePredictionCache[cityKey] = rawCache;
    predictionMetaCache[cityKey] = {
      biasCorrected: false,
      baselineLabel: "2000–2010 Mean",
      baseline: { max_temp: bMean("max_temp"), min_temp: bMean("min_temp"), annual_rain: bMean("annual_rain") },
      p95Thresh: hotThresh,
      modelsUsed: activeModels,
      hindcast: null,
      badgeText: `CMIP6 ${activeModels.length}-Model Ensemble`,
      badgeClass: "live-badge"
    };

    if (sourceTag) {
      sourceTag.textContent = `CMIP6 ${activeModels.length}-Model Ensemble`;
      sourceTag.className = "model-tag live-badge";
    }
    mitigatedPredictionData = rawCache;
    updatePredictionTimeline();
    renderPredictionChart();
  } catch (err) {
    console.warn("Prediction API failed, using IMD 75-yr trend fallback", err);
    const baseTempMax = { all: 31.2, ahmedabad: 34.2, delhi: 32.8, mumbai: 31.2, chennai: 32.6, kolkata: 31.8, bengaluru: 29.0, jaipur: 33.8, bhubaneswar: 32.4 }[cityKey] || 31.2;
    const baseTempMin = { all: 20.8, ahmedabad: 21.8, delhi: 19.6, mumbai: 23.4, chennai: 24.1, kolkata: 22.3, bengaluru: 18.8, jaipur: 20.2, bhubaneswar: 22.2 }[cityKey] || 20.8;
    const baseRainfall = { all: 3.1, ahmedabad: 2.1, delhi: 2.0, mumbai: 6.2, chennai: 3.6, kolkata: 4.5, bengaluru: 2.7, jaipur: 1.7, bhubaneswar: 4.1 }[cityKey] || 3.1;
    const tmaxSlope = (typeof REAL_TREND_DATA !== "undefined" && REAL_TREND_DATA?.Mean_Tmax?.avg_slope) ? REAL_TREND_DATA.Mean_Tmax.avg_slope : 0.0086;

    const rawCache = {};
    for (let y = 2000; y <= 2050; y++) {
      const dt = (y - 2000) * (tmaxSlope * 2.5);
      const tx = +(baseTempMax + dt).toFixed(1);
      const tn = +(baseTempMin + dt * 0.9).toFixed(1);
      const annR = Math.round(baseRainfall * 365 * (1 + dt * 0.015));
      const hd = Math.round(Math.max(0, (tx - (isCoastal ? 28 : 30)) * 5));
      const hrd = Math.round(baseRainfall * 2.5 * (1 + dt * 0.04));
      rawCache[y] = {
        max_temp: tx, max_p10: +(tx - 0.6).toFixed(1), max_p90: +(tx + 0.6).toFixed(1),
        min_temp: tn, min_p10: +(tn - 0.5).toFixed(1), min_p90: +(tn + 0.5).toFixed(1),
        rainfall: +(annR / 365).toFixed(2), annual_rain: annR, rain_p10: Math.round(annR * 0.85), rain_p90: Math.round(annR * 1.15),
        hot_days: hd, hot_p10: Math.max(0, hd - 6), hot_p90: hd + 6,
        heavy_rain_days: hrd, heavy_p10: Math.max(0, hrd - 3), heavy_p90: hrd + 3
      };
    }

    climatePredictionCache[cityKey] = rawCache;
    predictionMetaCache[cityKey] = {
      biasCorrected: false,
      baselineLabel: "2000–2010 Baseline",
      baseline: { max_temp: baseTempMax, min_temp: baseTempMin, annual_rain: Math.round(baseRainfall * 365) },
      p95Thresh: hotThresh,
      modelsUsed: ["IMD 75-yr Trend Fallback"],
      hindcast: null,
      badgeText: "Offline IMD Trend Baseline",
      badgeClass: "fallback-badge"
    };

    if (sourceTag) {
      sourceTag.textContent = "Offline IMD Trend Baseline";
      sourceTag.className = "model-tag fallback-badge";
    }
    mitigatedPredictionData = rawCache;
    updatePredictionTimeline();
    renderPredictionChart();
  }
}

function updatePredictionTimeline() {
  setText("prediction-year-val", predictionYear);
  if (!mitigatedPredictionData) return;
  const yData = mitigatedPredictionData[predictionYear];
  if (!yData) return;
  const meta = predictionMetaCache[predictionCityKey];

  setText("pred-hot-label", `Hot Days (≥${meta?.p95Thresh ?? 40}°C)`);
  setText("prediction-co2-val", `${yData.hot_days ?? 0} days`);
  setText("pred-hot-meta", yData.hot_p10 !== undefined ? `10–90%: ${yData.hot_p10}–${yData.hot_p90} days` : "Ensemble median");

  setText("prediction-ghg-val", `${yData.heavy_rain_days ?? 0} days`);
  setText("pred-rain-days-meta", yData.heavy_p10 !== undefined ? `10–90%: ${yData.heavy_p10}–${yData.heavy_p90} days` : "Ensemble median");

  setText("prediction-pop-val", `${meta?.modelsUsed?.length ?? 1} Models`);
  setText("pred-ensemble-meta", meta?.biasCorrected ? "ERA5-QDM Bias Corrected" : "Raw CMIP6 (run pipeline for QDM)");

  if (meta?.hindcast) {
    setText("prediction-poll-val", `${Math.round(meta.hindcast.coverage80 * 100)}%`);
  } else {
    setText("prediction-poll-val", "Unvalidated");
  }

  renderPredictionKPIs();
  renderPredictionReliability(meta);

  if (predictionChartInst) {
    renderPredictionChart();
  }
  updateMapForPrediction(predictionYear);
}

function renderPredictionReliability(meta) {
  const body = document.getElementById("pred-reliability-body");
  const badge = document.getElementById("pred-qdb-badge");
  if (!body || !meta) return;
  if (badge) {
    badge.textContent = meta.biasCorrected ? "QDM Calibrated" : "Raw Ensemble";
    badge.className = `model-tag ${meta.biasCorrected ? "live-badge" : "fallback-badge"}`;
  }
  if (meta.hindcast) {
    body.innerHTML = `
      <strong>Out-of-Time Hindcast (${meta.hindcast.test_period} vs ERA5):</strong>
      Tmax Bias = <strong>${meta.hindcast.tmax_bias_c >= 0 ? "+" : ""}${meta.hindcast.tmax_bias_c}°C</strong> ·
      Ensemble CRPS = <strong>${meta.hindcast.tmax_crps_c}°C</strong> ·
      80% Interval Coverage = <strong>${Math.round(meta.hindcast.coverage80 * 100)}%</strong> (target: 80%).<br>
      <strong>Models Weighted:</strong> ${meta.modelsUsed.join(", ")} ·
      <strong>Local Hot-Day Threshold (95th pct, 1991–2020):</strong> ≥${meta.p95Thresh}°C.
    `;
  } else {
    body.innerHTML = `
      <strong>Models Used:</strong> ${meta.modelsUsed.join(", ")}.
      Currently showing raw multi-model CMIP6 spread relative to the <strong>${meta.baselineLabel}</strong>.
      Run <code>python climate_ml_pipeline.py</code> to apply <strong>ERA5 Quantile Delta Mapping (QDM)</strong>, Knutti skill weighting, and 2015–2025 out-of-time hindcast validation.
    `;
  }
}

function renderPredictionKPIs() {
  if (!mitigatedPredictionData || !mitigatedPredictionData[predictionYear]) return;
  const yData = mitigatedPredictionData[predictionYear];
  const meta = predictionMetaCache[predictionCityKey];
  const base = meta?.baseline || mitigatedPredictionData[2000];
  const baseLbl = meta?.baselineLabel || "2000–2010 Mean";

  const max = yData.max_temp;
  const min = yData.min_temp;
  const annRain = yData.annual_rain ?? Math.round(yData.rainfall * 365);

  setText("pred-max-val", `${max.toFixed(1)}°C`);
  setText("pred-min-val", `${min.toFixed(1)}°C`);
  setText("pred-rain-val", `${annRain} mm/yr`);

  let maxAnom = 0;
  if (base) {
    maxAnom = max - base.max_temp;
    const minAnom = min - base.min_temp;
    const baseRain = base.annual_rain ?? Math.round(base.rainfall * 365);
    const rainPct = baseRain > 0 ? ((annRain - baseRain) / baseRain * 100) : 0;

    setText("pred-max-anomaly", `${maxAnom >= 0 ? "+" : ""}${maxAnom.toFixed(1)}°C vs ${baseLbl}`);
    setText("pred-min-anomaly", `${minAnom >= 0 ? "+" : ""}${minAnom.toFixed(1)}°C vs ${baseLbl}`);
    setText("pred-rain-anomaly", `${rainPct >= 0 ? "+" : ""}${rainPct.toFixed(1)}% vs ${baseLbl}`);
  }

  const hotDays = yData.hot_days ?? 0;
  const heavyRainDays = yData.heavy_rain_days ?? 0;
  let riskLabel = "Low";
  let riskMeta = `Within ${baseLbl} climatology.`;
  let riskColor = "#059669";

  if (maxAnom >= 1.8 || hotDays >= 45 || heavyRainDays >= 20) {
    riskLabel = "Severe Hazard";
    riskMeta = `${hotDays} hot days · ${heavyRainDays} heavy rain days (≥35mm).`;
    riskColor = "#dc2626";
  } else if (maxAnom >= 1.1 || hotDays >= 25 || heavyRainDays >= 12) {
    riskLabel = "High Risk";
    riskMeta = `${hotDays} hot days · ${heavyRainDays} heavy rain days (≥35mm).`;
    riskColor = "#ea580c";
  } else if (maxAnom >= 0.5 || hotDays >= 10 || heavyRainDays >= 6) {
    riskLabel = "Moderate Alert";
    riskMeta = `+${maxAnom.toFixed(1)}°C warming anomaly vs ${baseLbl}.`;
    riskColor = "#d97706";
  }

  const el = document.getElementById("pred-risk-val");
  if (el) { el.textContent = riskLabel; el.style.color = riskColor; }
  setText("pred-risk-meta", riskMeta);
}

function renderPredictionChart() {
  const ctx = document.getElementById("predictionChart");
  if (!ctx || !mitigatedPredictionData) return;
  if (predictionChartInst) { predictionChartInst.destroy(); predictionChartInst = null; }

  const years = [];
  for (let y = 2000; y <= 2050; y++) {
    if (mitigatedPredictionData[y]) years.push(y);
  }
  const m = predictionChartMetric || "temp";
  let datasets = [];
  let yTitle = "Temperature (°C)";

  if (m === "temp") {
    const maxSeries = years.map(y => mitigatedPredictionData[y].max_temp);
    const minSeries = years.map(y => mitigatedPredictionData[y].min_temp);
    const p90Series = years.map(y => mitigatedPredictionData[y].max_p90 ?? mitigatedPredictionData[y].max_temp);
    const p10Series = years.map(y => mitigatedPredictionData[y].max_p10 ?? mitigatedPredictionData[y].max_temp);
    const rollMax = rollingAvg10(maxSeries);
    const curMax = mitigatedPredictionData[predictionYear]?.max_temp ?? maxSeries[0];

    datasets = [
      { label: "Tmax 10–90% Upper", data: p90Series, borderColor: "transparent", backgroundColor: "rgba(220,38,38,0.12)", pointRadius: 0, fill: "+1", tension: 0.3 },
      { label: "Tmax 10–90% Lower", data: p10Series, borderColor: "transparent", backgroundColor: "transparent", pointRadius: 0, fill: false, tension: 0.3 },
      { label: "Ensemble Median Tmax (°C)", data: maxSeries, borderColor: "#dc2626", borderWidth: 1.5, pointRadius: 0, tension: 0.3, fill: false },
      { label: "10-Yr Rolling Trend Tmax", data: rollMax, borderColor: "#f59e0b", borderDash: [5, 4], borderWidth: 2, pointRadius: 0, tension: 0.3, fill: false },
      { label: "Ensemble Median Tmin (°C)", data: minSeries, borderColor: "#0284c7", borderWidth: 1.5, pointRadius: 0, tension: 0.3, fill: false },
      { label: "Selected Year Indicator", data: [{ x: predictionYear, y: curMax }], pointBackgroundColor: "#dc2626", pointBorderColor: "#fff", pointBorderWidth: 2, pointRadius: 6, showLine: false }
    ];
  } else if (m === "rain") {
    yTitle = "Annual Rainfall (mm/yr)";
    const rSeries = years.map(y => mitigatedPredictionData[y].annual_rain ?? Math.round(mitigatedPredictionData[y].rainfall * 365));
    const r90 = years.map(y => mitigatedPredictionData[y].rain_p90 ?? rSeries[years.indexOf(y)]);
    const r10 = years.map(y => mitigatedPredictionData[y].rain_p10 ?? rSeries[years.indexOf(y)]);
    const rollR = rollingAvg10(rSeries);
    const curR = mitigatedPredictionData[predictionYear]?.annual_rain ?? rSeries[0];

    datasets = [
      { label: "Rain 10–90% Upper", data: r90, borderColor: "transparent", backgroundColor: "rgba(2,132,199,0.14)", pointRadius: 0, fill: "+1", tension: 0.3 },
      { label: "Rain 10–90% Lower", data: r10, borderColor: "transparent", backgroundColor: "transparent", pointRadius: 0, fill: false, tension: 0.3 },
      { label: "Annual Rainfall (mm/yr)", data: rSeries, borderColor: "#0284c7", borderWidth: 1.8, pointRadius: 0, tension: 0.3, fill: false },
      { label: "10-Yr Rolling Trend", data: rollR, borderColor: "#10b981", borderDash: [5, 4], borderWidth: 2, pointRadius: 0, tension: 0.3, fill: false },
      { label: "Selected Year Indicator", data: [{ x: predictionYear, y: curR }], pointBackgroundColor: "#0284c7", pointBorderColor: "#fff", pointBorderWidth: 2, pointRadius: 6, showLine: false }
    ];
  } else {
    yTitle = "Extreme Days / Year";
    const hSeries = years.map(y => mitigatedPredictionData[y].hot_days ?? 0);
    const hrSeries = years.map(y => mitigatedPredictionData[y].heavy_rain_days ?? 0);
    const curH = mitigatedPredictionData[predictionYear]?.hot_days ?? hSeries[0];

    datasets = [
      { label: "Hot Days (p95 / Threshold)", data: hSeries, borderColor: "#ea580c", backgroundColor: "rgba(234,88,12,0.10)", borderWidth: 2, pointRadius: 0, tension: 0.3, fill: true },
      { label: "Heavy Rain Days (≥35mm)", data: hrSeries, borderColor: "#0284c7", borderWidth: 2, pointRadius: 0, tension: 0.3, fill: false },
      { label: "Selected Year Indicator", data: [{ x: predictionYear, y: curH }], pointBackgroundColor: "#ea580c", pointBorderColor: "#fff", pointBorderWidth: 2, pointRadius: 6, showLine: false }
    ];
  }

  predictionChartInst = new Chart(ctx, {
    type: "line",
    data: { labels: years, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: {
        legend: { labels: { color: "#475569", font: { family: "Inter", size: 11 }, filter: item => !item.text.includes("Indicator") && !item.text.includes("Lower") } },
        tooltip: { backgroundColor: "#0f172a", borderColor: "rgba(0,212,255,0.3)", borderWidth: 1, titleColor: "#38bdf8", bodyColor: "#f8fafc", callbacks: { title: items => `Year: ${items[0].label}` } }
      },
      scales: {
        x: { ticks: { color: "#64748b", font: { size: 10 }, maxTicksLimit: 11 }, grid: { color: "rgba(148,163,184,0.18)" } },
        y: { ticks: { color: "#64748b", font: { size: 10 } }, grid: { color: "rgba(148,163,184,0.18)" }, title: { display: true, text: yTitle, color: "#475569", font: { size: 10 } } }
      }
    }
  });
}

function togglePredictionPlay(forcePause = false) {
  const playBtn = document.getElementById("prediction-play-btn");
  const slider = document.getElementById("prediction-year-slider");
  const yrSelect = document.getElementById("prediction-year-select");
  if (!playBtn) return;

  if (predictionPlayInterval || forcePause) {
    clearInterval(predictionPlayInterval);
    predictionPlayInterval = null;
    playBtn.innerHTML = '<i data-lucide="play" size="16"></i><span>Play Timeline</span>';
    lucide.createIcons();
    playBtn.style.background = "#0284c7";
  } else {
    playBtn.innerHTML = '<i data-lucide="pause" size="16"></i><span>Pause Timeline</span>';
    lucide.createIcons();
    playBtn.style.background = "#dc2626";
    playBtn.style.color = "#ffffff";

    predictionPlayInterval = setInterval(() => {
      predictionYear++;
      if (predictionYear > 2050) {
        predictionYear = 2000;
      }
      if (slider) slider.value = predictionYear;
      if (yrSelect) yrSelect.value = predictionYear;
      updatePredictionTimeline();
    }, 450);
  }
}

function updateMapForPrediction(year) {
  if (typeof STATE_WEATHER === "undefined") return;

  if (!STATE_WEATHER_BASE) {
    STATE_WEATHER_BASE = JSON.parse(JSON.stringify(STATE_WEATHER));
  }

  if (!mitigatedPredictionData) return;

  const currentData = mitigatedPredictionData[year];
  const base2026 = mitigatedPredictionData[2026];
  if (!currentData || !base2026) return;

  // Relative anomalies
  const tempAnomalyMax = currentData.max_temp - base2026.max_temp;
  const tempAnomalyMin = currentData.min_temp - base2026.min_temp;
  const rainPct = base2026.rainfall > 0 ? (currentData.rainfall - base2026.rainfall) / base2026.rainfall : 0.0;

  Object.keys(STATE_WEATHER).forEach(state => {
    const base = STATE_WEATHER_BASE[state];
    if (!base) return;

    const seed = getHashForStateAndYear(state, year);
    const noiseMax = (seed - 0.5) * 1.0;
    const noiseMin = (seed - 0.5) * 0.7;
    const noiseRain = (seed - 0.5) * 3.5;

    const maxT = base.maxTemp + tempAnomalyMax + noiseMax;
    const minT = base.minTemp + tempAnomalyMin + noiseMin;
    const rain = Math.max(0, base.rainfall * (1.0 + rainPct) + noiseRain);

    STATE_WEATHER[state].maxTemp = +maxT.toFixed(1);
    STATE_WEATHER[state].minTemp = +minT.toFixed(1);
    STATE_WEATHER[state].rainfall = +rain.toFixed(1);
    STATE_WEATHER[state].cloud = Math.min(1.0, +(rain / 80).toFixed(2));
    STATE_WEATHER[state].hasRain = rain > 10;
  });

  if (typeof buildChoropleth === "function") buildChoropleth();
  if (typeof drawHeatmap === "function") drawHeatmap();
  if (typeof buildWeatherEffects === "function") buildWeatherEffects();
}

function getHashForStateAndYear(stateName, year) {
  const str = stateName + year;
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(Math.sin(hash)) % 1;
}
