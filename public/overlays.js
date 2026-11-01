/* Day UP V3 · 浮层：抽屉、专注计时、命令面板、提示 */
'use strict';

function layers() {
  let out = '';
  if (UI.sheet) {
    const sh = UI.sheet;
    out += `<div class="scrim ${sh.out ? 'out' : ''}" data-a="close" data-key="scrim"></div>
      <aside class="drawer ${sh.out ? 'out' : ''}" role="dialog" aria-modal="true" aria-label="${esc(sh.label || '详情')}" data-key="sheet-${sh.key}"><div class="grab" aria-hidden="true"></div>
        <div class="sh-body" data-key="sb-${sh.type}-${sh.step}">${sheetBody()}</div></aside>`;
  }
  if (UI.focus && !UI.focus.min) out += focusView();
  if (UI.palette) out += paletteView();
  if (UI.cast && S.view !== 'onboard') out += castView();
  return out;
}

const head = (eyebrow, title) => `<div class="sh-h"><div><div class="eyebrow">${eyebrow}</div><h3>${title}</h3></div><button class="icon-btn" data-a="close" aria-label="关闭">${I.x}</button></div>`;
const chipBtns = (opts, cur, action, k = '') => `<div class="chips">${opts.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<button class="chip-btn ${String(cur) === String(v) ? 'on' : ''}" data-a="${action}" data-v="${v}" ${k ? `data-k="${k}"` : ''}>${l}</button>`; }).join('')}</div>`;

function sheetBody() {
  const sh = UI.sheet, c = C();
  if (sh.type === 'week') return weekSheet(sh);
  if (sh.type === 'task') {
    const t = T(sh.id), stg = curStage();
    let ctrl = '';
    if (t.kind === 'duration' || t.kind === 'count') {
      const stp = t.kind === 'duration' ? 5 : t.target > 10 ? 5 : 1;
      ctrl = `<div class="box"><div class="bl">已完成</div>
        <div class="stepper"><button data-a="adj" data-v="-${stp}" aria-label="减少">${I.minus}</button>
          <div class="sv"><b class="num" data-count="${t.progress}">${t.progress}</b><span>/ ${t.target} ${t.unit}</span></div>
          <button data-a="adj" data-v="${stp}" aria-label="增加">${I.plus}</button></div>
        <div class="bar"><i style="width:${(frac(t) * 100).toFixed(1)}%"></i></div>
        <div class="chips center"><button class="chip-btn" data-a="adj" data-v="full">全部完成</button><button class="chip-btn" data-a="adj" data-v="zero">清零</button></div></div>
        ${t.kind === 'duration' && !done(t) ? `<button class="btn primary block" data-a="startTask" data-v="${t.id}">${I.play}开始专注计时</button>` : ''}`;
    } else ctrl = `<div class="box"><div class="bl">今天的情况</div>${chipBtns([['1', '完成了'], ['0.5', '完成一部分'], ['0', '还没做']], t.progress, 'set')}</div>`;
    sh.label = t.title;
    return `${head(`第 ${t.idx} 件 · 阶段 ${stg.n}「${esc(stg.title)}」`, esc(t.title))}
      <div class="box"><div class="bl">为什么做</div><p class="bt">${esc(t.why)}</p></div>
      ${ctrl}
      ${t.hasLight ? `<div class="box row"><div class="tr-b"><b>改成轻量版</b><small>${esc(G().tasks.find(x => x.id === t.id).light.title)} · 保持节奏，不算中断</small></div>
        <button class="switch ${t.light ? 'on' : ''}" data-a="light" role="switch" aria-checked="${t.light}" aria-label="轻量版"><i></i></button></div>` : ''}
      <div class="fld"><div class="fld-h"><span>记一句（可选）</span>${safeBadge()}<span style="flex:1"></span>${Voice.button('note')}</div><textarea rows="2" data-in="note" placeholder="${Voice.active() === 'note' ? '在听，说吧…' : '比如：加班到 9 点，只走了 10 分钟'}">${esc(t.note)}</textarea></div>
      <div class="sh-foot"><button class="btn ghost" data-a="stuck">${I.chat}卡住了？问${c.name}</button><button class="btn primary" data-a="close">完成</button></div>
      <button class="link center" data-a="skipTask">${t.skip ? '恢复这件事' : '今天跳过这件（不记欠账）'}</button>`;
  }
  if (sh.type === 'notify') return notifySheet(sh);
  if (sh.type === 'buddy') {
    sh.label = '伙伴档案';
    const b = S.bond || DEMO_BOND, mood = allDone() ? 'happy' : S.mode === 'rest' || S.mode === 'light' ? 'concern' : 'default';
    return `${head('伙伴', `${esc(c.name)}的档案`)}<div class="buddy-sheet">${buddySide(c, b, mood)}</div>`;
  }
  if (sh.type === 'state') {
    sh.label = '今天的状态';
    const opts = [
      ['normal', I.sun, '正常推进', '按原计划完成今天的事'],
      ['light', I.feather, '都换成轻量版', G().tasks.filter(t => t.light).map(t => t.light.title).join('、') || '保留动作，减少量'],
      ['one', I.one, '只做最重要的一件', `只保留「${G().tasks[0].title}」，其余今天跳过，不记欠账`],
      ['rest', I.moon, '今天休息', '休息日不算中断，阶段进度不变'],
    ];
    return `${head('不用硬撑', '今天的状态怎么样？')}
      <div class="options">${opts.map((o, i) => `<button class="option ${S.mode === o[0] ? 'sel' : ''}" style="--d:${i}" data-a="mode" data-v="${o[0]}"><span class="op-ic">${o[1]}</span><span class="op-b"><b>${o[2]}</b><small>${esc(o[3])}</small></span><span class="op-ck">${I.check}</span></button>`).join('')}</div>
      <p class="sh-note">调整只影响今天。已经记录的进度会保留，可以随时恢复。</p>`;
  }
  if (sh.type === 'result') {
    const m = G().metric, pts = metricPoints();
    sh.label = '记录结果';
    return `${head('长期结果 · 和行动分开记录', `记录「${esc(m.name)}」`)}
      <div class="box big-in"><div class="bl">本次结果</div><div class="bi"><input inputmode="decimal" data-in="rval" value="${esc(sh.val || '')}" placeholder="${pts[pts.length - 1][1]}" aria-label="结果数值"><span>${m.unit}</span></div>
        <small class="muted">上一次：${pts[pts.length - 1][1]} ${m.unit}（${pts[pts.length - 1][0]}）· 目标 ${m.target} ${m.unit}</small></div>
      <div class="fld"><span>怎么测的（可选）</span><input data-in="rnote" placeholder="比如：公园环线，配速 7′30″"></div>
      <p class="sh-note">结果只由你填写。今天完成了几件事，不会自动换算成结果。</p>
      <div class="sh-foot"><button class="btn ghost" data-a="close">取消</button><button class="btn primary" data-a="saveResult" ${sh.val && !isNaN(+sh.val) ? '' : 'disabled'}>保存结果</button></div>`;
  }
  if (sh.type === 'stage') {
    const g = G(), stg = curStage();
    sh.label = '阶段验收';
    if (sh.step === 2 && !g.nextStage) return `${head(`阶段 ${stg.n} 已达成`, '这是最后一个阶段')}
        <div class="stage-win"><span class="sw-ic">${I.flag}</span><div><small>全部阶段</small><b>走完了整条路线</b><p>长期结果仍以你记录的「${esc(g.metric.name)}」为准。</p></div></div>
        <div class="sh-foot"><button class="btn ghost" data-a="close">再练一段</button><button class="btn primary" data-a="stageConfirm">确认达成</button></div>`;
    if (sh.step === 2) {
      const n = g.nextStage;
      const say = { yanchuan: '强度提升约 20%，仍在你每天可用时间内。', cheng: '你做到了。下一段我们慢慢来。', yubai: '升级了。新地图，新怪，老玩家。' }[c.id] || '升级！下一段更有意思了。';
      return `${head(`阶段 ${stg.n} 已达成`, '下一阶段预览')}
        <div class="stage-win"><span class="sw-ic">${I.flag}</span><div><small>阶段 ${stg.n + 1}</small><b>${esc(n.title)}</b><p>验收：${esc(n.criterion)}</p></div></div>
        <div class="box"><div class="bl">新的每天安排</div>${n.tasks.map((x, i) => `<div class="p3 sm"><i>${i + 1}</i><div><b>${esc(x)}</b></div></div>`).join('')}</div>
        <div class="box row"><span class="av-wrap">${av(c, 34)}</span><p class="bt">${say}</p></div>
        <div class="sh-foot"><button class="btn ghost" data-a="close">再练一段</button><button class="btn primary" data-a="stageConfirm">确认进入</button></div>
        <p class="sh-note center">确认后从明天起生效，今天的安排不变</p>`;
    }
    const pain = sh.feel === '有疼痛';
    return `${head(`阶段 ${stg.n} · 第 ${stg.day} 天`, `提交「${esc(stg.title)}」的成果`)}
      <div class="box"><div class="bl">验收标准</div><p class="bt">${esc(stg.criterion)}</p></div>
      <div class="fld"><span>你的实际成果</span><textarea rows="2" data-in="sres" placeholder="比如：10 月 29 日连续慢跑 21 分钟">${esc(sh.res || '')}</textarea></div>
      ${S.goalId === 'run10k' ? `<div class="fld"><span>第二天身体感觉</span>${chipBtns(['无不适', '轻微酸痛', '有疼痛'], sh.feel, 'feel')}</div>
        ${pain ? `<div class="banner warn">${I.heart}<span>有疼痛时建议先别升级强度，休息几天或咨询专业人士后再提交。</span></div>` : ''}` : ''}
      <p class="sh-note">阶段只由你确认达成；到期或打卡满次数都不会自动通过。</p>
      <div class="sh-foot"><button class="btn primary block" data-a="stageNext" ${sh.res && !pain ? '' : 'disabled'}>确认达成，看下一阶段${I.arrow}</button></div>`;
  }
  if (sh.type === 'adjust') {
    sh.label = '调整计划';
    if (sh.step === 2 && S.live && sh.change) {
      const tpl = G().tasks;
      return `${head('变更预览', '从下周一起这样调整')}
        <div class="box"><div class="bl">你说的</div><p class="bt">“${esc(sh.text)}”</p></div>
        <div class="diff"><div class="df-k"><span class="eyebrow">建议调整</span><span class="chip demo">${sh.src === 'mock' ? 'AI 演示模式' : 'AI 建议'}</span></div>
          <p class="bt" style="margin:0 0 8px">${esc(sh.change.summary)}</p>
          ${sh.change.edits.map(e => `<div class="df-row minus"><i>−</i>${esc(tpl[e.slot - 1] ? tpl[e.slot - 1].title : `第 ${e.slot} 件`)}（${e.weekdays.map(d => '周' + WEEK[d]).join('、')}）</div><div class="df-row plus"><i>+</i>${esc(e.title)}${e.kind === 'check' ? '' : ` · ${e.target} ${esc(e.unit)}`}</div>`).join('')}</div>
        <div class="box"><div class="bl">不会改变</div><p class="bt muted">长期结果、当前阶段的验收标准、已经发生的记录</p></div>
        <div class="sh-foot"><button class="btn ghost" data-a="close">取消</button><button class="btn primary" data-a="adjustApply" ${UI.busy === 'adjust' ? 'disabled' : ''}>应用调整</button></div>`;
    }
    if (sh.step === 2) {
      const r = G().review;
      return `${head('变更预览', '从下周一起这样调整')}
        <div class="box"><div class="bl">你说的</div><p class="bt">“${esc(sh.text)}”</p></div>
        <div class="diff"><div class="df-k"><span class="eyebrow">建议调整</span><span class="chip demo">演示 · 未接入 AI</span></div>
          <div class="df-row minus"><i>−</i>${esc(G().weekPlan[2][0])}（周三、周五）</div><div class="df-row plus"><i>+</i>${esc(r.change)}</div></div>
        <div class="box"><div class="bl">不会改变</div><p class="bt muted">长期结果、当前阶段的验收标准、已经发生的记录</p></div>
        <div class="sh-foot"><button class="btn ghost" data-a="close">取消</button><button class="btn primary" data-a="adjustApply">应用调整</button></div>`;
    }
    if (sh.step === 1.5) return `${head('调整计划', '正在生成变更…')}<div class="gen-list in-sheet">${['对照你的记录与可用时间', '找出受影响的天', '生成最小改动'].map((x, i) => `<div class="gen-row ${i === 0 ? 'doing' : ''}" style="--d:${i}"><span class="gi"></span>${x}</div>`).join('')}</div>`;
    return `${head('调整计划', '哪里不合适？')}
      <p class="sh-note top">用一句话说，${c.name}会给出具体改动，你确认后才生效。</p>
      <div class="fld"><textarea rows="3" data-in="atext" placeholder="比如：周三周五总加班，那两天只有 10 分钟" aria-label="调整意见">${esc(sh.text || '')}</textarea></div>
      ${chipBtns(['周三周五常加班', '工作日只有 20 分钟', '这周出差三天'], sh.text, 'atext')}
      <div class="sh-foot"><button class="btn primary block" data-a="adjustGen" ${sh.text ? '' : 'disabled'}>${I.spark}生成调整</button></div>`;
  }
  return '';
}

/* ---------- 专注计时：计时推进，天色同步变亮 ----------
   伙伴在开始、过半、最后一分钟各说一句（可以关掉）；“先做 2 分钟”到点后问继续还是到这就好。 */
const cueOff = () => { try { return localStorage.getItem('du-cue') === '0'; } catch (e) { return false; } };
function focusCue(f, t, c, left, total, fin) {
  if (fin) return ['done', c.lines.done(t.title)];
  if (f.ask) return ['ask', '两分钟到了。想继续就接着来，到这就好也完全算数。'];
  if (f.two) return ['two', '就两分钟，做到哪算哪。开始了就是赢。'];
  if (left <= 60 && total > 120) return ['last', '最后一分钟，慢慢收个尾。'];
  if (f.el >= total / 2) return ['half', '过半了，按现在的节奏走就好。'];
  return ['start', c.voice.start];
}
function focusView() {
  const f = UI.focus, t = T(f.id), c = C();
  // 天色按整件的进度变亮：先做 2 分钟时只亮一点点
  const total = focusTotal(f), left = Math.max(0, total - f.el), fin = left === 0 && !f.two, p = Math.min(1, f.el / (t.target * 60));
  const mm = String(Math.floor(left / 60)).padStart(2, '0'), ss = String(Math.floor(left % 60)).padStart(2, '0');
  const r = 128, C0 = 2 * Math.PI * r;
  return `<div class="focus ${f.run && !fin ? 'running' : ''} ${fin ? 'fin' : ''} ${f.out ? 'out' : ''} ${f.vt ? 'no-in' : ''}" data-key="focus" role="dialog" aria-modal="true" aria-label="专注计时">
    ${sky(.08 + p * .92)}
    <header class="f-top"><button class="btn glass-btn sm" data-a="fCancel">${I.x}放弃</button><span class="f-k">第 ${t.idx} 件 · ${t.light ? '轻量版' : '原计划'}</span>
      <div class="f-act"><button class="btn glass-btn sm f-cue ${cueOff() ? '' : 'on'}" data-a="fCue" aria-pressed="${!cueOff()}" aria-label="伙伴提示">${I.chat}<span>提示${cueOff() ? '关' : '开'}</span></button>${fin || f.ask ? '' : `<button class="btn glass-btn sm" data-a="fMin" aria-label="收起到顶部，计时继续">${I.shrink}收起</button>`}${S.live ? '' : `<button class="btn glass-btn sm" data-a="fSpeed">${f.speed > 1 ? '恢复正常速度' : '演示：快进 ×60'}</button>`}</div></header>
    <div class="f-center">
      <small>${fin ? '完成' : f.ask ? '两分钟到了' : f.two ? '先做 2 分钟' : f.run ? '专注中' : '已暂停'}</small><h2>${esc(t.title)}</h2>
      <div class="f-ring"><svg viewBox="0 0 280 280" aria-hidden="true"><circle cx="140" cy="140" r="${r}" fill="none" stroke="rgba(255,255,255,.16)" stroke-width="4"/>
        <circle cx="140" cy="140" r="${r}" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-dasharray="${(C0 * p).toFixed(1)} ${C0.toFixed(1)}" transform="rotate(-90 140 140)" class="f-arc"/></svg>
        <div class="f-time"><b class="num">${fin ? '完成' : f.ask ? '2:00' : `${mm}:${ss}`}</b><span>${fin ? `${t.target} 分钟` : f.two ? `先做 2 分钟 · 整件 ${t.target} 分钟` : `已进行 ${Math.floor(f.el / 60)} 分钟 / ${t.target}`}</span></div></div>
      <div class="f-ctrl" data-key="fc-${f.ask ? 'ask' : fin ? 'fin' : 'run'}">${fin ? `<button class="btn light lg" data-a="fEnd">${I.check}记录并返回</button>`
        : f.ask ? `<button class="btn light lg" data-a="fGoOn">${I.play}继续，做完整件</button><button class="btn glass-btn lg" data-a="fEnd">到这就好</button>`
        : `<button class="btn glass-btn lg" data-a="fToggle">${f.run ? `${I.pause}暂停` : `${I.play}继续`}</button><button class="btn light lg" data-a="fEnd">结束并记录</button>`}</div>
    </div>
    ${(() => { const [ph, line] = focusCue(f, t, c, left, total, fin); return cueOff() && ph !== 'ask' ? '' : `<div class="f-buddy" data-key="fb-${ph}"><span class="av-wrap">${av(c, 32)}</span><p>${speakHTML(line, { delay: ph === 'start' ? 700 : 150 })}</p></div>`; })()}
  </div>`;
}

/* ---------- 命令面板 ---------- */
function commands() {
  const nt = nextTask(), c = C();
  const list = [
    ['前往', I.today, '今天', () => go('today')],
    ['前往', I.goal, '目标与阶段', () => go('goal')],
    ['前往', I.chat, `伙伴 · ${c.name}`, () => go('chat')],
    ['前往', I.review, '本周回顾', () => go('review')],
  ];
  if (nt) list.push(['今天', I.play, `开始下一件：${nt.title}`, () => { go('today'); startFocus(nt.id); }]);
  list.push(
    ['今天', I.feather, '状态不好：都换轻量版', () => { go('today'); ACTIONS.mode('light'); }],
    ['今天', I.moon, '把今天设为休息日', () => { go('today'); ACTIONS.mode('rest'); }],
    ['长线', I.trend, '记录长期结果', () => openSheet('result')],
    ['长线', I.flag, '提交阶段成果', () => { go('goal'); openSheet('stage'); }],
    ['长线', I.sliders, '一句话调整计划', () => { go('goal'); openSheet('adjust'); }],
    ...(S.live ? [] : [
      ['演示节律', I.sun, '演示：早安签到', () => demoRhythmShow('morning')],
      ['演示节律', I.moon, '演示：晚间收尾', () => demoRhythmShow('wrapup')],
      ['演示节律', I.heart, '演示：离开几天后回来', () => demoRhythmShow('short')],
      ['演示节律', I.heart, '演示：离开一周多后回来', () => demoRhythmShow('mid')],
      ['演示节律', I.heart, '演示：离开两周以上后回来', () => demoRhythmShow('long')],
    ]),
    ...(S.live ? [] : EX.filter(e => e[0] !== S.goalId).map(e => ['示例目标', I[e[1]], `切换示例：${e[2]}`, () => switchGoal(e[0])])),
    ...D.companions.filter(x => x.id !== S.companionId).map(x => ['伙伴', `<span class="pal-av">${av(x, 20)}</span>`, `换成伙伴：${x.name} · ${x.tag}`, () => { setBuddy(x.id); toast(`${x.name}：${x.voice.start}`, x); }]),
    ['外观', isDark() ? I.sun : I.moon, isDark() ? '切换到浅色' : '切换到深色', () => switchTheme(isDark() ? 'light' : 'dark', innerWidth / 2, 80)],
    ['目标', I.spark, S.live ? '制定一个新目标（当前目标会归档）' : '重新走一遍建目标流程', () => ACTIONS.obStart()],
    ...(S.live ? [['账号', I.bell, '通知设置', () => openSheet('notify')]] : []),
    ...(S.live ? [['账号', I.back, `退出登录 · ${ME ? ME.email : ''}`, () => ACTIONS.logout()]] : [['演示', I.reset, '重置演示数据', () => ACTIONS.reset()], ['账号', I.arrow, '登录 / 注册', () => ACTIONS.auth()]]),
    ['演示', I.back, '回到介绍页', () => ACTIONS.landing()],
  );
  return list;
}
function paletteItems() {
  const q = (UI.palette.q || '').trim().toLowerCase();
  return commands().filter(x => !q || (x[0] + x[2]).toLowerCase().includes(q));
}
function paletteView() {
  const items = paletteItems(), sel = Math.min(UI.palette.i, Math.max(0, items.length - 1));
  let g = '', html = '';
  items.forEach((x, i) => {
    if (x[0] !== g) { g = x[0]; html += `<div class="pal-g">${g}</div>`; }
    html += `<button class="pal-i ${i === sel ? 'on' : ''}" data-a="palRun" data-v="${i}" role="option" aria-selected="${i === sel}">${x[1]}<span>${esc(x[2])}</span>${i === sel ? `<kbd>↵</kbd>` : ''}</button>`;
  });
  return `<div class="pal-scrim ${UI.palette.out ? 'out' : ''}" data-a="palClose" data-key="pal-scrim"></div>
    <div class="palette ${UI.palette.out ? 'out' : ''}" role="dialog" aria-label="命令面板" data-key="palette">
      <div class="pal-in">${I.search}<input id="palq" data-in="palq" value="${esc(UI.palette.q)}" placeholder="搜索页面、操作、示例或伙伴…" autocomplete="off" aria-label="搜索命令"><kbd>esc</kbd></div>
      <div class="pal-list" role="listbox">${html || '<div class="pal-empty">没有匹配的操作</div>'}</div>
      <div class="pal-foot"><span><kbd>↑</kbd><kbd>↓</kbd>选择</span><span><kbd>↵</kbd>执行</span><span><kbd>⌘</kbd><kbd>K</kbd>随时打开</span></div>
    </div>`;
}

/* ---------- 提示：统一交给晨光岛 ---------- */
/** c：伙伴对象（用伙伴头像）、'err'（出错）或空；undo：撤销用的快照。 */
function toast(t, c = null, undo = null) {
  island.show({ kind: c === 'err' ? 'err' : c ? 'buddy' : 'info', text: t, companion: c && c !== 'err' ? c : null, undo });
  render();
}
