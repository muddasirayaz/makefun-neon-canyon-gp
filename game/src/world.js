// Track geometry: a closed canyon circuit as a Catmull-Rom loop through
// control points, resampled into a dense centerline with arc-length lookup.
// Checkpoints every quarter lap make the finish line mean something: a lap
// only counts after all four gates, in order.
import { ROAD_HALF } from './config.js';

const CTRL = [
  [0, -420], [260, -400], [430, -260], [400, -60], [470, 120], [330, 280],
  [120, 230], [-40, 330], [-260, 300], [-420, 140], [-360, -40], [-450, -200], [-280, -350],
];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [0, 1].map((i) => 0.5 * ((2 * p1[i]) + (-p0[i] + p2[i]) * t + (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t2 + (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * t3));
}

export function buildTrack() {
  const pts = [];
  const n = CTRL.length;
  for (let i = 0; i < n; i++) {
    const p0 = CTRL[(i - 1 + n) % n], p1 = CTRL[i], p2 = CTRL[(i + 1) % n], p3 = CTRL[(i + 2) % n];
    for (let j = 0; j < 24; j++) pts.push(catmull(p0, p1, p2, p3, j / 24));
  }
  // cumulative length
  const cum = [0];
  for (let i = 1; i <= pts.length; i++) {
    const a = pts[i - 1], b = pts[i % pts.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[cum.length - 1];
  const at = (s) => {
    s = ((s % total) + total) % total;
    let lo = 0, hi = cum.length - 1;
    while (lo < hi - 1) { const mid = (lo + hi) >> 1; if (cum[mid] <= s) lo = mid; else hi = mid; }
    const a = pts[lo % pts.length], b = pts[(lo + 1) % pts.length];
    const seg = cum[lo + 1] - cum[lo] || 1, f = (s - cum[lo]) / seg;
    const x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f;
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    return { x, y, ang };
  };
  // nearest centerline distance (coarse scan + refine) for off-road checks
  const nearest = (x, y) => {
    let best = Infinity, bi = 0;
    for (let i = 0; i < pts.length; i += 4) {
      const d = (pts[i][0] - x) ** 2 + (pts[i][1] - y) ** 2;
      if (d < best) { best = d; bi = i; }
    }
    for (let i = Math.max(0, bi - 4); i < Math.min(pts.length, bi + 5); i++) {
      const d = (pts[i][0] - x) ** 2 + (pts[i][1] - y) ** 2;
      if (d < best) { best = d; bi = i; }
    }
    return { dist: Math.sqrt(best), s: cum[bi], idx: bi };
  };
  const gates = [0, 0.25, 0.5, 0.75].map((f) => f * total); // gate 0 = start/finish
  return { pts, total, at, nearest, gates, roadHalf: ROAD_HALF };
}

export function makeCar(track, s, lane, spec, isPlayer) {
  const p = track.at(s);
  const nx = Math.cos(p.ang + Math.PI / 2), ny = Math.sin(p.ang + Math.PI / 2);
  return {
    x: p.x + nx * lane, y: p.y + ny * lane, ang: p.ang, speed: 0,
    s, lane, spec, isPlayer, lap: 1, nextGate: 1, finished: false, finishTime: null,
    progress: s, lastS: ((s % track.total) + track.total) % track.total, wobble: 0,
  };
}

// Advance a car's race progress: gate order + lap counting. Returns true on lap/finish.
export function updateProgress(car, track, now) {
  const near = track.nearest(car.x, car.y);
  // Accumulate wrapped arc-length deltas so position order never flickers at the line.
  let delta = near.s - car.lastS;
  if (delta > track.total / 2) delta -= track.total;
  if (delta < -track.total / 2) delta += track.total;
  car.progress += delta;
  car.lastS = near.s;
  const gateS = track.gates[car.nextGate];
  let d = Math.abs(near.s - gateS);
  d = Math.min(d, track.total - d);
  if (d < 60 && near.dist < track.roadHalf + 30) {
    car.nextGate = (car.nextGate + 1) % track.gates.length;
    if (car.nextGate === 1) { // just crossed start/finish (gate 0)
      car.lap += 1;
      if (car.lap > 3 && !car.finished) { car.finished = true; car.finishTime = now; }
      return true;
    }
  }
  return false;
}
