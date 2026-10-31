/* Day UP V3.1 · 45 秒发布短片：全自动 HTML 动画，可直接录屏。
   ?ratio=9x16 切换竖屏；?autoplay=1 打开即播放。全部使用示例数据，不发任何网络请求。
   分镜：0–5 暗场与一点光 → 5–10 光束分叉 → 10–20 便当格展开、三件依次完成 → 20–27 晨光岛与对话
        → 27–34 状态不好换轻量版 → 34–40 周回顾 → 40–45 拉回全景、金属字收尾 */
'use strict';

(() => {
  const Q = new URLSearchParams(location.search);
  const V = Q.get('ratio') === '9x16';
  const W = V ? 1080 : 1920, H = V ? 1920 : 1080;
  const film = document.getElementById('film');
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  film.className = 'film ' + (V ? 'r916' : 'r169');
  film.style.width = W + 'px'; film.style.height = H + 'px';
  const fit = () => { film.style.setProperty('--k', Math.min(innerWidth / W, innerHeight / H)); };
  addEventListener('resize', fit); fit();
  document.getElementById('ratioHint').innerHTML = V
    ? '竖屏 9:16 · <a href="?">切到横屏 16:9</a>' : '横屏 16:9 · <a href="?ratio=9x16">切到竖屏 9:16</a>';

  /* ---------- 版式：横屏 / 竖屏各一套坐标（单位：短片内的像素） ---------- */
  const GEO = V
    ? { sun: [540, 1250], labels: [[170, 770], [355, 650], [540, 604], [725, 650], [910, 770]], win: [60, 200, 960, 1560], isl: 92, end: { k: .5, x: 540, y: 1130 } }
    : { sun: [960, 700], labels: [[470, 340], [715, 258], [960, 224], [1205, 258], [1450, 340]], win: [180, 108, 1560, 830], isl: 40, end: { k: .48, x: 960, y: 640 } };

  const svg = (p, w = 2) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const IC = {
    check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 2.4), flag: svg('<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>'),
    layers: svg('<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>'), chat: svg('<path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4.1A8 8 0 1 1 20 12z"/>'),
    chart: svg('<path d="M4 20h16"/><rect x="5.5" y="11" width="3" height="6" rx="1"/><rect x="10.5" y="6" width="3" height="11" rx="1"/><rect x="15.5" y="9" width="3" height="8" rx="1"/>'),
    play: svg('<path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/>'), feather: svg('<path d="M20 4C11 4 6 9 6 18"/><path d="M6 18l-2 2"/><path d="M10 14h5"/><path d="M8 10.5h8"/>'),
    moon: svg('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>'), sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/>'),
    one: svg('<circle cx="12" cy="12" r="8.5"/><path d="M11 9l1.6-1v8"/>'), spark: svg('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>'),
    plus: svg('<path d="M12 5v14M5 12h14"/>'), lock: svg('<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  };
  const esc = t => String(t).replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
  const avatar = (s = 44) => `<svg class="av" width="${s}" height="${s}" viewBox="0 0 44 44" aria-hidden="true"><defs><linearGradient id="avg${s}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffd2c2"/><stop offset="1" stop-color="#f08aa6"/></linearGradient></defs><circle cx="22" cy="22" r="22" fill="url(#avg${s})"/><path d="M8 40c3-8 8-11 14-11s11 3 14 11" fill="#fff4ee" opacity=".9"/><circle cx="22" cy="19" r="8.5" fill="#fff4ee"/><path d="M12 20c0-8 5-12 10-12s11 4 10 13c-2-5-6-7-10-7s-8 2-10 6z" fill="#b8506f"/></svg>`;
  /** 逐字浮现：和网页里的 speakHTML 是同一种写法 */
  const speak = (text, step = 34) => { let k = 0; return (text.match(/[A-Za-z0-9.,:%+\-/]+|\s+|./gsu) || []).map(p => p.trim() ? `<span class="ch" style="--k:${k++};--s:${step}ms">${esc(p)}</span>` : p).join(''); };

  const TASKS = [
    { t: '跑走结合 25 分钟', l: '快走 15 分钟', k: '计时 · 25 分钟', w: '把连续跑的时间一点点拉长', b: `${IC.play}开始专注` },
    { t: '核心力量 3 组', l: '核心力量 1 组', k: '计数 · 3 组', w: '稳定躯干，减少膝盖代偿', b: `${IC.plus}完成 1 组` },
    { t: '23:30 前上床', l: '23:30 前上床', k: '完成即可', w: '恢复决定下一次能不能跑', b: `${IC.check}完成后点这里` },
  ];
  const LABELS = [['目标', IC.flag], ['阶段', IC.layers], ['三件事', IC.check], ['伙伴', IC.chat], ['回顾', IC.chart]];
  const [sx, sy] = GEO.sun;
  const beamD = GEO.labels.map(([x, y]) => `M${sx} ${sy} C${sx} ${sy - (V ? 260 : 210)} ${x} ${y + (V ? 260 : 200)} ${x} ${y + 36}`);
  const STARS = Array.from({ length: 30 }, (_, i) => `<i style="left:${(i * 37.7) % 100}%;top:${(i * 23.3) % 60}%;animation-delay:${(i % 7) * .5}s"></i>`).join('');

  function build() {
    const [wx, wy, ww, wh] = GEO.win;
    film.innerHTML = `
      <div class="bg"><i class="spot"></i><i class="grain"></i></div>
      <i class="horizon"></i>
      <svg class="beams" viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs><linearGradient id="bg1" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ffb24c"/><stop offset=".5" stop-color="#ef5a78"/><stop offset="1" stop-color="#8b7dff"/></linearGradient></defs>
        ${beamD.map((d, i) => `<path d="${d}" pathLength="1" style="--i:${i}"/>`).join('')}</svg>
      ${beamD.map((d, i) => `<i class="bdot" style="offset-path:path('${d}');--i:${i}"></i>`).join('')}
      <div class="sun-dot"><i></i></div>
      ${GEO.labels.map(([x, y], i) => `<span class="lab" style="left:${x}px;top:${y}px;--i:${i}">${LABELS[i][1]}${LABELS[i][0]}</span>`).join('')}

      <div class="stand"><i class="base"></i><i class="ped-top"></i><i class="ped-front"></i></div>
      <div class="cam"><div class="win" style="left:${wx}px;top:${wy}px;width:${ww}px;height:${wh}px;--ox:${sx - wx}px;--oy:${sy - wy}px" data-view="today">
        <section class="pv today">
          <header class="pv-h"><div><small>10 月 31 日 · 周六</small><b id="hello">早上好，阿然</b></div><span class="banner">${IC.feather}今天用<b>轻量版</b>，保持节奏就好</span></header>
          <div class="bento">
            <article class="b-sky" style="--p:.06"><div class="sky-g"></div><div class="sky-stars">${STARS}</div><div class="sky-sun"></div>
              <svg class="hills" viewBox="0 0 800 140" preserveAspectRatio="none"><path class="h1" d="M0 90 C120 60 210 70 320 88 C430 106 520 62 640 70 C710 75 760 86 800 80 V140 H0Z"/><path class="h2" d="M0 112 C140 92 260 118 400 108 C540 98 640 118 800 104 V140 H0Z"/></svg>
              <div class="sky-in"><span class="glass">${IC.flag}<span id="dayn">跑完 10 公里 · 第 27 天</span></span>
                <div class="sky-main"><div class="ring"><svg viewBox="0 0 120 120">${[0, 1, 2].map(i => `<circle class="trk" cx="60" cy="60" r="50" style="--i:${i}"/><circle class="arc" cx="60" cy="60" r="50" style="--i:${i}"/>`).join('')}</svg><div class="rc"><b id="cnt">0</b><span>/ 3</span></div></div>
                  <div><h2 id="headline">从第一件开始</h2><p>每完成一件，天就亮一点</p></div></div></div></article>
            <article class="card b-stage"><small>当前阶段 · 2/4</small><b>连续跑满 20 分钟</b><div class="bar"><i></i></div><p>验收：不停歇慢跑 20 分钟，第二天无明显疼痛</p></article>
            <article class="card b-buddy"><div class="bd-h">${avatar(40)}<b>夏澄</b><small>温柔共情 · 插画创作者</small></div><p>早，阿然。今天第一件不难，等你准备好了就开始。</p></article>
            <div class="b-tasks">${TASKS.map((t, i) => `<article class="card ft ${i === 0 ? 'next' : ''}" data-i="${i}"><i class="glow"><b></b></i>
              <div class="ft-top"><span>0${i + 1}</span><em>${t.k}</em><i class="nx">下一件</i></div>
              <b class="ft-t"><span class="full">${t.t}</span><span class="lite">${t.l}</span></b><p>${t.w}</p>
              <div class="ft-ctrl"><span class="ft-btn">${t.b}</span><span class="ft-done">${IC.check}已完成</span></div><span class="stamp">${IC.check}</span></article>`).join('')}</div>
          </div>
          <aside class="sheet"><small>不用硬撑</small><b>今天的状态怎么样？</b>
            ${[['sun', '正常推进', '按原计划完成今天的事'], ['feather', '都换成轻量版', '快走 15 分钟、核心力量 1 组'], ['one', '只做最重要的一件', '其余今天跳过，不记欠账'], ['moon', '今天休息', '休息日不算中断，阶段进度不变']]
              .map((o, i) => `<div class="opt ${i === 0 ? 'cur' : ''} o${i}"><span class="op-ic">${IC[o[0]]}</span><span><b>${o[1]}</b><small>${o[2]}</small></span><i class="ck">${IC.check}</i></div>`).join('')}
          </aside>
        </section>
        <section class="pv chat">
          <header class="ch-h">${avatar(52)}<div><b>夏澄</b><small><i></i>在 · 河边的画室 · 朋友</small></div><span class="safe">${IC.lock}仅你可见 · 可随时删除</span></header>
          <div class="ch-msgs"><p class="m c m0">跑完记得拉伸，我在这儿。</p><p class="m u m1">今天有点累，但三件都做完了</p>
            <div class="m c wave m2">${'<i></i>'.repeat(18)}</div><p class="m c m3" id="reply"></p></div>
          <div class="ch-foot"><span>和夏澄说点什么…</span><i>↑</i></div>
        </section>
        <section class="pv review">
          <header class="pv-h"><div><small>第 4 周 · 10/26 – 11/1</small><b>回顾</b></div></header>
          <div class="rv-grid">
            <article class="card rv-big"><small>本周完成的行动 · 截至今天</small><div class="rv-num"><b id="rvn">0</b><span>/ 21 件</span></div>
              <svg class="rv-chart" viewBox="0 0 600 200" preserveAspectRatio="none"><path class="area" d="M10 170 C80 165 110 130 170 135 C240 140 270 96 330 92 C400 88 430 60 490 52 C540 46 560 30 590 24 L590 200 L10 200Z"/><path class="ln" pathLength="1" d="M10 170 C80 165 110 130 170 135 C240 140 270 96 330 92 C400 88 430 60 490 52 C540 46 560 30 590 24"/>
                ${[[10, 170], [170, 135], [330, 92], [490, 52], [590, 24]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="7" style="--i:${i}"/>`).join('')}</svg></article>
            <article class="card rv-find"><small>${IC.spark}这周的一个发现</small><p>周三、周五加班的晚上，跑步都没做成。</p><div class="adj"><small>建议调整 · 从下周起</small><b>那两天改成快走 15 分钟</b><span class="acc">${IC.check}采纳</span></div></article>
            <article class="card rv-letter"><i class="q">“</i><p id="letter"></p><div class="sig">${avatar(36)}<b>夏澄的周记</b></div></article>
          </div>
        </section>
      </div></div>

      <div class="isl" style="top:${GEO.isl}px"><div class="isl-shape"><i class="cap l"></i><i class="mid"></i><i class="cap r"></i></div><div class="isl-body"></div></div>
      <div class="cap-line" id="cap"></div>
      <div class="big" id="big"></div>
      <h1 class="title"><span class="metal" data-text="DAY UP">DAY UP</span><span class="sub">把长期目标，过成每天三件事</span></h1>
      <div class="fx" id="fx"></div>`;
  }

  /* ---------- 小工具 ---------- */
  const $ = s => film.querySelector(s);
  const on = (s, c = 'on') => (typeof s === 'string' ? film.querySelectorAll(s) : [s]).forEach(e => e.classList.add(c));
  const off = (s, c = 'on') => (typeof s === 'string' ? film.querySelectorAll(s) : [s]).forEach(e => e.classList.remove(c));
  /** 字幕：轻微模糊淡入 */
  function cap(text = '') {
    const el = $('#cap');
    el.classList.remove('on');
    if (!text) return;
    setTimeout(() => { el.innerHTML = `<span>${speak(text, 26)}</span>`; el.classList.add('on'); }, 260);
  }
  function big(title = '', sub = '') {
    const el = $('#big');
    if (!title) return el.classList.remove('on');
    el.innerHTML = `<b>${speak(title, 60)}</b><p>${sub}</p>`; el.classList.add('on');
  }
  /** 镜头：推近某个元素，或回到全景（短片坐标里计算，不受缩放影响） */
  function cam(target, k) {
    const c = $('.cam');
    if (!target) { c.style.transform = ''; return; }
    let el = $(target), x = 0, y = 0;
    const w = el.offsetWidth, h = el.offsetHeight;
    for (let n = el; n && n !== film; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
    const s = k || Math.min(V ? 1.5 : 1.62, (W * .9) / w, (H * .78) / h);
    c.style.transform = `translate(${W / 2 - (x + w / 2) * s}px, ${H / 2 - (y + h / 2) * s + (V ? 40 : 30)}px) scale(${s})`;
  }
  function count(el, to, dur = 900) {
    const t0 = performance.now(), from = +el.textContent || 0;
    const step = now => { const k = Math.min(1, (now - t0) / dur); el.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))); if (k < 1 && playing) requestAnimationFrame(step); else el.textContent = to; };
    requestAnimationFrame(step);
  }
  function burst(el, n = 16, up = true, spread = 1) {
    if (RM || !el) return;
    let x = el.offsetWidth / 2, y = up ? 6 : el.offsetHeight / 2;
    for (let p = el; p && p !== film; p = p.offsetParent) { x += p.offsetLeft; y += p.offsetTop; }
    // 镜头推近时，坐标跟着镜头换算
    const m = new DOMMatrix(getComputedStyle($('.cam')).transform);
    if (el.closest('.cam')) { const q = m.transformPoint(new DOMPoint(x, y)); x = q.x; y = q.y; }
    const fx = $('#fx'), b = document.createElement('div'); b.className = 'burst'; b.style.left = x + 'px'; b.style.top = y + 'px';
    const cols = ['#ffb24c', '#ff8a3d', '#ffd88a', '#ef5a78', '#ffe2a8'];
    for (let i = 0; i < n; i++) {
      const s = document.createElement('i'), a = up ? -Math.PI / 2 + (Math.random() - .5) * 1.6 : Math.PI * 2 * i / n, r = (70 + Math.random() * 90) * spread;
      s.style.setProperty('--dx', `${Math.cos(a) * r}px`); s.style.setProperty('--dy', `${Math.sin(a) * r}px`); s.style.background = cols[i % cols.length];
      b.appendChild(s);
    }
    fx.appendChild(b); setTimeout(() => b.remove(), 1500);
  }

  /* ---------- 晨光岛（短片里的版本，同样只改 transform） ---------- */
  function isl(html, w, h) {
    const k = h / 100, el = $('.isl');
    el.querySelector('.l').style.transform = `translate(${-w / 2}px,0) scale(${k})`;
    el.querySelector('.r').style.transform = `translate(${w / 2 - h}px,0) scale(${k})`;
    el.querySelector('.mid').style.transform = `translate(${-w / 2 + h / 2}px,0) scale(${(w - h) / 100},${k})`;
    const body = el.querySelector('.isl-body');
    body.style.width = w + 'px'; body.style.height = h + 'px';
    body.innerHTML = `<div class="isl-row">${html}</div>`;
    el.classList.add('on');
  }
  const islIdle = n => isl(`<i class="isl-sun" style="--p:${n / 3}"></i><b>${n}/3</b>`, 150, 52);

  /* ---------- 剧情动作 ---------- */
  function setSky(p) { $('.b-sky').style.setProperty('--p', p); }
  function complete(i) {
    const card = $(`.ft[data-i="${i}"]`);
    off('.ft', 'next'); on(card, 'done');
    const nx = $(`.ft[data-i="${i + 1}"]`); if (nx) on(nx, 'next');
    const n = i + 1;
    $('#cnt').textContent = n; $('.ring').style.setProperty('--n', n);
    setSky([.06, .4, .72, 1][n]);
    $('#headline').textContent = n === 3 ? '今天的事，都完成了' : `还差 ${3 - n} 件`;
    setTimeout(() => burst(card.querySelector('.ft-done'), 18, true, 1.2), 120);
    if (n === 3) setTimeout(() => burst($('.ring'), 40, false, 2.2), 500);
    isl(`<span class="isl-ic">${n === 3 ? IC.sun : IC.check}</span><span class="isl-tx"><b>${n === 3 ? '三件都完成 · 太阳升起来了' : `第 ${n} 件完成 · 天又亮了一点`}</b><small>${n}/3 · ${TASKS[i].t}</small></span><i class="isl-line"></i>`, V ? 640 : 560, 84);
    setTimeout(() => { if (playing) islIdle(n); }, 1350);
  }
  function resetDay() {
    off('.ft', 'done'); off('.ft', 'next'); on('.ft[data-i="0"]', 'next');
    $('#cnt').textContent = 0; $('.ring').style.setProperty('--n', 0); setSky(.06);
    $('#headline').textContent = '从第一件开始'; $('#dayn').textContent = '跑完 10 公里 · 第 28 天'; $('#hello').textContent = '晚上好，阿然';
    islIdle(0);
  }
  const view = v => { $('.win').dataset.view = v; };

  /* ---------- 时间线 ---------- */
  const CUES = [
    [0.3, () => on('.horizon')],
    [1.0, () => on('.sun-dot')],
    [2.0, () => cap('每一天，都从地平线上的一点光开始')],
    [4.5, () => cap()],
    [5.0, () => on(film, 'beam')],
    [7.1, () => cap('长期目标 → 阶段 → 每天三件事 → 伙伴 → 回顾')],
    [9.2, () => { cap(); on(film, 'beam-out'); }],
    [10.0, () => { on(film, 'app'); islIdle(0); }],
    // 镜头依次推近每一件，完成一件就移到下一件
    [11.9, () => cam('.ft[data-i="0"]', V ? 1.12 : 0)],
    [13.2, () => complete(0)],
    [14.3, () => cam('.ft[data-i="1"]', V ? 1.12 : 0)],
    [15.3, () => complete(1)],
    [16.3, () => cam('.ft[data-i="2"]', V ? 1.12 : 0)],
    [17.2, () => complete(2)],
    [18.2, () => { cam(); cap('每完成一件，天就亮一点'); }],
    [19.9, () => cap()],
    [20.2, () => isl(`${avatar(56)}<span class="isl-tx"><small>夏澄 · 主动找你</small><b>跑完记得拉伸，我在这儿。</b></span><span class="isl-go">回复</span>`, V ? 700 : 620, 92)],
    [21.5, () => on('.isl-go', 'tap')],
    [21.9, () => { islIdle(3); view('chat'); on('.m0'); }],
    [22.6, () => on('.m1')],
    [23.2, () => on('.m2')],
    [24.2, () => { off('.m2'); $('#reply').innerHTML = speak('做完了就是做完了。今晚早点睡，明天的第一件，我帮你留好了。', 40); on('.m3'); }],
    [25.6, () => cap('伙伴在旁边，不在中间')],
    [26.8, () => cap()],
    [27.0, () => { view('today'); resetDay(); }],
    [27.8, () => on('.sheet')],
    [28.7, () => { off('.opt', 'cur'); on('.opt.o1', 'sel'); }],
    [29.5, () => { off('.sheet'); on('.pv.today', 'lite'); }],
    [30.4, () => big('状态不好，也不会断', '轻量版、只做一件、休息日——都<em>不记欠账</em>')],
    [33.3, () => big()],
    [34.0, () => { view('review'); setTimeout(() => count($('#rvn'), 18, 1200), 300); }],
    [36.4, () => on('.rv-find')],
    [37.2, () => { $('#letter').innerHTML = speak('这周你有 5 天把三件都做完了。没完成的那两次，都卡在加班的晚上——下周我们绕过它，不硬冲。', 30); on('.rv-letter'); }],
    [38.1, () => cap('每周，只给一个发现')],
    [39.6, () => cap()],
    [40.0, () => { view('today'); off('.pv.today', 'lite'); [0, 1, 2].forEach(i => on(`.ft[data-i="${i}"]`, 'done')); off('.ft', 'next'); $('#cnt').textContent = 3; $('.ring').style.setProperty('--n', 3); setSky(1); $('#headline').textContent = '今天的事，都完成了';
      const e = GEO.end, [wx, wy, ww, wh] = GEO.win; $('.cam').style.transform = `translate(${e.x - (wx + ww / 2) * e.k}px, ${e.y - (wy + wh / 2) * e.k}px) scale(${e.k})`; on(film, 'finale'); $('.isl').classList.remove('on'); }],
    [41.0, () => on('.title')],
    [42.2, () => on('.title', 'sheen')],
    [42.8, () => on('.title .sub')],
    [45.0, () => finish()],
  ];
  const END = 45;

  let playing = false, paused = false, t0 = 0, pausedAt = 0, fired = 0, raf = 0, hideT = 0;
  const ctrl = document.getElementById('ctrl'), bar = document.getElementById('cbar'), label = document.getElementById('playLabel');
  function loop(now) {
    if (!playing || paused) return;
    const t = (now - t0) / 1000;
    while (fired < CUES.length && CUES[fired][0] <= t) CUES[fired++][1]();
    bar.style.transform = `scaleX(${Math.min(1, t / END)})`;
    if (playing) raf = requestAnimationFrame(loop);
  }
  function play() {
    cancelAnimationFrame(raf);
    build(); fired = 0; paused = false; playing = true;
    film.classList.add('playing');
    t0 = performance.now(); raf = requestAnimationFrame(loop);
    label.textContent = '暂停'; ctrl.classList.add('auto'); nudge();
  }
  function pause() {
    if (!playing) return;
    paused = !paused;
    if (paused) { pausedAt = performance.now(); document.getAnimations().forEach(a => a.pause()); film.classList.add('paused'); label.textContent = '继续'; ctrl.classList.remove('auto'); }
    else { t0 += performance.now() - pausedAt; document.getAnimations().forEach(a => a.play()); film.classList.remove('paused'); label.textContent = '暂停'; raf = requestAnimationFrame(loop); ctrl.classList.add('auto'); nudge(); }
  }
  function finish() { playing = false; label.textContent = '重播'; ctrl.classList.remove('auto'); ctrl.classList.add('show'); bar.style.transform = 'scaleX(1)'; }
  /* 播放时控制条几秒后自动隐藏（鼠标一动就出现），方便录屏 */
  function nudge() { ctrl.classList.add('show'); clearTimeout(hideT); if (playing && !paused) hideT = setTimeout(() => ctrl.classList.remove('show'), 1600); }
  document.getElementById('play').addEventListener('click', () => (!playing ? play() : pause()));
  addEventListener('pointermove', nudge, { passive: true });
  addEventListener('keydown', e => {
    if (e.key === ' ') { e.preventDefault(); playing ? pause() : play(); }
    if (e.key === 'r' || e.key === 'R') play();
  });

  build();
  ctrl.classList.add('show');
  if (Q.get('autoplay') === '1') setTimeout(play, 600);
  // 截图验收用：?t=秒数 直接跳到某一帧并停住
  const seek = parseFloat(Q.get('t'));
  if (!isNaN(seek)) {
    play();
    const go = () => { const t = (performance.now() - t0) / 1000; if (t < seek) return requestAnimationFrame(go); pause(); ctrl.classList.remove('show'); };
    requestAnimationFrame(go);
  }
})();
