const express = require('express');
const router = express.Router();
const data = require('../data/medicaid');
const fs = require('fs');
const path = require('path');
const Anthropic = require('@anthropic-ai/sdk');
const { forecastLinear, forecastBand, scoreProviders, detectDrugAnomalies, detectManipulation, forecastEnrollmentForState, detectStateDrugUtilization } = require('../utils/analytics');

// ─── Dashboard ───────────────────────────────────────────────────────────────
router.get('/dashboard', (req, res) => {
  res.json(data.DASHBOARD_STATS);
});

// ─── Enrollment ──────────────────────────────────────────────────────────────
router.get('/enrollment', (req, res) => {
  const { labels, values } = data.ENROLLMENT_MONTHS;
  const forecastRaw = forecastLinear(values, 12);
  const forecast    = forecastBand(values, forecastRaw);
  const months      = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const forecastLabels = months.map(m => `${m} 2025`);

  res.json({
    labels,
    values,
    forecast: { labels: forecastLabels, data: forecast },
    states: data.STATE_ENROLLMENT,
    summary: {
      current:    values[values.length - 1],
      peak:       Math.max(...values),
      peak_month: labels[values.indexOf(Math.max(...values))],
    },
  });
});

// ─── Fraud / Anomaly ─────────────────────────────────────────────────────────
router.get('/fraud', (req, res) => {
  const scored = scoreProviders(data.PROVIDERS);
  const { labels, fraud_scores, claim_volumes } = data.ANOMALY_TIMELINE;

  const summary = {
    flagged:          scored.filter(p => p.risk > 0.6).length,
    critical:         scored.filter(p => p.risk > 0.8).length,
    total_exposure_m: +(scored.filter(p => p.risk > 0.6)
      .reduce((s, p) => s + p.claims * p.avg_claim, 0) / 1_000_000).toFixed(1),
  };

  res.json({ providers: scored, timeline: { labels, fraud_scores, claim_volumes }, summary });
});

// ─── Drug Pricing ─────────────────────────────────────────────────────────────
router.get('/drugs', (req, res) => {
  const analyzed  = detectDrugAnomalies(data.DRUGS);
  res.json({
    drugs: analyzed,
    summary: {
      critical: analyzed.filter(d => d.severity === 'critical').length,
      warning:  analyzed.filter(d => d.severity === 'warning').length,
      positive: analyzed.filter(d => d.severity === 'positive').length,
    },
  });
});

// ─── Insights (AI-powered for specific topics) ─────────────────────────────────────
router.post('/insights', async (req, res) => {
  const { topic = 'general' } = req.body;

  const prompts = {
    general: "Provide a comprehensive overview of the current Medicaid program status as of December 2024, including enrollment trends, key risks, fraud exposure, and recommended actions. Format as a structured report with sections.",
    enrollment: "Analyze the Medicaid enrollment trends following the PHE unwinding, including equity concerns, forecasts, and policy recommendations. Focus on disenrollment rates and state variations.",
    fraud: "Summarize current fraud and program integrity issues in Medicaid, highlighting critical cases, exposure estimates, and recommended investigative actions.",
    drugs: "Report on drug pricing anomalies in Medicaid, including specific examples of price spikes, positive developments like IRA caps, and recommendations for cost controls."
  };

  let text;
  if (prompts[topic] && process.env.ANTHROPIC_API_KEY) {
    console.log(`Generating AI insight for topic: ${topic}`);
    try {
      const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
      const response = await anthropic.messages.create({
        model: 'claude-3-5-haiku-20241022',
        max_tokens: 1000,
        messages: [{ role: 'user', content: prompts[topic] }]
      });
      text = response.content[0].text;
      console.log(`AI response generated for ${topic}, length: ${text.length}`);
    } catch (err) {
      console.error('Claude API error:', err.message);
      // Fallback to static
    }
  } else {
    console.log(`No API key or unsupported topic: ${topic}, using static`);
  }

  if (!text) {
    const briefs = {
      general: `**Program Overview — December 2024**\n\nMedicaid enrollment currently stands at 75.8 million beneficiaries, representing a 17% decline from the peak of 91.5 million reached in June 2022 during the COVID-19 Public Health Emergency. The unwinding of continuous enrollment provisions has accelerated disenrollment, with states like Florida, Texas, and Georgia moving faster than the national average.\n\n**Key Risks:** The rapid pace of unwinding raises equity concerns, as low-income adults, people of color, and individuals with disabilities face disproportionate disenrollment risk. Our anomaly engine has flagged 127 providers for further review, with an estimated fraud exposure of $284.6 million.\n\n**Recommended Actions:**\n1. Prioritize outreach to at-risk populations in high-disenrollment states\n2. Initiate formal investigations on the 3 critical fraud flags (Premier Transport, SunState Infusion, Atlantic Wound Care)\n3. Leverage IRA drug pricing caps as a model for expanding cost controls\n\n**Longer-term:** Transition from reactive reporting to predictive enrollment management. Build early-warning systems for disenrollment spikes and establish quarterly fraud sweep cadence.`,

      enrollment: `**Enrollment & PHE Unwinding Analysis**\n\nThe expiration of the COVID-19 Public Health Emergency in April 2023 triggered the largest Medicaid disenrollment event in program history. From the June 2022 peak of 91.5 million, enrollment has declined by 15.7 million — a 17.2% reduction over 18 months.\n\n**Critical Equity Finding:** Disenrollment is not uniform. States that did not expand Medicaid under the ACA are processing terminations at 2.3× the rate of expansion states. Demographic data suggests procedural disenrollments (paperwork, wrong address) account for 30-40% of terminations — people who remain eligible but lose coverage due to administrative barriers.\n\n**Forecast:** Linear trend modeling projects enrollment stabilizing around 73-75 million by mid-2025, assuming no new policy interventions.\n\n**Recommended Actions:**\n1. Require states to implement auto-renewal where data matches are available\n2. Mandate 90-day grace periods before termination in high-risk states\n3. Fund navigator programs in the 10 states with the fastest disenrollment rates`,

      fraud: `**Fraud & Program Integrity Alert — Q4 2024**\n\nOur composite risk model identified 127 providers exceeding the 60% risk threshold, with 3 requiring immediate escalation to the Office of Inspector General.\n\n**Critical Cases:**\n- **Premier Transport LLC (P-0334):** Ghost billing detected across 5,523 claims. Estimated exposure: $2.1M. Vehicles appear to be billing for non-existent transport services.\n- **SunState Infusion Center (P-0402):** Inflated drug billing pattern. Average claim of $1,240 — 340% above specialty peer median. Estimated exposure: $890K.\n- **Atlantic Wound Care (P-0512):** Systematic upcoding suspected across 3,344 claims. Billing wound complexity codes at 4× the expected rate.\n\n**Recommended Actions:**\n1. Suspend billing privileges for P-0334 and P-0402 pending investigation\n2. Initiate retrospective claims audit for the past 24 months for all critical-flag providers\n3. Deploy enhanced monitoring for pain management and home health specialties — highest fraud concentration`,

      drugs: `**Drug Pricing Anomaly Report — Q4 2024**\n\n**Critical Anomaly 1 — Naloxone HCl:** Price increased 573% from $22 to $148 per dose since 2021. This is a life-saving opioid reversal agent. The pricing spike is attributed to market consolidation and manufacturer pricing strategy. Recommendation: Pursue 340B pricing mandates and explore state bulk purchasing coalitions.\n\n**Critical Anomaly 2 — Abilify (Aripiprazole):** Price spiked 246% since September 2023 despite generic availability. Investigation suggests potential authorized generic manipulation. Recommend filing a complaint with FTC and accelerating prior authorization reform.\n\n**Positive Signal — Insulin Glargine:** The IRA $35 insulin cap has delivered an estimated $41M in annual savings for the Medicaid population. This is a proof-of-concept that price negotiation works.\n\n**Recommended Actions:**\n1. Expand IRA price negotiation list to include Naloxone and behavioral health medications\n2. Establish real-time drug price monitoring dashboard with automatic CMS reporting triggers\n3. Pursue multi-state purchasing coalitions for the top 20 high-cost Medicaid drugs`,
    };
    text = briefs[topic] || briefs.general;
  }

  // Simulate streaming by sending as SSE
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  // Send text in small chunks to simulate typing
  const words = text.split(' ');
  let i = 0;
  const interval = setInterval(() => {
    if (i >= words.length) {
      res.write('data: [DONE]\n\n');
      res.end();
      clearInterval(interval);
      return;
    }
    const chunk = (i > 0 ? ' ' : '') + words[i];
    res.write(`data: ${JSON.stringify({ text: chunk })}\n\n`);
    i++;
  }, 18);

  req.on('close', () => clearInterval(interval));
});

module.exports = router;

// ─── Manipulation / Bottleneck detection (expects data/medicaid_master.json produced by ingestion script) ─
router.get('/manipulation', (req, res) => {
  const jsonPath = path.join(process.cwd(), 'data', 'medicaid_master.json');
  if (!fs.existsSync(jsonPath)) {
    return res.status(404).json({ error: 'medicaid_master.json not found. Run scripts/ingest_medicaid_csv.js to generate.' });
  }
  try {
    const raw = fs.readFileSync(jsonPath, 'utf8');
    const records = JSON.parse(raw);
    // optional: filter by state query param
    const state = req.query.state;
    const recs = state ? records.filter(r => (r.state || '').toLowerCase() === state.toLowerCase()) : records;
    const alerts = detectManipulation(recs, { window: 3 });
    res.json({ alerts, count: recs.length });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ─── Helper: resolve dataset path (active custom > built-in fallback) ────────
function resolveDataPath(type, builtInFile) {
  const registryPath = path.join(process.cwd(), 'data', 'datasets.json');
  if (fs.existsSync(registryPath)) {
    try {
      const datasets = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
      const active = datasets.find(d => d.type === type && d.active);
      if (active) {
        const full = path.resolve(process.cwd(), active.processedPath);
        if (fs.existsSync(full)) return { found: true, filePath: full, datasetId: active.id, datasetName: active.name };
      }
    } catch {}
  }
  const builtIn = path.join(process.cwd(), 'data', builtInFile);
  return { found: fs.existsSync(builtIn), filePath: builtIn, datasetId: null, datasetName: 'Built-in' };
}

// ─── South Carolina enrollment forecast (3-month projection) ────────────────
router.get('/sc-forecast', (req, res) => {
  const { found, filePath, datasetId, datasetName } = resolveDataPath('enrollment', 'sc_enrollment.json');
  if (!found) {
    return res.status(404).json({ error: 'No enrollment dataset available. Upload one via the Dataset Manager or run scripts/ingest_sc_csv_py.py.' });
  }
  try {
    const records = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const result = forecastEnrollmentForState(records, { steps: 3 });
    res.json({ result, count: records.length, datasetId, datasetName });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ─── SC drug utilization growth drivers ─────────────────────────────────────
router.get('/sc-drug-drivers', (req, res) => {
  const { found, filePath, datasetId, datasetName } = resolveDataPath('drug_utilization', 'sc_drug_utilization.json');
  if (!found) {
    return res.status(404).json({ error: 'No drug utilization dataset available. Upload one via the Dataset Manager or run scripts/ingest_sc_drug_csv_py.py.' });
  }
  try {
    const n = parseInt(req.query.n, 10) || 10;
    const records = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const analysis = detectStateDrugUtilization(records, { zThreshold: 2 });
    res.json({ analysis, count: records.length, datasetId, datasetName });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});
