/* 伙伴主动开口：读取判断需要的数据、生成消息并存进对话。规则在 invite.ts，这里不依赖请求上下文，页面拉取和定时扫描都走这一份。 */
import { generateInvite, type InviteReason } from "./ai";
import { bondView } from "./bond";
import { nowIso, uid, type AppUser, type Env } from "./http";
import { inviteOpen, inviteReason, nagging, pushDue, threadReady, type RecentMsg } from "./invite";
import { dayState, fill, soulOf, type DayState } from "./persona";
import { loadStory } from "./story";
import { addDays, hourIn, minuteIn, todayIn } from "./time";
import { activeGoal, currentStage, effTarget, ensureDay, isDone, loadAdjustments, loadStages, plannedFor, type GoalRow, type StageRow, type TaskRow } from "./view";

export type MsgExtra = { source?: string; kind?: string; card?: number | null; opts?: string | null; at?: string; mood?: string | null };
export const insertMsg = (db: D1Database, user: AppUser, role: string, text: string, extra: MsgExtra = {}) =>
  db.prepare("INSERT INTO messages(id,user_id,companion_id,role,text,source,card_slot,opts_json,kind,mood,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)")
    .bind(uid("msg"), user.id, user.companionId, role, text, extra.source || "", extra.card ?? null, extra.opts ?? null, extra.kind || "chat", extra.mood ?? null, extra.at || nowIso());

/** 今天排了什么，但不写库。用户没打开的日子不留任务行，否则定时扫描会让这些日子在周回顾里变成“排了没做”。 */
async function peekRows(db: D1Database, user: AppUser, goal: GoalRow, stages: StageRow[], date: string) {
  const rows = (await db.prepare("SELECT * FROM daily_tasks WHERE user_id=? AND goal_id=? AND date=? ORDER BY slot").bind(user.id, goal.id, date).all<TaskRow>()).results;
  if (rows.length) return rows;
  const stage = currentStage(stages), restart = !!goal.restart_from && !!goal.restart_until && goal.restart_from <= date && date <= goal.restart_until;
  return plannedFor(stage, await loadAdjustments(db, goal.id), date).map((t, i) => ({ id: "", date, slot: i + 1, stage_id: stage.id, title: t.title, why: t.why, kind: t.kind, target: t.target, unit: t.unit, light_title: t.light?.title ?? null, light_target: t.light?.target ?? null, progress: 0, use_light: restart && i < 2 && t.light ? 1 : 0, skipped: restart && i >= 2 ? 1 : 0, note: "" }) as TaskRow);
}

/** 今天的情况：给伙伴看的摘要，以及下一件没做完的事。readOnly 给用户不在场的定时扫描用。 */
export async function todaySummary(db: D1Database, user: AppUser, { readOnly = false } = {}) {
  const date = todayIn(user.tz), goal = await activeGoal(db, user.id);
  if (!goal || goal.start_date > date) return { ctx: null, next: null as TaskRow | null, mode: "normal" };
  const stages = await loadStages(db, goal.id);
  if (!readOnly) await ensureDay(db, user, goal, stages, date);
  const rows = readOnly ? await peekRows(db, user, goal, stages, date) : (await db.prepare("SELECT * FROM daily_tasks WHERE user_id=? AND goal_id=? AND date=? ORDER BY slot").bind(user.id, goal.id, date).all<TaskRow>()).results;
  const mode = (await db.prepare("SELECT mode FROM days WHERE user_id=? AND goal_id=? AND date=?").bind(user.id, goal.id, date).first<{ mode: string }>())?.mode || "normal";
  const next = mode === "rest" ? null : rows.find(r => !r.skipped && !isDone(r)) || null;
  const title = (r: TaskRow) => (r.use_light && r.light_title ? r.light_title : r.title);
  return {
    mode, next,
    ctx: { goal: goal.title, outcome: goal.outcome, stage: currentStage(stages).title, dayMode: mode, date, tasks: rows.map(r => ({ title: title(r), done: isDone(r), progress: r.progress, target: effTarget(r), unit: r.unit, skipped: !!r.skipped, note: r.note })), doneCount: rows.filter(isDone).length, nextTask: next ? title(next) : null },
  };
}

export async function companionInputs(db: D1Database, user: AppUser) {
  const history = (await db.prepare("SELECT role, text, created_at, kind FROM messages WHERE user_id=? AND companion_id=? ORDER BY created_at DESC LIMIT 30").bind(user.id, user.companionId).all<{ role: string; text: string; created_at: string; kind: string }>()).results.reverse();
  const memories = user.memoryOn ? (await db.prepare("SELECT text FROM memories WHERE user_id=? ORDER BY created_at DESC LIMIT 15").bind(user.id).all<{ text: string }>()).results.map(r => r.text).reverse() : [];
  const date = todayIn(user.tz), level = (await bondView(db, user)).level;
  const life = dayState(user.id, user.companionId, date, hourIn(user.tz), (await loadStory(db, user, date)).arc);
  const open = user.memoryOn ? (await db.prepare("SELECT label, due_date FROM threads WHERE user_id=? AND due_date>=? AND due_date<=? ORDER BY due_date LIMIT 5").bind(user.id, addDays(date, -3), addDays(date, 7)).all<{ label: string; due_date: string }>()).results : [];
  const threads = open.map(t => ({ label: t.label, when: t.due_date === date ? "今天" : t.due_date < date ? "前几天" : `${t.due_date.slice(5)}` }));
  return { history, memories, life, level, threads };
}

export type InvitePick = { reason: InviteReason; thread?: { id: string; label: string; text: string; before: boolean } };

/** 现在该不该开口、说哪一类。scheduled：定时扫描，用户不在场，不写今天的任务行，也不卡点发。 */
export async function findInvite(db: D1Database, user: AppUser, { scheduled = false, off, now = new Date() }: { scheduled?: boolean; off?: readonly string[]; now?: Date } = {}): Promise<InvitePick | null> {
  const hour = hourIn(user.tz, now), date = todayIn(user.tz, now);
  const recent = (await db.prepare("SELECT role, kind, source, created_at FROM messages WHERE user_id=? AND companion_id=? ORDER BY created_at DESC LIMIT 40").bind(user.id, user.companionId).all<RecentMsg>()).results;
  const base = { remind: user.remind, hour, date, tz: user.tz, recent, now: now.getTime() };
  if (!inviteOpen({ ...base, quietDate: user.quietDate })) return null;
  const lastRecord = (await db.prepare("SELECT MAX(updated_at) AS t FROM daily_tasks WHERE user_id=? AND progress>0").bind(user.id).first<{ t: string | null }>())?.t;
  // TA 说过的事到日子了：优先问这个，这比任何早安都更像朋友
  let thread: InvitePick["thread"];
  if (user.memoryOn) {
    const t = await db.prepare("SELECT id, label, text, due_date FROM threads WHERE user_id=? AND status='open' AND due_date<=? AND due_date>=? ORDER BY due_date DESC LIMIT 1").bind(user.id, date, addDays(date, -3)).first<{ id: string; label: string; text: string; due_date: string }>();
    if (t && threadReady(t, date, hour)) thread = { id: t.id, label: t.label, text: t.text, before: t.due_date === date && hour < 12 };
  }
  const { next, mode } = await todaySummary(db, user, { readOnly: scheduled });
  const reason = inviteReason({ ...base, thread: !!thread, hasNext: !!next, mode, lastRecord, off });
  if (!reason || (scheduled && !pushDue(user.id, date, reason, minuteIn(user.tz, now)))) return null;
  return { reason, ...(reason === "thread" ? { thread } : {}) };
}

/** 模型不可用、或写出来的话越线时用：只说 TA 自己的日子，或者一句可以拒绝的邀请。 */
function safeLine(user: AppUser, pick: InvitePick, life: DayState, task: { title: string } | null) {
  const { reason, thread } = pick;
  if (thread) return thread.before ? `今天${thread.label}对吧\n我这边${life.doing} 你去吧` : `那个${thread.label}\n后来怎么样了`;
  if (reason === "morning") return `${fill(soulOf(user.companionId).lines.greet, { n: user.name })}\n${life.note}`;
  if (reason === "task" && task) return `今天还有「${task.title}」\n想做的话 先来两分钟`;
  return life.note;
}

/** 生成并存下这条消息。两边同时走到这里时只有一边能拿到锁，另一边返回 null。 */
export async function createInvite(env: Env, user: AppUser, pick: InvitePick, { pushed = false } = {}) {
  const db = env.DB, at = nowIso();
  const claimed = await db.prepare("UPDATE users SET invite_lock=? WHERE id=? AND (invite_lock IS NULL OR invite_lock<?)").bind(at, user.id, new Date(Date.now() - 120_000).toISOString()).run();
  if (!claimed.meta.changes) return null;
  const { reason, thread } = pick;
  const [{ ctx, next }, inputs] = await Promise.all([todaySummary(db, user, { readOnly: pushed }), companionInputs(db, user)]);
  const task = next ? { title: next.use_light && next.light_title ? next.light_title : next.title, target: effTarget(next), unit: next.unit, progress: next.progress } : null;
  let text: string;
  try { text = await generateInvite(env, { user, reason, task: reason === "task" ? task : null, today: ctx, thread, pushed, ...inputs }); }
  catch (e) { console.error("invite generate failed", e); text = ""; }
  if (!text || nagging(text)) text = safeLine(user, pick, inputs.life, task);
  await insertMsg(db, user, "companion", text, { kind: "invite", source: `invite:${reason}` }).run();
  if (thread) await db.prepare("UPDATE threads SET status='asked' WHERE id=?").bind(thread.id).run();
  return { text, reason, thread: !!thread, life: inputs.life };
}
