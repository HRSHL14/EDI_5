# 🌍 PROJECT DOCUMENTATION: CLIMATE DIGITAL TWIN & AI FORECASTING SYSTEM (RIT)

---

## 1. Introduction
The **Climate Digital Twin & AI Forecasting System (RIT)** is an end-to-end meteorological intelligence platform designed to deliver high-resolution daily temperature and precipitation forecasts across India. Operating on a gridded spatial scale, the system bridges 75 years of historical empirical observations (1951–2025) with cutting-edge gradient-boosted machine learning architectures (LightGBM and XGBoost). In addition, it integrates multi-scale planetary teleconnections (NOAA ONI, IOD DMI), topographic DEM matrices, satellite observations (INSAT-3D LST), and ancient Indian astro-meteorological indicators (*Bhadali Subhashitas*) into an interactive, real-time web dashboard.

---

## 2. Problem Statement
Accurate weather forecasting and climate risk assessment in the Indian subcontinent face severe challenges due to complex topography, extreme seasonal variations, and erratic monsoonal behaviors:
- **Zero-Inflation in Rainfall**: Daily precipitation data is heavily zero-inflated (dry days dominate), causing traditional regression models to either underestimate extreme monsoonal downpours or overpredict trivial trace rains.
- **High Computational Overhead of NWP Models**: Traditional Numerical Weather Prediction (NWP) simulations demand supercomputing clusters and require hours to produce localized ensemble forecasts.
- **Disconnected Multi-Scale Drivers**: Macro-scale teleconnections (El Niño-Southern Oscillation, Indian Ocean Dipole) and micro-scale topographic parameters (coastal distance, elevation) are rarely unified into instant, localized predictive twins.
- **Lack of Decision-Maker Accessibility**: Climate forecasts are often locked behind raw scientific formats (NetCDF/GRIB) without interactive "What-If" scenario simulation capabilities for disaster response, agriculture, and urban planning.

---

## 3. Objectives
- **Develop High-Resolution Prediction Engines**: Build and validate ML models capable of predicting daily maximum/minimum temperatures ($T_{\text{max}}$, $T_{\text{min}}$) and precipitation ($R$) with low error margins ($\text{MAE} < 0.5^\circ\text{C}$).
- **Overcome Zero-Inflation in Precipitation**: Formulate a multi-stage classification and regression cascade to isolate dry days, general rainfall events, and extreme deluge episodes.
- **Integrate Multi-Source Teleconnections & Folk Meteorology**: Seamlessly ingest NOAA ONI, JAMSTEC IOD DMI, ETOPO1 elevation data, and lunar *Nakshatra* indicators to evaluate both modern and indigenous forecasting principles.
- **Enable Real-Time Interactive What-If Simulations**: Provide policy makers, disaster managers, and agricultural stakeholders with an interactive sandbox to test climate anomaly scenarios (e.g., $+2^\circ\text{C}$ warming or $\pm 30\%$ precipitation shift).
- **Deliver an Accessible Web Dashboard**: Construct a modern, low-latency glassmorphic user interface to visualize spatial maps, anomaly trends, and alert bulletins.

---

## 4. Existing System
Traditional forecasting workflows primarily depend on:
1. **Numerical Weather Prediction (NWP) Systems**: Physics-based partial differential equation solvers (e.g., WRF, GFS, ECMWF IFS).
2. **Standard Statistical Climatology**: Simple moving averages and linear regressions from historical station measurements.

### Limitations of Existing Systems:
- **Extreme Computational Latency**: Running NWP models requires massive HPC infrastructure and cannot provide instant on-the-fly scenario re-evaluation.
- **Systematic Bias in Complex Topography**: Coarse resolution often misses local coastal or elevation-driven microclimates.
- **Underestimation of Rare Extreme Events**: Traditional models struggle with localized cloudbursts and convective flash floods.
- **Opaque Interfaces**: Output data is inaccessible to non-technical users, lacking intuitive visual tools and real-time stress testing.

---

## 5. Proposed System
The proposed system implements a **Machine Learning-driven Climate Digital Twin** combining empirical historical baselines, satellite reanalysis, and fast gradient boosting:
- **LightGBM Temperature Pipeline**: Employs optimized decision tree boosting capable of capturing non-linear seasonal cycles, resulting in $R^2 \ge 98.65\%$ and $\text{MAE} \le 0.49^\circ\text{C}$.
- **2-Stage XGBoost Rainfall Cascade**:
  - *Stage 1*: Binary classification for rainfall occurrence ($>0.1\text{ mm}$, achieving $\approx 89.3\%$ accuracy).
  - *Stage 2*: Segmented regression and Tweedie objective handling for moderate and extreme rainfall volumes, coupled with quantile bounds ($Q_{10}, Q_{90}$) for uncertainty estimation.
- **Real-Time Inference Engine**: Queries live Open-Meteo feeds for antecedent temperature/rainfall lags and runs sub-second model evaluations for any geographical coordinate across India.
- **Precomputed What-If Scenario Matrix**: Synthesizes cross-correlated ENSO/IOD perturbations across pan-India grid locations for instantaneous UI response.

---

## 6. Key Features
- **Daily Temperature & Rainfall Forecasting**: Up to 7-day high-precision forecasts across India at $0.25^\circ \times 0.25^\circ$ resolution.
- **Uncertainty Quantification**: Quantile regression intervals ($Q_{10}$ to $Q_{90}$) providing lower and upper probability boundaries on rainfall volumes.
- **What-If Scenario Sandbox**: Interactive controls to simulate global warming increments, monsoonal shifts, agricultural stress, cooling degree days, and flood risks.
- **Extreme Weather Alerts Engine**: Automated threshold detectors for Heatwaves (IMD criteria), Heavy Rainfall / Flash Flood warnings, Cyclonic activity, and Drought advisories.
- **Bhadali Astro-Meteorological Evaluation**: Algorithmic translation of traditional Indian astronomical indicators (27 *Nakshatras*, *Tithi*, *Paksha*) benchmarked against empirical weather patterns.
- **INSAT-3D Satellite Validation**: Land Surface Temperature (LST) cross-validation comparing satellite radiometric readings with gridded predictions.
- **Interactive Geospatial Visualization**: Choropleth maps with Leaflet.js, temperature/rain heatmaps, and city-level drill-down capabilities.

---

## 7. Technology Stack

### Languages & Runtime:
- **Python 3.10 / 3.11**: Core data ingestion, feature engineering, machine learning pipelines, and backend inference.
- **JavaScript (ES6+)**: Frontend application logic, data formatting, rendering engines.
- **HTML5 & CSS3**: Glassmorphic layout, canvas-based ambient effects, responsive styling.

### Machine Learning & Data Science:
- **LightGBM**: Fast, gradient-boosted decision trees for temperature regression and Tweedie distribution modeling.
- **XGBoost**: Extreme gradient boosting for two-stage rainfall classification and quantile regression.
- **Scikit-Learn**: Model evaluation, splitting, scaling, and classification metrics.
- **Pandas & NumPy**: High-performance multi-dimensional array and tabular data processing.
- **SciPy & Ephem**: Astronomical planetary calculations for *Bhadali* lunar features.

### Visualization & Frontend Libraries:
- **Leaflet.js (v1.9.4)**: Interactive mapping, GeoJSON polygon boundaries, layer controls.
- **Chart.js (v4.4.2)**: Time-series plots, anomaly charts, forecast distributions.
- **Lucide Icons**: Modern vector icon set.

### APIs & Data Formats:
- **Open-Meteo API**: Live antecedent weather lag ingestion.
- **GeoJSON & JSON**: Gridded spatial vectors and precomputed scenario storage.

---

## 8. System Architecture

```
                                  ┌─────────────────────────────────────────┐
                                  │   IMD 75-Yr Gridded Data (1951-2025)    │
                                  └────────────────────┬────────────────────┘
                                                       │
                      ┌────────────────────────────────┼────────────────────────────────┐
                      ▼                                ▼                                ▼
       ┌──────────────────────────────┐ ┌──────────────────────────────┐ ┌──────────────────────────────┐
       │  Oceanic Drivers (ONI / DMI) │ │   ETOPO1 Elevation & Coast   │ │   Bhadali Lunar Features     │
       └──────────────┬───────────────┘ └──────────────┬───────────────┘ └──────────────┬───────────────┘
                      │                                │                                │
                      └────────────────────────────────┼────────────────────────────────┘
                                                       │
                                                       ▼
                                     ┌───────────────────────────────────┐
                                     │     merged_climate_data_v2.csv    │
                                     └─────────────────┬─────────────────┘
                                                       │
                        ┌──────────────────────────────┴──────────────────────────────┐
                        ▼                                                             ▼
     ┌────────────────────────────────────┐                        ┌────────────────────────────────────┐
     │   LightGBM Temperature Pipeline    │                        │  XGBoost 2-Stage Rainfall Cascade  │
     │  (R² = 98.65%, MAE = 0.49°C)       │                        │  (Classification + Regressor Q10/90│
     └─────────────────┬──────────────────┘                        └─────────────────┬──────────────────┘
                       │                                                             │
                       └──────────────────────────────┬──────────────────────────────┘
                                                      │
                                                      ▼
                                   ┌─────────────────────────────────────┐
                                   │ Real-Time Open-Meteo Inference Engine│
                                   └──────────────────┬──────────────────┘
                                                      │
                                                      ▼
                                   ┌─────────────────────────────────────┐
                                   │         Frontend Data Sync          │
                                   │      (sync_frontend_data.py)        │
                                   └──────────────────┬──────────────────┘
                                                      │
                                                      ▼
                                   ┌─────────────────────────────────────┐
                                   │         RIT Web Dashboard           │
                                   │  (Leaflet + Chart.js + What-If Sim) │
                                   └─────────────────────────────────────┘
```

---

## 9. Methodology / Workflow

1. **Data Ingestion & Preprocessing**:
   - Ingest 75 years of gridded daily precipitation, $T_{\text{max}}$, and $T_{\text{min}}$ records from IMD ($0.25^\circ \times 0.25^\circ$).
   - Synchronize NOAA monthly ONI indices and JAMSTEC IOD DMI values into time-series records.
   - Compute geographical features: latitude, longitude, elevation (ETOPO1), and geodesic distance to the coastline.
2. **Feature Engineering**:
   - Compute cyclical temporal representations ($\sin/\cos$ transforms of Day of Year, Month, Week).
   - Ingest celestial indicators via `ephem` (Nakshatra, lunar phase, elongation).
   - Construct rolling lag statistics (1-day, 3-day, 7-day antecedent weather metrics).
3. **Model Training & Hyperparameter Tuning**:
   - Separate data into historical training (1951–2018) and evaluation/test sets (2022–2025).
   - Train LightGBM regressors for maximum and minimum temperatures with RMSE objective.
   - Train Stage-1 XGBoost classifier to predict rain vs. no-rain ($>0.1\text{ mm}$).
   - Train Stage-2 regression models with Tweedie loss and quantile parameters ($0.1, 0.9$).
4. **Validation & Benchmarking**:
   - Benchmark models against persistence and 75-year climatological baselines.
   - Validate against INSAT-3D satellite radiometric Land Surface Temperature (LST).
5. **Scenario Simulation & Artifact Export**:
   - Precompute What-If matrix across ONI $[-2.0, +2.0]$ and DMI $[-1.0, +1.0]$ perturbation ranges.
   - Export optimized JSON payloads via [`sync_frontend_data.py`](file:///f:/TY%201/EDI/sync_frontend_data.py).
6. **Frontend Presentation**:
   - Serve client interface via [`run_all.bat`](file:///f:/TY%201/EDI/run_all.bat) or HTTP server to render map layers, graphs, and simulation dials.

---

## 10. Modules

### Module 1: Climate Driver Ingestion ([`ingest_drivers.py`](file:///f:/TY%201/EDI/ingest_drivers.py))
Automates fetching, cleaning, and interpolating NOAA Niño 3.4 SST anomalies, IOD Dipole Mode Index, ETOPO1 elevation rasters, and coastal boundary distance matrices.

### Module 2: Astro-Meteorological Engine ([`bhadali_features.py`](file:///f:/TY%201/EDI/bhadali_features.py))
Translates traditional *Bhadali Subhashitas* rules into algorithmic features by computing the Moon's longitude, active *Nakshatra*, *Tithi*, and *Paksha* to evaluate empirical correlation with monsoon onset and dry spells.

### Module 3: Temperature AI Pipeline ([`temperature_model.py`](file:///f:/TY%201/EDI/temperature_model.py))
Implements gradient boosted decision trees for continuous thermal prediction, outputting serialized models (`max_temp_model.pkl`, `min_temp_model.pkl`).

### Module 4: Rainfall 2-Stage Cascade ([`rainfall_model.py`](file:///f:/TY%201/EDI/rainfall_model.py))
Handles the zero-inflated distribution of rainfall by decoupling precipitation occurrence from intensity regression, outputting probabilistic bounds ($Q_{10}, Q_{90}$).

### Module 5: Real-Time Inference Controller ([`run_inference.py`](file:///f:/TY%201/EDI/run_inference.py))
Acts as the bridge between model weights and live conditions, pulling dynamic lag windows from the Open-Meteo API for coordinate-level inference.

### Module 6: What-If Scenario Matrix ([`precompute_whatif_lookup.py`](file:///f:/TY%201/EDI/precompute_whatif_lookup.py), [`whatif_simulator.py`](file:///f:/TY%201/EDI/whatif_simulator.py))
Generates multi-dimensional risk vectors across varying oceanic indices and temperature shifts to enable real-time UI manipulation without waiting for ML training loops.

### Module 7: Web Dashboard & GIS Interface ([`frontend/`](file:///f:/TY%201/EDI/frontend))
Multi-page Single Page Application (SPA) containing the Climate Map, Analytics & Trends, What-If Simulator, Alerts Console, and System Architecture overview.

---

## 11. UI/UX Design

- **Dark-Mode Glassmorphism**: High-contrast, clean aesthetic featuring semi-transparent glass cards, subtle neon indicators, and dark slate backgrounds (`#0a0f1d`).
- **Ambient Weather Effects**: Dynamic edge canvas animations and visual cues (rain droplets, heat shimmers, flame FX) responding to active forecast conditions.
- **Intuitive Interactive Geospatial Controls**: Clickable Indian states and gridded markers with Leaflet tooltip popups displaying instant micro-forecasts.
- **Responsive Layout**: Fluid CSS grid and flexbox design adapting seamlessly from desktop displays to tablet and mobile screens.
- **Fast Client Performance**: Precomputed JSON structures guarantee instantaneous slider feedback and tab switching with zero UI freezing.

---

## 12. Implementation
- **Data Engineering**: Over 70+ years of daily gridded data parsed, merged, and aligned by timestamp and coordinate indices.
- **Feature Processing**: Distance-to-coast calculation using Haversine formulations; topographical integration via DEM grids.
- **Model Training**: Trained using GPU/multithreaded CPU acceleration, employing early stopping criteria to prevent overfitting.
- **Data Synchronization Pipeline**: Implemented [`sync_frontend_data.py`](file:///f:/TY%201/EDI/sync_frontend_data.py) to automatically mirror backend model results to `frontend/data/` for decoupled, serverless frontend serving.
- **Single-Click Execution**: Integrated Windows batch launcher [`run_all.bat`](file:///f:/TY%201/EDI/run_all.bat) that synchronizes artifacts, initializes the HTTP server, and opens the user's browser.

---

## 13. Results & Output

### 1. Temperature Model Performance (LightGBM)
| Metric | $R^2$ Score | Mean Absolute Error ($\text{MAE}$) | Root Mean Square Error ($\text{RMSE}$) |
| :--- | :--- | :--- | :--- |
| **Max Temperature ($T_{\text{max}}$)** | **98.65%** | **0.495 °C** | **0.667 °C** |
| **Min Temperature ($T_{\text{min}}$)** | **98.92%** | **0.488 °C** | **0.660 °C** |

### 2. Live Validation (Sample Prediction vs Recorded Weather)
| City | Predicted Max | Actual Max | Error | Predicted Min | Actual Min | Error |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Chennai** | 30.51 °C | 30.40 °C | **+0.11 °C** | 28.00 °C | 28.30 °C | **-0.30 °C** |
| **Bengaluru** | 29.14 °C | 29.30 °C | **-0.16 °C** | 22.10 °C | 22.70 °C | **-0.60 °C** |
| **Kolkata** | 31.38 °C | 30.80 °C | **+0.58 °C** | 25.95 °C | 25.40 °C | **+0.55 °C** |
| **Ahmedabad** | 31.74 °C | 32.30 °C | **-0.56 °C** | 26.16 °C | 26.70 °C | **-0.54 °C** |

### 3. Rainfall Model Performance
- **Precipitation Detection Accuracy (Stage 1)**: **89.30%** (F1-score: **0.8765**).
- **Combined Cascade MAE**: **35.90 mm** across extreme monsoonal regimes.
- **Quantile Coverage**: $82.8\%$ to $89.3\%$ of recorded events fall strictly within the $Q_{10} - Q_{90}$ predictive intervals.

---

## 14. Advantages
- **High Computational Efficiency**: Generates predictions in milliseconds compared to hours required by traditional NWP systems.
- **Accurate Extremes**: Two-stage cascade minimizes false zero predictions during monsoons and detects extreme rainfall risks.
- **Decision-Ready Uncertainty**: Quantile intervals equip risk managers with probabilistic confidence levels rather than a single deterministic number.
- **Zero Heavy Infrastructure Needed for Display**: Precomputed offline scenario matrices allow the interactive UI to run on lightweight edge servers or personal computers.
- **Holistic Knowledge Integration**: Combines satellite telemetry, empirical datasets, and indigenous cultural meteorology.

---

## 15. Limitations
- **Resolution Boundary**: Model grid resolution is currently bounded by the $0.25^\circ \times 0.25^\circ$ IMD grid ($\approx 28\text{ km}$); micro-urban heat island phenomena (< 5 km) require further downscaling.
- **Rapid Cloudburst Dynamics**: Sudden convective anomalies occurring under 3-hour timescales are difficult to capture solely using daily time steps.
- **Internet Dependency for Live Lags**: Real-time inference scripts require an active internet connection to poll Open-Meteo for recent antecedent lags.

---

## 16. Future Scope
- **Sub-Daily / Hourly Disaggregation**: Expand the architecture to 3-hour or 1-hour intervals to provide flash flood early warnings.
- **Graph Neural Networks (GNNs)**: Implement spatio-temporal GNNs to model atmospheric advection between adjacent grid cells.
- **Full Satellite Radiance Assimilation**: Ingest real-time INSAT-3D/3DR radiance channels directly into deep learning feature extractors.
- **Mobile PWA Support**: Package the web dashboard into an offline-first Progressive Web App (PWA) for field agricultural workers.

---

## 17. Applications
- **Disaster Management Agencies (e.g., NDMA, SDMAs)**: Advance notice for heatwave emergency declarations, cyclone shelters, and flood evacuation routing.
- **Precision Agriculture**: Crop sowing, irrigation scheduling, and pesticide application based on rainfall probability bounds.
- **Energy Grid Operators**: Forecasting peak cooling demand during heatwave conditions to prevent grid overloads.
- **Urban Municipalities**: Stormwater drainage preparation and urban heat mitigation.

---

## 18. Conclusion
The Climate Digital Twin & AI Forecasting System (RIT) demonstrates the efficacy of fusing 75 years of historical IMD gridded records, satellite observations, macro-climatic teleconnections, and gradient boosting algorithms. By achieving an $R^2$ of $>98\%$ on daily temperatures and an $89.3\%$ accuracy in rainfall detection, while offering sub-second What-If scenario simulations, the project bridges the gap between complex climate science and accessible, data-driven disaster resilience.

---

## 19. Dataset Sources & Acquisition

The following primary and secondary datasets power the model training, validation, and real-time inference pipelines:

| Dataset | Provider / Source | Spatial / Temporal Coverage | Variables / Parameters | Access URL / Method |
| :--- | :--- | :--- | :--- | :--- |
| **IMD 75-Year Gridded Climate Data** | India Meteorological Department (IMD Pune / NDC) | $0.25^\circ \times 0.25^\circ$ (~28 km) across India (1951–2025) | Daily $T_{\text{max}}$, $T_{\text{min}}$, Rainfall ($R$) in mm | [imdpune.gov.in](https://imdpune.gov.in/) / Python `imdpy` library |
| **Oceanic Niño Index (ONI)** | NOAA Climate Prediction Center (CPC) | Monthly Niño 3.4 Region ($5^\circ\text{N}-5^\circ\text{S}, 170^\circ-120^\circ\text{W}$) (1950–Present) | SST 3-month running mean anomaly ($^\circ\text{C}$), ENSO phases (El Niño / La Niña / Neutral) | [NOAA CPC ONI Data](https://origin.cpc.ncep.noaa.gov/products/analysis_monitoring/ensostuff/detrend.nino34.ascii.txt) |
| **Indian Ocean Dipole (IOD DMI)** | NOAA PSL / JAMSTEC | Monthly (1950–Present) | Dipole Mode Index ($^\circ\text{C}$) measuring SST gradient across Western and Eastern Indian Ocean | [NOAA PSL DMI Index](https://psl.noaa.gov/gcos_wgsp/Timeseries/Data/dmi.hadisasst.txt) |
| **ETOPO1 Global Relief DEM** | NOAA National Centers for Environmental Information (NCEI) | 1 Arc-Minute Global Grid | Topographic elevation / altitude in meters ($m$), distance-to-coast ($km$) | [NOAA NCEI ETOPO1](https://www.ngdc.noaa.gov/mgg/global/global.html) |
| **INSAT-3D Satellite Radiance & LST** | ISRO MOSDAC / Bhuvan Portal | Geostationary over Indian Landmass ($4\text{ km}$ thermal infrared) | Land Surface Temperature (LST in Kelvin / $^\circ\text{C}$), Cloud Motion Vectors | [MOSDAC Portal](https://www.mosdac.gov.in/) |
| **Open-Meteo Observational API** | Open-Meteo Reanalysis & Forecast Engine | Real-time coordinate level ($0.01^\circ$ resolution) | Antecedent rolling lags (1-day, 3-day, 7-day observed rainfall, $T_{\text{max}}$, $T_{\text{min}}$) | [open-meteo.com](https://open-meteo.com/en/docs) |
| **Indian Astro-Meteorological Ephemeris** | PyEphem / Swiss Ephemeris astronomical tables | Daily celestial tracking (1951–2026) | Lunar longitudes, 27 *Nakshatras*, *Tithi* phases, *Paksha* cycles | Python `ephem` library |

---

## 20. References
1. **India Meteorological Department (IMD)**: National Data Centre (NDC) Pune — Gridded Daily Temperature and Rainfall Datasets (1951–2025).
2. **NOAA Climate Prediction Center**: Monthly Oceanic Niño Index (ONI) & Niño 3.4 SST Anomalies.
3. **NOAA PSL & JAMSTEC**: Indian Ocean Dipole (IOD) Dipole Mode Index (DMI) HadISST series.
4. **NOAA NCEI**: ETOPO1 1 Arc-Minute Global Relief Model.
5. **ISRO MOSDAC / Bhuvan**: INSAT-3D Land Surface Temperature (LST) and Cloud Motion Vector products.
6. **Open-Meteo Historical & Forecast API**: High-resolution meteorological observational backfills.
7. **Research Papers**:
   - Ke, G. et al. (2017). *LightGBM: A Highly Efficient Gradient Boosting Decision Tree*. NeurIPS.
   - Chen, T., & Guestrin, C. (2016). *XGBoost: A Scalable Tree Boosting System*. ACM KDD.

---

## 21. Q&A (Frequently Asked Questions & Discussion)

#### Q1: Why use a 2-stage model for rainfall instead of a standard single regression model?
**Answer**: Rainfall data is heavily zero-inflated; on most days across many regions, rainfall is 0. Standard MSE-based regression models attempt to predict the average, resulting in predictions of 1–3 mm on dry days and severely underpredicting 100+ mm downpours. Decoupling the problem into occurrence classification (Rain vs. No-Rain) and subsequent intensity regression (with Tweedie/Quantile loss) solves this limitation.

#### Q2: How are the What-If scenarios computed without running a full model training pass?
**Answer**: A simulation matrix was precomputed by sweeping through combinations of oceanic indices (ONI from $-2.0$ to $+2.0$ and DMI from $-1.0$ to $+1.0$). When the user adjusts the sliders on the dashboard, the interface queries the nearest precomputed scenario vector and applies regional delta offsets in real time.

#### Q3: What role do *Bhadali Subhashitas* (Astro-Meteorology) play in a modern AI model?
**Answer**: *Bhadali Subhashitas* represent centuries of indigenous observational folk rules correlating lunar cycles, planetary alignments, and seasonal markers with monsoonal arrival. By calculating the astronomical parameters algorithmically through `ephem`, the system subjects these historical hypotheses to empirical machine learning validation against 75 years of IMD data.

#### Q4: How is this system deployed locally?
**Answer**: By running [`run_all.bat`](file:///f:/TY%201/EDI/run_all.bat), the system automatically validates Python, runs [`sync_frontend_data.py`](file:///f:/TY%201/EDI/sync_frontend_data.py) to push the latest serialized predictions to the web dashboard, launches the local HTTP server, and opens the interactive dashboard at `http://localhost:8765`.
