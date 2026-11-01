/* AI：Dify 调用、输出校验与本地演示（mock）。模型输出一律先校验结构再使用；不合格就报错，不硬塞进数据库。 */
import { ApiError, type AppUser, type Env, nowIso, uid } from "./http";
import { character, companionContext, mockLines, personalityOf } from "./companions";
import { crossesLine, directive, humanize, isHeavy, mockReply, PERIOD_OK, soulOf, type Arc, type DayState } from "./persona";
import { mockPlan } from "./mock";
import { brief, type Brief } from "./playbooks";

export type OffT = { title: string; why: string; kind: "duration" | "count" | "check"; target: number; unit: string };
/** days：只在每周这几天做（0=周一）；其余日子这个位置换成 off（比如力量训练隔天做，休息日换成拉伸）。 */
export type TaskT = { title: string; why: string; kind: "duration" | "count" | "check"; target: number; unit: string; light: { title: string; target: number } | null; days?: number[]; off?: OffT | null };
export type StageT = { title: string; criterion: string; days: number; expect: number | null; tasks: TaskT[] };
export type PlanT = { title: string; short: string; type: string; outcome: string; start: string; basis: string; caution: string; metric: { name: string; unit: string; target: number; start: number | null }; stages: StageT[] };
export const COUNTS = [3, 5] as const;
export type EditT = { weekdays: number[]; slot: number; title: string; target: number; unit: string; kind: TaskT["kind"] };
export type ChangeT = { summary: string; edits: EditT[] };
export type ReviewT = { finding: string; change: ChangeT; letter: string };
export type Source = "dify" | "mock";

/* ---------- 校验 ---------- */
const bad = (what: string): never => { throw new ApiError(502, "AI_OUTPUT_INVALID", `AI 这次给出的${what}格式不完整，请重试。你的输入已保留。`); };
const s = (v: unknown, max: number, what: string, allowEmpty = false) => {
  if (typeof v !== "string") return bad(what);
  const t = v.trim(); if (!t && !allowEmpty) return bad(what);
  return t.slice(0, max);
};
const n = (v: unknown, min: number, max: number, what: string) => { const x = Number(v); return Number.isFinite(x) && x >= min && x <= max ? x : bad(what); };
const KINDS = ["duration", "count", "check"] as const;

function task(v: any): TaskT {
  const kind = KINDS.includes(v?.kind) ? v.kind : bad("每日任务");
  const check = kind === "check";
  const target = check ? 1 : Math.round(n(v.target, 1, 600, "每日任务"));
  const light = v?.light && typeof v.light === "object" && !check
    ? { title: s(v.light.title, 24, "轻量版"), target: Math.max(1, Math.min(target, Math.round(n(v.light.target, 1, 600, "轻量版")))) }
    : null;
  const out: TaskT = { title: s(v.title, 24, "每日任务"), why: s(v.why, 48, "任务说明"), kind, target, unit: check ? "" : s(v.unit ?? (kind === "duration" ? "分钟" : "次"), 6, "单位"), light };
  const days = Array.isArray(v?.days) ? [...new Set(v.days.map(Number).filter((d: number) => Number.isInteger(d) && d >= 0 && d <= 6))].sort() as number[] : [];
  const off = v?.off && typeof v.off === "object" ? offTask(v.off) : null;
  // 只有“部分日子做、其余日子有替代”时才分天；替代缺失就当作每天都做
  if (days.length && days.length < 7 && off) { out.days = days; out.off = off; }
  return out;
}
function offTask(v: any): OffT | null {
  const kind = KINDS.includes(v?.kind) ? v.kind : "check", check = kind === "check";
  if (typeof v.title !== "string" || !v.title.trim()) return null;
  const target = check ? 1 : Number(v.target);
  if (!check && !(Number.isFinite(target) && target >= 1 && target <= 600)) return null;
  return { title: v.title.trim().slice(0, 24), why: typeof v.why === "string" ? v.why.trim().slice(0, 48) : "", kind, target: Math.round(target), unit: check ? "" : String(v.unit ?? (kind === "duration" ? "分钟" : "次")).slice(0, 6) };
}
/** 某一天（0=周一）这件事实际要做的内容。 */
export function onDay(t: TaskT, wd: number): TaskT {
  if (!t.days || !t.off || t.days.includes(wd)) return t;
  return { title: t.off.title, why: t.off.why || t.why, kind: t.off.kind, target: t.off.target, unit: t.off.unit, light: null };
}
export function validatePlan(v: any, count = 3): PlanT {
  if (!v || typeof v !== "object") bad("方案");
  const stagesIn = Array.isArray(v.stages) ? v.stages.slice(0, 5) : bad("阶段");
  if (stagesIn.length < 2) bad("阶段");
  const stages = stagesIn.map((x: any) => {
    const tasks = Array.isArray(x?.tasks) ? x.tasks.slice(0, count).map(task) : bad("每日任务");
    if (tasks.length !== count) bad(`每天 ${count} 件事`);
    const expect = x?.expect == null || x.expect === "" || !Number.isFinite(Number(x.expect)) ? null : Number(x.expect);
    return { title: s(String(x?.title ?? "").replace(/^第?\s*[\d一二三四五六]+\s*(阶段)?\s*[：:、.\-]\s*/, ""), 24, "阶段"), criterion: s(x.criterion, 80, "验收标准"), days: Math.round(n(x.days, 3, 90, "阶段天数")), expect, tasks };
  });
  const m = v.metric || bad("结果指标");
  return {
    title: s(v.title, 40, "目标"), short: s(v.short ?? v.title, 14, "目标简称"), type: s(v.type, 20, "目标类型"),
    outcome: s(v.outcome, 90, "结果标准"), start: s(v.start ?? "", 90, "起点", true),
    basis: s(v.basis ?? "", 160, "推算依据", true), caution: s(v.caution ?? "", 100, "提示", true),
    metric: { name: s(m.name, 14, "结果指标"), unit: s(m.unit ?? "", 6, "指标单位", true), target: n(m.target, 0, 1e6, "指标目标"), start: m.start == null || m.start === "" ? null : n(m.start, 0, 1e6, "指标起点") },
    stages,
  };
}
export function validateChange(v: any): ChangeT {
  if (!v || typeof v !== "object") bad("调整建议");
  const edits = (Array.isArray(v.edits) ? v.edits : []).slice(0, 6).map((e: any) => {
    const kind = KINDS.includes(e?.kind) ? e.kind : "duration";
    const weekdays = Array.isArray(e?.weekdays) ? [...new Set(e.weekdays.map(Number).filter((d: number) => Number.isInteger(d) && d >= 0 && d <= 6))] as number[] : [];
    if (!weekdays.length) bad("调整建议");
    return { weekdays, slot: Math.round(n(e.slot, 1, 5, "调整建议")), title: s(e.title, 24, "调整建议"), target: kind === "check" ? 1 : n(e.target, 1, 600, "调整建议"), unit: kind === "check" ? "" : s(e.unit ?? "", 6, "调整建议", true), kind };
  });
  if (!edits.length) bad("调整建议");
  return { summary: s(v.summary, 80, "调整建议"), edits };
}
/** 去掉超出当天件数的改动。 */
function fit(ch: ChangeT, count: number): ChangeT {
  const edits = ch.edits.filter(e => e.slot <= count);
  return edits.length ? { ...ch, edits } : bad("调整建议");
}
export function validateReview(v: any): ReviewT {
  return { finding: s(v?.finding, 140, "回顾发现"), change: validateChange(v?.change), letter: s(v?.letter, 200, "伙伴周记") };
}
const STORY_MOODS = ["走神", "烦", "紧张", "得意", "开心", "累", "平静", "无聊", "不服", "困"];
/** 这段小事只写角色自己：不能对着用户说话，也不能碰打卡、任务这类词（ask 是用户问 TA 的话，可以有“你”） */
const TOUCHES_TASK = /打卡|任务|目标|进度|三件事|今天的事|完成率|自律|坚持/;
const pairs = (t: string) => { const c = t.replace(/[\s，。！？、…~,.!?]/g, ""), g = new Set<string>(); for (let i = 0; i < c.length - 1; i++) g.add(c.slice(i, i + 2)); return g; };
const sameTitle = (a: string, b: string) => { const A = pairs(a), B = pairs(b); let k = 0; for (const x of A) if (B.has(x)) k++; return a === b || k / Math.max(1, A.size + B.size - k) > .5; };
/** 问题写进 message，重写时模型能看到。这里不合格的内容，重写后仍不合格就整段不用。 */
export function validateStory(v: any, id: string, avoid: string[] = []): Arc {
  const wrong = (why: string): never => { throw new ApiError(502, "AI_OUTPUT_INVALID", why); };
  const field = (x: unknown, min: number, max: number, what: string) => {
    const t = typeof x === "string" ? x.trim().replace(/——/g, " ") : "";
    if (t.length < min || t.length > max) wrong(`${what}要 ${min} 到 ${max} 个字，现在是「${t}」。`);
    return t;
  };
  const title = field(v?.title, 4, 16, "title");
  const dup = avoid.find(a => sameTitle(a, title));
  if (dup) wrong(`title「${title}」和之前的「${dup}」太像，要换一件事。`);
  if (!Array.isArray(v?.beats) || v.beats.length !== 4) wrong("beats 必须恰好 4 拍。");
  const beats = v.beats.map((b: any, i: number) => {
    const at = `第 ${i + 1} 拍的`;
    const doing = field(b?.doing, 2, 8, `${at} doing`), ask = field(b?.ask, 2, 8, `${at} ask`);
    let note = field(b?.note, 6, 24, `${at} note`);
    if (!PERIOD_OK.has(id)) note = note.replace(/。+$/, "");
    if (!STORY_MOODS.includes(b?.mood)) wrong(`${at} mood 只能从 ${STORY_MOODS.join("、")} 里选。`);
    if (/[你您]/.test(doing + note)) wrong(`${at} doing 和 note 只写自己，不要出现“你”：「${note}」。`);
    if (TOUCHES_TASK.test(doing + note + ask)) wrong(`${at}内容不要提打卡、任务、目标、进度这类事。`);
    if (/我/.test(ask)) wrong(`${at} ask 是对方问 TA 的短句，不要写“我”：「${ask}」。`);
    if (crossesLine(note)) wrong(`${at} note 带了施压或骂人的话。`);
    return [doing, b.mood, note, ask];
  });
  if (TOUCHES_TASK.test(title) || /[你您]/.test(title)) wrong("title 只写 TA 自己的事。");
  if (new Set(beats.map((b: string[]) => b[0])).size < 4 || new Set(beats.map((b: string[]) => b[2])).size < 4) wrong("4 拍的 doing 和 note 不能重复，事情要往前走。");
  return { title, beats };
}
function cleanAnswer(v: unknown) {
  if (typeof v !== "string") bad("回复");
  // 对话气泡按纯文本显示，去掉 Markdown 的加粗、行内代码和标题符号
  const t = (v as string).replace(/^\s*<(think|thinking)>[\s\S]*?<\/\1>/i, "").replace(/\*\*|__|`/g, "").replace(/^#{1,6}\s+/gm, "").trim();
  return t ? t.slice(0, 600) : bad("回复");
}
function parseJsonText(text: unknown) {
  if (typeof text !== "string") return bad("结果");
  const m = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = (m ? m[1] : text).replace(/^\s*<(think|thinking)>[\s\S]*?<\/\1>/i, "").trim();
  const a = raw.indexOf("{"), z = raw.lastIndexOf("}");
  const body = a >= 0 && z > a ? raw.slice(a, z + 1) : raw;
  try { return JSON.parse(body); } catch (e) {
    const at = Number(String(e).match(/position (\d+)/)?.[1] ?? -1);
    console.warn("[dayup] AI JSON parse failed", String(e), at >= 0 ? body.slice(Math.max(0, at - 120), at + 60) : body.slice(-200));
    return bad("结果");
  }
}

/* ---------- 指令（随上下文发给 Dify 规划 Workflow） ---------- */
const TASK_SCHEMA = `{title:string≤20字（具体到动作和量）, why:string≤40字（这件事对结果的贡献）, kind:"duration"|"count"|"check", target:number（duration=分钟，count=数量，check 固定 1）, unit:string（duration 用"分钟"，check 用""）, light:{title,target}|null（同一动作的减量版；check 用 null）, days:number[]|null（只在每周哪几天做，0=周一…6=周日；每天都做用 null）, off:{title,why,kind,target,unit}|null（days 以外的日子在这个位置做的恢复或替代动作；days 不为 null 时必填）}`;
const planSchema = (count: number) => `{title, short≤12字, type, outcome（可核对的结果标准）, start（起点描述）, basis≤120字（为什么照这个方案坚持下来能达到结果：写出关键数字的推算）, caution≤80字（目标被你调整或有风险时说明；没有写""）, metric:{name,unit,target:number,start:number|null}, stages:[2–5 个 {title（不带“第几阶段”序号）, criterion（可核对的验收标准）, days:number, expect:number|null（该阶段结束时 metric 预计达到的值）, tasks:[恰好 ${count} 个 ${TASK_SCHEMA}]}]}`;
const changeSchema = (count: number) => `{summary≤60字, edits:[1–6 个 {weekdays:[0=周一…6=周日], slot:1…${count}, title, target:number, unit, kind}]}（同一改动适用于多天时，合并成一个 edit 并把这些天都写进 weekdays，不要按天拆开；同一天的同一件只出现一次）`;

const PLAN_RULES = (count: number) => `
1. 先定结果：outcome 和 metric 必须可测量。data.playbook.unsafe 不为空，或你判断目标超出安全、可行范围时，把 metric.target 调到坚持就能达到的值，并在 caution 说明原因，不要照单全收。
2. 方案要“够用”：每天的事加起来必须能产生达到 metric.target 所需的量。按 data.playbook.math 里已经算好的数字（每天热量缺口、每天页数、每天新词量、安全加量速度）来定 target，basis 里写出推算，例如“每天缺口约 600 千卡 × 91 天 ≈ 7 kg”“每天 25 页 × 84 天 ≈ 7 本”。
3. 遵循 data.playbook.guide 里的领域原则。每天 ${count} 件事分工不同：主训练或主产出、辅助与巩固、恢复或执行保障（睡眠、饮食、复盘、错题）；不要几件都是同一类，不放“想一想”“查资料”“选好要用的书/材料”这类没有产出的准备动作。
4. 每件事当天能做完，标题具体到动作和量（“快走 30 分钟”“背新词 40 个”“深蹲 4 组×8 次”“读 20 页”）。需要隔天做或不宜天天做的（力量训练、跑步、间歇、长时间练习）用 days 指定星期几，并用 off 写出其余日子在这个位置做的恢复动作。长距离测试、模考、作品发布这类一次性检验写进 criterion，不写成每日任务。
5. 循序渐进：第一阶段要轻到第一周就能做到；后一阶段在前一阶段上递增（通常 10–30%），最后可安排巩固或减量。expect 依次逼近 metric.target，最后一个阶段的 expect 等于 metric.target；没有 metric.start 时 expect 也按目标方向递进。
6. 时间：任何一天里 duration 的分钟合计不超过 time 的八成，绝不能超过 time；有 days/off 的按每周每一天分别算。
7. 标题里出现的数量和 target、unit 一致：按分钟计的任务标题写分钟，不写公里、页数。
8. 阶段天数之和等于 weeks×7（误差不超过 7 天）；每段 criterion 写该阶段结束时可核对的标准，并和每天的任务量对得上，不写“每周几次”这类与每天任务冲突的频率。
9. limit 里提到的忙碌日子靠 light 应对：light 是同一动作的明显减量版，所有 light 合计尽量不超过 15 分钟。
10. 不编造用户没给的数值（未知起点 metric.start 用 null）；健康类目标提示有基础疾病或特殊情况先咨询医生，不承诺效果。`;

const INSTRUCTIONS = {
  story: () => `你在替一个虚构的陪伴角色写 TA 这一周自己身上发生的一件小事。这是角色设定，不是用户的记录：“不编造”只针对用户的数据，而这里没有任何用户数据，角色的经历由你来写。data.persona 是这个人，data.weekOf 是这周周一的日期。只输出一个 JSON，每拍的四个键都要写全：{"title":"…","beats":[{"doing":"…","mood":"…","note":"…","ask":"…"},…共 4 个]}。
要求：
1. 四拍依次是周一、周三、周五、周日，同一件事要真的往前走：起头、变化、卡住或转折，最后一拍是一个没想到的小结果，让人觉得“原来是这样”。不要写成对着一件东西反复调整，也不要用“先这样”“还行”收尾。
2. data.angle 不为 null 时从这个方向起头。事情里要有别的人或意外，TA 的脾气决定 TA 怎么应对。只有 TA 这一行才会遇到，具体到东西和细节。不写大成功、大灾难、生病、死亡、分手、失业、恋爱。
3. 只写 TA 自己。不对谁说话，不出现“你”，不提用户、打卡、任务、目标、进度、自律，不劝人，不讲道理，不带人生感悟。情绪只因为 TA 自己的事。
4. title：4 到 12 个字，事情的名字，不写“一周”“这周”。
5. doing：2 到 6 个字，此刻在做的动作，多数以“在”开头（在挑杯子）。
6. mood：只能是 ${STORY_MOODS.join("、")} 之一，4 拍要有起伏，不要都一样。
7. note：6 到 16 个字，越短越好，TA 随手写的便签，完全按 persona.speech 的口吻。data.fullPunctuation 为 true 时用完整的逗号句号，否则不用逗号和句号，用空格断开。只说一件具体的事，不总结。
8. ask：2 到 6 个字，别人听完这一拍会追问的话（后来呢、回了吗），不写“我”。
9. data.avoidTitles 里的事都发生过了，不要写同样或相近的事，也不要围着同一样东西再写一遍，标题也不要相近。data.recentEndings 是之前几周的结局，这次不要用同一种反转，也不要用同样的句子。data.reference 只用来看格式和长短，不要用它的事件和句子。
10. data.sequel 不为 null 时：这周的事必须是 sequel.title 那件事结束（sequel.ending）之后引出来的新麻烦或新变化，第一拍的 note 要让人一眼看出和那件事有关，点出里面的人或东西；标题仍然要新。data.sequel 为 null 时：写一件和之前都无关的新事。`,
  plan: (count: number) => `你是 Day UP 的目标规划助手，像一位懂训练学、营养学和学习科学的教练。根据 data 里的愿望（wish）、起点（start）、每天可用分钟数（time）、周数（weeks）、现实限制（limit）、每天的件数（count=${count}），以及 data.playbook（该领域原则 guide、已算好的数字 math、风险 unsafe），给出用户照着坚持就能达到、至少有明显效果的长期方案。只输出一个 JSON 对象，不要解释，不要 Markdown。结构：${planSchema(count)}。
要求：${PLAN_RULES(count)}`,
  revise: (count: number) => `你是 Day UP 的目标规划助手。用户看过 data.previous 这份方案草稿后，提出了修改意见 data.feedback。请按意见修改并返回完整方案，只输出一个 JSON 对象，第一个字段是 note≤60字（一句话告诉用户改了什么），其余字段与 previous 相同：{note, ${planSchema(count).slice(1)}。注意括号要和 previous 一样成对闭合。
要求：
A. 必须做出能看得见的修改，让 feedback 里的每一条都有对应的改动；feedback 没提到的部分保持不变。原样返回 previous 视为不合格。
B. 每个阶段必须恰好 ${count} 件事。previous 的件数不同时：增加就保留原有的事，再补上最能推进结果、和原有分工不重复、并且每天都能做的事（“读完一本后写收获”这类不是每天发生的，写进 criterion）；减少就保留对结果最关键的几件。
C. 意见按周几区分时（比如“周末多练”“工作日别超过 30 分钟”），优先用 days/off 实现；做不到的让每天满足较紧的那条限制，并在 note 里说明确认目标后可以用“一句话调整”细化。
D. 其余按生成方案的规则：${PLAN_RULES(count)}`,
  recount: (count: number) => `你是 Day UP 的目标规划助手。用户的目标已经在进行中，现在想把每天的事改成 ${count} 件。data.stages 是还没走完的阶段（标题、验收标准和当前每天的事），data.goal 是长期结果，data.playbook 是该领域原则。只输出 JSON：{note≤60字（一句话说明怎么调整的）, stages:[与 data.stages 顺序一致、数量相同，每个 {tasks:[恰好 ${count} 个 ${TASK_SCHEMA}]}]}。
要求：增加时保留原有的事不变，补上最能推进该阶段验收、和原有分工不重复、每天都能做的事；减少时先保留主训练或主产出，再保留对结果最关键的辅助项，准备类动作最先去掉。任何一天 duration 合计不超过 data.time 分钟；标题数量和 target、unit 一致；不改阶段标题和验收标准。`,
  adjust: (count: number) => `你是 Day UP 的计划调整助手。用户用一句话说了哪里不合适（data.text），请结合 data.stage（当前阶段与每天 ${count} 件事的模板，slot 依次为 1…${count}）和 data.recent（近两周记录）给出最小改动。只输出 JSON，结构：${changeSchema(count)}。
要求：只调整未来安排，不改长期结果和阶段验收标准；如果用户说某些天只有 N 分钟，这些天所有事的分钟合计必须不超过 N，需要时都换成更短的版本；summary 只写调整后的结果（哪几天、哪几件改成了什么），不写推算过程。`,
  review: (count: number) => `你是 Day UP 的周回顾助手。根据 data.facts（本周每天 ${count} 件事的完成情况与备注）写出：一个基于事实的发现、一个可确认的调整、一段伙伴口吻的周记（伙伴设定见 data.companion）。只输出 JSON：{finding≤100字（只引用 facts 里真实发生的事）, change:${changeSchema(count)}, letter≤120字}。不要堆砌多条建议，不要夸大，不要把完成率说成结果。`,
};

/* ---------- Dify ---------- */
async function privateUser(userId: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("dayup:" + userId));
  return "u_" + [...new Uint8Array(d)].slice(0, 12).map(b => b.toString(16).padStart(2, "0")).join("");
}
async function callDify(env: Env, kind: "chat" | "plan", payload: Record<string, unknown>) {
  const key = kind === "chat" ? env.DIFY_CHAT_API_KEY : env.DIFY_PLAN_API_KEY;
  if (!key) throw new ApiError(503, "AI_NOT_CONFIGURED", kind === "chat" ? "伙伴的 AI 暂未连接，目标和记录仍可正常使用。" : "AI 规划暂未连接，请稍后重试。");
  const base = (env.DIFY_BASE_URL || "https://api.dify.ai/v1").replace(/\/+$/, "");
  // 只有本机回环地址可以不走 https（smoke 用假的 Dify 测失败路径）
  if (!/^https:\/\/|^http:\/\/127\.0\.0\.1[:/]/.test(base)) throw new ApiError(503, "AI_CONFIGURATION_ERROR", "AI 服务配置不可用。");
  const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), kind === "chat" ? 40_000 : 70_000);
  try {
    const res = await fetch(base + (kind === "chat" ? "/chat-messages" : "/workflows/run"), {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` }, body: JSON.stringify(payload), signal: ctrl.signal,
    });
    if (res.status === 429) throw new ApiError(429, "AI_BUSY", "AI 有点忙，请稍后再试。");
    if (!res.ok) throw new ApiError(502, "AI_SERVICE_ERROR", "AI 服务这次没有完成请求，请稍后重试。你的输入已保留。");
    return await res.json() as any;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    if (ctrl.signal.aborted) throw new ApiError(504, "AI_TIMEOUT", "这次等待得有点久，请重试。你的输入已保留。");
    throw new ApiError(502, "AI_NETWORK_ERROR", "暂时没有连上 AI 服务，请稍后重试。");
  } finally { clearTimeout(timer); }
}
type Task = keyof typeof INSTRUCTIONS;
const countOf = (data: Record<string, unknown>) => (Number(data.count) === 5 ? 5 : 3);
async function workflow(env: Env, userId: string, task: Task, data: Record<string, unknown>) {
  const res = await callDify(env, "plan", {
    inputs: { kind: task === "review" ? "review" : "plan", context: JSON.stringify({ contract: "dayup-v3", task, instructions: INSTRUCTIONS[task](countOf(data)), data }) },
    response_mode: "blocking", user: await privateUser(userId),
  });
  if (res?.data?.status && res.data.status !== "succeeded") throw new ApiError(502, "AI_SERVICE_ERROR", "AI 服务这次没有完成请求，请稍后重试。");
  return parseJsonText(res?.data?.outputs?.text);
}
/** 结构化任务：结构不合格时带着问题再要一次，第二次仍不合格才报错；结构合格但质量检查不过时也重写一次，第二次结构合格就采用。 */
async function structured<T>(env: Env, userId: string, task: Task, data: Record<string, unknown>, validate: (v: any) => T, issue?: (v: T) => string | null): Promise<T> {
  let out: T;
  try { out = validate(await workflow(env, userId, task, data)); } catch (e) {
    if (!(e instanceof ApiError) || e.code !== "AI_OUTPUT_INVALID") throw e;
    return validate(await workflow(env, userId, task, { ...data, validationFeedback: `${e.message} 上一次输出不符合要求，请严格按 instructions 给出的 JSON 结构完整重写，只输出 JSON。` }));
  }
  const problem = issue?.(out);
  if (!problem) return out;
  try { return validate(await workflow(env, userId, task, { ...data, validationFeedback: `上一次输出的问题：${problem}请改正后输出完整 JSON。` })); } catch (e) {
    if (e instanceof ApiError && e.code === "AI_OUTPUT_INVALID") return out;
    throw e;
  }
}

/* ---------- 质量检查（结构合格之后） ---------- */
const WEEK_ZH = "一二三四五六日";
const durationSum = (tasks: { kind: string; target: number }[]) => tasks.reduce((a, t) => a + (t.kind === "duration" ? t.target : 0), 0);
/** 一周里分钟最多的那一天（有 days/off 的按每天分别算）。 */
function busiest(tasks: TaskT[]) {
  let best = { sum: 0, wd: 0 };
  for (let wd = 0; wd < 7; wd++) { const sum = durationSum(tasks.map(t => onDay(t, wd))); if (sum > best.sum) best = { sum, wd }; }
  return best;
}
const dayName = (tasks: TaskT[], wd: number) => (tasks.some(t => t.days) ? `周${WEEK_ZH[wd]}` : "每天");
/** 不是每天都会发生的事（读完一本、模考）不该排成每日任务。 */
const nonDaily = (tasks: TaskT[]) => tasks.filter(t => !t.days && /读完一本|读完后|每周|本周|一次性|模考|全真|完整跑|测试一次/.test(t.title)).map(t => `「${t.title}」不是每天都能做的事：放进 criterion，或用 days 安排在固定的星期几。`);
function planIssue(p: PlanT, input: PlanInput, pb: Brief): string | null {
  const out: string[] = [], cap = input.feedback ? capIn(input.feedback) : null;
  p.stages.forEach((st, i) => {
    const { sum, wd } = busiest(st.tasks), when = dayName(st.tasks, wd);
    if (sum > input.time) out.push(`第 ${i + 1} 阶段「${st.title}」${when}合计 ${sum} 分钟，超过每天可用的 ${input.time} 分钟。`);
    else if (cap && sum > cap) out.push(`第 ${i + 1} 阶段「${st.title}」${when}合计 ${sum} 分钟，超过修改意见里说的 ${cap} 分钟。`);
    for (const t of st.tasks) if (t.kind === "duration" && /\d+(\.\d+)?\s*(公里|千米|km|页|题|个|次)/i.test(t.title)) out.push(`「${t.title}」按分钟计，标题却写了别的单位。`);
    out.push(...nonDaily(st.tasks));
  });
  const days = p.stages.reduce((a, st) => a + st.days, 0);
  if (Math.abs(days - input.weeks * 7) > 7) out.push(`阶段天数合计 ${days} 天，应接近 ${input.weeks * 7} 天。`);
  // 阶段预计值要朝目标走，并在最后一段到达目标
  const ex = p.stages.map(st => st.expect), m = p.metric;
  if (ex.every(x => x != null)) {
    const last = ex[ex.length - 1]!, dir = m.start != null ? Math.sign(m.target - m.start) : Math.sign(last - ex[0]!);
    const span = Math.abs(m.target - (m.start ?? ex[0]!)) || Math.abs(m.target) || 1;
    if (Math.abs(last - m.target) > span * 0.1 + 1e-9) out.push(`最后一个阶段的 expect 是 ${last}，应等于 metric.target ${m.target}。`);
    if (dir && ex.some((x, i) => i && (x! - ex[i - 1]!) * dir < 0)) out.push("各阶段 expect 没有朝目标方向递进。");
  } else out.push("每个阶段都要写 expect（该阶段结束时 metric 预计达到的值）。");
  if (!p.basis) out.push("缺少 basis：写出照这个方案坚持能达到结果的推算。");
  if (pb.unsafe && !p.caution) out.push(`目标有风险：${pb.unsafe}请调整 metric.target 并写 caution。`);
  if (pb.domain === "weight" && pb.pace && pb.unsafe && m.start != null && Math.abs(m.start - m.target) / input.weeks > 1.05) out.push(`metric 仍要求每周减 ${(Math.abs(m.start - m.target) / input.weeks).toFixed(1)} kg，超过安全上限。`);
  if (input.previous && JSON.stringify(p) === JSON.stringify(input.previous)) out.push("返回的方案和 previous 完全一样，没有体现 feedback 的修改意见。");
  return out.length ? out.join("") : null;
}
/** 用户话里的分钟上限，如“只能做十分钟”“别超过30分钟”。 */
function capIn(text: string): number | null {
  const v = text.match(/(?:只有|只能|最多|不超过|别超过|不要超过|控制在)[^，。,；;]{0,8}?(\d+|[一二两三四五六七八九十]+)\s*分钟/)?.[1];
  if (!v) return null;
  if (/^\d+$/.test(v)) return Number(v);
  const d = (c: string) => "零一二三四五六七八九".indexOf(c === "两" ? "二" : c);
  const [a, b] = v.split("十");
  return v.includes("十") ? (a ? d(a) : 1) * 10 + (b ? d(b) : 0) : d(v);
}
function changeIssue(ch: ChangeT, input: AdjustInput): string | null {
  const cap = capIn(input.text); if (!cap) return null;
  const days = [...new Set(ch.edits.flatMap(e => e.weekdays))].sort();
  const over = days.map(d => {
    const tasks = input.stage.tasks.map(t => { const x = onDay(t, d); return { kind: x.kind as string, target: x.target }; });
    for (const e of ch.edits) if (e.weekdays.includes(d) && tasks[e.slot - 1]) tasks[e.slot - 1] = { kind: e.kind, target: e.target };
    const sum = durationSum(tasks);
    return sum > cap ? `周${WEEK_ZH[d]}调整后合计 ${sum} 分钟` : "";
  }).filter(Boolean);
  return over.length ? `${over.join("，")}，超过用户说的 ${cap} 分钟。` : null;
}

/* ---------- 用量记录与限流 ---------- */
async function guard(env: Env, userId: string, kind: string) {
  const hour = new Date(Date.now() - 3600_000).toISOString(), day = new Date(Date.now() - 86400_000).toISOString();
  const r = await env.DB.prepare("SELECT SUM(created_at>?) AS h, COUNT(*) AS d FROM ai_usage WHERE user_id=? AND created_at>?").bind(hour, userId, day).first<{ h: number; d: number }>();
  if ((r?.h || 0) >= 40 || (r?.d || 0) >= 200) throw new ApiError(429, "AI_RATE_LIMITED", "今天用 AI 的次数有点多了，稍后再试。目标和记录不受影响。");
  return (ok: boolean) => env.DB.prepare("INSERT INTO ai_usage(id,user_id,kind,ok,created_at) VALUES(?,?,?,?,?)").bind(uid("ai"), userId, kind, ok ? 1 : 0, nowIso()).run();
}
async function run<T>(env: Env, userId: string, kind: string, fn: () => Promise<T>): Promise<T> {
  const log = await guard(env, userId, kind);
  try { const out = await fn(); await log(true); return out; } catch (e) { await log(false); throw e; }
}
const mockMode = (env: Env) => (env.AI_MODE || "mock") !== "dify";
export const aiSource = (env: Env): Source => mockMode(env) ? "mock" : "dify";

/* ---------- 对外接口 ---------- */
export type PlanInput = { wish: string; start: string; time: number; weeks: number; limit: string; count?: number; feedback?: string; previous?: PlanT };
export type Revised = PlanT & { note?: string };
const playbookOf = (pb: Brief) => ({ domain: pb.label, guide: pb.guide, math: pb.math, unsafe: pb.unsafe });
export function generatePlan(env: Env, userId: string, input: PlanInput): Promise<Revised> {
  const count = input.count === 5 ? 5 : 3, pb = brief(input), check = ({ note, ...p }: Revised) => planIssue(p, input, pb);
  return run(env, userId, "plan", async () => {
    if (mockMode(env)) return mockPlan(input.wish, count);
    if (input.feedback && input.previous) {
      const { feedback, previous, ...facts } = input;
      const out = await structured(env, userId, "revise", { feedback, previous, ...facts, count, playbook: playbookOf(pb) }, (v): Revised => ({ ...validatePlan(v, count), note: typeof v?.note === "string" ? v.note.trim().slice(0, 60) : "" }), check);
      // 重写后仍没达到要求时，不沿用模型自己写的“已改好”说明
      const { note, ...plan } = out, left = check(out);
      if (!left) return out;
      const stage = left.match(/第 \d+ 阶段「[^」]+」\S{1,3}合计 \d+ 分钟，超过[^。]+/)?.[0].replace("修改意见里说的", "你说的");
      return { ...out, note: stage ? `还有一处没改到位：${stage}。可以再说一次。` : JSON.stringify(plan) === JSON.stringify(previous) ? "方案这次没有变化，可以换个说法再试一次。" : note || "方案已更新，可以再看看是否合适。" };
    }
    return structured(env, userId, "plan", { ...input, count, playbook: playbookOf(pb) }, v => validatePlan(v, count), check);
  });
}

/** 进行中的目标改成每天 count 件：只重排还没走完的阶段的每日任务。 */
export type RecountInput = { goal: { wish: string; outcome: string; start: string }; time: number; weeks: number; stages: { title: string; criterion: string; tasks: TaskT[] }[]; count: number };
export function generateRecount(env: Env, userId: string, input: RecountInput): Promise<{ note: string; stages: TaskT[][] }> {
  const pb = brief({ wish: input.goal.wish, start: input.goal.start, time: input.time, weeks: input.weeks, limit: "" });
  return run(env, userId, "plan", async () => {
    if (mockMode(env)) return { note: `已改成每天 ${input.count} 件`, stages: input.stages.map(st => resize(st.tasks, input.count, input.goal.wish)) };
    const validate = (v: any) => {
      const list = Array.isArray(v?.stages) ? v.stages : bad("阶段");
      if (list.length !== input.stages.length) bad("阶段");
      return { note: typeof v?.note === "string" ? v.note.trim().slice(0, 60) : "", stages: list.map((x: any) => { const t = Array.isArray(x?.tasks) ? x.tasks.slice(0, input.count).map(task) : bad("每日任务"); if (t.length !== input.count) bad(`每天 ${input.count} 件事`); return t; }) as TaskT[][] };
    };
    const over = (r: { stages: TaskT[][] }) => {
      const i = r.stages.findIndex(t => busiest(t).sum > input.time), daily = r.stages.flatMap(nonDaily);
      const out = [...(i < 0 ? [] : [`第 ${i + 1} 个阶段有一天合计 ${busiest(r.stages[i]).sum} 分钟，超过 ${input.time} 分钟。`]), ...new Set(daily)];
      return out.length ? out.join("") : null;
    };
    return structured(env, userId, "recount", { ...input, playbook: playbookOf(pb) }, validate, over);
  });
}
/** 演示模式下改件数：减少取前几件，增加从示例补充。 */
function resize(tasks: TaskT[], count: number, wish: string): TaskT[] {
  if (tasks.length >= count) return tasks.slice(0, count);
  const extra = mockPlan(wish, 5).stages[0].tasks.slice(3);
  return [...tasks, ...extra].slice(0, count);
}

export type AdjustInput = { text: string; stage: { title: string; criterion: string; tasks: TaskT[] }; recent: unknown };
export function generateAdjust(env: Env, userId: string, input: AdjustInput): Promise<ChangeT> {
  return run(env, userId, "adjust", async () => {
    if (mockMode(env)) return mockChange(input.stage.tasks, /周三|周五|加班/.test(input.text) ? [2, 4] : [0, 1, 2, 3, 4]);
    const count = input.stage.tasks.length;
    return structured(env, userId, "adjust", { ...input, count }, v => fit(validateChange(v), count), ch => changeIssue(ch, input));
  });
}

export type ReviewFacts = { days: { date: string; weekday: string; mode: string; today?: boolean; tasks: { slot: number; title: string; done: boolean; part: boolean; note: string }[] }[]; stage: { title: string; tasks: TaskT[] } };
export function generateReview(env: Env, user: AppUser, facts: ReviewFacts): Promise<ReviewT> {
  return run(env, user.id, "review", async () => {
    if (mockMode(env)) return mockReview(user, facts);
    const comp = companionContext(user.companionId, user.personality, user.rel, "chat");
    const count = facts.stage.tasks.length;
    return structured(env, user.id, "review", { facts, count, companion: { name: comp.name, voice: comp.voice, personality: comp.personality.label, relationship: user.rel } }, v => { const r = validateReview(v); return { ...r, change: fit(r.change, count) }; });
  });
}

/* ---------- 伙伴对话与主动关心 ---------- */
/** 这周的小事。只发角色设定和之前的标题，不发任何用户数据。不合格重写一次，再不合格由调用方退回手写内容。 */
export type StoryInput = { id: string; weekOf: string; angle: string | null; avoid: string[]; endings: string[]; sequel: { title: string; ending: string } | null };
export function generateStory(env: Env, userId: string, input: StoryInput): Promise<Arc> {
  const { id, weekOf, angle, avoid, endings, sequel } = input, c = character(id), soul = soulOf(id);
  const { self, temper, peeves, loves, takes, speech, vibe } = soul, { name, age, gender, occupation, bio } = c;
  return run(env, userId, "story", () => structured(env, userId, "story", { persona: { name, age, gender, occupation, bio, vibe, self, temper, peeves, loves, takes, speech }, weekOf, angle, fullPunctuation: PERIOD_OK.has(id), avoidTitles: avoid, recentEndings: endings, sequel, reference: { title: soul.arcs[0].title, beats: soul.arcs[0].beats.map(([doing, mood, note, ask]) => ({ doing, mood, note, ask })) } }, v => validateStory(v, id, avoid)));
}

export type HistoryRow = { role: string; text: string; created_at: string; kind: string };
export type CompanionInput = { user: AppUser; today: Record<string, unknown> | null; history: HistoryRow[]; memories: string[]; life: DayState; level: number; threads: { label: string; when: string }[] };
export type ChatInput = CompanionInput & { text: string; intent: string };
export type InviteReason = "morning" | "task" | "back" | "afternoon" | "thread";
export type InviteInput = CompanionInput & { reason: InviteReason; task: { title: string; target: number; unit: string; progress: number } | null; thread?: { label: string; text: string; before: boolean }; pushed?: boolean };

const OCCASION: Record<InviteReason, string> = {
  morning: "早上，你手上正忙着自己的事，顺手跟 TA 说一句。默认说你自己今天的事，不提 TA 的任务。",
  afternoon: "下午，你今天的事有了点进展，想跟人说一句。",
  task: "傍晚了，今天还有没做完的事。",
  back: "用户隔了几天才回来。不追问去哪了，不让 TA 有负担，也可以直接说你这几天的事。",
  thread: "你想起 TA 之前说过的一件事。",
};

/** 推送时用户不在场，这两种情况的说法和页面里不一样 */
const PUSH_OCCASION: Partial<Record<InviteReason, string>> = {
  back: "用户有几天没来了，现在也没回来，你只是想起 TA。只说你这几天的事。不说“回来”，不问去哪了，不提计划。",
  task: "傍晚了，今天还有一件事可以做。不说“没做”“没完成”，就说一句做不做都行的邀请。",
};

function localParts(tz: string) {
  const now = new Date();
  let local = now.toISOString(), date = now.toISOString().slice(0, 10);
  try {
    local = now.toLocaleString("zh-CN", { timeZone: tz, hour12: false, weekday: "short", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
    date = new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(now);
  } catch { /* 用 UTC */ }
  return { now: now.toISOString(), local, date };
}
function dayOf(iso: string, tz: string) { try { return new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(iso)); } catch { return iso.slice(0, 10); } }

/** 发给伙伴 Chatflow 的完整上下文。字段名沿用「Day UP · 伙伴」系统提示里的约定。 */
function companionPayload(input: CompanionInput, mode: "chat" | "action") {
  const { user } = input, t = localParts(user.tz), yesterday = new Date(Date.parse(t.date + "T12:00:00Z") - 86400_000).toISOString().slice(0, 10);
  const rows = input.history.filter(m => m.text);
  const recent = rows.slice(-24).map(m => {
    const d = dayOf(m.created_at, user.tz);
    return { role: m.role === "user" ? "user" : "assistant", text: m.text.slice(0, 1200), localDate: d, relativeDay: d === t.date ? "today" : d === yesterday ? "yesterday" : "earlier", ...(m.kind === "invite" ? { kind: "invitation" } : {}) };
  });
  const lastUser = recent.map(r => r.role).lastIndexOf("user"), last = recent[recent.length - 1];
  return {
    product: "Day UP：把长期目标拆成阶段，落到每天 3 或 5 件事。你是用户自己选的陪伴角色，像一个真实的人那样相处，也在 TA 需要时陪 TA 开始、记录和复盘。",
    date: t.date, time: { now: t.now, local: t.local, timezone: user.tz },
    userName: user.name,
    delivery: { kind: "reply" },
    companion: companionContext(user.companionId, user.personality, user.rel, mode, { life: input.life, level: input.level }),
    mode,
    today: input.today,
    approvedMemories: user.memoryOn ? input.memories.slice(-15) : [],
    memoryPermission: user.memoryOn,
    recentConversation: recent,
    conversationStatus: { hasUserHistory: lastUser >= 0, lastMessageRole: last?.role ?? null, lastMessageWasInvitation: last?.kind === "invitation", assistantTurnsSinceLastUser: recent.slice(lastUser + 1).filter(r => r.role === "assistant").length, historyIsPartial: rows.length > 24 },
    constraints: ["所有计划变化都需要用户在页面确认", "不编造完成情况、长期记忆或主动通知", "不用连续打卡或关系惩罚施压", "没有被允许的偏好不能当作长期记忆使用"],
  };
}

export type CompanionReply = { text: string; mood: string | null };

export function generateChat(env: Env, input: ChatInput): Promise<CompanionReply> {
  const { user, life, text, intent } = input, name = character(user.companionId).name;
  return run(env, user.id, "chat", async () => {
    if (mockMode(env)) return { text: mockLineFor(input), mood: null };
    const context = companionPayload(input, ["start", "stuck", "tired"].includes(intent) ? "action" : "chat");
    const say = directive({ id: user.companionId, name, life, text, history: input.history, level: input.level, spice: user.spice, intent, threads: input.threads, hour: hourOf(user.tz) });
    const hashed = await privateUser(user.id);
    const ask = (extra = "") => callDify(env, "chat", { inputs: { context: JSON.stringify(context) }, query: `${say}${extra}\n\n用户刚发来：${text}`, response_mode: "blocking", user: hashed, auto_generate_name: false });
    let out = humanize(cleanAnswer((await ask())?.answer), user.companionId, name);
    // 不拿关系施压、不骂人：命中就重写一次，还不行就用角色自己的固定台词
    if (crossesLine(out.text, text)) {
      out = humanize(cleanAnswer((await ask("\n上一版越线了（拿没做的事压 TA、骂了 TA 本人，或者把 TA 的难受说轻了）。重写：只接 TA 的话，不提任务进度，不骂人，不催，不说“而已”。"))?.answer), user.companionId, name);
      if (crossesLine(out.text, text)) out = { text: isHeavy(text) ? soulOf(user.companionId).lines.tired : soulOf(user.companionId).lines.free, mood: null };
    }
    return out;
  });
}
function mockLineFor(input: ChatInput) {
  const { user, intent, text, life } = input, nt = (input.today as any)?.nextTask as string | undefined;
  if (user.personality && user.personality !== character(user.companionId).defaultPersonality) {
    const m = mockLines(user.companionId, user.personality);
    return intent === "start" && nt ? m.start(nt) : (m as any)[intent] || m.free;
  }
  return mockReply(user.companionId, text, intent, life, { n: user.name, t: nt });
}
const hourOf = (tz: string) => { try { return Number(new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(new Date())); } catch { return 12; } };

/** 伙伴主动开口。只新增一条伙伴消息，不伪造用户发言，也不改动任何记录。 */
export function generateInvite(env: Env, input: InviteInput): Promise<string> {
  const { user, reason, life, thread, pushed } = input, name = character(user.companionId).name;
  return run(env, user.id, "invite", async () => {
    if (mockMode(env)) {
      const m = mockLines(user.companionId, user.personality), t = input.task?.title || "第一件事";
      // 推送时 TA 还没回来，不能说“你回来了”
      if (pushed && reason === "back") return life.note;
      if (reason === "thread" && thread) return thread.before ? `今天${thread.label}对吧\n我这边${life.doing} 你去吧` : `那个${thread.label}\n后来怎么样了`;
      return reason === "morning" ? `${m.morning(user.name, t)}\n${life.note}` : reason === "task" ? m.evening(t) : reason === "back" ? m.back(user.name) : life.note;
    }
    const base = companionPayload(input, reason === "task" ? "action" : "chat");
    const context = { ...base, delivery: { kind: "invitation", reason: reason === "task" ? "task" : "welcome" }, invitation: { reason: reason === "task" ? "task" : "welcome", occasion: pushed ? PUSH_OCCASION[reason] || OCCASION[reason] : OCCASION[reason], task: input.task }, initiatedBy: "in-app-invitation" };
    const voice = `你就是${name}，此刻${life.doing}，心情：${life.mood}，今天想的是：${life.note}。按 soul.speech 打字，1 到 2 条，短，用换行隔开，句尾不写句号，不提“提醒”“记录”这种词。${pushed ? "这句话会变成手机通知，TA 现在没开着页面。第一条不超过 16 个字、单独看得懂，不说“你又没完成”“还没做”这类话，不提落下了多少。" : ""}`;
    const query = reason === "thread" && thread
      ? `这是一条站内主动消息，用户没有发新消息。${voice}TA 之前说过：「${thread.text}」。${thread.before ? "就是今天的事，随口说一句，不说教。" : "那件事应该已经过去了，像朋友一样随口问一句怎么样了，不追问。"}`
      : reason === "task"
        ? `这是一条站内主动消息，用户没有发新消息。${voice}依据 invitation.task 的真实标准与进展，用你的口吻说一句可以拒绝的邀请。不要编造用户发言，不替用户确认行动。`
        : base.conversationStatus.lastMessageRole === "assistant"
          ? `这是一条站内主动消息。上一条由你发出，用户尚未回复。${voice}这次只说你自己的事，不提问，不催回复，不猜 TA 此刻在做什么。`
          : `这是一条站内主动消息，用户没有发新消息。${voice}${(pushed && PUSH_OCCASION[reason]) || OCCASION[reason]}说到便停，不要求对方一定接话。`;
    const res = await callDify(env, "chat", { inputs: { context: JSON.stringify(context) }, query, response_mode: "blocking", user: await privateUser(user.id), auto_generate_name: false });
    return humanize(cleanAnswer(res?.answer), user.companionId, name).text;
  });
}

/* ---------- 演示（mock）：没有 AI 密钥时，用真实记录 + 固定规则生成，结果都标注 mock ---------- */
function mockChange(tasks: TaskT[], weekdays: number[], prefer = -1): ChangeT {
  const slot = tasks[prefer]?.light ? prefer : Math.max(0, tasks.findIndex(t => t.light));
  const t = tasks[slot];
  const lt = t.light || { title: t.title, target: t.target };
  const days = weekdays.map(d => "周" + "一二三四五六日"[d]).join("、");
  return { summary: `把${days}的「${t.title}」改为「${lt.title}」，其余不变`, edits: [{ weekdays, slot: slot + 1, title: lt.title, target: lt.target, unit: t.unit, kind: t.kind }] };
}
function mockReview(user: AppUser, f: ReviewFacts): ReviewT {
  const slots = [1, 2, 3].map(slot => {
    const rows = f.days.filter(d => d.mode !== "rest" && (!d.today || d.tasks.every(t => t.done))).map(d => ({ d, t: d.tasks.find(x => x.slot === slot) })).filter(x => x.t);
    return { slot, title: rows[0]?.t?.title || f.stage.tasks[slot - 1]?.title || `第 ${slot} 件`, total: rows.length, done: rows.filter(x => x.t!.done).length, missed: rows.filter(x => !x.t!.done).map(x => x.d) };
  });
  const weak = [...slots].sort((a, b) => (a.done / Math.max(1, a.total)) - (b.done / Math.max(1, b.total)))[0];
  const full = f.days.filter(d => d.tasks.length && d.tasks.every(t => t.done)).length;
  const note = weak.missed.map(d => d.tasks.find(t => t.slot === weak.slot)?.note).find(Boolean);
  const finding = weak.missed.length
    ? `本周「${weak.title}」完成了 ${weak.done}/${weak.total} 天，没完成的是${weak.missed.map(d => d.weekday).join("、")}${note ? `，你记下了「${note}」` : ""}。`
    : `本周记录的每一天，每件事都完成了。`;
  const missedDays = weak.missed.map(d => d.weekday).map(w => "一二三四五六日".indexOf(w.slice(1))).filter(x => x >= 0);
  const change = mockChange(f.stage.tasks, missedDays.length ? missedDays : [2, 4], weak.slot - 1);
  const name = character(user.companionId).name;
  const tone: Record<string, string> = {
    gentle: `这周你有 ${full} 天把当天的事都做完了。没做完的日子你也如实记下了，下周我们对自己温柔一点。`,
    junior: `这周 ${full} 天全部完成，超厉害！卡住的那几次，下周我们换个绕过去的走法。`,
    cool: `本周 ${full} 天全部完成。缺口集中在「${weak.title}」，调这一个就够了。`,
    mature: `这一周辛苦了。${full} 天全部完成。下周先把最容易被挤掉的那件放轻一点。`,
    heroine: `${full} 天全部完成，节奏是对的。下周把「${weak.title}」安排得更现实一点。`,
    intense: `这周我都看着呢。${full} 天全做完……下周也让我继续看着你，好吗？`,
    calm: `本周 ${full} 天全部完成。没做完的那几天，原因你也记下了，下周据此微调就好。`,
  };
  return { finding, change, letter: `${tone[personalityOf(character(user.companionId), user.personality)]}——${name}` };
}
