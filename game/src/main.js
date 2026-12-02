// main.js — wires input, physics, AI, race state, rendering and audio
// into the game loop, and handles the deterministic screenshot scenes.

import { makeRace, startCountdown, stepRace } from './race.js';
import { stepCar, collideCars, speedKmh } from './physics.js';
import { makeDriver, aiInput } from './ai.js';
import { makeInput } from './input.js';
import { makeRenderer } from './render.js';
import { makeAudio } from './audio.js';
import { parseShot, setupShot, shotInput, mulberry32 } from './shots.js';

const canvas = document.getElementById('game');
const menuEl = document.getElementById('menu');
const restartBtn = document.getElementById('restartBtn');

const race = makeRace();
const renderer = makeRenderer(canvas);
const audio = makeAudio();
const ui = { showHelp: false, showResults: false, muted: false };

const driverRng = mulberry32(777);
const drivers = race.racers.map((car, i) => (car.isPlayer ? null : makeDriver(driverRng, i)));

let lastCountBeep = 99;

function syncUi() {
  const inMenu = race.state === 'menu';
  menuEl.style.display = inMenu ? 'flex' : 'none';
  restartBtn.style.display = race.state === 'finished' ? 'block' : 'none';
}

function onAction(action) {
  audio.unlock();
  if (action === 'start') {
    if (race.state === 'menu' || race.state === 'finished') {
      startCountdown(race);
      lastCountBeep = 99;
    }
  } else if (action === 'restart') {
    startCountdown(race);
    lastCountBeep = 99;
  } else if (action === 'help') {
    ui.showHelp = !ui.showHelp;
  } else if (action === 'mute') {
    ui.muted = audio.toggleMute();
  }
  syncUi();
}

const input = makeInput(onAction);

function emitEffects(car, dt) {
  const b = car.body;
  if (b.drifting && Math.abs(b.speed) > 60) {
    renderer.addMark(b.x, b.y, b.angle);
    renderer.puff(b.x - Math.cos(b.angle) * 12, b.y - Math.sin(b.angle) * 12,
      -b.vx * 0.12, -b.vy * 0.12, 4.5, '#e8ecef', 0.6);
  }
  if (b.offTrack && Math.abs(b.speed) > 40) {
    renderer.puff(b.x, b.y, -b.vx * 0.08, -b.vy * 0.08, 5, '#d9b77c', 0.6);
  }
  if (b.boostTime > 0) {
    renderer.puff(b.x - Math.cos(b.angle) * 16, b.y - Math.sin(b.angle) * 16,
      -b.vx * 0.25, -b.vy * 0.25, 5, '#ff8500', 0.35);
  }
  void dt;
}

function simulate(dt, playerInput) {
  if (race.state === 'countdown') {
    stepRace(race, dt);
    const n = Math.ceil(race.countdown - 0.4);
    if (n !== lastCountBeep && n >= 1 && n <= 3) {
      audio.event('count');
      lastCountBeep = n;
    }
    return;
  }
  if (race.state !== 'racing' && race.state !== 'finished') return;

  stepCar(race.player.body, playerInput, dt);
  for (let i = 0; i < race.racers.length; i++) {
    const car = race.racers[i];
    if (car.isPlayer) continue;
    const inp = car.finished
      ? { throttle: 0, steer: 0, drift: false }
      : aiInput(car, drivers[i], race.time, race.player.unwrapped);
    stepCar(car.body, inp, dt);
  }
  collideCars(race.racers);
  stepRace(race, dt);
  for (const name of race.events) audio.event(name);
  for (const car of race.racers) emitEffects(car, dt);
  renderer.updateEffects(dt);
  audio.update(speedKmh(race.player.body), race.player.body.drifting, race.state === 'racing');
}

// Deterministic screenshot scenes: settle with fixed steps, then freeze.
const shot = parseShot(window.location.search);
let frozen = false;
if (shot && setupShot(race, shot.shot, shot.seed)) {
  menuEl.style.display = 'none';
  restartBtn.style.display = 'none';
  const inp = shotInput(shot.shot);
  for (let i = 0; i < 14; i++) simulate(1 / 60, inp);
  if (shot.shot === 'finish') {
    race.state = 'finished';
    race.banner = 'FINISH!';
    race.bannerUntil = race.time + 1000;
    ui.showResults = true;
  }
  frozen = true;
  renderer.draw(race, ui);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  if (!frozen) {
    simulate(dt, input.read());
    syncUi();
  }
  renderer.draw(race, ui);
  requestAnimationFrame(frame);
}
syncUi();
requestAnimationFrame(frame);
