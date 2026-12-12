/* Centers of equal-angle 2.5° cells whose centers fall inside india.geojson.
 * Coastal cells are sampled by their centers, so coverage is representative. */
const INDIA_FORECAST_GRID = [
  [10, [77.5]],
  [12.5, [75, 77.5, 80]],
  [15, [75, 77.5, 80]],
  [17.5, [75, 77.5, 80, 82.5]],
  [20, [75, 77.5, 80, 82.5, 85]],
  [22.5, [70, 72.5, 75, 77.5, 80, 82.5, 85, 87.5]],
  [25, [72.5, 75, 77.5, 80, 82.5, 85, 87.5, 92.5]],
  [27.5, [70, 72.5, 75, 77.5, 80, 82.5, 92.5, 95]],
  [30, [75, 77.5, 80]],
  [32.5, [75, 77.5]],
  [35, [75, 77.5, 80]]
].flatMap(([lat, longitudes]) => longitudes.map(lon => ({
  id: `grid:${lat},${lon}`, lat, lon,
  // For equal angular cells, geographic area is proportional to cosine(latitude).
  areaWeight: Math.cos(lat * Math.PI / 180)
})));

const MIN_NATIONAL_COVERAGE = 0.7;

function summarizeNationalForecast(locations, state) {
  const grid = locations.filter(location => location.areaWeight);
  const expectedWeight = grid.reduce((sum, point) => sum + point.areaWeight, 0);
  const points = grid.map(point => ({ weight: point.areaWeight, sample: state.mapSamples.get(point.id) }));
  const today = istToday();
  const times = new Map();
  for (const { weight, sample } of points) {
    const time = sample?.current.time;
    if (time?.slice(0, 10) === today) times.set(time, (times.get(time) ?? 0) + weight);
  }
  const time = [...times].sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))[0]?.[0];
  function summarize(value, bins = []) {
    const result = { weight: 0, total: 0, counts: Array(bins.length + 1).fill(0) };
    for (const { sample, weight } of points) {
      const reading = sample && value(sample);
      if (!Number.isFinite(reading)) continue;
      const bin = bins.findIndex(limit => reading <= limit);
      result.counts[bin === -1 ? bins.length : bin] += weight;
      result.weight += weight;
      result.total += reading * weight;
    }
    const coverage = expectedWeight ? result.weight / expectedWeight : 0;
    return {
      coverage,
      value: coverage >= MIN_NATIONAL_COVERAGE ? Number((result.total / result.weight).toFixed(1)) : null,
      distribution: result.weight ? result.counts.map(weight => 100 * weight / result.weight) : []
    };
  }
  const meanNow = metric => summarize(sample => time && sample.current.time === time ? sample.current[metric] : null);
  const temperature = meanNow("temperature");
  const humidity = meanNow("humidity");
  const dates = [...new Set(points.flatMap(({ sample }) => sample?.daily.map(row => row.date) ?? []))].sort();
  const daily = dates.map(date => {
    const mean = metric => summarize(sample => sample.daily.find(row => row.date === date)?.[metric]);
    const max = mean("max");
    const min = mean("min");
    const rain = mean("rain");
    return { date, max: max.value, min: min.value, rain: rain.value, coverage: Math.min(max.coverage, min.coverage, rain.coverage) };
  });
  const distribution = (metric, bins) => summarize(sample => sample.daily.find(row => row.date === today)?.[metric], bins);
  const regional = locations.filter(point => point.region).flatMap(point => {
    const values = state.mapSamples.get(point.id)?.daily.find(row => row.date === today);
    return values && [values.max, values.min, values.rain].some(Number.isFinite) ? [{ name: point.id, ...values }] : [];
  });
  return {
    status: state.mapStatus,
    fetchedAt: state.mapUpdatedAt,
    count: points.filter(({ sample }) => sample?.daily.some(day => day.date === today &&
      [day.max, day.min, day.rain].some(Number.isFinite))).length,
    expected: grid.length,
    coverage: Math.min(temperature.coverage, humidity.coverage, daily.find(day => day.date === today)?.coverage ?? 0),
    temperature: distribution("max", [10, 20, 30, 40]),
    rainfall: distribution("rain", [0, 2.5, 10, 35]),
    regional,
    data: { current: { time, temperature: temperature.value, humidity: humidity.value }, daily, hourly: [] }
  };
}
