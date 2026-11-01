/* Day UP · Service Worker：只管收推送和点开通知，不缓存页面（无构建的前端缓存旧脚本容易版本错乱）。 */
'use strict';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

const windows = () => self.clients.matchAll({ type: 'window', includeUncontrolled: true });
/** 只认本站地址 */
const sameSite = url => { try { const u = new URL(url || '/', self.location.origin); return u.origin === self.location.origin ? u.href : self.location.origin + '/'; } catch (e) { return self.location.origin + '/'; } };

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { /* 解析不了就用默认文案 */ }
  e.waitUntil((async () => {
    // 正开着页面时不弹系统通知，交给页面自己显示（“发一条试试”除外）
    const open = (await windows()).filter(c => c.visibilityState === 'visible');
    if (open.length && !d.always) { open.forEach(c => c.postMessage({ type: 'du-push', title: d.title, body: d.body })); return; }
    await self.registration.showNotification(d.title || 'Day UP', {
      body: d.body || '', icon: '/icons/icon-192.png', badge: '/icons/badge-96.png', lang: 'zh-CN',
      tag: d.tag || 'du', data: { url: sameSite(d.url), reason: d.reason || '' },
    });
  })());
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = sameSite(e.notification.data && e.notification.data.url);
  e.waitUntil((async () => {
    const list = await windows();
    if (list.length) {
      const c = list.find(x => x.visibilityState === 'visible') || list[0];
      await c.focus();
      c.postMessage({ type: 'du-open', url });
      return;
    }
    await self.clients.openWindow(url);
  })());
});

/* 浏览器换了订阅：悄悄换新的，用户不用重新开 */
self.addEventListener('pushsubscriptionchange', e => {
  e.waitUntil((async () => {
    const key = e.oldSubscription && e.oldSubscription.options.applicationServerKey;
    const sub = e.newSubscription || (key && await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
    if (!sub) return;
    await fetch('/api/push/subscribe', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...sub.toJSON(), old: e.oldSubscription ? e.oldSubscription.endpoint : '' }) });
  })());
});
