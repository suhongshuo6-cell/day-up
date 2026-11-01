/* Day UP V3 · 渲染、动作与事件 */
'use strict';

const $app = document.getElementById('app'), $layer = document.getElementById('layer');
let lastView = null, lastTab = null;

function render() {
  document.body.dataset.view = S.view;
  patch($app, S.view === 'boot' ? `<div class="boot" data-key="boot">${logo(44)}</div>` : S.view === 'landing' ? landing() : S.view === 'onboard' ? onboard() : S.view === 'auth' ? authView() : shell());
  renderLayers();
  if (lastView !== S.view || (S.view === 'app' && lastTab !== S.tab)) window.scrollTo({ top: 0, behavior: 'instant' });
  lastView = S.view; lastTab = S.tab;
  animateCounts($app);
  if (S.view === 'app') { revealTiles($app); restoreFocus(); }
  if (S.view === 'landing') { observeReveal(); observeLanding(); }
  onScroll();
  scrollChat();
  island.sync();
  save();
}
function renderLayers() {
  patch($layer, layers());
  animateCounts($layer);
  document.body.classList.toggle('locked', !!(UI.sheet || (UI.focus && !UI.focus.min) || UI.palette));
  island.sync();
}
function scrollChat() {
  const m = document.getElementById('msgs'); if (!m) return;
  const n = m.childElementCount; if (n === m._n) return;
  const first = m._n == null; m._n = n;
  m.scrollTo({ top: m.scrollHeight, behavior: first || reduced() ? 'auto' : 'smooth' });
}

/* ---------- 小工具 ---------- */
const snapshot = () => JSON.stringify({ tasks: S.tasks, mode: S.mode });
function restore(snap) { const o = JSON.parse(snap); S.tasks = o.tasks; S.mode = o.mode; }
function go(tab) {
  const back = UI.zoomBack; UI.zoomBack = null;
  const run = () => { UI.sheet = null; UI.cast = null; S.tab = tab; if (tab === 'chat') { S.lastLine = null; S.seenAt = Date.now(); } if (S.view !== 'app') S.view = 'app'; render(); };
  if (back && S.view === 'app' && S.tab === back.tab && tab === 'today') return zoom(back.from, run, back.to);
  run();
}
/** 镜头式转场：今天页的卡片放大成目标路线 / 伙伴页，返回今天时缩回原位。 */
function zoomTab(tab, fromSel, toSel) {
  zoom(fromSel, () => {
    go(tab);
    const to = document.querySelector(toSel);
    if (to && tab !== 'chat') to.scrollIntoView({ block: 'center', behavior: 'instant' });
  }, toSel);
  UI.zoomBack = { tab, from: toSel, to: fromSel };
}
function openSheet(type, id = 't1') {
  UI.sheet = { type, key: type + Date.now(), id, step: 1 };
  if (type === 'task') UI.sheet.snap = snapshot();
  renderLayers();
  requestAnimationFrame(() => document.querySelector('.drawer .icon-btn')?.focus({ preventScroll: true }));
}
function closeSheet(after) {
  const sh = UI.sheet; if (!sh || sh.out) return;
  sh.out = true; renderLayers();
  setTimeout(() => { if (UI.sheet === sh) UI.sheet = null; after ? after(sh) : render(); }, reduced() ? 0 : 240);
}
function switchGoal(id) {
  const c = S.companionId, view = S.view === 'landing' ? 'app' : S.view, tab = S.tab;
  S = fresh(id, view); S.companionId = c; S.tab = tab; UI.sheet = null; render();
  toast(`已切换示例：${G().title}`);
}
function setBuddy(id) { S.companionId = id; S.personality = null; S.chat = null; S.lastLine = null; render(); if (S.live) push('PUT', '/api/companion', { companionId: id, personality: null }); }

/* 完成时的反馈：按钮原位变成「✓ 已完成」胶囊，向上飘几颗暖色光点；全部完成时太阳那边再亮一下 */
function celebrate(id, rect, wasAll) {
  if (!done(T(id)) || !rect) return;
  const pill = document.querySelector(`[data-key="task-${id}"] .tc-done`);
  if (pill) morphFrom(pill, rect);
  burst(rect.left + rect.width / 2, rect.top + 4, 16, 1, true);
  if (!wasAll && allDone()) setTimeout(() => burstAt(document.querySelector('.hero-sky .hs-ring'), 42, 2.4), 260);
}
/* 伙伴的一句话进今天页和对话；顶部晨光岛报告进度，带撤销 */
function feedback(id, snap) {
  const c = C(), t = T(id);
  let line = done(t) ? c.lines.done(t.title) : t.progress > 0 ? c.lines.partial(t.title) : null;
  if (allDone()) line = c.lines.allDone;
  if (!line) { render(); return; }
  S.lastLine = line; seedChat(); S.chat.push({ f: 'c', t: line, src: '按你的记录回应' });
  if (S.live) push('POST', '/api/messages', { text: line });
  if (done(t) && comebackMoment(t, snap)) { render(); return; }
  if (done(t)) {
    const n = active().length, all = allDone();
    island.show({ kind: 'done', icon: all ? I.sun : I.check, text: all ? `${NZ(n)}件都完成 · 太阳升起来了` : `第 ${doneCount()} 件完成 · 天又亮了一点`, sub: `${doneCount()}/${n} · ${t.title}`, progress: true, undo: snap });
    render();
  } else toast(line, c, snap);
}

/** 阶段通过：晨光岛报喜，带一圈光 */
function stageWin(hasNext) {
  const stg = curStage();
  island.show(hasNext ? { kind: 'stage', icon: I.flag, title: '阶段成果已确认', text: `进入阶段 ${stg.n}「${stg.title}」`, sub: '新的每日安排明天起生效', progress: true }
    : { kind: 'stage', icon: I.flag, text: '整条路线都走完了，了不起', sub: '长期结果仍以你记录的为准', progress: true });
}
/** 伙伴主动找你：在晨光岛里出现头像和一句话，点一下进入对话。正在对话页时不打扰。 */
function invite(text) {
  if (S.view !== 'app' || S.tab === 'chat' || (UI.focus && !UI.focus.min)) return;   // 专注计时全屏时不打扰
  const c = C();
  island.show({ kind: 'invite', companion: c, title: `${c.name} · 主动找你`, text: text.replace(/\n+/g, ' '), action: { label: '回复', run: () => go('chat') } });
}

/* ---------- 专注计时 ----------
   计时按开始时间戳推算（base + 经过的时间），刷新页面或切到后台都不会走偏；状态存在本机，刷新后回到晨光岛里继续。
   连续计时超过 3 小时自动暂停，避免忘了关。“先做 2 分钟”到点后先停下，问继续还是到这就好。 */
let tick = null;
const FOCUS_KEY = 'du-focus', FOCUS_MAX = 3 * 3600;
const focusTotal = f => (f.two ? 120 : T(f.id).target * 60);
const focusNow = f => Math.min(focusTotal(f), f.run ? f.base + (Date.now() - f.t0) / 1000 * f.speed : f.base);
function anchorFocus(f) { f.base = focusNow(f); f.t0 = Date.now(); f.ranFrom = f.run ? f.ranFrom || Date.now() : null; saveFocus(); }
function saveFocus() {
  const f = UI.focus;
  try { f ? localStorage.setItem(FOCUS_KEY, JSON.stringify({ id: f.id, base: f.base, t0: f.t0, run: f.run, speed: f.speed, two: f.two, live: S.live, goal: S.goalId, day: CAL.dateLabel, ranFrom: f.ranFrom })) : localStorage.removeItem(FOCUS_KEY); } catch (e) { /* 无痕模式等 */ }
}
function runFocus() {
  clearInterval(tick);
  tick = setInterval(() => {
    const f = UI.focus; if (!f) return clearInterval(tick);
    if (!f.run) return;
    const total = focusTotal(f), was = f.el;
    f.el = focusNow(f);
    if (f.ranFrom && Date.now() - f.ranFrom > FOCUS_MAX * 1000 / f.speed) { f.run = false; anchorFocus(f); island.show({ kind: 'info', icon: I.pause, text: '计时已经走了 3 个小时，先帮你暂停了', sub: '回来后点继续，或结束并记录' }); }
    if (was < total && f.el >= total) {
      if (f.two) { f.run = false; f.ask = true; anchorFocus(f); if (f.min) ACTIONS.fRestore(); else renderLayers(); return; }
      if (f.min) island.show({ kind: 'done', icon: I.timer, text: `「${T(f.id).title}」专注完成`, sub: '点一下回去记录', progress: true, action: { label: '记录', run: () => ACTIONS.fRestore() } });
      else setTimeout(() => burstAt(document.querySelector('.f-ring'), 36, 2.6), 60);
    }
    f.min ? island.sync() : renderLayers();
  }, 250);
}
/** fromSel：从哪张卡片放大成计时页（任务卡、伙伴卡、对话里的任务卡片或晨光岛）。two：先做 2 分钟。 */
function startFocus(id, fromSel = `[data-key="task-${id}"]`, two = false) {
  const t = T(id);
  const open = () => {
    UI.sheet = null; island.drop('invite');
    const base = two ? 0 : (t.kind === 'duration' ? t.progress : 0) * 60;
    UI.focus = { id, el: base, base, t0: Date.now(), ranFrom: Date.now(), run: true, speed: 1, two, snap: snapshot(), vt: !!document.startViewTransition && !reduced() };
    saveFocus(); runFocus();
    track(two ? 'two_min_start' : 'focus_start');
    render();
  };
  zoom(fromSel, open, '.focus');
}
/** 刷新后恢复没结束的计时：收在晨光岛里，不打断页面 */
function restoreFocus() {
  if (UI.focus || UI.focusTried || S.view !== 'app') return;
  UI.focusTried = true;
  let o = null; try { o = JSON.parse(localStorage.getItem(FOCUS_KEY)); } catch (e) { /* 忽略 */ }
  if (!o || o.live !== S.live || o.goal !== S.goalId || o.day !== CAL.dateLabel || !G().tasks.some(t => t.id === o.id) || done(T(o.id))) { try { localStorage.removeItem(FOCUS_KEY); } catch (e) { /* 忽略 */ } return; }
  const f = { ...o, el: 0, snap: snapshot(), min: true, vt: true };
  if (f.run && f.ranFrom && Date.now() - f.ranFrom > FOCUS_MAX * 1000 / f.speed) { f.base = Math.min(focusTotal(f), f.base + FOCUS_MAX - (f.t0 - f.ranFrom) / 1000 * f.speed); f.run = false; }
  f.el = focusNow(f); UI.focus = f; runFocus(); island.sync();
}
/** 关掉计时页：画面缩回任务卡；after 在同一帧里写入记录。 */
function endFocus(after) {
  const f = UI.focus; if (!f) return;
  clearInterval(tick);
  const close = () => { UI.focus = null; saveFocus(); after(f); };
  if (f.min || !document.startViewTransition || reduced()) {
    if (f.min) return close();
    f.out = true; renderLayers();
    return setTimeout(close, reduced() ? 0 : 280);
  }
  zoom('.focus', close, `[data-key="task-${f.id}"]`);
}

/* ---------- 伙伴对话 ---------- */
/* 连发合并：打字发出去先等一小会儿，把接连几句并成一次再回，和真人看消息一样。输入框不锁，回复途中也能接着说。 */
const OUT = { list: [], timer: null, busy: false };
const SAY = { start: '陪我开始下一件', tired: '今天有点累', stuck: '我卡住了', chat: '今天只想聊聊' };
function say(intent, text) {
  seedChat();
  const said = SAY[intent] || text;
  S.chat.push({ f: 'u', t: said });
  UI.seenOnly = false; UI.memHint = null;
  endDrip(true);
  if (S.live) {
    OUT.list.push({ text: said, intent });
    render();
    clearTimeout(OUT.timer);
    OUT.timer = setTimeout(flushOut, intent === 'free' && !reduced() ? 1400 : 150);
    return;
  }
  render();
  clearTimeout(OUT.timer);
  OUT.timer = setTimeout(() => {
    UI.typing = true; render();
    setTimeout(() => {
      const c = C(), nt = nextTask(), life = LIFE(c), r = demoReply(c, said, intent, life, nt);
      UI.typing = false;
      if (r.silent) { UI.seenOnly = true; render(); return; }
      UI.revealFrom = S.chat.length;
      S.chat.push({ f: 'c', t: r.text, src: '演示回复', mood: r.mood });
      if (intent === 'start' && nt) S.chat.push({ card: nt.id });
      if (intent === 'tired') S.chat.push({ opts: [['mode', 'light', '换成轻量版'], ['mode', 'one', '只做一件'], ['mode', 'rest', '今天休息']] });
      if (intent === 'stuck' && nt) S.chat.push({ card: nt.id });
      startDrip();
    }, 700 + Math.min(900, said.length * 30));
  }, 500);
}
function flushOut() {
  if (OUT.busy || !OUT.list.length) return;
  OUT.busy = true;
  const items = OUT.list.splice(0), intent = (items.find(x => x.intent !== 'free') || items[0]).intent, text = items.map(x => x.text).join('\n').slice(0, 500);
  UI.typing = true; render();
  // 记下已有消息，新到的伙伴消息拆成气泡一条条发出来
  UI.known = new Set((S.chat || []).map(m => m.id).filter(Boolean));
  push('POST', '/api/chat', { text, intent }).then(d => {
    UI.typing = false;
    if (d && d.silent) UI.seenOnly = true;
    if (d && d.memoryHint) UI.memHint = d.memoryHint;
    if (d && !d.silent) startDrip(); else { UI.known = null; render(); }
  }).finally(() => { OUT.busy = false; if (OUT.list.length) flushOut(); });
}

/* ---------- 动作 ---------- */
const ACTIONS = {
  tab: v => go(v),
  landing: () => { UI.sheet = null; S.view = 'landing'; render(); },
  top: () => window.scrollTo({ top: 0, behavior: reduced() ? 'auto' : 'smooth' }),
  theme: (v, b, e) => switchTheme(isDark() ? 'light' : 'dark', e ? e.clientX : innerWidth / 2, e ? e.clientY : 40),
  palette: () => { UI.palette = { q: '', i: 0 }; renderLayers(); requestAnimationFrame(() => document.getElementById('palq')?.focus()); },
  palClose: () => { if (!UI.palette || UI.palette.out) return; UI.palette.out = true; renderLayers(); setTimeout(() => { UI.palette = null; renderLayers(); }, reduced() ? 0 : 160); },
  palRun: v => { const x = paletteItems()[+v]; UI.palette = null; renderLayers(); if (x) x[3](); },
  reset: () => { const g = S.goalId === 'live' ? 'run10k' : S.goalId; S = fresh(g, 'app'); UI.sheet = null; render(); toast('演示数据已重置'); },
  demoTick: (v, b) => {
    const r = b.getBoundingClientRect(); UI.demo[+v] = !UI.demo[+v]; render();
    if (UI.demo[+v]) { burst(r.left + 24, r.top + r.height / 2, 14); if (UI.demo.every(Boolean)) setTimeout(() => burstAt(document.querySelector('.hd-count'), 40, 2.2), 240); }
  },
  sheet: (v, b) => openSheet(v, b && b.dataset.id),
  close: () => {
    const sh = UI.sheet; if (!sh) return;
    closeSheet(s => { if (s.type === 'task' && s.snap !== snapshot()) feedback(s.id, s.snap); else render(); });
  },
  startTask: (v, b) => { const k = b && b.closest('[data-key]'); startFocus(v, k && !k.closest('#island') ? `[data-key="${k.dataset.key}"]` : undefined); },
  twoMin: v => startFocus(v, `[data-key="task-${v}"]`, true),
  zoomStage: () => zoomTab('goal', '[data-key="stage"]', '[data-key="road"]'),
  zoomBuddy: () => zoomTab('chat', '[data-key="buddy"]', '[data-key="chat-main"]'),
  voice: v => Voice.toggle(v, () => {
    const cur = v === 'note' ? (st(UI.sheet.id).note || '') : v === 'wnote' ? ((UI.rh || {}).note || '') : (UI.cdraft || '');
    return cur && !/\s$/.test(cur) ? cur + ' ' : cur;
  }, text => {
    if (v === 'note' && UI.sheet) { const id = UI.sheet.id; st(id).note = text; renderLayers(); clearTimeout(UI.noteT); UI.noteT = setTimeout(() => syncTask(id), 600); }
    else if (v === 'wnote') { (UI.rh = UI.rh || {}).note = text; render(); }
    else { UI.cdraft = text; render(); }
  }),
  say: v => say(v),
  askStory: () => { track('story_ask'); say('ask', LIFE().ask); },
  poke: () => (UI.sheet ? closeSheet(pokeNow) : pokeNow()),
  memHintOk: () => { const t = UI.memHint; UI.memHint = null; track('memory_hint_ok'); addMemory(t); },
  memHintNo: () => { UI.memHint = null; render(); },
  inc: (v, b) => {
    const snap = snapshot(), r = b.getBoundingClientRect(), wasAll = allDone(), t = T(v);
    st(v).progress = Math.min(t.target, t.progress + (t.target > 10 ? 5 : 1));
    syncTask(v); feedback(v, snap); celebrate(v, r, wasAll);
  },
  toggle: (v, b) => {
    const snap = snapshot(), r = b.querySelector('.cbx')?.getBoundingClientRect() || b.getBoundingClientRect(), wasAll = allDone(), t = T(v);
    st(v).progress = done(t) ? 0 : 1;
    syncTask(v);
    if (done(T(v))) { feedback(v, snap); celebrate(v, r, wasAll); } else render();
  },
  adj: v => {
    const t = T(UI.sheet.id), s0 = st(t.id);
    if (v === 'full') s0.progress = t.target; else if (v === 'zero') s0.progress = 0;
    else s0.progress = Math.max(0, Math.min(t.target, t.progress + +v));
    render(); syncTask(t.id);
  },
  set: v => { st(UI.sheet.id).progress = +v; render(); syncTask(UI.sheet.id); },
  light: () => { const s0 = st(UI.sheet.id); s0.light = !s0.light; render(); syncTask(UI.sheet.id); },
  skipTask: () => { const s0 = st(UI.sheet.id); s0.skip = !s0.skip; syncTask(UI.sheet.id); closeSheet(() => toast(s0.skip ? '今天跳过这件，不记欠账' : '已恢复')); },
  stuck: () => closeSheet(() => { S.tab = 'chat'; S.lastLine = null; say('stuck'); }),
  mode: v => {
    const snap = snapshot(), c = C();
    S.mode = v;
    S.tasks.forEach((t, i) => { t.light = v === 'light'; t.skip = v === 'one' ? i > 0 : false; });
    const line = { normal: '好，按原计划来。', light: c.lines.tired, one: c.lines.tired, rest: c.lines.rest }[v];
    S.lastLine = v === 'normal' ? null : line;
    if (S.live) push('PUT', '/api/today/mode', { mode: v });
    const fin = () => toast(line, c, snap);
    UI.sheet ? closeSheet(fin) : fin();
  },
  undo: v => {
    const x = island.take(+v); if (!x || !x.undo) return;
    restore(x.undo); S.lastLine = null; render();
    island.show({ kind: 'info', icon: I.undo, text: '已撤销，恢复到刚才的样子' });
    if (S.live) push('POST', '/api/today/restore', { mode: S.mode, tasks: S.tasks });
  },
  toast: v => toast(v),
  day: v => { S.selDay = +v; render(); },
  rseg: v => { S.reviewSeg = v; render(); },
  adopt: (v, b) => {
    const r = b.getBoundingClientRect();
    S.adopted = v === '1'; S.adjusted = S.adopted; render();
    if (S.live) push('POST', '/api/review/adopt', { adopt: S.adopted });
    if (S.adopted) { morphFrom(document.querySelector('.insight .applied'), r); burst(r.left + r.width / 2, r.top + 4, 16, 1, true); island.show({ kind: 'ok', icon: I.check, text: '已加入下周计划', sub: '目标页「本周」可以预览新安排', progress: true }); }
  },
  saveResult: () => {
    const v = +UI.sheet.val, note = UI.sheet.note || '';
    if (S.live) push('POST', '/api/metrics', { value: v, note });
    else (S.extra[S.goalId] = S.extra[S.goalId] || []).push(['今天', v]);
    closeSheet(() => { S.tab = 'goal'; toast(`已记录：${G().metric.name} ${v} ${G().metric.unit}`, C()); });
  },
  feel: v => { UI.sheet.feel = v; renderLayers(); },
  stageNext: () => { S.stageResult = UI.sheet.res; UI.sheet.step = 2; renderLayers(); },
  stageConfirm: (v, b) => {
    const r = b.getBoundingClientRect();
    if (S.live) {
      const feel = UI.sheet.feel || '';
      return closeSheet(async () => { S.tab = 'goal'; render(); const d = await push('POST', '/api/stage/advance', { evidence: S.stageResult, feel }); if (d) { stageWin(d.goal.nextStage || curStage().status === 'current'); burst(r.left + r.width / 2, r.top, 30, 1.8); } });
    }
    S.stageDone = true;
    closeSheet(() => { S.tab = 'goal'; render(); stageWin(true); burst(r.left + r.width / 2, r.top, 30, 1.8); });
  },
  atext: v => { UI.sheet.text = v; renderLayers(); },
  adjustGen: () => {
    UI.sheet.step = 1.5; renderLayers();
    if (S.live) {
      const sh = UI.sheet;
      return API.req('POST', '/api/adjust/preview', { text: sh.text }).then(d => { if (UI.sheet !== sh) return; Object.assign(sh, { step: 2, change: d.change, draftId: d.draftId, src: d.source }); renderLayers(); })
        .catch(e => { if (UI.sheet === sh) { sh.step = 1; renderLayers(); } handleErr(e, false); });
    }
    setTimeout(() => { if (UI.sheet && UI.sheet.type === 'adjust') { UI.sheet.step = 2; renderLayers(); } }, 1400);
  },
  adjustApply: () => {
    const ok = () => island.show({ kind: 'ok', icon: I.sliders, text: '调整已采纳，从下周起生效', sub: '历史记录不变', progress: true });
    if (S.live) { const id = UI.sheet.draftId; return closeSheet(async () => { S.tab = 'goal'; render(); const d = await push('POST', '/api/adjust/apply', { draftId: id }); if (d) ok(); }); }
    S.adjusted = true; S.adopted = true; closeSheet(() => { S.selDay = 6; S.tab = 'goal'; render(); ok(); }); },
  fToggle: () => { const f = UI.focus; anchorFocus(f); f.run = !f.run; f.ranFrom = f.run ? Date.now() : null; saveFocus(); renderLayers(); },
  fSpeed: () => { const f = UI.focus; if (S.live) return; anchorFocus(f); f.speed = f.speed > 1 ? 1 : 60; f.ranFrom = f.run ? Date.now() : null; saveFocus(); renderLayers(); },
  fCue: () => { const off = !cueOff(); try { localStorage.setItem('du-cue', off ? '0' : '1'); } catch (e) { /* 忽略 */ } if (off) track('companion_cue_off'); renderLayers(); },
  // 先做 2 分钟到点：继续就把这件做完整，到这就好就按已做的时间记一部分
  fGoOn: () => { const f = UI.focus; f.two = false; f.ask = false; f.base = f.el; f.t0 = Date.now(); f.run = true; f.ranFrom = Date.now(); saveFocus(); runFocus(); renderLayers(); },
  fCancel: () => endFocus(() => render()),
  fEnd: () => {
    const wasAll = allDone(), id = UI.focus && UI.focus.id;
    endFocus(f => {
      const t = T(f.id), min = Math.round(f.el / 60);
      if (t.kind === 'duration') st(f.id).progress = Math.min(t.target, Math.max(t.progress, f.two ? Math.max(1, min) : min));
      else if (!f.two) st(f.id).progress = t.target;
      track(done(T(f.id)) ? 'focus_done' : 'focus_partial', { two: !!f.two });
      syncTask(f.id); feedback(f.id, f.snap);
    });
    setTimeout(() => {
      if (!id || !done(T(id))) return;
      burstAt(document.querySelector(`[data-key="task-${id}"] .tc-done`), 16, 1, true);
      if (allDone() && !wasAll) setTimeout(() => burstAt(document.querySelector('.hero-sky .hs-ring'), 42, 2.4), 260);
    }, reduced() ? 0 : 620);
  },
  // 收起：计时继续，变成晨光岛里的「● 专注中 18:24」；点一下回来
  fMin: () => zoom('.focus', () => { UI.focus.min = true; UI.focus.vt = true; render(); }, '.isl-body'),
  fRestore: () => { if (!UI.focus) return; zoom('.isl-body', () => { UI.focus.min = false; UI.focus.vt = !!document.startViewTransition && !reduced(); UI.sheet = null; render(); }, '.focus'); },
  // 建目标
  obStart: () => {
    if (!ME) { UI.auth = { mode: 'register', next: 'onboard' }; S.view = 'auth'; UI.sheet = null; return render(); }
    S.view = 'onboard'; S.ob = freshOb(); UI.sheet = null; render(); focusWish(); },
  demo: () => {
    const g = S.goalId === 'live' ? 'run10k' : S.goalId; S = fresh(g, 'app'); render(); track('demo_open'); toast('已载入示例：第 27 天的进度与记录（演示数据）');
    // 演示伙伴主动开口：真实账号里由服务器按时段和主动程度决定
    setTimeout(() => { if (!S.live && S.view === 'app' && S.tab !== 'chat') invite(C().lines.greet(USER)); }, 4500);
  },
  obPick: v => { S.ob.pick = v; S.ob.wish = EX.find(x => x[0] === v)[2]; render(); },
  obSet: (v, b) => { S.ob[b.dataset.k] = +v; render(); },
  obBack: () => { if (S.ob.step <= 1) S.view = 'landing'; else S.ob.step = S.ob.step === 4 ? 2 : S.ob.step - 1; render(); },
  obNext: () => { if (S.ob.step === 1 && !S.ob.wish.trim()) return; S.ob.step++; if (S.ob.step === 5) UI.cast = castState('onboard'); render(); },
  obGen: () => {
    S.ob.step = 3; UI.gen = 0; UI.genFast = false; if (S.live) UI.draft = null;
    clearTimeout(UI.genT); render();
    const total = () => S.live ? (UI.draft ? UI.draft.plan.stages.length : 4) : D.goals[pickGoal()].stages.length;
    // 光束每到一个节点走一步；结果先回来就加快走完，晚回来就停在最后一个节点等
    const step = () => {
      if (S.view !== 'onboard' || S.ob.step !== 3) return;
      if (UI.gen < total()) { UI.gen++; render(); UI.genT = setTimeout(step, UI.genFast ? 240 : S.live ? 1600 : 720); return; }
      if (S.live && !UI.draft) return;
      UI.genT = setTimeout(() => { if (S.view === 'onboard' && S.ob.step === 3) { S.ob.step = 4; S.ob.swapped = {}; render(); } }, reduced() ? 200 : 900);
    };
    UI.genT = setTimeout(step, 450);
    if (S.live) {
      const o = S.ob;
      API.req('POST', '/api/drafts', { wish: o.wish, start: o.start, time: o.time, weeks: o.weeks, count: o.count, limit: o.limit })
        .then(d => { UI.draft = { id: d.draftId, plan: d.plan, source: d.source }; UI.genFast = true; clearTimeout(UI.genT); render(); step(); })
        .catch(e => { clearTimeout(UI.genT); S.ob.step = 2; render(); handleErr(e, false); });
    }
  },
  obSwap: v => { S.ob.swapped[v] = !S.ob.swapped[v]; render(); },
  obCount: v => {
    const n = +v, cur = S.live && UI.draft ? UI.draft.plan.stages[0].tasks.length : S.ob.count;
    S.ob.count = n;
    if (n === cur) return render();
    if (S.live && UI.draft) return revisePlan('', n);
    S.ob.swapped = {}; render();
  },
  goalCount: async v => {
    const n = +v; if (n === N() || UI.busy) return;
    if (!S.live) return toast(`示例目标固定为每天三件。登录后建自己的目标，就可以在这里切换${NZ(n)}件`);
    UI.busy = 'count'; render();
    const d = await push('POST', '/api/goal/count', { count: n });
    UI.busy = null; render();
    if (d && d.recount) toast(`${(d.recount.note || `已改成每天${NZ(n)}件`).replace(/[。.！!]+$/, '')}${d.recount.from === 'today' ? '，今天起生效' : '。今天已经开始记录，明天起生效'}`, C());
  },
  obFinish: v => {
    if (v !== 'skip' && UI.cast && needAdult(UI.cast) && !UI.cast.adultOk) return toast('请先确认已年满 18 周岁，或换一种相处方式', 'err');
    if (S.live) {
      if (!UI.draft) { S.ob.step = 2; return render(); }
      const sw = Object.keys(S.ob.swapped).filter(k => S.ob.swapped[k]);
      const cv = UI.cast;
      return push('POST', '/api/goals', { draftId: UI.draft.id, swapped: sw, ...(v === 'skip' || !cv ? {} : { companionId: cv.pick }) }, { enter: true })
        .then(d => {
          if (!d) return;
          if (v !== 'skip' && cv) applyCast(cv);
          UI.draft = null; UI.cast = null; S.tab = 'today'; render(); toast('方案已生效，今天的事已经排好', C());
          setTimeout(() => { if (S.chat && S.chat.length) invite(S.chat[S.chat.length - 1].t); }, 1800);
        });
    }
    const gid = pickGoal(), cv = UI.cast, sw = S.ob.swapped;
    S = fresh(gid, 'app');
    if (v !== 'skip' && cv) applyCast(cv);
    UI.cast = null;
    S.tasks.forEach(t => { if (sw[t.id]) t.light = true; });
    render(); toast('方案已生效。为方便体验，已载入第 27 天的示例记录', C());
  },
};
const focusWish = () => requestAnimationFrame(() => document.querySelector('[data-in="wish"]')?.focus({ preventScroll: true }));

/* ---------- 事件 ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
  const act = ACTIONS[b.dataset.a]; if (!act) return;
  e.preventDefault(); act(b.dataset.v, b, e);
});
document.addEventListener('input', e => {
  const k = e.target.dataset.in; if (!k) return;
  const val = e.target.value;
  const sync = (sel, ok) => { const el = document.querySelector(sel); if (el) el.disabled = !ok; };
  if (k === 'wish') { S.ob.wish = val; if (!EX.find(x => x[2] === val)) S.ob.pick = null; render(); }
  if (k === 'start' || k === 'limit') S.ob[k] = val;
  if (k === 'note') { const id = UI.sheet.id; st(id).note = val; clearTimeout(UI.noteT); UI.noteT = setTimeout(() => syncTask(id), 600); }
  if (k === 'rnote') UI.sheet.note = val;
  if (k === 'aEmail' || k === 'aName' || k === 'aPass') UI.auth[{ aEmail: 'email', aName: 'name', aPass: 'pass' }[k]] = val;
  if (k === 'rval') { UI.sheet.val = val.trim(); sync('[data-a="saveResult"]', UI.sheet.val && !isNaN(+UI.sheet.val)); }
  if (k === 'sres') { UI.sheet.res = val.trim(); sync('[data-a="stageNext"]', UI.sheet.res && UI.sheet.feel !== '有疼痛'); }
  if (k === 'atext') { UI.sheet.text = val.trim(); sync('[data-a="adjustGen"]', UI.sheet.text); }
  if (k === 'palq') { UI.palette.q = val; UI.palette.i = 0; renderLayers(); }
  if (k === 'cdraft') UI.cdraft = val;
  if (k === 'wnote') (UI.rh = UI.rh || {}).note = val;
  save();
});
document.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target;
  if (f.dataset.form === 'auth') return submitAuth();
  const m = f.m.value.trim(); if (!m) return;
  f.m.value = '';
  if (f.dataset.form === 'chat') { UI.cdraft = ''; say('free', m); }
  if (f.dataset.form === 'mem') addMemory(m);
  if (f.dataset.form === 'obAdjust') S.live && UI.draft ? revisePlan(m) : toast('已收到。正式版会据此重新生成方案（演示未接入 AI）');
});
document.addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); UI.palette ? ACTIONS.palClose() : ACTIONS.palette(); return; }
  if (UI.palette) {
    const n = paletteItems().length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); UI.palette.i = (Math.min(UI.palette.i, n - 1) + (e.key === 'ArrowDown' ? 1 : -1) + n) % Math.max(1, n); renderLayers();
      document.querySelector('.pal-i.on')?.scrollIntoView({ block: 'nearest' });
    }
    if (e.key === 'Enter') { e.preventDefault(); ACTIONS.palRun(Math.min(UI.palette.i, n - 1)); }
    if (e.key === 'Escape') ACTIONS.palClose();
    return;
  }
  if (e.key === 'Escape' && UI.sheet) ACTIONS.close();
  if (e.key === 'Enter' && !e.shiftKey && e.target.dataset?.in === 'wish' && !e.isComposing) { e.preventDefault(); ACTIONS.obNext(); }
});

/* 图表悬停：只更新十字线与提示，不重绘页面 */
document.addEventListener('pointermove', e => {
  const wrap = e.target.closest?.('[data-chart]');
  const mag = e.target.closest?.('.magnet');
  if (mag && e.pointerType === 'mouse' && !reduced()) {
    const r = mag.getBoundingClientRect();
    mag.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * .18}px, ${(e.clientY - r.top - r.height / 2) * .3}px)`;
  }
  if (!wrap) return;
  const pts = JSON.parse(wrap.dataset.pts), svg = wrap.querySelector('svg'), r = svg.getBoundingClientRect(), k = (+wrap.dataset.w) / r.width;
  const x = (e.clientX - r.left) * k;
  let best = 0; pts.forEach((p, i) => { if (Math.abs(p[0] - x) < Math.abs(pts[best][0] - x)) best = i; });
  const p = pts[best];
  const ln = svg.querySelector('.cx-line'), dot = svg.querySelector('.cx-dot'), tip = wrap.querySelector('.chart-tip');
  ln.setAttribute('x1', p[0]); ln.setAttribute('x2', p[0]); dot.setAttribute('cx', p[0]); dot.setAttribute('cy', p[1]);
  tip.innerHTML = `<small>${esc(p[2])}</small><b>${p[3]} ${esc(wrap.dataset.unit)}</b>`;
  tip.style.left = `${p[0] / k}px`; tip.style.top = `${p[1] / k}px`;
  wrap.classList.add('hover');
}, { passive: true });
document.addEventListener('pointerout', e => {
  const wrap = e.target.closest?.('[data-chart]'); if (wrap && !wrap.contains(e.relatedTarget)) wrap.classList.remove('hover');
  const mag = e.target.closest?.('.magnet'); if (mag && !mag.contains(e.relatedTarget)) mag.style.transform = '';
});

/* 落地页导航随滚动加底 */
function onScroll() {
  document.body.classList.toggle('scrolled', scrollY > 8);
  // 介绍页第一屏是暗场舞台：导航在舞台上方时用浅色字
  const hero = S.view === 'landing' && document.querySelector('.stage-hero');
  document.body.classList.toggle('on-stage', !!hero && scrollY < hero.offsetHeight - 64);
}
window.addEventListener('scroll', onScroll, { passive: true });
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => render());

initPointerFx();
render();
if (S.view === 'onboard' && S.ob.step === 3) ACTIONS.obGen();
