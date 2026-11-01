/* Day UP V3 · 应用内页面：外壳、今天、目标、伙伴、回顾 */
'use strict';

/* ---------- 天空：完成越多，太阳升得越高 ---------- */
const STARS = Array.from({ length: 26 }, (_, i) => {
  const x = (i * 37.7) % 100, y = (i * 23.3) % 62, s = 1 + (i % 3) * .6, d = (i % 7) * .6;
  return `<i style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;width:${s}px;height:${s}px;animation-delay:${d}s"></i>`;
}).join('');
function sky(p, rest = false) {
  return `<div class="sky ${rest ? 'is-rest' : ''} ${p >= .999 ? 'is-full' : ''}" style="--p:${p.toFixed(3)}" aria-hidden="true">
    <div class="sky-glow"></div>
    <div class="sky-stars">${STARS}</div>
    <div class="sky-sun"><i></i></div>
    <div class="sky-moon"></div>
    <div class="sky-cloud c1"></div><div class="sky-cloud c2"></div>
    <svg class="sky-hills" viewBox="0 0 800 140" preserveAspectRatio="none">
      <path class="h1" d="M0 90 C120 60 210 70 320 88 C430 106 520 62 640 70 C710 75 760 86 800 80 V140 H0Z"/>
      <path class="h2" d="M0 112 C140 92 260 118 400 108 C540 98 640 118 800 104 V140 H0Z"/>
    </svg>
    <div class="sky-shade"></div>
  </div>`;
}
const hashStr = s => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) | 0; return (h >>> 0).toString(36); };

/* ---------- 外壳 ---------- */
function shell() {
  const c = C(), g = G(), stg = curStage();
  const tabs = [['today', '今天', I.today], ['goal', '目标', I.goal], ['chat', c.name, null], ['review', '回顾', I.review]];
  const idx = Math.max(0, tabs.findIndex(t => t[0] === S.tab));
  const badge = id => id === 'today' ? `<span class="nb">${S.mode === 'rest' ? '休' : `${doneCount()}/${active().length}`}</span>`
    : id === 'chat' && S.tab !== 'chat' && (unread() || S.lastLine) ? '<span class="nb dot" aria-label="新消息"></span>' : '';
  const navBtn = ([id, label, icon], cls) => `<button class="${cls} ${S.tab === id ? 'on' : ''}" data-a="tab" data-v="${id}" aria-current="${S.tab === id ? 'page' : 'false'}">
      ${icon || `<span class="nav-av">${av(c, 22)}</span>`}<span class="lbl">${esc(label)}</span>${badge(id)}</button>`;
  const page = { today: pageToday, goal: pageGoal, chat: pageChat, review: pageReview }[S.tab]();
  const crumb = { today: '今天', goal: '目标', chat: `伙伴 · ${c.name}`, review: '回顾' }[S.tab];
  return `<div class="shell" data-key="app">
    <aside class="side" aria-label="侧边栏">
      <button class="brand" data-a="landing" aria-label="回到介绍页">${logo(30)}<span>Day UP</span><em>V3</em></button>
      <nav class="nav" style="--i:${idx}" aria-label="主导航"><i class="nav-ind" aria-hidden="true"></i>${tabs.map(t => navBtn(t, 'nav-i')).join('')}</nav>
      <div class="side-label">当前目标</div>
      <button class="side-goal spot" data-a="tab" data-v="goal">
        <span class="sg-t">${esc(g.title)}</span>
        <span class="sg-m"><span>阶段 ${stg.n}/${g.stages.length}</span><span>第 ${g.week}/${g.weeks} 周</span></span>
        <span class="bar thin"><i style="width:${(g.day / g.days * 100).toFixed(1)}%"></i></span>
      </button>
      <div class="side-fill"></div>
      <button class="side-buddy" data-a="tab" data-v="chat">
        <span class="av-wrap live">${av(c, 34)}</span>
        <span class="sb-b"><b>${c.name}</b><small>${esc(LIFE(c).doing)} · ${esc(LIFE(c).mood)}</small></span>
        <span class="sb-dot" aria-hidden="true"></span>
      </button>
      <div class="side-foot">${S.live ? `<button data-a="logout">${I.back}退出登录</button>` : `<button data-a="reset">${I.reset}重置演示</button>`}<button data-a="landing">介绍页</button></div>
    </aside>
    <main class="main" id="main">
      <header class="top">
        <div class="crumb"><span class="m-brand">${logo(26)}</span><span class="cr-1">Day UP</span><span class="cr-sep">/</span><b>${esc(crumb)}</b></div>
        <div class="top-act">
          ${S.live ? `<span class="chip me" title="${esc(ME ? ME.email : '')}">${esc(USER)}${AI_SRC === 'mock' ? ' · AI 演示模式' : ''}</span>` : `<button class="chip demo top-demo" data-a="auth" aria-label="当前是示例数据，点按登录">示例数据<i aria-hidden="true"></i><b>登录</b></button>`}
          <button class="search-btn" data-a="palette" aria-label="搜索或执行命令">${I.search}<span>搜索或执行…</span><kbd>⌘K</kbd></button>
          ${S.live ? `<button class="icon-btn" data-a="sheet" data-v="notify" aria-label="通知设置">${I.bell}</button>` : ''}
          <button class="icon-btn" data-a="theme" aria-label="切换深浅色">${isDark() ? I.sun : I.moon}</button>
        </div>
      </header>
      ${page}
    </main>
    <nav class="tabbar" style="--i:${idx}" aria-label="主导航"><i class="tab-ind" aria-hidden="true"></i>${tabs.map(t => navBtn(t, 'tab-i')).join('')}</nav>
  </div>`;
}

/* ---------- 今天：便当格 ----------
   天空主卡最大；“下一件该做的事”带一圈流动的破晓描边（整页只有这一张发光）；伙伴卡是配角。
   手机上单列，按产品顺序：目标与阶段 → 三件事 → 伙伴 → 本周 → 长期结果。 */
function pageToday() {
  const g = G(), c = C(), list = tasks(), act = active(), dc = doneCount(), stg = curStage(), p = daylight();
  const rest = S.mode === 'rest', ad = allDone(), ws = weekStates();
  const activeDays = ws.slice(0, TODAY + 1).filter(d => d.some(x => x === 'done' || x === 'part')).length;
  const headline = rest ? '今天好好休息' : ad ? '今天的事，都完成了' : dc === 0 ? '从第一件开始' : `还差 ${act.length - dc} 件`;
  const sub = rest ? '休息不算中断，阶段进度不变。明天照常。' : ad ? '太阳升起来了。剩下的时间，留给自己。' : `每完成一件，天就亮一点 · 本周已有 ${activeDays} 天在行动`;
  const pills = WEEK.map((w, i) => {
    const s0 = ws[i], full = s0.filter(x => x === 'done').length;
    const cls = i === TODAY ? 'now' : i > TODAY || s0.every(x => x === 'plan') ? 'future' : full === s0.length ? 'full' : full || s0.includes('part') ? 'part' : 'none';
    return `<span class="wp ${cls}" data-tip="周${w} · ${i > TODAY ? '计划中' : i === TODAY ? '今天' : `完成 ${full}/${s0.length}`}"><i></i>${i === TODAY ? '今' : w}</span>`;
  }).join('');

  // 回归节奏中由节律卡说明，不再叠一条状态横幅
  const banner = S.mode === 'normal' || (RH() || {}).restart ? '' : `<div class="banner" data-key="banner-${S.mode}">${{ light: I.feather, one: I.one, rest: I.moon }[S.mode]}
    <span>${{ light: '今天用<b>轻量版</b>，保持节奏就好', one: '今天<b>只做一件</b>，其余跳过不记欠账', rest: '今天是<b>休息日</b>，不算中断' }[S.mode]}</span>
    <button class="btn xs ghost" data-a="mode" data-v="normal">${S.mode === 'rest' ? '撤销' : '恢复原计划'}</button></div>`;

  const nt = nextTask();
  const lastC = S.live ? (S.chat || []).filter(m => m.f === 'c' && m.t).pop() : null, life = LIFE(c);
  // 优先今天真说过的话；没有就是 TA 今天自己的事，不再是一句和你的进度有关的通用台词
  const line = S.lastLine || (lastC && lastC.at && dayName(lastC.at) === '今天' ? lastC.t.split(/\n+/)[0] : ad ? c.lines.allDone : rest ? c.lines.rest : life.note);
  const stPct = stg.day / stg.days, R = 30, CR = 2 * Math.PI * R;
  const n = list.length;

  return `<section class="page today" data-key="p-today">
    <header class="page-h">
      <div><div class="eyebrow">${CAL.dateLabel}</div><h1>${greeting()}，${esc(USER)}</h1></div>
      <div class="ph-act">
        <button class="btn ghost" data-a="sheet" data-v="state">${I.feather}状态不好</button>
        <button class="btn ghost" data-a="sheet" data-v="result">${I.trend}记录结果</button>
      </div>
    </header>

    <div class="bento">
      <article class="hero-sky b-sky" data-key="hero" data-tilt style="--i:0">
        ${sky(p, rest)}
        <div class="hs-in">
          <div class="hs-top"><span class="glass">${I.flag}${esc(g.short)} · 第 ${g.day} 天</span><span class="glass">阶段 ${stg.n} · ${esc(stg.title)}</span></div>
          <div class="hs-main">
            <div class="hs-ring">${ring(list, { size: 156, stroke: 8, track: 'rgba(255,255,255,.2)', fill: '#fff', gap: 18 })}
              <div class="hs-count"><b data-count="${dc}">${dc}</b><span>/ ${rest ? 0 : act.length}</span></div></div>
            <div class="hs-text"><h2>${headline}</h2><p>${sub}</p></div>
          </div>
          <div class="hs-week" aria-label="本周">${pills}</div>
        </div>
      </article>

      <article class="card stage-card spot b-stage" data-key="stage" style="--i:1">
        <div class="card-h"><span class="eyebrow">当前阶段 · ${stg.n}/${g.stages.length}</span><button class="link" data-a="zoomStage">路线${I.chev}</button></div>
        <div class="sc-row">
          <div class="sc-ring"><svg viewBox="0 0 72 72" width="72" height="72" aria-hidden="true"><circle cx="36" cy="36" r="${R}" fill="none" stroke="var(--ring-track)" stroke-width="6"/>
            <circle class="arc" cx="36" cy="36" r="${R}" fill="none" stroke="url(#ringGrad)" stroke-width="6" stroke-linecap="round" stroke-dasharray="${(CR * stPct).toFixed(1)} ${CR.toFixed(1)}" transform="rotate(-90 36 36)"/></svg>
            <span><b data-count="${stg.day}">${stg.day}</b><small>/${stg.days}天</small></span></div>
          <div class="sc-b"><h3>${esc(stg.title)}</h3><p>验收：${esc(stg.criterion)}</p></div>
        </div>
        <div class="sc-segs" style="--n:${g.stages.length}">${g.stages.map((x, i) => `<i class="${i + 1 < stg.n ? 'done' : i + 1 === stg.n ? 'cur' : ''}" style="--w:${i + 1 === stg.n ? (stPct * 100).toFixed(0) : 0}%"></i>`).join('')}</div>
        <div class="sc-foot"><span><span><b class="num">${stg.days - stg.day}</b> 天后验收</span><small>到期不自动通过</small></span>${S.stageDone ? '<span class="chip ok">已进入新阶段</span>' : '<button class="btn xs soft" data-a="sheet" data-v="stage">提交成果</button>'}</div>
      </article>

      <div class="b-head" data-key="b-head" style="--i:2">
        ${rhythmCard()}
        ${pushCard()}
        <div class="sec-h">
          <div><h2>今天的${NZ(n)}件事</h2><p>每一件都服务于「${esc(stg.title)}」</p></div>
          <button class="btn sm ghost" data-a="sheet" data-v="state">${I.sliders}调整今天</button>
        </div>
        ${banner}
      </div>
      <div class="tasks3 n${n} b-tasks" data-key="b-tasks">${list.map((t, k) => taskCard(t, nt, 3 + k)).join('')}</div>

      <article class="card buddy-card b-buddy" data-key="buddy" style="--i:${3 + n}">
        <div class="bc-h"><span class="av-wrap live">${av(c, 40)}</span>
          <div class="bc-n"><b>${c.name}${unread() ? '<span class="chip new">主动找你</span>' : ''}</b><small>${esc(life.doing)} · ${esc(life.mood)}</small></div>
          <button class="icon-btn sm" data-a="zoomBuddy" aria-label="和${esc(c.name)}聊两句">${I.chat}</button></div>
        <p class="bc-line" data-key="ln-${hashStr(line)}">${speakHTML(line, { delay: 250, total: 1400 })}</p>
        <div class="bc-act">
          ${nt ? `<button class="btn sm primary" data-a="startTask" data-v="${nt.id}">${I.play}<span>开始「${esc(nt.title)}」</span></button>` : `<button class="btn sm ghost" data-a="zoomBuddy">${I.chat}聊两句</button>`}
        </div>
      </article>

      ${weekMini(ws, 4 + n)}
      ${resultMini(5 + n)}
    </div>
  </section>`;
}

/** 任务卡。nt：下一件该做的事，它的卡片带流动描边和“下一件”标记。 */
function taskCard(t, nt, i = 0) {
  const d = done(t), off = t.skip || S.mode === 'rest', next = !!nt && nt.id === t.id && !off;
  const kind = { duration: [I.timer, `计时 · ${t.target} 分钟`], count: [I.hash, `计数 · ${t.target} ${t.unit}`], check: [I.check, '完成即可'] }[t.kind];
  const doneTag = `<span class="tc-done">${I.check}<span>已完成</span></span>`;
  let ctrl;
  if (off) ctrl = `<div class="tc-off">${I.moon}今天跳过，不记欠账</div>`;
  else if (t.kind === 'duration') ctrl = `<div class="tc-meter"><div class="bar"><i style="width:${(frac(t) * 100).toFixed(1)}%"></i></div><span class="num"><b data-count="${t.progress}">${t.progress}</b> / ${t.target} 分钟</span></div>
      ${d ? doneTag : `<div class="tc-go"><button class="btn ${next ? 'go' : 'primary'}" data-a="startTask" data-v="${t.id}">${I.play}${t.progress > 0 ? '继续专注' : '开始专注'}</button>${t.progress === 0 && t.target > 2 ? `<button class="btn ghost tc-two" data-a="twoMin" data-v="${t.id}" data-tip="先做两分钟，到时候再决定要不要继续">先做 2 分钟</button>` : ''}</div>`}`;
  else if (t.kind === 'count') {
    const pips = t.target <= 10
      ? `<div class="tc-pips" style="--n:${t.target}">${Array.from({ length: t.target }, (_, k) => `<i class="${k < t.progress ? 'on' : ''}"></i>`).join('')}</div>`
      : `<div class="tc-meter"><div class="bar"><i style="width:${(frac(t) * 100).toFixed(1)}%"></i></div></div>`;
    ctrl = `${pips}<div class="tc-row"><span class="num"><b data-count="${t.progress}">${t.progress}</b> / ${t.target} ${t.unit}</span>
      ${d ? doneTag : `<button class="btn ${next ? 'go' : 'primary'} inc" data-a="inc" data-v="${t.id}">${I.plus}${t.target > 10 ? `记 5 ${t.unit}` : `完成 1 ${t.unit}`}</button>`}</div>`;
  } else ctrl = `<button class="tc-check ${d ? 'on' : t.progress > 0 ? 'half' : ''}" data-a="toggle" data-v="${t.id}" aria-pressed="${d}">
      <span class="cbx">${I.check}</span><span class="tx">${d ? '已完成' : t.progress > 0 ? '完成了一部分 · 点按补完' : '完成后点这里'}</span></button>`;
  return `<article class="task card spot ${d ? 'is-done' : ''} ${off ? 'is-off' : ''} ${next ? 'is-next' : ''}" data-key="task-${t.id}" style="--i:${i}">
    <i class="glow" aria-hidden="true"><b></b></i>
    <div class="tc-top"><span class="tc-idx">0${t.idx}</span><span class="tc-kind">${kind[0]}${kind[1]}</span>${next ? '<span class="tc-next">下一件</span>' : ''}
      <button class="icon-btn sm" data-a="sheet" data-v="task" data-id="${t.id}" aria-label="记录详情：${esc(t.title)}">${I.more}</button></div>
    <button class="tc-title" data-a="sheet" data-v="task" data-id="${t.id}">${esc(t.title)}</button>
    <p class="tc-why">${esc(t.why)}</p>
    <div class="tc-tags">${t.light ? '<span class="chip accent">轻量版</span>' : ''}${t.note ? '<span class="chip">有备注</span>' : ''}</div>
    <div class="tc-ctrl">${ctrl}</div>
    <span class="tc-stamp" aria-hidden="true">${I.check}</span>
  </article>`;
}

/** 每天 3 / 5 件的切换：改动会重排还没走完的阶段。 */
function countSeg() {
  const n = N(), i = n === 5 ? 1 : 0;
  return `<div class="seg sm count-seg ${UI.busy === 'count' ? 'busy' : ''}" style="--i:${i};--n:2" role="group" aria-label="每天几件事"><i class="seg-ind"></i>${[3, 5].map(v => `<button class="${n === v ? 'on' : ''}" data-a="goalCount" data-v="${v}" ${UI.busy === 'count' ? 'disabled' : ''}>${v} 件</button>`).join('')}</div>`;
}

function weekMini(ws, i = 0) {
  return `<article class="card week-mini b-week" data-key="weekmini" style="--i:${i}">
    <div class="card-h"><span class="eyebrow">本周 · ${CAL.weekLabel}</span><button class="link" data-a="tab" data-v="goal">按天查看${I.chev}</button></div>
    <div class="wm-grid">${WEEK.map((w, i) => `<div class="wm-col ${i === TODAY ? 'today' : ''}">
      <div class="wm-dots">${ws[i].map((x, k) => `<i class="dk ${x}" data-tip="周${w} · ${esc(dayPlan(i)[k])}<em>${STATE_LABEL[x]}</em>"></i>`).join('')}</div>
      <span>${i === TODAY ? '今' : w}</span></div>`).join('')}</div>
    <div class="legend"><span><i class="dk done"></i>完成</span><span><i class="dk part"></i>部分</span><span><i class="dk miss"></i>未完成</span><span><i class="dk rest"></i>休息/跳过</span></div>
  </article>`;
}

const noResult = (m, cls = '') => `<div class="empty-res ${cls}">${I.trend}<p>还没有「${esc(m.name)}」的记录。<br>每隔几天测一次，结果会单独画成一条线。</p><button class="btn sm soft" data-a="sheet" data-v="result">${I.plus}记录第一次</button></div>`;
function resultMini(i = 0) {
  const m = G().metric, pts = metricPoints();
  if (!pts.length) return `<article class="card result-mini spot b-res" data-key="resmini" style="--i:${i}"><div class="card-h"><span class="eyebrow">长期结果 · ${esc(m.name)}</span></div>${noResult(m)}</article>`;
  const last = pts[pts.length - 1][1], first = pts[0][1];
  const dec = String(last).includes('.') || String(first).includes('.') ? 1 : 0;
  const delta = +(last - first).toFixed(dec);
  return `<article class="card result-mini spot b-res" data-key="resmini" style="--i:${i}">
    <div class="card-h"><span class="eyebrow">长期结果 · ${esc(m.name)}</span><button class="link" data-a="sheet" data-v="result">${I.plus}记录</button></div>
    <div class="rm-val"><b class="num" data-count="${last}" data-dec="${dec}">${last}</b><small>${m.unit}</small>
      <span class="delta ${delta >= 0 ? 'up' : 'down'}">${delta >= 0 ? '+' : ''}${delta} · 自 ${pts[0][0]}</span></div>
    ${spark(pts)}
    <div class="rm-foot"><span>目标 ${m.target} ${m.unit}</span><div class="bar thin"><i style="width:${Math.min(100, last / m.target * 100).toFixed(1)}%"></i></div></div>
  </article>`;
}

function spark(pts, W = 300, H = 70) {
  if (!pts.length) return '';
  const vals = pts.map(p => p[1]), max = Math.max(...vals) * 1.15 || 1, min = Math.min(...vals) * .7;
  const x = i => 4 + i * (W - 8) / Math.max(1, pts.length - 1), y = v => 6 + (H - 12) * (1 - (v - min) / (max - min || 1));
  const line = smooth(pts.map((p, i) => [x(i), y(p[1])]));
  const lx = x(pts.length - 1), ly = y(vals[vals.length - 1]);
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
    <path d="${line} L${lx} ${H} L4 ${H}Z" fill="url(#areaGrad)"/>
    <path class="draw" pathLength="1" d="${line}" fill="none" stroke="url(#lineGrad)" stroke-width="2.4" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
    <circle class="pulse" cx="${lx}" cy="${ly}" r="4" fill="var(--sun)"/></svg>`;
}
function smooth(P) {
  return P.map((p, i) => {
    if (!i) return `M${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
    const q = P[i - 1], mx = (q[0] + p[0]) / 2;
    return `C${mx.toFixed(1)} ${q[1].toFixed(1)} ${mx.toFixed(1)} ${p[1].toFixed(1)} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
  }).join(' ');
}

/* ---------- 目标：便当格 ----------
   主卡是一条“长路”：地平线上的光束从起点长到现在，太阳点停在当前进度，阶段节点依次点亮。
   阶段路线里，进行中的阶段带流动描边（整页只有这一张发光）。 */
function pageGoal() {
  const g = G(), stg = curStage(), m = g.metric, pts = metricPoints(), last = pts.length ? pts[pts.length - 1][1] : null, ws = weekStates();
  const activeDays = ws.slice(0, TODAY + 1).filter(d => d.some(x => x === 'done' || x === 'part')).length;
  const dec = last != null && String(last).includes('.') ? 1 : 0;
  const kpi = (label, val, unit, foot, pct, d = 0, i = 0) => `<div class="kpi card spot" style="--i:${i}"><span class="eyebrow">${label}</span>
    <div class="kv"><b class="num" data-count="${val}" data-dec="${d}" data-from0>${val}</b><small>${unit}</small></div>
    ${pct != null ? `<div class="bar thin"><i style="width:${(pct * 100).toFixed(1)}%"></i></div>` : ''}<span class="kf">${foot}</span></div>`;

  const ci = g.stages.findIndex(x => x.status === 'current');
  const doneN = g.stages.filter((x, i) => x.status === 'done' || (S.stageDone && i === ci)).length;
  const prog = Math.min(1, (doneN + stg.day / stg.days) / g.stages.length);
  const ns = g.stages.length;
  const stages = g.stages.map((x, i) => {
    let status = x.status, result = x.result;
    if (S.stageDone && i === ci) { status = 'done'; result = `${S.stageResult || '已提交成果'} · 今天确认`; }
    else if (S.stageDone && i === ci + 1) status = 'current';
    const isCur = status === 'current';
    return `<div class="rs ${status}" style="--d:${i};--at:${((i + .5) / ns).toFixed(3)}">
      <span class="rs-dot">${status === 'done' ? I.check : `<b>${i + 1}</b>`}</span>
      <div class="rs-b ${isCur ? 'rs-now' : ''}">${isCur ? '<i class="glow" aria-hidden="true"><b></b></i>' : ''}
        <div class="rs-k">阶段 ${i + 1}${isCur ? ' · 进行中' : status === 'done' ? ' · 已确认' : ` · 约 ${x.days} 天`}</div>
        <h3>${esc(x.title)}</h3>
        <p>验收：${esc(x.criterion)}</p>
        ${x.expect != null && status !== 'done' ? `<p class="rs-exp">${I.trend}阶段结束时预计 ${esc(m.name)} ${x.expect} ${esc(m.unit)}</p>` : ''}
        ${status === 'done' && result ? `<div class="rs-res">${I.check}${esc(result)}</div>` : ''}
        ${isCur ? `<div class="rs-cur"><div class="rs-row"><span>第 ${stg.day} 天 / 计划 ${stg.days} 天</span></div><div class="bar thin"><i style="width:${(stg.day / stg.days * 100).toFixed(1)}%"></i></div>
          ${S.stageDone ? '' : `<button class="btn sm go" data-a="sheet" data-v="stage">${I.flag}提交阶段成果</button>`}</div>` : ''}
      </div></div>`;
  }).join('');

  const sel = S.selDay;
  const days = WEEK.map((w, i) => `<button class="wd ${i === sel ? 'sel' : ''} ${i === TODAY ? 'today' : ''}" data-a="day" data-v="${i}" aria-pressed="${i === sel}">
    <span class="wl">${i === TODAY ? '今天' : '周' + w}</span><span class="wn num">${DATES[i]}</span>
    <span class="wdots">${ws[i].map(x => `<i class="dk ${x}"></i>`).join('')}</span></button>`).join('');
  const plan = dayPlan(sel);
  const detail = plan.map((p, k) => `<li data-key="dl-${sel}-${k}" style="--d:${k}"><i class="dk st ${ws[sel][k]}"></i><span>${esc(p)}</span><em>${STATE_LABEL[ws[sel][k]]}</em></li>`).join('');

  const weeksN = Math.min(g.weeks, 12), heat = g.heat || D.heat(g.title.length * 7, g.week, weeksN);
  const heatCols = heat.map((row, w) => `<div class="hc">${row.map((v, d) => {
    const isT = w === g.week - 1 && d === TODAY;
    // 账号数据是完成比例（0–1），示例数据是三件里完成了几件
    const f = v < 0 ? -1 : g.heat ? v : v / 3, lv = f < 0 ? 'f' : 'l' + (f >= 1 ? 3 : f >= .5 ? 2 : f > 0 ? 1 : 0);
    const tip = f < 0 ? `第 ${w + 1} 周 · 周${WEEK[d]}<em>未到</em>` : `第 ${w + 1} 周 · 周${WEEK[d]}<em>${f >= 1 ? '全部完成' : f > 0 ? `完成 ${Math.round(f * 100)}%` : '没有完成'}</em>`;
    return `<i class="${isT ? 't ' : ''}${lv}" style="--d:${w}" data-tip="${tip}"></i>`;
  }).join('')}</div>`).join('');

  // “现在”标签跟着太阳走，但不贴到两端
  const nowAt = Math.min(.8, Math.max(.2, prog));
  return `<section class="page goal" data-key="p-goal">
    <header class="page-h">
      <div><div class="eyebrow">${esc(g.type)} · ${esc(g.startDate)}开始</div><h1>${esc(g.title)}</h1></div>
      <div class="ph-act"><button class="btn ghost" data-a="sheet" data-v="adjust">${I.sliders}调整计划</button><button class="btn primary" data-a="sheet" data-v="result">${I.plus}记录结果</button></div>
    </header>

    <div class="bento goal-bento">
      <article class="goal-hero b-ghero" data-key="ghero" data-tilt style="--i:0;--p:${prog.toFixed(3)}">
        ${sky(.16 + prog * .7)}
        <div class="gh-in">
          <div class="gh-top"><span class="glass">${I.flag}长期结果</span><span class="glass">${I.calendar}${esc(g.deadline)}前</span><span class="glass">${I.timer}${esc(g.budget)}</span></div>
          <h2 class="gh-out">${esc(g.outcome)}</h2>
          <div class="gh-road" style="--n:${ns}">
            <div class="gr-line"><i class="gr-beam"></i>${g.stages.map((x, i) => `<i class="gr-stop ${i < doneN ? 'on' : ''}" style="--x:${((i + 1) / ns).toFixed(3)};--d:${i}"></i>`).join('')}<i class="gr-sun"></i></div>
            <div class="gr-labels">
              <span class="a"><small>起点 · ${esc(g.startDate)}</small><b>${esc(g.start)}</b></span>
              <span class="now" style="--at:${nowAt.toFixed(3)}"><small>现在 · 第 ${g.day} 天</small><b>${last != null ? `${esc(m.name)} ${last} ${esc(m.unit)}` : `阶段 ${stg.n}「${esc(stg.title)}」`}</b></span>
              <span class="z"><small>终点</small><b>${esc(g.deadline)}</b></span>
            </div>
          </div>
        </div>
      </article>

      <div class="kpis b-kpis" data-key="kpis">
        ${kpi('已进行', g.day, `/ ${g.days} 天`, `第 ${g.week} 周，共 ${g.weeks} 周`, g.day / g.days, 0, 1)}
        ${kpi('当前阶段', stg.n, `/ ${ns}`, esc(stg.title), (stg.n - 1 + stg.day / stg.days) / ns, 0, 2)}
        ${last != null ? kpi(esc(m.name), last, m.unit, `目标 ${m.target} ${m.unit}`, Math.min(1, last / m.target), dec, 3) : kpi(esc(m.name), 0, m.unit, '还没有记录', null, 0, 3)}
        ${kpi('本周有行动', activeDays, '天', '休息不算中断', null, 0, 4)}
      </div>

      <article class="card chart-card b-chart" data-key="chart" style="--i:5">
        <div class="card-h"><div><h2>长期结果</h2><p class="muted">${esc(m.name)} · 由你如实记录，不由打卡次数推算</p></div>
          <button class="btn sm soft" data-a="sheet" data-v="result">${I.plus}记录</button></div>
        ${pts.length ? bigChart(pts, m) : noResult(m, 'big')}
      </article>
      <article class="card journey b-basis" data-key="journey" style="--i:6">
        <div class="card-h"><h2>为什么照着做能到</h2></div>
        ${g.basis ? `<p class="jr-why">${esc(g.basis)}</p>` : `<p class="jr-why muted">按你每天能给出的时间，把结果拆成 ${ns} 个阶段，每段都有可以核对的验收标准。</p>`}
        ${g.caution ? `<p class="plan-caution">${I.heart}${esc(g.caution)}</p>` : ''}
        ${g.stages.slice(ci + 1).length ? `<ol class="jr-next"><li class="jr-h">接下来</li>${g.stages.slice(ci + 1).map((x, k) => `<li style="--d:${k}"><i>${ci + k + 2}</i><span>${esc(x.title)}</span><em>约 ${x.days} 天</em></li>`).join('')}</ol>` : ''}
        <div class="jr-bar"><div class="bar"><i style="width:${(g.day / g.days * 100).toFixed(1)}%"></i></div><span>${Math.round(g.day / g.days * 100)}% 时间已过去 · 阶段进度 ${Math.round(prog * 100)}%</span></div>
      </article>

      <article class="card road b-road" data-key="road" style="--i:7">
        <div class="card-h"><div><h2>阶段路线</h2><p class="muted">每个阶段都有验收标准，只由你提交成果来确认 · 到期不会自动通过</p></div><span class="chip">${stg.n} / ${ns}</span></div>
        <div class="road-track" style="--prog:${prog.toFixed(3)};--n:${ns}"><div class="rt-line" aria-hidden="true"><i></i><b class="rt-head"></b></div>${stages}</div>
      </article>

      <article class="card week b-gweek" data-key="week" style="--i:8">
        <div class="card-h"><h2>本周 · 每天${NZ(N())}件</h2>${countSeg()}</div>
        <div class="week-grid">${days}</div>
        <div class="week-detail"><div class="wdh"><b>${sel === TODAY ? '今天' : `周${WEEK[sel]}`} · ${DATES[sel]} 日</b>${S.adjusted && sel > TODAY ? '<span class="chip accent">已按新安排</span>' : ''}</div><ol>${detail}</ol></div>
      </article>
      <article class="card heat b-heat" data-key="heat" style="--i:9">
        <div class="card-h"><h2>坚持记录</h2><span class="muted small">前 ${weeksN} 周 · 每格一天</span></div>
        <div class="heat-wrap"><div class="heat-rows">${WEEK.map(w => `<span>${w}</span>`).join('')}</div><div class="heat-grid">${heatCols}</div></div>
        <div class="heat-cap"><span>少</span><i class="l0"></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><span>多</span><em>休息日不算中断</em></div>
      </article>
    </div>
  </section>`;
}

function bigChart(pts, m) {
  const W = 720, H = 260, PL = 40, PR = 24, PT = 24, PB = 34;
  const vals = pts.map(p => p[1]), vmax = Math.max(...vals);
  const showT = m.target <= vmax * 1.6;
  const nice = v => { const p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p; };
  const top = nice(((showT ? Math.max(m.target, vmax) : vmax) * 1.1 || 1) / 4) * 4;
  const x = i => PL + i * (W - PL - PR) / Math.max(1, pts.length - 1), y = v => PT + (H - PT - PB) * (1 - v / top);
  const P = pts.map((p, i) => [x(i), y(p[1])]);
  const line = smooth(P), base = H - PB;
  const isDec = (top / 4) % 1 !== 0;
  const grid = [0, .25, .5, .75, 1].map(k => { const v = top * k, yy = y(v); return `<line x1="${PL}" x2="${W - PR}" y1="${yy}" y2="${yy}" class="gl"/><text x="${PL - 10}" y="${yy + 4}" text-anchor="end" class="gt">${isDec ? v.toFixed(1) : Math.round(v)}</text>`; }).join('');
  const data = JSON.stringify(pts.map((p, i) => [+P[i][0].toFixed(1), +P[i][1].toFixed(1), p[0], p[1]]));
  return `<div class="chart-wrap" data-chart data-unit="${esc(m.unit)}" data-w="${W}" data-pts='${data}'>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(m.name)}变化，最近一次 ${vals[vals.length - 1]} ${esc(m.unit)}">
      ${grid}
      ${showT ? `<line x1="${PL}" x2="${W - PR}" y1="${y(m.target)}" y2="${y(m.target)}" class="target"/><text x="${W - PR}" y="${y(m.target) - 8}" text-anchor="end" class="tt">目标 ${m.target} ${esc(m.unit)}</text>` : ''}
      <path d="${line} L${P[P.length - 1][0]} ${base} L${PL} ${base}Z" fill="url(#areaGrad)" class="area"/>
      <path class="draw" pathLength="1" d="${line}" fill="none" stroke="url(#lineGrad)" stroke-width="3" stroke-linecap="round"/>
      ${P.map((q, i) => `<circle cx="${q[0]}" cy="${q[1]}" r="${i === P.length - 1 ? 6 : 4}" class="pt ${i === P.length - 1 ? 'last' : ''}" style="--d:${i}"/>`).join('')}
      ${pts.map((p, i) => `<text x="${P[i][0]}" y="${H - 10}" text-anchor="middle" class="gt">${esc(p[0])}</text>`).join('')}
      <line class="cx-line" x1="0" x2="0" y1="${PT}" y2="${base}"/><circle class="cx-dot" r="7" cx="-20" cy="-20"/>
    </svg>
    <div class="chart-tip" aria-hidden="true"></div>
    ${showT ? '' : `<span class="chart-goal">${I.flag}目标 ${m.target} ${esc(m.unit)} · 在更高处</span>`}
  </div>`;
}

/* ---------- 伙伴 ---------- */
const greetLine = c => S.live ? c.lines.hello(USER) : c.lines.greet(USER);
function seedChat() { if (!S.chat) S.chat = [{ f: 'c', t: greetLine(C()), src: S.live ? '角色开场' : '角色开场 · 演示' }]; }
/* ---------- 回顾：便当格 ----------
   主卡是这周的“天际线”：7 天的柱子依次升起，天空亮度跟着完成率。
   待确认的调整是整页唯一发光的卡；发现和周记逐字浮现。 */
function pageReview() {
  const g = G(), c = C(), ws = weekStates().slice(0, TODAY + 1), r = g.review, stg = curStage();
  const flat = ws.flat(), planned = flat.filter(x => x !== 'rest' && x !== 'plan').length;
  const doneN = flat.filter(x => x === 'done').length, partN = flat.filter(x => x === 'part').length;
  const full = ws.filter(d => d.every(x => x === 'done')).length;
  const pct = Math.round(doneN / Math.max(1, planned) * 100);
  const letters = {
    zhixia: `这周你有 ${full} 天把三件都做完了。没完成的那几次都卡在同一个原因上——下周我们绕过它，不硬冲。`,
    yanchuan: `本周 ${full} 天三件全部完成，行动完成率 ${pct}%。缺口集中在同一类情况，调整一个变量即可，不必改整体计划。`,
    cheng: `这一周辛苦了。${full} 天三件都完成，没做完的日子你也如实记下了，这很不容易。下周对自己温柔一点。`,
    yubai: `本周战报：${full} 天全勤，其余几天被现实偷袭。问题不大，下周给现实留点余地。`,
  };
  const isWeek = S.live || S.reviewSeg === 'week';
  const hasInsight = !!r.finding, letter = S.live ? r.letter : letters[c.id] || `这周你有 ${full} 天把三件都做完了，其余的日子也如实记下了。下周我们照着节奏来，不硬冲。`;
  const aiTag = S.live ? (r.source === 'mock' ? 'AI 演示模式' : 'AI 观察') : 'AI 观察 · 演示';
  const bigV = isWeek ? doneN : 31, bigT = isWeek ? planned : 39;
  const busy = UI.busy === 'review';
  // 天际线：每天一根柱子，柱子里每一格是一件事
  const sky7 = WEEK.map((w, i) => {
    const d = ws[i];
    return `<div class="sk-col ${i === TODAY ? 'today' : ''} ${!d ? 'future' : ''}" style="--d:${i}">
      <div class="sk-stack">${(d || G().tasks.map(() => 'plan')).map(x => `<i class="dk ${x}"></i>`).join('')}</div><span>${i === TODAY ? '今' : w}</span></div>`;
  }).join('');
  return `<section class="page review" data-key="p-review">
    <header class="page-h">
      <div><div class="eyebrow">第 ${g.week} 周 · ${CAL.weekLabel}</div><h1>回顾</h1></div>
      ${S.live ? (hasInsight && !S.adopted ? `<button class="btn ghost" data-a="reviewGen" ${busy ? 'disabled' : ''}>${I.reset}${busy ? '生成中…' : '重新生成'}</button>` : '')
        : `<div class="seg" style="--i:${isWeek ? 0 : 1};--n:2"><i class="seg-ind"></i><button class="${isWeek ? 'on' : ''}" data-a="rseg" data-v="week">本周</button><button class="${!isWeek ? 'on' : ''}" data-a="rseg" data-v="stage">当前阶段</button></div>`}
    </header>

    <div class="bento review-bento">
      <article class="rv-hero b-rhero ${busy ? 'scan' : ''}" data-key="rhero-${S.reviewSeg}" data-tilt style="--i:0">
        ${sky(.12 + pct / 100 * .8)}
        <div class="rh-in">
          <div class="rh-l">
            <span class="glass">${I.review}${isWeek ? '本周完成的行动 · 截至今天' : `阶段 ${stg.n}「${esc(stg.title)}」至今`}</span>
            <div class="rh-v"><b class="num" data-count="${bigV}" data-from0>${bigV}</b><small>/ ${bigT} 件</small></div>
            <p>${isWeek ? `三件全完成 ${full} 天 · 部分完成 ${partN} 件` : `第 ${stg.day} 天 / ${stg.days} 天 · 有行动的日子 12 / 13 天`}</p>
            <div class="rh-bars">${r.perTask.map((p, i) => `<div class="rh-bar" style="--d:${i}"><div class="br-t"><span>${esc(p[0])}</span><b class="num">${p[1]} / ${p[2]} 天</b></div><div class="bar"><i style="width:${(p[1] / p[2] * 100).toFixed(1)}%"></i></div></div>`).join('')}</div>
          </div>
          ${isWeek ? `<div class="skyline" aria-label="本周每天的完成情况">${sky7}<i class="sk-scan" aria-hidden="true"></i></div>` : ''}
        </div>
      </article>
      <article class="card res-card b-rres" data-key="res" style="--i:1">
        <span class="eyebrow">结果变化 · 你记录的</span>
        <div class="rc-ic">${I.trend}</div>
        <p class="rc-t">${r.result ? esc(r.result) : '还没有两次以上的结果记录，暂时看不出变化'}</p>
        ${spark(metricPoints(), 300, 80)}
        <small class="muted">行动完成率不等于结果；这里只展示你如实记录的结果</small>
      </article>

      ${hasInsight ? `<article class="card insight b-insight ${S.adopted ? 'is-adopted' : 'glowing'}" data-key="insight" style="--i:2"><i class="glow" aria-hidden="true"><b></b></i>
        <div class="in-l">
          <div class="in-k"><span class="eyebrow">${I.spark}这周的一个发现</span><span class="chip demo">${aiTag}</span></div>
          <p class="in-t" data-key="fd-${hashStr(r.finding)}">${speakHTML(r.finding, { delay: 450, total: 1500 })}</p>
        </div>
        <div class="in-r">
          <span class="eyebrow">建议调整 · 从下周起</span>
          <p class="in-s">${esc(r.change)}</p>
          ${S.adopted ? `<div class="applied">${I.check}<span>已加入下周计划，历史记录不变</span><button class="link" data-a="adopt" data-v="0">撤销</button></div>`
            : `<div class="acts"><button class="btn go" data-a="adopt" data-v="1">${I.check}采纳</button><button class="btn ghost" data-a="toast" data-v="好，保持原计划。">暂不</button></div>`}
        </div>
      </article>` : `<article class="card insight-empty b-insight ${busy ? 'busy' : 'glowing'}" data-key="insight-empty" style="--i:2"><i class="glow" aria-hidden="true"><b></b></i>
        <span class="ie-ic">${I.spark}</span>
        <div><h3>${busy ? `${c.name}正在读你这周的记录…` : '生成本周回顾'}</h3><p>${c.name}会读这周每天三件事的记录，给出一个发现、一个可以确认的调整，再写一段周记。调整确认后才生效，只影响下周起的安排。</p></div>
        <button class="btn go" data-a="reviewGen" ${busy ? 'disabled' : ''}>${I.spark}${busy ? '正在读你的记录…' : '生成回顾'}</button>
        <i class="ie-scan" aria-hidden="true"></i>
      </article>`}

      ${letter ? `<article class="card letter b-letter" data-key="letter-${c.id}-${hashStr(letter)}" style="--i:3">
        <div class="lt-q">${I.quote}</div>
        <p>${speakHTML(letter, { delay: 600, total: 2400 })}</p>
        <div class="lt-sig"><span class="av-wrap">${av(c, 36)}</span><div><b>${c.name}的周记</b><small>${S.live ? (r.source === 'mock' ? '按本周记录编排 · AI 演示模式' : '按本周记录生成') : '按本周记录编排 · 演示'}</small></div></div>
      </article>` : ''}
      ${pastCard(4, !letter)}
    </div>
  </section>`;
}
