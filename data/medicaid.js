// Synthetic Medicaid datasets — realistic patterns with noise, COVID spike,
// PHE unwinding, fraud signals, and drug price anomalies.

// ─── ENROLLMENT DATA ────────────────────────────────────────────────────────
// National Medicaid/CHIP enrollment (millions), Jan 2020 – Dec 2024
const ENROLLMENT_MONTHS = (() => {
  const labels = [];
  const values = [];
  const base = [
    // 2020: COVID surge begins Mar, continuous enrollment locks in
    71.2, 71.8, 74.1, 77.5, 79.2, 80.4, 81.1, 81.8, 82.3, 82.9, 83.4, 84.0,
    // 2021: Steady climb, PHE extended
    84.5, 85.2, 85.9, 86.4, 87.1, 87.6, 88.0, 88.4, 88.9, 89.3, 89.7, 90.2,
    // 2022: Peak enrollment ~91M, unwinding discussions
    90.6, 90.9, 91.1, 91.3, 91.4, 91.5, 91.5, 91.4, 91.3, 91.2, 91.0, 90.8,
    // 2023: PHE ends Apr, unwinding accelerates mid-year
    90.5, 90.1, 89.6, 88.4, 86.9, 85.2, 83.8, 82.3, 81.1, 80.2, 79.5, 78.9,
    // 2024: Continued unwinding, stabilizing Q3
    78.3, 77.6, 76.9, 76.2, 75.7, 75.3, 75.1, 75.0, 75.2, 75.4, 75.6, 75.8,
  ];
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const years = [2020, 2021, 2022, 2023, 2024];
  years.forEach(y => months.forEach((m, i) => {
    labels.push(`${m} ${y}`);
    const noise = (Math.random() - 0.5) * 0.3;
    values.push(+(base[labels.length - 1] + noise).toFixed(2));
  }));
  return { labels, values };
})();

// State-level enrollment snapshot (top 15 states by enrollment)
const STATE_ENROLLMENT = [
  { state: 'California', enrolled: 14.2, change: -3.1, pct: 35.8 },
  { state: 'New York',   enrolled: 7.8,  change: -2.4, pct: 39.4 },
  { state: 'Texas',      enrolled: 4.9,  change: +0.6, pct: 16.8 },
  { state: 'Florida',    enrolled: 4.6,  change: -1.8, pct: 21.2 },
  { state: 'Illinois',   enrolled: 3.4,  change: -1.2, pct: 26.8 },
  { state: 'Ohio',       enrolled: 3.1,  change: -0.9, pct: 26.5 },
  { state: 'Pennsylvania',enrolled:3.0,  change: -0.7, pct: 23.4 },
  { state: 'Michigan',   enrolled: 2.6,  change: -0.5, pct: 26.0 },
  { state: 'Georgia',    enrolled: 2.3,  change: +1.1, pct: 21.5 },
  { state: 'Arizona',    enrolled: 2.1,  change: -0.3, pct: 28.9 },
];

// ─── FRAUD / ANOMALY DATA ───────────────────────────────────────────────────
const PROVIDERS = [
  { id:'P-0041', name:'Sunrise Medical Group',     specialty:'Internal Medicine', claims:1842, avg_claim:187, risk:0.12, flag:null },
  { id:'P-0087', name:'BrightPath Behavioral',     specialty:'Psychiatry',        claims:2301, avg_claim:215, risk:0.18, flag:null },
  { id:'P-0112', name:'CareFlex Home Health',      specialty:'Home Health',       claims:4987, avg_claim:432, risk:0.81, flag:'Excessive billing frequency' },
  { id:'P-0134', name:'Nexus Pain Institute',      specialty:'Pain Management',   claims:3102, avg_claim:581, risk:0.73, flag:'Unusual opioid Rx volume' },
  { id:'P-0198', name:'Greenfield Pediatrics',     specialty:'Pediatrics',        claims:987,  avg_claim:143, risk:0.09, flag:null },
  { id:'P-0204', name:'Metro Diagnostic Labs',     specialty:'Laboratory',        claims:9812, avg_claim:89,  risk:0.67, flag:'Duplicate billing pattern' },
  { id:'P-0251', name:'Coastal Orthopedics',       specialty:'Orthopedics',       claims:1234, avg_claim:712, risk:0.22, flag:null },
  { id:'P-0289', name:'QuickCare Urgent',          specialty:'Urgent Care',       claims:6701, avg_claim:178, risk:0.41, flag:'High claim volume vs peers' },
  { id:'P-0301', name:'Valley Vision Center',      specialty:'Ophthalmology',     claims:876,  avg_claim:298, risk:0.15, flag:null },
  { id:'P-0334', name:'Premier Transport LLC',     specialty:'Medical Transport', claims:5523, avg_claim:394, risk:0.91, flag:'Ghost billing detected' },
  { id:'P-0378', name:'Harmony Dental Group',      specialty:'Dental',            claims:1102, avg_claim:224, risk:0.11, flag:null },
  { id:'P-0402', name:'SunState Infusion Ctr',     specialty:'Infusion Therapy',  claims:2891, avg_claim:1240,risk:0.88, flag:'Inflated drug billing' },
  { id:'P-0445', name:'Riverside Family Practice', specialty:'Family Medicine',   claims:1567, avg_claim:162, risk:0.14, flag:null },
  { id:'P-0489', name:'ClearMind Psychiatry',      specialty:'Psychiatry',        claims:788,  avg_claim:320, risk:0.20, flag:null },
  { id:'P-0512', name:'Atlantic Wound Care',       specialty:'Wound Care',        claims:3344, avg_claim:867, risk:0.79, flag:'Upcoding suspected' },
];

// Monthly anomaly scores (rolling 24 months)
const ANOMALY_TIMELINE = (() => {
  const labels = [];
  const fraud_scores = [];
  const claim_volumes = [];
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  [2023, 2024].forEach(y => months.forEach(m => {
    labels.push(`${m} ${y}`);
    fraud_scores.push(+(20 + Math.random() * 15 + (labels.length > 18 ? 8 : 0)).toFixed(1));
    claim_volumes.push(Math.floor(180000 + Math.random() * 40000));
  }));
  return { labels, fraud_scores, claim_volumes };
})();

// ─── DRUG PRICING DATA ──────────────────────────────────────────────────────
const DRUGS = [
  {
    name: 'Abilify (Aripiprazole)',
    category: 'Antipsychotic',
    unit: '10mg tablet',
    current_price: 28.40,
    baseline_price: 8.20,
    spike_pct: +246,
    spike_month: 'Sep 2023',
    trend: [8.2, 8.3, 8.1, 8.5, 8.4, 8.2, 8.6, 9.1, 11.2, 14.8, 19.3, 24.1, 26.8, 28.4],
    flag: 'Price spike — 246% above baseline',
    severity: 'critical',
  },
  {
    name: 'Humira (Adalimumab)',
    category: 'Biologic',
    unit: '40mg/0.8ml pen',
    current_price: 6840,
    baseline_price: 5920,
    spike_pct: +15.5,
    spike_month: null,
    trend: [5920,5980,6010,6100,6180,6240,6310,6400,6490,6580,6680,6770,6820,6840],
    flag: null,
    severity: 'normal',
  },
  {
    name: 'Ozempic (Semaglutide)',
    category: 'Diabetes/GLP-1',
    unit: '1mg/dose pen',
    current_price: 892,
    baseline_price: 780,
    spike_pct: +14.4,
    spike_month: null,
    trend: [780,782,785,790,798,810,820,835,848,860,872,880,888,892],
    flag: 'Sustained demand surge',
    severity: 'warning',
  },
  {
    name: 'Naloxone HCl',
    category: 'Opioid Reversal',
    unit: '4mg nasal spray',
    current_price: 148,
    baseline_price: 22,
    spike_pct: +573,
    spike_month: 'Mar 2022',
    trend: [22,23,24,28,35,48,62,81,98,112,124,134,141,148],
    flag: 'Sustained monopoly pricing anomaly',
    severity: 'critical',
  },
  {
    name: 'Metformin HCl',
    category: 'Diabetes',
    unit: '500mg tablet',
    current_price: 0.08,
    baseline_price: 0.07,
    spike_pct: +14.3,
    spike_month: null,
    trend: [0.07,0.07,0.07,0.07,0.07,0.07,0.08,0.08,0.08,0.08,0.08,0.08,0.08,0.08],
    flag: null,
    severity: 'normal',
  },
  {
    name: 'Eliquis (Apixaban)',
    category: 'Anticoagulant',
    unit: '5mg tablet',
    current_price: 9.80,
    baseline_price: 9.10,
    spike_pct: +7.7,
    spike_month: null,
    trend: [9.1,9.1,9.2,9.2,9.3,9.4,9.4,9.5,9.6,9.6,9.7,9.8,9.8,9.8],
    flag: null,
    severity: 'normal',
  },
  {
    name: 'Sovaldi (Sofosbuvir)',
    category: 'Antiviral (HCV)',
    unit: '400mg tablet',
    current_price: 1000,
    baseline_price: 1000,
    spike_pct: 0,
    spike_month: null,
    trend: [1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000],
    flag: 'Persistently high — review formulary',
    severity: 'warning',
  },
  {
    name: 'Insulin Glargine',
    category: 'Diabetes',
    unit: '100 units/ml vial',
    current_price: 35,
    baseline_price: 289,
    spike_pct: -87.9,
    spike_month: 'Jan 2023',
    trend: [289,289,289,289,289,289,289,289,289,35,35,35,35,35],
    flag: 'IRA cap implemented — savings opportunity',
    severity: 'positive',
  },
];

// ─── DASHBOARD SUMMARY ──────────────────────────────────────────────────────
const DASHBOARD_STATS = {
  total_enrolled: 75.8,
  enrolled_change: -0.2,
  enrolled_change_pct: -0.26,
  active_providers: 48291,
  flagged_providers: 127,
  fraud_risk_exposure_m: 284.6,
  drug_anomalies: 3,
  potential_savings_m: 41.2,
  last_updated: new Date().toISOString(),
  alerts: [
    { level: 'critical', msg: 'P-0334 (Premier Transport LLC): Ghost billing detected — $2.1M exposure' },
    { level: 'critical', msg: 'Naloxone price 573% above 2021 baseline — 14 states affected' },
    { level: 'warning',  msg: 'Medicaid unwinding rate accelerating in FL, TX, GA — monitor disenrollment equity' },
    { level: 'warning',  msg: 'P-0402 (SunState Infusion): Inflated drug billing pattern — $890K exposure' },
    { level: 'info',     msg: 'Insulin Glargine IRA cap savings: ~$41M projected annually across enrolled diabetic population' },
  ],
};

module.exports = {
  ENROLLMENT_MONTHS,
  STATE_ENROLLMENT,
  PROVIDERS,
  ANOMALY_TIMELINE,
  DRUGS,
  DASHBOARD_STATS,
};
