// Every sound is synthesized here, so there are no audio files to load.
//
// The whole sit is written into ONE WAV file (background, bells and recorded
// words already mixed in) and played by a plain <audio> element. Phones pause
// JavaScript timers and Web Audio when the screen locks, but they keep playing
// a media file, so the bells arrive on time with the phone locked.

export const RATE = 24000;
const BLOCK = 10 * RATE;     // the file is assembled in 10 s blocks
const LOOP_BLOCKS = 6;       // backgrounds are seamless 60 s loops
const LOOP = LOOP_BLOCKS * BLOCK;
export const LEAD = 1.5;     // quiet seconds before the opening bell
const VOICE_DELAY = 5;       // the bell settles before the words begin
const TAU = Math.PI * 2;

function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- bells ---------- */

// [frequency ratio, level, seconds to fall to 1/1000]. Close pairs beat slowly.
const BELLS = {
  bowl: { f: 216, attack: 0.09, partials: [[1, 1, 13], [1.004, 0.6, 12], [2.71, 0.5, 8], [2.717, 0.3, 7], [5.15, 0.14, 4], [8.2, 0.03, 2]] },
  chime: { f: 528, attack: 0.02, partials: [[1, 1, 8], [1.003, 0.5, 8], [2.76, 0.28, 4], [5.4, 0.08, 2]] },
  low: { f: 132, attack: 0.25, partials: [[1, 0.8, 13], [1.006, 0.6, 13], [2, 0.7, 10], [2.99, 0.35, 8], [4.1, 0.12, 5]] },
};
const bellCache = {};

export function bell(kind) {
  if (bellCache[kind]) return bellCache[kind];
  const { f, attack, partials } = BELLS[kind];
  const n = 13 * RATE;
  const out = new Float32Array(n);
  for (const [ratio, level, fall] of partials) {
    const w = (TAU * f * ratio) / RATE;
    const k = Math.pow(0.001, 1 / (fall * RATE));
    let a = level;
    for (let i = 0; i < n; i++, a *= k) out[i] += a * Math.sin(w * i);
  }
  const rise = attack * RATE;
  const release = 2 * RATE;
  for (let i = 0; i < n; i++) {
    if (i < rise) out[i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / rise);
    if (i > n - release) out[i] *= (n - i) / release;
  }
  return (bellCache[kind] = scaleToPeak(out, 0.6));
}

/* ---------- backgrounds ---------- */

// Fill a loop from a sample generator, folding the overrun back onto the start.
// Anything the generator modulates must repeat every 60 s.
function seamless(next) {
  const over = 2 * RATE;
  const out = new Float32Array(LOOP);
  for (let i = 0; i < LOOP + over; i++) {
    const v = next(i);
    if (i < over) out[i] = v * Math.sin((i / over) * Math.PI / 2);
    else if (i < LOOP) out[i] = v;
    else out[i - LOOP] += v * Math.cos(((i - LOOP) / over) * Math.PI / 2);
  }
  return out;
}

const lowpass = (hz) => 1 - Math.exp((-TAU * hz) / RATE);

function ocean() {
  const rnd = random(11);
  // Waves of different lengths that all divide 60 s.
  const waves = [{ every: 12, at: 0, level: 1 }, { every: 15, at: 6, level: 0.75 }, { every: 20, at: 13, level: 0.6 }];
  const deep = lowpass(170);
  let rumble = 0, rumble2 = 0, a = 0, b = 0;
  return seamless((i) => {
    const t = i / RATE;
    let swell = 0;
    for (const w of waves) {
      const p = (((t - w.at) / w.every) % 1 + 1) % 1;
      // rises slowly, breaks, then draws back
      const e = p < 0.4 ? Math.pow(p / 0.4, 2.2) : Math.pow(1 - (p - 0.4) / 0.6, 1.8);
      swell += e * w.level;
    }
    const white = rnd() * 2 - 1;
    rumble += deep * (white - rumble);
    rumble2 += deep * (rumble - rumble2);
    const open = lowpass(350 + 1700 * Math.min(1, swell));
    a += open * (white - a);
    b += open * (a - b);
    return rumble2 * 2.4 + b * (0.1 + 0.75 * swell);
  });
}

function forest() {
  const rnd = random(23);
  const lo = lowpass(280), hi = lowpass(1500);
  let a = 0, b = 0, c = 0;
  const out = seamless((i) => {
    const t = i / RATE;
    const gust = 0.55 + 0.25 * Math.sin((TAU * t) / 20) + 0.2 * Math.sin((TAU * t) / 12 + 1);
    const white = rnd() * 2 - 1;
    a += hi * (white - a);
    b += hi * (a - b);
    c += lo * (b - c);
    return (b - c) * 0.42 * gust;
  });

  // Birds: short sung phrases, some near, most far away.
  const birds = new Float32Array(LOOP);
  const songs = [
    { notes: 3, base: 2700, sweep: -500, len: 0.16, gap: 0.24, trill: 0 },
    { notes: 5, base: 3500, sweep: 600, len: 0.07, gap: 0.13, trill: 0 },
    { notes: 2, base: 2100, sweep: 260, len: 0.32, gap: 0.46, trill: 0 },
    { notes: 1, base: 3100, sweep: -300, len: 0.8, gap: 1, trill: 22 },
  ];
  for (let t = 1.5; t < 58; t += 1.8 + rnd() * 4.2) {
    const s = songs[Math.floor(rnd() * songs.length)];
    const level = 0.05 + 0.16 * rnd() * rnd();
    const tune = 0.92 + rnd() * 0.16;
    for (let k = 0; k < s.notes; k++) {
      const from = Math.floor((t + k * s.gap) * RATE);
      const n = Math.floor(s.len * RATE);
      let phase = 0;
      for (let i = 0; i < n; i++) {
        const p = i / n;
        const wobble = s.trill ? 170 * Math.sin((TAU * s.trill * i) / RATE) : 0;
        phase += (TAU * (s.base * tune * (1 - k * 0.04) + s.sweep * p + wobble)) / RATE;
        birds[(from + i) % LOOP] += Math.sin(phase) * Math.pow(Math.sin(Math.PI * p), 1.5) * level;
      }
    }
  }
  // Echoes off the trees push the birds back into the distance.
  const echoes = [[0, 0.5], [0.031, 0.3], [0.067, 0.26], [0.113, 0.2], [0.181, 0.15], [0.271, 0.1], [0.397, 0.06]];
  for (const [delay, level] of echoes) {
    const d = Math.floor(delay * RATE);
    for (let i = 0; i < LOOP; i++) out[(i + d) % LOOP] += birds[i] * level;
  }
  return out;
}

function water() {
  const rnd = random(37);
  const lo = lowpass(500), hi = lowpass(2600);
  let a = 0, b = 0;
  const out = seamless((i) => {
    const t = i / RATE;
    const flow = 0.8 + 0.12 * Math.sin((TAU * t) / 7.5) + 0.08 * Math.sin((TAU * t) / 4 + 2);
    a += hi * (rnd() * 2 - 1 - a);
    b += lo * (a - b);
    return (a - b) * 0.07 * flow;
  });
  // Trickling is thousands of tiny bubbles, each a sine that rises as it bursts.
  for (let k = 0; k < 60 * 26; k++) {
    const from = Math.floor(rnd() * LOOP);
    const f = 380 + 1500 * Math.pow(rnd(), 1.6);
    const decay = 0.012 + 0.05 * rnd() * (700 / f + 0.3);
    const level = 0.02 + 0.2 * Math.pow(rnd(), 4);
    const rise = 0.6 + rnd() * 3;
    const n = Math.floor(decay * 6 * RATE);
    let phase = 0;
    for (let i = 0; i < n; i++) {
      const s = i / RATE;
      phase += (TAU * f * (1 + rise * s)) / RATE;
      out[(from + i) % LOOP] += Math.sin(phase) * Math.exp(-s / decay) * Math.min(1, i / 40) * level;
    }
  }
  return out;
}

const MAKERS = { ocean, forest, water };
const loopCache = {};

export function background(kind) {
  if (!MAKERS[kind]) return null;
  return loopCache[kind] || (loopCache[kind] = scaleToLoudness(MAKERS[kind](), 0.11));
}

/* ---------- levels ---------- */

function scaleToPeak(x, peak) {
  let max = 0;
  for (let i = 0; i < x.length; i++) max = Math.max(max, Math.abs(x[i]));
  if (max) for (let i = 0; i < x.length; i++) x[i] *= peak / max;
  return x;
}

function scaleToLoudness(x, rms) {
  let sum = 0;
  for (let i = 0; i < x.length; i++) sum += x[i] * x[i];
  const g = rms / (Math.sqrt(sum / x.length) || 1);
  for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * g); // tanh rounds off stray peaks
  return x;
}

// Recorded words: cut the silence at both ends, even out the level, soften the edges.
export function tidyVoice(raw) {
  const win = Math.floor(RATE * 0.02);
  const levels = [];
  for (let i = 0; i + win <= raw.length; i += win) {
    let s = 0;
    for (let j = i; j < i + win; j++) s += raw[j] * raw[j];
    levels.push(Math.sqrt(s / win));
  }
  const loudest = levels.reduce((m, v) => Math.max(m, v), 0);
  if (loudest < 0.002) return null; // nothing but silence
  const heard = (v) => v > loudest * 0.08;
  const first = Math.max(0, levels.findIndex(heard) - 8);
  const last = Math.min(levels.length, levels.length - [...levels].reverse().findIndex(heard) + 15);
  const out = raw.slice(first * win, last * win);
  const edge = Math.min(Math.floor(RATE * 0.06), out.length >> 1);
  for (let i = 0; i < edge; i++) {
    out[i] *= i / edge;
    out[out.length - 1 - i] *= i / edge;
  }
  return scaleToPeak(out, 0.5);
}

/* ---------- writing the file ---------- */

function wavHeader(samples) {
  const v = new DataView(new ArrayBuffer(44));
  const text = (at, s) => { for (let i = 0; i < 4; i++) v.setUint8(at + i, s.charCodeAt(i)); };
  text(0, 'RIFF'); v.setUint32(4, 36 + samples * 2, true); text(8, 'WAVE');
  text(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  text(36, 'data'); v.setUint32(40, samples * 2, true);
  return v.buffer;
}

function toInt16(x) {
  const out = new Int16Array(x.length);
  // One bit of noise keeps Bluetooth headphones from dozing off in the silence.
  for (let i = 0; i < x.length; i++) out[i] = Math.max(-32767, Math.min(32767, Math.round(x[i] * 32767 + Math.random() * 2 - 1)));
  return out;
}

export const clip = (x, gain = 1) => new Blob([wavHeader(x.length), toInt16(gain === 1 ? x : x.map((v) => v * gain))], { type: 'audio/wav' });

// A few seconds of a background, faded at both ends, for the setup screen.
export function backgroundSample(kind, gain, seconds = 9) {
  const x = background(kind).slice(3 * RATE, (3 + seconds) * RATE);
  const fade = 1.5 * RATE;
  for (let i = 0; i < x.length; i++) x[i] *= gain * Math.min(1, i / fade, (x.length - i) / fade);
  return clip(x);
}

// cues: [{ at: seconds, voice: Float32Array | null }], first at 0, last at the end.
export function buildSession({ cues, bellKind, bellGain, backgroundKind, backgroundGain }) {
  const ring = bell(bellKind);
  const end = cues[cues.length - 1].at;
  const events = [];
  let stop = (LEAD + end + 14) * RATE;
  cues.forEach((cue, i) => {
    const at = Math.round((LEAD + cue.at) * RATE);
    const last = i === cues.length - 1;
    // One bell for a mark, three slow ones for the end.
    for (let k = 0; k < (last ? 3 : 1); k++) events.push({ from: at + k * 5 * RATE, data: ring, gain: bellGain });
    if (cue.voice) {
      const from = at + (last ? 15 : VOICE_DELAY) * RATE;
      events.push({ from, data: cue.voice, gain: 1, duck: true });
      if (last) stop = Math.max(stop, from + cue.voice.length + 4 * RATE);
    }
    if (last) stop = Math.max(stop, at + 23 * RATE);
  });

  const total = Math.ceil(stop / BLOCK) * BLOCK;
  const loop = background(backgroundKind);
  // Untouched stretches reuse the same few blocks, so a long sit costs little to build.
  const plain = Array.from({ length: loop ? LOOP_BLOCKS : 1 }, (_, i) =>
    toInt16(loop ? loop.subarray(i * BLOCK, (i + 1) * BLOCK).map((v) => v * backgroundGain) : new Float32Array(BLOCK)));

  const fadeIn = 8 * RATE;
  const fadeOutFrom = Math.round((LEAD + end + 4) * RATE);
  const fadeOut = 14 * RATE;
  const DUCK = 1.2 * RATE;
  const parts = [wavHeader(total)];

  for (let start = 0; start < total; start += BLOCK) {
    const stopAt = start + BLOCK;
    const here = events.filter((e) => e.from - DUCK < stopAt && e.from + e.data.length + DUCK > start);
    if (!here.length && start >= fadeIn && stopAt <= fadeOutFrom) {
      parts.push(plain[(start / BLOCK) % plain.length]);
      continue;
    }
    const mix = new Float32Array(BLOCK);
    if (loop) {
      const offset = start % LOOP;
      const ducks = here.filter((e) => e.duck);
      for (let i = 0; i < BLOCK; i++) {
        const n = start + i;
        let g = backgroundGain * Math.min(1, n / fadeIn) * Math.max(0, Math.min(1, 1 - (n - fadeOutFrom) / fadeOut));
        for (const e of ducks) { // step the background back while words play
          const near = Math.min(1, (n - e.from + DUCK) / DUCK, (e.from + e.data.length + DUCK - n) / DUCK);
          if (near > 0) g *= 1 - 0.6 * near;
        }
        mix[i] = loop[offset + i] * g;
      }
    }
    for (const e of here) {
      const lo = Math.max(start, e.from), hi = Math.min(stopAt, e.from + e.data.length);
      for (let n = lo; n < hi; n++) mix[n - start] += e.data[n - e.from] * e.gain;
    }
    parts.push(toInt16(mix));
  }
  return new Blob(parts, { type: 'audio/wav' });
}
