/*
 * sync.js — 透過使用者自己的 Google 雲端硬碟，在多台裝置之間同步名單與通話紀錄。
 *
 * 沒有後端：瀏覽器直接拿 OAuth token 去打 Drive API，資料寫成雲端硬碟裡的一個
 * JSON 檔。客戶個資只會在「這台裝置」與「使用者自己的雲端硬碟」之間往返。
 *
 * 合併而不是覆蓋：兩台裝置各自記的通話紀錄都會保留，同一筆客戶的追蹤狀態
 * 取比較新的那一份。刪除靠墓碑記錄，才不會下次同步又被救回來。
 */
(function (global) {
  'use strict';

  const FILE_NAME = '電話推廣名單-同步資料.json';
  const SCOPE = 'https://www.googleapis.com/auth/drive.file';
  const GIS_SRC = 'https://accounts.google.com/gsi/client';
  const CLIENT_ID_KEY = 'driveClientId';
  /*
   * 開了「寫進 Google 日曆」（版本 606，gcal.js）就多要 calendar.events：同一把授權、同一次同意，
   * 同步拿到的 token 也拿來寫日曆，不用另外登入。沒開就跟以前一樣只要 drive.file。
   */
  const CAL_SCOPE = 'https://www.googleapis.com/auth/calendar.events';
  // 用 Gmail 寄應備資料清單（版本 607，mail.js）：開了才多要 gmail.send（只能寄，不能讀信）
  const MAIL_SCOPE = 'https://www.googleapis.com/auth/gmail.send';
  const EXTRA = [['gcal-on', CAL_SCOPE], ['gmail-on', MAIL_SCOPE]];
  // 版本 625：gcal-on 跟著雲端同步（一台接上、每台都寫）；「這台不要寫」另外記在 gcal-on-not-here
  const flagOn = (k) => { try { return localStorage.getItem(k) === '1' && !localStorage.getItem(`${k}-not-here`); } catch (e) { return false; } };
  const extraScopes = () => EXTRA.filter(([k]) => flagOn(k)).map(([, sc]) => sc);
  const scopeNow = () => [SCOPE, ...extraScopes()].join(' ');

  /* ---------------- 合併（純函式，與 Google 無關） ---------------- */

  const asMap = (list, key) => {
    const m = new Map();
    (list || []).forEach((item) => { if (item && item[key]) m.set(item[key], item); });
    return m;
  };

  // 墓碑的值可能是時間戳，也可能是 { at, ... } 這種帶資訊的（公司墓碑要顯示公司名）
  const tombAt = (v) => (v && typeof v === 'object' ? (v.at || 0) : (v || 0));

  function mergeTombstones(a, b) {
    const out = { logs: {}, sources: {}, records: {}, companies: {} };
    // companies：在這台刪掉的公司，別台匯入名單時也要一起擋，所以要跟著同步
    ['logs', 'sources', 'records', 'companies'].forEach((kind) => {
      const left = (a && a[kind]) || {};
      const right = (b && b[kind]) || {};
      Object.keys(left).forEach((k) => { out[kind][k] = left[k]; });
      Object.keys(right).forEach((k) => {
        const seen = out[kind][k];
        if (seen === undefined || tombAt(right[k]) >= tombAt(seen)) out[kind][k] = right[k];
      });
    });
    return out;
  }

  /*
   * 變更登記的歷程是「只會往上加」的紀錄。
   *
   * 9/16 查到增資、10/8 查到變更地址是兩件事，不是後面那件取代前面那件。
   * 兩台裝置各自查到的也都要留著：只取 regAt 比較新的那一份，會把另一台
   * 查到的那幾次整個弄丟。所以這裡取聯集，同一天同樣種類算同一次。
   */
  const REG_HISTORY_MAX = 20;
  /** 登記上的日期（115/10/08、2026/10/08、2026-10-08）→ 2026-10-08；認不得回空字串 */
  function regDateISO(v) {
    const m = String(v || '').match(/(\d{2,4})[/\-.](\d{1,2})[/\-.](\d{1,2})/);
    if (!m) return '';
    const y = +m[1] < 1911 ? +m[1] + 1911 : +m[1];
    return `${y}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}`;
  }
  /*
   * 一次變更的日期是登記上的「最近異動日期」，不是網站或後台查到的那天
   * （使用者：「變更日期不是 10/10，是依最近異動日期」）。
   * 以前存的紀錄寫的是查到那天，前後值裡有最近異動日期的，讀出來就換成登記的日期。
   */
  const regEntryDate = (e) => regDateISO(e && e.changes && e.changes.regChanged && e.changes.regChanged.to) || (e && e.date);
  function mergeRegChanges(left, right) {
    const seen = new Set();
    const out = [];
    const all = [...(left || []), ...(right || [])].filter((e) => e && e.date && (e.kinds || []).length)
      .map((e) => (regEntryDate(e) === e.date ? e : { ...e, date: regEntryDate(e) }));
    // 新的先看，同一天同種類、或內容一模一樣的（兩台裝置各查到一次同一件事）只留最新那次
    all.sort((a, b) => String(b.date).localeCompare(String(a.date)));
    all.forEach((e) => {
      const content = JSON.stringify(Object.keys(e.changes || {}).sort().map((k) => [k, e.changes[k].from, e.changes[k].to]));
      const keys = [`${e.date}|${e.kinds.join(',')}`, `${e.kinds.join(',')}|${content}`];
      if (keys.some((k) => seen.has(k))) return;
      keys.forEach((k) => seen.add(k));
      out.push(e);
    });
    return out.slice(0, REG_HISTORY_MAX);
  }
  /**
   * 一筆追蹤狀態的變更登記歷程（新到舊）。
   * 舊版只存單筆 regChange，還沒更新的裝置也只會寫那一欄，所以一併收進來。
   */
  function regHistoryOf(st) {
    if (!st) return [];
    return mergeRegChanges(st.regChanges, st.regChange ? [st.regChange] : []);
  }

  /** 各自有時間戳、不走 fieldAt 的欄位（後台的 registry-drive 也讀這份，別在那邊另抄一份）。 */
  const STATE_SPECIAL = new Set(['recordId', 'updatedAt', 'fieldAt', 'edits', 'editsAt', 'editsFieldAt', 'group', 'groupIds', 'groupAt', 'regAt', 'regError', 'regChanges', 'regChange', 'chance', 'chanceAt', 'remindAt', 'remindNote', 'remindSetAt']);

  /** 合併同一筆客戶的兩份追蹤狀態。 */
  function mergeState(a, b) {
    const newer = (b.updatedAt || 0) >= (a.updatedAt || 0) ? b : a;
    const older = newer === a ? b : a;
    const out = { ...newer };
    // 編輯內容看 editsAt：還原（把 edits 清掉）也算一次編輯，同樣靠時間戳決定
    if ((older.editsAt || 0) > (newer.editsAt || 0)) {
      out.edits = older.edits;
      out.editsAt = older.editsAt;
      if (older.editsFieldAt) out.editsFieldAt = older.editsFieldAt; else delete out.editsFieldAt;
    }
    /*
     * 改過的欄位逐欄比（editsFieldAt，版本 611）。以前整包看 editsAt：手機改了電話、電腦改了負責人，
     * 或手機改了電話還沒上傳、後台查到地址變更，同步後只剩後改的那一包，另一邊改的欄位無聲不見。
     * 有記 editsFieldAt 的那份沒記某一欄＝它沒動過那一欄（算 0）；整份沒有 editsFieldAt 的是舊版寫的，每一欄都拿 editsAt 當時間。
     */
    if (a.editsFieldAt || b.editsFieldAt) {
      const stamp = (side, k) => (side.editsFieldAt ? (side.editsFieldAt[k] != null ? side.editsFieldAt[k] : 0) : (side.editsAt || 0));
      const tie = (b.editsAt || 0) > (a.editsAt || 0) ? b : (a.editsAt || 0) > (b.editsAt || 0) ? a : newer;
      const ed = {}; const at = {};
      new Set([...Object.keys(a.edits || {}), ...Object.keys(b.edits || {}), ...Object.keys(a.editsFieldAt || {}), ...Object.keys(b.editsFieldAt || {})]).forEach((k) => {
        const ta = stamp(a, k); const tb = stamp(b, k);
        const win = tb > ta ? b : ta > tb ? a : tie;
        const v = (win.edits || {})[k];
        if (v !== undefined) ed[k] = v;
        at[k] = Math.max(ta, tb);
      });
      out.edits = Object.keys(ed).length ? ed : undefined;
      out.editsFieldAt = at;
      out.editsAt = Math.max(a.editsAt || 0, b.editsAt || 0);
    }
    if (!out.edits) delete out.edits;
    // 同老闆的公司連結也一樣：解除（把 group 清掉）也算一次改動
    if ((older.groupAt || 0) > (newer.groupAt || 0)) {
      out.group = older.group;
      out.groupIds = older.groupIds;
      out.groupAt = older.groupAt;
    }
    if (!out.group) { delete out.group; delete out.groupIds; }
    // 商工登記的查核時間與失敗原因：取查核時間比較新的那份
    if ((older.regAt || 0) > (newer.regAt || 0)) {
      out.regAt = older.regAt;
      out.regError = older.regError;
    }
    // 變更登記歷程是兩邊聯集，不是二選一（見 mergeRegChanges）
    {
      const hist = mergeRegChanges(regHistoryOf(a), regHistoryOf(b));
      // regChange 留最新一次：還沒更新的裝置只看得懂這一欄
      if (hist.length) { out.regChanges = hist; [out.regChange] = hist; }
      else { delete out.regChanges; delete out.regChange; }
    }
    // 分身的撥打戰略：取存的時間比較新的那份（同一天在手機貼、電腦又貼，以後貼的為準）
    if (((older.twinPlan && older.twinPlan.at) || 0) > ((newer.twinPlan && newer.twinPlan.at) || 0)) out.twinPlan = older.twinPlan;
    if (!out.twinPlan) delete out.twinPlan;
    // 有機會／無機會：取標記時間比較新的那份（取消標記也算一次）
    if ((older.chanceAt || 0) > (newer.chanceAt || 0)) {
      out.chance = older.chance;
      out.chanceAt = older.chanceAt;
    }
    if (!out.chance) delete out.chance;
    // 回撥提醒：取設定時間比較新的那份（取消提醒也算一次設定）
    if ((older.remindSetAt || 0) > (newer.remindSetAt || 0)) {
      out.remindAt = older.remindAt;
      out.remindNote = older.remindNote;
      out.remindSetAt = older.remindSetAt;
    }
    if (!out.remindAt) { delete out.remindAt; delete out.remindNote; }
    /*
     * 其餘欄位各自看 fieldAt（saveState 每改一個欄位就記一次時間）。
     *
     * 沒有 fieldAt 的舊資料照上面「整筆取較新」；某一邊有記、另一邊沒記的，拿記的那個時間跟另一邊的 updatedAt 比。
     * 這樣手機按的「完成」（dueDoneOn）、改的下次聯絡日，不會因為電腦那份 updatedAt 比較新（背景查商工登記寫了 regAt）
     * 就整筆被蓋掉。上面已經各自處理的欄位不在這裡再比一次。
     */
    const SPECIAL = STATE_SPECIAL;
    const fa = a.fieldAt || {}; const fb = b.fieldAt || {};
    // 有 fieldAt 的那份（新版寫的）沒記某個欄位＝它沒動過那個欄位，算 0；整筆連 fieldAt 都沒有的是舊版寫的，只能拿 updatedAt 當時間
    const stampOf = (side, k) => (side.fieldAt ? (side.fieldAt[k] != null ? side.fieldAt[k] : 0) : (side.updatedAt || 0));
    const outAt = { ...(older.fieldAt || {}), ...(newer.fieldAt || {}) };
    new Set([...Object.keys(a), ...Object.keys(b), ...Object.keys(fa), ...Object.keys(fb)]).forEach((k) => {
      if (SPECIAL.has(k)) return;
      if (fa[k] == null && fb[k] == null) return;   // 兩邊都沒記過這個欄位的時間，照整筆的結果
      const ta = stampOf(a, k); const tb = stampOf(b, k);
      const win = tb > ta ? b : ta > tb ? a : newer;
      if (win[k] === undefined) delete out[k]; else out[k] = win[k];
      outAt[k] = Math.max(ta, tb);
    });
    if (Object.keys(outAt).length) out.fieldAt = outAt;
    return out;
  }

  /**
   * 合併兩份資料。兩邊地位相同，誰是本機誰是雲端都得到一樣的結果。
   * @param {object} a
   * @param {object} b
   */
  function mergeDumps(a, b) {
    const left = a || {};
    const right = b || {};
    const tombstones = mergeTombstones(left.tombstones, right.tombstones);
    // 設定：同一個鍵取改得比較新的那份
    const settings = {};
    [left.settings || {}, right.settings || {}].forEach((side) => {
      Object.entries(side).forEach(([key, entry]) => {
        if (!entry || typeof entry !== 'object') return;
        if (!settings[key] || (entry.at || 0) > (settings[key].at || 0)) settings[key] = entry;
      });
    });
    /*
     * 找回某天的資料（restoreBackup）：備份那天之後、按下還原之前的刪除一律不算（墓碑拿掉），
     * 被刪的才回得來；還原之後才刪的照常有效。窗口記在同步設定裡，別台同步進來也照這個規則。
     */
    const windows = (settings['restore-window'] && Array.isArray(settings['restore-window'].v)) ? settings['restore-window'].v : [];
    if (windows.length) {
      ['logs', 'sources', 'records', 'companies'].forEach((kind) => {
        Object.keys(tombstones[kind]).forEach((k) => {
          const at = tombAt(tombstones[kind][k]);
          if (windows.some((w) => at > (w.from || 0) && at <= (w.to || 0))) delete tombstones[kind][k];
        });
      });
    }

    // 名單：兩邊聯集。同一份 PDF 在不同裝置匯入會產生相同的 id，所以不會重複。
    const records = new Map();
    [...(left.records || []), ...(right.records || [])].forEach((r) => {
      if (!r || !r.id) return;
      const seen = records.get(r.id);
      // 後匯入的版本比較新（解析邏輯可能已經改良過）
      if (!seen || (r.importedAt || 0) >= (seen.importedAt || 0)) records.set(r.id, r);
    });
    const killedTax = new Map();   // 統編 → 這家被刪掉的時間
    for (const [id, r] of records) {
      // 整份名單被刪掉
      const sourceKilled = tombstones.sources[r.source];
      if (sourceKilled && sourceKilled > (r.importedAt || 0)) { records.delete(id); continue; }
      // 單一筆客戶被刪掉。比墓碑新的匯入可以回來——那是使用者自己又匯入了一次，
      // 不是同步把刪掉的東西救回來。
      const selfKilled = tombstones.records[id];
      if (selfKilled && selfKilled > (r.importedAt || 0)) {
        records.delete(id);
        const tax = String(r.taxId || '').replace(/\D/g, '');
        if (tax.length === 8) killedTax.set(tax, Math.max(killedTax.get(tax) || 0, selfKilled));
      }
    }
    /*
     * 刪掉的那家，另一台用別的 id 存著同一個統編的也一起刪（版本 611）。兩台還沒同步就各自挑進同一家（兩個 id），
     * 手機把它刪了：以前墓碑只擋得住手機那個 id，電腦那筆照樣留著，刪掉的公司同步後又出現在兩台。
     * 比刪除還晚才匯入的照舊留著（那是使用者自己又加回來的）。
     */
    for (const [id, r] of records) {
      const tax = String(r.taxId || '').replace(/\D/g, '');
      if (tax.length !== 8) continue;
      // 刪的那台多半已經沒有那筆了，看「這家公司」的墓碑（刪除時記的，收回過的不算）
      const co = tombstones.companies[`tax:${tax}`];
      const at = Math.max(killedTax.get(tax) || 0, co && !(co && co.lifted) ? tombAt(co) : 0);
      if (at && at > (r.importedAt || 0)) records.delete(id);
    }

    /*
     * 同一家公司只留一筆（使用者：「只要是重複的名單就不要匯入」）。
     *
     * 匯入時已經擋重複，但兩台裝置各自匯入、還沒同步時擋不到：手機週日按「再補」挑了六家，
     * 電腦週一早上同步失敗（token 過期）就直接挑今天的，同樣六家又進來一次，之後一同步兩邊
     * 都變成兩筆。這裡在合併時把同統編的收成一筆：留最早匯入的那筆（打過的紀錄、找來的
     * 電話多半在它身上），另一筆的通話紀錄與追蹤狀態搬過來再合併，記錄本身丟掉。
     * 兩邊算出來的結果一樣（照 importedAt、id 排），所以哪台先合併都收斂到同一份。
     * 只認統編：同名不同統編是兩家公司；沒統編的靠匯入時的名稱比對就夠了。
     */
    const alias = new Map();   // 被收掉的 id → 留下的 id
    {
      const byTax = new Map();
      records.forEach((r) => {
        const tax = String(r.taxId || '').replace(/\D/g, '');
        if (!tax) return;
        if (!byTax.has(tax)) byTax.set(tax, []);
        byTax.get(tax).push(r);
      });
      byTax.forEach((group) => {
        if (group.length < 2) return;
        group.sort((x, y) => (x.importedAt || 0) - (y.importedAt || 0) || String(x.id).localeCompare(String(y.id)));
        const keep = group[0];
        group.slice(1).forEach((r) => { alias.set(r.id, keep.id); records.delete(r.id); });
      });
    }
    const realId = (id) => alias.get(id) || id;

    // 通話紀錄：兩邊聯集，靠 uid 去重；被刪掉的不要救回來。
    //
    // 同一個 uid 出現在兩邊時要取「改得比較新」的那一份，不能先到先贏——
    // 紀錄可以就地修改，先到先贏的話在這台改完的內容會被另一台的舊版本壓著，
    // 而且是完全無聲的：畫面上看起來存好了，同步一次就變回去。
    const logs = new Map();
    const logStamp = (l) => Math.max(l.updatedAt || 0, l.createdAt || 0);
    [...(left.logs || []), ...(right.logs || [])].forEach((raw) => {
      if (!raw) return;
      const l = alias.has(raw.recordId) ? { ...raw, recordId: realId(raw.recordId) } : raw;
      const uid = raw.uid || `${raw.recordId}|${raw.createdAt}`;
      if (tombstones.logs[uid]) return;
      const seen = logs.get(uid);
      if (!seen || logStamp(l) > logStamp(seen)) logs.set(uid, { ...l, uid });
    });

    // 追蹤狀態：同一筆客戶只能有一個，取比較新的。
    // 但「編輯過的客戶資料」要分開比對自己的時間戳，否則另一台只是記了一通電話
    // （updatedAt 比較新、但身上沒有編輯內容），就會把這台的編輯洗掉。
    //
    // 客戶已經不在（整份清掉、單筆刪掉）的狀態要一起丟；比墓碑還舊的狀態也一樣。
    // 狀態本身沒有墓碑，借用客戶的：清除名單之後再匯入同一個檔案，id 會一模一樣，
    // 雲端上留著的舊狀態若照舊合併回來，上面記的下次聯絡日、編輯內容會直接蓋掉
    // 新檔案的欄位——使用者看到的就是「檔案裡沒約的客戶卻顯示逾期」。
    //
    // 「多新」不能只看 updatedAt：舊版存狀態時時間戳會卡在第一次的值，清除名單前
    // 建的狀態就算之後又記了好幾通電話，時間戳還是停在清除之前，照字面比會被
    // 當成死的，通話結果、最近聯絡日就這樣不見（紀錄本身還在，狀態卻沒了）。
    // 所以把該客戶最新一則通話紀錄的時間也算進去：清除之後還在記電話，狀態就是活的。
    const lastLogAt = new Map();
    logs.forEach((l) => {
      const at = Math.max(l.createdAt || 0, l.updatedAt || 0);
      if (at > (lastLogAt.get(l.recordId) || 0)) lastLogAt.set(l.recordId, at);
    });
    const stateDead = (st) => {
      const r = records.get(st.recordId);
      if (!r) return true;
      const stamp = Math.max(st.updatedAt || 0, st.editsAt || 0, st.groupAt || 0, st.regAt || 0, st.remindSetAt || 0, lastLogAt.get(st.recordId) || 0);
      const sourceKilled = tombstones.sources[r.source];
      if (sourceKilled && sourceKilled > stamp) return true;
      const selfKilled = tombstones.records[st.recordId];
      return !!(selfKilled && selfKilled > stamp);
    };
    const states = new Map();
    [...(left.states || []), ...(right.states || [])].forEach((raw) => {
      if (!raw || !raw.recordId) return;
      const st = alias.has(raw.recordId) ? { ...raw, recordId: realId(raw.recordId) } : raw;
      if (stateDead(st)) return;
      const seen = states.get(st.recordId);
      states.set(st.recordId, seen ? mergeState(seen, st) : st);
    });

    return {
      version: 2,
      exportedAt: new Date().toISOString(),
      records: [...records.values()],
      logs: [...logs.values()].sort((x, y) => (x.createdAt || 0) - (y.createdAt || 0)),
      states: [...states.values()],
      tombstones,
      settings,
    };
  }

  /** 合併前後的差異，用來跟使用者說「這次同步拿到什麼」。 */
  function diffSummary(before, after) {
    const count = (d, key) => ((d && d[key]) || []).length;
    return {
      records: count(after, 'records') - count(before, 'records'),
      logs: count(after, 'logs') - count(before, 'logs'),
      states: count(after, 'states') - count(before, 'states'),
    };
  }

  /* ---------------- Google 授權 ---------------- */

  /** Google 回傳的錯誤代碼看不出要做什麼，翻成「你現在該去哪裡改」。 */
  const ERROR_HINTS = {
    access_denied: '你的 Google 帳號還不在這個應用程式的「測試使用者」名單裡。'
      + '請到 Google Cloud 主控台的「OAuth 同意畫面 → 測試使用者」，'
      + '把你登入用的 Gmail 加進去（或直接按「發布應用程式」），再回來同步一次。',
    invalid_client: '用戶端 ID 不正確，或這個 ID 屬於別的專案。請回到 Google Cloud「憑證」頁重新複製。',
    redirect_uri_mismatch: '這個網址不在用戶端 ID 的「已授權的 JavaScript 來源」裡。'
      + `請到 Google Cloud「憑證」頁把 ${global.location ? global.location.origin : '本網站網址'} 加進去。`,
    idpiframe_initialization_failed: '瀏覽器擋住了 Google 登入，請確認沒有封鎖第三方 Cookie。',
    popup_closed: '授權視窗被關掉了，再按一次同步即可。',
    popup_failed_to_open: '授權視窗被瀏覽器擋住了，請允許這個網站顯示彈出式視窗。',
  };

  const describeAuthError = (code, fallback) => ERROR_HINTS[code] || fallback || `授權失敗：${code || '未知錯誤'}`;

  let tokenClient = null;
  let accessToken = null;
  let tokenExpiry = 0;
  let tokenScope = '';   // 這把 token 拿到哪些權限（Google 回的 scope，空白分隔）

  const clientId = () => localStorage.getItem(CLIENT_ID_KEY) || '';
  const setClientId = (id) => {
    localStorage.setItem(CLIENT_ID_KEY, String(id || '').trim());
    tokenClient = null;
    accessToken = null;
  };
  const isConfigured = () => !!clientId();
  /** 手上這把 token 有沒有某個權限（同意畫面上沒勾就沒有） */
  const hasScope = (sc) => !!accessToken && tokenScope.split(/\s+/).includes(sc);
  const hasCalScope = () => hasScope(CAL_SCOPE);
  /** 拿有某個權限的 token；interactive 才會跳同意視窗。拿到了卻沒有那個權限回 '' */
  async function scopedToken(sc, { interactive }) {
    if (interactive && !hasScope(sc)) { accessToken = null; tokenExpiry = 0; }
    const t = await getToken({ interactive });
    return hasScope(sc) ? t : '';
  }
  const calendarToken = (o) => scopedToken(CAL_SCOPE, o);
  const mailToken = (o) => scopedToken(MAIL_SCOPE, o);

  function loadGis() {
    if (global.google && global.google.accounts && global.google.accounts.oauth2) {
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${GIS_SRC}"]`);
      if (existing) {
        existing.addEventListener('load', () => resolve());
        existing.addEventListener('error', () => reject(new Error('無法載入 Google 登入元件')));
        return;
      }
      const el = document.createElement('script');
      el.src = GIS_SRC;
      el.async = true;
      el.onload = () => resolve();
      el.onerror = () => reject(new Error('無法載入 Google 登入元件，請檢查網路'));
      document.head.append(el);
    });
  }

  /**
   * 取得 access token。interactive=false 時只做靜默更新，
   * 需要使用者點同意的話會失敗，讓呼叫端決定要不要跳出視窗。
   */
  async function getToken({ interactive }) {
    if (!isConfigured()) throw new Error('尚未設定 Google 用戶端 ID');
    // 開了寫日曆／Gmail、手上這把卻沒有那個權限：重拿一把（版本 606、607）
    const missingCal = !!accessToken && extraScopes().some((sc) => !hasScope(sc));
    if (accessToken && !missingCal && Date.now() < tokenExpiry - 60000) return accessToken;
    await loadGis();

    return new Promise((resolve, reject) => {
      tokenClient = global.google.accounts.oauth2.initTokenClient({
        client_id: clientId(),
        scope: scopeNow(),
        include_granted_scopes: true,
        callback: (res) => {
          if (res && res.access_token) {
            accessToken = res.access_token;
            tokenScope = String(res.scope || '');
            // 要了沒給（同意畫面上沒勾日曆／Gmail）：那個功能在這台先關掉，免得每次同步都重要一次
            // 日曆的開關是同步設定，不能在這台刪掉（會同步回來又再要一次）：改記「這台拿不到」（'2'），畫面上會提醒（版本 625）
            EXTRA.forEach(([k, sc]) => { if (flagOn(k) && !tokenScope.split(/\s+/).includes(sc)) { try { if (k === 'gcal-on') localStorage.setItem('gcal-on-not-here', '2'); else localStorage.removeItem(k); } catch (e) { /* 無痕 */ } } });
            tokenExpiry = Date.now() + (Number(res.expires_in || 3600) * 1000);
            resolve(accessToken);
          } else {
            const code = res && res.error;
            reject(new Error(describeAuthError(code, code ? undefined : '取得授權失敗')));
          }
        },
        error_callback: (err) => {
          reject(new Error(describeAuthError(err && err.type)));
        },
      });
      tokenClient.requestAccessToken({ prompt: interactive ? 'consent' : '' });
    });
  }

  function signOut() {
    accessToken = null;
    tokenExpiry = 0;
    tokenScope = '';
  }

  /* ---------------- Drive 存取 ---------------- */

  async function driveFetch(url, options, token) {
    const res = await fetch(url, {
      ...options,
      headers: { Authorization: `Bearer ${token}`, ...((options || {}).headers || {}) },
    });
    if (res.status === 401 || res.status === 403) {
      accessToken = null;
      const body = await res.text().catch(() => '');
      if (/accessNotConfigured|has not been used|is disabled/.test(body)) {
        throw new Error('這個 Google Cloud 專案還沒有啟用 Google Drive API，'
          + '請到主控台的「API 和服務 → 程式庫」搜尋 Google Drive API 並啟用。');
      }
      // Google 儲存空間滿了也是 403（版本 359；使用者的空間滿了兩天，畫面卻叫他重新授權）
      if (/storageQuotaExceeded|quota/i.test(body)) throw new Error('Google 儲存空間滿了，寫不進雲端硬碟：到 one.google.com/storage 清一下再同步');
      throw new Error('雲端硬碟拒絕存取，請按同步重新授權');
    }
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`雲端硬碟回應 ${res.status}${body ? `：${body.slice(0, 120)}` : ''}`);
    }
    return res;
  }

  async function findFile(token) {
    const q = encodeURIComponent(`name='${FILE_NAME}' and trashed=false`);
    const res = await driveFetch(
      `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,modifiedTime)&pageSize=10`,
      {}, token
    );
    const data = await res.json();
    return (data.files || [])[0] || null;
  }

  async function downloadFile(fileId, token) {
    const res = await driveFetch(
      `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {}, token
    );
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch (err) {
      throw new Error('雲端硬碟上的同步檔內容毀損，無法解析');
    }
  }

  /*
   * 雲端檔現在的修改時間（版本 474）：用來確認「下載之後、上傳之前」有沒有別台裝置或後台寫過。
   * 查不到（網路抖一下）就再試一次，還是不行就丟錯（版本 611）：以前回 null、呼叫端不檢查直接上傳，
   * 手機切到背景再回來最容易碰到，剛好後台在那段時間寫過就會被蓋掉。
   */
  async function remoteModifiedTime(fileId, token) {
    const ask = async () => {
      const res = await driveFetch(
        `https://www.googleapis.com/drive/v3/files/${fileId}?fields=modifiedTime`, {}, token
      );
      const data = await res.json();
      if (!data || !data.modifiedTime) throw new Error('查不到雲端檔的修改時間');
      return data.modifiedTime;
    };
    try { return await ask(); } catch (e) {
      await new Promise((r) => setTimeout(r, 800));
      try { return await ask(); } catch (e2) {
        throw new Error(`沒辦法確認雲端檔有沒有被別台改過，這次先不上傳（${e2.message}）`);
      }
    }
  }

  /*
   * 兩份資料內容是不是一樣（版本 611）：不看 exportedAt、通話紀錄的 logId（各台自己編的流水號）、
   * 陣列的先後與物件鍵的先後。用來判斷「合併完跟雲端一樣就不用上傳」，所以寧可說不一樣（多傳一次），不能把不一樣說成一樣。
   */
  function canon(v) {
    if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`;
    if (v && typeof v === 'object') {
      return `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canon(v[k])}`).join(',')}}`;
    }
    return JSON.stringify(v === undefined ? null : v);
  }
  function sameContent(a, b) {
    const rows = (list, key, drop) => (list || []).map((x) => {
      if (!drop) return [String(x[key] || ''), canon(x)];
      const y = { ...x }; delete y[drop];
      return [String(x[key] || ''), canon(y)];
    }).sort((p, q) => (p[0] < q[0] ? -1 : p[0] > q[0] ? 1 : (p[1] < q[1] ? -1 : p[1] > q[1] ? 1 : 0))).map((p) => p[1]).join('\n');
    const A = a || {}; const B = b || {};
    if ((A.records || []).length !== (B.records || []).length || (A.logs || []).length !== (B.logs || []).length
      || (A.states || []).length !== (B.states || []).length) return false;
    return canon(A.settings || {}) === canon(B.settings || {})
      && canon(mergeTombstones(A.tombstones, null)) === canon(mergeTombstones(B.tombstones, null))
      && rows(A.states, 'recordId') === rows(B.states, 'recordId')
      && rows(A.logs, 'uid', 'logId') === rows(B.logs, 'uid', 'logId')
      && rows(A.records, 'id') === rows(B.records, 'id');
  }

  async function uploadFile(fileId, dump, token, name) {
    const body = JSON.stringify(dump);
    if (fileId) {
      await driveFetch(
        `https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media`,
        { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body }, token
      );
      return fileId;
    }
    const boundary = 'tmsync' + Math.random().toString(36).slice(2);
    const metadata = { name: name || FILE_NAME, mimeType: 'application/json' };
    const payload = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`
      + `${JSON.stringify(metadata)}\r\n--${boundary}\r\n`
      + `Content-Type: application/json\r\n\r\n${body}\r\n--${boundary}--`;
    const res = await driveFetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',
      {
        method: 'POST',
        headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
        body: payload,
      }, token
    );
    const data = await res.json();
    return data.id;
  }

  /*
   * 摘要檔（使用者：「我不常用的功能有哪些？」→「可以」）：同步檔 1.7 MB 太大，Claude 讀不進來；
   * 另寫一個幾 KB 的「電話推廣名單-摘要-裝置.json」：各功能用了幾次、成效統計的數字，沒有公司名稱、電話。
   * 一台裝置一個檔（手機、電腦各記各的次數，不會互相蓋掉）。drive.file 權限，跟同步檔同一個範圍。
   */
  const SUMMARY_PREFIX = '電話推廣名單-摘要-';
  async function writeSummary(name, obj) {
    const token = await getToken({ interactive: false });
    const q = encodeURIComponent(`name='${name.replace(/'/g, "\\'")}' and trashed=false`);
    const res = await driveFetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)&pageSize=5`, {}, token);
    const found = ((await res.json()).files || [])[0];
    return uploadFile(found ? found.id : null, obj, token, name);
  }

  /*
   * 每月月報寫成 Google 試算表（版本 609）：CSV 上傳時請雲端硬碟轉成 Google 試算表。
   * 用的是同一個 drive.file 權限（只碰這個網站自己建的檔），同名的已經有就整份換掉內容（網址不變）。
   * @returns {Promise<{id:string, url:string, created:boolean}>}
   */
  const SHEET_MIME = 'application/vnd.google-apps.spreadsheet';
  async function writeSheet(name, csv, options) {
    const token = await getToken({ interactive: !!(options && options.interactive) });
    const q = encodeURIComponent(`name='${name.replace(/'/g, "\\'")}' and mimeType='${SHEET_MIME}' and trashed=false`);
    const res = await driveFetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)&pageSize=5`, {}, token);
    const found = ((await res.json()).files || [])[0];
    const body = `\ufeff${csv}`;
    if (found) {
      await driveFetch(`https://www.googleapis.com/upload/drive/v3/files/${found.id}?uploadType=media`,
        { method: 'PATCH', headers: { 'Content-Type': 'text/csv; charset=UTF-8' }, body }, token);
      return { id: found.id, url: `https://docs.google.com/spreadsheets/d/${found.id}/edit`, created: false };
    }
    const boundary = 'tmsheet' + Math.random().toString(36).slice(2);
    const payload = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`
      + `${JSON.stringify({ name, mimeType: SHEET_MIME })}\r\n--${boundary}\r\n`
      + `Content-Type: text/csv; charset=UTF-8\r\n\r\n${body}\r\n--${boundary}--`;
    const r2 = await driveFetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',
      { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body: payload }, token);
    const id = (await r2.json()).id;
    return { id, url: `https://docs.google.com/spreadsheets/d/${id}/edit`, created: true };
  }

  /* ---------------- 每週備份與找回某天的資料 ---------------- */

  /*
   * 使用者：「備份要能回到某一天」。同步成功時看雲端硬碟最新一份備份，超過 7 天就另存一份
   * 「電話推廣名單-備份-2026-10-01.json」，留最近 8 份（約兩個月）。哪一台先同步哪一台備份，不會兩台各存一份。
   * drive.file 權限只看得到這個網站自己建的檔，備份也在這個範圍內。
   */
  const BACKUP_PREFIX = '電話推廣名單-備份-';
  const BACKUP_KEEP = 8;
  const WEEK = 7 * 86400000;
  const ymdOf = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  async function listBackupFiles(token) {
    const q = encodeURIComponent(`name contains '${BACKUP_PREFIX}' and trashed=false`);
    const res = await driveFetch(
      `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,createdTime,size)&orderBy=createdTime%20desc&pageSize=50`,
      {}, token
    );
    const data = await res.json();
    return (data.files || []).filter((f) => String(f.name || '').startsWith(BACKUP_PREFIX))
      .sort((a, b) => String(b.createdTime || '').localeCompare(String(a.createdTime || '')));
  }
  async function weeklyBackup(dump, token, force) {
    const files = await listBackupFiles(token);
    const newest = files[0];
    const age = newest ? Date.now() - Date.parse(newest.createdTime || 0) : Infinity;
    if (!force && age < WEEK) return null;
    const now = Date.now();
    const name = `${BACKUP_PREFIX}${ymdOf(now)}.json`;
    const id = await uploadFile(null, { ...dump, backupAt: now }, token, name);
    for (const f of files.slice(BACKUP_KEEP - 1)) {
      try { await driveFetch(`https://www.googleapis.com/drive/v3/files/${f.id}`, { method: 'DELETE' }, token); } catch (e) { /* 刪不掉下次再刪 */ }
    }
    return { id, name };
  }
  async function listBackups(options) {
    const token = await getToken({ interactive: !!(options && options.interactive) });
    return listBackupFiles(token);
  }
  async function backupNow(options) {
    const token = await getToken({ interactive: !!(options && options.interactive) });
    const local = await global.Store.exportAll();
    return weeklyBackup(local, token, true);
  }
  /**
   * 找回某天的資料：把那份備份合併回本機，備份那天到現在的刪除不算（見 mergeDumps 的 restore-window），
   * 再照常同步推上雲端。之後新記的通話、改的欄位照「比較新的贏」留著，不會被倒回去。
   */
  async function restoreBackup(fileId, options) {
    if (running) { try { await running; } catch (e) { /* 上一次同步失敗不影響還原 */ } }
    const token = await getToken({ interactive: !!(options && options.interactive) });
    const backup = await downloadFile(fileId, token);
    const from = Number(backup.backupAt) || Date.parse((options && options.createdTime) || '') || 0;
    const local = await global.Store.exportAll();
    const settings = { ...(local.settings || {}) };
    const prev = (settings['restore-window'] && Array.isArray(settings['restore-window'].v)) ? settings['restore-window'].v : [];
    const now = Date.now();
    settings['restore-window'] = { v: [...prev, { from, to: now }].slice(-10), at: now };
    const was = fingerprint(local);
    const target = mergeDumps({ ...local, settings }, backup);
    // 寫回時本機若又有變動（版本 611），拿現況再合併一次，不要用舊快照蓋掉剛存的
    const merged = await global.Store.replaceAll(target, (cur) => (fingerprint(cur) === was ? target : mergeDumps({ ...cur, settings: { ...(cur.settings || {}), 'restore-window': settings['restore-window'] } }, backup)));
    return { gained: diffSummary(local, merged), from };
  }

  /* ---------------- 同步流程 ---------------- */

  /** 本機資料有沒有變：exportedAt 每次都不同，不算 */
  const fingerprint = (d) => JSON.stringify([d.records, d.logs, d.states, d.tombstones, d.settings]);

  /*
   * 我的照片（版本 640；使用者 2026/12/25「照片為什麼要各放一次？」→「好」「放一次兩邊有」）：
   * 每張照片是他雲端硬碟裡的一個 JPEG 檔（名稱「電話推廣-我的照片-<id>.jpg」，appProperties myPhoto=1、pid=<id>），
   * 跟名單同步檔分開（張數沒上限，放進同步檔會拖慢名單同步）。drive.file 權限：只看得到這個網站自己建的檔，只有他看得到。
   */
  const PHOTO_PREFIX = '電話推廣-我的照片-';
  async function photoList() {
    const token = await getToken({ interactive: false });
    const q = encodeURIComponent("appProperties has { key='myPhoto' and value='1' } and trashed=false");
    const out = []; let page = '';
    for (let i = 0; i < 50; i += 1) {
      const res = await driveFetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=nextPageToken,files(id,appProperties,createdTime)&orderBy=createdTime&pageSize=1000${page ? `&pageToken=${encodeURIComponent(page)}` : ''}`, {}, token);
      const data = await res.json();
      (data.files || []).forEach((f) => { const pid = f.appProperties && f.appProperties.pid; if (pid) out.push({ id: f.id, pid }); });
      if (!data.nextPageToken) break; page = data.nextPageToken;
    }
    return out;
  }
  async function photoUpload(pid, blob) {
    const token = await getToken({ interactive: false });
    const boundary = 'tmph' + Math.random().toString(36).slice(2);
    const meta = { name: `${PHOTO_PREFIX}${pid}.jpg`, mimeType: 'image/jpeg', appProperties: { myPhoto: '1', pid } };
    const body = new Blob([`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: image/jpeg\r\n\r\n`, blob, `\r\n--${boundary}--`]);
    const res = await driveFetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body }, token);
    return (await res.json()).id;
  }
  async function photoDownload(fileId) {
    const token = await getToken({ interactive: false });
    const res = await driveFetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {}, token);
    const b = await res.blob();
    return b.type === 'image/jpeg' ? b : new Blob([b], { type: 'image/jpeg' });
  }
  async function photoDelete(fileId) {
    const token = await getToken({ interactive: false });
    try { await driveFetch(`https://www.googleapis.com/drive/v3/files/${fileId}`, { method: 'DELETE' }, token); }
    catch (e) { if (!/ 404/.test(String(e.message || e))) throw e; }   // 別台已經刪了
  }

  let running = null;

  /**
   * 下載雲端資料 → 與本機合併 → 寫回雲端 → 覆蓋本機。
   * @param {{interactive?:boolean}} [options] interactive=true 允許跳出授權視窗
   */
  function sync(options) {
    if (running) return running;            // 同時間只跑一次
    running = (async () => {
      const interactive = !!(options && options.interactive);
      const token = await getToken({ interactive });
      const local = await global.Store.exportAll();
      const file = await findFile(token);
      let remote = file ? await downloadFile(file.id, token) : null;

      const merged = mergeDumps(local, remote);
      /*
       * 下載、合併要一點時間；這段時間本機又有變動（刪掉一家、記一通電話）的話，
       * 不能拿開始時的快照整個蓋回去——使用者回報「刪名單時有時都需要再重按一次」就是這個：
       * 刪掉的被同步用刪除前的快照蓋回來。寫回本機時在同一個交易裡看本機現在的樣子（Store.replaceAll 的 reconcile，
       * 版本 611；以前是寫之前再讀一次快照，但讀完到寫進去之間還是有空窗），跟開始時不一樣就拿現況再合併一次才寫。
       *
       * 先把合併結果寫進本機，再上傳（版本 361）。以前是上傳成功才寫本機：Google 儲存空間滿了那幾天，
       * Mac 每次上傳都失敗、本機就一直停在 10/15 的舊資料，使用者在它上面按「挪到下個上班日」，
       * 把手機上改好的 2027 年日期整批蓋回 10/19。上傳失敗還是算同步失敗（丟錯、lastSyncAt 不更新），
       * 但本機至少拿到雲端最新的，不會拿舊資料繼續做事。
       */
      const settle = (snapshot, target) => {
        const was = fingerprint(snapshot);
        return global.Store.replaceAll(target, (cur) => (fingerprint(cur) === was ? target : mergeDumps(cur, target)));
      };
      let final = await settle(local, merged);
      let base = await global.Store.exportAll();   // 寫進本機後的樣子（通話紀錄的 logId 會重編，要拿這份比才準）
      /*
       * 上傳前先確認雲端檔沒被別人改過（版本 474）。手機、電腦、後台（每日新名單、商工登記更新、名單匯入）都寫同一個檔，
       * 以前是下載、合併、直接上傳：別台剛好在這中間上傳的話，這台會把它那份蓋掉，要等它下次同步才補回來。
       * 現在上傳前看一下修改時間，跟下載時不一樣就重新下載、跟本機再合併一次才上傳；最多重來 3 次，
       * 還是一直在變就照樣上傳（合併是聯集，被蓋到的那台下次同步會補回來，跟以前一樣）。
       * 查不到修改時間（版本 611）：以前是照樣上傳，但後台寫的沒有本機可以補、被蓋掉就永遠沒了，
       * 現在這次同步算失敗（本機已經拿到合併結果，下次同步再推）。
       */
      let seenAt = file ? (file.modifiedTime || null) : null;
      let rebased = 0;
      while (file && seenAt && rebased < 3) {
        const nowAt = await remoteModifiedTime(file.id, token);
        if (nowAt === seenAt) break;
        const fresher = await downloadFile(file.id, token);
        seenAt = nowAt;
        rebased += 1;
        remote = fresher;
        const mine = await global.Store.exportAll();
        final = await settle(mine, mergeDumps(mine, fresher));
        base = await global.Store.exportAll();
      }
      /*
       * 合併完跟雲端那份一模一樣就不上傳（版本 611）。以前每次同步都整份上傳——開網站、切回分頁、跨日都會——
       * 一台什麼都沒改的裝置也可能在上傳的那幾秒把後台剛寫的每日新名單、查到的電話蓋掉，
       * 雲端硬碟的版本紀錄也堆得很快。沒有東西要推的裝置現在只下載、不寫雲端。
       */
      const upToDate = !!(file && remote && sameContent(final, remote));
      const fileId = upToDate ? file.id : await uploadFile(file ? file.id : null, final, token);
      try { await weeklyBackup(final, token, false); } catch (e) { console.error('每週備份失敗', e); }   // 備份失敗不擋同步
      // 上傳途中本機又有變動（刪掉一家、記一通電話）：已經在本機了、但還沒上雲端，回報 changedDuring 讓呼叫端接著再同步一次
      const changedDuring = fingerprint(await global.Store.exportAll()) !== fingerprint(base);
      await global.Store.setMeta('lastSyncAt', Date.now());
      await global.Store.setMeta('driveFileId', fileId);

      return {
        merged: final,
        gained: diffSummary(local, final),
        firstTime: !file,
        changedDuring,
        rebased,
        uploaded: !upToDate,
      };
    })().finally(() => { running = null; });
    return running;
  }

  global.DriveSync = {
    sync, mergeDumps, sameContent, STATE_SPECIAL, diffSummary, mergeTombstones, mergeState, mergeRegChanges, regHistoryOf, regDateISO,
    isConfigured, clientId, setClientId, signOut, getToken, describeAuthError, calendarToken, hasCalScope, CAL_SCOPE, mailToken, MAIL_SCOPE,
    FILE_NAME, SCOPE, listBackups, backupNow, restoreBackup, BACKUP_PREFIX, writeSummary, SUMMARY_PREFIX, writeSheet,
    photoList, photoUpload, photoDownload, photoDelete, PHOTO_PREFIX,
  };
})(window);
