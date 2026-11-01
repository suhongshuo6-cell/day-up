/* 账号：邮箱 + 密码（PBKDF2-SHA256），会话令牌只存哈希，Cookie 为 HttpOnly + SameSite=Lax。 */
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import type { MiddlewareHandler } from "hono";
import { ApiError, type AppUser, type Ctx, type HonoEnv, nowIso, uid } from "./http";

const COOKIE = "du_session";
const SESSION_DAYS = 30;
const ITER = 100_000; // Workers 的 PBKDF2 上限

export const b64u = (buf: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const fromB64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), ch => ch.charCodeAt(0));
export async function sha256(s: string) { return b64u(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))); }

export async function hashPassword(password: string, salt?: string) {
  const saltBytes = salt ? fromB64u(salt) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: saltBytes, iterations: ITER }, key, 256);
  return { hash: b64u(bits), salt: b64u(saltBytes) };
}
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
export async function verifyPassword(password: string, hash: string, salt: string) {
  return safeEqual((await hashPassword(password, salt)).hash, hash);
}

export async function createSession(c: Ctx, userId: string) {
  const token = b64u(crypto.getRandomValues(new Uint8Array(32)));
  const expires = new Date(Date.now() + SESSION_DAYS * 86400000);
  await c.env.DB.prepare("INSERT INTO sessions(token_hash,user_id,created_at,expires_at) VALUES(?,?,?,?)").bind(await sha256(token), userId, nowIso(), expires.toISOString()).run();
  setCookie(c, COOKIE, token, { httpOnly: true, sameSite: "Lax", path: "/", secure: new URL(c.req.url).protocol === "https:", expires });
}
export async function destroySession(c: Ctx) {
  const token = getCookie(c, COOKIE);
  if (token) await c.env.DB.prepare("DELETE FROM sessions WHERE token_hash=?").bind(await sha256(token)).run();
  deleteCookie(c, COOKIE, { path: "/" });
}

export type UserRow = { id: string; email: string; name: string; tz: string; companion_id: string; rel: string; remind: string; personality: string | null; memory_on: number; created_at: string; adult_at: string | null; quiet_date: string | null; spice: string; push_muted: number; push_off: string };
export const USER_COLS = "u.id,u.email,u.name,u.tz,u.companion_id,u.rel,u.remind,u.personality,u.memory_on,u.created_at,u.adult_at,u.quiet_date,u.spice,u.push_muted,u.push_off";
/** 恋人、反差浪漫只给确认过已满 18 岁的账号；没确认过的按朋友、角色默认性格相处。 */
export const ROMANCE_PERSONALITY = "intense";
export const offList = (raw: string) => { try { const v = JSON.parse(raw); return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []; } catch { return []; } };
export const toUser = (r: UserRow): AppUser => ({
  id: r.id, email: r.email, name: r.name, tz: r.tz, companionId: r.companion_id,
  rel: r.rel === "恋人" && !r.adult_at ? "朋友" : r.rel, remind: r.remind,
  personality: r.personality === ROMANCE_PERSONALITY && !r.adult_at ? null : r.personality, memoryOn: !!r.memory_on,
  createdAt: r.created_at, adult: !!r.adult_at, quietDate: r.quiet_date, spice: r.spice || "本色", pushMuted: !!r.push_muted, pushOff: offList(r.push_off),
});
export const loadUser = async (db: D1Database, id: string) => toUser((await db.prepare(`SELECT ${USER_COLS} FROM users u WHERE u.id=?`).bind(id).first<UserRow>())!);

export async function currentUser(c: Ctx): Promise<AppUser | null> {
  const token = getCookie(c, COOKIE); if (!token) return null;
  const row = await c.env.DB.prepare(
    `SELECT ${USER_COLS} FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?`,
  ).bind(await sha256(token), nowIso()).first<UserRow>();
  return row ? toUser(row) : null;
}

export const requireUser: MiddlewareHandler<HonoEnv> = async (c, next) => {
  const user = await currentUser(c);
  if (!user) throw new ApiError(401, "UNAUTHENTICATED", "请先登录。");
  c.set("user", user);
  await next();
};

/** 同源校验：改动数据的请求必须来自本站页面。 */
export const sameOrigin: MiddlewareHandler<HonoEnv> = async (c, next) => {
  if (!["GET", "HEAD", "OPTIONS"].includes(c.req.method)) {
    const origin = c.req.header("origin");
    if (!origin || origin !== new URL(c.req.url).origin) throw new ApiError(403, "BAD_ORIGIN", "请求来源不正确，请刷新页面后重试。");
  }
  await next();
};

/** 限流：同一 key 在窗口内最多 limit 次。 */
export async function limit(c: Ctx, key: string, max: number, minutes: number) {
  const since = new Date(Date.now() - minutes * 60000).toISOString();
  const row = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM auth_attempts WHERE key=? AND created_at>?").bind(key, since).first<{ n: number }>();
  if ((row?.n || 0) >= max) throw new ApiError(429, "RATE_LIMITED", "尝试次数太多，请稍后再试。");
  await c.env.DB.prepare("INSERT INTO auth_attempts(id,key,created_at) VALUES(?,?,?)").bind(uid("att"), key, nowIso()).run();
}
