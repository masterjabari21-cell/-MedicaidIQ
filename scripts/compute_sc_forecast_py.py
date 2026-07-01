#!/usr/bin/env python3
import json
from pathlib import Path
import math

p = Path('data/sc_enrollment.json')
if not p.exists():
    print('data/sc_enrollment.json not found')
    raise SystemExit(1)
rows = json.loads(p.read_text())

# Group by month and average duplicates
byMonth = {}
for r in rows:
    d = r.get('Date')
    if not d:
        continue
    m = d[:10]
    # normalize to first of month
    m = m[:-2] + '01'
    v = r.get('Total Medicaid and CHIP Enrollment')
    try:
        v = float(v)
    except Exception:
        continue
    byMonth.setdefault(m, []).append(v)

months = sorted(byMonth.keys())
values = [sum(byMonth[m])/len(byMonth[m]) for m in months]

n = len(values)
xs = list(range(n))

# linear regression
sx = sum(xs)
sy = sum(values)
sxx = sum(x*x for x in xs)
sxy = sum(x*y for x,y in zip(xs, values))

slope = (n*sxy - sx*sy) / (n*sxx - sx*sx) if (n*sxx - sx*sx)!=0 else 0
intercept = (sy - slope*sx)/n

steps = 3
forecast = [max(0, slope*(n+i)+intercept) for i in range(steps)]

# pct changes and z-scores
pct_changes = []
for i in range(1, n):
    prev = values[i-1]
    curr = values[i]
    pct = (curr - prev)/max(1, prev)
    pct_changes.append(pct*100)

# z-score
mean = sum(pct_changes)/len(pct_changes) if pct_changes else 0
var = sum((x-mean)**2 for x in pct_changes)/len(pct_changes) if pct_changes else 0
std = math.sqrt(var)

anoms = []
for i, pct in enumerate(pct_changes, start=1):
    z = 0 if std==0 else (pct-mean)/std
    if std>0 and abs(z) > 2.5:
        anoms.append({'date': months[i], 'pct_change': round(pct,2), 'z': round(z,2)})

latest = {'date': months[-1], 'value': round(values[-1],2)}

print('latest:', latest)
print('3-month forecast:', [round(x,2) for x in forecast])
print('baseline_monthly_slope:', round(slope,2))
print('baseline_monthly_pct:', round((slope/max(1, values[-1]))*100,3))
print('anomalies (pct change):', anoms)
