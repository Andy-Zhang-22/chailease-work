import csv,json,glob,re,os,sys
os.chdir(sys.argv[1])
def rd(p):
    with open(p,encoding='utf-8-sig') as f: return list(csv.DictReader(f))
def num(x):
    try: return int(float(str(x).replace(',','').strip()))
    except: return 0
CITY=re.compile(r'^(臺北|台北|新北|桃園)')
pool={}
def add(tid,name,addr,cap,phone,src):
    tid=(tid or '').strip()
    if not re.fullmatch(r'\d{8}',tid): return
    r=pool.setdefault(tid,{'tid':tid,'name':'','addr':'','cap':0,'phone':'','src':set()})
    if name and not r['name']: r['name']=name.strip()
    if addr and not r['addr']: r['addr']=addr.strip()
    c=num(cap)
    if c and not r['cap']: r['cap']=c
    if phone and not r['phone']: r['phone']=phone.strip()
    r['src'].add(src)
for r in rd('trade/trade.csv'): add(r['統編'],r['名稱'],r['地址'],r['資本額'],r['電話'],'trade')
for r in rd('nhi/nhi.csv'): add(r['統編'],r['名稱'],r['地址'],r['資本額'],r['電話'],'nhi')
for r in rd('industry/industry.csv'): add(r['統編'],r['名稱'],r['地址'],r['資本額'],r.get('電話'),'industry')
for r in rd('biz/biz.csv'): add(r['統編'],r['名稱'],r['地址'],r['資本額'] or r['稅籍資本額'],'','biz')
for r in rd('einv/einv.csv'): add(r['統編'],r['名稱'],r['地址'],r['資本額'],r['電話'],'einv')
for r in rd('pcc/pcc.csv'): add(r['統編'],r['名稱'],r['地址'],r['資本額'],r['電話'],'pcc')
for r in rd('factory/factory.csv'): add(r['統編'],r['名稱'],r['地址'],r['資本額'],r['電話'],'factory')
for r in rd('chattel/ntpc.csv'): add(r['客戶統編'],r['客戶名稱'],r['標的物所在地'],0,'','chattel')
for p in glob.glob('115*/*.csv'):
    if not re.search(r'(臺北|新北|桃園)',p): continue
    for r in rd(p): add(r['統一編號'],r['公司名稱'],r['公司所在地'],r['資本額'],'','gcis')
for p in ['trade/capital.json','factory/capital.json','nhi/capital.json','pcc/capital.json']:
    for k,v in json.load(open(p)).items():
        if k in pool and not pool[k]['cap'] and v: pool[k]['cap']=v
phones={r['統編']:r['電話'] for r in rd('trade/phones.csv') if r['電話']}
tax=json.load(open('taxind/index.json'))
taxby,names=tax['by'],tax['names']
fac=set(r['統一編號'] for r in rd('factory/registry.csv'))
out=[]
for r in pool.values():
    if r['addr'] and not CITY.match(r['addr']): continue
    if not r['addr'] and r['tid'] not in taxby: continue
    if not (5_000_000<=r['cap']<=500_000_000): continue
    if not r['phone'] and r['tid'] in phones: r['phone']=phones[r['tid']]
    ind=taxby.get(r['tid'],'')
    r['ind']=ind; r['indname']=names.get(ind,'')
    r['inTrade']= r['tid'] in phones or 'trade' in r['src']
    r['wholesale']= ind[:2] in ('45','46')
    r['factory']= r['tid'] in fac
    r['ai']= ind[:3] in ('261','262','263','269','271','272') or ind[:4]=='2928' or ind[:3] in ('264','281','283','289')
    r['src']=sorted(r['src']); out.append(r)
json.dump(out,open(sys.argv[2],'w'),ensure_ascii=False)
n=len(out); f=lambda k:sum(1 for r in out if k(r))
print('pool 北北桃 500萬-5億',n,'有電話',f(lambda r:r['phone']))
print('S1 在出進口名冊',f(lambda r:r['inTrade']),'且批發',f(lambda r:r['inTrade'] and r['wholesale']),'且批發無工廠',f(lambda r:r['inTrade'] and r['wholesale'] and not r['factory']), '有電話', f(lambda r:r['inTrade'] and r['wholesale'] and not r['factory'] and r['phone']))
print('AI 硬體',f(lambda r:r['ai']),'AI且出進口',f(lambda r:r['ai'] and r['inTrade']))
print('桃園', f(lambda r:r['addr'].startswith('桃園')), '桃園且出進口', f(lambda r:r['addr'].startswith('桃園') and r['inTrade']))
