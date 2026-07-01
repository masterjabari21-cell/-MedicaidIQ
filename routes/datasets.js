const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { randomBytes } = require('crypto');

const REGISTRY_PATH  = path.join(process.cwd(), 'data', 'datasets.json');
const UPLOADS_DIR    = path.join(process.cwd(), 'data', 'uploads');
const PROCESSED_DIR  = path.join(process.cwd(), 'data', 'processed');

// Ensure directories exist at startup
[UPLOADS_DIR, PROCESSED_DIR].forEach(d => fs.mkdirSync(d, { recursive: true }));

// ─── Registry helpers ────────────────────────────────────────────────────────
function loadRegistry() {
  try { return JSON.parse(fs.readFileSync(REGISTRY_PATH, 'utf8')); }
  catch { return []; }
}

function saveRegistry(datasets) {
  fs.writeFileSync(REGISTRY_PATH, JSON.stringify(datasets, null, 2), 'utf8');
}

// ─── CSV parser (mirrors ingest_medicaid_csv.js logic) ───────────────────────
function splitLine(line) {
  const out = [];
  let cur = '', inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') { cur += '"'; i++; } else { inQ = !inQ; }
    } else if (ch === ',' && !inQ) {
      out.push(cur); cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out.map(s => s.trim());
}

function parseCSV(raw) {
  const lines = raw.split(/\r?\n/).filter(l => l.trim() !== '');
  if (lines.length < 2) return [];
  const headers = splitLine(lines[0]);
  return lines.slice(1).map(line => {
    const cols = splitLine(line);
    const obj = {};
    headers.forEach((h, i) => { obj[h] = cols[i] !== undefined ? cols[i] : ''; });
    return obj;
  });
}

function normalizeRow(row) {
  const out = {};
  for (const k of Object.keys(row)) {
    const v = row[k];
    if (v === '' || v == null) { out[k] = null; continue; }
    const num = Number(String(v).replace(/[$,%]/g, ''));
    if (!Number.isNaN(num) && String(v).match(/^[-0-9.,$%]+$/)) out[k] = num;
    else out[k] = v;
  }
  return out;
}

// ─── Schema requirements per dataset type ────────────────────────────────────
const REQUIRED = {
  enrollment:             ['Date', 'Total Medicaid and CHIP Enrollment'],
  eligibility_processing: ['Date', 'New Applications Submitted to Medicaid and CHIP Agencies'],
  drug_utilization:       ['Product Name', 'Year_Tag', 'Total Amount Reimbursed'],
  provider_spending:      ['Provider Name', 'Total Amount Reimbursed'],
  weekly_drug_pricing:    ['Product Name', 'Date', 'Price'],
};

function validateSchema(records, type) {
  if (!records.length) return { valid: false, error: 'CSV has no data rows' };
  const required = REQUIRED[type];
  if (!required) return { valid: false, error: `Unknown dataset type: ${type}` };
  const headers = Object.keys(records[0]);
  const missing = required.filter(f => !headers.includes(f));
  if (missing.length) {
    return {
      valid: false,
      error: `Missing required columns: ${missing.join(', ')}. Found: ${headers.join(', ')}`,
    };
  }
  return { valid: true };
}

// ─── Multer — store to uploads/ using generated ID as filename ───────────────
const storage = multer.diskStorage({
  destination: UPLOADS_DIR,
  filename(req, file, cb) {
    const id = 'ds_' + Date.now() + '_' + randomBytes(3).toString('hex');
    req._datasetId = id;
    cb(null, id + '.csv');
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 100 * 1024 * 1024 }, // 100 MB
  fileFilter(req, file, cb) {
    if (!file.originalname.toLowerCase().endsWith('.csv'))
      return cb(new Error('Only CSV files are accepted'));
    cb(null, true);
  },
});

// ─── GET /api/datasets — list all datasets ───────────────────────────────────
router.get('/', (req, res) => {
  res.json(loadRegistry());
});

// ─── POST /api/datasets/upload — ingest a CSV ────────────────────────────────
router.post('/upload', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

  const type   = (req.body.type || '').trim();
  const name   = (req.body.name || req.file.originalname.replace(/\.csv$/i, '')).trim();
  const setActive = req.body.setActive !== 'false';

  if (!REQUIRED[type]) {
    fs.unlinkSync(req.file.path);
    return res.status(400).json({ error: `type must be one of: ${Object.keys(REQUIRED).join(', ')}` });
  }

  // Parse + validate
  let records;
  try {
    const raw = fs.readFileSync(req.file.path, 'utf8');
    records = parseCSV(raw).map(normalizeRow);
  } catch (err) {
    fs.unlinkSync(req.file.path);
    return res.status(400).json({ error: 'Failed to parse CSV: ' + err.message });
  }

  const { valid, error } = validateSchema(records, type);
  if (!valid) {
    fs.unlinkSync(req.file.path);
    return res.status(400).json({ error });
  }

  // Write processed JSON
  const id = req._datasetId || ('ds_' + Date.now());
  const processedPath = path.join(PROCESSED_DIR, id + '.json');
  try {
    fs.writeFileSync(processedPath, JSON.stringify(records), 'utf8');
  } catch (err) {
    return res.status(500).json({ error: 'Failed to save dataset: ' + err.message });
  }

  // Update registry
  const datasets = loadRegistry();
  if (setActive) {
    datasets.forEach(d => { if (d.type === type) d.active = false; });
  }

  const entry = {
    id,
    name,
    type,
    originalName: req.file.originalname,
    uploadedAt: new Date().toISOString(),
    rowCount: records.length,
    processedPath: path.relative(process.cwd(), processedPath),
    uploadPath: path.relative(process.cwd(), req.file.path),
    active: setActive,
  };
  datasets.push(entry);
  saveRegistry(datasets);

  res.json(entry);
});

// ─── DELETE /api/datasets/:id ────────────────────────────────────────────────
router.delete('/:id', (req, res) => {
  let datasets = loadRegistry();
  const entry = datasets.find(d => d.id === req.params.id);
  if (!entry) return res.status(404).json({ error: 'Dataset not found' });

  // Remove files (ignore errors if already deleted)
  [entry.processedPath, entry.uploadPath].forEach(rel => {
    if (!rel) return;
    const full = path.resolve(process.cwd(), rel);
    try { if (fs.existsSync(full)) fs.unlinkSync(full); } catch {}
  });

  datasets = datasets.filter(d => d.id !== req.params.id);
  saveRegistry(datasets);
  res.json({ success: true });
});

// ─── POST /api/datasets/:id/activate ─────────────────────────────────────────
router.post('/:id/activate', (req, res) => {
  const datasets = loadRegistry();
  const entry = datasets.find(d => d.id === req.params.id);
  if (!entry) return res.status(404).json({ error: 'Dataset not found' });

  datasets.forEach(d => { if (d.type === entry.type) d.active = false; });
  entry.active = true;
  saveRegistry(datasets);
  res.json(entry);
});

// ─── POST /api/datasets/:id/deactivate ───────────────────────────────────────
router.post('/:id/deactivate', (req, res) => {
  const datasets = loadRegistry();
  const entry = datasets.find(d => d.id === req.params.id);
  if (!entry) return res.status(404).json({ error: 'Dataset not found' });

  entry.active = false;
  saveRegistry(datasets);
  res.json(entry);
});

module.exports = router;
