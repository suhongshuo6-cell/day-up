/* 每天的节律与断档回归。
   - 早安签到：问一句精力和时间。“没电”或“时间很少”时建议轻量版，只建议、不自动改；“满格 + 时间多”也不加量，只说可以多做一点但不算进计划。
     连续跳过 3 天就不再弹卡片，只留一个小入口。
   - 晚间收尾：汇总今天，伙伴的话必须引用今天的真实记录（件名或完成数），再预告明天第一件。文案用模板，不调用模型。
   - 断档回归：按离开多久分三档。回归卡里不出现落下了多少天、完成率下降多少这类数字；所有计划变化都要用户确认。 */
import { addDays, daysBetween, hourIn } from "./time";
import { activeGoal, currentStage, effTarget, isDone, loadAdjustments, loadStages, plannedFor, type GoalRow, type TaskRow } from "./view";
import type { AppUser } from "./http";

export const ENERGY = ["full", "ok", "low"] as const;
export const TIME = ["more", "same", "less"] as const;
export const BACK_CHOICES = ["restart_day", "restart_week", "extend", "new_goal", "dismiss"] as const;
export type DayRow = { date: string; mode: string; energy: string | null; time_budget: string | null; checkin_at: string | null; wrapup_note: string | null; wrapup_at: string | null; back_choice: string | null };

export const dayRow = (db: D1Database, userId: string, goalId: string, date: string) =>
  db.prepare("SELECT date, mode, energy, time_budget, checkin_at, wrapup_note, wrapup_at, back_choice FROM days WHERE user_id=? AND goal_id=? AND date=?").bind(userId, goalId, date).first<DayRow>();
/** 只改某几列；没有这一天的行就先建一行（状态默认 normal） */
export function upsertDay(db: D1Database, userId: string, goalId: string, date: string, cols: Record<string, string | null>) {
  const keys = Object.keys(cols), mode = "mode" in cols ? "" : "mode,", modeV = "mode" in cols ? "" : "'normal',";
  return db.prepare(`INSERT INTO days(user_id,goal_id,date,${mode}${keys.join(",")}) VALUES(?,?,?,${modeV}${keys.map(() => "?").join(",")}) ON CONFLICT(user_id,goal_id,date) DO UPDATE SET ${keys.map(k => `${k}=excluded.${k}`).join(",")}`)
    .bind(userId, goalId, date, ...keys.map(k => cols[k]));
}

/** 签到后的建议：light（换轻量版）/ extra（可以多做一点，但不算进计划）/ null */
export const morningAdvice = (energy: string | null, time: string | null) =>
  energy === "low" || time === "less" ? "light" : energy === "full" && time === "more" ? "extra" : null;

/** 最近连续跳过签到的天数（不含今天） */
async function skipStreak(db: D1Database, userId: string, goalId: string, today: string) {
  const rows = (await db.prepare("SELECT date, energy, checkin_at FROM days WHERE user_id=? AND goal_id=? AND date<? AND date>=? ORDER BY date DESC").bind(userId, goalId, today, addDays(today, -3)).all<{ date: string; energy: string | null; checkin_at: string | null }>()).results;
  let n = 0;
  for (let i = 1; i <= 3; i++) { const r = rows.find(x => x.date === addDays(today, -i)); if (r && r.checkin_at && !r.energy) n++; else break; }
  return n;
}

/** 离开了多久：最近一次真实行动（有进度、签到、收尾或主动设为休息）到今天之间空了几天 */
export async function awayDays(db: D1Database, userId: string, goal: GoalRow, today: string) {
  const a = await db.prepare("SELECT MAX(date) AS d FROM daily_tasks WHERE user_id=? AND goal_id=? AND progress>0 AND date<?").bind(userId, goal.id, today).first<{ d: string | null }>();
  const b = await db.prepare("SELECT MAX(date) AS d FROM days WHERE user_id=? AND goal_id=? AND date<? AND (mode='rest' OR energy IS NOT NULL OR wrapup_at IS NOT NULL)").bind(userId, goal.id, today).first<{ d: string | null }>();
  const last = [a?.d, b?.d, addDays(goal.start_date, -1)].filter((x): x is string => !!x).sort().pop()!;
  return Math.max(0, daysBetween(last, today) - 1);
}
export const backTier = (away: number) => (away >= 14 ? "long" : away >= 7 ? "mid" : away >= 3 ? "short" : null);

/** 今天在“今天页”顶部要显示的节律卡片。回归卡优先，其次早安签到，晚上或全部完成后是收尾。 */
export async function rhythmView(db: D1Database, user: AppUser, goal: GoalRow, today: string, rows: TaskRow[]) {
  const day = await dayRow(db, user.id, goal.id, today), hour = hourIn(user.tz);
  const started = rows.some(r => r.progress > 0);
  const away = await awayDays(db, user.id, goal, today), tier = backTier(away);
  // 当天触发过安全提示：不再弹任何和任务有关的卡片
  const quiet = user.quietDate === today;
  const back = tier && !started && !day?.back_choice && !quiet ? { tier } : null;
  const morning = {
    done: !!day?.checkin_at, energy: day?.energy || null, time: day?.time_budget || null,
    advice: morningAdvice(day?.energy || null, day?.time_budget || null),
    // 白天、还没签到、今天还没开始记录才弹；连续跳过 3 天只留小入口
    show: !back && !quiet && !day?.checkin_at && !started && hour >= 5 && hour < 21 && day?.mode !== "rest",
    compact: (await skipStreak(db, user.id, goal.id, today)) >= 3,
  };
  const active = day?.mode === "rest" ? [] : rows.filter(r => !r.skipped);
  const allDone = active.length > 0 && active.every(isDone);
  const wshow = !day?.wrapup_at && (hour >= 21 || allDone);
  const wrapup = { done: !!day?.wrapup_at, note: day?.wrapup_note || "", show: wshow, tomorrow: wshow || day?.wrapup_at ? await tomorrowFirst(db, user.id, today) : null };
  const restart = goal.restart_until && goal.restart_until >= today && goal.restart_from && goal.restart_from <= today ? { until: goal.restart_until } : null;
  return { back, morning, wrapup, restart, backChoice: day?.back_choice || null, quiet };
}

/** 明天的第一件（给晚间收尾预告用） */
export async function tomorrowFirst(db: D1Database, userId: string, today: string) {
  const goal = await activeGoal(db, userId); if (!goal) return null;
  const stage = currentStage(await loadStages(db, goal.id));
  const t = plannedFor(stage, await loadAdjustments(db, goal.id), addDays(today, 1))[0];
  return t ? t.title : null;
}

/** 晚间收尾时伙伴说的话：一定引用今天的真实记录，不泛泛夸奖。 */
export function wrapupLine(rows: TaskRow[], mode: string, next: string | null, note: string, rel: string) {
  const title = (r: TaskRow) => (r.use_light && r.light_title ? r.light_title : r.title);
  const active = mode === "rest" ? [] : rows.filter(r => !r.skipped);
  const done = active.filter(isDone), part = active.filter(r => !isDone(r) && r.progress > 0);
  const coach = rel === "教练";
  let head: string;
  if (mode === "rest") head = "今天是休息日，休息也是计划的一部分。";
  else if (active.length && done.length === active.length) head = coach ? `今天 ${done.length} 件全部完成，「${title(done[done.length - 1])}」也收了尾。执行得很稳。` : `今天 ${done.length} 件都做完了，连「${title(done[done.length - 1])}」也没落下。`;
  else if (done.length) head = coach ? `今天完成了 ${done.length} 件，「${title(done[0])}」到位了。没做完的不记欠账。` : `今天完成了 ${done.length} 件，「${title(done[0])}」做完了。剩下的不记欠账。`;
  else if (part.length) head = `「${title(part[0])}」做了 ${part[0].progress}/${effTarget(part[0])} ${part[0].unit}，开了头就算数。`;
  else head = "今天没顾上也没关系，明天我们从最小的一步开始。";
  const heard = note ? "你说的那句话我记下了。" : "";
  const tail = next ? `明天第一件是「${next}」，到时候我陪你开始。` : "明天见。";
  return [head, heard, tail].filter(Boolean).join("\n");
}
