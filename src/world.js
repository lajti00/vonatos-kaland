import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { edges, sampleAt, trackDistance, rightOf, MAP, STATION_SPOTS, LOOPS } from './track.js';
import { mat, add, makeHouse, makePerson } from './models.js';
import { Q } from './quality.js';
import { mountainHeight } from './tunnels.js';
import { buildPen, buildLake, buildButterflies } from './scenery.js';

export const LAKE = MAP.lake;

const smooth = (x, a, b) => THREE.MathUtils.smoothstep(x, a, b);

function noise(x, z) {
  return Math.sin(x * 0.021) * Math.cos(z * 0.017) * 4
    + Math.sin(x * 0.05 + 1.3) * Math.sin(z * 0.043 + 0.7) * 1.6
    + Math.sin((x + z) * 0.011) * 3 + 1.5;
}

export function groundHeight(x, z) {
  const lake = Math.hypot(x - LAKE.x, z - LAKE.z) - LAKE.r;
  if (lake < 0) return -1.2 * smooth(-lake, 0, 6);
  const d = trackDistance(x, z, 60);
  const f = smooth(d, 12, 45) * smooth(lake, 3, 25);
  const rim = smooth(Math.hypot(x, z), 260, 450) * 30 * smooth(d, 12, 60);
  return noise(x, z) * f + rim;
}

function buildGround(scene) {
  const geo = new THREE.PlaneGeometry(1000, 1000, Q.groundSeg, Q.groundSeg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, groundHeight(pos.getX(i), pos.getZ(i)));
  const g = geo.toNonIndexed();
  const p = g.attributes.position;
  const colors = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i += 3) {
    const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3;
    const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
    const z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    const lake = Math.hypot(x - LAKE.x, z - LAKE.z) - LAKE.r;
    if (lake < 5) c.set(0xe8d49a);
    else if (y > 22) c.set(0xf4f6f8);
    else if (y > 12) c.setHSL(0.25, 0.2, 0.5 + Math.random() * 0.05);
    else {
      // nagyobb, lágy rét-foltok apró véletlen eltéréssel (kevésbé "pöttyös")
      const patch = Math.sin(x * 0.013 + 2) * Math.cos(z * 0.011) * 0.5 + Math.sin((x - z) * 0.006) * 0.5;
      c.setHSL(0.255 + patch * 0.025 + Math.random() * 0.008, 0.5 + patch * 0.05, 0.41 + patch * 0.04 + Math.random() * 0.015 + y * 0.005);
    }
    for (let k = 0; k < 3; k++) colors.set([c.r, c.g, c.b], (i + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }));
  m.receiveShadow = true;
  scene.add(m);

  // hullámzó vízfelszín (a lapok csillognak a napfényben)
  const wgeo = new THREE.RingGeometry(0.01, LAKE.r, 48, 10);
  wgeo.rotateX(-Math.PI / 2);
  // a tó közepe mélyebb kék, a part felé világosabb türkiz
  {
    const wp = wgeo.attributes.position, wc = [], deep = new THREE.Color(0x2f8fd8), shallow = new THREE.Color(0x7fe0e8), cc = new THREE.Color();
    for (let i = 0; i < wp.count; i++) {
      const k = Math.hypot(wp.getX(i), wp.getZ(i)) / LAKE.r;
      cc.copy(deep).lerp(shallow, k * k);
      wc.push(cc.r, cc.g, cc.b);
    }
    wgeo.setAttribute('color', new THREE.Float32BufferAttribute(wc, 3));
  }
  const water = new THREE.Mesh(wgeo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.15, emissive: 0x1a5f8a, emissiveIntensity: 0.2, flatShading: true }));
  water.position.set(LAKE.x, 0.1, LAKE.z);
  scene.add(water);
  // tavirózsa levelek
  for (let i = 0; i < 9; i++) {
    const a = Math.random() * Math.PI * 2, rr = LAKE.r * (0.35 + Math.random() * 0.55);
    const pad = new THREE.Mesh(new THREE.CircleGeometry(0.9 + Math.random() * 0.6, 10, 0.4, Math.PI * 2 - 0.4), mat(0x3f9b2f));
    pad.rotation.x = -Math.PI / 2;
    pad.rotation.z = Math.random() * 6;
    pad.position.set(LAKE.x + Math.cos(a) * rr, 0.35, LAKE.z + Math.sin(a) * rr);
    scene.add(pad);
    if (i % 3 === 0) add(scene, new THREE.IcosahedronGeometry(0.3, 0), mat(0xff8fc0), pad.position.x, 0.5, pad.position.z);
  }
  return water;
}

function animateWater(water, t) {
  const pos = water.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, Math.sin(x * 0.35 + t * 1.6) * 0.12 + Math.cos(z * 0.3 - t * 1.2) * 0.12);
  }
  pos.needsUpdate = true;
  water.geometry.computeVertexNormals();
}

// tagolt, rétegzett színű hegy: zöld lábazat, szürke szikla, havas csúcs
function mountainGeometry(rad, h, snowy) {
  const g = new THREE.ConeGeometry(rad, h, 10, 5).toNonIndexed();
  const pos = g.attributes.position;
  const seed = Math.random() * 100;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const k = (y + h / 2) / h; // 0 lent, 1 fent
    if (k > 0.99 || k < 0.01) continue;
    const a = Math.atan2(z, x);
    const n = 1 + 0.18 * Math.sin(a * 3 + seed) + 0.1 * Math.sin(a * 7 + seed * 2) + 0.08 * Math.sin(k * 9 + a * 2);
    pos.setXYZ(i, x * n, y + Math.sin(a * 5 + seed) * h * 0.03, z * n);
  }
  // azonos csúcsok újraegyesítése nélkül is egybefüggő marad, mert a zaj determinisztikus
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i += 3) {
    const k = ((pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3 + h / 2) / h;
    if (snowy && k > 0.72) c.set(0xf7f9fc);
    else if (k > 0.38) c.setHSL(0.08, 0.08, 0.5 + Math.random() * 0.06);
    else c.setHSL(0.25 + Math.random() * 0.03, 0.35, 0.38 + Math.random() * 0.05);
    for (let j = 0; j < 3; j++) colors.set([c.r, c.g, c.b], (i + j) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

function makeWindmill() {
  const g = new THREE.Group();
  add(g, new THREE.CylinderGeometry(1.6, 2.4, 9, 8), mat(0xfff6e6), 0, 4.5, 0);
  add(g, new THREE.ConeGeometry(2.2, 2.6, 8), mat(0xd9483b), 0, 10.3, 0);
  add(g, new THREE.BoxGeometry(1, 1.6, 0.1), mat(0x7a4a26), 0, 0.8, 2.3);
  const hub = new THREE.Group();
  hub.position.set(0, 8.4, 2.1);
  g.add(hub);
  add(hub, new THREE.CylinderGeometry(0.35, 0.35, 0.6, 8).rotateX(Math.PI / 2), mat(0x7a4a26));
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i * Math.PI) / 2;
    hub.add(arm);
    add(arm, new THREE.BoxGeometry(0.2, 6, 0.1), mat(0x8b5a2b), 0, 3, 0.3);
    add(arm, new THREE.BoxGeometry(1.3, 4.6, 0.06), mat(0xfff1d0), 0.75, 3.5, 0.3);
  }
  return { group: g, hub };
}

function makeBird() {
  const g = new THREE.Group();
  const m = mat(0x333a44, { side: THREE.DoubleSide });
  const wingGeo = new THREE.BufferGeometry();
  wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.4, 0, 0, -0.4, 1.4, 0, 0], 3));
  wingGeo.computeVertexNormals();
  const l = new THREE.Mesh(wingGeo, m), r = new THREE.Mesh(wingGeo, m);
  r.scale.x = -1;
  g.add(l, r);
  return { group: g, l, r };
}

function nameSign(name, color) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.strokeStyle = color; g.lineWidth = 14;
  g.beginPath(); g.roundRect(8, 8, 496, 112, 24); g.fill(); g.stroke();
  g.fillStyle = color;
  g.beginPath(); g.arc(70, 64, 32, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#1d3f8a';
  g.font = 'bold 64px "Trebuchet MS", sans-serif';
  g.textBaseline = 'middle';
  g.fillText(name, 120, 68);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const WALLS = [0xfff1d0, 0xffd6e0, 0xd6f0ff, 0xe6ffd6, 0xfff7a8];
const ROOFS = [0xd9483b, 0xb5532c, 0x3b6fd9, 0x8a4fbf];
const pick = (a) => a[Math.floor(Math.random() * a.length)];

function buildStation(scene, def, houses) {
  const e = def.edge, s = def.s;
  const { p, t } = sampleAt(e, s);
  const r = rightOf(t);
  const center = p.clone().addScaledVector(r, 4.3);
  const g = new THREE.Group();
  g.position.copy(center);
  g.rotation.y = Math.atan2(t.x, t.z);
  scene.add(g);
  // A csoportban a +x a sín felé néz.
  add(g, new THREE.BoxGeometry(3.6, 0.9, 22), mat(0xd8d2c4), 0, 0.45, 0);
  add(g, new THREE.BoxGeometry(0.3, 0.06, 22), mat(0xffc62e), 1.6, 0.92, 0);
  for (const z of [-4.5, 4.5]) add(g, new THREE.BoxGeometry(0.2, 3.4, 0.2), mat(0x666666), -1.5, 2.6, z);
  add(g, new THREE.BoxGeometry(2.4, 0.25, 11), mat(def.color), -0.6, 4.35, 0);
  add(g, new THREE.BoxGeometry(0.6, 0.5, 3), mat(0x8b5a2b), -1.3, 1.15, -6.5);
  // névtábla
  for (const z of [6.2, 9.8]) add(g, new THREE.BoxGeometry(0.15, 3, 0.15), mat(0x666666), -1.6, 2.4, z);
  const tex = nameSign(def.name, def.color);
  for (const [x, ry] of [[-1.5, Math.PI / 2], [-1.7, -Math.PI / 2]]) {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.05), new THREE.MeshBasicMaterial({ map: tex }));
    b.position.set(x, 3.4, 8);
    b.rotation.y = ry;
    g.add(b);
  }
  // magas színes jelzőoszlop messziről is látszik
  add(g, new THREE.CylinderGeometry(0.15, 0.15, 7, 8), mat(0xffffff), -1.5, 4.4, -10);
  add(g, new THREE.SphereGeometry(0.8, 12, 8), mat(def.color), -1.5, 8.2, -10);

  const people = [-3, -1, 1, 3].map((z) => {
    const pp = makePerson(1);
    pp.group.position.set(0.4, 0.9, z);
    pp.group.visible = false;
    g.add(pp.group);
    return pp;
  });

  g.updateMatrixWorld(true);
  for (const [lx, lz] of [[-11, -7], [-12, 7], [-19, 0]]) {
    const w = g.localToWorld(new THREE.Vector3(lx, 0, lz));
    if (trackDistance(w.x, w.z, 10) < 8) continue;
    const h = makeHouse(pick(WALLS), pick(ROOFS));
    h.position.set(w.x, groundHeight(w.x, w.z), w.z);
    h.rotation.y = g.rotation.y + Math.PI / 2;
    scene.add(h);
    houses.push(w);
  }

  return { name: def.name, color: def.color, edge: e, s, group: g, center, people, waiting: [] };
}

export function buildWorld(scene) {
  const water = buildGround(scene);
  const houses = [];
  const stations = STATION_SPOTS.map((d) => buildStation(scene, d, houses));
  const blockers = [];

  // a hegyeken (alagút fölött) csak fa nő; ház, bokor, virág nem kerül oda
  const onMountain = (x, z) => mountainHeight(x, z) > groundHeight(x, z) + 0.3;
  const surface = (x, z) => Math.max(groundHeight(x, z), mountainHeight(x, z));
  // a hurok oldalnézeti kamerája és a hurok között szabad kilátás kell
  const loopView = LOOPS.map((L) => ({ a: L.center.clone().addScaledVector(L.right, -34), b: L.center.clone() }));
  const inLoopView = (x, z) => loopView.some(({ a, b }) => {
    const abx = b.x - a.x, abz = b.z - a.z;
    const k = THREE.MathUtils.clamp(((x - a.x) * abx + (z - a.z) * abz) / (abx * abx + abz * abz), 0, 1);
    return Math.hypot(x - a.x - abx * k, z - a.z - abz * k) < 9 + 6 * k;
  });
  const blocked = (x, z, minTrack, allowMountain = false) =>
    trackDistance(x, z, minTrack + 2) < minTrack
    || inLoopView(x, z)
    || (!allowMountain && onMountain(x, z))
    || Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 3
    || stations.some((st) => Math.hypot(x - st.center.x, z - st.center.z) < 16)
    || houses.some((h) => Math.hypot(x - h.x, z - h.z) < 6)
    || pens.some((p) => Math.hypot(x - p.x, z - p.z) < p.r);
  const pens = [];

  // néhány szétszórt ház
  for (let i = 0, n = 0; i < 200 && n < 10; i++) {
    const a = Math.random() * Math.PI * 2, rr = 60 + Math.random() * 200;
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    if (blocked(x, z, 14)) continue;
    const h = makeHouse(pick(WALLS), pick(ROOFS));
    h.position.set(x, groundHeight(x, z), z);
    h.rotation.y = Math.random() * Math.PI * 2;
    scene.add(h);
    houses.push(new THREE.Vector3(x, 0, z));
    n++;
  }

  // legelők kerítéssel, legelésző tehenekkel és bárányokkal
  const live = [];
  for (let i = 0; i < 600 && pens.length < 2; i++) {
    const a = Math.random() * Math.PI * 2, rr = 50 + Math.random() * 170;
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    const w = 20 + Math.random() * 6, d = 14 + Math.random() * 4, r = Math.hypot(w, d) / 2 + 2;
    if (pens.some((p) => Math.hypot(x - p.x, z - p.z) < 90)) continue;
    // a terület minden része szabad legyen és ne lejtsen nagyon
    let ok = true;
    const hs = [];
    for (let k = 0; k < 12 && ok; k++) {
      const px = x + Math.cos(k / 12 * 6.28) * r, pz = z + Math.sin(k / 12 * 6.28) * r;
      if (blocked(px, pz, 10) || blocked(x, z, r + 8)) ok = false;
      hs.push(groundHeight(px, pz));
    }
    if (!ok || Math.max(...hs) - Math.min(...hs) > 2.5) continue;
    live.push(buildPen(scene, { x, z, w, d, rot: Math.random() * Math.PI }, groundHeight));
    pens.push({ x, z, r });
  }
  live.push(buildLake(scene, LAKE, (x, z) => trackDistance(x, z, 20) > 12));

  // fák (instancing a sebességért)
  const spots = [];
  const tryTree = (x, z) => { if (!blocked(x, z, 6, true)) spots.push({ x, z, s: 0.7 + Math.random() * 0.8, round: Math.random() < 0.4 }); };
  for (let i = 0; i < 3000 && spots.length < Q.trees; i++) {
    const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * 380;
    tryTree(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  const cherrySt = stations.find((st) => /cseresznye/i.test(st.name));
  for (let i = 0; cherrySt && i < 45; i++) {
    const a = Math.random() * Math.PI * 2, rr = 20 + Math.random() * 60;
    const x = cherrySt.center.x + Math.cos(a) * rr, z = cherrySt.center.z + Math.sin(a) * rr;
    if (!blocked(x, z, 14, true)) spots.push({ x, z, s: 0.7 + Math.random() * 0.5, round: true });
  }
  const forest = stations.find((st) => st.name === MAP.forest);
  for (let i = 0; forest && i < Q.forestExtra; i++) {
    const a = Math.random() * Math.PI * 2, rr = 18 + Math.random() * 60;
    tryTree(forest.center.x + Math.cos(a) * rr, forest.center.z + Math.sin(a) * rr);
  }
  const trunkGeo = new THREE.CylinderGeometry(0.25, 0.35, 1.8, 6); trunkGeo.translate(0, 0.9, 0);
  // emeletes fenyő: három egymásra rakott kúp
  const coneGeo = mergeGeometries([
    new THREE.ConeGeometry(1.9, 2.6, 7).translate(0, 2.6, 0),
    new THREE.ConeGeometry(1.5, 2.3, 7).translate(0, 3.9, 0),
    new THREE.ConeGeometry(1.0, 2.0, 7).translate(0, 5.1, 0),
  ]);
  // lombos fa: több gömbből álló korona
  const ballGeo = mergeGeometries([
    new THREE.IcosahedronGeometry(1.7, 0).translate(0, 3.2, 0),
    new THREE.IcosahedronGeometry(1.2, 0).translate(1.0, 2.8, 0.4),
    new THREE.IcosahedronGeometry(1.2, 0).translate(-0.9, 3.0, -0.5),
    new THREE.IcosahedronGeometry(1.0, 0).translate(0.2, 4.3, 0.1),
  ]);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 0.9 });
  const cones = spots.filter((s) => !s.round), balls = spots.filter((s) => s.round);
  const trunks = new THREE.InstancedMesh(trunkGeo, mat(0x8b5a2b), spots.length);
  const coneMesh = new THREE.InstancedMesh(coneGeo, leafMat, cones.length);
  const ballMesh = new THREE.InstancedMesh(ballGeo, leafMat, balls.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
  const Y = new THREE.Vector3(0, 1, 0);
  const place = (mesh, list, colorize) => list.forEach((s, i) => {
    q.setFromAxisAngle(Y, Math.random() * 6.28);
    m4.compose(new THREE.Vector3(s.x, surface(s.x, s.z) - 0.1, s.z), q, new THREE.Vector3(s.s, s.s, s.s));
    mesh.setMatrixAt(i, m4);
    if (colorize) mesh.setColorAt(i, c.setHSL(0.24 + Math.random() * 0.1, 0.55, 0.32 + Math.random() * 0.12));
  });
  place(trunks, spots, false);
  // az oldalnézeti kamera ezeket kerüli (fa, ház, állomás)
  for (const sp of spots) blockers.push({ x: sp.x, z: sp.z, r: 1.9 * sp.s });
  place(coneMesh, cones, true);
  place(ballMesh, balls, true);
  // a Cseresznye állomás környékén virágzó cseresznyefák
  const cherry = stations.find((st) => /cseresznye/i.test(st.name));
  if (cherry) {
    balls.forEach((s, i) => {
      if (Math.hypot(s.x - cherry.center.x, s.z - cherry.center.z) < 90) ballMesh.setColorAt(i, c.setHSL(0.94 + Math.random() * 0.02, 0.95, 0.7 + Math.random() * 0.06));
    });
  }
  for (const m of [trunks, coneMesh, ballMesh]) { m.castShadow = true; m.receiveShadow = true; scene.add(m); }

  // fűcsomók és bokrok a sínek közelében (több részlet ott, ahol a kamera jár)
  const tufts = [], bushes = [];
  for (const e of Object.values(edges)) {
    for (let s = 0; s < e.length; s += Q.tuftStep) {
      const { p, t } = sampleAt(e, s);
      const r = rightOf(t);
      for (const side of [-1, 1]) {
        const off = side * (3 + Math.random() * 10);
        const x = p.x + r.x * off + (Math.random() - 0.5) * 2, z = p.z + r.z * off + (Math.random() - 0.5) * 2;
        if (blocked(x, z, 2.6)) continue;
        if (Math.random() < 0.08) bushes.push({ x, z }); else tufts.push({ x, z });
      }
    }
  }
  const tuftGeo = new THREE.ConeGeometry(0.22, 0.8, 4); tuftGeo.translate(0, 0.4, 0);
  const tuftMesh = new THREE.InstancedMesh(tuftGeo, leafMat, tufts.length * 3);
  let ti = 0;
  for (const tf of tufts) {
    for (let k = 0; k < 3; k++) {
      const x = tf.x + (Math.random() - 0.5) * 0.6, z = tf.z + (Math.random() - 0.5) * 0.6;
      q.setFromEuler(new THREE.Euler((Math.random() - 0.5) * 0.5, Math.random() * 6.28, (Math.random() - 0.5) * 0.5));
      const sc = 0.6 + Math.random() * 0.7;
      m4.compose(new THREE.Vector3(x, groundHeight(x, z), z), q, new THREE.Vector3(sc, sc, sc));
      tuftMesh.setMatrixAt(ti, m4);
      tuftMesh.setColorAt(ti, c.setHSL(0.23 + Math.random() * 0.06, 0.6, 0.38 + Math.random() * 0.1));
      ti++;
    }
  }
  scene.add(tuftMesh);
  const bushMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.9, 0), leafMat, bushes.length);
  bushes.forEach((b, i) => {
    const sc = 0.7 + Math.random() * 0.8;
    m4.compose(new THREE.Vector3(b.x, groundHeight(b.x, b.z) + 0.4 * sc, b.z), q.setFromAxisAngle(Y, Math.random() * 6.28), new THREE.Vector3(sc * 1.2, sc * 0.8, sc));
    bushMesh.setMatrixAt(i, m4);
    bushMesh.setColorAt(i, c.setHSL(0.27 + Math.random() * 0.05, 0.5, 0.3 + Math.random() * 0.08));
  });
  bushMesh.castShadow = true;
  scene.add(bushMesh);

  // virágok
  const flowers = [];
  for (let i = 0; i < 2000 && flowers.length < Q.flowers; i++) {
    const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * 220;
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    if (!blocked(x, z, 3.5)) flowers.push({ x, z });
  }
  const flowerMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.28, 0),
    new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true }), flowers.length);
  const FC = [0xff4d6d, 0xffd23f, 0xffffff, 0xb57bff, 0xff9f1c];
  flowers.forEach((f, i) => {
    m4.makeTranslation(f.x, groundHeight(f.x, f.z) + 0.25, f.z);
    flowerMesh.setMatrixAt(i, m4);
    flowerMesh.setColorAt(i, c.set(pick(FC)));
  });
  scene.add(flowerMesh);
  live.push(buildButterflies(scene, flowers.filter((f) => Math.hypot(f.x, f.z) < 160), groundHeight));

  // hegyek a láthatáron
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + Math.random() * 0.2;
    const rr = 410 + Math.random() * 50;
    const rad = 70 + Math.random() * 40, h = 80 + Math.random() * 80;
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    const mtn = new THREE.Mesh(mountainGeometry(rad, h, h > 105),
      new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }));
    mtn.position.set(x, h / 2 + 8, z);
    mtn.rotation.y = Math.random() * 6;
    scene.add(mtn);
  }

  // felhők
  const clouds = [];
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xaab8c6, flatShading: true });
  for (let i = 0; i < 20; i++) {
    const cg = new THREE.Group();
    const n = 6 + Math.floor(Math.random() * 4);
    for (let k = 0; k < n; k++) {
      const r = 3.5 + Math.random() * 4 * (1 - Math.abs(k / (n - 1) - 0.5));
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), cloudMat);
      m.position.set((k - n / 2) * 4.2, r * 0.35 + Math.random() * 1.5, Math.random() * 6 - 3);
      m.scale.y = 0.75; // laposabb alj, pufók teteje
      cg.add(m);
    }
    cg.scale.setScalar(0.8 + Math.random() * 0.6);
    cg.position.set(Math.random() * 800 - 400, 70 + Math.random() * 25, Math.random() * 800 - 400);
    scene.add(cg);
    clouds.push(cg);
  }

  // szélmalom egy szabad dombon
  const mills = [];
  for (let i = 0; i < 400 && mills.length < 2; i++) {
    const a = Math.random() * Math.PI * 2, rr = 60 + Math.random() * 180;
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    if (blocked(x, z, 22) || mills.some((m) => m.group.position.distanceTo(new THREE.Vector3(x, m.group.position.y, z)) < 120)) continue;
    const m = makeWindmill();
    m.group.position.set(x, groundHeight(x, z) - 0.2, z);
    m.group.rotation.y = Math.atan2(-x, -z); // a pálya közepe felé néz
    scene.add(m.group);
    mills.push(m);
  }

  // madárcsapat köröz
  const birds = [];
  for (let i = 0; i < 7; i++) {
    const b = makeBird();
    scene.add(b.group);
    birds.push({ ...b, off: i * 0.5, rad: 35 + Math.random() * 15, h: 32 + Math.random() * 8, phase: Math.random() * 6 });
  }

  let t = 0;
  function update(dt) {
    t += dt;
    for (const cg of clouds) {
      cg.position.x += dt * 2;
      if (cg.position.x > 420) cg.position.x = -420;
    }
    animateWater(water, t);
    for (const l of live) l.update(dt, t);
    for (const m of mills) m.hub.rotation.z -= dt * 0.8;
    const cx = Math.sin(t * 0.05) * 120, cz = Math.cos(t * 0.04) * 100;
    for (const b of birds) {
      const a = t * 0.35 + b.off;
      b.group.position.set(cx + Math.cos(a) * b.rad, b.h + Math.sin(t + b.phase) * 1.5, cz + Math.sin(a) * b.rad);
      b.group.rotation.y = -a; // repülési irányba fordul
      const flap = Math.sin(t * 9 + b.phase) * 0.6;
      b.l.rotation.z = flap; b.r.rotation.z = -flap;
    }
  }

  for (const h of houses) blockers.push({ x: h.x, z: h.z, r: 3.6 });
  for (const st of stations) {
    const { t } = sampleAt(st.edge, st.s);
    for (const k of [-10, -5, 0, 5, 10]) blockers.push({ x: st.center.x + t.x * k, z: st.center.z + t.z * k, r: 2.6 });
  }
  // Takarja-e valami a kilátást az a → b szakaszon?
  // (b a kamera: a hozzá közeli fa jobban takar, ezért ott szélesebb a sáv)
  function viewBlocked(ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
    let hits = 0;
    for (const o of blockers) {
      const k = THREE.MathUtils.clamp(((o.x - ax) * dx + (o.z - az) * dz) / L2, 0, 1);
      if (Math.hypot(o.x - ax - dx * k, o.z - az - dz * k) < o.r * (1 + k * 1.5)) hits++;
    }
    return hits;
  }

  return { stations, update, viewBlocked, pens };
}
