import * as THREE from 'three';
import { PAL } from './colors.js';
import { MAPS } from './maps.js';
import { CONFIG, COASTER, EXTREME } from './config.js';

// ---------------------------------------------------------------
// Sínhálózat: irányított gráf a választott pályából (maps.js).
// Hullámvasút módban dombok (az állomásoknál és csomópontoknál sík),
// a „bump” hidat emel egy élen; extrém módban függőleges hurkok is vannak.
// Minden pontnak van „fel” iránya (ups): a hurokban ez a hurok közepe felé mutat.
// ---------------------------------------------------------------
const STEP = 0.5;   // végső mintavételezés (m, térbeli hossz szerint)
const DENSE = 0.25; // alaprajz sűrű mintavétele
const smooth = THREE.MathUtils.smoothstep;

export const MAP = MAPS[CONFIG.map] || MAPS.volgy;

export const nodes = {};
for (const [k, n] of Object.entries(MAP.nodes)) nodes[k] = { out: [...n.out], sel: n.sel };
export const edges = {};

// 1) vízszintes alaprajz
const plan = {};
for (const [id, d] of Object.entries(MAP.defs)) {
  const curve = new THREE.CatmullRomCurve3(d.pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  curve.arcLengthDivisions = 3000;
  plan[id] = { d, pts: curve.getSpacedPoints(Math.ceil(curve.getLength() / DENSE)) };
}

// 2) sík helyek: állomások, csomópontok, a híd alatti kereszteződés
const flatSpots = [];
for (const st of MAP.stations) {
  const pl = plan[st.edge].pts;
  const a = pl[Math.round(st.frac * (pl.length - 1))];
  st.anchor = a.clone();
  flatSpots.push({ x: a.x, z: a.z, r: 32 });
}
for (const n of Object.values(MAP.nodes)) {
  const a = plan[n.out[0]].pts[0];
  flatSpots.push({ x: a.x, z: a.z, r: 22 });
}
for (const b of MAP.bumps) flatSpots.push({ x: b.x, z: b.z, r: b.r }); // a híd rámpáján nincs domb

// 2b) hurkok (extrém mód): a legegyenesebb, sík helyektől távoli pontokra
const LOOP_R = 9, LOOP_SHIFT = 4.2, LOOP_BLEND = 45;
const loopAt = {}; // él → az alaprajz pontjának indexe, ahol a hurok kezdődik
if (EXTREME) {
  const cands = [];
  const k25 = Math.round(25 / DENSE), kHead = Math.round(60 / DENSE), kTail = Math.round(90 / DENSE);
  for (const [id, pl] of Object.entries(plan)) {
    const P = pl.pts;
    let best = null;
    for (let i = kHead; i < P.length - kTail; i += 8) {
      const p = P[i];
      if (flatSpots.some((f) => Math.hypot(p.x - f.x, p.z - f.z) < f.r + 30)) continue;
      const d1 = P[i].clone().sub(P[i - k25]).normalize(), d2 = P[i + k25].clone().sub(P[i]).normalize();
      const d3 = P[i + 2 * k25].clone().sub(P[i + k25]).normalize();
      const bend = Math.acos(THREE.MathUtils.clamp(d1.dot(d2), -1, 1)) + Math.acos(THREE.MathUtils.clamp(d2.dot(d3), -1, 1));
      if (bend < 0.35 && (!best || bend < best.bend)) best = { id, i, bend };
    }
    if (best) cands.push(best);
  }
  cands.sort((a, b) => a.bend - b.bend);
  for (const c of cands.slice(0, MAP.loops ?? 1)) {
    loopAt[c.id] = c.i;
    const p = plan[c.id].pts[c.i];
    flatSpots.push({ x: p.x, z: p.z, r: 40 + LOOP_BLEND }); // a hurok körül és utána nincs domb
  }
}

// 2c) alagutak (a hurkok után, hogy azok helyét ne foglalják el): hosszú, enyhén kanyarodó szakaszok, ahol a hegy nem takar
// el más sínt, állomást vagy a tavat. Az alagút és a bevágás sík.
export const TUN_LEN = 72, TUN_CUT = 32;
const TUN_MARGIN = 10;
const tunnelPlan = [];
{
  const others = [];
  for (const [id, pl] of Object.entries(plan)) for (let i = 0; i < pl.pts.length; i += 8) others.push({ id, i, p: pl.pts[i] });
  const kLen = Math.round(TUN_LEN / DENSE), kCut = Math.round(TUN_CUT / DENSE), kM = Math.round(TUN_MARGIN / DENSE), k10 = Math.round(10 / DENSE);
  const cands = [];
  for (const [id, pl] of Object.entries(plan)) {
    const P = pl.pts;
    for (let i0 = kCut + kM; i0 + kLen + kCut + kM < P.length; i0 += 20) {
      const a = i0 - kCut, b = i0 + kLen + kCut;
      let maxTurn = 0;
      for (let i = a; i + 2 * k10 <= b; i += k10) {
        const d1 = P[i + k10].clone().sub(P[i]).normalize(), d2 = P[i + 2 * k10].clone().sub(P[i + k10]).normalize();
        maxTurn = Math.max(maxTurn, Math.acos(THREE.MathUtils.clamp(d1.dot(d2), -1, 1)));
      }
      const minR = 10 / Math.max(maxTurn, 1e-4);
      if (minR < 50) continue;
      let clear = 60, ok = true;
      for (let i = a; i <= b && ok; i += 8) {
        const p = P[i];
        if (flatSpots.some((f) => Math.hypot(p.x - f.x, p.z - f.z) < f.r + 14)) ok = false;
        clear = Math.min(clear, Math.hypot(p.x - MAP.lake.x, p.z - MAP.lake.z) - MAP.lake.r);
        for (const q of others) {
          if (q.id === id && q.i > a - 200 && q.i < b + 200) continue;
          clear = Math.min(clear, Math.hypot(p.x - q.p.x, p.z - q.p.z));
        }
        if (clear < 24) ok = false;
      }
      if (ok) cands.push({ id, i0, i1: i0 + kLen, score: clear + Math.min(minR, 200) * 0.04, W: Math.min(28, clear - 5, minR * 0.55) });
    }
  }
  cands.sort((x, y) => y.score - x.score);
  for (const c of cands) {
    if (tunnelPlan.length >= (MAP.tunnels ?? 1)) break;
    const p = plan[c.id].pts[(c.i0 + c.i1) >> 1];
    if (tunnelPlan.some((t) => t.id === c.id || plan[t.id].pts[(t.i0 + t.i1) >> 1].distanceTo(p) < 150)) continue;
    tunnelPlan.push(c);
  }
  for (const t of tunnelPlan) {
    const P = plan[t.id].pts;
    for (let i = t.i0 - kCut - 20; i <= t.i1 + kCut + 20; i += 20) flatSpots.push({ x: P[i].x, z: P[i].z, r: 16 });
  }
}

// 2d) hullámvasút módban sík megállóhely a feladatos jelzőlámpáknak (signals.js),
// a többi sík helytől (állomás, csomópont, alagút, hurok) a lehető legtávolabb
if (COASTER && CONFIG.task !== 'ki') {
  const kEnd = Math.round(60 / DENSE), placed = [];
  for (let n = 0; n < 3; n++) {
    let best = null, bd = 0;
    for (const pl of Object.values(plan)) {
      for (let i = kEnd; i < pl.pts.length - kEnd; i += 16) {
        const p = pl.pts[i];
        let d = Infinity;
        for (const f of flatSpots) d = Math.min(d, Math.hypot(p.x - f.x, p.z - f.z) - f.r);
        for (const q of placed) d = Math.min(d, Math.hypot(p.x - q.x, p.z - q.z) - 60);
        if (d > bd) { bd = d; best = p; }
      }
    }
    if (!best || bd < 40) break;
    placed.push(best);
    flatSpots.push({ x: best.x, z: best.z, r: 48 });
  }
}

// Dombsor: az él mentén a sík helyek (állomás, csomópont, híd alatti
// kereszteződés) közötti szabad szakaszokon egész számú, sima hullám.
// A magasságot a hullámhossz korlátozza, így az emelkedő legfeljebb ~30% (extrém: 36%).
const HILL_H = EXTREME ? 18 : 14, HILL_LEN = 150, MAX_GRADE = EXTREME ? 0.36 : 0.3;
const isFlat = (p) => flatSpots.some((f) => Math.hypot(p.x - f.x, p.z - f.z) < f.r);
function hillProfile(pts) {
  const h = new Array(pts.length).fill(0);
  let i = 0;
  while (i < pts.length) {
    if (isFlat(pts[i])) { i++; continue; }
    let j = i;
    while (j + 1 < pts.length && !isFlat(pts[j + 1])) j++;
    const L = (j - i) * DENSE;
    if (L >= 50) {
      const waves = Math.max(1, Math.round(L / HILL_LEN));
      const lam = L / waves;
      const A = Math.min(HILL_H, (MAX_GRADE * lam) / Math.PI);
      for (let k = i; k <= j; k++) h[k] = A * (0.5 - 0.5 * Math.cos((2 * Math.PI * (k - i) * DENSE) / lam));
    }
    i = j + 1;
  }
  return h;
}
function bumpHeight(id, x, z) {
  let h = 0;
  for (const b of MAP.bumps) if (b.edge === id) h += b.h * (1 - smooth(Math.hypot(x - b.x, z - b.z), b.r * 0.35, b.r));
  return h;
}

// 3) magasságok
for (const pl of Object.values(plan)) pl.base = COASTER ? hillProfile(pl.pts) : pl.pts.map(() => 0);

// 4) térbeli görbe (a hurok beillesztésével) és egyenletes újramintavételezés
const UP = new THREE.Vector3(0, 1, 0);
const defaultUp = (t) => UP.clone().addScaledVector(t, -t.y).normalize(); // merőleges a sínre, oldalra nem dől
export const LOOPS = [];
for (const [id, pl] of Object.entries(plan)) {
  const base = pl.pts.map((p, i) => new THREE.Vector3(p.x, pl.base[i] + (COASTER ? bumpHeight(id, p.x, p.z) : 0), p.z));
  const p3 = [], up3 = [];
  const iL = loopAt[id];
  if (iL === undefined) {
    for (const p of base) { p3.push(p); up3.push(null); }
  } else {
    for (let i = 0; i <= iL; i++) { p3.push(base[i]); up3.push(null); }
    const P = base[iL];
    const d = pl.pts[iL + 1].clone().sub(pl.pts[iL - 1]).setY(0).normalize();
    const right = new THREE.Vector3(-d.z, 0, d.x);
    const steps = Math.ceil((2 * Math.PI * LOOP_R) / DENSE);
    for (let k = 1; k <= steps; k++) {
      const th = (2 * Math.PI * k) / steps, sh = (LOOP_SHIFT * k) / steps;
      const pos = P.clone().addScaledVector(d, LOOP_R * Math.sin(th)).addScaledVector(UP, LOOP_R * (1 - Math.cos(th))).addScaledVector(right, sh);
      const center = P.clone().addScaledVector(UP, LOOP_R).addScaledVector(right, sh);
      p3.push(pos);
      up3.push(center.sub(pos).normalize());
    }
    // a hurok után oldalra tolva folytatódik, majd simán visszatér az eredeti vonalra
    for (let i = iL + 1; i < base.length; i++) {
      const off = LOOP_SHIFT * (1 - smooth((i - iL) * DENSE, 0, LOOP_BLEND));
      const a = pl.pts[Math.max(0, i - 1)], c = pl.pts[Math.min(base.length - 1, i + 1)];
      const t = c.clone().sub(a).setY(0).normalize();
      p3.push(base[i].clone().add(new THREE.Vector3(-t.z, 0, t.x).multiplyScalar(off)));
      up3.push(null);
    }
  }
  const cum = [0];
  for (let i = 1; i < p3.length; i++) cum.push(cum[i - 1] + p3[i].distanceTo(p3[i - 1]));
  const length = cum[cum.length - 1];
  const n = Math.ceil(length / STEP), step = length / n;
  const pts = [], upsRaw = [];
  for (let i = 0, j = 0; i <= n; i++) {
    const sv = i * step;
    while (j < cum.length - 2 && cum[j + 1] < sv) j++;
    const k = THREE.MathUtils.clamp((sv - cum[j]) / ((cum[j + 1] - cum[j]) || 1), 0, 1);
    pts.push(p3[j].clone().lerp(p3[j + 1], k));
    const ua = up3[j], ub = up3[j + 1];
    upsRaw.push(ua && ub ? ua.clone().lerp(ub, k).normalize() : (ua || ub) && (k < 0.5 ? ua : ub) ? (k < 0.5 ? ua : ub).clone() : null);
  }
  const tans = pts.map((p, i) => pts[Math.min(n, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize());
  const ups = upsRaw.map((u, i) => (u ? u.addScaledVector(tans[i], -u.dot(tans[i])).normalize() : defaultUp(tans[i])));
  edges[id] = { id, from: pl.d.from, to: pl.d.to, length, n, step, pts, tans, ups };
  if (iL !== undefined) {
    const s0 = upsRaw.findIndex((u) => u) * step;
    let last = upsRaw.length - 1;
    while (last > 0 && !upsRaw[last]) last--;
    const s1 = last * step;
    const P = base[iL], d = pl.pts[iL + 1].clone().sub(pl.pts[iL - 1]).setY(0).normalize();
    const right = new THREE.Vector3(-d.z, 0, d.x);
    LOOPS.push({ edge: edges[id], s0, s1, r: LOOP_R, dir: d, right, center: P.clone().addScaledVector(UP, LOOP_R).addScaledVector(right, LOOP_SHIFT / 2) });
  }
}

// Alagutak helye a végső éleken (s0 = bejárat, s1 = kijárat)
const nearestS = (e, q) => {
  let best = 0, bd = Infinity;
  e.pts.forEach((p, i) => { const d = (p.x - q.x) ** 2 + (p.z - q.z) ** 2; if (d < bd) { bd = d; best = i; } });
  return best * e.step;
};
export const TUNNELS = tunnelPlan.map((t) => {
  const e = edges[t.id], P = plan[t.id].pts;
  return { edge: e, s0: nearestS(e, P[t.i0]), s1: nearestS(e, P[t.i1]), W: t.W };
});

// 0..1: mennyire van a hely (él + távolság) egy alagútban; a széleken
// „ramp” méteren át lágyan csökken (kamera- és fényátmenethez).
export function tunnelFactor(edge, s, ramp = 30) {
  for (const T of TUNNELS) {
    if (T.edge !== edge) continue;
    const d = Math.max(T.s0 - s, s - T.s1, 0);
    if (d < ramp) return 1 - smooth(d, 0, ramp);
  }
  return 0;
}
export const inTunnel = (edge, s, pad = 0) => TUNNELS.some((T) => T.edge === edge && s > T.s0 - pad && s < T.s1 + pad);

// Hurok: 1 benne, előtte „before”, utána „after” méteren át lágyan csökken.
export function loopFactor(edge, s, before = 28, after = 45) {
  for (const L of LOOPS) {
    if (L.edge !== edge) continue;
    if (s < L.s0 - before || s > L.s1 + after) continue;
    if (s < L.s0) return 1 - smooth(L.s0 - s, 0, before);
    if (s > L.s1) return 1 - smooth(s - L.s1, 0, after);
    return 1;
  }
  return 0;
}

// 5) állomások helye a végső éleken
export const STATION_SPOTS = MAP.stations.map((st) => {
  const e = edges[st.edge];
  let best = 0, bd = Infinity;
  e.pts.forEach((p, i) => {
    const d = (p.x - st.anchor.x) ** 2 + (p.z - st.anchor.z) ** 2;
    if (d < bd) { bd = d; best = i; }
  });
  return { ...st, edge: e, s: best * e.step };
});

// Jobbra mutató irány. „Fel” iránnyal (u) a hurokban is helyes: t × u.
export const rightOf = (t, u = null) => {
  const v = u ? new THREE.Vector3().crossVectors(t, u) : new THREE.Vector3(-t.z, 0, t.x);
  return v.lengthSq() > 0 ? v.normalize() : v;
};

// Elforgatás: előre (+z) = t, fel (+y) = u, oldalra billenés nélkül.
const _m = new THREE.Matrix4(), _x = new THREE.Vector3();
export function orientQuat(q, t, u) {
  _x.crossVectors(u, t).normalize();
  _m.makeBasis(_x, u, t);
  return q.setFromRotationMatrix(_m);
}

export function sampleAt(e, s) {
  const f = THREE.MathUtils.clamp(s / e.step, 0, e.n);
  const i = Math.min(Math.floor(f), e.n - 1);
  const k = f - i;
  const p = e.pts[i].clone().lerp(e.pts[i + 1], k);
  const t = e.tans[i].clone().lerp(e.tans[i + 1], k).normalize();
  const u = e.ups[i].clone().lerp(e.ups[i + 1], k).normalize();
  return { p, t, u };
}

export function nextEdge(e) {
  const n = nodes[e.to];
  return edges[n.out[n.sel]];
}

// A vonat előtt álló útvonal szakaszai L méter hosszan, a váltók aktuális állása szerint.
export function routeAhead(edge, s, L) {
  const segs = [];
  let off = 0, e = edge, from = s;
  while (off < L && segs.length < 20) {
    const to = Math.min(e.length, from + (L - off));
    segs.push({ edge: e, from, to, offset: off });
    off += to - from;
    e = nextEdge(e);
    from = 0;
  }
  return segs;
}

export function distAhead(segs, edge, s) {
  for (const g of segs) if (g.edge === edge && s >= g.from && s <= g.to) return g.offset + s - g.from;
  return Infinity;
}

export function nextSwitch(edge, s) {
  let dist = edge.length - s, e = edge;
  for (let i = 0; i < 8; i++) {
    const node = nodes[e.to];
    if (node.out.length > 1) return { node, dist };
    e = edges[node.out[node.sel]];
    dist += e.length;
  }
  return null;
}

// Csomópontok helye, iránya, és melyik kimenet a bal / jobb.
for (const [k, node] of Object.entries(nodes)) {
  const e0 = edges[node.out[0]];
  node.id = k;
  node.pos = e0.pts[0].clone();
  node.dir = e0.tans[0].clone();
  if (node.out.length > 1) {
    const side = node.out.map((id) => {
      const e = edges[id];
      const v = sampleAt(e, Math.min(40, e.length * 0.3)).p.sub(node.pos);
      return node.dir.x * v.z - node.dir.z * v.x; // > 0 → jobbra
    });
    node.rightIdx = side[0] > side[1] ? 0 : 1;
    node.leftIdx = 1 - node.rightIdx;
  }
}

// ---- Gyors távolság a sínektől (rács alapú) -----------------------
const CELL = 10;
const grid = new Map();
const key = (cx, cz) => (cx + 1000) * 4000 + (cz + 1000);
for (const e of Object.values(edges)) {
  for (let i = 0; i <= e.n; i += 2) {
    const p = e.pts[i];
    const k = key(Math.floor(p.x / CELL), Math.floor(p.z / CELL));
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(p);
  }
}
// Van-e talajszinten futó sín a pont közelében (ide nem kerülhet pillér)?
function nearLowTrack(x, z, r) {
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    const arr = grid.get(key(cx + dx, cz + dz));
    if (arr) for (const p of arr) if (p.y < 1 && (p.x - x) ** 2 + (p.z - z) ** 2 < r * r) return true;
  }
  return false;
}

export function trackDistance(x, z, maxR = 30) {
  const r = Math.ceil(maxR / CELL);
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
  let best = maxR * maxR, found = false;
  for (let dx = -r; dx <= r; dx++) {
    for (let dz = -r; dz <= r; dz++) {
      const arr = grid.get(key(cx + dx, cz + dz));
      if (!arr) continue;
      for (const p of arr) {
        const d2 = (p.x - x) ** 2 + (p.z - z) ** 2;
        if (d2 < best) { best = d2; found = true; }
      }
    }
  }
  return found ? Math.sqrt(best) : Infinity;
}

// ---- Megjelenítés --------------------------------------------------
function ribbon(e, half, y) {
  const pos = [], idx = [];
  for (let i = 0; i <= e.n; i++) {
    const p = e.pts[i], u = e.ups[i], r = rightOf(e.tans[i], u);
    const c = p.clone().addScaledVector(u, y);
    pos.push(c.x - r.x * half, c.y - r.y * half, c.z - r.z * half, c.x + r.x * half, c.y + r.y * half, c.z + r.z * half);
    if (i < e.n) {
      const a = 2 * i, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function buildTrack(scene) {
  const ballastMat = new THREE.MeshStandardMaterial({ color: 0xa89a86, roughness: 1, side: THREE.DoubleSide });
  const sleepers = [], rails = [];
  for (const e of Object.values(edges)) {
    const m = new THREE.Mesh(ribbon(e, 1.8, 0.05), ballastMat);
    m.receiveShadow = true;
    scene.add(m);
    for (let s = 0.6; s < e.length; s += 1.2) sleepers.push(sampleAt(e, s));
    for (let i = 0; i < e.n; i++) {
      const a = e.pts[i], b = e.pts[i + 1];
      const t = b.clone().sub(a);
      const len = t.length();
      t.normalize();
      const u = e.ups[i].clone().add(e.ups[i + 1]);
      u.addScaledVector(t, -u.dot(t)).normalize();
      const r = rightOf(t, u);
      const mid = a.clone().add(b).multiplyScalar(0.5);
      for (const side of [-0.75, 0.75]) rails.push({ p: mid.clone().addScaledVector(r, side), t, u, len });
    }
  }

  const Y = new THREE.Vector3(0, 1, 0);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);

  const sleeperMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(2.6, 0.16, 0.42),
    new THREE.MeshStandardMaterial({ color: 0x7a5232, roughness: 1 }), sleepers.length);
  sleepers.forEach(({ p, t, u }, i) => {
    orientQuat(q, t, u);
    m4.compose(p.clone().addScaledVector(u, 0.13), q, one);
    sleeperMesh.setMatrixAt(i, m4);
  });
  sleeperMesh.receiveShadow = true;
  scene.add(sleeperMesh);

  const railMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.14, 0.18, 1),
    new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.4, metalness: 0.6 }), rails.length);
  rails.forEach(({ p, t, u, len }, i) => {
    orientQuat(q, t, u);
    m4.compose(p.clone().addScaledVector(u, 0.3), q, new THREE.Vector3(1, 1, len * 1.08));
    railMesh.setMatrixAt(i, m4);
  });
  scene.add(railMesh);

  // Hullámvasút: pillérpárok és keresztgerendák a magas szakaszok alatt
  if (!COASTER) return;
  const spots = [];
  for (const e of Object.values(edges)) {
    for (let sv = 3; sv < e.length; sv += 6) {
      const smp = sampleAt(e, sv);
      if (smp.p.y > 1.2 && smp.u.y > 0.85 && !nearLowTrack(smp.p.x, smp.p.z, 4.5)) spots.push(smp);
    }
  }
  buildLoopLegs(scene);
  if (!spots.length) return;
  const pillarGeo = new THREE.BoxGeometry(0.45, 1, 0.45).translate(0, 0.5, 0);
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0xe8e2d6, roughness: 0.8, flatShading: true });
  const pillars = new THREE.InstancedMesh(pillarGeo, pillarMat, spots.length * 2);
  const beams = new THREE.InstancedMesh(new THREE.BoxGeometry(3.4, 0.4, 0.6), new THREE.MeshStandardMaterial({ color: PAL.orange, flatShading: true }), spots.length);
  spots.forEach(({ p, t }, i) => {
    const r = rightOf(t);
    q.setFromAxisAngle(Y, Math.atan2(t.x, t.z));
    for (const [k, side] of [[0, -1.3], [1, 1.3]]) {
      m4.compose(new THREE.Vector3(p.x + r.x * side, 0, p.z + r.z * side), q, new THREE.Vector3(1, Math.max(0.1, p.y - 0.15), 1));
      pillars.setMatrixAt(i * 2 + k, m4);
    }
    m4.compose(new THREE.Vector3(p.x, p.y - 0.2, p.z), q, one);
    beams.setMatrixAt(i, m4);
  });
  for (const m of [pillars, beams]) { m.castShadow = true; m.receiveShadow = true; scene.add(m); }
}

// ---- Váltójelző táblák -------------------------------------------
function arrowTexture(dir) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#ffc62e';
  g.beginPath(); g.arc(64, 64, 58, 0, Math.PI * 2); g.fill();
  g.lineWidth = 8; g.strokeStyle = '#1d3f8a'; g.stroke();
  const pts = [[22, 64], [62, 26], [62, 48], [104, 48], [104, 80], [62, 80], [62, 102]];
  g.fillStyle = '#1d3f8a';
  g.beginPath();
  pts.forEach(([x, y], i) => {
    const xx = dir < 0 ? x : 128 - x;
    i ? g.lineTo(xx, y) : g.moveTo(xx, y);
  });
  g.closePath(); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const TEX = { left: null, right: null };

export function buildSwitchSigns(scene) {
  TEX.left = arrowTexture(-1);
  TEX.right = arrowTexture(1);
  for (const node of Object.values(nodes)) {
    if (node.out.length < 2) continue;
    const r = rightOf(node.dir);
    const base = node.pos.clone().addScaledVector(node.dir, -8).addScaledVector(r, 3.4);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.4, 8),
      new THREE.MeshStandardMaterial({ color: PAL.blueDark }));
    pole.position.set(base.x, 1.7, base.z);
    pole.castShadow = true;
    scene.add(pole);
    const board = new THREE.Mesh(new THREE.CircleGeometry(0.95, 24), new THREE.MeshBasicMaterial({ map: TEX.left }));
    board.position.set(base.x, 3.6, base.z);
    board.lookAt(base.x - node.dir.x * 10, 3.6, base.z - node.dir.z * 10);
    scene.add(board);
    node.board = board;
    updateSwitchSign(node);
  }
}

export function updateSwitchSign(node) {
  if (!node.board) return;
  node.board.material.map = node.sel === node.leftIdx ? TEX.left : TEX.right;
  node.board.material.needsUpdate = true;
}

// A hurok két oldalán egy-egy vastag narancs láb tartja a pályát.
function buildLoopLegs(scene) {
  const legMat = new THREE.MeshStandardMaterial({ color: PAL.orange, flatShading: true });
  for (const L of LOOPS) {
    const e = L.edge;
    for (let i = 1; i <= e.n; i++) {
      const a = e.ups[i - 1].y, b = e.ups[i].y;
      if ((a > 0) === (b > 0) || e.ups[i].y > 0.97) continue; // ahol a „fel” irány vízszintes: a hurok oldala
      const p = e.pts[i], out = e.ups[i].clone().setY(0).normalize().negate();
      const foot = p.clone().addScaledVector(out, 0.9);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.8, p.y, 0.8), legMat);
      leg.position.set(foot.x, p.y / 2, foot.z);
      leg.castShadow = true;
      scene.add(leg);
    }
  }
}
