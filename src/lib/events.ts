/* 埋点：先记 PRD 列出的核心事件，用来看漏斗（注册 → 建目标 → 首件完成 → 次日 → 第 1 周 → 第 4 周）。
   - 只存哈希后的用户标识；未登录时用浏览器里的随机标识，同样哈希后再存。
   - props 只允许数字、布尔和很短的标签，不放用户写下的任何内容。
   - 埋点失败不影响正常功能。 */
import { sha256 } from "./auth";
import { nowIso, uid } from "./http";

/** 服务端自己记的事件 */
export const SERVER_EVENTS = [
  "register", "draft_generated", "goal_confirmed", "task_record", "first_task_done", "mode_change",
  "metric_record", "stage_advance", "review_generate", "review_adopt", "chat_send", "crisis_hit", "long_chat_nudge", "feedback",
  "adult_confirm", "morning_checkin", "evening_wrapup", "back_confirm", "comeback_done",
  "companion_poke", "companion_silent", "thread_found", "thread_asked", "memory_hint",
  "push_subscribe", "push_unsubscribe", "push_prefs", "push_sent",
] as const;
/** 前端可以上报的事件（POST /api/events 只收这些） */
export const CLIENT_EVENTS = [
  "app_open", "landing_view", "demo_open", "register_start", "review_open", "focus_start", "focus_done", "focus_minimize",
  "island_click", "voice_used", "two_min_start", "focus_partial", "back_shown", "companion_cue_off",
  "story_ask", "memory_hint_ok", "cast_preview", "cast_vibe",
  "push_open", "push_prompt_shown", "push_prompt_ok", "pwa_installed",
] as const;

export const userHash = async (userId: string) => "u_" + (await sha256("dayup-evt:" + userId)).slice(0, 24);
export const anonHash = async (anon: string) => "a_" + (await sha256("dayup-anon:" + anon)).slice(0, 24);

/** 只保留最多 8 个键；值只能是有限数字、布尔或不超过 32 字的标签 */
export function cleanProps(p: unknown): Record<string, number | boolean | string> {
  const out: Record<string, number | boolean | string> = {};
  if (!p || typeof p !== "object" || Array.isArray(p)) return out;
  for (const [k, v] of Object.entries(p).slice(0, 8)) {
    if (!/^[a-zA-Z][a-zA-Z0-9_]{0,23}$/.test(k)) continue;
    if (typeof v === "number" && Number.isFinite(v)) out[k] = Math.round(v * 100) / 100;
    else if (typeof v === "boolean") out[k] = v;
    else if (typeof v === "string" && v.length <= 32 && /^[\w一-龥:.\-/ ]*$/.test(v)) out[k] = v;
  }
  return out;
}

export async function track(db: D1Database, who: string, name: string, props: Record<string, unknown> = {}) {
  try {
    await db.prepare("INSERT INTO events(id,user_hash,name,props_json,at) VALUES(?,?,?,?,?)").bind(uid("evt"), who, name, JSON.stringify(cleanProps(props)), nowIso()).run();
  } catch (e) { console.error("track failed", name, e); }
}
/** 记一次已登录用户的事件 */
export const trackUser = async (db: D1Database, userId: string, name: (typeof SERVER_EVENTS)[number], props: Record<string, unknown> = {}) =>
  track(db, await userHash(userId), name, props);
/** 这个用户是否已经有过某个事件（例如“首件完成”只记一次） */
export const hasEvent = async (db: D1Database, userId: string, name: string) =>
  !!(await db.prepare("SELECT 1 FROM events WHERE user_hash=? AND name=? LIMIT 1").bind(await userHash(userId), name).first());
