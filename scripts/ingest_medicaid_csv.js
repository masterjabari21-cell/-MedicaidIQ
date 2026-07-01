#!/usr/bin/env node
// Simple CSV ingestion script: converts a medicaid intelligence CSV into JSON
// Usage: node scripts/ingest_medicaid_csv.js /path/to/medicaid_master_intelligence.csv

const fs = require('fs');
const path = require('path');

function parseCSV(raw) {
  // Minimal CSV parser handling quoted fields and commas
  const lines = raw.split(/\r?\n/).filter(l => l.trim() !== '');
  if (lines.length === 0) return [];
  const headers = splitLine(lines[0]);
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitLine(lines[i]);
    const obj = {};
    for (let j = 0; j < headers.length; j++) {
      obj[headers[j]] = cols[j] !== undefined ? cols[j] : '';
    }
    rows.push(obj);
  }
  return rows;
}

function splitLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; } else { inQuotes = !inQuotes; }
      continue;
    }
    if (ch === ',' && !inQuotes) { out.push(cur); cur = ''; continue; }
    cur += ch;
  }
  out.push(cur);
  return out.map(s => s.trim());
}

function normalizeRow(row) {
  // Convert numeric-looking fields to numbers where appropriate
  const normalized = {};
  for (const k of Object.keys(row)) {
    const v = row[k];
    if (v === '') { normalized[k] = null; continue; }
    const num = Number(v.replace(/[$,%]/g, ''));
    if (!Number.isNaN(num) && v.match(/^[-0-9.,$%]+$/)) normalized[k] = num; else normalized[k] = v;
  }
  return normalized;
}

async function run() {
  const argv = process.argv.slice(2);
  if (argv.length === 0) {
    console.error('Usage: node scripts/ingest_medicaid_csv.js /path/to/medicaid_master_intelligence.csv');
    process.exit(2);
  }
  const inPath = argv[0];
  if (!fs.existsSync(inPath)) { console.error('Input file not found:', inPath); process.exit(2); }
  const raw = fs.readFileSync(inPath, 'utf8');
  const rows = parseCSV(raw).map(normalizeRow);
  const outDir = path.join(process.cwd(), 'data');
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir);
  const outPath = path.join(outDir, 'medicaid_master.json');
  fs.writeFileSync(outPath, JSON.stringify(rows, null, 2), 'utf8');
  console.log('Wrote', outPath, 'rows:', rows.length);
  // Print a short summary
  const sample = rows.slice(0, 6);
  console.log('Sample rows:', JSON.stringify(sample, null, 2));
  console.log('\nNext: call the /api/manipulation endpoint or run analytics locally.');
}

run().catch(err => { console.error(err); process.exit(1); });
