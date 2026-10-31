/* Day UP V3.1 · 晨光岛：页面顶部居中的小胶囊。
   平时只显示今天的进度（专注计时收起时显示剩余时间）；有事件时用弹簧展开，停留几秒后收回，多个事件排队依次出现。
   形状由左右两个圆和中间一段矩形拼成，展开、收回只改 transform，手机上也能保持流畅。
   对外：island.show({ kind, text, title, sub, icon, companion, progress, action, undo, dwell }) → id
         island.sync() 每次渲染后刷新常驻态；island.take(id) 取回可撤销的事件。 */
'use strict';

const island = (() => {
  const el = document.getElementById('island');
  el.innerHTML = '<div class="isl-shape" aria-hidden="true"><i class="isl-glow"></i><i class="isl-cap"></i><i class="isl-mid"></i><i class="isl-cap"></i></div>'
    + '<div class="isl-body"></div><div class="isl-measure" aria-hidden="true"></div>';
  const [glow, capL, mid, capR] = el.querySelectorAll('.isl-shape i');
  const body = el.querySelector('.isl-body'), meas = el.querySelector('.isl-measure');
  const U = 100;               // 形状零件的基准边长（px），见 island.css
  const held = new Map();      // 可撤销的事件：收起后十几秒内仍能撤销
  let cur = null, queue = [], seq = 0, timer = 0, left = 0, armedAt = 0, hovering = false;
  let shownKey = '', shownHtml = '', size = { w: 0, h: 0 };

  /* ---------- 形状：w × h 的胶囊 = 两个直径 h 的圆 + 中间宽 w-h 的矩形 ---------- */
  function shape(w, h) {
    if (w === size.w && h === size.h) return;
    const k = h / U;
    capL.style.transform = `translate(${-w / 2}px, 0) scale(${k})`;
    capR.style.transform = `translate(${w / 2 - h}px, 0) scale(${k})`;
    mid.style.transform = `translate(${-w / 2 + h / 2}px, 0) scale(${Math.max(0, w - h) / U}, ${k})`;
    glow.style.transform = `translate(${-w / 2}px, ${h * .2}px) scale(${w / U}, ${k})`;
    body.style.width = w + 'px'; body.style.height = h + 'px';
    size = { w, h };
  }
  function measure(html) {
    meas.innerHTML = html;
    const r = meas.firstElementChild.getBoundingClientRect();
    meas.innerHTML = '';
    return { w: Math.ceil(r.width), h: Math.ceil(r.height) };
  }

  /* ---------- 内容 ---------- */
  function baseView() {
    const f = UI.focus;
    if (f && f.min) {
      const t = T(f.id), rest = Math.max(0, t.target * 60 - f.el);
      const mm = String(Math.floor(rest / 60)).padStart(2, '0'), ss = String(Math.floor(rest % 60)).padStart(2, '0');
      return { key: 'mini', state: 'mini', html: `<button class="isl-row mini" data-isl="focus" aria-label="回到专注计时：${esc(t.title)}">
        <i class="isl-rec ${f.run ? '' : 'paused'}"></i><span>${rest ? f.run ? '专注中' : '已暂停' : '完成了'}</span><b class="num">${mm}:${ss}</b></button>` };
    }
    if (S.view === 'app' && !(f && !f.min) && !UI.palette && !UI.cast) {
      const rest = S.mode === 'rest', n = active().length, dc = doneCount(), p = daylight();
      return { key: 'idle', state: 'idle', html: `<button class="isl-row idle" data-isl="peek" aria-label="${rest ? '今天休息' : `今天完成 ${dc}/${n}`}，查看下一件">
        <i class="isl-sun ${rest ? 'moon' : ''}" style="--p:${p.toFixed(2)}"></i><b class="num">${rest ? '休息' : `${dc}/${n}`}</b></button>` };
    }
    return { key: 'hidden', state: 'hidden', html: '' };
  }
  function eventView(x) {
    const ic = x.companion ? `<span class="isl-av">${av(x.companion, 36)}</span>` : `<span class="isl-ic k-${x.kind}">${x.icon || (x.kind === 'err' ? I.heart : I.check)}</span>`;
    const btn = x.undo ? `<button class="isl-btn" data-a="undo" data-v="${x.id}">${I.undo}撤销</button>`
      : x.action ? `<button class="isl-btn go" data-isl="act">${esc(x.action.label)}</button>` : '';
    return { key: 'ev' + x.id, state: 'event', html: `<div class="isl-row ev k-${x.kind}" ${x.action ? 'data-isl="act"' : ''} role="${x.kind === 'err' ? 'alert' : 'status'}">
      ${ic}<div class="isl-tx">${x.title ? `<small>${esc(x.title)}</small>` : ''}<p>${esc(x.text)}</p>${x.sub ? `<small class="sub">${esc(x.sub)}</small>` : ''}</div>${btn}
      ${x.progress ? `<i class="isl-line" style="--dur:${x.dwell}ms" aria-hidden="true"></i>` : ''}</div>` };
  }

  function paint() {
    const v = cur ? eventView(cur) : baseView();
    el.dataset.state = v.state;
    el.dataset.kind = cur ? cur.kind : '';
    if (v.key === shownKey && v.html === shownHtml) return;
    if (!v.html) { shownKey = v.key; shownHtml = ''; dropOld(); body.innerHTML = ''; shape(26, 26); return; }
    const sz = measure(v.html);
    if (v.key === shownKey) patch(body, v.html);          // 同一种状态（例如计时在走）：原地更新，不重播进场
    else {
      dropOld();
      body.innerHTML = v.html;
    }
    shownKey = v.key; shownHtml = v.html;
    shape(sz.w, sz.h);
  }
  /* 旧内容在原位淡出，新内容带一点模糊淡入，形状同时用弹簧变到新尺寸 */
  function dropOld() {
    const old = body.firstElementChild; if (!old || reduced()) return;
    const ghost = old.cloneNode(true);
    ghost.classList.add('isl-ghost'); ghost.removeAttribute('role'); ghost.setAttribute('aria-hidden', 'true');
    ghost.querySelectorAll('button').forEach(b => b.setAttribute('tabindex', '-1'));
    ghost.style.width = size.w + 'px';
    el.appendChild(ghost);
    setTimeout(() => ghost.remove(), 220);
  }

  /* ---------- 队列 ---------- */
  function arm(ms) { clearTimeout(timer); left = ms; armedAt = performance.now(); timer = setTimeout(hide, ms); }
  function next() {
    if (cur) return;
    cur = queue.shift() || null;
    paint();
    if (cur) arm(cur.dwell);
  }
  function hide() {
    clearTimeout(timer);
    if (!cur) return;
    cur = null; hovering = false; el.classList.remove('hold');
    paint();
    setTimeout(next, queue.length && !reduced() ? 300 : 0);
  }
  function show(o) {
    const x = { id: ++seq, kind: 'info', ...o };
    x.dwell = x.dwell || (x.kind === 'invite' ? 6500 : x.kind === 'err' ? 5200 : x.undo ? 5000 : 3800);
    if (x.undo) { held.set(x.id, { ...x, at: Date.now() }); for (const [k, v] of held) if (Date.now() - v.at > 20000) held.delete(k); }
    if ((cur && cur.text === x.text) || queue.some(q => q.text === x.text)) return x.id;
    queue.push(x);
    // 排队最多 3 条：先丢掉不带撤销、也不是出错的那条
    if (queue.length > 3) { const i = queue.findIndex(q => !q.undo && q.kind !== 'err'); queue.splice(i >= 0 ? i : 0, 1); }
    if (!cur) next();
    else if (!hovering && !cur.undo && performance.now() - armedAt > 1200) arm(300);   // 新事件来了，当前这条已经看过一会儿就早点收起（带撤销的不催）
    return x.id;
  }
  function take(id) {
    const x = held.get(id); held.delete(id);
    if (cur && cur.id === id) hide();
    queue = queue.filter(q => q.id !== id);
    return x || null;
  }

  /* ---------- 交互 ---------- */
  function peek() {
    const nt = nextTask();
    if (S.mode === 'rest') return show({ kind: 'info', icon: I.moon, text: '今天是休息日', sub: '休息不算中断，明天照常' });
    if (!nt) return show({ kind: 'done', icon: I.sun, text: `今天的${NZ(active().length)}件都完成了`, sub: '太阳已经升起来了' });
    show({ kind: 'peek', icon: I.play, title: `今天 ${doneCount()}/${active().length} · 下一件`, text: nt.title,
      action: { label: '开始', run: () => { if (S.tab !== 'today') go('today'); startFocus(nt.id, '.isl-body'); } } });
  }
  el.addEventListener('click', e => {
    const t = e.target.closest('[data-isl]'); if (!t) return;
    const k = t.dataset.isl;
    if (k === 'act' && cur && cur.action) { const a = cur.action; hide(); a.run(); }
    else if (k === 'peek') peek();
    else if (k === 'focus' && UI.focus) ACTIONS.fRestore();
  });
  const hold = () => { if (!cur || hovering) return; hovering = true; clearTimeout(timer); left -= performance.now() - armedAt; el.classList.add('hold'); };
  const release = () => { if (!hovering) return; hovering = false; el.classList.remove('hold'); if (cur) arm(Math.max(1400, left)); };
  el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') hold(); });
  el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') release(); });
  el.addEventListener('focusin', hold);
  el.addEventListener('focusout', e => { if (!el.contains(e.relatedTarget)) release(); });
  // 手指向上轻扫：提前收起
  let y0 = null;
  el.addEventListener('pointerdown', e => { y0 = e.clientY; }, { passive: true });
  el.addEventListener('pointerup', e => { if (y0 != null && y0 - e.clientY > 24 && cur) hide(); y0 = null; }, { passive: true });
  el.addEventListener('keydown', e => { if (e.key === 'Escape' && cur) { e.stopPropagation(); hide(); } });

  /** 收起某一类事件（例如进入全屏专注时，不再显示伙伴的主动消息） */
  function drop(kind) { queue = queue.filter(q => q.kind !== kind); if (cur && cur.kind === kind) hide(); }

  return { show, sync: paint, take, hide, peek, drop };
})();
