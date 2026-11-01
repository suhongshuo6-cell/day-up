/* Day UP V3 · Cloudflare Worker 入口。/api/* 由这里处理，其余路径由静态资源（public/）提供。
   改动数据的接口都返回最新的完整视图（与 GET /api/state 相同），前端直接用它刷新，避免两边状态不一致。 */
import { Hono } from "hono";
import { ApiError, body, type Ctx, type Env, type HonoEnv, nowIso, num, oneOf, str, uid } from "./lib/http";
import { createSession, currentUser, destroySession, hashPassword, limit, loadUser, requireUser, ROMANCE_PERSONALITY, sameOrigin, toUser, USER_COLS, type UserRow, verifyPassword } from "./lib/auth";
import { anonHash, CLIENT_EVENTS, hasEvent, track, trackUser, userHash } from "./lib/events";
import { CARE_SOURCE, careLine, chatMinutes, crisisSignal, LONG_CHAT_MINUTES, SAFETY_REPLY, SAFETY_SOURCE } from "./lib/safety";
import { aiSource, COUNTS, generateAdjust, generateChat, generatePlan, generateRecount, generateReview, type ChangeT, type PlanT, type ReviewFacts } from "./lib/ai";
import { character, COMPANION_IDS, INITIATIVES, PERSONALITY_IDS, RELS } from "./lib/companions";
import { findThread, isCloser, memoryHint, pokeLine, soulOf, SPICES } from "./lib/persona";
import { award, awardDay } from "./lib/bond";
import { claimStory } from "./lib/story";
import { activeGoal, buildState, currentStage, effTarget, ensureDay, isDone, loadStages, template, type TaskRow } from "./lib/view";
import { awayDays, BACK_CHOICES, backTier, dayRow, ENERGY, TIME, tomorrowFirst, upsertDay, wrapupLine } from "./lib/rhythm";
import { addDays, md, mdCn, todayIn, weekStart, wkCn } from "./lib/time";
import { PUSH_TYPES } from "./lib/invite";
import { companionInputs as inputsOf, createInvite, findInvite, insertMsg, type MsgExtra, todaySummary as summaryOf } from "./lib/proactive";
import { deliver, sweepPush } from "./lib/push";
import { pushConfigured, validEndpoint, validKeys } from "./lib/webpush";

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
  const now = nowIso();
  await c.env.DB.prepare("INSERT INTO users(id,email,name,pass_hash,pass_salt,tz,companion_id,rel,remind,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)").bind(id, email, name, hash, salt, tz, "natsu", "朋友", "适度", now).run();
  await createSession(c, id);
  c.set("user", await loadUser(c.env.DB, id));
  await trackUser(c.env.DB, id, "register");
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

/* ---------- 埋点（未登录也可以上报，只收白名单里的事件） ---------- */
app.post("/events", async c => {
  const b = await body(c), name = oneOf(b.name, "事件", CLIENT_EVENTS);
  await limit(c, `evt:${ip(c)}`, 300, 10);
  const user = await currentUser(c);
  const anon = typeof b.anon === "string" && /^[a-z0-9]{8,40}$/.test(b.anon) ? b.anon : null;
  if (!user && !anon) throw new ApiError(400, "INVALID_INPUT", "缺少匿名标识。");
  await track(c.env.DB, user ? await userHash(user.id) : await anonHash(anon!), name, (b.props as Record<string, unknown>) || {});
  return c.json({ ok: true });
});

app.get("/state", async c => {
  const user = await currentUser(c);
  if (!user) return c.json({ user: null, aiSource: aiSource(c.env) });
  c.set("user", user);
  // 本周第一次打开：后台生成这周的小事，页面先用手写内容，不等模型
  const job = await claimStory(c.env, user);
  if (job) c.executionCtx.waitUntil(job());
  return state(c);
});

app.use("/*", requireUser);

/* ---------- 对伙伴消息的“不喜欢 / 举报”：只能针对自己收到的伙伴消息 ---------- */
const REPORT_REASONS = ["说教或施压", "不安全", "不适当内容", "与事实不符", "其他"] as const;
app.post("/feedback", async c => {
  const b = await body(c), user = c.get("user"), db = c.env.DB;
  const kind = oneOf(b.kind, "反馈类型", ["dislike", "report"] as const);
  const reason = kind === "report" ? oneOf(b.reason, "举报原因", REPORT_REASONS) : "";
  await limit(c, `feedback:${user.id}`, 30, 60);
  const msg = await db.prepare("SELECT id, companion_id, text FROM messages WHERE id=? AND user_id=? AND role='companion'").bind(str(b.messageId, "消息", 40), user.id).first<{ id: string; companion_id: string; text: string }>();
  if (!msg) throw new ApiError(404, "MESSAGE_NOT_FOUND", "找不到这条消息。");
  await db.prepare("INSERT OR IGNORE INTO feedback(id,user_id,message_id,companion_id,kind,reason,text_snapshot,created_at) VALUES(?,?,?,?,?,?,?,?)")
    .bind(uid("fb"), user.id, msg.id, msg.companion_id, kind, reason, msg.text.slice(0, 2000), nowIso()).run();
  await trackUser(db, user.id, "feedback", { kind });
  return c.json({ ok: true });
});

/** 往期回顾：当前目标每一周的完成情况，以及那周生成过的发现和周记。 */
app.get("/reviews", async c => {
  const user = c.get("user"), db = c.env.DB, goal = await activeGoal(db, user.id);
  if (!goal) return c.json({ weeks: [] });
  const rows = (await db.prepare("SELECT date, progress, target, light_target, use_light, skipped FROM daily_tasks WHERE user_id=? AND goal_id=?").bind(user.id, goal.id).all<TaskRow>()).results;
  const rest = new Set((await db.prepare("SELECT date FROM days WHERE user_id=? AND goal_id=? AND mode='rest'").bind(user.id, goal.id).all<{ date: string }>()).results.map(r => r.date));
  const revs = new Map((await db.prepare("SELECT week_start, finding, letter, status FROM reviews WHERE user_id=? AND goal_id=?").bind(user.id, goal.id).all<{ week_start: string; finding: string; letter: string; status: string }>()).results.map(r => [r.week_start, r]));
  const cur = weekStart(today(c)), first = weekStart(goal.start_date), weeks = [];
  for (let ws = cur, n = 0; ws >= first && n < 52; ws = addDays(ws, -7), n++) {
    const list = rows.filter(r => r.date >= ws && r.date <= addDays(ws, 6) && !rest.has(r.date) && !r.skipped);
    const r = revs.get(ws);
    weeks.push({ weekStart: ws, label: `第 ${Math.round((Date.parse(ws) - Date.parse(first)) / 604800000) + 1} 周 · ${md(ws)} – ${md(addDays(ws, 6))}`, current: ws === cur, done: list.filter(isDone).length, planned: list.length, ...(r ? { finding: r.finding, letter: r.letter, adopted: r.status === "adopted" } : {}) });
  }
  return c.json({ weeks });
});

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
  await trackUser(c.env.DB, c.get("user").id, "draft_generated", { count: input.count, weeks: input.weeks });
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
  await trackUser(db, user.id, "goal_confirmed", { stages: plan.stages.length, weeks, count: plan.stages[0].tasks.length });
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
  if (b.progress !== undefined) {
    const nowDone = isDone({ ...next, progress: Math.min(next.progress, effTarget(next)) });
    await trackUser(c.env.DB, user.id, "task_record", { slot, done: nowDone, light: !!next.use_light });
    if (nowDone && !isDone(row) && !(await hasEvent(c.env.DB, user.id, "first_task_done"))) await trackUser(c.env.DB, user.id, "first_task_done");
    // 断档回来后完成的第一件：记一个“又一起出发了”的共同回忆（同一天只记一次）
    const back = (await dayRow(c.env.DB, user.id, goal.id, date))?.back_choice;
    if (nowDone && !isDone(row) && back && back !== "new_goal") {
      const fresh = !(await c.env.DB.prepare("SELECT 1 FROM bond_events WHERE user_id=? AND kind='comeback' AND ref=?").bind(user.id, date).first());
      await award(c.env.DB, user, "comeback", date, 8, date, "又一起出发了");
      if (fresh) await trackUser(c.env.DB, user.id, "comeback_done", { choice: back });
    }
  }
  return state(c);
});

const MODES = ["normal", "light", "one", "rest"] as const;
app.put("/today/mode", async c => {
  const b = await body(c), mode = oneOf(b.mode, "状态", MODES), { user, goal, date, rows } = await todayContext(c), db = c.env.DB;
  await db.batch([
    db.prepare("INSERT INTO days(user_id,goal_id,date,mode) VALUES(?,?,?,?) ON CONFLICT(user_id,goal_id,date) DO UPDATE SET mode=excluded.mode").bind(user.id, goal.id, date, mode),
    ...rows.map(r => db.prepare("UPDATE daily_tasks SET use_light=?, skipped=?, updated_at=? WHERE id=? AND user_id=?").bind(mode === "light" && r.light_title ? 1 : 0, mode === "one" && r.slot > 1 ? 1 : 0, nowIso(), r.id, user.id)),
  ]);
  await trackUser(db, user.id, "mode_change", { mode });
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

/* ---------- 每天的节律：早安签到、晚间收尾、断档回归 ----------
   签到只给建议，不自动改今天的安排；收尾的话引用今天的真实记录；回归卡的每个选项都要用户点了才生效。 */
app.put("/today/checkin", async c => {
  const b = await body(c), { user, goal, date } = await todayContext(c), db = c.env.DB;
  await limit(c, `rhythm:${user.id}`, 60, 60);
  const skip = b.skip === true;
  const energy = skip ? null : oneOf(b.energy, "精力", ENERGY), time = skip ? null : oneOf(b.time, "时间", TIME);
  await upsertDay(db, user.id, goal.id, date, { energy, time_budget: time, checkin_at: nowIso() }).run();
  await trackUser(db, user.id, "morning_checkin", skip ? { skip: true } : { energy: energy!, time: time! });
  return state(c);
});

app.post("/today/wrapup", async c => {
  const b = await body(c), { user, goal, date, rows } = await todayContext(c), db = c.env.DB;
  await limit(c, `rhythm:${user.id}`, 60, 60);
  const note = str(b.note, "今天的一句话", 200, { optional: true });
  const day = await dayRow(db, user.id, goal.id, date);
  if (day?.wrapup_at) throw new ApiError(409, "WRAPPED", "今天已经收过尾了。");
  await upsertDay(db, user.id, goal.id, date, { wrapup_note: note, wrapup_at: nowIso() }).run();
  if (note && crisisSignal(note)) {
    // 收尾里写下的话也先过安全检查：命中就不按模板夸奖，回复固定的安全内容
    await db.batch([
      addMsg(c, "companion", SAFETY_REPLY, { source: SAFETY_SOURCE, kind: "safety" }),
      db.prepare("UPDATE users SET quiet_date=? WHERE id=?").bind(date, user.id),
    ]);
    c.set("user", { ...user, quietDate: date });
    await trackUser(db, user.id, "crisis_hit", { from: "wrapup" });
    return state(c);
  }
  const line = wrapupLine(rows, day?.mode || "normal", await tomorrowFirst(db, user.id, date), note, user.rel);
  await addMsg(c, "companion", line, { source: "晚间收尾 · 按今天的记录", kind: "wrapup" }).run();
  await award(db, user, "wrapup", date, 3, date);
  await trackUser(db, user.id, "evening_wrapup", { note: !!note });
  return state(c);
});

/** 断档回归：离开 3 天以上才会出现。所有计划变化都在这里由用户确认；回归卡里不出现落下了几天。 */
app.post("/back", async c => {
  const b = await body(c), choice = oneOf(b.choice, "回归方式", BACK_CHOICES), { user, goal, stages, date, rows } = await todayContext(c), db = c.env.DB;
  await limit(c, `rhythm:${user.id}`, 60, 60);
  if ((await dayRow(db, user.id, goal.id, date))?.back_choice) throw new ApiError(409, "BACK_CHOSEN", "今天已经选过了。");
  const away = await awayDays(db, user.id, goal, date), tier = backTier(away);
  if (!tier) throw new ApiError(409, "NOT_AWAY", "最近一直在行动，不需要重新开始。");
  const cur = currentStage(stages), now = nowIso(), ops: D1PreparedStatement[] = [];
  const setTask = (r: TaskRow, light: boolean, skip: boolean) => db.prepare("UPDATE daily_tasks SET use_light=?, skipped=?, updated_at=? WHERE id=? AND user_id=?").bind(light && r.light_title ? 1 : 0, skip ? 1 : 0, now, r.id, user.id);
  let mode: string | null = null;
  if (choice === "restart_day") {
    // 只留最容易的一件：优先“完成即可”的，其次有轻量版的，再按顺序
    const easy = [...rows].sort((x, y) => (x.kind === "check" ? 0 : x.light_title ? 1 : 2) - (y.kind === "check" ? 0 : y.light_title ? 1 : 2) || x.slot - y.slot)[0];
    rows.forEach(r => ops.push(setTask(r, r === easy, r !== easy)));
    mode = "one";
  } else if (choice === "restart_week") {
    // 重启三天：每天只排前两件、都用轻量版；当前阶段顺延离开的天数，到期也不会自动通过
    ops.push(db.prepare("UPDATE goals SET restart_from=?, restart_until=?, updated_at=? WHERE id=? AND user_id=?").bind(date, addDays(date, 2), now, goal.id, user.id));
    ops.push(db.prepare("UPDATE stages SET planned_days=planned_days+? WHERE id=? AND user_id=?").bind(away, cur.id, user.id));
    rows.forEach(r => ops.push(setTask(r, r.slot <= 2, r.slot > 2)));
    mode = "light";
  } else if (choice === "extend") {
    const weeks = Math.ceil(away / 7);
    ops.push(db.prepare("UPDATE stages SET planned_days=planned_days+? WHERE id=? AND user_id=?").bind(away, cur.id, user.id));
    ops.push(db.prepare("UPDATE goals SET weeks=weeks+?, deadline=?, updated_at=? WHERE id=? AND user_id=?").bind(weeks, addDays(goal.deadline, weeks * 7), now, goal.id, user.id));
  }
  ops.push(upsertDay(db, user.id, goal.id, date, mode ? { back_choice: choice, mode } : { back_choice: choice }));
  await db.batch(ops);
  await trackUser(db, user.id, "back_confirm", { choice, tier });
  return state(c);
});

app.post("/metrics", async c => {
  const b = await body(c), user = c.get("user"), goal = await activeGoal(c.env.DB, user.id);
  if (!goal) throw new ApiError(409, "NO_GOAL", "还没有进行中的目标。");
  await c.env.DB.prepare("INSERT INTO metric_records(id,user_id,goal_id,date,value,note,created_at) VALUES(?,?,?,?,?,?,?)")
    .bind(uid("met"), user.id, goal.id, today(c), num(b.value, "结果", 0, 1e6), str(b.note, "说明", 120, { optional: true }), nowIso()).run();
  await award(c.env.DB, user, "metric", today(c), 4, today(c));
  await award(c.env.DB, user, "firstMetric", "once", 0, today(c), "记下了第一个结果");
  await trackUser(c.env.DB, user.id, "metric_record");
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
  await trackUser(db, user.id, "stage_advance", { idx: cur.idx, last: !next });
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
  await trackUser(db, user.id, "review_generate");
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
  await trackUser(db, user.id, "review_adopt", { adopt: !!b.adopt });
  return state(c);
});

/* ---------- 伙伴 ---------- */
const todaySummary = (c: Ctx) => summaryOf(c.env.DB, c.get("user"));
const companionInputs = (c: Ctx) => inputsOf(c.env.DB, c.get("user"));
const addMsg = (c: Ctx, role: string, text: string, extra: MsgExtra = {}) => insertMsg(c.env.DB, c.get("user"), role, text, extra);

/** 第一次和这位伙伴相处：记下“初次见面”，并由伙伴先打招呼。 */
async function meet(c: Ctx) {
  const user = c.get("user"), db = c.env.DB, date = today(c);
  const seen = await db.prepare("SELECT 1 FROM bond_events WHERE user_id=? AND companion_id=? AND kind='meet'").bind(user.id, user.companionId).first();
  if (seen) return;
  await award(db, user, "meet", "once", 0, date, "初次见面");
  await addMsg(c, "companion", soulOf(user.companionId).opening, { source: "初次见面", kind: "invite" }).run();
}

app.post("/chat", async c => {
  const b = await body(c), user = c.get("user"), db = c.env.DB;
  const text = str(b.text, "消息", 500), intent = typeof b.intent === "string" ? b.intent : "free";
  await trackUser(db, user.id, "chat_send", { intent });
  if (crisisSignal(text)) {
    // 命中危机信号：不调用模型、不角色扮演，回复固定的安全内容；当天不再发“完成任务”类的主动消息
    await db.batch([
      addMsg(c, "user", text),
      addMsg(c, "companion", SAFETY_REPLY, { source: SAFETY_SOURCE, kind: "safety", at: new Date(Date.now() + 5).toISOString() }),
      db.prepare("UPDATE users SET quiet_date=? WHERE id=?").bind(today(c), user.id),
    ]);
    c.set("user", { ...user, quietDate: today(c) });
    await trackUser(db, user.id, "crisis_hit");
    return state(c);
  }
  const inputs = await companionInputs(c);
  await addMsg(c, "user", text).run();
  // 用户提到“某天有件事”：记下来，到日子伙伴会问一句（关闭“记得的事”时不记）
  if (user.memoryOn) {
    const th = findThread(text, today(c));
    if (th) {
      await db.prepare("INSERT OR IGNORE INTO threads(id,user_id,label,text,due_date,status,created_at) VALUES(?,?,?,?,?,'open',?)").bind(uid("thr"), user.id, th.label, th.text, th.due, nowIso()).run();
      await trackUser(db, user.id, "thread_found", { label: th.label });
    }
  }
  const lastMine = [...inputs.history].reverse().find(m => m.role !== "user" && m.text)?.text || "";
  // 对方只回了“嗯”“好”，上一句也没问问题：有时候就不接了，和真人一样；不调用模型
  if (intent === "free" && isCloser(text) && !/[？?]\s*$/.test(lastMine) && Math.random() < .45) {
    await trackUser(db, user.id, "companion_silent");
    return c.json({ ...(await buildState(c.env, user)), silent: true });
  }
  const { ctx, next } = await todaySummary(c);
  const answer = await generateChat(c.env, { user, text, intent, today: ctx, ...inputs });
  const src = aiSource(c.env) === "mock" ? "演示回复 · 未接入 AI" : "";
  const at = (ms: number) => new Date(Date.now() + ms).toISOString();
  const opts = intent === "tired" ? JSON.stringify([["mode", "light", "换成轻量版"], ["mode", "one", "只做一件"], ["mode", "rest", "今天休息"]]) : null;
  const card = (intent === "start" || intent === "stuck") && next ? next.slot : null;
  const n = (await db.prepare("SELECT COUNT(*) AS n FROM messages WHERE user_id=? AND companion_id=? AND role='user' AND created_at>=?").bind(user.id, user.companionId, new Date(Date.now() - 86400_000).toISOString()).first<{ n: number }>())?.n || 1;
  await db.batch([
    addMsg(c, "companion", answer.text, { source: src, at: at(5), mood: answer.mood }),
    ...(card ? [addMsg(c, "companion", "", { card, at: at(10) })] : []),
    ...(opts ? [addMsg(c, "companion", "", { opts, at: at(10) })] : []),
  ]);
  await award(db, user, "chat", `${today(c)}:${Math.min(n, 5)}`, 2, today(c));
  await award(db, user, "firstChat", "once", 0, today(c), "第一次聊天");
  await careIfLong(c);
  // 像长期事实的话，问一句要不要记住；用户点了才入库
  const hint = user.memoryOn && intent === "free" ? memoryHint(text) : null;
  const known = hint ? await db.prepare("SELECT 1 FROM memories WHERE user_id=? AND text=?").bind(user.id, hint).first() : null;
  const showHint = hint && !known ? hint : null;
  if (showHint) await trackUser(db, user.id, "memory_hint");
  return c.json({ ...(await buildState(c.env, user)), ...(showHint ? { memoryHint: showHint } : {}) });
});

/** 拍一拍：不调用模型、不记羁绊，一天最多 20 次，只是一个不用想说什么就能碰一下的小动作。 */
app.post("/companion/poke", async c => {
  const user = c.get("user"), db = c.env.DB, dayAgo = new Date(Date.now() - 86400_000).toISOString();
  const n = (await db.prepare("SELECT COUNT(*) AS n FROM messages WHERE user_id=? AND kind='poke' AND created_at>=?").bind(user.id, dayAgo).first<{ n: number }>())?.n || 0;
  if (n >= 20) throw new ApiError(429, "POKE_LIMIT", "今天拍得够多了，TA 要生气了（并没有）。");
  await addMsg(c, "companion", pokeLine(user.companionId), { kind: "poke", source: "poke" }).run();
  await trackUser(db, user.id, "companion_poke");
  return state(c);
});

/** 当天聊天累计满 2 小时：伙伴用自己的口吻提一次去休息，一天最多一次，不锁功能。 */
async function careIfLong(c: Ctx) {
  const user = c.get("user"), db = c.env.DB, dayStart = new Date(Date.now() - 26 * 3600_000).toISOString();
  const rows = (await db.prepare("SELECT created_at FROM messages WHERE user_id=? AND created_at>=? AND kind IN ('chat','safety') ORDER BY created_at").bind(user.id, dayStart).all<{ created_at: string }>()).results
    .filter(r => todayIn(user.tz, new Date(r.created_at)) === today(c));
  if (chatMinutes(rows.map(r => r.created_at)) < LONG_CHAT_MINUTES) return;
  const cared = await db.prepare("SELECT created_at FROM messages WHERE user_id=? AND source=? AND created_at>=?").bind(user.id, CARE_SOURCE, dayStart).all<{ created_at: string }>();
  if (cared.results.some(r => todayIn(user.tz, new Date(r.created_at)) === today(c))) return;
  await addMsg(c, "companion", careLine(character(user.companionId).name, user.rel), { source: CARE_SOURCE, kind: "care", at: new Date(Date.now() + 20).toISOString() }).run();
  await trackUser(db, user.id, "long_chat_nudge");
}

/** 伙伴主动开口：打开页面时和停留期间由前端调用。判断和定时推送共用（lib/proactive.ts），所以配额也共用。 */
app.post("/companion/checkin", async c => {
  const user = c.get("user"), pick = await findInvite(c.env.DB, user);
  const made = pick && await createInvite(c.env, user, pick);
  if (!made) return state(c);
  if (made.thread) await trackUser(c.env.DB, user.id, "thread_asked");
  return c.json({ ...(await buildState(c.env, user)), invite: { text: made.text, reason: made.reason } });
});

/* ---------- 推送 ---------- */
const MAX_DEVICES = 5;
app.post("/push/subscribe", async c => {
  const b = await body(c), user = c.get("user"), db = c.env.DB;
  if (!pushConfigured(c.env)) throw new ApiError(503, "PUSH_NOT_READY", "推送还没有配置好。");
  const endpoint = str(b.endpoint, "推送地址", 1000), old = typeof b.old === "string" ? b.old : "", keys = (b.keys || {}) as Record<string, unknown>;
  const p256dh = str(keys.p256dh, "推送密钥", 200), auth = str(keys.auth, "推送密钥", 100);
  if (!validEndpoint(c.env, endpoint) || !validKeys(p256dh, auth)) throw new ApiError(400, "INVALID_SUBSCRIPTION", "这个推送订阅不正确。");
  await limit(c, `push:${user.id}`, 30, 60);
  const fresh = !(await db.prepare("SELECT 1 FROM push_subscriptions WHERE endpoint=? AND user_id=?").bind(endpoint, user.id).first());
  await db.batch([
    ...(old ? [db.prepare("DELETE FROM push_subscriptions WHERE endpoint=? AND user_id=?").bind(old, user.id)] : []),
    db.prepare("INSERT INTO push_subscriptions(endpoint,user_id,p256dh,auth,ua,created_at) VALUES(?,?,?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET user_id=excluded.user_id, p256dh=excluded.p256dh, auth=excluded.auth, ua=excluded.ua").bind(endpoint, user.id, p256dh, auth, (c.req.header("user-agent") || "").slice(0, 200), nowIso()),
    db.prepare("DELETE FROM push_subscriptions WHERE user_id=? AND endpoint NOT IN (SELECT endpoint FROM push_subscriptions WHERE user_id=? ORDER BY created_at DESC LIMIT ?)").bind(user.id, user.id, MAX_DEVICES),
  ]);
  if (fresh) await trackUser(db, user.id, "push_subscribe");
  return state(c);
});
app.post("/push/unsubscribe", async c => {
  const b = await body(c), user = c.get("user");
  await c.env.DB.prepare("DELETE FROM push_subscriptions WHERE endpoint=? AND user_id=?").bind(str(b.endpoint, "推送地址", 1000), user.id).run();
  await trackUser(c.env.DB, user.id, "push_unsubscribe");
  return state(c);
});
app.put("/push/prefs", async c => {
  const b = await body(c), user = c.get("user");
  const pushMuted = b.muted === undefined ? user.pushMuted : !!b.muted;
  const pushOff = b.off === undefined ? user.pushOff : Array.isArray(b.off) ? b.off.map(x => oneOf(x, "通知类型", PUSH_TYPES)) : [];
  await c.env.DB.prepare("UPDATE users SET push_muted=?, push_off=? WHERE id=?").bind(pushMuted ? 1 : 0, JSON.stringify(pushOff), user.id).run();
  c.set("user", { ...user, pushMuted, pushOff });
  await trackUser(c.env.DB, user.id, "push_prefs", { muted: pushMuted, off: pushOff.length });
  return state(c);
});
/** 发一条试试：用户自己点的，用来确认这台设备真的能收到。不进对话，不占配额。 */
app.post("/push/test", async c => {
  const user = c.get("user");
  if (!pushConfigured(c.env)) throw new ApiError(503, "PUSH_NOT_READY", "推送还没有配置好。");
  await limit(c, `push-test:${user.id}`, 5, 60);
  const sent = await deliver(c.env, user.id, { title: `${character(user.companionId).name}：这样能收到吗`, body: "收到就好。不想要的话，通知设置里随时能关", url: "/?open=chat&from=push&r=test", tag: "du-test", reason: "test", always: true }, 600);
  if (!sent.ok) throw new ApiError(502, "PUSH_FAILED", sent.gone ? "这台设备的订阅已经失效，请重新开启通知。" : "推送服务这次没有接收，请稍后再试。");
  return c.json(sent);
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

app.delete("/threads/:id", async c => {
  const user = c.get("user");
  await c.env.DB.prepare("DELETE FROM threads WHERE id=? AND user_id=?").bind(c.req.param("id"), user.id).run();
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
  const spice = b.spice === undefined ? user.spice : oneOf(b.spice, "说话的冲劲", SPICES);
  // 恋人关系和“反差浪漫”只对确认已满 18 岁的用户开放；确认一次即可，记下确认时间
  let adult = user.adult;
  if (!adult && ((rel === "恋人" && user.rel !== "恋人") || (personality === ROMANCE_PERSONALITY && user.personality !== ROMANCE_PERSONALITY))) {
    if (b.confirmAdult !== true) throw new ApiError(403, "AGE_CONFIRM_REQUIRED", "这个选项只对已满 18 岁的用户开放，请先确认年龄。");
    await limit(c, `adult:${user.id}`, 10, 60);
    await c.env.DB.prepare("UPDATE users SET adult_at=? WHERE id=? AND adult_at IS NULL").bind(nowIso(), user.id).run();
    await trackUser(c.env.DB, user.id, "adult_confirm");
    adult = true;
  }
  await c.env.DB.prepare("UPDATE users SET companion_id=?, rel=?, remind=?, personality=?, memory_on=?, spice=? WHERE id=?").bind(companionId, rel, remind, personality, memoryOn ? 1 : 0, spice, user.id).run();
  c.set("user", { ...user, companionId, rel, remind, personality, memoryOn, adult, spice });
  if (await activeGoal(c.env.DB, user.id)) await meet(c);
  return state(c);
});

export default {
  fetch: app.fetch,
  scheduled: async (_event, env) => { await sweepPush(env); },
} satisfies ExportedHandler<Env>;
