// 소리는 모두 브라우저가 만든다: 현 소리, 메트로놈, 박자 맞춤 재생.
import { shapeMidi, chordShape } from './chords.js';

let ctx, out;
export function audio() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    out = ctx.createDynamicsCompressor();
    out.connect(ctx.destination);
  }
  if (ctx.state !== 'running') ctx.resume();
  return ctx;
}

const cache = new Map();
function stringBuffer(midi) {
  if (cache.has(midi)) return cache.get(midi);
  const rate = ctx.sampleRate, hz = 440 * 2 ** ((midi - 69) / 12);
  const n = Math.floor(rate / hz - 0.5), frac = rate / hz - 0.5 - n;
  const buf = ctx.createBuffer(1, rate * 2.5, rate), d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < n + 1; i++) { last = 0.5 * last + 0.5 * (Math.random() * 2 - 1); d[i] = last; }
  // 줄을 튕긴 소리(Karplus-Strong). frac은 음정을 정확히 맞추는 보간이다.
  for (let i = n + 2; i < d.length; i++) {
    const a = d[i - n] * (1 - frac) + d[i - n - 1] * frac, b = d[i - n - 1] * (1 - frac) + (d[i - n - 2] || 0) * frac;
    d[i] = 0.997 * 0.5 * (a + b);
  }
  cache.set(midi, buf);
  return buf;
}

let ringing = [];
export function pluck(midi, when = 0, gain = 0.5, length = 2.2) {
  const c = audio(), t = Math.max(when, c.currentTime), src = c.createBufferSource(), g = c.createGain();
  src.buffer = stringBuffer(midi);
  g.gain.setValueAtTime(gain, t);
  g.gain.setTargetAtTime(0, t + length * 0.7, length * 0.12);
  src.connect(g).connect(out);
  src.start(t); src.stop(t + length + 0.3);
  const item = { src, g };
  ringing.push(item);
  src.onended = () => { ringing = ringing.filter(x => x !== item); };
}

export function damp(when = 0) {
  const t = Math.max(when, ctx?.currentTime || 0);
  for (const { g } of ringing) g.gain.setTargetAtTime(0, t, 0.02);
  ringing = [];
}

export function click(when, strong) {
  const c = audio(), o = c.createOscillator(), g = c.createGain(), t = Math.max(when, c.currentTime);
  o.frequency.value = strong ? 1500 : 1000;
  g.gain.setValueAtTime(strong ? 0.35 : 0.2, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
  o.connect(g).connect(out);
  o.start(t); o.stop(t + 0.06);
}

export function chime() {
  const t = audio().currentTime;
  [64, 71, 76].forEach((m, i) => pluck(m, t + i * 0.12, 0.35, 1.6));
}

export function playToken(token, chord, when, slotLen) {
  const frets = chordShape(chord);
  if (!frets || token === '-') return;
  const midi = shapeMidi(frets), accent = token.endsWith('!') ? 1.35 : 1, kind = token[0];
  const sounding = midi.flatMap((m, i) => (m === null ? [] : [i]));
  if (kind === 'X') {
    damp(when);
    sounding.forEach((i, k) => pluck(midi[i], when + k * 0.004, 0.2, 0.05));
  } else if (kind === 'D') sounding.forEach((i, k) => pluck(midi[i], when + k * 0.012, 0.2 * accent, 1.6));
  else if (kind === 'U') sounding.slice(-3).reverse().forEach((i, k) => pluck(midi[i], when + k * 0.01, 0.16 * accent, 1.2));
  else if (kind === 'B') pluck(midi[sounding[0]], when, 0.5, Math.max(1.4, slotLen * 8));
  else { const i = 6 - +kind; if (midi[i] !== null) pluck(midi[i], when, 0.38, 1.8); }
}

// 일정한 간격으로 schedule(n, 시각)을 미리 부르고, 소리가 나는 순간 show(n)을 부른다.
export function sequencer({ interval, schedule, show }) {
  let timer = null, n = 0, next = 0, shown = [];
  const run = () => {
    const c = audio();
    if (c.state !== 'running') { next = Math.max(next, c.currentTime + 0.1); return; }
    // 화면이 잠들었다 깨면 밀린 박을 한꺼번에 치지 않고 지금부터 다시 센다.
    if (next < c.currentTime - 0.2) next = c.currentTime + 0.05;
    while (next < c.currentTime + 0.15) {
      schedule(n, next);
      const k = n;
      shown.push(setTimeout(() => show?.(k), Math.max(0, (next - c.currentTime) * 1000)));
      next += interval(n);
      n++;
    }
    if (shown.length > 60) shown = shown.slice(-30);
  };
  return {
    start() { if (timer) return; n = 0; next = audio().currentTime + 0.12; timer = setInterval(run, 25); run(); },
    stop() { clearInterval(timer); timer = null; shown.forEach(clearTimeout); shown = []; damp(); },
    get running() { return !!timer; }
  };
}
