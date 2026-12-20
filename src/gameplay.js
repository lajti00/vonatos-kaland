import * as THREE from 'three';
import { edges, sampleAt, distAhead, rightOf, LOOPS, inTunnel } from './track.js';
import { makeCow, makeSheep, makeRock, starGeometry } from './models.js';
import { makeStationPuzzle } from './puzzles.js';
import { progress } from './progress.js';
import { MOBILE } from './quality.js';

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const TYPE_NAME = { cow: 'Tehén', sheep: 'Bárány', rock: 'Kő' };

export function createGameplay({ scene, stations, state, hud, sfx, sparkles, quiz, level = 0 }) {
  // ================= UTASOK =================
  function refresh(st) {
    st.people.forEach((p, i) => {
      const w = st.waiting[i];
      p.group.visible = !!w;
      if (w) p.setColor(w.color);
    });
  }
  function spawnPassenger(st) {
    if (st.waiting.length >= st.people.length) return;
    st.waiting.push(pick(stations.filter((x) => x !== st)));
    refresh(st);
  }
  stations.forEach((st) => { spawnPassenger(st); spawnPassenger(st); });
  spawnPassenger(stations[0]);

  const visited = new Set();
  let tourDone = false;
  let paxTimer = 6, docked = null, xferT = 0, dockDone = false, firstDock = true;

  function transferOne(st) {
    const idx = state.onboard.findIndex((d) => d === st);
    const spot = st.group.localToWorld(new THREE.Vector3(0.4, 2.5, 0));
    if (idx >= 0) {
      state.onboard.splice(idx, 1);
      state.points += 10;
      state.onboardDirty = true;
      progress.add('delivered');
      sfx.coin();
      hud.floatText('+10 🪙', spot);
      return true;
    }
    if (st.waiting.length && state.onboard.length < state.cap) {
      state.onboard.push(st.waiting.shift());
      state.onboardDirty = true;
      refresh(st);
      sfx.pop();
      return true;
    }
    return false;
  }

  // A kalauz kérdése az állomáson: a vonat már elindult egyszer, és ezen az
  // állomáson nem volt feladat az elmúlt percben.
  const STATION_COOL = 60;
  function stationQuiz(st) {
    if (!quiz || quiz.active || state.maxTraveled < 40 || (st.quizCool ?? 0) > 0) return;
    state.quiz = true;
    hud.hint(null);
    quiz.open(makeStationPuzzle(level, { station: st, onboard: state.onboard, cap: state.cap, stations }), (first) => {
      state.quiz = false;
      st.quizCool = STATION_COOL;
      const pts = first ? 10 : 5;
      state.points += pts;
      state.puzzles = (state.puzzles || 0) + 1;
      progress.puzzle(first);
      sfx.star();
      const pos = st.group.localToWorld(new THREE.Vector3(0, 5, 0));
      sparkles.burst(pos, 26, 9, { life: 1, s0: 1.1, s1: 0.2 });
      hud.floatText(`+${pts} 🧩`, pos);
    });
  }

  function updatePassengers(dt, time, segs, signalHint) {
    for (const s of stations) if (s.quizCool > 0) s.quizCool -= dt;
    paxTimer -= dt;
    if (paxTimer <= 0) { paxTimer = 5 + Math.random() * 4; spawnPassenger(pick(stations)); }

    for (const st of stations) {
      st.people.forEach((p, i) => {
        const excited = docked === st ? 0.25 : 0.06;
        p.group.position.y = 0.9 + Math.abs(Math.sin(time * (docked === st ? 8 : 3) + i * 1.7)) * excited;
      });
    }

    const st = stations.find((x) => x.edge === state.edge && Math.abs(state.s - x.s) < 11);
    if (st && state.speed < 0.4 && state.rev < 0.4) {
      if (docked !== st) {
        docked = st; xferT = 0.5; dockDone = false;
        // körutazás: ebben a játékban minden állomáson megállt
        visited.add(st);
        if (visited.size === stations.length && !tourDone) { tourDone = true; progress.add('tours'); }
        sfx.bell();
        hud.setStation(st);
        stationQuiz(st);
      }
      if (state.quiz) return; // előbb a kalauz kérdése, utána a le- és felszállás
      xferT -= dt;
      if (xferT <= 0) {
        xferT = 0.45;
        if (!transferOne(st) && !dockDone) {
          dockDone = true;
          if (firstDock && state.onboard.length) {
            firstDock = false;
            hud.toast('Az utas ruhájának színe = az állomás színe 🎨', 3.5);
            hud.toast('Mehetünk! Nyomd a GÁZT ▲', 3);
          } else hud.toast('Mehetünk! 🚂', 2);
        }
      }
    } else if (!st && docked) {
      docked = null;
      hud.setStation(null);
    }

    // közelgő állomás jelzése
    let hint = null;
    if (!docked) {
      for (const s of stations) {
        const d = distAhead(segs, s.edge, s.s);
        if (d > 11 && d < 110) {
          const getOff = state.onboard.some((x) => x === s);
          const getOn = s.waiting.length > 0 && state.onboard.length < state.cap;
          if (getOff || getOn) { hint = { text: MOBILE ? `🚉 ${s.name} · ${Math.round(d)} m` : `🚉 ${s.name}: állj meg itt! (${Math.round(d)} m)`, color: s.color }; break; }
        }
      }
    }
    hud.hint(signalHint || hint);
  }

  // ================= CSILLAGOK =================
  const starGeo = starGeometry();
  const starMat = new THREE.MeshStandardMaterial({ color: 0xffd21f, emissive: 0x996a00, roughness: 0.4, metalness: 0.2, flatShading: true });
  const stars = [];
  for (const e of Object.values(edges)) {
    for (let s = 20 + Math.random() * 10; s < e.length - 8; s += 26 + Math.random() * 20) {
      if (stations.some((st) => st.edge === e && Math.abs(st.s - s) < 18)) continue;
      const { p, u } = sampleAt(e, s);
      if (u.y < 0.85 || LOOPS.some((L) => L.edge === e && s > L.s0 - 5 && s < L.s1 + 5)) continue; // a hurokba nem kerül csillag
      const m = new THREE.Mesh(starGeo, starMat);
      m.position.set(p.x, p.y + 2.6, p.z);
      m.castShadow = true;
      scene.add(m);
      stars.push({ mesh: m, active: true, respawn: 0, phase: Math.random() * 6, baseY: p.y + 2.6 });
    }
  }

  function updateStars(dt, time, front) {
    for (const st of stars) {
      st.mesh.rotation.y += dt * 2.5;
      st.mesh.position.y = st.baseY + Math.sin(time * 2 + st.phase) * 0.25;
      if (st.active) {
        const dx = st.mesh.position.x - front.x, dz = st.mesh.position.z - front.z;
        if (dx * dx + dz * dz < 3.3 * 3.3 && Math.abs(st.baseY - 2.6 - front.y) < 3) {
          st.active = false;
          st.mesh.visible = false;
          st.respawn = 30;
          state.stars++;
          progress.add('stars');
          sfx.star();
          sparkles.burst(st.mesh.position, 14, 7, { life: 0.8, s0: 1, s1: 0.2 });
          hud.floatText('+1 ⭐', st.mesh.position);
        }
      } else {
        st.respawn -= dt;
        if (st.respawn <= 0) { st.active = true; st.mesh.visible = true; }
      }
    }
  }

  // ================= AKADÁLYOK =================
  const obstacles = [];
  let obTimer = 25, lastSegs = [], rockHornMsg = 0;

  const isBlocking = (o) => o.state === 'idle' || (o.state === 'enter' && Math.abs(o.lat) < 2.2 && o.y < 1);

  function spawnObstacle(segs) {
    const d = 110 + Math.random() * 60;
    const seg = segs.find((g) => d >= g.offset && d <= g.offset + (g.to - g.from));
    if (!seg) return;
    const s = seg.from + (d - seg.offset), e = seg.edge;
    if (s < 6 || s > e.length - 6) return;
    if (sampleAt(e, s).p.y > 0.5) return; // magas (hullámvasút) szakaszra nem kerül akadály
    // alagútba és közvetlenül utána, illetve a hurok után nem (onnan nem látszana előre)
    if (inTunnel(e, s, 45) || LOOPS.some((L) => L.edge === e && s > L.s0 - 40 && s < L.s1 + 90)) return;
    if (stations.some((st) => st.edge === e && Math.abs(st.s - s) < 22)) return;
    if (obstacles.some((o) => o.edge === e && Math.abs(o.s - s) < 30)) return;
    const r = Math.random();
    const type = r < 0.45 ? 'cow' : r < 0.8 ? 'sheep' : 'rock';
    const group = type === 'cow' ? makeCow() : type === 'sheep' ? makeSheep() : makeRock();
    const side = Math.random() < 0.5 ? -1 : 1;
    const o = { type, group, edge: e, s, side, lat: type === 'rock' ? 0 : side * 10, y: type === 'rock' ? 16 : 0, vy: 0, state: 'enter', t: 0, age: 0 };
    scene.add(group);
    obstacles.push(o);
  }

  function obPos(o) {
    const { p, t } = sampleAt(o.edge, o.s);
    const r = rightOf(t);
    return { pos: new THREE.Vector3(p.x + r.x * o.lat, p.y + o.y, p.z + r.z * o.lat), r };
  }

  function animalSound(o, delay = 0) {
    setTimeout(() => (o.type === 'cow' ? sfx.moo() : sfx.baa()), delay);
  }

  function horn() {
    let scared = 0, rockNear = false;
    for (const o of obstacles) {
      if (!(isBlocking(o) || o.state === 'enter')) continue;
      const d = distAhead(lastSegs, o.edge, o.s);
      if (d > 70) continue;
      if (o.type === 'rock') { rockNear = true; continue; }
      o.state = 'flee';
      if (o.lat !== 0) o.side = Math.sign(o.lat);
      animalSound(o, 150);
      scared++;
      hud.floatText('Ügyes! +2', obPos(o).pos.add(new THREE.Vector3(0, 3, 0)));
    }
    if (scared) { state.points += 2 * scared; progress.add('shooed', scared); }
    if (rockNear && !scared && rockHornMsg <= 0) {
      rockHornMsg = 4;
      hud.toast('A kő nem fél a dudától — állj meg, és törd szét! ⛏️', 2.5, true);
    }
  }

  function collide(o) {
    const pos = obPos(o).pos;
    if (state.speed > 3) {
      state.speed = 0;
      state.stunned = 1.2;
      state.shake = 0.5;
      state.points = Math.max(0, state.points - 5);
      sfx.crash();
      if (o.type !== 'rock') animalSound(o, 100);
      o.state = 'fly'; o.vy = 9; o.t = 0;
      sparkles.burst(pos.clone().add(new THREE.Vector3(0, 1.5, 0)), 20, 8, { life: 0.9, s0: 1, s1: 0.2 });
      hud.floatText('-5', pos.clone().add(new THREE.Vector3(0, 3, 0)), '#ff5050');
      hud.toast(o.type === 'rock' ? 'Bumm! Legközelebb állj meg a kő előtt, és törd szét ⛏️' : 'Hoppá! Legközelebb dudálj vagy fékezz! 📯', 3, true);
    } else if (o.type === 'rock') {
      // a kő nem tolható el: a vonat megáll előtte
      state.speed = 0;
    } else {
      o.state = 'flee';
      animalSound(o);
      hud.toast('Óvatosan... ügyes! 👍', 2, true);
    }
  }

  function updateObstacles(dt, segs) {
    lastSegs = segs;
    rockHornMsg -= dt;
    obTimer -= dt;
    if (obTimer <= 0) {
      obTimer = 14 + Math.random() * 10;
      if (obstacles.filter((o) => o.state === 'enter' || o.state === 'idle').length < 2) spawnObstacle(segs);
    }

    let nearest = null, nearestD = Infinity;
    rockReady = null;
    for (let i = obstacles.length - 1; i >= 0; i--) {
      const o = obstacles[i];
      o.t += dt; o.age += dt;
      const { pos, r } = obPos(o);
      let remove = false;
      const faceTo = (dir) => o.group.lookAt(pos.x + r.x * dir, pos.y, pos.z + r.z * dir);
      const walkBob = () => { o.group.position.y = pos.y + Math.abs(Math.sin(o.t * 12)) * 0.15; };

      switch (o.state) {
        case 'enter':
          if (o.type === 'rock') {
            o.vy -= 30 * dt; o.y += o.vy * dt;
            if (o.y <= 0) { o.y = 0; o.state = 'idle'; sfx.thud(); }
            o.group.position.copy(pos);
          } else {
            o.lat -= Math.sign(o.lat) * Math.min(Math.abs(o.lat), 2.5 * dt);
            o.group.position.copy(pos);
            faceTo(-o.side);
            walkBob();
            if (Math.abs(o.lat) < 0.05) { o.lat = 0; o.state = 'idle'; }
          }
          break;
        case 'idle':
          o.group.position.copy(pos);
          if (o.type !== 'rock') o.group.rotation.y += Math.sin(o.t * 1.5) * dt * 0.3;
          break;
        case 'flee':
          o.lat += o.side * 6 * dt;
          o.group.position.copy(pos);
          faceTo(o.side);
          walkBob();
          if (Math.abs(o.lat) > 16) remove = true;
          break;
        case 'push':
          o.lat += o.side * 3 * dt;
          o.group.position.copy(pos);
          if (Math.abs(o.lat) > 3.8) { o.state = 'parked'; o.t = 0; }
          break;
        case 'fly':
          o.lat += o.side * 7 * dt;
          o.vy -= 20 * dt; o.y = Math.max(0, o.y + o.vy * dt);
          o.group.position.copy(obPos(o).pos);
          o.group.rotation.x += 8 * dt;
          o.group.rotation.z += 5 * dt;
          if (o.t > 1.6) remove = true;
          break;
        case 'parked':
          if (o.t > 20) remove = true;
          break;
        case 'shatter':
          // a kő darabjai szétgurulnak a sín mellé
          for (const pc of o.pieces) {
            pc.v.y -= 22 * dt;
            pc.m.position.addScaledVector(pc.v, dt);
            if (pc.m.position.y < pos.y + 0.3) { pc.m.position.y = pos.y + 0.3; pc.v.multiplyScalar(0.6); pc.v.y = Math.abs(pc.v.y) * 0.4; }
            pc.m.rotation.x += pc.v.length() * dt;
          }
          if (o.t > 2.5) { for (const pc of o.pieces) scene.remove(pc.m); remove = true; }
          break;
      }
      if (o.age > 100) remove = true;

      if (!remove && isBlocking(o)) {
        const d = distAhead(segs, o.edge, o.s);
        if (d < 4.4) collide(o);
        if (isBlocking(o) && d < nearestD) { nearestD = d; nearest = o; }
      }
      if (remove) { scene.remove(o.group); obstacles.splice(i, 1); }
    }

    // a vonat egy kő előtt áll: szétverhető ⛏️
    if (nearest && nearest.type === 'rock' && nearestD < 24 && state.speed < 0.5 && state.rev < 0.5) rockReady = nearest;
    if (rockReady) {
      hud.warn(`⛏️ Törd szét a követ! (${rockReady.hits || 0}/${ROCK_HITS})`);
    } else if (nearest && nearestD < 90) {
      hud.warn(nearest.type === 'rock'
        ? (MOBILE ? `⚠️ Kő! Állj meg · ${Math.round(nearestD)} m` : `⚠️ Kő a sínen! Állj meg előtte, és törd szét ⛏️ (${Math.round(nearestD)} m)`)
        : (MOBILE ? `⚠️ ${TYPE_NAME[nearest.type]}! Dudálj 📯 · ${Math.round(nearestD)} m` : `⚠️ ${TYPE_NAME[nearest.type]} a sínen! Dudálj 📯 (${Math.round(nearestD)} m)`));
    } else hud.warn(null);
  }

  // ---- Kőtörés: a megállt vonat előtti követ néhány ütéssel szét lehet verni ----
  const ROCK_HITS = 5;
  let rockReady = null;
  function breakRock() {
    const o = rockReady;
    if (!o || o.state !== 'idle') return;
    o.hits = (o.hits || 0) + 1;
    const pos = obPos(o).pos;
    sfx.thud();
    sfx.click();
    sparkles.burst(pos.clone().add(new THREE.Vector3(0, 1.2, 0)), 10, 6, { life: 0.6, s0: 0.8, s1: 0.1 });
    o.group.scale.setScalar(1 - o.hits * 0.08);
    o.group.rotation.y += (Math.random() - 0.5) * 0.4;
    if (o.hits < ROCK_HITS) return;
    // szétesik: darabok repülnek a sín két oldalára
    o.state = 'shatter'; o.t = 0;
    o.group.visible = false;
    o.pieces = [];
    const r = obPos(o).r;
    for (let k = 0; k < 6; k++) {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.35 + Math.random() * 0.3, 0), rockMat);
      m.position.copy(pos).add(new THREE.Vector3(0, 0.8, 0));
      m.castShadow = true;
      scene.add(m);
      const side = k % 2 ? 1 : -1;
      const v = r.clone().multiplyScalar(side * (4 + Math.random() * 4)).add(new THREE.Vector3((Math.random() - 0.5) * 2, 5 + Math.random() * 3, (Math.random() - 0.5) * 2));
      o.pieces.push({ m, v });
    }
    state.points += 3;
    progress.add('rocks');
    sfx.star();
    hud.floatText('+3 ⛏️', pos.clone().add(new THREE.Vector3(0, 3, 0)));
    hud.toast('Szuper, szabad az út! Mehetünk ▲', 2.5, true);
    rockReady = null;
  }
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x8d8d8d, flatShading: true, roughness: 0.9 });

  function update(dt, { segs, front, time, signalHint }) {
    updatePassengers(dt, time, segs, signalHint);
    updateStars(dt, time, front);
    updateObstacles(dt, segs);
  }

  return { update, horn, stars, obstacles, breakRock, get rockReady() { return !!rockReady; } };
}
