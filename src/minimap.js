// Kis térkép a jobb felső sarokban: sínek, állomások (kezdőbetűvel és
// várakozók számával), csillagok, akadályok, a választott útvonal (sárga
// nyilakkal) és a vonat. Élesen rajzol nagy felbontású kijelzőn is.
import { TUNNELS } from './track.js';

const STATION_LETTER = (name) => name[0].toUpperCase();

export function createMinimap(canvas, { edges, stations, lake }) {
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1, sc = 1, ox = 0, oz = 0, base = null;

  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const e of Object.values(edges)) for (const p of e.pts) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
  }
  const mx = (x) => ox + (x - minX) * sc;
  const my = (z) => oz + (z - minZ) * sc;

  function polyline(g, e, i0 = 0, i1 = e.n, stride = 3) {
    g.beginPath();
    for (let i = i0; i <= i1; i += stride) {
      const p = e.pts[i];
      i === i0 ? g.moveTo(mx(p.x), my(p.z)) : g.lineTo(mx(p.x), my(p.z));
    }
    const last = e.pts[i1];
    g.lineTo(mx(last.x), my(last.z));
    g.stroke();
  }

  function setup() {
    const cssW = canvas.clientWidth || 240, cssH = canvas.clientHeight || 240;
    dpr = Math.min(devicePixelRatio || 1, 3);
    if (cssW === W && cssH === H && base && canvas.width === Math.round(cssW * dpr)) return;
    W = cssW; H = cssH;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const pad = W * 0.07;
    sc = Math.min((W - 2 * pad) / (maxX - minX), (H - 2 * pad) / (maxZ - minZ));
    ox = (W - (maxX - minX) * sc) / 2;
    oz = (H - (maxZ - minZ) * sc) / 2;

    base = document.createElement('canvas');
    base.width = canvas.width; base.height = canvas.height;
    const b = base.getContext('2d');
    b.scale(dpr, dpr);
    const grad = b.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#b6e391'); grad.addColorStop(1, '#8fcf6c');
    b.fillStyle = grad;
    b.fillRect(0, 0, W, H);
    // tó
    b.fillStyle = '#5cc3ee'; b.strokeStyle = '#e8d49a'; b.lineWidth = 3;
    b.beginPath(); b.arc(mx(lake.x), my(lake.z), lake.r * sc, 0, Math.PI * 2); b.fill(); b.stroke();
    // sínek: sötét szegély + világos belső
    const lw = Math.max(3, W / 60);
    b.lineCap = b.lineJoin = 'round';
    // hegyek az alagutak fölött
    const range = (T, pad) => [Math.max(0, Math.round((T.s0 - pad) / T.edge.step)), Math.min(T.edge.n, Math.round((T.s1 + pad) / T.edge.step))];
    for (const T of TUNNELS) {
      const [i0, i1] = range(T, 10);
      b.strokeStyle = '#8f7d63'; b.lineWidth = T.W * 1.3 * sc;
      polyline(b, T.edge, i0, i1);
      b.strokeStyle = '#ab9b80'; b.lineWidth = T.W * 0.7 * sc;
      polyline(b, T.edge, i0, i1);
    }
    b.strokeStyle = '#6d6052'; b.lineWidth = lw * 1.8;
    for (const e of Object.values(edges)) polyline(b, e);
    b.strokeStyle = '#ffffff'; b.lineWidth = lw * 0.8;
    for (const e of Object.values(edges)) polyline(b, e);
    // az alagútban szaggatott, sötét vonal
    for (const T of TUNNELS) {
      const [i0, i1] = range(T, 0);
      b.strokeStyle = '#4a4038'; b.lineWidth = lw * 1.8;
      polyline(b, T.edge, i0, i1);
      b.setLineDash([lw * 1.2, lw * 1.2]); b.strokeStyle = '#d9cbb5'; b.lineWidth = lw * 0.7;
      polyline(b, T.edge, i0, i1);
      b.setLineDash([]);
    }
  }

  function arrowAt(e, s, size) {
    const i = Math.min(e.n - 1, Math.max(0, Math.round(s / e.step)));
    const p = e.pts[i], t = e.tans[i];
    ctx.save();
    ctx.translate(mx(p.x), my(p.z));
    ctx.rotate(Math.atan2(t.z, t.x));
    ctx.beginPath();
    ctx.moveTo(size, 0); ctx.lineTo(-size * 0.7, size * 0.8); ctx.lineTo(-size * 0.7, -size * 0.8); ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function star(x, y, r) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i / 10) * Math.PI * 2, rr = i % 2 ? r * 0.45 : r;
      i ? ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }

  const ROUTE_LEN = 150; // ennyi méternyi útvonal látszik sárgán a vonat előtt

  function draw({ segs: allSegs, trainPos, trainDir, stars, obstacles, onboard = [], time = 0 }) {
    setup();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(base, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const u = W / 240; // méretezési egység
    const segs = allSegs.filter((g) => g.offset < ROUTE_LEN)
      .map((g) => ({ ...g, to: Math.min(g.to, g.from + ROUTE_LEN - g.offset) }));
    ctx.lineCap = ctx.lineJoin = 'round';

    // választott útvonal: sötét szegély + élénk sárga, irány-nyilakkal
    for (const [color, w] of [['#7a5a00', 9 * u], ['#ffe14d', 5 * u]]) {
      ctx.strokeStyle = color; ctx.lineWidth = w;
      for (const g of segs) {
        const i0 = Math.floor(g.from / g.edge.step), i1 = Math.min(g.edge.n, Math.ceil(g.to / g.edge.step));
        if (i1 > i0) polyline(ctx, g.edge, i0, i1, 2);
      }
    }
    ctx.fillStyle = '#7a5a00';
    for (const g of segs) {
      for (let d = Math.ceil((g.offset + 30) / 70) * 70 - g.offset; d < g.to - g.from; d += 70) {
        if (d > 0) arrowAt(g.edge, g.from + d, 4.5 * u);
      }
    }

    // csillagok
    ctx.fillStyle = '#ffd400'; ctx.strokeStyle = '#8a6a00'; ctx.lineWidth = 1;
    for (const s of stars) if (s.active) star(mx(s.mesh.position.x), my(s.mesh.position.z), 3.6 * u);

    // állomások: színes kör kezdőbetűvel, várakozók száma, cél-állomás lüktet
    const pulse = 0.5 + 0.5 * Math.sin(time * 6);
    for (const st of stations) {
      const x = mx(st.center.x), y = my(st.center.z), r = 10 * u;
      if (onboard.includes(st)) {
        ctx.strokeStyle = st.color; ctx.lineWidth = 3 * u;
        ctx.globalAlpha = 0.4 + 0.6 * pulse;
        ctx.beginPath(); ctx.arc(x, y, r + (4 + pulse * 4) * u, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = st.color; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3 * u;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#1d3f8a';
      ctx.font = `bold ${12 * u}px "Trebuchet MS", sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(STATION_LETTER(st.name), x, y + 0.5 * u);
      if (st.waiting.length) {
        const bx = x + r * 0.85, by = y - r * 0.85;
        ctx.fillStyle = '#fff'; ctx.strokeStyle = '#1d3f8a'; ctx.lineWidth = 1.5 * u;
        ctx.beginPath(); ctx.arc(bx, by, 6 * u, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#1d3f8a';
        ctx.font = `bold ${9 * u}px "Trebuchet MS", sans-serif`;
        ctx.fillText(String(st.waiting.length), bx, by + 0.5 * u);
      }
    }

    // akadályok: piros kör felkiáltójellel
    for (const o of obstacles) {
      if (o.state !== 'idle' && o.state !== 'enter') continue;
      const x = mx(o.group.position.x), y = my(o.group.position.z), r = (6 + pulse * 1.5) * u;
      ctx.fillStyle = '#e53935'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 * u;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = `bold ${10 * u}px "Trebuchet MS", sans-serif`;
      ctx.fillText('!', x, y + 0.5 * u);
    }

    // vonat: nagy kék nyíl sárga szegéllyel és fehér udvarral
    ctx.save();
    ctx.translate(mx(trainPos.x), my(trainPos.z));
    ctx.rotate(Math.atan2(trainDir.z, trainDir.x));
    const s = 9 * u;
    ctx.beginPath();
    ctx.moveTo(s * 1.4, 0); ctx.lineTo(-s, s * 0.9); ctx.lineTo(-s * 0.5, 0); ctx.lineTo(-s, -s * 0.9); ctx.closePath();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 6 * u; ctx.stroke();
    ctx.fillStyle = '#2a55b5'; ctx.fill();
    ctx.strokeStyle = '#ffc62e'; ctx.lineWidth = 2.5 * u; ctx.stroke();
    ctx.restore();
  }
  return { draw };
}
