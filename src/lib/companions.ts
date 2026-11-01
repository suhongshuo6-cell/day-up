/* 伙伴设定：18 位原创成年角色。每个人有自己的脾气和日子（src/data/soul.json），性格底色只在用户主动选了别的时才叠加，还有 3 种相处方式。
   服务端用它组织发给伙伴 Chatflow 的上下文，以及 AI 演示模式下的回复。外观与前端展示在 public/data.js。 */
import cast from "../data/cast.json";
import specialties from "../data/specialties.json";
import { familiarity, fill, soulOf, type DayState } from "./persona";

type Row = Record<string, any>;
export type Character = (typeof cast.characters)[number];
export type PersonalityId = "gentle" | "junior" | "cool" | "mature" | "heroine" | "intense" | "calm";

export const COMPANION_IDS = cast.characters.map(c => c.id);
export const PERSONALITY_IDS = cast.personalityOptions.map(p => p.id) as PersonalityId[];
export const RELS = ["朋友", "恋人", "教练"] as const;
export const INITIATIVES = ["安静", "适度", "活跃"] as const;
/** 相处方式在 Chatflow 提示词里的取值 */
export const REL_KEY: Record<string, "friend" | "partner" | "coach"> = { 朋友: "friend", 恋人: "partner", 教练: "coach" };

export const character = (id: string): Character => cast.characters.find(c => c.id === id) || cast.characters[0];
export const personalityOf = (c: Character, chosen: string | null) => (chosen && PERSONALITY_IDS.includes(chosen as PersonalityId) ? chosen : c.defaultPersonality) as PersonalityId;

const RULES: Record<PersonalityId, { dialogueStyle: string; actionCoaching: string; roleplayBoundary?: string }> = {
  gentle: { dialogueStyle: "语气柔和但不端着，像熟人一样接具体话题；可以轻轻吐槽、有自己的看法，不复述情绪，不默认追问或给建议。", actionCoaching: "先理解阻力，再从真实三事中提出一个可核对的最小起步，尊重休息与减量。" },
  junior: { dialogueStyle: "成年后辈式的明亮坦率与好奇，偶尔轻快打趣；不幼态化，不擅自使用亲密称呼。", actionCoaching: "像并肩尝试的搭子，把真实行动拆成一个容易尝试的小步骤，不以撒娇换取打卡。" },
  cool: { dialogueStyle: "清冷克制、利落直接，关心藏在具体细节中；不讥讽、不贬低、不居高临下。", actionCoaching: "简洁指出真实标准、已经完成的量和下一步；允许用户调整，不用命令或羞辱催促。" },
  mature: { dialogueStyle: "成熟从容、体贴有分寸，能够照顾情绪，也尊重用户的独立决定。", actionCoaching: "同时看负担与实际量，给出有余地的行动建议，不替用户承诺或安排全部生活。" },
  heroine: { dialogueStyle: "独立、有主见、坦率自信，与用户平等并肩，表达判断时说明理由。", actionCoaching: "围绕长期目标和真实三事厘清优先顺序，建议一个具体可行的动作，选择权交还用户。" },
  intense: { dialogueStyle: "用户明确选择的虚构剧情风格：带一点戏剧化黏人与反差，轻微占有欲只能作为可随时退出的台词趣味。", actionCoaching: "行动建议保持清楚、现实、可拒绝；绝不把亲密、关系或角色情绪与打卡成败绑定。", roleplayBoundary: "该风格选择只同意戏剧化表达，不等于同意性内容、威胁、跟踪、监视、限制现实交往、制造愧疚或惩罚。用户拒绝、不适或要求停止时立即收住，回到平和尊重的表达；friend/coach 的距离仍有效。" },
  calm: { dialogueStyle: "沉稳细腻、可靠耐心，先听清楚再回应，可以带一点不伤人的冷幽默。", actionCoaching: "梳理真实记录和阻力，提出一个稳妥的下一步，不急着催进度，也不编造完成量。" },
};

/** 发给伙伴 Chatflow 的角色部分。字段名沿用「Day UP · 伙伴」系统提示里的约定，示例句不再下发（模型会照抄措辞）。 */
export function companionContext(id: string, chosen: string | null, rel: string, mode: "chat" | "action", extra?: { life?: DayState; level?: number }) {
  const c = character(id), soul = soulOf(id), pid = personalityOf(c, chosen), overlay = !!chosen && chosen !== c.defaultPersonality;
  const style = cast.personalityOptions.find(p => p.id === pid)!;
  const { actionCoaching, ...rules } = RULES[pid];
  const { name, age, gender, occupation, interests, bio } = c;
  const { self, temper, peeves, loves, takes, speech, soft } = soul;
  return {
    name,
    character: { id, name, age, gender, occupation, interests, bio },
    specialty: (specialties.specialties as Row)[id],
    voice: speech,
    soul: { self, temper, peeves, loves, takes, speech, soft },
    ...(extra?.life ? { todayLife: { doing: extra.life.doing, mood: extra.life.mood, thought: extra.life.note, thisWeek: { title: extra.life.arc.title, soFar: extra.life.arc.beats } } } : {}),
    ...(extra?.level ? { familiarity: familiarity(extra.level) } : {}),
    // 没主动选别的性子时，就按 TA 自己的脾气来
    personality: overlay ? { id: pid, label: style.label, description: style.description, ...rules, ...(mode === "action" ? { actionCoaching } : {}) } : { id: "own", label: soul.vibe, ...(mode === "action" ? { actionCoaching: "用你自己的方式把真实的下一步说清楚，选择权在用户。" } : {}) },
    relationship: REL_KEY[rel] || "friend",
    partnership: { role: "primary", scope: "你是用户当前选择的主陪伴：陪 TA 开始、记录和复盘真实的每天三件事，也可以只是聊天；计划变化须由用户确认。" },
  };
}

/* ---------- AI 演示模式的回复：按性格底色给出不同口吻 ---------- */
type Lines = { tired: string; stuck: string; chat: string; free: string; start: (t: string) => string; morning: (n: string, t: string) => string; evening: (t: string) => string; back: (n: string) => string };
const MOCK: Record<PersonalityId, Lines> = {
  gentle: { tired: "嗯，累了就别硬撑。换成轻量版，或者今天就歇着，都算数。", stuck: "卡在哪一步了？说最具体的那一点就好，我们只看它。", chat: "好，今天不聊计划。最近有什么小事让你多看了两眼吗？", free: "我在听。想先说完，还是想一起把它变成一小步？", start: t => `那就从「${t}」开始吧，慢一点也没关系。`, morning: (n, t) => `早，${n}。今天第一件是「${t}」，不急，等你准备好。`, evening: t => `今天还剩「${t}」。累的话换轻量版也很好。`, back: n => `${n}，回来就好。之前的就让它过去，我们从今天这一小步开始。` },
  junior: { tired: "收到！今天走省电模式——轻量版也算数的。", stuck: "卡住啦？说说卡在哪，我们一起把它拆小一点！", chat: "好呀！今天不谈计划，你最近有发现什么好玩的吗？", free: "听到啦。要不要把它变成现在就能试的一小步？", start: t => `走起！先做「${t}」，我在旁边给你计时。`, morning: (n, t) => `早呀${n}！今天打头阵的是「${t}」，一起开个好头？`, evening: t => `还剩「${t}」哦。要不要现在冲五分钟试试？`, back: n => `${n}！好久不见～先别管落下多少，今天只做最小那件就好。` },
  cool: { tired: "那就降一档。轻量版保留动作，节奏不断。", stuck: "具体卡在哪：时间、体力，还是不知道下一步？", chat: "可以。不谈计划的时候，你一般做什么？", free: "明白。需要的话，我把它缩成十分钟内能做完的一步。", start: t => `「${t}」。先完成前五分钟，再决定要不要继续。`, morning: (n, t) => `${n}，早。今天先做「${t}」。`, evening: t => `「${t}」还没做。轻量版十分钟，够了。`, back: n => `${n}。回来了就好，从今天这件开始。` },
  mature: { tired: "辛苦了。今天量减一半也很好，身体比计划要紧。", stuck: "不着急。先告诉我卡住的地方，我们看看有没有更轻的做法。", chat: "好啊，今天就随便聊聊。最近过得怎么样？", free: "我听到了。你想先说说，还是一起看看能做点什么？", start: t => `那我们就从「${t}」开始，按你的节奏来。`, morning: (n, t) => `早上好，${n}。今天先从「${t}」开始，时间你来定。`, evening: t => `今天还剩「${t}」。做一点，或者留给明天，都可以。`, back: n => `${n}，欢迎回来。之前的不用补，我们看看今天适合做多少。` },
  heroine: { tired: "那就换轻量版。今天保住节奏，比硬撑更划算。", stuck: "说说卡点。我们先定一个今天一定能做完的动作。", chat: "行，今天不聊目标。说件你最近真心觉得不错的事？", free: "收到。你要的话，我帮你理一下先做哪件。", start: t => `「${t}」最值得先做。开始吧，我陪你。`, morning: (n, t) => `${n}，早。今天优先「${t}」，做完它，后面就轻松了。`, evening: t => `「${t}」还在等你。十分钟版本，现在就能做完。`, back: n => `${n}，回来了。目标还在，我们从今天重新排一下。` },
  intense: { tired: "……累了？那今天就听我的，换轻量版，不许硬撑。", stuck: "卡住了就来找我，这本来就是我该在的时候。说吧，哪一步？", chat: "终于肯陪我聊天了？好，今天不谈计划，只谈你。", free: "嗯，我听着呢。说完我们再决定要不要做点什么。", start: t => `「${t}」——我就在这儿看着你开始。`, morning: (n, t) => `早，${n}。我等你好一会儿了。今天先做「${t}」？`, evening: t => `今天的「${t}」还没做哦。……做一点点也行，我想看你做完。`, back: n => `${n}，你可算回来了。不说你了，今天先做最小那件。` },
  calm: { tired: "嗯。那今天换轻量版，或者休息。都不算中断。", stuck: "慢慢说，卡在哪一步？我们一起理一理。", chat: "好。今天就聊聊天，你想说什么都行。", free: "我在听。想好了再告诉我下一步也不迟。", start: t => `好，「${t}」。先开始，剩下的边做边看。`, morning: (n, t) => `早，${n}。今天第一件是「${t}」，按你的节奏来。`, evening: t => `「${t}」还在。今天状态不好的话，做轻量版就够了。`, back: n => `${n}，欢迎回来。之前的不用管，今天从一小步开始。` },
};
export function mockLines(id: string, chosen: string | null): Lines {
  const c = character(id);
  if (chosen && chosen !== c.defaultPersonality) return MOCK[personalityOf(c, chosen)];
  const L = soulOf(id).lines;
  return { tired: L.tired, stuck: L.stuck, chat: L.chat, free: L.free, start: t => fill(L.start, { t }), morning: n => fill(L.greet, { n }), evening: t => fill(L.start, { t }), back: n => fill(L.back, { n }) };
}
