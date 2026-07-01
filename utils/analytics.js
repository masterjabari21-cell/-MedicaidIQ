// Analytics utilities: anomaly detection, forecasting, risk scoring

/** Z-score based anomaly detection */
function zScoreAnomalies(values, threshold = 2.0) {
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length;
  const std = Math.sqrt(variance);
  return values.map((v, i) => ({
    index: i,
    value: v,
    zScore: std === 0 ? 0 : (v - mean) / std,
    isAnomaly: std > 0 && Math.abs((v - mean) / std) > threshold,
  }));
}

/** Simple linear regression — returns slope, intercept, r2 */
function linearRegression(y) {
  const n = y.length;
  const x = Array.from({ length: n }, (_, i) => i);
  const sx = x.reduce((a, b) => a + b, 0);
  const sy = y.reduce((a, b) => a + b, 0);
  const sxy = x.reduce((s, xi, i) => s + xi * y[i], 0);
  const sxx = x.reduce((s, xi) => s + xi * xi, 0);
  const slope = (n * sxy - sx * sy) / (n * sxx - sx * sx);
  const intercept = (sy - slope * sx) / n;
  const yHat = x.map(xi => slope * xi + intercept);
  const ssTot = y.reduce((s, yi) => s + (yi - sy / n) ** 2, 0);
  const ssRes = y.reduce((s, yi, i) => s + (yi - yHat[i]) ** 2, 0);
  const r2 = ssTot === 0 ? 1 : 1 - ssRes / ssTot;
  return { slope, intercept, r2, yHat };
}

/** Forecast next N points beyond the series using linear trend + seasonal noise */
function forecastLinear(values, steps = 12) {
  const { slope, intercept } = linearRegression(values);
  const n = values.length;
  return Array.from({ length: steps }, (_, i) => {
    const trend = slope * (n + i) + intercept;
    const noise = (Math.random() - 0.5) * 0.4;
    return +Math.max(0, trend + noise).toFixed(2);
  });
}

/** Confidence band for forecast (simple ±1.5× residual std) */
function forecastBand(values, forecast) {
  const { yHat } = linearRegression(values);
  const residuals = values.map((v, i) => v - yHat[i]);
  const std = Math.sqrt(residuals.reduce((s, r) => s + r * r, 0) / residuals.length);
  const band = 1.5 * std;
  return forecast.map(f => ({
    value: f,
    upper: +(f + band).toFixed(2),
    lower: +(Math.max(0, f - band)).toFixed(2),
  }));
}

/** Provider risk scoring — composite of claims volume, avg claim, and z-score deviation */
function scoreProviders(providers) {
  const avgClaims = providers.reduce((s, p) => s + p.claims, 0) / providers.length;
  const avgClaim  = providers.reduce((s, p) => s + p.avg_claim, 0) / providers.length;
  return providers.map(p => {
    const volumeScore  = Math.min(1, p.claims / (avgClaims * 2));
    const amountScore  = Math.min(1, p.avg_claim / (avgClaim * 2));
    const composite = +(0.4 * volumeScore + 0.4 * amountScore + 0.2 * p.risk).toFixed(2);
    return { ...p, composite_score: composite };
  }).sort((a, b) => b.composite_score - a.composite_score);
}

/** Drug price anomaly — flag drugs whose price deviates >20% from their rolling mean */
function detectDrugAnomalies(drugs) {
  return drugs.map(drug => {
    const trend = drug.trend;
    const anomalies = zScoreAnomalies(trend, 1.5);
    const lastFew = trend.slice(-4);
    const rollingMean = lastFew.reduce((a, b) => a + b, 0) / lastFew.length;
    const latestZ = anomalies[anomalies.length - 1];
    return {
      ...drug,
      rolling_mean: +rollingMean.toFixed(2),
      latest_z: +latestZ.zScore.toFixed(2),
      anomaly_points: anomalies.filter(a => a.isAnomaly).map(a => a.index),
    };
  });
}

module.exports = { zScoreAnomalies, linearRegression, forecastLinear, forecastBand, scoreProviders, detectDrugAnomalies };

/**
 * Detect manipulation / processing bottlenecks by comparing applications vs processed throughput
 * Input: records array where each record includes at least: state, timestamp, applications, processed, anomaly_score
 * Returns: alerts by state with simple rules:
 *  - backlogRatio: applications_ma / processed_ma
 *  - anomalyZ: z-score of anomaly_score series
 *  - flagged when backlogRatio > 1.5 && anomalyZ > 1.8 OR recent app growth >> processed growth
 */
function detectManipulation(records, opts = {}) {
  const window = opts.window || 3; // lookback window in records (assumes sorted by time asc)
  // group by state
  const byState = {};
  records.forEach(r => {
    const s = (r.state || 'UNKNOWN');
    byState[s] = byState[s] || [];
    byState[s].push(r);
  });

  const alerts = [];
  Object.keys(byState).forEach(state => {
    const series = byState[state];
    // ensure numeric fields
    const apps = series.map(r => Number(r.applications || r.app_count || 0));
    const proc = series.map(r => Number(r.processed || r.process_count || 0));
    const anom = series.map(r => Number(r.anomaly_score || r.anomaly || 0));
    if (apps.length < 2 || proc.length < 2) return;

    // moving averages (simple) of last window and prior window
    function ma(arr, endIdx, w) { const start = Math.max(0, endIdx - w + 1); const slice = arr.slice(start, endIdx + 1); return slice.reduce((s,v)=>s+v,0)/slice.length; }
    const lastIdx = apps.length - 1;
    const prevIdx = Math.max(0, lastIdx - window);
    const appsLastMA = ma(apps, lastIdx, window);
    const procLastMA = ma(proc, lastIdx, window);
    const appsPrevMA = ma(apps, prevIdx, window);
    const procPrevMA = ma(proc, prevIdx, window);

    const backlogRatio = procLastMA === 0 ? (appsLastMA > 0 ? Infinity : 0) : appsLastMA / (procLastMA || 1);

    // anomaly z-score
    const anomStats = zScoreAnomalies(anom.filter(n => !Number.isNaN(n)), 1.8);
    const latestAnom = anom.length ? anom[anom.length - 1] : 0;
    const latestAnomZ = anomStats.length ? anomStats[anomStats.length - 1].zScore : 0;

    // growths
    const appsGrowthPct = appsPrevMA === 0 ? (appsLastMA === 0 ? 0 : 1) : (appsLastMA - appsPrevMA) / Math.max(1, appsPrevMA);
    const procGrowthPct = procPrevMA === 0 ? (procLastMA === 0 ? 0 : 1) : (procLastMA - procPrevMA) / Math.max(1, procPrevMA);

    const suspicious = (backlogRatio > (opts.backlogThreshold || 1.5) && Math.abs(latestAnomZ) > (opts.anomZ || 1.8))
      || (appsGrowthPct > 0.5 && procGrowthPct < 0.1)
      || (appsGrowthPct > procGrowthPct * 2 && appsGrowthPct > 0.25);

    if (suspicious) {
      alerts.push({
        state,
        backlogRatio: +backlogRatio.toFixed(2),
        appsLastMA: +appsLastMA.toFixed(1),
        procLastMA: +procLastMA.toFixed(1),
        appsGrowthPct: +(appsGrowthPct * 100).toFixed(1),
        procGrowthPct: +(procGrowthPct * 100).toFixed(1),
        latestAnomaly: +latestAnom,
        latestAnomalyZ: +latestAnomZ.toFixed(2),
        reason: backlogRatio > (opts.backlogThreshold || 1.5) ? 'High backlog vs throughput' : 'Applications outpacing processing',
      });
    }
  });

  return alerts.sort((a,b) => b.backlogRatio - a.backlogRatio);
}

module.exports.detectManipulation = detectManipulation;

/**
 * Detect state-level drug utilization growth drivers between two years (2024 vs 2025)
 * Expects records with: 'Product Name', 'Year_Tag', 'Total Amount Reimbursed'
 * Returns per-drug aggregates and ranked drivers of spending growth.
 */
function detectStateDrugUtilization(records, opts = {}) {
  const keyName = opts.nameKey || 'Product Name';
  const yearKey = opts.yearKey || 'Year_Tag';
  const amountKey = opts.amountKey || 'Total Amount Reimbursed';

  const byDrug = {};
  records.forEach(r => {
    const name = (r[keyName] || '').trim();
    const year = Number(r[yearKey]);
    const amt = Number(r[amountKey]) || 0;
    if (!name) return;
    byDrug[name] = byDrug[name] || { name, y2024: 0, y2025: 0 };
    if (year === 2024) byDrug[name].y2024 += amt;
    if (year === 2025) byDrug[name].y2025 += amt;
  });

  const drugs = Object.values(byDrug).map(d => {
    const delta = d.y2025 - d.y2024;
    const pct = d.y2024 === 0 ? (d.y2025 === 0 ? 0 : 100) : (delta / d.y2024) * 100;
    return { name: d.name, y2024: +d.y2024.toFixed(2), y2025: +d.y2025.toFixed(2), delta: +delta.toFixed(2), pct: +pct.toFixed(2) };
  });

  // compute z-score on delta to flag anomalous growth
  const deltas = drugs.map(d => d.delta);
  const mean = deltas.reduce((s,x) => s+x, 0) / Math.max(1, deltas.length);
  const variance = deltas.reduce((s,x) => s + (x - mean) ** 2, 0) / Math.max(1, deltas.length);
  const std = Math.sqrt(variance);

  drugs.forEach(d => {
    d.z = std === 0 ? 0 : +( (d.delta - mean) / std ).toFixed(2);
  });

  // total delta and contribution
  const totalDelta = drugs.reduce((s,d) => s + (d.delta > 0 ? d.delta : 0), 0);
  drugs.forEach(d => { d.contribution_pct = totalDelta === 0 ? 0 : +((d.delta > 0 ? d.delta : 0) / totalDelta * 100).toFixed(2); });

  // sort drivers by absolute delta desc
  const drivers = drugs.sort((a,b) => Math.abs(b.delta) - Math.abs(a.delta));

  // top anomalous by z (positive growth)
  const anomalous = drivers.filter(d => d.z > (opts.zThreshold || 2)).slice(0, 50);

  return { totalDelta: +totalDelta.toFixed(2), drivers: drivers.slice(0, 200), anomalous };
}

module.exports.detectStateDrugUtilization = detectStateDrugUtilization;

/**
 * Forecast enrollment for a state given records (CSV-parsed rows)
 * - groups by month (ISO YYYY-MM-01), aggregates duplicates by mean
 * - infers cadence from dates
 * - returns history, monthly values, 3-month forecast and bands, baseline growth
 */
function forecastEnrollmentForState(records, opts = {}) {
  const dateKey = opts.dateKey || 'Date';
  const valueKey = opts.valueKey || 'Total Medicaid and CHIP Enrollment';

  // parse and group by month
  const byMonth = {};
  records.forEach(r => {
    const d = r[dateKey];
    if (!d) return;
    const month = (new Date(d)).toISOString().slice(0,10).replace(/-\d{2}$/, '-01');
    const v = Number(r[valueKey]);
    if (Number.isFinite(v)) {
      byMonth[month] = byMonth[month] || [];
      byMonth[month].push(v);
    }
  });

  const months = Object.keys(byMonth).sort();
  const values = months.map(m => {
    const arr = byMonth[m];
    const sum = arr.reduce((s, x) => s + x, 0);
    return +(sum / arr.length).toFixed(2);
  });

  if (values.length === 0) return { error: 'no values' };

  // baseline growth per month from linear regression
  const lr = linearRegression(values);
  const monthlySlope = lr.slope; // units per month
  const monthlyPct = (monthlySlope / Math.max(1, values[values.length-1])) * 100;

  // 3-month forecast
  const steps = opts.steps || 3;
  const raw = forecastLinear(values, steps);
  const band = forecastBand(values, raw);

  // detect spikes/drops on percent change series
  const pctChanges = [];
  for (let i = 1; i < values.length; i++) {
    const pct = (values[i] - values[i-1]) / Math.max(1, values[i-1]);
    pctChanges.push(+pct.toFixed(4));
  }
  const changeAnoms = zScoreAnomalies(pctChanges.map(p => p * 100), 2.5) // percent points
    .map((a, idx) => ({ index: idx + 1, date: months[idx + 1], pct: +(pctChanges[idx] * 100).toFixed(2), z: +a.zScore.toFixed(2), isAnomaly: a.isAnomaly }))
    .filter(x => x.isAnomaly);

  return {
    months,
    values,
    forecast: {
      steps,
      raw,
      band,
      labels: months.slice(-1).map(m => m).concat(Array.from({ length: steps }, (_, i) => {
        const last = new Date(months[months.length - 1]);
        last.setMonth(last.getMonth() + 1 + i);
        return last.toISOString().slice(0,10);
      }))
    },
    baseline: {
      monthlySlope: +monthlySlope.toFixed(2),
      monthlyPct: +monthlyPct.toFixed(3)
    },
    anomalies: changeAnoms,
    latest: { date: months[months.length -1], value: values[values.length -1] }
  };
}

module.exports.forecastEnrollmentForState = forecastEnrollmentForState;
