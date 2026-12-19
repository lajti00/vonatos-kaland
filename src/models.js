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

// Fényes festék: a gömbölyű részek (kazán, tető, kerekek) simán árnyalva.
const paint = (color, extra = {}) => mat(color, { roughness: 0.42, metalness: 0.12, flatShading: false, ...extra });
const STEEL = 0x3a3f4a;

// Küllős kerék: narancs küllők és agy (a rajz szerint), sötét acél abroncs,
// a nagy hajtókeréken ellensúly.
function wheel(parent, r, x, y, z, { spokes = 8, counter = false } = {}) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  const tyre = cyl(r, r, 0.22, 24); tyre.rotateZ(Math.PI / 2);
  add(g, tyre, paint(STEEL, { metalness: 0.5, roughness: 0.4 }));
  const rim = cyl(r * 0.86, r * 0.86, 0.26, 24); rim.rotateZ(Math.PI / 2);
  add(g, rim, paint(PAL.orangeDark));
  const disc = cyl(r * 0.72, r * 0.72, 0.18, 20); disc.rotateZ(Math.PI / 2);
  add(g, disc, paint(PAL.orange));
  const side = Math.sign(x) || 1;
  for (let i = 0; i < spokes; i++) {
    const sp = add(g, box(0.1, r * 1.5, 0.1), paint(PAL.orangeDark), side * 0.1, 0, 0);
    sp.rotation.x = (i / spokes) * Math.PI;
  }
  if (counter) {
    const cw = new THREE.CylinderGeometry(r * 0.62, r * 0.62, 0.1, 16, 1, false, -0.9, 1.8);
    cw.rotateZ(Math.PI / 2);
    add(g, cw, paint(PAL.blueDark), side * 0.14, 0, 0);
  }
  const hub = cyl(r * 0.22, r * 0.22, 0.4, 12); hub.rotateZ(Math.PI / 2);
  add(g, hub, paint(PAL.yellow));
  return { obj: g, r };
}

// Ütköző: talp + rúd + korong
function buffer(parent, x, y, z, dir) {
  const b = cyl(0.11, 0.11, 0.35, 10); b.rotateX(Math.PI / 2);
  add(parent, b, paint(STEEL, { metalness: 0.5 }), x, y, z + dir * 0.17);
  const head = cyl(0.22, 0.22, 0.07, 14); head.rotateX(Math.PI / 2);
  add(parent, head, paint(0x2b2b2b, { metalness: 0.6, roughness: 0.3 }), x, y, z + dir * 0.36);
}

// Vízszintes (z irányú) henger
function zcyl(rt, rb, len, seg = 24) { const c = cyl(rt, rb, len, seg); c.rotateX(Math.PI / 2); return c; }

// ---- Mozdony (a gyerekrajz alapján)---------------------------------
// Hátul magas kék fülke zöld ablakkal, elöl kék kazán, sárga
// keret és élek, nagy narancs kerekek, magas narancs kémény.
// Oldalról is részletes: küllős kerekek, mozgó hajtórúd és dugattyú,
// mozdonyvezető a fülkében. A modell előre a +z irányba néz.
export function createLoco() {
  const g = new THREE.Group();
  const blue = paint(PAL.blue), blueDark = paint(PAL.blueDark), yellow = paint(PAL.yellow), orange = paint(PAL.orange);
  const brass = paint(0xffd56b, { metalness: 0.6, roughness: 0.3 });
  const steel = paint(STEEL, { metalness: 0.5, roughness: 0.4 });
  const glass = mat(0x7fd36a, { transparent: true, opacity: 0.45, roughness: 0.1, metalness: 0.1, flatShading: false });
  const cabHide = []; // mozdonyvezető-nézetben ezek nem látszanak (takarnák a kilátást)

  // alváz, futódeszka és ütközőgerendák
  add(g, box(1.9, 0.34, 6.5), yellow, 0, 1.36, 0);
  for (const x of [-1, 1]) add(g, box(0.36, 0.08, 3.6), yellow, x * 1.12, 1.72, 1.3); // futódeszka a kazán mellett
  add(g, box(2.3, 0.42, 0.22), orange, 0, 1.36, 3.2);
  add(g, box(2.3, 0.42, 0.22), orange, 0, 1.36, -3.25);
  for (const x of [-0.75, 0.75]) { buffer(g, x, 1.36, 3.3, 1); buffer(g, x, 1.36, -3.35, -1); }

  // kazán: kerek kék henger sárga abroncsokkal, elöl sötétebb füstkamra ajtóval
  add(g, zcyl(0.86, 0.86, 3.4), blue, 0, 2.5, 1.15);
  for (const z of [0.1, 1.0, 1.9]) add(g, zcyl(0.9, 0.9, 0.1), yellow, 0, 2.5, z);
  add(g, zcyl(0.92, 0.92, 0.7), blueDark, 0, 2.5, 2.95);
  add(g, zcyl(0.96, 0.96, 0.08), yellow, 0, 2.5, 3.3);
  add(g, zcyl(0.62, 0.62, 0.06), paint(0x22305e), 0, 2.5, 3.33);
  add(g, zcyl(0.08, 0.08, 0.14), brass, 0, 2.5, 3.38);              // ajtókilincs
  add(g, box(1.5, 0.5, 3.4), blueDark, 0, 1.75, 1.25);              // nyereg a kazán alatt

  // kémény, gőzdóm, homokdóm, csengő, síp
  cabHide.push(
    add(g, cyl(0.3, 0.38, 1.7, 16), orange, 0, 3.95, 2.75),
    add(g, cyl(0.58, 0.34, 0.5, 16), orange, 0, 4.95, 2.75),
    add(g, cyl(0.6, 0.6, 0.1, 16), yellow, 0, 5.22, 2.75),
  );
  cabHide.push(
    add(g, cyl(0.42, 0.48, 0.45, 16), brass, 0, 3.45, 1.55),
    add(g, new THREE.SphereGeometry(0.42, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), brass, 0, 3.66, 1.55),
    add(g, cyl(0.34, 0.4, 0.35, 16), orange, 0, 3.4, 0.45),
    add(g, new THREE.SphereGeometry(0.34, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), orange, 0, 3.57, 0.45),
    add(g, new THREE.ConeGeometry(0.2, 0.3, 14, 1, true), brass, 0.0, 3.85, 2.15),
    add(g, cyl(0.05, 0.05, 0.4, 8), brass, 0.35, 3.45, 0.0),
  );

  // kapaszkodó a kazán oldalán
  for (const x of [-0.98, 0.98]) add(g, zcyl(0.035, 0.035, 3.0, 6), brass, x, 2.85, 1.3);

  // gőzhengerek elöl, két oldalt
  for (const x of [-1.3, 1.3]) {
    add(g, zcyl(0.33, 0.33, 0.95), blueDark, x, 1.2, 2.55);
    for (const z of [2.07, 3.03]) add(g, zcyl(0.37, 0.37, 0.07), yellow, x, 1.2, z);
  }

  // fülke: elöl, hátul és oldalt ablakos falak (a rajz zöld ablaka)
  const cab = new THREE.Group();
  cab.position.set(0, 0, -1.8);
  g.add(cab);
  add(cab, box(2.4, 1.15, 2.6), blue, 0, 2.1, 0);                 // alsó fal
  for (const x of [-1.14, 1.14]) {
    for (const z of [-1.2, 1.2]) add(cab, box(0.12, 1.4, 0.2), blue, x, 3.37, z);   // ablakoszlop
    add(cab, box(0.08, 1.3, 1.9), glass, x, 3.35, 0);              // oldalablak
    add(cab, box(0.1, 0.1, 2.0), yellow, x * 1.02, 2.7, 0);       // ablakkeret
    add(cab, box(0.1, 0.1, 2.0), yellow, x * 1.02, 4.0, 0);
    for (const z of [-1.0, 1.0]) add(cab, box(0.1, 1.4, 0.1), yellow, x * 1.02, 3.35, z);
  }
  for (const z of [-1.24, 1.24]) add(cab, box(2.4, 1.45, 0.12), blue, 0, 3.4, z);   // első és hátsó fal
  const pane = mat(0x7fd36a, { roughness: 0.15, metalness: 0.2, flatShading: false });
  for (const x of [-0.65, 0.65]) {
    add(cab, box(0.75, 0.6, 0.04), pane, x, 3.5, 1.32);
    add(cab, box(0.75, 0.6, 0.04), pane, x, 3.5, -1.32);
  }
  // ívelt, túlnyúló tető
  const roof = new THREE.CylinderGeometry(2.4, 2.4, 3.1, 24, 1, false, -0.62, 1.24).rotateX(-Math.PI / 2);
  add(cab, roof, new THREE.MeshStandardMaterial({ color: PAL.yellow, roughness: 0.42, metalness: 0.12, side: THREE.DoubleSide }), 0, 2.15, 0);
  for (const z of [-1.55, 1.55]) {
    const rim = new THREE.CylinderGeometry(2.42, 2.42, 0.1, 24, 1, true, -0.62, 1.24).rotateX(-Math.PI / 2);
    add(cab, rim, new THREE.MeshStandardMaterial({ color: PAL.orange, roughness: 0.5, side: THREE.DoubleSide }), 0, 2.15, z);
  }
  // sárga csillag-embléma a fülke oldalán
  const em = starGeometry();
  em.scale(0.38, 0.38, 0.4);
  for (const x of [-1.22, 1.22]) {
    const s = add(cab, em, paint(PAL.yellow, { emissive: 0x5a3c00 }), x, 2.15, 0);
    s.rotation.y = x > 0 ? Math.PI / 2 : -Math.PI / 2;
  }

  // mozdonyvezető sapkában
  const driver = makePerson(0.95, { color: 0x2a55b5, cap: true });
  driver.group.position.set(0.45, 1.85, -0.1);
  driver.group.rotation.y = Math.PI / 2 - 0.3;
  cab.add(driver.group);
  cabHide.push(driver.group);

  // fényszóró és terelő (rácsos)
  add(g, box(0.5, 0.42, 0.42), blueDark, 0, 3.5, 3.05);
  const lamp = zcyl(0.24, 0.24, 0.12, 16);
  add(g, lamp, mat(0xfff6b0, { emissive: 0xffe066, emissiveIntensity: 1.2, flatShading: false }), 0, 3.5, 3.29);
  add(g, zcyl(0.27, 0.27, 0.06, 16), brass, 0, 3.5, 3.26);
  for (let i = 0; i < 5; i++) {
    const x = -0.8 + i * 0.4;
    const bar = add(g, box(0.12, 0.85, 0.12), orange, x, 0.95, 3.5);
    bar.rotation.x = -0.55;
  }
  add(g, box(2.0, 0.14, 0.2), orange, 0, 1.28, 3.32);
  add(g, box(0.3, 0.3, 0.4), mat(PAL.dark), 0, 1.3, -3.6);        // kapocs

  const wheels = [
    wheel(g, 0.78, -1.08, 1.1, -1.55, { spokes: 6, counter: true }), wheel(g, 0.78, 1.08, 1.1, -1.55, { spokes: 6, counter: true }),
    wheel(g, 0.78, -1.08, 1.1, 0.25, { spokes: 6, counter: true }), wheel(g, 0.78, 1.08, 1.1, 0.25, { spokes: 6, counter: true }),
    wheel(g, 0.45, -0.85, 0.78, 2.6, { spokes: 4 }), wheel(g, 0.45, 0.85, 0.78, 2.6, { spokes: 4 }),
  ];

  // Hajtómű oldalanként: csatlórúd a két hajtókerék között, hajtórúd a
  // keresztfejtől a hátsó kerékig, dugattyúrúd a hengerből.
  const CRANK = 0.36, ZA = -1.55, ZB = 0.25, Y0 = 1.1, ROD_L = 1.4;
  const gear = [-1, 1].map((sx) => {
    const x = sx * 1.32;
    const coupling = add(g, box(0.1, 0.16, ZB - ZA + 0.3), paint(0xc9ccd4, { metalness: 0.7, roughness: 0.3 }), x, Y0, (ZA + ZB) / 2);
    const conn = add(g, box(0.1, 0.14, ROD_L), paint(0xc9ccd4, { metalness: 0.7, roughness: 0.3 }), x + sx * 0.1, Y0, 0);
    const piston = add(g, zcyl(0.05, 0.05, 1.2, 8), steel, sx * 1.3, 1.2, 0);
    const head = add(g, box(0.18, 0.24, 0.3), steel, sx * 1.36, 1.2, 0);
    for (const z of [ZA, ZB]) add(g, zcyl(0.07, 0.07, 0.04, 8).rotateZ(Math.PI / 2).rotateX(Math.PI / 2), brass, x + sx * 0.1, Y0, z);
    return { sx, coupling, conn, piston, head, phase: sx > 0 ? 0 : Math.PI / 2 };
  });

  const smokeOrigin = new THREE.Object3D();
  smokeOrigin.position.set(0, 5.4, 2.75);
  g.add(smokeOrigin);

  function roll(dist) {
    for (const w of wheels) w.obj.rotation.x = dist / w.r;
    const a0 = dist / 0.78;
    for (const r of gear) {
      const a = a0 + r.phase;
      const dy = -CRANK * Math.sin(a), dz = CRANK * Math.cos(a);
      r.coupling.position.y = Y0 + dy;
      r.coupling.position.z = (ZA + ZB) / 2 + dz;
      // keresztfej a henger vonalában csúszik; a hajtórúd a hátsó hajtókerék csapjához ér
      const pin = new THREE.Vector2(ZB + dz, Y0 + dy);
      const headZ = pin.x + Math.sqrt(ROD_L * ROD_L - (1.2 - pin.y) ** 2);
      r.head.position.z = headZ;
      r.piston.position.z = headZ + 0.6;
      r.conn.position.set(r.conn.position.x, (pin.y + 1.2) / 2, (pin.x + headZ) / 2);
      r.conn.rotation.x = -Math.atan2(1.2 - pin.y, headZ - pin.x);
    }
  }
  roll(0);
  return { group: g, roll, smokeOrigin, chimney: cabHide };
}

// ---- Nyitott utasvagon -------------------------------------------
// Kék kocsiszekrény sárga élekkel, zöld ablakok, faborítású padok,
// két forgóváz. Az utasok oldalról és felülről is látszanak.
export function createWagon() {
  const g = new THREE.Group();
  const blue = paint(PAL.blue), blueDark = paint(PAL.blueDark), yellow = paint(PAL.yellow), orange = paint(PAL.orange);
  const wood = mat(0xb9773d, { roughness: 0.75 });
  const glass = mat(0x7fd36a, { transparent: true, opacity: 0.5, roughness: 0.1, flatShading: false });
  add(g, box(2.0, 0.34, 7.0), yellow, 0, 1.36, 0);
  add(g, box(2.4, 0.18, 6.9), blueDark, 0, 1.62, 0);               // padló
  // oldalfalak ablakokkal: alsó sáv, ablakoszlopok, felső korlát
  for (const x of [-1.15, 1.15]) {
    add(g, box(0.12, 0.75, 6.9), blue, x, 2.05, 0);
    for (const z of [-3.35, -1.1, 1.1, 3.35]) add(g, box(0.14, 0.75, 0.18), blue, x, 2.8, z);
    for (const z of [-2.2, 0, 2.2]) add(g, box(0.06, 0.6, 2.0), glass, x, 2.78, z);
    add(g, box(0.18, 0.12, 6.95), yellow, x, 3.22, 0);
    add(g, box(0.16, 0.1, 6.95), yellow, x * 1.01, 2.43, 0);
    add(g, box(0.16, 0.08, 6.9), yellow, x * 1.01, 1.7, 0);
  }
  for (const z of [-3.42, 3.42]) {
    add(g, box(2.4, 1.5, 0.14), blue, 0, 2.4, z);
    add(g, box(2.5, 0.14, 0.2), orange, 0, 3.2, z);
  }
  // padok (háttámlával) – három sor
  for (const z of [2.2, 0, -2.2]) {
    add(g, box(2.0, 0.14, 0.75), wood, 0, 2.05, z);
    add(g, box(2.0, 0.6, 0.1), wood, 0, 2.35, z - 0.4);
  }
  // ütközők, kapocs, hátsó lámpa
  for (const z of [-3.6, 3.6]) {
    add(g, box(2.3, 0.4, 0.2), orange, 0, 1.36, z);
    for (const x of [-0.75, 0.75]) buffer(g, x, 1.36, z + Math.sign(z) * 0.05, Math.sign(z));
  }
  add(g, box(0.3, 0.3, 0.4), mat(PAL.dark), 0, 1.3, 3.8);
  add(g, zcyl(0.14, 0.14, 0.1, 12), mat(0xff4040, { emissive: 0xff2020, emissiveIntensity: 0.8 }), 0.85, 2.85, -3.52);

  // két forgóváz, mindegyiken két tengely
  const wheels = [];
  for (const zc of [-2.4, 2.4]) {
    for (const x of [-1.05, 1.05]) {
      add(g, box(0.14, 0.2, 2.0), blueDark, x * 1.13, 1.12, zc);
      for (const dz of [-0.55, 0.55]) add(g, zcyl(0.1, 0.1, 0.16).rotateY(Math.PI / 2), yellow, x * 1.14, 0.78, zc + dz);
    }
    add(g, box(1.9, 0.2, 0.5), blueDark, 0, 1.12, zc);
    for (const dz of [-0.55, 0.55]) for (const x of [-1.0, 1.0]) wheels.push(wheel(g, 0.42, x, 0.78, zc + dz, { spokes: 3 }));
  }

  const seats = [];
  for (const z of [2.2, 0, -2.2]) for (const x of [-0.5, 0.5]) {
    const p = makePerson(0.85);
    p.group.position.set(x, 1.95, z + 0.05);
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
// Szemmel, pirospozsgás arccal; a ruha színe mutatja, hova utazik.
const HAIR = [0x4a2c17, 0xe8c25a, 0x222222, 0xb5531c];
const skin = () => mat(0xffd2a6, { flatShading: false, roughness: 0.7 });
export function makePerson(scale = 1, { color = 0xffffff, cap = false } = {}) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.7 });
  add(g, cyl(0.28, 0.4, 1.0, 14), bodyMat, 0, 0.5, 0);
  for (const x of [-0.36, 0.36]) {
    const arm = add(g, cyl(0.09, 0.1, 0.7, 8), bodyMat, x, 0.6, 0.02);
    arm.rotation.z = x > 0 ? 0.25 : -0.25;
  }
  add(g, new THREE.SphereGeometry(0.31, 16, 12), skin(), 0, 1.27, 0);
  const black = mat(0x1a1a1a, { flatShading: false });
  for (const x of [-0.11, 0.11]) add(g, new THREE.SphereGeometry(0.045, 8, 6), black, x, 1.32, 0.27);
  for (const x of [-0.17, 0.17]) add(g, new THREE.SphereGeometry(0.06, 8, 6), mat(0xff9b9b, { flatShading: false }), x, 1.2, 0.24);
  const smile = new THREE.TorusGeometry(0.08, 0.018, 6, 12, Math.PI);
  smile.rotateZ(Math.PI);
  add(g, smile, black, 0, 1.2, 0.29);
  if (cap) {
    add(g, cyl(0.33, 0.33, 0.18, 16), mat(PAL.blueDark, { flatShading: false }), 0, 1.5, 0);
    add(g, box(0.4, 0.05, 0.25), mat(0x111111), 0, 1.42, 0.28);
    add(g, cyl(0.06, 0.06, 0.04, 8), mat(PAL.yellow), 0, 1.5, 0.33).rotation.x = Math.PI / 2;
  } else {
    add(g, new THREE.SphereGeometry(0.33, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2.2),
      mat(HAIR[Math.floor(Math.random() * HAIR.length)], { flatShading: false }), 0, 1.32, -0.02);
  }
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
