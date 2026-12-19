import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { add, mat, makeCow, makeSheep } from './models.js';

// ---------------------------------------------------------------
// Élő táj: legelő kerítéssel és legelésző állatokkal, kacsák a tavon,
// stég és csónak, pillangók. Kevés, egyszerű test (telefonon is fut).
// ---------------------------------------------------------------
const rnd = (a, b) => a + Math.random() * (b - a);

// ---- Legelő --------------------------------------------------------
// w × d méretű, elforgatott, kerítéssel körbevett terület
export function buildPen(scene, { x, z, w, d, rot }, groundHeight) {
  const posts = [], rails = [];
  const local = (lx, lz) => new THREE.Vector3(x + lx * Math.cos(rot) + lz * Math.sin(rot), 0, z - lx * Math.sin(rot) + lz * Math.cos(rot));
  const corners = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
  for (let i = 0; i < 4; i++) {
    const [ax, az] = corners[i], [bx, bz] = corners[(i + 1) % 4];
    const len = Math.hypot(bx - ax, bz - az), n = Math.ceil(len / 3);
    for (let k = 0; k < n; k++) {
      // kapu: az első oldal közepén két mező hiányzik
      const gate = i === 0 && (k === Math.floor(n / 2) || k === Math.floor(n / 2) - 1);
      const p0 = local(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n);
      const p1 = local(ax + ((bx - ax) * (k + 1)) / n, az + ((bz - az) * (k + 1)) / n);
      const y0 = groundHeight(p0.x, p0.z);
      posts.push(new THREE.BoxGeometry(0.22, 1.4, 0.22).translate(p0.x, y0 + 0.7, p0.z));
      if (gate) continue;
      const mid = p0.clone().add(p1).multiplyScalar(0.5), L = p0.distanceTo(p1);
      const ang = Math.atan2(p1.x - p0.x, p1.z - p0.z);
      const ym = groundHeight(mid.x, mid.z);
      for (const h of [0.55, 1.05]) {
        rails.push(new THREE.BoxGeometry(0.08, 0.12, L).rotateY(ang).translate(mid.x, ym + h, mid.z));
      }
    }
  }
  const fence = new THREE.Mesh(mergeGeometries([...posts, ...rails]), mat(0xf5ecd7));
  fence.castShadow = true; fence.receiveShadow = true;
  scene.add(fence);
  // itató vályú
  const tp = local(w / 2 - 2, d / 2 - 1.5);
  const trough = new THREE.Group();
  trough.position.set(tp.x, groundHeight(tp.x, tp.z), tp.z);
  trough.rotation.y = rot;
  add(trough, new THREE.BoxGeometry(2.4, 0.6, 0.9), mat(0x8b5a2b), 0, 0.3, 0);
  add(trough, new THREE.BoxGeometry(2.1, 0.06, 0.6), mat(0x5cc3ee, { emissive: 0x1a5f8a, emissiveIntensity: 0.3 }), 0, 0.58, 0);
  scene.add(trough);

  // állatok: lassan sétálnak, megállnak legelni
  const animals = [];
  const n = 2 + Math.floor(Math.random() * 3);
  for (let i = 0; i < n; i++) {
    const cow = Math.random() < 0.45;
    const g = cow ? makeCow() : makeSheep();
    g.scale.setScalar(cow ? 0.9 : 0.85);
    scene.add(g);
    const a = { g, lx: rnd(-w / 2 + 2, w / 2 - 2), lz: rnd(-d / 2 + 2, d / 2 - 2), tx: 0, tz: 0, wait: rnd(0, 4), t: Math.random() * 10 };
    a.tx = a.lx; a.tz = a.lz;
    animals.push(a);
  }
  function update(dt) {
    for (const a of animals) {
      a.t += dt;
      const dx = a.tx - a.lx, dz = a.tz - a.lz, dist = Math.hypot(dx, dz);
      let walking = false;
      if (a.wait > 0) a.wait -= dt;
      else if (dist < 0.1) { a.tx = rnd(-w / 2 + 2, w / 2 - 2); a.tz = rnd(-d / 2 + 2, d / 2 - 2); a.wait = rnd(3, 9); }
      else {
        const step = Math.min(dist, 0.7 * dt);
        a.lx += (dx / dist) * step; a.lz += (dz / dist) * step;
        walking = true;
      }
      const p = local(a.lx, a.lz);
      a.g.position.set(p.x, groundHeight(p.x, p.z) + (walking ? Math.abs(Math.sin(a.t * 9)) * 0.08 : 0), p.z);
      if (walking) a.g.rotation.y = rot + Math.atan2(dx, dz);
      else a.g.rotation.x = Math.sin(a.t * 0.8) > 0.6 ? 0.12 : 0; // legel: lehajtja a fejét
    }
  }
  return { update };
}

// ---- Tó: stég, csónak, kacsacsalád, hullámtaréj a parton ----------
function makeDuck(scale, body = 0xfdf6e3) {
  const g = new THREE.Group();
  const b = add(g, new THREE.SphereGeometry(0.5, 12, 8), mat(body, { flatShading: false }), 0, 0.25, 0);
  b.scale.set(0.8, 0.6, 1.1);
  add(g, new THREE.SphereGeometry(0.28, 12, 8), mat(body, { flatShading: false }), 0, 0.72, 0.38);
  add(g, new THREE.ConeGeometry(0.11, 0.3, 8).rotateX(Math.PI / 2), mat(0xff9f1c), 0, 0.68, 0.7);
  for (const x of [-0.12, 0.12]) add(g, new THREE.SphereGeometry(0.04, 6, 4), mat(0x111111), x, 0.8, 0.58);
  const tail = add(g, new THREE.ConeGeometry(0.15, 0.35, 6).rotateX(-Math.PI / 2 - 0.5), mat(body), 0, 0.42, -0.6);
  tail.castShadow = false;
  g.scale.setScalar(scale);
  return g;
}

export function buildLake(scene, lake, free = () => true) {
  // fehér hullámtaréj a part mentén
  const foamMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false });
  const foam = new THREE.Mesh(new THREE.RingGeometry(lake.r - 1.1, lake.r + 0.2, 64), foamMat);
  foam.rotation.x = -Math.PI / 2;
  foam.position.set(lake.x, 0.24, lake.z);
  scene.add(foam);

  // fa stég a parttól befelé, a végén kikötött csónak
  let a = Math.random() * Math.PI * 2;
  for (let i = 0; i < 24 && !free(lake.x + Math.cos(a) * (lake.r + 4), lake.z + Math.sin(a) * (lake.r + 4)); i++) a += Math.PI / 12;
  const dir = new THREE.Vector3(-Math.cos(a), 0, -Math.sin(a));
  const shore = new THREE.Vector3(lake.x + Math.cos(a) * (lake.r + 2), 0, lake.z + Math.sin(a) * (lake.r + 2));
  const pier = new THREE.Group();
  pier.position.copy(shore);
  pier.rotation.y = Math.atan2(dir.x, dir.z);
  scene.add(pier);
  const wood = mat(0xb9773d), dark = mat(0x7a4a26);
  for (let i = 0; i < 9; i++) add(pier, new THREE.BoxGeometry(2.4, 0.15, 0.85), i % 2 ? wood : mat(0xc98a4f), 0, 0.75, i * 0.9);
  for (let i = 0; i <= 8; i += 2) for (const x of [-1.1, 1.1]) add(pier, new THREE.CylinderGeometry(0.12, 0.12, 1.8, 6), dark, x, 0.1, i * 0.9);
  const boat = new THREE.Group();
  boat.position.set(2.3, 0.15, 6.2);
  pier.add(boat);
  const hull = add(boat, new THREE.CylinderGeometry(1, 0.6, 0.6, 12, 1, false), mat(0xd9483b, { flatShading: false }), 0, 0.3, 0);
  hull.scale.set(0.8, 1, 2.0);
  add(boat, new THREE.BoxGeometry(1.2, 0.08, 0.4), wood, 0, 0.62, 0);
  const oar = add(boat, new THREE.BoxGeometry(0.08, 0.08, 2.6), wood, 0.7, 0.65, 0.3);
  oar.rotation.y = 0.4;

  // kacsacsalád: anya elöl, kiskacsák sorban utána
  const ducks = [makeDuck(1.3, 0xffffff), makeDuck(0.7, 0xffe066), makeDuck(0.7, 0xffe066), makeDuck(0.7, 0xffe066)];
  ducks.forEach((d) => scene.add(d));
  const R = lake.r * 0.55;
  let t = Math.random() * 10;
  function update(dt) {
    t += dt;
    foamMat.opacity = 0.4 + Math.sin(t * 1.3) * 0.15;
    foam.scale.setScalar(1 + Math.sin(t * 1.3) * 0.006);
    boat.rotation.z = Math.sin(t * 1.1) * 0.04;
    boat.position.y = 0.15 + Math.sin(t * 1.4) * 0.05;
    ducks.forEach((d, i) => {
      const ang = t * 0.12 - i * 0.09;
      const r = R + Math.sin(t * 0.3) * 3;
      d.position.set(lake.x + Math.cos(ang) * r, 0.1 + Math.sin(t * 3 + i) * 0.04, lake.z + Math.sin(ang) * r);
      d.rotation.y = -ang; // menetirányba néz (az óramutató járásával ellentétesen úszik)
    });
  }
  return { update };
}

// ---- Pillangók a virágos rét fölött --------------------------------
export function buildButterflies(scene, spots, groundHeight) {
  const list = [];
  const COLORS = [0xff8fc0, 0xffd23f, 0x7ec8ff, 0xb57bff, 0xff9f1c];
  const wingGeo = new THREE.CircleGeometry(0.32, 8).translate(0.3, 0, 0);
  for (let i = 0; i < Math.min(14, spots.length); i++) {
    const s = spots[Math.floor(Math.random() * spots.length)];
    const g = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({ color: COLORS[i % COLORS.length], side: THREE.DoubleSide, roughness: 0.6 });
    const l = new THREE.Mesh(wingGeo, m), r = new THREE.Mesh(wingGeo, m);
    r.scale.x = -1;
    add(g, new THREE.CylinderGeometry(0.04, 0.04, 0.4, 5).rotateX(Math.PI / 2), mat(0x222222));
    g.add(l, r);
    scene.add(g);
    list.push({ g, l, r, cx: s.x, cz: s.z, ph: Math.random() * 10, sp: rnd(0.5, 0.9) });
  }
  function update(dt, time) {
    for (const b of list) {
      const a = time * b.sp + b.ph;
      const x = b.cx + Math.cos(a) * 3 + Math.sin(a * 2.3) * 1.2, z = b.cz + Math.sin(a * 1.3) * 3;
      b.g.position.set(x, groundHeight(x, z) + 1.2 + Math.sin(a * 3) * 0.4, z);
      b.g.rotation.y = -a;
      const flap = Math.sin(time * 18 + b.ph) * 0.9;
      // a szárnyak a test mentén (z tengely) csapkodnak
      b.l.rotation.set(-Math.PI / 2, flap, 0);
      b.r.rotation.set(-Math.PI / 2, -flap, 0);
    }
  }
  return { update };
}
