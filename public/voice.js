/* Day UP V3.1 · 语音输入：浏览器支持语音识别时才显示麦克风按钮。
   识别服务连不上（例如国内网络下 Chrome 的在线识别）就记住并隐藏按钮，只保留打字。 */
'use strict';

const Voice = (() => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const OFF = KEY + '-voice-off';
  let off = false;
  try { off = localStorage.getItem(OFF) === '1'; } catch (e) { /* 无痕模式等 */ }
  let rec = null, target = null;

  const ok = () => !!SR && !off && window.isSecureContext;
  /** key：哪个输入框；base()：开始时已有的文字；put(text)：把“已有文字 + 识别结果”写回去。 */
  function toggle(key, base, put) {
    if (rec) { rec.stop(); return; }
    if (!ok()) return;
    const start = base();
    rec = new SR(); rec.lang = 'zh-CN'; rec.interimResults = true; rec.continuous = false;
    target = key; render();
    rec.onresult = e => { let s = ''; for (const r of e.results) s += r[0].transcript; put(start + s); };
    rec.onerror = e => {
      if (['network', 'service-not-allowed', 'language-not-supported'].includes(e.error)) {
        off = true; try { localStorage.setItem(OFF, '1'); } catch (x) { /* 忽略 */ }
        island.show({ kind: 'info', icon: I.mic, text: '语音识别现在连不上，先打字吧', sub: '麦克风按钮已隐藏' });
      } else if (e.error === 'not-allowed') island.show({ kind: 'info', icon: I.mic, text: '没有麦克风权限', sub: '可以在浏览器地址栏左侧打开' });
    };
    rec.onend = () => { rec = null; target = null; render(); };
    try { rec.start(); } catch (e) { rec = null; target = null; render(); }
  }
  /** 麦克风按钮：不支持语音识别时返回空字符串。 */
  const button = key => ok() ? `<button type="button" class="mic ${target === key ? 'on' : ''}" data-a="voice" data-v="${key}" aria-pressed="${target === key}" aria-label="${target === key ? '停止语音输入' : '语音输入'}">${I.mic}<span class="mic-wave" aria-hidden="true"><i></i><i></i><i></i><i></i></span></button>` : '';
  return { ok, toggle, button, active: () => target };
})();
