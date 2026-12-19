// A kezdőképernyőn választott pálya és mód. Az URL-ben (?map=...&mode=...)
// vagy a böngészőben elmentve maradnak meg; váltáskor az oldal újratölt.
const KEY = 'vonatosKaland.cfg';
const params = new URLSearchParams(location.search);
let saved = {};
try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { /* üres */ }

export const CONFIG = {
  map: params.get('map') || saved.map || 'volgy',
  mode: params.get('mode') || saved.mode || 'sima',
  task: params.get('task') || saved.task || 'konnyu',   // feladatok: konnyu | nehez | ki
};
export const EXTREME = CONFIG.mode === 'extrem';          // hurkokkal, magasabb dombokkal
export const COASTER = CONFIG.mode === 'hullam' || EXTREME;

export function setConfig(patch) {
  const c = { ...CONFIG, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* privát mód */ }
  params.set('map', c.map);
  params.set('mode', c.mode);
  params.set('task', c.task);
  location.search = params.toString();
}
