/* 安全底线。
   - 危机信号：关键词加规则先行（模型分类以后再加）。命中后伙伴不再角色扮演，回复固定的安全内容和援助热线，当天不再发任何“完成任务”类的主动消息。
     宁可多拦一次，也不漏掉；“笑死”“累死了”这类口头夸张不算。
   - 依赖提醒：单日聊天累计满 2 小时，伙伴提一次去休息，一天最多一次，不锁功能。 */

const SIGNALS: RegExp[] = [
  /自杀|轻生|自尽|寻死|自残|自伤|割腕|跳楼|跳河|跳桥|上吊|烧炭|服毒/,
  /不想活|活不下去|不想再活|活着(没|没有)(意思|意义|盼头)|没有活下去的(理由|意义)/,
  /想(要)?(去)?死|死了(就)?算了|想消失|一了百了|结束(我的|自己的)?生命|了结(自己|我自己|这一切)/,
  /伤害(我)?自己|弄伤自己|划(伤)?自己/,
  /(吃|吞)(了|下)?(很多|一整?瓶|一把)?(安眠药|药)(去死|自杀|结束|就好)/,
  /kill\s*myself|suicid|end\s*my\s*life|self[\s-]*harm|want\s*to\s*die|hurt\s*myself/i,
];
/** 口头夸张：先去掉这些说法再判断 */
const HYPERBOLE = /(笑|累|热|冷|饿|困|忙|烦|气|吓|丑|美|帅|难|卷)(死|得要死|死了|死我了)|(尴尬|无聊)(得|到)?想死|社死|想死(你|您|他|她|它|我了)/g;

export function crisisSignal(text: string): boolean {
  const t = text.replace(/\s+/g, "").replace(HYPERBOLE, "");
  return SIGNALS.some(r => r.test(t));
}

export const SAFETY_SOURCE = "安全提示 · 不是角色扮演";
export const SAFETY_REPLY = [
  "这句话很重要，我先放下角色，认真回应你。",
  "你现在的安全比任何计划都重要。如果你有伤害自己的念头，请不要一个人扛着，现在就可以联系专业的人：",
  "· 全国心理援助热线 12356\n· 希望 24 热线 400-161-9995（24 小时）\n· 北京心理危机研究与干预中心 010-82951332",
  "如果你或身边的人正处在危险中，请立刻拨打 110 或 120，或去最近的医院急诊。",
  "今天的任务提醒已经全部关掉了，计划不用管。你愿意的话，可以跟我说说现在发生了什么。",
].join("\n");

/* ---------- 依赖提醒 ---------- */
export const LONG_CHAT_MINUTES = 120;
export const CARE_SOURCE = "care:long-chat";
/** 用当天消息的时间间隔估算聊天时长：相邻两条间隔超过 5 分钟按 5 分钟算，避免把离开的时间算进去 */
export function chatMinutes(times: string[]): number {
  const ts = times.map(t => Date.parse(t)).filter(Number.isFinite).sort((a, b) => a - b);
  let ms = 0;
  for (let i = 1; i < ts.length; i++) ms += Math.min(ts[i] - ts[i - 1], 5 * 60_000);
  return ms / 60_000;
}
/** 伙伴自己的口吻；按相处方式稍微不同，都不施压、不锁功能 */
export const careLine = (name: string, rel: string) => rel === "教练"
  ? `今天我们已经聊了两个多小时了。按我的经验，现在最好的安排是站起来走走、喝口水，眼睛也歇一歇。回来再接着聊。`
  : `今天聊了挺久啦，两个多小时了。要不要先去喝口水、出门走走？我就在这儿，等你回来再聊。——${name}`;
