/* 通用：错误类型、环境变量类型、ID 与输入校验。 */
import type { Context } from "hono";

export type Env = {
  DB: D1Database;
  ASSETS: Fetcher;
  AI_MODE?: string;
  DIFY_BASE_URL?: string;
  DIFY_CHAT_API_KEY?: string;
  DIFY_PLAN_API_KEY?: string;
};
export type AppUser = {
  id: string; email: string; name: string; tz: string; companionId: string; rel: string; remind: string; personality: string | null; memoryOn: boolean;
  createdAt: string; adult: boolean; quietDate: string | null;
};
export type HonoEnv = { Bindings: Env; Variables: { user: AppUser } };
export type Ctx = Context<HonoEnv>;

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}

export const uid = (prefix: string) => `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
export const nowIso = () => new Date().toISOString();

export async function body(c: Ctx): Promise<Record<string, unknown>> {
  const type = c.req.header("content-type") || "";
  if (!type.includes("application/json")) throw new ApiError(415, "JSON_REQUIRED", "请求格式不正确。");
  const raw = await c.req.text();
  if (raw.length > 20_000) throw new ApiError(413, "TOO_LARGE", "内容太长了。");
  try { const v = JSON.parse(raw || "{}"); if (v && typeof v === "object" && !Array.isArray(v)) return v; } catch { /* 落到下面 */ }
  throw new ApiError(400, "INVALID_JSON", "请求格式不正确。");
}

export function str(v: unknown, field: string, max: number, { min = 1, optional = false } = {}): string {
  if ((v == null || v === "") && optional) return "";
  if (typeof v !== "string") throw new ApiError(400, "INVALID_INPUT", `${field}格式不正确。`);
  const s = v.trim();
  if (s.length < min) throw new ApiError(400, "INVALID_INPUT", `请填写${field}。`);
  if (s.length > max) throw new ApiError(400, "INVALID_INPUT", `${field}最多 ${max} 个字。`);
  return s;
}
export function num(v: unknown, field: string, min: number, max: number): number {
  const n = typeof v === "string" ? Number(v) : v;
  if (typeof n !== "number" || !Number.isFinite(n) || n < min || n > max) throw new ApiError(400, "INVALID_INPUT", `${field}超出范围。`);
  return n;
}
export function oneOf<T extends string>(v: unknown, field: string, opts: readonly T[]): T {
  if (typeof v !== "string" || !opts.includes(v as T)) throw new ApiError(400, "INVALID_INPUT", `${field}不正确。`);
  return v as T;
}
