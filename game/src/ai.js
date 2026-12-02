// ai.js — rival drivers: follow the racing line, brake for corners,
// drift the esses now and then, and stay in touch with mild rubber-banding.

import { pointAt, tangentAt, maxCurvatureAhead, TRACK_POINTS } from './track.js';

export function makeDriver(rng, index) {
  return {
    skill: 0.9 + rng() * 0.14,          // top-speed multiplier
    aggression: 0.75 + rng() * 0.5,     // later braking
    laneBias: (rng() - 0.5) * 26,       // preferred lateral offset
    wobblePhase: rng() * Math.PI * 2,
    driftUntil: 0,
    index
  };
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// Returns a driving input for one AI car.
export function aiInput(car, driver, raceTime, playerProgress) {
  const idx = car.trackIndex;
  const speed = Math.abs(car.body.speed);
  const lookahead = Math.round(14 + speed * 0.09);

  // Racing line: aim inside the coming corner, plus a personal lane bias.
  const aheadIdx = idx + lookahead;
  const curve = maxCurvatureAhead(idx, 42);
  const tan = tangentAt(aheadIdx);
  const normal = [-tan[1], tan[0]];
  const inside = Math.max(-20, Math.min(20, curve * 90)) * (driver.laneBias >= 0 ? -0.4 : 0.4);
  const lane = driver.laneBias + inside + Math.sin(raceTime * 0.7 + driver.wobblePhase) * 3;
  const target = pointAt(aheadIdx);
  const tx = target[0] + normal[0] * lane;
  const ty = target[1] + normal[1] * lane;

  const desired = Math.atan2(ty - car.body.y, tx - car.body.x);
  const diff = wrapAngle(desired - car.body.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.6));

  // Corner speed from curvature: the hairpin demands real braking.
  let targetSpeed = 335 * driver.skill - curve * 620 * driver.aggression;
  targetSpeed = Math.max(96, Math.min(345, targetSpeed));

  // Mild rubber-banding keeps the pack honest without feeling scripted.
  const gap = playerProgress - car.unwrapped;
  if (gap > 260) targetSpeed *= 1.06;
  else if (gap < -260) targetSpeed *= 0.96;

  let throttle = 0;
  if (speed < targetSpeed - 6) throttle = 1;
  else if (speed > targetSpeed + 26) throttle = -1;

  // Drift the esses when the road bends hard at speed.
  let drift = false;
  if (curve > 0.22 && speed > 185 && Math.abs(steer) > 0.45) drift = true;
  if (drift) driver.driftUntil = raceTime + 0.55;
  if (raceTime < driver.driftUntil) drift = true;

  return { throttle, steer, drift };
}

export function progressGap(a, b) {
  return a - b; // both are unwrapped centreline indices
}

export { TRACK_POINTS };
