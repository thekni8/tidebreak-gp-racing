// physics.js — arcade car movement: throttle, steering, grip, drift, boost.

export const MAX_SPEED = 335;      // px/s on asphalt
const OFFTRACK_MAX = 118;          // grass and sand drag the car down hard
const ACCEL = 185;
const BRAKE = 285;
const REVERSE_MAX = 60;

export function makeCarState(x, y, angle) {
  return {
    x, y, angle, vx: 0, vy: 0,
    speed: 0,            // forward speed px/s, signed
    drifting: false,
    driftTime: 0,
    boostMeter: 0,       // 0..100, filled by drifting
    boostTime: 0,        // seconds of boost remaining
    offTrack: false,
    steerVis: 0          // smoothed steering for drawing front wheels
  };
}

// input: { throttle: -1..1, steer: -1..1, drift: bool }
export function stepCar(car, input, dt) {
  const fx = Math.cos(car.angle), fy = Math.sin(car.angle);
  // Split velocity into forward and lateral parts; lateral grip kills slide.
  let fwd = car.vx * fx + car.vy * fy;
  let lat = -car.vx * fy + car.vy * fx;

  const wantDrift = input.drift && Math.abs(input.steer) > 0.15 && fwd > 105;
  if (wantDrift && !car.drifting) { car.drifting = true; car.driftTime = 0; }
  if (car.drifting) {
    if (!input.drift || fwd < 70) {
      // Releasing a held drift converts the meter into a short boost.
      if (car.boostMeter >= 28) car.boostTime = 0.5 + car.boostMeter / 70;
      car.boostMeter = 0;
      car.drifting = false;
    } else {
      car.driftTime += dt;
      car.boostMeter = Math.min(100, car.boostMeter + dt * 46);
    }
  }

  const grip = car.drifting ? 1.6 : 9.5;
  lat *= Math.exp(-grip * dt);

  // Steering tightens with speed, then eases off near top speed.
  const speedFactor = Math.min(1, Math.abs(fwd) / 130) * (1 - Math.min(0.35, Math.abs(fwd) / 1600));
  const turnRate = (car.drifting ? 3.5 : 2.45) * speedFactor;
  car.angle += input.steer * turnRate * dt * (fwd < 0 ? -1 : 1);
  car.steerVis += (input.steer - car.steerVis) * Math.min(1, dt * 12);

  const nfx = Math.cos(car.angle), nfy = Math.sin(car.angle);
  fwd = car.vx * nfx + car.vy * nfy;
  lat = -car.vx * nfy + car.vy * nfx;
  lat *= Math.exp(-grip * dt);

  if (input.throttle > 0) fwd += ACCEL * input.throttle * dt;
  else if (input.throttle < 0) {
    if (fwd > 8) fwd += BRAKE * input.throttle * dt;
    else fwd = Math.max(-REVERSE_MAX, fwd + ACCEL * 0.6 * input.throttle * dt);
  }

  if (car.boostTime > 0) {
    car.boostTime -= dt;
    fwd += 260 * dt;
  }

  const cap = car.offTrack ? OFFTRACK_MAX : (car.boostTime > 0 ? MAX_SPEED + 85 : MAX_SPEED);
  const drag = car.offTrack ? 1.9 : 0.32;
  fwd -= fwd * drag * dt * (Math.abs(fwd) > cap ? 2.4 : 1);
  if (fwd > cap) fwd = Math.max(cap, fwd - 240 * dt);

  car.vx = nfx * fwd - nfy * lat;
  car.vy = nfy * fwd + nfx * lat;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = fwd;
  return car;
}

export function speedKmh(car) {
  return Math.round(Math.abs(car.speed) * 0.72);
}

// Soft car-to-car collision: push overlapping cars apart and scrub speed.
export function collideCars(cars) {
  const R = 15;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i].body, b = cars[j].body;
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      const min = R * 2;
      if (d2 > 0.01 && d2 < min * min) {
        const d = Math.sqrt(d2);
        const push = (min - d) / 2;
        const ux = dx / d, uy = dy / d;
        a.x -= ux * push; a.y -= uy * push;
        b.x += ux * push; b.y += uy * push;
        a.vx *= 0.86; a.vy *= 0.86;
        b.vx *= 0.86; b.vy *= 0.86;
      }
    }
  }
}
