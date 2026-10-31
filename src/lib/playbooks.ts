/* 目标拆分的领域知识：按愿望识别目标类型，给出该领域公认的训练/学习原则，并把用户给的数字先算清楚。
   这些内容随规划指令一起发给模型，让方案“照着做就能到”，同时用于结构合格之后的质量检查。
   只用公开、保守的通用原则（体重每周 0.5–1 kg、跑量每周增幅 ≤10%、间隔重复等），不做医疗诊断。 */

export type Domain = "weight" | "muscle" | "running" | "exam" | "reading" | "skill" | "habit" | "project";
export type Brief = { domain: Domain; label: string; guide: string; math: string[]; unsafe: string | null; pace: { perWeek: number; unit: string } | null };

const CN = "零一二三四五六七八九";
/** “二十”“两百”“15”“1.5” → 数字。 */
export function cnNum(v: string): number {
  if (/^\d+(\.\d+)?$/.test(v)) return Number(v);
  const d = (c: string) => CN.indexOf(c === "两" ? "二" : c);
  let total = 0, cur = 0;
  for (const ch of v) {
    if (ch === "百") { total += (cur || 1) * 100; cur = 0; }
    else if (ch === "十") { total += (cur || 1) * 10; cur = 0; }
    else if (d(ch) >= 0) cur = d(ch);
  }
  return total + cur;
}
const NUM = String.raw`(\d+(?:\.\d+)?|[零一二两三四五六七八九十百]+)`;
const pick = (text: string, re: RegExp) => { const m = text.match(re); return m ? cnNum(m[1]) : null; };
const r1 = (x: number) => Math.round(x * 10) / 10;

const DETECT: [Domain, RegExp][] = [
  ["weight", /减肥|减脂|减重|瘦|掉秤|体重|体脂|减\s*\S{0,4}(斤|公斤|kg)/i],
  ["muscle", /增肌|力量|卧推|深蹲|硬拉|引体|俯卧撑|健身|练出|腹肌|体态/],
  ["running", /跑|马拉松|半马|全马|公里|骑行|游泳|铁三|耐力/],
  ["reading", /读书|阅读|读完|本书|书单|看书/],
  ["exam", /雅思|托福|四级|六级|考研|考公|考证|考试|GRE|GMAT|N1|N2|N3|JLPT|单词|词汇|背词|日语|英语|韩语|法语|德语|口语|听力/i],
  ["habit", /早起|早睡|作息|冥想|戒烟|戒酒|戒糖|戒手机|喝水|习惯|日记|自律/],
  ["skill", /编程|代码|Python|Java|前端|算法|画|吉他|钢琴|乐器|唱|摄影|剪辑|设计|写作|演讲|厨艺|做饭/i],
];
export function detect(text: string): Domain {
  for (const [d, re] of DETECT) if (re.test(text)) return d;
  return "project";
}

/* ---------- 各领域原则（写给模型看，尽量具体、可执行） ---------- */
const GUIDES: Record<Domain, [string, string]> = {
  weight: ["减脂", `
- 速度：每周减 0.5–1 kg（约体重的 0.5–1%）最可持续；前两周因水分会快一些，之后放缓属正常。超过每周 1 kg 视为过激，要在 caution 里说明并把 metric.target 调整到安全范围。
- 机制：1 kg 脂肪约 7700 千卡。每日热量缺口的大头来自饮食（约 300–600 千卡），运动补充（约 200–400 千卡）；不要靠节食或只靠运动。
- 每日任务优先级：① 饮食执行（记录饮食 / 按份量吃 / 每餐先吃蛋白质和蔬菜，check 或 count）；② 日常活动（快走或步数，duration 或 count，逐阶段增加）；③ 力量训练保住肌肉（每周 2–3 次，用 days 安排隔天做，其余天 off 换成拉伸或散步）；④ 睡眠 7 小时以上或固定时间称重（晨起空腹，看周平均）。
- 蛋白质每天约每公斤体重 1.2–1.6 g；每天喝水 1.5–2 L；不推荐单一食物、断碳、代餐当主食。
- 阶段：适应期（建立记录与步行）→ 稳定减脂期（缺口稳定、加入力量）→ 平台期应对（调整运动量和饮食结构）→ 巩固期（练习维持体重）。每个阶段 expect 写该阶段结束时预计体重。
- 有基础疾病、孕期、BMI 偏低或进食障碍史的人，提示先咨询医生；不承诺具体效果。`],
  muscle: ["增肌与力量", `
- 每周力量训练 3–4 次，同一肌群间隔 48 小时；用 days 指定训练日，其余天 off 安排拉伸、散步或核心。
- 渐进超负荷：每 1–2 周把重量提高 2.5–5% 或多做 1–2 次；新手先练动作模式（深蹲、硬拉/髋铰链、推、拉）。
- 每次训练写清组数和次数（如“深蹲 4 组×8 次”），count 的单位用“组”。
- 蛋白质每公斤体重约 1.6–2.2 g，睡眠 7–9 小时，这两件可以作为每日任务。
- 阶段：动作学习 → 线性加重 → 分化或周期化 → 测试最大重量/成果。criterion 写可测的力量或围度数据。
- 有疼痛就降强度；不追求一次性练到力竭。`],
  running: ["耐力训练", `
- 每周总跑量增幅不超过 10%，每 3–4 周安排一周减量（约降 20–30%）。
- 约 80% 的训练是能边跑边说话的轻松跑，20% 是节奏跑或间歇；初学者用跑走结合。
- 跑步不要天天跑：用 days 安排每周 3–4 个跑步日，其余天 off 换成快走、骑车或力量/拉伸。长距离跑是检验，写进 criterion，不写成每日任务。
- 每周 2 次下肢和核心力量，降低受伤风险；睡眠作为恢复任务。
- 阶段：建立跑走节奏 → 连续跑时长 → 加距离 → 赛前减量。expect 写该阶段结束时的指标值（如最长连续跑分钟或距离）。
- 出现疼痛立即停跑休息，不硬撑。`],
  exam: ["考试与语言", `
- 先诊断后训练：第一个阶段做一次全真诊断，找到最大的失分项，后面按失分权重分配时间。
- 词汇用间隔重复：每天新词量 = 目标词汇 ÷ 可用天数，复习量约为新词的 2–3 倍；不在最后几周堆新词。
- 输入与输出都要有：听读是输入，写说/做题是输出；每天至少一件是输出或做题。
- 错题复盘是每日任务，不是可有可无；最后 3–4 周进入全真模考节奏（模考写进 criterion，不写成每日任务）。
- 阶段：诊断与基础 → 分项突破 → 综合与模考 → 考前调整。criterion 写可核对的分数或正确率。`],
  reading: ["阅读", `
- 先算总量：本数 × 每本页数（不知道就按 280 页）÷ 天数 = 每天页数；中文非虚构约 1–1.5 分钟一页，据此核对每天分钟数是否放得下。
- 主任务用 count、单位“页”，比“读 30 分钟”更能保证读完；light 是“读 5 页”这类最小版本。
- 读完要留下东西：每天一句摘录或一句话复述，读完一本写 3 条收获（写进 criterion）。
- 固定时段和场景（如睡前、通勤），用习惯叠加降低启动难度。
- 阶段：建立每日阅读 → 稳定页数 → 加入输出（笔记/分享）→ 收尾冲刺。expect 写阶段结束时累计读完的本数。`],
  skill: ["技能学习", `
- 刻意练习：每天的主任务是“做”（写代码、画、弹、拍），输入（看课、读教程）不超过总时间的三分之一。
- 每个阶段有一个可交付的小作品（一个能跑的程序、一张完整的画、一首曲子），写进 criterion。
- 把大技能拆成子技能，逐阶段只攻一两项；旧技能用短时间复习保持。
- 有反馈的练习才有效：录下来回听、对照参考、请人看，安排成每日或隔天任务。
- 阶段：基础动作 → 小项目 → 综合作品 → 打磨展示。`],
  habit: ["习惯养成", `
- 从小到不会失败的版本开始（如“冥想 2 分钟”），每 1–2 周逐步加量，一个阶段只加一档。
- 习惯叠加：绑定在已有的固定动作之后（如“刷完牙后……”），任务标题里写出触发点。
- 早起类：每 3–7 天提前 15 分钟，同时把入睡时间一起前移，保证 7 小时以上睡眠。
- 戒除类：替代行为 + 环境设计（把手机放远、不买零食），记录触发情境。
- 阶段：启动 → 稳定 → 加量 → 自动化（不再需要提醒）。criterion 写连续或累计天数。`],
  project: ["项目与作品", `
- 倒推里程碑：从截止日往回排，每个阶段结束时有一个看得见的交付物，写进 criterion。
- 每天的主任务直接产出（写、做、改），而不是“想”“查资料”；研究类任务限时。
- 尽早拿到外部反馈（给人看、发布测试版），不要等到最后。
- 留出 15–20% 的缓冲给返工和意外。`],
};

export function brief(input: { wish: string; start: string; time: number; weeks: number; limit: string }): Brief {
  const text = `${input.wish} ${input.start}`, days = input.weeks * 7, domain = detect(input.wish + " " + input.start);
  const math: string[] = [];
  let unsafe: string | null = null, pace: Brief["pace"] = null;

  if (domain === "weight") {
    const amtJin = pick(input.wish, new RegExp(`(?:减|瘦|掉|降)(?:肥|重|脂|掉|下|了)?\\s*${NUM}\\s*斤`));
    const amtKg = pick(input.wish, new RegExp(`(?:减|瘦|掉|降)(?:肥|重|脂|掉|下|了)?\\s*${NUM}\\s*(?:公斤|kg|千克)`, "i"));
    const kg = amtKg ?? (amtJin != null ? amtJin / 2 : null);
    const wJin = pick(input.start, new RegExp(`${NUM}\\s*斤`)), wKg = pick(input.start, new RegExp(`${NUM}\\s*(?:公斤|kg|千克)`, "i"));
    const weight = wKg ?? (wJin != null ? wJin / 2 : null);
    const h = pick(input.start, /身高\s*(1\.\d{1,2}|1\d{2})/) ?? pick(input.start, /(1\.\d{1,2}|1\d{2})\s*(?:米|m\b|cm|厘米)/i), hm = h ? (h > 3 ? h / 100 : h) : null;
    if (weight) math.push(`当前体重约 ${r1(weight)} kg${hm ? `，身高约 ${hm} m，BMI 约 ${r1(weight / hm / hm)}` : ""}。`);
    if (kg) {
      const perWeek = kg / input.weeks, deficit = Math.round(kg * 7700 / days);
      pace = { perWeek: r1(perWeek), unit: "kg" };
      math.push(`目标减 ${r1(kg)} kg，${input.weeks} 周，平均每周 ${r1(perWeek)} kg，需要每天平均热量缺口约 ${deficit} 千卡。`);
      const limitKg = Math.min(1, weight ? weight * 0.01 : 1);
      if (perWeek > limitKg + 0.05) {
        const safe = r1(limitKg * input.weeks * 0.85);
        unsafe = `按每周 ${r1(perWeek)} kg 的速度过快，安全上限约每周 ${r1(limitKg)} kg；${input.weeks} 周更现实的目标是减 ${safe} kg 左右（约 ${Math.round(safe * 2)} 斤）。`;
      } else math.push(`这个速度在每周 0.5–1 kg 的安全范围内，照计划坚持是可以达到的。建议饮食缺口约 ${Math.min(600, Math.round(deficit * 0.65))} 千卡，其余靠活动。`);
      if (weight) math.push(`metric 建议：name “体重”，unit “kg”，start ${r1(weight)}，target ${r1(weight - (unsafe ? limitKg * input.weeks * 0.85 : kg))}。`);
      else math.push(`用户没给当前体重，metric.start 用 null，metric 可以用“已减重量”kg，start 0，target ${r1(unsafe ? limitKg * input.weeks * 0.85 : kg)}。`);
    }
  }
  if (domain === "reading") {
    const books = pick(input.wish, new RegExp(`${NUM}\\s*本`));
    if (books) {
      const pages = books * 280, perDay = Math.ceil(pages / days), mins = Math.ceil(perDay * 1.2);
      pace = { perWeek: r1(books / input.weeks), unit: "本" };
      math.push(`${books} 本书按每本约 280 页估算共 ${pages} 页，${days} 天每天约 ${perDay} 页，约需 ${mins} 分钟。`);
      if (mins > input.time) unsafe = `每天约需 ${mins} 分钟，超过你能投入的 ${input.time} 分钟；${input.weeks} 周更现实的是读 ${Math.max(1, Math.floor(input.time / 1.2 * days / 280))} 本左右，或挑篇幅较短的书。`;
    }
  }
  if (domain === "exam") {
    const words = pick(input.wish, new RegExp(`${NUM}\\s*(?:个)?(?:单词|词汇|词)`));
    if (words) {
      const study = Math.max(7, days - 14), perDay = Math.ceil(words / study);
      math.push(`目标 ${words} 个词，留最后两周只复习，前 ${study} 天每天新词约 ${perDay} 个，复习约 ${perDay * 2}–${perDay * 3} 个。`);
      if (perDay > 120) unsafe = `每天要背 ${perDay} 个新词，强度过大，记忆保持率会很低；建议把目标放到 ${Math.round(80 * study / 100) * 100} 个左右，或延长时间。`;
    }
    const scores = input.wish.match(/(\d+(?:\.\d)?)\s*(?:分)?\s*(?:到|提到|→|->|至|提升到)\s*(\d+(?:\.\d)?)/);
    if (scores) math.push(`分数从 ${scores[1]} 到 ${scores[2]}：metric.start 用 ${scores[1]}，target 用 ${scores[2]}，各阶段 expect 依次接近目标。`);
  }
  if (domain === "running") {
    const goalKm = /全马|全程马拉松/.test(input.wish) ? 42.2 : /半马|半程/.test(input.wish) ? 21.1 : pick(input.wish, new RegExp(`${NUM}\\s*(?:公里|km|千米|K\\b)`, "i"));
    const nowKm = pick(input.start, new RegExp(`${NUM}\\s*(?:公里|km|千米)`, "i")), nowMin = pick(input.start, new RegExp(`${NUM}\\s*分钟`));
    if (goalKm) {
      const fromKm = nowKm ?? (nowMin != null ? nowMin / 7 : 1);
      // 起点低时相对增幅可以大一些（跑走结合），有基础后按每周约 10% 加量
      const weeksNeed = Math.ceil(Math.log(goalKm / Math.max(0.5, fromKm)) / Math.log(fromKm < 5 ? 1.2 : 1.1));
      math.push(`目标单次 ${goalKm} 公里，当前单次约 ${r1(fromKm)} 公里（${nowKm != null ? "用户给出" : nowMin != null ? "按每公里 7 分钟从时长估算" : "未给出，按 1 公里估算"}）。按安全加量速度约需 ${weeksNeed} 周（不含减量周）。`);
      if (weeksNeed > input.weeks * 1.3) unsafe = `从现在的水平到 ${goalKm} 公里，按安全的加量速度约需 ${weeksNeed} 周，比计划的 ${input.weeks} 周长；建议延长周期，或先以更短的距离为目标。`;
    }
  }
  math.push(`每天可用 ${input.time} 分钟，共 ${input.weeks} 周（${days} 天）。`);
  const [label, guide] = GUIDES[domain];
  return { domain, label, guide: guide.trim(), math, unsafe, pace };
}
