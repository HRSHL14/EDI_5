# RIT — High-Resolution Climate Digital Twin & AI Forecasting Engine

Comprehensive technical documentation covering the **Problem Statement**, **Proposed Solution**, **System Architecture**, **Tech Stack**, **Methodology**, **Validation Benchmarks**, and **Repository Guide**.

---

## 1. Project Overview

**RIT (Climate Digital Twin)** is an end-to-end meteorological intelligence, climate projection, and interactive web dashboard platform built for the Indian subcontinent. It combines **75 years of India Meteorological Department (IMD) gridded observations (1951–2025)**, **oceanic teleconnection indices (NOAA ONI & IOD DMI)**, **topographic elevation/coastal distance (ETOPO1)**, **INSAT-3D satellite Land Surface Temperature (LST)**, **ERA5 reanalysis**, **CMIP6 HighResMIP climate projections**, and **real-time Open-Meteo forecasts** into a unified browser-accessible Digital Twin.

---

## 2. Problem Statement

Weather forecasting and climate risk assessment across India face five core challenges:

1. **Extreme Spatial & Orographic Heterogeneity:** India spans tropical coasts, arid deserts (Thar), alluvial plains, and high-altitude Himalayas (>2,000 m), causing single-station or coarse global models to miss localized extremes.
2. **Zero-Inflated & Heavy-Tailed Monsoon Rainfall:** Daily Indian precipitation is dominated by dry days (~75–85% outside monsoon) punctuated by extreme downpours (>100 mm/day), causing standard regression models to underpredict extremes or produce noisy false drizzle.
3. **Lack of Coupled Dynamical "What-If" Simulation:** Conventional dashboards act as static calculators that echo user inputs without simulating temporal persistence, soil moisture depletion, evapotranspiration limits, or uncertainty bands.
4. **Raw Climate Model Bias & Single-Realization Illusion:** Raw CMIP6 global climate models exhibit systematic monsoon and temperature biases over India and display noisy year-to-year internal variability as if it were a deterministic forecast.
5. **Disconnected Scientific Pipelines:** Historical archives, satellite LST, ML benchmarks, and live forecasts rarely live inside a single interactive interface usable by researchers, planners, and citizens.

---

## 3. Proposed Solution

RIT solves these challenges through a **four-pillar architecture**:

1. **Specialized ML Forecasting Pipelines:**
   - **LightGBM Regressors** for daily $T_{\max}$ and $T_{\min}$ across a $1.0^\circ \times 1.0^\circ$ / $0.25^\circ \times 0.25^\circ$ grid.
   - **3-Stage Zero-Inflated Rainfall Cascade (XGBoost + LightGBM Tweedie)** separating rain occurrence, general intensity, and extreme tail events with $Q_{10}/Q_{90}$ uncertainty bounds.
   - **Seasonal Monsoon & Onset/Withdrawal Predictor** (`seasonal_forecast.py`) for JJAS total rainfall and monsoon timing.
2. **Probabilistic Climate Projection Pipeline (`climate_ml_pipeline.py`):**
   - Bias-corrects 4 CMIP6 HighResMIP models (`EC_Earth3P_HR`, `CMCC_CM2_VHR4`, `FGOALS_f3_H`, `MRI_AGCM3_2_S`) against **ERA5 (1991–2025)** using **Quantile Delta Mapping (QDM)** per city and month.
   - Weights models by **Knutti-style skill & independence**, computes **local 95th-percentile hot-day thresholds**, and reports **out-of-time hindcast skill (2015–2025)** alongside 10–90% ensemble bands.
3. **Stateful 40-Member Dynamical What-If Simulator:**
   - Runs a paired counterfactual 40-member ensemble (`14-day` horizon) with AR(1) temperature persistence, bivariate Cholesky-correlated $(T, R)$ shocks, FAO-56 latitude/day-of-year extraterrestrial radiation ($R_a$), water-limited actual evapotranspiration ($\text{AET}$), soil moisture bucket dynamics, Magnus dewpoint-conserved humidity feedbacks, and IMD heatwave criteria.
4. **Interactive Web Digital Twin (`frontend/`):**
   - A fast, zero-backend static web application featuring a persistent **2D/3D Leaflet + Three.js/Canvas weather map**, live Open-Meteo integration, Chart.js fan charts, ambient weather effects, and automated GitHub Pages deployment.

---

## 4. System Architecture

```mermaid
flowchart TD
    subgraph Sources ["1. Multi-Source Data Ingestion"]
        IMD["IMD Gridded Data (1951–2025)"]
        NOAA["NOAA ONI & IOD DMI Drivers"]
        DEM["ETOPO1 Elevation & Coast Distance"]
        INSAT["INSAT-3D Satellite LST (.tif)"]
        ERA5["Open-Meteo ERA5 Archive (1991–2025)"]
        CMIP6["Open-Meteo CMIP6 HighResMIP (1991–2050)"]
        LIVE["Open-Meteo Live 7-Day Forecast API"]
    end

    subgraph OfflineML ["2. Offline Python ML & Calibration Pipelines"]
        MERGE["merge_climate_data.py & ingest_drivers.py"]
        FEAT["bhadali_features.py, compute_anomalies.py, compute_etccdi.py"]
        TEMP["temperature_model.py (LightGBM Tmax/Tmin)"]
        RAIN["rainfall_model.py (XGBoost/LGBM 2-Stage Cascade)"]
        SEAS["seasonal_forecast.py (JJAS & Onset/Withdrawal)"]
        CLIM["climate_ml_pipeline.py (ERA5 QDM + Knutti Weighting)"]
        SYNC["sync_frontend_data.py"]
    end

    subgraph Artifacts ["3. Static JSON Data Layer (frontend/data/)"]
        JSON1["model_metrics_v2.json, rainfall_metrics.json, seasonal_metrics.json"]
        JSON2["insat_map_data.json, spatial_validation_report.json"]
        JSON3["whatif_precomputed.json (362 cells x 9x9 ONI/DMI)"]
        JSON4["climate_projections.json (QDM p10/p50/p90 + Hindcast)"]
    end

    subgraph Frontend ["4. Interactive Web Digital Twin (frontend/)"]
        UI["index.html + styles.css"]
        DATA["data.js (Loaders + Fallbacks)"]
        MAP["map.js (Leaflet Choropleth + Heatmap + Particles)"]
        SIM["pages.js (40-Member What-If Ensemble + CMIP6 Viewer)"]
        CHART["charts.js (Chart.js Fan Charts & Trends)"]
        AMB["ambient.js (Dynamic Audio/Visual Weather)"]
    end

    IMD --> MERGE
    NOAA --> MERGE
    DEM --> MERGE
    MERGE --> FEAT
    FEAT --> TEMP
    FEAT --> RAIN
    FEAT --> SEAS
    INSAT --> SYNC
    ERA5 --> CLIM
    CMIP6 --> CLIM
    TEMP --> SYNC
    RAIN --> SYNC
    SEAS --> SYNC
    CLIM --> JSON4
    SYNC --> JSON1
    SYNC --> JSON2
    SYNC --> JSON3
    JSON1 --> DATA
    JSON2 --> DATA
    JSON3 --> DATA
    JSON4 --> DATA
    LIVE --> DATA
    LIVE --> SIM
    DATA --> UI
    UI --> MAP
    UI --> SIM
    UI --> CHART
    UI --> AMB
```

---

## 5. Tech Stack

| Layer | Technologies & Libraries |
| :--- | :--- |
| **Frontend Core** | HTML5, CSS3 (Custom Glassmorphic UI, Responsive Grid), Vanilla JavaScript (ES6+) |
| **Data Visualization** | Chart.js (Line, Bar, Fan/Uncertainty Bands, Rolling Trends), Lucide Icons |
| **Geospatial Mapping** | Leaflet.js, GeoJSON (`india.geojson`), Custom HTML5 Canvas Heatmap & Weather Particle Overlay |
| **ML & Scientific Python** | Python 3.10+, NumPy, Pandas, LightGBM, XGBoost, Scikit-learn |
| **Live & Climate APIs** | Open-Meteo Forecast API, Open-Meteo Historical Archive (ERA5), Open-Meteo Climate API (CMIP6) |
| **Satellite & Geo Processing** | `insat_processor.py` (GeoTIFF LST processing), ETOPO1 DEM |
| **Hosting & CI/CD** | Static HTTP (`python -m http.server 8765` via `run_all.bat` / `frontend/run.bat`), GitHub Actions (`.github/workflows/deploy.yml`) |

---

## 6. Methodology

### 6.1 Feature Engineering & Multi-Source Fusion
- **Cyclical & Spatial Encoding:** `Month_sin/cos`, `Day_sin/cos`, `Season_Code`, `Latitude`, `Longitude`, `Elevation_m`, `Dist_Coast_km`.
- **Autoregressive & Rolling Lags:** Multi-day lagged temperature and rainfall features (`lag_1`, `lag_3`, `lag_7`, rolling means/stds) to capture synoptic persistence.
- **Climatology & Extremes (`build_climatology_table.py`, `compute_anomalies.py`, `compute_etccdi.py`):** Computes long-term daily normals, standardized anomalies, and ETCCDI climate extreme indices.
- **Oceanic & Astro-Meteorological Drivers:** Monthly NOAA ONI (El Niño/La Niña) and IOD DMI merged with *Bhadali* lunar features (`bhadali_features.py`).

### 6.2 Daily Temperature Pipeline (`temperature_model.py`)
- Two independent **LightGBM Regressors** trained on `1951–2018` and evaluated out-of-time on `2022–2025` for daily $T_{\max}$ and $T_{\min}$ across 355–362 grid cells.

### 6.3 Zero-Inflated Rainfall Cascade (`rainfall_model.py`)
- **Stage 1 (Occurrence Classifier — XGBoost):** Predicts wet vs. dry day ($R > 0.1\text{ mm}$).
- **Stage 2a (General Regressor — LightGBM Tweedie):** Predicts continuous rainfall amount for rainy days.
- **Stage 2b / 3 (Extreme Tail Classifier & Regressor — XGBoost):** Captures heavy/extreme rainfall events and outputs calibrated $Q_{10}/Q_{90}$ prediction intervals.

### 6.4 Offline Climate Prediction ML Pipeline (`climate_ml_pipeline.py`)
1. **Observational Truth:** Fetches daily ERA5 (`1991–2025`) from Open-Meteo Archive API for 8 Indian cities + All-India centroid.
2. **Quantile Delta Mapping (QDM):** Fits 99-quantile empirical transfer functions per city, variable, and calendar month on `1991–2020`, preserving future CMIP6 trend deltas while removing distribution bias (with wet-day frequency matching for precipitation).
3. **Knutti Skill & Independence Weighting:** Scores each CMIP6 model (`EC_Earth3P_HR`, `CMCC_CM2_VHR4`, `FGOALS_f3_H`, `MRI_AGCM3_2_S`) on `2000–2025` against ERA5 (mean bias, temperature trend error, rainfall error) and down-weights near-duplicate models.
4. **Local Percentile Extremes & Hindcast Validation:** Defines hot days using the local `1991–2020` 95th-percentile $T_{\max}$ threshold, validates out-of-time (`2000–2014` train → `2015–2025` test) for **Bias**, **Ensemble CRPS**, and **80% Interval Coverage**, and exports `frontend/data/climate_projections.json`.

### 6.5 Stateful Dynamical What-If Simulator (`frontend/pages.js`)
- **Inputs:** 5 coupled sliders (`Max Temp`, `Min Temp`, `Rainfall (24h)`, `Humidity`, `CO₂ Concentration`) + quick presets (`Extreme Heatwave`, `Heavy Monsoon`, `Severe Drought`, `High CO₂ 850 ppm`).
- **Paired Counterfactual 40-Member Ensemble (`14-day` horizon):**
  - **Baseline Seeding:** Fetches Open-Meteo `past_days=7` precipitation and 15:00 local `dew_point_2m` to seed initial soil moisture and consistent afternoon RH.
  - **AR(1) + Bivariate Cholesky Noise:**
    $$T_{\text{anom}}(d) = 0.72 \cdot T_{\text{anom}}(d-1) + 0.28 \cdot (\Delta T_{\text{shift}} + \Delta T_{\text{CO}_2}) + z_T \cdot \sigma(d)$$
    $$z_R = \rho \cdot z_T + \sqrt{1 - \rho^2} \cdot \mathcal{N}(0, 1) \quad (\rho = -0.45 \text{ warm/monsoon},\ -0.20 \text{ winter})$$
  - **Bidirectional Feedbacks:** Dry soil / low rain warms daytime $T_{\max}$ via sensible heating; wet soil / heavy rain cools $T_{\max}$; higher humidity raises nighttime $T_{\min}$, moderates $T_{\max}$, boosts convective rain potential, and lowers PET.
  - **Hydrology & Radiation:** Uses FAO-56 latitude/day-of-year $R_a$, water-limited $\text{AET} = \text{PET} \cdot \min(1, \text{Soil} / (0.5 \cdot C_{\max}))$, cumulative deficit ($\text{PET} - \text{AET}$), and saturation-excess runoff.
  - **Outputs:** `P(Heatwave)` (IMD plains/coastal criteria), `P(Flood-Conducive Rain)`, `P(Drought Stress)`, 10–90% fan charts, Driver Attribution Bar, Sensitivity Tornado, Scenario A/B comparison, and a Play/Pause Day Scrubber synced to the map.

---

## 7. Validation & Benchmark Results

All metrics below are directly recorded in the repository's validation JSON reports:

### 7.1 Temperature Model (`model_metrics_v2.json` — LightGBM, Test `2022–2025`)
| Target | MAE | RMSE | $R^2$ |
| :--- | :--- | :--- | :--- |
| **Max Temperature ($T_{\max}$)** | `0.495°C` | `0.667°C` | `0.9865` (`98.65%`) |
| **Min Temperature ($T_{\min}$)** | `0.488°C` | `0.660°C` | `0.9892` (`98.92%`) |

### 7.2 Rainfall 2-Stage Cascade (`rainfall_metrics.json` — XGBoost + LightGBM Tweedie)
| Component | Metric | Value |
| :--- | :--- | :--- |
| **Stage 1 Classifier (Rain/No-Rain)** | Accuracy / F1 | `89.3%` / `0.8765` |
| **Combined Cascade** | MAE / RMSE / $R^2$ | `35.902 mm` / `79.594 mm` / `0.4476` |
| **Monsoon (JJAS) Subset** | MAE / RMSE / $R^2$ | `75.25 mm` / `118.8 mm` / `0.3818` |
| **Interval Coverage (0–5 mm / 20–50 mm / 50–100 mm)** | $Q_{10}\text{–}Q_{90}$ Coverage | `82.8%` / `88.3%` / `89.3%` |

### 7.3 Seasonal Monsoon (`seasonal_metrics.json`)
- **JJAS Seasonal Rainfall $R^2$:** `0.7743` (`77.43%`)
- **Monsoon Onset Date MAE:** `3.6 days`
- **Monsoon Withdrawal Date MAE:** `4.2 days`

### 7.4 Spatial & Satellite Validation (`spatial_validation_report.json`, `insat_validation_report.json`)
- **Spatial Evaluation (355 Grid Cells):** Overall Rainfall MAE `48.36 mm`, Temperature MAE `1.74°C` (lowest temp error in South India `1.12°C`; highest in North/Himalayas `2.27°C` and Western Ghats rainfall `69.65 mm` due to steep orography).
- **INSAT-3D LST Validation (June 2023, 3,832 matched records):** Model MAE `0.551°C`, RMSE `0.713°C`, $R^2 = 0.9749$.

---

## 8. Repository Structure & Quickstart

### Key Files
- **Python ML & Data Scripts:** `ingest_drivers.py`, `merge_climate_data.py`, `bhadali_features.py`, `build_climatology_table.py`, `compute_anomalies.py`, `compute_etccdi.py`, `temperature_model.py`, `rainfall_model.py`, `seasonal_forecast.py`, `spatial_validation.py`, `insat_processor.py`, `climate_ml_pipeline.py`, `precompute_whatif_lookup.py`, `sync_frontend_data.py`.
- **Frontend Dashboard (`frontend/`):** `index.html`, `styles.css`, `data.js`, `app.js`, `pages.js`, `map.js`, `charts.js`, `ambient.js`, `india.geojson`, `data/*.json`.
- **Launchers & CI:** `run_all.bat`, `frontend/run.bat`, `.github/workflows/deploy.yml`.

### Running Locally
```bash
# 1. Optional: Generate ERA5-QDM calibrated climate projections JSON
python climate_ml_pipeline.py

# 2. Launch the Dashboard (syncs artifacts + starts HTTP server on port 8765)
run_all.bat
```
Or serve `frontend/` directly:
```bash
cd frontend
python -m http.server 8765
```
Then open `http://localhost:8765`.
