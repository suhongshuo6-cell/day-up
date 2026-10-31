/* 本地演示用的三套方案模板（AI_MODE=mock 时使用）。按愿望里的关键词套用，界面会标注“演示”。 */
import type { PlanT, StageT, TaskT } from "./ai";

const t = (title: string, why: string, kind: TaskT["kind"], target: number, unit: string, light: [string, number] | null = null): TaskT =>
  ({ title, why, kind, target: kind === "check" ? 1 : target, unit: kind === "check" ? "" : unit, light: light && kind !== "check" ? { title: light[0], target: light[1] } : null });

type MockStage = Omit<StageT, "expect">;
type MockPlan = Omit<PlanT, "stages" | "basis" | "caution"> & { stages: MockStage[] };
const MOCK_PLANS: Record<"run10k" | "ielts" | "portfolio", MockPlan> = {
  run10k: {
    title: "12 周跑完人生第一个 10 公里", short: "跑完 10 公里", type: "能力进阶 · 重复行为",
    outcome: "不停歇跑完 10 公里，配速不限", start: "能连续慢跑约 8 分钟",
    metric: { name: "最长连续跑", unit: "分钟", target: 65, start: 8 },
    stages: [
      { title: "养成跑走节奏", criterion: "两周内完成 8 次「跑 2 走 1」20 分钟", days: 14, tasks: [t("跑 2 走 1 共 20 分钟", "先让身体习惯规律出门", "duration", 20, "分钟", ["快走 15 分钟", 15]), t("核心力量 3 组", "稳定躯干，减少膝盖代偿", "count", 3, "组", ["平板支撑 1 组", 1]), t("23:30 前上床", "恢复决定下一次能不能跑", "check", 1, "")] },
      { title: "连续跑满 20 分钟", criterion: "不停歇慢跑 20 分钟，第二天无明显疼痛", days: 21, tasks: [t("跑走结合 25 分钟", "本阶段主训练：把连续跑的时间一点点拉长", "duration", 25, "分钟", ["快走 15 分钟", 15]), t("核心力量 3 组", "稳定躯干，减少膝盖代偿", "count", 3, "组", ["平板支撑 1 组", 1]), t("23:30 前上床", "恢复决定下一次能不能跑", "check", 1, "")] },
      { title: "连续跑完 5 公里", criterion: "完成一次 5 公里不停歇", days: 28, tasks: [t("间歇跑 30 分钟", "提高有氧耐力", "duration", 30, "分钟", ["慢跑 15 分钟", 15]), t("单腿力量 3 组", "跑量变大后保护膝盖", "count", 3, "组", ["单腿站立 1 组", 1]), t("23:30 前上床", "恢复决定下一次能不能跑", "check", 1, "")] },
      { title: "10 公里完赛", criterion: "完成一次 10 公里不停歇", days: 21, tasks: [t("长距离慢跑 45 分钟", "把距离推到目标附近", "duration", 45, "分钟", ["慢跑 20 分钟", 20]), t("拉伸 15 分钟", "降低受伤风险", "duration", 15, "分钟", ["拉伸 5 分钟", 5]), t("23:30 前上床", "恢复决定下一次能不能跑", "check", 1, "")] },
    ],
  },
  ielts: {
    title: "16 周雅思从 6.0 提到 7.0", short: "雅思 7.0", type: "学习提升",
    outcome: "正式考试总分 7.0，单项不低于 6.5", start: "上次模考 6.0，写作 5.5",
    metric: { name: "写作模考", unit: "分", target: 6.5, start: 5.5 },
    stages: [
      { title: "诊断与核心词汇", criterion: "完成 1 次全真诊断，掌握 600 学术词", days: 21, tasks: [t("背学术词 40 个", "词汇是四项的共同底座", "count", 40, "个", ["复习 15 个", 15]), t("精听 1 段", "找出听力的主要失分点", "duration", 20, "分钟", ["精听 5 分钟", 5]), t("整理 1 条错题", "把诊断结果变成可改的点", "check", 1, "")] },
      { title: "写作 Task 2 结构", criterion: "3 篇 Task 2 获批改 ≥ 6.0", days: 28, tasks: [t("写 1 段 Task 2 主体段", "本阶段核心：练论证结构，而不是堆词", "check", 1, ""), t("精读剑桥阅读 1 篇", "积累可迁移到写作的句型", "duration", 30, "分钟", ["精读 1 个段落", 10]), t("复习学术词 40 个", "保持阶段 1 的词汇不回落", "count", 40, "个", ["复习 15 个", 15])] },
      { title: "听说专项", criterion: "听力模考 ≥ 7.0，口语录音 3 套", days: 28, tasks: [t("精听 1 段 Section 3", "听力冲 7 分的关键段落", "duration", 25, "分钟", ["精听 10 分钟", 10]), t("口语 Part 2 录音 2 题", "让表达可以被回听和修改", "count", 2, "题", ["录 1 题", 1]), t("复习 40 个词", "保持词汇量", "count", 40, "个", ["复习 15 个", 15])] },
      { title: "全真冲刺", criterion: "两次全真模考总分 ≥ 7.0", days: 35, tasks: [t("限时套题 1 项", "适应考试节奏", "duration", 60, "分钟", ["限时 1 篇阅读", 20]), t("复盘错题", "把失分转成下一次的检查点", "duration", 20, "分钟", ["复盘 3 题", 5]), t("早睡", "考前状态比多做一题重要", "check", 1, "")] },
    ],
  },
  portfolio: {
    title: "8 周上线个人作品集网站", short: "作品集上线", type: "作品项目",
    outcome: "网站上线，含 3 个完整案例，并收到 5 位业内人的反馈", start: "有 5 个项目素材，没有成型案例",
    metric: { name: "完成案例", unit: "个", target: 3, start: 0 },
    stages: [
      { title: "定位与选案例", criterion: "一句话定位 + 选定 3 个案例与提纲", days: 10, tasks: [t("写定位草稿 1 版", "定位决定选哪些案例", "check", 1, ""), t("整理素材 30 分钟", "先看清手里有什么", "duration", 30, "分钟", ["整理 10 分钟", 10]), t("列 1 个案例提纲", "提纲比全文更容易开始", "check", 1, "")] },
      { title: "写完 3 个案例", criterion: "3 个案例全文完成，每个含问题、过程、结果", days: 21, tasks: [t("写案例 45 分钟", "本阶段唯一的主线", "duration", 45, "分钟", ["只列要点 15 分钟", 15]), t("整理过程图 6 张", "案例需要可视化证据", "count", 6, "张", ["先挑 2 张", 2]), t("发 1 段给朋友看", "提早拿到真实反馈，减少返工", "check", 1, "")] },
      { title: "视觉与搭建", criterion: "网站可本地访问，移动端可读", days: 14, tasks: [t("搭页面 45 分钟", "把内容放进真实页面", "duration", 45, "分钟", ["改 1 个区块", 15]), t("导出案例图 4 张", "图片决定第一印象", "count", 4, "张", ["导出 1 张", 1]), t("手机上检查 1 页", "多数人用手机打开", "check", 1, "")] },
      { title: "上线与反馈", criterion: "正式上线并收到 5 份反馈", days: 11, tasks: [t("发给 1 位业内人", "反馈是这个阶段的验收", "check", 1, ""), t("按反馈修改 30 分钟", "把意见变成改动", "duration", 30, "分钟", ["改 1 处", 10]), t("记录 1 条反馈", "留下可以回看的证据", "check", 1, "")] },
    ],
  },
};

/** 选每天 5 件时补上的两件，以及各阶段结束时的预计值和推算依据。 */
const EXTRA: Record<keyof typeof MOCK_PLANS, { expect: number[]; basis: string; tasks: TaskT[] }> = {
  run10k: {
    expect: [20, 30, 45, 65], basis: "起点低时每周把连续跑时长提高约 15%，配合力量与睡眠恢复，约 12 周能连续跑 60 分钟以上，足够完成 10 公里。",
    tasks: [
      { ...t("深蹲 3 组×12 次", "腿部力量够了，跑量才加得上去", "count", 3, "组", ["深蹲 1 组", 1]), days: [0, 2, 4], off: { title: "拉伸 10 分钟", why: "力量隔天练，今天让肌肉恢复", kind: "duration", target: 10, unit: "分钟" } },
      t("喝够 1.5 升水", "补水影响恢复和下一次的状态", "check", 1, ""),
    ],
  },
  ielts: {
    expect: [5.5, 6.0, 6.0, 6.5], basis: "写作是失分最多的一项：每天 1 段主体段 × 约 110 天 ≈ 110 段练习，配合批改与范文精读，写作模考预计能从 5.5 提到 6.5。",
    tasks: [t("跟读 1 段 5 分钟", "口语输出每天都要有一点", "duration", 5, "分钟", ["跟读 2 分钟", 2]), t("抄写 1 个高分句型", "把读到的句型变成自己能写的", "check", 1, "")],
  },
  portfolio: {
    expect: [0, 3, 3, 3], basis: "第二阶段每天写 45 分钟 × 21 天 ≈ 16 小时，足够完成 3 个案例；其余阶段把它们做成网站并拿到反馈。",
    tasks: [t("收集 1 个参考案例", "看看别人怎么讲清楚一个项目", "check", 1, ""), t("备份当天的改动", "避免返工和丢失", "check", 1, "")],
  },
};
export function pickMock(wish: string): keyof typeof MOCK_PLANS {
  return /跑|马拉松|健身|运动|减脂|体能/.test(wish) ? "run10k" : /雅思|英语|托福|考试|学/.test(wish) ? "ielts" : "portfolio";
}
export function mockPlan(wish: string, count: number): PlanT {
  const key = pickMock(wish), base = structuredClone(MOCK_PLANS[key]), ex = EXTRA[key];
  return {
    ...base, basis: ex.basis, caution: "",
    stages: base.stages.map((st, i) => ({ ...st, expect: ex.expect[i] ?? null, tasks: count === 5 ? [...st.tasks, ...structuredClone(ex.tasks)] : st.tasks })),
  };
}
