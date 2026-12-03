// Neon Canyon GP — race loop, physics, rival AI, states, sound.
import { LAPS, MAX_SPEED, ACCEL, BRAKE, TURN, OFFROAD_DRAG, RIVALS, PLAYER } from './config.js';
import { buildTrack, makeCar, updateProgress } from './world.js';
import { makeInput } from './input.js';
import { draw } from './render.js';
import { makeRng, seedFromUrl } from './random.js';
import { shotFromUrl } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
let W = 0, H = 0;
function resize() { W = canvas.width = innerWidth; H = canvas.height = innerHeight; }
addEventListener('resize', resize); resize();

const rng = makeRng(seedFromUrl());
const track = buildTrack();
const input = makeInput(canvas);
const shot = shotFromUrl();

let audio = null;
function beep(freq, dur = 0.08, type = 'square', gain = 0.04) {
  if (shot) return;
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(gain, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur);
    o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + dur);
  } catch { /* sound is optional */ }
}

let g;
function reset() {
  const cars = [
    makeCar(track, -30, -18, PLAYER, true),
    ...RIVALS.map((r, i) => makeCar(track, -30 - i * 26, i % 2 ? 18 : -18, r, false)),
  ];
  cars.forEach((c) => { c.wobble = rng() * 6.28; });
  g = { track, cars, player: cars[0], state: 'title', time: 0, countdown: 3, cdT: 0, standings: [] };
  statusEl.textContent = 'Neon Canyon GP. Press any key to race.';
}
reset();

function stepCar(car, dt, steer, throttle, brake) {
  const near = track.nearest(car.x, car.y);
  const offroad = near.dist > track.roadHalf;
  const cap = MAX_SPEED * (offroad ? OFFROAD_DRAG : 1) * (car.isPlayer ? 1 : car.spec.pace);
  if (throttle) car.speed += ACCEL * dt;
  if (brake) car.speed -= BRAKE * dt;
  car.speed -= car.speed * 0.35 * dt; // rolling drag
  car.speed = Math.max(-60, Math.min(cap, car.speed));
  const turnRate = TURN * Math.min(1, Math.abs(car.speed) / 120) * (car.speed < 0 ? -1 : 1);
  car.ang += steer * turnRate * dt;
  car.x += Math.cos(car.ang) * car.speed * dt;
  car.y += Math.sin(car.ang) * car.speed * dt;
  car.s = near.s;
  const lapped = updateProgress(car, track, g.time);
  if (lapped && car.isPlayer && !car.finished) { beep(880, 0.12); statusEl.textContent = `Lap ${Math.min(car.lap, LAPS)} of ${LAPS}`; }
  if (car.finished && !g.standings.includes(car)) {
    g.standings.push(car);
    if (car.isPlayer) { beep(660, 0.15); setTimeout(() => beep(990, 0.2), 140); }
  }
}

function aiDrive(car, dt) {
  // Aim at a point ahead on the centerline, lane wandering slightly.
  car.wobble += dt * 0.4;
  const ahead = track.at(car.s + 90);
  const lane = Math.sin(car.wobble) * 18;
  const nx = Math.cos(ahead.ang + Math.PI / 2), ny = Math.sin(ahead.ang + Math.PI / 2);
  const tx = ahead.x + nx * lane, ty = ahead.y + ny * lane;
  let diff = Math.atan2(ty - car.y, tx - car.x) - car.ang;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * 2.2));
  const brake = Math.abs(diff) > 1.1 && car.speed > 150;
  stepCar(car, dt, steer, !brake, brake);
}

function playerDrive(dt) {
  let steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let throttle = input.up, brake = input.down;
  if (input.mouseDown) {
    const wx = g.player.x + (input.mx - W / 2), wy = g.player.y + (input.my - H / 2);
    let diff = Math.atan2(wy - g.player.y, wx - g.player.x) - g.player.ang;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    steer = Math.max(-1, Math.min(1, diff * 2));
    throttle = true;
  }
  stepCar(g.player, dt, steer, throttle, brake);
}

function tick(dt) {
  if (g.state === 'title') {
    if (input.anyKey) { g.state = 'countdown'; g.cdT = 0; g.countdown = 3; input.anyKey = false; }
  } else if (g.state === 'countdown') {
    g.cdT += dt;
    const c = 3 - Math.floor(g.cdT);
    if (c !== g.countdown && c >= 0) { g.countdown = c; beep(c === 0 ? 990 : 440, 0.1); }
    if (g.cdT >= 3.2) { g.state = 'race'; g.time = 0; statusEl.textContent = 'Go! Lap 1 of 3.'; }
  } else if (g.state === 'race') {
    g.time += dt;
    playerDrive(dt);
    for (const c of g.cars.slice(1)) aiDrive(c, dt);
    if (g.player.finished || g.standings.length === g.cars.length) {
      // fill remaining places by progress
      const rest = g.cars.filter((c) => !g.standings.includes(c)).sort((a, b) => b.progress - a.progress);
      g.standings.push(...rest);
      g.state = 'finished';
      statusEl.textContent = g.standings[0] === g.player ? 'You win!' : `Finished ${g.standings.indexOf(g.player) + 1} of ${g.cars.length}.`;
    }
  } else if (g.state === 'finished') {
    if (input.anyKey) { /* consume */ }
    // R restarts (checked in key handler below via anyKey + last key)
  }
}

// Restart key
addEventListener('keydown', (e) => {
  if ((e.key === 'r' || e.key === 'R') && g.state === 'finished') reset();
});

// --- Screenshot scenes: deterministic fixed-step sim, then one draw ---
if (shot) {
  if (shot === 'start') {
    g.state = 'title';
  } else if (shot === 'play') {
    g.state = 'race'; g.time = 42.5;
    // Drive everyone with AI (player too) for a lively mid-race frame.
    for (let i = 0; i < 60 * 14; i++) {
      g.time += 1 / 60;
      for (const c of g.cars) aiDrive(c, 1 / 60);
    }
    g.player.lap = Math.min(g.player.lap, LAPS);
  } else if (shot === 'end') {
    g.state = 'race';
    for (let i = 0; i < 60 * 20; i++) {
      g.time += 1 / 60;
      for (const c of g.cars) aiDrive(c, 1 / 60);
    }
    g.cars.forEach((c, i) => { c.finished = true; c.finishTime = 118.4 + i * 3.7; c.lap = LAPS + 1; });
    g.standings = [...g.cars];
    g.state = 'finished';
  }
  draw(ctx, W, H, g);
  let frames = 0;
  const again = () => { draw(ctx, W, H, g); if (++frames < 12) requestAnimationFrame(again); };
  requestAnimationFrame(again);
} else {
  let last = performance.now();
  const loop = (now) => {
    const dt = Math.min(0.033, (now - last) / 1000); last = now;
    tick(dt);
    draw(ctx, W, H, g);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
