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
  // 中文标点不能出现在行首（或开引号留在行尾）：把闭合标点并到前一个字、开引号并到后一个字，每个片段都是 inline-block
  const parts = (String(text).match(/[A-Za-z0-9'’.,:%+\-/]+|\s+|./gsu) || []).reduce((a, p) => {
    const last = a[a.length - 1];
    if (last != null && /^[，。、；：！？」』）》…”’·\])]+$/u.test(p) && last.trim()) a[a.length - 1] = last + p;
    else if (last != null && /[「『（《“‘\[(]$/u.test(last) && p.trim()) a[a.length - 1] = last + p;
    else a.push(p);
    return a;
  }, []);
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

/* ---------- 指针跟随：主卡随指针轻微倾斜，天空里的星星、太阳按不同深度视差 ----------
   只写 rotate 属性和 --px/--py 变量，不碰 transform，进场动画照常；触屏和减少动态效果时不启用。 */
(() => {
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  let cur = null, raf = 0, last = null;
  const reset = el => { el.classList.remove('tilting'); el.style.rotate = ''; el.style.removeProperty('--px'); el.style.removeProperty('--py'); };
  document.addEventListener('pointermove', e => {
    if (!fine.matches || reduced() || e.pointerType !== 'mouse') return;
    const el = e.target.closest && e.target.closest('[data-tilt]');
    if (el !== cur) { if (cur) reset(cur); cur = el; }
    if (!el) return;
    last = e;
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0; if (!cur || !last) return;
      const r = cur.getBoundingClientRect();
      const nx = Math.max(-1, Math.min(1, (last.clientX - r.left) / r.width * 2 - 1)), ny = Math.max(-1, Math.min(1, (last.clientY - r.top) / r.height * 2 - 1));
      const mag = Math.hypot(nx, ny);
      cur.classList.add('tilting');
      // 大卡片倾斜角度要小：宽 700px 左右时最多约 1.6°
      cur.style.rotate = mag < .01 ? '' : `${(-ny).toFixed(3)} ${nx.toFixed(3)} 0 ${(mag * Math.min(2.2, 1100 / r.width)).toFixed(2)}deg`;
      cur.style.setProperty('--px', nx.toFixed(3)); cur.style.setProperty('--py', ny.toFixed(3));
    });
  }, { passive: true });
  document.addEventListener('pointerleave', () => { if (cur) reset(cur); cur = null; });
  addEventListener('blur', () => { if (cur) reset(cur); cur = null; });
})();

/* ---------- 滚动到才进场：首屏以下的卡片先停在进场动画的第一帧，滚到视口里再播放 ----------
   只处理新插入的节点（增量更新保留的旧节点不会重播）。脚本出错或浏览器不支持时，动画照常直接播放，内容不会一直隐藏。 */
let tileIO = null;
function revealTiles(root) {
  if (!('IntersectionObserver' in window) || reduced()) return;
  tileIO = tileIO || new IntersectionObserver(es => {
    let k = 0;
    es.forEach(en => {
      if (!en.isIntersecting) return;
      const el = en.target; tileIO.unobserve(el);
      el.style.animationDelay = `${k++ * 70}ms`;
      el.style.animationPlayState = '';
    });
  }, { rootMargin: '0px 0px -8% 0px' });
  root.querySelectorAll('.bento > *, .b-tasks > .task, .b-kpis > .kpi').forEach(el => {
    if (el._rv) return; el._rv = 1;
    if (el.classList.contains('b-tasks') || el.classList.contains('b-kpis')) return;
    if (el.getBoundingClientRect().top < innerHeight * .96) return;
    el.style.animationPlayState = 'paused';
    tileIO.observe(el);
  });
}
