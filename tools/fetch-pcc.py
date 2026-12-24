#!/usr/bin/env python3
"""政府標案得標：g0v 標案 API（pcc-api.openfun.app，政府電子採購網的鏡像）→ 決標公告裡的得標廠商 → leads/pcc/。

使用者（2026/10/24）：「新增一個案源來源『政府標案得標廠商』…每天跑前一天的日期…只取決標公告（更正決標公告也取、跟原公告去重）…
只取是否得標為「是」的廠商…每次請求間隔 1 秒；失敗重試 2 次…篩選做成設定檔參數」。
這支用 Python（標準函式庫，不用裝東西）而不是 Node：API 從 GitHub Actions 連會被 Cloudflare 的機器人驗證擋（403），
只能在使用者自己的電腦跑；電腦上有 Python 沒有 Node。成立日期、資本額另外由 GitHub Actions 的 fill-founded.mjs --source pcc 補。

鍵名（2026/10/24 在使用者電腦用 pcc_test/probe_keys.py 看到的）：
  /api/listbydate?date=YYYYMMDD → records[]：date, filename, brief{type,title,…}, job_number, unit_id, unit_name, …
  /api/tender?unit_id=&job_number= → records[]（同一案的所有公告），用 filename 對到同一筆；detail 的鍵是「區塊:子項:欄位」：
    機關資料:機關名稱 / 已公告資料:標案名稱 / 已公告資料:標案案號 / 決標資料:決標日期 / 決標資料:總決標金額
    投標廠商:投標廠商N:廠商代碼、廠商名稱、是否得標（是／否／None）、組織型態（公司登記／商業登記／其他／None）、廠商地址、廠商電話、決標金額、是否為中小企業、僱用員工總人數
輸出：leads/pcc/pcc.csv（一家一列，跨期同統編不重複；同一家得好幾標留最近那一標，件數另外記）、cases.csv（去重用）、index.json；
      另外寫 pcc_test/result-YYYYMMDD.csv（當天得標廠商一家一列，給使用者看）。只印筆數與統計，不印公司名。
用法：python3 tools/fetch-pcc.py [--date YYYYMMDD] [--days N|auto] [--out leads/pcc]
  沒給 --date（每天排程）而 --days 是 auto（版本 439）：從 index.json 裡最後一次成功抓到的日期隔天，一路補到昨天，最多 catchup_days 天；
  至少抓昨天一次（更正決標公告會再出現，cases.csv 去重）。週末 Mac 沒開、公司電腦週一只抓昨天，週五、週六的公告以前會漏（11/13、11/14 就漏了）。
結束代碼（版本 398）：0＝每天都抓到；4＝有幾天 API 連不上、其他天照寫；3＝每天都連不上、什麼都沒寫。外層的 pcc-daily.sh／.ps1 靠這個決定推不推、記不記「今天抓過」。
"""
import csv, io, json, os, re, sys, time, datetime, urllib.parse, urllib.request, urllib.error

# 公司電腦（Windows）的網路會攔截 HTTPS、把憑證換成公司自己的 CA；Windows 與瀏覽器信任它，Python 內建的 OpenSSL 不信（2026/10/27 實測）。
# 有裝 truststore 就改用 Windows 的憑證庫，跟瀏覽器同一套信任，不是關閉驗證；沒裝（Mac、Actions）照舊。安裝步驟在 README「版本 389」。
try:
    import truststore
    truststore.inject_into_ssl()
except ImportError:
    pass

# ---------- 設定（使用者要改的都在這） ----------
CONFIG = {
    "cities": ["新北市", "臺北市", "台北市", "桃園市", "桃園縣"],   # 廠商地址開頭要是這些（臺／台都認；桃園版本 508 加，使用者只要北北桃）
    "backfill_cities": ["桃園市", "桃園縣"],           # 版本 508 以前抓過的日子只有雙北，桃園要回頭補（--backfill-ty）
    "org_keep": ["公司登記", "商業登記"],              # 組織型態只留這些（醫院、學校、財團法人、其他都不要）
    "award_types": r"^(更正)?決標公告$",              # brief.type 要符合的（「無法決標公告」不算）
    "request_gap_sec": 1.0,                            # 每次請求間隔
    "retries": 2,                                      # 失敗重試次數
    "keep_days": 180,                                  # pcc.csv 留最近幾天決標的公司
    "catchup_days": 7,                                 # --days auto 時最多往回補幾個上班日（一天約 10～15 分鐘；版本 458 起週末、假日不算）
    "base": "https://pcc-api.openfun.app",
}
HEAD = ["統編", "名稱", "組織型態", "地址", "電話", "最近決標日", "標案名稱", "招標機關", "決標金額", "得標件數", "首次決標日", "案號", "成立日期", "資本額", "近三件"]
RECENT_KEEP = 3   # 近三件（版本 425）：每家留最近三標 [[日期, 標案名稱, 招標機關, 決標金額], …]，JSON 字串放在一格
RESULT_HEAD = ["決標日期", "標案名稱", "招標機關", "案號", "得標廠商", "統編", "組織型態", "地址", "電話", "決標金額", "總決標金額", "是否中小企業", "員工人數", "留下", "刷掉原因"]
# 版本 457 曾鎖只走 IPv4（11/29 晚上這台 Mac 走 IPv6 一律 403、IPv4 通）；版本 462 拿掉：對方是按 IP 限流，哪條線連太久就擋那條，
# 鎖死一條反而被擋了就整個不能跑。回到系統預設，由作業系統挑線（Actions、公司電腦只有 IPv4，不受影響）。
UA = {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36", "Accept": "application/json"}
# 版本 464：歐噴資料庫（data.openfun.tw）的 API 金鑰。11/30 匿名抓到一半被 429，API 回「若需穩定 API 存取，請前往歐噴資料庫申請帳號」；
# 帶 Bearer Token 可解除流量限制（skill.md 寫的）。金鑰不進 repo：環境變數 OPENFUN_TOKEN 優先，否則讀使用者電腦上
# ~/Library/Application Support/chailease-work/openfun-token.txt（跟「今天抓過」的戳記同一個資料夾，launchd 叫起來也讀得到）；都沒有就照舊匿名。
TOKEN_FILE = os.path.join(os.environ.get("CHAILEASE_STAMP_DIR") or os.path.expanduser("~/Library/Application Support/chailease-work"), "openfun-token.txt")
def load_token(env=None, path=None):
    """金鑰：環境變數 OPENFUN_TOKEN → 檔案 → 空字串（匿名）。只回字串，呼叫端不要印出來。"""
    t = ((os.environ if env is None else env).get("OPENFUN_TOKEN") or "").strip()
    if t: return t
    try:
        with open(path or TOKEN_FILE, encoding="utf-8") as f: return f.read().strip()
    except OSError:
        return ""
def headers(token=None):
    h = dict(UA)
    t = TOKEN if token is None else token
    if t: h["Authorization"] = f"Bearer {t}"
    return h
TOKEN = load_token()

# ---------- 純函式（測試在 pcc_test/test_fetch_pcc.py） ----------
def parse_amount(s):
    """「新臺幣1,234,567元」「1234567」→ 1234567；沒有數字回 0"""
    d = re.sub(r"[^\d]", "", str(s or ""))
    return int(d) if d else 0

def parse_date(s):
    """114/10/23、2026/10/23、2026-10-23、20261023、1141023 → 2026-10-23；壞的回空字串"""
    t = str(s or "").strip()
    m = re.match(r"^(\d{2,4})[/\-.](\d{1,2})[/\-.](\d{1,2})", t)
    if m:
        y, mo, d = int(m.group(1)), int(m.group(2)), int(m.group(3))
    else:
        n = re.sub(r"\D", "", t)
        if len(n) == 8: y, mo, d = int(n[:4]), int(n[4:6]), int(n[6:])
        elif len(n) == 7: y, mo, d = int(n[:3]), int(n[3:5]), int(n[5:])
        else: return ""
    if y < 1911: y += 1911
    if not (1 <= mo <= 12 and 1 <= d <= 31): return ""
    return f"{y:04d}-{mo:02d}-{d:02d}"

def in_city(address, cities):
    """API 回的地址前面帶郵遞區號（「114 臺北市內湖區…」「23553新北市…」），先去掉再比縣市（2026/10/23 實跑 614 家全被刷掉才發現）"""
    a = re.sub(r"^[\s\d\-－]+", "", str(address or "").strip())
    return any(a.startswith(c) for c in cities)

def vendors_of(detail):
    """detail → 投標廠商 N 的清單（原樣，不篩）"""
    out = {}
    for k, v in (detail or {}).items():
        m = re.match(r"^投標廠商:投標廠商(\d+):(.+)$", k)
        if not m: continue
        n = int(m.group(1)); out.setdefault(n, {})[m.group(2)] = v
    return [out[n] for n in sorted(out)]

def tax_of(v):
    t = re.sub(r"\D", "", str(v.get("廠商代碼") or ""))
    return t if len(t) == 8 else ""

def judge(v, cfg=CONFIG):
    """一家投標廠商 → (留不留, 刷掉原因)。順序：得標 → 統編 → 地址縣市 → 組織型態"""
    if str(v.get("是否得標") or "").strip() != "是": return False, "沒得標"
    if not tax_of(v): return False, "沒統編"
    if not in_city(v.get("廠商地址"), cfg["cities"]): return False, "不在縣市內"
    if str(v.get("組織型態") or "").strip() not in cfg["org_keep"]: return False, f"組織型態 {str(v.get('組織型態') or 'None').strip()}"
    return True, ""

def award_of(rec):
    """tender 的一筆（決標公告）→ 標案層的欄位"""
    d = rec.get("detail") or {}
    return {
        "date": parse_date(d.get("決標資料:決標日期")) or parse_date(rec.get("date")),
        "tender": str(d.get("已公告資料:標案名稱") or (rec.get("brief") or {}).get("title") or "").strip(),
        "agency": str(d.get("機關資料:機關名稱") or rec.get("unit_name") or "").strip(),
        "case_no": str(d.get("已公告資料:標案案號") or rec.get("job_number") or "").strip(),
        "total": parse_amount(d.get("決標資料:總決標金額")),
        "key": f"{rec.get('unit_id', '')}|{rec.get('job_number', '')}",
    }

def csv_text(rows):
    buf = io.StringIO(); w = csv.writer(buf, lineterminator="\n")
    for r in rows: w.writerow(r)
    return "﻿" + buf.getvalue()

def read_csv(path):
    try:
        with open(path, encoding="utf-8-sig", newline="") as f:
            rows = list(csv.reader(f))
    except FileNotFoundError:
        return [], []
    return (rows[0], rows[1:]) if rows else ([], [])

def recent_of(o):
    """一列的「近三件」→ list；舊檔沒有這欄就用那一列的最近一標當第一件"""
    try:
        lst = json.loads(o.get("近三件") or "")
        if isinstance(lst, list) and lst: return [x for x in lst if isinstance(x, list) and len(x) >= 4]
    except (ValueError, TypeError):
        pass
    return [[o.get("最近決標日") or "", o.get("標案名稱") or "", o.get("招標機關") or "", o.get("決標金額") or ""]] if o.get("最近決標日") else []

def push_recent(o, a, amount):
    lst = recent_of(o)
    lst.append([a["date"] or "", a["tender"], a["agency"], str(amount or "")])
    lst.sort(key=lambda x: x[0], reverse=True)
    o["近三件"] = json.dumps(lst[:RECENT_KEEP], ensure_ascii=False)

def merge_rows(prev_head, prev_rows, prev_cases, wins, today, cfg=CONFIG):
    """既有 pcc.csv ＋ 這次的得標廠商 → 新的列（統編 → dict）、案件集合。wins：[{tax, name, org, address, tel, amount, award}]"""
    by = {}
    idx = {h: i for i, h in enumerate(prev_head)}
    for r in prev_rows:
        o = {h: (r[idx[h]] if idx.get(h) is not None and idx[h] < len(r) else "") for h in HEAD}
        if o["統編"]: by[o["統編"]] = o
    cases = set(prev_cases)
    added = updated = dup = 0
    for w in wins:
        a = w["award"]; ck = f"{w['tax']}|{a['key']}"
        if ck in cases: dup += 1; continue   # 更正決標公告或補抓到同一案：不重複算件數
        cases.add(ck)
        o = by.get(w["tax"])
        if not o:
            by[w["tax"]] = {"統編": w["tax"], "名稱": w["name"], "組織型態": w["org"], "地址": w["address"], "電話": w["tel"], "最近決標日": a["date"], "標案名稱": a["tender"], "招標機關": a["agency"], "決標金額": str(w["amount"] or ""), "得標件數": "1", "首次決標日": a["date"], "案號": a["case_no"], "成立日期": "", "資本額": "", "近三件": ""}
            push_recent(by[w["tax"]], a, w["amount"])
            added += 1
        else:
            o["得標件數"] = str(int(o.get("得標件數") or 1) + 1)
            push_recent(o, a, w["amount"])   # 要在下面 update 之前：舊列沒有近三件的，先拿它原本那一標當第一件
            if a["date"] >= (o.get("最近決標日") or ""):
                o.update({"名稱": w["name"] or o["名稱"], "地址": w["address"] or o["地址"], "電話": w["tel"] or o["電話"], "最近決標日": a["date"], "標案名稱": a["tender"], "招標機關": a["agency"], "決標金額": str(w["amount"] or ""), "案號": a["case_no"]})
            if a["date"] and (not o.get("首次決標日") or a["date"] < o["首次決標日"]): o["首次決標日"] = a["date"]
            updated += 1
    floor = (datetime.date.fromisoformat(today) - datetime.timedelta(days=cfg["keep_days"])).isoformat()
    dropped = [t for t, o in by.items() if (o.get("最近決標日") or "") < floor]
    for t in dropped: del by[t]
    return by, cases, {"added": added, "updated": updated, "dup": dup, "dropped": len(dropped)}

EXIT_OK, EXIT_ALL_DOWN, EXIT_PARTIAL = 0, 3, 4

def outcome(day_stats):
    """這次抓的幾天 → (結束代碼, 沒抓到的日期)。
    以前外層腳本看到輸出有「API 連不上」就把 leads/pcc 整批還原，補好幾天時只要一天掛、成功的天也一起丟（2026/10/28 補 10/26～27，10/26 回 500，10/27 的 60 家跟著沒了）。
    改成：全掛＝3（什麼都不寫，之後再試）；有掛有成功＝4（成功的照寫、照推，掛的那幾天列出來之後補）；全成功＝0。"""
    down = [st["date"] for st in day_stats if st.get("api_down")]
    if not down: return EXIT_OK, []
    return (EXIT_ALL_DOWN if len(down) == len(day_stats) else EXIT_PARTIAL), down

# ---------- 網路 ----------
def get_json(url, cfg=CONFIG, log=print):
    last = None
    for i in range(cfg["retries"] + 1):
        try:
            req = urllib.request.Request(url, headers=headers())
            with urllib.request.urlopen(req, timeout=60) as r:
                ct = r.headers.get("content-type", "")
                body = r.read()
            if "json" not in ct: raise RuntimeError(f"不是 JSON（{ct.split(';')[0]}）")
            return json.loads(body.decode("utf-8", "ignore"))
        except Exception as e:
            last = e
            if isinstance(e, urllib.error.HTTPError) and e.code == 401 and TOKEN:
                log("  金鑰被拒（401）：到 https://data.openfun.tw/user 重新取一把，存回 openfun-token.txt")
            if i < cfg["retries"]: time.sleep(cfg["request_gap_sec"] * (i + 2))
    log(f"  請求失敗，跳過：{url.replace(cfg['base'], '')[:80]}（{last}）")
    return None

def taipei_yesterday():
    return (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=8) - datetime.timedelta(days=1)).strftime("%Y%m%d")

def taiwan_offdays(base=None):
    """哪幾天不上班（版本 458）：讀網站的 assets/js/holidays.js（off＝平日放假、work＝週末補班）、leads/holidays-gov.json（版本 634，政府辦公日曆表）跟 leads/holidays-extra.json（颱風假）。
    讀不到就只避週末。回 (off, work)，都是 {'YYYYMMDD'}。"""
    base = base or os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
    off, work = set(), set()
    try:
        js = open(os.path.join(base, "assets", "js", "holidays.js"), encoding="utf-8").read()
        for kind, body in re.findall(r"(off|work):\s*\{([^}]*)\}", js):
            for d in re.findall(r"'(\d{4})-(\d{2})-(\d{2})'", body):
                (off if kind == "off" else work).add("".join(d))
    except Exception:
        pass
    try:
        # 版本 634：後台每月抓的政府辦公日曆表，有的年份以它為準（整年換掉內建表的那一年）
        gov = json.load(open(os.path.join(base, "leads", "holidays-gov.json"), encoding="utf-8")).get("years", {})
        for y, v in gov.items():
            if len(v.get("off", {})) < 5:
                continue
            off = {k for k in off if not k.startswith(y)}
            work = {k for k in work if not k.startswith(y)}
            off |= {k.replace("-", "") for k in v.get("off", {})}
            work |= {k.replace("-", "") for k in v.get("work", [])}
    except Exception:
        pass
    try:
        for d in json.load(open(os.path.join(base, "leads", "holidays-extra.json"), encoding="utf-8")):
            off.add(str(d).replace("-", ""))
    except Exception:
        pass
    return off, work

def is_workday(d, offwork=None):
    """決標公告只有上班日才有（週末、國定假日、颱風假沒有），補抓時這些天跳過、也不算在天數裡（版本 458，使用者：「只要是假日就不用算在 7 天裡面」）。"""
    off, work = offwork if offwork is not None else taiwan_offdays()
    k = d.strftime("%Y%m%d")
    if k in work: return True
    return d.weekday() < 5 and k not in off

def catchup_dates(index, yesterday, max_days=7, offwork=None):
    """沒給日期時要抓哪幾天（版本 439）：index.json 的 dates 裡最後一次成功抓到的日期（api_down 的不算）隔天起，補到昨天；
    最多 max_days 個上班日（版本 458：週末、假日不算也不抓）；都補過了就再抓昨天一次（更正公告），昨天是假日就什麼都不抓。回 [YYYYMMDD, …] 由舊到新。"""
    ow = offwork if offwork is not None else taiwan_offdays()
    y = datetime.datetime.strptime(yesterday, "%Y%m%d").date()
    ok = [k for k, v in ((index or {}).get("dates") or {}).items() if isinstance(v, dict) and not v.get("api_down") and re.fullmatch(r"\d{8}", str(k))]
    floor = datetime.datetime.strptime(max(ok), "%Y%m%d").date() + datetime.timedelta(days=1) if ok else None
    days, d = [], y
    while len(days) < max_days and (floor is None or d >= floor) and (y - d).days < 60:
        if is_workday(d, ow): days.append(d)
        if floor is None and days: break   # 第一次：只抓最近一個上班日
        d -= datetime.timedelta(days=1)
    if not days and ok and is_workday(y, ow): days = [y]
    return [x.strftime("%Y%m%d") for x in reversed(days)]

def back_dates(date, days, offwork=None):
    """--date D --days N：D 本身一定抓，再往回數 N-1 個上班日（版本 458）。"""
    ow = offwork if offwork is not None else taiwan_offdays()
    d0 = datetime.datetime.strptime(date, "%Y%m%d").date()
    out, d = [d0], d0 - datetime.timedelta(days=1)
    while len(out) < days and (d0 - d).days < 60:
        if is_workday(d, ow): out.append(d)
        d -= datetime.timedelta(days=1)
    return [x.strftime("%Y%m%d") for x in out]

def fetch_day(date, cfg=CONFIG, log=print, deadline=None):
    """一天：決標公告 → 每案的明細 → 得標廠商（每家一列，含留不留）。回 (rows, stats)
    deadline（版本 510，桃園回頭補用）：time.time() 超過就停、stats["timeout"]＝True，呼叫端整天不算、下次重抓。"""
    base = cfg["base"]
    lst = get_json(f"{base}/api/listbydate?date={date}", cfg, log)
    stats = {"date": date, "notices": 0, "awards": 0, "detail_ok": 0, "detail_fail": 0, "vendors": 0, "won": 0, "kept": 0, "reasons": {}, "api_down": lst is None}
    if lst is None: return [], stats
    recs = lst.get("records") or []
    stats["notices"] = len(recs)
    awards = {}
    for r in recs:
        if re.match(cfg["award_types"], str((r.get("brief") or {}).get("type") or "")):
            awards[f"{r.get('unit_id')}|{r.get('job_number')}"] = r   # 同案的更正公告蓋掉原公告（後面的 filename 比較新）
    stats["awards"] = len(awards)
    rows = []
    log(f"{date}：公告 {len(recs)} 筆，決標公告 {len(awards)} 案，開始逐案抓明細（每案等 {cfg['request_gap_sec']:g} 秒，約 {int(len(awards) * (cfg['request_gap_sec'] + 0.5) / 60) + 1} 分鐘）…")
    for i, (key, a) in enumerate(awards.items(), 1):
        if i % 20 == 0: log(f"  …{i}/{len(awards)} 案")
        if deadline and time.time() > deadline:
            stats["timeout"] = True; log(f"  時間到，{date} 只抓到 {i - 1}/{len(awards)} 案，這天下次重抓"); break
        time.sleep(cfg["request_gap_sec"])
        t = get_json(f"{base}/api/tender?unit_id={urllib.parse.quote(str(a.get('unit_id', '')))}&job_number={urllib.parse.quote(str(a.get('job_number', '')))}", cfg, log)
        if t is None: stats["detail_fail"] += 1; continue
        trs = t.get("records") or []
        hit = next((x for x in trs if x.get("filename") == a.get("filename")), None)
        if hit is None:
            cand = [x for x in trs if re.match(cfg["award_types"], str((x.get("brief") or {}).get("type") or ""))]
            hit = cand[-1] if cand else None
        if hit is None: stats["detail_fail"] += 1; continue
        stats["detail_ok"] += 1
        aw = award_of(hit)
        for v in vendors_of(hit.get("detail")):
            stats["vendors"] += 1
            keep, why = judge(v, cfg)
            if str(v.get("是否得標") or "").strip() == "是": stats["won"] += 1
            if keep: stats["kept"] += 1
            elif why != "沒得標": stats["reasons"][why] = stats["reasons"].get(why, 0) + 1
            rows.append({"tax": tax_of(v), "name": str(v.get("廠商名稱") or "").strip(), "org": str(v.get("組織型態") or "").strip(), "address": str(v.get("廠商地址") or "").strip(),
                         "tel": str(v.get("廠商電話") or "").strip(), "amount": parse_amount(v.get("決標金額")), "sme": str(v.get("是否為中小企業") or ""), "staff": str(v.get("僱用員工總人數") or ""),
                         "won": str(v.get("是否得標") or "").strip() == "是", "keep": keep, "why": why, "award": aw})
    return rows, stats

def write_out(out, by, cases):
    rows_out = sorted(by.values(), key=lambda o: (o["最近決標日"], o["名稱"]), reverse=True)
    with open(os.path.join(out, "pcc.csv"), "w", encoding="utf-8", newline="") as f: f.write(csv_text([HEAD] + [[o.get(h, "") for h in HEAD] for o in rows_out]))
    with open(os.path.join(out, "cases.csv"), "w", encoding="utf-8", newline="") as f: f.write(csv_text([["統編|案件"]] + [[c] for c in sorted(cases)]))
    return rows_out

def backfill_todo(index, keep_days, today):
    """桃園回頭補（版本 508）：還沒補過桃園的日子。第一次＝index.json 裡抓成功過、還在保留天數內的每一天；之後照 tyBackfill 記的剩下幾天。由新到舊。"""
    if isinstance(index.get("tyBackfill"), list):
        todo = index["tyBackfill"]
    else:
        floor = (datetime.date.fromisoformat(today) - datetime.timedelta(days=keep_days)).strftime("%Y%m%d")
        todo = [k for k, v in (index.get("dates") or {}).items() if isinstance(v, dict) and not v.get("api_down") and re.fullmatch(r"\d{8}", str(k)) and k >= floor and (v.get("awards") or 0) > 0]
    return sorted(set(todo), reverse=True)

def backfill_ty(out, minutes):
    """--backfill-ty：把以前只抓雙北的日子再抓一次、只留桃園的得標廠商，併進 pcc.csv（cases.csv 去重，雙北的不會重複算）。
    有時間預算，沒補完的記在 index.json 的 tyBackfill，明天接著補；API 連不上就停。"""
    today = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=8)).strftime("%Y-%m-%d")
    try:
        index = json.load(open(os.path.join(out, "index.json"), encoding="utf-8"))
    except Exception:
        print("沒有 index.json，不補"); return 0
    todo = backfill_todo(index, CONFIG["keep_days"], today)
    if not todo:
        if index.get("tyBackfill") != []:
            index["tyBackfill"] = []
            with open(os.path.join(out, "index.json"), "w", encoding="utf-8") as f: f.write(json.dumps(index, ensure_ascii=False, indent=1) + "\n")
        print("桃園都補完了"); return 0
    # 版本 510：有金鑰不受匿名流量限制，間隔縮成 0.5 秒（12/07 第一輪 1 秒間隔一天份要 25 分鐘以上，35 天要補一個多月）
    cfg = dict(CONFIG, cities=CONFIG["backfill_cities"], request_gap_sec=0.5 if TOKEN else CONFIG["request_gap_sec"])
    deadline = time.time() + minutes * 60
    print(f"桃園回頭補：還有 {len(todo)} 天（{todo[-1]}～{todo[0]}），這次最多 {minutes:g} 分鐘")
    done = 0; kept = 0
    for d in list(todo):
        if time.time() > deadline: break
        rows, st = fetch_day(d, cfg, print, deadline)
        if st["api_down"]: print(f"{d}：API 連不上，明天再補"); break
        if st.get("timeout"): break
        wins = [r for r in rows if r["keep"]]
        prev_head, prev_rows = read_csv(os.path.join(out, "pcc.csv"))
        _, case_rows = read_csv(os.path.join(out, "cases.csv"))
        by, cases, m = merge_rows(prev_head, prev_rows, [r[0] for r in case_rows if r], wins, today)
        rows_out = write_out(out, by, cases)
        todo.remove(d); done += 1; kept += m["added"] + m["updated"]
        index.update({"tyBackfill": todo, "total": len(rows_out), "withPhone": sum(1 for o in rows_out if o.get("電話")), "files": [{"path": "pcc.csv", "rows": len(rows_out)}]})
        with open(os.path.join(out, "index.json"), "w", encoding="utf-8") as f: f.write(json.dumps(index, ensure_ascii=False, indent=1) + "\n")
        print(f"{d}：桃園得標 {len(wins)} 家（新增 {m['added']}、既有再得標 {m['updated']}、重複略過 {m['dup']}）")
    print(f"→ 桃園這次補了 {done} 天、{kept} 筆；還剩 {len(todo)} 天")
    return 0

def main():
    args = sys.argv[1:]
    if "--backfill-ty" in args:
        i = args.index("--minutes") if "--minutes" in args else -1
        sys.exit(backfill_ty(args[args.index("--out") + 1] if "--out" in args else "leads/pcc", float(args[i + 1]) if i >= 0 else 40))
    opt = lambda n, d: (args[args.index(f"--{n}") + 1] if f"--{n}" in args and args.index(f"--{n}") + 1 < len(args) and not args[args.index(f"--{n}") + 1].startswith("--") else d)
    date_arg = (opt("date", "") or "").strip()
    days_arg = (opt("days", "auto") or "auto").strip().lower()
    out = opt("out", "leads/pcc")
    os.makedirs(out, exist_ok=True); os.makedirs("pcc_test", exist_ok=True)
    today = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=8)).strftime("%Y-%m-%d")
    prev_head, prev_rows = read_csv(os.path.join(out, "pcc.csv"))
    _, case_rows = read_csv(os.path.join(out, "cases.csv"))
    prev_cases = [r[0] for r in case_rows if r]
    try:
        index = json.load(open(os.path.join(out, "index.json"), encoding="utf-8"))
    except Exception:
        index = {}
    if "tyBackfill" not in index and index.get("dates"):
        index["tyBackfill"] = backfill_todo(index, CONFIG["keep_days"], today)   # 版本 508：以前只抓雙北的日子，記下來讓 --backfill-ty 回頭補桃園（這次起抓的已含桃園）
    if not date_arg and days_arg == "auto":
        dates = catchup_dates(index, taipei_yesterday(), CONFIG["catchup_days"])
        if len(dates) > 1: print(f"上次抓到 {min(dates)} 的前一天，這次補 {len(dates)} 天：{dates[0]}～{dates[-1]}")
    else:
        date = date_arg or taipei_yesterday()
        days = 1 if days_arg == "auto" else int(days_arg or 1)
        dates = back_dates(date, days)
    if not dates:
        print("昨天是假日、之前的也都抓過了，這次不用抓"); sys.exit(0)
    print("帶歐噴資料庫金鑰抓（不受匿名流量限制）" if TOKEN else "沒有金鑰，匿名抓（有流量限制；金鑰放 " + TOKEN_FILE + "）")
    date = max(dates)   # index 的 lastFetched、給使用者看的 result-日期.csv 用最新那天
    all_wins = []; day_stats = []
    for d in dates:
        rows, st = fetch_day(d, CONFIG, print)
        day_stats.append(st)
        won = [r for r in rows if r["won"]]
        print(f"{d}：公告 {st['notices']} 筆，決標公告 {st['awards']} 案（明細取到 {st['detail_ok']}、失敗 {st['detail_fail']}），投標廠商 {st['vendors']} 家，得標 {st['won']} 家，篩完留 {st['kept']} 家"
              + (f"；刷掉：{'、'.join(f'{k} {v}' for k, v in st['reasons'].items())}" if st["reasons"] else "") + ("；API 連不上，今天沒資料" if st["api_down"] else ""))
        # 給使用者看的：當天得標廠商一家一列（含沒留的與原因）
        res = [RESULT_HEAD] + [[r["award"]["date"], r["award"]["tender"], r["award"]["agency"], r["award"]["case_no"], r["name"], r["tax"], r["org"], r["address"], r["tel"], r["amount"] or "", r["award"]["total"] or "", r["sme"], r["staff"], "是" if r["keep"] else "", r["why"]] for r in won]
        with open(os.path.join("pcc_test", f"result-{d}.csv"), "w", encoding="utf-8", newline="") as f: f.write(csv_text(res))
        all_wins += [r for r in rows if r["keep"]]
    code, down = outcome(day_stats)
    if code == EXIT_ALL_DOWN:
        print(f"→ 這次 {len(down)} 天標案 API 都連不上，什麼都沒寫；之後再試")
        sys.exit(code)
    by, cases, m = merge_rows(prev_head, prev_rows, prev_cases, all_wins, today)
    rows_out = write_out(out, by, cases)
    dates = index.get("dates") or {}
    for st in day_stats:
        dates[st["date"]] = {k: st[k] for k in ("notices", "awards", "vendors", "won", "kept", "api_down")}
    for k in sorted(dates)[:-400]: del dates[k]
    index.update({"generatedAt": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z"), "source": f"{CONFIG['base']}（政府電子採購網決標公告）", "cities": ["新北市", "臺北市", "桃園市"], "orgKeep": CONFIG["org_keep"],
                  "days": CONFIG["keep_days"], "total": len(rows_out), "withPhone": sum(1 for o in rows_out if o.get("電話")), "latestDate": rows_out[0]["最近決標日"] if rows_out else "", "lastFetched": date,
                  "apiDown": any(st["api_down"] for st in day_stats), "dates": dates, "files": [{"path": "pcc.csv", "rows": len(rows_out)}]})
    with open(os.path.join(out, "index.json"), "w", encoding="utf-8") as f: f.write(json.dumps(index, ensure_ascii=False, indent=1) + "\n")
    print(f"→ {out}/pcc.csv 共 {len(rows_out)} 家（新增 {m['added']}、既有再得標 {m['updated']}、重複案件略過 {m['dup']}、超過 {CONFIG['keep_days']} 天刪掉 {m['dropped']}；有電話 {index['withPhone']}）；給你看的在 pcc_test/result-{date}.csv")
    if down:
        print(f"→ 其中 {len(down)} 天標案 API 連不上、沒抓到：{'、'.join(down)}；其他天照寫。這幾天之後要補：bash tools/pcc-daily.sh <日期>")
    sys.exit(code)

if __name__ == "__main__":
    main()
