/* Day UP V3 网页原型 · 核心：状态、工具、DOM 增量更新与动效（纯前端演示，数据存于本机 localStorage） */
'use strict';

const D = window.DU_DATA, AV = window.DU_AVATAR;
const KEY = 'dayup-v3-web-1';
let USER = '阿然';
const WEEK = ['一', '二', '三', '四', '五', '六', '日'];
let DATES = [26, 27, 28, 29, 30, 31, 1];
let TODAY = 5;
/* 日历文案：演示时固定为 10 月 31 日，登录后由服务端按用户时区给出 */
let CAL = { dateLabel: '10 月 31 日 · 周六', weekLabel: '10/26 – 11/1', hour: 8 };
const greeting = () => CAL.hour < 5 ? '夜深了' : CAL.hour < 11 ? '早上好' : CAL.hour < 14 ? '中午好' : CAL.hour < 18 ? '下午好' : '晚上好';
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- 图标 ---------- */
const svgI = (p, w = 1.8) => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const I = {
  today: svgI('<circle cx="12" cy="12" r="8.5"/><path d="M8.5 12.2l2.4 2.4 4.8-5"/>'),
  goal: svgI('<path d="M5 21V4"/><path d="M5 4.5c4-2 7 2 11 0 1-.5 2-.6 3-.5v9c-1-.1-2 0-3 .5-4 2-7-2-11 0"/>'),
  chat: svgI('<path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4.1A8 8 0 1 1 20 12z"/>'),
  review: svgI('<path d="M4 20h16"/><rect x="5.5" y="11" width="3" height="6" rx="1"/><rect x="10.5" y="6" width="3" height="11" rx="1"/><rect x="15.5" y="9" width="3" height="8" rx="1"/>'),
  chev: svgI('<path d="M9 5l7 7-7 7"/>'),
  back: svgI('<path d="M15 5l-7 7 7 7"/>'),
  arrow: svgI('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  x: svgI('<path d="M6 6l12 12M18 6L6 18"/>'),
  plus: svgI('<path d="M12 5v14M5 12h14"/>'),
  minus: svgI('<path d="M5 12h14"/>'),
  check: svgI('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 2.2),
  play: svgI('<path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/>'),
  pause: svgI('<path d="M8 5v14M16 5v14" stroke-width="3"/>'),
  feather: svgI('<path d="M20 4C11 4 6 9 6 18"/><path d="M6 18l-2 2"/><path d="M10 14h5"/><path d="M8 10.5h8"/>'),
  moon: svgI('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>'),
  one: svgI('<circle cx="12" cy="12" r="8.5"/><path d="M11 9l1.6-1v8"/>'),
  sun: svgI('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/>'),
  send: svgI('<path d="M12 19V5M6 11l6-6 6 6"/>', 2),
  trend: svgI('<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>'),
  sliders: svgI('<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>'),
  spark: svgI('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>'),
  swap: svgI('<path d="M7 7h12l-3-3M17 17H5l3 3"/>'),
  gear: svgI('<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>'),
  pulse: svgI('<path d="M3 12h4l2.5-6 5 12 2.5-6h4"/>'),
  book: svgI('<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20"/>'),
  folder: svgI('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
  search: svgI('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/>'),
  timer: svgI('<circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.5 1.5M9.5 2.5h5"/>'),
  hash: svgI('<path d="M9 4L7 20M17 4l-2 16M4.5 9h15M3.5 15h15"/>'),
  flag: svgI('<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>'),
  layers: svgI('<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>'),
  undo: svgI('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'),
  reset: svgI('<path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5"/><path d="M4 4v4.5h4.5"/>'),
  heart: svgI('<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>'),
  calendar: svgI('<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
  more: svgI('<circle cx="6" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="18" cy="12" r="1.3" fill="currentColor"/>'),
  enter: svgI('<path d="M20 5v7a3 3 0 0 1-3 3H5M9 11l-4 4 4 4"/>'),
  menu: svgI('<path d="M4 7h16M4 12h16M4 17h10"/>'),
  quote: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M5 18c-1-1.2-1.5-2.6-1.5-4.2C3.5 9.6 6 6.6 9.8 5.5l.7 1.4C8 8 6.9 9.6 6.7 11.6c.5-.2 1-.3 1.5-.3 1.8 0 3.1 1.3 3.1 3.2S9.9 18 8 18H5zm9.5 0c-1-1.2-1.5-2.6-1.5-4.2 0-4.2 2.5-7.2 6.3-8.3l.7 1.4c-2.5 1.1-3.6 2.7-3.8 4.7.5-.2 1-.3 1.5-.3 1.8 0 3.1 1.3 3.1 3.2S19.4 18 17.5 18h-3z"/></svg>',
  lock: svgI('<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  mic: svgI('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>'),
  bell: svgI('<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 21a2.2 2.2 0 0 0 4 0"/>'),
  shrink: svgI('<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/>'),
};
let _lid = 0;
function logo(size = 28) {
  const id = 'lg' + (_lid++);
  return `<svg class="logo" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2a2f7a"/><stop offset=".55" stop-color="#e2557a"/><stop offset="1" stop-color="#ffb24c"/></linearGradient></defs>
    <rect width="32" height="32" rx="9" fill="url(#${id})"/>
    <path d="M9.5 21a6.5 6.5 0 0 1 13 0" fill="#fff6e3"/><path d="M6.5 21.6h19" stroke="#fff" stroke-width="2" stroke-linecap="round"/>
    <path d="M16 8.2v2.6M9.8 10.6l1.6 1.8M22.2 10.6l-1.6 1.8" stroke="#fff6e3" stroke-width="1.8" stroke-linecap="round"/></svg>`;
}

/* ---------- 状态 ---------- */
function freshTasks(goalId) {
  return D.goals[goalId].tasks.map(t => ({ id: t.id, progress: t.progress, light: false, skip: false, note: '' }));
}
function freshOb() { return { step: 1, wish: '', pick: null, start: '', time: 40, weeks: 12, count: 3, limit: '', swapped: {}, buddy: null }; }
/* 演示数据：未登录时伙伴页里的羁绊、共同回忆和记得的事 */
const DEMO_BOND = { xp: 150, level: 3, name: '默契', from: 120, next: 260, nextName: '信赖', since: '10 月 5 日', moments: [
  { title: '连续三天，三件都完成', date: '10/29' }, { title: '一起通过「养成跑走节奏」', date: '10/24' }, { title: '收到第一封周记', date: '10/12' },
  { title: '第一次，三件都完成了', date: '10/6' }, { title: '初次见面', date: '10/5' }] };
const DEMO_MEM = [{ id: 'dm1', text: '周三、周五常加班，晚上九点后才有空' }, { id: 'dm2', text: '喜欢傍晚跑步，不喜欢早起' }];
function fresh(goalId = 'run10k', view = 'landing') {
  // 示例数据固定在一周的周六；登录后再看示例时，把真实日历换回示例日历
  TODAY = 5; DATES = [26, 27, 28, 29, 30, 31, 1]; CAL = { ...CAL, dateLabel: '10 月 31 日 · 周六', weekLabel: '10/26 – 11/1' };
  return {
    live: false, view, tab: 'today', goalId, companionId: 'natsu', rel: '朋友', remind: '适度', personality: null, memoryOn: true,
    bond: DEMO_BOND, memories: DEMO_MEM.slice(), seenAt: 0,
    tasks: freshTasks(goalId), mode: 'normal', stageDone: false, stageResult: '', adopted: false, adjusted: false,
    extra: {}, selDay: TODAY, reviewSeg: 'week', chat: null, lastLine: null, ob: freshOb(),
  };
}
let S;
try { S = JSON.parse(localStorage.getItem(KEY)) || fresh(); if (!S.ob || !D.goals[S.goalId] || !S.bond) S = fresh(); } catch (e) { S = fresh(); }
if (!D.companions.some(c => c.id === S.companionId)) S.companionId = 'natsu';
/* 已登录的账号数据不从本机缓存恢复：先显示启动画面，等 api.js 向服务器取回 */
if (S.live) S = { ...fresh(), live: true, view: 'boot', tab: S.tab || 'today' };
let UI = { sheet: null, focus: null, palette: null, typing: false, gen: 0, genN: 4, demo: [false, true, false], cast: null, revealFrom: null, beams: {}, scene: 0, cdraft: '', zoomBack: null };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 无痕模式等 */ } };

const G = () => D.goals[S.goalId];
/** 伙伴：当前伙伴按你选的性格底色说话；其余伙伴用各自的默认性格。 */
const C = (id = S.companionId) => {
  const c = D.companions.find(x => x.id === id) || D.companions[0];
  const p = id === S.companionId && S.personality ? S.personality : c.personality;
  if (p === c.personality) return c;
  const t = D.toneOf(p), label = (D.PERSONALITIES.find(x => x.id === p) || {}).label;
  return { ...c, tag: `${label} · ${c.job}`, voice: { tired: t.tiredV, start: t.startV }, lines: { ...t, hello: n => t.greet(n) } };
};
const av = (c, size, opts) => AV.svg(c, size, opts);
const esc = t => String(t).replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));

function T(id) {
  const d = G().tasks.find(t => t.id === id), st = S.tasks.find(t => t.id === id);
  const lt = st.light && d.light;
  return { ...d, idx: G().tasks.indexOf(d) + 1, title: lt ? d.light.title : d.title, fullTitle: d.title, target: lt ? d.light.target : d.target, progress: st.progress, light: !!lt, skip: st.skip, note: st.note, hasLight: !!d.light };
}
const tasks = () => G().tasks.map(t => T(t.id));
/** 每天几件事，以及中文写法（三 / 五）。 */
const N = () => G().tasks.length;
const NZ = n => ({ 3: '三', 5: '五' })[n] || n;
const frac = t => t.skip ? 0 : Math.min(1, t.progress / t.target);
const done = t => !t.skip && t.progress >= t.target;
const active = () => S.mode === 'rest' ? [] : tasks().filter(t => !t.skip);
const doneCount = () => active().filter(done).length;
const nextTask = () => active().find(t => !done(t));
const allDone = () => active().length > 0 && doneCount() === active().length;
const daylight = () => {
  if (S.mode === 'rest') return 0.12;
  const a = active(); if (!a.length) return 0;
  return a.reduce((s, t) => s + frac(t), 0) / a.length;
};
const st = id => S.tasks.find(t => t.id === id);
const curStage = () => {
  const stg = G().stages; const i = stg.findIndex(x => x.status === 'current');
  return S.stageDone ? { ...stg[i + 1], n: i + 2, day: 1, days: stg[i + 1].days } : { ...stg[i], n: i + 1 };
};
function weekStates() {
  const g = G(); const out = [];
  for (let i = 0; i < 7; i++) {
    if (i < TODAY) out.push(g.weekStatus[i]);
    else if (i === TODAY) out.push(tasks().map(t => S.mode === 'rest' || t.skip ? 'rest' : done(t) ? 'done' : t.progress > 0 ? 'part' : 'now'));
    else out.push(G().tasks.map(() => 'plan'));
  }
  return out;
}
function dayPlan(i) {
  if (i === TODAY) return tasks().map(t => t.title);
  if (S.live) return G().weekPlan[i];
  const p = G().weekPlan[i];
  if (S.adjusted && i > TODAY) return [p[0].replace(/跑走 \d+′|主体段 \d|案例 C 过程/, m => m.includes('跑') ? '快走 15′' : m), p[1], p[2]];
  return p;
}
const STATE_LABEL = { done: '完成', part: '部分完成', miss: '未完成', rest: '跳过 / 休息', plan: '计划中', now: '待完成' };
const metricPoints = () => [...G().metric.points, ...(S.extra[S.goalId] || [])];

/* ---------- 分段弧：每件事一段 ---------- */
function ring(list, { size = 120, stroke = 10, track = 'var(--ring-track)', fill = 'url(#ringGrad)', gap = 16 } = {}) {
  const n = Math.max(1, list.length || 3), r = 50, C0 = 2 * Math.PI * r, seg = C0 / n;
  if (n > 3) gap = Math.min(gap, 11);
  const arcs = Array.from({ length: n }, (_, i) => i).map(i => {
    const t = list[i]; const len = seg - gap; const f = t ? frac(t) : 0;
    const off = -(i * seg + gap / 2);
    return `<circle cx="60" cy="60" r="${r}" fill="none" stroke="${track}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${len} ${C0}" stroke-dashoffset="${off}" ${t && t.skip ? 'opacity=".4"' : ''}/>
      <circle class="arc" cx="60" cy="60" r="${r}" fill="none" stroke="${fill}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${f > 0 ? Math.max(.01, len * f).toFixed(2) : 0} ${C0}" stroke-dashoffset="${off}" opacity="${f > 0 ? 1 : 0}"/>`;
  }).join('');
  return `<svg class="ring3" viewBox="0 0 120 120" width="${size}" height="${size}" aria-hidden="true"><g transform="rotate(-90 60 60)">${arcs}</g></svg>`;
}

/* ---------- DOM 增量更新：保留已有节点，让 CSS 过渡自然发生 ---------- */
const keyOf = n => n.nodeType === 1 ? n.getAttribute('data-key') : null;
function morph(from, to) {
  if (from.nodeType !== to.nodeType || from.nodeName !== to.nodeName || keyOf(from) !== keyOf(to)) { from.replaceWith(to); return to; }
  if (from.nodeType !== 1) { if (from.nodeValue !== to.nodeValue) from.nodeValue = to.nodeValue; return from; }
  const fa = from.attributes, ta = to.attributes;
  for (let i = fa.length - 1; i >= 0; i--) { const n = fa[i].name; if (!to.hasAttribute(n)) from.removeAttribute(n); }
  for (let i = 0; i < ta.length; i++) {
    let { name, value } = ta[i];
    // 已经滚动渐显过的元素，重绘时保留 in，避免闪一下
    if (name === 'class' && from.classList.contains('rv') && from.classList.contains('in') && !/\bin\b/.test(value)) value += ' in';
    if (from.getAttribute(name) !== value) from.setAttribute(name, value);
  }
  if (from.tagName === 'INPUT' || from.tagName === 'TEXTAREA') {
    if (document.activeElement !== from) { const v = to.tagName === 'TEXTAREA' ? to.value : (to.getAttribute('value') ?? ''); if (from.value !== v) from.value = v; }
    return from;
  }
  if (from.hasAttribute('data-keep')) return from;
  morphChildren(from, to);
  return from;
}
function morphChildren(from, to) {
  const keyed = new Map();
  for (const c of from.childNodes) { const k = keyOf(c); if (k) keyed.set(k, c); }
  let cur = from.firstChild;
  for (const t of Array.from(to.childNodes)) {
    const k = keyOf(t);
    let match = null;
    if (k) { match = keyed.get(k) || null; if (match) keyed.delete(k); }
    else if (cur && !keyOf(cur) && cur.nodeName === t.nodeName) match = cur;
    if (match) {
      if (match !== cur) from.insertBefore(match, cur);
      cur = morph(match, t).nextSibling;
    } else from.insertBefore(t, cur);
  }
  while (cur) { const n = cur.nextSibling; from.removeChild(cur); cur = n; }
}
function patch(el, html) {
  const next = el.cloneNode(false);
  next.innerHTML = html;
  morphChildren(el, next);
}

/* ---------- 数字滚动 ---------- */
function animateCounts(scope = document) {
  scope.querySelectorAll('[data-count]').forEach(el => {
    const to = parseFloat(el.dataset.count), dec = +(el.dataset.dec || 0);
    const from = el._shown ?? (el.hasAttribute('data-from0') ? 0 : to);
    el._shown = to;
    if (from === to || reduced()) { el.textContent = to.toFixed(dec); return; }
    const t0 = performance.now(), dur = Math.min(1100, 500 + Math.abs(to - from) * 40), tok = (el._tok = (el._tok || 0) + 1);
    el.textContent = from.toFixed(dec);
    const step = now => {
      if (el._tok !== tok) return;
      const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 4);
      el.textContent = (from + (to - from) * e).toFixed(dec);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

/* ---------- 粒子：完成时的一小簇光点（up：从按钮位置向上飘的暖色光点） ---------- */
function burst(x, y, n = 18, spread = 1, up = false) {
  if (reduced()) return;
  const host = document.getElementById('fx');
  const b = document.createElement('div'); b.className = 'burst' + (up ? ' up' : ''); b.style.left = x + 'px'; b.style.top = y + 'px';
  const cols = up ? ['#ffb24c', '#ff8a3d', '#ffd88a', '#ff7a59', '#ffe2a8'] : ['#ffb24c', '#ff7a59', '#e2557a', '#ffd88a', '#8b8cff'];
  for (let i = 0; i < n; i++) {
    const s = document.createElement('i');
    const a = up ? -Math.PI / 2 + (Math.random() - .5) * 1.5 : (Math.PI * 2 * i) / n + Math.random() * .5;
    const r = (up ? 54 + Math.random() * 70 : 36 + Math.random() * 46) * spread;
    s.style.setProperty('--dx', `${Math.cos(a) * r}px`); s.style.setProperty('--dy', `${Math.sin(a) * r}px`);
    s.style.setProperty('--s', (.5 + Math.random() * .8).toFixed(2));
    s.style.background = cols[i % cols.length];
    s.style.animationDelay = `${Math.random() * 60}ms`;
    b.appendChild(s);
  }
  host.appendChild(b);
  setTimeout(() => b.remove(), 1400);
}
function burstAt(el, n, spread, up = false) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  burst(r.left + r.width / 2, up ? r.top + 6 : r.top + r.height / 2, n, spread, up);
}

/* ---------- 悬停：聚光、倾斜、提示 ---------- */
function initPointerFx() {
  const tip = document.getElementById('tip');
  document.addEventListener('pointermove', e => {
    const sp = e.target.closest?.('.spot');
    if (sp) { const r = sp.getBoundingClientRect(); sp.style.setProperty('--mx', `${e.clientX - r.left}px`); sp.style.setProperty('--my', `${e.clientY - r.top}px`); }
    const tl = e.target.closest?.('.tilt');
    if (tl && e.pointerType === 'mouse' && !reduced()) {
      const r = tl.getBoundingClientRect();
      tl.style.setProperty('--rx', `${((e.clientY - r.top) / r.height - .5) * -8}deg`);
      tl.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - .5) * 10}deg`);
    }
  }, { passive: true });
  document.addEventListener('pointerout', e => {
    const tl = e.target.closest?.('.tilt');
    if (tl && !tl.contains(e.relatedTarget)) { tl.style.setProperty('--rx', '0deg'); tl.style.setProperty('--ry', '0deg'); }
    const tt = e.target.closest?.('[data-tip]');
    if (tt && !tt.contains(e.relatedTarget)) tip.classList.remove('on');
  });
  document.addEventListener('pointerover', e => {
    const tt = e.target.closest?.('[data-tip]'); if (!tt) return;
    tip.innerHTML = tt.dataset.tip;
    const r = tt.getBoundingClientRect();
    tip.classList.add('on');
    const w = tip.offsetWidth;
    tip.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`;
    tip.style.top = `${r.top - tip.offsetHeight - 10}px`;
  });
  document.addEventListener('scroll', () => tip.classList.remove('on'), { passive: true, capture: true });
}

/* ---------- 滚动渐显（落地页） ---------- */
let io = null;
function observeReveal() {
  const els = document.querySelectorAll('.rv:not(.in)');
  if (!('IntersectionObserver' in window) || reduced()) { els.forEach(el => el.classList.add('in')); return; }
  io = io || new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }), { rootMargin: '0px 0px -8% 0px', threshold: .12 });
  els.forEach(el => io.observe(el));
}

/* ---------- 主题 ---------- */
function getTheme() { try { return localStorage.getItem(KEY + '-theme') || 'auto'; } catch (e) { return 'auto'; } }
function applyTheme(v) {
  if (v === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = v;
  try { localStorage.setItem(KEY + '-theme', v); } catch (e) { /* 忽略 */ }
}
const isDark = () => document.documentElement.dataset.theme === 'dark' || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches);
function switchTheme(next, x, y) {
  const run = () => { applyTheme(next); render(); };
  if (!document.startViewTransition || reduced()) return run();
  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const vt = document.startViewTransition(run);
  vt.ready.then(() => {
    document.documentElement.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
      { duration: 620, easing: 'cubic-bezier(.2,.8,.2,1)', pseudoElement: '::view-transition-new(root)' });
  }).catch(() => {});
}
applyTheme(getTheme());
