#!/usr/bin/env python3
"""Ingest SC drug utilization CSV (2024-2025) to data/sc_drug_utilization.json
Usage: python3 scripts/ingest_sc_drug_csv_py.py /path/to/sc_drug_utilization_combined_24_25.csv
"""
import csv, json, sys
from pathlib import Path

if len(sys.argv) < 2:
    print('Usage: python3 scripts/ingest_sc_drug_csv_py.py /path/to/file.csv')
    raise SystemExit(2)

in_path = Path(sys.argv[1])
if not in_path.exists():
    print('Input not found:', in_path)
    raise SystemExit(2)

out_dir = Path('data')
out_dir.mkdir(exist_ok=True)
out_path = out_dir / 'sc_drug_utilization.json'

rows = []
with in_path.open('r', newline='', encoding='utf-8') as f:
    reader = csv.DictReader(f)
    for r in reader:
        # normalize keys
        row = {k.strip(): (v.strip() if isinstance(v, str) else v) for k,v in r.items()}
        # coerce numeric fields
        for key in ['Units Reimbursed', 'Number of Prescriptions', 'Total Amount Reimbursed']:
            try:
                row[key] = float(row.get(key) or 0)
            except Exception:
                row[key] = None
        # Year_Tag as int
        try:
            row['Year_Tag'] = int(row.get('Year_Tag'))
        except Exception:
            pass
        rows.append(row)

with out_path.open('w', encoding='utf-8') as f:
    json.dump(rows, f, indent=2)

print(f'Wrote {out_path} rows: {len(rows)}')
