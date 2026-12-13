// Grafikai minőség: telefonon/tableten könnyebb beállítások, hogy folyamatosan fusson.
// Kézzel is felülírható az URL-ben: ?q=low vagy ?q=high
const param = new URLSearchParams(location.search).get('q');
const coarse = matchMedia('(pointer: coarse)').matches;
const smallScreen = Math.min(screen.width, screen.height) < 700;

export const MOBILE = coarse || smallScreen;
const low = param ? param === 'low' : MOBILE;

export const Q = low
  ? { name: 'low', maxPixelRatio: 1.5, minPixelRatio: 0.7, shadow: 1024, groundSeg: 90, trees: 230, forestExtra: 220, flowers: 250, tuftStep: 4.5 }
  : { name: 'high', maxPixelRatio: 2, minPixelRatio: 1, shadow: 2048, groundSeg: 125, trees: 380, forestExtra: 400, flowers: 600, tuftStep: 2.2 };
