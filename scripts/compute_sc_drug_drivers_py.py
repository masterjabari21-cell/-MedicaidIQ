#!/usr/bin/env python3
import json
from pathlib import Path

p = Path('data/sc_drug_utilization.json')
if not p.exists():
    print('data/sc_drug_utilization.json not found')
    raise SystemExit(1)
rows = json.loads(p.read_text())

by = {}
for r in rows:
    name = (r.get('Product Name') or '').strip()
    year = int(r.get('Year_Tag') or 0)
    amt = float(r.get('Total Amount Reimbursed') or 0)
    if not name: continue
    entry = by.setdefault(name, {'name':name,'y2024':0.0,'y2025':0.0})
    if year == 2024:
        entry['y2024'] += amt
    elif year == 2025:
        entry['y2025'] += amt

res = []
total_delta = 0
for v in by.values():
    delta = v['y2025'] - v['y2024']
    res.append((v['name'], v['y2024'], v['y2025'], delta))
    if delta > 0: total_delta += delta

res.sort(key=lambda x: abs(x[3]), reverse=True)

print('Top 15 drivers by absolute delta:')
for r in res[:15]:
    contrib = (r[3]/total_delta*100) if total_delta>0 else 0
    print(f"{r[0]:40.40}  2024={r[1]:12.2f}  2025={r[2]:12.2f}  delta={r[3]:12.2f}  contrib={contrib:6.2f}%")

