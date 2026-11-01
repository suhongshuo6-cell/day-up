/* Day UP · 伙伴的今日状态与说话节奏（前端部分）。
   登录后今日状态由服务端给（S.life），示例模式按同样的规则在本机算。内容在 soul.js，规则和 src/lib/persona.ts 保持一致。 */
'use strict';

const BEAT_DAYS = ['周一', '周三', '周五', '周日'];
const MOOD_EXPR = { 开心: 'happy', 得意: 'happy', 烦: 'concern', 累: 'concern', 紧张: 'concern', 不服: 'concern' };
const STAGE_TALK = ['还有点客气', '开始随便了', '会直接损你了', '会跟你说心里话', '不用解释也懂'];
const OWLS = ['rin', 'aoi', 'qiaoan'];
const soulHash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

function demoLife(c) {
  const s = c.soul, now = new Date(), dow = (now.getDay() + 6) % 7, hour = now.getHours(), base = soulHash('demo' + c.id);
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dow), wk = Math.floor((monday - new Date(2026, 0, 5)) / (7 * 86400000));
  const arc = s.arcs[(wk + base) % s.arcs.length], idx = Math.floor(dow / 2);
  const pick = dow % 2 === 0 ? arc.beats[idx] : s.days[(base + wk * 3 + dow) % s.days.length];
  let [doing, mood, note] = pick;
  if (hour >= 1 && hour < 6 && !OWLS.includes(c.id)) { doing = '睡了'; mood = '困'; }
  else if (c.id === 'aoi' && hour >= 6 && hour < 13) { doing = '还没醒'; mood = '困'; }
  return { doing, mood, note, ask: arc.beats[idx][3], arc: { title: arc.title, idx, beats: arc.beats.slice(0, idx + 1).map((b, i) => ({ day: BEAT_DAYS[i], doing: b[0], note: b[2] })) } };
}
const LIFE = (c = C()) => (S.live && S.life && c.id === S.companionId ? S.life : demoLife(c));

/** 漫画里的情绪符号：表情图不够时也能看出心情 */
const MARKS = {
  困: '<span class="mk-z">z<b>z</b></span>', 开心: '<span class="mk-note">♪</span>', 得意: '<span class="mk-star">✦</span>', 走神: '<span class="mk-dots">…</span>', 无聊: '<span class="mk-dots">～</span>', 不服: '<span class="mk-hit">！</span>',
  烦: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3v4.5Q9 9 7.5 9H3M15 3v4.5Q15 9 16.5 9H21M9 21v-4.5Q9 15 7.5 15H3M15 21v-4.5q0-1.5 1.5-1.5H21" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
  累: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c3.5 5 6 8 6 11.2A6 6 0 0 1 6 14.2C6 11 8.5 8 12 3Z" fill="currentColor"/></svg>',
};
MARKS.紧张 = MARKS.累;
const moodMark = m => (MARKS[m] ? `<i class="mood-mark m-${m}" aria-hidden="true">${MARKS[m]}</i>` : '');
const todClass = () => { const h = S.live && CAL && CAL.hour != null ? CAL.hour : new Date().getHours(); return h >= 5 && h < 10 ? 'tod-dawn' : h >= 10 && h < 17 ? 'tod-day' : h >= 17 && h < 20 ? 'tod-dusk' : 'tod-night'; };
/** 现在脸上的表情：刚说的话优先，其次是 TA 今天的心情 */
function faceNow(c, life) {
  const last = (S.chat || []).filter(m => m.f === 'c' && m.t).pop();
  if (last && last.mood) return last.mood;
  if (allDone()) return 'happy';
  return MOOD_EXPR[life.mood] || 'default';
}

/* ---------- 示例模式的回复：和服务端 mockReply 同样的路由 ---------- */
const DEMO_CLOSER = /^(嗯+|哦+|噢+|喔+|好+|行|好的|好吧|可以|ok+|okay|收到|知道了|了解|哈+|呵+|嘿+|hhh+|👌|👍)[。.!！~～…]*$/i;
function demoReply(c, text, intent, life, nt) {
  const s = c.soul, L = c.lines, E = MOOD_EXPR[life.mood] || null;
  const say = t => ({ text: t, mood: E });
  if (intent === 'start' && nt) return { text: L.start(nt.title), mood: 'happy' };
  if (intent === 'tired') return { text: L.tired, mood: 'concern' };
  if (intent === 'stuck') return { text: L.stuck, mood: 'concern' };
  if (intent === 'chat') return say(L.chat);
  if (intent === 'ask') return say(life.arc.beats[life.arc.idx].note);
  if (DEMO_CLOSER.test(text.trim()) && Math.random() < .45) return { silent: true };
  if (/(你|您).{0,4}(是|算)(不是)?.{0,3}(ai|人工智能|机器人|真人|程序)|(ai|机器人|真人)吗/i.test(text)) return say(`是 AI 角色\n${life.doing}这种事 算我设定里的日子`);
  if (/在干嘛|干什么|忙什么|在做什么|怎么样|在忙/.test(text)) return say(`${life.doing}\n${life.note}`);
  if (/夸|表扬/.test(text)) return { text: s.demo[1], mood: 'shy' };
  if (/没做完|没完成|又没|废|拖延/.test(text)) return { text: s.demo[0], mood: 'concern' };
  if (/累|困|不想|烦|崩溃/.test(text)) return { text: L.tired, mood: 'concern' };
  return say(L.free);
}

/* ---------- 气泡一条条出来，中间露出“正在输入” ---------- */
let dripTimer = null;
function isFresh(m, i) { return UI.known ? !!m.id && !UI.known.has(m.id) && m.f !== 'u' : UI.revealFrom != null && i >= UI.revealFrom; }
const bubblesOf = t => t.split(/\n+/).map(x => x.trim()).filter(Boolean);
function startDrip() {
  const parts = (S.chat || []).flatMap((m, i) => (m.f === 'c' && m.t && m.kind !== 'safety' && isFresh(m, i) ? bubblesOf(m.t) : []));
  if (parts.length < 2 || reduced()) { UI.drip = null; UI.typing = false; render(); setTimeout(clearFresh, 1800); return; }
  UI.drip = { n: 1 }; UI.typing = true; render();
  const next = i => {
    dripTimer = setTimeout(() => {
      if (!UI.drip) return;
      UI.drip.n = i + 1;
      if (i + 1 >= parts.length) { endDrip(); return; }
      render(); next(i + 1);
    }, Math.max(650, Math.min(2200, 420 + parts[i].length * 70)));
  };
  next(1);
}
/** now=true：用户又开口了，剩下的气泡直接放出来 */
function endDrip(now) {
  clearTimeout(dripTimer); dripTimer = null;
  const was = !!UI.drip; UI.drip = null; UI.typing = false;
  if (was && !now) render();
  setTimeout(clearFresh, now ? 0 : 1800);
}
function clearFresh() { if (!OUT.busy && !UI.drip) { UI.known = null; UI.revealFrom = null; } }

/* ---------- 拍一拍：不用想说什么，也能碰一下 ---------- */
let pokeIdx = -1;
function pokeNow() {
  const c = C();
  document.querySelectorAll('.ch-art, .chat-head .av-wrap').forEach(el => { el.classList.remove('poked'); void el.offsetWidth; el.classList.add('poked'); });
  if (S.live) {
    UI.known = new Set((S.chat || []).map(m => m.id).filter(Boolean));
    push('POST', '/api/companion/poke', {}).then(() => startDrip());
    return;
  }
  seedChat();
  const p = c.soul.poke; pokeIdx = (pokeIdx + 1 + Math.floor(Math.random() * (p.length - 1))) % p.length;
  UI.revealFrom = S.chat.length;
  S.chat.push({ f: 'c', t: p[pokeIdx], kind: 'poke' });
  startDrip();
}
