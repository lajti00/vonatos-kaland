// Feladatablak: kérdés, kép, nagy válaszgombok, felolvasás (ha a
// böngészőnek van magyar hangja). Billentyűzettel: 1–5.
const $ = (id) => document.getElementById(id);

let huVoice = null;
function findVoice() {
  if (!('speechSynthesis' in window)) return;
  huVoice = speechSynthesis.getVoices().find((v) => /^hu/i.test(v.lang)) || null;
  $('quizSay').classList.toggle('available', !!huVoice);
}
if ('speechSynthesis' in window) {
  findVoice();
  speechSynthesis.addEventListener?.('voiceschanged', findVoice);
}
export function speak(text) {
  if (!huVoice) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.voice = huVoice; u.lang = huVoice.lang; u.rate = 0.92;
  speechSynthesis.speak(u);
}

// Egy elem (szöveg, színes pötty, csoport vagy rács) megjelenítése
function render(item) {
  if (typeof item === 'number') item = String(item);
  if (typeof item === 'string') {
    const s = document.createElement('span');
    s.className = /^\d+$/.test(item) ? 'tok num' : 'tok';
    s.textContent = item;
    return s;
  }
  if (item.dot) {
    const s = document.createElement('span');
    s.className = 'tok dot-tok';
    const d = document.createElement('span');
    d.className = 'dot';
    d.style.background = item.dot;
    s.appendChild(d);
    if (item.label) s.appendChild(document.createTextNode(item.label));
    return s;
  }
  if (item.out) {
    const s = document.createElement('span');
    s.className = 'tok out';
    const e = document.createElement('span');
    e.textContent = item.out;
    const x = document.createElement('b');
    x.textContent = '✕';
    s.append(e, x);
    return s;
  }
  if (item.group) {
    const s = document.createElement('span');
    s.className = 'tok group';
    s.textContent = item.group.join('');
    return s;
  }
  if (item.grid) {
    const t = document.createElement('div');
    t.className = 'qgrid';
    t.style.gridTemplateColumns = `repeat(${item.grid[0].length}, 1fr)`;
    for (const row of item.grid) for (const x of row) {
      const c = document.createElement('div');
      c.textContent = x;
      if (x === '❓') c.className = 'hole';
      t.appendChild(c);
    }
    return t;
  }
  return document.createTextNode('');
}

export function createQuiz({ sfx }) {
  const el = $('quiz'), qEl = $('quizQ'), vis = $('quizVis'), opts = $('quizOpts'), fb = $('quizFb'), title = $('quizTitle');
  let cur = null, onDone = null, tries = 0, locked = false;

  function close() {
    el.classList.remove('show');
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    cur = null;
  }

  function choose(i) {
    if (!cur || locked) return;
    const b = opts.children[i];
    if (!b || b.disabled) return;
    if (i === cur.answer) {
      locked = true;
      b.classList.add('right');
      fb.textContent = `✅ Ügyes! ${cur.why}`;
      fb.className = 'ok';
      sfx.right?.();
      speak('Ügyes!');
      const first = tries === 0, done = onDone;
      setTimeout(() => { close(); done?.(first); }, 1700);
    } else {
      tries++;
      b.classList.add('wrong');
      b.disabled = true;
      fb.textContent = tries === 1 ? '🤔 Nem egészen. Próbáld újra!' : '🤔 Még egyszer! Nézd meg jól a képet.';
      fb.className = 'no';
      sfx.wrong?.();
    }
  }

  opts.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) choose([...opts.children].indexOf(b));
  });
  $('quizSay').addEventListener('click', () => cur && speak(cur.say));
  addEventListener('keydown', (e) => {
    if (!cur) return;
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= 5) { e.preventDefault(); choose(n - 1); }
  });

  function open(puzzle, done) {
    cur = puzzle; onDone = done; tries = 0; locked = false;
    title.textContent = `🧩 ${puzzle.title}`;
    qEl.textContent = puzzle.q;
    vis.innerHTML = '';
    for (const it of puzzle.vis) vis.appendChild(render(it));
    vis.style.display = puzzle.vis.length ? '' : 'none';
    opts.innerHTML = '';
    puzzle.opts.forEach((o, i) => {
      const b = document.createElement('button');
      b.className = 'qopt';
      b.tabIndex = -1;
      b.appendChild(render(o));
      const k = document.createElement('kbd');
      k.className = 'kbd-only';
      k.textContent = i + 1;
      b.appendChild(k);
      opts.appendChild(b);
    });
    fb.textContent = ''; fb.className = '';
    el.classList.add('show');
    speak(puzzle.say);
  }

  return { open, close, get active() { return !!cur; } };
}
