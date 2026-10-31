/* Day UP V3 · 入口页面：介绍页（落地页）与首次建目标流程 */
'use strict';

/* ---------- 介绍页 ---------- */
function landing() {
  const n = UI.demo.filter(Boolean).length;
  const demoTasks = [['跑走结合 25 分钟', '计时 · 25 分钟'], ['核心力量 3 组', '计数 · 3 组'], ['23:30 前上床', '完成即可']];
  const how = [
    ['01', '长期结果', '先说清楚“做到什么程度算达成”。有起点、有期限、可以核对。',
      `<div class="hv-out"><small>结果标准</small><b>不停歇跑完 10 公里</b><div class="hv-line"><span>起点 · 连续跑 8 分钟</span><span>12 周</span></div><div class="bar"><i style="width:32%"></i></div></div>`],
    ['02', '阶段与验收', '把一条长路切成 3–5 段。每段有验收标准，由你提交成果来确认。',
      `<ol class="hv-road">${['养成跑走节奏', '连续跑满 20 分钟', '连续跑完 5 公里', '10 公里完赛'].map((x, i) => `<li class="${i === 0 ? 'done' : i === 1 ? 'cur' : ''}"><i>${i === 0 ? I.check : i + 1}</i>${x}</li>`).join('')}</ol>`],
    ['03', '每天三件事', '默认每天三件，也可以选五件。每件都写明为什么做，完成越多，天越亮。',
      `<div class="hv-three">${[['跑走结合 25 分钟', 1], ['核心力量 3 组', 1], ['23:30 前上床', 0]].map(x => `<div class="${x[1] ? 'on' : ''}"><i>${I.check}</i>${x[0]}</div>`).join('')}</div>`],
  ];
  const pr = [
    [I.trend, '行动和结果分开记', '完成了几件事，不会被换算成结果。结果由你如实记录，单独成线。'],
    [I.feather, '状态不好，也不会断', '轻量版、只做一件、休息日，都不记欠账，也没有连续天数清零。'],
    [I.flag, '阶段由你验收', '每个阶段都有可核对的标准。到期或打卡满次数，都不会自动通过。'],
    [I.spark, '每周只给一个发现', '回顾先摆事实，再给一个可以确认的调整，不堆砌建议。'],
  ];
  return `<div class="landing" data-key="landing">
    <header class="l-nav">
      <button class="l-brand" data-a="top">${logo(30)}<b>Day UP</b></button>
      <nav class="l-links" aria-label="介绍页导航"><a href="#story">体验</a><a href="#how">方法</a><a href="#principles">原则</a><a href="#buddies">伙伴</a></nav>
      <div class="l-act">
        <button class="icon-btn" data-a="theme" aria-label="切换深浅色">${isDark() ? I.sun : I.moon}</button>
        ${ME ? `<button class="btn primary sm" data-a="enter">进入我的今天</button>`
          : `<button class="btn ghost sm hide-s" data-a="auth">登录</button><button class="btn primary sm" data-a="obStart">开始制定目标</button>`}
      </div>
    </header>

    <section class="stage-hero" data-key="stage-hero">
      <div class="sh-bg" aria-hidden="true"><i class="sh-spot"></i><i class="sh-grain"></i></div>
      <div class="sh-copy">
        <span class="kicker"><i></i>${ME ? `欢迎回来，${esc(USER)}` : 'Day UP · 早期版本'}</span>
        <h1><span class="metal" data-text="DAY UP">DAY UP</span><span class="sh-sub">把长期目标，<br class="br-s">过成<span class="grad">每天三件事</span>。</span></h1>
        <p class="lead">先定一个可核对的结果，拆成有验收标准的阶段，再落到今天能完成的三件小事。伙伴在一旁，陪你开始、记录和复盘。</p>
        <div class="cta">
          ${ME ? `<button class="btn primary lg magnet" data-a="enter"><span>进入我的今天</span>${I.arrow}</button>` : `<button class="btn primary lg magnet" data-a="obStart"><span>开始制定目标</span>${I.arrow}</button>`}
          <button class="btn ghost lg" data-a="demo">先看示例 · 第 27 天</button>
        </div>
        <div class="hero-meta"><span>${I.pulse}跑完 10 公里</span><span>${I.book}雅思 7.0</span><span>${I.folder}作品集上线</span></div>
      </div>
      <div class="sh-device">
        <div class="sh-rise" aria-hidden="true"><i class="sh-sun"></i></div><i class="sh-line" aria-hidden="true"></i>
        ${phone(`${sky(n / 3)}
          <div class="hd-in">
            <div class="ph-status"><b>9:41</b><span>第 27 天</span></div>
            <div class="hd-top"><span class="glass">${I.flag}跑完 10 公里 · 阶段 2</span></div>
            <div class="hd-count"><b data-count="${n}">${n}</b><span>/ 3 · 今天</span></div>
            <div class="hd-list">${demoTasks.map((t, i) => `<button class="hd-t ${UI.demo[i] ? 'on' : ''}" data-a="demoTick" data-v="${i}" aria-pressed="${UI.demo[i]}">
              <span class="cbx">${I.check}</span><span class="tx"><b>${t[0]}</b><small>${t[1]}</small></span></button>`).join('')}</div>
          </div><i class="ph-black" aria-hidden="true"></i>`, 'hero-phone')}
        <div class="pedestal" aria-hidden="true"><i class="pd-top"></i><i class="pd-front"></i></div>
        <div class="float f1"><span class="eyebrow">当前阶段 · 2/4</span><b>连续跑满 20 分钟</b><div class="bar thin"><i style="width:62%"></i></div></div>
        <div class="float f2"><span class="av-wrap">${av(D.companions[0], 30)}</span><p>${n === 3 ? '三件都完成了，今天的你很靠谱。' : '核心力量昨晚就做完了，漂亮。'}</p></div>
        <p class="hd-cap">${I.spark}点一下任务，看看天会不会亮</p>
      </div>
    </section>

    <section class="story" id="story" aria-label="一天怎么过">
      <div class="st-steps">${STORY.map((x, i) => `<article class="st-step ${UI.scene === i ? 'on' : ''}" data-st="${i}">
        <span class="eyebrow"><b class="st-n">0${i + 1}</b>${x[0]}</span><h2>${x[1]}</h2><p>${x[2]}</p>
        <div class="st-mini" aria-hidden="true">${phone(`<div class="ss-wrap">${storyScreen(i)}</div>`, 'sm')}</div></article>`).join('')}</div>
      <div class="st-stick" aria-hidden="true"><div class="st-device">
        ${phone(`<div class="ss-wrap" data-scene="${UI.scene}">${STORY.map((x, i) => storyScreen(i)).join('')}</div>`, 'md')}
        <div class="pedestal sm"><i class="pd-top"></i><i class="pd-front"></i></div>
        <ol class="st-dots">${STORY.map((x, i) => `<li class="${UI.scene === i ? 'on' : ''}" data-scene-dot="${i}">${x[0]}</li>`).join('')}</ol>
      </div></div>
    </section>

    <section class="l-sec" id="how">
      <div class="l-h rv"><span class="eyebrow">方法</span><h2>从一个愿望，到今天的行动</h2><p>远处的结果决定方向，近处的三件事决定今天做什么。</p></div>
      <div class="beam ${UI.beams.how ? 'go' : ''}" data-beam="how" aria-hidden="true">
        <svg class="bm-l" viewBox="0 0 1200 150" preserveAspectRatio="none"><path data-trunk class="bm-p t" pathLength="1" d="M600 14 V58"/><path data-branch class="bm-p b1" pathLength="1" d="M600 58 C600 104 200 80 200 134"/><path data-branch class="bm-p b2" pathLength="1" d="M600 58 V134"/><path data-branch class="bm-p b3" pathLength="1" d="M600 58 C600 104 1000 80 1000 134"/></svg>
        <svg class="bm-s" viewBox="0 0 360 150" preserveAspectRatio="none"><path data-trunk class="bm-p t" pathLength="1" d="M180 14 V58"/><path data-branch class="bm-p b1" pathLength="1" d="M180 58 C180 100 60 84 60 134"/><path data-branch class="bm-p b2" pathLength="1" d="M180 58 V134"/><path data-branch class="bm-p b3" pathLength="1" d="M180 58 C180 100 300 84 300 134"/></svg>
        <i class="bm-sun"></i>
        ${['长期结果', '阶段与验收', '每天三件事'].map((x, i) => `<span class="bm-tag g${i + 1}"><i>${i + 1}</i>${x}</span>`).join('')}
      </div>
      <div class="how-grid">${how.map((h, i) => `<article class="how card rv" style="--d:${i}"><div class="how-v">${h[3]}</div><span class="how-n">${h[0]}</span><h3>${h[1]}</h3><p>${h[2]}</p></article>`).join('')}</div>
    </section>

    <section class="l-sec" id="principles">
      <div class="l-h rv"><span class="eyebrow">原则</span><h2>让坚持，可以持续</h2></div>
      <div class="pr-grid">${pr.map((x, i) => `<div class="pr rv" style="--d:${i}"><span class="pr-ic">${x[0]}</span><h3>${x[1]}</h3><p>${x[2]}</p></div>`).join('')}</div>
    </section>

    <section class="l-sec" id="buddies">
      <div class="l-h rv"><span class="eyebrow">陪伴</span><h2>伙伴在旁边，不在中间</h2><p>目标定好以后，再选一位伙伴。伙伴读你的记录来回应：陪你开始，你累的时候帮你降低强度，每周写一段周记。</p></div>
      <div class="bd-grid">${D.companions.map((c, i) => `<article class="bd tilt rv" style="--d:${i};--acc:${c.accent};--tint:${c.tint}">
        <div class="bd-art">${av(c, 104)}</div><h3>${c.name}<small>${c.gender} · ${c.age}</small></h3><p class="bd-tag">${esc(c.tag)}</p>
        <p class="bd-say">“${esc(c.voice.tired)}”</p></article>`).join('')}</div>
      <p class="bd-note rv">伙伴形象为原创占位插画，正式立绘另行制作。</p>
    </section>

    <section class="l-final rv">
      ${sky(1)}
      <div class="lf-in"><h2>今天，就从第一件开始。</h2><p>三分钟定下目标，明天早上就知道该做什么。</p>
        <button class="btn light lg" data-a="obStart">开始制定目标${I.arrow}</button></div>
    </section>
    <footer class="l-foot"><span>${logo(20)}Day UP · V3</span><span>登录后数据保存在你的账号里；“看示例”是本机演示数据。</span></footer>
  </div>`;
}

/* ---------- 样机：手机外壳 + 屏幕（刘海处也有一个小小的晨光岛） ---------- */
const phone = (inner, cls = '') => `<div class="phone ${cls}"><div class="ph-screen"><i class="ph-notch"></i>${inner}</div></div>`;
const STORY = [
  ['建目标', '说一个愿望，拆成几段能验收的路', '先定一个可核对的结果，再按你真实能给出的时间，拆成 3–5 个有验收标准的阶段。确认前，一句话就能改。'],
  ['三件事', '每天只做三件，天会一点点亮', '每件都写明为什么做。完成越多，天越亮；状态不好就换轻量版，休息也不记欠账。'],
  ['伙伴', '伙伴在旁边，不在中间', 'TA 读你的记录来回应：陪你开始，累的时候帮你把今天变小。不说教，也不拿关系催你。'],
  ['周回顾', '每周只给一个发现', '先摆事实，再给一个可以确认的调整，伙伴写一段周记。调整只影响下周起的安排。'],
];
function storyScreen(i) {
  if (i === 0) return `<div class="ss ss0"><div class="ss-pad">
      <small class="ss-k">第 1 步 · 目标</small><b class="ss-q">未来几个月，<br>你想达成什么？</b>
      <div class="ss-wish">12 周跑完第一个 10 公里<i class="ss-caret"></i></div>
      <small class="ss-k ss-gap">${I.spark}拆成 4 个阶段</small>
      <ol class="ss-road">${['养成跑走节奏', '连续跑满 20 分钟', '连续跑完 5 公里', '10 公里完赛'].map((x, k) => `<li style="--k:${k}"><i>${k + 1}</i><span>${x}</span></li>`).join('')}</ol></div></div>`;
  if (i === 1) return `<div class="ss ss1">${sky(.68)}<div class="ss-pad">
      <div class="ss-sky-h"><span class="glass">${I.flag}第 27 天</span></div>
      <div class="ss-big"><b>2</b><span>/ 3 · 今天</span></div>
      <div class="ss-tasks">${[['跑走结合 25 分钟', 1], ['核心力量 3 组', 1], ['23:30 前上床', 0]].map((x, k) => `<div class="${x[1] ? 'on' : 'nx'}" style="--k:${k}"><i>${I.check}</i><span>${x[0]}</span>${x[1] ? '' : '<em>下一件</em>'}</div>`).join('')}</div></div></div>`;
  if (i === 2) { const c = D.companions[0]; return `<div class="ss ss2"><div class="ss-pad">
      <div class="ss-chat-h"><span class="av-wrap">${av(c, 30)}</span><b>${esc(c.name)}</b><small>在 · ${esc(c.scene)}</small></div>
      <div class="ss-msgs"><p class="c" style="--k:0">今天还剩「核心力量 3 组」，做完就收工？</p><p class="u" style="--k:1">有点累……</p>
        <p class="c" style="--k:2">那换成轻量版：1 组就好。不算中断。</p><div class="ss-opts" style="--k:3"><span>换成轻量版</span><span>今天休息</span></div></div></div></div>`; }
  return `<div class="ss ss3"><div class="ss-pad">
      <small class="ss-k">第 4 周 · 回顾</small><div class="ss-num"><b>18</b><span>/ 21 件</span></div>
      <svg class="ss-spark" viewBox="0 0 200 60" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M4 50 C30 48 40 36 64 38 C88 40 100 24 124 22 C148 20 160 12 196 8" fill="none" stroke="url(#lineGrad)" stroke-width="2.5" stroke-linecap="round"/></svg>
      <div class="ss-find"><small>这周的一个发现</small><p>周三、周五加班的晚上，跑步都没做成。</p></div>
      <div class="ss-letter"><small>周记</small><p>这周你有 5 天把三件都做完了。下周那两天，我们换成快走 15 分钟。</p></div></div></div>`;
}

/* ---------- 登录 / 注册 ---------- */
function authView() {
  const a = UI.auth || (UI.auth = { mode: 'login' }), reg = a.mode === 'register';
  return `<div class="ob auth" data-key="auth">
    <div class="ob-bg" aria-hidden="true"><i class="o1"></i><i class="o2"></i></div>
    <header class="ob-top"><button class="l-brand" data-a="landing">${logo(28)}<b>Day UP</b></button><span></span><button class="btn ghost sm" data-a="landing">返回</button></header>
    <div class="auth-wrap">
      <div class="auth-card" data-key="auth-card">
        <div class="auth-sky">${sky(reg ? .35 : .7)}<div class="auth-hello"><h1>${reg ? '先建一个账号' : '欢迎回来'}</h1><p>${reg ? '目标、每天的记录和伙伴的对话，都会保存在这里。' : '登录后继续你的目标和今天的三件事。'}</p></div></div>
        <div class="auth-body">
          <div class="seg auth-seg" style="--i:${reg ? 1 : 0};--n:2"><i class="seg-ind"></i><button type="button" class="${reg ? '' : 'on'}" data-a="authMode" data-v="login">登录</button><button type="button" class="${reg ? 'on' : ''}" data-a="authMode" data-v="register">注册</button></div>
          <form data-form="auth" class="auth-form" novalidate>
            ${reg ? `<label class="fld"><span>怎么称呼你</span><input data-in="aName" value="${esc(a.name || '')}" maxlength="20" autocomplete="nickname" placeholder="伙伴会这样叫你"></label>` : ''}
            <label class="fld"><span>邮箱</span><input data-in="aEmail" type="email" value="${esc(a.email || '')}" autocomplete="email" inputmode="email" placeholder="you@example.com" required></label>
            <label class="fld"><span>密码${reg ? ' <em>至少 8 位</em>' : ''}</span><input data-in="aPass" type="password" value="" autocomplete="${reg ? 'new-password' : 'current-password'}" minlength="${reg ? 8 : 1}" required></label>
            ${a.err ? `<p class="auth-err" role="alert" data-key="err-${hashStr(a.err)}">${I.heart}${esc(a.err)}</p>` : ''}
            <button class="btn primary lg block" type="submit" ${a.busy ? 'disabled' : ''}>${a.busy ? '请稍候…' : reg ? '注册并开始' : '登录'}${a.busy ? '' : I.arrow}</button>
          </form>
          <button class="link center" data-a="demo">先不登录，看示例数据</button>
        </div>
      </div>
    </div>
  </div>`;
}

/** 登录后建目标时，把服务端生成的方案草稿转成与示例目标一致的结构，供方案页渲染。 */
function draftGoal() {
  if (!S.live || !UI.draft) return null;
  const p = UI.draft.plan, end = new Date(Date.now() + (S.ob.weeks * 7 - 1) * 86400000);
  return { outcome: p.outcome, type: p.type, start: p.start, deadline: `${end.getFullYear()} 年 ${end.getMonth() + 1} 月 ${end.getDate()} 日`, stages: p.stages,
    basis: p.basis, caution: p.caution, metric: p.metric,
    tasks: p.stages[0].tasks.map((t, i) => ({ ...t, id: `t${i + 1}` })) };
}
/** 未登录演示：示例方案按选择的件数补上两件。 */
const DEMO_EXTRA = {
  run10k: [{ title: '深蹲 3 组×12 次', why: '腿部力量够了，跑量才加得上去', light: { title: '深蹲 1 组', target: 1 }, days: [0, 2, 4], off: { title: '拉伸 10 分钟' } }, { title: '喝够 1.5 升水', why: '补水影响恢复和下一次的状态', light: null }],
  ielts: [{ title: '跟读 1 段 5 分钟', why: '口语输出每天都要有一点', light: { title: '跟读 2 分钟', target: 2 } }, { title: '抄写 1 个高分句型', why: '把读到的句型变成自己能写的', light: null }],
  portfolio: [{ title: '收集 1 个参考案例', why: '看看别人怎么讲清楚一个项目', light: null }, { title: '备份当天的改动', why: '避免返工和丢失', light: null }],
};
function demoDraft() {
  const id = pickGoal(), g = D.goals[id];
  return { ...g, tasks: S.ob.count === 5 ? [...g.tasks, ...DEMO_EXTRA[id].map((t, i) => ({ ...t, id: `x${i + 1}` }))] : g.tasks };
}
function obCountSeg(n) {
  const busy = UI.busy === 'revise';
  return `<div class="seg sm count-seg ${busy ? 'busy' : ''}" style="--i:${n === 5 ? 1 : 0};--n:2" role="group" aria-label="每天几件事"><i class="seg-ind"></i>${[3, 5].map(v => `<button class="${n === v ? 'on' : ''}" data-a="obCount" data-v="${v}" ${busy ? 'disabled' : ''}>${v} 件</button>`).join('')}</div>`;
}

/* ---------- 建目标 ---------- */
const EX = [['run10k', 'pulse', '12 周跑完第一个 10 公里', '能力进阶 · 重复行为'], ['ielts', 'book', '16 周雅思从 6.0 到 7.0', '学习提升'], ['portfolio', 'folder', '8 周上线个人作品集', '作品项目']];
function pickGoal() {
  const o = S.ob; if (o.pick) return o.pick;
  return /跑|马拉松|健身|运动|减/.test(o.wish) ? 'run10k' : /雅思|英语|考|学|托福/.test(o.wish) ? 'ielts' : 'portfolio';
}
function onboard() {
  const o = S.ob, st = o.step;
  const at = { 1: 1, 2: 2, 3: 2, 4: 3, 5: 4 }[st];
  const steps = ['目标', '起点与时间', '方案', '伙伴'];
  const top = `<header class="ob-top">
    <button class="l-brand" data-a="landing">${logo(28)}<b>Day UP</b></button>
    <ol class="ob-steps" style="--at:${at}">${steps.map((l, i) => `<li class="${i + 1 < at ? 'done' : i + 1 === at ? 'cur' : ''}"><i>${i + 1 < at ? I.check : i + 1}</i><span>${l}</span></li>`).join('')}</ol>
    <button class="btn ghost sm" data-a="landing">退出</button></header>`;
  let body = '';
  if (st === 1) {
    body = `<div class="ob-q"><span class="eyebrow">第 1 步 · 目标</span><h1>未来几个月，<br>你想达成什么？</h1><p class="lead">说一个具体的愿望就好。怎么拆、每天做什么，我们一起想。</p></div>
      <div class="ob-input"><textarea data-in="wish" rows="2" placeholder="例如：年底前跑完人生第一个 10 公里" aria-label="我的目标">${esc(o.wish)}</textarea><span class="hint">${I.enter}回车继续</span></div>
      <div class="ob-label">或者从示例开始</div>
      <div class="examples">${EX.map((e, i) => `<button class="ex spot ${o.pick === e[0] ? 'sel' : ''}" style="--d:${i}" data-a="obPick" data-v="${e[0]}"><span class="ex-ic">${I[e[1]]}</span><span class="ex-b"><b>${e[2]}</b><small>${e[3]}</small></span><span class="ex-ck">${I.check}</span></button>`).join('')}</div>
      <div class="ob-foot"><span></span><button class="btn primary lg" data-a="obNext" ${o.wish.trim() ? '' : 'disabled'}>下一步${I.arrow}</button></div>`;
  } else if (st === 2) {
    const g = D.goals[pickGoal()];
    const seg = (k, opts, unit) => { const i = opts.indexOf(o[k]); return `<div class="seg big" style="--i:${i};--n:${opts.length}"><i class="seg-ind"></i>${opts.map(v => `<button class="${o[k] === v ? 'on' : ''}" data-a="obSet" data-k="${k}" data-v="${v}">${v}<small>${unit}</small></button>`).join('')}</div>`; };
    const hours = Math.round(o.time * 7 * o.weeks / 60);
    body = `<div class="ob-q"><span class="eyebrow">第 2 步 · 起点与时间</span><h1>现在的起点，<br>和能投入的时间</h1><p class="lead">方案只按你真实能给出的时间来排，不靠硬撑。</p></div>
      <div class="form-grid">
        <label class="fld wide"><span>现在的起点</span><input data-in="start" value="${esc(o.start)}" placeholder="${esc(g.start)}"></label>
        <div class="fld"><span>每天大约能投入</span>${seg('time', [15, 30, 40, 60], '分钟')}</div>
        <div class="fld"><span>希望多久达成</span>${seg('weeks', [8, 12, 16, 24], '周')}</div>
        <div class="fld wide"><span>每天安排几件事</span>${seg('count', [3, 5], '件')}<small class="fld-note">${o.count === 5 ? '五件：主训练之外，饮食、恢复、复盘这些也排进来，适合时间宽裕、想一次照顾周全的人。' : '三件：只抓最关键的三件，更容易坚持，推荐大多数人。'}</small></div>
        <label class="fld wide"><span>现实限制 <em>可选</em></span><input data-in="limit" value="${esc(o.limit)}" placeholder="比如：周三、周五常加班"></label>
      </div>
      <div class="ob-sum">${I.timer}<span>总共约 <b class="num" data-count="${hours}">${hours}</b> 小时的投入，方案会控制在这个范围内</span></div>
      <div class="ob-foot"><button class="btn ghost" data-a="obBack">${I.back}上一步</button><button class="btn primary lg" data-a="obGen">${I.spark}生成我的方案</button></div>`;
  } else if (st === 3) {
    /* 目标卡向下射出光束，依次连到每个阶段节点，节点随光束到达逐个出现。
       登录后阶段要等服务器返回：先用拆解步骤占位，返回后换成真实阶段；返回晚了，最后一个节点呼吸等待。 */
    const caps = ['判断目标类型，套用对应原则', '核算目标是否可行，定义可核对的结果', '拆成循序渐进的阶段', `排出每天${NZ(o.count)}件事`];
    const real = S.live ? (UI.draft ? UI.draft.plan.stages : null) : D.goals[pickGoal()].stages;
    const N = real ? real.length : caps.length, waiting = S.live && !UI.draft && UI.gen >= N;
    body = `<div class="gen2 ${UI.genFast ? 'fast' : ''}">
      <h1>正在拆解你的目标</h1>
      <p class="small muted">${!S.live || AI_SRC === 'mock' ? 'AI 演示模式：按关键词套用示例方案' : '通常需要 10–30 秒，请不要关闭页面'}</p>
      <div class="g2-goal"><small>你的目标</small><b>“${esc(o.wish || '我的目标')}”</b><span class="g2-src" aria-hidden="true"></span></div>
      <ol class="g2-nodes" aria-live="polite">${Array.from({ length: N }, (_, i) => {
        const x = real && real[i];
        return `<li class="g2-n ${UI.gen > i ? 'on' : ''} ${waiting && i === N - 1 ? 'wait' : ''}" data-key="g2-${i}"><i class="g2-beam" aria-hidden="true"><b></b></i>
          <div class="g2-card"><span class="g2-k">${x ? `阶段 ${i + 1}` : esc(caps[i])}</span>${x
            ? `<b data-key="g2t-${hashStr(x.title)}">${esc(x.title)}</b><small>验收：${esc(x.criterion)}</small>`
            : '<span class="g2-sk"><i></i><i></i></span>'}</div></li>`;
      }).join('')}</ol></div>`;
  } else if (st === 4) {
    const g = draftGoal() || demoDraft();
    const srcTag = !UI.draft || UI.draft.source === 'mock' ? '演示方案' : 'AI 方案';
    body = `<div class="ob-q center"><span class="eyebrow">第 3 步 · 方案</span><h1>你的方案草稿</h1><p class="lead">由远到近：先看结果，再看阶段，最后是第一天的${NZ(g.tasks.length)}件事。确认前都可以改。</p></div>
      <div class="plan-grid">
        <article class="card plan-out" style="--d:0"><div class="pc-k"><span class="eyebrow">长期结果</span><span class="chip demo">${srcTag}</span></div>
          <h3>${esc(g.outcome)}</h3><p>${esc(g.deadline)}前 · ${esc(g.type)}</p>
          <div class="po-meta"><span>${I.timer}每天 ${o.time} 分钟</span><span>${I.calendar}${o.weeks} 周</span></div>
          <div class="po-from"><small>起点</small>${esc(o.start || g.start)}</div>
          ${g.basis ? `<div class="po-from po-basis"><small>为什么照着做能到</small>${esc(g.basis)}</div>` : ''}
          ${g.caution ? `<p class="plan-caution">${I.heart}${esc(g.caution)}</p>` : ''}</article>
        <article class="card plan-road" style="--d:1"><span class="eyebrow">阶段路线 · ${g.stages.length} 段</span>
          <ol>${g.stages.map((x, i) => `<li style="--d:${i}"><i>${i + 1}</i><div><b>${esc(x.title)}</b><small>验收：${esc(x.criterion)}</small>${x.expect != null && g.metric ? `<small class="pr-exp">预计 ${esc(g.metric.name)} ${x.expect} ${esc(g.metric.unit)}</small>` : ''}</div></li>`).join('')}</ol></article>
        <article class="card plan-three" style="--d:2"><div class="pc-k"><span class="eyebrow">第一阶段 · 每天${NZ(g.tasks.length)}件</span>${obCountSeg(g.tasks.length)}</div>
          ${g.tasks.map((t, i) => { const sw = o.swapped[t.id] && t.light; return `<div class="p3" data-key="p3-${t.id}-${sw ? 1 : 0}"><i>${i + 1}</i><div><b>${esc(sw ? t.light.title : t.title)}</b><small>${esc(t.why)}</small>${t.days && t.off ? `<small class="p3-days">${I.calendar}周${t.days.map(d => WEEK[d]).join('')}做 · 其余天换成「${esc(t.off.title)}」</small>` : ''}</div>${t.light ? `<button class="btn xs ghost" data-a="obSwap" data-v="${t.id}">${I.swap}${sw ? '还原' : '换轻量'}</button>` : ''}</div>`; }).join('')}
        </article>
      </div>
      <form class="composer wide ${UI.busy === 'revise' ? 'busy' : ''}" data-form="obAdjust"><span class="cp-ic">${I.spark}</span><input name="m" placeholder="哪里不合适？一句话告诉我，比如：周末想多练一点" autocomplete="off" aria-label="调整意见"><button type="submit" class="send" aria-label="提交">${I.send}</button></form>
      <div class="ob-foot"><button class="btn ghost" data-a="obBack">${I.back}上一步</button><button class="btn primary lg" data-a="obNext">确认方案${I.arrow}</button></div>`;
  } else {
    body = castView(true);
  }
  return `<div class="ob" data-key="ob">
    <div class="ob-bg" aria-hidden="true"><i class="o1"></i><i class="o2"></i></div>
    ${top}
    <div class="ob-stage s${st}" data-key="ob-${st}">${body}</div>
  </div>`;
}
