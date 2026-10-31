/* Day UP V3.1 · 镜头与光：共享元素转场、按钮变形、光束生长、逐字浮现、滚动叙事。
   只动 transform / opacity / filter；减少动态效果时直接切换，由 CSS 降级为淡入淡出。 */
'use strict';

const SPRING = 'cubic-bezier(.2, .8, .2, 1)';

/* ---------- 共享元素转场 ----------
   from / to 都是选择器（用 data-key 定位，重绘后依然有效）。
   支持 View Transitions 时，用同一个 view-transition-name 把旧元素和新元素接起来：元素从原位放大铺满，返回时缩回；
   不支持时用 FLIP：新元素从旧元素的位置和大小放大到位。 */
let vtStyle = null, vtBusy = false;
function vtName(sel) {
  vtStyle = vtStyle || document.head.appendChild(document.createElement('style'));
  vtStyle.textContent = sel ? `${sel} { view-transition-name: du-zoom; }` : '';
}
const inView = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
function zoom(fromSel, update, toSel, done) {
  const from = fromSel && document.querySelector(fromSel);
  const r0 = from && inView(from) ? from.getBoundingClientRect() : null;
  const finish = () => { if (done) done(); };
  if (!r0 || reduced() || vtBusy) { update(); finish(); return; }
  if (document.startViewTransition) {
    vtBusy = true;
    vtName(fromSel);
    document.documentElement.classList.add('vt-zoom');
    let vt;
    try {
      vt = document.startViewTransition(() => { update(); const to = document.querySelector(toSel); vtName(to && inView(to) ? toSel : ''); });
    } catch (e) { vtName(''); document.documentElement.classList.remove('vt-zoom'); vtBusy = false; update(); finish(); return; }
    vt.finished.catch(() => {}).finally(() => { vtName(''); document.documentElement.classList.remove('vt-zoom'); vtBusy = false; finish(); });
    return;
  }
  update();
  const to = document.querySelector(toSel);
  if (to) flipFrom(to, r0, { fade: true });
  setTimeout(finish, 480);
}
/** FLIP：el 已经在新位置，从 r0（旧位置与大小）动画回到原位。 */
function flipFrom(el, r0, { fade = false, dur = 520 } = {}) {
  if (!el || !r0 || reduced()) return null;
  const r1 = el.getBoundingClientRect(); if (!r1.width || !r1.height) return null;
  const sx = r0.width / r1.width, sy = r0.height / r1.height, dx = r0.left - r1.left, dy = r0.top - r1.top;
  return el.animate([
    { transformOrigin: '0 0', transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, opacity: fade ? .35 : 1 },
    { transformOrigin: '0 0', transform: 'none', opacity: 1 },
  ], { duration: dur, easing: SPRING });
}
/** 按钮原位变形：新元素（例如「✓ 已完成」胶囊）从按钮的位置长出来，里面的字稍后淡入。 */
function morphFrom(el, r0) {
  if (!flipFrom(el, r0, { dur: 560 })) return;
  [...el.children].forEach(c => c.animate([{ opacity: 0, filter: 'blur(4px)' }, { opacity: 0, offset: .35 }, { opacity: 1, filter: 'blur(0)' }], { duration: 560, easing: 'ease-out' }));
}

/* ---------- 逐字浮现：每个字从轻微模糊、略微下移变清晰 ----------
   中文按字、英文和数字按词拆开；整句最多 total 毫秒走完。以后接流式输出时，新到的片段也可以直接用它。 */
function speakHTML(text, { delay = 0, total = 1500, step = 32 } = {}) {
  const parts = String(text).match(/[A-Za-z0-9'’.,:%+\-/]+|\s+|./gsu) || [];
  const n = parts.filter(p => p.trim()).length;
  const s = Math.max(8, Math.min(step, total / Math.max(1, n)));
  let k = 0;
  return `<span class="spk" style="--spk-d:${delay}ms;--spk-s:${s.toFixed(1)}ms"><span class="sr">${esc(text)}</span>${parts.map(p => p.trim() ? `<span class="ch" aria-hidden="true" style="--k:${k++}">${esc(p)}</span>` : `<span aria-hidden="true">${esc(p)}</span>`).join('')}</span>`;
}

/* ---------- 光束：沿 SVG 路径移动的光点 ----------
   路径本身用 stroke-dashoffset 画出来（CSS）；这里只负责光点。光点用 transform 平移，按路径长度分配关键帧。 */
function beamDots(root, { dur = 1300, delay = 0 } = {}) {
  if (reduced()) return;
  const svg = [...root.querySelectorAll('svg')].find(x => x.getBoundingClientRect().width > 0); if (!svg) return;
  const vb = svg.viewBox.baseVal, rs = svg.getBoundingClientRect(), rr = root.getBoundingClientRect();
  const kx = rs.width / vb.width, ky = rs.height / vb.height, ox = rs.left - rr.left, oy = rs.top - rr.top;
  const trunk = svg.querySelector('[data-trunk]');
  svg.querySelectorAll('[data-branch]').forEach(br => {
    const segs = [trunk, br].filter(Boolean), pts = [];
    let acc = 0;
    segs.forEach(p => {
      const L = p.getTotalLength(), n = Math.max(4, Math.round(L / 18));
      for (let i = pts.length ? 1 : 0; i <= n; i++) { const q = p.getPointAtLength(L * i / n); pts.push({ x: q.x, y: q.y, d: acc + L * i / n }); }
      acc += L;
    });
    const dot = document.createElement('i'); dot.className = 'bm-dot'; dot.setAttribute('aria-hidden', 'true');
    root.appendChild(dot);
    dot.animate(pts.map((q, i) => ({ offset: q.d / acc, transform: `translate(${(ox + q.x * kx).toFixed(1)}px, ${(oy + q.y * ky).toFixed(1)}px)`, opacity: i === pts.length - 1 ? 0 : 1 })),
      { duration: dur, delay, easing: 'cubic-bezier(.45, 0, .25, 1)', fill: 'both' }).finished.then(() => dot.remove()).catch(() => dot.remove());
  });
}

/* ---------- 介绍页：光束在滚动到时生长；sticky 滚动叙事切换样机屏幕 ---------- */
let beamIO = null, storyIO = null;
function observeLanding() {
  const beams = document.querySelectorAll('[data-beam]:not(.go)');
  if (beams.length) {
    if (!('IntersectionObserver' in window)) beams.forEach(b => { b.classList.add('go'); UI.beams[b.dataset.beam] = true; });
    else {
      beamIO = beamIO || new IntersectionObserver(es => es.forEach(en => {
        if (!en.isIntersecting) return;
        const b = en.target; beamIO.unobserve(b);
        UI.beams[b.dataset.beam] = true; b.classList.add('go');
        beamDots(b, { dur: 1300 });
      }), { threshold: .55 });
      beams.forEach(b => beamIO.observe(b));
    }
  }
  const steps = document.querySelectorAll('[data-st]');
  if (steps.length && 'IntersectionObserver' in window) {
    storyIO = storyIO || new IntersectionObserver(es => es.forEach(en => {
      if (!en.isIntersecting) return;
      const i = +en.target.dataset.st; if (UI.scene === i) return;
      UI.scene = i;
      document.querySelectorAll('[data-scene]').forEach(s => { s.dataset.scene = i; });
      document.querySelectorAll('[data-st]').forEach(s => s.classList.toggle('on', +s.dataset.st === i));
      document.querySelectorAll('[data-scene-dot]').forEach(s => s.classList.toggle('on', +s.dataset.sceneDot === i));
    }), { rootMargin: '-45% 0px -45% 0px' });
    steps.forEach(s => storyIO.observe(s));
  }
}
