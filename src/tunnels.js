import * as THREE from 'three';
import { TUNNELS, TUN_CUT, sampleAt, rightOf } from './track.js';
import { PAL } from './colors.js';

// ---------------------------------------------------------------
// Alagutak: hegy a sín fölött, bevágás a két bejárat előtt, kőből
// rakott kapu, belül boltíves cső lámpákkal és kőbordákkal.
// A hegy formája a sín menti (a) és a sínre merőleges (x) távolságból számol.
// ---------------------------------------------------------------
export const ARCH_HALF = 4.4;   // a cső fél szélessége
export const WALL_H = 4.2;      // függőleges fal magassága; a boltív teteje WALL_H + ARCH_HALF
const PORTAL_H = 11.5;          // a hegy magassága a kapu fölött
const smooth = THREE.MathUtils.smoothstep;
const UP = new THREE.Vector3(0, 1, 0);

function bodyHeight(T, x, a) {
  const ax = Math.abs(x), W = T.W, L = T.len;
  const bell = ax < 7 ? 1 : 0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, (ax - 7) / (W - 7)));
  const H = PORTAL_H + (T.H - PORTAL_H) * smooth(Math.min(a, L - a), 0, 28);
  const n = (Math.sin(x * 0.35 + a * 0.13 + T.seed) * 1.4 + Math.sin(a * 0.31 - x * 0.21 + T.seed * 2) * 1.0) * smooth(ax, 7, 11);
  return H * bell + n * bell - 1.5 * smooth(ax, W - 5, W);
}
// a hegy magassága a sín szintje fölött; a < 0 vagy a > L: bevágás
function heightAt(T, x, a) {
  if (a >= 0 && a <= T.len) return bodyHeight(T, x, a);
  const o = a < 0 ? -a : a - T.len;
  const edgeA = a < 0 ? 0 : T.len;
  const ch = 7 + o * 0.45;
  return bodyHeight(T, x, edgeA) * smooth(Math.abs(x), ch, ch + 9) * (1 - smooth(o, 0, TUN_CUT)) - 1.5 * smooth(o, TUN_CUT - 6, TUN_CUT);
}

// Az alagút tengelye (a bevágásokkal együtt) 1 m-es lépésekben.
for (const [k, T] of TUNNELS.entries()) {
  T.len = T.s1 - T.s0;
  T.H = 17 + T.len * 0.04;
  T.seed = k * 3.7 + 1;
  T.axis = [];
  for (let a = -TUN_CUT; a <= T.len + TUN_CUT + 0.01; a += 1) {
    const { p, t } = sampleAt(T.edge, T.s0 + a);
    T.axis.push({ a, p, r: rightOf(t) });
  }
}

// A hegyfelszín magassága egy világ-pontban (fák elhelyezéséhez); -Infinity, ha nincs ott hegy.
export function mountainHeight(x, z) {
  let best = -Infinity;
  for (const T of TUNNELS) {
    const ax0 = T.axis[0].p, R = T.W + T.len + TUN_CUT * 2;
    if ((x - ax0.x) ** 2 + (z - ax0.z) ** 2 > R * R) continue;
    let bi = -1, bd = Infinity;
    for (let i = 0; i < T.axis.length; i++) {
      const p = T.axis[i].p, d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < bd) { bd = d; bi = i; }
    }
    const A = T.axis[bi];
    const lat = (x - A.p.x) * A.r.x + (z - A.p.z) * A.r.z;
    if (Math.abs(lat) > T.W || bi === 0 || bi === T.axis.length - 1) continue;
    best = Math.max(best, A.p.y + heightAt(T, lat, A.a));
  }
  return best;
}

// ---- Megjelenítés ------------------------------------------------------
function stoneTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#b9ad9c'; g.fillRect(0, 0, 256, 256);
  const rows = 6, h = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * 32;
    for (let x = -off; x < 256; x += 64) {
      const l = 62 + Math.random() * 14;
      g.fillStyle = `hsl(${30 + Math.random() * 10}, ${10 + Math.random() * 10}%, ${l}%)`;
      g.fillRect(x + 2, r * h + 2, 60, h - 4);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// A boltív körvonala (x, y) a sín síkjában, balról jobbra a tetején át.
function archOutline(half, wall, seg = 14, y0 = 0) {
  const pts = [[-half, y0], [-half, wall]];
  for (let i = 1; i < seg; i++) {
    const th = Math.PI - (Math.PI * i) / seg;
    pts.push([Math.cos(th) * half, wall + Math.sin(th) * half]);
  }
  pts.push([half, wall], [half, y0]);
  return pts;
}

const toWorld = (A, x, y) => A.p.clone().addScaledVector(A.r, x).addScaledVector(UP, y);

function mountainMesh(T, mat) {
  // három rács: bejárati bevágás, hegytest, kijárati bevágás
  const nx = Math.ceil(T.W / 1.4);
  const xs = [];
  for (let i = -nx; i <= nx; i++) xs.push((T.W * i) / nx);
  const pos = [], col = [];
  const c = new THREE.Color();
  const strip = (a0, a1, step) => {
    const n = Math.max(1, Math.round((a1 - a0) / step));
    const rows = [];
    for (let k = 0; k <= n; k++) {
      const a = a0 + ((a1 - a0) * k) / n;
      const A = axisAt(T, a);
      // a bevágás a kapu síkjában is a bevágás profilját használja (a különbséget a kapu fala zárja)
      const ha = a0 < 0 && a >= -1e-9 ? -1e-6 : a0 >= T.len && a <= T.len + 1e-9 ? T.len + 1e-6 : a;
      rows.push(xs.map((x) => toWorld(A, x, heightAt(T, x, ha))));
    }
    for (let k = 0; k < n; k++) {
      for (let i = 0; i < xs.length - 1; i++) {
        const p00 = rows[k][i], p01 = rows[k][i + 1], p10 = rows[k + 1][i], p11 = rows[k + 1][i + 1];
        for (const tri of [[p00, p01, p10], [p01, p11, p10]]) {
          const nrm = tri[1].clone().sub(tri[0]).cross(tri[2].clone().sub(tri[0])).normalize();
          if (nrm.y < 0) nrm.negate();
          const yAvg = (tri[0].y + tri[1].y + tri[2].y) / 3 - T.axis[0].p.y;
          if (yAvg > T.H - 1.2 && nrm.y > 0.8) c.setHSL(0.6, 0.05, 0.93);    // hófolt a csúcson
          else if (nrm.y < 0.62) c.setHSL(0.07, 0.12, 0.42 + Math.random() * 0.06); // meredek: szikla
          else if (yAvg > 9) c.setHSL(0.2 + Math.random() * 0.03, 0.3, 0.42 + Math.random() * 0.05);
          else c.setHSL(0.26 + Math.random() * 0.03, 0.45, 0.38 + Math.random() * 0.05);
          for (const p of tri) { pos.push(p.x, p.y, p.z); col.push(c.r, c.g, c.b); }
        }
      }
    }
  };
  strip(-TUN_CUT, 0, 2);
  strip(0, T.len, 2);
  strip(T.len, T.len + TUN_CUT, 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

function axisAt(T, a) {
  const f = THREE.MathUtils.clamp(a + TUN_CUT, 0, T.axis.length - 1);
  const i = Math.min(Math.floor(f), T.axis.length - 2), k = f - i;
  const A = T.axis[i], B = T.axis[i + 1];
  return { a, p: A.p.clone().lerp(B.p, k), r: A.r.clone().lerp(B.r, k).normalize() };
}

// Kapu: a hegytest és a bevágás közötti függőleges kőfal, kivágva a boltív.
function portalMesh(T, atEnd, stoneMat) {
  const A = axisAt(T, atEnd ? T.len : 0);
  const aIn = atEnd ? T.len : 0, aOut = atEnd ? T.len + 1e-6 : -1e-6;
  const X = 16.5, xs = [];
  for (let x = -X; x <= X + 1e-6; x += 0.75) xs.push(x);
  const shape = new THREE.Shape();
  const bottom = (x) => Math.max(0, heightAt(T, x, aOut));
  shape.moveTo(-X, bottom(-X));
  for (const x of xs) {
    if (x > -ARCH_HALF && x < ARCH_HALF) continue;
    if (x >= ARCH_HALF) break;
    shape.lineTo(x, bottom(x));
  }
  for (const [x, y] of archOutline(ARCH_HALF, WALL_H)) shape.lineTo(x, y);
  for (const x of xs) if (x > ARCH_HALF) shape.lineTo(x, bottom(x));
  for (let i = xs.length - 1; i >= 0; i--) shape.lineTo(xs[i], heightAt(T, xs[i], aIn) + 0.02);
  const g = new THREE.ShapeGeometry(shape);
  const p = g.attributes.position;
  const out = sampleAt(T.edge, T.s0 + (atEnd ? T.len : 0)).t.multiplyScalar(atEnd ? 0.04 : -0.04);
  for (let i = 0; i < p.count; i++) {
    const w = toWorld(A, p.getX(i), p.getY(i)).add(out);
    p.setXYZ(i, w.x, w.y, w.z);
  }
  // téglaminta: 4 m-es csempék
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 4, uv.getY(i) / 4);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, stoneMat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

// Díszes boltív-keret a kapu körül (kiemelkedő narancs kő, középen zárókő).
function portalFrame(T, atEnd, frameMat, keyMat) {
  const outer = archOutline(ARCH_HALF + 1.1, WALL_H, 16, 0);
  const inner = archOutline(ARCH_HALF, WALL_H, 16, 0);
  const shape = new THREE.Shape();
  outer.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  for (let i = inner.length - 1; i >= 0; i--) shape.lineTo(inner[i][0], inner[i][1]);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.7, bevelEnabled: false });
  const grp = new THREE.Group();
  grp.add(new THREE.Mesh(geo, frameMat));
  const key = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.5, 0.9), keyMat);
  key.position.set(0, WALL_H + ARCH_HALF + 0.55, 0.35);
  grp.add(key);
  const s = T.s0 + (atEnd ? T.len : 0);
  const { p, t } = sampleAt(T.edge, s);
  const dir = atEnd ? t.clone() : t.clone().negate(); // kifelé néz
  grp.position.copy(p).addScaledVector(dir, -0.25);
  grp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.setY(0).normalize());
  grp.traverse((o) => { o.castShadow = true; });
  return grp;
}

// A cső belseje: boltíves fal + padló a sín két oldalán; a lámpák körül
// meleg fényfolt (saját „glow” attribútum az emisszív fényhez).
function tubeMesh(T, lamps, mat) {
  const prof = [[-1.8, 0.06], ...archOutline(ARCH_HALF, WALL_H, 16, 0.06), [1.8, 0.06]];
  const cum = [0];
  for (let i = 1; i < prof.length; i++) cum.push(cum[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]));
  const n = Math.ceil(T.len + 0.6);
  const pos = [], uv = [], glow = [], idx = [];
  for (let k = 0; k <= n; k++) {
    const a = -0.3 + ((T.len + 0.6) * k) / n;
    const A = axisAt(T, a);
    for (let j = 0; j < prof.length; j++) {
      const w = toWorld(A, prof[j][0], prof[j][1]);
      pos.push(w.x, w.y, w.z);
      uv.push(cum[j] / 4, a / 4);
      let gl = 0;
      for (const L of lamps) gl += Math.exp(-w.distanceToSquared(L) / 10);
      glow.push(Math.min(1.4, gl * 1.2));
    }
    if (k < n) for (let j = 0; j < prof.length - 1; j++) {
      const i0 = k * prof.length + j, i1 = i0 + prof.length;
      idx.push(i0, i1, i0 + 1, i0 + 1, i1, i1 + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('glow', new THREE.Float32BufferAttribute(glow, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.receiveShadow = true;
  return m;
}

export function buildTunnels(scene) {
  if (!TUNNELS.length) return { setTopView() {} };
  const tex = stoneTexture();
  const mountainMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, transparent: true });
  const stoneMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, side: THREE.DoubleSide, transparent: true });
  const tubeTex = tex.clone(); tubeTex.needsUpdate = true;
  const tubeMat = new THREE.MeshStandardMaterial({ map: tubeTex, color: 0x9a9084, roughness: 1, side: THREE.DoubleSide, transparent: true });
  tubeMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float glow;\nvarying float vGlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.72, 0.38) * vGlow * 0.9;');
  };
  const frameMat = new THREE.MeshStandardMaterial({ color: PAL.orange, flatShading: true, roughness: 0.8 });
  const keyMat = new THREE.MeshStandardMaterial({ color: PAL.yellow ?? 0xffc62e, flatShading: true });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xffd98a });
  const ribMat = new THREE.MeshStandardMaterial({ color: 0x6f665c, flatShading: true, roughness: 1 });

  // kőbordák: a cső profilja kissé beljebb, 0,6 m vastagon
  const ribShape = new THREE.Shape();
  const ro = archOutline(ARCH_HALF + 0.05, WALL_H, 16, 0), ri = archOutline(ARCH_HALF - 0.35, WALL_H, 16, 0);
  ro.forEach(([x, y], i) => (i ? ribShape.lineTo(x, y) : ribShape.moveTo(x, y)));
  for (let i = ri.length - 1; i >= 0; i--) ribShape.lineTo(ri[i][0], ri[i][1]);
  const ribGeo = new THREE.ExtrudeGeometry(ribShape, { depth: 0.6, bevelEnabled: false }).translate(0, 0, -0.3);

  const mtnMats = [mountainMat, stoneMat, tubeMat];
  for (const T of TUNNELS) {
    const lamps = [];
    for (let a = 6, side = 1; a < T.len - 3; a += 10, side = -side) {
      const A = axisAt(T, a);
      lamps.push(toWorld(A, side * (ARCH_HALF - 0.25), WALL_H - 0.6));
    }
    scene.add(mountainMesh(T, mountainMat));
    scene.add(portalMesh(T, false, stoneMat), portalMesh(T, true, stoneMat));
    scene.add(portalFrame(T, false, frameMat, keyMat), portalFrame(T, true, frameMat, keyMat));
    scene.add(tubeMesh(T, lamps, tubeMat));

    const lampMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.35, 0.5, 0.7), lampMat, lamps.length);
    lamps.forEach((L, i) => lampMesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(L.x, L.y, L.z)));
    scene.add(lampMesh);

    const ribs = [];
    for (let a = 4; a < T.len - 2; a += 9) ribs.push(axisAt(T, a));
    const ribMesh = new THREE.InstancedMesh(ribGeo, ribMat, ribs.length);
    const q = new THREE.Quaternion(), m4 = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
    ribs.forEach((A, i) => {
      const fwd = new THREE.Vector3().crossVectors(A.r, UP).negate(); // előre = up × right
      q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), fwd);
      m4.compose(A.p, q, one);
      ribMesh.setMatrixAt(i, m4);
    });
    ribMesh.receiveShadow = true;
    scene.add(ribMesh);
  }

  // Felülnézetben a hegy átlátszóvá válik, amíg a vonat bent van.
  let op = 1;
  return {
    setTopView(on, dt) {
      const want = on ? 0.28 : 1;
      op += (want - op) * Math.min(1, dt * 4);
      for (const m of mtnMats) { m.opacity = op; m.depthWrite = op > 0.95; }
    },
  };
}
