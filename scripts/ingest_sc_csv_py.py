#!/usr/bin/env python3
"""Parse sc_enrollment_elligibility.csv and write data/sc_enrollment.json
Usage: python3 scripts/ingest_sc_csv_py.py /path/to/sc_enrollment_elligibility.csv
"""
import csv
import json
import sys
from pathlib import Path

if len(sys.argv) < 2:
    print('Usage: python3 scripts/ingest_sc_csv_py.py /path/to/sc_enrollment_elligibility.csv')
    sys.exit(2)

in_path = Path(sys.argv[1])
if not in_path.exists():
    print('Input not found:', in_path)
    sys.exit(2)

out_dir = Path('data')
out_dir.mkdir(exist_ok=True)
out_path = out_dir / 'sc_enrollment.json'

def convert_val(v):
    if v is None or v == '':
        return None
    v = v.strip()
    try:
        if '.' in v:
            return float(v)
        return int(v)
    except Exception:
        return v

rows = []
with in_path.open('r', newline='') as f:
    reader = csv.DictReader(f)
    for r in reader:
        row = {k.strip(): convert_val(v) for k, v in r.items()}
        rows.append(row)

with out_path.open('w') as f:
    json.dump(rows, f, indent=2)

print(f'Wrote {out_path} rows: {len(rows)}')
