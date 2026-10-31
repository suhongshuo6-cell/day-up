/* Day UP V3 · Cloudflare Worker 入口。/api/* 由这里处理，其余路径由静态资源（public/）提供。
   改动数据的接口都返回最新的完整视图（与 GET /api/state 相同），前端直接用它刷新，避免两边状态不一致。 */
import { Hono } from "hono";
import { ApiError, body, type Ctx, type HonoEnv, nowIso, num, oneOf, str, uid } from "./lib/http";
import { createSession, currentUser, destroySession, hashPassword, limit, requireUser, sameOrigin, toUser, USER_COLS, type UserRow, verifyPassword } from "./lib/auth";
import { aiSource, COUNTS, generateAdjust, generateChat, generateInvite, generatePlan, generateRecount, generateReview, type ChangeT, type HistoryRow, type InviteReason, type PlanT, type ReviewFacts } from "./lib/ai";
import { character, COMPANION_IDS, INITIATIVES, PERSONALITY_IDS, RELS } from "./lib/companions";
import { award, awardDay } from "./lib/bond";
import { activeGoal, buildState, currentStage, effTarget, ensureDay, isDone, loadStages, template, type TaskRow } from "./lib/view";
import { addDays, hourIn, todayIn, weekStart, wkCn } from "./lib/time";

const app = new Hono<HonoEnv>().basePath("/api");

app.onError((err, c) => {
  if (err instanceof ApiError) return c.json({ error: { code: err.code, message: err.message } }, err.status as any);
  console.error(err);
  return c.json({ error: { code: "SERVER_ERROR", message: "服务器出了点问题，请稍后重试。" } }, 500);
});
app.use("*", sameOrigin);

const state = async (c: Ctx) => c.json(await buildState(c.env, c.get("user")));
const ip = (c: Ctx) => c.req.header("cf-connecting-ip") || "local";
const today = (c: Ctx) => todayIn(c.get("user").tz);

/* ---------- 账号 ---------- */
app.post("/auth/register", async c => {
  const b = await body(c);
  const email = str(b.email, "邮箱", 120).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiError(400, "INVALID_EMAIL", "邮箱格式不正确。");
  const password = str(b.password, "密码", 72, { min: 8 });
  const name = str(b.name, "称呼", 20, { optional: true }) || email.split("@")[0].slice(0, 20);
  let tz = typeof b.tz === "string" ? b.tz : "Asia/Shanghai";
  try { new Intl.DateTimeFormat("en", { timeZone: tz }); } catch { tz = "Asia/Shanghai"; }
  await limit(c, `reg:${ip(c)}`, 10, 60);
  if (await c.env.DB.prepare("SELECT 1 FROM users WHERE email=?").bind(email).first()) throw new ApiError(409, "EMAIL_TAKEN", "这个邮箱已经注册过了，请直接登录。");
  const { hash, salt } = await hashPassword(password);
  const id = uid("usr");
  await c.env.DB.prepare("INSERT INTO users(id,email,name,pass_hash,pass_salt,tz,companion_id,rel,remind,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)").bind(id, email, name, hash, salt, tz, "natsu", "朋友", "适度", nowIso()).run();
  await createSession(c, id);
  c.set("user", { id, email, name, tz, companionId: "natsu", rel: "朋友", remind: "适度", personality: null, memoryOn: true });
  return state(c);
});

app.post("/auth/login", async c => {
  const b = await body(c);
  const email = str(b.email, "邮箱", 120).toLowerCase(), password = str(b.password, "密码", 72);
  await limit(c, `login:${email}`, 8, 15);
  await limit(c, `login-ip:${ip(c)}`, 40, 15);
  const row = await c.env.DB.prepare("SELECT id, pass_hash, pass_salt FROM users WHERE email=?").bind(email).first<{ id: string; pass_hash: string; pass_salt: string }>();
  if (!row || !(await verifyPassword(password, row.pass_hash, row.pass_salt))) throw new ApiError(401, "BAD_CREDENTIALS", "邮箱或密码不正确。");
  await createSession(c, row.id);
  c.set("user", toUser((await c.env.DB.prepare(`SELECT ${USER_COLS} FROM users u WHERE u.id=?`).bind(row.id).first<UserRow>())!));
  return state(c);
});

app.post("/auth/logout", async c => { await destroySession(c); return c.json({ ok: true }); });

app.get("/state", async c => {
  const user = await currentUser(c);
  if (!user) return c.json({ user: null, aiSource: aiSource(c.env) });
  c.set("user", user);
  return state(c);
});

app.use("/*", requireUser);

/* ---------- 建目标：生成草稿 → 修改 → 确认 ---------- */
const countIn = (v: unknown): number => { const n = Number(v); if (!(COUNTS as readonly number[]).includes(n)) throw new ApiError(400, "INVALID_COUNT", "每天的事只能选 3 件或 5 件。"); return n; };
const DRAFT_HOURS = 24;
async function loadDraft(c: Ctx, id: string, kind: "plan" | "adjust") {
  const d = await c.env.DB.prepare("SELECT * FROM drafts WHERE id=? AND user_id=? AND expires_at>?").bind(id, c.get("user").id, nowIso()).first<any>();
  const input = d && JSON.parse(d.input_json);
  if (!d || (input.kind || "plan") !== kind) throw new ApiError(404, "DRAFT_EXPIRED", "这份方案已经过期，请重新生成。");
  return { row: d, input, plan: JSON.parse(d.plan_json) };
}
async function saveDraft(c: Ctx, input: unknown, plan: unknown, id = uid("dft")) {
  await c.env.DB.prepare("INSERT OR REPLACE INTO drafts(id,user_id,input_json,plan_json,source,created_at,expires_at) VALUES(?,?,?,?,?,?,?)")
    .bind(id, c.get("user").id, JSON.stringify(input), JSON.stringify(plan), aiSource(c.env), nowIso(), new Date(Date.now() + DRAFT_HOURS * 3600_000).toISOString()).run();
  return id;
}

app.post("/drafts", async c => {
  const b = await body(c);
  const input = {
    kind: "plan", wish: str(b.wish, "目标", 120), start: str(b.start, "起点", 120, { optional: true }),
    time: num(b.time, "每天投入", 5, 240), weeks: num(b.weeks, "周数", 2, 52), limit: str(b.limit, "现实限制", 120, { optional: true }),
    count: b.count === undefined ? 3 : countIn(b.count),
  };
  const plan = await generatePlan(c.env, c.get("user").id, input);
  return c.json({ draftId: await saveDraft(c, input, plan), plan, source: aiSource(c.env) });
});

app.post("/drafts/:id/revise", async c => {
  const b = await body(c), d = await loadDraft(c, c.req.param("id"), "plan");
  const count = b.count === undefined ? d.input.count || 3 : countIn(b.count);
  const recount = count !== (d.input.count || 3);
  const feedback = recount && !b.text ? `每天改成 ${count} 件事。` : str(b.text, "修改意见", 200);
  const input = { ...d.input, count };
  const { note, ...plan } = await generatePlan(c.env, c.get("user").id, { ...input, feedback, previous: d.plan });
  await saveDraft(c, input, plan, d.row.id);
  return c.json({ draftId: d.row.id, plan, note: note || "", source: aiSource(c.env) });
});

app.post("/goals", async c => {
  const b = await body(c), user = c.get("user"), db = c.env.DB;
  const d = await loadDraft(c, str(b.draftId, "方案", 40), "plan");
  const plan = d.plan as PlanT;
  const swapped = Array.isArray(b.swapped) ? b.swapped.filter((x): x is string => typeof x === "string") : [];
  plan.stages[0].tasks = plan.stages[0].tasks.map((t, i) => swapped.includes(`t${i + 1}`) && t.light ? { ...t, title: t.light.title, target: t.light.target, light: null } : t);
  const start = today(c), weeks = Math.round(d.input.weeks), now = nowIso(), goalId = uid("goal");
  const companionId = typeof b.companionId === "string" && COMPANION_IDS.includes(b.companionId) ? b.companionId : user.companionId;
  await db.batch([
    db.prepare("UPDATE goals SET status='archived', updated_at=? WHERE user_id=? AND status='active'").bind(now, user.id),
    db.prepare("INSERT INTO goals(id,user_id,status,title,short,type,outcome,start_text,budget_minutes,weeks,start_date,deadline,metric_name,metric_unit,metric_target,metric_start,basis,caution,source,created_at,updated_at) VALUES(?,?, 'active',?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
      .bind(goalId, user.id, plan.title, plan.short, plan.type, plan.outcome, d.input.start || plan.start || "未填写", Math.round(d.input.time), weeks, start, addDays(start, weeks * 7 - 1), plan.metric.name, plan.metric.unit, plan.metric.target, plan.metric.start, plan.basis || "", plan.caution || "", d.row.source, now, now),
    ...plan.stages.map((s, i) => db.prepare("INSERT INTO stages(id,user_id,goal_id,idx,title,criterion,planned_days,status,started_on,expect,tasks_json) VALUES(?,?,?,?,?,?,?,?,?,?,?)")
      .bind(uid("stg"), user.id, goalId, i, s.title, s.criterion, s.days, i === 0 ? "current" : "next", i === 0 ? start : null, s.expect ?? null, JSON.stringify(s.tasks))),
    db.prepare("UPDATE users SET companion_id=? WHERE id=?").bind(companionId, user.id),
    db.prepare("DELETE FROM drafts WHERE id=?").bind(d.row.id),
  ]);
  c.set("user", { ...user, companionId });
  await meet(c);
  return state(c);
});

/* ---------- 今天 ---------- */
async function todayContext(c: Ctx) {
  const user = c.get("user"), goal = await activeGoal(c.env.DB, user.id);
  if (!goal) throw new ApiError(409, "NO_GOAL", "还没有进行中的目标。");
  const stages = await loadStages(c.env.DB, goal.id), date = today(c);
  await ensureDay(c.env.DB, user, goal, stages, date);
  const rows = (await c.env.DB.prepare("SELECT * FROM daily_tasks WHERE user_id=? AND goal_id=? AND date=? ORDER BY slot").bind(user.id, goal.id, date).all<TaskRow>()).results;
  return { user, goal, stages, date, rows };
}

app.put("/today/tasks/:slot", async c => {
  const b = await body(c), { user, goal, date, rows } = await todayContext(c);
  const slot = num(Number(c.req.param("slot")), "第几件", 1, 5), row = rows.find(r => r.slot === slot);
  if (!row) throw new ApiError(404, "TASK_NOT_FOUND", "这件事已经变化，请刷新。");
  const next = { ...row };
  if (b.light !== undefined) next.use_light = b.light && row.light_title ? 1 : 0;
  if (b.skip !== undefined) next.skipped = b.skip ? 1 : 0;
  if (b.progress !== undefined) next.progress = num(b.progress, "完成量", 0, Math.max(row.target, row.light_target || 0));
  if (b.note !== undefined) next.note = str(b.note, "备注", 200, { optional: true });
  await c.env.DB.prepare("UPDATE daily_tasks SET progress=?, use_light=?, skipped=?, note=?, updated_at=? WHERE id=? AND user_id=? AND goal_id=? AND date=?")
    .bind(Math.min(next.progress, effTarget(next)), next.use_light, next.skipped, next.note, nowIso(), row.id, user.id, goal.id, date).run();
  await awardDay(c.env.DB, user, goal.id, date);
  return state(c);
});

const MODES = ["normal", "light", "one", "rest"] as const;
app.put("/today/mode", async c => {
  const b = await body(c), mode = oneOf(b.mode, "状态", MODES), { user, goal, date, rows } = await todayContext(c), db = c.env.DB;
  await db.batch([
    db.prepare("INSERT INTO days(user_id,goal_id,date,mode) VALUES(?,?,?,?) ON CONFLICT(user_id,goal_id,date) DO UPDATE SET mode=excluded.mode").bind(user.id, goal.id, date, mode),
    ...rows.map(r => db.prepare("UPDATE daily_tasks SET use_light=?, skipped=?, updated_at=? WHERE id=? AND user_id=?").bind(mode === "light" && r.light_title ? 1 : 0, mode === "one" && r.slot > 1 ? 1 : 0, nowIso(), r.id, user.id)),
  ]);
  return state(c);
});

/** 撤销：把今天恢复到前端保存的快照。 */
app.post("/today/restore", async c => {
  const b = await body(c), { user, goal, date, rows } = await todayContext(c), db = c.env.DB;
  const mode = oneOf(b.mode, "状态", MODES), list = Array.isArray(b.tasks) ? b.tasks : [];
  await db.batch([
    db.prepare("INSERT INTO days(user_id,goal_id,date,mode) VALUES(?,?,?,?) ON CONFLICT(user_id,goal_id,date) DO UPDATE SET mode=excluded.mode").bind(user.id, goal.id, date, mode),
    ...rows.map(r => {
      const t = list.find((x: any) => x && x.id === `t${r.slot}`) as any;
      if (!t) return null;
      const light = t.light && r.light_title ? 1 : 0, target = light ? r.light_target || r.target : r.target;
      return db.prepare("UPDATE daily_tasks SET progress=?, use_light=?, skipped=?, note=?, updated_at=? WHERE id=? AND user_id=?")
        .bind(Math.max(0, Math.min(Number(t.progress) || 0, target)), light, t.skip ? 1 : 0, String(t.note || "").slice(0, 200), nowIso(), r.id, user.id);
    }).filter((x): x is D1PreparedStatement => !!x),
  ]);
  return state(c);
});

app.post("/metrics", async c => {
  const b = await body(c), user = c.get("user"), goal = await activeGoal(c.env.DB, user.id);
  if (!goal) throw new ApiError(409, "NO_GOAL", "还没有进行中的目标。");
  await c.env.DB.prepare("INSERT INTO metric_records(id,user_id,goal_id,date,value,note,created_at) VALUES(?,?,?,?,?,?,?)")
    .bind(uid("met"), user.id, goal.id, today(c), num(b.value, "结果", 0, 1e6), str(b.note, "说明", 120, { optional: true }), nowIso()).run();
  await award(c.env.DB, user, "metric", today(c), 4, today(c));
  await award(c.env.DB, user, "firstMetric", "once", 0, today(c), "记下了第一个结果");
  return state(c);
});

/* ---------- 阶段 ---------- */
app.post("/stage/advance", async c => {
  const b = await body(c), user = c.get("user"), db = c.env.DB, goal = await activeGoal(db, user.id);
  if (!goal) throw new ApiError(409, "NO_GOAL", "还没有进行中的目标。");
  const evidence = str(b.evidence, "实际成果", 200), feel = str(b.feel, "身体感觉", 10, { optional: true });
  if (feel === "有疼痛") throw new ApiError(400, "PAIN", "有疼痛时建议先别升级强度，休息几天或咨询专业人士后再提交。");
  const stages = await loadStages(db, goal.id), cur = currentStage(stages), next = stages[stages.indexOf(cur) + 1], date = today(c);
  if (cur.status !== "current") throw new ApiError(409, "STAGE_CHANGED", "阶段已经变化，请刷新。");
  await db.batch([
    db.prepare("UPDATE stages SET status='done', done_on=?, evidence=?, feel=? WHERE id=? AND user_id=?").bind(date, evidence, feel || null, cur.id, user.id),
    ...(next ? [db.prepare("UPDATE stages SET status='current', started_on=? WHERE id=? AND user_id=?").bind(addDays(date, 1), next.id, user.id)] : []),
  ]);
  await award(db, user, "stage", cur.id, 30, date, `一起通过「${cur.title}」`);
  return state(c);
});

/** 进行中的目标改成每天 3 / 5 件：重排还没走完的阶段；今天还没开始记录就立即生效，否则从明天起。 */
app.post("/goal/count", async c => {
  const b = await body(c), count = countIn(b.count), user = c.get("user"), db = c.env.DB, goal = await activeGoal(db, user.id);
  if (!goal) throw new ApiError(409, "NO_GOAL", "还没有进行中的目标。");
  const left = (await loadStages(db, goal.id)).filter(s => s.status !== "done");
  if (left.every(s => template(s).length === count)) throw new ApiError(409, "SAME_COUNT", `已经是每天 ${count} 件了。`);
  const r = await generateRecount(c.env, user.id, { goal: { wish: goal.title, outcome: goal.outcome, start: goal.start_text }, time: goal.budget_minutes, weeks: goal.weeks, count, stages: left.map(s => ({ title: s.title, criterion: s.criterion, tasks: template(s) })) });
  const date = today(c);
  const started = await db.prepare("SELECT 1 FROM daily_tasks WHERE user_id=? AND goal_id=? AND date=? AND (progress>0 OR skipped=1 OR note!='')").bind(user.id, goal.id, date).first();
  await db.batch([
    ...left.map((s, i) => db.prepare("UPDATE stages SET tasks_json=? WHERE id=? AND user_id=?").bind(JSON.stringify(r.stages[i]), s.id, user.id)),
    db.prepare("UPDATE adjustments SET active=0 WHERE user_id=? AND goal_id=? AND slot>?").bind(user.id, goal.id, count),
    ...(started ? [] : [db.prepare("DELETE FROM daily_tasks WHERE user_id=? AND goal_id=? AND date=?").bind(user.id, goal.id, date)]),
  ]);
  const view = await buildState(c.env, user);
  return c.json({ ...view, recount: { note: r.note, from: started ? "tomorrow" : "today" } });
});

/* ---------- 一句话调整 ---------- */
async function recentFacts(c: Ctx, goalId: string, fromDate: string) {
  const rows = (await c.env.DB.prepare("SELECT * FROM daily_tasks WHERE user_id=? AND goal_id=? AND date>=? ORDER BY date, slot").bind(c.get("user").id, goalId, fromDate).all<TaskRow>()).results;
  const modes = new Map((await c.env.DB.prepare("SELECT date, mode FROM days WHERE user_id=? AND goal_id=? AND date>=?").bind(c.get("user").id, goalId, fromDate).all<{ date: string; mode: string }>()).results.map(r => [r.date, r.mode]));
  const dates = [...new Set(rows.map(r => r.date))];
  const td = today(c);
  return dates.map(d => ({ date: d, weekday: wkCn(d), mode: modes.get(d) || "normal", today: d === td, tasks: rows.filter(r => r.date === d).map(r => ({ slot: r.slot, title: r.title, done: isDone(r), part: !isDone(r) && r.progress > 0, note: r.note })) }));
}

app.post("/adjust/preview", async c => {
  const b = await body(c), text = str(b.text, "调整意见", 200), user = c.get("user"), goal = await activeGoal(c.env.DB, user.id);
  if (!goal) throw new ApiError(409, "NO_GOAL", "还没有进行中的目标。");
  const stage = currentStage(await loadStages(c.env.DB, goal.id));
  const change = await generateAdjust(c.env, user.id, { text, stage: { title: stage.title, criterion: stage.criterion, tasks: template(stage) }, recent: await recentFacts(c, goal.id, addDays(today(c), -13)) });
  return c.json({ draftId: await saveDraft(c, { kind: "adjust", text, goalId: goal.id }, change), change, source: aiSource(c.env) });
});

async function applyChange(c: Ctx, goalId: string, change: ChangeT, source: string) {
  const db = c.env.DB, user = c.get("user"), from = addDays(weekStart(today(c)), 7), now = nowIso();
  await db.batch(change.edits.map(e => db.prepare("INSERT INTO adjustments(id,user_id,goal_id,effective_from,weekdays_json,slot,title,target,unit,kind,summary,source,active,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,1,?)")
    .bind(uid("adj"), user.id, goalId, from, JSON.stringify(e.weekdays), e.slot, e.title, e.target, e.unit, e.kind, change.summary, source, now)));
}

app.post("/adjust/apply", async c => {
  const b = await body(c), d = await loadDraft(c, str(b.draftId, "调整", 40), "adjust");
  const goal = await activeGoal(c.env.DB, c.get("user").id);
  if (!goal || goal.id !== d.input.goalId) throw new ApiError(409, "GOAL_CHANGED", "目标已经变化，请重新生成调整。");
  await applyChange(c, goal.id, d.plan, "adjust");
  await c.env.DB.prepare("DELETE FROM drafts WHERE id=?").bind(d.row.id).run();
  return state(c);
});

/* ---------- 周回顾 ---------- */
app.post("/review/generate", async c => {
  const user = c.get("user"), db = c.env.DB, goal = await activeGoal(db, user.id);
  if (!goal) throw new ApiError(409, "NO_GOAL", "还没有进行中的目标。");
  const ws = weekStart(today(c));
  const existing = await db.prepare("SELECT status FROM reviews WHERE user_id=? AND goal_id=? AND week_start=?").bind(user.id, goal.id, ws).first<{ status: string }>();
  if (existing?.status === "adopted") throw new ApiError(409, "REVIEW_ADOPTED", "本周的调整已经采纳，先撤销再重新生成。");
  const stage = currentStage(await loadStages(db, goal.id));
  const facts: ReviewFacts = { days: await recentFacts(c, goal.id, ws), stage: { title: stage.title, tasks: template(stage) } };
  if (!facts.days.some(d => !d.today || d.tasks.every(t => t.done))) throw new ApiError(409, "NO_RECORDS", "本周的记录还太少，过一两天再来回顾。");
  const r = await generateReview(c.env, user, facts);
  await award(db, user, "review", ws, 15, today(c));
  await award(db, user, "firstReview", "once", 0, today(c), "收到第一封周记");
  await db.prepare("INSERT INTO reviews(id,user_id,goal_id,week_start,finding,change_text,edits_json,letter,status,source,created_at) VALUES(?,?,?,?,?,?,?,?, 'pending',?,?) ON CONFLICT(user_id,goal_id,week_start) DO UPDATE SET finding=excluded.finding, change_text=excluded.change_text, edits_json=excluded.edits_json, letter=excluded.letter, status='pending', source=excluded.source, created_at=excluded.created_at")
    .bind(uid("rev"), user.id, goal.id, ws, r.finding, r.change.summary, JSON.stringify(r.change), r.letter, aiSource(c.env), nowIso()).run();
  return state(c);
});

app.post("/review/adopt", async c => {
  const b = await body(c), user = c.get("user"), db = c.env.DB, goal = await activeGoal(db, user.id);
  if (!goal) throw new ApiError(409, "NO_GOAL", "还没有进行中的目标。");
  const rev = await db.prepare("SELECT * FROM reviews WHERE user_id=? AND goal_id=? AND week_start=?").bind(user.id, goal.id, weekStart(today(c))).first<any>();
  if (!rev) throw new ApiError(404, "NO_REVIEW", "本周还没有回顾。");
  const tag = `review:${rev.id}`;
  await db.prepare("UPDATE adjustments SET active=0 WHERE user_id=? AND goal_id=? AND source=?").bind(user.id, goal.id, tag).run();
  if (b.adopt) await applyChange(c, goal.id, JSON.parse(rev.edits_json), tag);
  await db.prepare("UPDATE reviews SET status=? WHERE id=?").bind(b.adopt ? "adopted" : "pending", rev.id).run();
  return state(c);
});

/* ---------- 伙伴 ---------- */
/** 今天的情况：给伙伴看的摘要，以及下一件没做完的事。 */
async function todaySummary(c: Ctx) {
  const user = c.get("user"), db = c.env.DB, goal = await activeGoal(db, user.id);
  if (!goal || goal.start_date > today(c)) return { ctx: null, next: null as TaskRow | null, mode: "normal" };
  const { rows, stages, date } = await todayContext(c);
  const mode = (await db.prepare("SELECT mode FROM days WHERE user_id=? AND goal_id=? AND date=?").bind(user.id, goal.id, date).first<{ mode: string }>())?.mode || "normal";
  const next = mode === "rest" ? null : rows.find(r => !r.skipped && !isDone(r)) || null;
  const title = (r: TaskRow) => (r.use_light && r.light_title ? r.light_title : r.title);
  return {
    mode, next,
    ctx: { goal: goal.title, outcome: goal.outcome, stage: currentStage(stages).title, dayMode: mode, date, tasks: rows.map(r => ({ title: title(r), done: isDone(r), progress: r.progress, target: effTarget(r), unit: r.unit, skipped: !!r.skipped, note: r.note })), doneCount: rows.filter(isDone).length, nextTask: next ? title(next) : null },
  };
}
async function companionInputs(c: Ctx) {
  const user = c.get("user"), db = c.env.DB;
  const history = (await db.prepare("SELECT role, text, created_at, kind FROM messages WHERE user_id=? AND companion_id=? ORDER BY created_at DESC LIMIT 30").bind(user.id, user.companionId).all<HistoryRow>()).results.reverse();
  const memories = user.memoryOn ? (await db.prepare("SELECT text FROM memories WHERE user_id=? ORDER BY created_at DESC LIMIT 15").bind(user.id).all<{ text: string }>()).results.map(r => r.text).reverse() : [];
  return { history, memories };
}
const addMsg = (c: Ctx, role: string, text: string, extra: { source?: string; kind?: string; card?: number | null; opts?: string | null; at?: string } = {}) =>
  c.env.DB.prepare("INSERT INTO messages(id,user_id,companion_id,role,text,source,card_slot,opts_json,kind,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)")
    .bind(uid("msg"), c.get("user").id, c.get("user").companionId, role, text, extra.source || "", extra.card ?? null, extra.opts ?? null, extra.kind || "chat", extra.at || nowIso());

/** 第一次和这位伙伴相处：记下“初次见面”，并由伙伴先打招呼。 */
async function meet(c: Ctx) {
  const user = c.get("user"), db = c.env.DB, date = today(c);
  const seen = await db.prepare("SELECT 1 FROM bond_events WHERE user_id=? AND companion_id=? AND kind='meet'").bind(user.id, user.companionId).first();
  if (seen) return;
  await award(db, user, "meet", "once", 0, date, "初次见面");
  await addMsg(c, "companion", character(user.companionId).opening, { source: "初次见面", kind: "invite" }).run();
}

app.post("/chat", async c => {
  const b = await body(c), user = c.get("user"), db = c.env.DB;
  const text = str(b.text, "消息", 500), intent = typeof b.intent === "string" ? b.intent : "free";
  const { history, memories } = await companionInputs(c);
  await addMsg(c, "user", text).run();
  const { ctx, next } = await todaySummary(c);
  const answer = await generateChat(c.env, { user, text, intent, today: ctx, history, memories });
  const src = aiSource(c.env) === "mock" ? "演示回复 · 未接入 AI" : "";
  const at = (ms: number) => new Date(Date.now() + ms).toISOString();
  const opts = intent === "tired" ? JSON.stringify([["mode", "light", "换成轻量版"], ["mode", "one", "只做一件"], ["mode", "rest", "今天休息"]]) : null;
  const card = (intent === "start" || intent === "stuck") && next ? next.slot : null;
  const n = (await db.prepare("SELECT COUNT(*) AS n FROM messages WHERE user_id=? AND companion_id=? AND role='user' AND created_at>=?").bind(user.id, user.companionId, new Date(Date.now() - 86400_000).toISOString()).first<{ n: number }>())?.n || 1;
  await db.batch([
    addMsg(c, "companion", answer, { source: src, at: at(5) }),
    ...(card ? [addMsg(c, "companion", "", { card, at: at(10) })] : []),
    ...(opts ? [addMsg(c, "companion", "", { opts, at: at(10) })] : []),
  ]);
  await award(db, user, "chat", `${today(c)}:${Math.min(n, 5)}`, 2, today(c));
  await award(db, user, "firstChat", "once", 0, today(c), "第一次聊天");
  return state(c);
});

/** 伙伴主动开口：打开页面时和停留期间由前端调用，服务端按主动程度、时段和间隔决定这次要不要说话。 */
const INVITE_QUOTA: Record<string, number> = { 安静: 0, 适度: 2, 活跃: 3 };
app.post("/companion/checkin", async c => {
  const user = c.get("user"), db = c.env.DB, quota = INVITE_QUOTA[user.remind] ?? 2, hour = hourIn(user.tz), date = today(c);
  if (!quota || hour < 7 || hour >= 23) return state(c);
  const recent = (await db.prepare("SELECT role, kind, source, created_at FROM messages WHERE user_id=? AND companion_id=? ORDER BY created_at DESC LIMIT 40").bind(user.id, user.companionId).all<{ role: string; kind: string; source: string; created_at: string }>()).results;
  const dayOf = (iso: string) => todayIn(user.tz, new Date(iso));
  // 初次见面的招呼不占主动次数
  const invitesToday = recent.filter(m => m.source.startsWith("invite:") && dayOf(m.created_at) === date);
  const since = (iso?: string) => (iso ? Date.now() - Date.parse(iso) : Infinity);
  if (invitesToday.length >= quota || since(invitesToday[0]?.created_at) < (user.remind === "活跃" ? 2 : 3) * 3600_000 || since(recent[0]?.created_at) < 15 * 60_000) return state(c);
  const had = (r: string) => invitesToday.some(m => m.source === `invite:${r}`);
  const lastUser = recent.find(m => m.role === "user")?.created_at;
  const lastRecord = (await db.prepare("SELECT MAX(updated_at) AS t FROM daily_tasks WHERE user_id=? AND progress>0").bind(user.id).first<{ t: string | null }>())?.t || undefined;
  const away = Math.min(since(lastUser), since(lastRecord));
  const { ctx, next, mode } = await todaySummary(c);
  let reason: InviteReason | null = null;
  if (away > 2 * 86400_000 && Number.isFinite(away) && !invitesToday.length) reason = "back";
  else if (!invitesToday.length && hour < 12) reason = "morning";
  else if (hour >= 18 && next && mode !== "rest" && !had("task")) reason = "task";
  else if (user.remind === "活跃" && hour >= 13 && hour < 18 && !had("afternoon")) reason = "afternoon";
  if (!reason) return state(c);
  const { history, memories } = await companionInputs(c);
  const task = next ? { title: next.use_light && next.light_title ? next.light_title : next.title, target: effTarget(next), unit: next.unit, progress: next.progress } : null;
  const text = await generateInvite(c.env, { user, reason, task: reason === "task" ? task : null, today: ctx, history, memories });
  await addMsg(c, "companion", text, { kind: "invite", source: `invite:${reason}` }).run();
  const out = await buildState(c.env, user);
  return c.json({ ...out, invite: { text, reason } });
});

/* ---------- 记得的事 ---------- */
app.post("/memories", async c => {
  const b = await body(c), user = c.get("user"), db = c.env.DB;
  const n = (await db.prepare("SELECT COUNT(*) AS n FROM memories WHERE user_id=?").bind(user.id).first<{ n: number }>())?.n || 0;
  if (n >= 30) throw new ApiError(409, "MEMORY_FULL", "最多记 30 件事，先删掉一些旧的。");
  await db.prepare("INSERT INTO memories(id,user_id,text,created_at) VALUES(?,?,?,?)").bind(uid("mem"), user.id, str(b.text, "要记住的事", 80), nowIso()).run();
  return state(c);
});
app.delete("/memories/:id", async c => {
  const user = c.get("user");
  await c.env.DB.prepare("DELETE FROM memories WHERE id=? AND user_id=?").bind(c.req.param("id"), user.id).run();
  return state(c);
});

/** 记录后的伙伴回应（按记录编排的固定台词），存进对话，保持连续。 */
app.post("/messages", async c => {
  const b = await body(c), user = c.get("user");
  await addMsg(c, "companion", str(b.text, "消息", 200), { source: "按你的记录回应", kind: "reaction" }).run();
  return state(c);
});

app.put("/companion", async c => {
  const b = await body(c), user = c.get("user");
  const companionId = b.companionId === undefined ? user.companionId : oneOf(b.companionId, "伙伴", COMPANION_IDS);
  const rel = b.rel === undefined ? user.rel : oneOf(b.rel, "相处方式", RELS);
  const remind = b.remind === undefined ? user.remind : oneOf(b.remind, "主动程度", INITIATIVES);
  // 换伙伴时，性格底色回到新角色的默认值，除非这次一起指定
  const personality = b.personality === undefined ? (companionId === user.companionId ? user.personality : null) : b.personality === null ? null : oneOf(b.personality, "性格底色", PERSONALITY_IDS);
  const memoryOn = b.memoryOn === undefined ? user.memoryOn : !!b.memoryOn;
  await c.env.DB.prepare("UPDATE users SET companion_id=?, rel=?, remind=?, personality=?, memory_on=? WHERE id=?").bind(companionId, rel, remind, personality, memoryOn ? 1 : 0, user.id).run();
  c.set("user", { ...user, companionId, rel, remind, personality, memoryOn });
  if (await activeGoal(c.env.DB, user.id)) await meet(c);
  return state(c);
});

export default app;
