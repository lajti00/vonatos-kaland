import * as THREE from 'three';
import { edges, sampleAt, distAhead, rightOf, LOOPS, inTunnel, nodes } from './track.js';
import { add, mat } from './models.js';
import { makePuzzle } from './puzzles.js';
import { createQuiz } from './quiz.js';

// ---------------------------------------------------------------
// Jelzőlámpák feladattal: a piros jelző előtt meg kell állni, és egy
// logikai feladat megoldása után zöldre vált. Ha a vonat továbbmegy a
// piroson, nincs feladat (és jutalom sem).
// ---------------------------------------------------------------
const COUNT = 3;          // ennyi jelző van a pályán
const STOP_ZONE = 38;     // a jelző előtt ennyi méteren belül kell megállni
const COOLDOWN = 70;      // megoldás után ennyi ideig zöld (s)

function puzzleBoard() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#ffc62e';
  g.beginPath(); g.roundRect(6, 6, 116, 116, 22); g.fill();
  g.lineWidth = 8; g.strokeStyle = '#1d3f8a'; g.stroke();
  g.fillStyle = '#1d3f8a';
  g.font = 'bold 92px Trebuchet MS, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('?', 64, 70);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Sík, egyenes helyek, távol az állomásoktól, váltóktól, alagutaktól és hurkoktól.
function placeSignals(stations) {
  const nodePos = Object.values(nodes).map((n) => n.pos);
  const cands = [];
  for (const e of Object.values(edges)) {
    for (let s = 40; s < e.length - 40; s += 8) {
      const { p, t } = sampleAt(e, s);
      // sík vagy enyhén lejtő hely, közel a talajhoz (a fék lejtőn is megtartja a vonatot)
      if (p.y > 1.5 || Math.abs(t.y) > 0.06) continue;
      const back = sampleAt(e, s - STOP_ZONE);
      if (Math.abs(back.t.y) > 0.08 || back.p.y > 2) continue;
      if (inTunnel(e, s, 60)) continue;
      if (LOOPS.some((L) => L.edge === e && s > L.s0 - 80 && s < L.s1 + 80)) continue;
      const stD = Math.min(...stations.map((st) => st.center.distanceTo(p)));
      if (stD < 55) continue;
      if (nodePos.some((n) => n.distanceTo(p) < 45)) continue;
      cands.push({ edge: e, s, p, stD });
    }
  }
  const chosen = [];
  while (chosen.length < COUNT && cands.length) {
    let best = null, bs = -1;
    for (const c of cands) {
      const sigD = chosen.length ? Math.min(...chosen.map((o) => o.p.distanceTo(c.p))) : 400;
      const score = Math.min(sigD, c.stD * 1.6);
      if (score > bs) { bs = score; best = c; }
    }
    if (!best || bs < 110) break;
    chosen.push(best);
  }
  return chosen;
}

export function createSignals({ scene, stations, state, hud, sfx, sparkles, level }) {
  const quiz = createQuiz({ sfx });
  const board = puzzleBoard();
  const RED_ON = 0xff2a2a, GREEN_ON = 0x35e04a;

  const signals = placeSignals(stations).map((c) => {
    const { p, t } = sampleAt(c.edge, c.s);
    const r = rightOf(t);
    const base = p.clone().addScaledVector(r, 3.3);
    const g = new THREE.Group();
    g.position.copy(base);
    g.rotation.y = Math.atan2(-t.x, -t.z); // a lámpák a közeledő vonat felé néznek (+z)
    scene.add(g);
    add(g, new THREE.CylinderGeometry(0.14, 0.18, 4.6, 10), mat(0x3a3f4a), 0, 2.3, 0);
    add(g, new THREE.BoxGeometry(0.9, 1.7, 0.6), mat(0x22262e), 0, 4.9, 0);
    const lamp = (y, color) => {
      const m = new THREE.MeshStandardMaterial({ color: 0x2a2a2a, emissive: color, emissiveIntensity: 0, roughness: 0.3 });
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 10), m);
      l.position.set(0, y, 0.25);
      g.add(l);
      add(g, new THREE.BoxGeometry(0.7, 0.08, 0.4), mat(0x111111), 0, y + 0.34, 0.45); // napellenző
      return m;
    };
    const red = lamp(5.3, RED_ON), green = lamp(4.5, GREEN_ON);
    const q = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial({ map: board }));
    q.position.set(0, 3.2, 0.2);
    g.add(q);
    return { edge: c.edge, s: c.s, group: g, red, green, q, state: 'red', cool: 0, lastD: Infinity, warned: false };
  });

  function setLight(sig, on) {
    sig.state = on;
    const isRed = on === 'red';
    sig.red.emissiveIntensity = isRed ? 2.2 : 0;
    sig.green.emissiveIntensity = isRed ? 0 : 2.2;
    sig.q.visible = isRed;
  }
  signals.forEach((s) => setLight(s, 'red'));

  let firstTip = true;
  function solved(sig, first) {
    state.quiz = false;
    setLight(sig, 'green');
    sig.cool = COOLDOWN;
    const pts = first ? 10 : 5;
    state.points += pts;
    state.puzzles = (state.puzzles || 0) + 1;
    sfx.star();
    const pos = sig.group.position.clone().add(new THREE.Vector3(0, 5, 0));
    sparkles.burst(pos, 26, 9, { life: 1, s0: 1.1, s1: 0.2 });
    hud.floatText(`+${pts} 🧩`, pos);
    hud.toast('🟢 Zöld a jelző, mehetsz! Nyomd a GÁZT ▲', 3, true);
  }

  // Visszaadja a kijelzendő tippet (vagy null-t).
  function update(dt, { segs, time }) {
    let hint = null;
    for (const sig of signals) {
      sig.q.rotation.y = Math.sin(time * 2) * 0.25;
      if (sig.state === 'green') {
        sig.cool -= dt;
        if (sig.cool <= 0 && distAhead(segs, sig.edge, sig.s) > 120) setLight(sig, 'red');
        sig.lastD = Infinity;
        continue;
      }
      const d = distAhead(segs, sig.edge, sig.s);
      if (sig.state === 'quiz') return null;
      // áthaladt a piroson
      if (d === Infinity && sig.lastD < 10) {
        setLight(sig, 'green');
        sig.cool = 30;
        hud.toast('Hoppá, átmentél a piroson! 🚦 Legközelebb állj meg előtte.', 3.5, true);
      }
      sig.lastD = d;
      if (d === Infinity || d > 160) { if (d > 300) sig.warned = false; continue; }
      if (!sig.warned) {
        sig.warned = true;
        if (firstTip) {
          firstTip = false;
          hud.toast('🚦 Piros jelző! Állj meg előtte – egy feladat vár rád 🧩', 4, true);
        } else hud.toast('🚦 Piros jelző! Állj meg előtte 🧩', 2.5, true);
        sfx.bell();
      }
      const inZone = d > 0.5 && d < STOP_ZONE;
      if (inZone && state.speed < 0.4 && state.rev < 0.4 && !quiz.active) {
        setLight(sig, 'red');
        sig.state = 'quiz';
        state.quiz = true;
        hud.hint(null);
        quiz.open(makePuzzle(level, stations), (first) => solved(sig, first));
        return null;
      }
      if (!hint) hint = inZone
        ? { text: '🚦 Állj meg itt! Fékezz ▼', color: '#e53935' }
        : { text: `🚦 Piros jelző: állj meg előtte! (${Math.round(d)} m)`, color: '#e53935' };
    }
    return hint;
  }

  return { update, signals };
}
