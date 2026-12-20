import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { edges, sampleAt, nextEdge, routeAhead, nextSwitch, distAhead, buildTrack, buildSwitchSigns, updateSwitchSign, rightOf, orientQuat, LOOPS, TUNNELS, tunnelFactor, loopFactor } from './track.js';
import { buildTunnels, mountainHeight } from './tunnels.js';
import { buildWorld, LAKE, groundHeight } from './world.js';
import { createLoco, createWagon } from './models.js';
import { Particles } from './effects.js';
import { createHud } from './hud.js';
import { createMinimap } from './minimap.js';
import { createInput } from './input.js';
import { initAudio, sfx } from './audio.js';
import { createGameplay } from './gameplay.js';
import { createSignals } from './signals.js';
import { createQuiz } from './quiz.js';
import { progress, renderAlbum, STICKERS } from './progress.js';
import { PAL } from './colors.js';
import { Q, MOBILE } from './quality.js';
import { COASTER, CONFIG, setConfig } from './config.js';
import { MAPS } from './maps.js';

// ---- Beállítások ---------------------------------------------------
const MAX_SPEED = 22;   // m/s (~80 km/h)
const ACCEL = 3.2;
const BRAKE = 9;
const DRAG = 0.6;
const WAGON_GAP = 7.4;  // mozdony közepe → vagon közepe
const MAX_SPEED_COASTER = 30; // lejtőn ennél gyorsabb nem lehet
const GRAVITY = 7.5;    // a lejtő hatásának erőssége (m/s²)
const REV_MAX = 1.6;    // tolatás max. sebessége (m/s, ~6 km/h)
const REV_DIST = 60;    // ennyit lehet visszatolatni (m)

// ---- Renderelő, jelenet, fények ---------------------------------
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('game'), antialias: true });
let pixelRatio = Math.min(devicePixelRatio, Q.maxPixelRatio);
renderer.setPixelRatio(pixelRatio);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
// Lágy környezeti tükröződés: a fényes festék és a fém részek csillognak.
// Csak a vonatra kerül, a táj színei így nem fakulnak ki.
let trainEnv;
{
  const pm = new THREE.PMREMGenerator(renderer);
  trainEnv = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  pm.dispose();
}
function shine(obj, k = 0.55) {
  obj.traverse((o) => {
    if (!o.material || o.material.envMap) return;
    o.material.envMap = trainEnv;
    o.material.envMapIntensity = k;
    o.material.needsUpdate = true;
  });
}
const HORIZON = 0xd3eefc;
scene.background = new THREE.Color(HORIZON);
scene.fog = new THREE.Fog(HORIZON, 220, 620);

// Színátmenetes égbolt: fent mélykék, a horizonton világos.
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(1200, 32, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x3d9df2) }, bottom: { value: new THREE.Color(HORIZON) }, sunDir: { value: new THREE.Vector3(40, 80, 25).normalize() } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 bottom; uniform vec3 sunDir; varying vec3 vP;
      void main(){
        float h = clamp(vP.y * 2.2, 0.0, 1.0);
        vec3 col = mix(bottom, top, pow(h, 0.7));
        float s = max(dot(normalize(vP), sunDir), 0.0);
        col += vec3(1.0, 0.95, 0.8) * (smoothstep(0.9993, 0.9996, s) + pow(s, 14.0) * 0.3);
        gl_FragColor = vec4(col, 1.0);
      }`,
  }),
);
sky.renderOrder = -1;
scene.add(sky);

const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 1400);
const HEMI_I = 1.15, SUN_I = 2.6;
const hemi = new THREE.HemisphereLight(0xdcefff, 0x7a9a55, HEMI_I);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d2, SUN_I);
sun.castShadow = true;
sun.shadow.mapSize.set(Q.shadow, Q.shadow);
Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 300 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
sun.shadow.radius = 3;
scene.add(sun, sun.target);

// álló kijelzőn szélesebb látószög, hogy a vonat és a pálya is beférjen
const fitFov = () => { camera.fov = innerWidth < innerHeight ? 78 : 60; camera.updateProjectionMatrix(); };
fitFov();
addEventListener('resize', () => {
  fitFov();
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---- Világ ---------------------------------------------------------
buildTrack(scene);
buildSwitchSigns(scene);
const tunnels = buildTunnels(scene);
const world = buildWorld(scene);
const loco = createLoco();
const wagon = createWagon();
scene.add(loco.group, wagon.group);
shine(loco.group); shine(wagon.group);

// Fényszóró: az alagútban felkapcsol, és egy halvány fénycsóva is látszik.
const HEAD_I = 45;
const headlight = new THREE.SpotLight(0xffe6a8, 0, 90, 0.5, 0.55, 1.2);
headlight.position.set(0, 2.5, 3.3);
headlight.target.position.set(0, 1.2, 30);
loco.group.add(headlight, headlight.target);
const beamGeo = new THREE.ConeGeometry(3.4, 24, 24, 1, true).rotateX(-Math.PI / 2).translate(0, 2.5, 12 + 3.3);
{
  const bp = beamGeo.attributes.position, bc = [];
  for (let i = 0; i < bp.count; i++) { const k = Math.pow(1 - THREE.MathUtils.clamp((bp.getZ(i) - 3.3) / 24, 0, 1), 1.6); bc.push(k, k * 0.92, k * 0.7); }
  beamGeo.setAttribute('color', new THREE.Float32BufferAttribute(bc, 3));
}
const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
beam.visible = false;
loco.group.add(beam);

const smoke = new Particles(scene, { count: 70, color: PAL.smoke, drag: 0.6 });
const sparkles = new Particles(scene, { count: 60, color: 0xffd21f, geo: new THREE.OctahedronGeometry(0.25, 0), gravity: -14, drag: 0.5 });

const hud = createHud(camera);
const minimap = createMinimap(document.getElementById('minimap'), { edges, stations: world.stations, lake: LAKE });

// ---- Állapot ---------------------------------------------------------
const startSt = world.stations[0];
const state = {
  edge: startSt.edge, s: startSt.s + 3, speed: 0, traveled: 0,
  stars: 0, points: 0, onboard: [], cap: 6, onboardDirty: true,
  stunned: 0, shake: 0, camMode: 0, rev: 0, maxTraveled: 0, quiz: false, puzzles: 0,
};

// Megtett út története: a vagon ezen követi a mozdonyt (váltókon is).
const hist = [];
for (let s = 0; s <= state.s; s += 0.25) { const smp = sampleAt(state.edge, s); hist.push({ d: s - state.s, p: smp.p, u: smp.u, edge: state.edge, s }); }
function histUp(d) {
  let lo = 0, hi = hist.length - 1;
  if (d <= hist[0].d) return hist[0].u.clone();
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (hist[mid].d <= d) lo = mid; else hi = mid; }
  const a = hist[lo], b = hist[hi];
  return a.u.clone().lerp(b.u, THREE.MathUtils.clamp((d - a.d) / ((b.d - a.d) || 1), 0, 1)).normalize();
}
function histPoint(d) {
  if (d <= hist[0].d) return hist[0].p.clone();
  let lo = 0, hi = hist.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (hist[mid].d <= d) lo = mid; else hi = mid; }
  const a = hist[lo], b = hist[hi];
  return a.p.clone().lerp(b.p, THREE.MathUtils.clamp((d - a.d) / ((b.d - a.d) || 1), 0, 1));
}

// A sínen elfoglalt hely (él + távolság) egy korábbi megtett-út értéknél.
function histTrack(d) {
  let lo = 0, hi = hist.length - 1;
  if (d <= hist[0].d) return { edge: hist[0].edge, s: hist[0].s };
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (hist[mid].d <= d) lo = mid; else hi = mid; }
  const a = hist[lo], b = hist[hi];
  const k = THREE.MathUtils.clamp((d - a.d) / ((b.d - a.d) || 1), 0, 1);
  if (a.edge === b.edge) return { edge: a.edge, s: a.s + (b.s - a.s) * k };
  return k < 0.5 ? { edge: a.edge, s: Math.min(a.edge.length, a.s + (d - a.d)) } : { edge: b.edge, s: Math.max(0, b.s - (b.d - d)) };
}

// Logikai feladatok a piros jelzőknél és az állomásokon (a kezdőképernyőn kikapcsolható)
const quiz = CONFIG.task === 'ki' ? null : createQuiz({ sfx });
const level = CONFIG.task === 'nehez' ? 1 : 0;
const gameplay = createGameplay({ scene, stations: world.stations, state, hud, sfx, sparkles, quiz, level });
const signals = quiz ? createSignals({ scene, stations: world.stations, state, hud, sfx, sparkles, level, quiz }) : null;
if (!signals) document.getElementById('puzzleStat').style.display = 'none';

// ---- Irányítás -------------------------------------------------------
let running = false;
// Kameranézetek: követő, oldalnézet (mint a rajzon), körbejáró, felülnézet, mozdonyvezető
const CAM = { FOLLOW: 0, SIDE: 1, ORBIT: 2, TOP: 3, CAB: 4 };
const CAM_NAMES = ['Követő kamera', 'Oldalnézet', 'Körbejáró kamera', 'Felülnézet', 'Mozdonyvezető'];
const input = createInput({
  switch(dir) {
    if (!running) return;
    const ns = nextSwitch(state.edge, state.s);
    if (!ns) return;
    ns.node.sel = dir === 'left' ? ns.node.leftIdx : ns.node.rightIdx;
    updateSwitchSign(ns.node);
    sfx.click();
  },
  hornDown() { if (running) { sfx.hornStart(); gameplay.horn(); } },
  hornUp() { sfx.hornStop(); },
  rock() { if (running) gameplay.breakRock(); },
  camera() {
    state.camMode = (state.camMode + 1) % CAM_NAMES.length;
    hud.toast(`🎥 ${CAM_NAMES[state.camMode]}`, 1.2, true);
  },
});

const startBtn = document.getElementById('startBtn');
const rockBtn = document.getElementById('rockBtn');

// Matricaalbum (kezdőképernyő / szünet menü)
const albumEl = document.getElementById('album');
const albumCount = () => { document.getElementById('albumBtnCount').textContent = `${progress.count()}/${STICKERS.length}`; };
albumCount();
setInterval(albumCount, 3000);
document.getElementById('albumBtn').addEventListener('click', (e) => { e.stopPropagation(); renderAlbum(); albumEl.classList.add('show'); });
document.getElementById('albumClose').addEventListener('click', () => albumEl.classList.remove('show'));
albumEl.addEventListener('click', (e) => { if (e.target === albumEl) albumEl.classList.remove('show'); });
document.getElementById('albumReset').addEventListener('click', () => {
  if (confirm('Biztosan törlöd az összes csillagot és matricát?')) { progress.reset(); renderAlbum(); albumCount(); }
});
document.getElementById('loadMsg').textContent = '';
// Teljes képernyő (Androidon működik; iPhone-on a „Hozzáadás a kezdőképernyőhöz” ad teljes képernyőt)
const fsBtn = document.getElementById('fsBtn');
const canFullscreen = !!document.documentElement.requestFullscreen && document.fullscreenEnabled;
function enterFullscreen() {
  if (!canFullscreen || document.fullscreenElement) return;
  document.documentElement.requestFullscreen({ navigationUI: 'hide' })
    .then(() => screen.orientation?.lock?.('landscape').catch(() => {}))
    .catch(() => {});
}
if (canFullscreen && MOBILE) fsBtn.classList.add('available');
fsBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (document.fullscreenElement) document.exitFullscreen(); else enterFullscreen();
});

// Szünet / menü: a ⏸ gomb vagy az Esc megállítja a játékot és visszahozza a
// kezdőképernyőt; onnan folytatható, vagy új játék indítható.
let paused = false;
const startEl = document.getElementById('start');
function openMenu() {
  if (!running) return;
  running = false; paused = true;
  sfx.hornStop();
  startEl.classList.add('paused');
  startEl.classList.remove('hidden');
  startBtn.textContent = 'Folytatás ▶';
}
document.getElementById('menuBtn').addEventListener('pointerdown', (e) => { e.preventDefault(); openMenu(); });
document.getElementById('restartBtn').addEventListener('click', () => location.reload());
addEventListener('keydown', (e) => {
  if (e.code !== 'Escape') return;
  if (running) openMenu(); else if (paused) startBtn.click();
});

startBtn.addEventListener('click', () => {
  if (running) return;
  if (MOBILE) enterFullscreen();
  initAudio();
  startEl.classList.add('hidden');
  running = true;
  if (paused) { paused = false; clock.getDelta(); return; }
  progress.visitMap(CONFIG.map);
  hud.toast('Szia! Várd meg, amíg az utasok beszállnak 🧍', 3.5, true);
  if (COASTER) hud.toast('🎢 Hullámvasút: lejtőn gyorsulsz, emelkedőn adj gázt!', 3.5);
  if (MOBILE && innerHeight > innerWidth) hud.toast('🔄 Fordítsd el a telefont, fekve jobb!', 3);
});

// Pálya- és módválasztó a kezdőképernyőn (váltáskor újratölt az új pályával)
const MAP_IDS = Object.keys(MAPS), MODE_IDS = ['sima', 'hullam', 'extrem'];
const TASK_IDS = ['konnyu', 'nehez', 'ki'];
document.querySelectorAll('.opt').forEach((b) => {
  b.classList.toggle('active', b.dataset.map === CONFIG.map || b.dataset.mode === CONFIG.mode || b.dataset.task === CONFIG.task);
  b.addEventListener('click', () => {
    if (b.dataset.map && b.dataset.map !== CONFIG.map) setConfig({ map: b.dataset.map });
    if (b.dataset.mode && b.dataset.mode !== CONFIG.mode) setConfig({ mode: b.dataset.mode });
    if (b.dataset.task && b.dataset.task !== CONFIG.task) setConfig({ task: b.dataset.task });
  });
});
addEventListener('keydown', (e) => {
  if (running || paused) return;
  const next = (list, cur) => list[(list.indexOf(cur) + 1) % list.length];
  if (e.code === 'KeyP') setConfig({ map: next(MAP_IDS, CONFIG.map) });
  if (e.code === 'KeyM') setConfig({ mode: next(MODE_IDS, CONFIG.mode) });
  if (e.code === 'KeyF') setConfig({ task: next(TASK_IDS, CONFIG.task) });
});

// Egér nélkül: Enter vagy Szóköz is elindítja a játékot.
addEventListener('keydown', (e) => {
  if (!running && (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space')) {
    e.preventDefault();
    startBtn.click();
  }
});

// ---- Kamera ----------------------------------------------------------
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
let camInit = false;
const camDir = new THREE.Vector3(0, 0, 1);
function pointAhead(edge, s, d) {
  let e = edge, ss = s + d;
  while (ss > e.length) { ss -= e.length; e = nextEdge(e); }
  return sampleAt(e, ss).p;
}
let camTunnel = 0; // 0..1: mennyire van a kamera alagútban
let lastCamMode = 0, sideCut = false, orbitA = 0;
// Oldalnézet: a vonatnak azt az oldalát mutatja, ahonnan nem takarja fa vagy ház.
let sideSign = -1, sideCheck = 0;
let sideRaise = 0, sideRaiseWant = 0; // 0: alap magasság, 1: a fák fölött
const sideDist = () => 26 + state.speed * 0.25;   // ~26–31 m a vonattól
const sideLead = () => 7 + state.speed * 0.5;     // ennyivel néz előre
function chooseSideView(dt, mid, d) {
  sideCheck -= dt;
  if (sideCheck > 0) return;
  sideCheck = 0.4;
  const score = (sg) => {
    let n = 0;
    for (const ahead of [0, sideLead(), sideLead() * 2.5]) {
      const c = mid.clone().addScaledVector(d, ahead);
      const cam = c.clone().add(new THREE.Vector3(-d.z, 0, d.x).multiplyScalar(sg * sideDist()));
      n += world.viewBlocked(c.x, c.z, cam.x, cam.z);
      const floor = Math.max(groundHeight(cam.x, cam.z), mountainHeight(cam.x, cam.z));
      if (floor > c.y + 3) n += 3; // domb vagy hegy van ott
    }
    return n;
  };
  let cur = score(sideSign);
  const other = score(-sideSign);
  if (cur > 0 && other < cur) { sideSign = -sideSign; sideCut = true; cur = other; }
  // ha mindkét oldalon takar valami, a kamera feljebb megy és a fák fölött néz át
  sideRaiseWant = Math.min(cur, 3) / 3;
}
function updateCamera(dt, p, dir, u) {
  const up = new THREE.Vector3(0, 1, 0);
  // A követő és a felső kamera a vízszintes irányt használja (emelkedőn ne bukjon le).
  // A hurokban (ahol a sín „fel” iránya eltér a függőlegestől) az irány nem változik,
  // így a kamera nem pördül át a túloldalra.
  const flat = new THREE.Vector3(dir.x, 0, dir.z);
  if (u.y > 0.85 && flat.lengthSq() > 0.01) camDir.copy(flat.normalize());
  const d = camDir;
  let wantPos, wantLook;
  const mode = state.camMode;
  if (mode === CAM.FOLLOW || mode === CAM.SIDE || mode === CAM.ORBIT) {
    if (mode === CAM.FOLLOW) {
      // alacsonyabban és kicsit oldalról: a füst a látóvonal fölött száll el
      const back = 20 + state.speed * 0.25;
      const side = new THREE.Vector3(-d.z, 0, d.x).multiplyScalar(-2.5);
      wantPos = p.clone().addScaledVector(d, -back).addScaledVector(up, 7.5).add(side);
      wantLook = p.clone().addScaledVector(d, 14).addScaledVector(up, 2.2);
    } else {
      // a vonat közepe: a mozdony és a vagon között
      const mid = histPoint(state.traveled - WAGON_GAP / 2);
      if (mode === CAM.SIDE) {
        // távolabbról és kicsit felülről, menetirányba előre nézve: látszik a táj
        // és az is, mi jön (a vonat a kép hátsó harmadában halad)
        const lead = sideLead(), dist = sideDist();
        chooseSideView(dt, mid, d);
        const side = new THREE.Vector3(-d.z, 0, d.x).multiplyScalar(sideSign * dist);
        sideRaise += (sideRaiseWant - sideRaise) * Math.min(1, dt * 1.5);
        wantPos = mid.clone().add(side).addScaledVector(up, 6 + 11 * sideRaise).addScaledVector(d, lead * 0.75);
        wantLook = mid.clone().addScaledVector(up, 1.2).addScaledVector(d, lead);
      } else {
        orbitA += dt * 0.22;
        const rad = 17;
        wantPos = mid.clone().add(new THREE.Vector3(Math.cos(orbitA) * rad, 5.5, Math.sin(orbitA) * rad));
        wantLook = mid.clone().addScaledVector(up, 1.8);
      }
      // a domb vagy a hegy oldala ne kerüljön a kamera elé
      const floor = Math.max(groundHeight(wantPos.x, wantPos.z), mountainHeight(wantPos.x, wantPos.z)) + 1.6;
      if (wantPos.y < floor) wantPos.y = floor;
    }
    // Hurok: a kamera oldalra lendül, onnan látszik, ahogy a vonat körbefordul.
    const lf = loopFactor(state.edge, state.s);
    if (lf > 0) {
      const L = LOOPS.find((l) => l.edge === state.edge);
      const lpos = L.center.clone().addScaledVector(L.right, -30).addScaledVector(L.dir, -5).addScaledVector(up, 1.5);
      const llook = L.center.clone().lerp(p, 0.45);
      const f = THREE.MathUtils.smootherstep(lf, 0, 1);
      wantPos.lerp(lpos, f);
      wantLook.lerp(llook, f);
    }
  } else if (mode === CAM.TOP) {
    wantPos = p.clone().addScaledVector(d, -28).addScaledVector(up, 48);
    wantLook = p.clone().addScaledVector(d, 6);
  } else {
    // mozdonyvezető a jobb oldali ablaknál; a hurokban vele fordul fejjel lefelé
    const side = rightOf(dir, u).multiplyScalar(0.8);
    wantPos = p.clone().addScaledVector(dir, -0.1).addScaledVector(u, 3.8).add(side);
    wantLook = p.clone().addScaledVector(dir, 40).addScaledVector(u, 1.8).add(side);
  }
  // Alagút: a kamera a sín fölött marad (a megtett úton követi a vonatot),
  // lejjebb és közelebb jön, így a boltív alatt van, és nem ütközik a hegybe.
  let tf = 0;
  if (state.camMode !== CAM.CAB && TUNNELS.length) {
    const back = 17 + state.speed * 0.12;
    const ct = histTrack(state.traveled - back);
    tf = state.camMode === CAM.TOP ? 0 : tunnelFactor(ct.edge, ct.s, 30); // felülnézetben a hegy átlátszó lesz
    if (tf > 0) {
      const tPos = histPoint(state.traveled - back).addScaledVector(up, 5.9);
      const tLook = pointAhead(state.edge, state.s, 14).addScaledVector(up, 3.4);
      const f = THREE.MathUtils.smootherstep(tf, 0, 1);
      wantPos.lerp(tPos, f);
      wantLook.lerp(tLook, f);
    }
  }
  const cab = state.camMode === CAM.CAB;
  camTunnel = cab ? tunnelFactor(state.edge, state.s, 8) : tf;
  camera.up.copy(cab ? u : up);
  for (const m of loco.chimney) m.visible = !cab;
  // nézetváltáskor és oldalcserénél vágás (nem úszik át a vonaton)
  const cut = !camInit || cab || lastCamMode !== state.camMode || sideCut;
  lastCamMode = state.camMode; sideCut = false;
  let k = cut ? 1 : 1 - Math.exp(-dt * (state.camMode === CAM.SIDE ? 6 : 3.5));
  if (tf > 0) k += (1 - Math.exp(-dt * 14) - k) * tf; // bent szorosan követ, hogy ne érjen a falhoz
  camInit = true;
  camPos.lerp(wantPos, k);
  camLook.lerp(wantLook, k);
  camera.position.copy(camPos);
  if (state.shake > 0) {
    camera.position.x += (Math.random() - 0.5) * state.shake;
    camera.position.y += (Math.random() - 0.5) * state.shake;
  }
  camera.lookAt(camLook);
}

// ---- Fő ciklus -----------------------------------------------------
let chugAcc = 0, idleAcc = 0, time = 0, switchTipShown = false;
let brakeLatch = false, revHold = 0, revTipShown = false, revDrive = false, rollTipShown = false;
const tmp = new THREE.Vector3();

function puff(n, d) {
  loco.smokeOrigin.getWorldPosition(tmp);
  for (let i = 0; i < n; i++) {
    // A füst a vonat sebességének nagy részét megkapja, így a kémény fölött
    // marad egy kicsit, gyorsan felszáll és rövid ideig él → nem lóg a kamerába.
    const v = new THREE.Vector3((Math.random() - 0.5) * 0.6, 3.6 + Math.random(), (Math.random() - 0.5) * 0.6)
      .addScaledVector(d, state.speed * 0.85);
    smoke.spawn(tmp.clone().add(new THREE.Vector3(0, i * 0.4, 0)), v, { life: 1.7, s0: 0.5, s1: 1.9, opacity: 0.7 });
  }
}

// Hurok előtt figyelmeztetés; ha a hurokban túl lassú volt és visszagurul, tipp.
let loopWarned = null, loopFailTip = 0;
function updateLoopHints(segs, u) {
  if (!running || !LOOPS.length) return;
  loopFailTip -= 1 / 60;
  let ahead = Infinity, which = null;
  for (const L of LOOPS) {
    const d = distAhead(segs, L.edge, L.s0);
    if (d < ahead) { ahead = d; which = L; }
  }
  if (which && ahead < 170 && ahead > 20 && loopWarned !== which) {
    loopWarned = which;
    hud.toast('🔄 Hurok jön! Gyorsíts nekifutásból! ▲', 3, true);
  }
  if (ahead === Infinity || ahead > 400) loopWarned = null;
  const inLoop = LOOPS.some((L) => L.edge === state.edge && state.s > L.s0 && state.s < L.s1);
  if (inLoop && state.rev > 0.5 && loopFailTip <= 0) {
    loopFailTip = 6;
    hud.toast('Túl lassú volt! Menj vissza és fuss neki gyorsabban! 🔄', 3.5, true);
  }
}

// Alagút és hurok: fények, visszhang, lassítás a hurokban, jutalom.
let tunnelWarned = null, slowTarget = 1;
function updateFx(dt, segs, prevEdge, prevS) {
  const trainTun = tunnelFactor(state.edge, state.s, 25);
  const light = Math.max(trainTun, camTunnel);
  hemi.intensity = HEMI_I * (1 - 0.55 * camTunnel);
  sun.intensity = SUN_I * (1 - 0.6 * camTunnel);
  headlight.intensity = HEAD_I * light;
  beam.material.opacity = 0.5 * light;
  beam.visible = light > 0.01;
  tunnels.setTopView(state.camMode === CAM.TOP && trainTun > 0.3, dt);
  sfx.setEcho?.(tunnelFactor(state.edge, state.s, 6));

  if (running) {
    let ahead = Infinity, which = null;
    for (const T of TUNNELS) {
      const d = distAhead(segs, T.edge, T.s0);
      if (d < ahead) { ahead = d; which = T; }
    }
    if (which && ahead < 120 && ahead > 15 && tunnelWarned !== which) {
      tunnelWarned = which;
      hud.toast('🚇 Alagút jön! Bent dudálj – visszhangzik! 📯', 3, true);
    }
    if (ahead === Infinity || ahead > 300) tunnelWarned = null;
  }

  // alagúton áthaladt (a kijáratnál)
  for (const T of TUNNELS) {
    if (running && state.edge === T.edge && prevEdge === T.edge && prevS < T.s1 && state.s >= T.s1) progress.add('tunnels');
  }
  // a hurokban lassított felvétel
  slowTarget = state.speed > 2 && loopFactor(state.edge, state.s, 3, 0) > 0.5 ? 0.6 : 1;
  // sikeres hurok: jutalom
  for (const L of LOOPS) {
    if (state.edge === L.edge && prevEdge === L.edge && prevS < L.s1 && state.s >= L.s1 && running) {
      state.points += 5;
      sfx.star();
      const pos = loco.group.position.clone().add(new THREE.Vector3(0, 3, 0));
      sparkles.burst(pos, 24, 9, { life: 1, s0: 1.1, s1: 0.2 });
      hud.floatText('+5 🔄', pos);
      hud.toast('🎉 Szuper hurok! +5', 2, true);
      progress.add('loops');
    }
  }
}

function update(dt) {
  const prevEdge = state.edge, prevS = state.s;
  // sebesség
  // feladat közben a vonat áll (a lejtőn sem gurul el)
  const gas = running && !state.quiz && input.gas && state.stunned <= 0;
  const brake = running && !state.quiz && input.brake;
  if (state.stunned > 0) state.stunned -= dt;
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);
  // Előjeles sebesség: v > 0 előre, v < 0 hátra (tolatás vagy visszagurulás).
  let v = state.speed - state.rev;
  const slope = COASTER ? sampleAt(state.edge, state.s).t.y : 0; // + emelkedő, − lejtő

  // Tolatás: ha a vonat áll, és a féket ÚJRA megnyomják (nem a megálláskor
  // nyomva tartott fék), lassan hátramegy azon az úton, amerre jött.
  if (!brake) { brakeLatch = false; revDrive = false; }
  else if (Math.abs(v) > 0.05 && !revDrive) brakeLatch = true;
  if (brake && !brakeLatch && !revDrive && Math.abs(v) <= 0.05 && state.stunned <= 0) revHold += dt;
  else if (!revDrive) revHold = 0;
  const histLimit = hist[0].d + WAGON_GAP + 4;
  const revLimit = Math.max(histLimit, state.maxTraveled - REV_DIST);
  if (revHold > 0.3 && !revDrive && state.traveled > revLimit + 0.05) {
    revDrive = true;
    if (!revTipShown) { revTipShown = true; hud.toast('↩ Tolatás! Megállni: engedd el a ▼ gombot', 3, true); }
    sfx.click();
  }

  if (revDrive) {
    v = Math.max(-REV_MAX, v - 2 * dt);
  } else {
    if (gas) v += ACCEL * (1 - 0.6 * Math.max(v, 0) / MAX_SPEED) * dt;
    if (COASTER) v -= GRAVITY * slope * dt;            // lejtőn gyorsul, emelkedőn lassul
    const toward0 = (amount) => { v = v > 0 ? Math.max(0, v - amount) : Math.min(0, v + amount); };
    if (brake) toward0(BRAKE * dt);                    // a fék a lejtőn is megtartja
    else if (!gas) toward0(DRAG * dt);
  }
  v = THREE.MathUtils.clamp(v, -12, COASTER ? MAX_SPEED_COASTER : MAX_SPEED);
  if (state.quiz) v = 0;

  if (v < 0) {
    // hátrafelé: a megtett út története alapján lépünk vissza
    const lim = revDrive ? revLimit : histLimit;
    let tr = state.traveled + v * dt;
    if (tr <= lim) {
      tr = lim;
      if (revDrive && state.rev > 0.5) hud.toast('Tovább nem lehet tolatni 🛑', 2, true);
      v = 0;
    }
    if (!revDrive && v < -0.5 && !rollTipShown) {
      rollTipShown = true;
      hud.toast('Visszagurul! Adj gázt ▲ vagy fékezz ▼', 3, true);
    }
    state.traveled = tr;
    const pos = histTrack(state.traveled);
    state.edge = pos.edge;
    state.s = pos.s;
    while (hist.length > 2 && hist[hist.length - 1].d > state.traveled) hist.pop();
  } else {
    // előre (váltókon a beállított irányba)
    const ds = v * dt;
    if (running && ds > 0) progress.distance(ds, COASTER);
    state.s += ds;
    state.traveled += ds;
    while (state.s > state.edge.length) {
      state.s -= state.edge.length;
      state.edge = nextEdge(state.edge);
    }
  }
  state.speed = Math.max(v, 0);
  state.rev = Math.max(-v, 0);
  state.maxTraveled = Math.max(state.maxTraveled, state.traveled);

  const { p, t, u } = sampleAt(state.edge, state.s);
  loco.group.position.copy(p);
  orientQuat(loco.group.quaternion, t, u);
  loco.roll(state.traveled);

  if (state.traveled - hist[hist.length - 1].d >= 0.25) hist.push({ d: state.traveled, p: p.clone(), u: u.clone(), edge: state.edge, s: state.s });
  if (hist.length > 1600) hist.splice(0, 400); // ~300 m történet (visszaguruláshoz)
  const wc = histPoint(state.traveled - WAGON_GAP);
  const wf = histPoint(state.traveled - WAGON_GAP + 2.4);
  const wb = histPoint(state.traveled - WAGON_GAP - 2.4);
  wagon.group.position.copy(wc);
  const wt = wf.sub(wb).normalize();
  const wu = histUp(state.traveled - WAGON_GAP);
  wu.addScaledVector(wt, -wu.dot(wt)).normalize();
  orientQuat(wagon.group.quaternion, wt, wu);
  wagon.roll(state.traveled);

  // füst + pöfögés
  const moving = Math.max(state.speed, state.rev);
  if (moving > 0.3) {
    chugAcc += dt * (0.8 + moving * 0.32);
    if (chugAcc >= 1) { chugAcc -= 1; sfx.chug(state.speed / MAX_SPEED); if (gas || Math.random() < 0.5) puff(1, t); }
  } else {
    idleAcc += dt;
    if (idleAcc > 1.3) { idleAcc = 0; puff(1, t); }
  }
  if (state.camMode === CAM.CAB) smoke.update(dt, camera, 3, 10);
  else smoke.update(dt, camera, 10, 22);
  sparkles.update(dt);

  // játékmenet
  const segs = routeAhead(state.edge, state.s, 260);
  const front = p.clone().addScaledVector(t, 2);
  const signalHint = running && signals ? signals.update(dt, { segs, time }) : null;
  if (running) gameplay.update(dt, { segs, front, time, signalHint });

  if (state.onboardDirty) { wagon.setSeats(state.onboard); state.onboardDirty = false; }
  rockBtn.classList.toggle('show', running && !state.quiz && gameplay.rockReady);

  // váltó
  const ns = nextSwitch(state.edge, state.s);
  hud.setSwitch(ns, ns && ns.node.sel === ns.node.leftIdx);
  if (running && ns && ns.dist < 130 && !switchTipShown && state.speed > 1) {
    switchTipShown = true;
    hud.toast('Váltó jön! Válassz irányt: ◀ vagy ▶', 3.5, true);
  }

  hud.setStats(state);
  hud.setSpeed(state.rev > 0 ? state.rev : state.speed, MAX_SPEED, state.rev > 0);
  minimap.draw({ segs, trainPos: p, trainDir: t, stars: gameplay.stars, obstacles: gameplay.obstacles, onboard: state.onboard, time });

  // fény követi a vonatot (árnyékok)
  sun.position.set(p.x + 40, 80, p.z + 25);
  sun.target.position.copy(p);
  sky.position.copy(camera.position);

  updateCamera(dt, p, t, u);
  updateLoopHints(segs, u);
  updateFx(dt, segs, prevEdge, prevS);
}

// fejlesztéshez: a böngésző konzolból elérhető állapot
window.__game = { state, camera, signals, world, gameplay, progress, step: (dt) => { time += dt; update(dt); world.update(dt); hud.update(dt); }, start: () => startBtn.click(), input, render: () => renderer.render(scene, camera) };

// Automatikus felbontás: ha lassú a gép (pl. telefon), csökkenti a felbontást,
// ha bőven van tartalék, visszaemeli.
let perfT = 0, perfFrames = 0;
function adaptResolution(rawDt) {
  if (document.hidden || rawDt > 0.5) return;
  perfT += rawDt; perfFrames++;
  if (perfT < 2) return;
  const fps = perfFrames / perfT;
  perfT = 0; perfFrames = 0;
  const maxPR = Math.min(devicePixelRatio, Q.maxPixelRatio);
  let next = pixelRatio;
  if (fps < 40) next = Math.max(Q.minPixelRatio, pixelRatio - 0.25);
  else if (fps > 57) next = Math.min(maxPR, pixelRatio + 0.125);
  if (next !== pixelRatio) { pixelRatio = next; renderer.setPixelRatio(pixelRatio); }
}

const clock = new THREE.Clock();
let timeScale = 1;
function frame() {
  requestAnimationFrame(frame);
  const rawDt = clock.getDelta();
  adaptResolution(rawDt);
  timeScale += (slowTarget - timeScale) * Math.min(1, rawDt * 4);
  const dt = Math.min(rawDt, 0.05) * timeScale;
  if (!paused) {
    time += dt;
    update(dt);
    world.update(dt);
    hud.update(dt);
  }
  renderer.render(scene, camera);
}
frame();
