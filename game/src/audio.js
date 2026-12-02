// audio.js — every sound is synthesized with WebAudio; no audio files.
// The context is created only after a user gesture, so page load stays silent.

export function makeAudio() {
  let ctx = null;
  let engineOsc = null, engineGain = null;
  let noiseGain = null;
  let muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();

    const len = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1400;
    noiseGain = ctx.createGain();
    noiseGain.gain.value = 0;
    noise.connect(bp).connect(noiseGain).connect(ctx.destination);
    noise.start();
    return true;
  }

  function beep(freq, dur, type, vol, when) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + (when || 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type || 'square';
    osc.frequency.value = freq;
    g.gain.setValueAtTime(vol || 0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  return {
    unlock() { ensure(); },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      if (noiseGain) noiseGain.gain.value = 0;
      return muted;
    },
    isMuted() { return muted; },
    update(speedKmh, drifting, racing) {
      if (!ctx) return;
      const t = ctx.currentTime;
      const target = (!muted && racing) ? 0.05 + Math.min(0.05, speedKmh / 4000) : 0;
      engineGain.gain.setTargetAtTime(target, t, 0.08);
      engineOsc.frequency.setTargetAtTime(55 + speedKmh * 0.85, t, 0.08);
      noiseGain.gain.setTargetAtTime(!muted && drifting ? 0.07 : 0, t, 0.06);
    },
    event(name) {
      if (!ctx || muted) return;
      if (name === 'count') beep(440, 0.14, 'square', 0.1);
      else if (name === 'go') beep(880, 0.3, 'square', 0.14);
      else if (name === 'checkpoint') beep(660, 0.08, 'sine', 0.08);
      else if (name === 'lap') { beep(660, 0.1, 'sine', 0.1); beep(990, 0.14, 'sine', 0.1, 0.1); }
      else if (name === 'missed') beep(180, 0.2, 'sawtooth', 0.1);
      else if (name === 'finish') {
        beep(523, 0.16, 'square', 0.12, 0);
        beep(659, 0.16, 'square', 0.12, 0.16);
        beep(784, 0.16, 'square', 0.12, 0.32);
        beep(1046, 0.34, 'square', 0.13, 0.48);
      }
    }
  };
}
