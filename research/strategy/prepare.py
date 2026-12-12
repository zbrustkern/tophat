"""Build frozen monthly research inputs from an explicitly supplied raw cache."""
import argparse
import csv
import hashlib
import json
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent
NAMES = ('SPY', 'IEF', 'IRX', 'VIX', 'CPI0', 'CPI1', 'CPI2')


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def day(timestamp):
    return datetime.fromtimestamp(timestamp, timezone.utc).date()


def prices(path):
    result = json.loads(path.read_bytes())['chart']['result'][0]
    name = result['meta']['symbol']
    if name.lstrip('^') != path.name or result['meta']['currency'] != 'USD':
        raise ValueError('Unexpected series: ' + name)
    dates = list(map(day, result['timestamp']))
    if dates != sorted(set(dates)):
        raise ValueError('Unordered or duplicate trading days')
    data = result['indicators']
    close = dict(zip(dates, data['quote'][0]['close'], strict=True))
    if name == '^IRX':
        return close, {}
    adjusted = dict(zip(dates, data['adjclose'][0]['adjclose'], strict=True))
    events = result['events']
    if events.get('splits') or not events.get('dividends'):
        raise ValueError('Review splits or missing distributions')
    # Gross total returns already reflect distributions. Ex-date yields are
    # only used to estimate distribution taxes and additions to cost basis.
    yields = defaultdict(float)
    for event in events['dividends'].values():
        date = day(event['date'])
        yields[date] += event['amount'] / close[date]
    if any(x is None or x <= 0 for x in adjusted.values()):
        raise ValueError('Invalid adjusted price')
    return adjusted, yields


def rows(cache):
    spy, eq_dist = prices(cache / 'SPY')
    ief, bond_dist = prices(cache / 'IEF')
    irx, _ = prices(cache / 'IRX')
    if spy.keys() != ief.keys():
        raise ValueError('Mismatched exchange calendars')
    with (cache / 'VIX').open() as f:
        vix = {datetime.strptime(r['DATE'], '%m/%d/%Y').date(): float(r['CLOSE'])
               for r in csv.DictReader(f)}
    cpi = {}
    for key in NAMES[4:]:
        series = json.loads((cache / key).read_bytes())['Results']['series'][0]
        if series['seriesID'] != 'CUUR0000SA0':
            raise ValueError('Unexpected inflation series')
        for r in series['data']:
            if r['value'] != '-' and r['period'] != 'M13':
                cpi[r['year'] + '-' + r['period'][1:]] = float(r['value'])
    groups = defaultdict(list)
    peak = {}
    high = 0
    for d in sorted(spy):
        high = max(high, spy[d])
        peak[d] = high
        groups[d.isoformat()[:7]].append(d)
    prev = groups['2002-12'][-1]
    for year in range(2003, 2026):
        for m in range(1, 13):
            period = f'{year}-{m:02}'
            dates = groups[period]
            if not 15 <= len(dates) <= 23:
                raise ValueError('Review exchange calendar ' + period)
            signal, end = dates[-2:]
            # Approximate reinvestment at the prior close's 91-day bill
            # discount rate, accruing geometrically over calendar days.
            daily = (1 - irx[prev] / 100 * 91 / 360) ** (-1 / 91)
            row = dict(start=prev, signal=signal, end=end, vix=vix[signal],
                       drawdown=1 - spy[signal] / peak[signal],
                       cpi_start=cpi.get(prev.isoformat()[:7]), cpi_end=cpi.get(period))
            for part, a, b, days in [('pre', prev, signal, dates[:-1]), ('post', signal, end, dates[-1:])]:
                row[part + '_cash'] = daily ** (b - a).days - 1
                for label, price, dist in [('stock', spy, eq_dist), ('bond', ief, bond_dist)]:
                    row[part + '_' + label] = price[b] / price[a] - 1
                    row[part + '_' + label + '_dist'] = sum(dist[d] * price[d] / price[a] for d in days)
            yield row
            prev = end


def build(cache, folder):
    sources = {}
    for key in NAMES:
        meta = json.loads((cache / (key + '.source')).read_text())
        if sha(cache / key) != meta['sha256']:
            raise ValueError('Raw checksum mismatch: ' + key)
        sources[key] = meta
    data = list(rows(cache))
    folder.mkdir(exist_ok=True, parents=True)
    path = folder / 'months.csv'
    with path.open('w', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=data[0].keys(), lineterminator='\n')
        writer.writeheader()
        writer.writerows(data)
    manifest = dict(sources=sources, rows=len(data), months_sha256=sha(path))
    (folder / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')


def refresh(cache):
    """Optional network step. Always keep a fresh vintage separate from the pinned study."""
    import requests
    sources = json.loads((ROOT / 'data/manifest.json').read_text())['sources']
    cache.mkdir(parents=True, exist_ok=False)
    for key, old in sources.items():
        response = requests.get(old['url'], headers={'User-Agent': 'Mozilla/5.0'}, timeout=60)
        response.raise_for_status()
        path = cache / key
        path.write_bytes(response.content)
        meta = dict(url=old['url'], retrieved=datetime.now(timezone.utc).isoformat(), sha256=sha(path))
        (cache / (key + '.source')).write_text(json.dumps(meta))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('cache', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--fetch', action='store_true')
    args = parser.parse_args()
    if args.output.resolve() == (ROOT / 'data').resolve() and args.output.exists():
        parser.error('Write comparison vintages to a separate directory')
    if args.fetch:
        refresh(args.cache)
    build(args.cache, args.output)
