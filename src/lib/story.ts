/* 伙伴“这周的事”：每周给当前伙伴生成一段新的 4 拍小事，避免手写内容两周一轮。
   - 只在 GET /api/state（用户打开页面）时触发，同一用户、伙伴、周只生成一次；失败这周就用手写内容，不再重试。
   - 生成在后台跑，页面不等。这张表出任何问题都只退回手写内容，不影响页面。 */
import { aiSource, generateStory } from "./ai";
import { ApiError, type AppUser, type Env, nowIso, uid } from "./http";
import { handArc, hash, soulOf, type Arc } from "./persona";
import { addDays, daysBetween, todayIn, weekStart } from "./time";

/** 换伙伴再打开也会生成，但每人每周最多这么多次 */
const WEEK_CAP = 2;
/** Workers 的 waitUntil 只保证响应后约 30 秒，要赶在这之前记下结果 */
const DEADLINE_MS = 25_000;
/** 超过这个时间还在 pending，说明后台任务没跑完，前端不用再等 */
const PENDING_MS = 60_000;

/** 规划 Workflow 的温度很低，不给方向就会几周都写同一类事。方向由代码轮换，不用改 Dify。 */
const ANGLES = ["一个第一次见的人找上门", "别人托 TA 办一件事", "一样东西寄错、弄丢或多出来了", "一个很久没联系的熟人", "一次出门，去了平时不去的地方", "隔壁或同行闹出的一件事", "一个临时的邀请或小活动", "一个小孩或老人说的一句话"];

type Row = { title: string; beats_json: string; status: string; created_at: string };
const toArc = (r: { title: string; beats_json: string }): Arc => ({ title: r.title, beats: JSON.parse(r.beats_json) });

export async function loadStory(db: D1Database, user: AppUser, date: string): Promise<{ arc: Arc | null; pending: boolean }> {
  try {
    const r = await db.prepare("SELECT title, beats_json, status, created_at FROM companion_stories WHERE user_id=? AND companion_id=? AND week_start=?").bind(user.id, user.companionId, weekStart(date)).first<Row>();
    if (!r) return { arc: null, pending: false };
    return { arc: r.status === "ready" ? toArc(r) : null, pending: r.status === "pending" && Date.now() - Date.parse(r.created_at) < PENDING_MS };
  } catch (e) { console.warn("[dayup] story read failed", String(e)); return { arc: null, pending: false }; }
}

/** 这周该生成就占一行并返回要在后台跑的任务；不该生成返回 null。占位靠唯一索引，同时打开多个页面也只有一个请求拿到。 */
export async function claimStory(env: Env, user: AppUser): Promise<(() => Promise<void>) | null> {
  if (aiSource(env) === "mock") return null;
  const db = env.DB, id = user.companionId, week = weekStart(todayIn(user.tz));
  try {
    const rows = (await db.prepare("SELECT companion_id FROM companion_stories WHERE user_id=? AND week_start=?").bind(user.id, week).all<{ companion_id: string }>()).results;
    if (rows.length >= WEEK_CAP || rows.some(r => r.companion_id === id)) return null;
    // 还没建目标的人在走引导，还没真正见到伙伴
    if (!await db.prepare("SELECT 1 FROM goals WHERE user_id=? AND status='active' LIMIT 1").bind(user.id).first()) return null;
    const rowId = uid("sty");
    const put = await db.prepare("INSERT OR IGNORE INTO companion_stories(id,user_id,companion_id,week_start,created_at) VALUES(?,?,?,?,?)").bind(rowId, user.id, id, week, nowIso()).run();
    if (!put.meta.changes) return null;
    return () => fillStory(env, user, id, week, rowId);
  } catch (e) { console.warn("[dayup] story claim failed", String(e)); return null; }
}

async function fillStory(env: Env, user: AppUser, id: string, week: string, rowId: string) {
  const db = env.DB;
  let timer!: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error("deadline")), DEADLINE_MS); });
  try {
    const input = await storyInput(db, user, id, week);
    const arc = await Promise.race([generateStory(env, user.id, input), late]);
    await db.prepare("UPDATE companion_stories SET title=?, beats_json=?, status='ready' WHERE id=?").bind(arc.title, JSON.stringify(arc.beats), rowId).run();
  } catch (e) {
    console.warn("[dayup] story generation failed", id, e instanceof ApiError ? `${e.code} ${e.message}` : String(e));
    // 被限流时模型没有被调用，放掉占位，下次打开再试；其他失败这周就用手写内容
    if (e instanceof ApiError && e.code === "AI_RATE_LIMITED") await db.prepare("DELETE FROM companion_stories WHERE id=?").bind(rowId).run();
    else await db.prepare("UPDATE companion_stories SET status='failed' WHERE id=?").bind(rowId).run();
  } finally { clearTimeout(timer); }
}

/** 要避开的标题：TA 最近生成过的 + 手写的（失败时可能退回去）。大约四周接一次之前的事。 */
async function storyInput(db: D1Database, user: AppUser, id: string, week: string) {
  const rows = (await db.prepare("SELECT title, beats_json FROM companion_stories WHERE user_id=? AND companion_id=? AND status='ready' AND week_start<? ORDER BY week_start DESC LIMIT 4").bind(user.id, id, week).all<{ title: string; beats_json: string }>()).results;
  const last = rows[0] ? toArc(rows[0]) : handArc(user.id, id, addDays(week, -7));
  const avoid = [...new Set([...rows.map(r => r.title), last.title, ...soulOf(id).arcs.map(a => a.title)])];
  const sequel = hash(user.id + id + week) % 4 === 0 ? { title: last.title, ending: last.beats[3][2] } : null;
  const angle = sequel ? null : ANGLES[(hash(user.id + id) + Math.floor(daysBetween("2026-01-05", week) / 7)) % ANGLES.length];
  return { id, weekOf: week, angle, avoid, endings: rows.map(r => toArc(r).beats[3][2]), sequel };
}
