/* 伙伴什么时候主动开口：只有判断，不碰数据库。打开页面时的拉取和定时扫描用同一套规则，所以共用配额，同一条消息不会说两遍。
   - 配额：安静 0 / 适度 2 / 活跃 3；23 点到 7 点不开口；触发过安全提示的当天不开口。
   - 优先级：说过的事到日子了 > 隔了几天 > 早上 > 傍晚还有事 > 下午（活跃档）。
   - 连着 3 次没回：至少隔两天再开口。 */
import type { InviteReason } from "./ai";
import { crossesLine } from "./persona";
import { todayIn } from "./time";

export type RecentMsg = { role: string; source: string; created_at: string };
export type OpenThread = { due_date: string };
type Base = { remind: string; hour: number; date: string; tz: string; recent: RecentMsg[]; now: number };

/** 通知设置里可以单独关掉的类型 */
export const PUSH_TYPES = ["morning", "afternoon", "task", "thread", "back"] as const satisfies readonly InviteReason[];
export const INVITE_QUOTA: Record<string, number> = { 安静: 0, 适度: 2, 活跃: 3 };

const invitesOn = (f: Base) => f.recent.filter(m => m.source.startsWith("invite:") && todayIn(f.tz, new Date(m.created_at)) === f.date);
const sinceOf = (now: number) => (iso?: string | null) => (iso ? now - Date.parse(iso) : Infinity);

/** 现在能不能开口（还不管说什么）。先过这一关再查别的，省掉大多数查询。 */
export function inviteOpen(f: Base & { quietDate: string | null }): boolean {
  const quota = INVITE_QUOTA[f.remind] ?? 2, since = sinceOf(f.now);
  if (!quota || f.hour < 7 || f.hour >= 23 || f.quietDate === f.date) return false;
  // 初次见面的招呼不占主动次数
  const today = invitesOn(f);
  if (today.length >= quota || since(today[0]?.created_at) < (f.remind === "活跃" ? 2 : 3) * 3600_000 || since(f.recent[0]?.created_at) < 15 * 60_000) return false;
  // 连着 3 次找 TA 都没回：自己识趣一点，至少隔两天再开口
  const replied = f.recent.findIndex(m => m.role === "user"), unanswered = (replied < 0 ? f.recent : f.recent.slice(0, replied)).filter(m => m.source.startsWith("invite:"));
  return !(unanswered.length >= 3 && since(unanswered[0].created_at) < 48 * 3600_000);
}

/** TA 说过的事到日子了：当天中午到傍晚大概正在忙，不打扰。 */
export const threadReady = (t: OpenThread, date: string, hour: number) => t.due_date < date || hour < 12 || hour >= 17;

/** 这次说什么。off 是通知设置里关掉的类型：关掉的跳过，看下一个。 */
export function inviteReason(f: Base & { thread: boolean; hasNext: boolean; mode: string; lastRecord?: string | null; off?: readonly string[] }): InviteReason | null {
  const since = sinceOf(f.now), today = invitesOn(f), on = (r: InviteReason) => !f.off?.includes(r);
  const had = (r: string) => today.some(m => m.source === `invite:${r}`);
  const lastUser = f.recent.find(m => m.role === "user")?.created_at;
  const away = Math.min(since(lastUser), since(f.lastRecord));
  if (f.thread && on("thread")) return "thread";
  if (on("back") && away > 2 * 86400_000 && Number.isFinite(away) && !today.length) return "back";
  if (on("morning") && !today.length && f.hour < 12) return "morning";
  if (on("task") && f.hour >= 18 && f.hasNext && f.mode !== "rest" && !had("task")) return "task";
  if (on("afternoon") && f.remind === "活跃" && f.hour >= 13 && f.hour < 18 && !had("afternoon")) return "afternoon";
  return null;
}

/* ---------- 定时推送多出来的两条：不卡点、不过夜 ---------- */
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const WINDOW_START: Record<InviteReason, number> = { morning: 420, thread: 420, back: 420, afternoon: 780, task: 1080 };
/** 朋友不会每天准点发消息：每人每天在时段开始后的两小时内错开，早上的最晚 9 点前 */
export const pushDue = (userId: string, date: string, reason: InviteReason, minute: number) => minute >= WINDOW_START[reason] + hash(userId + date) % 120;
/** 手机没联网时推送服务最多存多久：最多 3 小时，且不能拖到 23 点以后才送达 */
export const pushTtl = (minute: number) => Math.max(60, Math.min(3 * 3600, (23 * 60 - minute) * 60));

/* ---------- 通知文案 ---------- */
/** 拿没做的事、断掉的记录或关系压人的话，不能出现在主动消息里 */
const NAG = /(又|还|都|怎么|竟然|居然)(是)?(没|没有)(完成|做|打卡|开始)|没完成|没做完|未完成|落下|欠账|断签|连续\s*\d+\s*天|失望|偷懒|再不|去哪了|可算回来|等你|不理你|放弃/;
export const nagging = (t: string) => NAG.test(t) || crossesLine(t);

const TITLE_MAX = 18, BODY_MAX = 40;
const size = (s: string) => [...s].length;
/** 太长就在标点处断开；找不到标点才硬切 */
function cut(s: string, max: number) {
  const ch = [...s];
  if (ch.length <= max) return [s, ""];
  let at = -1;
  for (let i = max - 1; i >= Math.floor(max / 2); i--) if (/[，,。！!？?；;、…~～ ]/.test(ch[i])) { at = i; break; }
  return at < 0 ? [ch.slice(0, max - 1).join("") + "…", ch.slice(max - 1).join("")] : [ch.slice(0, at).join(""), ch.slice(at + 1).join("").trim()];
}
/** 标题“伙伴名：一句话”，正文不超过 40 字。消息只有一句时，正文用 TA 今天的便签。 */
export function pushCopy(name: string, text: string, note: string) {
  const parts = text.split(/\n+/).map(s => s.trim()).filter(Boolean);
  const [head, over] = cut(parts[0] || note, TITLE_MAX);
  const rest = [over, ...parts.slice(1)].filter(Boolean).join(" ");
  const body = cut(rest || (head === note ? "" : note), BODY_MAX)[0];
  return { title: `${name}：${head}`, body: nagging(body) ? "" : body };
}
export { size as textSize, BODY_MAX };

/** 点开去哪：和今天的事有关的去今天页，聊天性质的去对话 */
export const PUSH_TAB: Record<InviteReason, "today" | "chat"> = { morning: "today", task: "today", back: "today", afternoon: "chat", thread: "chat" };
