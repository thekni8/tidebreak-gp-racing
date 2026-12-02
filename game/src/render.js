// render.js — draws the coastal circuit, cars, particles and HUD.
// The static scenery is painted once to an offscreen canvas; each frame
// then draws that, the tyre marks, the cars, particles and the interface.

import { CENTERLINE, TRACK_POINTS, HALF_WIDTH, pointAt, tangentAt, nearestIndex } from './track.js';
import { displayLap, formatTime, TOTAL_LAPS } from './race.js';
import { speedKmh } from './physics.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function strokePath(ctx, width, style, dash) {
  ctx.beginPath();
  ctx.moveTo(CENTERLINE[0][0], CENTERLINE[0][1]);
  for (let i = 1; i < TRACK_POINTS; i++) ctx.lineTo(CENTERLINE[i][0], CENTERLINE[i][1]);
  ctx.closePath();
  ctx.lineWidth = width;
  ctx.strokeStyle = style;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (dash) ctx.setLineDash(dash);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawStartLine(ctx) {
  const p = pointAt(0), t = tangentAt(0);
  const nx = -t[1], ny = t[0];
  const cols = 8, rows = 2, cell = (HALF_WIDTH * 2) / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f8f9fa' : '#14181d';
      const off = -HALF_WIDTH + c * cell;
      const along = (r - 0.5) * cell;
      const x = p[0] + nx * off + t[0] * along;
      const y = p[1] + ny * off + t[1] * along;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(t[1], t[0]));
      ctx.fillRect(-cell / 2, -cell / 2, cell, cell);
      ctx.restore();
    }
  }
  // Gantry: two posts and a banner across the track, set just past the
  // checkered line so the line itself stays visible.
  const gp = [p[0] + t[0] * 20, p[1] + t[1] * 20];
  const gx1 = gp[0] + nx * (HALF_WIDTH + 16), gy1 = gp[1] + ny * (HALF_WIDTH + 16);
  const gx2 = gp[0] - nx * (HALF_WIDTH + 16), gy2 = gp[1] - ny * (HALF_WIDTH + 16);
  ctx.fillStyle = '#22333b';
  ctx.beginPath(); ctx.arc(gx1, gy1, 7, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(gx2, gy2, 7, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.translate(gp[0], gp[1]);
  ctx.rotate(Math.atan2(ny, nx));
  ctx.fillStyle = '#0b3954';
  ctx.fillRect(-HALF_WIDTH - 16, -13, (HALF_WIDTH + 16) * 2, 26);
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#f8f9fa' : '#14181d';
    ctx.fillRect(-HALF_WIDTH - 16 + i * ((HALF_WIDTH + 16) * 2 / 16), -13, (HALF_WIDTH + 16) * 2 / 16, 5);
  }
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 15px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TIDEBREAK GP', 0, 3);
  ctx.restore();
}

function buildScenery() {
  const c = document.createElement('canvas');
  c.width = 1280; c.height = 720;
  const ctx = c.getContext('2d');
  const rng = mulberry32(20261202);

  // Water with a soft gradient and wave arcs.
  const grad = ctx.createLinearGradient(0, 0, 1280, 720);
  grad.addColorStop(0, '#0a5e73');
  grad.addColorStop(0.55, '#0b7a8c');
  grad.addColorStop(1, '#084a63');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1280, 720);
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 46; i++) {
    const x = rng() * 1280, y = rng() * 720, r = 10 + rng() * 26;
    ctx.beginPath();
    ctx.arc(x, y, r, rng() * 2, rng() * 2 + 1.6);
    ctx.stroke();
  }

  // Sandy island under the circuit, then green run-off, then the road.
  strokePath(ctx, 210, '#e8cf9a');
  strokePath(ctx, 196, '#dec184');
  strokePath(ctx, 168, '#5da85f');
  strokePath(ctx, 150, '#6db56c');

  // Red/white kerbs in alternating chunks.
  const chunk = 7;
  for (let i = 0; i < TRACK_POINTS; i += chunk) {
    ctx.beginPath();
    ctx.moveTo(CENTERLINE[i][0], CENTERLINE[i][1]);
    for (let k = 1; k <= chunk; k++) {
      const p = CENTERLINE[(i + k) % TRACK_POINTS];
      ctx.lineTo(p[0], p[1]);
    }
    ctx.lineWidth = HALF_WIDTH * 2 + 12;
    ctx.strokeStyle = (i / chunk) % 2 === 0 ? '#d64541' : '#f4f6f7';
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.stroke();
  }
  strokePath(ctx, HALF_WIDTH * 2 + 4, '#eef2f3');       // white edge lines
  strokePath(ctx, HALF_WIDTH * 2, '#343b44');            // asphalt
  strokePath(ctx, HALF_WIDTH * 2 - 10, '#3c454f');
  strokePath(ctx, 3, 'rgba(255,255,255,0.30)', [16, 24]); // centre dashes

  drawStartLine(ctx);

  // Rocks on the cliff outside the hairpin.
  ctx.fillStyle = '#7d8590';
  for (let i = 0; i < 9; i++) {
    const x = 1120 + rng() * 110, y = 170 + rng() * 90, r = 8 + rng() * 15;
    ctx.beginPath();
    ctx.moveTo(x - r, y + r * 0.6);
    ctx.lineTo(x - r * 0.3, y - r);
    ctx.lineTo(x + r * 0.7, y - r * 0.4);
    ctx.lineTo(x + r, y + r * 0.6);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.font = 'bold 13px Arial';
  ctx.fillText('HAIRPIN', 1010, 240);

  // A small island in the infield lagoon.
  ctx.fillStyle = '#e8cf9a';
  ctx.beginPath(); ctx.ellipse(620, 472, 130, 42, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#6db56c';
  ctx.beginPath(); ctx.ellipse(620, 472, 112, 32, 0, 0, Math.PI * 2); ctx.fill();

  // Trees on the grass run-off band beside the road, never on it or in water.
  for (let i = 0; i < 140; i++) {
    const x = 120 + rng() * 1040, y = 120 + rng() * 560;
    const d = nearestIndex(x, y, null).dist;
    if (d < 60 || d > 102) continue;
    const r = 6 + rng() * 9;
    ctx.fillStyle = '#2d6a4f';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#40916c';
    ctx.beginPath(); ctx.arc(x - r * 0.25, y - r * 0.25, r * 0.6, 0, Math.PI * 2); ctx.fill();
  }
  for (const [x, y, r] of [[575, 468, 11], [630, 478, 9], [672, 464, 12]]) {
    ctx.fillStyle = '#2d6a4f';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#40916c';
    ctx.beginPath(); ctx.arc(x - r * 0.25, y - r * 0.25, r * 0.6, 0, Math.PI * 2); ctx.fill();
  }
  return c;
}

export function makeRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const scenery = buildScenery();
  const marks = [];       // fading tyre marks {x,y,angle,life}
  const particles = [];   // smoke, dust, boost flames {x,y,vx,vy,life,max,r,color}

  function addMark(x, y, angle) {
    marks.push({ x, y, angle, life: 5 });
    if (marks.length > 900) marks.shift();
  }
  function puff(x, y, vx, vy, r, color, life) {
    particles.push({ x, y, vx, vy, r, color, life, max: life });
    if (particles.length > 500) particles.shift();
  }

  function drawCar(car) {
    const b = car.body, s = car.style;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath(); ctx.ellipse(1.5, 2.5, 15, 8.5, 0, 0, Math.PI * 2); ctx.fill();
    // wheels
    ctx.fillStyle = '#14181d';
    const wy = 7.5;
    ctx.save(); ctx.translate(8, -wy); ctx.rotate(b.steerVis * 0.4); ctx.fillRect(-3.4, -2, 6.8, 4); ctx.restore();
    ctx.save(); ctx.translate(8, wy); ctx.rotate(b.steerVis * 0.4); ctx.fillRect(-3.4, -2, 6.8, 4); ctx.restore();
    ctx.fillRect(-11.4, -wy - 2, 6.8, 4);
    ctx.fillRect(-11.4, wy - 2, 6.8, 4);
    // body
    ctx.fillStyle = s.color;
    ctx.strokeStyle = car.isPlayer ? '#ffffff' : 'rgba(10,20,25,0.65)';
    ctx.lineWidth = car.isPlayer ? 2.2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(15, 0);
    ctx.lineTo(9, -6.4); ctx.lineTo(-6, -7); ctx.lineTo(-13.5, -4.5);
    ctx.lineTo(-13.5, 4.5); ctx.lineTo(-6, 7); ctx.lineTo(9, 6.4);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    // nose stripe and cockpit
    ctx.fillStyle = s.accent;
    ctx.fillRect(4, -2.2, 10.5, 4.4);
    ctx.fillStyle = '#16232c';
    ctx.beginPath(); ctx.ellipse(-1, 0, 5.6, 3.8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.ellipse(0.5, -1, 2.6, 1.6, 0, 0, Math.PI * 2); ctx.fill();
    // spoiler variants
    ctx.fillStyle = s.accent;
    if (s.spoiler === 1) ctx.fillRect(-14.5, -7.5, 3, 15);
    else if (s.spoiler === 2) { ctx.fillRect(-14.5, -8, 2.6, 5); ctx.fillRect(-14.5, 3, 2.6, 5); }
    ctx.restore();

    if (car.isPlayer) {
      ctx.fillStyle = '#ffd23f';
      ctx.strokeStyle = '#06222a';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y - 20);
      ctx.lineTo(b.x - 6, b.y - 29);
      ctx.lineTo(b.x + 6, b.y - 29);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    }
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = 'rgba(4,26,34,0.78)';
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill(); ctx.stroke();
  }

  function drawHud(race, ui) {
    const p = race.player;
    // Top bar — interface stays off the road.
    ctx.fillStyle = 'rgba(4,26,34,0.85)';
    ctx.fillRect(0, 0, 1280, 56);
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 21px Arial';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('TIDEBREAK GP', 16, 29);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px Arial';
    ctx.fillText('LAP ' + displayLap(p) + '/' + TOTAL_LAPS, 250, 29);
    ctx.fillText('POS ' + p.position + '/8', 395, 29);
    ctx.font = 'bold 20px Arial';
    ctx.fillText('TIME ' + formatTime(race.time), 545, 29);
    ctx.fillText('BEST ' + formatTime(p.bestLap), 750, 29);
    ctx.font = '15px Arial';
    ctx.fillStyle = '#bfe9f5';
    ctx.fillText('WASD drive · Shift drift · R restart · H help · M mute' + (ui.muted ? ' (muted)' : ''), 905, 29);

    // Checkpoint dots under the top bar.
    for (let i = 0; i < 8; i++) {
      const done = i < p.cpThisLap || (p.lapsDone > 0 && i === 0);
      ctx.fillStyle = done ? '#ffd23f' : 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.arc(258 + i * 16, 68, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#dff6fb';
    ctx.font = '12px Arial';
    ctx.fillText('CHECKPOINTS', 258, 82);

    // Big speed readout, bottom right.
    panel(1052, 596, 212, 108);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 54px Arial';
    ctx.textAlign = 'right';
    ctx.fillText(String(speedKmh(p.body)), 1196, 640);
    ctx.font = 'bold 19px Arial';
    ctx.fillStyle = '#ffd23f';
    ctx.fillText('km/h', 1252, 648);
    // Boost meter under the speed.
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(1066, 678, 184, 12);
    const boostFrac = p.body.boostTime > 0 ? 1 : p.body.boostMeter / 100;
    ctx.fillStyle = p.body.boostTime > 0 ? '#ff8500' : '#ffd23f';
    ctx.fillRect(1066, 678, 184 * boostFrac, 12);
    ctx.font = 'bold 11px Arial';
    ctx.fillStyle = '#dff6fb';
    ctx.textAlign = 'left';
    ctx.fillText(p.body.boostTime > 0 ? 'BOOST!' : 'DRIFT BOOST', 1066, 672);

    // Position tower, top right below the bar.
    panel(1146, 66, 118, 150);
    ctx.font = 'bold 13px Arial';
    const sorted = [...race.racers].sort((a, b) => a.position - b.position);
    sorted.forEach((car, i) => {
      ctx.fillStyle = car.style.color;
      ctx.fillRect(1156, 78 + i * 17, 10, 10);
      ctx.fillStyle = car.isPlayer ? '#ffd23f' : '#ffffff';
      ctx.fillText((i + 1) + ' ' + car.style.name, 1172, 84 + i * 17);
    });

    // Centre banners.
    ctx.textAlign = 'center';
    if (race.state === 'countdown') {
      const n = Math.ceil(race.countdown - 0.4);
      ctx.fillStyle = 'rgba(4,26,34,0.55)';
      ctx.fillRect(490, 250, 300, 150);
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = n <= 3 - i ? '#ff3b30' : 'rgba(255,255,255,0.3)';
        ctx.beginPath(); ctx.arc(580 + i * 60, 295, 17, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 62px Arial';
      ctx.fillText(n > 0 ? String(Math.min(3, n)) : 'GO', 640, 365);
    }
    if (p.body.offTrack && race.state === 'racing') {
      ctx.font = 'bold 17px Arial';
      ctx.fillStyle = '#ffb703';
      ctx.fillText('OFF TRACK!', 640, 112);
    }

    if (ui.showHelp) {
      panel(390, 190, 500, 300);
      ctx.fillStyle = '#ffd23f';
      ctx.font = 'bold 26px Arial';
      ctx.fillText('HOW TO RACE', 640, 230);
      ctx.fillStyle = '#ffffff';
      ctx.font = '17px Arial';
      const lines = [
        'W / ↑ accelerate      S / ↓ brake & reverse',
        'A D / ← → steer',
        'Shift or Space: drift — hold it to fill the',
        'boost meter, release for a boost burst',
        'Pass every checkpoint in order or the lap',
        'does not count. Grass and sand are slow.',
        'Brake early for the hairpin, drift the esses.',
        'R restart · H help · M mute'
      ];
      lines.forEach((line, i) => ctx.fillText(line, 640, 268 + i * 27));
    }

    if (race.state === 'finished' || ui.showResults) {
      panel(420, 170, 440, 330);
      ctx.fillStyle = '#ffd23f';
      ctx.font = 'bold 32px Arial';
      ctx.fillText('RESULTS', 640, 212);
      ctx.font = 'bold 19px Arial';
      const order = [...race.racers].sort((a, b) => a.position - b.position);
      order.forEach((car, i) => {
        const y = 252 + i * 30;
        ctx.fillStyle = car.style.color;
        ctx.fillRect(465, y - 9, 14, 14);
        ctx.fillStyle = car.isPlayer ? '#ffd23f' : '#ffffff';
        ctx.textAlign = 'left';
        ctx.fillText((i + 1) + '. ' + car.style.name, 490, y);
        ctx.textAlign = 'right';
        ctx.fillText(car.finished ? formatTime(car.finishTime) : 'LAP ' + displayLap(car), 825, y);
        ctx.textAlign = 'center';
      });
      ctx.font = '16px Arial';
      ctx.fillStyle = '#dff6fb';
      ctx.fillText('Your best lap: ' + formatTime(p.bestLap) + '   ·   press R or RESTART', 640, 482);
    }

    // Banners draw last so they stay readable over any panel.
    if (race.state !== 'countdown' && race.banner && race.time < race.bannerUntil) {
      const by = (race.state === 'finished' || ui.showResults) ? 128 : 320;
      ctx.font = 'bold 58px Arial';
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#06222a';
      ctx.strokeText(race.banner, 640, by);
      ctx.fillStyle = '#ffd23f';
      ctx.fillText(race.banner, 640, by);
    }
  }

  return {
    addMark, puff,
    updateEffects(dt) {
      for (let i = marks.length - 1; i >= 0; i--) {
        marks[i].life -= dt;
        if (marks[i].life <= 0) marks.splice(i, 1);
      }
      for (let i = particles.length - 1; i >= 0; i--) {
        const q = particles[i];
        q.life -= dt;
        q.x += q.vx * dt; q.y += q.vy * dt;
        q.vx *= 0.96; q.vy *= 0.96;
        if (q.life <= 0) particles.splice(i, 1);
      }
    },
    draw(race, ui) {
      ctx.drawImage(scenery, 0, 0);
      // Tyre marks.
      for (const m of marks) {
        ctx.save();
        ctx.translate(m.x, m.y);
        ctx.rotate(m.angle);
        ctx.fillStyle = 'rgba(18,20,24,' + Math.min(0.5, m.life * 0.14) + ')';
        ctx.fillRect(-4, -8, 8, 3);
        ctx.fillRect(-4, 5, 8, 3);
        ctx.restore();
      }
      // Cars, slowest first so leaders draw on top.
      const ordered = [...race.racers].sort((a, b) => b.position - a.position);
      for (const car of ordered) drawCar(car);
      // Particles above cars.
      for (const q of particles) {
        ctx.fillStyle = q.color;
        ctx.globalAlpha = Math.max(0, q.life / q.max) * 0.5;
        ctx.beginPath();
        ctx.arc(q.x, q.y, q.r * (1.6 - q.life / q.max), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      // Speed lines around the player at high speed.
      const p = race.player.body;
      if (Math.abs(p.speed) > 265) {
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 6; i++) {
          const a = p.angle + Math.PI + (i - 2.5) * 0.16;
          const r0 = 26 + (i % 3) * 9;
          ctx.beginPath();
          ctx.moveTo(p.x + Math.cos(a) * r0, p.y + Math.sin(a) * r0);
          ctx.lineTo(p.x + Math.cos(a) * (r0 + 26), p.y + Math.sin(a) * (r0 + 26));
          ctx.stroke();
        }
      }
      // Subtle vignette.
      const vg = ctx.createRadialGradient(640, 360, 420, 640, 360, 780);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.20)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, 1280, 720);

      drawHud(race, ui);
    }
  };
}
