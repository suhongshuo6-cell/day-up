/* 伙伴形象：原创 SVG 柔光插画（破晓风格）。
   同一套绘制，两种取景：portrait() 半身立绘，svg() 圆形头像。
   成年比例、无描边、用渐变塑造体积；每位角色的发型、配饰和衣着来自 data.js 里的 look。 */
window.DU_AVATAR = (() => {
  let seq = 0;
  /* 正式插画：public/assets/companions/manifest.json 里列出的文件优先使用，没有的继续用下面的 SVG。 */
  let ART = {};
  const has = (c, f) => (ART[c.id] || []).includes(f);
  const src = (c, f) => `/assets/companions/${c.id}/${f}.webp`;
  fetch('/assets/companions/manifest.json').then(r => (r.ok ? r.json() : null)).then(m => {
    if (m && m.companions) { ART = m.companions; window.dispatchEvent(new Event('du-art')); }
  }).catch(() => { /* 没有插画时用 SVG */ });
  const X = 100;

  /* ---------- 脸 ---------- */
  function faceD(w, chin, jaw) {
    const r = v => (X + v).toFixed(1), l = v => (X - v).toFixed(1);
    return `M${l(w)} 92 C${l(w)} 66 ${l(w * .56)} 55 ${X} 55 C${r(w * .56)} 55 ${r(w)} 66 ${r(w)} 92
      C${r(w)} 108 ${r(w * jaw)} 124 ${r(w * .42)} ${chin - 5} C${r(w * .2)} ${chin} ${l(w * .2)} ${chin} ${l(w * .42)} ${chin - 5}
      C${l(w * jaw)} 124 ${l(w)} 108 ${l(w)} 92Z`;
  }

  /* ---------- 眼睛：先画右眼，左眼镜像 ---------- */
  const EYE = {
    round: { tilt: -.4, h: 1.12 }, droop: { tilt: 1.4, h: 1 }, up: { tilt: -2.2, h: .95 },
    narrow: { tilt: -1.2, h: .8 }, sharp: { tilt: -1.8, h: .88 }, calm: { tilt: .2, h: .9 },
  };
  function eye(lk, id, gid, fem) {
    const e = EYE[lk.eye] || EYE.round, x = X + 14, y = 99, h = e.h, ink = lk.lash || '#2b2124';
    const ix = x - 7.6, iy = y + 1.2, ox = x + 8.2, oy = y + e.tilt;
    const top = y - 8 * h, bot = y + 5.8 * h;
    const white = `M${ix} ${iy} Q${x - 1.2} ${top} ${ox} ${oy} Q${x + 1.8} ${bot} ${ix} ${iy}Z`;
    const ir = 5.7 * Math.min(1.05, h + .2);
    return `<g>
      <path d="${white}" fill="#fffaf7"/>
      <clipPath id="ec${id}"><path d="${white}"/></clipPath>
      <g clip-path="url(#ec${id})">
        <circle cx="${x + .3}" cy="${y + .6}" r="${ir}" fill="url(#ir${gid})"/>
        <circle cx="${x + .3}" cy="${y + .9}" r="${ir * .36}" fill="#17121a" opacity=".8"/>
        <path d="M${ix} ${iy} Q${x - 1.2} ${top} ${ox} ${oy} L${ox} ${oy - 6} L${ix} ${iy - 6}Z" fill="#3a2028" opacity=".1" transform="translate(0 1.8)"/>
      </g>
      <circle cx="${x - 1.6}" cy="${y - 1.8 * h}" r="1.7" fill="#fff"/><circle cx="${x + 2.2}" cy="${y + 2.4 * h}" r=".7" fill="#fff" opacity=".85"/>
      <path d="M${ix - 1} ${iy + .3} Q${x - 1.2} ${top - 1.6} ${ox + 1.2} ${oy - .3} Q${x - 1} ${top + 1.6} ${ix} ${iy + 1}Z" fill="${ink}"/>
      ${fem ? `<path d="M${ox + .6} ${oy - .5} q2.2 -.8 3.4 -2.6 q-.6 2 -2.6 3.6Z" fill="${ink}"/>` : ''}
      ${fem ? `<path d="M${x - 3} ${top - 1.4} Q${x + 1.5} ${top - 2.4} ${x + 6} ${oy - 3.4}" fill="none" stroke="${ink}" stroke-width=".6" opacity=".22" stroke-linecap="round"/>` : ''}
      <path d="M${x - 2.8} ${bot - .6} Q${x + 1.6} ${bot + .4} ${x + 5.6} ${y + 2.6 * h}" fill="none" stroke="${ink}" stroke-width=".7" opacity=".22" stroke-linecap="round"/>
      <path d="M${x - 7} ${y - 11.4 + (fem ? 0 : .8)} Q${x - .5} ${y - 14 + (lk.brow || 0)} ${x + 7.6} ${y - 11 + e.tilt * .45}" fill="none" stroke="${lk.browColor || lk.hair[2]}" stroke-width="${fem ? 1.5 : 2.3}" stroke-linecap="round" opacity=".88"/>
    </g>`;
  }

  /* ---------- 发型：back 在头后（长发会垂到身体后面），front 盖在额头上，extra 是辫子、马尾等 ---------- */
  const HAIR = {
    curlyBob: {
      back: 'M57 94 C53 56 77 36 100 36 C124 36 148 56 143 94 C146 108 148 122 141 132 C137 139 128 138 127 131 C123 136 115 134 115 128 L85 128 C85 134 77 136 73 131 C72 138 63 139 59 132 C52 122 54 108 57 94Z',
      front: 'M61 98 C57 60 79 43 101 43 C123 43 142 59 139 96 C137 86 131 77 122 72 C119 80 110 84 99 84 C101 78 100 72 97 68 C88 74 79 84 74 100 C68 98 64 98 61 98Z',
      extra: 'M60 98 C54 110 57 123 66 126 C64 117 66 110 71 104Z M140 98 C146 110 143 123 134 126 C136 117 134 110 129 104Z',
    },
    neat: {
      back: 'M60 96 C56 56 78 38 100 38 C122 38 144 56 140 96 L137 104 L63 104Z',
      front: 'M62 96 C58 58 80 42 101 42 C123 42 142 58 138 94 C136 98 134 100 132 101 C132 92 131 86 128 80 L124 85 L120 74 L113 83 L106 72 L99 82 L92 72 L86 81 L80 75 C74 81 70 89 69 101 C66 100 63 98 62 96Z',
    },
    sidePony: {
      back: 'M59 98 C55 56 78 38 100 38 C123 38 145 56 141 98 L139 110 L61 110Z',
      front: 'M61 100 C57 60 80 43 101 43 C123 43 142 59 139 98 C137 104 135 108 132 110 C133 96 131 86 126 79 L123 87 L116 76 C109 84 98 87 87 85 L83 92 L80 84 C75 88 72 96 70 110 C66 108 62 104 61 100Z',
      extra: 'M128 62 C154 56 166 86 158 116 C154 134 158 148 150 162 C143 150 140 134 142 118 C144 100 140 86 130 78Z',
      tie: [132, 66],
    },
    longStraight: {
      back: 'M58 98 C54 54 78 36 100 36 C123 36 147 54 142 98 L146 206 C132 214 114 209 111 200 L89 200 C86 209 68 214 54 206Z',
      front: 'M61 104 C56 58 80 41 99 41 C122 41 144 58 140 102 C138 108 135 112 132 113 C133 92 125 74 108 64 C98 74 84 86 72 104 L70 113 C66 112 62 108 61 104Z',
      extra: 'M64 94 C60 124 62 164 56 202 C64 207 73 202 75 195 C72 164 71 124 72 100Z M136 94 C140 124 138 164 144 202 C136 207 127 202 125 195 C128 164 129 124 128 100Z',
    },
    sideBraid: {
      back: 'M59 98 C55 56 78 38 100 38 C123 38 145 56 141 98 L139 126 L61 126Z',
      front: 'M61 100 C57 60 80 42 100 42 C121 42 143 60 139 98 C137 104 135 108 132 110 C132 92 125 78 113 70 C110 78 104 82 96 83 C97 78 96 74 93 71 C84 77 76 88 71 104 L70 112 C66 110 62 106 61 100Z',
      braid: { from: [67, 114], step: [-1.2, 11], n: 8, r: [7.8, 6] },
    },
    highPony: {
      back: 'M60 98 C56 56 78 38 100 38 C122 38 144 56 140 98 L138 110 L62 110Z',
      extra: 'M112 42 C142 22 168 48 160 88 C156 116 164 136 154 168 C142 148 137 122 140 100 C142 78 134 62 118 56Z',
      front: 'M61 104 C56 62 79 43 101 43 C124 43 143 60 139 100 C137 106 135 110 132 112 C133 92 128 80 120 73 C116 82 105 88 92 88 C96 84 97 78 96 73 C84 78 74 88 70 104 L69 114 C65 112 62 108 61 104Z',
      tie: [117, 47],
    },
    sweptFringe: {
      back: 'M60 96 C56 56 79 38 101 38 C123 38 144 56 140 96 L137 104 L63 104Z',
      front: 'M62 96 C58 56 82 41 104 41 C126 41 143 57 138 94 C137 98 135 100 132 101 C132 92 130 86 127 81 C122 92 116 99 107 104 C111 95 111 86 107 78 C97 86 84 88 75 84 C72 89 70 95 69 101 C66 100 63 98 62 96Z',
    },
    fluffy: {
      back: 'M58 96 C52 68 62 44 82 40 C88 32 106 32 112 38 C130 36 148 54 144 82 C146 90 142 100 138 104 L62 104Z',
      front: 'M60 96 C54 70 64 46 84 42 C90 34 104 34 110 40 C126 38 144 54 142 80 C144 88 141 96 136 101 C134 92 132 86 128 82 C126 88 119 90 114 85 C110 91 102 92 97 86 C92 91 84 90 82 84 C78 88 73 88 71 86 C69 91 69 96 68 101 C64 100 61 99 60 96Z',
    },
    slick: {
      back: 'M61 94 C57 56 79 38 100 38 C121 38 143 56 139 94 L136 102 L64 102Z',
      front: 'M63 94 C62 56 82 42 100 42 C120 42 139 56 137 94 C136 98 134 100 132 100 C132 88 129 78 122 70 C114 64 104 62 96 63 C101 66 103 69 103 72 C93 67 82 70 75 78 C71 84 69 92 68 100 C66 100 64 98 63 94Z',
      strands: 'M80 52 C90 47 106 46 118 51 M76 60 C88 53 108 52 124 59',
    },
    longWavy: {
      back: 'M57 96 C53 54 77 36 100 36 C124 36 148 54 143 96 C149 122 141 140 149 160 C155 176 147 198 136 206 C126 202 118 208 110 200 L90 200 C82 208 74 202 64 206 C53 198 45 176 51 160 C59 140 51 122 57 96Z',
      front: 'M61 104 C56 60 79 41 100 41 C121 41 144 60 139 104 L136 116 C134 92 124 76 103 68 L100 74 L97 68 C76 76 66 92 64 116Z',
      extra: 'M63 98 C55 120 66 138 60 158 C56 172 62 184 69 190 C73 178 69 168 73 154 C77 138 71 120 72 104Z M137 98 C145 120 134 138 140 158 C144 172 138 184 131 190 C127 178 131 168 127 154 C123 138 129 120 128 104Z',
    },
    pixie: {
      back: 'M60 96 C56 58 78 39 100 39 C122 39 144 58 140 96 C142 106 140 114 135 118 L65 118 C60 114 58 106 60 96Z',
      front: 'M61 98 C57 60 80 43 101 43 C123 43 142 60 139 96 C137 102 135 106 132 108 C132 96 130 88 125 82 L124 90 L117 79 C111 86 102 88 93 86 L89 93 L86 84 C78 86 72 92 70 106 C66 104 62 102 61 98Z',
    },
    hime: {
      back: 'M58 98 C54 54 78 36 100 36 C123 36 147 54 142 98 L145 212 L55 212Z',
      front: 'M62 92 C60 58 80 43 100 43 C120 43 140 58 138 92 L138 89 L62 89Z',
      extra: 'M62 86 L62 134 L74 134 L73 92Z M138 86 L138 134 L126 134 L127 92Z',
    },
  };

  /* ---------- 衣着 ---------- */
  const torso = m => m
    ? `M88 146 C70 152 46 156 34 172 C24 186 20 214 18 240 L182 240 C180 214 176 186 166 172 C154 156 130 152 112 146Z`
    : `M89 146 C74 151 54 156 43 172 C34 186 31 214 30 240 L170 240 C169 214 166 186 157 172 C146 156 126 151 111 146Z`;
  function outfit(lk, id, m) {
    const o = lk.wear, c1 = o.c1, c2 = o.c2 || '#fff', c3 = o.c3 || lk.accent;
    const base = `<path d="${torso(m)}" fill="url(#cl${id})"/>`;
    const L = (d, f, extra = '') => `<path d="${d}" fill="${f}" ${extra}/>`;
    switch (o.kind) {
      case 'cardigan': return base + L('M88 146 L100 186 L112 146 L106 144 L100 160 L94 144Z', c2)
        + L('M88 146 L100 186 L96 240 L84 240Z', '#000', 'opacity=".06"') + `<g fill="${c3}"><circle cx="100" cy="196" r="1.8"/><circle cx="100" cy="212" r="1.8"/><circle cx="100" cy="228" r="1.8"/></g>`;
      case 'jacket': return base + L('M90 147 L100 170 L110 147 C106 152 94 152 90 147Z', c2)
        + L('M88 146 L80 162 L92 178 L100 172Z M112 146 L120 162 L108 178 L100 172Z', c3, 'opacity=".9"');
      case 'varsity': return base + L('M88 145 C92 152 108 152 112 145 L114 149 C108 157 92 157 86 149Z', c2)
        + L('M100 156 L100 240', 'none', `stroke="${c2}" stroke-width="2.2"`) + L('M30 228 L170 228 L170 240 L30 240Z', c2, 'opacity=".9"');
      case 'vneck': return base + L('M90 147 L100 172 L110 147 C106 150 94 150 90 147Z', lk.skin) + `<path d="M91 149 Q100 166 109 149" fill="none" stroke="${c3}" stroke-width="1.1"/><circle cx="100" cy="164" r="1.8" fill="${c3}"/>`;
      case 'pinafore': return base + L('M88 146 L100 160 L112 146 L118 150 L106 166 L94 166 L82 150Z', c2)
        + L('M78 168 C84 170 90 168 94 166 L94 240 L74 240Z M122 168 C116 170 110 168 106 166 L106 240 L126 240Z', c3)
        + L('M96 156 L100 162 L104 156 L106 166 L100 164 L94 166Z', lk.accent);
      case 'leather': return base + L('M90 147 L100 166 L110 147 C106 151 94 151 90 147Z', c2)
        + L('M88 146 L78 166 L94 182 L100 166Z M112 146 L122 166 L106 182 L100 166Z', c3)
        + L('M70 156 L132 240', 'none', `stroke="#2a2428" stroke-width="3.2" opacity=".8"`);
      case 'highcollar': return base + L('M86 140 L114 140 L115 152 C106 156 94 156 85 152Z', c2) + `<path d="M100 152 L100 240" stroke="#000" stroke-opacity=".18" stroke-width="1.2"/>`;
      case 'windbreaker': return base + L('M76 150 C80 140 120 140 124 150 C116 156 84 156 76 150Z', c3, 'opacity=".9"')
        + L('M93 148 L100 160 L107 148Z', c2) + `<path d="M100 158 L100 240" stroke="#fff" stroke-opacity=".7" stroke-width="1.6"/><path d="M95 156 L94 170 M105 156 L106 170" stroke="#fff" stroke-width="1.1" opacity=".8"/>`;
      case 'vest': return base + L('M88 146 L96 168 L100 160 L104 168 L112 146 L106 144 L100 152 L94 144Z', c2)
        + L('M80 156 L98 190 L98 240 L64 240 C66 210 70 180 80 156Z M120 156 L102 190 L102 240 L136 240 C134 210 130 180 120 156Z', c3)
        + `<g fill="${c2}" opacity=".9"><circle cx="96" cy="204" r="1.4"/><circle cx="96" cy="218" r="1.4"/></g>`;
      case 'square': return base + L('M84 150 L116 150 L114 166 C106 168 94 168 86 166Z', lk.skin) + `<path d="M84 150 L86 166 C94 168 106 168 114 166 L116 150" fill="none" stroke="${c3}" stroke-width="1.6"/>`;
      case 'openjacket': return base + L('M88 147 L100 168 L112 147 L112 240 L88 240Z', c2)
        + L('M88 146 L82 160 L96 176 L100 168Z M112 146 L118 160 L104 176 L100 168Z', c3, 'opacity=".55"');
      default: return base;
    }
  }

  /* ---------- 配饰 ---------- */
  function acc(lk, id) {
    const a = lk.acc || [], out = [];
    if (a.includes('glasses')) out.push(`<g fill="none" stroke="#3b3a3f" stroke-width="1.1" opacity=".85"><rect x="78.5" y="93" width="15" height="11" rx="4.5"/><rect x="106.5" y="93" width="15" height="11" rx="4.5"/><path d="M93.5 97.5 Q100 95.5 106.5 97.5"/></g>`);
    if (a.includes('earring')) out.push(`<circle cx="69.5" cy="110" r="1.7" fill="#e3c27a"/><circle cx="130.5" cy="110" r="1.7" fill="#e3c27a"/>`);
    if (a.includes('drops')) out.push(`<path d="M69.5 108 l0 6" stroke="#e3c27a" stroke-width="1"/><circle cx="69.5" cy="116" r="2" fill="#b98ad0"/><path d="M130.5 108 l0 6" stroke="#e3c27a" stroke-width="1"/><circle cx="130.5" cy="116" r="2" fill="#b98ad0"/>`);
    if (a.includes('clip')) out.push(`<rect x="118" y="60" width="11" height="3.2" rx="1.6" transform="rotate(-28 123 61.6)" fill="${lk.accent}"/>`);
    if (a.includes('star')) out.push(`<path d="M124 62 l1.8 3.6 4 .5 -2.9 2.8 .7 4 -3.6 -1.9 -3.6 1.9 .7 -4 -2.9 -2.8 4 -.5Z" fill="#f4cf6a"/>`);
    if (a.includes('starpin')) out.push(`<path d="M126 176 l1.4 2.8 3.1 .4 -2.2 2.2 .5 3.1 -2.8 -1.5 -2.8 1.5 .5 -3.1 -2.2 -2.2 3.1 -.4Z" fill="#f4cf6a"/>`);
    if (a.includes('flower')) out.push(`<g transform="translate(128 66)"><circle r="4.2" cx="0" cy="-4" fill="#f6d6dc"/><circle r="4.2" cx="4" cy="0" fill="#f3c6cf"/><circle r="4.2" cx="0" cy="4" fill="#f6d6dc"/><circle r="4.2" cx="-4" cy="0" fill="#f3c6cf"/><circle r="2.4" fill="#f2c46b"/></g>`);
    if (a.includes('pin')) out.push(`<path d="M120 58 L134 64" stroke="#d9c49a" stroke-width="2.2" stroke-linecap="round"/><circle cx="134.5" cy="64.4" r="2.4" fill="${lk.accent}"/>`);
    if (a.includes('headphones')) out.push(`<path d="M74 150 C78 170 122 170 126 150" fill="none" stroke="#26262c" stroke-width="5" stroke-linecap="round"/><rect x="66" y="142" width="13" height="17" rx="5" fill="#2c2c33"/><rect x="121" y="142" width="13" height="17" rx="5" fill="#2c2c33"/><rect x="69" y="146" width="4" height="9" rx="2" fill="${lk.accent}"/>`);
    if (a.includes('ribbon')) out.push(`<path d="M94 152 L100 156 L106 152 L106 160 L100 157 L94 160Z" fill="${lk.accent}"/>`);
    if (a.includes('freckles')) out.push(`<g fill="#c98a6a" opacity=".45"><circle cx="83" cy="110" r=".8"/><circle cx="86" cy="112" r=".7"/><circle cx="81" cy="113" r=".7"/><circle cx="117" cy="110" r=".8"/><circle cx="114" cy="112" r=".7"/><circle cx="119" cy="113" r=".7"/></g>`);
    return out.join('');
  }

  function braid(b, color, dark, id) {
    let s = '';
    for (let i = 0; i < b.n; i++) {
      const x = b.from[0] + b.step[0] * i, y = b.from[1] + b.step[1] * i, r = b.r[0] - (b.r[0] - b.r[1]) * i / b.n;
      s += `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * .82}" fill="url(#hr${id})" transform="rotate(${i % 2 ? 18 : -18} ${x} ${y})"/><path d="M${x - r * .6} ${y} Q${x} ${y + r * .5} ${x + r * .6} ${y}" stroke="${dark}" stroke-opacity=".35" fill="none" stroke-width="1"/>`;
    }
    const e = [b.from[0] + b.step[0] * b.n, b.from[1] + b.step[1] * b.n - 3];
    return s + `<path d="M${e[0] - 2} ${e[1]} q-3 6 -1 12 q2 -4 3 -10Z M${e[0] + 1} ${e[1]} q3 6 2 12 q-3 -4 -4 -10Z" fill="url(#hr${id})"/>
      <path d="M${e[0]} ${e[1]} l-6.5 -4 l0 8Z M${e[0]} ${e[1]} l6.5 -4 l0 8Z" fill="${color}"/><circle cx="${e[0]}" cy="${e[1]}" r="1.8" fill="${color}"/>`;
  }

  /* ---------- 组合 ---------- */
  function draw(c, id) {
    const lk = c.look, m = c.gender === '他', h = HAIR[lk.style], [hl, hb, hd] = lk.hair;
    const w = m ? 31.5 : 29.5, chin = m ? 141 : 138, jaw = m ? .86 : .78;
    const fd = faceD(w, chin, jaw);
    const smile = lk.smile ?? 1;
    const defs = `<defs>
      <linearGradient id="hr${id}" x1="0" y1="0" x2=".25" y2="1"><stop offset="0" stop-color="${hl}"/><stop offset=".45" stop-color="${hb}"/><stop offset="1" stop-color="${hd}"/></linearGradient>
      <linearGradient id="cl${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${lk.wear.c1}"/><stop offset="1" stop-color="${lk.wear.c1d || lk.wear.c1}"/></linearGradient>
      <radialGradient id="sk${id}" cx=".5" cy=".42" r=".62"><stop offset=".6" stop-color="${lk.skin}"/><stop offset="1" stop-color="${lk.skinShade}"/></radialGradient>
      <radialGradient id="ir${id}" cx=".5" cy=".72" r=".75"><stop offset="0" stop-color="${lk.iris[0]}"/><stop offset=".55" stop-color="${lk.iris[0]}"/><stop offset=".85" stop-color="${lk.iris[1]}"/><stop offset="1" stop-color="#241c26"/></radialGradient>
      <clipPath id="fc${id}"><path d="${fd}"/></clipPath>
    </defs>`;
    const backExtra = h.extra && ['highPony', 'sidePony', 'longStraight', 'longWavy'].includes(lk.style) ? '' : '';
    return `${defs}
      <path d="${h.back}" fill="url(#hr${id})"/>
      ${lk.style === 'highPony' || lk.style === 'sidePony' ? `<path d="${h.extra}" fill="url(#hr${id})"/>` : ''}
      ${outfit(lk, id, m)}
      <path d="M${m ? 89.5 : 91.5} 122 L${m ? 89.5 : 91.5} 150 C95 156 105 156 ${m ? 110.5 : 108.5} 150 L${m ? 110.5 : 108.5} 122Z" fill="${lk.skinShade}"/>
      <path d="M89 132 C95 142 105 142 111 132 L111 126 L89 126Z" fill="#7a3a2a" opacity=".1"/>
      <ellipse cx="${X - w + .2}" cy="101" rx="3.6" ry="6.8" fill="${lk.skinShade}"/><ellipse cx="${X + w - .2}" cy="101" rx="3.6" ry="6.8" fill="${lk.skinShade}"/>
      <path d="${fd}" fill="url(#sk${id})"/>
      <g clip-path="url(#fc${id})"><path d="${h.front}" fill="#7a4a3a" opacity=".12" transform="translate(0 3.5)"/></g>
      <ellipse cx="${X - 18.5}" cy="113" rx="6" ry="3.2" fill="${lk.blush || '#f2a39a'}" opacity="${m ? .14 : .3}"/><ellipse cx="${X + 18.5}" cy="113" rx="6" ry="3.2" fill="${lk.blush || '#f2a39a'}" opacity="${m ? .14 : .3}"/>
      ${eye(lk, id + 'r', id, !m)}<g transform="matrix(-1 0 0 1 200 0)">${eye(lk, id + 'l', id, !m)}</g>
      <path d="M100.2 106 Q98.6 112 100.8 113.2" fill="none" stroke="${lk.skinShade}" stroke-width="1.3" stroke-linecap="round"/>
      <path d="M${95 - smile} 121.2 Q100 ${123.6 + smile * 1.1} ${105 + smile} 121.2" fill="none" stroke="${m ? '#a86558' : '#c26a66'}" stroke-width="1.5" stroke-linecap="round"/>
      ${h.extra && !['highPony', 'sidePony'].includes(lk.style) ? `<path d="${h.extra}" fill="url(#hr${id})"/>` : ''}
      ${h.braid ? braid(h.braid, lk.accent, hd, id) : ''}
      <path d="${h.front}" fill="url(#hr${id})"/>
      ${h.strands ? `<path d="${h.strands}" fill="none" stroke="${hd}" stroke-opacity=".35" stroke-width="1"/>` : ''}
      <path d="M80 53 C90 47 106 46 118 50" fill="none" stroke="#fff" stroke-opacity=".2" stroke-width="2.6" stroke-linecap="round"/>
      ${h.tie ? `<circle cx="${h.tie[0]}" cy="${h.tie[1]}" r="3.6" fill="${lk.accent}"/>` : ''}
      ${acc(lk, id)}${backExtra}`;
  }

  /** 圆形头像 */
  function svg(c, size = 40, opts = {}) {
    if (has(c, 'avatar')) return `<span class="avatar-art" style="width:${size}px;height:${size}px;--tint:${c.tint};--acc:${c.accent}"><img src="${src(c, 'avatar')}" alt="${c.name}" width="${size}" height="${size}" loading="lazy" decoding="async"></span>`;
    const id = `a${++seq}`;
    const ring = opts.ring ? `<circle cx="100" cy="94" r="51" fill="none" stroke="${c.accent}" stroke-width="3"/>` : '';
    const bg = opts.bare ? '' : `<radialGradient id="bg${id}" cx=".3" cy=".2" r="1"><stop offset="0" stop-color="#fff"/><stop offset=".55" stop-color="${c.tint}"/><stop offset="1" stop-color="${c.accent}" stop-opacity=".55"/></radialGradient><circle cx="100" cy="94" r="52" fill="url(#bg${id})"/>`;
    return `<svg class="avatar-svg" width="${size}" height="${size}" viewBox="48 42 104 104" role="img" aria-label="${c.name}">
      <defs><clipPath id="cc${id}"><circle cx="100" cy="94" r="52"/></clipPath></defs>${bg}
      <g clip-path="url(#cc${id})">${draw(c, id)}</g>${ring}</svg>`;
  }

  /** 半身立绘（透明背景，场景由外层容器提供） */
  function portrait(c, opts = {}) {
    const f = opts.mood && has(c, `expr-${opts.mood}`) ? `expr-${opts.mood}` : opts.mood && has(c, 'expr-default') ? 'expr-default' : has(c, 'full') ? 'full' : null;
    if (f) return `<img class="portrait-img ${opts.cls || ''} ${f === 'full' ? 'is-full' : 'is-bust'}" src="${src(c, f)}" alt="${c.name}的形象" decoding="async">`;
    const id = `p${++seq}`;
    return `<svg class="portrait-svg ${opts.cls || ''}" viewBox="10 26 180 214" preserveAspectRatio="xMidYMax meet" role="img" aria-label="${c.name}的形象">${draw(c, id)}</svg>`;
  }

  const scene = c => (has(c, 'scene') ? src(c, 'scene') : null);
  return { svg, portrait, scene };
})();
