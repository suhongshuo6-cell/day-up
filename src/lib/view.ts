/* 读取账号数据，按需排出当天的事（每天 3 或 5 件），并组装成前端使用的视图（字段与原型 data.js 中的目标对象一致）。 */
import { bondView, memoryList } from "./bond";
import { character, personalityOf } from "./companions";
import type { AppUser, Env } from "./http";
import { nowIso, uid } from "./http";
import type { TaskT } from "./ai";
import { aiSource, onDay } from "./ai";
import { dayState } from "./persona";
import { rhythmView } from "./rhythm";
import { loadStory } from "./story";
import { pushConfigured } from "./webpush";
import { addDays, daysBetween, hourIn, md, mdCn, todayIn, weekday, weekStart, wkCn, ymdCn, WEEKDAY_CN } from "./time";

export type GoalRow = { restart_from: string | null; restart_until: string | null; id: string; user_id: string; title: string; short: string; type: string; outcome: string; start_text: string; budget_minutes: number; weeks: number; start_date: string; deadline: string; metric_name: string; metric_unit: string; metric_target: number; metric_start: number | null; basis: string; caution: string; source: string };
export type StageRow = { id: string; idx: number; title: string; criterion: string; planned_days: number; status: string; started_on: string | null; done_on: string | null; evidence: string | null; feel: string | null; expect: number | null; tasks_json: string };
export type TaskRow = { id: string; date: string; slot: number; stage_id: string; title: string; why: string; kind: string; target: number; unit: string; light_title: string | null; light_target: number | null; progress: number; use_light: number; skipped: number; note: string };
export type AdjRow = { effective_from: string; weekdays_json: string; slot: number; title: string; target: number; unit: string; kind: string; active: number };

export const activeGoal = (db: D1Database, userId: string) =>
  db.prepare("SELECT * FROM goals WHERE user_id=? AND status='active' ORDER BY created_at DESC LIMIT 1").bind(userId).first<GoalRow>();
export const loadStages = async (db: D1Database, goalId: string) =>
  (await db.prepare("SELECT * FROM stages WHERE goal_id=? ORDER BY idx").bind(goalId).all<StageRow>()).results;
export const loadAdjustments = async (db: D1Database, goalId: string) =>
  (await db.prepare("SELECT * FROM adjustments WHERE goal_id=? AND active=1 ORDER BY created_at").bind(goalId).all<AdjRow>()).results;
export const template = (s: StageRow): TaskT[] => JSON.parse(s.tasks_json);
export const currentStage = (stages: StageRow[]) => stages.find(s => s.status === "current") || stages[stages.length - 1];

/** 某天应当排出的事：当前阶段模板（按星期几选训练日或恢复日版本）+ 已确认的调整。 */
export function plannedFor(stage: StageRow, adjs: AdjRow[], date: string): TaskT[] {
  const wd = weekday(date);
  const tasks = template(stage).map(t => { const { days, off, ...x } = onDay(t, wd); return x; });
  for (const a of adjs) {
    if (!a.active || a.effective_from > date || !JSON.parse(a.weekdays_json).includes(weekday(date))) continue;
    const t = tasks[a.slot - 1]; if (!t) continue;
    const isLight = t.light && t.light.title === a.title;
    tasks[a.slot - 1] = { ...t, title: a.title, target: a.target, unit: a.unit, kind: a.kind as TaskT["kind"], light: isLight ? null : t.light && t.light.target < a.target ? t.light : null };
  }
  return tasks;
}

/** 当天第一次打开时，把计划写成当天的事。之后的调整只影响还没排出的日子。 */
export async function ensureDay(db: D1Database, user: AppUser, goal: GoalRow, stages: StageRow[], date: string) {
  const has = await db.prepare("SELECT COUNT(*) AS n FROM daily_tasks WHERE user_id=? AND goal_id=? AND date=?").bind(user.id, goal.id, date).first<{ n: number }>();
  if (has?.n) return;
  const stage = currentStage(stages);
  const tasks = plannedFor(stage, await loadAdjustments(db, goal.id), date);
  const now = nowIso();
  // 断档回来选了“重启三天”：这几天只排前两件，都用轻量版，其余跳过不记欠账
  const restart = !!goal.restart_from && !!goal.restart_until && goal.restart_from <= date && date <= goal.restart_until;
  await db.batch(tasks.map((t, i) => db.prepare(
    "INSERT OR IGNORE INTO daily_tasks(id,user_id,goal_id,stage_id,date,slot,title,why,kind,target,unit,light_title,light_target,progress,use_light,skipped,note,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,0,?,?,'',?)",
  ).bind(uid("dt"), user.id, goal.id, stage.id, date, i + 1, t.title, t.why, t.kind, t.target, t.unit, t.light?.title ?? null, t.light?.target ?? null, restart && i < 2 && t.light ? 1 : 0, restart && i >= 2 ? 1 : 0, now)));
}

export const effTarget = (r: TaskRow) => (r.use_light && r.light_title ? r.light_target ?? r.target : r.target);
export const isDone = (r: TaskRow) => !r.skipped && r.progress >= effTarget(r);
function cellState(r: TaskRow | undefined, mode: string, isToday: boolean) {
  if (!r) return "miss";
  if (mode === "rest" || r.skipped) return "rest";
  if (isDone(r)) return "done";
  if (r.progress > 0) return "part";
  return isToday ? "now" : "miss";
}

export async function buildState(env: Env, user: AppUser) {
  const db = env.DB;
  const today = todayIn(user.tz), todayIdx = weekday(today), ws = weekStart(today);
  const cal = {
    today, todayIdx, hour: hourIn(user.tz),
    dates: Array.from({ length: 7 }, (_, i) => Number(addDays(ws, i).slice(8, 10))),
    weekLabel: `${md(ws)} – ${md(addDays(ws, 6))}`, dateLabel: `${mdCn(today)} · ${wkCn(today)}`,
  };
  const story = await loadStory(db, user, today);
  const companion = {
    id: user.companionId, rel: user.rel, remind: user.remind, personality: personalityOf(character(user.companionId), user.personality), memoryOn: user.memoryOn,
    spice: user.spice, today: dayState(user.id, user.companionId, today, cal.hour, story.arc), storyPending: story.pending,
    bond: await bondView(db, user), memories: (await memoryList(db, user)).map(m => ({ id: m.id, text: m.text })),
    threads: user.memoryOn ? (await db.prepare("SELECT id, label, text, due_date FROM threads WHERE user_id=? AND status='open' AND due_date>=? ORDER BY due_date LIMIT 6").bind(user.id, today).all<{ id: string; label: string; text: string; due_date: string }>()).results.map(t => ({ id: t.id, label: t.label, text: t.text, due: mdCn(t.due_date) })) : [],
  };
  const devices = (await db.prepare("SELECT COUNT(*) AS n FROM push_subscriptions WHERE user_id=?").bind(user.id).first<{ n: number }>())?.n || 0;
  const push = { ready: pushConfigured(env), key: env.VAPID_PUBLIC_KEY || "", muted: user.pushMuted, off: user.pushOff, devices };
  const base = { user: { id: user.id, email: user.email, name: user.name, adult: user.adult }, companion, cal, push, aiSource: aiSource(env) };
  const goal = await activeGoal(db, user.id);
  if (!goal) return { ...base, goal: null };

  const stages = await loadStages(db, goal.id);
  const adjs = await loadAdjustments(db, goal.id);
  if (goal.start_date <= today) await ensureDay(db, user, goal, stages, today);

  const heatWeeks = Math.min(goal.weeks, 12), heatStart = weekStart(goal.start_date);
  const from = heatStart < ws ? heatStart : ws;
  const rows = (await db.prepare("SELECT * FROM daily_tasks WHERE user_id=? AND goal_id=? AND date>=? AND date<=? ORDER BY date, slot").bind(user.id, goal.id, from, today).all<TaskRow>()).results;
  const modes = new Map((await db.prepare("SELECT date, mode FROM days WHERE user_id=? AND goal_id=? AND date>=?").bind(user.id, goal.id, from).all<{ date: string; mode: string }>()).results.map(r => [r.date, r.mode]));
  const byDate = new Map<string, TaskRow[]>();
  for (const r of rows) (byDate.get(r.date) || byDate.set(r.date, []).get(r.date)!).push(r);

  const cur = currentStage(stages), curIdx = stages.indexOf(cur);
  const todayRows = byDate.get(today) || [];
  const n = todayRows.length || template(cur).length, slots = Array.from({ length: n }, (_, i) => i + 1), fill = (v: string) => slots.map(() => v);
  const mode = modes.get(today) || "normal";

  // 本周：已过去的日子看记录，今天和以后看计划
  const weekStatus: string[][] = [], weekPlan: string[][] = [];
  for (let i = 0; i < 7; i++) {
    const d = addDays(ws, i), dayRows = byDate.get(d);
    if (i < todayIdx) weekStatus.push(d < goal.start_date ? fill("plan") : (dayRows?.length ? dayRows.map(r => r.slot) : slots).map(sl => cellState(dayRows?.find(r => r.slot === sl), modes.get(d) || "normal", false)));
    weekPlan.push(dayRows?.length ? dayRows.map(r => r.title) : d < goal.start_date ? fill("—") : plannedFor(cur, adjs, d).map(t => t.title));
  }
  // 坚持热力图：从目标开始那周起，每格是当天完成的比例（0–1），未到的日子为 -1
  const heat = Array.from({ length: heatWeeks }, (_, w) => Array.from({ length: 7 }, (_, d) => {
    const date = addDays(heatStart, w * 7 + d);
    if (date < goal.start_date || date > today) return -1;
    const list = byDate.get(date) || [];
    return list.length ? Math.round(list.filter(isDone).length / list.length * 100) / 100 : 0;
  }));

  const metrics = (await db.prepare("SELECT date, value FROM metric_records WHERE user_id=? AND goal_id=? ORDER BY date, created_at").bind(user.id, goal.id).all<{ date: string; value: number }>()).results;
  const points: [string, number][] = [
    ...(goal.metric_start != null ? [[md(goal.start_date), goal.metric_start] as [string, number]] : []),
    ...metrics.map(m => [m.date === today ? "今天" : md(m.date), m.value] as [string, number]),
  ];

  const day = Math.max(1, daysBetween(goal.start_date, today) + 1), days = goal.weeks * 7;
  const stageDay = cur.started_on ? Math.max(1, daysBetween(cur.started_on, today) + 1) : 1;
  const next = stages[curIdx + 1];

  const reviewRow = await db.prepare("SELECT * FROM reviews WHERE user_id=? AND goal_id=? AND week_start=?").bind(user.id, goal.id, ws).first<any>();
  const weekRows = rows.filter(r => r.date >= ws);
  const perTask = slots.map(sl => {
    const rs = weekRows.filter(r => r.slot === sl && modes.get(r.date) !== "rest" && !r.skipped);
    return [todayRows.find(r => r.slot === sl)?.title || template(cur)[sl - 1]?.title || `第 ${sl} 件`, rs.filter(isDone).length, Math.max(rs.length, 1)];
  });
  const lastMetric = metrics[metrics.length - 1];
  const result = points.length >= 2 && lastMetric ? `${goal.metric_name} ${points[0][1]} → ${points[points.length - 1][1]} ${goal.metric_unit}（${mdCn(lastMetric.date)}你记录）` : null;

  const msgs = (await db.prepare("SELECT * FROM (SELECT * FROM messages WHERE user_id=? AND companion_id=? ORDER BY created_at DESC LIMIT 60) ORDER BY created_at").bind(user.id, user.companionId).all<any>()).results;
  const adjustedSoon = adjs.some(a => a.effective_from > today);
  const rhythm = goal.start_date <= today ? await rhythmView(db, user, goal, today, todayRows) : null;

  return {
    ...base,
    goal: {
      id: goal.id, title: goal.title, short: goal.short, type: goal.type, outcome: goal.outcome, start: goal.start_text,
      budget: `每天约 ${goal.budget_minutes} 分钟`, count: n, basis: goal.basis, caution: goal.caution, deadline: ymdCn(goal.deadline), startDate: mdCn(goal.start_date),
      week: Math.min(goal.weeks, Math.ceil(day / 7)), weeks: goal.weeks, day: Math.min(day, days), days, source: goal.source,
      metric: { name: goal.metric_name, unit: goal.metric_unit, target: goal.metric_target, points },
      stages: stages.map(s => ({ title: s.title, criterion: s.criterion, status: s.status, days: s.planned_days, expect: s.expect, ...(s.status === "current" ? { day: stageDay } : {}), ...(s.status === "done" ? { result: `${s.evidence || "已提交成果"} · ${s.done_on ? mdCn(s.done_on) : ""}确认` } : {}) })),
      nextStage: next ? { title: next.title, criterion: next.criterion, tasks: template(next).map(t => t.days && t.off ? `${t.title}（${t.days.map(d => "一二三四五六日"[d]).join("")}）/ 其余天 ${t.off.title}` : t.title) } : null,
      tasks: todayRows.map(r => ({ id: `t${r.slot}`, title: r.title, why: r.why, kind: r.kind, target: r.target, unit: r.unit, light: r.light_title ? { title: r.light_title, target: r.light_target } : null, progress: r.progress })),
      weekPlan, weekStatus, heat,
      review: { perTask, result, ...(reviewRow ? { finding: reviewRow.finding, change: reviewRow.change_text, letter: reviewRow.letter, status: reviewRow.status, source: reviewRow.source } : {}) },
    },
    taskState: todayRows.map(r => ({ id: `t${r.slot}`, progress: r.progress, light: !!r.use_light, skip: !!r.skipped, note: r.note })),
    mode, adopted: reviewRow?.status === "adopted", adjusted: adjustedSoon, rhythm,
    chat: msgs.map(m => ({ id: m.id, f: m.role === "user" ? "u" : "c", t: m.text, at: m.created_at, kind: m.kind, ...(m.mood ? { mood: m.mood } : {}), ...(m.source && !m.source.startsWith("invite:") ? { src: m.source } : {}), ...(m.card_slot ? { card: `t${m.card_slot}` } : {}), ...(m.opts_json ? { opts: JSON.parse(m.opts_json) } : {}) })),
    weekdayNames: WEEKDAY_CN,
  };
}
