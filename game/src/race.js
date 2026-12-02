// race.js — race structure: grid, countdown, ordered checkpoints, laps,
// live positions, lap times, finish order and results.

import { nearestIndex, pointAt, tangentAt, angleAt, TRACK_POINTS, CP_STEP, CHECKPOINTS } from './track.js';
import { makeCarState } from './physics.js';

export const TOTAL_LAPS = 3;
export const CAR_COUNT = 8;

export const CAR_STYLES = [
  { name: 'YOU', color: '#ffd23f', accent: '#1d3557', spoiler: 1 },
  { name: 'MARLIN', color: '#ef476f', accent: '#ffffff', spoiler: 0 },
  { name: 'KESTREL', color: '#06d6a0', accent: '#073b4c', spoiler: 2 },
  { name: 'VIPER', color: '#118ab2', accent: '#ffd166', spoiler: 1 },
  { name: 'OTTER', color: '#f78c6b', accent: '#3d405b', spoiler: 0 },
  { name: 'FALCON', color: '#9b5de5', accent: '#f1fa8c', spoiler: 2 },
  { name: 'BADGER', color: '#e9ecef', accent: '#212529', spoiler: 1 },
  { name: 'ORCA', color: '#2ec4b6', accent: '#011627', spoiler: 0 }
];

export function makeRacer(styleIndex, isPlayer) {
  return {
    style: CAR_STYLES[styleIndex],
    isPlayer,
    body: makeCarState(0, 0, 0),
    trackIndex: 0,
    unwrapped: 0,
    nextCp: 0,
    nextThreshold: 0,
    cpThisLap: 0,
    lapsDone: 0,
    lapStart: 0,
    lastLap: null,
    bestLap: null,
    finished: false,
    finishTime: null,
    finishOrder: 0,
    position: styleIndex + 1
  };
}

// Two-column grid behind the start line (index 0), player in slot 4.
export function placeOnGrid(racers) {
  const order = [1, 2, 3, 0, 4, 5, 6, 7]; // style indices by grid slot
  order.forEach((styleIdx, slot) => {
    const car = racers[styleIdx];
    const back = 16 + Math.floor(slot / 2) * 17;
    const idx = TRACK_POINTS - back;
    const p = pointAt(idx), t = tangentAt(idx);
    const side = slot % 2 === 0 ? -14 : 14;
    car.body.x = p[0] - t[1] * side;
    car.body.y = p[1] + t[0] * side;
    car.body.angle = angleAt(idx);
    car.body.vx = 0; car.body.vy = 0; car.body.speed = 0;
    car.trackIndex = idx;
    car.unwrapped = -back;
    car.nextCp = 0;
    car.nextThreshold = 0;
    car.cpThisLap = 0;
    car.lapsDone = 0;
    car.lapStart = 0;
    car.lastLap = null; car.bestLap = null;
    car.finished = false; car.finishTime = null; car.finishOrder = 0;
  });
}

export function makeRace() {
  const racers = [];
  for (let i = 0; i < CAR_COUNT; i++) racers.push(makeRacer(i, i === 0));
  placeOnGrid(racers);
  return {
    racers,
    player: racers[0],
    state: 'menu',           // menu | countdown | racing | finished
    countdown: 0,
    time: 0,
    banner: '',
    bannerUntil: 0,
    finishCount: 0,
    events: []               // transient events for audio: 'checkpoint' etc.
  };
}

export function startCountdown(race) {
  placeOnGrid(race.racers);
  race.state = 'countdown';
  race.countdown = 3.4;
  race.time = 0;
  race.finishCount = 0;
  race.banner = '';
  race.events.length = 0;
}

// Advance one car's checkpoint/lap bookkeeping from its track position.
function updateProgress(race, car) {
  const near = nearestIndex(car.body.x, car.body.y, car.trackIndex);
  let delta = near.index - car.trackIndex;
  if (delta > TRACK_POINTS / 2) delta -= TRACK_POINTS;
  if (delta < -TRACK_POINTS / 2) delta += TRACK_POINTS;
  car.trackIndex = near.index;
  car.unwrapped += delta;
  car.body.offTrack = near.dist > 40;

  while (car.unwrapped >= car.nextThreshold) {
    if (car.nextCp === 0) {
      if (car.lapsDone === 0 && car.cpThisLap === 0 && race.time < 2 && car.unwrapped < CP_STEP) {
        // First crossing of the line starts lap 1; nothing is counted yet.
      } else if (car.cpThisLap >= CHECKPOINTS - 1) {
        car.lapsDone += 1;
        const lapTime = race.time - car.lapStart;
        car.lastLap = lapTime;
        if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
        if (car.isPlayer) race.events.push(car.lapsDone >= TOTAL_LAPS ? 'finish' : 'lap');
        if (car.lapsDone >= TOTAL_LAPS && !car.finished) {
          car.finished = true;
          car.finishTime = race.time;
          race.finishCount += 1;
          car.finishOrder = race.finishCount;
        }
      } else if (car.isPlayer) {
        race.events.push('missed');
      }
      car.cpThisLap = 0;
      car.lapStart = race.time;
    } else {
      car.cpThisLap += 1;
      if (car.isPlayer) race.events.push('checkpoint');
    }
    car.nextCp = (car.nextCp + 1) % CHECKPOINTS;
    car.nextThreshold += CP_STEP;
  }
}

export function updatePositions(race) {
  const sorted = [...race.racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishOrder - b.finishOrder;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.unwrapped - a.unwrapped;
  });
  sorted.forEach((car, i) => { car.position = i + 1; });
  return sorted;
}

export function stepRace(race, dt) {
  race.events.length = 0;
  if (race.state === 'countdown') {
    race.countdown -= dt;
    if (race.countdown <= 0) {
      race.state = 'racing';
      race.banner = 'GO!';
      race.bannerUntil = race.time + 0.9;
      race.events.push('go');
    }
    return;
  }
  if (race.state !== 'racing' && race.state !== 'finished') return;
  race.time += dt;
  for (const car of race.racers) updateProgress(race, car);
  updatePositions(race);
  if (race.player.finished && race.state === 'racing') {
    race.state = 'finished';
    race.banner = 'FINISH!';
    race.bannerUntil = race.time + 2.2;
  }
}

export function displayLap(car) {
  return Math.min(TOTAL_LAPS, car.lapsDone + 1);
}

export function formatTime(seconds) {
  if (seconds === null || seconds === undefined) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
}
