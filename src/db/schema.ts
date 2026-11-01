/* Day UP V3 · 数据表。所有业务表都带 user_id，查询一律按账号隔离。日期统一用用户时区下的 YYYY-MM-DD。 */
import { index, integer, primaryKey, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull(),
  name: text("name").notNull(),
  passHash: text("pass_hash").notNull(),
  passSalt: text("pass_salt").notNull(),
  tz: text("tz").notNull().default("Asia/Shanghai"),
  companionId: text("companion_id").notNull().default("natsu"),
  /** 相处方式：朋友 / 恋人 / 教练 */
  rel: text("rel").notNull().default("朋友"),
  /** 主动程度：安静 / 适度 / 活跃 */
  remind: text("remind").notNull().default("适度"),
  /** 性格底色（personalityOptions 的 id）；为空时用角色默认值 */
  personality: text("personality"),
  /** 是否允许伙伴使用“记得的事” */
  memoryOn: integer("memory_on").notNull().default(1),
  createdAt: text("created_at").notNull(),
  /** 确认已满 18 岁的时间（选恋人 / 反差浪漫时确认） */
  adultAt: text("adult_at"),
  /** 命中危机信号的那一天（用户时区）：当天不再发任何“完成任务”类的主动消息 */
  quietDate: text("quiet_date"),
  /** 伙伴说话的冲劲：留情 / 本色 / 放开 */
  spice: text("spice").notNull().default("本色"),
  /** 推送：一键全部静音 */
  pushMuted: integer("push_muted").notNull().default(0),
  /** 推送：用户关掉的类型（JSON 数组，取值见 lib/invite.ts 的 PUSH_TYPES） */
  pushOff: text("push_off").notNull().default("[]"),
  /** 正在生成主动消息的时间：页面拉取和定时扫描撞在一起时只让一边说话 */
  inviteLock: text("invite_lock"),
}, t => [uniqueIndex("users_email").on(t.email)]);

export const sessions = sqliteTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: text("user_id").notNull(),
  createdAt: text("created_at").notNull(),
  expiresAt: text("expires_at").notNull(),
}, t => [index("sessions_user").on(t.userId)]);

/** 登录/注册尝试，用于限流（按邮箱与 IP）。 */
export const authAttempts = sqliteTable("auth_attempts", {
  id: text("id").primaryKey(),
  key: text("key").notNull(),
  createdAt: text("created_at").notNull(),
}, t => [index("auth_attempts_key").on(t.key, t.createdAt)]);

export const goals = sqliteTable("goals", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  status: text("status").notNull().default("active"),
  title: text("title").notNull(),
  short: text("short").notNull(),
  type: text("type").notNull(),
  outcome: text("outcome").notNull(),
  startText: text("start_text").notNull(),
  budgetMinutes: integer("budget_minutes").notNull(),
  weeks: integer("weeks").notNull(),
  startDate: text("start_date").notNull(),
  deadline: text("deadline").notNull(),
  metricName: text("metric_name").notNull(),
  metricUnit: text("metric_unit").notNull(),
  metricTarget: real("metric_target").notNull(),
  metricStart: real("metric_start"),
  /** 为什么照这个方案坚持能达到结果（关键数字的推算） */
  basis: text("basis").notNull().default(""),
  /** 目标被调整或有风险时的说明 */
  caution: text("caution").notNull().default(""),
  source: text("source").notNull(),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  /** 断档回来选了“重启周”：这段日子里每天只排前两件（其余跳过、不记欠账），之后恢复 */
  restartFrom: text("restart_from"),
  restartUntil: text("restart_until"),
}, t => [index("goals_user_status").on(t.userId, t.status)]);

/** 阶段。tasks_json 是该阶段每天 3 或 5 件事的模板（标题、为什么、类型、目标量、轻量版、只在哪几天做及其余日子的替代）。expect 是阶段结束时结果指标的预计值。 */
export const stages = sqliteTable("stages", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  goalId: text("goal_id").notNull(),
  idx: integer("idx").notNull(),
  title: text("title").notNull(),
  criterion: text("criterion").notNull(),
  plannedDays: integer("planned_days").notNull(),
  status: text("status").notNull(),
  startedOn: text("started_on"),
  doneOn: text("done_on"),
  evidence: text("evidence"),
  feel: text("feel"),
  expect: real("expect"),
  tasksJson: text("tasks_json").notNull(),
}, t => [index("stages_goal").on(t.goalId, t.idx)]);

/** 已确认的计划调整：从某天起，某些星期几的第 slot 件事换成新内容。只影响未来，不改历史。 */
export const adjustments = sqliteTable("adjustments", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  goalId: text("goal_id").notNull(),
  effectiveFrom: text("effective_from").notNull(),
  weekdaysJson: text("weekdays_json").notNull(),
  slot: integer("slot").notNull(),
  title: text("title").notNull(),
  target: real("target").notNull(),
  unit: text("unit").notNull(),
  kind: text("kind").notNull(),
  summary: text("summary").notNull(),
  source: text("source").notNull(),
  active: integer("active").notNull().default(1),
  createdAt: text("created_at").notNull(),
}, t => [index("adjustments_goal").on(t.goalId, t.effectiveFrom)]);

/** 某天实际排出的每件事与记录。progress 是绝对值，重复提交不会重复累计。 */
export const dailyTasks = sqliteTable("daily_tasks", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  goalId: text("goal_id").notNull(),
  stageId: text("stage_id").notNull(),
  date: text("date").notNull(),
  slot: integer("slot").notNull(),
  title: text("title").notNull(),
  why: text("why").notNull(),
  kind: text("kind").notNull(),
  target: real("target").notNull(),
  unit: text("unit").notNull(),
  lightTitle: text("light_title"),
  lightTarget: real("light_target"),
  progress: real("progress").notNull().default(0),
  useLight: integer("use_light").notNull().default(0),
  skipped: integer("skipped").notNull().default(0),
  note: text("note").notNull().default(""),
  updatedAt: text("updated_at").notNull(),
}, t => [uniqueIndex("daily_tasks_day_slot").on(t.userId, t.goalId, t.date, t.slot), index("daily_tasks_goal_date").on(t.goalId, t.date)]);

/** 当天状态：normal / light / one / rest。 */
export const days = sqliteTable("days", {
  userId: text("user_id").notNull(),
  goalId: text("goal_id").notNull(),
  date: text("date").notNull(),
  mode: text("mode").notNull(),
  /** 早安签到：精力 full / ok / low，时间 more / same / less；跳过时 checkin_at 有值、两项为空 */
  energy: text("energy"),
  timeBudget: text("time_budget"),
  checkinAt: text("checkin_at"),
  /** 晚间收尾：留下的一句话（可选）和收尾时间 */
  wrapupNote: text("wrapup_note"),
  wrapupAt: text("wrapup_at"),
  /** 断档回来那天的选择：restart_day / restart_week / extend / dismiss */
  backChoice: text("back_choice"),
}, t => [primaryKey({ columns: [t.userId, t.goalId, t.date] })]);

export const metricRecords = sqliteTable("metric_records", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  goalId: text("goal_id").notNull(),
  date: text("date").notNull(),
  value: real("value").notNull(),
  note: text("note").notNull().default(""),
  createdAt: text("created_at").notNull(),
}, t => [index("metric_records_goal").on(t.goalId, t.date)]);

export const messages = sqliteTable("messages", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  companionId: text("companion_id").notNull(),
  role: text("role").notNull(),
  text: text("text").notNull(),
  source: text("source").notNull().default(""),
  cardSlot: integer("card_slot"),
  optsJson: text("opts_json"),
  /** chat：对话；invite：伙伴主动发起；reaction：按记录回应 */
  kind: text("kind").notNull().default("chat"),
  /** 这条消息时伙伴的表情：happy / concern / shy / default */
  mood: text("mood"),
  createdAt: text("created_at").notNull(),
}, t => [index("messages_user_created").on(t.userId, t.createdAt)]);

/** 用户提过的“某天有件事”（面试、体检……）。到日子伙伴会问一句，只问一次；用户可随时删除。关闭“记得的事”时不记录。 */
export const threads = sqliteTable("threads", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  label: text("label").notNull(),
  text: text("text").notNull(),
  dueDate: text("due_date").notNull(),
  /** open：还没问；asked：问过了 */
  status: text("status").notNull().default("open"),
  createdAt: text("created_at").notNull(),
}, t => [uniqueIndex("threads_once").on(t.userId, t.label, t.dueDate), index("threads_user").on(t.userId, t.dueDate)]);

/** 浏览器的推送订阅。endpoint 全局唯一：同一台设备换账号登录时归到新账号，不会串发。 */
export const pushSubscriptions = sqliteTable("push_subscriptions", {
  endpoint: text("endpoint").primaryKey(),
  userId: text("user_id").notNull(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  ua: text("ua").notNull().default(""),
  createdAt: text("created_at").notNull(),
  lastOkAt: text("last_ok_at"),
}, t => [index("push_subscriptions_user").on(t.userId)]);

/** 用户允许伙伴记住的事。属于用户本人，所有伙伴共用，可随时删除。 */
export const memories = sqliteTable("memories", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  text: text("text").notNull(),
  createdAt: text("created_at").notNull(),
}, t => [index("memories_user").on(t.userId, t.createdAt)]);

/** 羁绊：和某位伙伴一起经历的真实事件。同一件事只记一次（唯一索引），有 title 的会出现在“共同回忆”里。 */
export const bondEvents = sqliteTable("bond_events", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  companionId: text("companion_id").notNull(),
  kind: text("kind").notNull(),
  ref: text("ref").notNull(),
  xp: integer("xp").notNull().default(0),
  title: text("title"),
  date: text("date").notNull(),
  createdAt: text("created_at").notNull(),
}, t => [uniqueIndex("bond_events_once").on(t.userId, t.companionId, t.kind, t.ref)]);

/** 每周回顾：AI 的一个发现、一个可确认的调整（edits_json）和伙伴周记。 */
export const reviews = sqliteTable("reviews", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  goalId: text("goal_id").notNull(),
  weekStart: text("week_start").notNull(),
  finding: text("finding").notNull(),
  changeText: text("change_text").notNull(),
  editsJson: text("edits_json").notNull(),
  letter: text("letter").notNull(),
  status: text("status").notNull().default("pending"),
  source: text("source").notNull(),
  createdAt: text("created_at").notNull(),
}, t => [uniqueIndex("reviews_goal_week").on(t.userId, t.goalId, t.weekStart)]);

/** 建目标流程里生成、尚未确认的方案草稿。 */
export const drafts = sqliteTable("drafts", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  inputJson: text("input_json").notNull(),
  planJson: text("plan_json").notNull(),
  source: text("source").notNull(),
  createdAt: text("created_at").notNull(),
  expiresAt: text("expires_at").notNull(),
}, t => [index("drafts_user").on(t.userId, t.createdAt)]);

/** AI 调用记录，用于按账号限流与排查。不保存模型原始输出。 */
export const aiUsage = sqliteTable("ai_usage", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  kind: text("kind").notNull(),
  ok: integer("ok").notNull(),
  createdAt: text("created_at").notNull(),
}, t => [index("ai_usage_user").on(t.userId, t.createdAt)]);

/** 埋点。只存哈希后的用户标识（未登录时是浏览器里的随机标识），props 只放数字和短标签，不放用户写的内容。 */
export const events = sqliteTable("events", {
  id: text("id").primaryKey(),
  userHash: text("user_hash").notNull(),
  name: text("name").notNull(),
  propsJson: text("props_json").notNull().default("{}"),
  at: text("at").notNull(),
}, t => [index("events_name_at").on(t.name, t.at), index("events_user").on(t.userHash, t.at)]);

/** 对伙伴消息的“不喜欢 / 举报”，进入审核队列。保存当时的消息原文，方便审核。 */
export const feedback = sqliteTable("feedback", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  messageId: text("message_id").notNull(),
  companionId: text("companion_id").notNull(),
  kind: text("kind").notNull(),
  reason: text("reason").notNull().default(""),
  textSnapshot: text("text_snapshot").notNull(),
  status: text("status").notNull().default("open"),
  createdAt: text("created_at").notNull(),
}, t => [uniqueIndex("feedback_once").on(t.userId, t.messageId, t.kind), index("feedback_status").on(t.status, t.createdAt)]);

/** 伙伴每周新生成的一段 4 拍小事。同一用户、伙伴、周只有一行：pending 占位，ready 可用，failed 这周用手写内容，不再重试。 */
export const companionStories = sqliteTable("companion_stories", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  companionId: text("companion_id").notNull(),
  weekStart: text("week_start").notNull(),
  title: text("title").notNull().default(""),
  /** [[doing, mood, note, ask], ...] 恰好 4 拍，形状和 soul.json 的 arcs 一样 */
  beatsJson: text("beats_json").notNull().default("[]"),
  status: text("status").notNull().default("pending"),
  createdAt: text("created_at").notNull(),
}, t => [uniqueIndex("companion_stories_once").on(t.userId, t.companionId, t.weekStart), index("companion_stories_user").on(t.userId, t.weekStart)]);
