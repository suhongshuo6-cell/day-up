// 冒烟测试：起一个独立的本地服务（单独的数据目录、AI_MODE=mock），走一遍第二阶段的接口，不碰你自己的账号数据。
// 用法：node scripts/smoke.mjs        （自动挑空闲端口，数据放在 .wrangler/smoke，跑完删掉）
import { spawn, execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { createServer } from "node:net";

// 本机常有别的开发服务占着 87xx 端口，这里让系统挑一个空闲端口
const freePort = () => new Promise(r => { const sv = createServer().listen(0, "127.0.0.1", () => { const p = sv.address().port; sv.close(() => r(p)); }); });
const PORT = Number(process.env.SMOKE_PORT) || await freePort(), BASE = `http://127.0.0.1:${PORT}`, DIR = ".wrangler/smoke";
rmSync(DIR, { recursive: true, force: true });
const wr = (...a) => execFileSync("npx", ["wrangler", ...a], { stdio: "pipe" }).toString();
wr("d1", "migrations", "apply", "DB", "--local", "--persist-to", DIR);
const sql = cmd => wr("d1", "execute", "DB", "--local", "--persist-to", DIR, "--command", cmd);
const dev = spawn("npx", ["wrangler", "dev", "--ip", "127.0.0.1", "--port", String(PORT), "--persist-to", DIR, "--var", "AI_MODE:mock", "--inspector-port", String(await freePort())], { stdio: "pipe", detached: true });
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
} catch (e) { failed++; console.error(e); }
finally { try { process.kill(-dev.pid); } catch { dev.kill(); } rmSync(DIR, { recursive: true, force: true }); }

console.log(failed ? `\n${failed} 项没有通过` : "\n全部通过");
process.exit(failed ? 1 : 0);
