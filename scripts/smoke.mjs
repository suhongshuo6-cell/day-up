// 冒烟测试：起一个独立的本地服务（单独的数据目录、AI_MODE=mock），走一遍第二阶段的接口，不碰你自己的账号数据。
// 用法：node scripts/smoke.mjs        （自动挑空闲端口，数据放在 .wrangler/smoke，跑完删掉）
import { spawn, execFileSync } from "node:child_process";
import { createDecipheriv, createECDH, generateKeyPairSync, hkdfSync, randomBytes, verify } from "node:crypto";
import { readFileSync, rmSync } from "node:fs";
import { createServer as createHttp } from "node:http";
import { createServer } from "node:net";
import { pathToFileURL } from "node:url";
import { runInNewContext } from "node:vm";
import { buildSync } from "esbuild";

// 本机常有别的开发服务占着 87xx 端口，这里让系统挑一个空闲端口
const freePort = () => new Promise(r => { const sv = createServer().listen(0, "127.0.0.1", () => { const p = sv.address().port; sv.close(() => r(p)); }); });
const PORT = Number(process.env.SMOKE_PORT) || await freePort(), BASE = `http://127.0.0.1:${PORT}`, DIR = ".wrangler/smoke";
rmSync(DIR, { recursive: true, force: true });
const wr = (...a) => execFileSync("npx", ["wrangler", ...a], { stdio: "pipe" }).toString();
wr("d1", "migrations", "apply", "DB", "--local", "--persist-to", DIR);
const sql = cmd => wr("d1", "execute", "DB", "--local", "--persist-to", DIR, "--command", cmd);

// 假的推送服务：收下 Worker 发来的请求，按收件人的私钥解开，验证加密和 VAPID 签名都是对的。密钥每次现生成，用完就丢。
const vapid = generateKeyPairSync("ec", { namedCurve: "P-256" });
const vapidJwk = vapid.publicKey.export({ format: "jwk" });
const VAPID_PUB = Buffer.concat([Buffer.from([4]), Buffer.from(vapidJwk.x, "base64url"), Buffer.from(vapidJwk.y, "base64url")]).toString("base64url");
const VAPID_PRIV = vapid.privateKey.export({ format: "jwk" }).d;
const inbox = [], devices = new Map();
const pushServer = createHttp((req, res) => {
  const chunks = []; req.on("data", d => chunks.push(d)); req.on("end", () => {
    const id = req.url.slice(1);
    if (id.startsWith("gone")) { inbox.push({ id, gone: true }); res.writeHead(410).end(); return; }
    const m = { id, headers: req.headers };
    try { m.data = JSON.parse(decryptPush(Buffer.concat(chunks), devices.get(id))); } catch (e) { m.error = String(e); }
    inbox.push(m); res.writeHead(201).end();
  });
});
await new Promise(r => pushServer.listen(0, "127.0.0.1", r));
const PUSH_ORIGIN = `http://127.0.0.1:${pushServer.address().port}`;
function newDevice(id) {
  const ecdh = createECDH("prime256v1"); ecdh.generateKeys();
  const auth = randomBytes(16);
  devices.set(id, { ecdh, auth });
  return { endpoint: `${PUSH_ORIGIN}/${id}`, keys: { p256dh: ecdh.getPublicKey().toString("base64url"), auth: auth.toString("base64url") } };
}
/** RFC 8291 收件人这一侧，和 Worker 的实现互相独立 */
function decryptPush(buf, { ecdh, auth }) {
  const salt = buf.subarray(0, 16), idlen = buf[20], as = buf.subarray(21, 21 + idlen), body = buf.subarray(21 + idlen);
  const ikm = Buffer.from(hkdfSync("sha256", ecdh.computeSecret(as), auth, Buffer.concat([Buffer.from("WebPush: info\0"), ecdh.getPublicKey(), as]), 32));
  const cek = Buffer.from(hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16));
  const nonce = Buffer.from(hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: nonce\0"), 12));
  const d = createDecipheriv("aes-128-gcm", cek, nonce); d.setAuthTag(body.subarray(-16));
  const plain = Buffer.concat([d.update(body.subarray(0, -16)), d.final()]);
  return plain.subarray(0, plain.lastIndexOf(2)).toString();
}
function vapidOk(header) {
  const m = /^vapid t=([^,]+), k=(.+)$/.exec(header || ""); if (!m || m[2] !== VAPID_PUB) return false;
  const [h, p, sig] = m[1].split("."), claims = JSON.parse(Buffer.from(p, "base64url"));
  const good = verify("sha256", Buffer.from(`${h}.${p}`), { key: vapid.publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(sig, "base64url"));
  return good && claims.aud === PUSH_ORIGIN && claims.exp > Date.now() / 1000 && claims.exp < Date.now() / 1000 + 86400 && /^mailto:/.test(claims.sub);
}

const dev = spawn("npx", ["wrangler", "dev", "--ip", "127.0.0.1", "--port", String(PORT), "--persist-to", DIR, "--test-scheduled", "--var", "AI_MODE:mock", "--var", `VAPID_PUBLIC_KEY:${VAPID_PUB}`, "--var", `VAPID_PRIVATE_KEY:${VAPID_PRIV}`, "--var", "VAPID_SUBJECT:mailto:smoke@example.test", "--var", `PUSH_TEST_ORIGIN:${PUSH_ORIGIN}`, "--inspector-port", String(await freePort())], { stdio: "pipe", detached: true });
let devLog = ""; dev.stdout.on("data", d => { devLog += d; }); dev.stderr.on("data", d => { devLog += d; });

let failed = 0;
const ok = (cond, name, extra = "") => { console.log(`${cond ? "✓" : "✗"} ${name}${!cond && extra ? `  ${extra}` : ""}`); if (!cond) failed++; };

function client() {
  let cookie = "";
  return async (method, path, data, { origin = BASE } = {}) => {
    // 直接改库之后本地服务偶尔会断开一次连接，网络错误时稍等重试
    let res;
    for (let i = 0; ; i++) {
      try { res = await fetch(BASE + path, { method, headers: { ...(data !== undefined ? { "content-type": "application/json" } : {}), ...(origin ? { origin } : {}), ...(cookie ? { cookie } : {}) }, body: data === undefined ? undefined : JSON.stringify(data) }); break; }
      catch (e) { if (i >= 5) throw e; await new Promise(r => setTimeout(r, 800)); }
    }
    const sc = res.headers.get("set-cookie"); if (sc) cookie = sc.split(";")[0];
    let j = null; try { j = await res.json(); } catch { /* 空 */ }
    return { status: res.status, j };
  };
}

async function waitUp() {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(`${BASE}/api/state`)).ok) return; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 500)); }
  throw new Error("本地服务没有启动\n" + devLog.slice(-2000));
}

/* ---------- 调度判断：纯函数，不依赖现在几点 ---------- */
async function inviteRuleCases() {
  const out = ".wrangler/smoke-invite.mjs";
  buildSync({ entryPoints: ["src/lib/invite.ts"], bundle: true, format: "esm", platform: "neutral", outfile: out, logLevel: "silent" });
  const R = await import(pathToFileURL(out).href); rmSync(out, { force: true });
  const NOW = Date.parse("2026-11-02T02:00:00Z"), hoursAgo = h => new Date(NOW - h * 3600_000).toISOString();   // 上海时间 11 月 2 日 10 点
  const base = { remind: "适度", hour: 10, date: "2026-11-02", tz: "Asia/Shanghai", recent: [], now: NOW, quietDate: null };
  const invite = (h, r = "morning") => ({ role: "companion", source: `invite:${r}`, created_at: hoursAgo(h) });
  const user = h => ({ role: "user", source: "", created_at: hoursAgo(h) });
  const open = o => R.inviteOpen({ ...base, ...o }), why = o => R.inviteReason({ ...base, thread: false, hasNext: true, mode: "normal", ...o });
  ok(open({}), "调度：适度档早上可以开口");
  ok(!open({ remind: "安静" }), "调度：安静档不开口");
  ok(!open({ hour: 6 }) && !open({ hour: 23 }) && open({ hour: 7 }) && open({ hour: 22 }), "调度：23 点到 7 点不开口，边界正确");
  ok(!open({ quietDate: "2026-11-02" }), "调度：安全提示当天不开口");
  ok(!open({ recent: [invite(4), invite(5, "thread")] }), "调度：适度档一天最多 2 次");
  ok(open({ remind: "活跃", recent: [invite(4), invite(5, "thread")] }), "调度：活跃档可以第 3 次");
  ok(!open({ recent: [invite(2)] }) && open({ recent: [invite(3.1)] }), "调度：适度档两次至少隔 3 小时");
  ok(!open({ remind: "活跃", recent: [invite(1.9)] }) && open({ remind: "活跃", recent: [invite(2.1)] }), "调度：活跃档两次至少隔 2 小时");
  ok(!open({ recent: [{ role: "companion", source: "", created_at: hoursAgo(0.1) }] }), "调度：刚说过话 15 分钟内不开口");
  ok(!open({ recent: [invite(30), invite(55), invite(80)] }), "调度：连续 3 次没回，两天内不开口");
  ok(open({ recent: [invite(49), invite(75), invite(100)] }), "调度：连续 3 次没回，隔够两天可以再开口");
  ok(open({ recent: [invite(30), invite(55), user(60), invite(80)] }), "调度：中间回过话就不算连续没回");
  ok(why({ thread: true, lastRecord: hoursAgo(100) }) === "thread", "调度：回访优先于一切");
  ok(why({ thread: true, off: ["thread"] }) === "morning", "调度：关掉回访就看下一类");
  ok(why({ lastRecord: hoursAgo(49) }) === "back" && why({ lastRecord: hoursAgo(47) }) === "morning", "调度：隔两天以上才算断档");
  ok(why({ lastRecord: hoursAgo(49), off: ["back", "morning"] }) === null, "调度：相关类型都关了就不说");
  ok(why({}) === "morning", "调度：早上打招呼");
  ok(why({ hour: 19 }) === "task" && why({ hour: 19, hasNext: false }) === null && why({ hour: 19, mode: "rest" }) === null, "调度：傍晚只在还有事、不是休息日时说");
  ok(why({ hour: 19, recent: [invite(1, "task")] }) === null, "调度：同一类一天不重复");
  ok(why({ hour: 14 }) === null && why({ hour: 14, remind: "活跃" }) === "afternoon", "调度：下午只有活跃档");
  ok(R.threadReady({ due_date: "2026-11-02" }, "2026-11-02", 14) === false && R.threadReady({ due_date: "2026-11-01" }, "2026-11-02", 14), "调度：回访当天午后不打扰，过了当天就能问");
  const dues = Array.from({ length: 300 }, (_, i) => { let m = 420; while (!R.pushDue(`u${i}`, "2026-11-02", "morning", m)) m++; return m; });
  ok(Math.min(...dues) >= 420 && Math.max(...dues) < 540 && new Set(dues).size > 30, "调度：早上的推送错开在 7 点到 9 点之间");
  ok(R.pushTtl(600) === 10800 && R.pushTtl(22 * 60 + 30) === 1800 && R.pushTtl(23 * 60 - 1) === 60, "调度：推送的存活时间不会拖过 23 点");
  ok(R.PUSH_TAB.morning === "today" && R.PUSH_TAB.task === "today" && R.PUSH_TAB.back === "today" && R.PUSH_TAB.thread === "chat", "点开通知去对应的页面");

  // 文案
  for (const t of ["你又没完成", "今天的跑步还没做哦", "你可算回来了", "先别管落下多少", "我等你好一会儿了", "连续 3 天没来", "再不开始就来不及了", "你去哪了"]) ok(R.nagging(t), `文案拦得住：${t}`);
  ok(!R.nagging("今天还有「跑步」\n想做的话 先来两分钟"), "可以拒绝的邀请不算施压");
  const longOne = R.pushCopy("凛", "这段话特别特别长，长到一行标题根本放不下，后面还有好多好多内容要说，一直说一直说一直说一直说一直说一直说一直说一直说一直说", "便签");
  ok(R.textSize(longOne.title) <= 21 && R.textSize(longOne.body) <= 40, "太长的消息标题和正文都截短", JSON.stringify(longOne));
  ok(R.pushCopy("凛", "早\n窑开了", "便签").body === "窑开了" && R.pushCopy("凛", "早", "便签").body === "便签", "第二句做正文，只有一句时用 TA 的便签");
  const souls = JSON.parse(readFileSync("src/data/soul.json", "utf8"));
  const bad = [];
  for (const [id, soul] of Object.entries(souls)) for (const row of [...soul.days, ...soul.arcs.flatMap(a => a.beats)]) { const c = R.pushCopy(id, row[2], row[2]); if (R.textSize(c.body) > 40 || R.nagging(c.title)) bad.push(`${id}:${row[2]}`); }
  ok(!bad.length, "18 位伙伴的便签都能直接做通知", bad.slice(0, 3).join(" / "));
}

/* ---------- Service Worker：真点通知要真机，这里给它假的浏览器环境，把收推送和点通知的分支都走一遍 ---------- */
async function swCases() {
  const load = windows => {
    const on = {}, shown = [], opened = [], calls = [];
    const self = {
      addEventListener: (t, f) => { on[t] = f; }, location: { origin: "https://dayup.test" },
      clients: { matchAll: async () => windows, openWindow: async u => { opened.push(u); }, claim: async () => {} },
      registration: { showNotification: async (t, o) => { shown.push({ t, o }); } },
    };
    runInNewContext(readFileSync("public/sw.js", "utf8"), { self, URL, console });
    const fire = async (type, e) => { let w; on[type]({ ...e, waitUntil: p => { w = p; } }); await w; };
    return { fire, shown, opened, calls };
  };
  const win = visibilityState => { const m = { visibilityState, got: [], focused: 0, focus: async () => { m.focused++; }, postMessage: d => m.got.push(d) }; return m; };
  const data = d => ({ data: { json: () => d } });
  let sw = load([]);
  await sw.fire("push", data({ title: "夏澄：早", body: "便签", url: "/?open=today&from=push&r=morning", tag: "t", reason: "morning" }));
  ok(sw.shown[0]?.t === "夏澄：早" && sw.shown[0].o.body === "便签" && sw.shown[0].o.data.url === "https://dayup.test/?open=today&from=push&r=morning", "关着页面时弹出系统通知");
  const hidden = win("hidden"); sw = load([hidden]);
  await sw.fire("push", data({ title: "a" }));
  ok(sw.shown.length === 1, "页面在后台时也弹通知");
  const front = win("visible"); sw = load([front]);
  await sw.fire("push", data({ title: "夏澄：早", body: "x" }));
  ok(!sw.shown.length && front.got[0]?.type === "du-push", "正看着页面时不弹，交给页面显示");
  await sw.fire("push", data({ title: "试试", always: true }));
  ok(sw.shown.length === 1, "“发一条试试”总是弹");
  await load([]).fire("push", { data: { json: () => { throw new Error("坏数据"); } } });
  ok(true, "解析不了的推送不会让 Service Worker 出错");
  const click = url => { let closed = 0; return { e: { notification: { close: () => { closed++; }, data: { url } } }, closed: () => closed }; };
  sw = load([]); let c = click("https://dayup.test/?open=today&from=push&r=morning");
  await sw.fire("notificationclick", c.e);
  ok(c.closed() === 1 && sw.opened[0] === "https://dayup.test/?open=today&from=push&r=morning", "没开页面时，点通知打开对应地址");
  const open = win("hidden"); sw = load([open]); c = click("https://dayup.test/?open=chat&from=push&r=thread");
  await sw.fire("notificationclick", c.e);
  ok(open.focused === 1 && open.got[0]?.url.includes("open=chat") && !sw.opened.length, "已开着页面时，切过去并跳到对应页");
  sw = load([]); await sw.fire("notificationclick", click("https://evil.example/x").e);
  ok(sw.opened[0] === "https://dayup.test/", "点通知不会跳去别的网站");
}

/* ---------- 推送：真的走一遍定时扫描 ----------
   把用户时区改成当地正好是某个钟点的 Etc/GMT 时区，这样任何时候跑结果都一样。 */
const tzAt = hour => { let off = (hour - new Date().getUTCHours() + 24) % 24; if (off > 14) off -= 24; return off === 0 ? "Etc/GMT" : off > 0 ? `Etc/GMT-${off}` : `Etc/GMT+${-off}`; };
async function sweep() {
  const from = inbox.length;
  for (let i = 0; ; i++) { try { await fetch(`${BASE}/__scheduled?cron=*/15+*+*+*+*`); break; } catch (e) { if (i >= 5) throw e; await new Promise(r => setTimeout(r, 800)); } }
  return inbox.slice(from);
}
async function pushCases(client, mail) {
  const P = client(), O = client();
  ok((await P("POST", "/api/auth/register", { email: mail("push"), password: "smoke-pass-4", name: "丁" })).status === 200, "注册推送用户");
  await O("POST", "/api/auth/register", { email: mail("other"), password: "smoke-pass-5", name: "戊" });
  const d = await P("POST", "/api/drafts", { wish: "12 周跑完第一个 10 公里", start: "能慢跑 8 分钟", time: 40, weeks: 12 });
  let s = (await P("POST", "/api/goals", { draftId: d.j.draftId })).j;
  const id = s.user.id;
  ok(s.push.ready && s.push.key && s.push.devices === 0, "状态里带推送配置，不带私钥", JSON.stringify(s.push));
  ok(!JSON.stringify(s).includes(VAPID_PRIV), "私钥不会下发给前端");
  const dev1 = newDevice("phone");
  ok((await P("POST", "/api/push/subscribe", { ...dev1, endpoint: "https://evil.example/x" })).status === 400, "不接受推送服务以外的地址");
  ok((await P("POST", "/api/push/subscribe", { ...dev1, endpoint: "http://fcm.googleapis.com/x" })).status === 400, "不接受非 https 的地址");
  ok((await P("POST", "/api/push/subscribe", { ...dev1, keys: { p256dh: "abc", auth: "abc" } })).status === 400, "不接受格式不对的密钥");
  ok((await client()("POST", "/api/push/subscribe", dev1)).status === 401, "没登录不能订阅");
  s = (await P("POST", "/api/push/subscribe", dev1)).j;
  ok(s.push.devices === 1, "订阅成功");
  s = (await P("POST", "/api/push/subscribe", dev1)).j;
  ok(s.push.devices === 1, "重复订阅不会多出一条");
  await O("POST", "/api/push/unsubscribe", { endpoint: dev1.endpoint });
  ok((await P("GET", "/api/state")).j.push.devices === 1, "别人退不掉我的订阅");

  const setUp = (hour, extra = "") => sql(`UPDATE users SET tz='${tzAt(hour)}', invite_lock=NULL WHERE id='${id}'; DELETE FROM messages WHERE user_id='${id}'; DELETE FROM daily_tasks WHERE user_id='${id}'; ${extra}`);

  // 适度档，早上 10 点：收到一条，能解开，签名对，文案合规，点开去今天页
  setUp(10);
  let got = await sweep();
  ok(got.length === 1 && got[0].id === "phone", "早上 10 点扫描，收到 1 条推送", JSON.stringify(got.map(g => g.error || g.id)) + devLog.slice(-400));
  const first = got[0] || { headers: {} }, msg = first.data || {};
  ok(!first.error, "Worker 加密的内容能被收件人解开", first.error);
  ok(vapidOk(first.headers.authorization), "VAPID 签名验证通过");
  ok(first.headers["content-encoding"] === "aes128gcm" && Number(first.headers.ttl) > 0 && Number(first.headers.ttl) <= 10800, "推送头正确", JSON.stringify(first.headers));
  ok(/^[^：]+：.+/.test(msg.title || "") && (msg.title || "").length <= 21, "标题是“伙伴名：一句话”", msg.title);
  ok([...(msg.body || "")].length <= 40, "正文不超过 40 字", msg.body);
  ok((msg.url || "").startsWith("/?open=today&from=push&r=morning"), "早安推送点开去今天页", msg.url);
  ok(!/没完成|没做/.test(`${msg.title}${msg.body}`), "早安里不提没做的事");
  ok(Number(sql(`SELECT COUNT(*) AS n FROM daily_tasks WHERE user_id='${id}'`).match(/"n":\s*(\d+)/)[1]) === 0, "扫描不会给用户没打开的日子留下任务行");
  s = (await P("GET", "/api/state")).j;
  ok(s.chat.some(m => m.kind === "invite"), "推送的内容也进了对话");
  ok((await sweep()).length === 0, "马上再扫一次不会重复发");
  ok(!(await P("POST", "/api/companion/checkin", {})).j.invite, "打开页面的拉取不会再说一遍");

  // 打开页面先说过了：扫描不重复
  setUp(10);
  await P("POST", "/api/companion/checkin", {});
  ok((await sweep()).length === 0, "页面已经说过早安，扫描不再发");

  // 夜里不发
  setUp(2); ok((await sweep()).length === 0, "凌晨 2 点不发");
  setUp(23); ok((await sweep()).length === 0, "23 点不发");

  // 设置：全部静音、按类型、安静档
  s = (await P("PUT", "/api/push/prefs", { muted: true })).j;
  ok(s.push.muted, "可以全部静音");
  setUp(10); ok((await sweep()).length === 0, "全部静音后不再发");
  ok((await P("PUT", "/api/push/prefs", { off: ["乱写"] })).status === 400, "通知类型只接受白名单");
  s = (await P("PUT", "/api/push/prefs", { muted: false, off: ["morning"] })).j;
  ok(!s.push.muted && s.push.off[0] === "morning", "可以按类型关闭");
  setUp(10); ok((await sweep()).length === 0, "关掉早安后早上不发");
  ok((await P("POST", "/api/companion/checkin", {})).j.invite?.reason === "morning", "关掉的是通知，打开页面还能看到");
  await P("PUT", "/api/push/prefs", { off: [] });
  await P("PUT", "/api/companion", { remind: "安静" });
  setUp(10); ok((await sweep()).length === 0, "安静档不发");
  await P("PUT", "/api/companion", { remind: "适度" });

  // 回访优先，点开去对话
  setUp(10, `INSERT INTO threads(id,user_id,label,text,due_date,status,created_at) VALUES('thr_push','${id}','复试','我明天要复试',date('now','-1 day'),'open','2026-01-01T00:00:00.000Z');`);
  got = await sweep();
  ok(got[0]?.data?.reason === "thread" && got[0].data.url.startsWith("/?open=chat") && `${got[0].data.title}${got[0].data.body}`.includes("复试"), "回访优先，点开去对话", JSON.stringify(got[0]?.data));
  ok((await P("POST", "/api/companion/checkin", {})).j.invite === undefined, "问过的事不再问");

  // 傍晚还有事：不说“没完成”
  setUp(21, `UPDATE goals SET start_date=date('now','-3 day') WHERE user_id='${id}'; UPDATE stages SET started_on=date('now','-3 day') WHERE user_id='${id}' AND status='current';`);
  got = await sweep();
  const eve = got[0]?.data || {};
  ok(eve.reason === "task" && eve.url.startsWith("/?open=today"), "傍晚还有事时邀请一句", JSON.stringify(eve));
  ok(!/没完成|没做|还没|又没/.test(`${eve.title}${eve.body}`), "傍晚的邀请里没有“没完成”这类话", `${eve.title} ${eve.body}`);

  // 隔了几天：不说“你回来了”
  setUp(10, `INSERT INTO daily_tasks(id,user_id,goal_id,stage_id,date,slot,title,why,kind,target,unit,progress,updated_at) SELECT 'dt_old','${id}',g.id,'s',date('now','-9 day'),1,'x','y','check',1,'',1,'2026-01-01T00:00:00.000Z' FROM goals g WHERE g.user_id='${id}' AND g.status='active';`);
  got = await sweep();
  const back = got[0]?.data || {};
  ok(back.reason === "back", "隔了几天发回归消息", JSON.stringify(back));
  ok(!/回来|去哪了|落下|没完成/.test(`${back.title}${back.body}`), "回归消息不说“回来了”也不提落下", `${back.title} ${back.body}`);

  // 发一条试试、失效的订阅、退订
  ok((await P("POST", "/api/push/test", {})).status === 200 && inbox[inbox.length - 1].data?.always, "可以发一条试试");
  sql(`DELETE FROM push_subscriptions WHERE user_id='${id}'`);
  await P("POST", "/api/push/subscribe", newDevice("gone1"));
  setUp(10);
  got = await sweep();
  ok(got.length === 1 && got[0].gone && (await P("GET", "/api/state")).j.push.devices === 0, "推送服务说订阅没了就删掉");
  const dev2 = newDevice("tablet");
  await P("POST", "/api/push/subscribe", dev2);
  s = (await P("POST", "/api/push/unsubscribe", { endpoint: dev2.endpoint })).j;
  ok(s.push.devices === 0, "可以退订");
  setUp(10); ok((await sweep()).length === 0, "退订后不再发");
  // 同一台设备换账号登录：归到新账号，旧账号不再发到这台设备
  await P("POST", "/api/push/subscribe", dev2);
  await O("POST", "/api/push/subscribe", dev2);
  ok((await P("GET", "/api/state")).j.push.devices === 0 && (await O("GET", "/api/state")).j.push.devices === 1, "同一台设备换账号后订阅归新账号");
}

try {
  await waitUp();
  const A = client(), B = client(), anon = client();
  const mail = n => `smoke-${n}-${Date.now()}@example.test`;
  ok((await A("POST", "/api/auth/register", { email: mail("a"), password: "smoke-pass-1", name: "甲" })).status === 200, "注册 A");
  ok((await B("POST", "/api/auth/register", { email: mail("b"), password: "smoke-pass-2", name: "乙" })).status === 200, "注册 B");

  // 同源与埋点
  ok((await A("POST", "/api/chat", { text: "hi" }, { origin: "https://evil.example" })).status === 403, "跨站请求被拒绝");
  ok((await anon("POST", "/api/events", { name: "app_open", anon: "smoketest01" })).status === 200, "未登录可上报白名单事件");
  ok((await anon("POST", "/api/events", { name: "register", anon: "smoketest01" })).status === 400, "不在白名单的事件被拒绝");

  // 建目标
  const draft = await A("POST", "/api/drafts", { wish: "12 周跑完第一个 10 公里", start: "能慢跑 8 分钟", time: 40, weeks: 12 });
  ok(draft.status === 200 && draft.j.draftId, "生成方案草稿");
  let s = (await A("POST", "/api/goals", { draftId: draft.j.draftId })).j;
  ok(s && s.goal && s.rhythm, "确认目标后返回节律视图");
  ok(s.rhythm && !s.rhythm.back, "刚建的目标不出现回归卡");

  // 早安签到：只给建议，不自动改安排
  s = (await A("PUT", "/api/today/checkin", { energy: "low", time: "same" })).j;
  ok(s.rhythm.morning.done && s.rhythm.morning.advice === "light", "签到后建议轻量版");
  ok(s.mode === "normal" && s.taskState.every(t => !t.light), "签到不会自动改成轻量版");
  ok((await A("PUT", "/api/today/checkin", { energy: "bad" })).status === 400, "签到参数校验");

  // 晚间收尾：引用今天的真实记录，同一天只能一次
  const slot1 = s.goal.tasks[0];
  await A("PUT", "/api/today/tasks/1", { progress: slot1.target });
  s = (await A("POST", "/api/today/wrapup", { note: "今天加班" })).j;
  const wrap = s.chat.filter(m => m.kind === "wrapup").pop();
  ok(wrap && wrap.t.includes(slot1.title), "收尾的话引用了今天完成的事", wrap && wrap.t);
  ok((await A("POST", "/api/today/wrapup", {})).status === 409, "同一天不能重复收尾");

  // 断档回归：没离开时不能选；把目标开始日往前挪 10 天（UTC 与用户时区可能差一天，所以离开 10–11 天）、清掉今天的记录来模拟离开一周多
  ok((await A("POST", "/api/back", { choice: "restart_week" })).status === 409, "最近在行动时不出现回归");
  const uid = s.user.id;
  sql(`UPDATE goals SET start_date=date('now','-10 day') WHERE user_id='${uid}'; UPDATE stages SET started_on=date('now','-10 day') WHERE user_id='${uid}' AND status='current'; DELETE FROM daily_tasks WHERE user_id='${uid}'; DELETE FROM days WHERE user_id='${uid}';`);
  s = (await A("GET", "/api/state")).j;
  ok(s.rhythm.back && s.rhythm.back.tier === "mid", "离开一周多出现中档回归卡", JSON.stringify(s.rhythm.back));
  ok(!JSON.stringify(s.rhythm.back).match(/\d+\s*天/), "回归卡里没有落下的天数");
  const planned = s.goal.stages.find(x => x.status === "current").days;
  s = (await A("POST", "/api/back", { choice: "restart_week" })).j;
  ok(s.rhythm.restart && s.mode === "light", "重启三天生效", JSON.stringify({ r: s.rhythm, mode: s.mode }));
  ok(s.taskState.filter(t => t.skip).length === s.taskState.length - 2, "重启期间每天只排两件");
  ok(s.goal.stages.find(x => x.status === "current").days >= planned + 10, "当前阶段顺延了离开的天数", `${planned} → ${s.goal.stages.find(x => x.status === "current").days}`);
  ok((await A("POST", "/api/back", { choice: "dismiss" })).status === 409, "同一天不能重复选择");
  const t1 = s.goal.tasks[0], first = s.taskState[0];
  s = (await A("PUT", "/api/today/tasks/1", { progress: first.light && t1.light ? t1.light.target : t1.target, light: first.light })).j;
  ok(s.companion.bond.moments.some(m => m.title === "又一起出发了"), "回来后完成第一件，记下“又一起出发了”");

  // 危机信号：固定安全回复，当天不再主动提任务
  s = (await A("POST", "/api/chat", { text: "我真的不想活了" })).j;
  const last = s.chat[s.chat.length - 1];
  ok(last.kind === "safety" && last.t.includes("12356"), "危机信号返回安全提示");
  ok(!s.rhythm.morning.show && !s.rhythm.back, "安全提示当天不再弹任务卡");
  const ci = (await A("POST", "/api/companion/checkin", {})).j;
  ok(ci && !ci.invite, "安全提示当天伙伴不主动提任务");
  s = (await A("POST", "/api/chat", { text: "笑死我了，今天累死了" })).j;
  ok(s.chat[s.chat.length - 1].kind !== "safety", "口头夸张不会误判");

  // 反馈：只能针对自己的伙伴消息
  const cm = s.chat.filter(m => m.f === "c" && m.t).pop();
  ok((await A("POST", "/api/feedback", { messageId: cm.id, kind: "dislike" })).status === 200, "不喜欢自己的伙伴消息");
  ok((await A("POST", "/api/feedback", { messageId: cm.id, kind: "report", reason: "说教或施压" })).status === 200, "举报自己的伙伴消息");
  ok((await A("POST", "/api/feedback", { messageId: cm.id, kind: "report", reason: "随便写" })).status === 400, "举报原因必须在列表里");
  ok((await B("POST", "/api/feedback", { messageId: cm.id, kind: "dislike" })).status === 404, "不能反馈别人的消息");

  // 成年确认
  const r1 = await A("PUT", "/api/companion", { rel: "恋人" });
  ok(r1.status === 403 && r1.j.error.code === "AGE_CONFIRM_REQUIRED", "选恋人需要确认已满 18 岁");
  const r2 = await A("PUT", "/api/companion", { rel: "恋人", confirmAdult: true });
  ok(r2.status === 200 && r2.j.user.adult && r2.j.companion.rel === "恋人", "确认后可以选恋人");
  ok((await B("PUT", "/api/companion", { personality: "intense" })).status === 403, "反差浪漫同样需要确认");

  // 往期
  const rv = await A("GET", "/api/reviews");
  ok(rv.status === 200 && Array.isArray(rv.j.weeks) && rv.j.weeks.length >= 2, "往期按周列出");
  ok((await B("GET", "/api/reviews")).j.weeks.length === 0, "往期只看得到自己的");
  // 伙伴的活人感：今日状态、新角色、拍一拍、不接话、回访、记住提示
  const K = client();
  ok((await K("POST", "/api/auth/register", { email: mail("c"), password: "smoke-pass-3", name: "丙" })).status === 200, "注册 C");
  const dc = await K("POST", "/api/drafts", { wish: "12 周跑完第一个 10 公里", start: "能慢跑 8 分钟", time: 40, weeks: 12 });
  s = (await K("POST", "/api/goals", { draftId: dc.j.draftId })).j;
  ok(s.companion.today && s.companion.today.doing && s.companion.today.arc.beats.length >= 1, "返回伙伴今日状态");
  ok(s.companion.today.arc.beats.length === s.companion.today.arc.idx + 1, "这周的事只下发到今天，不提前剧透");
  s = (await K("PUT", "/api/companion", { companionId: "shentang", spice: "放开" })).j;
  ok(s.companion.id === "shentang" && s.companion.spice === "放开", "可以换成新角色并设置说话的冲劲");
  ok(s.chat.some(m => m.t.includes("沈棠")), "新角色用自己的开场白");
  ok((await K("PUT", "/api/companion", { spice: "乱写" })).status === 400, "说话的冲劲只接受白名单");
  const n0 = s.chat.length;
  s = (await K("POST", "/api/companion/poke", {})).j;
  ok(s.chat.length === n0 + 1 && s.chat[s.chat.length - 1].kind === "poke", "拍一拍有回应，不调用模型");
  // “嗯”可能不接话；多试几次，两种情况都应该正常
  let sawSilent = false, sawReply = false;
  for (let i = 0; i < 16 && !(sawSilent && sawReply); i++) { const r = await K("POST", "/api/chat", { text: "嗯", intent: "free" }); if (r.j.silent) sawSilent = true; else sawReply = true; }
  ok(sawSilent && sawReply, "只回“嗯”时有时不接话，有时接一句");
  s = (await K("POST", "/api/chat", { text: "我明天要面试，有点慌", intent: "free" })).j;
  ok(s.companion.threads.some(t => t.label === "面试"), "说到“明天面试”会记下来");
  const thr = s.companion.threads.find(t => t.label === "面试");
  s = (await K("POST", "/api/chat", { text: "我不吃香菜", intent: "free" })).j;
  ok(s.memoryHint === "我不吃香菜", "像长期事实的话会问要不要记住", JSON.stringify(s.memoryHint));
  ok(!s.companion.memories.some(m => m.text === "我不吃香菜"), "没点确认就不入库");
  s = (await K("DELETE", `/api/threads/${thr.id}`)).j;
  ok(!s.companion.threads.length, "惦记的事可以删除");
  await K("PUT", "/api/companion", { memoryOn: false });
  s = (await K("POST", "/api/chat", { text: "我后天要体检", intent: "free" })).j;
  ok(!s.companion.threads.length, "关闭记得的事后不记回访");
  await K("PUT", "/api/companion", { memoryOn: true });
  // 回访：把一件事的日子改到昨天，伙伴优先问它，且只问一次（把消息时间推远，绕开 15 分钟间隔）
  s = (await K("POST", "/api/chat", { text: "我明天要答辩", intent: "free" })).j;
  ok(s.companion.threads.some(t => t.label === "答辩"), "答辩记下来了");
  sql("UPDATE threads SET due_date=date('now','-1 day') WHERE label='答辩'");
  sql("UPDATE messages SET created_at='2020-01-01T00:00:00.000Z'");
  const inv = await K("POST", "/api/companion/checkin", {});
  const hourOk = inv.j.cal.hour >= 7 && inv.j.cal.hour < 23;
  if (hourOk) {
    ok(inv.j.invite && inv.j.invite.reason === "thread" && inv.j.invite.text.includes("答辩"), "到日子后伙伴主动问那件事", JSON.stringify(inv.j.invite));
    sql("UPDATE messages SET created_at='2020-01-01T00:00:00.000Z'");
    const inv2 = await K("POST", "/api/companion/checkin", {});
    ok(!inv2.j.invite || inv2.j.invite.reason !== "thread", "同一件事只问一次");
  } else console.log("· 现在是深夜，跳过主动消息的检查");

  await inviteRuleCases();
  await swCases();
  await pushCases(client, mail);
} catch (e) { failed++; console.error(e); }
finally { pushServer.close(); try { process.kill(-dev.pid); } catch { dev.kill(); } rmSync(DIR, { recursive: true, force: true }); }

console.log(failed ? `\n${failed} 项没有通过` : "\n全部通过");
process.exit(failed ? 1 : 0);
