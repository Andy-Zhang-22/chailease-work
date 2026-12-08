# 探路（不合併）：試算「可談外幣」訊號。12/08 使用者「可以試試看」。
# 1. 出進口名冊補桃園（repo 只存新北、臺北）  2. g0v 查候選公司董監事「所代表法人」
import csv, io, json, re, sys, time, urllib.request, concurrent.futures as cf
leads, out = sys.argv[1], sys.argv[2]
pool = json.load(open(f'{out}/pool.json'))
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/128.0 Safari/537.36'
# --- 出進口名冊全量（只要統編→地址、進出口）
trade = {}
try:
    req = urllib.request.Request('https://fbfh.trade.gov.tw/opendata/companyData.csv', headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=1200) as r:
        rd = csv.reader(io.TextIOWrapper(r, encoding='utf-8-sig', errors='replace'))
        head = next(rd); ix = {h: i for i, h in enumerate(head)}
        for row in rd:
            try:
                a = row[ix['中文營業地址']]
                if re.match(r'^(臺北|台北|新北|桃園)', a): trade[row[ix['統一編號']].strip()] = (a, row[ix['電話號碼']].strip())
            except Exception: pass
    print('出進口名冊 北北桃', len(trade))
except Exception as e:
    print('出進口名冊下載失敗', e)
for r in pool:
    if r['tid'] in trade:
        r['inTrade'] = True
        if not r['phone']: r['phone'] = trade[r['tid']][1]
cand = [r for r in pool if (r['inTrade'] and r['wholesale'] and not r['factory']) or r['ai']]
print('候選', len(cand))
HAVEN = re.compile(r'薩摩亞|英屬|維京|開曼|蓋曼|安圭拉|塞席爾|模里西斯|貝里斯|馬紹爾|巴拿馬|百慕達|SAMOA|VIRGIN|BVI|CAYMAN|ANGUILLA|SEYCHELLES|MAURITIUS|BELIZE|MARSHALL|PANAMA|BERMUDA', re.I)
FOREIGN = re.compile(r'^(香港|澳門|新加坡|美|日|英|德|法|韓|澳|紐西蘭|加拿大|馬來西亞|泰|越南|菲律賓|印尼|荷蘭|瑞士|瑞典|義大利|比利時|盧森堡|百慕達|薩摩亞|英屬維京群島|英屬蓋曼群島|英屬|開曼群島|開曼|蓋曼群島|安圭拉|塞席爾|模里西斯|貝里斯|馬紹爾群島|巴拿馬|中國大陸|大陸)商')
def get(tid):
    for i in range(3):
        try:
            req = urllib.request.Request(f'https://company.g0v.ronny.tw/api/show/{tid}', headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=30) as r: d = json.load(r).get('data') or {}
            ds = d.get('董監事名單') or []
            corps = sorted({(x.get('所代表法人') or [0, ''])[1] for x in ds if isinstance(x.get('所代表法人'), list)} - {''})
            items = [c[0] for c in (d.get('所營事業資料') or []) if isinstance(c, list) and c]
            return tid, {'ok': True, 'name': d.get('公司名稱', ''), 'addr': d.get('公司所在地', ''), 'status': d.get('登記現況', ''),
                         'cap': d.get('資本總額(元)', ''), 'corps': corps, 'foreign': [c for c in corps if FOREIGN.match(c.strip())],
                         'haven': [c for c in corps if FOREIGN.match(c.strip()) and HAVEN.search(c)], 'intl': 'F401010' in items}
        except Exception as e:
            err = str(e); time.sleep(3 * (i + 1))
    return tid, {'ok': False, 'err': err}
res = {}; t0 = time.time()
with cf.ThreadPoolExecutor(4) as ex:
    for n, (tid, v) in enumerate(ex.map(get, [r['tid'] for r in cand]), 1):
        res[tid] = v
        if n % 500 == 0: print(n, 'done', round(time.time() - t0), 's', sum(1 for x in res.values() if not x['ok']), 'fail')
json.dump({'pool': pool, 'g0v': res, 'tradeTY': [k for k, a in trade.items() if a[0].startswith('桃園')]}, open(f'{out}/result.json', 'w'), ensure_ascii=False)
ok = [v for v in res.values() if v['ok']]
print('g0v ok', len(ok), 'foreign', sum(1 for v in ok if v['foreign']), 'haven', sum(1 for v in ok if v['haven']))

# --- 分析（只印統計＋命中名單）
def city(r):
    a = (res.get(r['tid'], {}).get('addr') or r['addr'] or '')
    return '桃園' if a.startswith('桃園') else '新北' if a.startswith('新北') else '臺北' if re.match('^(臺北|台北)', a) else '?'
live = lambda r: res.get(r['tid'], {}).get('status', '核准設立') in ('核准設立', '')
S1 = [r for r in cand if r['inTrade'] and r['wholesale'] and not r['factory'] and live(r)]
AI = [r for r in cand if r['ai'] and live(r)]
g = lambda r: res.get(r['tid'], {})
HKSG = re.compile(r'^(香港|新加坡|澳門)商')
def kind(r):
    v = g(r)
    if v.get('haven'): return 'haven'
    if any(HKSG.match(c.strip()) for c in v.get('foreign', [])): return 'hksg'
    if any(re.match(r'^(中國大陸|大陸)商', c.strip()) for c in v.get('foreign', [])): return 'cn'
    if v.get('foreign'): return 'other'
    return ''
def stat(name, rows):
    by = {}
    for r in rows: by[city(r)] = by.get(city(r), 0) + 1
    print(f'{name}: {len(rows)} 家，有電話 {sum(1 for r in rows if r["phone"])}，{by}')
stat('S1 出進口名冊＋批發＋沒工廠', S1)
stat('AI 硬體', AI)
for k in ('haven', 'hksg', 'cn', 'other'):
    stat(f'S1∩{k}', [r for r in S1 if kind(r) == k]); stat(f'AI∩{k}', [r for r in AI if kind(r) == k])
stat('AI∩出進口名冊', [r for r in AI if r['inTrade']])
stat('S1∩F401010國際貿易業', [r for r in S1 if g(r).get('intl')])
print('=== 命中名單 tid|城|資本|電話|行業|類|法人')
for r in sorted(S1 + AI, key=lambda r: (kind(r) != 'haven', kind(r) != 'hksg', -r['cap'])):
    if not kind(r): continue
    v = g(r)
    print('HIT', r['tid'], v.get('name') or r['name'], city(r), r['cap'] // 10000, 'Y' if r['phone'] else 'N', r.get('indname', ''), kind(r), 'AI' if r in AI else 'S1', '；'.join(v.get('foreign', [])), sep='|')
