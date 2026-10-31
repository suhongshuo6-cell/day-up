/* Day UP V3 · 伙伴：选择同行的人、伙伴页（对话 + 羁绊 + 共同回忆 + 了解 TA + 记得的事）、主动消息。 */
'use strict';

const RELS = [['朋友', '像熟悉的朋友那样相处，不用亲昵称呼。'], ['恋人', '虚构的恋爱向陪伴：温柔、有分寸，随时可以改回朋友。'], ['教练', '更直接、讲方法，但不施压、不说教。']];
const INITS = [['安静', '只在你找 TA 时回应，不会主动发消息。'], ['适度', '每天最多主动 2 次：早上打个招呼，傍晚还有事没做时提醒一句。打开 Day UP 时生效，不推送通知。'], ['活跃', '每天最多 3 次，下午也会找你聊两句。23 点到 7 点不打扰。打开 Day UP 时生效，不推送通知。']];
/** 恋人关系和“反差浪漫”只对确认已满 18 岁的用户开放 */
const ROMANCE = 'intense';
const needAdult = cv => !S.adult && (cv.rel === '恋人' || cv.personality === ROMANCE);
const persLabel = id => (D.PERSONALITIES.find(p => p.id === id) || {}).label || '';
const LOCKS = [2, 3, 4];

/* ---------- 选择同行的人 ---------- */
function castState(from) {
  const c = C();
  return { from, pick: c.id, personality: S.personality || c.personality, rel: S.rel, remind: S.remind, filter: 'all', ex: 0 };
}
function castView(embedded = false) {
  const cv = UI.cast || (UI.cast = castState('onboard'));
  const c = D.companions.find(x => x.id === cv.pick) || D.companions[0];
  const p = D.PERSONALITIES.find(x => x.id === cv.personality) || D.PERSONALITIES[0];
  const list = D.companions.filter(x => cv.filter === 'all' || x.gender === cv.filter);
  const n = g => D.companions.filter(x => g === 'all' || x.gender === g).length;
  const ex = c.examples[cv.ex] || c.examples[0];
  const seg = (k, opts, act) => { const i = Math.max(0, opts.findIndex(o => o[0] === cv[k])); return `<div class="seg sm" style="--i:${i};--n:${opts.length}"><i class="seg-ind"></i>${opts.map(o => `<button class="${cv[k] === o[0] ? 'on' : ''}" data-a="${act}" data-v="${o[0]}">${o[0]}${o[0] === '恋人' && !S.adult ? '<sup class="r18">18+</sup>' : ''}</button>`).join('')}</div><p class="cp-note">${esc((opts.find(o => o[0] === cv[k]) || opts[0])[1])}</p>`; };
  const scene = AV.scene(c);
  const isOb = cv.from === 'onboard';
  return `<div class="cast ${embedded ? 'embedded' : 'layer'} ${cv.out ? 'out' : ''}" data-key="cast" role="${embedded ? 'region' : 'dialog'}" aria-label="选择伙伴" style="--acc:${c.accent};--tint:${c.tint}">
    ${embedded ? '' : '<div class="cast-scrim" data-a="castClose"></div>'}
    <div class="cast-box">
      <header class="cast-top">
        <div><span class="eyebrow">${isOb ? '第 4 步 · 伙伴（可跳过）' : '伙伴'}</span><h2>选择同行的人</h2><p>一个样子，一种相处方式。TA 会陪你开始、记录和复盘，也会在你需要时先开口。</p></div>
        ${embedded ? '' : `<button class="icon-btn" data-a="castClose" aria-label="关闭">${I.x}</button>`}
      </header>
      <div class="cast-main">
        <section class="cast-stage" data-key="stage-${c.id}">
          <div class="cs-sky" aria-hidden="true">${scene ? `<img src="${scene}" alt="">` : ''}<i></i><i></i></div>
          <span class="cs-scene">${I.sun}${esc(c.scene)}</span>
          <div class="cs-art">${AV.portrait(c)}</div>
          <div class="cs-id">
            <div class="cs-name">${esc(c.name)}</div>
            <div class="cs-roman">${esc(c.roman.toUpperCase())}</div>
            <p class="cs-meta">${c.gender} · ${c.age} · ${esc(c.job)}</p>
            <p class="cs-line">${esc(c.role)}</p>
            <div class="cs-traits">${c.traits.map(t => `<span>${esc(t)}</span>`).join('')}</div>
          </div>
          <div class="cs-spec"><small>擅长陪你</small><b>${esc(c.specialty.label)}</b><span>${esc(c.specialty.text)}</span></div>
        </section>
        <aside class="cast-panel">
          <div class="cp-h"><h3>性格与相处</h3><p>先认识，再靠近。之后随时可以在伙伴页修改。</p></div>
          <div class="cp-sec"><div class="cp-k">性格底色</div>
            <div class="pers-grid">${D.PERSONALITIES.map(x => `<button class="pers ${cv.personality === x.id ? 'on' : ''}" data-a="castPers" data-v="${x.id}" aria-pressed="${cv.personality === x.id}"><span>${esc(x.label)}${x.id === c.personality ? '<em>默认</em>' : ''}${x.id === ROMANCE && !S.adult ? '<sup class="r18">18+</sup>' : ''}</span>${cv.personality === x.id ? I.check : ''}</button>`).join('')}</div>
            <p class="cp-note">${esc(p.description)}</p></div>
          <div class="cp-sec"><div class="cp-k">相处方式</div>${seg('rel', RELS, 'castRel')}</div>
          ${needAdult(cv) ? `<label class="adult-ok ${cv.adultOk ? 'on' : ''}" data-key="adult"><input type="checkbox" data-a="castAdult" ${cv.adultOk ? 'checked' : ''}><span><b>我已年满 18 周岁</b>恋人关系和「反差浪漫」只对成年用户开放。内容仍然有分寸，不涉及性内容，随时可以改回。</span></label>` : ''}
          <div class="cp-sec"><div class="cp-k">主动程度</div>${seg('remind', INITS, 'castInit')}</div>
          <div class="cp-sec"><div class="cp-k">听听相处的感觉<span>取自角色设定的对话示例</span></div>
            <div class="ex-tabs">${c.examples.map((e, i) => `<button class="${cv.ex === i ? 'on' : ''}" data-a="castEx" data-v="${i}">示例 ${i + 1}</button>`).join('')}</div>
            <div class="ex-chat" data-key="ex-${c.id}-${cv.ex}"><div class="exm u"><span>${esc(ex.u)}</span></div><div class="exm c"><span class="exm-av">${av(c, 28)}</span><span>${esc(ex.r)}</span></div></div>
          </div>
        </aside>
      </div>
      <footer class="cast-foot">
        <div class="cr-filter">${[['all', '全部'], ['她', '女性'], ['他', '男性']].map(([k, l]) => `<button class="${cv.filter === k ? 'on' : ''}" data-a="castFilter" data-v="${k}">${l}<small>${n(k)}</small></button>`).join('')}</div>
        <div class="cr-list" role="listbox" aria-label="伙伴">${list.map(x => `<button class="cr-i ${x.id === c.id ? 'on' : ''}" role="option" aria-selected="${x.id === c.id}" style="--acc:${x.accent};--tint:${x.tint}" data-a="castPick" data-v="${x.id}"><span class="cr-av">${av(x, 64, { bare: true })}</span><b>${esc(x.name)}</b></button>`).join('')}</div>
        <div class="cr-cta">
          <button class="btn ghost" data-a="${isOb ? 'obFinish' : 'castClose'}" ${isOb ? 'data-v="skip"' : ''}>${isOb ? '稍后再选' : '先不改'}</button>
          <button class="btn primary lg magnet" data-a="${isOb ? 'obFinish' : 'castSave'}">${cv.pick === S.companionId && !isOb ? '保存' : `和${esc(c.name)}一起开始`}${I.arrow}</button>
        </div>
      </footer>
    </div>
  </div>`;
}

/* ---------- 伙伴页 ---------- */
const hm = iso => { const d = new Date(iso); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
function dayName(iso) {
  const d = new Date(iso), t = new Date();
  const k = x => `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`;
  const y = new Date(t); y.setDate(t.getDate() - 1);
  return k(d) === k(t) ? '今天' : k(d) === k(y) ? '昨天' : `${d.getMonth() + 1} 月 ${d.getDate()} 日`;
}
function chatMsgs(c) {
  const list = S.chat || [], out = [];
  let lastAt = 0, lastDay = '', k = 0;
  list.forEach((m, i) => {
    const key = m.id || `m${i}`, fresh = UI.known ? !!m.id && !UI.known.has(m.id) && m.f !== 'u' : UI.revealFrom != null && i >= UI.revealFrom;
    if (m.at) {
      const t = Date.parse(m.at), day = dayName(m.at);
      if (day !== lastDay || t - lastAt > 40 * 60000) out.push(`<div class="daymark" data-key="dm-${key}">${day} ${hm(m.at)}</div>`);
      lastAt = t; lastDay = day;
    } else if (!i) out.push('<div class="daymark" data-key="dm-0">今天</div>');
    const d = fresh ? ` style="--d:${k++}"` : '';
    if (m.card) {
      const t = T(m.card), dn = done(t);
      out.push(`<div class="msg-card ${fresh ? 'fresh' : ''}" data-key="${key}"${d}><div class="mc-k">第 ${t.idx} 件 · ${t.light ? '轻量版' : '原计划'}</div><div class="mc-t">${esc(t.title)}</div>
        <div class="mc-a">${dn ? '<span class="chip ok">已完成</span>' : t.kind === 'duration'
          ? `<button class="btn sm primary" data-a="startTask" data-v="${t.id}">${I.play}开始计时</button>`
          : `<button class="btn sm soft" data-a="sheet" data-v="task" data-id="${t.id}">去记录</button>`}</div></div>`);
      return;
    }
    if (m.opts) { out.push(`<div class="msg-opts ${fresh ? 'fresh' : ''}" data-key="${key}"${d}>${m.opts.map(o => `<button class="pill-btn" data-a="${o[0]}" data-v="${o[1]}">${o[2]}</button>`).join('')}</div>`); return; }
    if (!m.t) return;
    if (m.kind === 'safety') { out.push(safetyMsg(m, key)); return; }
    const parts = m.f === 'c' ? m.t.split(/\n+/).map(x => x.trim()).filter(Boolean) : [m.t];
    const next = list[i + 1], groupEnd = !next || next.f !== m.f || next.card || next.opts || (next.at && m.at && Date.parse(next.at) - Date.parse(m.at) > 40 * 60000);
    const tag = m.f === 'c' && (m.kind === 'invite' || m.src) ? `<div class="msg-tag" data-key="tg-${key}">${m.kind === 'invite' ? `${I.spark}${esc(m.src === '初次见面' ? '初次见面' : '主动找你')}` : esc(srcLabel(m.src))}</div>` : '';
    out.push(tag + parts.map((p, j) => {
      const last = j === parts.length - 1 && groupEnd, kk = k, dd = fresh ? ` style="--d:${k++}"` : '';
      // 伙伴新来的话逐字浮现，像被说出来；旧消息直接显示
      const txt = fresh && m.f === 'c' ? speakHTML(p, { delay: kk * 520 + 160, total: 1300 }) : esc(p);
      const fb = m.f === 'c' && j === parts.length - 1 ? fbButton(m, key) : '';
      return `<div class="msg ${m.f} ${fresh ? 'fresh' : ''} ${last ? 'tail' : ''}" data-key="${key}-${j}"${m.f === 'c' ? ` data-fb="${key}"` : ''}${dd}>${m.f === 'c' ? `<span class="msg-av">${last ? av(c, 30) : ''}</span>` : ''}<div class="bub">${txt}</div>${fb}</div>`;
    }).join('') + (m.f === 'c' ? fbMenu(key) : ''));
  });
  return out.join('');
}

function bondCard(b, i = 0) {
  const pct = b.next ? Math.min(100, ((b.xp - b.from) / (b.next - b.from)) * 100) : 100;
  return `<article class="card cmp-bond" data-key="bond" style="--i:${i}">
    <div class="cb-h"><span class="cb-lv">Lv.${b.level}</span><b>${esc(b.name)}</b>${b.since ? `<small>${esc(b.since)} 相识</small>` : ''}</div>
    <div class="cb-bar"><i style="width:${pct.toFixed(1)}%"></i></div>
    <p class="cb-next">${b.next ? `再 ${b.next - b.xp} 点到「${esc(b.nextName)}」` : '已经是知己了'}<span><b class="num" data-count="${b.xp}" data-from0>${b.xp}</b> 点</span></p>
    <p class="cb-note">羁绊来自一起记录、聊天和复盘。没完成不会减少，也不会被拿来催你。</p>
  </article>`;
}
function pageChat() {
  seedChat();
  const c = C(), list = tasks(), act = active(), dc = doneCount(), nt = nextTask(), b = S.bond || DEMO_BOND;
  const mood = allDone() ? 'happy' : S.mode === 'rest' || S.mode === 'light' ? 'concern' : 'default';
  const speaking = UI.typing || UI.revealFrom != null || !!UI.known;
  return `<section class="page chat" data-key="p-chat">
    <div class="chat-layout">
      <div class="chat-main card" data-key="chat-main">
        <header class="chat-head"><span class="av-wrap live ${speaking ? 'speaking' : ''}">${av(c, 42)}</span>
          <div class="ch-b"><b>${esc(c.name)}</b><small><i class="online"></i>在 · ${esc(c.scene)} · ${esc(S.rel)}</small></div>
          <button class="btn xs ghost only-narrow" data-a="sheet" data-v="buddy">${I.heart}档案</button>
          <button class="btn xs ghost" data-a="castOpen">${I.swap}换伙伴</button>
          <button class="icon-btn" data-a="castOpen" aria-label="伙伴设置">${I.gear}</button></header>
        <button class="chat-ctx" data-a="tab" data-v="today"><span class="mini-ring">${ring(list, { size: 26, stroke: 14, gap: 22 })}</span>
          <span>今天 <b>${dc}/${act.length}</b>${nt ? ` · 下一件：${esc(nt.title)}` : S.mode === 'rest' ? ' · 休息日' : ' · 都完成了'}</span>${I.chev}</button>
        <div class="msgs" id="msgs">${chatMsgs(c)}${UI.typing ? `<div class="msg c typing tail" data-key="typing" aria-label="${esc(c.name)}正在输入"><span class="msg-av">${av(c, 30)}</span><div class="bub wave" aria-hidden="true">${'<i></i>'.repeat(16)}</div></div>` : ''}</div>
        <footer class="chat-foot">
          <div class="qr">${[...(nt ? [['start', '陪我开始下一件']] : []), ['tired', '今天有点累'], ['stuck', '我卡住了'], ['chat', '只想聊聊']].map((q, i) => `<button class="pill-btn" style="--d:${i}" data-a="say" data-v="${q[0]}">${q[1]}</button>`).join('')}</div>
          <form class="composer" data-form="chat"><input name="m" data-in="cdraft" value="${esc(UI.cdraft || '')}" placeholder="${Voice.active() === 'cdraft' ? '在听，说吧…' : `和${esc(c.name)}说点什么…`}" autocomplete="off" aria-label="消息" ${UI.typing ? 'disabled' : ''}>${Voice.button('cdraft')}<button type="submit" class="send" aria-label="发送">${I.send}</button></form>
        </footer>
      </div>
      <aside class="chat-side">${buddySide(c, b, mood)}</aside>
    </div>
  </section>`;
}

/** 伙伴档案：立绘、羁绊、共同回忆、了解 TA、记得的事。卡片依次进场，共同回忆是一条依次点亮的光束时间线。 */
function buddySide(c, b, mood) {
  const unlocked = c.secrets.map((t, i) => b.level >= LOCKS[i]);
  return `<article class="card cmp-hero" data-key="hero-${c.id}" style="--acc:${c.accent};--tint:${c.tint};--i:0">
      <div class="ch-art"><div class="cs-sky" aria-hidden="true"><i></i><i></i></div><i class="ch-glow" aria-hidden="true"></i>${AV.portrait(c, { mood, cls: 'bust' })}</div>
      <div class="ch-id"><h3>${esc(c.name)}<small>${c.gender} · ${c.age} · ${esc(c.job)}</small></h3>
        <div class="ch-chips"><span>${esc(persLabel(S.personality || c.personality))}</span><span>${esc(S.rel)}</span><span>主动 · ${esc(S.remind)}</span></div></div>
    </article>
    ${bondCard(b, 1)}
    <article class="card cmp-sec" data-key="moments" style="--i:2"><div class="cmp-h"><b>共同回忆</b><small>都是真实发生过的事</small></div>
      ${b.moments.length ? `<ol class="moments" style="--n:${b.moments.length}">${b.moments.map((m, k) => `<li style="--k:${k}"><i></i><span>${esc(m.title)}</span><small>${esc(m.date)}</small></li>`).join('')}</ol>` : '<p class="cmp-empty">一起记录第一件事，就会有第一段回忆。</p>'}</article>
    <article class="card cmp-sec" data-key="secrets" style="--i:3"><div class="cmp-h"><b>了解${c.gender === '他' ? '他' : '她'}</b><small>羁绊越深，知道得越多</small></div>
      <ul class="secrets">${c.secrets.map((t, i) => unlocked[i] ? `<li class="open">${esc(t)}</li>` : `<li class="lock">${I.lock || ''}<span>羁绊到「${['', '', '熟悉', '默契', '信赖'][LOCKS[i]]}」解锁</span></li>`).join('')}</ul></article>
    <article class="card cmp-sec" data-key="mem" style="--i:4"><div class="cmp-h"><b>${esc(c.name)}记得的事</b>
      <label class="sw"><input type="checkbox" data-a="memToggle" ${S.memoryOn ? 'checked' : ''}><i></i><span>${S.memoryOn ? '已允许' : '已关闭'}</span></label></div>
      ${safeBadge()}
      <p class="cmp-sub">只有你写下的事，伙伴才会记住。所有伙伴共用，随时可以删。</p>
      ${(S.memories || []).length ? `<ul class="mems">${S.memories.map(m => `<li data-key="mem-${m.id}"><span>${esc(m.text)}</span><button class="icon-btn xs" data-a="memDel" data-v="${m.id}" aria-label="删除这条">${I.x}</button></li>`).join('')}</ul>` : '<p class="cmp-empty">还没有。比如：“周三周五常加班”“不喜欢早起”。</p>'}
      <form class="mem-add" data-form="mem"><input name="m" maxlength="80" placeholder="让${esc(c.name)}记住一件事…" autocomplete="off" aria-label="要记住的事"><button type="submit" class="btn xs soft">记住</button></form>
    </article>
    <div class="side-note" style="--i:5">${safeBadge('只发今天的计划和对话 · 不发邮箱与账号')}<p>伙伴只读取你的目标、记录和你允许记住的事。没完成不会被冷落，也不会用关系催你。</p></div>`;
}

/* ---------- 安心徽标：隐私被看见 ---------- */
const safeBadge = (t = '仅你可见 · 可随时删除') => `<span class="safe">${I.lock}<span>${esc(t)}</span></span>`;

/* ---------- 主动消息（显示在晨光岛里，见 app.js 的 invite） ---------- */
const unread = () => (S.chat || []).filter(m => m.f === 'c' && m.kind === 'invite' && m.at && Date.parse(m.at) > (S.seenAt || 0)).length;

let inviteBusy = false;
async function checkin() {
  if (!S.live || S.goalId !== 'live' || inviteBusy || document.hidden) return;
  inviteBusy = true;
  try {
    const d = await API.req('POST', '/api/companion/checkin', {});
    if (pending === 0) { applyServer(d); render(); if (d.invite) invite(d.invite.text); }
  } catch (e) { /* 主动消息失败不打扰用户 */ }
  inviteBusy = false;
}
setInterval(checkin, 10 * 60 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(checkin, 1500); });
window.addEventListener('du-art', () => render());

/* ACTIONS 在 app.js 里定义，本文件先加载，所以等全部脚本执行完再注册 */
document.addEventListener('DOMContentLoaded', () => Object.assign(ACTIONS, {
  castOpen: () => { UI.cast = castState('switch'); UI.sheet = null; renderLayers(); },
  castClose: () => { if (!UI.cast || UI.cast.out) return; UI.cast.out = true; renderLayers(); setTimeout(() => { UI.cast = null; renderLayers(); }, reduced() ? 0 : 220); },
  castPick: v => { const x = D.companions.find(c => c.id === v); Object.assign(UI.cast, { pick: v, personality: x.personality, ex: 0 }); if (S.view === 'onboard') { S.ob.buddy = v; render(); } else renderLayers(); },
  castPers: v => { UI.cast.personality = v; S.view === 'onboard' ? render() : renderLayers(); },
  castRel: v => { UI.cast.rel = v; S.view === 'onboard' ? render() : renderLayers(); },
  castInit: v => { UI.cast.remind = v; S.view === 'onboard' ? render() : renderLayers(); },
  castEx: v => { UI.cast.ex = +v; S.view === 'onboard' ? render() : renderLayers(); },
  castFilter: v => { UI.cast.filter = v; S.view === 'onboard' ? render() : renderLayers(); },
  castAdult: () => { UI.cast.adultOk = !UI.cast.adultOk; S.view === 'onboard' ? render() : renderLayers(); },
  castSave: () => {
    const cv = UI.cast, changed = cv.pick !== S.companionId;
    if (needAdult(cv) && !cv.adultOk) return toast('请先确认已年满 18 周岁，或换一种相处方式', 'err');
    applyCast(cv);
    ACTIONS.castClose();
    if (changed) { S.chat = null; S.lastLine = null; S.tab = 'chat'; }
    render();
    toast(changed ? `${C().name}：${C().lines.greet(USER)}` : '已保存', C());
  },
  memToggle: () => { S.memoryOn = !S.memoryOn; render(); if (S.live) push('PUT', '/api/companion', { memoryOn: S.memoryOn }); },
  memDel: v => { S.memories = (S.memories || []).filter(m => m.id !== v); render(); if (S.live) push('DELETE', `/api/memories/${v}`); },
}));
/** 保存伙伴设置：本地先生效，登录后写入服务器（换伙伴时服务器会让新伙伴先打招呼）。 */
function applyCast(cv) {
  const c = D.companions.find(x => x.id === cv.pick);
  S.companionId = cv.pick; S.rel = cv.rel; S.remind = cv.remind;
  S.personality = cv.personality === c.personality ? null : cv.personality;
  const confirmAdult = needAdult(cv) && !!cv.adultOk;
  if (confirmAdult) S.adult = true;
  if (S.live) push('PUT', '/api/companion', { companionId: cv.pick, rel: cv.rel, remind: cv.remind, personality: S.personality, ...(confirmAdult ? { confirmAdult: true } : {}) });
}
function addMemory(text) {
  if (!S.live) { S.memories = [{ id: `m${Date.now()}`, text }, ...(S.memories || [])]; render(); toast(`${C().name}记住了`, C()); return; }
  push('POST', '/api/memories', { text }).then(d => { if (d) toast(`${C().name}记住了`, C()); });
}
