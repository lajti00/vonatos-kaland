import * as THREE from 'three';
import { PAL } from './colors.js';

// ---- Segédfüggvények ----------------------------------------------
const cache = new Map();
export function mat(color, extra = {}) {
  const k = color + '|' + JSON.stringify(extra);
  let m = cache.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true, ...extra });
    cache.set(k, m);
  }
  return m;
}
export function add(parent, geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt, rb, h, seg = 12) => new THREE.CylinderGeometry(rt, rb, h, seg);

function wheel(parent, r, x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  const rim = cyl(r, r, 0.26, 18); rim.rotateZ(Math.PI / 2);
  add(g, rim, mat(PAL.orange));
  add(g, box(0.3, r * 1.7, 0.16), mat(PAL.orangeDark));
  add(g, box(0.3, 0.16, r * 1.7), mat(PAL.orangeDark));
  const hub = cyl(r * 0.28, r * 0.28, 0.32, 10); hub.rotateZ(Math.PI / 2);
  add(g, hub, mat(PAL.yellow));
  return { obj: g, r };
}

// ---- Mozdony (a gyerekrajz alapján)---------------------------------
// Hátul magas kék fülke zöld ablakkal, elöl kék kazán, sárga
// keret és élek, nagy narancs kerekek, magas narancs kémény.
// A modell előre a +z irányba néz.
export function createLoco() {
  const g = new THREE.Group();
  const blue = mat(PAL.blue), yellow = mat(PAL.yellow), orange = mat(PAL.orange);
  const glass = mat(PAL.green, { transparent: true, opacity: 0.6 });
  const frontGlass = mat(PAL.green, { transparent: true, opacity: 0.25 });

  add(g, box(2.1, 0.32, 6.4), yellow, 0, 1.36, 0);            // alváz
  add(g, box(2.1, 1.5, 3.5), blue, 0, 2.27, 1.35);             // kazán
  add(g, box(2.26, 0.14, 3.6), yellow, 0, 3.07, 1.35);         // kazán pereme
  add(g, box(2.4, 2.6, 2.6), blue, 0, 2.82, -1.75);            // fülke
  add(g, box(2.75, 0.24, 3.0), yellow, 0, 4.24, -1.75);        // tető
  for (const x of [-1.2, 1.2]) for (const z of [-3.05, -0.45]) add(g, box(0.14, 2.6, 0.14), yellow, x, 2.82, z);
  for (const x of [-1.21, 1.21]) add(g, box(0.06, 0.95, 1.2), glass, x, 3.3, -1.75);
  add(g, box(2.0, 0.8, 0.06), frontGlass, 0, 3.4, -0.43);
  add(g, box(1.5, 0.8, 0.06), glass, 0, 3.4, -3.07);

  // kémény (mozdonyvezető-nézetben elrejtjük, hogy ne takarja a kilátást)
  const chimney = [add(g, cyl(0.34, 0.4, 1.9, 10), orange, 0, 3.95, 2.35), add(g, cyl(0.6, 0.36, 0.45, 10), orange, 0, 5.1, 2.35)];
  add(g, new THREE.SphereGeometry(0.45, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), orange, 0, 3.1, 0.5);

  add(g, box(2.2, 1.6, 0.12), yellow, 0, 2.27, 3.12);           // homlokfal
  const lamp = cyl(0.3, 0.3, 0.2, 12); lamp.rotateX(Math.PI / 2);
  add(g, lamp, mat(0xfff6b0, { emissive: 0xffe066, emissiveIntensity: 0.9 }), 0, 2.5, 3.22);
  const cc = add(g, box(2.0, 0.7, 0.5), orange, 0, 0.95, 3.35); // terelő
  cc.rotation.x = 0.5;
  add(g, box(0.3, 0.3, 0.4), mat(PAL.dark), 0, 1.3, -3.4);      // kapocs

  const wheels = [
    wheel(g, 0.75, -1.18, 1.1, -1.6), wheel(g, 0.75, 1.18, 1.1, -1.6),
    wheel(g, 0.75, -1.18, 1.1, 1.3), wheel(g, 0.75, 1.18, 1.1, 1.3),
    wheel(g, 0.45, -1.1, 0.81, 2.65), wheel(g, 0.45, 1.1, 0.81, 2.65),
  ];
  const rods = [-1.36, 1.36].map((x) => add(g, box(0.1, 0.14, 3.3), yellow, x, 1.1, -0.15));

  const smokeOrigin = new THREE.Object3D();
  smokeOrigin.position.set(0, 5.4, 2.35);
  g.add(smokeOrigin);

  function roll(dist) {
    for (const w of wheels) w.obj.rotation.x = dist / w.r;
    const a = dist / 0.75;
    for (const r of rods) {
      r.position.y = 1.1 - 0.32 * Math.sin(a);
      r.position.z = -0.15 + 0.32 * Math.cos(a);
    }
  }
  return { group: g, roll, smokeOrigin, chimney };
}

// ---- Nyitott utasvagon -------------------------------------------
export function createWagon() {
  const g = new THREE.Group();
  const blue = mat(PAL.blue), yellow = mat(PAL.yellow), orange = mat(PAL.orange);
  add(g, box(2.1, 0.32, 7.0), yellow, 0, 1.36, 0);
  add(g, box(2.4, 1.3, 6.8), blue, 0, 2.15, 0);
  add(g, box(2.5, 0.14, 6.9), yellow, 0, 2.85, 0);
  for (const x of [-1.21, 1.21]) for (const z of [-2.2, 0, 2.2]) add(g, box(0.06, 0.5, 1.3), mat(PAL.green), x, 2.2, z);
  for (const z of [-3.3, 3.3]) add(g, box(2.5, 0.5, 0.2), orange, 0, 3.05, z); // narancs homlok- és hátfal
  add(g, box(0.3, 0.3, 0.4), mat(PAL.dark), 0, 1.3, 3.6);

  const wheels = [];
  for (const x of [-1.15, 1.15]) for (const z of [-2.4, 2.4]) wheels.push(wheel(g, 0.5, x, 0.86, z));

  const seats = [];
  for (const z of [2.2, 0, -2.2]) for (const x of [-0.55, 0.55]) {
    const p = makePerson(0.85);
    p.group.position.set(x, 2.15, z);
    p.group.visible = false;
    g.add(p.group);
    seats.push(p);
  }

  function setSeats(onboard) {
    seats.forEach((p, i) => {
      const d = onboard[i];
      p.group.visible = !!d;
      if (d) p.setColor(d.color);
    });
  }
  function roll(dist) { for (const w of wheels) w.obj.rotation.x = dist / w.r; }
  return { group: g, roll, setSeats };
}

// ---- Emberke -----------------------------------------------------
const HAIR = [0x4a2c17, 0xe8c25a, 0x222222, 0xb5531c];
export function makePerson(scale = 1) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, flatShading: true });
  add(g, cyl(0.3, 0.4, 1.0, 8), bodyMat, 0, 0.5, 0);
  add(g, new THREE.SphereGeometry(0.3, 10, 8), mat(0xffd2a6), 0, 1.25, 0);
  add(g, new THREE.SphereGeometry(0.32, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2.2),
    mat(HAIR[Math.floor(Math.random() * HAIR.length)]), 0, 1.3, 0);
  g.scale.setScalar(scale);
  return { group: g, setColor: (c) => bodyMat.color.set(c) };
}

// ---- Akadályok ---------------------------------------------------
export function makeCow() {
  const g = new THREE.Group();
  const white = mat(0xfafafa), black = mat(0x222222);
  add(g, box(1.2, 1.0, 2.2), white, 0, 1.35, 0);
  add(g, box(1.24, 0.45, 0.6), black, 0, 1.55, -0.4);
  add(g, box(1.24, 0.35, 0.45), black, 0, 1.2, 0.55);
  add(g, box(0.75, 0.75, 0.8), white, 0, 1.75, 1.4);
  add(g, box(0.66, 0.38, 0.25), mat(0xffa3b5), 0, 1.55, 1.86);
  for (const x of [-0.28, 0.28]) add(g, box(0.12, 0.3, 0.12), mat(0xfff0c8), x, 2.25, 1.3);
  for (const x of [-0.48, 0.48]) add(g, box(0.3, 0.12, 0.16), black, x, 1.95, 1.3);
  for (const x of [-0.4, 0.4]) for (const z of [-0.75, 0.75]) add(g, box(0.24, 0.85, 0.24), white, x, 0.43, z);
  add(g, box(0.1, 0.8, 0.1), black, 0, 1.3, -1.15);
  return g;
}

export function makeSheep() {
  const g = new THREE.Group();
  const wool = add(g, new THREE.IcosahedronGeometry(0.85, 1), mat(0xf7f4ea), 0, 1.15, 0);
  wool.scale.set(1, 0.85, 1.25);
  const black = mat(0x2a2a2a);
  add(g, box(0.5, 0.55, 0.6), black, 0, 1.4, 1.1);
  for (const x of [-0.32, 0.32]) add(g, box(0.25, 0.1, 0.15), black, x, 1.55, 1.0);
  for (const x of [-0.35, 0.35]) for (const z of [-0.55, 0.55]) add(g, box(0.16, 0.7, 0.16), black, x, 0.35, z);
  return g;
}

export function makeRock() {
  const g = new THREE.Group();
  const big = add(g, new THREE.DodecahedronGeometry(1.2, 0), mat(0x8d8d8d), 0, 0.9, 0);
  big.scale.set(1.2, 0.85, 1);
  add(g, new THREE.DodecahedronGeometry(0.5, 0), mat(0x7a7a7a), 1.1, 0.4, 0.6);
  return g;
}

// ---- Ház --------------------------------------------------------
export function makeHouse(wall, roof) {
  const g = new THREE.Group();
  add(g, box(4, 3, 4), mat(wall), 0, 1.5, 0);
  const r = add(g, new THREE.ConeGeometry(3.3, 2.2, 4), mat(roof), 0, 4.1, 0);
  r.rotation.y = Math.PI / 4;
  add(g, box(0.9, 1.6, 0.1), mat(0x7a4a26), 0, 0.8, 2.02);
  for (const x of [-1.2, 1.2]) add(g, box(0.8, 0.8, 0.1), mat(0x9fe0ff), x, 1.9, 2.02);
  add(g, box(0.5, 1.2, 0.5), mat(0x9b3b2b), 1, 4.6, -0.6);
  return g;
}

// ---- Csillag ----------------------------------------------------
export function starGeometry() {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i / 10) * Math.PI * 2;
    const rad = i % 2 ? 0.4 : 0.9;
    const x = Math.cos(a) * rad, y = Math.sin(a) * rad;
    i ? s.lineTo(x, y) : s.moveTo(x, y);
  }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.25, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 1 });
  g.center();
  return g;
}
