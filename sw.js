// Offline működés: az első megnyitáskor a telefon elmenti a játék összes
// fájlját, utána internet nélkül is indul. Ha van net, mindig a friss
// változatot tölti (és elmenti), így a frissítések maguktól megjönnek.
const VERSION = 'haladas-matricak-1';
const CACHE = `vonatos-kaland-${VERSION}`;
const THREE_CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0/';

const APP_FILES = [
  './', 'index.html', 'style.css', 'manifest.webmanifest',
  'assets/rajz.webp', 'assets/icon-192.png', 'assets/icon-512.png',
  'src/audio.js', 'src/colors.js', 'src/config.js', 'src/effects.js', 'src/gameplay.js',
  'src/hud.js', 'src/input.js', 'src/main.js', 'src/maps.js', 'src/minimap.js',
  'src/models.js', 'src/quality.js', 'src/track.js', 'src/tunnels.js', 'src/world.js',
  'src/puzzles.js', 'src/quiz.js', 'src/signals.js', 'src/scenery.js', 'src/progress.js',
];
const CDN_FILES = [
  `${THREE_CDN}build/three.module.js`,
  `${THREE_CDN}examples/jsm/utils/BufferGeometryUtils.js`,
  `${THREE_CDN}examples/jsm/environments/RoomEnvironment.js`,
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll([...APP_FILES, ...CDN_FILES])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('vonatos-kaland-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Hálózat először (max. 4 mp), ha nincs net vagy lassú: az elmentett változat.
async function networkFirst(req) {
  const cache = await caches.open(CACHE);
  try {
    const res = await Promise.race([
      fetch(req, { cache: 'no-cache' }),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 4000)),
    ]);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    if (req.mode === 'navigate') {
      const index = await cache.match('index.html');
      if (index) return index;
    }
    throw err;
  }
}

// A three.js fájlok verziószámozottak, sosem változnak: elég az elmentett.
async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) e.respondWith(networkFirst(req));
  else if (req.url.startsWith(THREE_CDN)) e.respondWith(cacheFirst(req));
});
