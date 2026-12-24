// Aurora Vale renderer: painterly top-down canvas art, all procedural.
// Terrain biomes, the lantern road, landmark structures, characters, the
// wind-cart, day/night light, HUD, quest card, minimap and the full map.

import { WORLD, LANDMARKS, ROADS, HOUSES, STALLS, biomeAt, coastValue, hash2, BIOME_COLORS } from './world.js';

export const VIEW = { w: 1280, h: 720 };

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, alpha = 0.82) {
  ctx.save();
  ctx.shadowColor = 'rgba(10,16,34,.45)';
  ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
  rr(ctx, x, y, w, h, 16);
  ctx.fillStyle = `rgba(18,26,48,${alpha})`;
  ctx.fill();
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.strokeStyle = 'rgba(242,193,78,.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

function label(ctx, text, x, y, size = 15, color = '#fff', align = 'center', weight = 700) {
  ctx.save();
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(8,12,26,.75)'; ctx.shadowBlur = 5; ctx.shadowOffsetY = 2;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.restore();
}

export function darknessOf(dayT) {
  const sun = Math.sin(dayT * Math.PI * 2);
  return clamp((0.14 - sun) * 0.92, 0, 0.64);
}

function viewRect(G) {
  const z = G.cam.zoom;
  return { x: G.cam.x - VIEW.w / 2 / z, y: G.cam.y - VIEW.h / 2 / z, w: VIEW.w / z, h: VIEW.h / z, z };
}

function drawTerrain(ctx, G, v) {
  const tile = 120;
  const x0 = Math.floor(v.x / tile) * tile, y0 = Math.floor(v.y / tile) * tile;
  for (let ty = y0; ty < v.y + v.h + tile; ty += tile) {
    for (let tx = x0; tx < v.x + v.w + tile; tx += tile) {
      const cx = tx + tile / 2, cy = ty + tile / 2;
      const b = biomeAt(cx, cy);
      const cols = BIOME_COLORS[b];
      const h = hash2(tx / tile, ty / tile);
      ctx.fillStyle = h < 0.5 ? cols[0] : cols[1];
      ctx.fillRect(tx - 1, ty - 1, tile + 2, tile + 2);
      // soft painterly patch
      if (h > 0.35) {
        ctx.fillStyle = b === 'sea' || b === 'lake' ? 'rgba(255,255,255,.05)' : 'rgba(255,255,240,.07)';
        ctx.beginPath();
        ctx.ellipse(tx + 30 + h * 60, ty + 34 + ((h * 7) % 1) * 52, 52, 26, h * 3, 0, 6.29);
        ctx.fill();
      }
      if (b === 'sea' || b === 'lake') {
        ctx.strokeStyle = 'rgba(230,250,255,.35)';
        ctx.lineWidth = 2;
        for (let k = 0; k < 3; k++) {
          const wy = ty + 26 + k * 36 + Math.sin(G.t * 1.4 + tx * 0.01 + k) * 4;
          const wx = tx + 14 + ((h * 13 + k * 37) % 60);
          ctx.beginPath(); ctx.arc(wx, wy, 13, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
        }
        const coast = coastValue(cx, cy);
        if (b === 'sea' && coast < 1.09) {
          ctx.strokeStyle = `rgba(255,255,255,${0.35 + 0.25 * Math.sin(G.t * 2 + cx * 0.02)})`;
          ctx.lineWidth = 4;
          ctx.beginPath(); ctx.arc(cx, cy, 46, 0, 6.29); ctx.stroke();
        }
      } else if (b === 'lavender') {
        ctx.strokeStyle = 'rgba(214,196,255,.4)';
        ctx.lineWidth = 7;
        for (let k = -1; k < 4; k++) {
          ctx.beginPath();
          ctx.moveTo(tx - 10, ty + k * 38 + ((tx / tile) % 2) * 12);
          ctx.lineTo(tx + tile + 10, ty + k * 38 + 26 + ((tx / tile) % 2) * 12);
          ctx.stroke();
        }
      } else if (b === 'desert') {
        ctx.strokeStyle = 'rgba(190,120,52,.35)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(tx + 60, ty + 96, 58, Math.PI * 1.08, Math.PI * 1.72);
        ctx.stroke();
      } else if (b === 'snow') {
        ctx.fillStyle = 'rgba(255,255,255,.85)';
        for (let k = 0; k < 5; k++) {
          const sx = tx + hash2(tx + k, ty) * tile, sy = ty + hash2(tx, ty + k) * tile;
          ctx.fillRect(sx, sy, 2.4, 2.4);
        }
      } else if (b === 'meadow' || b === 'pineforest') {
        ctx.strokeStyle = b === 'meadow' ? 'rgba(46,110,52,.35)' : 'rgba(24,66,36,.45)';
        ctx.lineWidth = 2;
        for (let k = 0; k < 4; k++) {
          const gx = tx + hash2(tx * 3 + k, ty) * tile;
          const gy = ty + hash2(tx, ty * 3 + k) * tile;
          const sway = Math.sin(G.t * 2 + gx * 0.05) * 2;
          ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + sway, gy - 9); ctx.stroke();
        }
      }
    }
  }
}

function drawRoads(ctx, G, v) {
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const pass of [[60, 'rgba(178,142,88,.95)'], [46, '#dcbd82'], [34, '#e7cb96']]) {
    ctx.strokeStyle = pass[1]; ctx.lineWidth = pass[0];
    for (const road of ROADS) {
      ctx.beginPath();
      road.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    }
  }
  ctx.strokeStyle = 'rgba(255,250,230,.5)';
  ctx.lineWidth = 3; ctx.setLineDash([3, 30]);
  for (const road of ROADS) {
    ctx.beginPath();
    road.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  }
  ctx.setLineDash([]);
  // plank bridges where the road crosses water
  for (const road of ROADS) {
    for (let i = 0; i + 1 < road.length; i++) {
      const [ax, ay] = road[i], [bx, by] = road[i + 1];
      const len = Math.hypot(bx - ax, by - ay);
      const ang = Math.atan2(by - ay, bx - ax);
      for (let d = 20; d < len; d += 34) {
        const x = ax + (bx - ax) * d / len, y = ay + (by - ay) * d / len;
        if (x < v.x - 80 || y < v.y - 80 || x > v.x + v.w + 80 || y > v.y + v.h + 80) continue;
        const b = biomeAt(x, y);
        if (b !== 'lake' && b !== 'sea') continue;
        ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
        ctx.fillStyle = '#8a6238'; ctx.fillRect(-15, -34, 30, 68);
        ctx.fillStyle = '#a87c48'; ctx.fillRect(-15, -34, 30, 10); ctx.fillRect(-15, 24, 30, 10);
        ctx.fillStyle = '#6e4c28';
        ctx.fillRect(-16, -38, 6, 76); ctx.fillRect(10, -38, 6, 76);
        ctx.restore();
      }
    }
  }
  ctx.restore();
}

function shadow(ctx, x, y, rx, ry, alpha = 0.22) {
  ctx.fillStyle = `rgba(16,34,24,${alpha})`;
  ctx.beginPath(); ctx.ellipse(x + rx * 0.35, y + ry * 0.4, rx, ry, 0, 0, 6.29); ctx.fill();
}

function drawTree(ctx, t, time) {
  const sway = Math.sin(time * 1.3 + t.x * 0.02) * 2;
  shadow(ctx, t.x, t.y + 8, 30 * t.s, 10 * t.s);
  if (t.kind === 'cactus') {
    ctx.strokeStyle = '#3e7d4e'; ctx.lineCap = 'round';
    ctx.lineWidth = 17 * t.s;
    ctx.beginPath(); ctx.moveTo(t.x, t.y + 6); ctx.lineTo(t.x, t.y - 58 * t.s); ctx.stroke();
    ctx.lineWidth = 12 * t.s;
    ctx.beginPath(); ctx.moveTo(t.x, t.y - 30 * t.s); ctx.lineTo(t.x - 24 * t.s, t.y - 30 * t.s); ctx.lineTo(t.x - 24 * t.s, t.y - 52 * t.s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(t.x, t.y - 42 * t.s); ctx.lineTo(t.x + 24 * t.s, t.y - 42 * t.s); ctx.lineTo(t.x + 24 * t.s, t.y - 64 * t.s); ctx.stroke();
    ctx.fillStyle = '#e86a92';
    ctx.beginPath(); ctx.arc(t.x, t.y - 66 * t.s, 6 * t.s, 0, 6.29); ctx.fill();
    return;
  }
  ctx.fillStyle = '#6e4c28';
  ctx.fillRect(t.x - 5 * t.s, t.y - 22 * t.s, 10 * t.s, 28 * t.s);
  if (t.kind === 'pine') {
    const greens = ['#2c5f3e', '#35704a', '#418557'];
    for (let i = 0; i < 3; i++) {
      const w = (46 - i * 11) * t.s, top = t.y - (52 + i * 30) * t.s, base = t.y - (14 + i * 26) * t.s;
      ctx.fillStyle = greens[i];
      ctx.beginPath();
      ctx.moveTo(t.x + sway * (i + 1) * 0.5, top);
      ctx.lineTo(t.x - w, base); ctx.lineTo(t.x + w, base);
      ctx.closePath(); ctx.fill();
      if (t.snow) {
        ctx.fillStyle = 'rgba(240,248,255,.9)';
        ctx.beginPath();
        ctx.moveTo(t.x + sway * (i + 1) * 0.5, top);
        ctx.lineTo(t.x - w * 0.42, top + (base - top) * 0.42);
        ctx.lineTo(t.x + w * 0.42, top + (base - top) * 0.42);
        ctx.closePath(); ctx.fill();
      }
    }
    return;
  }
  const autumn = t.hue > 0.82;
  const cols = autumn ? ['#c96a2e', '#e08a3c', '#eda54e'] : ['#3d7d44', '#4c9450', '#63ad5e'];
  const blobs = [[0, -58, 34], [-26, -42, 25], [26, -42, 25], [-12, -72, 24], [14, -74, 22]];
  blobs.forEach(([dx, dy, r], i) => {
    ctx.fillStyle = cols[i % 3];
    ctx.beginPath(); ctx.arc(t.x + dx * t.s + sway, t.y + dy * t.s, r * t.s, 0, 6.29); ctx.fill();
  });
  ctx.fillStyle = 'rgba(255,255,220,.18)';
  ctx.beginPath(); ctx.arc(t.x - 12 * t.s + sway, t.y - 70 * t.s, 17 * t.s, 0, 6.29); ctx.fill();
  if (t.hue > 0.45 && t.hue <= 0.82) {
    ctx.fillStyle = '#e84f4f';
    for (let i = 0; i < 6; i++) {
      const a = hash2(t.x | 0, i) * 6.28, rad = (14 + hash2(i, t.y | 0) * 24) * t.s;
      ctx.beginPath(); ctx.arc(t.x + Math.cos(a) * rad + sway, t.y - 56 * t.s + Math.sin(a) * rad * 0.7, 3.4 * t.s, 0, 6.29); ctx.fill();
    }
  }
}

function drawRock(ctx, r) {
  shadow(ctx, r.x, r.y + 6, 26 * r.s, 9 * r.s);
  const pts = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 6.28;
    const rad = (20 + hash2((r.seed * 10) | 0, i) * 14) * r.s;
    pts.push([r.x + Math.cos(a) * rad, r.y + Math.sin(a) * rad * 0.62 - (i === 3 || i === 4 ? 12 * r.s : 0)]);
  }
  ctx.fillStyle = r.sand ? '#c99a5e' : '#8b93a3';
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = r.sand ? '#dcb078' : '#a7b0bf';
  ctx.beginPath();
  ctx.moveTo(pts[3][0], pts[3][1]); ctx.lineTo(pts[4][0], pts[4][1]);
  ctx.lineTo(r.x, r.y - 4 * r.s); ctx.closePath(); ctx.fill();
  if (r.snow) {
    ctx.fillStyle = '#f2f8ff';
    ctx.beginPath(); ctx.ellipse(r.x, r.y - 14 * r.s, 17 * r.s, 7 * r.s, 0, 0, 6.29); ctx.fill();
  }
}

function drawHouse(ctx, h, G, dark) {
  const { x, y, w, hh } = { x: h.x, y: h.y, w: h.w, hh: h.h };
  shadow(ctx, x, y + hh * 0.42, w * 0.58, 16, 0.26);
  // walls
  ctx.fillStyle = h.wall;
  ctx.fillRect(x - w / 2, y - hh * 0.28, w, hh * 0.72);
  ctx.fillStyle = 'rgba(120,84,44,.35)';
  ctx.fillRect(x - w / 2, y + hh * 0.34, w, 7);
  // timber beams
  ctx.strokeStyle = 'rgba(110,76,40,.55)'; ctx.lineWidth = 4;
  ctx.strokeRect(x - w / 2 + 3, y - hh * 0.28 + 3, w - 6, hh * 0.72 - 6);
  ctx.beginPath(); ctx.moveTo(x - w / 2, y + hh * 0.08); ctx.lineTo(x + w / 2, y + hh * 0.08); ctx.stroke();
  // roof
  ctx.fillStyle = h.roof;
  ctx.beginPath();
  ctx.moveTo(x - w / 2 - 16, y - hh * 0.26);
  ctx.lineTo(x, y - hh * 0.98);
  ctx.lineTo(x + w / 2 + 16, y - hh * 0.26);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.16)';
  ctx.beginPath();
  ctx.moveTo(x, y - hh * 0.98); ctx.lineTo(x + w / 2 + 16, y - hh * 0.26);
  ctx.lineTo(x + w / 4, y - hh * 0.26); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.18)'; ctx.lineWidth = 2;
  for (let i = 1; i < 4; i++) {
    const ry = y - hh * 0.26 - (hh * 0.72 * i) / 4;
    const rw = (w / 2 + 16) * (1 - i / 4.6);
    ctx.beginPath(); ctx.moveTo(x - rw, ry); ctx.lineTo(x + rw, ry); ctx.stroke();
  }
  // chimney + smoke
  ctx.fillStyle = '#9a8a7a';
  ctx.fillRect(x + w * 0.24, y - hh * 0.92, 16, 34);
  for (let i = 0; i < 3; i++) {
    const ph = (G.t * 0.24 + i / 3 + hash2(x | 0, y | 0)) % 1;
    ctx.fillStyle = `rgba(245,248,255,${0.5 * (1 - ph)})`;
    ctx.beginPath();
    ctx.arc(x + w * 0.24 + 8 + ph * 26, y - hh * 0.95 - ph * 52, 7 + ph * 13, 0, 6.29);
    ctx.fill();
  }
  // door + windows
  ctx.fillStyle = '#6e4c28';
  rr(ctx, x - 13, y + hh * 0.02, 26, hh * 0.42, 10); ctx.fill();
  ctx.fillStyle = '#f2c14e';
  ctx.beginPath(); ctx.arc(x + 7, y + hh * 0.24, 2.6, 0, 6.29); ctx.fill();
  for (const dx of [-w * 0.32, w * 0.32]) {
    ctx.fillStyle = dark > 0.12 ? '#ffd97a' : '#9fd4e8';
    rr(ctx, x + dx - 13, y - hh * 0.08, 26, 26, 4); ctx.fill();
    ctx.strokeStyle = '#6e4c28'; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + dx, y - hh * 0.08); ctx.lineTo(x + dx, y - hh * 0.08 + 26);
    ctx.moveTo(x + dx - 13, y - hh * 0.08 + 13); ctx.lineTo(x + dx + 13, y - hh * 0.08 + 13);
    ctx.stroke();
    ctx.fillStyle = '#c94f6d';
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(x + dx - 10 + i * 7, y - hh * 0.08 + 31, 3, 0, 6.29); ctx.fill(); }
  }
}

function drawStall(ctx, s, G) {
  shadow(ctx, s.x, s.y + 30, 58, 13);
  ctx.fillStyle = '#8a6238';
  ctx.fillRect(s.x - 52, s.y - 2, 104, 34);
  ctx.fillStyle = '#a87c48';
  ctx.fillRect(s.x - 52, s.y - 2, 104, 9);
  const goods = ['#e84f4f', '#f2c14e', '#7ac74f', '#b07fe8', '#f28c4f'];
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = goods[i % goods.length];
    ctx.beginPath(); ctx.arc(s.x - 40 + i * 13, s.y - 8 - (i % 2) * 5, 6.5, 0, 6.29); ctx.fill();
  }
  ctx.strokeStyle = '#6e4c28'; ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(s.x - 54, s.y + 30); ctx.lineTo(s.x - 54, s.y - 52);
  ctx.moveTo(s.x + 54, s.y + 30); ctx.lineTo(s.x + 54, s.y - 52);
  ctx.stroke();
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 ? '#fdf6e3' : s.color;
    const x0 = s.x - 62 + i * 21;
    ctx.beginPath();
    ctx.moveTo(x0, s.y - 50); ctx.lineTo(x0 + 21, s.y - 50);
    ctx.lineTo(x0 + 16, s.y - 78); ctx.lineTo(x0 + 5, s.y - 78);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#f2c14e';
  ctx.beginPath(); ctx.arc(s.x, s.y - 88 + Math.sin(G.t * 2 + s.x) * 2, 7, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#8a6238';
  ctx.fillRect(s.x + 58, s.y + 8, 24, 24);
  ctx.strokeStyle = '#6e4c28'; ctx.lineWidth = 2; ctx.strokeRect(s.x + 58, s.y + 8, 24, 24);
}

function drawLanternPost(ctx, l, dark) {
  ctx.strokeStyle = '#4a3826'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(l.x, l.y + 16); ctx.lineTo(l.x, l.y - 44); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(l.x, l.y - 44); ctx.lineTo(l.x + 14, l.y - 44); ctx.stroke();
  const glow = 0.55 + dark;
  ctx.fillStyle = `rgba(255,190,80,${0.25 * glow})`;
  ctx.beginPath(); ctx.arc(l.x + 14, l.y - 34, 26, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#3a2c1c';
  rr(ctx, l.x + 6, l.y - 44, 16, 21, 4); ctx.fill();
  ctx.fillStyle = '#ffd97a';
  rr(ctx, l.x + 9, l.y - 41, 10, 15, 3); ctx.fill();
}

function drawCrystal(ctx, x, y, h, w, hue, t) {
  const grad = ctx.createLinearGradient(x, y - h, x, y);
  grad.addColorStop(0, hue[0]); grad.addColorStop(1, hue[1]);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(x, y - h); ctx.lineTo(x + w, y - h * 0.32); ctx.lineTo(x + w * 0.55, y);
  ctx.lineTo(x - w * 0.55, y); ctx.lineTo(x - w, y - h * 0.32);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.45)';
  ctx.beginPath();
  ctx.moveTo(x, y - h); ctx.lineTo(x + w * 0.4, y - h * 0.3); ctx.lineTo(x, y);
  ctx.lineTo(x - w * 0.3, y - h * 0.3); ctx.closePath(); ctx.fill();
  const tw = 0.5 + 0.5 * Math.sin(t * 3 + x * 0.05);
  ctx.fillStyle = `rgba(255,255,255,${0.35 + tw * 0.5})`;
  ctx.beginPath(); ctx.arc(x - w * 0.25, y - h * 0.72, 3 + tw * 2.5, 0, 6.29); ctx.fill();
}

function drawLandmark(ctx, lm, G, dark) {
  const { x, y } = lm;
  const t = G.t;
  if (lm.kind === 'village') {
    // lantern tree + well at the village heart
    shadow(ctx, x, y + 14, 66, 16);
    ctx.fillStyle = '#6e4c28';
    ctx.beginPath();
    ctx.moveTo(x - 13, y + 16); ctx.quadraticCurveTo(x - 4, y - 60, x - 34, y - 104);
    ctx.lineTo(x - 18, y - 108); ctx.quadraticCurveTo(x, y - 66, x + 6, y - 20);
    ctx.quadraticCurveTo(x + 22, y - 72, x + 44, y - 98); ctx.lineTo(x + 54, y - 88);
    ctx.quadraticCurveTo(x + 18, y - 52, x + 14, y + 16); ctx.closePath(); ctx.fill();
    const blobs = [[0, -128, 58], [-52, -104, 40], [52, -106, 42], [-22, -152, 38], [28, -150, 36]];
    const cols = ['#3d7d44', '#4c9450', '#63ad5e', '#57a355', '#478c4a'];
    blobs.forEach(([dx, dy, r], i) => {
      ctx.fillStyle = cols[i];
      ctx.beginPath(); ctx.arc(x + dx + Math.sin(t * 1.2 + i) * 2, y + dy, r, 0, 6.29); ctx.fill();
    });
    for (let i = 0; i < 14; i++) {
      const a = hash2(i, 7) * 6.28, rad = 26 + hash2(7, i) * 62;
      const lx = x + Math.cos(a) * rad, ly = y - 122 + Math.sin(a) * rad * 0.62 + Math.sin(t * 2 + i) * 3;
      ctx.strokeStyle = 'rgba(60,44,26,.7)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(lx, ly - 14); ctx.lineTo(lx, ly - 5); ctx.stroke();
      ctx.fillStyle = ['#ffd97a', '#f28c8c', '#9fd4e8', '#c9a8f2'][i % 4];
      rr(ctx, lx - 5, ly - 5, 10, 13, 4); ctx.fill();
      if (dark > 0.1) {
        ctx.fillStyle = `rgba(255,200,100,${dark * 0.35})`;
        ctx.beginPath(); ctx.arc(lx, ly + 2, 17, 0, 6.29); ctx.fill();
      }
    }
    // well
    ctx.fillStyle = '#8b93a3';
    ctx.beginPath(); ctx.ellipse(x + 120, y + 66, 34, 15, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#2e5f7a';
    ctx.beginPath(); ctx.ellipse(x + 120, y + 62, 26, 10, 0, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#6e4c28'; ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x + 92, y + 66); ctx.lineTo(x + 92, y + 8);
    ctx.moveTo(x + 148, y + 66); ctx.lineTo(x + 148, y + 8);
    ctx.stroke();
    ctx.fillStyle = '#b5503c';
    ctx.beginPath();
    ctx.moveTo(x + 82, y + 12); ctx.lineTo(x + 120, y - 18); ctx.lineTo(x + 158, y + 12);
    ctx.closePath(); ctx.fill();
  } else if (lm.kind === 'windmill') {
    shadow(ctx, x, y + 16, 74, 17);
    ctx.fillStyle = '#e8dcc4';
    ctx.beginPath();
    ctx.moveTo(x - 52, y + 18); ctx.lineTo(x - 34, y - 148); ctx.lineTo(x + 34, y - 148); ctx.lineTo(x + 52, y + 18);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(140,110,70,.35)';
    for (let i = 0; i < 4; i++) ctx.fillRect(x - 46 + i * 4, y - 40 - i * 34, 92 - i * 8, 5);
    ctx.fillStyle = '#7a4a2e';
    ctx.beginPath();
    ctx.moveTo(x - 46, y - 146); ctx.lineTo(x, y - 196); ctx.lineTo(x + 46, y - 146);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6e4c28'; rr(ctx, x - 14, y - 34, 28, 52, 12); ctx.fill();
    ctx.fillStyle = dark > 0.12 ? '#ffd97a' : '#9fd4e8';
    rr(ctx, x - 11, y - 118, 22, 26, 4); ctx.fill();
    ctx.strokeStyle = '#6e4c28'; ctx.lineWidth = 3; ctx.stroke();
    // sails
    ctx.save(); ctx.translate(x, y - 158); ctx.rotate(t * 0.55);
    for (let i = 0; i < 4; i++) {
      ctx.save(); ctx.rotate(i * Math.PI / 2);
      ctx.strokeStyle = '#5a4028'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -104); ctx.stroke();
      ctx.fillStyle = 'rgba(253,246,227,.95)';
      ctx.beginPath();
      ctx.moveTo(4, -100); ctx.lineTo(40, -88); ctx.lineTo(36, -34); ctx.lineTo(4, -30);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(140,110,70,.5)'; ctx.lineWidth = 2; ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = '#f2c14e';
    ctx.beginPath(); ctx.arc(0, 0, 11, 0, 6.29); ctx.fill();
    ctx.restore();
    // wheat sheaves
    ctx.strokeStyle = '#e0b84e'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const wx = x - 130 + i * 16, wy = y + 44 + (i % 3) * 9;
      ctx.beginPath(); ctx.moveTo(wx, wy); ctx.lineTo(wx + Math.sin(t * 2 + i) * 3, wy - 26); ctx.stroke();
    }
  } else if (lm.kind === 'tower') {
    shadow(ctx, x, y + 16, 60, 15);
    ctx.fillStyle = '#98a2b2';
    ctx.beginPath();
    ctx.moveTo(x - 44, y + 18); ctx.lineTo(x - 34, y - 168); ctx.lineTo(x + 34, y - 168); ctx.lineTo(x + 44, y + 18);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(70,80,100,.35)';
    for (let i = 0; i < 6; i++) ctx.fillRect(x - 42 + i * 2, y - 24 - i * 26, 84 - i * 4, 4);
    ctx.fillStyle = '#7d8798';
    ctx.fillRect(x - 48, y - 186, 96, 22);
    for (let i = 0; i < 5; i++) ctx.fillRect(x - 48 + i * 20, y - 202, 12, 18);
    ctx.fillStyle = '#4a3826'; rr(ctx, x - 13, y - 38, 26, 56, 12); ctx.fill();
    ctx.fillStyle = dark > 0.12 ? '#ffd97a' : '#33415e';
    rr(ctx, x - 9, y - 140, 18, 30, 8); ctx.fill();
    rr(ctx, x - 9, y - 92, 18, 24, 8); ctx.fill();
    ctx.strokeStyle = '#4a3826'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x, y - 202); ctx.lineTo(x, y - 252); ctx.stroke();
    ctx.fillStyle = '#3e7f9e';
    ctx.beginPath();
    ctx.moveTo(x, y - 252);
    ctx.quadraticCurveTo(x + 30, y - 246 + Math.sin(t * 5) * 4, x + 52, y - 238 + Math.sin(t * 5 + 1) * 5);
    ctx.quadraticCurveTo(x + 28, y - 232, x, y - 228);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f2c14e';
    ctx.beginPath(); ctx.arc(x + 18, y - 240, 5, 0, 6.29); ctx.fill();
  } else if (lm.kind === 'gate') {
    shadow(ctx, x, y + 18, 110, 18);
    for (const dx of [-84, 84]) {
      ctx.fillStyle = '#aab4c4';
      ctx.fillRect(x + dx - 20, y - 150, 40, 168);
      ctx.fillStyle = '#8b96a8';
      ctx.fillRect(x + dx - 26, y - 166, 52, 18);
      ctx.fillRect(x + dx - 26, y + 2, 52, 16);
      ctx.fillStyle = 'rgba(70,80,100,.4)';
      for (let i = 0; i < 5; i++) ctx.fillRect(x + dx - 20, y - 120 + i * 30, 40, 4);
      drawCrystal(ctx, x + dx, y - 166, 54, 15, ['#bfefff', '#5aa8d8'], t);
    }
    ctx.fillStyle = '#98a2b2';
    ctx.fillRect(x - 104, y - 150, 208, 26);
    ctx.fillStyle = '#7d8798'; ctx.fillRect(x - 104, y - 150, 208, 7);
    for (let i = 0; i < 5; i++) {
      const bx = x - 72 + i * 36;
      ctx.fillStyle = ['#c94f6d', '#f2c14e', '#3e7f9e', '#6a9e4f', '#8a5aa8'][i];
      ctx.beginPath();
      ctx.moveTo(bx, y - 124); ctx.lineTo(bx + 24, y - 124);
      ctx.lineTo(bx + 12 + Math.sin(t * 3 + i) * 3, y - 84);
      ctx.closePath(); ctx.fill();
    }
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.2);
    ctx.strokeStyle = `rgba(140,220,255,${0.25 + pulse * 0.3})`;
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.ellipse(x, y + 10, 66, 17, 0, 0, 6.29); ctx.stroke();
  } else if (lm.kind === 'spire') {
    shadow(ctx, x, y + 22, 130, 24, 0.18);
    ctx.fillStyle = '#e6f0fa';
    ctx.beginPath(); ctx.ellipse(x, y + 14, 150, 42, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#cfdff2';
    ctx.beginPath(); ctx.ellipse(x, y + 20, 112, 30, 0, 0, 6.29); ctx.fill();
    if (dark > 0.08) {
      const g = ctx.createRadialGradient(x, y - 140, 10, x, y - 140, 300);
      g.addColorStop(0, `rgba(120,230,255,${dark * 0.5})`);
      g.addColorStop(1, 'rgba(120,230,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y - 140, 300, 0, 6.29); ctx.fill();
    }
    drawCrystal(ctx, x - 86, y + 8, 150, 34, ['#c9b8ff', '#7a5fd0'], t);
    drawCrystal(ctx, x + 92, y + 10, 176, 38, ['#bfefff', '#4a90d8'], t + 2);
    drawCrystal(ctx, x - 40, y + 14, 220, 44, ['#d8f6ff', '#5ab8e8'], t + 4);
    drawCrystal(ctx, x + 44, y + 16, 252, 48, ['#e6d8ff', '#8a6fe0'], t + 1);
    drawCrystal(ctx, x, y + 12, 330, 58, ['#ffffff', '#6fd8f2'], t + 3);
    // socket ring for the Star Core
    ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.ellipse(x, y + 34, 44, 13, 0, 0, 6.29); ctx.stroke();
    ctx.fillStyle = '#f2c14e';
    for (let i = 0; i < 6; i++) {
      const a = t * 0.8 + i * 1.047;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 44, y + 34 + Math.sin(a) * 13, 4, 0, 6.29); ctx.fill();
    }
    if (G.quest.stage >= 6) {
      const bob = Math.sin(t * 2) * 8;
      drawCrystal(ctx, x, y - 372 + bob, 64, 22, ['#fff3b8', '#f2a83c'], t);
    }
  } else if (lm.kind === 'lake') {
    // dock + boat on the south shore
    const dx = x - 60, dy = y + 330;
    ctx.fillStyle = '#8a6238';
    ctx.fillRect(dx - 16, dy - 90, 32, 120);
    ctx.fillStyle = '#a87c48';
    for (let i = 0; i < 6; i++) ctx.fillRect(dx - 16, dy - 90 + i * 20, 32, 6);
    const bob = Math.sin(t * 1.8) * 4;
    ctx.save(); ctx.translate(dx + 66, dy - 52 + bob); ctx.rotate(Math.sin(t * 1.4) * 0.05);
    ctx.fillStyle = '#7a4a2e';
    ctx.beginPath();
    ctx.moveTo(-52, 0); ctx.lineTo(52, 0); ctx.lineTo(34, 24); ctx.lineTo(-34, 24);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#9a6238'; ctx.fillRect(-52, -6, 104, 8);
    ctx.strokeStyle = '#5a4028'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(0, -64); ctx.stroke();
    ctx.fillStyle = '#fdf6e3';
    ctx.beginPath();
    ctx.moveTo(3, -62); ctx.quadraticCurveTo(38, -40, 34, -8); ctx.lineTo(3, -8);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c94f6d';
    ctx.beginPath(); ctx.moveTo(0, -64); ctx.lineTo(20, -58); ctx.lineTo(0, -52); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(70,140,90,.8)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let i = 0; i < 12; i++) {
      const rx = x - 420 + i * 74 + hash2(i, 3) * 30;
      const ry = y + 292 + Math.sin(i * 2.1) * 26;
      ctx.beginPath(); ctx.moveTo(rx, ry); ctx.quadraticCurveTo(rx + Math.sin(t * 2 + i) * 4, ry - 22, rx + 6, ry - 40); ctx.stroke();
      ctx.fillStyle = '#8a6238';
      ctx.beginPath(); ctx.ellipse(rx + 6, ry - 44, 4, 9, 0.3, 0, 6.29); ctx.fill();
    }
  } else if (lm.kind === 'temple') {
    shadow(ctx, x, y + 30, 190, 30, 0.2);
    ctx.fillStyle = '#d9c49a';
    ctx.fillRect(x - 190, y + 6, 380, 26);
    ctx.fillStyle = '#cbb384';
    ctx.fillRect(x - 164, y - 16, 328, 24);
    ctx.fillStyle = '#bfa878';
    ctx.fillRect(x - 138, y - 38, 276, 24);
    const heights = [150, 196, 120, 196, 150];
    heights.forEach((hh, i) => {
      const px = x - 128 + i * 64;
      ctx.fillStyle = '#e3d2ac';
      ctx.fillRect(px - 15, y - 38 - hh, 30, hh);
      ctx.fillStyle = 'rgba(150,120,70,.45)';
      ctx.fillRect(px + 6, y - 38 - hh, 9, hh);
      for (let k = 0; k < hh / 26; k++) ctx.fillRect(px - 15, y - 38 - k * 26, 30, 3);
      ctx.fillStyle = '#d9c49a';
      ctx.fillRect(px - 20, y - 50 - hh, 40, 13);
      ctx.fillRect(px - 20, y - 44, 40, 10);
      if (i === 2) { // broken middle pillar, fallen drum beside it
        ctx.save(); ctx.translate(px + 44, y + 2); ctx.rotate(1.35);
        ctx.fillStyle = '#e3d2ac'; ctx.fillRect(-14, -34, 28, 68);
        ctx.fillStyle = 'rgba(150,120,70,.45)'; ctx.fillRect(5, -34, 9, 68);
        ctx.restore();
      }
    });
    ctx.fillStyle = '#d9c49a';
    ctx.beginPath();
    ctx.moveTo(x - 168, y - 238); ctx.lineTo(x, y - 306); ctx.lineTo(x + 168, y - 238);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#cbb384';
    ctx.beginPath();
    ctx.moveTo(x, y - 306); ctx.lineTo(x + 168, y - 238); ctx.lineTo(x, y - 238);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f2c14e';
    ctx.beginPath(); ctx.arc(x, y - 262, 17, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#fff3b8';
    ctx.beginPath(); ctx.arc(x - 5, y - 268, 6, 0, 6.29); ctx.fill();
    for (const dx of [-228, 228]) {
      ctx.fillStyle = '#cbb384';
      ctx.beginPath();
      ctx.moveTo(x + dx - 15, y + 22); ctx.lineTo(x + dx - 9, y - 128);
      ctx.lineTo(x + dx, y - 156); ctx.lineTo(x + dx + 9, y - 128); ctx.lineTo(x + dx + 15, y + 22);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f2c14e';
      ctx.beginPath(); ctx.arc(x + dx, y - 118, 6, 0, 6.29); ctx.fill();
    }
    ctx.fillStyle = 'rgba(227,172,94,.8)';
    ctx.beginPath(); ctx.ellipse(x - 120, y + 30, 90, 18, 0, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + 140, y + 34, 76, 15, 0, 0, 6.29); ctx.fill();
  } else if (lm.kind === 'steps') {
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = ['#9a8ad0', '#8a7cc0', '#7a6cb4', '#6a5ca8'][i];
      ctx.beginPath();
      ctx.ellipse(x, y + 30 - i * 4, 210 - i * 42, 52 - i * 9, 0, 0, 6.29);
      ctx.fill();
    }
    ctx.fillStyle = '#cfc4e8';
    for (let i = 0; i < 5; i++) ctx.fillRect(x - 54, y + 26 - i * 13, 108, 9);
    for (const dx of [-72, 72]) {
      ctx.fillStyle = '#e8e2f4';
      ctx.fillRect(x + dx - 11, y - 118, 22, 118);
      ctx.fillStyle = '#b8a8dc'; ctx.fillRect(x + dx - 16, y - 132, 32, 15);
    }
    ctx.fillStyle = '#e8e2f4'; ctx.fillRect(x - 88, y - 132, 176, 16);
    for (let i = 0; i < 7; i++) {
      const bx = x - 72 + i * 24;
      ctx.fillStyle = i % 2 ? '#c9a8f2' : '#f2e3f7';
      ctx.beginPath();
      ctx.moveTo(bx, y - 116); ctx.lineTo(bx + 18, y - 116);
      ctx.lineTo(bx + 9 + Math.sin(t * 3 + i) * 3, y - 82);
      ctx.closePath(); ctx.fill();
    }
    drawCrystal(ctx, x, y - 132, 58, 17, ['#e6d8ff', '#8a6fe0'], t);
  } else if (lm.kind === 'lighthouse') {
    shadow(ctx, x, y + 20, 84, 18, 0.2);
    ctx.fillStyle = '#7d8798';
    ctx.beginPath(); ctx.ellipse(x, y + 16, 92, 30, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#98a2b2';
    ctx.beginPath(); ctx.ellipse(x - 30, y + 6, 52, 22, 0, 0, 6.29); ctx.fill();
    const grad = ctx.createLinearGradient(x - 44, 0, x + 44, 0);
    grad.addColorStop(0, '#e8e2d4'); grad.addColorStop(0.5, '#fdfaf2'); grad.addColorStop(1, '#cfc6b2');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x - 46, y + 14); ctx.lineTo(x - 30, y - 216); ctx.lineTo(x + 30, y - 216); ctx.lineTo(x + 46, y + 14);
    ctx.closePath(); ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x - 46, y + 14); ctx.lineTo(x - 30, y - 216); ctx.lineTo(x + 30, y - 216); ctx.lineTo(x + 46, y + 14);
    ctx.closePath(); ctx.clip();
    ctx.fillStyle = '#c94f4f';
    for (const [yy, hh] of [[-196, 44], [-112, 46], [-26, 46]]) ctx.fillRect(x - 50, y + yy, 100, hh);
    ctx.restore();
    ctx.fillStyle = '#33415e';
    ctx.fillRect(x - 40, y - 232, 80, 17);
    for (let i = 0; i < 7; i++) ctx.fillRect(x - 40 + i * 12, y - 246, 4, 15);
    ctx.fillStyle = dark > 0.08 ? '#ffe9a8' : '#bfe6f2';
    rr(ctx, x - 22, y - 272, 44, 42, 6); ctx.fill();
    ctx.strokeStyle = '#33415e'; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = '#c94f4f';
    ctx.beginPath();
    ctx.moveTo(x - 34, y - 270); ctx.lineTo(x, y - 306); ctx.lineTo(x + 34, y - 270);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#4a3826'; rr(ctx, x - 12, y - 30, 24, 44, 10); ctx.fill();
    ctx.fillStyle = dark > 0.12 ? '#ffd97a' : '#33415e';
    rr(ctx, x - 8, y - 150, 16, 24, 7); ctx.fill();
    rr(ctx, x - 8, y - 84, 16, 24, 7); ctx.fill();
    if (dark > 0.1) {
      const ang = t * 0.45;
      for (const sgn of [1, -1]) {
        const a = ang + (sgn < 0 ? Math.PI : 0);
        const grad2 = ctx.createRadialGradient(x, y - 251, 8, x, y - 251, 560);
        grad2.addColorStop(0, `rgba(255,233,168,${dark * 0.55})`);
        grad2.addColorStop(1, 'rgba(255,233,168,0)');
        ctx.fillStyle = grad2;
        ctx.beginPath();
        ctx.moveTo(x, y - 251);
        ctx.lineTo(x + Math.cos(a - 0.09) * 560, y - 251 + Math.sin(a - 0.09) * 560);
        ctx.lineTo(x + Math.cos(a + 0.09) * 560, y - 251 + Math.sin(a + 0.09) * 560);
        ctx.closePath(); ctx.fill();
      }
    }
  } else if (lm.kind === 'market') {
    // bell arch over the square
    for (const dx of [-120, 120]) {
      ctx.strokeStyle = '#6e4c28'; ctx.lineWidth = 9; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x + dx, y + 44); ctx.lineTo(x + dx, y - 118); ctx.stroke();
    }
    ctx.strokeStyle = '#8a6238'; ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(x - 120, y - 118);
    ctx.quadraticCurveTo(x, y - 156, x + 120, y - 118);
    ctx.stroke();
    for (let i = 0; i < 7; i++) {
      const bx = x - 96 + i * 32;
      const by = y - 128 - Math.sin((i / 6) * Math.PI) * 22 + Math.sin(t * 2.4 + i * 1.3) * 3;
      ctx.strokeStyle = 'rgba(90,64,40,.8)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(bx, by - 12); ctx.lineTo(bx, by); ctx.stroke();
      ctx.fillStyle = '#f2c14e';
      ctx.beginPath();
      ctx.moveTo(bx - 9, by + 14); ctx.quadraticCurveTo(bx - 8, by - 4, bx, by - 6);
      ctx.quadraticCurveTo(bx + 8, by - 4, bx + 9, by + 14);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c98a2e';
      ctx.beginPath(); ctx.arc(bx, by + 16, 3.4, 0, 6.29); ctx.fill();
    }
    // bunting to the stalls
    for (const [tx2, ty2] of [[x - 190, y - 60], [x + 190, y - 60]]) {
      ctx.strokeStyle = 'rgba(90,64,40,.55)'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y - 140);
      ctx.quadraticCurveTo((x + tx2) / 2, (y - 140 + ty2) / 2 + 34, tx2, ty2);
      ctx.stroke();
      for (let i = 1; i < 7; i++) {
        const tt = i / 7;
        const bx = lerp(lerp(x, (x + tx2) / 2, tt), lerp((x + tx2) / 2, tx2, tt), tt);
        const by = lerp(lerp(y - 140, (y - 140 + ty2) / 2 + 34, tt), lerp((y - 140 + ty2) / 2 + 34, ty2, tt), tt);
        ctx.fillStyle = ['#c94f6d', '#f2c14e', '#3e7f9e', '#6a9e4f'][i % 4];
        ctx.beginPath();
        ctx.moveTo(bx - 8, by); ctx.lineTo(bx + 8, by); ctx.lineTo(bx, by + 16);
        ctx.closePath(); ctx.fill();
      }
    }
  }
  // name plaque when the player is near
  const d = Math.hypot(G.player.x - x, G.player.y - y);
  if (d < 560 && !G.title) {
    const alpha = clamp((560 - d) / 220, 0, 1);
    ctx.save(); ctx.globalAlpha = alpha;
    label(ctx, lm.name, x, y + 58, 19, '#fff8e0');
    ctx.restore();
  }
}

function drawPerson(ctx, p, opts) {
  const { color, hat, bob, dir, isPlayer, swing, t } = opts;
  shadow(ctx, p.x, p.y + 16, 20, 7, 0.28);
  const y = p.y + bob;
  // cloak / robe
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(p.x - 17, y + 18);
  ctx.quadraticCurveTo(p.x - 19, y - 16, p.x - 9, y - 30);
  ctx.lineTo(p.x + 9, y - 30);
  ctx.quadraticCurveTo(p.x + 19, y - 16, p.x + 17, y + 18);
  ctx.quadraticCurveTo(p.x, y + 24, p.x - 17, y + 18);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.18)';
  ctx.beginPath();
  ctx.moveTo(p.x - 9, y - 30); ctx.lineTo(p.x + 2, y - 30);
  ctx.lineTo(p.x - 4, y + 18); ctx.lineTo(p.x - 15, y + 18);
  ctx.quadraticCurveTo(p.x - 18, y - 14, p.x - 9, y - 30);
  ctx.closePath(); ctx.fill();
  // belt + satchel
  ctx.fillStyle = '#5a4028'; ctx.fillRect(p.x - 14, y - 4, 28, 6);
  ctx.fillStyle = '#f2c14e'; ctx.fillRect(p.x - 4, y - 4, 8, 6);
  ctx.fillStyle = '#8a6238'; rr(ctx, p.x + dir * 12 - 7, y + 2, 14, 13, 3); ctx.fill();
  // head
  ctx.fillStyle = '#f2c49b';
  ctx.beginPath(); ctx.arc(p.x, y - 42, 13, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#3a2c22';
  ctx.beginPath(); ctx.arc(p.x + dir * 5, y - 42, 2, 0, 6.29); ctx.fill();
  ctx.fillStyle = 'rgba(232,130,130,.55)';
  ctx.beginPath(); ctx.arc(p.x + dir * 9, y - 37, 3.4, 0, 6.29); ctx.fill();
  if (isPlayer) {
    // teal hood + orange scarf streaming behind
    ctx.fillStyle = '#1f6f6a';
    ctx.beginPath(); ctx.arc(p.x, y - 44, 15.5, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(p.x - 15, y - 44); ctx.lineTo(p.x - 19, y - 22); ctx.lineTo(p.x - 8, y - 28);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#f28c4f'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p.x - dir * 6, y - 32);
    ctx.quadraticCurveTo(p.x - dir * 30, y - 30 + Math.sin(t * 6) * 4, p.x - dir * 44, y - 20 + Math.sin(t * 6 + 1) * 6);
    ctx.stroke();
    ctx.fillStyle = '#f2a83c';
    ctx.beginPath(); ctx.arc(p.x, y - 58, 4.5, 0, 6.29); ctx.fill();
  } else {
    ctx.fillStyle = hat;
    ctx.beginPath(); ctx.ellipse(p.x, y - 52, 17, 6, 0, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.arc(p.x, y - 52, 10.5, Math.PI, 0); ctx.fill();
    ctx.fillStyle = color; ctx.fillRect(p.x - 10.5, y - 55, 21, 4);
  }
  // sword arm for the player
  if (isPlayer) {
    const hx = p.x + dir * 16, hy = y - 12;
    let ang = dir > 0 ? 0.7 : Math.PI - 0.7;
    if (swing > 0) {
      const k = 1 - swing / 0.28;
      ang = dir > 0 ? lerp(-1.5, 1.15, k) : Math.PI - lerp(-1.5, 1.15, k);
      ctx.strokeStyle = 'rgba(190,240,255,.65)';
      ctx.lineWidth = 13; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(p.x, y - 14, 56, dir > 0 ? -1.5 : Math.PI - 1.15, dir > 0 ? ang : Math.PI + 1.5, dir < 0);
      ctx.stroke();
    }
    ctx.strokeStyle = '#dfe8f2'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(hx + Math.cos(ang) * 40, hy + Math.sin(ang) * 40);
    ctx.stroke();
    ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(hx + Math.cos(ang + 1.57) * 7, hy + Math.sin(ang + 1.57) * 7);
    ctx.lineTo(hx - Math.cos(ang + 1.57) * 7, hy - Math.sin(ang + 1.57) * 7);
    ctx.stroke();
    // lantern in the other hand
    const lx = p.x - dir * 19, ly = y - 2 + Math.sin(t * 3.2) * 2;
    ctx.fillStyle = 'rgba(255,200,100,.3)';
    ctx.beginPath(); ctx.arc(lx, ly, 22, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#3a2c1c'; rr(ctx, lx - 6, ly - 8, 12, 16, 3); ctx.fill();
    ctx.fillStyle = '#ffd97a'; rr(ctx, lx - 3.5, ly - 5, 7, 10, 2); ctx.fill();
  }
}

function drawCart(ctx, G) {
  const c = G.cart;
  const dir = Math.cos(c.angle) >= 0 ? 1 : -1;
  shadow(ctx, c.x, c.y + 26, 66, 15, 0.3);
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.scale(dir, 1);
  // wheels
  for (const [wx, wr] of [[-38, 21], [40, 25]]) {
    ctx.save(); ctx.translate(wx, 18); ctx.rotate(c.wheel * (25 / wr) * dir);
    ctx.strokeStyle = '#5a4028'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(0, 0, wr, 0, 6.29); ctx.stroke();
    ctx.lineWidth = 4;
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * -wr, Math.sin(a) * -wr);
      ctx.lineTo(Math.cos(a) * wr, Math.sin(a) * wr);
      ctx.stroke();
    }
    ctx.fillStyle = '#f2c14e';
    ctx.beginPath(); ctx.arc(0, 0, 6, 0, 6.29); ctx.fill();
    ctx.restore();
  }
  // bed + rails
  ctx.fillStyle = '#8a6238';
  rr(ctx, -58, -16, 118, 26, 7); ctx.fill();
  ctx.fillStyle = '#a87c48'; ctx.fillRect(-58, -16, 118, 8);
  ctx.strokeStyle = '#6e4c28'; ctx.lineWidth = 4;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath(); ctx.moveTo(-52 + i * 21, -16); ctx.lineTo(-52 + i * 21, -34); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(-56, -34); ctx.lineTo(58, -34); ctx.stroke();
  // cargo: crates, lavender bundle, lantern
  ctx.fillStyle = '#b07c44'; ctx.fillRect(-52, -46, 30, 30);
  ctx.strokeStyle = '#7a5426'; ctx.lineWidth = 3; ctx.strokeRect(-52, -46, 30, 30);
  ctx.beginPath();
  ctx.moveTo(-52, -46); ctx.lineTo(-22, -16); ctx.moveTo(-22, -46); ctx.lineTo(-52, -16);
  ctx.stroke();
  ctx.strokeStyle = '#8a7cc0'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(34, -18);
    ctx.quadraticCurveTo(30 + i * 5, -44, 24 + i * 7, -56 - (i % 2) * 8);
    ctx.stroke();
  }
  // mast + wind sail
  ctx.strokeStyle = '#5a4028'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(-6, -14); ctx.lineTo(-6, -128); ctx.stroke();
  const flap = Math.sin(G.t * 5) * 7;
  const sail = ctx.createLinearGradient(-6, -128, 74, -40);
  sail.addColorStop(0, '#fdf6e3'); sail.addColorStop(1, '#f2d8a8');
  ctx.fillStyle = sail;
  ctx.beginPath();
  ctx.moveTo(-4, -126);
  ctx.quadraticCurveTo(52 + flap, -104, 70 + flap, -58);
  ctx.quadraticCurveTo(34, -66, -4, -52);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(160,120,70,.6)'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = '#c94f6d';
  ctx.beginPath();
  ctx.moveTo(-4, -126); ctx.quadraticCurveTo(34, -116, 52 + flap, -96);
  ctx.quadraticCurveTo(24, -98, -4, -96);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#3e7f9e';
  ctx.beginPath(); ctx.arc(26 + flap * 0.5, -84, 9, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#f2c14e';
  ctx.beginPath(); ctx.arc(26 + flap * 0.5, -84, 4, 0, 6.29); ctx.fill();
  // pennant
  ctx.fillStyle = '#f28c4f';
  ctx.beginPath();
  ctx.moveTo(-6, -128);
  ctx.quadraticCurveTo(16, -132 + Math.sin(G.t * 7) * 3, 34, -124 + Math.sin(G.t * 7 + 1) * 4);
  ctx.quadraticCurveTo(16, -120, -6, -118);
  ctx.closePath(); ctx.fill();
  // front lantern
  ctx.fillStyle = 'rgba(255,200,100,.35)';
  ctx.beginPath(); ctx.arc(64, -26, 24, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#3a2c1c'; rr(ctx, 58, -36, 13, 19, 4); ctx.fill();
  ctx.fillStyle = '#ffd97a'; rr(ctx, 61, -33, 7, 13, 2); ctx.fill();
  ctx.restore();
  if (G.player.mounted) {
    drawPerson(ctx, { x: c.x - dir * 2, y: c.y - 30 }, {
      color: '#1f7a72', hat: '#f2c14e', bob: Math.sin(G.t * 9) * 2.4,
      dir, isPlayer: true, swing: 0, t: G.t,
    });
  }
}

function drawSlime(ctx, s, G) {
  const hop = Math.abs(Math.sin(G.t * 6 + s.phase)) * (s.chasing ? 15 : 6);
  shadow(ctx, s.x, s.y + 15, 26, 8, 0.28);
  const squash = 1 + Math.sin(G.t * 6 + s.phase) * 0.12;
  ctx.save();
  ctx.translate(s.x, s.y - hop);
  ctx.scale(2 - squash > 1.12 ? 1.12 : 2 - squash, squash);
  const grad = ctx.createRadialGradient(-8, -26, 6, 0, -12, 42);
  grad.addColorStop(0, s.flash > 0 ? '#ffffff' : '#b07fe8');
  grad.addColorStop(1, s.flash > 0 ? '#e8d8ff' : '#6a3fa8');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-27, 14);
  ctx.quadraticCurveTo(-30, -22, 0, -34);
  ctx.quadraticCurveTo(30, -22, 27, 14);
  ctx.quadraticCurveTo(0, 22, -27, 14);
  ctx.closePath(); ctx.fill();
  // thorns
  ctx.fillStyle = '#3d2a5e';
  for (const [tx, ty, a] of [[-16, -26, -0.6], [0, -36, 0], [16, -26, 0.6], [-24, -10, -1.1], [24, -10, 1.1]]) {
    ctx.save(); ctx.translate(tx, ty); ctx.rotate(a);
    ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(0, -15); ctx.lineTo(5, 0); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // eyes
  const look = clamp((G.player.x - s.x) / 60, -1, 1) * 3;
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(-9 + look, -14, 6.5, 0, 6.29); ctx.arc(9 + look, -14, 6.5, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#241636';
  ctx.beginPath(); ctx.arc(-9 + look * 1.6, -13, 3.2, 0, 6.29); ctx.arc(9 + look * 1.6, -13, 3.2, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#241636'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-15, -24); ctx.lineTo(-4, -19);
  ctx.moveTo(15, -24); ctx.lineTo(4, -19);
  ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 2, 7, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  ctx.restore();
  if (s.hp < s.maxHp) {
    ctx.fillStyle = 'rgba(18,26,48,.75)';
    rr(ctx, s.x - 24, s.y - 62 - hop, 48, 8, 4); ctx.fill();
    ctx.fillStyle = '#e84f6d';
    rr(ctx, s.x - 22, s.y - 60 - hop, 44 * (s.hp / s.maxHp), 4, 2); ctx.fill();
  }
}

function drawChest(ctx, c, G) {
  shadow(ctx, c.x, c.y + 14, 34, 10);
  ctx.fillStyle = '#7a4a2e';
  rr(ctx, c.x - 30, c.y - 12, 60, 28, 5); ctx.fill();
  if (c.open) {
    ctx.save(); ctx.translate(c.x - 30, c.y - 12); ctx.rotate(-0.85);
    ctx.fillStyle = '#8a5a36'; rr(ctx, 0, -18, 60, 20, 8); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#f2c14e';
    ctx.beginPath(); ctx.ellipse(c.x, c.y - 12, 24, 8, 0, 0, 6.29); ctx.fill();
  } else {
    ctx.fillStyle = '#8a5a36';
    ctx.beginPath();
    ctx.moveTo(c.x - 30, c.y - 10);
    ctx.quadraticCurveTo(c.x, c.y - 40, c.x + 30, c.y - 10);
    ctx.closePath(); ctx.fill();
    const pulse = 0.5 + 0.5 * Math.sin(G.t * 3 + c.x);
    ctx.fillStyle = `rgba(255,215,110,${0.18 + pulse * 0.2})`;
    ctx.beginPath(); ctx.arc(c.x, c.y - 14, 44, 0, 6.29); ctx.fill();
  }
  ctx.fillStyle = '#c98a2e';
  ctx.fillRect(c.x - 30, c.y - 14, 60, 6);
  ctx.fillRect(c.x - 5, c.y - 26, 10, 30);
  ctx.fillStyle = '#f2c14e';
  rr(ctx, c.x - 8, c.y - 16, 16, 18, 4); ctx.fill();
  ctx.fillStyle = '#7a5426';
  ctx.beginPath(); ctx.arc(c.x, c.y - 9, 3.4, 0, 6.29); ctx.fill();
  ctx.fillRect(c.x - 1.6, c.y - 9, 3.2, 7);
}

function drawShard(ctx, s, G) {
  const bob = Math.sin(G.t * 2.4 + s.x * 0.01) * 9;
  ctx.fillStyle = 'rgba(120,230,255,.28)';
  ctx.beginPath(); ctx.arc(s.x, s.y - 46 + bob, 52, 0, 6.29); ctx.fill();
  const grad = ctx.createLinearGradient(0, s.y - 96 + bob, 0, s.y - 6 + bob);
  grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.45, '#8fe8ff'); grad.addColorStop(1, '#b07fe8');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(s.x, s.y - 98 + bob);
  ctx.lineTo(s.x + 24, s.y - 48 + bob);
  ctx.lineTo(s.x, s.y - 4 + bob);
  ctx.lineTo(s.x - 24, s.y - 48 + bob);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.65)';
  ctx.beginPath();
  ctx.moveTo(s.x, s.y - 98 + bob); ctx.lineTo(s.x + 11, s.y - 48 + bob);
  ctx.lineTo(s.x, s.y - 4 + bob); ctx.lineTo(s.x - 6, s.y - 48 + bob);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.ellipse(s.x, s.y + 8, 30 + Math.sin(G.t * 3) * 5, 9, 0, 0, 6.29); ctx.stroke();
  for (let i = 0; i < 5; i++) {
    const a = G.t * 1.8 + i * 1.256;
    ctx.fillStyle = '#c9f4ff';
    ctx.beginPath();
    ctx.arc(s.x + Math.cos(a) * 38, s.y - 48 + bob + Math.sin(a) * 26, 3.2, 0, 6.29);
    ctx.fill();
  }
}

function drawBeacon(ctx, b, G, dark) {
  shadow(ctx, b.x, b.y + 16, 52, 14);
  ctx.fillStyle = '#8b93a3';
  ctx.beginPath(); ctx.ellipse(b.x, b.y + 10, 54, 18, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#a7b0bf';
  ctx.beginPath(); ctx.ellipse(b.x, b.y + 2, 42, 15, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#7d8798';
  ctx.beginPath();
  ctx.moveTo(b.x - 26, b.y + 6); ctx.lineTo(b.x - 16, b.y - 74);
  ctx.lineTo(b.x + 16, b.y - 74); ctx.lineTo(b.x + 26, b.y + 6);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(60,70,90,.4)';
  for (let i = 0; i < 3; i++) ctx.fillRect(b.x - 23 + i * 3, b.y - 22 - i * 20, 46 - i * 6, 4);
  if (b.lit) {
    const grad = ctx.createLinearGradient(0, b.y - 74, 0, b.y - 560);
    grad.addColorStop(0, `rgba(255,190,90,${0.5 + dark * 0.4})`);
    grad.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(b.x - 17, b.y - 74); ctx.lineTo(b.x - 44, b.y - 560);
    ctx.lineTo(b.x + 44, b.y - 560); ctx.lineTo(b.x + 17, b.y - 74);
    ctx.closePath(); ctx.fill();
    const flick = Math.sin(G.t * 11 + b.x) * 4;
    const flame = ctx.createRadialGradient(b.x, b.y - 96, 4, b.x, b.y - 96, 46);
    flame.addColorStop(0, '#fff3b8'); flame.addColorStop(0.5, '#f2a83c'); flame.addColorStop(1, 'rgba(242,120,40,0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(b.x - 19, b.y - 74);
    ctx.quadraticCurveTo(b.x - 14, b.y - 116, b.x + flick, b.y - 140);
    ctx.quadraticCurveTo(b.x + 15, b.y - 114, b.x + 19, b.y - 74);
    ctx.closePath(); ctx.fill();
  } else {
    drawCrystal(ctx, b.x, b.y - 72, 52, 17, ['#9fb4c8', '#5a6c84'], G.t);
  }
  ctx.fillStyle = '#4a3826';
  ctx.fillRect(b.x - 24, b.y - 80, 48, 9);
}

function drawGate(ctx, g, G, isNext, passed) {
  shadow(ctx, g.x, g.y + 18, 86, 15, 0.2);
  for (const dx of [-72, 72]) {
    ctx.fillStyle = passed ? '#7a9e6a' : '#8a6238';
    ctx.fillRect(g.x + dx - 9, g.y - 118, 18, 136);
    ctx.fillStyle = '#6e4c28';
    ctx.fillRect(g.x + dx - 13, g.y - 128, 26, 12);
    ctx.fillStyle = isNext ? '#ffd97a' : passed ? '#b8e6a8' : '#c9b8a8';
    ctx.beginPath(); ctx.arc(g.x + dx, g.y - 140, 10, 0, 6.29); ctx.fill();
  }
  ctx.strokeStyle = passed ? '#7a9e6a' : '#a87c48';
  ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(g.x - 72, g.y - 116);
  ctx.quadraticCurveTo(g.x, g.y - 150, g.x + 72, g.y - 116);
  ctx.stroke();
  for (let i = 0; i < 6; i++) {
    const bx = g.x - 58 + i * 23;
    const by = g.y - 128 - Math.sin((i / 5) * Math.PI) * 14;
    ctx.fillStyle = passed ? '#6a9e4f' : ['#c94f6d', '#f2c14e', '#3e7f9e'][i % 3];
    ctx.beginPath();
    ctx.moveTo(bx, by); ctx.lineTo(bx + 17, by);
    ctx.lineTo(bx + 8 + Math.sin(G.t * 4 + i) * 3, by + 26);
    ctx.closePath(); ctx.fill();
  }
  if (isNext) {
    const pulse = 0.5 + 0.5 * Math.sin(G.t * 4);
    ctx.strokeStyle = `rgba(255,215,110,${0.55 + pulse * 0.4})`;
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.ellipse(g.x, g.y + 12, 78, 20, 0, 0, 6.29); ctx.stroke();
    const grad = ctx.createLinearGradient(0, g.y - 130, 0, g.y - 430);
    grad.addColorStop(0, 'rgba(255,215,110,.45)'); grad.addColorStop(1, 'rgba(255,215,110,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(g.x - 30, g.y - 430, 60, 300);
  }
  if (passed) label(ctx, '✓', g.x, g.y - 158, 30, '#b8e6a8');
}

function drawRoute(ctx, G) {
  const o = G.objective;
  if (!o || G.title) return;
  const p = G.player;
  const dx = o.x - p.x, dy = o.y - p.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 90) return;
  const steps = Math.min(42, Math.floor(dist / 64));
  for (let i = 1; i <= steps; i++) {
    const tt = i / (steps + 1);
    const bend = Math.sin(tt * Math.PI) * 60;
    const nx = -dy / dist, ny = dx / dist;
    const x = p.x + dx * tt + nx * bend;
    const y = p.y + dy * tt + ny * bend;
    const pulse = 0.78 + 0.22 * Math.sin(G.t * 4 - i * 0.7);
    ctx.fillStyle = `rgba(120,64,10,${pulse})`;
    ctx.beginPath(); ctx.arc(x, y + 2, 10, 0, 6.29); ctx.fill();
    ctx.fillStyle = `rgba(255,157,46,${pulse})`;
    ctx.beginPath(); ctx.arc(x, y, 8.6, 0, 6.29); ctx.fill();
    ctx.fillStyle = 'rgba(255,250,226,.98)';
    ctx.beginPath(); ctx.arc(x, y, 3.6, 0, 6.29); ctx.fill();
  }
  // bouncing marker over the objective itself
  const bob = Math.sin(G.t * 3.4) * 9;
  ctx.save();
  ctx.translate(o.x, o.y - 128 + bob);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#ffd97a';
  ctx.shadowColor = 'rgba(255,190,80,.9)'; ctx.shadowBlur = 16;
  ctx.fillRect(-11, -11, 22, 22);
  ctx.fillStyle = '#fff8e0';
  ctx.fillRect(-5, -5, 10, 10);
  ctx.restore();
}

function drawParticles(ctx, G) {
  for (const pt of G.particles) {
    const a = clamp(pt.life / pt.max, 0, 1);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = pt.color;
    if (pt.shape === 'petal') {
      ctx.translate(pt.x, pt.y); ctx.rotate(pt.rot || 0);
      ctx.beginPath(); ctx.ellipse(0, 0, pt.size, pt.size * 0.55, 0, 0, 6.29); ctx.fill();
    } else if (pt.shape === 'ring') {
      ctx.strokeStyle = pt.color; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(pt.x, pt.y, pt.size * (1.6 - a), pt.size * 0.36 * (1.6 - a), 0, 0, 6.29); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size * (0.5 + a * 0.5), 0, 6.29); ctx.fill();
    }
    ctx.restore();
  }
  for (const f of G.floaters) {
    ctx.save();
    ctx.globalAlpha = clamp(f.life / f.max, 0, 1);
    label(ctx, f.text, f.x, f.y, f.size || 19, f.color || '#ffd97a');
    ctx.restore();
  }
}

function drawSkyEffects(ctx, G, dark) {
  // stars + aurora ribbons at night
  if (dark > 0.18) {
    const a = clamp((dark - 0.18) * 2.4, 0, 1);
    for (let i = 0; i < 130; i++) {
      const sx = hash2(i, 41) * VIEW.w, sy = hash2(41, i) * VIEW.h * 0.62;
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(G.t * 1.6 + i));
      ctx.fillStyle = `rgba(255,255,255,${a * tw * 0.85})`;
      ctx.fillRect(sx, sy, 2, 2);
    }
    if (dark > 0.34) {
      const aa = clamp((dark - 0.34) * 3.2, 0, 0.8);
      const bandCols = ['110,255,190', '170,140,255', '90,220,255'];
      for (let band = 0; band < 3; band++) {
        const top = 6 + band * 40;
        const grad = ctx.createLinearGradient(0, top - 30, 0, top + 150);
        grad.addColorStop(0, `rgba(${bandCols[band]},0)`);
        grad.addColorStop(0.38, `rgba(${bandCols[band]},${aa * 0.46})`);
        grad.addColorStop(0.72, `rgba(${bandCols[band]},${aa * 0.22})`);
        grad.addColorStop(1, `rgba(${bandCols[band]},0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(-40, top + Math.sin(-40 * 0.006 + G.t * 0.5 + band * 1.7) * 34);
        for (let x = -40; x <= VIEW.w + 40; x += 48) {
          ctx.lineTo(x, top + Math.sin(x * 0.006 + G.t * 0.5 + band * 1.7) * 34);
        }
        for (let x = VIEW.w + 40; x >= -40; x -= 48) {
          ctx.lineTo(x, top + 96 + Math.sin(x * 0.006 + G.t * 0.5 + band * 1.7) * 34);
        }
        ctx.closePath(); ctx.fill();
        // bright lower rim of each ribbon
        ctx.strokeStyle = `rgba(${bandCols[band]},${aa * 0.68})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let x = -40; x <= VIEW.w + 40; x += 48) {
          const y = top + 88 + Math.sin(x * 0.006 + G.t * 0.5 + band * 1.7) * 34;
          if (x === -40) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }
  }
  // drifting cloud shadows + soft cloud puffs
  for (let i = 0; i < 6; i++) {
    const speed = 14 + i * 3;
    const cx = ((hash2(i, 9) * 2200 + G.t * speed) % (VIEW.w + 700)) - 350;
    const cy = hash2(9, i) * VIEW.h;
    ctx.fillStyle = 'rgba(30,50,70,.10)';
    ctx.beginPath(); ctx.ellipse(cx + 60, cy + 90, 190, 52, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = `rgba(255,255,255,${0.13 - dark * 0.12})`;
    for (const [dx, dy, r] of [[0, 0, 62], [52, 8, 46], [-54, 10, 44], [8, -22, 42]]) {
      ctx.beginPath(); ctx.ellipse(cx + dx, cy + dy, r * 1.5, r * 0.52, 0, 0, 6.29); ctx.fill();
    }
  }
  // birds
  ctx.strokeStyle = `rgba(30,40,60,${0.65 - dark})`;
  ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  for (let flock = 0; flock < 2; flock++) {
    const fx = ((G.t * (26 + flock * 9) + flock * 700) % (VIEW.w + 400)) - 200;
    const fy = 90 + flock * 130 + Math.sin(G.t * 0.7 + flock * 2) * 26;
    for (let i = 0; i < 5; i++) {
      const bx = fx + (i % 3) * 34 - Math.floor(i / 3) * 20;
      const by = fy + Math.floor(i / 3) * 22 + (i % 3) * 7;
      const flap = Math.sin(G.t * 9 + i * 1.4) * 6;
      ctx.beginPath();
      ctx.moveTo(bx - 10, by + flap);
      ctx.quadraticCurveTo(bx - 3, by - 4, bx, by);
      ctx.quadraticCurveTo(bx + 3, by - 4, bx + 10, by + flap);
      ctx.stroke();
    }
  }
}

export function drawScene(ctx, G) {
  const v = viewRect(G);
  const dark = darknessOf(G.dayT);
  ctx.save();
  ctx.fillStyle = '#1d5f7a';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.scale(v.z, v.z);
  ctx.translate(-v.x, -v.y);

  drawTerrain(ctx, G, v);
  drawRoads(ctx, G, v);

  const inView = (x, y, pad = 180) => x > v.x - pad && y > v.y - pad && x < v.x + v.w + pad && y < v.y + v.h + pad;

  // flowers + tufts under everything
  for (const f of G.world.flowers) {
    if (!inView(f.x, f.y, 30)) continue;
    ctx.fillStyle = ['#ffd97a', '#f28cb8', '#ffffff', '#c9a8f2', '#f28c4f'][(f.c * 5) | 0];
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(f.x + (hash2((f.x | 0) + i, f.y | 0) - 0.5) * 26, f.y + (hash2(f.x | 0, (f.y | 0) + i) - 0.5) * 18, 4.1 * f.s, 0, 6.29);
      ctx.fill();
    }
  }
  ctx.strokeStyle = 'rgba(52,120,62,.55)';
  ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  for (const tuft of G.world.tufts) {
    if (!inView(tuft.x, tuft.y, 30)) continue;
    ctx.strokeStyle = tuft.dry ? 'rgba(190,150,80,.6)' : 'rgba(52,120,62,.55)';
    const sway = Math.sin(G.t * 2.2 + tuft.x * 0.04) * 3;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(tuft.x + i * 5, tuft.y);
      ctx.quadraticCurveTo(tuft.x + i * 7 + sway, tuft.y - 9 * tuft.s, tuft.x + i * 9 + sway * 1.6, tuft.y - 15 * tuft.s);
      ctx.stroke();
    }
  }

  // coins
  for (const coin of G.world.coins) {
    if (coin.taken || !inView(coin.x, coin.y, 40)) continue;
    const squish = Math.abs(Math.cos(G.t * 3.4 + coin.phase));
    const bob = Math.sin(G.t * 2.6 + coin.phase) * 3;
    shadow(ctx, coin.x, coin.y + 8, 11, 4, 0.2);
    ctx.fillStyle = '#f2c14e';
    ctx.beginPath(); ctx.ellipse(coin.x, coin.y - 8 + bob, 4 + squish * 8, 12, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath(); ctx.ellipse(coin.x, coin.y - 8 + bob, 2 + squish * 5, 8.5, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#c98a2e';
    label(ctx, '✦', coin.x, coin.y - 8 + bob, 11, '#c98a2e');
  }

  // depth-sorted entities
  const drawables = [];
  for (const tree of G.world.trees) if (inView(tree.x, tree.y)) drawables.push({ y: tree.y, fn: () => drawTree(ctx, tree, G.t) });
  for (const rock of G.world.rocks) if (inView(rock.x, rock.y)) drawables.push({ y: rock.y, fn: () => drawRock(ctx, rock) });
  for (const h of HOUSES) if (inView(h.x, h.y, 260)) drawables.push({ y: h.y + 30, fn: () => drawHouse(ctx, h, G, dark) });
  for (const s of STALLS) if (inView(s.x, s.y, 220)) drawables.push({ y: s.y + 30, fn: () => drawStall(ctx, s, G) });
  for (const l of G.world.lanterns) if (inView(l.x, l.y, 90)) drawables.push({ y: l.y + 14, fn: () => drawLanternPost(ctx, l, dark) });
  for (const lm of LANDMARKS) if (inView(lm.x, lm.y, 620)) drawables.push({ y: lm.y + 24, fn: () => drawLandmark(ctx, lm, G, dark) });
  for (const c of G.chests) if (inView(c.x, c.y, 120)) drawables.push({ y: c.y + 12, fn: () => drawChest(ctx, c, G) });
  for (const s of G.shards) if (!s.got && inView(s.x, s.y, 160)) drawables.push({ y: s.y + 6, fn: () => drawShard(ctx, s, G) });
  for (const b of G.beacons) if (inView(b.x, b.y, 640)) drawables.push({ y: b.y + 14, fn: () => drawBeacon(ctx, b, G, dark) });
  G.gates.forEach((g, i) => {
    if (inView(g.x, g.y, 520)) {
      drawables.push({ y: g.y + 16, fn: () => drawGate(ctx, g, G, G.quest.stage === 4 && G.quest.gatesPassed === i, i < G.quest.gatesPassed) });
    }
  });
  for (const npc of G.npcs) {
    if (!inView(npc.x, npc.y, 120)) continue;
    drawables.push({
      y: npc.y + 16,
      fn: () => {
        drawPerson(ctx, npc, {
          color: npc.color, hat: npc.hat,
          bob: npc.moving ? Math.abs(Math.sin(G.t * 8 + npc.phase)) * -3 : Math.sin(G.t * 2 + npc.phase) * 1.2,
          dir: npc.dir, isPlayer: false, swing: 0, t: G.t,
        });
        const d = Math.hypot(G.player.x - npc.x, G.player.y - npc.y);
        if (d < 300 || npc.name === 'Mira') {
          label(ctx, npc.name, npc.x, npc.y - 82, 16, '#fff8e0');
          if (G.quest.stage === 0 && npc.name === 'Mira') {
            const bob2 = Math.sin(G.t * 4) * 5;
            label(ctx, '!', npc.x, npc.y - 112 + bob2, 30, '#ffd97a');
          }
        }
      },
    });
  }
  for (const s of G.slimes) if (s.hp > 0 && inView(s.x, s.y, 140)) drawables.push({ y: s.y + 14, fn: () => drawSlime(ctx, s, G) });
  drawables.push({ y: G.cart.y + 26, fn: () => drawCart(ctx, G) });
  if (!G.player.mounted) {
    const p = G.player;
    drawables.push({
      y: p.y + 16,
      fn: () => {
        if (p.invuln > 0 && Math.floor(G.t * 14) % 2 === 0) ctx.globalAlpha = 0.45;
        drawPerson(ctx, p, {
          color: '#1f7a72', hat: '#f2c14e',
          bob: p.moving ? Math.abs(Math.sin(p.walk)) * -4.5 : Math.sin(G.t * 2.2) * 1.4,
          dir: p.dir, isPlayer: true, swing: p.swing, t: G.t,
        });
        ctx.globalAlpha = 1;
        if (G.quest.stage === 5) drawCrystal(ctx, p.x - p.dir * 26, p.y - 66 + Math.sin(G.t * 2.6) * 6, 42, 15, ['#fff3b8', '#f2a83c'], G.t);
      },
    });
  }
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.fn();

  drawRoute(ctx, G);
  drawParticles(ctx, G);
  ctx.restore();

  // ---- light & atmosphere (screen space) ----
  const sun = Math.sin(G.dayT * Math.PI * 2);
  if (Math.abs(sun) < 0.42) {
    const warm = (0.42 - Math.abs(sun)) * 0.55;
    const grad = ctx.createLinearGradient(0, 0, 0, VIEW.h);
    grad.addColorStop(0, `rgba(255,140,80,${warm * 0.5})`);
    grad.addColorStop(1, `rgba(255,90,90,${warm * 0.22})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  }
  if (dark > 0.02) {
    ctx.fillStyle = `rgba(14,20,52,${dark})`;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    // warm pools of light punch back through the dark
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glowAt = (wx, wy, r, strength) => {
      const sx = (wx - v.x) * v.z, sy = (wy - v.y) * v.z;
      if (sx < -r || sy < -r || sx > VIEW.w + r || sy > VIEW.h + r) return;
      const g = ctx.createRadialGradient(sx, sy, 4, sx, sy, r);
      g.addColorStop(0, `rgba(255,196,100,${strength * dark})`);
      g.addColorStop(1, 'rgba(255,196,100,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, 6.29); ctx.fill();
    };
    glowAt(G.player.x, G.player.y - 20, 205, 0.34);
    for (const l of G.world.lanterns) glowAt(l.x + 14, l.y - 34, 105, 0.3);
    for (const b of G.beacons) if (b.lit) glowAt(b.x, b.y - 100, 290, 0.42);
    for (const s of G.shards) if (!s.got) glowAt(s.x, s.y - 50, 140, 0.34);
    glowAt(2100, 1980, 300, 0.3);
    ctx.restore();
  }
  drawSkyEffects(ctx, G, dark);

  // vignette
  const vg = ctx.createRadialGradient(VIEW.w / 2, VIEW.h / 2, VIEW.h * 0.42, VIEW.w / 2, VIEW.h / 2, VIEW.h * 0.95);
  vg.addColorStop(0, 'rgba(8,12,30,0)');
  vg.addColorStop(1, 'rgba(8,12,30,.34)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);

  if (G.title) drawTitle(ctx, G);
  else {
    drawHud(ctx, G, dark);
    if (G.mapOpen) drawMap(ctx, G);
    if (G.dialogue) drawDialogue(ctx, G);
    if (G.paused) drawPause(ctx, G);
    if (G.won && !G.wonDismissed) drawWon(ctx, G);
  }
}

function heart(ctx, x, y, filled) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = filled ? '#e84f6d' : 'rgba(255,255,255,.22)';
  ctx.strokeStyle = 'rgba(20,10,20,.5)'; ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, 9);
  ctx.bezierCurveTo(-13, -2, -9, -13, 0, -6);
  ctx.bezierCurveTo(9, -13, 13, -2, 0, 9);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  if (filled) {
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.beginPath(); ctx.arc(-4.5, -5, 2.6, 0, 6.29); ctx.fill();
  }
  ctx.restore();
}

function drawMinimap(ctx, G) {
  const cx = VIEW.w - 116, cy = 126, r = 94;
  ctx.save();
  ctx.shadowColor = 'rgba(10,16,34,.5)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 5;
  ctx.beginPath(); ctx.arc(cx, cy, r + 5, 0, 6.29);
  ctx.fillStyle = '#16223f'; ctx.fill();
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.29); ctx.clip();
  const sx = (wx) => cx + (wx / WORLD.w - 0.5) * r * 1.92;
  const sy = (wy) => cy + (wy / WORLD.h - 0.5) * r * 1.92;
  // island blobs by biome sampling
  const cell = 13;
  for (let gy = -r; gy < r; gy += cell) {
    for (let gx = -r; gx < r; gx += cell) {
      const wx = (gx / (r * 1.92) + 0.5) * WORLD.w;
      const wy = (gy / (r * 1.92) + 0.5) * WORLD.h;
      const b = biomeAt(wx, wy);
      ctx.fillStyle = BIOME_COLORS[b][0];
      ctx.fillRect(cx + gx, cy + gy, cell + 1, cell + 1);
    }
  }
  ctx.strokeStyle = 'rgba(220,189,130,.95)';
  ctx.lineWidth = 2.4; ctx.lineJoin = 'round';
  for (const road of ROADS) {
    ctx.beginPath();
    road.forEach(([x, y], i) => (i ? ctx.lineTo(sx(x), sy(y)) : ctx.moveTo(sx(x), sy(y))));
    ctx.stroke();
  }
  for (const lm of LANDMARKS) {
    ctx.fillStyle = '#fff8e0';
    ctx.beginPath(); ctx.arc(sx(lm.x), sy(lm.y), 3.4, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(90,64,40,.8)'; ctx.lineWidth = 1.2; ctx.stroke();
  }
  if (G.objective) {
    ctx.strokeStyle = 'rgba(255,215,110,.95)';
    ctx.lineWidth = 2.6; ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(sx(G.player.x), sy(G.player.y));
    ctx.lineTo(sx(G.objective.x), sy(G.objective.y));
    ctx.stroke();
    ctx.setLineDash([]);
    const pulse = 1 + Math.sin(G.t * 5) * 0.25;
    ctx.save();
    ctx.translate(sx(G.objective.x), sy(G.objective.y));
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#ffd97a';
    ctx.fillRect(-6 * pulse, -6 * pulse, 12 * pulse, 12 * pulse);
    ctx.restore();
  }
  // player arrow
  ctx.save();
  ctx.translate(sx(G.player.x), sy(G.player.y));
  ctx.rotate(Math.atan2(G.player.vy, G.player.vx) + (G.player.moving ? 0 : -Math.PI / 2) + (G.player.moving ? Math.PI / 2 : 0));
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#1f6f6a'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -10); ctx.lineTo(7, 8); ctx.lineTo(0, 3); ctx.lineTo(-7, 8);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.strokeStyle = 'rgba(242,193,78,.8)'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(cx, cy, r + 4, 0, 6.29); ctx.stroke();
  label(ctx, 'N', cx, cy - r - 16, 15, '#ffd97a');
  label(ctx, 'M — map', cx, cy + r + 22, 14, 'rgba(255,248,224,.9)');
}

function drawHud(ctx, G, dark) {
  const p = G.player;
  // hearts + stamina
  panel(ctx, 18, 16, 236, 64, 0.72);
  for (let i = 0; i < 5; i++) heart(ctx, 46 + i * 34, 40, p.hp > i * 2);
  if (p.hp % 2 === 1) {
    ctx.save();
    ctx.beginPath(); ctx.rect(46 + ((p.hp - 1) / 2) * 34, 24, 17, 34); ctx.clip();
    heart(ctx, 46 + ((p.hp - 1) / 2) * 34, 40, true);
    ctx.restore();
  }
  ctx.fillStyle = 'rgba(255,255,255,.18)';
  rr(ctx, 32, 60, 208, 9, 5); ctx.fill();
  const stamGrad = ctx.createLinearGradient(32, 0, 240, 0);
  stamGrad.addColorStop(0, '#7ac74f'); stamGrad.addColorStop(1, '#b8e65e');
  ctx.fillStyle = stamGrad;
  if (p.stam > 1) { rr(ctx, 32, 60, 208 * (p.stam / 100), 9, 5); ctx.fill(); }

  // quest card
  const q = G.questCard;
  panel(ctx, 18, 92, 356, 118, 0.8);
  label(ctx, '✦  QUEST', 38, 116, 14, '#f2c14e', 'left');
  label(ctx, q.title, 38, 140, 21, '#ffffff', 'left');
  q.lines.forEach((line, i) => label(ctx, line, 38, 164 + i * 21, 16, 'rgba(235,242,255,.92)', 'left', 500));
  if (q.total > 0) {
    for (let i = 0; i < q.total; i++) {
      const px = 330 - (q.total - 1 - i) * 24;
      ctx.save();
      ctx.translate(px, 116); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = i < q.done ? '#8fe8ff' : 'rgba(255,255,255,.22)';
      ctx.shadowColor = i < q.done ? 'rgba(120,230,255,.9)' : 'transparent';
      ctx.shadowBlur = i < q.done ? 10 : 0;
      ctx.fillRect(-6, -6, 12, 12);
      ctx.restore();
    }
  }
  if (G.objective) {
    const d = Math.round(Math.hypot(G.objective.x - p.x, G.objective.y - p.y) / 10);
    label(ctx, `◆ ${d} m`, 356, 196, 15, '#ffd97a', 'right');
  }

  // compass
  panel(ctx, VIEW.w / 2 - 190, 16, 380, 46, 0.66);
  const cards = [['W', -Math.PI / 2], ['NW', -Math.PI / 4], ['N', 0], ['NE', Math.PI / 4], ['E', Math.PI / 2]];
  for (const [name, ang] of cards) {
    const x = VIEW.w / 2 + ang * 118;
    label(ctx, name, x, 39, name.length === 1 ? 18 : 13, name === 'N' ? '#ffd97a' : 'rgba(255,255,255,.85)');
  }
  ctx.fillStyle = 'rgba(255,255,255,.35)';
  for (let i = -8; i <= 8; i++) ctx.fillRect(VIEW.w / 2 + i * 22 - 1, 54, 2, i % 4 === 0 ? 7 : 4);
  if (G.objective) {
    let bearing = Math.atan2(G.objective.x - p.x, -(G.objective.y - p.y));
    bearing = clamp(bearing, -1.45, 1.45);
    const mx = VIEW.w / 2 + bearing * 118;
    ctx.save();
    ctx.translate(mx, 39); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#ffd97a';
    ctx.shadowColor = 'rgba(255,190,80,.95)'; ctx.shadowBlur = 10;
    ctx.fillRect(-6, -6, 12, 12);
    ctx.restore();
  }
  // clock: sun / moon arc
  const sunAng = G.dayT * Math.PI * 2;
  const clockX = VIEW.w / 2 + 232, clockY = 39;
  panel(ctx, clockX - 34, 16, 68, 46, 0.66);
  ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(clockX, clockY + 8, 20, Math.PI, 0); ctx.stroke();
  const isDay = Math.sin(sunAng) > -0.05;
  const arcT = isDay ? G.dayT / 0.5 : (G.dayT - 0.5) / 0.5;
  const ax = clockX - 20 + clamp(arcT, 0, 1) * 40;
  const ay = clockY + 8 - Math.sin(clamp(arcT, 0, 1) * Math.PI) * 18;
  ctx.fillStyle = isDay ? '#ffd97a' : '#e8ecf7';
  ctx.shadowColor = isDay ? 'rgba(255,200,80,.9)' : 'rgba(200,215,255,.9)';
  ctx.shadowBlur = 12;
  ctx.beginPath(); ctx.arc(ax, ay, isDay ? 7 : 6, 0, 6.29); ctx.fill();
  ctx.shadowBlur = 0;
  if (!isDay) {
    ctx.fillStyle = 'rgba(22,34,63,.9)';
    ctx.beginPath(); ctx.arc(ax + 3.5, ay - 2, 5, 0, 6.29); ctx.fill();
  }

  drawMinimap(ctx, G);

  // coins + shards pill under the minimap
  panel(ctx, VIEW.w - 196, 262, 178, 44, 0.72);
  ctx.fillStyle = '#f2c14e';
  ctx.beginPath(); ctx.ellipse(VIEW.w - 168, 284, 10, 12, 0, 0, 6.29); ctx.fill();
  label(ctx, '✦', VIEW.w - 168, 284, 12, '#c98a2e');
  label(ctx, `${p.coins}`, VIEW.w - 148, 284, 19, '#fff', 'left');
  ctx.save();
  ctx.translate(VIEW.w - 86, 284); ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#8fe8ff';
  ctx.shadowColor = 'rgba(120,230,255,.9)'; ctx.shadowBlur = 8;
  ctx.fillRect(-7, -7, 14, 14);
  ctx.restore();
  label(ctx, `${G.quest.shardsGot.filter(Boolean).length}/5`, VIEW.w - 68, 284, 19, '#fff', 'left');

  // discovered landmark toast handled by G.toast; context prompt bottom-centre
  if (G.prompt && !G.dialogue && !G.mapOpen) {
    const w = 30 + ctx.measureText(G.prompt).width + 150;
    panel(ctx, VIEW.w / 2 - w / 2, VIEW.h - 74, w, 46, 0.85);
    const key = G.promptKey || 'E';
    ctx.fillStyle = '#f2c14e';
    rr(ctx, VIEW.w / 2 - w / 2 + 14, VIEW.h - 65, 30, 28, 7); ctx.fill();
    label(ctx, key, VIEW.w / 2 - w / 2 + 29, VIEW.h - 50, 16, '#3a2c1c');
    label(ctx, G.prompt, VIEW.w / 2 - w / 2 + 56, VIEW.h - 50, 18, '#fff', 'left', 600);
  }

  // controls hint
  if (!G.mapOpen) {
    label(ctx, 'WASD move · Shift sprint · Space swing · E talk · F wind-cart · M map',
      22, VIEW.h - 24, 14, 'rgba(255,248,224,.78)', 'left', 500);
  }

  // toast banner
  if (G.toast && G.t < G.toast.until) {
    const remain = G.toast.until - G.t;
    const alpha = clamp(Math.min(remain / 0.5, (G.toast.dur - remain) / 0.35), 0, 1);
    ctx.save(); ctx.globalAlpha = alpha;
    const w = Math.min(584, Math.max(430, G.toast.text.length * 13.5 + 90, (G.toast.sub || '').length * 9.6 + 76));
    panel(ctx, VIEW.w / 2 - w / 2, 84, w, G.toast.sub ? 84 : 62, 0.88);
    label(ctx, G.toast.text, VIEW.w / 2, G.toast.sub ? 114 : 115, 25, '#ffd97a');
    if (G.toast.sub) label(ctx, G.toast.sub, VIEW.w / 2, 144, G.toast.sub.length > 52 ? 14.5 : 16, 'rgba(235,242,255,.92)', 'center', 500);
    ctx.restore();
  }
  if (dark > 0.4 && !G.mapOpen) {
    label(ctx, '✦ aurora night ✦', VIEW.w - 116, 332, 14, 'rgba(160,255,220,.85)');
  }
}

function drawDialogue(ctx, G) {
  const d = G.dialogue;
  panel(ctx, VIEW.w / 2 - 430, VIEW.h - 178, 860, 138, 0.92);
  // portrait medallion
  ctx.save();
  ctx.beginPath(); ctx.arc(VIEW.w / 2 - 356, VIEW.h - 109, 44, 0, 6.29); ctx.clip();
  ctx.fillStyle = '#2b3a63'; ctx.fillRect(VIEW.w / 2 - 400, VIEW.h - 153, 88, 88);
  ctx.restore();
  drawPerson(ctx, { x: VIEW.w / 2 - 356, y: VIEW.h - 66 }, {
    color: d.npc.color, hat: d.npc.hat, bob: Math.sin(G.t * 2.4) * 1.6,
    dir: 1, isPlayer: false, swing: 0, t: G.t,
  });
  ctx.strokeStyle = 'rgba(242,193,78,.8)'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(VIEW.w / 2 - 356, VIEW.h - 109, 44, 0, 6.29); ctx.stroke();
  label(ctx, d.npc.name, VIEW.w / 2 - 292, VIEW.h - 146, 23, '#ffd97a', 'left');
  label(ctx, d.npc.role, VIEW.w / 2 - 292 + ctx.measureText(d.npc.name).width + 66, VIEW.h - 146, 15, 'rgba(200,215,240,.85)', 'left', 500);
  const words = d.npc.lines[d.line].split(' ');
  const lines = [];
  let cur = '';
  ctx.font = '500 19px "Segoe UI", system-ui, sans-serif';
  for (const word of words) {
    if (ctx.measureText(cur + ' ' + word).width > 640 && cur) { lines.push(cur); cur = word; }
    else cur = cur ? cur + ' ' + word : word;
  }
  if (cur) lines.push(cur);
  lines.slice(0, 3).forEach((line, i) => {
    label(ctx, line, VIEW.w / 2 - 292, VIEW.h - 112 + i * 27, 19, '#f2f6ff', 'left', 500);
  });
  const more = d.line + 1 < d.npc.lines.length;
  label(ctx, more ? 'E  ▸' : 'E  ✕', VIEW.w / 2 + 386, VIEW.h - 58, 16, '#f2c14e', 'right');
}

function drawMap(ctx, G) {
  ctx.fillStyle = 'rgba(10,16,34,.62)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const px = 92, py = 44, pw = VIEW.w - 184, ph = VIEW.h - 88;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 34; ctx.shadowOffsetY = 12;
  rr(ctx, px, py, pw, ph, 22);
  const parch = ctx.createLinearGradient(px, py, px + pw, py + ph);
  parch.addColorStop(0, '#f4e6c4'); parch.addColorStop(0.55, '#ecd9ae'); parch.addColorStop(1, '#e2cb96');
  ctx.fillStyle = parch; ctx.fill();
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.strokeStyle = '#a87c48'; ctx.lineWidth = 3; ctx.stroke();
  rr(ctx, px + 12, py + 12, pw - 24, ph - 24, 16);
  ctx.strokeStyle = 'rgba(140,100,55,.55)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.restore();

  label(ctx, 'AURORA VALE', VIEW.w / 2, py + 44, 34, '#5a4028');
  label(ctx, '— map of the lantern road —', VIEW.w / 2, py + 76, 16, '#8a6238', 'center', 500);

  const mx = px + 56, my = py + 104, mw = pw - 112, mh = ph - 196;
  const sx = (wx) => mx + (wx / WORLD.w) * mw;
  const sy = (wy) => my + (wy / WORLD.h) * mh;
  ctx.save();
  rr(ctx, mx, my, mw, mh, 14); ctx.clip();
  const cell = 11;
  for (let gy = 0; gy < mh; gy += cell) {
    for (let gx = 0; gx < mw; gx += cell) {
      const b = biomeAt((gx / mw) * WORLD.w, (gy / mh) * WORLD.h);
      ctx.fillStyle = b === 'sea' ? '#7fb8c9' : BIOME_COLORS[b][0];
      ctx.globalAlpha = b === 'sea' ? 0.85 : 0.92;
      ctx.fillRect(mx + gx, my + gy, cell + 1, cell + 1);
    }
  }
  ctx.globalAlpha = 1;
  // sea sparkles + compass rose in the water
  ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const wx = hash2(i, 77) * mw, wy = hash2(77, i) * mh;
    if (biomeAt((wx / mw) * WORLD.w, (wy / mh) * WORLD.h) !== 'sea') continue;
    ctx.beginPath(); ctx.arc(mx + wx, my + wy, 9, 0.2, 2.6); ctx.stroke();
  }
  ctx.strokeStyle = '#dcbd82'; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  for (const road of ROADS) {
    ctx.beginPath();
    road.forEach(([x, y], i) => (i ? ctx.lineTo(sx(x), sy(y)) : ctx.moveTo(sx(x), sy(y))));
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(140,100,55,.65)'; ctx.lineWidth = 1.6; ctx.setLineDash([4, 6]);
  for (const road of ROADS) {
    ctx.beginPath();
    road.forEach(([x, y], i) => (i ? ctx.lineTo(sx(x), sy(y)) : ctx.moveTo(sx(x), sy(y))));
    ctx.stroke();
  }
  ctx.setLineDash([]);
  if (G.objective) {
    ctx.strokeStyle = '#e08a1e'; ctx.lineWidth = 3.4; ctx.setLineDash([9, 8]);
    ctx.lineDashOffset = -G.t * 26;
    ctx.beginPath();
    ctx.moveTo(sx(G.player.x), sy(G.player.y));
    const midx = (sx(G.player.x) + sx(G.objective.x)) / 2;
    const midy = (sy(G.player.y) + sy(G.objective.y)) / 2 - 34;
    ctx.quadraticCurveTo(midx, midy, sx(G.objective.x), sy(G.objective.y));
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
  rr(ctx, mx, my, mw, mh, 14);
  ctx.strokeStyle = 'rgba(140,100,55,.7)'; ctx.lineWidth = 2; ctx.stroke();

  const labelOffsets = {
    village: [0, 26], windmill: [0, -20], pinewatch: [6, -20], skybridge: [0, -20],
    spire: [-8, -22], lake: [0, 28], temple: [0, 28], lavender: [0, 28],
    lighthouse: [44, 8], market: [52, 22],
  };
  for (const lm of LANDMARKS) {
    const discovered = G.discovered.has(lm.id);
    ctx.fillStyle = discovered ? '#c94f4f' : 'rgba(120,100,80,.75)';
    ctx.beginPath(); ctx.arc(sx(lm.x), sy(lm.y), 6, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#fdf6e3'; ctx.lineWidth = 2.4; ctx.stroke();
    const [ox, oy] = labelOffsets[lm.id] || [0, -18];
    ctx.save();
    ctx.font = '700 16px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(253,246,227,.95)'; ctx.shadowBlur = 6;
    ctx.fillStyle = discovered ? '#4a3420' : 'rgba(90,74,56,.85)';
    ctx.fillText(discovered ? lm.name : '? ? ?', sx(lm.x) + ox, sy(lm.y) + oy);
    ctx.restore();
  }
  if (G.objective) {
    ctx.save();
    ctx.translate(sx(G.objective.x), sy(G.objective.y) - 18 + Math.sin(G.t * 4) * 4);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#f2a83c';
    ctx.shadowColor = 'rgba(242,168,60,.95)'; ctx.shadowBlur = 12;
    ctx.fillRect(-9, -9, 18, 18);
    ctx.fillStyle = '#fff8e0'; ctx.fillRect(-4, -4, 8, 8);
    ctx.restore();
  }
  // player marker
  ctx.save();
  ctx.translate(sx(G.player.x), sy(G.player.y));
  ctx.fillStyle = '#1f7a72';
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(0, -13); ctx.lineTo(9, 10); ctx.lineTo(0, 4); ctx.lineTo(-9, 10);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  label(ctx, 'you', sx(G.player.x) - 32, sy(G.player.y) + 16, 14, '#1f6f6a');

  // legend + quest footer
  const ly = py + ph - 58;
  const legend = [['#c94f4f', 'landmark'], ['#f2a83c', 'your route'], ['#dcbd82', 'lantern road'], ['#1f7a72', 'you']];
  legend.forEach(([color, text], i) => {
    const lx = px + 70 + i * 168;
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(lx, ly, 7, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(90,64,40,.6)'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.save();
    ctx.font = '600 15px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#5a4028';
    ctx.fillText(text, lx + 14, ly);
    ctx.restore();
  });
  ctx.save();
  ctx.font = '700 16px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#8a4a1e';
  ctx.fillText(`✦ ${G.questCard.title}`, px + pw - 56, ly);
  ctx.restore();
  label(ctx, 'M / Esc — close', VIEW.w / 2, py + ph - 24, 14, 'rgba(110,76,40,.85)', 'center', 500);
}

function drawTitle(ctx, G) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  grad.addColorStop(0, 'rgba(16,24,52,.72)');
  grad.addColorStop(0.45, 'rgba(16,24,52,.22)');
  grad.addColorStop(1, 'rgba(10,14,34,.66)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);

  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(255,180,90,.55)'; ctx.shadowBlur = 34;
  ctx.font = '700 96px Georgia, "Times New Roman", serif';
  ctx.fillStyle = '#fff6dd';
  ctx.fillText('AURORA VALE', VIEW.w / 2, 138);
  ctx.shadowBlur = 0;
  ctx.font = 'italic 500 27px Georgia, serif';
  ctx.fillStyle = '#ffd97a';
  ctx.fillText('·  the lantern road  ·', VIEW.w / 2, 198);
  ctx.restore();

  label(ctx, 'An open world of pine forest, lavender steps, a mirror lake and a crystal spire.',
    VIEW.w / 2, 244, 19, 'rgba(240,246,255,.95)', 'center', 500);
  label(ctx, 'Gather the five aurora shards, light the beacons, and bring the sky home.',
    VIEW.w / 2, 272, 19, 'rgba(240,246,255,.95)', 'center', 500);

  const chips = ['◆  10 landmarks', '✦  5-part quest', '⛵  wind-cart', '☾  day & aurora night', 'thorn slimes to rout'];
  const chipW = chips.map((c) => 34 + c.length * 9.4);
  const totalW = chipW.reduce((a, b) => a + b, 0) + (chips.length - 1) * 14;
  let cx = VIEW.w / 2 - totalW / 2;
  chips.forEach((chip, i) => {
    panel(ctx, cx, 306, chipW[i], 42, 0.62);
    label(ctx, chip, cx + chipW[i] / 2, 327, 16, '#fff8e0', 'center', 600);
    cx += chipW[i] + 14;
  });

  panel(ctx, VIEW.w / 2 - 330, 500, 660, 104, 0.78);
  const rows = [
    ['WASD / arrows', 'walk the vale', 'Shift', 'sprint'],
    ['Space / click', 'swing your sword', 'E', 'talk · open · light'],
    ['F', 'ride the wind-cart', 'M', 'open the map'],
  ];
  rows.forEach((row, r) => {
    const y = 528 + r * 30;
    label(ctx, row[0], VIEW.w / 2 - 300, y, 16, '#ffd97a', 'left');
    label(ctx, row[1], VIEW.w / 2 - 128, y, 16, 'rgba(240,246,255,.92)', 'left', 500);
    label(ctx, row[2], VIEW.w / 2 + 88, y, 16, '#ffd97a', 'left');
    label(ctx, row[3], VIEW.w / 2 + 196, y, 16, 'rgba(240,246,255,.92)', 'left', 500);
  });

  const pulse = 0.72 + 0.28 * Math.sin(G.t * 3.6);
  ctx.save(); ctx.globalAlpha = pulse;
  label(ctx, 'Press Enter — or click — to begin', VIEW.w / 2, 652, 25, '#ffffff');
  ctx.restore();
  label(ctx, 'headphones on · N toggles sound · P pauses', VIEW.w / 2, 690, 13, 'rgba(220,230,250,.6)', 'center', 500);
}

function drawPause(ctx, G) {
  ctx.fillStyle = 'rgba(10,16,34,.55)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  panel(ctx, VIEW.w / 2 - 260, VIEW.h / 2 - 150, 520, 300, 0.92);
  label(ctx, 'Paused', VIEW.w / 2, VIEW.h / 2 - 104, 40, '#fff6dd');
  const lines = [
    'WASD / arrows — walk        Shift — sprint',
    'Space / click — swing       E — talk, open, light',
    'F — ride the wind-cart      M — map of the vale',
    'P / Esc — resume            R — restart the quest',
    'Sound: N on / off',
  ];
  lines.forEach((line, i) => label(ctx, line, VIEW.w / 2, VIEW.h / 2 - 44 + i * 34, 17, 'rgba(240,246,255,.92)', 'center', 500));
  label(ctx, `Landmarks discovered ${G.discovered.size}/10 · coins ${G.player.coins} · time ${Math.floor(G.playTime / 60)}:${String(Math.floor(G.playTime % 60)).padStart(2, '0')}`,
    VIEW.w / 2, VIEW.h / 2 + 118, 16, '#ffd97a');
}

function drawWon(ctx, G) {
  ctx.fillStyle = 'rgba(10,16,34,.45)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  panel(ctx, VIEW.w / 2 - 340, 150, 680, 400, 0.92);
  label(ctx, '✦  THE AURORA RETURNS  ✦', VIEW.w / 2, 212, 38, '#ffd97a');
  label(ctx, 'The Star Core crowns the Crystal Spire, the beacons burn,', VIEW.w / 2, 262, 19, '#f2f6ff', 'center', 500);
  label(ctx, 'and ribbons of green and violet dance over Aurora Vale again.', VIEW.w / 2, 290, 19, '#f2f6ff', 'center', 500);
  const mins = Math.floor(G.playTime / 60), secs = Math.floor(G.playTime % 60);
  const stats = [
    ['Quest time', `${mins}:${String(secs).padStart(2, '0')}`],
    ['Coins gathered', `${G.player.coins}`],
    ['Landmarks discovered', `${G.discovered.size} / 10`],
    ['Thorn slimes defeated', `${G.stats.slimes}`],
    ['Chests opened', `${G.stats.chests} / 6`],
  ];
  stats.forEach(([k, val], i) => {
    const y = 338 + i * 34;
    label(ctx, k, VIEW.w / 2 - 230, y, 18, 'rgba(220,230,250,.9)', 'left', 500);
    label(ctx, val, VIEW.w / 2 + 230, y, 19, '#ffd97a', 'right');
  });
  const pulse = 0.72 + 0.28 * Math.sin(G.t * 3.6);
  ctx.save(); ctx.globalAlpha = pulse;
  label(ctx, 'Enter — keep exploring the vale    ·    R — play again', VIEW.w / 2, 516, 18, '#ffffff');
  ctx.restore();
}
