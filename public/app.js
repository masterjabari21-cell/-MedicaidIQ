// ═══════════════════════════════════════════════════════
// MedicaidIQ — Client-side Application
// Chart.js visualizations + API data binding
// ═══════════════════════════════════════════════════════

// ─── Chart defaults ────────────────────────────────────
Chart.defaults.font.family = "'Plus Jakarta Sans', system-ui, sans-serif";
Chart.defaults.font.size = 12;
Chart.defaults.color = '#9CA3AF';
Chart.defaults.plugins.legend.display = false;
Chart.defaults.plugins.tooltip.backgroundColor = '#1C1C1E';
Chart.defaults.plugins.tooltip.titleColor = '#fff';
Chart.defaults.plugins.tooltip.bodyColor = '#D1D5DB';
Chart.defaults.plugins.tooltip.cornerRadius = 8;
Chart.defaults.plugins.tooltip.padding = 10;

const C = {
  green:       '#1E7F52',
  greenLight:  'rgba(30,127,82,0.1)',
  amber:       '#D97706',
  amberLight:  'rgba(217,119,6,0.1)',
  red:         '#DC2626',
  redLight:    'rgba(220,38,38,0.1)',
  blue:        '#2563EB',
  blueLight:   'rgba(37,99,235,0.08)',
  purple:      '#7C3AED',
  purpleLight: 'rgba(124,58,237,0.1)',
  border:      '#E8DFD0',
};

// ─── Utility ────────────────────────────────────────────
const $ = id => document.getElementById(id);
const fmt = (n, decimals = 1) => n == null ? '—' : Number(n).toFixed(decimals);
const fmtM = n => `$${fmt(n, 1)}M`;
const fmtPct = n => `${n > 0 ? '+' : ''}${fmt(n, 1)}%`;

function riskColor(score) {
  if (score >= 0.8) return C.red;
  if (score >= 0.5) return C.amber;
  return C.green;
}

function riskPill(score, flag) {
  if (score >= 0.8) return `<span class="pill pill-critical">● Critical</span>`;
  if (score >= 0.5) return `<span class="pill pill-warning">● High</span>`;
  if (score >= 0.3) return `<span class="pill pill-info">● Medium</span>`;
  return `<span class="pill pill-normal">● Low</span>`;
}

// ─── DASHBOARD ──────────────────────────────────────────
async function initDashboard() {
  const [dashData, enrollData, fraudData, drugData] = await Promise.all([
    fetch('/api/dashboard').then(r => r.json()),
    fetch('/api/enrollment').then(r => r.json()),
    fetch('/api/fraud').then(r => r.json()),
    fetch('/api/drugs').then(r => r.json()),
  ]);

  // KPIs
  $('kpi-grid').innerHTML = `
    <div class="kpi-card green">
      <div class="kpi-icon">👥</div>
      <div class="kpi-label">Total Enrolled</div>
      <div class="kpi-value">${fmt(dashData.total_enrolled, 1)}<sup>M</sup></div>
      <div class="kpi-change ${dashData.enrolled_change > 0 ? 'up' : 'down'}">
        ${dashData.enrolled_change > 0 ? '↑' : '↓'} ${fmtPct(dashData.enrolled_change_pct)} MoM
      </div>
    </div>
    <div class="kpi-card amber">
      <div class="kpi-icon">⚠️</div>
      <div class="kpi-label">Fraud Risk Exposure</div>
      <div class="kpi-value"><sup>$</sup>${fmt(dashData.fraud_risk_exposure_m, 1)}<sup style="font-size:1rem">M</sup></div>
      <div class="kpi-change down">${dashData.flagged_providers} providers flagged</div>
    </div>
    <div class="kpi-card red">
      <div class="kpi-icon">💊</div>
      <div class="kpi-label">Drug Price Anomalies</div>
      <div class="kpi-value">${dashData.drug_anomalies}</div>
      <div class="kpi-change down">Drugs above threshold</div>
    </div>
    <div class="kpi-card purple">
      <div class="kpi-icon">💰</div>
      <div class="kpi-label">Potential Savings</div>
      <div class="kpi-value"><sup>$</sup>${fmt(dashData.potential_savings_m, 1)}<sup style="font-size:1rem">M</sup></div>
      <div class="kpi-change up">↑ IRA + fraud recovery</div>
    </div>
  `;

  // Enrollment mini chart
  const labels = enrollData.labels.slice(-24);
  const values = enrollData.values.slice(-24);
  new Chart($('enrollment-mini'), {
    type: 'line',
    data: {
      labels,
      datasets: [{
        data: values,
        borderColor: C.green,
        backgroundColor: C.greenLight,
        fill: true,
        tension: 0.4,
        pointRadius: 0,
        borderWidth: 2,
      }],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      scales: {
        x: { grid: { display: false }, ticks: { maxTicksLimit: 6 } },
        y: { grid: { color: '#F0E9DC' }, ticks: { callback: v => `${v}M` } },
      },
    },
  });

  // Alerts
  $('alert-count').textContent = dashData.alerts.filter(a => a.level === 'critical').length;
  $('alerts-list').innerHTML = dashData.alerts.map(a => `
    <div class="alert-item ${a.level}">
      <div class="alert-dot"></div>
      <div>${a.msg}</div>
    </div>
  `).join('');

  // Fraud mini table
  const topRisk = fraudData.providers.slice(0, 5);
  $('fraud-mini-table').querySelector('tbody').innerHTML = topRisk.map(p => `
    <tr>
      <td><span style="font-family:monospace;font-size:0.75rem;color:var(--text-3)">${p.id}</span></td>
      <td style="font-weight:600">${p.name}</td>
      <td class="cell-muted">${p.specialty}</td>
      <td>
        <div class="risk-bar-wrap">
          <div class="risk-bar">
            <div class="risk-fill" style="width:${p.risk * 100}%;background:${riskColor(p.risk)}"></div>
          </div>
          <span class="risk-score" style="color:${riskColor(p.risk)}">${fmt(p.risk * 100, 0)}%</span>
        </div>
      </td>
      <td>${p.flag ? `<span class="pill pill-critical" style="max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${p.flag}</span>` : '<span class="pill pill-normal">Clean</span>'}</td>
    </tr>
  `).join('');

  // Drug mini table
  const anomalies = drugData.drugs.filter(d => d.severity !== 'normal').slice(0, 5);
  $('drug-mini-table').querySelector('tbody').innerHTML = anomalies.map(d => {
    const change = d.spike_pct;
    return `
      <tr>
        <td style="font-weight:600">${d.name}</td>
        <td class="cell-muted">${d.category}</td>
        <td style="font-weight:700">$${d.current_price.toLocaleString()}</td>
        <td>
          <span class="pill ${change > 50 ? 'pill-critical' : change > 0 ? 'pill-warning' : 'pill-positive'}">
            ${fmtPct(change)}
          </span>
        </td>
      </tr>
    `;
  }).join('');

  if ($('last-sync')) $('last-sync').textContent = new Date().toLocaleTimeString();

  loadSCForecast();
  loadSCDrugDrivers();
}

// ─── SC Enrollment Forecast ──────────────────────────────
async function loadSCForecast() {
  try {
    const resp = await fetch('/api/sc-forecast');
    if (!resp.ok) throw new Error('fetch failed');
    const payload = await resp.json();
    const result = payload.result || payload;
    if (!result || !result.months) return;

    const months     = result.months;
    const values     = result.values;
    const futLabels  = result.forecast.labels.slice(1);
    const forecastRaw = result.forecast.raw;
    const band       = result.forecast.band;

    const labels      = [...months, ...futLabels];
    const histPad     = new Array(months.length).fill(null);
    const forecastLine = [...histPad, ...forecastRaw];
    const bandUpper   = [...new Array(months.length).fill(null), ...band.map(b => b.upper)];
    const bandLower   = [...new Array(months.length).fill(null), ...band.map(b => b.lower)];

    const ctx = $('sc-forecast-chart');
    if (!ctx) return;
    // Destroy previous chart instance before re-rendering
    const existing = Chart.getChart(ctx);
    if (existing) existing.destroy();

    new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [
          { label: 'Historical',  data: [...values, ...new Array(futLabels.length).fill(null)], borderColor: C.blue,  backgroundColor: C.blueLight, fill: true,   tension: 0.3, pointRadius: 0, borderWidth: 2 },
          { label: 'Forecast',    data: forecastLine, borderColor: C.amber, backgroundColor: 'transparent', borderDash: [6,4], tension: 0.3, pointRadius: 0, borderWidth: 2 },
          { label: 'Upper Band',  data: bandUpper, borderColor: 'transparent', backgroundColor: 'rgba(217,119,6,0.08)', fill: '+1' },
          { label: 'Lower Band',  data: bandLower, borderColor: 'transparent', backgroundColor: 'rgba(217,119,6,0.08)', fill: false },
        ],
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { grid: { display: false }, ticks: { maxTicksLimit: 6 } },
          y: { grid: { color: '#F0E9DC' } },
        },
      },
    });

    if ($('sc-latest'))   $('sc-latest').textContent   = `${result.latest.value.toLocaleString()} (${result.latest.date})`;
    if ($('sc-baseline')) $('sc-baseline').textContent = `${result.baseline.monthlySlope.toFixed(0)} mo (+${result.baseline.monthlyPct.toFixed(3)}%)`;

    const fl = $('sc-forecast-list');
    if (fl) {
      fl.innerHTML = '';
      forecastRaw.forEach((v, i) => {
        const d = new Date(futLabels[i]);
        const lbl = d.toLocaleString('en-US', { month: 'short', year: 'numeric' });
        const li = document.createElement('li');
        li.textContent = `${lbl}: ${Math.round(v).toLocaleString()} members`;
        fl.appendChild(li);
      });
    }

    const an = $('sc-anoms');
    if (an) {
      an.innerHTML = '';
      (result.anomalies || []).forEach(a => {
        const li = document.createElement('li');
        li.className = a.pct < 0 ? 'negative' : 'positive';
        li.textContent = `${a.date}: ${a.pct}% change (z=${a.z})`;
        an.appendChild(li);
      });
    }

    // Show which dataset is powering this chart
    const badge = document.getElementById('sc-forecast-dataset-badge');
    if (badge && payload.datasetName) {
      badge.textContent = payload.datasetName;
      badge.hidden = false;
    }

  } catch (err) {
    console.warn('SC forecast load error', err);
  }
}

// ─── SC Drug Spending Drivers ────────────────────────────
async function loadSCDrugDrivers() {
  const list = $('sc-drivers-list');
  if (!list) return;

  const nSel = $('sc-drivers-n');
  const n = nSel ? parseInt(nSel.value, 10) : 10;

  list.innerHTML = '<li class="driver-list-empty">Loading…</li>';

  try {
    const resp = await fetch('/api/sc-drug-drivers');
    if (!resp.ok) throw new Error('fetch failed');
    const payload = await resp.json();
    const { analysis, datasetName } = payload;
    if (!analysis || !analysis.drivers) throw new Error('no data');

    const dsBadge = document.getElementById('sc-drivers-dataset-badge');
    if (dsBadge && datasetName) { dsBadge.textContent = datasetName; dsBadge.hidden = false; }

    const { drivers, anomalous, totalDelta } = analysis;
    const anomSet = new Set(anomalous.map(d => d.name));
    const top = drivers.slice(0, n);

    // Summary bar
    const summEl = $('sc-drivers-summary');
    if (summEl) {
      const fmtDelta = totalDelta >= 1e6
        ? `$${(totalDelta / 1e6).toFixed(1)}M`
        : `$${(totalDelta / 1e3).toFixed(0)}K`;
      summEl.innerHTML = `
        Total YoY spending growth: <strong>${fmtDelta}</strong>
        &nbsp;·&nbsp;
        <span class="driver-pill anomalous">${anomalous.length} anomalous</span>
        &nbsp;·&nbsp;
        <span style="color:var(--text-3)">${drivers.length} drugs analysed</span>
      `;
    }

    // Scale bars relative to the largest positive delta in the visible set
    const maxDelta = Math.max(...top.map(d => d.delta), 1);

    list.innerHTML = '';
    top.forEach((d, idx) => {
      const isAnom = anomSet.has(d.name);
      const isNeg  = d.delta < 0;
      const sign   = isNeg ? '−' : '+';
      const abs    = Math.abs(d.delta);
      const deltaDollar = abs >= 1e6
        ? `${sign}$${(abs / 1e6).toFixed(2)}M`
        : abs >= 1e3
          ? `${sign}$${(abs / 1e3).toFixed(0)}K`
          : `${sign}$${abs.toFixed(0)}`;
      const pctStr   = `${d.pct >= 0 ? '+' : ''}${d.pct.toFixed(1)}%`;
      const barPct   = Math.max(0, (d.delta / maxDelta) * 100).toFixed(1);
      const barColor = isAnom ? C.red : isNeg ? '#9CA3AF' : C.green;
      const deltaColor = isNeg ? 'var(--text-3)' : isAnom ? C.red : C.green;
      const pillClass  = isAnom ? 'anomalous' : isNeg ? 'decrease' : 'normal';
      const pillLabel  = isAnom
        ? `↑ Anomalous (z\u202f=\u202f${d.z})`
        : isNeg ? '↓ Spending down' : '↑ Growth';
      const contribStr = !isNeg && d.contribution_pct > 0
        ? `${d.contribution_pct.toFixed(1)}% of total growth`
        : '';

      const li = document.createElement('li');
      li.innerHTML = `
        <div class="driver-meta">
          <span class="driver-rank">${idx + 1}</span>
          <div style="min-width:0;flex:1">
            <div class="driver-name">${d.name}</div>
            <div class="driver-bar-wrap">
              <div class="driver-bar" style="width:${barPct}%;background:${barColor}"></div>
            </div>
            ${contribStr ? `<div class="driver-contrib">${contribStr}</div>` : ''}
          </div>
        </div>
        <div class="driver-right">
          <div class="driver-delta" style="color:${deltaColor}">
            ${deltaDollar}<span class="driver-pct">(${pctStr})</span>
          </div>
          <span class="driver-pill ${pillClass}">${pillLabel}</span>
        </div>
      `;
      list.appendChild(li);
    });

  } catch (err) {
    list.innerHTML = '<li class="driver-list-empty">Unable to load drug driver data.</li>';
    console.warn('SC drug drivers load error', err);
  }
}

// ─── ENROLLMENT ─────────────────────────────────────────
async function initEnrollment() {
  const data = await fetch('/api/enrollment').then(r => r.json());
  const { labels, values, forecast, states, summary } = data;

  // KPIs
  const peak = Math.max(...values);
  const peakMonth = labels[values.indexOf(peak)];
  $('enroll-kpis').innerHTML = `
    <div class="kpi-card green">
      <div class="kpi-icon">👥</div>
      <div class="kpi-label">Current Enrollment</div>
      <div class="kpi-value">${fmt(values[values.length - 1], 1)}<sup>M</sup></div>
      <div class="kpi-change down">↓ PHE unwinding</div>
    </div>
    <div class="kpi-card amber">
      <div class="kpi-icon">🏔️</div>
      <div class="kpi-label">Peak Enrollment</div>
      <div class="kpi-value">${fmt(peak, 1)}<sup>M</sup></div>
      <div class="kpi-change neutral">${peakMonth}</div>
    </div>
    <div class="kpi-card red">
      <div class="kpi-icon">📉</div>
      <div class="kpi-label">Since Peak</div>
      <div class="kpi-value">${fmt(((values[values.length-1] - peak) / peak * 100), 1)}<sup>%</sup></div>
      <div class="kpi-change down">↓ ${fmt(peak - values[values.length-1], 1)}M disenrolled</div>
    </div>
    <div class="kpi-card purple">
      <div class="kpi-icon">🔭</div>
      <div class="kpi-label">2025 Forecast</div>
      <div class="kpi-value">${fmt(forecast.data[forecast.data.length-1].value, 1)}<sup>M</sup></div>
      <div class="kpi-change neutral">Dec 2025 projection</div>
    </div>
  `;

  // Main chart with forecast + band
  const forecastValues   = forecast.data.map(d => d.value);
  const forecastUppers   = forecast.data.map(d => d.upper);
  const forecastLowers   = forecast.data.map(d => d.lower);
  const allLabels        = [...labels, ...forecast.labels];
  const historicalPad    = new Array(labels.length).fill(null);
  const bandUpperData    = [...historicalPad, ...forecastUppers];
  const bandLowerData    = [...historicalPad, ...forecastLowers];
  const forecastLine     = [...historicalPad, ...forecastValues];

  new Chart($('enrollment-main'), {
    type: 'line',
    data: {
      labels: allLabels,
      datasets: [
        {
          label: 'Historical',
          data: [...values, ...new Array(forecast.labels.length).fill(null)],
          borderColor: C.green, backgroundColor: C.greenLight,
          fill: true, tension: 0.3, pointRadius: 0, borderWidth: 2.5,
        },
        {
          label: 'Forecast',
          data: forecastLine,
          borderColor: C.amber, backgroundColor: 'transparent',
          borderDash: [6, 3], tension: 0.3, pointRadius: 0, borderWidth: 2.5,
        },
        {
          label: 'Upper bound',
          data: bandUpperData,
          borderColor: 'transparent', backgroundColor: 'rgba(217,119,6,0.08)',
          fill: '+1', tension: 0.3, pointRadius: 0,
        },
        {
          label: 'Lower bound',
          data: bandLowerData,
          borderColor: 'transparent', backgroundColor: 'rgba(217,119,6,0.08)',
          fill: false, tension: 0.3, pointRadius: 0,
        },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      scales: {
        x: { grid: { display: false }, ticks: { maxTicksLimit: 12 } },
        y: { grid: { color: '#F0E9DC' }, ticks: { callback: v => `${v}M` } },
      },
      plugins: {
        legend: { display: true, labels: { boxWidth: 12, usePointStyle: true, color: '#6B7280' } },
        tooltip: { callbacks: { label: ctx => ` ${fmt(ctx.raw, 2)}M enrollees` } },
        annotation: {
          annotations: {
            phe: {
              type: 'line', scaleID: 'x',
              value: 'Apr 2023',
              borderColor: C.red, borderWidth: 1.5, borderDash: [4, 3],
              label: { content: 'PHE Ends', enabled: true, color: C.red, backgroundColor: 'transparent', font: { size: 11 } },
            },
          },
        },
      },
    },
  });

  // State list
  const maxEnrolled = Math.max(...states.map(s => s.enrolled));
  $('state-list').innerHTML = states.map(s => `
    <div class="state-row">
      <div class="state-name">${s.state}</div>
      <div class="state-bar-wrap">
        <div class="state-bar" style="width:${(s.enrolled / maxEnrolled * 100).toFixed(1)}%"></div>
      </div>
      <div class="state-val">${s.enrolled}M</div>
      <div class="state-change ${s.change > 0 ? 'up' : 'down'}">${s.change > 0 ? '▲' : '▼'} ${Math.abs(s.change)}M</div>
    </div>
  `).join('');

  // YoY bar chart
  const yoyLabels = ['2020', '2021', '2022', '2023', '2024'];
  const yoyData   = [12.8, 6.2, 1.3, -11.3, -3.1];
  new Chart($('yoy-chart'), {
    type: 'bar',
    data: {
      labels: yoyLabels,
      datasets: [{
        data: yoyData,
        backgroundColor: yoyData.map(v => v >= 0 ? C.greenLight : C.redLight),
        borderColor:      yoyData.map(v => v >= 0 ? C.green : C.red),
        borderWidth: 2, borderRadius: 6,
      }],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      scales: {
        x: { grid: { display: false } },
        y: { grid: { color: '#F0E9DC' }, ticks: { callback: v => `${v}M` } },
      },
      plugins: { tooltip: { callbacks: { label: ctx => ` ${fmtPct(ctx.raw)}M net change` } } },
    },
  });
}

// ─── FRAUD ───────────────────────────────────────────────
async function initFraud() {
  const data = await fetch('/api/fraud').then(r => r.json());
  const { providers, timeline, summary } = data;

  // KPIs
  $('fraud-kpis').innerHTML = `
    <div class="kpi-card red">
      <div class="kpi-icon">🚨</div>
      <div class="kpi-label">Critical Flags</div>
      <div class="kpi-value">${summary.critical}</div>
      <div class="kpi-change down">Immediate review</div>
    </div>
    <div class="kpi-card amber">
      <div class="kpi-icon">⚑</div>
      <div class="kpi-label">Flagged Providers</div>
      <div class="kpi-value">${summary.flagged}</div>
      <div class="kpi-change down">Risk > 60%</div>
    </div>
    <div class="kpi-card amber">
      <div class="kpi-icon">💸</div>
      <div class="kpi-label">Exposure Estimate</div>
      <div class="kpi-value"><sup style="font-size:1rem">$</sup>${summary.total_exposure_m}<sup style="font-size:1rem">M</sup></div>
      <div class="kpi-change down">Potential fraud losses</div>
    </div>
    <div class="kpi-card green">
      <div class="kpi-icon">🏥</div>
      <div class="kpi-label">Active Providers</div>
      <div class="kpi-value">48<sup style="font-size:1rem">K</sup></div>
      <div class="kpi-change neutral">Total in network</div>
    </div>
  `;

  // Timeline chart
  new Chart($('fraud-timeline'), {
    type: 'line',
    data: {
      labels: timeline.labels,
      datasets: [{
        label: 'Fraud Risk Score',
        data: timeline.fraud_scores,
        borderColor: C.red, backgroundColor: C.redLight,
        fill: true, tension: 0.4, pointRadius: 0, borderWidth: 2,
      }],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      scales: {
        x: { grid: { display: false }, ticks: { maxTicksLimit: 6 } },
        y: { grid: { color: '#F0E9DC' } },
      },
    },
  });

  // Scatter: claims vs risk
  new Chart($('fraud-scatter'), {
    type: 'scatter',
    data: {
      datasets: [{
        label: 'Provider',
        data: providers.map(p => ({ x: p.claims, y: p.risk * 100 })),
        backgroundColor: providers.map(p => p.risk >= 0.8 ? 'rgba(220,38,38,0.7)' : p.risk >= 0.5 ? 'rgba(217,119,6,0.7)' : 'rgba(30,127,82,0.5)'),
        pointRadius: providers.map(p => 5 + p.risk * 8),
        pointHoverRadius: 10,
      }],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      scales: {
        x: { title: { display: true, text: 'Claims Volume', color: '#9CA3AF' }, grid: { color: '#F0E9DC' } },
        y: { title: { display: true, text: 'Risk Score (%)', color: '#9CA3AF' }, grid: { color: '#F0E9DC' }, max: 100 },
      },
      plugins: {
        tooltip: {
          callbacks: {
            label: ctx => {
              const p = providers[ctx.dataIndex];
              return [`${p.name}`, `Risk: ${fmt(p.risk * 100, 0)}%`, `Claims: ${p.claims.toLocaleString()}`];
            },
          },
        },
      },
    },
  });

  renderProviderTable(providers);
  return providers;
}

function renderProviderTable(providers) {
  $('provider-table').querySelector('tbody').innerHTML = providers.map(p => `
    <tr>
      <td><span style="font-family:monospace;font-size:0.75rem;color:var(--text-3)">${p.id}</span></td>
      <td style="font-weight:600;max-width:180px">${p.name}</td>
      <td class="cell-muted">${p.specialty}</td>
      <td>${p.claims.toLocaleString()}</td>
      <td>$${p.avg_claim.toLocaleString()}</td>
      <td>
        <div class="risk-bar-wrap">
          <div class="risk-bar" style="min-width:70px">
            <div class="risk-fill" style="width:${p.risk * 100}%;background:${riskColor(p.risk)}"></div>
          </div>
          <span class="risk-score" style="color:${riskColor(p.risk)}">${fmt(p.risk * 100, 0)}%</span>
        </div>
      </td>
      <td>
        ${p.flag
          ? `<div style="max-width:200px"><span class="pill pill-critical" style="white-space:normal;display:inline">${p.flag}</span></div>`
          : '<span class="pill pill-normal">Clean</span>'}
      </td>
    </tr>
  `).join('');
}

// ─── DRUGS ───────────────────────────────────────────────
async function initDrugs() {
  const data = await fetch('/api/drugs').then(r => r.json());
  const { drugs, summary } = data;

  // KPIs
  $('drug-kpis').innerHTML = `
    <div class="kpi-card red">
      <div class="kpi-icon">🚨</div>
      <div class="kpi-label">Critical Anomalies</div>
      <div class="kpi-value">${summary.critical}</div>
      <div class="kpi-change down">Price > 50% above baseline</div>
    </div>
    <div class="kpi-card amber">
      <div class="kpi-icon">⚠️</div>
      <div class="kpi-label">Warning Flags</div>
      <div class="kpi-value">${summary.warning}</div>
      <div class="kpi-change neutral">Monitoring elevated</div>
    </div>
    <div class="kpi-card green">
      <div class="kpi-icon">✅</div>
      <div class="kpi-label">IRA Cap Savings</div>
      <div class="kpi-value">${summary.positive}</div>
      <div class="kpi-change up">↑ Drug below old price</div>
    </div>
    <div class="kpi-card purple">
      <div class="kpi-icon">💊</div>
      <div class="kpi-label">Drugs Monitored</div>
      <div class="kpi-value">${drugs.length}</div>
      <div class="kpi-change neutral">Active formulary watch</div>
    </div>
  `;

  // Trend chart — critical drugs
  const critical = drugs.filter(d => d.severity === 'critical');
  const trendLabels = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(2023, i, 1);
    return d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
  });
  const palette = [C.red, C.amber, C.purple, C.blue];
  new Chart($('drug-trend-chart'), {
    type: 'line',
    data: {
      labels: trendLabels,
      datasets: critical.map((d, i) => ({
        label: d.name,
        data: d.trend.map((v, j) => +(v / d.trend[0] * 100).toFixed(1)),
        borderColor: palette[i % palette.length],
        backgroundColor: 'transparent',
        tension: 0.4, pointRadius: 3, borderWidth: 2.5,
      })),
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      scales: {
        x: { grid: { display: false } },
        y: { grid: { color: '#F0E9DC' }, ticks: { callback: v => `${v}` }, title: { display: true, text: 'Price Index (100 = baseline)', color: '#9CA3AF' } },
      },
      plugins: {
        legend: { display: true, labels: { boxWidth: 12, usePointStyle: true, color: '#6B7280' } },
        tooltip: { callbacks: { label: ctx => ` ${ctx.dataset.label}: ${ctx.raw} index` } },
      },
    },
  });

  renderDrugCards(drugs);
  return drugs;
}

function renderDrugCards(drugs) {
  const grid = $('drug-grid');
  if (!grid) return;

  if (!drugs.length) {
    grid.innerHTML = `<div class="empty-state"><div class="icon">💊</div><p>No drugs match this filter</p></div>`;
    return;
  }

  grid.innerHTML = drugs.map(d => {
    const change = d.spike_pct;
    const spikeClass = change > 0 ? 'spike-up' : change < 0 ? 'spike-down' : 'spike-flat';
    const priceDisplay = d.current_price >= 100
      ? `$${d.current_price.toLocaleString()}`
      : `$${d.current_price.toFixed(2)}`;
    const baseDisplay = d.current_price >= 100
      ? `$${d.baseline_price.toLocaleString()}`
      : `$${d.baseline_price.toFixed(2)}`;

    return `
      <div class="drug-card severity-${d.severity}">
        <div class="drug-name">${d.name}</div>
        <div class="drug-category">${d.category} · ${d.unit}</div>
        <div class="drug-price-row">
          <span class="drug-price-current" style="color:${d.severity === 'critical' ? C.red : d.severity === 'positive' ? C.green : C.amber}">${priceDisplay}</span>
          ${d.current_price !== d.baseline_price ? `<span class="drug-price-baseline">${baseDisplay}</span>` : ''}
          <span class="drug-spike ${spikeClass} ml-auto">${change === 0 ? '→ Flat' : fmtPct(change)}</span>
        </div>
        ${d.flag ? `<div class="drug-flag">⚠ ${d.flag}</div>` : ''}
        <div class="drug-mini-chart">
          <canvas id="drug-spark-${d.name.replace(/\W+/g, '')}"></canvas>
        </div>
      </div>
    `;
  }).join('');

  // Draw sparklines
  drugs.forEach(d => {
    const canvas = document.getElementById(`drug-spark-${d.name.replace(/\W+/g, '')}`);
    if (!canvas) return;
    const color = d.severity === 'critical' ? C.red : d.severity === 'positive' ? C.green : C.amber;
    new Chart(canvas, {
      type: 'line',
      data: {
        labels: d.trend.map((_, i) => i),
        datasets: [{ data: d.trend, borderColor: color, backgroundColor: 'transparent', tension: 0.4, pointRadius: 0, borderWidth: 2 }],
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        scales: { x: { display: false }, y: { display: false } },
        plugins: { tooltip: { enabled: false }, legend: { display: false } },
        animation: false,
      },
    });
  });
}
