#!/usr/bin/env python3
"""給 tools/pcc-yearly.mjs 用的連線小幫手（版本 509）：一行讀一個標案 API 網址，一行回一個 JSON（失敗回 null）。

為什麼不用 Node 的 fetch：12/07 第一輪在 Actions 上，Node 連 pcc-api.openfun.app 每一次都立刻失敗（0 次成功），
同一台機器上 Python（tools/fetch-pcc.py）帶同一把金鑰抓決標公告一直正常。所以連線借 fetch-pcc.py 的 get_json（同樣的標頭、金鑰、重試），
規則照舊在 assets/js/pcc-yearly.js。只輸出 JSON，不印公司。失敗的狀態碼統計印在 stderr。
"""
import importlib.util, json, os, sys, urllib.error, urllib.request
spec = importlib.util.spec_from_file_location("fp", os.path.join(os.path.dirname(os.path.abspath(__file__)), "fetch-pcc.py"))
fp = importlib.util.module_from_spec(spec); spec.loader.exec_module(fp)

fails = {}
def get(url):
    try:
        req = urllib.request.Request(url, headers=fp.headers())
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.loads(r.read().decode("utf-8", "ignore"))
    except urllib.error.HTTPError as e:
        fails[e.code] = fails.get(e.code, 0) + 1
    except Exception as e:
        k = type(e).__name__; fails[k] = fails.get(k, 0) + 1
    return None

for line in sys.stdin:
    url = line.strip()
    if not url: continue
    if not url.startswith(fp.CONFIG["base"] + "/api/"):
        print("null", flush=True); continue
    print(json.dumps(get(url), ensure_ascii=False), flush=True)
if fails: print("連線失敗：" + "、".join(f"{k} ×{v}" for k, v in fails.items()), file=sys.stderr)
