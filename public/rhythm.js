/* Day UP V3.1 · 每天的节律与几处产品细节
   - 早安签到：问一句精力和时间，只给建议、不自动改安排；连续跳过 3 天只留一个小入口。
   - 晚间收尾：伙伴的话引用今天的真实记录，可以留一句话（支持语音），并预告明天第一件。
   - 断档回归：按离开多久分三档给出选项，卡片里不出现落下了几天；第一件完成时有一个“又一起出发了”。
   - 伙伴消息的“不喜欢 / 举报”，安全提示的独立样式，往期回顾列表。
   - 埋点：只上报白名单里的事件名和很短的标签，不带用户写下的内容。
   登录后以服务器返回的 S.rhythm 为准；示例模式在本机模拟同样的流程，不发请求。 */
'use strict';

/* ---------- 埋点 ---------- */
function anonId() {
  try { let a = localStorage.getItem('du-anon'); if (!a) { a = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => (b % 36).toString(36)).join(''); localStorage.setItem('du-anon', a); } return a; } catch (e) { return 'anon000000'; }
}
function track(name, props = {}) {
  if (!/^https?:$/.test(location.protocol)) return;
  fetch('/api/events', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, props, anon: anonId() }), keepalive: true }).catch(() => {});
}

/* ---------- 节律的当前视图 ---------- */
const ENERGY = [['full', '满格'], ['ok', '还行'], ['low', '没电']];
const TIMEB = [['more', '比平时多'], ['same', '差不多'], ['less', '比平时少']];
const BACK = {
  short: { title: '欢迎回来', text: '先不看计划表。今天从最容易的一件开始，就算重新接上了。', opts: ['restart_day', 'restart_week', 'dismiss'] },
  mid: { title: '回来就好', text: '节奏断一阵很正常。选一个你现在愿意的方式，计划跟着你调整。', opts: ['restart_week', 'restart_day', 'extend', 'dismiss'] },
  long: { title: '好久不见', text: '先别急着追进度。想接着走这条路，还是换个方向？怎么选都可以。', opts: ['restart_week', 'extend', 'new_goal', 'dismiss'] },
};
const BACK_OPT = {
  restart_day: ['one', '今天只做最容易的一件', '其余跳过，不记欠账'],
  restart_week: ['feather', '接下来三天轻一点', '每天两件、都用轻量版，当前阶段顺延'],
  extend: ['calendar', '整体往后顺延', '阶段和截止日期一起后移，不用补'],
  new_goal: ['spark', '换个目标重新开始', '当前目标会归档，记录都保留'],
  dismiss: ['play', '按原计划继续', '今天的安排不变'],
};
const demoRhythm = () => ({ back: null, morning: { done: false, energy: null, time: null, advice: null, compact: false }, wrapup: { done: false, note: '' }, backChoice: null, restart: null, quiet: false, force: null });
/** 示例模式按本机时间算出该显示哪张卡；登录后直接用服务器的结果 */
function RH() {
  if (S.live) return S.rhythm || null;
  const r = S.rhythm || (S.rhythm = demoRhythm()), h = CAL.hour, rest = S.mode === 'rest';
  const next = TODAY < 6 ? dayPlan(TODAY + 1)[0] : null;
  return {
    ...r,
    morning: { ...r.morning, show: !r.back && !r.morning.done && !rest && (r.force === 'morning' || (h >= 5 && h < 21)) },
    wrapup: { ...r.wrapup, show: !r.back && !r.wrapup.done && r.force !== 'morning' && (h >= 21 || allDone() || r.force === 'wrapup'), tomorrow: next },
  };
}
const adviceOf = (e, t) => e === 'low' || t === 'less' ? 'light' : e === 'full' && t === 'more' ? 'extra' : null;

/* ---------- 今天页顶部的节律卡 ---------- */
function rhythmCard() {
  const r = RH(); if (!r) return '';
  const c = C(), m = UI.rh || (UI.rh = {});
  if (r.back) {
    const b = BACK[r.back.tier] || BACK.short;
    if (UI.backSeen !== r.back.tier) { UI.backSeen = r.back.tier; track('back_shown', { tier: r.back.tier }); }
    return `<article class="card rh-card rh-back glowing" data-key="rh-back"><i class="glow" aria-hidden="true"><b></b></i>
      <div class="rh-h"><span class="av-wrap live">${av(c, 44)}</span><div><span class="eyebrow">${esc(c.name)} · ${b.title}</span>
        <p class="rh-say">${speakHTML(b.text, { delay: 200, total: 1200 })}</p></div></div>
      <div class="rh-opts">${b.opts.map((k, i) => { const o = BACK_OPT[k]; return `<button class="rh-opt ${i === 0 ? 'first' : ''}" style="--d:${i}" data-a="rhBack" data-v="${k}" ${m.busy ? 'disabled' : ''}>
        <span class="ro-ic">${I[o[0]]}</span><span class="ro-b"><b>${o[1]}</b><small>${o[2]}</small></span>${I.chev}</button>`; }).join('')}</div>
      <p class="rh-foot">${I.heart}选哪个都不算失败。不选也可以，直接开始今天的事。</p>
    </article>`;
  }
  let out = '';
  const mo = r.morning;
  if (mo.show && (!mo.compact || m.open)) {
    const pick = (k, list) => `<div class="rh-row"><span>${k === 'energy' ? '精力' : '时间'}</span><div class="rh-chips" role="group" aria-label="${k === 'energy' ? '今天的精力' : '今天的时间'}">${list.map(o => `<button class="chip-btn ${m[k] === o[0] ? 'on' : ''}" data-a="rhPick" data-v="${k}:${o[0]}" aria-pressed="${m[k] === o[0]}">${o[1]}</button>`).join('')}</div></div>`;
    out += `<article class="card rh-card rh-morning" data-key="rh-morning">
      <div class="rh-h"><span class="av-wrap live">${av(c, 40)}</span><div><span class="eyebrow">${I.sun}早安签到 · 10 秒</span><p class="rh-say">${esc(c.lines.greet(USER).split('\n')[0])}</p></div>
        <button class="link rh-skip" data-a="rhSkip">今天跳过</button></div>
      <div class="rh-pick">${pick('energy', ENERGY)}${pick('time', TIMEB)}</div>
      <div class="rh-act"><button class="btn sm primary" data-a="rhCheckin" ${m.energy && m.time && !m.busy ? '' : 'disabled'}>${I.check}好了</button></div>
    </article>`;
  } else if (mo.show && mo.compact) out += `<button class="rh-mini" data-a="rhOpen" data-key="rh-mini">${I.sun}早安签到<small>想说的时候再点</small></button>`;
  // 签到之后的建议：只建议，改不改由用户点
  if (mo.done && mo.advice && !m.adv && !(mo.advice === 'light' && S.mode !== 'normal')) {
    out += mo.advice === 'light'
      ? `<div class="banner rh-adv" data-key="rh-adv">${I.feather}<span>今天电量不多。<b>换成轻量版也算数</b>，要换吗？</span><button class="btn xs primary" data-a="rhAdv" data-v="light">换成轻量版</button><button class="btn xs ghost" data-a="rhAdv" data-v="keep">按原计划</button></div>`
      : `<div class="banner rh-adv ok" data-key="rh-adv">${I.spark}<span>状态不错。想多做一点就多做，<b>不算进计划</b>，明天也不会加量。</span><button class="btn xs ghost" data-a="rhAdv" data-v="keep">好</button></div>`;
  }
  if (r.restart && !m.restartHide) out += `<div class="banner rh-adv" data-key="rh-restart">${I.feather}<span>回归节奏中：这几天每天两件、都用轻量版，到 ${esc(r.restart.until.slice(5).replace('-', '/'))} 恢复原计划。</span><button class="btn xs ghost" data-a="rhAdv" data-v="restart">知道了</button></div>`;
  const w = r.wrapup;
  if (w.show) {
    const a = active(), dn = a.filter(done);
    out += `<article class="card rh-card rh-wrap" data-key="rh-wrap">
      <div class="rh-wrap-sky" aria-hidden="true"></div>
      <div class="rh-h"><span class="av-wrap live">${av(c, 40)}</span><div><span class="eyebrow">${I.moon}晚间收尾</span>
        <p class="rh-say">${S.mode === 'rest' ? '今天是休息日。睡前和我说一句就好。' : `今天完成了 <b class="num">${dn.length}/${a.length}</b> 件${dn.length ? `，「${esc(dn[0].title)}」也在里面` : ''}。没做完的不记欠账。`}</p></div></div>
      <div class="rh-note"><div class="fld-h"><span>想对今天说一句吗？<em>可选 · 只有你和${esc(c.name)}看得到</em></span>${Voice.button('wnote')}</div>
        <textarea data-in="wnote" rows="2" maxlength="200" placeholder="${Voice.active() === 'wnote' ? '在听，说吧…' : '比如：今天加班，跑步挪到明天'}">${esc(m.note || '')}</textarea></div>
      <div class="rh-act">${w.tomorrow ? `<span class="rh-tmr">${I.calendar}明天第一件<b>「${esc(w.tomorrow)}」</b></span>` : '<span></span>'}<button class="btn sm primary" data-a="rhWrap" ${m.busy ? 'disabled' : ''}>${I.moon}收尾</button></div>
    </article>`;
  } else if (w.done) {
    const line = (S.chat || []).filter(x => x.kind === 'wrapup' && x.t).pop();
    out += `<div class="rh-done" data-key="rh-done">${I.moon}<span><b>今天已收尾</b>${line ? `${esc(line.t.split(/\n+/)[0])}` : ''}</span>${w.tomorrow ? `<em>明天第一件「${esc(w.tomorrow)}」</em>` : ''}</div>`;
  }
  return out;
}

/** 命令面板里的演示入口：把示例数据摆成对应的场景 */
function demoRhythmShow(k) {
  if (S.live) return;
  S = fresh(S.goalId === 'live' ? 'run10k' : S.goalId, 'app'); UI.rh = {}; UI.cbShown = null;
  S.rhythm = demoRhythm();
  if (k === 'morning' || k === 'wrapup') { S.rhythm.force = k; if (k === 'morning') S.tasks.forEach(t => { t.progress = 0; }); }
  else { S.rhythm.back = { tier: k }; S.tasks.forEach(t => { t.progress = 0; }); }
  S.tab = 'today'; render(); window.scrollTo({ top: 0, behavior: 'instant' });
}

/* ---------- 晚间收尾：示例模式的伙伴台词（与服务器的模板一致，引用今天的真实记录） ---------- */
function demoWrapLine(note, next) {
  const a = active(), dn = a.filter(done), part = a.filter(t => !done(t) && t.progress > 0), coach = S.rel === '教练';
  let head;
  if (S.mode === 'rest') head = '今天是休息日，休息也是计划的一部分。';
  else if (a.length && dn.length === a.length) head = coach ? `今天 ${dn.length} 件全部完成，「${dn[dn.length - 1].title}」也收了尾。执行得很稳。` : `今天 ${dn.length} 件都做完了，连「${dn[dn.length - 1].title}」也没落下。`;
  else if (dn.length) head = `今天完成了 ${dn.length} 件，「${dn[0].title}」做完了。剩下的不记欠账。`;
  else if (part.length) head = `「${part[0].title}」做了 ${part[0].progress}/${part[0].target} ${part[0].unit}，开了头就算数。`;
  else head = '今天没顾上也没关系，明天我们从最小的一步开始。';
  return [head, note ? '你说的那句话我记下了。' : '', next ? `明天第一件是「${next}」，到时候我陪你开始。` : '明天见。'].filter(Boolean).join('\n');
}

/* ---------- 伙伴消息：安全提示的样式、反馈菜单 ---------- */
const SRC_LABEL = { 'care:long-chat': '休息提醒' };
const srcLabel = s => SRC_LABEL[s] || s;
function safetyMsg(m, key) {
  const tel = s => esc(s).replace(/(\d{3,4}-\d{3,4}-\d{4}|\d{3}-\d{8}|\b\d{5}\b|\b1[12]0\b)/g, n => `<a href="tel:${n.replace(/-/g, '')}">${n}</a>`);
  const lines = m.t.split(/\n+/).filter(Boolean);
  return `<div class="msg-safety" data-key="${key}" role="note" aria-label="安全提示">
    <div class="ms-h">${I.heart}<b>安全提示</b><span>不是角色扮演</span></div>
    ${lines.map(l => l.startsWith('·') ? `<p class="ms-line">${tel(l.replace(/^·\s*/, ''))}</p>` : `<p>${tel(l)}</p>`).join('')}
  </div>`;
}
const REPORT_REASONS = ['说教或施压', '不安全', '不适当内容', '与事实不符', '其他'];
function fbButton(m, key) {
  if (m.f !== 'c' || !m.t || m.kind === 'safety') return '';
  const fbd = (UI.fbDone || {})[key];
  return fbd ? `<span class="msg-fbd">${fbd === 'report' ? '已举报，会有人查看' : '已记下：不喜欢'}</span>`
    : `<button class="msg-more" data-a="fbOpen" data-v="${key}" aria-label="反馈这条消息" aria-expanded="${UI.fb && UI.fb.key === key}">${I.more}</button>`;
}
function fbMenu(key) {
  const f = UI.fb; if (!f || f.key !== key) return '';
  return `<div class="fb-pop" data-key="fb-${key}" role="menu">${f.step === 'report'
    ? `<div class="fb-k">举报原因</div>${REPORT_REASONS.map(r => `<button role="menuitem" data-a="fbSend" data-v="report:${r}">${r}</button>`).join('')}<button class="fb-x" data-a="fbClose">取消</button>`
    : `<button role="menuitem" data-a="fbSend" data-v="dislike">${I.minus}不喜欢这条</button><button role="menuitem" data-a="fbStep">${I.flag}举报…</button><button class="fb-x" data-a="fbClose">取消</button>`}</div>`;
}

/* ---------- 往期回顾 ---------- */
const DEMO_WEEKS = [
  { key: 'w3', label: '第 3 周 · 10/19 – 10/25', done: 18, planned: 21, sub: '最长连续跑 15 分钟', finding: '周三两次跑走都在晚饭后，完成得比早上稳。', letter: '这周三件都完成的有 4 天。晚饭后跑步的节奏很适合你，下周继续。' },
  { key: 'w2', label: '第 2 周 · 10/12 – 10/18', done: 16, planned: 21, sub: '阶段 1 确认通过', finding: '核心力量每天都做了，跑走有两天因为下雨跳过。', letter: '阶段 1 通过了。下雨跳过的两天不记欠账，你也如实记下了。' },
  { key: 'w1', label: '第 1 周 · 10/5 – 10/11', done: 14, planned: 21, sub: '起点：连续跑 8 分钟', finding: '', letter: '第一周最重要的是开始。你开始了。' },
];
function pastWeeks() {
  if (!S.live) return DEMO_WEEKS;
  if (UI.past === undefined) { UI.past = null; API.req('GET', '/api/reviews').then(d => { UI.past = d.weeks.filter(w => !w.current).map(w => ({ ...w, key: w.weekStart, sub: w.finding ? '有回顾' : '' })); render(); }).catch(() => { UI.past = []; render(); }); }
  return UI.past;
}
function pastCard(i, wide) {
  const ws = pastWeeks();
  return `<article class="card past b-past ${wide ? 'wide' : ''}" data-key="past" style="--i:${i}">
    <div class="card-h"><h2>往期</h2>${S.live ? '<span class="muted small">当前目标的每一周</span>' : '<span class="chip demo">演示</span>'}</div>
    ${ws == null ? '<div class="past-skel" aria-label="正在读取"><i></i><i></i></div>'
      : !ws.length ? '<p class="cmp-empty">第一周结束后，这里会出现往期回顾。</p>'
      : ws.map((w, k) => `<button class="past-i" style="--d:${k}" data-a="sheet" data-v="week" data-id="${esc(w.key)}">
        <span class="pi-b"><b>${esc(w.label.split(' · ')[0])}</b><small>${esc(w.sub || w.label.split(' · ')[1] || '')}</small></span>
        <span class="pi-bar"><i style="--w:${(w.done / Math.max(1, w.planned)).toFixed(2)}"></i></span><span class="num muted">${w.done} / ${w.planned} 件</span>${I.chev}</button>`).join('')}
  </article>`;
}
function weekSheet(sh) {
  const w = (pastWeeks() || []).find(x => x.key === sh.id); if (!w) return '<p class="sh-note">这周的数据暂时取不到。</p>';
  const c = C();
  return `<div class="sh-h"><div><span class="eyebrow">往期回顾</span><h3>${esc(w.label)}</h3></div><button class="icon-btn" data-a="close" aria-label="关闭">${I.x}</button></div>
    <div class="box row"><div class="tr-b"><b class="num">${w.done} / ${w.planned} 件</b><small>完成的行动 · 休息日和跳过的不算在内</small></div></div>
    <div class="bar" style="margin:-2px 0 16px"><i style="width:${(w.done / Math.max(1, w.planned) * 100).toFixed(1)}%"></i></div>
    ${w.finding ? `<div class="box"><div class="bl">${I.spark} 那周的发现</div><p class="bt">${esc(w.finding)}</p>${w.adopted ? '<span class="chip ok" style="margin-top:10px">调整已采纳</span>' : ''}</div>` : ''}
    ${w.letter ? `<div class="box"><div class="bl">${esc(c.name)}的周记</div><p class="bt">${esc(w.letter)}</p></div>` : ''}
    ${!w.finding && !w.letter ? '<p class="sh-note">那周没有生成回顾，只保留了完成情况。</p>' : ''}
    <p class="sh-note">往期只做回看，不能修改；行动完成率不等于结果。</p>`;
}

/* ---------- 动作 ---------- */
document.addEventListener('DOMContentLoaded', () => Object.assign(ACTIONS, {
  rhPick: v => { const [k, x] = v.split(':'); UI.rh[k] = x; render(); },
  rhOpen: () => { UI.rh.open = true; render(); },
  rhSkip: async () => {
    if (S.live) { UI.rh.busy = true; render(); await push('PUT', '/api/today/checkin', { skip: true }); UI.rh = {}; render(); return; }
    Object.assign(S.rhythm.morning, { done: true }); S.rhythm.force = null; render(); toast('好，今天不问了');
  },
  rhCheckin: async () => {
    const m = UI.rh, energy = m.energy, time = m.time;
    if (S.live) { m.busy = true; render(); const d = await push('PUT', '/api/today/checkin', { energy, time }); UI.rh = {}; render(); if (d) toast('收到，按你的状态来', C()); return; }
    Object.assign(S.rhythm.morning, { done: true, energy, time, advice: adviceOf(energy, time) }); S.rhythm.force = null; UI.rh = {};
    toast('收到，按你的状态来', C());
  },
  rhAdv: v => {
    if (v === 'restart') { UI.rh.restartHide = true; return render(); }
    UI.rh.adv = true;
    if (v === 'light') ACTIONS.mode('light'); else render();
  },
  rhWrap: async () => {
    const m = UI.rh, note = (m.note || '').trim(), r = RH();
    if (S.live) {
      m.busy = true; render();
      const d = await push('POST', '/api/today/wrapup', { note });
      UI.rh = {}; render();
      if (d) { const line = (d.chat || []).filter(x => x.kind === 'wrapup' || x.kind === 'safety').pop(); if (line && line.kind === 'wrapup') toast(line.t.split(/\n+/)[0], C()); }
      return;
    }
    const line = demoWrapLine(note, r.wrapup.tomorrow);
    seedChat(); S.chat.push({ f: 'c', t: line, src: '晚间收尾 · 按今天的记录', kind: 'wrapup' });
    Object.assign(S.rhythm.wrapup, { done: true, note }); S.rhythm.force = null; UI.rh = {}; S.lastLine = line.split('\n')[0];
    island.show({ kind: 'buddy', companion: C(), title: '晚间收尾', text: line.split('\n')[0], sub: r.wrapup.tomorrow ? `明天第一件「${r.wrapup.tomorrow}」` : '', progress: true });
    render();
  },
  rhBack: async v => {
    const r = RH(); if (!r || !r.back) return;
    if (v === 'new_goal') { if (S.live) await push('POST', '/api/back', { choice: v }); ACTIONS.obStart(); return; }
    const tip = { restart_day: '今天只做最容易的一件，其余不记欠账', restart_week: '接下来三天轻一点：每天两件、都用轻量版', extend: '阶段和截止日期已经一起往后顺延', dismiss: '好，按原计划来' }[v];
    if (S.live) { UI.rh.busy = true; render(); const d = await push('POST', '/api/back', { choice: v }); UI.rh = {}; render(); if (d) toast(tip, C()); return; }
    if (v === 'restart_day') { S.mode = 'one'; const k = Math.max(0, tasks().findIndex(t => t.kind === 'check')); S.tasks.forEach((t, i) => { t.skip = i !== k; t.light = i === k; }); }
    if (v === 'restart_week') { S.mode = 'light'; S.tasks.forEach((t, i) => { t.light = i < 2; t.skip = i >= 2; }); S.rhythm.restart = { until: '2026-11-02' }; }
    S.rhythm.back = null; S.rhythm.backChoice = v; S.rhythm.morning.done = true;
    toast(tip, C());
  },
  fbOpen: v => { UI.fb = UI.fb && UI.fb.key === v ? null : { key: v, step: 'menu' }; render(); },
  fbStep: () => { UI.fb.step = 'report'; render(); },
  fbClose: () => { UI.fb = null; render(); },
  fbSend: async v => {
    const f = UI.fb; if (!f) return;
    const [kind, reason] = v.split(':'), m = (S.chat || []).find((x, i) => (x.id || `m${i}`) === f.key);
    UI.fb = null; (UI.fbDone = UI.fbDone || {})[f.key] = kind; render();
    if (S.live && m && m.id) {
      try { await API.req('POST', '/api/feedback', { messageId: m.id, kind, ...(reason ? { reason } : {}) }); } catch (e) { delete UI.fbDone[f.key]; handleErr(e, false); render(); return; }
    }
    toast(kind === 'report' ? '已举报。我们会查看这条消息' : '记下了，之后会少说这样的话');
  },
}));
/* 手机上长按伙伴的消息也能打开反馈菜单 */
let lpT = 0;
document.addEventListener('pointerdown', e => {
  const b = e.pointerType === 'touch' && e.target.closest && e.target.closest('.msg.c[data-fb] .bub');
  if (!b) return;
  const key = b.closest('.msg').dataset.fb;
  clearTimeout(lpT); lpT = setTimeout(() => ACTIONS.fbOpen(key), 550);
}, { passive: true });
['pointerup', 'pointercancel', 'pointermove'].forEach(t => document.addEventListener(t, () => clearTimeout(lpT), { passive: true }));

/* ---------- 断档回来后的第一件：晨光岛里的“又一起出发了” ---------- */
function comebackMoment(t, snap) {
  const r = RH();
  if (!r || !r.backChoice || r.backChoice === 'new_goal' || UI.cbShown === CAL.dateLabel) return false;
  UI.cbShown = CAL.dateLabel;
  if (!S.live && S.bond) S.bond = { ...S.bond, moments: [{ title: '又一起出发了', date: '今天' }, ...S.bond.moments] };
  island.show({ kind: 'stage', icon: I.sun, title: '又一起出发了', text: `「${t.title}」完成了`, sub: '这一件，就算重新接上了', progress: true, undo: snap, dwell: 5200 });
  return true;
}
