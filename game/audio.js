// audio.js — one job: tiny WebAudio bleeps, no audio files. Everything is
// guarded: if the browser has no AudioContext (or the user never gestures),
// the game stays silent and nothing throws.

let ctx = null;
let sweepNoise = null;

function ensure() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  } catch {
    return null;
  }
  return ctx;
}

// Short click (throw release, button press).
export function click() {
  const ac = ensure();
  if (!ac) return;
  try {
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = 'sine';
    o.frequency.value = 660;
    g.gain.setValueAtTime(0.12, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.08);
    o.connect(g).connect(ac.destination);
    o.start();
    o.stop(ac.currentTime + 0.09);
  } catch { /* silent */ }
}

// Stone-on-stone clack. Louder for harder hits.
export function clack(strength) {
  const ac = ensure();
  if (!ac) return;
  try {
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = 'triangle';
    o.frequency.value = 190 + Math.min(120, strength);
    const vol = Math.min(0.25, 0.05 + strength / 900);
    g.gain.setValueAtTime(vol, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.12);
    o.connect(g).connect(ac.destination);
    o.start();
    o.stop(ac.currentTime + 0.13);
  } catch { /* silent */ }
}

// Start/stop the sweeping brush noise (looped filtered noise).
export function sweep(on) {
  const ac = ensure();
  if (!ac) return;
  try {
    if (on && !sweepNoise) {
      const len = ac.sampleRate * 0.5;
      const buf = ac.createBuffer(1, len, ac.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const src = ac.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filt = ac.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.value = 900;
      const g = ac.createGain();
      g.gain.value = 0.05;
      src.connect(filt).connect(g).connect(ac.destination);
      src.start();
      sweepNoise = src;
    } else if (!on && sweepNoise) {
      sweepNoise.stop();
      sweepNoise = null;
    }
  } catch { /* silent */ }
}

// Two-note chime when an end is scored.
export function chime() {
  const ac = ensure();
  if (!ac) return;
  try {
    [523, 784].forEach((freq, i) => {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = 'sine';
      o.frequency.value = freq;
      const t = ac.currentTime + i * 0.14;
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      o.connect(g).connect(ac.destination);
      o.start(t);
      o.stop(t + 0.32);
    });
  } catch { /* silent */ }
}
