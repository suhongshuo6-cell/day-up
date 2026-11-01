/* 日期工具：业务日期一律是用户时区下的 YYYY-MM-DD，星期从周一（0）开始。 */

export function todayIn(tz: string, now = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  } catch {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  }
}
export function hourIn(tz: string, now = new Date()): number {
  try { return Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hour12: false }).format(now)) % 24; } catch { return 9; }
}
/** 用户时区下今天的第几分钟 */
export function minuteIn(tz: string, now = new Date()): number {
  try { const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false }).format(now).split(":").map(Number); return (h % 24) * 60 + m; } catch { return 9 * 60; }
}
const toUTC = (d: string) => { const [y, m, day] = d.split("-").map(Number); return Date.UTC(y, m - 1, day); };
const fromUTC = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (d: string, n: number) => fromUTC(toUTC(d) + n * 86400000);
export const daysBetween = (a: string, b: string) => Math.round((toUTC(b) - toUTC(a)) / 86400000);
export const weekday = (d: string) => (new Date(toUTC(d)).getUTCDay() + 6) % 7;
export const weekStart = (d: string) => addDays(d, -weekday(d));
export const isDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(toUTC(s));

const WK = ["一", "二", "三", "四", "五", "六", "日"];
export const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
export const mdCn = (d: string) => `${Number(d.slice(5, 7))} 月 ${Number(d.slice(8, 10))} 日`;
export const ymdCn = (d: string) => `${d.slice(0, 4)} 年 ${mdCn(d)}`;
export const wkCn = (d: string) => `周${WK[weekday(d)]}`;
export const WEEKDAY_CN = WK;
