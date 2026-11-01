// “这周的事”的冒烟测试：起两个独立的本地服务（各自的数据目录），不碰你自己的账号数据，也不调用真实模型。
//   - 一个接假的 Dify（本进程里的 HTTP 服务），测生成、重写、失败退回、限流、多周不重复；
//   - 一个 AI_MODE=mock，确认演示模式不生成。
// 用法：node scripts/smoke-story.mjs
import { spawn, execFileSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { createServer as createHttp } from "node:http";
import { createServer } from "node:net";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { buildSync } from "esbuild";

const freePort = () => new Promise(r => { const sv = createServer().listen(0, "127.0.0.1", () => { const p = sv.address().port; sv.close(() => r(p)); }); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ROOT = `.wrangler/smoke-story-${process.pid}`;
const wr = (...a) => execFileSync("npx", ["wrangler", ...a], { stdio: "pipe" }).toString();
const SOUL = JSON.parse(readFileSync("src/data/soul.json", "utf8"));
const handTitles = id => SOUL[id].arcs.map(a => a.title);

let failed = 0;
const ok = (cond, name, extra = "") => { console.log(`${cond ? "✓" : "✗"} ${name}${!cond && extra ? `  ${extra}` : ""}`); if (!cond) failed++; };

/* ---------- 假的 Dify ---------- */
const TITLES = ["窑里多了一只猫", "隔壁借走了转盘", "釉料寄错了地址", "老客户退回一只碗", "展架少了一层", "电窑跳闸那一晚", "泥料里混了沙子", "搬工作室的纸箱", "门口那棵树开花", "忘了关的水龙头"];
let made = 0;
const good = () => { const n = made++, x = ["坯", "釉", "窑", "碗"]; return { title: TITLES[n % TITLES.length], beats: x.map(c => ({ doing: `在看第${n}批${c}`, mood: "平静", note: `第${n}批${c}今天有点不对劲`, ask: "后来呢" })) }; };
const tooLong = () => { const g = good(); g.beats[1].note = "这一拍写得非常非常非常非常非常非常非常非常非常非常非常长"; return g; };
const aboutUser = () => { const g = good(); g.beats[2].note = "你今天的打卡还没做呢"; return g; };
const calls = [], chats = [];
let script = [];   // 接下来的回答：函数返回内容，数字表示 HTTP 错误
const PLAN_TASK = i => ({ title: `每天慢跑 ${20 + i} 分钟`, why: "打基础", kind: "duration", target: 10, unit: "分钟", light: null });
const PLAN = { title: "跑 10 公里", short: "跑步", type: "运动", outcome: "跑完 10 公里", start: "", basis: "", caution: "", metric: { name: "距离", unit: "公里", target: 10, start: 1 }, stages: [0, 1].map(k => ({ title: `阶段${"甲乙"[k]}`, criterion: "能跑完", days: 42, expect: k ? 10 : 5, tasks: [0, 1, 2].map(PLAN_TASK) })) };
const fake = createHttp((req, res) => {
  let raw = ""; req.on("data", d => { raw += d; }); req.on("end", async () => {
    const send = (code, v) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(v)); };
    const b = JSON.parse(raw || "{}");
    if (req.url.endsWith("/chat-messages")) { chats.push(JSON.parse(b.inputs.context)); return send(200, { answer: "在忙" }); }
    const ctx = JSON.parse(b.inputs.context);
    if (ctx.task !== "story") return send(200, { data: { status: "succeeded", outputs: { text: JSON.stringify(PLAN) } } });
    calls.push(ctx);
    await sleep(500);
    const next = script.length ? script.shift() : good;
    if (typeof next === "number") return send(next, {});
    send(200, { data: { status: "succeeded", outputs: { text: JSON.stringify(next()) } } });
  });
});
await new Promise(r => fake.listen(0, "127.0.0.1", r));
const FAKE = `http://127.0.0.1:${fake.address().port}`;

/* ---------- 本地服务 ---------- */
async function boot(name, vars) {
  const dir = `${ROOT}/${name}`, port = await freePort(), base = `http://127.0.0.1:${port}`;
  wr("d1", "migrations", "apply", "DB", "--local", "--persist-to", dir);
  const dev = spawn("npx", ["wrangler", "dev", "--ip", "127.0.0.1", "--port", String(port), "--persist-to", dir, ...vars.flatMap(v => ["--var", v]), "--inspector-port", String(await freePort())], { stdio: "pipe", detached: true });
  let log = ""; dev.stdout.on("data", d => { log += d; }); dev.stderr.on("data", d => { log += d; });
  for (let i = 0; ; i++) { try { if ((await fetch(`${base}/api/state`)).ok) break; } catch { /* 还没起来 */ } if (i > 60) throw new Error(`本地服务没有启动\n${log.slice(-2000)}`); await sleep(500); }
  const sql = cmd => JSON.parse(wr("d1", "execute", "DB", "--local", "--persist-to", dir, "--json", "--command", cmd))[0].results;
  return { dev, base, sql, log: () => log };
}
function client(base) {
  let cookie = "";
  return async (method, path, data) => {
    let res;
    for (let i = 0; ; i++) {
      try { res = await fetch(base + path, { method, headers: { origin: base, ...(data !== undefined ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}) }, body: data === undefined ? undefined : JSON.stringify(data) }); break; }
      catch (e) { if (i >= 5) throw e; await sleep(800); }
    }
    const sc = res.headers.get("set-cookie"); if (sc) cookie = sc.split(";")[0];
    let j = null; try { j = await res.json(); } catch { /* 空 */ }
    return { status: res.status, j };
  };
}

/* ---------- 纯函数：dayState 和校验规则 ---------- */
function unitCases(m) {
  const arc = { title: "窑里多了一只猫", beats: ["甲一", "乙二", "丙三", "丁四"].map(x => [`在看${x}`, "平静", `便签内容${x}`, "后来呢"]) };
  ["2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06", "2026-11-07", "2026-11-08"].forEach((date, dow) => {
    const life = m.dayState("u1", "shentang", date, 12, arc), idx = Math.floor(dow / 2), out = JSON.stringify(life);
    ok(life.arc.title === arc.title && life.arc.beats.length === idx + 1 && life.ask === arc.beats[idx][3] && arc.beats.slice(idx + 1).every(b => !out.includes(b[2])), `周${"一二三四五六日"[dow]}：优先用生成的小事，未来的拍不下发`, out);
    ok(handTitles("shentang").includes(m.dayState("u1", "shentang", date, 12, null).arc.title), `周${"一二三四五六日"[dow]}：没有生成结果时用手写内容`);
  });
  const rejects = (name, v, avoid) => { let code = ""; try { m.validateStory(v, "shentang", avoid); } catch (e) { code = e.code; } ok(code === "AI_OUTPUT_INVALID", `校验拒绝：${name}`); };
  const obj = (over = {}, at = 1) => { const g = { title: "窑里多了一只猫", beats: arc.beats.map(b => ({ doing: b[0], mood: b[1], note: b[2], ask: b[3] })) }; Object.assign(g.beats[at], over); return g; };
  ok(m.validateStory(obj(), "shentang").beats.length === 4, "校验通过合格的小事");
  ok(m.validateStory(obj({ note: "便签内容乙二。" }), "shentang").beats[1][2] === "便签内容乙二", "便签句尾的句号会被去掉");
  rejects("不是 4 拍", { title: "窑里多了一只猫", beats: obj().beats.slice(0, 3) });
  rejects("note 太长", obj({ note: "长".repeat(25) }));
  rejects("doing 太长", obj({ doing: "长".repeat(9) }));
  rejects("心情不在列表里", obj({ mood: "惆怅" }));
  rejects("对用户说话", obj({ note: "今天看到你的消息了" }));
  rejects("提到打卡", obj({ note: "今天大家都在打卡" }));
  rejects("ask 里写用户自己", obj({ ask: "我呢" }));
  rejects("施压", obj({ note: "我有点失望你没做" }));
  rejects("4 拍重复", obj({ note: arc.beats[0][2] }));
  rejects("标题和之前相同", obj(), ["窑里多了一只猫"]);
  rejects("标题和之前相近", obj(), ["窑里多了一只狗"]);
  // 手写内容是字段长度和语气的基准，规则不能把它们大面积判错
  const all = Object.entries(SOUL).flatMap(([id, s]) => s.arcs.map(a => ({ id, a }))), miss = [];
  for (const { id, a } of all) { try { m.validateStory({ title: a.title, beats: a.beats.map(b => ({ doing: b[0], mood: b[1], note: b[2], ask: b[3] })) }, id); } catch (e) { miss.push(`${id}/${a.title}: ${e.message}`); } }
  ok(miss.length <= all.length * .1, `手写的 ${all.length} 段里，校验只误伤 ${miss.length} 段`, miss.join("\n  "));
  if (miss.length) console.log(`  误伤：\n  ${miss.join("\n  ")}`);
}

/* ---------- 接假 Dify 的流程 ---------- */
async function difyCases(sv) {
  const api = client(sv.base), mail = `story-${Date.now()}@example.test`;
  const open = () => api("GET", "/api/state");
  const settled = async () => { for (let i = 0; i < 40; i++) { const r = await open(); if (!r.j.companion.storyPending) return r.j; await sleep(300); } throw new Error("一直在生成"); };
  const shift = () => sv.sql("UPDATE companion_stories SET week_start=date(week_start,'-7 day')");
  const week = async expectCalls => { const before = calls.length; shift(); const s = await settled(); ok(calls.length === before + expectCalls, `这一周调用了 ${expectCalls} 次模型`, `实际 ${calls.length - before} 次`); return s; };

  ok((await api("POST", "/api/auth/register", { email: mail, password: "smoke-pass-1", name: "丁" })).status === 200, "注册");
  await open(); await sleep(800);
  ok(calls.length === 0, "还没建目标时不生成");
  const d = await api("POST", "/api/drafts", { wish: "12 周跑完第一个 10 公里", start: "能慢跑 8 分钟", time: 60, weeks: 12 });
  const g = await api("POST", "/api/goals", { draftId: d.j.draftId });
  ok(g.status === 200 && g.j.goal, "建好目标", JSON.stringify(g.j).slice(0, 200));
  ok(calls.length === 0, "建目标这一步不生成，下次打开才生成");

  // 本周第一次打开：页面先用手写内容，不等模型；同时开多个页面只生成一次
  const t0 = Date.now(), first = await Promise.all([open(), open(), open()]), took = Date.now() - t0;
  ok(first.every(r => r.status === 200 && handTitles("natsu").includes(r.j.companion.today.arc.title)), "第一次打开先显示手写内容");
  ok(first.some(r => r.j.companion.storyPending), "返回“正在生成”的标记");
  let s = await settled();
  ok(calls.length === 1, "同时打开也只生成一次", `实际 ${calls.length} 次`);
  ok(!JSON.stringify(calls[0].data).match(/跑|公里|example\.test|smoke/), "发给模型的内容不含用户的目标和账号", JSON.stringify(calls[0].data).slice(0, 300));
  ok(handTitles("natsu").every(t => calls[0].data.avoidTitles.includes(t)), "手写的标题也在要避开的列表里");
  const w1 = s.companion.today.arc;
  ok(w1.title === TITLES[0], "生成完成后显示生成的小事", w1.title);
  ok(w1.beats.length === w1.idx + 1, "这周的事只下发到今天");
  for (let i = 0; i < 3; i++) await open();
  ok(calls.length === 1, "同一周反复打开不再生成");
  ok(sv.sql("SELECT COUNT(*) AS n FROM ai_usage WHERE kind='story' AND ok=1")[0].n === 1, "计入 AI 用量");

  // 对话也用同一段：同一天所有入口一致
  await api("POST", "/api/chat", { text: "你今天在干嘛呀", intent: "free" });
  ok(chats.pop()?.companion?.todayLife?.thisWeek?.title === w1.title, "对话的上下文用的是同一段小事");

  // 连续两周：内容不同，上周的标题传给模型
  s = await week(1);
  const w2 = s.companion.today.arc;
  ok(w2.title !== w1.title && w2.beats[w2.idx].note !== w1.beats[w1.idx].note, "第二周内容和第一周不同", w2.title);
  ok(calls.at(-1).data.avoidTitles.includes(w1.title), "上周的标题传给了模型");
  s = await week(1);
  ok(new Set([w1.title, w2.title, s.companion.today.arc.title]).size === 3, "连续三周不重复");
  ok(calls.at(-1).data.avoidTitles.includes(w1.title) && calls.at(-1).data.avoidTitles.includes(w2.title), "更早的标题也继续避开");

  // 不合格：重写一次，第二次合格就用
  script = [tooLong, good];
  s = await week(2);
  ok(calls.at(-1).data.validationFeedback?.includes("note"), "重写时把问题告诉模型", JSON.stringify(calls.at(-1).data.validationFeedback));
  ok(!handTitles("natsu").includes(s.companion.today.arc.title), "重写合格后用生成的内容");

  // 两次都不合格：退回手写，这周不再试
  script = [aboutUser, aboutUser];
  s = await week(2);
  ok(handTitles("natsu").includes(s.companion.today.arc.title), "两次不合格，页面显示手写内容", s.companion.today.arc.title);
  ok(!/打卡/.test(JSON.stringify(s.companion.today)), "不合格的内容没有写进页面");
  await open(); await sleep(800);
  ok(calls.length === 7 && sv.sql("SELECT status FROM companion_stories ORDER BY created_at DESC LIMIT 1")[0].status === "failed", "失败后这周不再重试", `调用 ${calls.length} 次`);

  // 服务出错：同样退回，不影响页面
  script = [500];
  s = await week(1);
  ok(handTitles("natsu").includes(s.companion.today.arc.title), "模型服务出错，页面显示手写内容");
  script = [() => "这不是 JSON", () => "还不是"];
  s = await week(2);
  ok(handTitles("natsu").includes(s.companion.today.arc.title), "模型返回乱码，页面显示手写内容");

  // 限流：不调用模型，下次打开再试
  const before = calls.length, now = new Date().toISOString();
  shift();
  sv.sql(`WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM c WHERE x<40) INSERT INTO ai_usage(id,user_id,kind,ok,created_at) SELECT 'rl'||x, (SELECT id FROM users LIMIT 1), 'chat', 1, '${now}' FROM c`);
  const lim = await open(); await sleep(1500);
  ok(lim.status === 200 && calls.length === before, "到了 AI 限流：不调用模型，页面正常", `调用 ${calls.length - before} 次`);
  ok(sv.sql("SELECT COUNT(*) AS n FROM companion_stories WHERE status='pending'")[0].n === 0, "限流时放掉占位");
  sv.sql("DELETE FROM ai_usage WHERE id LIKE 'rl%'");
  s = await settled();
  ok(calls.length === before + 1 && !handTitles("natsu").includes(s.companion.today.arc.title), "限流解除后下次打开再生成");

  // 换伙伴：换的时候不生成，下次打开才生成；每周最多两次
  const n0 = calls.length;
  s = (await api("PUT", "/api/companion", { companionId: "shentang" })).j;
  ok(calls.length === n0 && handTitles("shentang").includes(s.companion.today.arc.title), "换伙伴时先用手写内容，不调用模型");
  s = await settled();
  ok(calls.length === n0 + 1 && calls.at(-1).data.persona.name === "沈棠" && !handTitles("shentang").includes(s.companion.today.arc.title), "再打开时给新伙伴生成");
  await api("PUT", "/api/companion", { companionId: "rin" });
  s = await settled(); await sleep(800);
  ok(calls.length === n0 + 1 && handTitles("rin").includes(s.companion.today.arc.title), "一周最多生成两次，再换用手写内容");
  s = (await api("PUT", "/api/companion", { companionId: "natsu" })).j;
  ok(!handTitles("natsu").includes(s.companion.today.arc.title), "换回原来的伙伴，这周的事还在");
}

const running = [];
try {
  buildSync({ stdin: { contents: 'export { dayState } from "./src/lib/persona.ts"; export { validateStory } from "./src/lib/ai.ts";', resolveDir: process.cwd(), loader: "ts" }, bundle: true, format: "esm", platform: "node", outfile: `${ROOT}/unit.mjs`, logLevel: "error" });
  unitCases(await import(pathToFileURL(resolve(`${ROOT}/unit.mjs`)).href));

  const dify = await boot("dify", ["AI_MODE:dify", `DIFY_BASE_URL:${FAKE}/v1`, "DIFY_PLAN_API_KEY:fake", "DIFY_CHAT_API_KEY:fake"]); running.push(dify);
  await difyCases(dify);

  // 演示模式：不生成、不占位、不调用模型
  const mock = await boot("mock", ["AI_MODE:mock"]); running.push(mock);
  const api = client(mock.base), n = calls.length;
  await api("POST", "/api/auth/register", { email: `story-m-${Date.now()}@example.test`, password: "smoke-pass-1", name: "戊" });
  const d = await api("POST", "/api/drafts", { wish: "12 周跑完第一个 10 公里", start: "能慢跑 8 分钟", time: 40, weeks: 12 });
  await api("POST", "/api/goals", { draftId: d.j.draftId });
  const s = (await api("GET", "/api/state")).j; await sleep(800);
  ok(handTitles("natsu").includes(s.companion.today.arc.title) && !s.companion.storyPending, "AI 演示模式显示手写内容");
  ok(calls.length === n && mock.sql("SELECT COUNT(*) AS n FROM companion_stories")[0].n === 0 && mock.sql("SELECT COUNT(*) AS n FROM ai_usage WHERE kind='story'")[0].n === 0, "AI 演示模式不调用模型，也不写表");
} catch (e) { failed++; console.error(e); }
finally { fake.close(); for (const r of running) { try { process.kill(-r.dev.pid); } catch { r.dev.kill(); } } await sleep(300); rmSync(ROOT, { recursive: true, force: true }); }

console.log(failed ? `\n${failed} 项没有通过` : "\n全部通过");
process.exit(failed ? 1 : 0);
