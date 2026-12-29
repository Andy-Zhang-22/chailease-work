/*
 * 從紀錄文字判斷「誰接的」（版本 735）。使用者 2026/12/29：「系統判讀的部分也要判斷是誰接的電話，不然我還要在自己點」。
 *
 * 一小句一小句照字找，要看得出「這個人真的在電話上」才算，讀不出來就留空：
 *   接了   「老闆有接手機」「會計張小姐接電話」「負責人接的」；「轉接給財務」＝財務接的。
 *   說了   「總機說老闆不在」＝總機（句子開頭那個人在講話，後面提到的老闆是轉述）。
 *   講到   「跟老闆娘聯絡」「剛跟老闆電訪」「跟財務長約…」；「晚點再跟老闆聯絡」是以後的事，不算。
 *   沒接   「手機不接」「電話沒人接」，而且整則沒有任何人在講話。
 * 對法：老闆娘、負責人、董事長、總經理、執行長、「陳董」「陳總」＝老闆／決策者；財務、會計、出納＝財務／會計；總機、小姐、先生、助理、員工…＝總機／其他人。
 * 「劉小姐」「劉先生」跟這家負責人同姓的算老闆本人。
 * 當面拜訪、賴／簡訊往來的不是接電話，不讀。
 *
 * 只負責讀；要不要按下那顆按鈕（你點過的優先）是 app.js 在管。
 */
(function (root) {
  'use strict';
  const BOSS = '老闆娘|老闆|老板|負責人|董事長|董娘|總經理|執行長|創辦人|[\\u4e00-\\u9fa5]董(?!事)|[陳林黃張李王吳劉蔡楊許鄭謝郭洪曾邱廖賴徐周葉蘇莊呂江何蕭羅高潘簡朱鍾游彭詹胡施沈余盧梁趙顏柯翁魏孫戴范方宋鄧杜傅侯曹薛丁卓馬阮董溫唐藍石蔣田康鄒]總(?![機務公共部是都共])';
  const FIN = '財務長|財務|會計|財會|出納';
  const DESK = '總機|櫃[台檯]|助理|秘書|行政|員工|同事|工讀生|小姐|先生|女生|男生|阿姨|師傅|接電話的人?';
  const P = `(?:${FIN}|${BOSS}|${DESK})`;
  const NAME = '[\\u4e00-\\u9fa5]{0,4}?';
  const SPLIT = /[，,。；;！!？?\n\r()（）]+|\s+/;
  const NOT_CALL = /賴(?!先生|小姐|老闆|董|總)|line|訊息|簡訊|e-?mail|信箱|寄信/i;
  // 以後的事、轉述前面的「再／等…」
  const LATER = /再|晚點|晚一點|下次|明天|明早|後天|改天|之後|到時|屆時|等|要|想|可以|請|幫|應該|試|過幾天/;
  const PASTREF = /之前|以前|上次|上回|昨天?|前天|前幾/;
  const VISIT_RE = /^(?:今天|今日|昨天|昨日|早上|上午|中午|下午|剛剛?|剛才|已經?|有)*\s*(?:跟|和|與|去|到|再次|第.次|陪).{0,12}拜訪|^(?:今天|昨天|早上|上午|下午|剛剛?|已經?|有)*\s*(?:拜訪|親訪|陌訪|陌拜)|到現場|^現場|當面|見到/;
  const NOANS = /(?:手機|電話|市話|專線|分機|撥|打|響).{0,8}?(?:(?:沒有?人?接|未接|不接|無人接)(?![觸案單受洽過])|不通|沒通|關機|語音)|(?:手機|電話)?\s*(?:無人接聽|沒人接聽?|轉語音|語音信箱)|^(?:都|還是|一樣|也)*(?:沒有?接|未接|不接)$/;

  const kindOf = (s) => (new RegExp(FIN).test(s) ? 'fin' : new RegExp(BOSS).test(s) ? 'boss' : 'desk');

  /**
   * @param text 紀錄內容
   * @param owner 這家的負責人姓名（可空白）
   * @returns null｜{ who: 'boss'｜'fin'｜'desk'｜'none', say: 照哪一句判斷的 }
   */
  function read(text, owner) {
    const cs = String(text || '').slice(0, 2000).split(SPLIT).map((x) => x.trim()).filter(Boolean);
    if (!cs.length) return null;
    const own = String(owner || '').replace(/\s/g, '');
    const ownRe = /^[\u4e00-\u9fa5]{2,4}$/.test(own) ? own : '';
    if (cs.slice(0, 2).some((c) => VISIT_RE.test(c) && !/[約再]|時間|電話|電訪|接手機/.test(c))) return null;
    const hits = [];
    const add = (c, i, rank, person) => {
      let who = kindOf(person);
      const m = /([\u4e00-\u9fa5])(?:小姐|先生)$/.exec(person);
      if (who === 'desk' && m) {
        if (ownRe && m[1] === ownRe[0]) who = 'boss';
        // 有姓的小姐、先生，看不出是總機還是管錢的：那則有提到老闆、主管、總機這些「別人」才算其他人，不然留空
        else if (!/總機|櫃|助理|秘書|行政|員工|同事/.test(person) && !/老闆|老板|主管|總機|負責人|keyman|[他她]哥|上頭/i.test(cs.join('，').replace(person, ''))) who = '';
      }
      // 老闆娘：自己在談的算決策者；她在講「老闆不在、老闆在忙」就只是代接，留空
      if (/老闆娘|董娘/.test(person) && /老闆(?!娘).{0,8}(?:不|沒|在|出|忙|外|開會|才|下)/.test(cs.slice(i).join('，').replace(/老闆娘/g, '她'))) who = '';
      hits.push({ rank, i, who, say: c.length > 24 ? `${c.slice(0, 24)}…` : c });
    };
    let miss = null; let spoke = false;
    cs.forEach((c, i) => {
      if (NOT_CALL.test(c) && !/接/.test(c)) return;
      let m;
      // 總機轉接給老闆：接的是後面那個；轉過去沒接、不在的不算
      m = new RegExp(`轉(?:接|到|給)*(?:給|到)?(${NAME}${P}[\\u4e00-\\u9fa5]{0,2}?(?:小姐|先生)?)`).exec(c);
      if (m && !LATER.test(c.slice(0, m.index)) && !/會|把|手機|留|資料|名片/.test(c.slice(0, m.index)) && !/不在|沒接|不接|未接|沒人/.test(`${c.slice(m.index)}${cs[i + 1] || ''}`)) { add(c, i, 3, m[1]); return; }
      if (m && !LATER.test(c.slice(0, m.index)) && /總機|小姐/.test(c.slice(0, m.index))) { add(c, i, 1, '總機'); return; }   // 轉過去沒接到：接的是總機
      m = new RegExp(`(?:他|她|本人|我)就是(${NAME}${P})`).exec(c);
      if (m) { add(c, i, 3, m[1]); return; }
      if (NOANS.test(c) && !PASTREF.test(c)) { if (!miss) miss = c; return; }
      m = new RegExp(`(${NAME}${P}(?:[\\u4e00-\\u9fa5]{1,3}(?:小姐|先生))?)(?:本人|自己|剛好|直接|今天|剛剛|也)*(?:有接|接了|接到?電話|接手機|接起|接的|接聽)`).exec(c);
      if (m && !LATER.test(c.slice(0, m.index)) && !PASTREF.test(c.slice(0, m.index)) && !/不會|不是|沒/.test(`${c.slice(0, m.index)}${m[1]}`) && !/接(?:案|單|洽|受|觸|標|到案)/.test(c.slice(m.index))) { add(c, i, 2, m[1]); return; }
      if (ownRe && new RegExp(`${ownRe}.{0,4}(?:有接|接的|接電話|接手機)`).test(c)) { add(c, i, 2, '負責人'); return; }
      m = new RegExp(`^(?:今天|剛剛?|剛才|早上|下午|電話|打去|打過去)*(${NAME}${P}(?:[\\u4e00-\\u9fa5]{1,3}(?:小姐|先生))?)(?:本人|自己|直接|就|只|口頭)*(?:說|表示|口述|回覆|回說|回答|擋|掛)`).exec(c);
      if (m && !spoke && !/^被|^聽/.test(m[1]) && !PASTREF.test(m[0])) { add(c, i, 1, m[1]); return; }
      m = new RegExp(`(?:跟|和|與|打給|聯絡到?|聯繫到?)(${NAME}${P})(?:有|已|通|剛|用|手機|電話|再次)*(?:聯絡|連絡|聯繫|連繫|電訪|通話|通電話|講|聊|談|討論|約|說)`).exec(c);
      if (m && !LATER.test(c.slice(0, m.index)) && !/^在|(?:看看|試試)$/.test(c) && !PASTREF.test(c.slice(0, m.index)) && !/說(?:要|會|好|可以)?(?:再|晚點)?(?:跟|和|與)/.test(c.slice(0, m.index + 1))) { add(c, i, 1, m[1]); return; }
      if (/說|表示|口述/.test(c)) spoke = true;
    });
    if (hits.some((h) => h.who)) {
      const top = Math.max(...hits.map((h) => h.rank));
      const same = hits.filter((h) => h.rank === top);
      const h = top >= 2 ? same[same.length - 1] : same[0];   // 真的接起來的看最後一個（總機接、後來老闆接），講話的看第一個（後面是轉述）
      return h.who ? { who: h.who, say: h.say } : null;
    }
    if (hits.length) return null;
    if (miss && !spoke) return { who: 'none', say: miss.length > 24 ? `${miss.slice(0, 24)}…` : miss };
    return null;
  }

  const api = { read };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Who = api;
})(typeof window !== 'undefined' ? window : globalThis);
