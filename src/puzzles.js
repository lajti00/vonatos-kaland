// ---------------------------------------------------------------
// Logikai feladatok 6–8 éveseknek. Minden feladat:
//   { title, q, say, vis, opts, answer, why }
//  - q: rövid kérdés (képernyőn), say: felolvasandó szöveg
//  - vis: a kép elemei (szöveg/emoji, vagy { dot: '#szín' }, { grid: [[...]] }, { group: [...] })
//  - opts: válaszlehetőségek (ugyanilyen elemek), answer: a helyes indexe
//  - why: rövid magyarázat a helyes válasz után
// Szint: 0 = könnyű (6–7 év), 1 = nehezebb (7–8 év).
// ---------------------------------------------------------------
// névelő szám elé: az 1, az 5, az 50–59; minden más: a
const az = (n) => (n === 1 || n === 5 || (n >= 50 && n <= 59) ? 'az' : 'a');
const BY = { 1: 'eggyel', 2: 'kettővel', 3: 'hárommal', 5: 'öttel', 10: 'tízzel' };
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const shuffle = (a) => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };

// A helyes válasz és a rossz válaszok összekeverve.
function options(correct, wrongs, n) {
  const key = (x) => JSON.stringify(x);
  const uniq = [];
  for (const w of shuffle(wrongs)) if (key(w) !== key(correct) && !uniq.some((u) => key(u) === key(w))) uniq.push(w);
  const opts = shuffle([correct, ...uniq.slice(0, n - 1)]);
  return { opts, answer: opts.findIndex((o) => key(o) === key(correct)) };
}
function numOptions(correct, n, lo = 0) {
  const w = [];
  for (const d of [-1, 1, -2, 2, 3, -3, 4, 5]) if (correct + d >= lo) w.push(correct + d);
  return options(correct, w.slice(0, 5), n);
}

const NAMES = {
  '🐄': ['tehén', 'tehenet'], '🐑': ['bárány', 'bárányt'], '🐷': ['malac', 'malacot'], '🐔': ['tyúk', 'tyúkot'],
  '⭐': ['csillag', 'csillagot'], '🍎': ['alma', 'almát'], '🌷': ['virág', 'virágot'], '🚃': ['vagon', 'vagont'],
  '🐟': ['hal', 'halat'], '🎈': ['lufi', 'lufit'],
};
const COUNTABLE = Object.keys(NAMES);

const SETS = [
  ['🍎', '🍌', '🍇', '🍓'], ['🐄', '🐑', '🐷', '🐔'], ['🔴', '🔵', '🟡', '🟢'],
  ['⭐', '🌙', '☀️', '☁️'], ['🚂', '🚃', '🚌', '🚲'], ['🔺', '🟦', '⚪', '🔶'],
];

// 1) Mi jön a sorban? (minta folytatása)
function pattern(L) {
  const set = shuffle(pick(SETS));
  const shapes = L ? ['ABB', 'AABB', 'ABC', 'ABAC', 'ABCD'] : ['AB', 'AB', 'ABC', 'AAB'];
  const shape = pick(shapes);
  const unit = [...shape].map((ch) => set[ch.charCodeAt(0) - 65]);
  const len = Math.max(L ? 7 : 6, unit.length * 2);
  const start = L ? rnd(0, unit.length - 1) : 0;
  const seq = [];
  for (let i = 0; i < len + 1; i++) seq.push(unit[(start + i) % unit.length]);
  const correct = seq.pop();
  const used = set.slice(0, new Set(unit).size);
  const { opts, answer } = options(correct, [...used, ...set], L ? 4 : 3);
  return { title: 'Folytasd a sort!', q: 'Mi jön a sorban?', say: 'Mi jön a sorban? Figyeld meg, mi ismétlődik!', vis: [...seq, '❓'], opts, answer, why: `A minta ismétlődik: ${unit.join(' ')}` };
}

// 2) Számolás
function count(L) {
  if (!L) {
    const e = pick(COUNTABLE), n = rnd(3, 9);
    const { opts, answer } = numOptions(n, 3, 1);
    return { title: 'Számolj!', q: `Hány ${e} van?`, say: `Hány ${NAMES[e][0]} van a képen?`, vis: Array(n).fill(e), opts, answer, why: `${n} ${e} van.` };
  }
  const [a, b] = shuffle(COUNTABLE).slice(0, 2);
  const na = rnd(4, 9), nb = rnd(3, 8);
  const vis = shuffle([...Array(na).fill(a), ...Array(nb).fill(b)]);
  if (Math.random() < 0.5) {
    const { opts, answer } = numOptions(na, 4, 1);
    return { title: 'Számolj!', q: `Hány ${a} van?`, say: `Hány ${NAMES[a][0]} van a képen? Csak ezeket számold!`, vis, opts, answer, why: `${na} ${a} van.` };
  }
  const { opts, answer } = numOptions(na + nb, 4, 1);
  return { title: 'Számolj!', q: 'Hány van összesen a képen?', say: 'Hány van összesen a képen?', vis, opts, answer, why: `${na} + ${nb} = ${na + nb}` };
}

// 3) Szöveges feladat a vonatról
function story(L) {
  if (!L) {
    const a = rnd(2, 6), b = rnd(1, 4);
    if (Math.random() < 0.5) {
      const { opts, answer } = numOptions(a + b, 3, 0);
      return { title: 'Utasok', q: `A vonaton ${a} utas ül. Felszáll még ${b}. Hányan vannak most?`, say: `A vonaton ${a} utas ül. Felszáll még ${b}. Hányan vannak most?`,
        vis: [...Array(a).fill('🧍'), '➕', ...Array(b).fill('🧍')], opts, answer, why: `${a} + ${b} = ${a + b}` };
    }
    const c = a + b;
    const { opts, answer } = numOptions(a, 3, 0);
    return { title: 'Utasok', q: `A vonaton ${c} utas ül. Leszáll ${b}. Hányan maradnak?`, say: `A vonaton ${c} utas ül. Leszáll ${b}. Hányan maradnak?`,
      vis: [...Array(a).fill('🧍'), ...Array(b).fill({ out: '🧍' })], opts, answer, why: `${c} − ${b} = ${a}` };
  }
  const a = rnd(6, 12), off = rnd(2, 5), on = rnd(2, 6);
  const r = a - off + on;
  const { opts, answer } = numOptions(r, 4, 0);
  return { title: 'Utasok', q: `${a} utas ül a vonaton. Az állomáson ${off} leszáll, ${on} felszáll. Hányan vannak most?`,
    say: `${a} utas ül a vonaton. Az állomáson ${off} leszáll, és ${on} felszáll. Hányan vannak most a vonaton?`,
    vis: ['🚂', `${a}`, '➖', `${off}`, '➕', `${on}`], opts, answer, why: `${a} − ${off} + ${on} = ${r}` };
}

// 4) Melyik nem illik a sorba? (kakukktojás)
const CATS = [
  { name: 'állat', items: ['🐄', '🐑', '🐷', '🐔', '🐴', '🐶', '🐱', '🐰'] },
  { name: 'gyümölcs', items: ['🍎', '🍌', '🍇', '🍓', '🍐', '🍒', '🍉'] },
  { name: 'jármű', items: ['🚂', '🚗', '🚌', '🚲', '✈️', '🚜', '⛵'] },
  { name: 'virág', items: ['🌷', '🌻', '🌹', '🌼'] },
  { name: 'ruha', items: ['👕', '👖', '🧦', '👟', '🧢', '🧤'] },
];
const CATS_HARD = [
  { name: 'repülni tud', not: 'nem tud repülni', items: ['✈️', '🦋', '🚁', '🎈', '🐦', '🐝'], others: ['🐄', '🚗', '🐟', '🚲', '🐢'] },
  { name: 'vízben él', not: 'nem a vízben él', items: ['🐟', '🐬', '🐙', '🦀', '🐳'], others: ['🐄', '🐔', '🐶', '🐰', '🦋'] },
  { name: 'kerekeken gurul', not: 'nincs kereke', items: ['🚗', '🚌', '🚲', '🚂', '🛴', '🚜'], others: ['⛵', '✈️', '🚁', '🐴'] },
  { name: 'meleg időben jó', not: 'télre való', items: ['🩳', '👙', '🕶️', '👒'], others: ['🧣', '🧤', '⛄'] },
];
function oddOne(L) {
  if (L && Math.random() < 0.6) {
    const c = pick(CATS_HARD);
    const same = shuffle(c.items).slice(0, 4), odd = pick(c.others);
    const { opts, answer } = options(odd, same, 5);
    return { title: 'Kakukktojás', q: 'Melyik nem illik a többi közé?', say: 'Melyik nem illik a többi közé? Gondold végig, mi a közös a többiben!', vis: [], opts, answer, why: `A többi ${c.name}, a ${odd} ${c.not}.` };
  }
  const [c, o] = shuffle(CATS).slice(0, 2);
  const same = shuffle(c.items).slice(0, L ? 4 : 3), odd = pick(o.items);
  const { opts, answer } = options(odd, same, L ? 5 : 4);
  return { title: 'Kakukktojás', q: 'Melyik nem illik a többi közé?', say: 'Melyik nem illik a többi közé?', vis: [], opts, answer, why: `A többi ${c.name}, a ${odd} nem.` };
}

// 5) Számsor
function numbers(L) {
  const steps = L ? [2, 3, 5, 10, -2, -3] : [1, 1, 2, -1];
  const st = pick(steps);
  const len = L ? 5 : 4;
  const start = st > 0 ? rnd(L ? 1 : 0, L ? 20 : 5) : rnd(len * -st + (L ? 2 : 1), L ? 40 : 10);
  const seq = Array.from({ length: len }, (_, i) => start + i * st);
  const correct = start + len * st;
  const { opts, answer } = numOptions(correct, L ? 4 : 3, 0);
  return { title: 'Számsor', q: 'Melyik szám jön?', say: `Melyik szám jön? ${seq.join(', ')}, és utána?`, vis: [...seq.map(String), '❓'], opts, answer,
    why: st > 0 ? `Mindig ${BY[st]} több.` : `Mindig ${BY[-st]} kevesebb.` };
}

// 6) Melyik a több? / Melyik a legnagyobb?
function compare(L) {
  if (!L) {
    const e = pick(COUNTABLE);
    let a = rnd(2, 8), b = rnd(2, 8);
    while (a === b) b = rnd(2, 8);
    const opts = [{ group: Array(a).fill(e) }, { group: Array(b).fill(e) }];
    return { title: 'Hol van több?', q: `Melyik vagonban van több ${e}?`, say: `Melyik csoportban van több ${NAMES[e][0]}?`, vis: [], opts, answer: a > b ? 0 : 1, why: `${Math.max(a, b)} több, mint ${Math.min(a, b)}.` };
  }
  const n = new Set();
  while (n.size < 4) n.add(rnd(5, 99));
  const arr = [...n];
  const big = Math.random() < 0.6;
  const target = big ? Math.max(...arr) : Math.min(...arr);
  return { title: big ? 'A legnagyobb' : 'A legkisebb', q: big ? 'Melyik a legnagyobb szám?' : 'Melyik a legkisebb szám?', say: big ? 'Melyik a legnagyobb szám?' : 'Melyik a legkisebb szám?',
    vis: [], opts: arr.map(String), answer: arr.indexOf(target), why: `${target} a ${big ? 'legnagyobb' : 'legkisebb'}.` };
}

// 7) Melyik szám van középen? (szomszéd számok)
function between(L) {
  const a = L ? rnd(10, 48) : rnd(1, 8);
  const { opts, answer } = numOptions(a + 1, L ? 4 : 3, 0);
  const t = `Melyik szám van ${az(a)} ${a} és ${az(a + 2)} ${a + 2} között?`;
  return { title: 'Szomszédok', q: t, say: t, vis: [String(a), '❓', String(a + 2)], opts, answer, why: `${a}, ${a + 1}, ${a + 2}` };
}

// 8) Ki a legmagasabb? (következtetés – nehezebb szint)
const KIDS = ['Anna', 'Bence', 'Cili', 'Dani', 'Emma', 'Feri', 'Gréta', 'Hugó'];
const REL = [
  { more: 'magasabb', most: 'legmagasabb', least: 'legalacsonyabb' },
  { more: 'gyorsabb', most: 'leggyorsabb', least: 'leglassabb' },
  { more: 'idősebb', most: 'legidősebb', least: 'legfiatalabb' },
];
function logic() {
  const [a, b, c] = shuffle(KIDS).slice(0, 3); // a > b > c
  const r = pick(REL);
  const most = Math.random() < 0.5;
  const facts = shuffle([`${a} ${r.more}, mint ${b}.`, `${b} ${r.more}, mint ${c}.`]);
  const q = `Ki a ${most ? r.most : r.least}?`;
  const { opts, answer } = options(most ? a : c, [a, b, c], 3);
  return { title: 'Gondolkodj!', q: `${facts.join(' ')} ${q}`, say: `${facts.join(' ')} ${q}`, vis: [], opts, answer,
    why: `${a} > ${b} > ${c}` };
}

// 9) Bűvös négyzet: minden sorban és oszlopban minden jel egyszer van.
function latin(L) {
  const n = L ? 3 : 2;
  const sym = shuffle(pick(SETS)).slice(0, n);
  const rows = shuffle([...Array(n).keys()]), cols = shuffle([...Array(n).keys()]);
  const grid = rows.map((r) => cols.map((c) => sym[(r + c) % n]));
  const hr = rnd(0, n - 1), hc = rnd(0, n - 1);
  const correct = grid[hr][hc];
  const shown = grid.map((row, r) => row.map((x, c) => (r === hr && c === hc ? '❓' : x)));
  const { opts, answer } = options(correct, shuffle(pick(SETS).filter((x) => !sym.includes(x))).slice(0, 1).concat(sym), L ? 4 : 3);
  return { title: 'Bűvös négyzet', q: 'Minden sorban és oszlopban mindegyik jel csak egyszer van. Mi hiányzik?', say: 'Minden sorban és minden oszlopban mindegyik jel csak egyszer szerepel. Mi hiányzik a kérdőjel helyéről?',
    vis: [{ grid: shown }], opts, answer, why: `A ${correct} hiányzott ebből a sorból.` };
}

// 10) Állomás színe (a játék szabálya)
function stationColor(L, stations) {
  if (!stations?.length) return pattern(L);
  const st = pick(stations);
  const { opts, answer } = options(st.name, stations.map((s) => s.name), Math.min(stations.length, L ? 4 : 3));
  return { title: 'Hova utazik?', q: 'Ilyen színű ruhában van az utas. Melyik állomásra utazik?', say: 'Ilyen színű ruhában van az utas. Melyik állomásra utazik?',
    vis: [{ dot: st.color, label: '🧍' }], opts: opts.map((name) => ({ dot: stations.find((s) => s.name === name).color, label: name })), answer,
    why: `A ruha színe = az állomás színe: ${st.name}.` };
}

const EASY = [pattern, pattern, count, story, oddOne, numbers, compare, between, latin, stationColor];
const HARD = [pattern, count, story, story, oddOne, numbers, compare, between, logic, logic, latin, latin, stationColor];

// Egymás után ne legyen kétszer ugyanaz a fajta.
let last = null;
export function makePuzzle(level, stations) {
  const list = level ? HARD : EASY;
  let f;
  do f = pick(list); while (f === last && list.length > 1);
  last = f;
  return f(level, stations);
}

// ---------------------------------------------------------------
// Állomási feladatok: a kalauz a valódi helyzetről kérdez (kik ülnek a
// vonaton, kik várnak a peronon). Ha nincs miről kérdezni, általános feladat.
// ---------------------------------------------------------------
const art = (name) => (/^[aáeéiíoóöőuúüű]/i.test(name) ? 'az' : 'a');
const seatDots = (list) => list.map((st) => ({ dot: st.color }));

export function makeStationPuzzle(level, { station: st, onboard, cap, stations }) {
  const off = onboard.filter((d) => d === st).length;
  const waiting = st.waiting.length;
  const stay = onboard.length - off;
  const boarding = Math.min(waiting, cap - stay);
  const kinds = [];

  if (onboard.length >= 2) kinds.push('off');
  if (waiting >= 2 && !level) kinds.push('wait');
  if (onboard.length >= 2 && off >= 1 && !level) kinds.push('who');
  if (level && onboard.length >= 1 && waiting >= 1 && boarding === waiting) kinds.push('after', 'after');
  if (!kinds.length) return makePuzzle(level, stations);

  const where = { dot: st.color, label: st.name };
  const at = `${art(st.name)} ${st.name} állomáson`;
  switch (pick(kinds)) {
    case 'off': {
      const { opts, answer } = numOptions(off, level ? 4 : 3, 0);
      return { title: 'Kalauz kérdése', q: `Hány utas száll le itt, ${at}?`, say: `Hány utas száll le itt, ${at}? Nézd meg a ruhájuk színét!`,
        vis: [...seatDots(onboard), '➡️', where], opts, answer,
        why: off ? `${off} utas ruhája ilyen színű, ők szállnak le.` : 'Senki ruhája nem ilyen színű, így senki nem száll le.' };
    }
    case 'wait': {
      const { opts, answer } = numOptions(waiting, 3, 1);
      return { title: 'Kalauz kérdése', q: 'Hány utas vár a peronon?', say: 'Hány utas vár a peronon? Számold meg őket!',
        vis: Array(waiting).fill('🧍'), opts, answer, why: boarding === waiting ? `${waiting} utas vár, mind felszállhat.` : `${waiting} utas vár, de csak ${boarding} fér fel.` };
    }
    case 'who': {
      // melyik színű utas száll le itt? (a lehetőségek a vonaton ülők színei)
      const colors = [...new Set(onboard.map((d) => d.color))];
      const wrong = stations.filter((s) => s !== st).map((s) => s.color);
      const { opts, answer } = options(st.color, [...colors, ...wrong], Math.min(3, stations.length));
      return { title: 'Kalauz kérdése', q: `Milyen színű ruhában van, aki itt, ${at} leszáll?`, say: `Milyen színű ruhában van az az utas, aki itt, ${at} leszáll?`,
        vis: [where], opts: opts.map((c) => ({ dot: c, label: '🧍' })), answer, why: 'A ruha színe megegyezik az állomás színével.' };
    }
    default: { // after
      const after = stay + boarding;
      const { opts, answer } = numOptions(after, 4, 0);
      return { title: 'Kalauz kérdése', q: `Akinek ${art(st.name)} ${st.name} állomás a célja, leszáll, a várakozók felszállnak. Hányan lesznek utána a vonaton?`,
        say: `Akinek ${art(st.name)} ${st.name} állomás a célja, leszáll, és a peronon várakozók felszállnak. Hányan lesznek utána a vonaton?`,
        vis: [...seatDots(onboard), '➡️', where, '⬅️', ...Array(waiting).fill('🧍')], opts, answer,
        why: `${onboard.length} − ${off} + ${boarding} = ${after}` };
    }
  }
}
