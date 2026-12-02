'use strict';

const api = window.hangar;
const view = document.getElementById('view');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const state = {
  games: [],
  view: 'home', // home | favorites | game
  gameId: null,
  listView: 'home', // where "back" goes from a game page
  listScroll: 0,
  query: '',
  focusId: null, // the game the library's showroom is showing
  fromRow: null, // the shelf row a game page was opened from
  rowScroll: {}, // shelf row key -> sideways scroll
  details: new Map(), // game id -> Steam store data
  genres: new Map(), // Steam game id -> genres ([] when unknown)
};

/* ---------- small helpers ---------- */

function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false || c === '') continue;
    el.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return el;
}

function icon(name) {
  const s = document.createElement('span');
  s.className = 'ic';
  s.innerHTML = ICONS[name]; // our own static SVG markup
  return s;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hue = (s) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
const firstSrc = (g, kind) => (g.art[kind] || []).find(Boolean) || null;
const byId = (id) => state.games.find((g) => g.id === id);
const byRecent = (a, b) => b.lastPlayed - a.lastPlayed || a.name.localeCompare(b.name);

// An image that tries each source in turn and falls back to the game's name.
function art(sources, name) {
  const list = (sources || []).filter(Boolean);
  const box = h('div', { class: 'art', style: `--fallback:hsl(${hue(name)} 35% 22%)` });
  const img = h('img', { alt: '', draggable: 'false', decoding: 'async' });
  let i = 0;
  const next = () => (i < list.length ? (img.src = list[i++]) : box.classList.add('failed'));
  img.addEventListener('error', next);
  box.append(h('div', { class: 'fallback' }, name), img);
  next();
  return box;
}

// Hand-drawn Minecraft-style block landscape, so Minecraft needs no downloaded artwork.
function mcScene(kind) {
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const cols = 28;
  let y = 0.58;
  const pts = ['0% 100%'];
  for (let i = 0; i < cols; i++) {
    y = Math.min(0.72, Math.max(0.46, y + (rnd() - 0.5) * 0.12));
    const yy = Math.round(y * 25) / 25;
    pts.push(`${(i / cols) * 100}% ${yy * 100}%`, `${((i + 1) / cols) * 100}% ${yy * 100}%`);
  }
  pts.push('100% 100%');
  const shift = (d) => pts.map((p) => p.replace(/ ([\d.]+)%$/, (_, v) => ` ${Math.min(100, Number(v) + d)}%`)).join(',');
  return h(
    'div',
    { class: `mc ${kind}` },
    h('div', { class: 'sun' }),
    h('div', { class: 'cloud', style: 'left:-10%;top:16%;width:18%' }),
    h('div', { class: 'cloud', style: 'left:30%;top:9%;width:12%;animation-duration:90s' }),
    h('div', { class: 'grass', style: `clip-path:polygon(${pts.join(',')})` }),
    h('div', { class: 'dirt', style: `clip-path:polygon(${shift(4)})` }),
    h('div', { class: 'stone', style: `clip-path:polygon(${shift(20)})` }),
    h('div', { class: 'mc-title' }, 'MINECRAFT')
  );
}

function iconArt(g) {
  const box = art(g.art.icon, g.name);
  box.classList.add('icon-art');
  return box;
}

const coverArt = (g) =>
  g.source === 'minecraft' ? mcScene('cover') : g.source === 'custom' ? iconArt(g) : art([...(g.art.cover || []), ...(g.art.header || [])], g.name);
const heroArt = (g) => (g.source === 'minecraft' ? mcScene('hero') : g.source === 'custom' ? iconArt(g) : art(g.art.hero, g.name));
const wideArt = (g) =>
  g.source === 'minecraft' ? mcScene('wide') : g.source === 'custom' ? iconArt(g) : art([...(g.art.header || []), ...(g.art.hero || [])], g.name);
const smallArt = (g) => (g.source === 'minecraft' ? mcScene('icon') : art(g.art.icon, g.name));

// The game's logo image, swapped for the plain title if no logo loads.
function logoOrTitle(g, cls, title) {
  const sources = (g.art.logo || []).filter(Boolean);
  if (!sources.length) return title;
  const img = h('img', { class: cls, alt: g.name, draggable: 'false' });
  let i = 0;
  const next = () => (i < sources.length ? (img.src = sources[i++]) : img.replaceWith(title));
  img.addEventListener('error', next);
  next();
  return img;
}

const hoursOf = (m) => (m / 60 >= 100 ? Math.round(m / 60) : Math.round((m / 60) * 10) / 10);
const fmtHours = (m) => (m < 60 ? `${m} minute${m === 1 ? '' : 's'}` : `${hoursOf(m).toLocaleString('en-GB')} hours`);

function ago(ts) {
  const s = (Date.now() - ts) / 1000;
  if (s < 3600) return 'just now';
  const today = new Date().setHours(0, 0, 0, 0);
  if (ts >= today) return 'today';
  if (ts >= today - 86400000) return 'yesterday';
  for (const [u, n] of [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400]]) {
    const v = Math.floor(s / n);
    if (v >= 1) return `${v} ${u}${v > 1 ? 's' : ''} ago`;
  }
  return 'recently';
}

const fmtSize = (b) => (b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(1)} GB` : `${Math.max(1, Math.round(b / 1024 ** 2))} MB`);

// Numbers roll up to their value when they appear.
function countUp(el, to, format = (n) => Math.round(n).toLocaleString('en-GB')) {
  if (reduceMotion) return (el.textContent = format(to));
  const start = performance.now();
  const dur = 1100;
  const tick = (now) => {
    const t = Math.min(1, (now - start) / dur);
    el.textContent = format(to * (1 - Math.pow(1 - t, 3)));
    if (t < 1 && el.isConnected) requestAnimationFrame(tick);
    else el.textContent = format(to);
  };
  el.textContent = format(0);
  requestAnimationFrame(tick);
}

function toast(msg, kind = '', iconName = kind === 'error' ? 'close' : 'play') {
  const t = h('div', { class: `toast ${kind}` }, icon(iconName), h('span', {}, msg));
  document.getElementById('toasts').append(t);
  setTimeout(() => {
    t.classList.add('out');
    setTimeout(() => t.remove(), 320);
  }, kind === 'error' ? 6000 : 3200);
}

function askText(title, value) {
  return new Promise((resolve) => {
    const input = h('input', { value, maxlength: '80' });
    const done = (v) => {
      wrap.remove();
      resolve(v);
    };
    const wrap = h(
      'div',
      { class: 'dialog-wrap', onmousedown: (e) => e.target === wrap && done(null) },
      h(
        'form',
        { class: 'dialog', onsubmit: (e) => (e.preventDefault(), done(input.value.trim() || null)) },
        h('h3', {}, title),
        input,
        h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn small', onclick: () => done(null) }, 'Cancel'), h('button', { class: 'btn small primary' }, 'Save'))
      )
    );
    wrap.addEventListener('keydown', (e) => e.key === 'Escape' && done(null));
    document.body.append(wrap);
    input.select();
  });
}

/* ---------- ambient backdrop ---------- */

const backdrop = (() => {
  const layers = [...document.querySelectorAll('.bd-layer')];
  let cur = 0;
  let lastKey = null;
  return (g) => {
    if (!g) return;
    document.documentElement.style.setProperty('--accent', g.accent);
    const src = g.source === 'minecraft' ? null : firstSrc(g, 'hero') || firstSrc(g, 'cover') || firstSrc(g, 'icon');
    const key = src || g.id;
    if (key === lastKey) return;
    lastKey = key;
    cur ^= 1;
    layers[cur].style.backgroundImage = src ? `url("${src.replace(/"/g, '%22')}")` : 'linear-gradient(#4f8fe8, #5fa33a 70%)';
    layers[cur].classList.add('on');
    layers[cur ^ 1].classList.remove('on');
  };
})();

/* ---------- tooltip ---------- */

const tip = document.getElementById('tip');
function showTip(el, text, accent) {
  const r = el.getBoundingClientRect();
  tip.textContent = text;
  tip.style.setProperty('--tip-accent', accent || 'var(--accent)');
  tip.style.top = `${r.top + r.height / 2}px`;
  tip.style.left = `${r.right + 16}px`;
  tip.classList.add('on');
}
const hideTip = () => tip.classList.remove('on');

/* ---------- actions ---------- */

async function refresh({ announce = false } = {}) {
  const res = await api.scan();
  if (!res.ok) return toast(`Couldn't read your games: ${res.error}`, 'error');
  state.games = res.value;
  if (announce) toast(`Found ${state.games.length} games`, '', 'refresh');
  render({ keepScroll: true });
}

let launching = false;
async function launch(g) {
  if (launching) return;
  launching = true;
  const via = { steam: ' through Steam', epic: ' through Epic Games', minecraft: ` with ${g.launcher}` }[g.source] || '';
  const seq = reduceMotion ? null : launchSequence(g, `Starting${via}`);
  const res = await api.launch(g.id);
  if (!res.ok) {
    seq?.finish();
    toast(`Couldn't start ${g.name}: ${res.error}`, 'error');
  } else if (!seq) toast(`Starting ${g.name}${via}`);
  await seq?.done;
  launching = false;
  if (res.ok && (g.source === 'minecraft' || g.source === 'custom')) refresh();
}

async function act(g, action, arg) {
  const res = await api.action(g.id, action, arg);
  if (!res.ok) toast(res.error, 'error');
  return res.ok;
}

async function addGame() {
  const res = await api.addGame();
  if (!res.ok) return toast(res.error, 'error');
  if (!res.value) return;
  await refresh();
  go('game', res.value);
  toast('Game added. Use Options to rename it.', '', 'plus');
}

function go(v, id, { enter = true } = {}) {
  closeMenu();
  hideTip();
  if (v === 'game') {
    if (state.view !== 'game') {
      state.listView = state.view;
      state.listScroll = view.scrollTop;
      saveRowScroll();
    }
    state.gameId = id;
  }
  state.view = v;
  render({ enter });
  view.scrollTop = 0;
}

// The clicked cover grows into the game page.
function openGame(id, fromEl) {
  if (!document.startViewTransition || reduceMotion || !fromEl) return go('game', id);
  fromEl.style.viewTransitionName = 'hero-art';
  const t = document.startViewTransition(() => {
    fromEl.style.viewTransitionName = '';
    go('game', id);
    view.querySelector('.game').classList.add('morph'); // the morph replaces the hero's own zoom-in
    view.querySelector('.hero-bg').style.viewTransitionName = 'hero-art';
  });
  t.finished.finally(() => {
    const bg = view.querySelector('.hero-bg');
    if (bg) bg.style.viewTransitionName = '';
  });
}

// ...and shrinks back into its cover.
function backToList() {
  const id = state.gameId;
  const run = () => {
    go(state.listView, null, { enter: false });
    view.scrollTop = state.listScroll;
    updateCollapse();
    // Back into the card it was opened from, or into the showroom.
    const target = state.fromRow
      ? view.querySelector(`.card[data-id="${CSS.escape(id)}"][data-row="${CSS.escape(state.fromRow)}"] .card-art`)
      : room?.current()?.id === id
        ? room.scene()
        : null;
    if (target) target.style.viewTransitionName = 'hero-art';
    return target;
  };
  const bg = view.querySelector('.hero-bg');
  if (!document.startViewTransition || reduceMotion || !bg) return run();
  bg.style.viewTransitionName = 'hero-art';
  let target;
  const t = document.startViewTransition(() => {
    target = run();
  });
  t.finished.finally(() => target && (target.style.viewTransitionName = ''));
}

/* ---------- launch sequence ---------- */

// Warp-speed streaks in the game's colour.
function warp(canvas, color) {
  const ctx = canvas.getContext('2d');
  let w, hgt;
  const resize = () => {
    const dpr = devicePixelRatio || 1;
    w = canvas.clientWidth;
    hgt = canvas.clientHeight;
    canvas.width = w * dpr;
    canvas.height = hgt * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  const spawn = (anyDepth) => ({ x: (Math.random() - 0.5) * 2, y: (Math.random() - 0.5) * 2, z: anyDepth ? Math.random() + 0.05 : 1, white: Math.random() < 0.45 });
  const stars = Array.from({ length: 480 }, () => spawn(true));
  const t0 = performance.now();
  let raf;
  const frame = (now) => {
    const t = (now - t0) / 1000;
    const speed = Math.min(0.06, 0.003 + t * t * 0.022);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(0, 0, w, hgt);
    ctx.globalCompositeOperation = 'lighter';
    const cx = w / 2;
    const cy = hgt / 2;
    const f = Math.max(w, hgt) * 0.45;
    for (const s of stars) {
      const pz = s.z;
      s.z -= speed;
      if (s.z <= 0.03) {
        Object.assign(s, spawn(false));
        continue;
      }
      const x = cx + (s.x / s.z) * f;
      const y = cy + (s.y / s.z) * f;
      const px = cx + (s.x / pz) * f;
      const py = cy + (s.y / pz) * f;
      ctx.globalAlpha = Math.min(1, (1 - s.z) * 1.3);
      ctx.lineWidth = Math.max(0.6, (1 - s.z) * 2.6);
      ctx.strokeStyle = s.white ? '#ffffff' : color;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  addEventListener('resize', resize);
  return () => {
    cancelAnimationFrame(raf);
    removeEventListener('resize', resize);
  };
}

function launchSequence(g, status) {
  const el = document.getElementById('launch');
  el.style.setProperty('--accent', g.accent);
  const canvas = h('canvas', { class: 'ln-warp' });
  el.replaceChildren(
    h('div', { class: 'ln-bg' }, heroArt(g)),
    canvas,
    h('div', { class: 'ln-flash' }),
    h(
      'div',
      { class: 'ln-center' },
      logoOrTitle(g, 'ln-logo', h('div', { class: 'ln-title' }, g.name)),
      h('div', { class: 'ln-status' }, status),
      h('div', { class: 'ln-bar' }, h('i'))
    ),
    h('div', { class: 'ln-skip' }, 'Click to close')
  );
  el.className = 'launch';
  el.hidden = false;
  void el.offsetWidth;
  el.classList.add('in');
  const stopWarp = warp(canvas, g.accent);
  let resolve;
  const done = new Promise((r) => (resolve = r));
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    el.classList.add('out');
    setTimeout(() => {
      stopWarp();
      el.hidden = true;
      el.replaceChildren();
      resolve();
    }, 550);
  };
  const timer = setTimeout(finish, 2800);
  el.onclick = finish;
  return { done, finish };
}

/* ---------- rail ---------- */

function renderRail() {
  document.querySelectorAll('.rail-btn').forEach((b) => b.classList.toggle('active', b.dataset.nav === state.view));
  const list = [...state.games].sort((a, b) => b.favorite - a.favorite || byRecent(a, b));
  document.getElementById('rail-games').replaceChildren(
    ...list.map((g) => {
      const btn = h(
        'button',
        {
          class: `rail-game ${state.view === 'game' && state.gameId === g.id ? 'active' : ''}`,
          style: `--accent:${g.accent}`,
          'aria-label': g.name,
          onclick: () => go('game', g.id),
          onmouseenter: () => showTip(btn, g.name, g.accent),
          onmouseleave: hideTip,
        },
        h('span', { class: 'rg-art' }, smallArt(g))
      );
      return btn;
    })
  );
}

function setupRail() {
  document.querySelector('.brand').append(icon('brand'));
  const icons = { home: 'grid', favorites: 'heart', add: 'plus', rescan: 'refresh' };
  document.querySelectorAll('.rail-btn').forEach((b) => {
    b.append(icon(icons[b.dataset.nav]));
    b.addEventListener('mouseenter', () => showTip(b, b.dataset.label));
    b.addEventListener('mouseleave', hideTip);
    b.addEventListener('click', () => {
      const nav = b.dataset.nav;
      if (nav === 'add') addGame();
      else if (nav === 'rescan') {
        b.classList.remove('spin');
        void b.offsetWidth;
        b.classList.add('spin');
        refresh({ announce: true });
      } else go(nav);
    });
  });
}

/* ---------- library: showroom on top, shelves underneath ---------- */

let room = null; // the showroom of the library on screen

function cardEvents(el, g, artEl, row) {
  const open = () => {
    state.fromRow = row;
    openGame(g.id, artEl);
  };
  el.addEventListener('click', open);
  el.addEventListener('keydown', (e) => e.key === 'Enter' && e.target === el && open());
  // Arrow keys scroll rows under a resting mouse; that isn't a hover.
  el.addEventListener('pointerenter', () => performance.now() - keyNavAt > 700 && setFocus(g));
  el.addEventListener('focus', () => setFocus(g, { immediate: true }));
}

function card(g, i, maxMin, row) {
  const artEl = h('div', { class: 'card-art' }, coverArt(g));
  const tilt = h(
    'div',
    { class: 'card-tilt' },
    artEl,
    h('div', { class: 'card-glare' }),
    g.favorite && h('span', { class: 'card-fav' }, icon('heartFill')),
    h('button', { class: 'card-play', tabindex: '-1', 'aria-label': `Play ${g.name}`, onclick: (e) => (e.stopPropagation(), launch(g)) }, icon('play'))
  );
  const meta = g.playtimeMin ? fmtHours(g.playtimeMin) : g.lastPlayed ? `Played ${ago(g.lastPlayed)}` : g.sourceLabel;
  const el = h(
    'div',
    { class: 'card', 'data-id': g.id, 'data-row': row, style: `--accent:${g.accent};--i:${Math.min(i, 12)}`, tabindex: '0', role: 'button', 'aria-label': g.name },
    h('div', { class: 'card-glow' }, coverArt(g)),
    tilt,
    h('div', { class: 'card-name' }, g.name),
    h('div', { class: 'card-meta' }, meta),
    g.playtimeMin > 0 && h('div', { class: 'card-bar' }, h('i', { style: `--w:${Math.max(3, (g.playtimeMin / maxMin) * 100)}%` }))
  );
  cardEvents(el, g, artEl, row);
  if (!reduceMotion) {
    el.addEventListener('pointermove', (e) => {
      const r = tilt.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const y = (e.clientY - r.top) / r.height;
      tilt.style.setProperty('--rx', `${(0.5 - y) * 14}deg`);
      tilt.style.setProperty('--ry', `${(x - 0.5) * 16}deg`);
      tilt.style.setProperty('--gx', `${x * 100}%`);
      tilt.style.setProperty('--gy', `${y * 100}%`);
    });
    el.addEventListener('pointerleave', () => ['--rx', '--ry'].forEach((p) => tilt.style.removeProperty(p)));
  }
  return el;
}

// A wide card for "Jump back in": the game's banner art with its logo on top.
function wideCard(g, i, maxMin, row) {
  const artEl = h('div', { class: 'card-art' }, wideArt(g));
  const meta = g.playtimeMin ? fmtHours(g.playtimeMin) : `Played ${ago(g.lastPlayed)}`;
  const el = h(
    'div',
    { class: 'card wcard', 'data-id': g.id, 'data-row': row, style: `--accent:${g.accent};--i:${Math.min(i, 12)}`, tabindex: '0', role: 'button', 'aria-label': g.name },
    artEl,
    h('div', { class: 'wcard-shade' }),
    logoOrTitle(g, 'wcard-logo', h('div', { class: 'wcard-title' }, g.name)),
    h('div', { class: 'wcard-meta' }, meta),
    h('button', { class: 'card-play', tabindex: '-1', 'aria-label': `Play ${g.name}`, onclick: (e) => (e.stopPropagation(), launch(g)) }, icon('play')),
    g.playtimeMin > 0 && h('div', { class: 'card-bar' }, h('i', { style: `--w:${Math.max(3, (g.playtimeMin / maxMin) * 100)}%` }))
  );
  cardEvents(el, g, artEl, row);
  return el;
}

function showroom() {
  const stage = h('div', { class: 'sr-stage' });
  const info = h('div', { class: 'sr-info' });
  const mini = h('div', { class: 'sr-mini' });
  const input = h('input', {
    placeholder: 'Search your games',
    value: state.query,
    oninput: (e) => {
      state.query = e.target.value;
      fillShelves();
      const first = view.querySelector('.shelf-track .card');
      if (first) setFocus(byId(first.dataset.id), { immediate: true });
    },
    onkeydown: (e) => {
      if (e.key !== 'Escape' || !input.value) return;
      input.value = '';
      input.dispatchEvent(new Event('input'));
    },
  });
  const root = h(
    'section',
    { class: 'showroom' },
    stage,
    h('div', { class: 'sr-shade' }),
    info,
    mini,
    h('label', { class: 'search' }, icon('search'), input, h('kbd', {}, 'Ctrl F'))
  );
  let current = null;
  let desc = null;

  const actions = (g, scene) =>
    h(
      'div',
      { class: 'actions' },
      h('button', { class: 'btn-launch big', onclick: () => launch(g) }, icon('play'), 'Play'),
      h('button', { class: 'btn', onclick: () => ((state.fromRow = null), openGame(g.id, scene)) }, 'Game page'),
      h(
        'button',
        {
          class: `btn square ${g.favorite ? 'fav-on' : ''}`,
          'aria-label': g.favorite ? 'Remove from favourites' : 'Add to favourites',
          'aria-pressed': String(!!g.favorite),
          onclick: async () => (await act(g, 'favorite')) && refresh(),
        },
        icon(g.favorite ? 'heartFill' : 'heart')
      )
    );

  root.show = (g, first = false) => {
    if (current?.id === g.id) return;
    current = g;
    state.focusId = g.id;
    root.style.setProperty('--accent', g.accent);
    backdrop(g);
    view.querySelectorAll('.card.current').forEach((c) => c.classList.remove('current'));
    view.querySelectorAll(`.card[data-id="${CSS.escape(g.id)}"]`).forEach((c) => c.classList.add('current'));

    const scene = h('div', { class: 'sr-scene' }, heroArt(g));
    for (const old of stage.children) {
      old.classList.remove('on');
      setTimeout(() => old.remove(), 800);
    }
    stage.append(scene);
    if (first || reduceMotion) scene.classList.add('on');
    else requestAnimationFrame(() => scene.classList.add('on'));

    const bits = [];
    if (g.playtimeMin) bits.push(h('span', {}, h('b', {}, g.playtimeMin < 60 ? g.playtimeMin : hoursOf(g.playtimeMin).toLocaleString('en-GB')), g.playtimeMin < 60 ? ' minutes played' : ' hours played'));
    if (g.lastPlayed) bits.push(h('span', {}, `last played ${ago(g.lastPlayed)}`));
    bits.push(h('span', {}, g.sourceLabel));
    desc = h('p', { class: 'sr-desc' }, g.description || state.details.get(g.id)?.description || '');
    info.replaceChildren(logoOrTitle(g, 'sr-logo', h('h1', { class: 'sr-title' }, g.name)), h('div', { class: 'sr-meta' }, bits), desc, actions(g, scene));
    mini.replaceChildren(
      logoOrTitle(g, 'sr-mini-logo', h('div', { class: 'sr-mini-title' }, g.name)),
      h('button', { class: 'btn-launch', onclick: () => launch(g) }, icon('play'), 'Play')
    );
    if (!first) {
      info.classList.remove('swap');
      void info.offsetWidth; // restart the swap animation
      info.classList.add('swap');
    }
  };
  root.current = () => current;
  root.scene = () => stage.querySelector('.sr-scene.on') || stage.lastElementChild;
  // Store descriptions arrive after the scene is drawn.
  root.fillDesc = () => {
    if (current && desc && !desc.textContent) desc.textContent = state.details.get(current.id)?.description || '';
  };
  return root;
}

let focusTimer;
function setFocus(g, { immediate = false } = {}) {
  clearTimeout(focusTimer);
  if (immediate) keyNavAt = performance.now();
  if (!g || !room) return;
  if (immediate || reduceMotion) room.show(g);
  else focusTimer = setTimeout(() => room?.isConnected && room.show(g), 120);
}

function shelf(row, r, maxMin) {
  const track = h('div', { class: `shelf-track ${row.kind}`, 'data-row': row.key });
  const make = row.kind === 'wide' ? wideCard : card;
  track.append(...row.games.map((g, i) => make(g, i, maxMin, row.key)));
  const page = (d) => track.scrollBy({ left: d * track.clientWidth * 0.8, behavior: reduceMotion ? 'auto' : 'smooth' });
  const prev = h('button', { class: 'shelf-nav prev', tabindex: '-1', 'aria-label': `Scroll ${row.title} left`, onclick: () => page(-1) }, icon('chevronLeft'));
  const next = h('button', { class: 'shelf-nav next', tabindex: '-1', 'aria-label': `Scroll ${row.title} right`, onclick: () => page(1) }, icon('chevronRight'));
  const updateNav = () => {
    prev.classList.toggle('off', track.scrollLeft < 4);
    next.classList.toggle('off', track.scrollLeft + track.clientWidth >= track.scrollWidth - 4);
  };
  track.addEventListener('scroll', updateNav, { passive: true });
  track.updateNav = updateNav;
  const body = row.games.length
    ? h('div', { class: 'shelf-body' }, prev, track, next)
    : h('div', { class: 'shelf-empty' }, `Nothing matches “${state.query.trim()}”.`);
  return h('section', { class: 'shelf', style: `--r:${r}` }, h('h2', { class: 'shelf-title' }, row.title, row.games.length > 0 && h('span', { class: 'n' }, row.games.length)), body);
}

// Builds the rows, keeping each row's sideways scroll and the focused card.
function fillShelves(animate = false) {
  const box = view.querySelector('.shelves');
  if (!box) return;
  saveRowScroll();
  const had = document.activeElement?.closest?.('.card');
  const focusKey = had && box.contains(had) ? [had.dataset.id, had.dataset.row] : null;
  const pool = state.view === 'favorites' ? state.games.filter((g) => g.favorite) : state.games;
  const rows = buildShelves(pool, state.genres, { favoritesOnly: state.view === 'favorites', query: state.query });
  const maxMin = Math.max(1, ...state.games.map((g) => g.playtimeMin));
  box.classList.toggle('enter', animate);
  box.replaceChildren(...rows.map((row, r) => shelf(row, r, maxMin)));
  for (const track of box.querySelectorAll('.shelf-track')) {
    track.scrollLeft = state.rowScroll[track.dataset.row] || 0;
    requestAnimationFrame(track.updateNav);
  }
  const cur = room?.current();
  if (cur) box.querySelectorAll(`.card[data-id="${CSS.escape(cur.id)}"]`).forEach((c) => c.classList.add('current'));
  if (focusKey) box.querySelector(`.card[data-id="${CSS.escape(focusKey[0])}"][data-row="${CSS.escape(focusKey[1])}"]`)?.focus({ preventScroll: true });
}

function saveRowScroll() {
  for (const track of view.querySelectorAll('.shelf-track')) state.rowScroll[track.dataset.row] = track.scrollLeft;
}

// Arrow keys move between cards in a row, and between rows keeping roughly the same spot.
let keyNavAt = 0;
function shelfKeys(e) {
  const el = e.target;
  if (!el.classList?.contains('card') || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
  e.preventDefault();
  let target = null;
  if (e.key === 'ArrowLeft') target = el.previousElementSibling;
  else if (e.key === 'ArrowRight') target = el.nextElementSibling;
  else {
    const tracks = [...view.querySelectorAll('.shelf-track')];
    const next = tracks[tracks.indexOf(el.parentElement) + (e.key === 'ArrowDown' ? 1 : -1)];
    if (next) {
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const dist = (c) => {
        const b = c.getBoundingClientRect();
        return Math.abs(b.left + b.width / 2 - x);
      };
      target = [...next.children].reduce((best, c) => (!best || dist(c) < dist(best) ? c : best), null);
    }
  }
  if (!target) return;
  target.focus({ preventScroll: true });
  setFocus(byId(target.dataset.id), { immediate: true });
  target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
}

// Steam genres arrive in the background; the rows fill in when they're all here.
let genresLoading = false;
async function loadGenres() {
  const todo = state.games.filter((g) => g.source === 'steam' && !state.genres.has(g.id));
  if (genresLoading || !todo.length) return;
  genresLoading = true;
  let i = 0;
  const worker = async () => {
    while (i < todo.length) {
      const g = todo[i++];
      const res = await api.details(g.id);
      if (res.ok && res.value) state.details.set(g.id, res.value);
      state.genres.set(g.id, (res.ok && res.value?.genres) || []);
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  genresLoading = false;
  if (state.view === 'game') return;
  fillShelves();
  room?.fillDesc();
}

// The showroom shrinks into a slim banner as the rows scroll up.
function updateCollapse() {
  if (!room?.isConnected) return;
  const span = room.offsetHeight - parseFloat(getComputedStyle(room).getPropertyValue('--h'));
  const p = Math.min(1, Math.max(0, view.scrollTop / Math.max(1, span)));
  room.style.setProperty('--p', p.toFixed(3));
  room.classList.toggle('collapsed', p > 0.55);
}

function renderLibrary(enter) {
  const favOnly = state.view === 'favorites';
  const pool = state.games.filter((g) => !favOnly || g.favorite);
  if (!pool.length) {
    room = null;
    const msg = favOnly ? 'No favourites yet. Open a game and press the heart to pin it here.' : 'No games found yet. Install something through Steam or Epic, or add any game yourself.';
    view.replaceChildren(h('div', { class: 'library' }, h('div', { class: 'empty' }, msg, !state.games.length && h('div', {}, h('button', { class: 'btn primary', onclick: addGame }, icon('plus'), 'Add a game')))));
    backdrop(state.games[0]);
    return;
  }
  room = showroom();
  const shelvesEl = h('div', { class: 'shelves', onkeydown: shelfKeys });
  view.replaceChildren(h('div', { class: `library ${enter ? 'enter' : ''}` }, room, shelvesEl));
  fillShelves(enter);
  const first = view.querySelector('.shelf-track .card');
  const start = pool.find((g) => g.id === state.focusId) || [...pool].sort(byRecent)[0] || byId(first?.dataset.id);
  room.show(start, true);
  loadGenres();
}

/* ---------- game page ---------- */

let openMenuEl = null;
function closeMenu() {
  openMenuEl?.remove();
  openMenuEl = null;
}

function showMenu(anchor, items) {
  closeMenu();
  const menu = h(
    'div',
    { class: 'menu', role: 'menu' },
    items.filter(Boolean).map((it) => {
      if (it === '-') return h('div', { class: 'menu-sep' });
      if (it.head) return h('div', { class: 'menu-head' }, it.head);
      return h(
        'button',
        {
          class: `menu-item ${it.danger ? 'danger' : ''}`,
          role: 'menuitem',
          onclick: () => {
            closeMenu();
            it.run();
          },
        },
        icon(it.icon),
        it.label,
        it.checked && h('span', { class: 'check' }, '✓')
      );
    })
  );
  document.body.append(menu);
  const r = anchor.getBoundingClientRect();
  menu.style.left = `${Math.min(r.left, innerWidth - menu.offsetWidth - 10)}px`;
  menu.style.top = `${Math.max(10, Math.min(r.bottom + 8, innerHeight - menu.offsetHeight - 10))}px`;
  openMenuEl = menu;
}

function optionsMenu(g, anchor) {
  const items = [];
  if (g.launchers) {
    items.push({ head: 'Launch with' });
    for (const l of g.launchers) {
      items.push({ icon: 'launcher', label: l.name, checked: l.name === g.launcher, run: async () => (await act(g, 'launcher', l.name)) && refresh() });
    }
    items.push('-');
  }
  if (g.source === 'steam') items.push({ icon: 'library', label: 'Show in Steam library', run: () => act(g, 'steamLibrary') });
  if (g.installDir) items.push({ icon: 'folder', label: 'Open install folder', run: () => act(g, 'folder') });
  if (g.source !== 'custom') items.push({ icon: 'external', label: 'Open store page', run: () => act(g, 'store') });
  if (g.source === 'custom') {
    items.push({
      icon: 'pencil',
      label: 'Rename',
      run: async () => {
        const name = await askText('Rename game', g.name);
        if (name && (await act(g, 'rename', name))) refresh();
      },
    });
    items.push('-', {
      icon: 'trash',
      label: 'Remove from Hangar',
      danger: true,
      run: async () => {
        if (await act(g, 'remove')) {
          toast(`${g.name} removed. The game itself is untouched.`, '', 'trash');
          state.view = state.listView;
          refresh();
        }
      },
    });
  }
  showMenu(anchor, items);
}

const stat = (k, v, cls = '') => h('div', { class: 'stat' }, h('span', { class: 'k' }, k), h('span', { class: `v ${cls}` }, v));
const shot = (src, name, onclick, extra = '') => h('div', { class: `shot ${extra}`, onclick }, art([src], name));

function openLightbox(images, index) {
  const lb = document.getElementById('lightbox');
  let i = index;
  const count = h('div', { class: 'lb-count' });
  const frame = h('div');
  const show = () => {
    frame.replaceChildren(h('img', { src: images[i], alt: '' }));
    count.textContent = `${i + 1} of ${images.length}`;
  };
  const step = (d) => {
    i = (i + d + images.length) % images.length;
    show();
  };
  const close = () => {
    lb.hidden = true;
    lb.replaceChildren();
    document.removeEventListener('keydown', onKey);
  };
  const onKey = (e) => {
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowLeft') step(-1);
    if (e.key === 'ArrowRight') step(1);
  };
  lb.replaceChildren(
    frame,
    count,
    h('button', { class: 'lb-btn lb-close', 'aria-label': 'Close', onclick: close }, icon('close')),
    images.length > 1 && h('button', { class: 'lb-btn lb-prev', 'aria-label': 'Previous', onclick: () => step(-1) }, icon('chevronLeft')),
    images.length > 1 && h('button', { class: 'lb-btn lb-next', 'aria-label': 'Next', onclick: () => step(1) }, icon('chevronRight'))
  );
  lb.onclick = (e) => (e.target === lb || e.target === frame) && close();
  document.addEventListener('keydown', onKey);
  show();
  lb.hidden = false;
}

// Media column + side panel. Steam games get live store data; the rest use what's on disk.
function fillGameBody(g, d, refs, animate) {
  const { media, side, about, desc } = refs;
  const shots = d?.screenshots || [];
  const full = shots.map((s) => s.full);

  media.hidden = false;
  if (shots.length) {
    media.className = 'media';
    media.replaceChildren(
      shot(shots[0].full, g.name, () => openLightbox(full, 0)),
      shots[1] && shot(shots[1].full, g.name, () => openLightbox(full, 1), 'tall')
    );
  } else if (g.art.media?.length) {
    media.className = 'media single';
    media.replaceChildren(shot(g.art.media[0], g.name, () => openLightbox(g.art.media, 0)));
  } else if (g.source === 'steam' && !d) {
    media.replaceChildren(h('div', { class: 'shot skeleton' }), h('div', { class: 'shot tall skeleton' }));
  } else {
    media.hidden = true;
  }

  if (d?.description && !desc.textContent) desc.textContent = d.description;

  const rows = [];
  const counters = [];
  if (d?.reviews) {
    rows.push(stat('Rating', [icon('star'), (d.reviews.percent / 20).toFixed(1)]));
    const total = h('small', {});
    counters.push([total, d.reviews.total, (n) => `(${Math.round(n).toLocaleString('en-GB')})`]);
    rows.push(stat('Reviews', [d.reviews.label, total]));
  }
  if (d?.playersNow != null) {
    const v = h('span', {});
    counters.push([v, d.playersNow]);
    rows.push(stat('Playing now', v, 'live'));
  }
  if (d?.metacritic != null) rows.push(stat('Metacritic', d.metacritic));
  if (g.sizeOnDisk) rows.push(stat('Size on disk', fmtSize(g.sizeOnDisk)));
  if (g.launchers) rows.push(stat('Launcher', g.launcher));
  if (g.developer) rows.push(stat('Developer', g.developer));
  rows.push(stat('Platform', g.sourceLabel));
  const statsPanel = h('div', { class: 'panel glass' }, h('h3', { class: 'panel-title' }, 'Game stats'), rows);
  if (g.source === 'steam' && !d) statsPanel.append(h('div', { class: 'note' }, 'Loading store info…'));

  const thumbs = shots.slice(2, 6);
  const shotsPanel =
    thumbs.length > 0 &&
    h(
      'div',
      { class: 'panel glass' },
      h('h3', { class: 'panel-title' }, 'Screenshots'),
      h('div', { class: 'thumbgrid' }, thumbs.map((s, k) => shot(s.thumb, g.name, () => openLightbox(full, k + 2)))),
      h('button', { class: 'view-all', onclick: () => openLightbox(full, 0) }, icon('grid'), `View all ${shots.length}`)
    );
  side.replaceChildren(statsPanel, shotsPanel || '');
  for (const [el, to, fmt] of counters) animate ? countUp(el, to, fmt) : (el.textContent = (fmt || ((n) => n.toLocaleString('en-GB')))(to));

  const facts = [
    ['Developer', d?.developers?.join(', ')],
    ['Publisher', d?.publishers?.join(', ')],
    ['Released', d?.releaseDate],
    ['Price', d?.price],
    ['Installed at', g.installDir],
  ].filter(([, v]) => v);
  about.replaceChildren(
    h('h3', {}, 'About'),
    d?.genres?.length ? h('div', { class: 'tags' }, d.genres.map((x) => h('span', { class: 'tag' }, x))) : '',
    h('dl', { class: 'facts' }, facts.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', { class: k === 'Installed at' ? 'path' : '' }, v))))
  );
}

function renderGame(enter) {
  const g = byId(state.gameId);
  if (!g) return go(state.listView);
  backdrop(g);

  const optionsBtn = h('button', { class: 'btn', onclick: (e) => (e.stopPropagation(), openMenuEl ? closeMenu() : optionsMenu(g, optionsBtn)) }, icon('cog'), 'Options');
  const desc = h('p', { class: 'hero-desc' }, g.description || '');
  const heroBg = h('div', { class: 'hero-bg' }, heroArt(g));
  const heroContent = h(
    'div',
    { class: 'hero-content' },
    logoOrTitle(g, 'hero-logo', h('h1', { class: 'hero-title' }, g.name)),
    desc,
    h(
      'div',
      { class: 'actions' },
      h('button', { class: 'btn-launch big', onclick: () => launch(g) }, icon('play'), 'Launch game'),
      optionsBtn,
      g.source !== 'custom' && h('button', { class: 'btn', onclick: () => act(g, 'store') }, icon('external'), 'Store page'),
      h(
        'button',
        {
          class: `btn square ${g.favorite ? 'fav-on' : ''}`,
          'aria-label': g.favorite ? 'Remove from favourites' : 'Add to favourites',
          'aria-pressed': String(!!g.favorite),
          onclick: async () => (await act(g, 'favorite')) && refresh(),
        },
        icon(g.favorite ? 'heartFill' : 'heart')
      )
    ),
    g.launchers && h('div', { class: 'via' }, `Starts with ${g.launcher}. Change it in Options.`)
  );

  const hoursEl = h('b', {});
  const playbar = h(
    'div',
    { class: 'playbar glass' },
    g.playtimeMin
      ? h('div', { class: 'pb-stat' }, hoursEl, h('span', {}, g.playtimeMin < 60 ? 'minutes played' : 'hours played'))
      : h('div', { class: 'pb-stat small' }, h('b', {}, g.lastPlayed ? 'Not tracked' : 'Not played yet'), h('span', {}, g.lastPlayed ? `${g.sourceLabel} doesn't record playtime` : 'Press Launch game to start')),
    g.lastPlayed > 0 && h('div', { class: 'pb-sep' }),
    g.lastPlayed > 0 && h('div', { class: 'pb-stat small' }, h('b', {}, ago(g.lastPlayed)), h('span', {}, 'last played')),
    h('div', { class: 'spacer' }),
    g.sizeOnDisk > 0 && h('span', { class: 'badge' }, fmtSize(g.sizeOnDisk)),
    h('span', { class: `badge ${g.source}` }, g.sourceLabel)
  );

  const refs = { media: h('div', { class: 'media' }), side: h('aside', { class: 'side' }), about: h('section', { class: 'about glass' }), desc };
  const page = h(
    'div',
    { class: `game ${enter ? 'enter' : ''}`, style: `--accent:${g.accent}` },
    h('section', { class: 'hero' }, heroBg, h('div', { class: 'hero-shade' }), h('button', { class: 'back', onclick: backToList }, icon('back'), 'Library'), heroContent),
    h('div', { class: 'page' }, playbar, h('div', { class: 'body' }, h('div', {}, refs.media, refs.about), refs.side))
  );
  view.replaceChildren(page);

  if (g.playtimeMin) {
    const n = g.playtimeMin < 60 ? g.playtimeMin : hoursOf(g.playtimeMin);
    const fmt = (v) => (n >= 100 || g.playtimeMin < 60 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString('en-GB');
    countUp(hoursEl, n, fmt);
  }

  const cached = state.details.get(g.id);
  fillGameBody(g, cached, refs, true);
  if (g.source === 'steam' && !cached) {
    api.details(g.id).then((res) => {
      if (res.ok && res.value) {
        state.details.set(g.id, res.value);
        state.genres.set(g.id, res.value.genres || []);
      }
      if (state.view !== 'game' || state.gameId !== g.id || !refs.media.isConnected) return;
      if (!res.ok) {
        refs.media.hidden = true;
        refs.side.querySelector('.note')?.replaceWith(h('div', { class: 'note' }, 'Store info unavailable. Check your internet connection.'));
        return;
      }
      fillGameBody(g, res.value, refs, true);
    });
  }
}

// Hero art drifts slower than the page as you scroll; the library's showroom collapses.
let parallaxQueued = false;
view.addEventListener('scroll', () => {
  closeMenu();
  if (state.view !== 'game') return void requestAnimationFrame(updateCollapse);
  if (parallaxQueued || reduceMotion) return;
  parallaxQueued = true;
  requestAnimationFrame(() => {
    parallaxQueued = false;
    const y = view.scrollTop;
    const bg = view.querySelector('.hero-bg');
    const content = view.querySelector('.hero-content');
    if (bg) bg.style.transform = `translateY(${y * 0.45}px) scale(${1 + y * 0.0003})`;
    if (content) {
      content.style.transform = `translateY(${y * 0.2}px)`;
      content.style.opacity = String(Math.max(0, 1 - y / 420));
    }
  });
});

/* ---------- root ---------- */

function render({ keepScroll = false, enter = false } = {}) {
  const top = view.scrollTop;
  renderRail();
  if (state.view === 'game') renderGame(enter);
  else renderLibrary(enter);
  if (keepScroll) view.scrollTop = top;
  updateCollapse();
}

async function boot() {
  const started = performance.now();
  const status = document.getElementById('splash-status');
  const steps = ['Checking Steam', 'Checking Epic Games', 'Checking Minecraft'];
  let k = 0;
  const ticker = setInterval(() => (status.textContent = steps[k++ % steps.length]), 420);
  const res = await api.scan();
  clearInterval(ticker);
  if (res.ok) {
    state.games = res.value;
    status.textContent = `Found ${state.games.length} game${state.games.length === 1 ? '' : 's'}`;
  } else {
    status.textContent = "Couldn't read your games";
    toast(`Couldn't read your games: ${res.error}`, 'error');
  }
  await sleep(Math.max(0, (reduceMotion ? 0 : 1700) - (performance.now() - started)));
  render({ enter: true });
  const splash = document.getElementById('splash');
  splash.classList.add('out');
  setTimeout(() => splash.remove(), 900);
}

document.addEventListener('click', (e) => openMenuEl && !openMenuEl.contains(e.target) && closeMenu());
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeMenu();
  if ((e.ctrlKey && e.key.toLowerCase() === 'f') || (e.key === '/' && document.activeElement.tagName !== 'INPUT')) {
    e.preventDefault();
    if (state.view === 'game') go(state.listView, null, { enter: false });
    document.querySelector('.search input')?.focus();
  }
});
addEventListener('resize', closeMenu);
api.onChanged(() => refresh());

setupRail();
boot();
