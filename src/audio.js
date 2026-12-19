// Minden hang a böngészőben készül (Web Audio), nincs szükség hangfájlokra.
let ctx = null, master = null, noiseBuf = null, horn = null, echoSend = null;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.6;
  master.connect(ctx.destination);
  // visszhang az alagútban: késleltetett, visszacsatolt, tompított másolat
  echoSend = ctx.createGain();
  echoSend.gain.value = 0;
  const delay = ctx.createDelay(1);
  delay.delayTime.value = 0.16;
  const fb = ctx.createGain();
  fb.gain.value = 0.45;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = 1800;
  master.connect(echoSend); echoSend.connect(delay); delay.connect(lp); lp.connect(fb); fb.connect(delay); lp.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

function env(g, t0, a, peak, dur) {
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
}

function tone(freq, dur, { type = 'sine', vol = 0.25, delay = 0, slide = null, filter = null } = {}) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t0 + dur);
  const g = ctx.createGain();
  env(g, t0, 0.01, vol, dur);
  let node = o;
  if (filter) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = filter;
    o.connect(f); node = f;
  }
  node.connect(g); g.connect(master);
  o.start(t0); o.stop(t0 + dur + 0.05);
}

function noise(dur, { vol = 0.3, freq = 800, q = 1, type = 'bandpass', delay = 0 } = {}) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain();
  env(g, t0, 0.005, vol, dur);
  src.connect(f); f.connect(g); g.connect(master);
  src.start(t0, Math.random() * 0.5);
  src.stop(t0 + dur + 0.05);
}

export const sfx = {
  setEcho(k) {
    if (!echoSend || Math.abs(k - (this._echo ?? 0)) < 0.03) return;
    this._echo = k;
    echoSend.gain.setTargetAtTime(k * 0.7, ctx.currentTime, 0.15);
  },
  chug(k) { noise(0.12, { vol: 0.1 + 0.1 * k, freq: 450 + 400 * k, q: 0.8 }); },
  hornStart() {
    if (!ctx || horn) return;
    const t0 = ctx.currentTime;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.2, t0 + 0.05);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 1400;
    f.connect(g); g.connect(master);
    const oscs = [311, 392, 466].map((fr) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth'; o.frequency.value = fr;
      o.connect(f); o.start(t0);
      return o;
    });
    horn = { g, oscs, t0 };
  },
  hornStop() {
    if (!horn) return;
    const h = horn; horn = null;
    const t = Math.max(ctx.currentTime, h.t0 + 0.35);
    h.g.gain.setValueAtTime(0.2, t);
    h.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    h.oscs.forEach((o) => o.stop(t + 0.2));
  },
  coin() { tone(988, 0.1, { type: 'square', vol: 0.1 }); tone(1319, 0.25, { type: 'square', vol: 0.1, delay: 0.08 }); },
  star() { [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.15, { type: 'triangle', vol: 0.18, delay: i * 0.05 })); },
  pop() { tone(500, 0.12, { vol: 0.25, slide: 900 }); },
  bell() { tone(1568, 0.6, { type: 'triangle', vol: 0.16 }); tone(1568, 0.6, { type: 'triangle', vol: 0.16, delay: 0.3 }); },
  click() { noise(0.05, { vol: 0.3, freq: 2500, q: 2 }); tone(300, 0.06, { type: 'square', vol: 0.08 }); },
  moo() { tone(170, 1.0, { type: 'sawtooth', vol: 0.25, slide: 110, filter: 700 }); },
  baa() { for (let i = 0; i < 5; i++) tone(420 - i * 8, 0.1, { type: 'sawtooth', vol: 0.14, delay: i * 0.09, filter: 1800 }); },
  crash() { noise(0.5, { vol: 0.5, freq: 300, q: 0.5, type: 'lowpass' }); tone(90, 0.4, { vol: 0.4, slide: 40 }); },
  right() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, { type: 'triangle', vol: 0.2, delay: i * 0.09 })); },
  wrong() { tone(330, 0.18, { type: 'sine', vol: 0.2, slide: 250 }); tone(250, 0.25, { type: 'sine', vol: 0.18, delay: 0.16, slide: 200 }); },
  thud() { noise(0.3, { vol: 0.35, freq: 200, type: 'lowpass' }); },
};
