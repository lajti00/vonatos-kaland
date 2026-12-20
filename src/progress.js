import { sfx } from './audio.js';

// ---------------------------------------------------------------
// Haladás mentése: összesített csillagok, pontok, feladatok, utasok,
// megtett út – és matricák. A böngészőben (localStorage) marad meg.
// ---------------------------------------------------------------
const KEY = 'vonatosKaland.progress';

export const STICKERS = [
  { id: 'elso', emoji: '🚂', name: 'Első utas', desc: 'Vigyél el egy utast az állomására', test: (d) => d.delivered >= 1 },
  { id: 'utas20', emoji: '🧍', name: 'Utasszállító', desc: 'Vigyél el 20 utast', test: (d) => d.delivered >= 20 },
  { id: 'utas100', emoji: '🚌', name: 'Nagy utasszállító', desc: 'Vigyél el 100 utast', test: (d) => d.delivered >= 100 },
  { id: 'csillag10', emoji: '⭐', name: 'Csillaggyűjtő', desc: 'Gyűjts 10 csillagot', test: (d) => d.stars >= 10 },
  { id: 'csillag50', emoji: '🌟', name: 'Csillagvadász', desc: 'Gyűjts 50 csillagot', test: (d) => d.stars >= 50 },
  { id: 'csillag200', emoji: '💫', name: 'Csillagkirály', desc: 'Gyűjts 200 csillagot', test: (d) => d.stars >= 200 },
  { id: 'feladat5', emoji: '🧩', name: 'Okos kalauz', desc: 'Oldj meg 5 feladatot', test: (d) => d.puzzles >= 5 },
  { id: 'feladat25', emoji: '🧠', name: 'Feladatmester', desc: 'Oldj meg 25 feladatot', test: (d) => d.puzzles >= 25 },
  { id: 'hibatlan', emoji: '🎯', name: 'Hibátlan', desc: 'Oldj meg egymás után 5 feladatot elsőre', test: (d) => d.bestStreak >= 5 },
  { id: 'duda', emoji: '📯', name: 'Állatbarát', desc: 'Dudálással terelj le 10 állatot a sínről', test: (d) => d.shooed >= 10 },
  { id: 'ko', emoji: '⛏️', name: 'Kőtörő', desc: 'Törj szét 5 követ a sínen', test: (d) => d.rocks >= 5 },
  { id: 'alagut', emoji: '🚇', name: 'Alagútjáró', desc: 'Menj át 5 alagúton', test: (d) => d.tunnels >= 5 },
  { id: 'hurok', emoji: '🔄', name: 'Hurokbajnok', desc: 'Menj végig egy hurkon (Extrém mód)', test: (d) => d.loops >= 1 },
  { id: 'korut', emoji: '🗺️', name: 'Körutazás', desc: 'Állj meg egy játékban az összes állomáson', test: (d) => d.tours >= 1 },
  { id: 'felfedezo', emoji: '🧭', name: 'Felfedező', desc: 'Játssz mindkét pályán', test: (d) => d.maps.length >= 2 },
  { id: 'hullam', emoji: '🎢', name: 'Hullámvasutas', desc: 'Tegyél meg 2 km-t hullámvasút módban', test: (d) => d.coasterKm >= 2 },
  { id: 'hosszu', emoji: '🏁', name: 'Hosszú út', desc: 'Tegyél meg összesen 10 km-t', test: (d) => d.km >= 10 },
];

const EMPTY = () => ({
  stars: 0, points: 0, puzzles: 0, delivered: 0, shooed: 0, rocks: 0, tunnels: 0, loops: 0, tours: 0,
  streak: 0, bestStreak: 0, km: 0, coasterKm: 0, maps: [], stickers: {},
});

function load() {
  try { return { ...EMPTY(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return EMPTY(); }
}

const data = load();
let dirty = false;
function save() {
  if (!dirty) return;
  dirty = false;
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* privát mód: nem menthető */ }
}
setInterval(save, 2000);
addEventListener('pagehide', save);
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

// ---- Új matrica: rövid ünneplés ----
const queue = [];
let showing = false;
function celebrate(st) {
  queue.push(st);
  if (!showing) next();
}
function next() {
  const st = queue.shift();
  const el = document.getElementById('newSticker');
  if (!st || !el) { showing = false; return; }
  showing = true;
  el.querySelector('.big').textContent = st.emoji;
  el.querySelector('.name').textContent = st.name;
  el.classList.remove('show');
  void el.offsetWidth; // az animáció újraindítása
  el.classList.add('show');
  sfx.right?.();
  setTimeout(() => { el.classList.remove('show'); setTimeout(next, 400); }, 3200);
}

function check(quiet = false) {
  for (const st of STICKERS) {
    if (data.stickers[st.id] || !st.test(data)) continue;
    data.stickers[st.id] = new Date().toISOString().slice(0, 10);
    dirty = true;
    if (!quiet) celebrate(st);
  }
}
check(true); // a régi mentésből járó matricák ünneplés nélkül

export const progress = {
  data,
  add(key, n = 1) { data[key] = (data[key] || 0) + n; dirty = true; check(); },
  // feladat megoldva; first: elsőre sikerült
  puzzle(first) {
    data.puzzles++;
    data.streak = first ? data.streak + 1 : 0;
    data.bestStreak = Math.max(data.bestStreak, data.streak);
    dirty = true; check();
  },
  visitMap(id) { if (!data.maps.includes(id)) { data.maps.push(id); dirty = true; check(); } },
  // megtett út méterben (sok kis lépés: ritkán ellenőriz)
  _m: 0,
  distance(m, coaster) {
    data.km += m / 1000;
    if (coaster) data.coasterKm += m / 1000;
    dirty = true;
    this._m += m;
    if (this._m > 100) { this._m = 0; check(); }
  },
  count: () => Object.keys(data.stickers).length,
  reset() {
    Object.assign(data, EMPTY());
    dirty = true; save();
  },
};

// ---- Matricaalbum ----
export function renderAlbum() {
  const grid = document.getElementById('albumGrid');
  document.getElementById('albumTotals').textContent =
    `⭐ ${data.stars} csillag · 🧩 ${data.puzzles} feladat · 🧍 ${data.delivered} utas · 🛤️ ${data.km.toFixed(1)} km`;
  document.getElementById('albumCount').textContent = `${progress.count()} / ${STICKERS.length}`;
  grid.innerHTML = '';
  for (const st of STICKERS) {
    const got = data.stickers[st.id];
    const d = document.createElement('div');
    d.className = 'sticker' + (got ? ' got' : '');
    const e = document.createElement('div'); e.className = 'emoji'; e.textContent = got ? st.emoji : '❔';
    const n = document.createElement('div'); n.className = 'sname'; n.textContent = st.name;
    const t = document.createElement('div'); t.className = 'sdesc'; t.textContent = st.desc;
    d.append(e, n, t);
    grid.appendChild(d);
  }
}
