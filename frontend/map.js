/* Leaflet map for operational point forecasts and research overlays. */

// ── GLOBALS ────────────────────────────────────────────────────
let map = null;
let currentLayer = "max_temp";
let indiaGeoData = null;
let choroplethLayer = null;   // Leaflet GeoJSON layer (fills state polygons)
let wxCanvas = null;   // Animated weather canvas
let wxCtx = null;
let hmCanvas = null;   // Continuous heatmap canvas
let hmCtx = null;
let animId = null;
let mapCtr = null;
let _hmThrottleTimer = null;   // throttle handle for heatmap redraws
let _wxThrottleTimer = null;   // throttle handle for weather rebuilds
let _cachedZoomFactor = 1;     // cached per-frame zoom factor
let _isMapMoving = false;      // true during zoom/pan — animation paused for smoothness
let _lastFrameTime = 0;        // for delta-time animation

// Load cloud image asset
const cloudImg = new Image();
cloudImg.src = "cloud.png";
let cloudImgLoaded = false;
cloudImg.onload = () => {
  cloudImgLoaded = true;
  if (typeof drawStaticClouds === "function") drawStaticClouds();
};

// Higher resolution offscreen canvas for smooth heatmap
const offscreenCanvas = document.createElement("canvas");
offscreenCanvas.width = 200;
offscreenCanvas.height = 160;
const offscreenCtx = offscreenCanvas.getContext("2d", { willReadFrequently: true });

let clouds = [], rain = [];

// ═══════════════════════════════════════════════════════════════
//  SAMPLE STATE DATA
// ═══════════════════════════════════════════════════════════════
const STATE_WEATHER = {
  // name                       maxT  minT  rain  cloud  hasRain hasWind
  "Jammu & Kashmir": { maxTemp: 22, minTemp: 10, rainfall: 8, cloud: 0.22, hasRain: false, hasWind: false },
  "Himachal Pradesh": { maxTemp: 27, minTemp: 14, rainfall: 15, cloud: 0.33, hasRain: false, hasWind: false },
  "Uttarakhand": { maxTemp: 29, minTemp: 17, rainfall: 22, cloud: 0.44, hasRain: false, hasWind: false },
  "Punjab": { maxTemp: 40, minTemp: 27, rainfall: 3, cloud: 0.08, hasRain: false, hasWind: false },
  "Haryana": { maxTemp: 42, minTemp: 28, rainfall: 2, cloud: 0.06, hasRain: false, hasWind: false },
  "NCT of Delhi": { maxTemp: 43, minTemp: 29, rainfall: 1, cloud: 0.07, hasRain: false, hasWind: false },
  "Rajasthan": { maxTemp: 46, minTemp: 31, rainfall: 0, cloud: 0.03, hasRain: false, hasWind: false },
  "Uttar Pradesh": { maxTemp: 39, minTemp: 27, rainfall: 8, cloud: 0.22, hasRain: false, hasWind: false },
  "Bihar": { maxTemp: 37, minTemp: 26, rainfall: 18, cloud: 0.33, hasRain: false, hasWind: false },
  "Jharkhand": { maxTemp: 35, minTemp: 24, rainfall: 32, cloud: 0.50, hasRain: true, hasWind: true },
  "Madhya Pradesh": { maxTemp: 40, minTemp: 26, rainfall: 12, cloud: 0.25, hasRain: false, hasWind: false },
  "Chhattisgarh": { maxTemp: 36, minTemp: 24, rainfall: 38, cloud: 0.52, hasRain: true, hasWind: true },
  "West Bengal": { maxTemp: 33, minTemp: 25, rainfall: 48, cloud: 0.62, hasRain: true, hasWind: true },
  "Orissa": { maxTemp: 35, minTemp: 25, rainfall: 42, cloud: 0.57, hasRain: true, hasWind: true },
  "Assam": { maxTemp: 30, minTemp: 22, rainfall: 92, cloud: 0.92, hasRain: true, hasWind: true },
  "Meghalaya": { maxTemp: 24, minTemp: 17, rainfall: 98, cloud: 0.93, hasRain: true, hasWind: true },
  "Nagaland": { maxTemp: 26, minTemp: 18, rainfall: 76, cloud: 0.82, hasRain: true, hasWind: true },
  "Manipur": { maxTemp: 26, minTemp: 18, rainfall: 70, cloud: 0.78, hasRain: true, hasWind: true },
  "Mizoram": { maxTemp: 26, minTemp: 18, rainfall: 72, cloud: 0.79, hasRain: true, hasWind: true },
  "Tripura": { maxTemp: 30, minTemp: 22, rainfall: 65, cloud: 0.74, hasRain: true, hasWind: true },
  "Arunachal Pradesh": { maxTemp: 22, minTemp: 14, rainfall: 58, cloud: 0.70, hasRain: true, hasWind: true },
  "Sikkim": { maxTemp: 20, minTemp: 12, rainfall: 55, cloud: 0.68, hasRain: true, hasWind: true },
  "Gujarat": { maxTemp: 32, minTemp: 26, rainfall: 18, cloud: 0.55, hasRain: true, hasWind: true },
  "Maharashtra": { maxTemp: 32, minTemp: 23, rainfall: 72, cloud: 0.80, hasRain: true, hasWind: true },
  "Goa": { maxTemp: 30, minTemp: 23, rainfall: 88, cloud: 0.89, hasRain: true, hasWind: true },
  "Karnataka": { maxTemp: 31, minTemp: 22, rainfall: 75, cloud: 0.82, hasRain: true, hasWind: true },
  "Kerala": { maxTemp: 28, minTemp: 22, rainfall: 98, cloud: 0.95, hasRain: true, hasWind: true },
  "Tamil Nadu": { maxTemp: 37, minTemp: 27, rainfall: 20, cloud: 0.33, hasRain: false, hasWind: false },
  "Andhra Pradesh": { maxTemp: 37, minTemp: 25, rainfall: 24, cloud: 0.40, hasRain: false, hasWind: false },
  "Telangana": { maxTemp: 39, minTemp: 25, rainfall: 16, cloud: 0.28, hasRain: false, hasWind: false },
  "Andaman & Nicobar Island": { maxTemp: 30, minTemp: 24, rainfall: 68, cloud: 0.76, hasRain: true, hasWind: true },
  "Lakshadweep": { maxTemp: 29, minTemp: 24, rainfall: 74, cloud: 0.79, hasRain: true, hasWind: true },
  "Chandigarh": { maxTemp: 40, minTemp: 27, rainfall: 3, cloud: 0.08, hasRain: false, hasWind: false },
  "Puducherry": { maxTemp: 36, minTemp: 26, rainfall: 22, cloud: 0.35, hasRain: false, hasWind: false },
  "Dadra & Nagar Haveli": { maxTemp: 38, minTemp: 25, rainfall: 45, cloud: 0.60, hasRain: true, hasWind: true },
  "Daman & Diu": { maxTemp: 38, minTemp: 25, rainfall: 40, cloud: 0.55, hasRain: true, hasWind: true },
};
const STATE_FALLBACK = { maxTemp: 35, minTemp: 24, rainfall: 15, cloud: 0.30, hasRain: false, hasWind: false };

const STATE_CENTERS = {
  "Jammu & Kashmir": [34.0, 76.5], "Himachal Pradesh": [31.8, 77.1],
  "Ladakh": [34.15, 77.58], "Puducherry": [11.94, 79.81],
  "Uttarakhand": [30.3, 79.0], "Punjab": [31.0, 75.3],
  "Haryana": [29.0, 76.0], "NCT of Delhi": [28.7, 77.1],
  "Rajasthan": [27.0, 73.5], "Uttar Pradesh": [26.5, 80.5],
  "Bihar": [25.5, 85.5], "Jharkhand": [23.5, 85.3],
  "Madhya Pradesh": [23.5, 77.0], "Chhattisgarh": [21.5, 81.5],
  "West Bengal": [23.0, 87.5], "Orissa": [20.5, 84.3],
  "Assam": [26.2, 92.5], "Meghalaya": [25.3, 91.3],
  "Nagaland": [26.0, 94.3], "Manipur": [24.5, 93.8],
  "Mizoram": [23.5, 92.8], "Tripura": [23.8, 91.8],
  "Arunachal Pradesh": [28.0, 94.5], "Sikkim": [27.5, 88.5],
  "Gujarat": [22.5, 71.5], "Maharashtra": [19.0, 75.5],
  "Goa": [15.4, 74.0], "Karnataka": [14.5, 75.5],
  "Kerala": [10.5, 76.0], "Tamil Nadu": [11.0, 78.5],
  "Andhra Pradesh": [16.0, 79.5], "Telangana": [17.5, 79.0],
  "Andaman & Nicobar Island": [11.5, 92.7],
  "Lakshadweep": [9.5, 72.5], "Chandigarh": [30.7, 76.8],
  "Dadra & Nagar Haveli": [20.2, 73.0], "Daman & Diu": [20.4, 72.8],
};

function mapStateName(feature) {
  const rawName = feature.properties.STNAME_SH || feature.properties.STNAME || feature.properties.NAME_1 || feature.properties.ST_NM || "";
  let name = rawName.trim();

  if (name === "Odisha") name = "Orissa";
  if (name === "Delhi") name = "NCT of Delhi";
  if (name === "Andaman & Nicobar") name = "Andaman & Nicobar Island";
  return name;
}

function getStateData(feature) {
  return STATE_WEATHER[mapStateName(feature)] || STATE_FALLBACK;
}

function getLayerValue(data) {
  if (currentLayer === "min_temp") return data.minTemp;
  if (currentLayer === "rainfall") return data.rainfall;
  return data.maxTemp;
}

function scaleColor(val, scale) {
  const t = scale.min === scale.max ? 0.5 : Math.max(0, Math.min(1, (val - scale.min) / (scale.max - scale.min)));
  const N = scale.stops.length;
  const pos = t * (N - 1);
  const lo = Math.min(Math.floor(pos), N - 2);
  const frac = pos - lo;
  const A = hexToRgb(scale.stops[lo]);
  const B = hexToRgb(scale.stops[lo + 1]);
  return `rgb(${Math.round(A.r + (B.r - A.r) * frac)},${Math.round(A.g + (B.g - A.g) * frac)},${Math.round(A.b + (B.b - A.b) * frac)})`;
}

// ── HEATMAP OVERLAY & IDW INTERPOLATION ─────────────────────────
function getStateValue(stateName, layer) {
  const data = STATE_WEATHER[stateName] || STATE_FALLBACK;
  if (layer === "min_temp") return data.minTemp;
  if (layer === "rainfall") return data.rainfall;
  return data.maxTemp;
}

function getRGBColor(value, scale) {
  const { min, max, stops } = scale;
  const t = Math.max(0, Math.min(1, (value - min) / (max - min)));
  const idx = t * (stops.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.min(lo + 1, stops.length - 1);
  const frac = idx - lo;

  const c1 = hexToRgb(stops[lo]);
  const c2 = hexToRgb(stops[hi]);
  return {
    r: Math.round(c1.r + (c2.r - c1.r) * frac),
    g: Math.round(c1.g + (c2.g - c1.g) * frac),
    b: Math.round(c1.b + (c2.b - c1.b) * frac)
  };
}

function interpolateValue(lat, lon, layer) {
  let totalWeight = 0;
  let weightedSum = 0;

  for (const [stateName, center] of Object.entries(STATE_CENTERS)) {
    const val = getStateValue(stateName, layer);
    const dLat = lat - center[0];
    const dLon = lon - center[1];
    const distSq = dLat * dLat + dLon * dLon;

    if (distSq < 0.0001) {
      return val;
    }

    const weight = 1 / distSq;
    weightedSum += val * weight;
    totalWeight += weight;
  }

  return totalWeight > 0 ? weightedSum / totalWeight : 0;
}

function drawGeoJsonPath(ctx, project = point => map.latLngToContainerPoint(point)) {
  if (!indiaGeoData) return;

  ctx.beginPath();
  indiaGeoData.features.forEach(feature => {
    const geom = feature.geometry;
    if (!geom) return;

    if (geom.type === "Polygon") {
      drawPolygon(ctx, geom.coordinates, project);
    } else if (geom.type === "MultiPolygon") {
      geom.coordinates.forEach(polyCoords => {
        drawPolygon(ctx, polyCoords, project);
      });
    }
  });
}

function drawPolygon(ctx, rings, project) {
  rings.forEach(ring => {
    if (ring.length < 3) return;

    const p0 = project([ring[0][1], ring[0][0]]);
    ctx.moveTo(p0.x, p0.y);

    for (let i = 1; i < ring.length; i++) {
      const p = project([ring[i][1], ring[i][0]]);
      ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
  });
}

// ── GAUSSIAN BLUR for smooth contour heatmap ──────────────────
function gaussianBlurImageData(imgData, w, h, radius) {
  const pixels = imgData.data;
  const tempData = new Uint8ClampedArray(pixels.length);

  const kernel = buildGaussianKernel(radius);
  const kLen = kernel.length;
  const kHalf = Math.floor(kLen / 2);

  // Horizontal pass
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let k = 0; k < kLen; k++) {
        const sx = Math.min(w - 1, Math.max(0, x + k - kHalf));
        const idx = (y * w + sx) * 4;
        const weight = kernel[k];
        r += pixels[idx] * weight;
        g += pixels[idx + 1] * weight;
        b += pixels[idx + 2] * weight;
        a += pixels[idx + 3] * weight;
      }
      const dIdx = (y * w + x) * 4;
      tempData[dIdx] = r;
      tempData[dIdx + 1] = g;
      tempData[dIdx + 2] = b;
      tempData[dIdx + 3] = a;
    }
  }

  // Vertical pass
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let k = 0; k < kLen; k++) {
        const sy = Math.min(h - 1, Math.max(0, y + k - kHalf));
        const idx = (sy * w + x) * 4;
        const weight = kernel[k];
        r += tempData[idx] * weight;
        g += tempData[idx + 1] * weight;
        b += tempData[idx + 2] * weight;
        a += tempData[idx + 3] * weight;
      }
      const dIdx = (y * w + x) * 4;
      pixels[dIdx] = r;
      pixels[dIdx + 1] = g;
      pixels[dIdx + 2] = b;
      pixels[dIdx + 3] = a;
    }
  }
}

function buildGaussianKernel(radius) {
  const sigma = radius / 2;
  const size = radius * 2 + 1;
  const kernel = new Float32Array(size);
  let sum = 0;
  for (let i = 0; i < size; i++) {
    const x = i - radius;
    kernel[i] = Math.exp(-(x * x) / (2 * sigma * sigma));
    sum += kernel[i];
  }
  for (let i = 0; i < size; i++) kernel[i] /= sum;
  return kernel;
}

function initHeatmapCanvas() {
  hmCanvas = document.createElement("canvas");
  hmCanvas.id = "heatmap-canvas";
  hmCanvas.style.cssText = `
    position:absolute; top:0; left:0;
    width:100%; height:100%;
    pointer-events:none; z-index:410;
  `;
  mapCtr.appendChild(hmCanvas);
  hmCtx = hmCanvas.getContext("2d");

  const resize = () => {
    if (!mapCtr) return;
    const w = mapCtr.offsetWidth || mapCtr.clientWidth;
    const h = mapCtr.offsetHeight || mapCtr.clientHeight;
    if (w > 0 && h > 0 && (hmCanvas.width !== w || hmCanvas.height !== h)) {
      hmCanvas.width = w;
      hmCanvas.height = h;
      drawHeatmap();
    }
  };
  window._resizeHeatmapCanvas = resize;
  resize();

  if (window.ResizeObserver && mapCtr) {
    const ro = new ResizeObserver(() => {
      resize();
    });
    ro.observe(mapCtr);
  }

  window.addEventListener("resize", resize);
  if (map.whenReady) {
    map.whenReady(() => {
      resize();
      drawHeatmap();
    });
  }

  map.on("movestart zoomstart", () => {
    if (hmCanvas) hmCanvas.style.opacity = "0";
  });

  const scheduleHeatmapRedraw = () => {
    if (_hmThrottleTimer) clearTimeout(_hmThrottleTimer);
    _hmThrottleTimer = setTimeout(() => {
      _hmThrottleTimer = null;
      drawHeatmap();
      if (hmCanvas) hmCanvas.style.opacity = "1";
    }, 30);
  };
  map.on("moveend zoomend viewreset", scheduleHeatmapRedraw);
}

function drawHeatmap() {
  if (!hmCtx || !hmCanvas || !map || !indiaGeoData || !mapCtr || isOperationalMap()) return;

  const w = mapCtr.offsetWidth || mapCtr.clientWidth;
  const h = mapCtr.offsetHeight || mapCtr.clientHeight;
  if (w <= 0 || h <= 0) return;

  if (hmCanvas.width !== w || hmCanvas.height !== h) {
    hmCanvas.width = w;
    hmCanvas.height = h;
  }

  const width = hmCanvas.width;
  const height = hmCanvas.height;
  if (width <= 0 || height <= 0) return;
  hmCtx.clearRect(0, 0, width, height);

  const bounds = map.getBounds();
  const sw = bounds.getSouthWest();
  const ne = bounds.getNorthEast();

  const latMin = sw.lat;
  const latMax = ne.lat;
  const lonMin = sw.lng;
  const lonMax = ne.lng;

  const gw = offscreenCanvas.width;
  const gh = offscreenCanvas.height;
  const imgData = offscreenCtx.createImageData(gw, gh);
  const data = imgData.data;

  const scale = COLOR_SCALES[currentLayer];

  for (let y = 0; y < gh; y++) {
    const lat = latMax - (y / (gh - 1)) * (latMax - latMin);
    for (let x = 0; x < gw; x++) {
      const lon = lonMin + (x / (gw - 1)) * (lonMax - lonMin);

      const val = interpolateValue(lat, lon, currentLayer);
      const color = getRGBColor(val, scale);

      const idx = (y * gw + x) * 4;
      data[idx] = color.r;
      data[idx + 1] = color.g;
      data[idx + 2] = color.b;
      data[idx + 3] = 165;
    }
  }

  gaussianBlurImageData(imgData, gw, gh, 3);
  gaussianBlurImageData(imgData, gw, gh, 2);

  offscreenCtx.putImageData(imgData, 0, 0);

  hmCtx.save();
  drawGeoJsonPath(hmCtx);
  hmCtx.clip("evenodd");

  // Pass 1: Natural Multiply Terrain Bake (bakes temperature colors into mountain ridges & satellite landmass)
  hmCtx.filter = "blur(2px)";
  hmCtx.globalCompositeOperation = "multiply";
  hmCtx.globalAlpha = 0.90;
  hmCtx.drawImage(offscreenCanvas, 0, 0, width, height);

  // Pass 2: Natural Overlay Shading (highlights mountain peaks, deserts & valleys)
  hmCtx.globalCompositeOperation = "overlay";
  hmCtx.globalAlpha = 0.65;
  hmCtx.drawImage(offscreenCanvas, 0, 0, width, height);

  hmCtx.filter = "none";
  hmCtx.globalCompositeOperation = "source-over";
  hmCtx.globalAlpha = 1.0;
  hmCtx.restore();

  // Pass 3: CRISP 100% VISIBLE STATE BOUNDARY OVERLAY STROKE
  hmCtx.save();
  drawGeoJsonPath(hmCtx);
  hmCtx.strokeStyle = "rgba(15, 23, 42, 0.95)";
  hmCtx.lineWidth = 0.5;
  hmCtx.stroke();
  hmCtx.restore();
}

// ═══════════════════════════════════════════════════════════════
//  PREMIUM VISUAL SKIN
//  Chrome/UI polish (tooltip, HUD, legend, sonar, ocean labels,
//  vignette) now lives in styles.css alongside the rest of the
//  design system — see the "MAP PANEL" and "HOT ZONE GLOW" sections
//  there. This function is intentionally a no-op so map.js never
//  fights the real stylesheet with duplicate/!important rules.
// ═══════════════════════════════════════════════════════════════
function injectPremiumStyles() { /* styling now owned by styles.css */ }

function addOceanLabels() {
  if (!map) return;
  const labels = [
    { name: "ARABIAN SEA", coords: [15.0, 66.5] },
    { name: "BAY OF BENGAL", coords: [15.0, 89.5] },
    { name: "INDIAN OCEAN", coords: [5.0, 78.5] }
  ];
  labels.forEach(l => {
    L.marker(l.coords, {
      icon: L.divIcon({
        className: "ocean-label",
        html: l.name,
        iconSize: [200, 30],
        iconAnchor: [100, 15]
      }),
      interactive: false
    }).addTo(map);
  });
}

// ═══════════════════════════════════════════════════════════════
//  INIT MAP
// ═══════════════════════════════════════════════════════════════
function initMap() {
  injectPremiumStyles();
  mapCtr = document.getElementById("india-map");
  const r = REGION_INFO["all"];

  map = L.map("india-map", {
    center: [r.lat, r.lon], zoom: r.zoom,
    preferCanvas: true,
    zoomControl: true, attributionControl: true,
    zoomAnimation: true,
    fadeAnimation: true,
    markerZoomAnimation: true,
    inertia: true,
    inertiaDeceleration: 3000,
    zoomSnap: 0.25,
    zoomDelta: 0.5,
    scrollWheelZoom: false,
    wheelPxPerZoomLevel: 90,
    minZoom: 4, maxZoom: 12,
  });

  // Space Satellite Imagery Basemap (Esri World Imagery — HD Ocean & Terrain View)
  L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
    attribution: "Esri World Imagery | Climate Digital Twin",
    maxZoom: 19,
  }).addTo(map);

  initWeatherCanvas();
  initHeatmapCanvas();
  initOperationalMapMarkers();
  if (WEATHER_STATE.location) markOperationalLocation(WEATHER_STATE.location, "boot");
  map.on("keydown", event => { if (event.originalEvent.key === "Escape") hideMapWeatherTooltip(); });
  new ResizeObserver(() => map.invalidateSize({ pan: false })).observe(mapCtr);

  loadIndiaBoundaries();

  // Esri Reference Labels overlay (no API key required)
  map.createPane("mapReferenceLabels").style.cssText = "z-index: 460; pointer-events: none";
  L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}", {
    maxZoom: 19,
    pane: "mapReferenceLabels",
  }).addTo(map);

  addOceanLabels();

  map.on("zoomstart movestart", () => {
    _isMapMoving = true;
    if (animId) { cancelAnimationFrame(animId); animId = null; }
  });

  map.on("zoomend moveend", () => {
    _isMapMoving = false;
    syncOperationalMapMarkers();
    const throttledBuildWx = () => {
      if (_wxThrottleTimer) clearTimeout(_wxThrottleTimer);
      _wxThrottleTimer = setTimeout(() => {
        _wxThrottleTimer = null;
        if (isOperationalMap()) drawOperationalClouds();
        else { buildWeatherEffects(); startAnim(); }
      }, 80);
    };
    throttledBuildWx();
  });
}

const operationalMarkers = new Map();
let selectedMarker;
let tooltipTarget;
const featuredMapCities = new Set([
  "pune", "ahmedabad", "mumbai", "delhi", "bengaluru", "chennai", "hyderabad",
  "kolkata", "jaipur", "nagpur", "solapur"
]);

function isOperationalMap() {
  return currentPage === "dashboard" || currentPage === "forecast" ||
    (currentPage === "whatif" && whatifMapMode === "live");
}

let mapGeometryStatus = "idle";
let mapGeometryRequest;

function loadIndiaBoundaries() {
  if (!map || mapGeometryRequest || mapGeometryStatus === "ready") return;
  mapGeometryStatus = "loading";
  mapGeometryRequest = (async () => {
    try {
      const response = await fetch("india.geojson", { signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const geo = await response.json();
      const bounds = L.geoJSON(geo).getBounds();
      if (!bounds.isValid()) throw new Error("No valid India boundary coordinates.");
      indiaGeoData = geo;
      spatialForecastBounds = bounds;
      mapGeometryStatus = "ready";
    } catch (error) {
      mapGeometryStatus = "error";
      console.warn("India boundaries unavailable:", error.message);
    }
    if (isOperationalMap()) renderOperationalMapState();
  })().finally(() => { mapGeometryRequest = null; });
}

function operationalMapSamples() {
  const regions = Object.entries(STATE_CENTERS).map(([id, [lat, lon]]) => ({ id, lat, lon, region: true }));
  const points = regions.concat([...featuredMapCities].map(operationalLocation));
  const byCoordinate = new Map(points.map(point => [`${point.lat},${point.lon}`, point]));
  for (const point of INDIA_FORECAST_GRID) {
    const key = `${point.lat},${point.lon}`;
    const existing = byCoordinate.get(key);
    byCoordinate.set(key, existing ? { ...existing, areaWeight: point.areaWeight } : point);
  }
  return [...byCoordinate.values()];
}

function operationalMapDate() {
  return currentPage === "dashboard" ? istToday() : WEATHER_STATE.selectedDate;
}

const spatialPalettes = {
  max_temp: { values: [-25, 0, 12, 22, 29, 35, 43], colors: [
    "#183b91", "#518be0", "#8bd9ff", "#54bd81", "#ffe56a", "#f89636", "#d73744"
  ] },
  min_temp: { values: [-35, -10, 0, 10, 18, 25, 34], colors: [
    "#252c78", "#386cd1", "#7bcdf0", "#74c2a5", "#efe99a", "#ec9f52", "#bf513b"
  ] },
  rainfall: { values: [0.1, 2.5, 10, 35, 65], colors: [
    "#c2e9ff", "#6ac7fc", "#22c9e0", "#2466c7", "#792bb6"
  ] }
};
const dryMapColor = "#dce2e7";
const spatialSupportKm = 325;
let spatialForecastBounds;
let spatialForecastOverlay;
let spatialForecastPoints = [];
let spatialRasterSamples;
const spatialRasters = new Map();

function spatialMapColor(value, layer) {
  if (layer === "rainfall" && value === 0) return hexToRgb(dryMapColor);
  const { values, colors } = spatialPalettes[layer];
  const upper = values.findIndex(stop => value <= stop);
  if (upper === -1) return hexToRgb(colors.at(-1));
  if (upper === 0) return hexToRgb(colors[0]);
  const fraction = (value - values[upper - 1]) / (values[upper] - values[upper - 1]);
  const a = hexToRgb(colors[upper - 1]);
  const b = hexToRgb(colors[upper]);
  return {
    r: Math.round(a.r + (b.r - a.r) * fraction),
    g: Math.round(a.g + (b.g - a.g) * fraction),
    b: Math.round(a.b + (b.b - a.b) * fraction)
  };
}

function interpolateSpatialForecast(lat, lon, metric) {
  const lonKm = 111.2 * Math.cos(lat * Math.PI / 180);
  const radiusSquared = spatialSupportKm ** 2;
  let sum = 0;
  let weightSum = 0;
  for (const point of spatialForecastPoints) {
    const distance = ((point.lat - lat) * 111.2) ** 2 + ((point.lon - lon) * lonKm) ** 2;
    const value = point.day[metric];
    if (distance < 0.000001) return value;
    if (!Number.isFinite(value) || distance >= radiusSquared) continue;
    const weight = (1 - distance / radiusSquared) ** 2 / distance;
    sum += weight * value;
    weightSum += weight;
  }
  return weightSum ? Number((sum / weightSum).toFixed(1)) : null;
}

function spatialForecastAt(lat, lon) {
  const max = interpolateSpatialForecast(lat, lon, "max");
  const min = interpolateSpatialForecast(lat, lon, "min");
  const rain = interpolateSpatialForecast(lat, lon, "rain");
  return max === null && min === null && rain === null ? null : { max, min, rain };
}

function drawSpatialForecast() {
  spatialForecastOverlay?.remove();
  if (spatialRasterSamples !== WEATHER_STATE.mapSamples) {
    spatialRasterSamples = WEATHER_STATE.mapSamples;
    spatialRasters.clear();
  }
  spatialForecastPoints = [];
  if (!spatialForecastBounds) return;
  const date = operationalMapDate();
  for (const sample of WEATHER_STATE.mapSamples.values()) {
    const day = sample.daily.find(row => row.date === date);
    if (day) spatialForecastPoints.push({ lat: sample.lat, lon: sample.lon, day });
  }
  const [metric] = mapLayerInfo();
  if (!spatialForecastPoints.some(point => Number.isFinite(point.day[metric]))) return;
  const key = `${date}:${currentLayer}`;
  if (!spatialRasters.has(key)) spatialRasters.set(key, renderSpatialRaster(metric));
  if (!map.getPane("spatialForecastPane")) map.createPane("spatialForecastPane").style.zIndex = 410;
  spatialForecastOverlay = L.imageOverlay(spatialRasters.get(key), spatialForecastBounds, {
    pane: "spatialForecastPane", opacity: 0.71, className: "spatial-forecast-overlay",
    alt: "Interpolated forecast clipped to India"
  }).addTo(map);
}

function renderSpatialRaster(metric) {
  // Render once in the Leaflet CRS so zoom and pan transform the mask and field together.
  const northwest = map.project(spatialForecastBounds.getNorthWest(), 0);
  const southeast = map.project(spatialForecastBounds.getSouthEast(), 0);
  const extent = southeast.subtract(northwest);
  const width = 360;
  const height = Math.round(width * extent.y / extent.x);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  const image = ctx.createImageData(width, height);
  const longitudes = Array.from({ length: width }, (_, x) =>
    map.unproject([northwest.x + (x + 0.5) * extent.x / width, northwest.y], 0).lng);
  for (let y = 0; y < height; y++) {
    const { lat } = map.unproject([northwest.x, northwest.y + (y + 0.5) * extent.y / height], 0);
    for (let x = 0; x < width; x++) {
      const value = interpolateSpatialForecast(lat, longitudes[x], metric);
      if (value === null) continue;
      const { r, g, b } = spatialMapColor(value, currentLayer);
      const offset = (y * width + x) * 4;
      image.data[offset] = r;
      image.data[offset + 1] = g;
      image.data[offset + 2] = b;
      image.data[offset + 3] = 255;
    }
  }
  const field = document.createElement("canvas");
  field.width = width;
  field.height = height;
  field.getContext("2d").putImageData(image, 0, 0);
  drawGeoJsonPath(ctx, location => {
    const point = map.project(location, 0).subtract(northwest);
    return L.point(point.x * width / extent.x, point.y * height / extent.y);
  });
  ctx.clip("evenodd");
  ctx.drawImage(field, 0, 0);

  return canvas.toDataURL();
}

function mapLayerInfo() {
  return {
    max_temp: ["max", "Maximum temperature", "°C"],
    min_temp: ["min", "Minimum temperature", "°C"],
    rainfall: ["rain", "Rainfall", " mm"]
  }[currentLayer];
}

function sampleDay(id) {
  const source = WEATHER_STATE.location?.id === id && WEATHER_STATE.data
    ? WEATHER_STATE.data : WEATHER_STATE.mapSamples.get(id);
  return source?.daily.find(row => row.date === operationalMapDate());
}

function showMapWeatherTooltip(target) {
  tooltipTarget = target;
  const element = document.getElementById("map-hover-info");
  element.replaceChildren();
  const heading = document.createElement("strong");
  heading.textContent = target.name;
  element.append(heading);
  function line(text, className) {
    const item = document.createElement("span");
    item.textContent = text;
    if (className) item.className = className;
    element.append(item);
  }
  const [metric, label, unit] = mapLayerInfo();
  if (isOperationalMap()) {
    const date = operationalMapDate();
    const day = target.region ? spatialForecastAt(target.lat, target.lon) :
      sampleDay(target.id) ?? target.reading?.data.daily.find(row => row.date === date);
    line(label);
    line(weatherValue(day?.[metric], unit), "map-weather-value");
    if (day) {
      line(`High ${weatherValue(day.max, "°C")} · Low ${weatherValue(day.min, "°C")} · Rain ${weatherValue(day.rain, " mm")}`);
    } else {
      line(target.loading || WEATHER_STATE.mapStatus === "loading" ? "Loading forecast…" : "Forecast unavailable");
    }
    const isSelectedReading = WEATHER_STATE.location?.id === target.id && WEATHER_STATE.data;
    const stale = (isSelectedReading ? WEATHER_STATE.status :
      target.reading?.status ?? WEATHER_STATE.mapStatus) === "stale";
    const kind = target.region ? "Interpolated estimate" : "Point forecast";
    line(`${weatherDateLabel(date)} · Open-Meteo${stale ? " (stale)" : ""}`);
    line(`${kind} · ${target.lat.toFixed(2)}°, ${target.lon.toFixed(2)}°`);
  } else {
    line(label);
    line(weatherValue(getLayerValue(target.research), unit), "map-weather-value");
    line(currentPage === "prediction" ? "CMIP6 projection view" :
      currentPage === "whatif" ? "What-If simulation" : "Research snapshot");
  }
  element.hidden = false;
}

function hideMapWeatherTooltip() {
  tooltipTarget = null;
  document.getElementById("map-hover-info").hidden = true;
}

function mapFeatureName(feature) {
  return feature.properties.STNAME_SH || feature.properties.STNAME ||
    feature.properties.NAME_1 || feature.properties.ST_NM || "India";
}

function buildChoropleth(scale = COLOR_SCALES[currentLayer]) {
  if (!indiaGeoData || !map) return;
  if (choroplethLayer) map.removeLayer(choroplethLayer);
  if (!map.getPane("stateBoundariesPane")) {
    map.createPane("stateBoundariesPane").style.zIndex = 430;
  }
  const renderer = L.canvas({ pane: "stateBoundariesPane", padding: 0.5 });
  choroplethLayer = L.geoJSON(indiaGeoData, {
    renderer,
    bubblingMouseEvents: false,
    style: feature => {
      if (isOperationalMap()) {
        return { fillColor: "#ffffff", fillOpacity: 0, color: "#26394b", weight: 0.8 };
      }
      const value = getLayerValue(getStateData(feature));
      return {
        fillColor: scale && Number.isFinite(value) ? scaleColor(value, scale) : "#97aabb",
        fillOpacity: Number.isFinite(value) ? 0.67 : 0.2,
        color: "#22384a", weight: 0.8
      };
    },
    onEachFeature: (feature, layer) => {
      const name = mapFeatureName(feature);
      const regionId = mapStateName(feature);
      layer.on("mouseover", () => {
        layer.setStyle({ weight: 2, color: "#f8fafc" });
      });
      layer.on("mouseover mousemove", ({ latlng }) => {
        if (!isOperationalMap() && tooltipTarget?.id === regionId) return;
        showMapWeatherTooltip({ id: regionId, name, region: true, lat: latlng.lat, lon: latlng.lng,
          research: getStateData(feature) });
      });
      layer.on("mouseout", () => {
        choroplethLayer.resetStyle(layer);
        hideMapWeatherTooltip();
      });
      layer.on("click", event => {
        if (!isOperationalMap()) return;
        const { lat, lng } = event.latlng;
        const point = operationalMapPoint(`${name} · ${lat.toFixed(3)}°, ${lng.toFixed(3)}°`, lat, lng);
        selectOperationalWeather(point, { origin: "map-click" });
      });
    }
  }).addTo(map);
}

function createWeatherMarker(location, selected = false) {
  const icon = L.divIcon({
    className: selected ? "wx-map-marker wx-map-marker-selected" : "wx-map-marker",
    iconSize: [20, 20]
  });
  const marker = L.marker([location.lat, location.lon], { icon, title: location.name, alt: location.name,
    zIndexOffset: selected ? 500 : 0 });
  const show = () => {
    const target = { ...location };
    showMapWeatherTooltip(target);
    if (selected || featuredMapCities.has(location.id)) return;
    // At closer zooms, request additional cities only if the pointer stays on the marker.
    setTimeout(async () => {
      if (tooltipTarget !== target) return;
      target.loading = true;
      showMapWeatherTooltip(target);
      try { target.reading = await getOperationalWeather(location); } catch {}
      target.loading = false;
      if (tooltipTarget === target) showMapWeatherTooltip(target);
    }, 180);
  };
  marker.on("mouseover", show).on("mouseout", hideMapWeatherTooltip);
  marker.on("add", () => {
    const element = marker.getElement();
    element.removeAttribute("title");
    element.setAttribute("aria-label", location.name);
    element.dataset.weatherLocation = location.id;
    element.addEventListener("focus", show);
    element.addEventListener("blur", hideMapWeatherTooltip);
  });
  marker.on("click", () => selectOperationalWeather(location, { origin: "map-click" }));
  return marker;
}

function initOperationalMapMarkers() {
  for (const id of Object.keys(MASTER_CITIES)) {
    if (id !== "all") operationalMarkers.set(id, createWeatherMarker(operationalLocation(id)));
  }
  syncOperationalMapMarkers();
}

function syncOperationalMapMarkers() {
  const operational = isOperationalMap();
  const zoom = map.getZoom();
  for (const [id, marker] of operationalMarkers) {
    const visible = featuredMapCities.has(id) || (zoom >= 7 && map.getBounds().contains(marker.getLatLng()));
    const active = id === WEATHER_STATE.location?.id;
    if (operational && visible && !active) {
      if (!map.hasLayer(marker)) marker.addTo(map);
    } else if (map.hasLayer(marker)) {
      marker.remove();
    }
  }
}

function markOperationalLocation(location, origin) {
  if (!map) return;
  if (selectedMarker) selectedMarker.remove();
  selectedMarker = null;
  hideMapWeatherTooltip();
  syncOperationalMapMarkers();
  if (location.id === "all") {
    if (origin === "selector") {
      const { lat, lon, zoom } = REGION_INFO.all;
      map.setView([lat, lon], zoom);
    }
    return;
  }
  selectedMarker = createWeatherMarker(location, true);
  if (isOperationalMap()) selectedMarker.addTo(map);
  const point = [location.lat, location.lon];
  if ((origin === "boot" || origin === "selector") && !map.getBounds().pad(-0.18).contains(point)) {
    map.setView(point, map.getZoom());
  }
}

function updateWeatherMapMode() {
  if (!map) return;
  hideMapWeatherTooltip();
  const operational = isOperationalMap();
  syncOperationalMapMarkers();
  if (operational) {
    selectedMarker?.addTo(map);
  } else {
    selectedMarker?.remove();
  }
  renderGrid(currentLayer);
}

let renderedMapDate;
let renderedMapSamples;
let renderedMapStatus;
let renderedGeometryStatus;
let renderedBoundaryMode;
function renderOperationalMapState() {
  if (!map || !isOperationalMap()) return;
  const date = operationalMapDate();
  if (renderedMapDate !== date || renderedMapSamples !== WEATHER_STATE.mapSamples || renderedMapStatus !== WEATHER_STATE.mapStatus || renderedGeometryStatus !== mapGeometryStatus) renderGrid(currentLayer);
  else if (tooltipTarget) showMapWeatherTooltip(tooltipTarget);
}

function drawOperationalClouds() {
  if (!wxCtx || !map) return;
  wxCtx.clearRect(0, 0, wxCanvas.width, wxCanvas.height);
  if (!showCloudsOnMap || !cloudImgLoaded) return;
  for (const id of Object.keys(STATE_CENTERS)) {
    const cover = sampleDay(id)?.cloud;
    if (!(cover > 0)) continue;
    const point = map.latLngToContainerPoint(STATE_CENTERS[id]);
    const size = 16 + cover * 0.28;
    wxCtx.globalAlpha = Math.min(0.88, cover / 100);
    wxCtx.drawImage(cloudImg, point.x - size / 2, point.y - size / 3, size, size * 0.66);
  }
  wxCtx.globalAlpha = 1;
}

function initWeatherCanvas() {
  wxCanvas = document.createElement("canvas");
  wxCanvas.id = "wx-canvas";
  wxCanvas.style.cssText = `
    position:absolute; top:0; left:0;
    width:100%; height:100%;
    pointer-events:none; z-index:450;
  `;
  mapCtr.appendChild(wxCanvas);
  wxCtx = wxCanvas.getContext("2d");

  const resize = () => {
    wxCanvas.width = mapCtr.offsetWidth;
    wxCanvas.height = mapCtr.offsetHeight;
  };
  resize();
  window.addEventListener("resize", resize);
  map.on("resize", resize);
}

function buildWeatherEffects() {
  clouds = [];
  rain = [];
  if (windArcs.length === 0) buildWindArcs();
  if (!map) return;

  Object.entries(STATE_WEATHER).forEach(([stateName, data]) => {
    const center = STATE_CENTERS[stateName];
    if (!center) return;
    const [lat, lon] = center;

    // ── DYNAMIC CLOUDS & RAIN (WHEREVER RAINFALL > 0 MM) ──
    if (data.rainfall > 0) {
      const severity = Math.min(1, data.rainfall / 100);
      const numClouds = data.rainfall < 15 ? 1 : data.rainfall < 50 ? 2 : 3;
      const isStorm = data.rainfall >= 35;
      const isMonsoon = lon > 78;
      const windAngle = isMonsoon ? (Math.PI * 0.75 + Math.random() * 0.2) : (Math.PI * 0.5 + Math.random() * 0.3);

      for (let i = 0; i < numClouds; i++) {
        const angle = (i / numClouds) * Math.PI * 2 + Math.random();
        const dist = 0.2 + Math.random() * 0.4;
        const latOff = Math.cos(angle) * dist;
        const lonOff = Math.sin(angle) * dist * 1.3;

        clouds.push({
          baseLat: lat + latOff,
          baseLon: lon + lonOff,
          dLon: 0,
          dLat: 0,
          speedLon: Math.cos(windAngle) * (0.00012 + Math.random() * 0.00015),
          speedLat: Math.sin(windAngle) * (0.00006 + Math.random() * 0.00008),
          maxDrift: 0.7 + Math.random() * 0.3,
          width: isStorm ? 65 + Math.random() * 30 : 45 + Math.random() * 25,
          height: isStorm ? 38 + Math.random() * 18 : 28 + Math.random() * 15,
          opacity: isStorm ? Math.min(0.95, 0.70 + severity * 0.25) : Math.min(0.85, 0.45 + severity * 0.35),
          turbSeed: Math.random() * Math.PI * 2,
          turbSpeed: 0.8 + Math.random() * 1.2,
          isStorm
        });
      }
    }
  });
}

// ═══════════════════════════════════════════════════════════════
//  STATIC WEATHER OVERLAY (NO ANIMATION LOOP)
// ═══════════════════════════════════════════════════════════════
function drawStaticClouds() {
  if (!wxCtx || !wxCanvas || !map) return;
  wxCtx.clearRect(0, 0, wxCanvas.width, wxCanvas.height);
  if (isOperationalMap()) { drawOperationalClouds(); return; }
  if (!showCloudsOnMap || !cloudImgLoaded) return;

  const zoom = map.getZoom();
  const zf = Math.max(0.6, Math.min(4.0, Math.pow(1.28, zoom - 5)));
  clouds.forEach(c => {
    const px = map.latLngToContainerPoint([c.baseLat + c.dLat, c.baseLon + c.dLon]);
    const w = c.width * zf;
    const h = c.height * zf;
    wxCtx.save();
    wxCtx.globalAlpha = c.opacity;
    wxCtx.drawImage(cloudImg, px.x - w / 2, px.y - h / 2, w, h);
    wxCtx.restore();
  });
}

function startAnim() {
  if (animId) cancelAnimationFrame(animId);
  animId = null;
  drawStaticClouds();
}

function drawWeather(dt, now) {
  drawStaticClouds();
}

function drawRainParticles(ctx, dt) {
  // Rain particles on map removed per user request
}

// ── CLOUDS USING `cloud.png` IMAGE ASSET ─────────────────────
function drawCloudSprites(ctx, dt, now) {
  if (!cloudImgLoaded) return;
  const zf = _cachedZoomFactor;
  const time = now * 0.001;

  if (showCloudsOnMap) {
    clouds.forEach(c => {
    c.dLon += c.speedLon * dt;
    c.dLat += c.speedLat * dt;

    const turbX = Math.sin(time * c.turbSpeed + c.turbSeed) * 0.0004;
    const turbY = Math.cos(time * c.turbSpeed * 0.8 + c.turbSeed) * 0.0003;

    if (Math.abs(c.dLon) > c.maxDrift) {
      c.speedLon = -Math.abs(c.speedLon) * Math.sign(c.dLon);
    }

    const px = map.latLngToContainerPoint([
      c.baseLat + c.dLat + turbY,
      c.baseLon + c.dLon + turbX
    ]);

    const w = c.width * zf;
    const h = c.height * zf;

    ctx.save();
    ctx.globalAlpha = c.opacity;

    if (c.isStorm) {
      // Dark stormy tint with a cool electric rim, echoes storm-front lighting
      ctx.filter = "brightness(0.6) contrast(1.3) saturate(1.15) drop-shadow(0px 10px 16px rgba(5,15,35,0.65)) drop-shadow(0px 0px 10px rgba(70,150,255,0.18))";
    } else {
      // Crisp bright cloud with a soft warm-white glow
      ctx.filter = "brightness(1.1) contrast(1.05) drop-shadow(0px 5px 12px rgba(0,0,0,0.3)) drop-shadow(0px 0px 8px rgba(255,255,255,0.12))";
    }

    ctx.drawImage(cloudImg, px.x - w / 2, px.y - h / 2, w, h);
    ctx.filter = "none";
    ctx.restore();
  });
  } // end if (showCloudsOnMap)
  ctx.globalAlpha = 1;
}

// ═══════════════════════════════════════════════════════════════
//  WIND-FLOW ARCS — signature premium element: glowing animated
//  monsoon flow lines sweeping over the map with traveling light
//  particles, echoing the reference art's isobar/wind streams.
// ═══════════════════════════════════════════════════════════════
let windArcs = [];

function buildWindArcs() {
  windArcs = [
    { from: [8.5, 68.0], to: [26.0, 82.0], ctrl: [16.0, 68.0], speed: 0.09, particles: 3 },
    { from: [11.0, 72.0], to: [29.0, 88.0], ctrl: [19.0, 74.0], speed: 0.075, particles: 3 },
    { from: [14.0, 78.0], to: [30.5, 92.0], ctrl: [22.0, 82.0], speed: 0.06, particles: 2 },
    { from: [9.0, 88.0], to: [27.0, 91.5], ctrl: [16.0, 92.0], speed: 0.08, particles: 2 },
  ];
}

function quadPoint(p0, c, p1, t) {
  const mt = 1 - t;
  return [
    mt * mt * p0[0] + 2 * mt * t * c[0] + t * t * p1[0],
    mt * mt * p0[1] + 2 * mt * t * c[1] + t * t * p1[1],
  ];
}

function drawWindArcs(ctx, dt, now) {
  if (!map || !showCloudsOnMap || windArcs.length === 0) return;
  const zoom = map.getZoom();
  if (zoom > 8) return; // only show at country/regional scale
  const t = now * 0.001;
  const fadeByZoom = Math.max(0, Math.min(1, (8 - zoom) / 2));

  windArcs.forEach((arc, i) => {
    const steps = 40;
    const pts = [];
    for (let s = 0; s <= steps; s++) {
      const tt = s / steps;
      const [lat, lon] = quadPoint(arc.from, arc.ctrl, arc.to, tt);
      pts.push(map.latLngToContainerPoint([lat, lon]));
    }

    ctx.save();
    ctx.globalAlpha = 0.30 * fadeByZoom;
    ctx.strokeStyle = "rgba(140,225,255,0.9)";
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 7]);
    ctx.lineDashOffset = -(t * 40) % 9;
    ctx.beginPath();
    pts.forEach((p, idx) => idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // traveling glow particles along the arc
    for (let p = 0; p < arc.particles; p++) {
      const phase = (t * arc.speed + p / arc.particles + i * 0.13) % 1;
      const [lat, lon] = quadPoint(arc.from, arc.ctrl, arc.to, phase);
      const pt = map.latLngToContainerPoint([lat, lon]);
      const edgeFade = Math.sin(phase * Math.PI); // fade in/out at ends

      ctx.save();
      ctx.globalAlpha = 0.85 * edgeFade * fadeByZoom;
      const grad = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, 6);
      grad.addColorStop(0, "rgba(220,250,255,1)");
      grad.addColorStop(1, "rgba(0,180,255,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  });
}

let showCloudsOnMap = true;
function toggleMapClouds(enabled) {
  showCloudsOnMap = enabled;
  drawStaticClouds();
}

function toggleMapCloudsBtn() {
  const cb = document.getElementById("cloud-toggle-checkbox");
  const newState = !showCloudsOnMap;
  if (cb) cb.checked = newState;
  toggleMapClouds(newState);

  const btn = document.getElementById("btn-toggle-clouds");
  if (btn) {
    btn.classList.toggle("active", newState);
    btn.setAttribute("aria-pressed", String(newState));
  }
}

function toggleMapHUD() {
  const huds = document.querySelectorAll(".map-hud");
  const btn = document.getElementById("btn-toggle-hud");
  let isHidden = false;
  huds.forEach(hud => {
    hud.classList.toggle("hud-hidden");
    if (hud.classList.contains("hud-hidden")) isHidden = true;
  });
  if (btn) {
    btn.classList.toggle("active", !isHidden);
    btn.title = isHidden ? "Show Map HUD Controls" : "Hide Map HUD Controls";
  }
}

// ═══════════════════════════════════════════════════════════════
//  LAYER SWITCHING & NAVIGATION
// ═══════════════════════════════════════════════════════════════
function renderGrid(layerKey) {
  currentLayer = layerKey;
  if (!map) return;
  const operational = isOperationalMap();
  renderedMapDate = operationalMapDate();
  renderedMapSamples = WEATHER_STATE.mapSamples;
  renderedMapStatus = WEATHER_STATE.mapStatus;
  renderedGeometryStatus = mapGeometryStatus;
  hmCanvas.style.display = operational ? "none" : "";
  const scale = COLOR_SCALES[layerKey];
  if (!operational || !choroplethLayer || renderedBoundaryMode !== operational) {
    buildChoropleth(scale);
    renderedBoundaryMode = operational;
  }
  if (operational) {
    drawSpatialForecast();
    drawOperationalClouds();
  } else {
    spatialForecastOverlay?.remove();
    drawHeatmap();
    buildWeatherEffects();
    startAnim();
  }
  updateLegend(scale);
  if (tooltipTarget) showMapWeatherTooltip(tooltipTarget);
}

function switchLayer(layerKey) {
  renderGrid(layerKey);
  document.querySelectorAll(".layer-btn").forEach(button => {
    const active = button.dataset.layer === layerKey;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
}

function updateLegend(scale) {
  const operational = isOperationalMap();
  const gradient = document.getElementById("legend-gradient");
  const [, label, unit] = mapLayerInfo();
  const palette = spatialPalettes[currentLayer];
  const [metric] = mapLayerInfo();
  const values = spatialForecastPoints.map(point => point.day[metric]).filter(Number.isFinite);
  const dry = operational && metric === "rain" && values.length && values.every(value => value === 0);
  const stops = operational ? palette.colors : scale.stops;
  gradient.style.background = dry ? dryMapColor : `linear-gradient(90deg,${stops.join(",")})`;
  gradient.closest(".legend-bar").hidden = operational && !values.length;
  setText("map-legend-title", label);
  const legendValues = dry ? [0] : operational ? palette.values : [scale.min, (scale.min + scale.max) / 2, scale.max];
  document.getElementById("legend-labels").replaceChildren(...legendValues.map((value, index) => {
    const caption = document.createElement("span");
    const upperLimit = operational && !dry && index === legendValues.length - 1;
    caption.textContent = `${value}${upperLimit ? "+" : ""}${unit}`;
    return caption;
  }));
  setText("map-resolution", operational ? "Interpolated estimate" : "Research map");
  document.getElementById("map-dry-key").hidden = !operational || metric !== "rain" || !values.length || dry;
  document.getElementById("map-missing-key").hidden = !operational || !values.length;
  const coverage = values.length ? `Open-Meteo · ${values.length} samples · ${weatherDateLabel(operationalMapDate())}` :
    `No ${label.toLowerCase()} samples for ${weatherDateLabel(operationalMapDate())}`;
  const statuses = {
    idle: "Regional forecasts pending",
    loading: "Loading regional forecasts…",
    ready: coverage,
    cached: `${coverage} · cached`,
    partial: `${coverage} · partial coverage`,
    stale: `${coverage} · last successful download`,
    error: WEATHER_STATE.mapError || "Regional forecasts unavailable"
  };
  const geometryMessage = {
    idle: "India boundary pending",
    loading: "Loading India boundary…",
    error: "India boundary unavailable. Refresh weather to retry."
  }[mapGeometryStatus];
  const age = WEATHER_STATE.mapUpdatedAt ?
    ` · oldest batch ${Math.max(0, Math.floor((Date.now() - WEATHER_STATE.mapUpdatedAt) / 60000))} min old` : "";
  setText("map-data-status", operational ?
    geometryMessage || `${statuses[WEATHER_STATE.mapStatus]}${dry ? " · No rain forecast across sampled coverage" : ""}${age}` :
    "Research data");
}
