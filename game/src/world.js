// Aurora Vale world data: one island, six biomes, a lantern road joining
// nine landmarks. Everything is placed by a seeded generator so the vale is
// the same every visit, and the map the player opens matches the ground.

export const WORLD = { w: 5200, h: 3800 };

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2(x, y) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const LANDMARKS = [
  { id: 'village',    name: 'Lantern Village',    x: 2100, y: 2050, kind: 'village' },
  { id: 'windmill',   name: 'Windmill Hill',      x: 1480, y: 1220, kind: 'windmill' },
  { id: 'pinewatch',  name: 'Pinewatch Tower',    x: 940,  y: 780,  kind: 'tower' },
  { id: 'skybridge',  name: 'Skybridge Gate',     x: 3120, y: 1020, kind: 'gate' },
  { id: 'spire',      name: 'Crystal Spire',      x: 4080, y: 640,  kind: 'spire' },
  { id: 'lake',       name: 'Mirror Lake',        x: 3680, y: 1520, kind: 'lake' },
  { id: 'temple',     name: 'Sunken Temple',      x: 4380, y: 2680, kind: 'temple' },
  { id: 'lavender',   name: 'Lavender Steps',     x: 2420, y: 3180, kind: 'steps' },
  { id: 'lighthouse', name: 'Lighthouse of Tides', x: 660, y: 2960, kind: 'lighthouse' },
  { id: 'market',     name: 'Market of Bells',    x: 2820, y: 2280, kind: 'market' },
];

export const landmark = (id) => LANDMARKS.find((l) => l.id === id);

// The lantern road: routes a traveller can follow between landmarks.
export const ROADS = [
  [[2100, 2050], [1830, 1660], [1480, 1220], [1180, 980], [940, 780]],
  [[2100, 2050], [2520, 1760], [3120, 1020], [3600, 800], [4080, 640]],
  [[2100, 2050], [2820, 2280], [3520, 2420], [4380, 2680]],
  [[2820, 2280], [2620, 2760], [2420, 3180], [1560, 3260], [660, 2960]],
  [[3120, 1020], [3400, 1360], [3520, 1960], [3520, 2420]],
  [[1480, 1220], [1700, 1900], [2100, 2050]],
];

export function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx, cy = ay + t * dy;
  return Math.hypot(px - cx, py - cy);
}

export function distToRoad(x, y) {
  let best = 1e9;
  for (const road of ROADS) {
    for (let i = 0; i + 1 < road.length; i++) {
      best = Math.min(best, distToSegment(x, y, road[i][0], road[i][1], road[i + 1][0], road[i + 1][1]));
    }
  }
  return best;
}

// Coastline: a lopsided island, wider than it is tall.
export function coastValue(x, y) {
  const nx = (x - 2600) / 2480, ny = (y - 1900) / 1760;
  const ang = Math.atan2(ny, nx);
  const wobble = 0.055 * Math.sin(ang * 3 + 1.2) + 0.04 * Math.sin(ang * 5 - 0.6);
  return Math.sqrt(nx * nx + ny * ny) - wobble;
}

export function lakeValue(x, y) {
  const nx = (x - 3680) / 540, ny = (y - 1520) / 350;
  return Math.sqrt(nx * nx + ny * ny);
}

export function biomeAt(x, y) {
  const coast = coastValue(x, y);
  if (coast > 1.0) return 'sea';
  if (lakeValue(x, y) < 0.92) return 'lake';
  if (coast > 0.93) return 'beach';
  if (lakeValue(x, y) < 1.08) return 'shore';
  // wavy biome borders so regions melt into each other on ground and map
  const wob = Math.sin(x * 0.0042 + y * 0.0028) * 130 + Math.sin(y * 0.0071 - x * 0.0016) * 80;
  const wob2 = Math.cos(y * 0.0038 - x * 0.0024) * 120 + Math.sin(x * 0.0063) * 70;
  const snow = Math.hypot(x - 4080, y - 640);
  if (snow < 760 + wob) return 'snow';
  if (x > 3850 + wob && y > 2050 + wob2) return 'desert';
  if (y > 2720 + wob2 && x > 1350 + wob && x < 3450 + wob2) return 'lavender';
  if (x < 1950 + wob && y < 1750 + wob2) return 'pineforest';
  return 'meadow';
}

export const BIOME_COLORS = {
  sea:      ['#226b87', '#27748f'],
  lake:     ['#3799b4', '#3fa3bc'],
  beach:    ['#ecd9a8', '#e7d29c'],
  shore:    ['#e8d5a2', '#e2cc96'],
  snow:     ['#edf3fa', '#e4eef8'],
  desert:   ['#eabd76', '#e5b26a'],
  lavender: ['#8678bc', '#7e70b4'],
  pineforest: ['#3e794d', '#3a7348'],
  meadow:   ['#76b355', '#70ab50'],
};

export const HOUSES = [
  { x: 1920, y: 1920, w: 150, h: 110, roof: '#b5503c', wall: '#f3e3c2' },
  { x: 2260, y: 1900, w: 140, h: 104, roof: '#3e6f8e', wall: '#f7ecd4' },
  { x: 1880, y: 2210, w: 132, h: 100, roof: '#7a4a8e', wall: '#f1dfc0' },
  { x: 2280, y: 2220, w: 156, h: 112, roof: '#c07a2e', wall: '#f7ecd4' },
  { x: 2090, y: 1760, w: 124, h: 96,  roof: '#4a7a52', wall: '#f3e3c2' },
  { x: 1650, y: 2050, w: 118, h: 92,  roof: '#b5503c', wall: '#efe0c4' },
  { x: 2540, y: 2020, w: 120, h: 94,  roof: '#3e6f8e', wall: '#f7ecd4' },
];

export const STALLS = [
  { x: 2720, y: 2180, color: '#c94f4f' }, { x: 2920, y: 2180, color: '#3e7f9e' },
  { x: 2720, y: 2380, color: '#e0a83c' }, { x: 2920, y: 2380, color: '#6a9e4f' },
  { x: 2820, y: 2080, color: '#8a5aa8' },
];

export const NPCS = [
  { name: 'Mira',  role: 'Lantern keeper', x: 2100, y: 1980, color: '#c94f6d', hat: '#f2c14e',
    lines: ['The aurora has gone dark, traveller. Its five shards fell across the vale.',
            'Follow the lantern road. Your map (M) knows every landmark by name.',
            'Bring the shards back to me, and we will light the beacons together.'] },
  { name: 'Bram',  role: 'Windmill miller', x: 1560, y: 1330, color: '#7a5a3c', hat: '#e8dcc0',
    lines: ['Wind from the pine forest today. Good flour weather.',
            'A shard landed by my mill. Take it — it hums at night.'] },
  { name: 'Sella', role: 'Bell merchant', x: 2820, y: 2280, color: '#3e7f9e', hat: '#f2c14e',
    lines: ['Bells, ribbons, dried lavender! Everything rings in this market.',
            'Thorn slimes nest by the Sunken Temple. Mind your ankles, hero.'] },
  { name: 'Odo',   role: 'Lighthouse keeper', x: 760, y: 2880, color: '#44506e', hat: '#d8dde8',
    lines: ['Ships steer by my lamp. The beacons steer the aurora home.',
            'Light all three and the sky remembers its colours.'] },
  { name: 'Pip',   role: 'Cartwright', x: 2380, y: 2140, color: '#6a9e4f', hat: '#c94f4f',
    lines: ['That wind-cart? Press F to climb in. She flies on a straight road.',
            'Thread the five sky gates in her and the vale is yours.'] },
  { name: 'Wren',  role: 'Pinewatch scout', x: 1040, y: 860, color: '#4a7a52', hat: '#7a5a3c',
    lines: ['From the tower you can see the Crystal Spire glitter.',
            'Snow slows your boots. Sprint (Shift) and keep your stamina fed.'] },
  { name: 'Tamsin', role: 'Lavender farmer', x: 2420, y: 3080, color: '#8a5aa8', hat: '#f2e3f7',
    lines: ['Lavender rows run to the steps. Bees do half my work.',
            'A chest washed up by the shore. Yours if you can open it (E).'] },
  { name: 'Kett',  role: 'Temple digger', x: 4280, y: 2560, color: '#c07a2e', hat: '#e8dcc0',
    lines: ['The temple sank a thousand years ago. It still rings at dusk.',
            'Slimes guard the gold. Swing with Space or a click.'] },
];

export const SHARDS = [
  { x: 1560, y: 1120, place: 'Windmill Hill' },
  { x: 980,  y: 700,  place: 'Pinewatch Tower' },
  { x: 3680, y: 1180, place: 'Mirror Lake shore' },
  { x: 4460, y: 2820, place: 'Sunken Temple' },
  { x: 700,  y: 2820, place: 'Lighthouse of Tides' },
];

export const BEACONS = [
  { x: 940,  y: 900,  name: 'Pinewatch Beacon' },
  { x: 2890, y: 980,  name: 'Skybridge Beacon' },
  { x: 2420, y: 3300, name: 'Lavender Beacon' },
];

export const GATES = [
  { x: 2680, y: 2280, name: 'Gate of Bells' },
  { x: 3520, y: 2420, name: 'Gate of Sand' },
  { x: 4300, y: 2860, name: 'Gate of the Temple' },
  { x: 2420, y: 3040, name: 'Gate of Lavender' },
  { x: 1020, y: 3020, name: 'Gate of Tides' },
];

export const CHESTS = [
  { x: 1180, y: 620, coins: 40 }, { x: 3950, y: 900, coins: 60 },
  { x: 3300, y: 1850, coins: 35 }, { x: 4520, y: 2400, coins: 55 },
  { x: 1750, y: 3350, coins: 45 }, { x: 620, y: 2400, coins: 40 },
];

export const SLIME_HOMES = [
  [4280, 2780], [4480, 2580], [4180, 2520], [1200, 900],
  [820, 1050], [3380, 2050], [2650, 2950], [3900, 2300],
];

// Seeded scatter: trees, rocks, flowers and tufts that dress each biome.
export function scatterWorld() {
  const rnd = mulberry32(20261224);
  const trees = [], rocks = [], flowers = [], tufts = [], colliders = [];

  const clearOf = (x, y, pad) => {
    if (distToRoad(x, y) < pad) return false;
    if (Math.hypot(x - 2100, y - 2050) < 430) return false;   // village green
    if (Math.hypot(x - 2820, y - 2280) < 300) return false;   // market square
    for (const l of LANDMARKS) if (Math.hypot(x - l.x, y - l.y) < 150) return false;
    for (const h of HOUSES) if (Math.hypot(x - h.x, y - h.y) < 155) return false;
    for (const s of STALLS) if (Math.hypot(x - s.x, y - s.y) < 120) return false;
    for (const b of BEACONS) if (Math.hypot(x - b.x, y - b.y) < 135) return false;
    for (const s of SHARDS) if (Math.hypot(x - s.x, y - s.y) < 110) return false;
    for (const g of GATES) if (Math.hypot(x - g.x, y - g.y) < 125) return false;
    return true;
  };

  for (let i = 0; i < 2600 && trees.length < 720; i++) {
    const x = 200 + rnd() * (WORLD.w - 400), y = 200 + rnd() * (WORLD.h - 400);
    const b = biomeAt(x, y);
    if (b === 'sea' || b === 'lake' || b === 'beach' || b === 'shore') continue;
    const density = { pineforest: 0.92, meadow: 0.34, snow: 0.4, lavender: 0.1, desert: 0.16 }[b] ?? 0.3;
    if (rnd() > density || !clearOf(x, y, 78)) continue;
    const kind = b === 'desert' ? 'cactus' : (b === 'pineforest' || b === 'snow' || rnd() < 0.35) ? 'pine' : 'oak';
    const s = 0.8 + rnd() * 0.7;
    trees.push({ x, y, kind, s, hue: rnd(), snow: b === 'snow' });
    colliders.push({ x, y: y + 6, r: 16 * s });
  }

  for (let i = 0; i < 900 && rocks.length < 240; i++) {
    const x = 200 + rnd() * (WORLD.w - 400), y = 200 + rnd() * (WORLD.h - 400);
    const b = biomeAt(x, y);
    if (b === 'sea' || b === 'lake' || !clearOf(x, y, 62)) continue;
    const s = 0.6 + rnd() * 1.1;
    rocks.push({ x, y, s, seed: rnd() * 10, snow: b === 'snow', sand: b === 'desert' });
    if (s > 0.95) colliders.push({ x, y, r: 20 * s });
  }

  for (let i = 0; i < 5200 && flowers.length < 1100; i++) {
    const x = 200 + rnd() * (WORLD.w - 400), y = 200 + rnd() * (WORLD.h - 400);
    const b = biomeAt(x, y);
    if (b !== 'meadow' && b !== 'lavender' && b !== 'pineforest') continue;
    flowers.push({ x, y, c: rnd(), s: 0.7 + rnd() * 0.8 });
  }

  for (let i = 0; i < 4200 && tufts.length < 900; i++) {
    const x = 200 + rnd() * (WORLD.w - 400), y = 200 + rnd() * (WORLD.h - 400);
    const b = biomeAt(x, y);
    if (b === 'sea' || b === 'lake') continue;
    tufts.push({ x, y, s: 0.7 + rnd() * 0.9, lean: rnd() * 2 - 1, dry: b === 'desert' || b === 'beach' });
  }

  for (const h of HOUSES) colliders.push({ x: h.x, y: h.y + 10, r: h.w * 0.42 });
  for (const s of STALLS) colliders.push({ x: s.x, y: s.y, r: 52 });

  const coins = [];
  for (let i = 0; i < 70; i++) {
    const road = ROADS[(rnd() * ROADS.length) | 0];
    const seg = (rnd() * (road.length - 1)) | 0;
    const t = rnd();
    coins.push({
      x: road[seg][0] + (road[seg + 1][0] - road[seg][0]) * t + (rnd() - 0.5) * 90,
      y: road[seg][1] + (road[seg + 1][1] - road[seg][1]) * t + (rnd() - 0.5) * 90,
      taken: false, phase: rnd() * 6.28,
    });
  }

  const lanterns = [];
  for (const road of ROADS) {
    for (let i = 0; i + 1 < road.length; i++) {
      const [ax, ay] = road[i], [bx, by] = road[i + 1];
      const len = Math.hypot(bx - ax, by - ay);
      const n = Math.floor(len / 340);
      for (let k = 1; k <= n; k++) {
        const t = k / (n + 1);
        const side = k % 2 ? 1 : -1;
        const px = -(by - ay) / len * 46 * side, py = (bx - ax) / len * 46 * side;
        lanterns.push({ x: ax + (bx - ax) * t + px, y: ay + (by - ay) * t + py });
      }
    }
  }

  return { trees, rocks, flowers, tufts, colliders, coins, lanterns };
}
