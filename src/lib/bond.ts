/* 羁绊与记忆。
   - 羁绊只来自真实发生的事：一起记录、当天全部完成、阶段通过、周回顾、聊天。每件事只记一次。
   - 不会因为没完成而减少，也不拿关系催人。
   - “记得的事”由用户自己添加和删除，所有伙伴共用。 */
import { nowIso, uid, type AppUser } from "./http";
import { addDays } from "./time";

export const LEVELS = [
  { at: 0, name: "初识" },
  { at: 40, name: "熟悉" },
  { at: 120, name: "默契" },
  { at: 260, name: "信赖" },
  { at: 480, name: "知己" },
];

export async function award(db: D1Database, user: AppUser, kind: string, ref: string, xp: number, date: string, title: string | null = null) {
  await db.prepare("INSERT OR IGNORE INTO bond_events(id,user_id,companion_id,kind,ref,xp,title,date,created_at) VALUES(?,?,?,?,?,?,?,?,?)")
    .bind(uid("bnd"), user.id, user.companionId, kind, ref, xp, title, date, nowIso()).run();
}

type DayRow = { date: string; progress: number; target: number; light_target: number | null; use_light: number; skipped: number };
const rowDone = (r: DayRow) => !r.skipped && r.progress >= (r.use_light && r.light_target ? r.light_target : r.target);

/** 记录之后调用：第一次记录、当天全部完成、连续三天。 */
export async function awardDay(db: D1Database, user: AppUser, goalId: string, date: string) {
  const rows = (await db.prepare("SELECT date,progress,target,light_target,use_light,skipped FROM daily_tasks WHERE user_id=? AND goal_id=? AND date>=? AND date<=?")
    .bind(user.id, goalId, addDays(date, -2), date).all<DayRow>()).results;
  const restDays = new Set((await db.prepare("SELECT date FROM days WHERE user_id=? AND goal_id=? AND date>=? AND mode='rest'").bind(user.id, goalId, addDays(date, -2)).all<{ date: string }>()).results.map(r => r.date));
  const on = (d: string) => rows.filter(r => r.date === d);
  const allDone = (d: string) => !restDays.has(d) && on(d).length > 0 && on(d).filter(r => !r.skipped).length > 0 && on(d).every(r => r.skipped || rowDone(r));
  if (on(date).some(r => r.progress > 0)) {
    await award(db, user, "record", date, 6, date);
    await award(db, user, "firstRecord", "once", 0, date, "第一次一起记录");
  }
  if (allDone(date)) {
    await award(db, user, "allDone", date, 10, date);
    await award(db, user, "firstAll", "once", 0, date, "第一次，当天的事全部完成");
    if (allDone(addDays(date, -1)) && allDone(addDays(date, -2))) await award(db, user, "streak3", date, 15, date, "连续三天，全部完成");
  }
}

export async function bondView(db: D1Database, user: AppUser) {
  const sum = await db.prepare("SELECT COALESCE(SUM(xp),0) AS xp, MIN(date) AS since FROM bond_events WHERE user_id=? AND companion_id=?").bind(user.id, user.companionId).first<{ xp: number; since: string | null }>();
  const xp = sum?.xp || 0, idx = LEVELS.reduce((a, l, i) => (xp >= l.at ? i : a), 0), next = LEVELS[idx + 1];
  const moments = (await db.prepare("SELECT title, date FROM bond_events WHERE user_id=? AND companion_id=? AND title IS NOT NULL ORDER BY created_at DESC LIMIT 12").bind(user.id, user.companionId).all<{ title: string; date: string }>()).results;
  return { xp, level: idx + 1, name: LEVELS[idx].name, from: LEVELS[idx].at, next: next ? next.at : null, nextName: next ? next.name : null, since: sum?.since || null, moments };
}

export async function memoryList(db: D1Database, user: AppUser) {
  return (await db.prepare("SELECT id, text, created_at FROM memories WHERE user_id=? ORDER BY created_at DESC LIMIT 30").bind(user.id).all<{ id: string; text: string; created_at: string }>()).results;
}
