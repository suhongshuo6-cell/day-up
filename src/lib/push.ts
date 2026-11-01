/* 把伙伴的主动消息送到手机上：Cron 每 15 分钟扫一次开了推送的人。判断和打开页面时是同一套（invite.ts），只是发完多推一条通知。 */
import { character } from "./companions";
import { USER_COLS, toUser, type UserRow } from "./auth";
import { nowIso, type AppUser, type Env } from "./http";
import { PUSH_TAB, PUSH_TYPES, pushCopy, pushTtl } from "./invite";
import { createInvite, findInvite } from "./proactive";
import { trackUser } from "./events";
import { hourIn, minuteIn, todayIn } from "./time";
import { pushConfigured, sendPush, type PushSub } from "./webpush";

const SCAN_USERS = 500, MAX_SENDS = 100, WORKERS = 5;

/** 发给这个人的所有设备。服务说订阅没了（404/410）就删掉，其余失败留着下次再试。 */
export async function deliver(env: Env, userId: string, payload: unknown, ttl: number) {
  const db = env.DB, subs = (await db.prepare("SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id=?").bind(userId).all<PushSub>()).results;
  const out = { ok: 0, gone: 0, failed: 0 };
  await Promise.all(subs.map(async sub => {
    const status = await sendPush(env, sub, payload, ttl);
    if (status >= 200 && status < 300) { out.ok++; await db.prepare("UPDATE push_subscriptions SET last_ok_at=? WHERE endpoint=?").bind(nowIso(), sub.endpoint).run(); }
    else if (status === 404 || status === 410) { out.gone++; await db.prepare("DELETE FROM push_subscriptions WHERE endpoint=?").bind(sub.endpoint).run(); }
    else { out.failed++; console.error("push rejected", status, new URL(sub.endpoint).host); }
  }));
  return out;
}

async function pushOne(env: Env, user: AppUser, now: Date) {
  const pick = await findInvite(env.DB, user, { scheduled: true, off: user.pushOff, now });
  const made = pick && await createInvite(env, user, pick, { pushed: true });
  if (!made) return false;
  const name = character(user.companionId).name, date = todayIn(user.tz, now), tab = PUSH_TAB[made.reason];
  const sent = await deliver(env, user.id, { ...pushCopy(name, made.text, made.life.note), url: `/?open=${tab}&from=push&r=${made.reason}`, tag: `du-${made.reason}-${date}`, reason: made.reason }, pushTtl(minuteIn(user.tz, now)));
  await trackUser(env.DB, user.id, "push_sent", { reason: made.reason, ok: sent.ok, gone: sent.gone, failed: sent.failed });
  if (made.thread) await trackUser(env.DB, user.id, "thread_asked");
  return true;
}

/** 定时扫描。人多时随机取一批，几轮之内都能轮到；单个人出错不影响别人。 */
export async function sweepPush(env: Env, now = new Date()) {
  if (!pushConfigured(env)) { console.warn("push sweep skipped: VAPID 未配置"); return { scanned: 0, sent: 0 }; }
  const rows = (await env.DB.prepare(`SELECT ${USER_COLS} FROM users u WHERE u.push_muted=0 AND u.remind<>'安静' AND EXISTS (SELECT 1 FROM push_subscriptions s WHERE s.user_id=u.id) ORDER BY RANDOM() LIMIT ?`).bind(SCAN_USERS).all<UserRow>()).results;
  // 夜里的人和全关了的人不用查库
  const queue = rows.map(toUser).filter(u => { const h = hourIn(u.tz, now); return h >= 7 && h < 23 && !PUSH_TYPES.every(t => u.pushOff.includes(t)); });
  let sent = 0;
  await Promise.all(Array.from({ length: WORKERS }, async () => {
    for (let u = queue.shift(); u && sent < MAX_SENDS; u = queue.shift()) {
      try { if (await pushOne(env, u, now)) sent++; } catch (e) { console.error("push sweep failed", e); }
    }
  }));
  return { scanned: rows.length, sent };
}
