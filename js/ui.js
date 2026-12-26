import { chordSvg, chordShape, parseChords } from './chords.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const clock = sec => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

export function toast(text) {
  const el = document.getElementById('toast');
  el.textContent = text;
  el.classList.add('on');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove('on'), 4200);
}

export function chordCards(text) {
  const names = [...new Set(Array.isArray(text) ? text : parseChords(text))];
  if (!names.length) return '';
  return `<div class="chords">${names.map(n => `<figure data-chord="${esc(n)}">${chordSvg(n) || '<div class="chord-none">그림 없음</div>'}<figcaption>${esc(n)}</figcaption></figure>`).join('')}</div>`;
}

// 첫 화면의 지판. 지금 연습할 코드를 지판 위에 그대로 얹어 보여 준다.
export function fretboard(name) {
  const frets = chordShape(name) || [], W = 2400, H = 210, FX = i => 70 + i * 160, SY = i => 188 - i * 33;
  let s = `<rect x="70" y="8" width="${W}" height="195" fill="var(--wood)"/>`;
  for (let i = 1; i < 15; i++) s += `<rect x="${FX(i) - 2}" y="8" width="4" height="195" fill="var(--fret)"/>`;
  s += '<rect x="62" y="8" width="10" height="195" fill="var(--bone)"/>';
  for (const i of [3, 5, 7, 9]) s += `<circle cx="${FX(i) - 80}" cy="105" r="9" fill="var(--bone)" opacity=".55"/>`;
  for (let i = 0; i < 6; i++) s += `<rect x="0" y="${SY(i) - (3.2 - i * 0.4) / 2}" width="${W + 70}" height="${3.2 - i * 0.4}" fill="var(--string)"/>`;
  frets.forEach((x, i) => {
    if (x > 0) s += `<circle cx="${FX(x) - 80}" cy="${SY(i)}" r="15" fill="var(--red)" stroke="#fff" stroke-width="3"/>`;
    else s += `<text x="34" y="${SY(i) + 7}" text-anchor="middle">${x === 0 ? '○' : '×'}</text>`;
  });
  return `<svg class="board" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMinYMid slice" role="img" aria-label="지판 위의 ${esc(name)} 코드">${s}</svg>`;
}

let lock = null, wanted = false;
export async function keepAwake(on) {
  wanted = on;
  try {
    if (on && !lock) { lock = await navigator.wakeLock?.request('screen'); lock?.addEventListener('release', () => { lock = null; }); if (!wanted) lock?.release(); }
    else if (!on) lock?.release();
  } catch { /* 지원하지 않는 브라우저 */ }
}
