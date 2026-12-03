// Canvas rendering: canyon backdrop, neon-edged circuit, cars, HUD.
// Camera follows the player; the whole circuit shows on the minimap so a
// single screenshot reads as a racing game: track, car, lap, speed, finish.
import { LAPS, ROAD_HALF } from './config.js';

export function draw(ctx, W, H, g) {
  const { track, cars, player, state, time, countdown, standings } = g;
  ctx.fillStyle = '#131a33'; ctx.fillRect(0, 0, W, H);
  // canyon speckle (deterministic-ish static pattern in world space is overkill; screen-space vignette)
  const cam = state === 'title' ? { x: 0, y: 0, z: Math.min(W, H) / 1050 } : { x: player.x, y: player.y, z: 1.05 };
  const toScreen = (x, y) => [W / 2 + (x - cam.x) * cam.z, H / 2 + (y - cam.y) * cam.z];

  // road: thick polyline + neon edges
  const pts = track.pts;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath();
  pts.forEach((p, i) => { const [sx, sy] = toScreen(p[0], p[1]); i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); });
  ctx.closePath();
  ctx.strokeStyle = '#2a3358'; ctx.lineWidth = (ROAD_HALF * 2 + 14) * cam.z; ctx.stroke();
  ctx.strokeStyle = '#39406e'; ctx.lineWidth = ROAD_HALF * 2 * cam.z; ctx.stroke();
  ctx.strokeStyle = 'rgba(124,252,155,0.85)'; ctx.lineWidth = 3 * cam.z;
  ctx.setLineDash([18 * cam.z, 14 * cam.z]); ctx.stroke(); ctx.setLineDash([]);
  // start/finish checker strip
  const f = track.at(0);
  const [fx, fy] = toScreen(f.x, f.y);
  ctx.save(); ctx.translate(fx, fy); ctx.rotate(f.ang);
  const w = ROAD_HALF * 2 * cam.z, sq = w / 8;
  for (let r = 0; r < 2; r++) for (let c = 0; c < 8; c++) {
    ctx.fillStyle = (r + c) % 2 ? '#f5f7ff' : '#14182e';
    ctx.fillRect(-sq, -w / 2 + c * sq + r * 0, sq, sq);
    ctx.fillRect(0, -w / 2 + c * sq, sq, sq);
  }
  ctx.restore();
  // next-gate marker for the player
  if (state === 'race') {
    const gp = track.at(track.gates[player.nextGate]);
    const [gx, gy] = toScreen(gp.x, gp.y);
    ctx.fillStyle = '#ffe45e';
    ctx.beginPath(); ctx.arc(gx, gy, 7, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#14182e'; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('>', gx, gy + 3);
  }
  // cars
  for (const car of cars) {
    const [sx, sy] = toScreen(car.x, car.y);
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(car.ang);
    const s = cam.z;
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(-11 * s, -7 * s + 3, 24 * s, 14 * s);
    ctx.fillStyle = car.spec.color;
    ctx.beginPath(); ctx.roundRect(-12 * s, -7 * s, 24 * s, 14 * s, 4 * s); ctx.fill();
    ctx.fillStyle = '#14182e'; ctx.fillRect(-3 * s, -5 * s, 8 * s, 10 * s); // cockpit
    ctx.fillStyle = '#fff8c9'; ctx.fillRect(10 * s, -6 * s, 2.5 * s, 3 * s); ctx.fillRect(10 * s, 3 * s, 2.5 * s, 3 * s);
    ctx.fillStyle = '#ff4d4d'; ctx.fillRect(-12 * s, -6 * s, 2 * s, 3 * s); ctx.fillRect(-12 * s, 3 * s, 2 * s, 3 * s);
    ctx.restore();
    ctx.fillStyle = '#eef1ff'; ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'center';
    ctx.fillText(car.spec.name, sx, sy - 16 * cam.z);
  }

  drawHud(ctx, W, H, g, toScreen);
  if (state === 'title') drawTitle(ctx, W, H);
  if (state === 'countdown') {
    ctx.fillStyle = 'rgba(10,13,28,0.45)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffe45e'; ctx.font = 'bold 110px system-ui'; ctx.textAlign = 'center';
    ctx.fillText(countdown > 0 ? String(countdown) : 'GO!', W / 2, H / 2);
  }
  if (state === 'finished') drawResults(ctx, W, H, standings, player);
}

function drawHud(ctx, W, H, g, toScreen) {
  const { player, cars, time, state } = g;
  const pos = [...cars].sort((a, b) => b.progress - a.progress).indexOf(player) + 1;
  const kmh = Math.round(Math.abs(player.speed) * 0.9);
  ctx.fillStyle = 'rgba(10,13,28,0.72)';
  ctx.beginPath(); ctx.roundRect(14, 14, 250, 104, 10); ctx.fill();
  ctx.fillStyle = '#eef1ff'; ctx.textAlign = 'left';
  ctx.font = 'bold 22px system-ui';
  ctx.fillText(`LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, 28, 46);
  ctx.font = 'bold 18px system-ui'; ctx.fillStyle = '#7CFC9B';
  ctx.fillText(`POS ${pos}/${cars.length}`, 28, 74);
  ctx.fillStyle = '#eef1ff'; ctx.font = '16px system-ui';
  ctx.fillText(`TIME ${time.toFixed(1)}s`, 28, 100);
  // speed readout, bottom right
  ctx.fillStyle = 'rgba(10,13,28,0.72)';
  ctx.beginPath(); ctx.roundRect(W - 196, H - 96, 182, 82, 10); ctx.fill();
  ctx.fillStyle = '#ffe45e'; ctx.font = 'bold 40px system-ui'; ctx.textAlign = 'right';
  ctx.fillText(String(kmh), W - 66, H - 44);
  ctx.fillStyle = '#eef1ff'; ctx.font = 'bold 14px system-ui';
  ctx.fillText('km/h', W - 26, H - 44);
  ctx.font = '12px system-ui'; ctx.fillStyle = '#aeb8e8';
  ctx.fillText(state === 'race' ? 'Arrows/WASD drive · mouse steers' : '', W - 26, H - 22);
  // minimap
  const mw = 150, mh = 150, mx = W - mw - 14, my = 14;
  ctx.fillStyle = 'rgba(10,13,28,0.72)';
  ctx.beginPath(); ctx.roundRect(mx, my, mw, mh, 10); ctx.fill();
  const scale = mw / 1050;
  ctx.strokeStyle = '#5b6bb3'; ctx.lineWidth = 5; ctx.beginPath();
  g.track.pts.forEach((p, i) => { const x = mx + mw / 2 + p[0] * scale, y = my + mh / 2 + p[1] * scale; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
  ctx.closePath(); ctx.stroke();
  for (const c of g.cars) {
    ctx.fillStyle = c.spec.color;
    ctx.beginPath(); ctx.arc(mx + mw / 2 + c.x * scale, my + mh / 2 + c.y * scale, c.isPlayer ? 4 : 3, 0, 6.29); ctx.fill();
  }
  ctx.fillStyle = '#aeb8e8'; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left';
  ctx.fillText('NEON CANYON', mx + 8, my + 14);
}

function drawTitle(ctx, W, H) {
  ctx.fillStyle = 'rgba(10,13,28,0.55)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7CFC9B'; ctx.font = 'bold 64px system-ui';
  ctx.fillText('NEON CANYON GP', W / 2, H / 2 - 70);
  ctx.fillStyle = '#eef1ff'; ctx.font = '22px system-ui';
  ctx.fillText('3 laps · 4 cars · one canyon circuit', W / 2, H / 2 - 28);
  ctx.font = '18px system-ui'; ctx.fillStyle = '#ffe45e';
  ctx.fillText('Press any key or click to race', W / 2, H / 2 + 24);
  ctx.fillStyle = '#aeb8e8'; ctx.font = '15px system-ui';
  ctx.fillText('Arrows / WASD to drive · hold mouse to steer · follow the yellow gate', W / 2, H / 2 + 56);
  ctx.fillText('Off-road slows you down. Cross every gate, then the finish line.', W / 2, H / 2 + 80);
}

function drawResults(ctx, W, H, standings, player) {
  ctx.fillStyle = 'rgba(10,13,28,0.78)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  const won = standings[0] === player;
  ctx.fillStyle = won ? '#ffe45e' : '#eef1ff'; ctx.font = 'bold 54px system-ui';
  ctx.fillText(won ? 'YOU WIN!' : 'FINISH', W / 2, H / 2 - 120);
  ctx.font = '20px system-ui';
  standings.forEach((c, i) => {
    ctx.fillStyle = c === player ? '#7CFC9B' : '#eef1ff';
    const t = c.finishTime != null ? `${c.finishTime.toFixed(1)}s` : '—';
    ctx.fillText(`${i + 1}. ${c.spec.name}  ${t}`, W / 2, H / 2 - 60 + i * 34);
  });
  ctx.fillStyle = '#ffe45e'; ctx.font = '18px system-ui';
  ctx.fillText('Press R to race again', W / 2, H / 2 + 110);
}
