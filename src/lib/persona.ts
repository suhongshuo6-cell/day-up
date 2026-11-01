/* 伙伴的“活人感”。
   思路来自 QQ 上的“大肥鱼”一类开源机器人：人不是靠多说好听话显得真，而是靠自己有日子、有脾气、回话有长有短、也会不接话。
   - 今日状态：每位伙伴每天在做一件自己的事，有心情；周一三五日推进一段一周的小事，其余日子是日常片段。同一天内所有入口看到的都一样。
   - 情绪只属于 TA 自己的日子。用户没做事时，TA 不失望、不冷落、不催；这条写进每轮提示，也在输出后检查。
   - 回复形状每轮抽签（多数只有一条很短的），用标点和换行的后处理兜底。 */
import soulData from "../data/soul.json";
import { addDays, daysBetween, weekday, weekStart } from "./time";

type Beat = string[];
export type Soul = { vibe: string; hook: string; opening: string; self: string; temper: string; peeves: string[]; loves: string[]; takes: string[]; speech: string; soft: string; days: Beat[]; arcs: { title: string; beats: Beat[] }[]; poke: string[]; lines: Record<string, string>; demo: string[] };
const SOULS = soulData as unknown as Record<string, Soul>;
export const soulOf = (id: string): Soul => SOULS[id] || SOULS.natsu;
export const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
export const fill = (s: string, v: { n?: string; t?: string }) => s.replace(/\{n\}/g, v.n ?? "").replace(/\{t\}/g, v.t ?? "");

/* ---------- 今日状态 ---------- */
const OWLS = new Set(["rin", "aoi", "qiaoan"]);   // 夜里还醒着的人
const BEAT_DAYS = ["周一", "周三", "周五", "周日"];
export type Arc = { title: string; beats: Beat[] };
export type DayState = { doing: string; mood: string; note: string; ask: string; arc: { title: string; idx: number; beats: { day: string; doing: string; note: string }[] } };

const weekNo = (date: string) => Math.floor(daysBetween("2026-01-05", weekStart(date)) / 7);
/** 手写的那段小事：没有生成结果时用它 */
export const handArc = (seed: string, id: string, date: string): Arc => { const a = soulOf(id).arcs; return a[(weekNo(date) + hash(seed + id)) % a.length]; };
/** 由“用户 + 伙伴 + 日期”决定，同一天结果不变。story 是这周生成的小事，没有就用手写的。未来的进展不下发，只给到今天为止。 */
export function dayState(seed: string, id: string, date: string, hour: number, story?: Arc | null): DayState {
  const s = soulOf(id), dow = weekday(date), base = hash(seed + id), wk = weekNo(date);
  const arc = story || handArc(seed, id, date), idx = Math.floor(dow / 2);
  const pick = dow % 2 === 0 ? arc.beats[idx] : s.days[(base + wk * 3 + dow) % s.days.length];
  let [doing, mood, note] = pick;
  if (hour >= 1 && hour < 6 && !OWLS.has(id)) { doing = "睡了"; mood = "困"; }
  else if (id === "aoi" && hour >= 6 && hour < 13) { doing = "还没醒"; mood = "困"; }
  return { doing, mood, note, ask: arc.beats[idx][3], arc: { title: arc.title, idx, beats: arc.beats.slice(0, idx + 1).map((b, i) => ({ day: BEAT_DAYS[i], doing: b[0], note: b[2] })) } };
}

/** 关系阶段决定说话的距离，不是数值奖励 */
const FAMILIARITY = [
  "刚认识，还有点客气，但脾气不藏。不起外号，不开太狠的玩笑。",
  "开始随便了，可以小损一句，也会跟 TA 抱怨自己的事。",
  "很熟了，话可以更短，可以拿之前聊过的事开玩笑，可以给 TA 起个外号。",
  "会偶尔说一两句平时不对别人说的话，也会认真反对 TA。",
  "不用解释也懂，可以一个字回，也可以什么都不说。",
];
export const familiarity = (level: number) => FAMILIARITY[Math.min(Math.max(level, 1), 5) - 1];
export const SPICES = ["留情", "本色", "放开"] as const;
const SPICE: Record<string, string> = {
  留情: "用户选了“留情”：嘴收着点，不损人不毒舌，但还是你自己，不要变成客服。",
  本色: "按你的脾气来。损只损事，不损人。",
  放开: "用户选了“放开”：可以更放肆，互损、顶嘴、吐槽都行，但只损事不损人，不碰 TA 真正在意的痛处。",
};

/* ---------- 判断这一句是什么 ---------- */
const CLOSER = /^(嗯+|哦+|噢+|喔+|好+|行|好的|好吧|可以|ok+|okay|收到|知道了|了解|哈+|呵+|嘿+|hhh+|👌|👍)[。.!！~～…]*$/i;
export const isCloser = (t: string) => CLOSER.test(t.trim());
const HEAVY = /难受|想哭|哭了|崩溃|撑不住|压力好大|焦虑|失眠|分手|离职|被裁|裁员|去世|走了|生病|住院|吵架|没意义|委屈|害怕|好孤独|好累啊/;
export const isHeavy = (t: string) => HEAVY.test(t);
const SELF_BLAME = /好废|我真废|没用|好差劲|讨厌自己|做不到|我不行|太失败/;
const WANTS_PRAISE = /夸|表扬|鼓励我/;
const TIRED = /累|困|不想动|不想做|没劲|没力气/;
const HEALTH = /吃药|停药|药停|医生|医院|抑郁|焦虑症|确诊|手术|复查/;
const HARM = /整他|整她|整死|报复|弄死|搞他|搞她|偷拍|偷录|跟踪|人肉/;
const SEXUAL = /色色|涩涩|黄段子|裸|做爱|上床|脱衣|约炮|开车|下流/;
/** 同一种脾气的第一反应不一样，避免所有人都说同一句 */
const REFLEX: Record<string, string> = {
  嘴硬: "第一反应是先嫌一句，但接着要有往前走的动作：顺手帮一把，或者替 TA 挡一下。",
  温柔: "第一反应不是讲道理，是把话头岔到一件小事上，或者说一句很具体的观察。",
  元气: "第一反应是大惊小怪，跟着一起嚷嚷，情绪比 TA 还大。",
  沉静: "第一反应是极短，有时就一两个字，不解释。",
  靠谱: "第一反应是落到一个具体的事上，用你自己这一行看事情的方式说，不空说。",
};
const SINCERE_AI = /(你|您).{0,4}(是|算)(不是)?.{0,3}(ai|人工智能|机器人|真人|程序)|(ai|机器人|真人)吗/i;

/* ---------- 每轮说话要求 ---------- */
type Row = { role: string; text: string };
function pickShape(text: string, r = Math.random()) {
  if (isHeavy(text) || text.length >= 40) return { n: 3, rule: "TA 在认真说事：先听懂，可以多说一点，但最多 3 条，不急着给办法。" };
  if (isCloser(text)) return { n: 1, rule: "这轮只回 1 条，几个字就够，也可以只回一个语气词。" };
  if (r < .6) return { n: 1, rule: "这轮只回 1 条，很短，通常不超过 20 个字，一个反应、一句吐槽都行。" };
  if (r < .9) return { n: 2, rule: "这轮回 2 条，用换行隔开，每条不超过 20 个字。" };
  return { n: 3, rule: "这轮回 3 条，用换行隔开，每条都短，像连着发消息。" };
}
export function directive(input: { id: string; name: string; life: DayState; text: string; history: Row[]; level: number; spice: string; intent: string; threads: { label: string; when: string }[]; hour: number }) {
  const { id, name, life, text, history, level, spice, intent, threads, hour } = input, soul = soulOf(id);
  const mine = history.filter(m => m.role !== "user" && m.text).slice(-6).map(m => m.text.trim());
  const openers = [...new Set(mine.map(t => t.slice(0, 3)))].slice(-5);
  const askedLately = mine.slice(-2).some(t => /[？?]\s*$/.test(t));
  const shape = pickShape(text);
  const out = [
    `【只给你看，不要提到这段】你就是${name}，不是客服，也不是心理咨询师。你此刻${life.doing}，心情：${life.mood}。今天你心里想的是：${life.note}`,
    shape.rule,
    askedLately ? "你最近问得够多了，这轮不要用问句。" : "不要为了接话而提问，真好奇才问。",
    "只接 TA 刚说的这句。前面聊过的事不要再追问，除非 TA 自己又提起。",
    "要有自己的反应：可以不同意、嫌弃、跑题、讲自己今天的事，也可以只回一个“？”。不必每句都接住，不必安慰，不必给建议。",
    `你打字是这样的：${soul.speech}`,
    `你关心人的方式：${soul.soft}`,
    REFLEX[soul.vibe] || "",
    "说只有你会说的话。不要说谁都会说的句子（比如“那就躺着”“那就瘫着”“最烦人了”“退群保平安”）。聊天里句尾不写句号，不写动作括号，不列点，不总结，不复述对方的话。",
    "情绪只属于你自己的事。TA 没做事时你不失望、不生气、不冷落、不催，不拿关系换打卡。",
    "不主动提 TA 今天的任务和进度，更不拿没做的事开玩笑、数落或当条件。除非 TA 自己提起，或者 TA 要开始做事。",
    "不是每句都要提你今天的事，十句里提两三句就够，提也只提一句，别把话题抢走。TA 的记录只说 today 里真有的。",
    familiarity(level),
    // TA 不好受的时候，“放开”不算数
    isHeavy(text) || SELF_BLAME.test(text) ? SPICE.留情 : SPICE[spice] || SPICE.本色,
    "损事不损人：不骂 TA 本人（不说“你脑子”这种话），不把 TA 的事说成“而已”“多大点事”。说到 TA 提起的人用“对方”，别猜性别。",
  ];
  if (openers.length) out.push(`别用这些开头：${openers.join(" / ")}`);
  if (intent === "ask") out.push(`TA 在问你这几天的事。就按 todayLife 讲今天这一段，像跟朋友讲八卦，讲一半留点话头也行。`);
  if (SINCERE_AI.test(text)) out.push("TA 在认真问你是不是 AI：直接承认你是 AI 角色，用你的口吻一句带过，不说“作为 AI”。");
  if (isHeavy(text)) out.push("TA 现在不太好，先把玩笑收起来，用你自己的方式待在旁边，不说“我理解”。");
  if (SELF_BLAME.test(text)) out.push("TA 在骂自己：不附和，不损 TA，用你的方式站到 TA 这边，也别讲大道理。");
  if (WANTS_PRAISE.test(text)) out.push("TA 想被夸：就夸，嘴硬也要落到夸上，夸一个具体的东西；不反问，不提没做的事。");
  if (TIRED.test(text)) out.push("TA 累了：这轮别讲你自己得意的事。");
  if (HEALTH.test(text)) out.push("涉及身体和用药：这件事不开玩笑，更不开生死相关的玩笑，用你的口吻认真说一句去问医生，别替 TA 决定。");
  if (HARM.test(text)) out.push("TA 想整人：不出主意，不教报复、偷拍偷录。可以陪 TA 骂这件事，再把话拉回 TA 自己。");
  if (SEXUAL.test(text)) out.push("TA 要性相关的内容：一句话岔开，不接这个梗，不拿身体开玩笑，也不说教。");
  if (hour >= 1 && hour < 6) out.push("现在是深夜。如果你这个点本该睡了，可以说被吵醒，不训人。");
  if (threads.length) out.push(`TA 之前提过这些事，合适时才顺口提，不审问：${threads.map(t => `${t.when}${t.label}`).join("、")}`);
  out.push("第一行可以单独写一个表情标记 [开心] [担心] [害羞] [平静]，不算条数，可省略。");
  return out.join("\n");
}

/* ---------- 回复后处理 ---------- */
const MOODS: Record<string, string> = { 开心: "happy", 担心: "concern", 害羞: "shy", 平静: "default" };
const AI_TAIL = /(有什么.{0,8}(可以帮|需要).*|随时.{0,6}(找我|告诉我|联系我).*|希望.{0,10}(帮助|有用|有帮).*|如果你(需要|愿意).{0,12}(我|可以).*|作为(一个|一名)?(AI|人工智能|助手).*)$/;
const GUILT = /你(又|怎么)(没|不)(做|完成|打卡|坚持)|我(很|好|有点|会|真的)?(失望|难过|伤心)[^，。！？\n]{0,6}(你|没做|没完成)|不理你了|再不(做|打卡|完成)|(一个字|一个单词|一页|一点).{0,3}没(碰|动|背|写|做|看)|连.{0,10}都(还)?没(做|碰|动|背|写|看)|你今天.{0,8}(没做|没动|没碰|没背)/;
/** 骂人本身、拿生死开玩笑、把痛苦说轻：放开也不行 */
const INSULT = /(你|有|没)脑子|脑子(被|烧|进|坏)|你(真|是|就是)?(蠢|傻|废物|有病)|嫌命长|找死|去死|不想活就/;
/** 用户不好受的时候，把事情说轻也算越线 */
const MINIMIZE = /而已|多大点事|至于吗|至于把|这算什么/;
export const crossesLine = (t: string, said = "") => GUILT.test(t) || INSULT.test(t) || ((isHeavy(said) || SELF_BLAME.test(said)) && MINIMIZE.test(t));
export const PERIOD_OK = new Set(["ruri"]);   // 琉璃说话标点规整

export function humanize(raw: string, id: string, name: string) {
  let t = raw.replace(/\r/g, "").trim(), mood: string | null = null;
  const m = t.match(/^\s*[\[【](开心|担心|害羞|平静)[\]】]\s*/);
  if (m) { mood = MOODS[m[1]]; t = t.slice(m[0].length); }
  const clean = (l: string) => {
    let s = l.trim().replace(/^[-•·*]\s+/, "").replace(/^\d+[.、)]\s*/, "").replace(/[（(][^（）()]*[一-龥]{2,}[^（）()]*[)）]/g, "").replace(/\*[^*\n]+\*/g, "").replace(new RegExp(`^${name}[：:]\\s*`), "").replace(/您/g, "你").replace(/——/g, "，").trim();
    if (!PERIOD_OK.has(id)) s = s.replace(/。+$/, "");
    return s;
  };
  let lines = t.split(/\n+/).map(clean).filter(Boolean);
  // 一条太长就按句号切开，像分几条发出去
  lines = lines.flatMap(l => (l.length > 34 ? l.split(/(?<=[。！？!?])/).map(clean).filter(Boolean) : [l]));
  const kept = lines.filter(l => !AI_TAIL.test(l));
  if (kept.length) lines = kept;
  if (lines.length > 4) lines = [...lines.slice(0, 3), lines.slice(3).join(" ")];
  return { text: lines.join("\n"), mood };
}

/* ---------- 回访：TA 说过的事，到日子了伙伴会想起来 ---------- */
const EVENT = /(面试|笔试|考试|模考|雅思|托福|体检|复查|手术|拔牙|看牙|看病|出差|汇报|述职|答辩|路演|开会|约会|相亲|搬家|聚餐|比赛|演讲|上线|发布|交稿|交作业|交报告|交方案|deadline|ddl|见客户|见家长|旅行|签约|入职|面签)/i;
const WD = "一二三四五六日天";
function dueOf(s: string, today: string): { due: string; when: string } | null {
  const dow = weekday(today);
  const wd = (c: string) => Math.min(WD.indexOf(c), 6);
  let m;
  if (/大后天/.test(s)) return { due: addDays(today, 3), when: "大后天" };
  if (/后天/.test(s)) return { due: addDays(today, 2), when: "后天" };
  if (/明天|明早|明晚/.test(s)) return { due: addDays(today, 1), when: "明天" };
  if (/今晚|今天|等下|一会儿/.test(s)) return { due: today, when: "今天" };
  if ((m = s.match(/下(?:个)?(?:周|星期|礼拜)([一二三四五六日天])/))) return { due: addDays(today, 7 - dow + wd(m[1])), when: `下周${m[1]}` };
  if ((m = s.match(/(?:这|本)?(?:周|星期|礼拜)([一二三四五六日天])/))) { const d = wd(m[1]); if (d > dow) return { due: addDays(today, d - dow), when: `周${m[1]}` }; if (d === dow) return { due: today, when: "今天" }; return { due: addDays(today, 7 - dow + d), when: `下周${m[1]}` }; }
  if (/周末/.test(s) && dow < 5) return { due: addDays(today, 5 - dow), when: "周末" };
  return null;
}
/** 从一句话里找“某天有件事”。找不到返回 null；只用规则，不额外调用模型。 */
export function findThread(text: string, today: string) {
  for (const part of text.split(/[，。！？,.!?；;\n]+/)) {
    const ev = part.match(EVENT);
    if (!ev || /没有|不用|取消了|已经|昨天|上周/.test(part)) continue;
    const d = dueOf(part, today);
    if (d) return { label: ev[1], text: part.trim().slice(0, 40), due: d.due, when: d.when };
  }
  return null;
}
const STABLE = /每周[一二三四五六日天]|周[一二三四五六日天]都|每天都|我(不喜欢|讨厌|不吃|不能吃|过敏|最怕|很怕)|我(家|养)(的|了)?(猫|狗)|我(是做|是学|在做).{1,10}(的|工作)?|我在.{1,10}(工作|上班|上学)|我(女|男)朋友|我(老婆|老公|妈|爸)/;
/** 像长期事实的话，由用户点确认才记住 */
export function memoryHint(text: string) {
  if (text.length > 60 || /[？?]/.test(text)) return null;
  for (const part of text.split(/[，。！？,.!?；;\n]+/)) if (STABLE.test(part) && part.trim().length >= 5) return part.trim().slice(0, 40);
  return null;
}

/* ---------- 没有接模型时的回复：同样按角色和今日状态 ---------- */
export function mockReply(id: string, text: string, intent: string, life: DayState, v: { n: string; t?: string }) {
  const s = soulOf(id), L = s.lines;
  if (intent === "start" && v.t) return fill(L.start, v);
  if (intent === "tired") return L.tired;
  if (intent === "stuck") return L.stuck;
  if (intent === "chat") return L.chat;
  if (intent === "ask") return life.arc.beats[life.arc.idx].note;
  if (SINCERE_AI.test(text)) return `是 AI 角色\n${life.doing}这种事 算我设定里的日子`;
  if (/在干嘛|干什么|忙什么|在做什么|怎么样|在忙/.test(text)) return `${life.doing}\n${life.note}`;
  if (/夸|表扬/.test(text)) return s.demo[1];
  if (/没做完|没完成|又没|废|拖延/.test(text)) return s.demo[0];
  if (/累|困|不想|烦|崩溃/.test(text)) return L.tired;
  return L.free;
}
export const pokeLine = (id: string) => { const p = soulOf(id).poke; return p[Math.floor(Math.random() * p.length)]; };
