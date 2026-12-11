# Mathematical & Physical Formulations — RIT Climate Digital Twin

This document provides the complete, numbered mathematical and physical formulations used across the **RIT Climate Digital Twin** machine learning pipelines, bias-corrected climate projections, and stateful dynamical What-If simulator.

---

## 1. Nomenclature & Units

| Symbol | Description | Unit |
| :--- | :--- | :--- |
| $T_{\max}, T_{\min}, T_{\text{mean}}$ | Daily maximum, minimum, and mean air temperature | $^\circ\text{C}$ |
| $T_d, T_d^{\text{eff}}$ | Dew-point temperature and effective scenario dew-point | $^\circ\text{C}$ |
| $R_t, R(d)$ | Daily precipitation (rainfall) | $\text{mm/day}$ |
| $\text{RH}$ | Afternoon relative humidity | $\%$ |
| $S_d, C_{\max}$ | Root-zone soil moisture and soil capacity ($200\text{ mm}$) | $\text{mm}$ |
| $\text{PET}, \text{AET}$ | Potential and water-limited actual evapotranspiration | $\text{mm/day}$ |
| $Q_{\text{runoff}}$ | Daily saturation-excess and infiltration-excess runoff | $\text{mm/day}$ |
| $R_a$ | Extraterrestrial solar radiation (water equivalent) | $\text{mm/day}$ |
| $\text{CO}_2$ | Atmospheric carbon dioxide concentration | $\text{ppm}$ |
| $\Delta F$ | Radiative forcing anomaly relative to $424\text{ ppm}$ baseline | $\text{W/m}^2$ |
| $\phi, \text{DOY}, m$ | Latitude (rad), Day of Year ($1\text{–}365$), Calendar Month ($1\text{–}12$) | — |

---

## 2. Cyclical & Spatial Feature Encoding

To preserve periodic continuity across year and month boundaries in tree-based ML models:

$$\text{Month}_{\sin} = \sin\left(\frac{2\pi m}{12}\right), \qquad \text{Month}_{\cos} = \cos\left(\frac{2\pi m}{12}\right) \tag{1}$$

$$\text{Day}_{\sin} = \sin\left(\frac{2\pi \cdot \text{DOY}}{365}\right), \qquad \text{Day}_{\cos} = \cos\left(\frac{2\pi \cdot \text{DOY}}{365}\right) \tag{2}$$

---

## 3. Daily Temperature & Rainfall ML Pipelines

### 3.1 LightGBM Temperature Regressors
Independent gradient-boosted regression trees predict daily $T_{\max}$ and $T_{\min}$ from historical lags, oceanic teleconnections ($\text{ONI}, \text{DMI}$), topographic features ($\text{Elevation}, \text{Dist\_Coast}$), and cyclical encodings:

$$\hat{T}_{\max, t} = f_{\text{LGBM}}^{\max}(\mathbf{x}_t), \qquad \hat{T}_{\min, t} = f_{\text{LGBM}}^{\min}(\mathbf{x}_t) \tag{3}$$

### 3.2 Two-Stage Zero-Inflated Rainfall Cascade
Because daily precipitation is zero-inflated and right-skewed:

1. **Stage 1 — Rain Occurrence Classifier (XGBoost):**
   $$p_{\text{rain}, t} = P(R_t > 0.1\text{ mm} \mid \mathbf{x}_t) \tag{4}$$

2. **Stage 2 — Conditional Intensity Regressor (LightGBM Tweedie / XGBoost):**
   $$\hat{R}_t = \mathbb{I}(p_{\text{rain}, t} \ge 0.5) \cdot \max\Bigl(0,\ f_{\text{reg}}(\mathbf{x}_t)\Bigr) \tag{5}$$

   Uncertainty is quantified via quantile regression bounds $[Q_{10}(\mathbf{x}_t),\ Q_{90}(\mathbf{x}_t)]$ targeting $80\%$ empirical coverage.

---

## 4. CMIP6 Bias Correction & Ensemble Weighting

### 4.1 Quantile Delta Mapping (QDM)
Let $F_{o,m}$, $F_{m,h,m}$, and $F_{m,f,m}$ be the empirical CDFs for calendar month $m$ of ERA5 observations ($1991\text{–}2020$), historical CMIP6 ($1991\text{–}2020$), and future CMIP6, respectively. Given quantile level $\tau_t = F_{m,f,m}(x_{m,f}(t))$:

- **Temperature ($T_{\max}, T_{\min}$ — Additive Delta):**
  $$\Delta_t = x_{m,f}(t) - F_{m,h,m}^{-1}(\tau_t) \tag{6}$$
  $$\hat{x}_{\text{BC}}(t) = F_{o,m}^{-1}(\tau_t) + \Delta_t \tag{7}$$

- **Precipitation (Wet-Day Frequency Adjustment + Multiplicative Delta):**
  Let $\theta_{\text{wet}}$ be the model quantile matching the observed wet-day frequency $P(R_{\text{obs}} > 0.1\text{ mm})$. For wet days ($x_{m,f}(t) > \theta_{\text{wet}}$):
  $$\delta_t = \text{clip}\left(\frac{x_{m,f}(t)}{\max\bigl(0.1,\ F_{m,f,m}^{-1}(\tau_t)\bigr)},\ 0.3,\ 3.0\right) \tag{8}$$
  $$\hat{R}_{\text{BC}}(t) = F_{o,m,\text{wet}}^{-1}(\tau_t) \cdot \delta_t \tag{9}$$

### 4.2 Knutti Skill & Independence Ensemble Weighting
For each CMIP6 model $i \in \{1,\dots,M\}$ evaluated against ERA5 over $2000\text{–}2025$:

$$D_i = |\bar{T}_i - \bar{T}_{\text{obs}}| + 20|\beta_i - \beta_{\text{obs}}| + \frac{|\bar{R}_i - \bar{R}_{\text{obs}}|}{\max(100,\ \bar{R}_{\text{obs}})} \tag{10}$$

$$w_i \propto \frac{\exp\bigl(-D_i^2 / \sigma_D^2\bigr)}{1 + \sum_{j \neq i} \exp\bigl(-\text{MSE}(T_i, T_j) / 0.5\bigr)}, \qquad \sum_{i=1}^M w_i = 1 \tag{11}$$

where $\beta$ is the linear temperature trend slope ($^\circ\text{C/yr}$) and $\sigma_D = \max(0.3,\ \text{median}(D))$.

### 4.3 Continuous Ranked Probability Score (CRPS)
For out-of-time hindcast validation ($2015\text{–}2025$) against ERA5 observation $y$:

$$\text{CRPS}(F_{\text{ens}}, y) = \frac{1}{M}\sum_{i=1}^M |x_i - y| - \frac{1}{2M^2}\sum_{i=1}^M\sum_{j=1}^M |x_i - x_j| \tag{12}$$

---

## 5. Stateful Dynamical What-If Simulator

### 5.1 $\text{CO}_2$ Radiative Forcing & Transient Warming
$$\Delta F = 5.35 \ln\left(\frac{\text{CO}_2}{424}\right), \qquad \Delta T_{\text{CO}_2} = 0.55 \cdot \Delta F \tag{13}$$

### 5.2 Bivariate Cholesky Correlated Shocks & AR(1) Persistence
For lead day $d \in \{0,\dots,13\}$ with lead-dependent spread $\sigma_T(d) = \text{RMSE}_T \cdot (0.65 + 0.03 d)$ and seasonal temperature–rainfall correlation $\rho \in \{-0.45\text{ (warm/monsoon)},\ -0.20\text{ (winter)}\}$:

$$z_T \sim \mathcal{N}(0, 1), \qquad z_R = \rho\, z_T + \sqrt{1 - \rho^2}\, \mathcal{N}(0, 1) \tag{14}$$

$$T_{\text{anom}}(d) = 0.72\, T_{\text{anom}}(d-1) + 0.28\,(\Delta T_{\text{input}} + \Delta T_{\text{CO}_2}) + z_T \cdot \sigma_T(d) \tag{15}$$

initialized at steady state $T_{\text{anom}}(0) = \Delta T_{\text{input}} + \Delta T_{\text{CO}_2}$ to prevent Day-1 spin-up damping.

### 5.3 Coupled Temperature with Soil, Rain & Humidity Feedbacks
$$T_{\max}(d) = T_{\max,\text{base}}(d) + T_{\text{anom}}(d) - 1.4\left(\frac{S_{d-1} - 100}{100}\right) - \min\bigl(2.5,\ 0.025\,\tilde{R}_d\bigr) - 0.025\,\Delta\text{RH} \tag{16}$$

$$T_{\min}(d) = \min\Bigl(T_{\max}(d) - 1.5,\ T_{\min,\text{base}}(d) + 0.7\Delta T_{\min} + 0.9\Delta T_{\text{CO}_2} + 0.5(T_{\text{anom}}(d) - \Delta T_{\text{input}}) + 0.03\,\Delta\text{RH}\Bigr) \tag{17}$$

### 5.4 Heavy-Tail Clausius–Clapeyron Rainfall Scaling
$$R_{\text{raw}}(d) = \bigl(R_{\text{base}}(d)\cdot s_R + R_{\text{add}}\bigr)\cdot \max(0.7,\ 1 + 0.006\,\Delta\text{RH})\cdot \exp\bigl(0.22\, z_R - 0.02\bigr) \tag{18}$$

$$R(d) = \begin{cases} R_{\text{raw}}(d), & R_{\text{raw}}(d) \le 25\text{ mm} \\ 25 + \bigl(R_{\text{raw}}(d) - 25\bigr)\cdot \max\bigl(0.7,\ 1 + 0.07\, T_{\text{anom}}(d)\bigr), & R_{\text{raw}}(d) > 25\text{ mm} \end{cases} \tag{19}$$

### 5.5 FAO-56 Extraterrestrial Radiation ($R_a$) & Water-Limited Soil Balance
For latitude $\phi$ (radians) and day of year $\text{DOY}$:

$$d_r = 1 + 0.033\cos\left(\frac{2\pi\,\text{DOY}}{365}\right), \quad \delta = 0.409\sin\left(\frac{2\pi\,\text{DOY}}{365} - 1.39\right), \quad \omega_s = \arccos(-\tan\phi\tan\delta) \tag{20}$$

$$R_a = \frac{1}{2.45}\cdot \frac{24\cdot 60}{\pi}\cdot 0.0820\, d_r \Bigl(\omega_s \sin\phi\sin\delta + \cos\phi\cos\delta\sin\omega_s\Bigr) \tag{21}$$

$$\text{PET}(d) = 0.0023\bigl(T_{\text{mean}}(d) + 17.8\bigr)\sqrt{\max(1,\ T_{\max}(d) - T_{\min}(d))}\cdot R_a \cdot \text{clamp}(1 - 0.004\,\Delta\text{RH},\ 0.75,\ 1.25) \tag{22}$$

$$\text{AET}(d) = \text{PET}(d)\cdot \min\left(1,\ \frac{S_{d-1}}{0.5\, C_{\max}}\right) \tag{23}$$

$$Q_{\text{runoff}}(d) = 0.65\max\bigl(0,\ S_{d-1} + R(d) - 0.85\, C_{\max}\bigr) + 0.35\max\bigl(0,\ R(d) - 60\bigr) \tag{24}$$

$$S_d = \text{clamp}\bigl(S_{d-1} + R(d) - \text{AET}(d) - Q_{\text{runoff}}(d),\ 0,\ C_{\max}\bigr), \qquad \text{CumDeficit} = \sum_{d=1}^N \bigl(\text{PET}(d) - \text{AET}(d)\bigr) \tag{25}$$

### 5.6 Magnus Dewpoint Conservation & NOAA Rothfusz Heat Index
$$e_s(T) = 6.112\exp\left(\frac{17.625\, T}{243.04 + T}\right) \tag{26}$$

$$T_d^{\text{eff}}(d) = T_{d,\text{base}}(d) + \beta\, T_{\text{anom}}(d) + \text{clamp}\bigl(0.08(R(d) - R_{\text{base}}(d)) + 0.015(S_d - S_0),\ -2.5,\ 3.5\bigr) \tag{27}$$

$$\text{RH}(d) = \text{clamp}\left(100\cdot \frac{e_s\bigl(\min(T_{\max}(d),\ T_d^{\text{eff}}(d))\bigr)}{e_s\bigl(T_{\max}(d)\bigr)} + \Delta\text{RH},\ 8,\ 98\right) \tag{28}$$

For $T_{\max} \ge 27^\circ\text{C}$ (converted to $^\circ\text{F}$ as $T_F$ with relative humidity $R$):

$$\begin{aligned}
HI_F &= -42.379 + 2.04901523\,T_F + 10.14333127\,R - 0.22475541\,T_F R \\
&\quad - 0.00683783\,T_F^2 - 0.05481717\,R^2 + 0.00122874\,T_F^2 R \\
&\quad + 0.00085282\,T_F R^2 - 0.00000199\,T_F^2 R^2
\end{aligned} \tag{29}$$
