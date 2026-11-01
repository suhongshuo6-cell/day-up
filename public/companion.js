/* Day UP · 伙伴：选择同行的人（先认识这个人，再试试和 TA 说话）、伙伴页（对话 + TA 今天的日子 + 这周的事 + 关系 + 记得的事）、主动消息。 */
'use strict';

const RELS = [['朋友', '像熟悉的朋友那样相处，不用亲昵称呼。'], ['恋人', '虚构的恋爱向陪伴：温柔、有分寸，随时可以改回朋友。'], ['教练', '更直接、讲方法，但不施压、不说教。']];
const INITS = [['安静', '只在你找 TA 时回应，不会主动发消息。'], ['适度', '每天最多主动 2 次：早上打个招呼，傍晚还有事时问一句。开了通知会发到手机上，没开就在打开 Day UP 时看到。'], ['活跃', '每天最多 3 次，下午也会找你聊两句。23 点到 7 点不打扰。开了通知会发到手机上，没开就在打开 Day UP 时看到。']];
/** 恋人关系和“反差浪漫”只对确认已满 18 岁的用户开放 */
const ROMANCE = 'intense';
const needAdult = cv => !S.adult && (cv.rel === '恋人' || cv.personality === ROMANCE);
const persLabel = id => (D.PERSONALITIES.find(p => p.id === id) || {}).label || '';
const LOCKS = [2, 3, 4];
const SPICE_OPTS = [['留情', '嘴收着点，不损人，但还是 TA 自己。'], ['本色', '按 TA 的脾气来。损只损事，不损人。'], ['放开', '互损、顶嘴都行，TA 不碰你真正在意的事。']];
const VIBES = ['嘴硬', '温柔', '元气', '沉静', '靠谱'];
/** 选人时的先后：把不同脾气的人错开，不让同一种人挤在前面 */
const CAST_ORDER = ['natsu', 'qiaoan', 'luchuan', 'sora', 'rin', 'jiangli', 'shentang', 'haru', 'shiori', 'hezhou', 'yue', 'mingxu', 'hana', 'ren', 'akari', 'aoi', 'mio', 'ruri'];
const TRY_SAY = ['今天又没做完', '夸我一句', '你今天怎么样'];

/* ---------- 选择同行的人 ---------- */
function castState(from) {
  const c = C();
  return { from, pick: c.id, personality: S.personality || c.personality, rel: S.rel, remind: S.remind, spice: S.spice || '本色', filter: 'all', vibe: 'all', tryIdx: 0, more: !!S.personality };
}
function castView(embedded = false) {
  const cv = UI.cast || (UI.cast = castState('onboard'));
  const c = D.companions.find(x => x.id === cv.pick) || D.companions[0];
  const p = D.PERSONALITIES.find(x => x.id === cv.personality) || D.PERSONALITIES[0];
  const list = CAST_ORDER.map(id => D.companions.find(x => x.id === id)).filter(x => x && (cv.filter === 'all' || x.gender === cv.filter) && (cv.vibe === 'all' || x.soul.vibe === cv.vibe));
  const n = g => D.companions.filter(x => g === 'all' || x.gender === g).length;
  const soul = c.soul, life = demoLife(c);
  const seg = (k, opts, act) => { const i = Math.max(0, opts.findIndex(o => o[0] === cv[k])); return `<div class="seg sm" style="--i:${i};--n:${opts.length}"><i class="seg-ind"></i>${opts.map(o => `<button class="${cv[k] === o[0] ? 'on' : ''}" data-a="${act}" data-v="${o[0]}">${o[0]}${o[0] === '恋人' && !S.adult ? '<sup class="r18">18+</sup>' : ''}</button>`).join('')}</div><p class="cp-note">${esc((opts.find(o => o[0] === cv[k]) || opts[0])[1])}</p>`; };
  const scene = AV.scene(c);
  const isOb = cv.from === 'onboard';
  return `<div class="cast ${embedded ? 'embedded' : 'layer'} ${cv.out ? 'out' : ''}" data-key="cast" role="${embedded ? 'region' : 'dialog'}" aria-label="选择伙伴" style="--acc:${c.accent};--tint:${c.tint}">
    ${embedded ? '' : '<div class="cast-scrim" data-a="castClose"></div>'}
    <div class="cast-box">
      <header class="cast-top">
        <div><span class="eyebrow">${isOb ? '第 4 步 · 伙伴（可跳过）' : '伙伴'}</span><h2>选择同行的人</h2><p>每个人有自己的日子和脾气。先听听 TA 怎么说话，合得来再一起走。</p></div>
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
            <p class="cs-line">${esc(soul.hook)}</p>
            <div class="cs-traits"><span>${esc(soul.vibe)}</span><span>${esc(life.doing)} · ${esc(life.mood)}</span></div>
          </div>
          <div class="cs-spec"><small>擅长陪你</small><b>${esc(c.specialty.label)}</b><span>${esc(c.specialty.text)}</span></div>
        </section>
        <aside class="cast-panel">
          <div class="cp-who">
            <h3>${c.gender === '他' ? '他' : '她'}是这样的人</h3>
            <p class="cp-self">${esc(soul.self)}</p>
            <dl class="cp-dl"><dt>脾气</dt><dd>${esc(soul.temper)}</dd><dt>受不了</dt><dd>${soul.peeves.map(esc).join('、')}</dd><dt>喜欢</dt><dd>${soul.loves.map(esc).join('、')}</dd></dl>
          </div>
          <div class="cp-sec"><div class="cp-k">试试跟${c.gender === '他' ? '他' : '她'}说</div>
            <div class="ex-tabs">${TRY_SAY.map((t, i) => `<button class="${cv.tryIdx === i ? 'on' : ''}" data-a="castTry" data-v="${i}">${t}</button>`).join('')}</div>
            <div class="ex-chat" data-key="ex-${c.id}-${cv.tryIdx}"><div class="exm u"><span>${TRY_SAY[cv.tryIdx]}</span></div>${bubblesOf(soul.demo[cv.tryIdx]).map((b, i) => `<div class="exm c" style="--ed:${i}"><span class="exm-av">${i === 0 ? av(c, 28) : ''}</span><span>${esc(b)}</span></div>`).join('')}</div>
          </div>
          <div class="cp-sec"><div class="cp-k">相处方式</div>${seg('rel', RELS, 'castRel')}</div>
          <div class="cp-sec"><div class="cp-k">说话的冲劲</div>${seg('spice', SPICE_OPTS, 'castSpice')}</div>
          ${needAdult(cv) ? `<label class="adult-ok ${cv.adultOk ? 'on' : ''}" data-key="adult"><input type="checkbox" data-a="castAdult" ${cv.adultOk ? 'checked' : ''}><span><b>我已年满 18 周岁</b>恋人关系和「反差浪漫」只对成年用户开放。内容仍然有分寸，不涉及性内容，随时可以改回。</span></label>` : ''}
          <div class="cp-sec"><div class="cp-k">主动程度${S.live ? `<button class="link cp-link" data-a="notifyOpen">通知设置</button>` : ''}</div>${seg('remind', INITS, 'castInit')}</div>
          <div class="cp-sec cp-more"><button class="cp-more-h" data-a="castMore" aria-expanded="${!!cv.more}">换一种性子<small>${cv.more ? '收起' : '一般不用改，每个人本来就有自己的脾气'}</small></button>
            ${cv.more ? `<div class="pers-grid" data-key="pers">${D.PERSONALITIES.map(x => `<button class="pers ${cv.personality === x.id ? 'on' : ''}" data-a="castPers" data-v="${x.id}" aria-pressed="${cv.personality === x.id}"><span>${x.id === c.personality ? '本色' : esc(x.label)}${x.id === ROMANCE && !S.adult ? '<sup class="r18">18+</sup>' : ''}</span>${cv.personality === x.id ? I.check : ''}</button>`).join('')}</div><p class="cp-note">${cv.personality === c.personality ? '按 TA 自己的脾气来。' : esc(p.description)}</p>` : ''}
          </div>
        </aside>
      </div>
      <footer class="cast-foot">
        <div class="cr-filter">${[['all', '全部'], ['她', '女性'], ['他', '男性']].map(([k, l]) => `<button class="${cv.filter === k ? 'on' : ''}" data-a="castFilter" data-v="${k}">${l}<small>${n(k)}</small></button>`).join('')}</div>
        <div class="cr-mid">
          <div class="cr-vibes" role="group" aria-label="按脾气筛选">${[['all', '什么脾气都看看'], ...VIBES.map(v => [v, v])].map(([k, l]) => `<button class="${cv.vibe === k ? 'on' : ''}" data-a="castVibe" data-v="${k}">${l}</button>`).join('')}</div>
          <div class="cr-list" role="listbox" aria-label="伙伴">${list.map(x => `<button class="cr-i ${x.id === c.id ? 'on' : ''}" role="option" aria-selected="${x.id === c.id}" style="--acc:${x.accent};--tint:${x.tint}" data-a="castPick" data-v="${x.id}"><span class="cr-av">${av(x, 64, { bare: true })}</span><b>${esc(x.name)}</b></button>`).join('')}</div>
        </div>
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
  let lastAt = 0, lastDay = '', budget = UI.drip ? UI.drip.n : Infinity;
  list.forEach((m, i) => {
    const key = m.id || `m${i}`, fresh = isFresh(m, i);
    if (m.at) {
      const t = Date.parse(m.at), day = dayName(m.at);
      if (day !== lastDay || t - lastAt > 40 * 60000) out.push(`<div class="daymark" data-key="dm-${key}">${day} ${hm(m.at)}</div>`);
      lastAt = t; lastDay = day;
    } else if (!i) out.push('<div class="daymark" data-key="dm-0">今天</div>');
    if (m.card) {
      if (fresh && budget <= 0) return;
      const t = T(m.card), dn = done(t);
      out.push(`<div class="msg-card ${fresh ? 'fresh' : ''}" data-key="${key}"><div class="mc-k">第 ${t.idx} 件 · ${t.light ? '轻量版' : '原计划'}</div><div class="mc-t">${esc(t.title)}</div>
        <div class="mc-a">${dn ? '<span class="chip ok">已完成</span>' : t.kind === 'duration'
          ? `<button class="btn sm primary" data-a="startTask" data-v="${t.id}">${I.play}开始计时</button>`
          : `<button class="btn sm soft" data-a="sheet" data-v="task" data-id="${t.id}">去记录</button>`}</div></div>`);
      return;
    }
    if (m.opts) { if (fresh && budget <= 0) return; out.push(`<div class="msg-opts ${fresh ? 'fresh' : ''}" data-key="${key}">${m.opts.map(o => `<button class="pill-btn" data-a="${o[0]}" data-v="${o[1]}">${o[2]}</button>`).join('')}</div>`); return; }
    if (!m.t) return;
    if (m.kind === 'safety') { out.push(safetyMsg(m, key)); return; }
    if (m.kind === 'poke') out.push(`<div class="poke-row" data-key="pk-${key}">你拍了拍${esc(c.name)}</div>`);
    const parts = bubblesOf(m.t);
    const next = list[i + 1], groupEnd = !next || next.f !== m.f || next.card || next.opts || (next.at && m.at && Date.parse(next.at) - Date.parse(m.at) > 40 * 60000);
    // 伙伴主动找你、晚间收尾这些才标出来；普通的话不贴来源，像真的聊天
    const tag = m.f === 'c' && m.kind === 'invite' ? `<div class="msg-tag" data-key="tg-${key}">${I.spark}${esc(m.src === '初次见面' ? '初次见面' : '主动找你')}</div>` : m.f === 'c' && m.src && /晚间收尾|care:/.test(m.src) ? `<div class="msg-tag" data-key="tg-${key}">${esc(srcLabel(m.src))}</div>` : '';
    const shown = [];
    parts.forEach((p, j) => {
      if (fresh && m.f === 'c') { if (budget <= 0) return; budget--; }
      const lastPart = j === parts.length - 1, last = lastPart && groupEnd;
      const txt = fresh && m.f === 'c' ? speakHTML(p, { delay: 80, total: Math.min(1000, 200 + p.length * 45) }) : esc(p);
      const fb = m.f === 'c' && lastPart ? fbButton(m, key) : '';
      const avatar = m.f === 'c' ? `<span class="msg-av">${last || (j === 0 && parts.length > 1 && !lastPart && !groupEnd) ? av(c, 30) : ''}</span>` : '';
      shown.push(`<div class="msg ${m.f} ${fresh ? 'fresh' : ''} ${last ? 'tail' : ''}" data-key="${key}-${j}"${m.f === 'c' ? ` data-fb="${key}"` : ''}>${avatar}<div class="bub">${txt}</div>${fb}</div>`);
    });
    if (shown.length) out.push(tag + shown.join('') + (m.f === 'c' ? fbMenu(key) : ''));
  });
  if (UI.seenOnly && list.length && list[list.length - 1].f === 'u') out.push('<div class="seen" data-key="seen">已读</div>');
  if (UI.memHint) out.push(`<div class="mem-hint" data-key="mem-hint">${I.spark}<span>要我记住吗：${esc(UI.memHint)}</span><button class="btn xs primary" data-a="memHintOk">记住</button><button class="btn xs ghost" data-a="memHintNo">不用</button></div>`);
  return out.join('');
}

function bondCard(b, i = 0) {
  const pct = b.next ? Math.min(100, ((b.xp - b.from) / (b.next - b.from)) * 100) : 100;
  return `<article class="card cmp-bond" data-key="bond" style="--i:${i}">
    <div class="cb-h"><span class="cb-lv">${esc(b.name)}</span><b>${esc(STAGE_TALK[Math.min(b.level, 5) - 1])}</b>${b.since ? `<small>${esc(b.since)} 相识</small>` : ''}</div>
    <div class="cb-bar"><i style="width:${pct.toFixed(1)}%"></i></div>
    <p class="cb-next">${b.next ? `再熟一点就到「${esc(b.nextName)}」：${esc(STAGE_TALK[Math.min(b.level, 4)])}` : '已经是知己了'}</p>
    <p class="cb-note">熟悉来自一起记录、聊天和复盘。没完成不会变生疏，也不会被拿来催你。</p>
  </article>`;
}
function quickReplies(life, nt) {
  const asked = (S.chat || []).some(m => m.f === 'u' && m.t === life.ask);
  const q = [...(life.ask && !asked ? [['askStory', '', life.ask, 'q-story']] : []), ...(nt ? [['say', 'start', '陪我开始下一件']] : []), ['say', 'tired', '今天有点累'], ['say', 'stuck', '我卡住了'], ['say', 'chat', '只想聊聊']];
  return q.map((x, i) => `<button class="pill-btn ${x[3] || ''}" style="--d:${i}" data-a="${x[0]}" ${x[1] ? `data-v="${x[1]}"` : ''}>${esc(x[2])}</button>`).join('');
}
function pageChat() {
  seedChat();
  const c = C(), list = tasks(), act = active(), dc = doneCount(), nt = nextTask(), b = S.bond || DEMO_BOND, life = LIFE(c);
  const mood = faceNow(c, life);
  const speaking = UI.typing || UI.revealFrom != null || !!UI.known;
  return `<section class="page chat" data-key="p-chat">
    <div class="chat-layout">
      <div class="chat-main card" data-key="chat-main" style="--acc:${c.accent};--tint:${c.tint}">
        <header class="chat-head"><button class="av-wrap live pokeable ${speaking ? 'speaking' : ''}" data-a="poke" aria-label="拍一拍${esc(c.name)}" data-tip="拍一拍">${av(c, 42)}</button>
          <div class="ch-b"><b>${esc(c.name)}</b><small>${UI.typing ? '正在输入…' : `<i class="online"></i>${esc(life.doing)} · ${esc(life.mood)}`}</small></div>
          <button class="btn xs ghost only-narrow" data-a="sheet" data-v="buddy">${I.heart}档案</button>
          <button class="btn xs ghost" data-a="castOpen">${I.swap}换伙伴</button></header>
        <button class="chat-ctx" data-a="tab" data-v="today"><span class="mini-ring">${ring(list, { size: 26, stroke: 14, gap: 22 })}</span>
          <span>今天 <b>${dc}/${act.length}</b>${nt ? ` · 下一件：${esc(nt.title)}` : S.mode === 'rest' ? ' · 休息日' : ' · 都完成了'}</span>${I.chev}</button>
        <div class="msgs" id="msgs">
          <div class="today-strip only-narrow-flex" data-key="strip" data-a="poke" role="button" tabindex="0" aria-label="拍一拍${esc(c.name)}"><div class="ts-b"><small>${esc(c.name)}今天</small><p>${esc(life.note)}</p></div><span class="ts-art">${AV.portrait(c, { mood, cls: 'bust' })}${moodMark(life.mood)}</span></div>
          ${chatMsgs(c)}${UI.typing ? `<div class="msg c typing tail" data-key="typing" aria-label="${esc(c.name)}正在输入"><span class="msg-av">${av(c, 30)}</span><div class="bub wave" aria-hidden="true">${'<i></i>'.repeat(16)}</div></div>` : ''}</div>
        <footer class="chat-foot">
          <div class="qr">${quickReplies(life, nt)}</div>
          <form class="composer" data-form="chat"><input name="m" data-in="cdraft" value="${esc(UI.cdraft || '')}" placeholder="${Voice.active() === 'cdraft' ? '在听，说吧…' : `和${esc(c.name)}说点什么…`}" autocomplete="off" aria-label="消息">${Voice.button('cdraft')}<button type="submit" class="send" aria-label="发送">${I.send}</button></form>
        </footer>
      </div>
      <aside class="chat-side">${buddySide(c, b, mood)}</aside>
    </div>
  </section>`;
}

/** TA 的这一周：今天和之前的进展能看，后面的还没发生，想知道就过两天再来 */
function weekCard(life, i) {
  const beats = life.arc.beats;
  return `<article class="card cmp-sec cmp-week" data-key="week" style="--i:${i}"><div class="cmp-h"><b>这周的事</b></div>
    <p class="wk-title">${esc(life.arc.title)}</p>
    <ol class="wk">${BEAT_DAYS.map((d, k) => { const x = beats[k]; return `<li class="${!x ? 'later' : k === beats.length - 1 ? 'now' : 'past'}"><i></i><span>${d}</span><p>${x ? esc(x.note) : '还没发生'}</p></li>`; }).join('')}</ol>
  </article>`;
}
/** 伙伴档案：TA 今天的样子、这周的事、你们的关系、共同回忆、了解 TA、记得的事。 */
function buddySide(c, b, mood) {
  const unlocked = c.secrets.map((t, i) => b.level >= LOCKS[i]), life = LIFE(c);
  return `<article class="card cmp-hero ${todClass()}" data-key="hero-${c.id}" style="--acc:${c.accent};--tint:${c.tint};--i:0">
      <button class="ch-art" data-a="poke" aria-label="拍一拍${esc(c.name)}"><div class="cs-sky" aria-hidden="true"><i></i><i></i></div><i class="ch-glow" aria-hidden="true"></i>${AV.portrait(c, { mood, cls: 'bust' })}${moodMark(life.mood)}
        <span class="ch-status"><i class="online"></i>${esc(life.doing)}<em>${esc(life.mood)}</em></span><span class="ch-poke">拍一拍</span></button>
      <div class="ch-id"><h3>${esc(c.name)}<small>${c.gender} · ${c.age} · ${esc(c.job)}</small></h3><p class="ch-hook">${esc(c.soul.hook)}</p></div>
      <div class="ch-note"><small>今天的便签</small><p>${esc(life.note)}</p>${life.ask ? `<button class="ch-ask" data-a="askStory">${esc(life.ask)}${I.arrow}</button>` : ''}</div>
    </article>
    ${weekCard(life, 1)}
    ${bondCard(b, 2)}
    <article class="card cmp-sec" data-key="moments" style="--i:3"><div class="cmp-h"><b>共同回忆</b><small>都是真实发生过的事</small></div>
      ${b.moments.length ? `<ol class="moments" style="--n:${b.moments.length}">${b.moments.map((m, k) => `<li style="--k:${k}"><i></i><span>${esc(m.title)}</span><small>${esc(m.date)}</small></li>`).join('')}</ol>` : '<p class="cmp-empty">一起记录第一件事，就会有第一段回忆。</p>'}</article>
    <article class="card cmp-sec" data-key="secrets" style="--i:4"><div class="cmp-h"><b>了解${c.gender === '他' ? '他' : '她'}</b><small>熟了才会说</small></div>
      <ul class="secrets">${c.secrets.map((t, i) => unlocked[i] ? `<li class="open">${esc(t)}</li>` : `<li class="lock">${I.lock || ''}<span>到「${['', '', '熟悉', '默契', '信赖'][LOCKS[i]]}」才会说</span></li>`).join('')}</ul></article>
    <article class="card cmp-sec" data-key="mem" style="--i:5"><div class="cmp-h"><b>${esc(c.name)}记得的事</b>
      <label class="sw"><input type="checkbox" data-a="memToggle" ${S.memoryOn ? 'checked' : ''}><i></i><span>${S.memoryOn ? '已允许' : '已关闭'}</span></label></div>
      ${safeBadge()}
      <p class="cmp-sub">你写下的、点过“记住”的事。你提到哪天有面试、体检这类安排，到日子 TA 会问一句。所有伙伴共用，随时可以删。</p>
      ${(S.threads || []).length ? `<ul class="mems threads">${S.threads.map(t => `<li data-key="thr-${t.id}"><span><em>${esc(t.due)}</em>${esc(t.label)}</span><button class="icon-btn xs" data-a="threadDel" data-v="${t.id}" aria-label="不用问这件事">${I.x}</button></li>`).join('')}</ul>` : ''}
      ${(S.memories || []).length ? `<ul class="mems">${S.memories.map(m => `<li data-key="mem-${m.id}"><span>${esc(m.text)}</span><button class="icon-btn xs" data-a="memDel" data-v="${m.id}" aria-label="删除这条">${I.x}</button></li>`).join('')}</ul>` : '<p class="cmp-empty">还没有。比如：“周三周五常加班”“不喜欢早起”。</p>'}
      <form class="mem-add" data-form="mem"><input name="m" maxlength="80" placeholder="让${esc(c.name)}记住一件事…" autocomplete="off" aria-label="要记住的事"><button type="submit" class="btn xs soft">记住</button></form>
    </article>
    <div class="side-note" style="--i:6">${safeBadge('只发今天的计划和对话 · 不发邮箱与账号')}<p>${esc(c.name)}是 AI 角色，${c.gender === '他' ? '他' : '她'}的日子是设定里的。你的记录不会被编造，没完成也不会被冷落。</p></div>`;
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
  notifyOpen: () => { UI.cast = null; openSheet('notify'); },
  castClose: () => { if (!UI.cast || UI.cast.out) return; UI.cast.out = true; renderLayers(); setTimeout(() => { UI.cast = null; renderLayers(); }, reduced() ? 0 : 220); },
  castPick: v => { const x = D.companions.find(c => c.id === v); Object.assign(UI.cast, { pick: v, personality: x.personality, tryIdx: 0, more: false }); if (S.view === 'onboard') { S.ob.buddy = v; render(); } else renderLayers(); },
  castPers: v => { UI.cast.personality = v; S.view === 'onboard' ? render() : renderLayers(); },
  castRel: v => { UI.cast.rel = v; S.view === 'onboard' ? render() : renderLayers(); },
  castInit: v => { UI.cast.remind = v; S.view === 'onboard' ? render() : renderLayers(); },
  castTry: v => { UI.cast.tryIdx = +v; track('cast_preview', { i: +v }); S.view === 'onboard' ? render() : renderLayers(); },
  castSpice: v => { UI.cast.spice = v; S.view === 'onboard' ? render() : renderLayers(); },
  castVibe: v => { UI.cast.vibe = v; track('cast_vibe', { v }); S.view === 'onboard' ? render() : renderLayers(); },
  castMore: () => { UI.cast.more = !UI.cast.more; S.view === 'onboard' ? render() : renderLayers(); },
  threadDel: v => { S.threads = (S.threads || []).filter(t => t.id !== v); render(); if (S.live) push('DELETE', `/api/threads/${v}`); },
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
  S.companionId = cv.pick; S.rel = cv.rel; S.remind = cv.remind; S.spice = cv.spice;
  S.personality = cv.personality === c.personality ? null : cv.personality;
  const confirmAdult = needAdult(cv) && !!cv.adultOk;
  if (confirmAdult) S.adult = true;
  if (S.live) push('PUT', '/api/companion', { companionId: cv.pick, rel: cv.rel, remind: cv.remind, spice: cv.spice, personality: S.personality, ...(confirmAdult ? { confirmAdult: true } : {}) });
}
function addMemory(text) {
  if (!S.live) { S.memories = [{ id: `m${Date.now()}`, text }, ...(S.memories || [])]; render(); toast(`${C().name}记住了`, C()); return; }
  push('POST', '/api/memories', { text }).then(d => { if (d) toast(`${C().name}记住了`, C()); });
}
