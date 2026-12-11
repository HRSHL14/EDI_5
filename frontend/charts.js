/**
 * charts.js — Chart.js powered visualizations
 * Temperature trend, Rainfall bar, LSTM time-series
 */

let tempChart    = null;
let rainfallChart= null;
let lstmChart    = null;

// ── CHART DEFAULTS ──
const CHART_DEFAULTS = {
  animation: false,
  plugins: {
    legend: {
      labels: {
        color:    "#475569",
        font:     { family: "Inter", size: 11 },
        boxWidth: 10,
        padding:  16
      }
    },
    tooltip: {
      backgroundColor: "#ffffff",
      borderColor:     "#cbd5e1",
      borderWidth:     1,
      titleColor:      "#0284c7",
      bodyColor:       "#0f172a",
      padding:         10,
      cornerRadius:    8,
      displayColors:   true
    }
  },
  scales: {
    x: {
      ticks: { color: "#64748b", font: { size: 10 } },
      grid:  { color: "rgba(148,163,184,0.18)", drawBorder: false }
    },
    y: {
      ticks: { color: "#64748b", font: { size: 10 } },
      grid:  { color: "rgba(148,163,184,0.18)", drawBorder: false }
    }
  }
};

// ── TEMPERATURE Y-AXIS SCALE HELPER ──
function computeTempYBounds(maxData, minData) {
  const vals = [...(maxData || []), ...(minData || [])].filter(v => typeof v === "number" && !isNaN(v));
  if (vals.length === 0) return { min: 0, max: 50 };
  const rawMin = Math.min(...vals);
  const rawMax = Math.max(...vals);
  const pad = Math.max(2, Math.round((rawMax - rawMin) * 0.15));
  return {
    min: Math.floor((rawMin - pad) / 2) * 2,
    max: Math.ceil((rawMax + pad) / 2) * 2
  };
}

// ── TEMPERATURE TREND CHART ──
function initTempChart() {
  const ctx = document.getElementById("tempChart");
  if (!ctx) return;

  const labels  = FORECAST_7DAY.map(d => d.date);
  const maxData = FORECAST_7DAY.map(d => d.max_temp);
  const minData = FORECAST_7DAY.map(d => d.min_temp);
  const yBounds = computeTempYBounds(maxData, minData);

  tempChart = new Chart(ctx, {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          label:           "Max Temp (°C)",
          data:            maxData,
          borderColor:     "#ef4444",
          backgroundColor: "rgba(239,68,68,0.10)",
          pointBackgroundColor: "#ef4444",
          pointRadius:     4,
          pointHoverRadius:6,
          borderWidth:     2.5,
          tension:         0.35,
          fill:            true
        },
        {
          label:           "Min Temp (°C)",
          data:            minData,
          borderColor:     "#0284c7",
          backgroundColor: "rgba(2,132,199,0.08)",
          pointBackgroundColor: "#0284c7",
          pointRadius:     4,
          pointHoverRadius:6,
          borderWidth:     2,
          tension:         0.35,
          fill:            true
        }
      ]
    },
    options: {
      responsive:         true,
      maintainAspectRatio:false,
      ...CHART_DEFAULTS,
      scales: {
        ...CHART_DEFAULTS.scales,
        y: {
          ...CHART_DEFAULTS.scales.y,
          min:   yBounds.min,
          max:   yBounds.max,
          ticks: {
            ...CHART_DEFAULTS.scales.y.ticks,
            stepSize: Math.max(2, Math.ceil((yBounds.max - yBounds.min) / 6 / 2) * 2)
          },
          title: { display: true, text: "Temperature (°C)", color: "#475569", font: { size: 10 } }
        }
      }
    }
  });
}

// ── RAINFALL BAR CHART ──
function initRainfallChart() {
  const ctx = document.getElementById("rainfallChart");
  if (!ctx) return;

  const labels   = FORECAST_7DAY.map(d => d.date);
  const rainData = FORECAST_7DAY.map(d => d.rainfall);

  // Color bars with single primary color shade
  const barColors = rainData.map(v =>
    v === 0 ? "rgba(148, 163, 184, 0.4)" : "#0284c7"
  );

  rainfallChart = new Chart(ctx, {
    type: "bar",
    data: {
      labels,
      datasets: [{
        label:           "Rainfall (mm)",
        data:            rainData,
        backgroundColor: barColors,
        borderColor:     rainData.map(v => v > 0 ? "#0284c7" : "transparent"),
        borderWidth:     1,
        borderRadius:    4,
        borderSkipped:   false
      }]
    },
    options: {
      responsive:         true,
      maintainAspectRatio:false,
      ...CHART_DEFAULTS,
      plugins: {
        ...CHART_DEFAULTS.plugins,
        tooltip: {
          ...CHART_DEFAULTS.plugins.tooltip,
          callbacks: {
            label: ctx => ` ${ctx.parsed.y} mm${ctx.parsed.y === 0 ? " — Dry day" : ""}`
          }
        }
      },
      scales: {
        ...CHART_DEFAULTS.scales,
        y: {
          ...CHART_DEFAULTS.scales.y,
          min:   0,
          title: { display: true, text: "Rainfall (mm)", color: "#4a6080", font: { size: 10 } }
        }
      }
    }
  });
}

// ── LSTM TIME-SERIES CHART ──
function initLSTMChart() {
  const ctx = document.getElementById("lstmChart");
  if (!ctx) return;

  const { labels, predicted, actual } = LSTM_SERIES;

  lstmChart = new Chart(ctx, {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          label:            "LSTM Predicted",
          data:             predicted,
          borderColor:      "#64748b",
          backgroundColor:  "rgba(100, 116, 139, 0.08)",
          pointBackgroundColor: "#64748b",
          pointRadius:      2,
          pointHoverRadius: 5,
          borderWidth:      2,
          borderDash:       [4, 2],
          tension:          0.4,
          fill:             true
        },
        {
          label:            "Observed",
          data:             actual,
          borderColor:      "#0284c7",
          backgroundColor:  "transparent",
          pointBackgroundColor: "#0284c7",
          pointRadius:      2,
          pointHoverRadius: 5,
          borderWidth:      2,
          tension:          0.4,
          fill:             false,
          spanGaps:         false
        }
      ]
    },
    options: {
      responsive:         true,
      maintainAspectRatio:false,
      animation:          { duration: 1200, easing: "easeInOutCubic" },
      plugins: {
        ...CHART_DEFAULTS.plugins,
        legend: {
          ...CHART_DEFAULTS.plugins.legend,
          position: "top"
        },
        tooltip: {
          ...CHART_DEFAULTS.plugins.tooltip,
          callbacks: {
            label: ctx => ` ${ctx.dataset.label}: ${ctx.parsed.y}°C`
          }
        }
      },
      scales: {
        x: {
          ...CHART_DEFAULTS.scales.x,
          ticks: {
            ...CHART_DEFAULTS.scales.x.ticks,
            maxTicksLimit: 8
          }
        },
        y: {
          ...CHART_DEFAULTS.scales.y,
          title: { display: true, text: "Temp (°C)", color: "#4a6080", font: { size: 9 } }
        }
      }
    }
  });
}

// ── UPDATE CHARTS ON REGION CHANGE ──
function updateChartsForRegion(regionKey) {
  if (typeof getCityModelValues === "function") {
    const vals = getCityModelValues(regionKey);
    const baseMax = vals.maxTemp;
    const baseMin = vals.minTemp;
    
    const maxData = FORECAST_7DAY.map((d, i) => +(baseMax + (i === 2 ? 1.6 : i === 5 ? -2.1 : (i - 3) * 0.4)).toFixed(1));
    const minData = FORECAST_7DAY.map((d, i) => +(baseMin + (i === 2 ? 0.8 : i === 5 ? -1.0 : (i - 3) * 0.2)).toFixed(1));
    
    updateTempChartData(maxData, minData);
    return;
  }

  if (regionKey === "all") {
    updateTempChartData(FORECAST_7DAY.map(d => d.max_temp), FORECAST_7DAY.map(d => d.min_temp));
  } else {
    const offset = { ahmedabad: 3, delhi: 4, mumbai: -1, chennai: -2, kolkata: 1, bengaluru: -3, jaipur: 5, bhubaneswar: 0 };
    const o = offset[regionKey] || 0;
    updateTempChartData(
      FORECAST_7DAY.map(d => +(d.max_temp + o + (Math.random() - 0.5)).toFixed(1)),
      FORECAST_7DAY.map(d => +(d.min_temp + o * 0.6 + (Math.random() - 0.5)).toFixed(1))
    );
  }
}

function updateTempChartData(maxData, minData, labels) {
  if (!tempChart) return;
  const yBounds = computeTempYBounds(maxData, minData);
  if (Array.isArray(labels) && labels.length > 0) {
    tempChart.data.labels = labels;
  }
  tempChart.data.datasets[0].data = maxData;
  tempChart.data.datasets[1].data = minData;
  tempChart.options.scales.y.min = yBounds.min;
  tempChart.options.scales.y.max = yBounds.max;
  tempChart.options.scales.y.ticks.stepSize = Math.max(2, Math.ceil((yBounds.max - yBounds.min) / 6 / 2) * 2);
  tempChart.update("none");
}

function updateRainfallChartData(rainData, labels) {
  if (!rainfallChart) return;
  if (Array.isArray(labels) && labels.length > 0) {
    rainfallChart.data.labels = labels;
  }
  rainfallChart.data.datasets[0].data = rainData;
  rainfallChart.data.datasets[0].backgroundColor = rainData.map(v =>
    v === 0 ? "rgba(148, 163, 184, 0.4)" : "#0284c7"
  );
  rainfallChart.data.datasets[0].borderColor = rainData.map(v => v > 0 ? "#0284c7" : "transparent");
  rainfallChart.update("none");
}

function initAllCharts() {
  initTempChart();
  initRainfallChart();
  initLSTMChart();
}
