// track.js — circuit definition and geometry for Tidebreak GP.
// The whole coastal circuit fits one 1280x720 screen: a long bottom straight,
// a tight hairpin at the top right, flowing esses across the middle, and a
// final sweeper down the left side back to the start line.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const HALF_WIDTH = 36;          // asphalt half width in pixels
export const CHECKPOINTS = 8;          // ordered checkpoints per lap

// Centreline control points, in driving order. Index 0 is the start line.
const WAYPOINTS = [
  [300, 625], [620, 625], [920, 600], [1080, 520],
  [1135, 410], [1085, 318], [968, 262], [862, 338],
  [745, 265], [630, 350], [515, 265], [405, 335],
  [300, 255], [185, 320], [155, 460], [185, 575]
];

const SAMPLES_PER_SEGMENT = 40;

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
  ];
}

// Sampled centreline: points, unit tangents, smoothed curvature per point.
export const CENTERLINE = [];
export const TANGENTS = [];
export const CURVATURE = [];

(function buildCentreline() {
  const n = WAYPOINTS.length;
  for (let s = 0; s < n; s++) {
    const p0 = WAYPOINTS[(s - 1 + n) % n], p1 = WAYPOINTS[s];
    const p2 = WAYPOINTS[(s + 1) % n], p3 = WAYPOINTS[(s + 2) % n];
    for (let i = 0; i < SAMPLES_PER_SEGMENT; i++) {
      CENTERLINE.push(catmull(p0, p1, p2, p3, i / SAMPLES_PER_SEGMENT));
    }
  }
  const m = CENTERLINE.length;
  for (let i = 0; i < m; i++) {
    const a = CENTERLINE[(i - 1 + m) % m], b = CENTERLINE[(i + 1) % m];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    TANGENTS.push([dx / len, dy / len]);
  }
  const raw = [];
  for (let i = 0; i < m; i++) {
    const t0 = TANGENTS[(i - 6 + m) % m], t1 = TANGENTS[(i + 6) % m];
    raw.push(Math.abs(Math.atan2(t1[1], t1[0]) - Math.atan2(t0[1], t0[0])));
  }
  for (let i = 0; i < m; i++) {
    let sum = 0;
    for (let k = -8; k <= 8; k++) sum += raw[(i + k + m) % m];
    CURVATURE.push(sum / 17);
  }
})();

export const TRACK_POINTS = CENTERLINE.length; // 640
export const CP_STEP = TRACK_POINTS / CHECKPOINTS; // 80 points between checkpoints

export function pointAt(index) {
  const m = TRACK_POINTS;
  return CENTERLINE[((index % m) + m) % m];
}
export function tangentAt(index) {
  const m = TRACK_POINTS;
  return TANGENTS[((index % m) + m) % m];
}
export function angleAt(index) {
  const t = tangentAt(index);
  return Math.atan2(t[1], t[0]);
}

// Nearest centreline index to (x,y). With a hint, only a window around the
// hint is searched, so progress can never teleport across the infield.
export function nearestIndex(x, y, hint) {
  const m = TRACK_POINTS;
  let best = 0, bestD = Infinity;
  if (hint === null || hint === undefined) {
    for (let i = 0; i < m; i++) {
      const dx = CENTERLINE[i][0] - x, dy = CENTERLINE[i][1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
    return { index: best, dist: Math.sqrt(bestD) };
  }
  for (let k = -46; k <= 46; k++) {
    const i = ((hint + k) % m + m) % m;
    const dx = CENTERLINE[i][0] - x, dy = CENTERLINE[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

export function isOnTrack(x, y, hint) {
  return nearestIndex(x, y, hint).dist <= HALF_WIDTH + 4;
}

// Highest curvature in the next `ahead` points — AI braking and drift cues.
export function maxCurvatureAhead(index, ahead) {
  let mx = 0;
  for (let k = 0; k < ahead; k++) {
    const c = CURVATURE[(index + k) % TRACK_POINTS];
    if (c > mx) mx = c;
  }
  return mx;
}
