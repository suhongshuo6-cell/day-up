/* Day UP · 添加到主屏幕与推送通知
   - 第一次完成一件事后，今天页出现一张可关掉的卡，不弹窗、关了不再出现；通知设置里随时能开。
   - iPhone 只有加到主屏幕并从那里打开后才能收推送，所以 iOS 先引导添加。
   - 通知设置：这台设备的开关、一键全部静音、按类型开关。 */
'use strict';

const PUSH_KINDS = [['morning', '早上打个招呼', 'TA 今天在忙什么，顺手告诉你'], ['task', '傍晚的邀请', '今天还有事时问一句，做不做都行'], ['thread', '你说过的事', '面试、体检这类安排，到日子问一句'], ['back', '隔几天没来时', 'TA 说说自己这几天，不问你去哪了'], ['afternoon', '下午聊两句', '只有“活跃”档才有']];
const hasPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const mustInstall = () => isIOS() && !isStandalone();
const b64bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), ch => ch.charCodeAt(0));
const flag = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } return null; };

let swReg = null, installEvt = null;
const PUSH = { on: false, busy: false };

async function pushInit() {
  if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
  try {
    swReg = await navigator.serviceWorker.register('/sw.js');
    if (!hasPush()) return;
    const sub = await swReg.pushManager.getSubscription();
    PUSH.on = !!sub && Notification.permission === 'granted';
    // 同一台设备换了账号，或服务器删过：把订阅归到现在登录的人
    if (sub && PUSH.on && S.live && S.push && S.push.ready) await API.req('POST', '/api/push/subscribe', sub.toJSON()).then(d => { applyServer(d); }).catch(() => {});
    render();
  } catch (e) { console.warn('service worker', e); }
}
async function pushEnable() {
  const p = S.push;
  if (!p || !p.ready) return toast('推送还没有配置好', 'err');
  if (!hasPush() || mustInstall()) return toast(mustInstall() ? '先加到主屏幕，再从主屏幕打开' : '这个浏览器不支持推送', 'err');
  PUSH.busy = true; renderAll();
  try {
    if (await Notification.requestPermission() !== 'granted') { PUSH.busy = false; renderAll(); return toast('没有拿到通知权限，可以到浏览器设置里打开', 'err'); }
    const reg = swReg || await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
    const key = b64bytes(p.key);
    let sub = await reg.pushManager.getSubscription();
    // 服务器换过密钥时旧订阅不能用了
    if (sub && sub.options.applicationServerKey && String(new Uint8Array(sub.options.applicationServerKey)) !== String(key)) { await sub.unsubscribe(); sub = null; }
    sub = sub || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    applyServer(await API.req('POST', '/api/push/subscribe', sub.toJSON()));
    PUSH.on = true; flag('du-push-card', '0');
    toast(`开好了，${C().name}偶尔会来找你`, C());
  } catch (e) { console.warn('push subscribe', e); toast(e.status ? e.message : '这个浏览器暂时连不上推送服务，稍后再试', 'err'); }
  PUSH.busy = false; renderAll();
}
/** 这台设备不再接收。退出登录时也走这里，别人登录这台设备时不会收到上一个人的消息。 */
async function pushDetach() {
  try {
    const reg = swReg || (await navigator.serviceWorker?.getRegistration());
    const sub = reg && await reg.pushManager.getSubscription();
    if (!sub) return null;
    const endpoint = sub.endpoint;
    await sub.unsubscribe(); PUSH.on = false;
    return await API.req('POST', '/api/push/unsubscribe', { endpoint });
  } catch (e) { console.warn('push detach', e); return null; }
}
/* 全局点击处理会取消默认动作，点完浏览器把勾选还原，所以等这次点击结束后再按状态对齐 */
const renderAll = () => {
  render();
  setTimeout(() => document.querySelectorAll('.nf input[type=checkbox]').forEach(i => { const p = S.push; i.checked = i.dataset.a === 'pushMute' ? p.muted : !p.muted && !p.off.includes(i.dataset.v); }));
};
function savePrefs(patch) {
  Object.assign(S.push, patch); renderAll();
  push('PUT', '/api/push/prefs', { muted: S.push.muted, off: S.push.off });
}

/* ---------- 今天页的引导卡 ---------- */
function pushCard() {
  if (!S.live || !S.push || !S.push.ready || S.remind === '安静' || PUSH.on || !doneCount() || flag('du-push-card') === '0') return '';
  if ((S.rhythm && S.rhythm.quiet) || !hasPushOrInstall()) return '';
  if (hasPush() && Notification.permission === 'denied') return '';
  const c = C(), n = S.remind === '活跃' ? 3 : 2;
  if (UI.pushCardSeen !== 1) { UI.pushCardSeen = 1; track('push_prompt_shown', { ios: isIOS() }); }
  const foot = `每天最多 ${n} 次，23 点到 7 点不打扰，随时能关。`;
  if (mustInstall()) return `<article class="card rh-card push-card" data-key="push-card">
    <div class="rh-h"><span class="av-wrap live">${av(c, 44)}</span><div><span class="eyebrow">${I.bell}放到主屏幕</span>
      <p class="rh-say">关掉网页，${esc(c.name)}也能找到你</p></div><button class="icon-btn xs rh-skip" data-a="pushCardOff" aria-label="不用了">${I.x}</button></div>
    <ol class="push-steps"><li>点 Safari 底部的<b>分享</b></li><li>选<b>添加到主屏幕</b></li><li>从主屏幕打开 Day UP，到这里开通知</li></ol>
    <p class="rh-foot">iPhone 要先加到主屏幕才能收通知。${foot}</p></article>`;
  return `<article class="card rh-card push-card" data-key="push-card">
    <div class="rh-h"><span class="av-wrap live">${av(c, 44)}</span><div><span class="eyebrow">${I.bell}开通知</span>
      <p class="rh-say">关掉网页，${esc(c.name)}也能找到你</p></div><button class="icon-btn xs rh-skip" data-a="pushCardOff" aria-label="不用了">${I.x}</button></div>
    <div class="rh-act"><p class="rh-foot">${foot}</p><span class="push-btns">${installEvt && !isStandalone() ? '<button class="btn sm ghost" data-a="pwaInstall">放到主屏幕</button>' : ''}<button class="btn sm primary" data-a="pushOn" ${PUSH.busy ? 'disabled' : ''}>开启通知</button></span></div></article>`;
}
const hasPushOrInstall = () => hasPush() || isIOS();

/* ---------- 通知设置 ---------- */
function notifySheet(sh) {
  sh.label = '通知设置';
  const p = S.push || { ready: false, muted: false, off: [] }, c = C();
  const denied = hasPush() && Notification.permission === 'denied';
  const sw = (act, on, label, sub, v, dim) => `<label class="nf-row ${dim ? 'dim' : ''}"><span class="nf-b"><b>${label}</b><small>${sub}</small></span><span class="sw"><input type="checkbox" data-a="${act}" ${v ? `data-v="${v}"` : ''} ${on ? 'checked' : ''} ${dim ? 'disabled' : ''}><i></i></span></label>`;
  const device = !p.ready ? '<p class="nf-note">推送还没有配置好，现在只会在打开 Day UP 时看到伙伴的消息。</p>'
    : mustInstall() ? '<p class="nf-note">iPhone 要先加到主屏幕：点 Safari 底部的分享，选“添加到主屏幕”，再从主屏幕打开 Day UP 回到这里。</p>'
    : !hasPush() ? '<p class="nf-note">这个浏览器不支持推送，只会在打开 Day UP 时看到伙伴的消息。</p>'
    : denied ? '<p class="nf-note">浏览器已经拒绝了通知。要开的话，先到浏览器的网站设置里允许。</p>'
    : `<div class="nf-row"><span class="nf-b"><b>这台设备</b><small>${PUSH.on ? '关掉网页也能收到' : '还没开，只在打开 Day UP 时看到'}</small></span><button class="btn sm ${PUSH.on ? 'ghost' : 'primary'}" data-a="${PUSH.on ? 'pushOff' : 'pushOn'}" ${PUSH.busy ? 'disabled' : ''}>${PUSH.on ? '关闭' : '开启通知'}</button></div>`;
  return `${head('通知', '通知设置')}<div class="nf">
    ${device}
    ${S.remind === '安静' ? `<div class="nf-row"><span class="nf-b"><b>现在是“安静”</b><small>${esc(c.name)}不会主动找你，也不会有推送</small></span><button class="btn sm ghost" data-a="castOpen">改主动程度</button></div>` : ''}
    <div class="nf-group">${sw('pushMute', p.muted, '全部静音', '所有设备都不再收到通知，页面里的消息不受影响')}</div>
    <div class="nf-group"><div class="eyebrow">收到哪些</div>${PUSH_KINDS.map(([k, l, d]) => sw('pushKind', !p.off.includes(k) && !p.muted, l, d, k, p.muted)).join('')}</div>
    ${p.ready && PUSH.on && !p.muted ? '<button class="btn sm soft" data-a="pushTest">发一条试试</button>' : ''}
    <p class="nf-note">23 点到 7 点不打扰。推送和页面里的消息共用“主动程度”的次数。通知只说 TA 自己的事和一句邀请，不会拿没做的事催你。</p>
  </div>`;
}

Object.assign(ACTIONS, {
  pushOn: () => pushEnable(),
  pushOff: async () => { PUSH.busy = true; renderAll(); const d = await pushDetach(); if (d) applyServer(d); PUSH.busy = false; renderAll(); toast('这台设备不再接收通知'); },
  pushMute: () => savePrefs({ muted: !S.push.muted }),
  pushKind: v => { const off = S.push.off; savePrefs({ off: off.includes(v) ? off.filter(x => x !== v) : [...off, v] }); },
  pushTest: async () => { try { await API.req('POST', '/api/push/test', {}); toast('发出去了，看看通知栏'); } catch (e) { handleErr(e, false); } },
  pushCardOff: () => { flag('du-push-card', '0'); render(); },
  pwaInstall: async () => {
    if (!installEvt) return;
    const evt = installEvt; installEvt = null; evt.prompt();
    const r = await evt.userChoice.catch(() => null);
    track('push_prompt_ok', { install: !!r && r.outcome === 'accepted' }); render();
  },
});

/* 浏览器觉得可以安装时才会发这个事件，留到用户点按钮时用 */
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (S.view === 'app') render(); });
window.addEventListener('appinstalled', () => { installEvt = null; track('pwa_installed'); });

/* ---------- 点开通知 ---------- */
/** 从通知地址里读出要去哪；示意：/?open=chat&from=push&r=thread */
function deepLink(url) {
  const u = new URL(url, location.origin), tab = u.searchParams.get('open');
  return ['today', 'chat', 'goal', 'review'].includes(tab) ? { tab, reason: u.searchParams.get('r') || '', push: u.searchParams.get('from') === 'push' } : null;
}
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => {
  const m = e.data || {};
  if (m.type === 'du-open') { const l = deepLink(m.url); if (l) { go(l.tab); if (l.push) track('push_open', { reason: l.reason }); } refresh(); }
  if (m.type === 'du-push') refresh().then(() => invite([String(m.title || '').replace(/^[^：]*：/, ''), m.body].filter(Boolean).join(' ')));
});
