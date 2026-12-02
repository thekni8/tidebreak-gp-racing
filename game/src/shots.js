// shots.js — deterministic screenshot scenes selected with ?shot=cover|race|
// drift|finish&seed=1. Each scene places the field, runs a few fixed
// simulation steps so smoke and tyre marks exist, then freezes for capture.

import { pointAt, tangentAt, angleAt, TRACK_POINTS } from './track.js';
import { updatePositions, TOTAL_LAPS } from './race.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function parseShot(search) {
  const params = new URLSearchParams(search);
  const shot = params.get('shot');
  if (!shot) return null;
  const seed = parseInt(params.get('seed') || '1', 10) || 1;
  return { shot, seed };
}

// Put a car at a centreline index with a lateral offset and a forward speed.
function place(car, index, lateral, speed, lap, unwrappedBase) {
  const p = pointAt(index), t = tangentAt(index);
  car.body.x = p[0] - t[1] * lateral;
  car.body.y = p[1] + t[0] * lateral;
  car.body.angle = angleAt(index);
  car.body.vx = t[0] * speed;
  car.body.vy = t[1] * speed;
  car.body.speed = speed;
  car.body.offTrack = false;
  car.trackIndex = ((index % TRACK_POINTS) + TRACK_POINTS) % TRACK_POINTS;
  car.unwrapped = unwrappedBase + car.trackIndex;
  car.lapsDone = lap - 1;
  car.cpThisLap = Math.floor(car.trackIndex / 80);
  car.nextCp = (car.cpThisLap + 1) % 8;
  car.nextThreshold = unwrappedBase + (car.cpThisLap + 1) * 80;
  car.lapStart = 40;
  car.bestLap = 52.4;
  car.finished = false;
}

export function setupShot(race, shotName, seed) {
  const rng = mulberry32(seed);
  race.state = 'racing';
  race.time = 96.7;
  race.banner = '';
  const cars = race.racers;
  const player = race.player;
  const rivals = cars.filter((c) => !c.isPlayer);

  if (shotName === 'cover') {
    // Mid-race pack charging into the hairpin, lap 2, player third.
    const base = TRACK_POINTS; // lap 2
    place(rivals[0], 238, -10, 196, 2, base);
    place(rivals[1], 226, 12, 188, 2, base);
    place(player, 214, -4, 182, 2, base);
    place(rivals[2], 202, 14, 176, 2, base);
    place(rivals[3], 190, -16, 170, 2, base);
    place(rivals[4], 178, 6, 164, 2, base);
    place(rivals[5], 166, -8, 158, 2, base);
    place(rivals[6], 154, 10, 150, 2, base);
    player.body.boostMeter = 35;
  } else if (shotName === 'race') {
    // Lap 2 on the long back straight at full speed.
    const base = TRACK_POINTS;
    place(rivals[0], 92, -8, 308, 2, base);
    place(player, 78, 6, 300, 2, base);
    place(rivals[1], 64, -14, 292, 2, base);
    place(rivals[2], 50, 12, 284, 2, base);
    place(rivals[3], 38, -6, 276, 2, base);
    place(rivals[4], 26, 14, 268, 2, base);
    place(rivals[5], 14, -12, 260, 2, base);
    place(rivals[6], 2, 4, 252, 2, base);
  } else if (shotName === 'drift') {
    // Player sliding through the esses with smoke and a filling boost meter.
    const base = TRACK_POINTS;
    place(rivals[0], 400, -12, 190, 2, base);
    place(player, 386, 4, 168, 2, base);
    place(rivals[1], 372, 14, 178, 2, base);
    place(rivals[2], 358, -10, 172, 2, base);
    place(rivals[3], 344, 8, 164, 2, base);
    place(rivals[4], 330, -14, 156, 2, base);
    place(rivals[5], 316, 10, 150, 2, base);
    place(rivals[6], 302, -6, 144, 2, base);
    player.body.drifting = true;
    player.body.driftTime = 1.4;
    player.body.boostMeter = 78;
    player.body.angle += 0.42;
    player.body.steerVis = 0.8;
  } else if (shotName === 'finish') {
    // Final lap: the player crosses the line under the gantry.
    const base = TRACK_POINTS * (TOTAL_LAPS - 1);
    place(player, 6, -4, 232, 3, base);
    place(rivals[0], 634, 10, 224, 3, base - TRACK_POINTS);
    place(rivals[1], 622, -12, 216, 3, base - TRACK_POINTS);
    place(rivals[2], 610, 8, 208, 3, base - TRACK_POINTS);
    place(rivals[3], 598, -8, 200, 3, base - TRACK_POINTS);
    place(rivals[4], 586, 12, 192, 3, base - TRACK_POINTS);
    place(rivals[5], 574, -10, 184, 3, base - TRACK_POINTS);
    place(rivals[6], 562, 6, 176, 3, base - TRACK_POINTS);
    player.lapsDone = TOTAL_LAPS;
    player.finished = true;
    player.finishTime = 164.8;
    player.finishOrder = 1;
    race.finishCount = 1;
    race.time = 164.8;
    race.state = 'finished';
    race.banner = 'FINISH!';
    race.bannerUntil = race.time + 10;
  } else {
    return false;
  }

  for (const car of cars) car.body.speed += Math.floor(rng() * 3);
  updatePositions(race);
  return true;
}

// Scripted player input used while a shot scene settles.
export function shotInput(shotName) {
  if (shotName === 'drift') return { throttle: 1, steer: 0.85, drift: true };
  if (shotName === 'cover') return { throttle: 0, steer: 0.2, drift: false };
  return { throttle: 1, steer: 0, drift: false };
}
