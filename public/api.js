/* Day UP V3 · 与后端同步。
   登录后（S.live）界面先本地更新、再按顺序写入服务器，服务器返回的完整视图为准；出错时提示并回到服务器状态。
   未登录时“看示例”仍是本机演示数据，不发任何请求。 */
'use strict';

let ME = null, AI_SRC = 'mock';

const API = {
  async req(method, path, data) {
    let res;
    try {
      res = await fetch(path, { method, credentials: 'same-origin', headers: data === undefined ? {} : { 'content-type': 'application/json' }, body: data === undefined ? undefined : JSON.stringify(data) });
    } catch (e) { throw Object.assign(new Error('网络连接不稳定，这次没有保存，请稍后重试。'), { code: 'NETWORK', status: 0 }); }
    let j = {}; try { j = await res.json(); } catch (e) { /* 空响应 */ }
    if (!res.ok) throw Object.assign(new Error((j.error && j.error.message) || '服务器暂时不可用，请稍后重试。'), { code: (j.error && j.error.code) || `HTTP_${res.status}`, status: res.status });
    return j;
  },
};

/** 把服务端视图写进前端状态。goal 的字段与 data.js 里的示例目标一致，页面模板无需区分来源。 */
function applyServer(d, { enter = false } = {}) {
  if (!d || !d.user) return;
  ME = d.user; USER = d.user.name; AI_SRC = d.aiSource || 'mock'; if (enter) UI.past = undefined;
  CAL = d.cal; TODAY = d.cal.todayIdx; DATES = d.cal.dates;
  if (!S.live) { const keepView = S.view, keepTab = S.tab; S = fresh('run10k', keepView); S.tab = keepTab; }
  S.live = true; S.adult = !!d.user.adult;
  const cp = d.companion;
  S.companionId = cp.id; S.rel = cp.rel; S.remind = cp.remind; S.memoryOn = cp.memoryOn; S.bond = cp.bond; S.memories = cp.memories; S.spice = cp.spice; S.push = d.push; S.life = cp.today; S.threads = cp.threads || []; watchStory(cp);
  S.personality = cp.personality === C(cp.id).personality ? null : cp.personality;
  if (S.bond.since) S.bond.since = S.bond.since.replace(/^\d{4}-(\d{2})-(\d{2})$/, (_, m, d) => `${+m} 月 ${+d} 日`);
  S.bond.moments = S.bond.moments.map(x => ({ ...x, date: x.date.replace(/^\d{4}-(\d{2})-(\d{2})$/, (_, m, d) => `${+m}/${+d}`) }));
  if (d.goal) {
    D.goals.live = d.goal; S.goalId = 'live';
    S.tasks = d.taskState; S.mode = d.mode; S.chat = d.chat.length ? d.chat : null;
    // 还没发出去的连发消息留在屏幕上
    if (OUT.list.length) S.chat = (S.chat || []).concat(OUT.list.map(x => ({ f: 'u', t: x.text })));
    S.adopted = d.adopted; S.adjusted = d.adjusted; S.stageDone = false; S.extra = {}; S.rhythm = d.rhythm || null;
    if (S.selDay > 6) S.selDay = TODAY;
    if (enter) S.view = 'app';
  } else {
    delete D.goals.live; S.goalId = 'run10k';
    if (enter || S.view === 'app') { S.view = 'onboard'; if (S.ob.step > 2) S.ob = freshOb(); }
  }
}

/* 这周的小事正在后台生成：过一会儿再取一次，只换 TA 的日子，不动其他状态。最多等三轮。 */
let storyTimer = null, storyTries = 0;
function watchStory(cp) {
  if (!cp.storyPending || storyTimer || storyTries >= 3) return;
  storyTimer = setTimeout(async () => {
    storyTimer = null; storyTries++;
    let d = null; try { d = await API.req('GET', '/api/state'); } catch (e) { return; }
    if (!d.user || !S.live || d.companion.id !== S.companionId) return;
    const changed = !S.life || S.life.arc.title !== d.companion.today.arc.title;
    S.life = d.companion.today;
    if (changed) render();
    watchStory(d.companion);
  }, 8000);
}

/* 写入按顺序排队：后一个请求一定在前一个完成后才发出，只用最后一个返回的视图刷新，避免旧结果覆盖新操作。 */
let chain = Promise.resolve(), pending = 0;
function push(method, path, data, opts = {}) {
  pending++;
  const job = chain.then(async () => {
    try {
      const d = await API.req(method, path, data);
      if (--pending === 0 || opts.enter) { applyServer(d, opts); render(); }
      return d;
    } catch (e) { pending--; handleErr(e); return null; }
  });
  chain = job;
  return job;
}
function handleErr(e, resync = true) {
  if (e.status === 401) { S = fresh(); ME = null; UI.auth = { mode: 'login', err: '登录已过期，请重新登录。' }; S.view = 'auth'; render(); return; }
  toast(e.message || '这次没有保存成功，请重试。', 'err');
  if (resync) refresh();
}
async function refresh(opts) {
  try { const d = await API.req('GET', '/api/state'); if (d.user) { applyServer(d, opts); render(); } return d; } catch (e) { return null; }
}
/** 把某件事当前的完成量、轻量版、跳过和备注整体写回（绝对值，重复提交也不会重复累计）。 */
function syncTask(id) {
  if (!S.live) return;
  const t = st(id); if (!t) return;
  push('PUT', `/api/today/tasks/${id.slice(1)}`, { progress: t.progress, light: t.light, skip: t.skip, note: t.note || '' });
}

async function submitAuth() {
  const a = UI.auth, reg = a.mode === 'register';
  const email = (a.email || '').trim(), pass = a.pass || '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { a.err = '请填写正确的邮箱。'; return render(); }
  if (reg ? pass.length < 8 : !pass) { a.err = reg ? '密码至少 8 位。' : '请填写密码。'; return render(); }
  a.err = ''; a.busy = true; render();
  try {
    const tz = (Intl.DateTimeFormat().resolvedOptions().timeZone) || 'Asia/Shanghai';
    const d = await API.req('POST', reg ? '/api/auth/register' : '/api/auth/login', reg ? { email, password: pass, name: (a.name || '').trim(), tz } : { email, password: pass });
    const next = a.next; UI.auth = { mode: 'login' };
    applyServer(d, { enter: !!d.goal });
    if (!d.goal) { S.view = 'onboard'; S.ob = freshOb(); }
    render();
    if (!d.goal) { focusWish(); toast(reg ? `欢迎，${USER}。先定一个目标吧` : '还没有进行中的目标，先定一个吧'); }
    else toast(`欢迎回来，${USER}`);
    void next;
  } catch (e) { a.busy = false; a.pass = ''; a.err = e.message; render(); }
}

async function revisePlan(text, count) {
  UI.busy = 'revise'; render();
  try {
    const d = await API.req('POST', `/api/drafts/${UI.draft.id}/revise`, { ...(text ? { text } : {}), ...(count ? { count } : {}) });
    UI.draft = { id: d.draftId, plan: d.plan, source: d.source }; S.ob.swapped = {}; S.ob.count = d.plan.stages[0].tasks.length;
    toast(count && !text ? `已改成每天${NZ(S.ob.count)}件` : d.source === 'mock' ? '已收到。AI 演示模式下方案不会变化' : d.note || '方案已按你的意见更新');
  } catch (e) { S.ob.count = UI.draft.plan.stages[0].tasks.length; handleErr(e, false); }
  UI.busy = null; render();
}

Object.assign(ACTIONS, {
  auth: () => { UI.auth = { mode: 'login' }; UI.sheet = null; S.view = 'auth'; render(); },
  authMode: v => { UI.auth.mode = v; UI.auth.err = ''; render(); },
  logout: async () => {
    await pushDetach();
    try { await API.req('POST', '/api/auth/logout', {}); } catch (e) { /* 本地也清掉 */ }
    ME = null; delete D.goals.live; S = fresh(); UI.sheet = null; render(); toast('已退出登录');
  },
  enter: async () => {
    const d = await refresh({ enter: true });
    if (d && d.user && !d.goal) { S.view = 'onboard'; S.ob = freshOb(); render(); }
    else if (!d || !d.user) ACTIONS.auth();
  },
  reviewGen: async () => {
    UI.busy = 'review'; render();
    const d = await push('POST', '/api/review/generate', {});
    UI.busy = null; render();
    if (d) toast('本周回顾已生成。调整需要你确认后才生效', C());
  },
});

/* 启动：已登录就载入账号数据；后端不可用时（例如直接打开静态文件）保持本机演示。 */
(async () => {
  // 从通知点开：直达对应的页面，地址栏不留参数（刷新时不会再跳一次）
  const q = new URLSearchParams(location.search), open = q.get('open'), from = q.get('from'), why = q.get('r') || '';
  if (open) history.replaceState(null, '', location.pathname);
  try {
    const d = await API.req('GET', '/api/state');
    AI_SRC = d.aiSource || 'mock';
    const direct = !!d.user && !!d.goal && ['today', 'chat', 'goal', 'review'].includes(open);
    if (d.user) applyServer(d, { enter: direct || S.view === 'boot' || S.view === 'app' });
    else if (S.live || S.view === 'boot') { S = fresh(); }
    if (direct) { S.tab = open; if (open === 'chat') S.seenAt = Date.now(); if (from === 'push') track('push_open', { reason: why }); }
    track('app_open', { live: !!d.user });
    render();
    pushInit();
    if (d.user && d.goal) setTimeout(checkin, 2500);
  } catch (e) { if (S.live || S.view === 'boot') { S = fresh(); render(); } }
})();
