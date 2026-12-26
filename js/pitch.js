// 튜너의 음 높이 계산 (YIN 방식).
export const STRINGS = [
  { n: 6, name: 'E', hz: 82.41 }, { n: 5, name: 'A', hz: 110 }, { n: 4, name: 'D', hz: 146.83 },
  { n: 3, name: 'G', hz: 196 }, { n: 2, name: 'B', hz: 246.94 }, { n: 1, name: 'E', hz: 329.63 }
];

export function detectPitch(buf, sampleRate) {
  let power = 0;
  for (const v of buf) power += v * v;
  if (Math.sqrt(power / buf.length) < 0.006) return null;
  const min = Math.floor(sampleRate / 500), max = Math.min(Math.ceil(sampleRate / 60), buf.length >> 1);
  const size = buf.length - max, d = new Float32Array(max + 1);
  let sum = 0;
  for (let t = 1; t <= max; t++) {
    let acc = 0;
    for (let i = 0; i < size; i++) { const x = buf[i] - buf[i + t]; acc += x * x; }
    sum += acc;
    d[t] = sum ? (acc * t) / sum : 1;
  }
  for (let t = min; t < max; t++) {
    if (d[t] >= 0.15) continue;
    while (t + 1 < max && d[t + 1] < d[t]) t++;
    const a = d[t - 1], b = d[t], c = d[t + 1], den = a + c - 2 * b;
    return sampleRate / (t + (den ? (a - c) / (2 * den) : 0));
  }
  return null;
}

export const centsOff = (hz, target) => 1200 * Math.log2(hz / target);

export function nearestString(hz) {
  const s = STRINGS.reduce((a, b) => (Math.abs(centsOff(hz, b.hz)) < Math.abs(centsOff(hz, a.hz)) ? b : a));
  return { ...s, cents: centsOff(hz, s.hz) };
}
