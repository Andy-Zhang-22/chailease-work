#!/usr/bin/env python3
"""
104 徵才中：每週一次的候選池（版本 405）。在使用者的 Chrome 抓 104「找公司」臺北＋新北的徵才中公司 → 用財政部稅籍登記補統編、
地址、資本額、設立年，用 repo 的公開名單補電話 → 寫進雲端硬碟同步檔的設定 hiring-pool-104 → 網站每天從裡面補幾家進今天的名單。

使用者 11/05：「照建議做」（探路結論：前 10 頁 178 家、資本額 300～6,000 萬的 83% 拿得到統編、只有 5% 已在名單；104 沒有日期欄位、
每次查詢最多 100 頁，抓不出「今天新出現」的，所以每週抓一次、收進每日新名單的候選，不另開分頁）。

為什麼要本機接收器：一次約兩萬家、結果兩三 MB，Claude in Chrome 讀網頁的輸出一次只帶得回一千字左右。所以 prepare 在 127.0.0.1 開一個
一次性接收器（帶暗號、收到就關、最多等 3 小時），結果這樣送回 Mac（版本 406）：
  網頁程式在 104 頁面放一顆「開始抓」按鈕 → 按下去先開一個本機分頁 http://127.0.0.1:<埠>/recv.html（開分頁要真的點擊；打開網址不受「存取區域網路」權限管）
  → 抓完用 postMessage 把結果交給那個分頁（它只收 https://www.104.com.tw 來的、暗號對的）→ 那個分頁再 POST 給同一台的接收器。
  原本（版本 405）是 104 網頁直接 POST 到 127.0.0.1，但 Chrome 155 要使用者允許「存取區域網路」，而 Claude 控制的分頁按了也不會跳詢問、直接拒絕（11/05 實測）。
  直接 POST 仍留著當備援（哪天 Chrome 允許了就通）。

同步檔：跟 tools/hiring-104.py 同一份（~/Library/CloudStorage/GoogleDrive-<帳號>/我的雲端硬碟/電話推廣名單-同步資料.json）。
  寫 settings['hiring-pool-104'] = { v: JSON.stringify({ week, day, at, head, list: [{ key, name, src, count, week, row }], stats }), at }
    池子跨週累積、不設上限（版本 411，使用者：「104 的名單不要有上限」「不能有重複，下週抓到同一筆就跳過」）：舊的照留，每週只加池子裡沒有的統編。
    key＝8 碼統編；row＝標準 15 欄的一列（下次聯絡日放 __DAY__，網站套用那天再換）；count＝104 上目前的職缺數。
    at 一定比舊的大。其他設定、records、logs、states、tombstones 不動；改檔前備份到 /tmp/hire104/。
  104 的內容只留職缺數；公司名稱、地址、資本額、設立年都用政府的稅籍登記，電話用 repo leads/ 的公開名單。不存 104 的電話、介紹。

用法：
  python3 tools/hire104-weekly.py prepare [--force]   # 這週抓過就不抓、接收器還開著（有一輪正在抓）也不重開；寫 /tmp/hire104/snippet.js、開本機接收器
  python3 tools/hire104-weekly.py write               # 讀接收器收到的結果，對稅籍檔、組候選池、寫回同步檔（只印筆數）
  python3 tools/hire104-weekly.py status              # 看同步檔裡的候選池（只印筆數；含徵財務主管、徵 AI 人才幾家）
  選項：--sync <路徑>；write --result <檔> --fia <BGMOPEN1.csv>（測試用）

例行步驟（每週一 08:30，Cowork 的排程任務；手動跑也是這三步）：
  1. 終端機：python3 tools/hire104-weekly.py prepare → 「這週抓過了」就結束。
  2. Claude in Chrome：開新分頁到 https://www.104.com.tw/company/ ，把 /tmp/hire104/snippet.js 整段當 JavaScript 執行，它回傳按鈕的座標（JSON 的 x、y）；
     用 computer 的 left_click 點那顆按鈕（要真的點擊，Chrome 才肯開本機分頁）。會多開一個「電推系統接收」分頁，不要關。
     之後約每 40 秒執行 window.__hire104.poll() 看進度（只有數字），finished 為 true 就停。全部約 45～60 分鐘。
     被 403／429／驗證碼擋會自己停（stopped 有原因），已抓到的照樣送回 Mac。sent 為 false 時看 sendError；
     頁面上會出現「重送到 Mac」的按鈕，點它（同樣用 left_click，座標在 window.__hire104.resendAt）會重開本機分頁再送一次。做完關掉這兩個分頁。
  3. 終端機：python3 tools/hire104-weekly.py write → 印「抓了 N 家、對上統編 M 家、進候選池 K 家」。
  回報只講筆數，不講公司名。/tmp/hire104/ 的東西不進 repo。

規則：repo 是公開的，這支程式的輸出只有筆數與統計。不碰 records、不改洽談狀態。只用 Python 標準函式庫。
"""
import argparse, csv, datetime, glob, http.server, importlib.util, io, json, os, re, secrets, shutil, subprocess, sys, time, unicodedata, urllib.request, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.environ.get('HIRE104_ROOT') or os.path.dirname(HERE)   # 測試時指到放假 leads/ 的資料夾
_spec = importlib.util.spec_from_file_location('hiring104', os.path.join(HERE, 'hiring-104.py'))
h104 = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(h104)   # 共用 find_sync／load／setting_json（同一份同步檔、同一套讀法）

WORK = os.environ.get('HIRE104_WORK', '/tmp/hire104')
SNIPPET = os.path.join(WORK, 'snippet.js')
RESULT = os.path.join(WORK, 'result.json')
PIDFILE = os.path.join(WORK, 'receiver.pid')
FIA_DIR = os.path.join(WORK, 'fia')
FIA_URL = 'https://eip.fia.gov.tw/data/BGMOPEN1.zip'   # 財政部全國營業（稅籍）登記，data.gov.tw 9400；repo 的 fetch-biz.mjs 也用這份
POOL_KEY = 'hiring-pool-104'
NOPHONE_KEY = 'hiring-pool-104-nophone'   # 沒電話的合格公司（版本 442）：{ list: [{key, name, addr, cap, setup, ind, count, fin, ai, week, day, target, city}], tried: {統編: 查過沒找到的日期} }
ORIGIN = 'https://www.104.com.tw'
PORT = int(os.environ.get('HIRE104_PORT', '8765'))
GAP_MS = 2000
POOL_MAX = 0                           # 候選池上限；0＝不設（版本 411，使用者：「104 的名單不要有上限」）。400→600→不設
CAP_FLOOR = 2000                       # 仟元；跟網站每日新名單的資本額門檻一樣（版本 362：200 萬），0＝不知道，不擋
CAP_LO, CAP_HI = 3000, 60000           # 仟元；預設篩選 300～6,000 萬，排前面
CITIES = ('臺北市', '新北市')
ORGS = ('股份有限公司', '有限公司', '外國公司在台之分公司', '無限公司', '兩合公司')   # 獨資、合夥是商行那份的事
HEAD = ['公司名稱', '統編', '分級', '成立', '資本額', '電話', '負責人', 'KEYMAN', '產業別', '下次聯絡日', '最近聯絡日', '訪談內容', '地址', '名單新增日期', '國家']
DAY = '__DAY__'

# 在 104 頁面裡執行的程式。臺北（6001001xxx）、新北（6001002xxx）逐區、只看徵才中（sw=2），每區最多 100 頁（104 的上限），
# 一頁一次、間隔 GAP；同一家（encodedCustNo）只留一次。按鈕按下去才開始（要開本機分頁），抓完經本機分頁交給接收器。
JS = r"""(() => {
  const GAP = __GAP__, MAXP = 100, URL_ = __URL__, TOKEN = __TOKEN__;
  const RECV_ORIGIN = new URL(URL_).origin, RECV_PAGE = URL_ + 'recv.html';
  const seen = new Map();
  // 徵財務主管（版本 417；使用者：「徵才中有徵財務主管的優先挑給我打」）：職缺搜尋這幾個關鍵字，職稱是主管級、工作地臺北／新北的，記公司名＋職稱。
  // 關鍵字與職稱規則跟「104 徵財務主管名單」那份作法一樣。只記職稱，不記薪資、內容。
  const FIN_KW = ['財務長', 'CFO', '財務總監', '財務副總', '財務主管', '財會主管', '財務經理', '財務副理', '財務協理'];
  const FIN_RE = /財務長|財務總監|財務副總|CFO|Chief Financial|Finance Director|Head of Finance|Finance Manager|財(務|會)[^專助員師]{0,6}(主管|經理|副理|襄理|主任|處長|協理)/;
  const fin = new Map();
  // 徵 AI 人才（版本 440；使用者 11/18：「想找這幾年有買 GPU 的客戶」→ 買了 GPU 就要有人用，徵 AI／機器學習職缺當代理訊號，先不動排序、一週後看數字）
  const AI_KW = ['AI 工程師', '機器學習', 'MLOps', 'LLM', '資料科學家', '深度學習', '演算法工程師', 'GPU', 'AI 研發'];
  const AI_RE = /(^|[^A-Za-z])AI([^A-Za-z]|$)|人工智慧|機器學習|Machine Learning|MLOps|深度學習|Deep Learning|LLM|大語言模型|生成式|資料科學|Data Scien|演算法|GPU|CUDA|電腦視覺|Computer Vision|NLP|自然語言/i;
  const AI_EX = /業務|銷售|客服|行銷|助理|實習|講師|顧問/;   // 賣 AI 產品、教 AI 的不算在買算力
  const ai = new Map();
  // 徵外貿（版本 528；使用者 12/08 要找有 OBU、外幣需求的客戶：「趁現在跑104查三角貿易、押匯、信用狀」「每週都要這樣去跑」）：
  // 職缺內容提到三角貿易、押匯、信用狀＝做國際貿易、要開信用狀的公司。職稱不限，記的是對到哪個關鍵字；物流、報關、船務這些代辦的不算
  const TRADE_KW = ['三角貿易', '押匯', '信用狀'];
  const TRADE_EX = /物流|報關|貨運|船務|攬貨|運通|快遞|倉儲|航空貨運|海運|銀行|會計師|律師|記帳/;
  const trade = new Map();
  const st = window.__hire104 = { started: 0, areas: 0, areaDone: 0, pages: 0, overflow: 0, finPages: 0, aiPages: 0, tradePages: 0, retries: 0, stopped: '', finished: false, sent: false, sendError: '', resendAt: null };
  st.poll = () => JSON.stringify({ started: !!st.started, areas: st.areas, areaDone: st.areaDone, pages: st.pages, companies: seen.size, fin: fin.size, finPages: st.finPages, ai: ai.size, aiPages: st.aiPages, trade: trade.size, tradePages: st.tradePages, retries: st.retries, overflow: st.overflow, stopped: st.stopped, finished: st.finished, sent: st.sent, sendError: st.sendError, resendAt: st.resendAt });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let win = null;
  const fromRecv = (pred, ms) => new Promise((res) => {
    const t = setTimeout(() => { removeEventListener('message', h); res(null); }, ms);
    const h = (e) => { if (e.origin === RECV_ORIGIN && e.data && pred(e.data)) { clearTimeout(t); removeEventListener('message', h); res(e.data); } };
    addEventListener('message', h);
  });
  // 第一次開接收分頁用固定名字（不會多開）；「重送」一律開新分頁（版本 456）：11/29 接收分頁被拿去看別的網站後，
  // 兩個分頁的連結就斷了，用同一個名字重開會開到看不見的視窗、訊息送不到，開新分頁（_blank）才送得到。
  const openRecv = (fresh) => { const ready = fromRecv((d) => d.ready, 15000); win = window.open(RECV_PAGE, fresh ? '_blank' : 'hire104recv'); return ready; };   // 要在點擊裡同步叫
  const button = (label, onclick) => {
    const b = document.createElement('button');
    b.textContent = label;
    Object.assign(b.style, { position: 'fixed', top: '120px', left: '40px', zIndex: 2147483647, padding: '14px 20px', fontSize: '18px', background: '#1f6feb', color: '#fff', border: '0', borderRadius: '8px', cursor: 'pointer' });
    b.onclick = () => { b.remove(); onclick(); };
    document.body.appendChild(b);
    const r = b.getBoundingClientRect();
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
  };
  // 連線錯誤、5xx 重試（版本 418）：一次斷線就整批停太脆（11/05、11/07 各停過一次），等 5、10 秒再試，共 3 次；403／429／驗證碼照樣直接停
  const get = async (url) => {
    for (let i = 1; ; i++) {
      let res;
      try { res = await fetch(url, { credentials: 'include', headers: { Accept: 'application/json, text/plain, */*' } }); }
      catch (e) { if (i < 3) { st.retries += 1; await sleep(5000 * i); continue; } throw new Error('連線錯誤（重試 2 次仍失敗）'); }
      if (res.status === 403 || res.status === 429) throw new Error(`HTTP ${res.status}`);
      if (res.status >= 500 && i < 3) { st.retries += 1; await sleep(5000 * i); continue; }
      const t = await res.text();
      try { return JSON.parse(t); } catch (e) { throw new Error(/captcha|驗證/i.test(t) ? '驗證碼' : `不是 JSON（HTTP ${res.status}）`); }
    }
  };
  const send = async () => {
    const body = JSON.stringify({ at: Date.now(), areas: st.areas, areaDone: st.areaDone, pages: st.pages, overflow: st.overflow, stopped: st.stopped, list: [...seen.values()], fin: [...fin.values()], ai: [...ai.values()], trade: [...trade.values()] });
    st.sendError = '';
    if (win && !win.closed) {
      const reply = fromRecv((d) => 'ok' in d, 60000);
      win.postMessage({ token: TOKEN, body }, RECV_ORIGIN);
      const r = await reply;
      if (r && r.ok) { st.sent = true; return; }
      st.sendError = r ? `接收器拒收（${r.status || ''}）` : '接收分頁沒回應';
    } else st.sendError = '接收分頁被關掉了';
    try {   // 備援：直接連（Chrome 允許這個網站存取區域網路才會通）
      const r = await fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Token': TOKEN }, body });
      if (r.ok) { st.sent = true; st.sendError = ''; return; }
    } catch (e) { /* 照留上面的原因 */ }
    st.resendAt = button('重送到 Mac（電推系統）', async () => { st.resendAt = null; await openRecv(true); await send(); });
  };
  const crawl = async () => {
    st.started = Date.now();
    try {
      const tree = await get('/jobs/search/ajax/function-tree/area');
      const areas = Object.keys((tree && tree.data) || {}).filter((k) => /^60010(01|02)\d{3}$/.test(k) && !k.endsWith('000'));
      st.areas = areas.length;
      for (const a of areas) {
        let last = 1;
        for (let p = 1; p <= Math.min(last, MAXP); p++) {
          await sleep(GAP);
          const j = await get(`/company/ajax/list?area=${a}&jobsource=n_my104_search&mode=s&page=${p}&sw=2&features=1&pageSize=18`);
          const pg = (j && j.metadata && j.metadata.pagination) || {};
          if (p === 1) { last = Math.max(1, Number(pg.lastPage) || 1); if (Number(pg.total) > MAXP * 18) st.overflow += Number(pg.total) - MAXP * 18; }
          const rows = Array.isArray(j && j.data) ? j.data : [];
          rows.forEach((x) => {
            const k = (x && (x.encodedCustNo || x.name)) || '';
            if (!k || seen.has(k)) return;
            seen.set(k, { name: x.name || '', area: x.areaDesc || '', count: Math.max(0, Math.floor(Number(x.jobCount) || 0)) });
          });
          st.pages += 1;
          if (!rows.length) break;
        }
        st.areaDone += 1;
      }
    } catch (e) { st.stopped = `找公司：${(e && e.message) || e}`; }
    // 職缺搜尋：每個關鍵字最多 30 頁，連續 2 頁沒命中就換下一個；一頁一次、間隔照舊。找公司那段停了這段照跑（版本 418）
    // byKw（版本 528）：只搜臺北、新北；記的是對到哪個關鍵字（不是職稱），一家對到好幾個就用「／」接起來；ex 也比對公司名
    const search = async (kws, re_, ex, store, counter, byKw) => {
      for (const kw of kws) {
        let miss = 0;
        for (let p = 1; p <= 30; p++) {
          await sleep(GAP);
          const j = await get(`/jobs/search/api/jobs?jobsource=index_s&keyword=${encodeURIComponent(kw)}&mode=s&order=1&page=${p}&pagesize=20${byKw ? '&area=6001001000,6001002000' : ''}`);
          const rows = Array.isArray(j && j.data) ? j.data : [];
          st[counter] += 1;
          if (!rows.length) break;
          let hit = 0;
          rows.forEach((x) => {
            const title = String((x && x.jobName) || ''); const addr = String((x && x.jobAddrNoDesc) || ''); const n = String((x && x.custName) || '');
            if (!n || !re_.test(title) || (ex && (ex.test(title) || (byKw && ex.test(n)))) || !/^(臺北市|台北市|新北市)/.test(addr)) return;
            hit += 1;
            if (byKw && !`${title} ${String((x && x.description) || '')}`.includes(kw)) { hit -= 1; return; }   // 104 的關鍵字搜尋會擴大到相近的字，職稱或內容真的有這個詞才算
            if (byKw) { const o = store.get(n); if (!o) store.set(n, { name: n, area: addr.slice(0, 6), title: kw }); else if (!o.title.split('／').includes(kw)) o.title += `／${kw}`; return; }
            if (!store.has(n)) store.set(n, { name: n, area: addr.slice(0, 6), title });
          });
          miss = hit ? 0 : miss + 1;
          if (miss >= 2) break;
        }
      }
    };
    try { await search(FIN_KW, FIN_RE, null, fin, 'finPages'); }   // 徵財務主管（版本 417）
    catch (e) { st.stopped = `${st.stopped ? st.stopped + '；' : ''}職缺搜尋：${(e && e.message) || e}`; }
    try { await search(AI_KW, AI_RE, AI_EX, ai, 'aiPages'); }   // 徵 AI 人才（版本 440）
    catch (e) { st.stopped = `${st.stopped ? st.stopped + '；' : ''}AI 職缺搜尋：${(e && e.message) || e}`; }
    try { await search(TRADE_KW, /./, TRADE_EX, trade, 'tradePages', true); }   // 徵外貿（版本 528）
    catch (e) { st.stopped = `${st.stopped ? st.stopped + '；' : ''}外貿職缺搜尋：${(e && e.message) || e}`; }
    await send();
    st.finished = true;
  };
  return JSON.stringify(button('開始抓 104 徵才中（電推系統）', () => { openRecv(); crawl(); }));
})()"""


# ---------- 純函式（tests/hire104-weekly.test.js 用假資料測） ----------
def norm(s):
    """公司名正規化：全形轉半形、去空白、去結尾括號品牌、台→臺（稅籍檔用「臺」）。瀏覽器端沒有用到，兩邊只在這裡比。"""
    s = unicodedata.normalize('NFKC', str(s or ''))
    s = re.sub(r'\s+', '', s)
    s = re.sub(r'\([^()]*\)$', '', s)
    return s.replace('台', '臺')


def strip_branch(n):
    """「…公司臺灣分公司」「…公司臺北營業所」→「…公司」（稅籍檔的外商分公司）"""
    n = re.sub(r'臺灣分公司$', '', n)
    n = re.sub(r'(?<=公司)[^公司]{1,4}(分公司|營業所|分店)$', '', n)
    return re.sub(r'臺灣分公司$', '', n)


def city_of(addr):
    a = norm(addr)
    a = re.sub(r'^[\d\-]+', '', a)
    return a[:3] if a[:3] in CITIES else ''


def week_of(d):
    y, w, _ = d.isocalendar()
    return f'{y}-W{w:02d}'


def year_of(setup):
    d = re.sub(r'\D', '', str(setup or ''))
    if len(d) == 7: return str(int(d[:3]) + 1911)
    if len(d) == 8: return d[:4]
    return ''


def kilo(yuan):
    """稅籍的資本額是元 → 仟元（整數）；沒填回 0"""
    d = re.sub(r'\D', '', str(yuan or ''))
    return int(d) // 1000 if d else 0


def csv_row(vals):
    """跟網站各頁的 toStandardCsv 一樣：欄位有逗號、引號、換行就加引號（訪談內容有換行；csv.writer 行尾設空字串時不會替換行加引號）"""
    q = lambda v: f'"{v.replace(chr(34), chr(34) * 2)}"' if any(ch in v for ch in ',"\n\r') else v
    return ','.join(q(str(v)) for v in vals)


def pick(cands, city):
    """同名的稅籍資料挑一家：縣市要對、組織別要是公司；剩一家才收，兩家以上不猜（回 None）。總機構優先。"""
    c = [x for x in cands if x['city'] == city and x['org'] in ORGS] if city else [x for x in cands if x['org'] in ORGS]
    hq = [x for x in c if not x['hq']]
    c = hq or c
    uniq = {x['tax']: x for x in c}
    return next(iter(uniq.values())) if len(uniq) == 1 else None


def fin_map(fin):
    """徵財務主管的公司（網頁抓的 [{name, area, title}]）→ 正規化名 → 職稱（含去外商分公司後綴的名字）"""
    m = {}
    for x in fin or []:
        n = norm(x.get('name')); t = str(x.get('title') or '').strip()
        if not n or not t: continue
        m.setdefault(n, t); m.setdefault(strip_branch(n), t)
    return m


def build_pool(crawl, fia_rows, phones, existing, buried, today, in_pool=frozenset(), fin=None, dup_counts=None, ai=None, trade=None):
    """104 抓到的公司 → 這次新進候選池的（list 已排好）＋統計。crawl：[{name, area, count}]；fia_rows：正規化名 → [稅籍列]；
    in_pool：池子裡已經有的統編（版本 411：池子跨週累積，同一家再抓到就跳過，舊的那筆照留）；
    fin：徵財務主管的公司（版本 417）：排最前面、備註多一行「徵財務主管：職稱」、list 多 fin；只在職缺搜尋出現、找公司沒抓到的也收（count 算 1）。"""
    fm = fin_map(fin); am = fin_map(ai); tm = fin_map(trade)   # tm：徵外貿對到的關鍵字（版本 528）
    crawl = list(crawl)
    have = {norm(c.get('name')) for c in crawl}
    for x in list(fin or []) + list(ai or []) + list(trade or []):
        n = norm(x.get('name'))
        if n and n not in have: have.add(n); crawl.append({'name': x.get('name'), 'area': x.get('area') or '', 'count': 1, 'finOnly': True})   # 只在職缺搜尋出現：件數是湊的，不拿去更新歷程
    stats = {'crawled': len(crawl), 'hiring': 0, 'matched': 0, 'ambiguous': 0, 'noTax': 0, 'already': 0, 'lowCap': 0, 'noPhone': 0, 'dup': 0, 'fin': 0, 'ai': 0, 'trade': 0}
    out, seen, nophone = [], set(), []
    for c in crawl:
        if int(c.get('count') or 0) <= 0: continue
        stats['hiring'] += 1
        n = norm(c.get('name'))
        cands = fia_rows.get(n) or fia_rows.get(strip_branch(n)) or []
        if not cands: stats['noTax'] += 1; continue
        hit = pick(cands, city_of(c.get('area')))
        if not hit: stats['ambiguous'] += 1; continue
        if hit['tax'] in seen: continue
        seen.add(hit['tax'])
        stats['matched'] += 1
        if hit['tax'] in in_pool:
            stats['dup'] += 1
            if dup_counts is not None and not c.get('finOnly'): dup_counts[hit['tax']] = int(c['count'])   # 版本 430：池子裡已有的，這週的件數拿去更新歷程
            continue
        bare = re.sub(r'\s', '', hit['name'])   # Python 3.9：f-string 裡不能有反斜線
        keys = {f"tax:{hit['tax']}", f'name:{bare}'}
        if keys & existing or keys & buried: stats['already'] += 1; continue
        cap = hit['cap']
        if cap and cap < CAP_FLOOR: stats['lowCap'] += 1; continue
        tel = phones.get(hit['tax'], '')
        if not tel:   # 每日新名單只進有電話的（版本 318）；版本 442 起沒電話的另外記下來，後台每天讓 Claude 上網找幾家
            stats['noPhone'] += 1
            nophone.append({'key': hit['tax'], 'name': hit['name'], 'addr': hit['addr'], 'cap': cap, 'setup': year_of(hit['setup']), 'ind': hit['ind'], 'count': int(c['count']),
                            'fin': fm.get(n) or fm.get(strip_branch(n)) or '', 'ai': am.get(n) or am.get(strip_branch(n)) or '', 'trade': tm.get(n) or tm.get(strip_branch(n)) or '', 'week': week_of(today), 'day': f'{today.month}/{today.day}',
                            'target': CAP_LO <= cap <= CAP_HI, 'city': hit['city']})
            continue
        title = fm.get(n) or fm.get(strip_branch(n)) or ''
        out.append({'hit': hit, 'count': int(c['count']), 'tel': tel, 'target': CAP_LO <= cap <= CAP_HI, 'fin': title, 'ai': am.get(n) or am.get(strip_branch(n)) or '', 'trade': tm.get(n) or tm.get(strip_branch(n)) or ''})
    out.sort(key=lambda x: (not x['fin'], not x['target'], -x['count'], x['hit']['name']))
    if POOL_MAX: out = out[:POOL_MAX]
    md = f'{today.month}/{today.day}'
    lst = []
    for x in out:
        h = x['hit']
        note = f"104 徵才中：{x['count']} 件（{md} 查）" + (f"\n徵財務主管：{x['fin']}" if x['fin'] else '') + (f"\n徵 AI 人才：{x['ai']}" if x['ai'] else '') + (f"\n徵外貿：{x['trade']}" if x['trade'] else '') + "\n每日新名單，符合：104 徵才中"
        row = csv_row([h['name'], h['tax'], '', year_of(h['setup']), f"{h['cap']:,}" if h['cap'] else '', x['tel'], '', '', h['ind'], DAY, '', note, h['addr'], today.isoformat(), ''])
        e = {'key': h['tax'], 'name': h['name'], 'src': '104 徵才中', 'count': x['count'], 'week': week_of(today), 'row': row}
        if x['fin']: e['fin'] = x['fin']; stats['fin'] += 1
        if x['ai']: e['ai'] = x['ai']; stats['ai'] += 1
        if x['trade']: e['trade'] = x['trade']; stats['trade'] += 1
        lst.append(e)
    stats['pool'] = len(lst)
    stats['target'] = sum(1 for x in out if x['target'])
    return lst, stats, nophone


HIST_KEEP = 8   # 每家留最近幾週的件數

def apply_hist(entries, counts, week, md):
    """池子裡已有的這週又抓到（版本 430；使用者：「有什麼方法能讓我找到成長型的客戶」→「請開始做」）：
    件數記成每週歷程 hist=[[週, 件數], …]（最多 HIST_KEEP 週）、count 更新成最新；
    最新一週比歷程第一週多＝在擴編，備註多一行「徵才擴編：A→B 件」（網站拿它當需求證據）。回 (更新幾家, 擴編幾家)。"""
    changed = grow = 0
    for e in entries:
        c = counts.get(e.get('key'))
        if c is None: continue
        hist = [list(h) for h in (e.get('hist') or []) if isinstance(h, (list, tuple)) and len(h) == 2]
        if not hist: hist = [[e.get('week') or '', int(e.get('count') or 0)]]
        if hist[-1][0] == week:
            if hist[-1][1] == c: continue
            hist[-1][1] = c
        else:
            hist.append([week, c])
        hist = hist[-HIST_KEEP:]
        e['hist'] = hist; e['count'] = c
        first = hist[0][1]
        cells = next(csv.reader([e.get('row') or '']), [])
        if len(cells) == len(HEAD):
            note = cells[HEAD.index('訪談內容')]
            note = re.sub(r'104 徵才中：\d+ 件（[^）]*查）', f'104 徵才中：{c} 件（{md} 查）', note)
            note = re.sub(r'\n?徵才擴編：[^\n]*', '', note)
            if c > first and len(hist) >= 2:
                lines = note.split('\n'); lines.insert(1, f'徵才擴編：{first}→{c} 件'); note = '\n'.join(lines)
            cells[HEAD.index('訪談內容')] = note
            e['row'] = csv_row(cells)
        if c > first and len(hist) >= 2: e['grow'] = [first, c]; grow += 1
        elif 'grow' in e: del e['grow']
        changed += 1
    return changed, grow


# ---------- 讀檔 ----------
def apply_title(entries, items, field, label):
    """池子裡已經有的（上週抓的）這次在職缺搜尋出現：補 field（fin／ai）、備註加一行「label：職稱」。回補到幾家。"""
    fm = fin_map(items)
    n = 0
    for e in entries:
        nm = norm(e.get('name'))
        title = fm.get(nm) or fm.get(strip_branch(nm))
        if not title or e.get(field) == title: continue
        e[field] = title
        cells = next(csv.reader([e.get('row') or '']), [])
        if len(cells) == len(HEAD):
            note = cells[HEAD.index('訪談內容')]
            note = re.sub(r'\n?' + re.escape(label) + r'：[^\n]*', '', note)
            lines = note.split('\n')
            before = {'徵 AI 人才': ('徵財務主管',), '徵外貿': ('徵財務主管', '徵 AI 人才')}.get(label, ())   # 財務主管 → AI → 外貿，跟新進的一樣
            at = 1
            while at < len(lines) and lines[at].startswith(before): at += 1
            lines.insert(at, f'{label}：{title}')
            cells[HEAD.index('訪談內容')] = '\n'.join(lines)
            e['row'] = csv_row(cells)
        n += 1
    return n


def apply_fin(entries, fin):
    """徵財務主管（版本 417）"""
    return apply_title(entries, fin, 'fin', '徵財務主管')


def apply_ai(entries, ai):
    """徵 AI 人才（版本 440）：排序不動，只記職稱、備註多一行，網站掛訊號"""
    return apply_title(entries, ai, 'ai', '徵 AI 人才')


def apply_trade(entries, trade):
    """徵外貿（版本 528）：職缺提到三角貿易、押匯、信用狀；排序不動，記對到的關鍵字、備註多一行，網站掛訊號"""
    return apply_title(entries, trade, 'trade', '徵外貿')


def read_fia(path, wanted):
    """稅籍檔只留名字在 wanted 裡的（含外商分公司去後綴）。回 正規化名 → [ {tax, name, hq, city, org, cap, setup, addr, ind} ]"""
    out = {}
    with open(path, encoding='utf-8-sig', newline='') as f:
        head = None
        for line in csv.reader(f):
            if head is None:
                if '統一編號' in line: head = {k: i for i, k in enumerate(line)}
                continue
            if len(line) < len(head) - 4: continue
            raw = line[head['營業人名稱']]
            n = norm(raw)
            for k in {n, strip_branch(n)}:
                if k not in wanted: continue
                addr = unicodedata.normalize('NFKC', line[head['營業地址']].strip())
                out.setdefault(k, []).append({'tax': line[head['統一編號']].strip(), 'name': raw.strip(), 'hq': line[head['總機構統一編號']].strip(),
                    'city': city_of(addr), 'org': line[head['組織別名稱']].strip(), 'cap': kilo(line[head['資本額']]), 'setup': line[head['設立日期']].strip(),
                    'addr': addr, 'ind': line[head['名稱']].strip() if '名稱' in head else ''})
    return out


def read_phones(root):
    """repo leads/ 的公開名單：統編 → 第一支電話（貿易署電話表、標案、健保、工廠、產業、電子發票、上市櫃）"""
    out = {}
    srcs = [('leads/trade/phones.csv', '統編', '電話'), ('leads/trade/trade.csv', '統編', '電話'), ('leads/pcc/pcc.csv', '統編', '電話'),
            ('leads/nhi/nhi.csv', '統編', '電話'), ('leads/factory/factory.csv', '統編', '電話'), ('leads/industry/industry.csv', '統編', '電話'),
            ('leads/einv/einv.csv', '統編', '電話'), ('leads/listed/companies.csv', '統一編號', '總機電話')]
    for rel, kt, kp in srcs:
        p = os.path.join(root, rel)
        if not os.path.exists(p): continue
        with open(p, encoding='utf-8-sig', newline='') as f:
            for r in csv.DictReader(f):
                t = re.sub(r'\D', '', r.get(kt) or '')
                tel = (r.get(kp) or '').strip()
                if len(t) == 8 and tel and t not in out: out[t] = tel
    return out


def ensure_fia(path=None):
    if path: return path
    os.makedirs(FIA_DIR, exist_ok=True)
    csvp = os.path.join(FIA_DIR, 'BGMOPEN1.csv')
    if os.path.exists(csvp) and time.time() - os.path.getmtime(csvp) < 6 * 86400: return csvp
    zp = os.path.join(FIA_DIR, 'BGMOPEN1.zip')
    req = urllib.request.Request(FIA_URL, headers={'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/128.0 Safari/537.36'})
    with urllib.request.urlopen(req, timeout=600) as r, open(zp, 'wb') as f: shutil.copyfileobj(r, f)
    with zipfile.ZipFile(zp) as z:
        name = next(n for n in z.namelist() if n.lower().endswith('.csv'))
        with z.open(name) as src, open(csvp, 'wb') as dst: shutil.copyfileobj(src, dst)
    os.remove(zp)
    os.utime(csvp, None)
    return csvp


def save_setting(path, data, key, value):
    settings = data.setdefault('settings', {})
    now = int(time.time() * 1000)
    old = settings.get(key) or {}
    at = max(now, int(old.get('at') or 0) + 1)
    value = dict(value, at=at)
    settings[key] = {'v': json.dumps(value, ensure_ascii=False, separators=(',', ':')), 'at': at}
    os.makedirs(WORK, exist_ok=True)
    backup = os.path.join(WORK, f'backup-{datetime.datetime.now():%Y%m%d-%H%M%S}.json')
    shutil.copy2(path, backup)
    body = json.dumps(data, ensure_ascii=False, separators=(',', ':'))
    tmp = path + '.hire104.tmp'
    try:
        with open(tmp, 'w', encoding='utf-8') as f: f.write(body)
        os.replace(tmp, path)
    except OSError:   # 雲端硬碟的資料夾不給換名就直接寫
        if os.path.exists(tmp): os.remove(tmp)
        with open(path, 'w', encoding='utf-8') as f: f.write(body)
    return backup


# ---------- 子命令 ----------
def receiver_alive():
    try:
        pid = int(open(PIDFILE).read().strip())
        os.kill(pid, 0)
        return pid
    except Exception:
        return 0


def cmd_prepare(a):
    today = datetime.date.today()
    data = h104.load(h104.find_sync(a.sync))
    pool = h104.setting_json(data, POOL_KEY)
    if pool and pool.get('week') == week_of(today) and not a.force:
        print(f"這週（{pool['week']}）抓過了，候選池 {len(pool.get('list') or [])} 家；要重抓加 --force")
        return 0
    os.makedirs(WORK, exist_ok=True)
    old = receiver_alive()
    if old and not a.force:
        # 版本 567：接收器還活著＝有一輪正在抓（抓到一半還沒 write，池子看不出來）。12/19 排程任務跟使用者手動補跑撞在一起，
        # 兩輪同時打 104、而且第二個 prepare 把第一輪的暗號換掉，結果送不回來。所以正在抓就直接停，不重開；真的要重來加 --force。
        print(f'有一輪正在抓（接收器 pid {old} 還開著，{SNIPPET} 是它的）。別再開第二輪，等它跑完再 write；要硬重來加 --force')
        return 0
    if old:
        try: os.kill(old, 15)
        except OSError: pass
    if os.path.exists(RESULT): os.remove(RESULT)
    token = secrets.token_hex(16)
    js = JS.replace('__GAP__', str(GAP_MS)).replace('__URL__', json.dumps(f'http://127.0.0.1:{PORT}/')).replace('__TOKEN__', json.dumps(token))
    with open(SNIPPET, 'w', encoding='utf-8') as f: f.write(js)
    log = open(os.path.join(WORK, 'receiver.log'), 'a')
    p = subprocess.Popen([sys.executable, os.path.abspath(__file__), 'receive', '--token', token], stdout=log, stderr=log, start_new_session=True)
    with open(PIDFILE, 'w') as f: f.write(str(p.pid))
    print(f'接收器開好了（127.0.0.1:{PORT}，最多等 3 小時）。在 Chrome 的 104 頁面執行 {SNIPPET}')
    return 0


RECV_PAGE = """<!doctype html><meta charset="utf-8"><title>電推系統接收</title>
<body style="font:16px sans-serif;padding:24px">電推系統：等 104 網頁把結果送過來（這個分頁不要關）…
<script>
const TOKEN = __TOKEN__, FROM = __FROM__;
addEventListener('message', async (e) => {
  if (e.origin !== FROM || !e.data || e.data.token !== TOKEN || typeof e.data.body !== 'string') return;
  let ok = false, status = 0;
  try { const r = await fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Token': TOKEN }, body: e.data.body }); ok = r.ok; status = r.status; } catch (err) { status = -1; }
  document.body.textContent = ok ? '電推系統：收到了，這個分頁可以關掉。' : '電推系統：沒存成（' + status + '）';
  e.source.postMessage({ ok, status }, e.origin);
});
if (window.opener) window.opener.postMessage({ ready: true }, FROM);
</script>"""


def cmd_receive(a):
    token = a.token
    deadline = time.time() + a.hours * 3600
    self_origin = f'http://127.0.0.1:{PORT}'
    page = RECV_PAGE.replace('__TOKEN__', json.dumps(token)).replace('__FROM__', json.dumps(ORIGIN)).encode('utf-8')

    class H(http.server.BaseHTTPRequestHandler):
        def _cors(self):
            self.send_header('Access-Control-Allow-Origin', ORIGIN)
            self.send_header('Access-Control-Allow-Methods', 'POST, OPTIONS')
            self.send_header('Access-Control-Allow-Headers', 'Content-Type, X-Token')
            self.send_header('Access-Control-Allow-Private-Network', 'true')

        def do_OPTIONS(self):
            if self.headers.get('Origin') != ORIGIN: self.send_response(403); self.end_headers(); return
            self.send_response(204); self._cors(); self.end_headers()

        def do_GET(self):   # 本機接收分頁（104 網頁開它、postMessage 給它）
            if self.path.split('?')[0] != '/recv.html': self.send_response(404); self.end_headers(); return
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Content-Length', str(len(page)))
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            self.wfile.write(page)

        def do_POST(self):   # 本機接收分頁（同源）或 104 網頁直接送（Chrome 允許存取區域網路時）
            if self.headers.get('Origin') not in (ORIGIN, self_origin) or self.headers.get('X-Token') != token:
                self.send_response(403); self.end_headers(); return
            n = int(self.headers.get('Content-Length') or 0)
            if n <= 0 or n > 40 * 1024 * 1024: self.send_response(413); self.end_headers(); return
            body = self.rfile.read(n)
            try: json.loads(body)
            except Exception: self.send_response(400); self._cors(); self.end_headers(); return
            tmp = RESULT + '.tmp'
            with open(tmp, 'wb') as f: f.write(body)
            os.replace(tmp, RESULT)
            self.send_response(200); self._cors(); self.end_headers(); self.wfile.write(b'ok')
            self.server.done = True

        def log_message(self, *args): pass

    srv = http.server.HTTPServer(('127.0.0.1', PORT), H)
    srv.done = False
    srv.timeout = 5
    while not srv.done and time.time() < deadline:
        srv.handle_request()
    srv.server_close()
    try: os.remove(PIDFILE)
    except OSError: pass
    return 0


def cmd_write(a):
    path = a.result or RESULT
    if not os.path.exists(path):
        print('還沒收到 104 的結果（網頁那段沒跑完，或沒送回 Mac）；同步檔不動。'); return 1
    with open(path, encoding='utf-8') as f: res = json.load(f)
    crawl = res.get('list') or []
    fin = res.get('fin') or []
    ai = res.get('ai') or []
    trade = res.get('trade') or []
    if not crawl and not fin and not ai and not trade:
        print(f"一家都沒抓到{('（' + res.get('stopped') + '）') if res.get('stopped') else ''}；同步檔不動。"); return 1
    today = datetime.date.fromisoformat(os.environ['HIRE104_TODAY']) if os.environ.get('HIRE104_TODAY') else datetime.date.today()   # 測試用：假裝是哪一天
    wanted = set()
    for c in crawl:
        n = norm(c.get('name')); wanted.add(n); wanted.add(strip_branch(n))
    fia = read_fia(ensure_fia(a.fia), wanted)
    phones = read_phones(ROOT)
    spath = h104.find_sync(a.sync)
    data = h104.load(spath)
    existing = set()
    for r in data.get('records') or []:
        t = re.sub(r'\D', '', str(r.get('taxId') or ''))
        if t: existing.add(f'tax:{t}')
        nm = re.sub(r'\s', '', str(r.get('company') or ''))
        if nm: existing.add(f'name:{nm}')
    tombs = ((data.get('tombstones') or {}).get('companies') or {}) if isinstance(data.get('tombstones'), dict) else {}
    buried = {k for k, v in tombs.items() if not (isinstance(v, dict) and v.get('lifted'))}
    # 池子跨週累積（版本 411）：舊的照留，這次只加池子裡沒有的；表頭不同（以後改欄位）才整個重來
    old = h104.setting_json(data, POOL_KEY) or {}
    old_list = [x for x in (old.get('list') or []) if isinstance(x, dict) and x.get('key') and x.get('row')] if old.get('head') == ','.join(HEAD) else []
    for x in list(fin) + list(ai) + list(trade):
        n = norm(x.get('name')); wanted.add(n); wanted.add(strip_branch(n))
    fia = read_fia(ensure_fia(a.fia), wanted) if (fin or ai or trade) else fia
    dup_counts = {}
    lst, stats, nophone = build_pool(crawl, fia, phones, existing, buried, today, in_pool=frozenset(x['key'] for x in old_list), fin=fin, dup_counts=dup_counts, ai=ai, trade=trade)
    stats.update({'areas': res.get('areas'), 'pages': res.get('pages'), 'overflow': res.get('overflow'), 'stopped': res.get('stopped') or ''})
    stats['finOld'] = apply_fin(old_list, fin)
    stats['finCrawl'] = len(fin)
    stats['aiOld'] = apply_ai(old_list, ai)
    stats['aiCrawl'] = len(ai)
    stats['tradeOld'] = apply_trade(old_list, trade)
    stats['tradeCrawl'] = len(trade)
    stats['histOld'], stats['grow'] = apply_hist(old_list, dup_counts, week_of(today), f'{today.month}/{today.day}')
    # 沒電話的合格公司（版本 442；使用者：「找電話應該不用花太多點數吧」→ 點數每月送 US$100、不儲值、別浪費）：
    # 記進設定 hiring-pool-104-nophone，後台每天拿幾家（資本額符合且新北先）讓 Claude 上網找，找到的搬進池子、沒找到的記著不重查。
    oldnp = h104.setting_json(data, NOPHONE_KEY) or {}
    np_list = [x for x in (oldnp.get('list') or []) if isinstance(x, dict) and x.get('key')]
    tried = oldnp.get('tried') if isinstance(oldnp.get('tried'), dict) else {}
    pool_keys = {x['key'] for x in old_list} | {x['key'] for x in lst}
    np_keys = {x['key'] for x in np_list}
    np_list = [x for x in np_list if x['key'] not in pool_keys]   # 後來從別處有電話進了池子的，不用再找
    added_np = [x for x in nophone if x['key'] not in np_keys and x['key'] not in pool_keys and x['key'] not in tried]
    np_list += added_np
    stats['nophoneNew'] = len(added_np); stats['nophoneTotal'] = len(np_list); stats['nophoneTarget'] = sum(1 for x in np_list if x.get('target'))
    if added_np or len(np_list) != len(oldnp.get('list') or []):
        save_setting(spath, data, NOPHONE_KEY, {'list': np_list, 'tried': tried})
    if not lst and not stats['finOld'] and not stats['histOld'] and not stats['aiOld'] and not stats['tradeOld']:
        print(f"抓了 {stats['crawled']} 家，可以新進候選池的 0 家（池子裡已有 {stats['dup']} 家）；同步檔不動。"); return 1
    merged = old_list + lst
    stats['total'] = len(merged)
    backup = save_setting(spath, data, POOL_KEY, {'week': week_of(today), 'day': today.isoformat(), 'head': ','.join(HEAD), 'list': merged, 'stats': stats})
    stop = f"；中途停了：{stats['stopped']}" if stats['stopped'] else ''
    print(f"抓了 {stats['crawled']} 家（{stats['pages']} 頁，徵才中 {stats['hiring']}），對上統編 {stats['matched']}（同名不確定 {stats['ambiguous']}、查無 {stats['noTax']}）；"
          f"池子裡已有 {stats['dup']}、已在名單或刪過 {stats['already']}、資本額未滿 200 萬 {stats['lowCap']}、沒電話 {stats['noPhone']}；"
          f"新進候選池 {stats['pool']} 家（300～6,000 萬 {stats['target']}），池子共 {stats['total']} 家{stop}。"
          f"徵財務主管：職缺搜尋 {stats['finCrawl']} 家，新進池子的 {stats['fin']} 家、池子裡原有的補上 {stats['finOld']} 家。"
          f"池子裡原有的更新件數 {stats['histOld']} 家（其中徵才擴編 {stats['grow']} 家）。"
          f"徵 AI 人才：職缺搜尋 {stats['aiCrawl']} 家，新進池子的 {stats['ai']} 家、池子裡原有的補上 {stats['aiOld']} 家。"
          f"徵外貿（三角貿易、押匯、信用狀）：職缺搜尋 {stats['tradeCrawl']} 家，新進池子的 {stats['trade']} 家、池子裡原有的補上 {stats['tradeOld']} 家。"
          f"沒電話待找 {stats['nophoneTotal']} 家（資本額符合 {stats['nophoneTarget']}；這次新增 {stats['nophoneNew']}）。已寫回同步檔（備份在 {backup}）")
    return 0


def cmd_status(a):
    data = h104.load(h104.find_sync(a.sync))
    pool = h104.setting_json(data, POOL_KEY)
    if not pool:
        print('候選池：還沒有'); return 0
    s = pool.get('stats') or {}
    import collections
    wk = collections.Counter(x.get('week') or '（11/05 首批）' for x in (pool.get('list') or []))
    lst = pool.get('list') or []
    print(f"候選池：{len(lst)} 家（最近 {pool.get('week')}，{pool.get('day')} 寫的，那次抓了 {s.get('crawled')} 家、新進 {s.get('pool')} 家）；各週：{dict(sorted(wk.items()))}；"
          f"徵財務主管 {sum(1 for x in lst if x.get('fin'))} 家、徵 AI 人才 {sum(1 for x in lst if x.get('ai'))} 家、徵外貿 {sum(1 for x in lst if x.get('trade'))} 家、後台找到電話的 {sum(1 for x in lst if x.get('hunted'))} 家")
    np = h104.setting_json(data, NOPHONE_KEY) or {}
    print(f"沒電話待找：{len(np.get('list') or [])} 家（資本額符合 {sum(1 for x in (np.get('list') or []) if x.get('target'))}）；查過沒找到 {len(np.get('tried') or {})} 家")
    return 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--sync')
    sub = ap.add_subparsers(dest='cmd', required=True)
    p = sub.add_parser('prepare'); p.add_argument('--force', action='store_true')
    p = sub.add_parser('receive'); p.add_argument('--token', required=True); p.add_argument('--hours', type=float, default=3)
    p = sub.add_parser('write'); p.add_argument('--result'); p.add_argument('--fia')
    sub.add_parser('status')
    a = ap.parse_args()
    return {'prepare': cmd_prepare, 'receive': cmd_receive, 'write': cmd_write, 'status': cmd_status}[a.cmd](a)


if __name__ == '__main__':
    sys.exit(main())
