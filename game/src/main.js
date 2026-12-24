// Aurora Vale — The Lantern Road. A complete open-world adventure:
// explore one island on foot or by wind-cart, follow the lantern road
// between ten landmarks, talk to its people, gather the five aurora
// shards, light three beacons, rout the thorn slimes, thread five sky
// gates and carry the Star Core to the Crystal Spire.

import {
  WORLD, LANDMARKS, NPCS, SHARDS, BEACONS, GATES, CHESTS, SLIME_HOMES,
  biomeAt, coastValue, distToRoad, scatterWorld, landmark,
} from './world.js';
import { drawScene, VIEW } from './render.js';
import { startAudio, updateMusic, toggleMute, sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

const QUESTS = [
  { title: 'The Darkened Aurora', lines: ['Talk to Mira, keeper of the', 'lanterns, in Lantern Village.'] },
  { title: 'Gather the Aurora Shards', lines: ['Five shards fell across the vale.', 'Follow the golden route (M: map).'] },
  { title: 'Light the Three Beacons', lines: ['Pinewatch, Skybridge and Lavender.', 'Stand close and press E.'] },
  { title: 'Rout the Thorn Slimes', lines: ['Defeat 4 thorn slimes. They nest', 'by the temple, pines and lake.'] },
  { title: 'Thread the Five Sky Gates', lines: ['Ride the wind-cart (F) through', 'each glowing gate in turn.'] },
  { title: 'Carry the Star Core', lines: ['Take the Star Core north to the', 'Crystal Spire and press E.'] },
  { title: 'Aurora Restored', lines: ['The vale is yours. Explore, open', 'chests, chase the aurora night.'] },
];

function freshState() {
  const world = scatterWorld();
  return {
    t: 0, playTime: 0, dayT: 0.055,
    title: true, paused: false, mapOpen: false, won: false, wonDismissed: false,
    shot: false,
    cam: { x: 2140, y: 1960, zoom: 1.0 },
    world,
    player: {
      x: 2100, y: 2160, vx: 0, vy: 0, dir: 1, moving: false, walk: 0,
      hp: 10, stam: 100, coins: 0, invuln: 0, swing: 0, swingCd: 0, mounted: false,
    },
    cart: { x: 2380, y: 2140, angle: -0.25, wheel: 0, vx: 0, vy: 0 },
    quest: {
      stage: 0,
      shardsGot: SHARDS.map(() => false),
      beaconsLit: BEACONS.map(() => false),
      slimesDown: 0, gatesPassed: 0,
    },
    shards: SHARDS.map((s) => ({ ...s, got: false })),
    beacons: BEACONS.map((b) => ({ ...b, lit: false })),
    gates: GATES.map((g) => ({ ...g })),
    chests: CHESTS.map((c) => ({ ...c, open: false })),
    npcs: NPCS.map((n, i) => ({
      ...n, homeX: n.x, homeY: n.y, tx: n.x, ty: n.y,
      dir: i % 2 ? -1 : 1, moving: false, wait: i * 1.3, phase: i * 1.7,
    })),
    slimes: SLIME_HOMES.map(([x, y], i) => ({
      x, y, homeX: x, homeY: y, vx: 0, vy: 0, hp: 2, maxHp: 2,
      phase: i * 1.31, flash: 0, chasing: false, atkCd: 0, respawn: 0,
    })),
    particles: [], floaters: [],
    dialogue: null, prompt: null, promptKey: 'E', promptAction: null,
    toast: null, objective: null, questCard: { title: '', lines: [], done: 0, total: 0 },
    discovered: new Set(['village']),
    stats: { slimes: 0, chests: 0 },
    keys: new Set(), pointer: { x: 0, y: 0, down: false, downAt: 0 },
    ambientTimer: 0,
  };
}

let G = freshState();

function toast(text, sub = '', dur = 3.6) {
  G.toast = { text, sub, until: G.t + dur, dur };
}

function burst(x, y, color, n = 16, speed = 170, size = 4.5, shape = 'dot') {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = speed * (0.3 + Math.random() * 0.9);
    G.particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60,
      life: 0.7 + Math.random() * 0.5, max: 1.1, size: size * (0.6 + Math.random() * 0.8),
      color, shape, rot: Math.random() * 6.28, grav: shape === 'petal' ? 26 : 260,
    });
  }
}

function floater(x, y, text, color = '#ffd97a', size = 19) {
  G.floaters.push({ x, y, text, color, size, life: 1.5, max: 1.5 });
}

function questProgress() {
  const q = G.quest;
  switch (q.stage) {
    case 1: return { done: q.shardsGot.filter(Boolean).length, total: 5 };
    case 2: return { done: q.beaconsLit.filter(Boolean).length, total: 3 };
    case 3: return { done: Math.min(q.slimesDown, 4), total: 4 };
    case 4: return { done: q.gatesPassed, total: 5 };
    default: return { done: 0, total: 0 };
  }
}

function computeObjective() {
  const q = G.quest, p = G.player;
  let objective = null;
  if (q.stage === 0) {
    const mira = G.npcs.find((n) => n.name === 'Mira');
    objective = { x: mira.x, y: mira.y, label: 'Mira' };
  } else if (q.stage === 1) {
    let best = null, bestD = 1e18;
    G.shards.forEach((s) => {
      if (s.got) return;
      const d = Math.hypot(s.x - p.x, s.y - p.y);
      if (d < bestD) { bestD = d; best = s; }
    });
    if (best) objective = { x: best.x, y: best.y, label: `Aurora shard — ${best.place}` };
  } else if (q.stage === 2) {
    let best = null, bestD = 1e18;
    G.beacons.forEach((b) => {
      if (b.lit) return;
      const d = Math.hypot(b.x - p.x, b.y - p.y);
      if (d < bestD) { bestD = d; best = b; }
    });
    if (best) objective = { x: best.x, y: best.y, label: best.name };
  } else if (q.stage === 3) {
    let best = null, bestD = 1e18;
    for (const s of G.slimes) {
      if (s.hp <= 0) continue;
      const d = Math.hypot(s.x - p.x, s.y - p.y);
      if (d < bestD) { bestD = d; best = s; }
    }
    if (best) objective = { x: best.x, y: best.y, label: 'Thorn slime' };
  } else if (q.stage === 4) {
    const gate = G.gates[q.gatesPassed];
    if (gate) objective = { x: gate.x, y: gate.y, label: gate.name };
  } else if (q.stage === 5) {
    const spire = landmark('spire');
    objective = { x: spire.x, y: spire.y, label: 'Crystal Spire' };
  }
  G.objective = objective;
  const prog = questProgress();
  G.questCard = { ...QUESTS[q.stage], ...prog };
}

function advanceStage(next, text, sub, reward = 0) {
  G.quest.stage = next;
  if (reward) {
    G.player.coins += reward;
    floater(G.player.x, G.player.y - 90, `+${reward} coins`);
  }
  toast(text, sub, 4.4);
  sfx.quest();
  burst(G.player.x, G.player.y - 50, '#ffd97a', 26, 220, 5);
  computeObjective();
}

function checkStageProgress() {
  const q = G.quest;
  if (q.stage === 1 && q.shardsGot.every(Boolean)) {
    advanceStage(2, '✦ All five shards gathered ✦', 'Now light the three beacons — Pinewatch, Skybridge, Lavender.', 60);
  } else if (q.stage === 2 && q.beaconsLit.every(Boolean)) {
    advanceStage(3, '✦ The beacons burn ✦', 'Thorn slimes stir in the dark. Defeat 4 of them.', 60);
  } else if (q.stage === 3 && q.slimesDown >= 4) {
    advanceStage(4, '✦ The vale is safe ✦', 'Ride the wind-cart (F) through the five sky gates.', 80);
  } else if (q.stage === 4 && q.gatesPassed >= 5) {
    advanceStage(5, '✦ The Star Core is yours ✦', 'Carry it north to the Crystal Spire.', 80);
  }
}

// ---------- input ----------
const MOVE_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];

window.addEventListener('keydown', (e) => {
  if (MOVE_KEYS.includes(e.code) || e.code === 'Space' || e.code === 'Tab') e.preventDefault();
  startAudio();
  if (e.repeat) return;
  G.keys.add(e.code);
  if (G.title) {
    if (e.code === 'Enter' || e.code === 'Space') beginGame();
    return;
  }
  if (e.code === 'KeyM' || e.code === 'Tab') {
    G.mapOpen = !G.mapOpen;
    sfx.talk();
    return;
  }
  if (e.code === 'Escape') {
    if (G.mapOpen) G.mapOpen = false;
    else if (G.dialogue) closeDialogue();
    else G.paused = !G.paused;
    return;
  }
  if (e.code === 'KeyP') { G.paused = !G.paused; return; }
  if (e.code === 'KeyN') { toast(toggleMute() ? 'Sound off' : 'Sound on', '', 1.6); return; }
  if (e.code === 'KeyR') { restart(); return; }
  if (G.paused || G.mapOpen) return;
  if (G.won && !G.wonDismissed) {
    if (e.code === 'Enter') G.wonDismissed = true;
    return;
  }
  if (e.code === 'KeyE') interact();
  if (e.code === 'KeyF') toggleCart();
  if (e.code === 'Space') swing();
});

window.addEventListener('keyup', (e) => G.keys.delete(e.code));
window.addEventListener('blur', () => G.keys.clear());

function pointerPos(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) / rect.width * VIEW.w,
    y: (e.clientY - rect.top) / rect.height * VIEW.h,
  };
}

canvas.addEventListener('pointerdown', (e) => {
  startAudio();
  const pos = pointerPos(e);
  G.pointer = { ...pos, down: true, downAt: performance.now() };
  if (G.title) { beginGame(); return; }
  if (G.paused || G.mapOpen || G.dialogue) return;
  if (G.won && !G.wonDismissed) { G.wonDismissed = true; return; }
  const world = screenToWorld(pos);
  G.player.dir = world.x >= G.player.x ? 1 : -1;
  swing();
});
canvas.addEventListener('pointermove', (e) => {
  const pos = pointerPos(e);
  G.pointer.x = pos.x; G.pointer.y = pos.y;
});
window.addEventListener('pointerup', () => { G.pointer.down = false; });

function screenToWorld(pos) {
  return {
    x: G.cam.x + (pos.x - VIEW.w / 2) / G.cam.zoom,
    y: G.cam.y + (pos.y - VIEW.h / 2) / G.cam.zoom,
  };
}

function beginGame() {
  G.title = false;
  toast('✦ Aurora Vale ✦', 'Talk to Mira by the lantern tree — follow the golden route.', 4.6);
  sfx.quest();
  computeObjective();
}

function restart() {
  const keepShot = G.shot;
  G = freshState();
  G.shot = keepShot;
  G.title = false;
  toast('✦ A new dawn in Aurora Vale ✦', 'Talk to Mira by the lantern tree.', 4);
  computeObjective();
}

function swing() {
  const p = G.player;
  if (p.mounted || p.swingCd > 0 || G.dialogue) return;
  p.swing = 0.28;
  p.swingCd = 0.38;
  sfx.swing();
  for (const s of G.slimes) {
    if (s.hp <= 0) continue;
    const d = Math.hypot(s.x - p.x, s.y - p.y);
    const facing = (s.x - p.x) * p.dir > -26;
    if (d < 98 && facing) hitSlime(s);
  }
}

function hitSlime(s) {
  const p = G.player;
  s.hp -= 1;
  s.flash = 0.16;
  const d = Math.max(1, Math.hypot(s.x - p.x, s.y - p.y));
  s.vx += (s.x - p.x) / d * 330;
  s.vy += (s.y - p.y) / d * 330;
  sfx.hit();
  burst(s.x, s.y - 26, '#c9a8f2', 12, 190, 4.5);
  if (s.hp <= 0) {
    s.respawn = 26;
    G.stats.slimes++;
    if (G.quest.stage === 3) G.quest.slimesDown++;
    p.coins += 15;
    floater(s.x, s.y - 66, '+15 coins');
    burst(s.x, s.y - 24, '#b07fe8', 30, 260, 5.5);
    burst(s.x, s.y - 24, '#ffd97a', 14, 200, 4);
    if (Math.random() < 0.45 && p.hp < 10) {
      p.hp = Math.min(10, p.hp + 2);
      floater(p.x, p.y - 84, '+1 heart', '#f28cb8');
    }
    checkStageProgress();
    computeObjective();
  }
}

function toggleCart() {
  const p = G.player;
  if (p.mounted) {
    p.mounted = false;
    p.x = G.cart.x + 54;
    p.y = G.cart.y + 30;
    p.vx = 0; p.vy = 0;
    toast('You hop off the wind-cart', '', 1.8);
  } else if (Math.hypot(G.cart.x - p.x, G.cart.y - p.y) < 120) {
    p.mounted = true;
    p.x = G.cart.x; p.y = G.cart.y;
    sfx.gate();
    toast('⛵ Wind-cart away!', G.quest.stage === 4
      ? `Thread ${G.gates[G.quest.gatesPassed].name} — follow the golden route.`
      : 'F to hop off. Roads are fastest.', 3.2);
  }
}

function closeDialogue() {
  const wasMira = G.dialogue && G.dialogue.npc.name === 'Mira';
  G.dialogue = null;
  if (wasMira && G.quest.stage === 0) {
    advanceStage(1, '✦ Quest: Gather the Aurora Shards ✦',
      'Five shards, five landmarks. Your map (M) shows the way.', 20);
  }
}

function interact() {
  if (G.dialogue) {
    const d = G.dialogue;
    if (d.line + 1 < d.npc.lines.length) { d.line++; sfx.talk(); }
    else closeDialogue();
    return;
  }
  const action = G.promptAction;
  if (!action) return;
  if (action.type === 'talk') {
    G.dialogue = { npc: action.npc, line: 0 };
    action.npc.dir = G.player.x >= action.npc.x ? 1 : -1;
    sfx.talk();
  } else if (action.type === 'chest') {
    const c = action.chest;
    c.open = true;
    G.stats.chests++;
    G.player.coins += c.coins;
    floater(c.x, c.y - 70, `+${c.coins} coins`, '#ffd97a', 23);
    burst(c.x, c.y - 30, '#ffd97a', 30, 240, 5);
    sfx.chest();
  } else if (action.type === 'beacon') {
    const b = action.beacon;
    const idx = G.beacons.indexOf(b);
    b.lit = true;
    G.quest.beaconsLit[idx] = true;
    toast(`🔥 ${b.name} lit`, `${G.quest.beaconsLit.filter(Boolean).length} of 3 beacons burn.`, 3.6);
    burst(b.x, b.y - 110, '#f2a83c', 40, 280, 5.5);
    sfx.beacon();
    checkStageProgress();
    computeObjective();
  } else if (action.type === 'spire') {
    G.quest.stage = 6;
    G.won = true;
    G.wonDismissed = false;
    G.dayT = 0.79; // aurora night for the celebration
    sfx.fanfare();
    for (let i = 0; i < 5; i++) {
      burst(G.player.x + (Math.random() - 0.5) * 420, G.player.y - 160 - Math.random() * 180,
        ['#8fe8ff', '#ffd97a', '#f28cb8', '#a8f2b8', '#c9a8f2'][i], 34, 300, 5.5);
    }
    computeObjective();
  } else if (action.type === 'cart') {
    toggleCart();
  }
}

function computePrompt() {
  G.prompt = null; G.promptAction = null; G.promptKey = 'E';
  if (G.title || G.dialogue || G.mapOpen || G.paused) return;
  const p = G.player;
  if (p.mounted) {
    G.prompt = 'Hop off the wind-cart'; G.promptKey = 'F';
    G.promptAction = { type: 'cart' };
    return;
  }
  const candidates = [];
  for (const npc of G.npcs) {
    const d = Math.hypot(npc.x - p.x, npc.y - p.y);
    if (d < 104) candidates.push({ d, text: `Talk to ${npc.name} — ${npc.role}`, action: { type: 'talk', npc } });
  }
  for (const c of G.chests) {
    if (c.open) continue;
    const d = Math.hypot(c.x - p.x, c.y - p.y);
    if (d < 92) candidates.push({ d, text: 'Open the treasure chest', action: { type: 'chest', chest: c } });
  }
  for (const b of G.beacons) {
    if (b.lit) continue;
    const d = Math.hypot(b.x - p.x, b.y - p.y);
    if (d < 124) candidates.push({ d, text: `Light the ${b.name}`, action: { type: 'beacon', beacon: b } });
  }
  if (G.quest.stage === 5) {
    const spire = landmark('spire');
    const d = Math.hypot(spire.x - p.x, spire.y - p.y);
    if (d < 190) candidates.push({ d: d - 60, text: 'Set the Star Core upon the Crystal Spire', action: { type: 'spire' } });
  }
  const cartD = Math.hypot(G.cart.x - p.x, G.cart.y - p.y);
  if (cartD < 120) candidates.push({ d: cartD, text: 'Ride the wind-cart', key: 'F', action: { type: 'cart' } });
  candidates.sort((a, b) => a.d - b.d);
  if (candidates.length) {
    G.prompt = candidates[0].text;
    G.promptKey = candidates[0].key || 'E';
    G.promptAction = candidates[0].action;
  }
}

// ---------- simulation ----------
function collide(pos, radius) {
  for (const c of G.world.colliders) {
    const dx = pos.x - c.x, dy = pos.y - c.y;
    const d = Math.hypot(dx, dy);
    const min = c.r + radius;
    if (d > 0.01 && d < min) {
      pos.x = c.x + dx / d * min;
      pos.y = c.y + dy / d * min;
    }
  }
  pos.x = clamp(pos.x, 90, WORLD.w - 90);
  pos.y = clamp(pos.y, 90, WORLD.h - 90);
  // deep sea turns you back — the vale is crossed on land and lake shallows
  if (coastValue(pos.x, pos.y) > 1.015) {
    const ang = Math.atan2(pos.y - 1900, pos.x - 2600);
    pos.x -= Math.cos(ang) * 14;
    pos.y -= Math.sin(ang) * 14;
  }
}

function updatePlayer(dt) {
  const p = G.player;
  let ix = 0, iy = 0;
  if (G.keys.has('KeyA') || G.keys.has('ArrowLeft')) ix -= 1;
  if (G.keys.has('KeyD') || G.keys.has('ArrowRight')) ix += 1;
  if (G.keys.has('KeyW') || G.keys.has('ArrowUp')) iy -= 1;
  if (G.keys.has('KeyS') || G.keys.has('ArrowDown')) iy += 1;
  if (ix === 0 && iy === 0 && G.pointer.down && performance.now() - G.pointer.downAt > 190) {
    const world = screenToWorld(G.pointer);
    const dx = world.x - p.x, dy = world.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d > 34) { ix = dx / d; iy = dy / d; }
  }
  const len = Math.hypot(ix, iy);
  if (len > 0) { ix /= len; iy /= len; }
  p.moving = len > 0;

  const biome = biomeAt(p.x, p.y);
  const onRoad = distToRoad(p.x, p.y) < 36;
  let speedMul = onRoad ? 1.13 : 1;
  if (biome === 'lake') speedMul *= p.mounted ? 0.42 : 0.56;
  if (biome === 'snow') speedMul *= 0.84;
  if (biome === 'desert' && !onRoad) speedMul *= 0.9;

  const sprinting = (G.keys.has('ShiftLeft') || G.keys.has('ShiftRight')) && p.stam > 2 && p.moving;
  if (sprinting && !p.mounted) p.stam = Math.max(0, p.stam - dt * 30);
  else p.stam = Math.min(100, p.stam + dt * (p.moving ? 13 : 24));

  const topSpeed = (p.mounted ? 575 : sprinting ? 415 : 268) * speedMul;
  const accel = p.mounted ? 620 : 2100;
  const friction = p.mounted ? 1.35 : 9.5;
  p.vx += ix * accel * dt;
  p.vy += iy * accel * dt;
  const damp = Math.exp(-friction * dt);
  if (!p.moving || p.mounted) { p.vx *= damp; p.vy *= damp; }
  const spd = Math.hypot(p.vx, p.vy);
  if (spd > topSpeed) { p.vx *= topSpeed / spd; p.vy *= topSpeed / spd; }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  collide(p, p.mounted ? 34 : 17);
  if (Math.abs(p.vx) > 24) p.dir = p.vx > 0 ? 1 : -1;
  p.walk += spd * dt * 0.055;
  p.invuln = Math.max(0, p.invuln - dt);
  p.swing = Math.max(0, p.swing - dt);
  p.swingCd = Math.max(0, p.swingCd - dt);

  if (p.mounted) {
    const c = G.cart;
    c.x = p.x; c.y = p.y;
    c.vx = p.vx; c.vy = p.vy;
    if (spd > 40) {
      const target = Math.atan2(p.vy, p.vx);
      let diff = target - c.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      c.angle += diff * Math.min(1, dt * 5.5);
    }
    c.wheel += spd * dt / 25;
    if (spd > 300 && Math.random() < 0.75) {
      G.particles.push({
        x: c.x - Math.cos(c.angle) * 52 + (Math.random() - 0.5) * 26,
        y: c.y + 24 + (Math.random() - 0.5) * 12,
        vx: -p.vx * 0.24 + (Math.random() - 0.5) * 50, vy: -30 - Math.random() * 50,
        life: 0.65, max: 0.65, size: 7 + Math.random() * 8,
        color: biome === 'desert' ? 'rgba(238,194,127,.75)' : 'rgba(220,205,170,.7)',
        shape: 'dot', grav: -40,
      });
    }
  } else if (sprinting && spd > 300 && Math.random() < 0.5) {
    G.particles.push({
      x: p.x + (Math.random() - 0.5) * 18, y: p.y + 16,
      vx: -p.vx * 0.16, vy: -24,
      life: 0.45, max: 0.45, size: 5 + Math.random() * 5,
      color: 'rgba(225,215,185,.65)', shape: 'dot', grav: -30,
    });
  }
  if (biome === 'lake' && spd > 60 && Math.random() < 0.65) {
    G.particles.push({
      x: p.x + (Math.random() - 0.5) * 34, y: p.y + 12 + (Math.random() - 0.5) * 12,
      vx: (Math.random() - 0.5) * 60, vy: -70 - Math.random() * 70,
      life: 0.5, max: 0.5, size: 3.6, color: 'rgba(190,240,255,.9)', shape: 'dot', grav: 420,
    });
    if (Math.random() < 0.08) sfx.splash();
  }

  // pickups
  for (const coin of G.world.coins) {
    if (coin.taken) continue;
    if (Math.hypot(coin.x - p.x, coin.y - p.y) < (p.mounted ? 62 : 44)) {
      coin.taken = true;
      p.coins += 5;
      floater(coin.x, coin.y - 34, '+5', '#ffd97a', 16);
      burst(coin.x, coin.y - 10, '#ffd97a', 7, 120, 3.4);
      sfx.coin();
    }
  }
  G.shards.forEach((s, i) => {
    if (s.got) return;
    if (Math.hypot(s.x - p.x, s.y - p.y) < 76) {
      s.got = true;
      G.quest.shardsGot[i] = true;
      const n = G.quest.shardsGot.filter(Boolean).length;
      toast(`✦ Aurora shard found — ${s.place} ✦`, `${n} of 5 shards gathered.`, 3.8);
      burst(s.x, s.y - 52, '#8fe8ff', 38, 280, 5.5);
      burst(s.x, s.y - 52, '#c9a8f2', 22, 210, 5);
      sfx.shard();
      if (G.quest.stage === 0) {
        // found one before meeting Mira — she will still want a word
      }
      checkStageProgress();
      computeObjective();
    }
  });
  // sky gates only count from the wind-cart, in order
  if (G.quest.stage === 4 && p.mounted) {
    const gate = G.gates[G.quest.gatesPassed];
    if (gate && Math.hypot(gate.x - p.x, gate.y - p.y) < 104) {
      G.quest.gatesPassed++;
      p.coins += 25;
      toast(`⛵ ${gate.name} threaded!`,
        G.quest.gatesPassed >= 5 ? 'All five gates — the Star Core is yours.' : `Gate ${G.quest.gatesPassed} of 5 · +25 coins. Next: ${G.gates[G.quest.gatesPassed].name}.`,
        3.8);
      burst(gate.x, gate.y - 90, '#ffd97a', 36, 300, 5.5);
      G.particles.push({ x: gate.x, y: gate.y + 12, vx: 0, vy: 0, life: 0.8, max: 0.8, size: 92, color: 'rgba(255,215,110,.9)', shape: 'ring', grav: 0 });
      sfx.gate();
      checkStageProgress();
      computeObjective();
    }
  }
  // discovery
  for (const lm of LANDMARKS) {
    if (G.discovered.has(lm.id)) continue;
    if (Math.hypot(lm.x - p.x, lm.y - p.y) < 430) {
      G.discovered.add(lm.id);
      p.coins += 10;
      floater(p.x, p.y - 96, `Discovered: ${lm.name}  +10`, '#a8f2b8', 20);
      sfx.talk();
    }
  }
}

function updateNpcs(dt) {
  for (const npc of G.npcs) {
    if (G.dialogue && G.dialogue.npc === npc) { npc.moving = false; continue; }
    const dHome = Math.hypot(npc.tx - npc.x, npc.ty - npc.y);
    if (npc.wait > 0) {
      npc.wait -= dt;
      npc.moving = false;
      continue;
    }
    if (dHome < 12) {
      npc.wait = 1.6 + Math.random() * 3.4;
      const a = Math.random() * Math.PI * 2;
      const r = 40 + Math.random() * 130;
      npc.tx = npc.homeX + Math.cos(a) * r;
      npc.ty = npc.homeY + Math.sin(a) * r * 0.7;
      npc.moving = false;
      continue;
    }
    const speed = 52;
    npc.x += (npc.tx - npc.x) / dHome * speed * dt;
    npc.y += (npc.ty - npc.y) / dHome * speed * dt;
    npc.dir = npc.tx >= npc.x ? 1 : -1;
    npc.moving = true;
  }
}

function updateSlimes(dt) {
  const p = G.player;
  for (const s of G.slimes) {
    s.flash = Math.max(0, s.flash - dt);
    s.atkCd = Math.max(0, s.atkCd - dt);
    if (s.hp <= 0) {
      s.respawn -= dt;
      if (s.respawn <= 0) {
        s.hp = s.maxHp;
        s.x = s.homeX; s.y = s.homeY; s.vx = 0; s.vy = 0;
        burst(s.x, s.y - 24, '#c9a8f2', 14, 160, 4.5);
      }
      continue;
    }
    const d = Math.hypot(p.x - s.x, p.y - s.y);
    s.chasing = d < 370 && !G.title;
    let ax = 0, ay = 0;
    if (s.chasing) {
      ax = (p.x - s.x) / Math.max(1, d) * 560;
      ay = (p.y - s.y) / Math.max(1, d) * 560;
    } else {
      const dh = Math.hypot(s.homeX - s.x, s.homeY - s.y);
      if (dh > 90) {
        ax = (s.homeX - s.x) / dh * 240;
        ay = (s.homeY - s.y) / dh * 240;
      }
    }
    s.vx += ax * dt; s.vy += ay * dt;
    const damp = Math.exp(-3.4 * dt);
    s.vx *= damp; s.vy *= damp;
    const spd = Math.hypot(s.vx, s.vy);
    const cap = s.chasing ? 178 : 80;
    if (spd > cap) { s.vx *= cap / spd; s.vy *= cap / spd; }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    if (d < 50 && s.atkCd <= 0 && p.invuln <= 0 && !p.mounted) {
      s.atkCd = 1.0;
      p.hp -= 1;
      p.invuln = 0.9;
      const kd = Math.max(1, d);
      p.vx += (p.x - s.x) / kd * 380;
      p.vy += (p.y - s.y) / kd * 380;
      sfx.hurt();
      burst(p.x, p.y - 36, '#f28cb8', 12, 180, 4.5);
      floater(p.x, p.y - 88, 'Ouch!', '#f28cb8', 18);
      if (p.hp <= 0) {
        p.hp = 10;
        p.coins = Math.max(0, p.coins - 20);
        p.x = 2100; p.y = 2160; p.vx = 0; p.vy = 0;
        toast('The lanterns guide you home', 'You wake in Lantern Village, 20 coins lighter.', 4.2);
      }
    } else if (d < 64 && p.mounted && Math.hypot(p.vx, p.vy) > 330 && s.atkCd <= 0) {
      // a fast cart bowls slimes over
      s.atkCd = 1.2;
      hitSlime(s);
    }
  }
}

function updateAmbient(dt) {
  G.ambientTimer -= dt;
  const dark = Math.sin(G.dayT * Math.PI * 2) < -0.12;
  if (G.ambientTimer <= 0) {
    G.ambientTimer = 0.14;
    const x = G.cam.x + (Math.random() - 0.5) * 1400;
    const y = G.cam.y + (Math.random() - 0.5) * 820;
    if (dark) {
      G.particles.push({
        x, y, vx: (Math.random() - 0.5) * 36, vy: (Math.random() - 0.5) * 26 - 8,
        life: 2.6, max: 2.6, size: 3.2, color: 'rgba(190,255,170,.95)', shape: 'dot', grav: 0,
      });
    } else {
      const biome = biomeAt(x, y);
      const color = biome === 'lavender' ? 'rgba(216,196,255,.9)'
        : biome === 'snow' ? 'rgba(255,255,255,.95)'
        : biome === 'desert' ? 'rgba(238,194,127,.8)'
        : 'rgba(255,214,232,.9)';
      G.particles.push({
        x, y: y - 220, vx: 26 + Math.random() * 40, vy: 34 + Math.random() * 36,
        life: 3.4, max: 3.4, size: 4.6 + Math.random() * 3.4, color, shape: 'petal',
        rot: Math.random() * 6.28, grav: 4,
      });
    }
  }
  for (const pt of G.particles) {
    pt.life -= dt;
    pt.vy += (pt.grav || 0) * dt;
    if (pt.shape === 'petal') {
      pt.x += Math.sin(G.t * 2.4 + pt.rot * 4) * 26 * dt;
      pt.rot += dt * 2.2;
    }
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
  }
  G.particles = G.particles.filter((pt) => pt.life > 0);
  for (const f of G.floaters) { f.life -= dt; f.y -= 42 * dt; }
  G.floaters = G.floaters.filter((f) => f.life > 0);
}

function update(dt) {
  G.t += dt;
  if (G.shot) return; // staged screenshot: freeze gameplay, keep the light alive
  if (G.paused) return;
  if (!G.title) {
    G.playTime += dt;
    G.dayT = (G.dayT + dt / 430) % 1;
  }
  if (!G.dialogue && !G.mapOpen && !G.title) updatePlayer(dt);
  else {
    G.player.moving = false;
    G.player.swing = Math.max(0, G.player.swing - dt);
  }
  updateNpcs(dt);
  if (!G.title) updateSlimes(dt);
  updateAmbient(dt);
  computeObjective();
  computePrompt();

  // camera: gentle follow with lookahead, wider on the cart
  const p = G.player;
  const targetZoom = G.title ? 1.0 : p.mounted ? 0.9 : 1.0;
  G.cam.zoom += (targetZoom - G.cam.zoom) * Math.min(1, dt * 2.4);
  const tx = (G.title ? 2140 : p.x + p.vx * 0.22);
  const ty = (G.title ? 1960 : p.y - 30 + p.vy * 0.18);
  const k = 1 - Math.exp(-dt * 4.2);
  G.cam.x += (tx - G.cam.x) * k;
  G.cam.y += (ty - G.cam.y) * k;
  const halfW = VIEW.w / 2 / G.cam.zoom, halfH = VIEW.h / 2 / G.cam.zoom;
  G.cam.x = clamp(G.cam.x, halfW - 420, WORLD.w - halfW + 420);
  G.cam.y = clamp(G.cam.y, halfH - 320, WORLD.h - halfH + 320);

  updateMusic(Math.sin(G.dayT * Math.PI * 2) < -0.1);
}

// ---------- screenshot staging (?shot=1..4) ----------
function stageShot(n) {
  G.shot = true;
  G.title = false;
  G.player.coins = 128;
  G.player.hp = 10;
  for (const lm of LANDMARKS) G.discovered.add(lm.id);
  const setToast = (text, sub) => { G.toast = { text, sub, until: G.t + 999, dur: 1000 }; };
  if (n === 1) {
    G.quest.stage = 1;
    G.shards[0].got = true; G.shards[1].got = true;
    G.quest.shardsGot[0] = true; G.quest.shardsGot[1] = true;
    G.player.x = 2300; G.player.y = 2340; G.player.dir = 1;
    G.cart.x = 2440; G.cart.y = 2370; G.cart.angle = -0.5;
    const pip = G.npcs.find((npc) => npc.name === 'Pip');
    pip.x = 2190; pip.y = 2300; pip.dir = 1;
    G.dayT = 0.045;
    G.cam = { x: 2200, y: 2110, zoom: 0.98 };
    setToast('✦ Aurora Shard Found ✦', 'Pinewatch Tower · 2 of 5 gathered · next: Lighthouse of Tides');
  } else if (n === 2) {
    G.quest.stage = 1;
    G.shards[0].got = true; G.shards[1].got = true;
    G.quest.shardsGot[0] = true; G.quest.shardsGot[1] = true;
    G.player.x = 2100; G.player.y = 2160;
    G.dayT = 0.16;
    G.cam = { x: 2100, y: 2050, zoom: 1 };
    G.mapOpen = true;
  } else if (n === 3) {
    G.quest.stage = 2;
    G.quest.shardsGot = [true, true, true, true, true];
    G.shards.forEach((s) => { s.got = true; });
    G.beacons[0].lit = true; G.beacons[1].lit = true;
    G.quest.beaconsLit = [true, true, false];
    G.player.x = 3010; G.player.y = 1075; G.player.dir = 1;
    G.cart.x = 3250; G.cart.y = 1125; G.cart.angle = 0.4;
    G.dayT = 0.78;
    G.cam = { x: 3130, y: 970, zoom: 0.96 };
    setToast('🔥 Skybridge Beacon lit', '2 of 3 beacons burn · the aurora stirs overhead');
  } else if (n === 4) {
    G.quest.stage = 4;
    G.quest.shardsGot = [true, true, true, true, true];
    G.shards.forEach((s) => { s.got = true; });
    G.beacons.forEach((b) => { b.lit = true; });
    G.quest.beaconsLit = [true, true, true];
    G.quest.gatesPassed = 2;
    G.player.mounted = true;
    G.player.x = 4020; G.player.y = 2540; G.player.dir = 1;
    G.player.vx = 520; G.player.vy = 60;
    G.cart.x = 4020; G.cart.y = 2540; G.cart.angle = 0.12; G.cart.wheel = 2.2;
    const s1 = G.slimes[0]; s1.x = 4180; s1.y = 2760; s1.chasing = true;
    const s2 = G.slimes[1]; s2.x = 3900; s2.y = 2720; s2.chasing = true;
    const s3 = G.slimes[2]; s3.x = 4630; s3.y = 2640; // guarding the temple steps
    const s4 = G.slimes[7]; s4.x = 4720; s4.y = 2280;
    G.dayT = 0.465;
    G.cam = { x: 4180, y: 2545, zoom: 0.92 };
    setToast('⛵ Gate of Sand threaded!', 'Gate 2 of 5 · next: Gate of the Temple, straight ahead');
    for (let i = 0; i < 26; i++) {
      G.particles.push({
        x: 4020 - 60 - Math.random() * 260, y: 2564 + (Math.random() - 0.5) * 36,
        vx: -130 - Math.random() * 90, vy: -26 - Math.random() * 46,
        life: 0.9, max: 0.9, size: 8 + Math.random() * 11,
        color: 'rgba(238,194,127,.75)', shape: 'dot', grav: -34,
      });
    }
  }
  computeObjective();
  computePrompt();
  G.prompt = null; // staged shots stay clean; prompts show in real play
}

const params = new URLSearchParams(window.location.search);
const shotParam = params.get('shot');
if (shotParam) stageShot(clamp(parseInt(shotParam, 10) || 1, 1, 4));
else computeObjective();

// debug / playtest handle
window.__vale = () => G;

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  drawScene(ctx, G);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
