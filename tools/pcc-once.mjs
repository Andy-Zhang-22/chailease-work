/* 標案一天只要完整跑完一次（版本 715）。
 * 使用者 2026/12/28 對「第一次跑成功，第二次就跳過」回「好」：每天早上手動觸發一次、GitHub 排程又跑一次，
 * 第二次重抓同一天、接著算近年得標金額，把歐噴金鑰當天的額度用完。
 * 今天（台灣時間）同一個分支上有哪一次「完整跑完」就跳過；失敗、沒抓齊、查不到紀錄都照跑。
 * 「完整跑完」＝那次有做到 DONE_STEP 這一步（fetch-pcc.yml 裡條件都過才會做）。跳過的那次沒有這一步，不會被當成跑完。 */
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

export const DONE_STEP = '今天的標案完整跑完';

const twDay = (ms) => new Date(ms + 8 * 3600000).toISOString().slice(0, 10);

/** 今天、同分支、已經成功結束的執行（不含自己） */
export function todaysRuns(runs, { now, branch, self }) {
  return (runs || []).filter((r) => r.conclusion === 'success' && r.head_branch === branch && String(r.id) !== String(self)
    && twDay(Date.parse(r.created_at)) === twDay(now));
}

export const finished = (jobs) => (jobs || []).some((j) => (j.steps || []).some((s) => s.name === DONE_STEP && s.conclusion === 'success'));

export async function shouldSkip(get, opts) {
  try {
    const { workflow_runs: runs } = await get('/actions/workflows/fetch-pcc.yml/runs?per_page=20');
    for (const r of todaysRuns(runs, opts)) {
      const { jobs } = await get(`/actions/runs/${r.id}/jobs`);
      if (finished(jobs)) return { skip: true, note: '今天已經完整跑完一次，這次跳過（額度留給別的資料）' };
    }
    return { skip: false, note: '今天還沒有完整跑完的，照跑' };
  } catch (e) { return { skip: false, note: `查不到今天的執行紀錄（${e.message}），照跑` }; }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { GITHUB_REPOSITORY, GITHUB_REF_NAME, GITHUB_RUN_ID, GITHUB_TOKEN, GITHUB_OUTPUT } = process.env;
  const get = async (p) => {
    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPOSITORY}${p}`, {
      headers: { Authorization: `Bearer ${GITHUB_TOKEN}`, Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  };
  const r = await shouldSkip(get, { now: Date.now(), branch: GITHUB_REF_NAME, self: GITHUB_RUN_ID });
  console.log(r.note);
  if (GITHUB_OUTPUT) fs.appendFileSync(GITHUB_OUTPUT, `skip=${r.skip ? 'yes' : 'no'}\n`);
}
