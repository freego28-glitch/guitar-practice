// 코드 모양과 그림. frets는 6번 줄부터 1번 줄, null은 치지 않는 줄.
const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT = { Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', Bb: 'A#', Cb: 'B', Fb: 'E', 'E#': 'F', 'B#': 'C' };
export const OPEN_MIDI = [40, 45, 50, 55, 59, 64];
const f = s => [...s].map(c => (c === 'x' ? null : +c));

export const OPEN = {
  C: f('x32010'), G: f('320003'), D: f('xx0232'), A: f('x02220'), E: f('022100'),
  Am: f('x02210'), Em: f('022000'), Dm: f('xx0231'), F: f('133211'),
  G7: f('320001'), C7: f('x32310'), D7: f('xx0212'), A7: f('x02020'), E7: f('020100'), B7: f('x21202'),
  Am7: f('x02010'), Em7: f('020000'), Dm7: f('xx0211'), Cmaj7: f('x32000'), Fmaj7: f('xx3210'),
  Dmaj7: f('xx0222'), Amaj7: f('x02120'), Gmaj7: f('320002'),
  Cadd9: f('x32030'), Dsus4: f('xx0233'), Dsus2: f('xx0230'), Asus4: f('x02230'), Asus2: f('x02200'), Esus4: f('022200')
};
// 베이스가 다른 코드 중 자주 나오는 것. 나머지 분수 코드는 앞 코드의 모양을 보여 준다.
export const SLASH = { 'D/F#': f('200232'), 'G/B': f('x20003'), 'C/G': f('332010'), 'Am/G': f('302210') };
// 6번 줄이 으뜸음인 모양(E)과 5번 줄이 으뜸음인 모양(A)을 옮겨 쓴다.
const E_SHAPE = { '': [0, 2, 2, 1, 0, 0], m: [0, 2, 2, 0, 0, 0], 7: [0, 2, 0, 1, 0, 0], m7: [0, 2, 0, 0, 0, 0], maj7: [0, null, 1, 1, 0, null], sus4: [0, 2, 2, 2, 0, 0] };
const A_SHAPE = { '': [null, 0, 2, 2, 2, 0], m: [null, 0, 2, 2, 1, 0], 7: [null, 0, 2, 0, 2, 0], m7: [null, 0, 2, 0, 1, 0], maj7: [null, 0, 2, 1, 2, 0], sus4: [null, 0, 2, 2, 3, 0] };
export const INTERVALS = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], sus4: [0, 5, 7], sus2: [0, 2, 7], add9: [0, 2, 4, 7] };

export function parseChord(name) {
  const m = /^([A-G])([#b♯♭]?)(maj7|M7|min7|m7|min|m|7|sus4|sus2|add9)?(?:\/([A-G][#b♯♭]?))?$/.exec(name.trim());
  if (!m) return null;
  const acc = m[2].replace('♯', '#').replace('♭', 'b');
  const root = FLAT[m[1] + acc] || m[1] + acc;
  const quality = { M7: 'maj7', min7: 'm7', min: 'm' }[m[3]] || m[3] || '';
  return { root, quality, rootIndex: NOTES.indexOf(root) };
}

export const parseChords = text =>
  (text || '').split(/[\s,|\-–>→]+/).filter(Boolean);

export function chordShape(name) {
  const c = parseChord(name);
  if (!c) return null;
  if (SLASH[name.trim()]) return SLASH[name.trim()];
  const open = OPEN[c.root + c.quality];
  if (open) return open;
  const e = E_SHAPE[c.quality], a = A_SHAPE[c.quality];
  if (!e) return null;
  const eFret = (c.rootIndex - 4 + 12) % 12 || 12, aFret = (c.rootIndex - 9 + 12) % 12 || 12;
  const [shape, fret] = eFret <= aFret ? [e, eFret] : [a, aFret];
  return shape.map(x => (x === null ? null : x + fret));
}

export const shapeMidi = frets => frets.map((x, i) => (x === null ? null : OPEN_MIDI[i] + x));
export const shapeNotes = frets => [...new Set(shapeMidi(frets).filter(m => m !== null).map(m => m % 12))].sort((a, b) => a - b);

export function chordSvg(name) {
  const frets = chordShape(name);
  if (!frets) return '';
  const pressed = frets.filter(x => x > 0);
  const base = Math.max(...pressed, 0) > 4 ? Math.min(...pressed) : 1;
  const X = i => 22 + i * 15, Y = j => 26 + j * 19;
  let s = '';
  for (let i = 0; i < 6; i++) s += `<line x1="${X(i)}" y1="${Y(0)}" x2="${X(i)}" y2="${Y(4)}"/>`;
  for (let j = 0; j <= 4; j++) s += `<line x1="${X(0)}" y1="${Y(j)}" x2="${X(5)}" y2="${Y(j)}"${j === 0 && base === 1 ? ' class="nut"' : ''}/>`;
  // 가장 낮은 프렛이 여러 줄에 걸치고 여는 줄이 없으면 검지로 눕혀 잡는 바레다.
  const low = Math.min(...pressed), at = frets.flatMap((x, i) => (x === low ? [i] : []));
  const barre = at.length >= 2 && !frets.includes(0) && at.at(-1) - at[0] >= 4;
  if (barre) s += `<rect class="dot" x="${X(at[0]) - 6}" y="${Y(low - base) + 3.5}" width="${X(at.at(-1)) - X(at[0]) + 12}" height="12" rx="6"/>`;
  frets.forEach((x, i) => {
    if (x === null) s += `<text x="${X(i)}" y="20">×</text>`;
    else if (x === 0) s += `<circle class="open" cx="${X(i)}" cy="16" r="3.5"/>`;
    else if (!(barre && x === low)) s += `<circle class="dot" cx="${X(i)}" cy="${Y(x - base) + 9.5}" r="6"/>`;
  });
  if (base > 1) s += `<text x="9" y="${Y(0) + 14}">${base}</text>`;
  const words = frets.map((x, i) => `${6 - i}번 줄 ${x === null ? '치지 않음' : x === 0 ? '개방' : x + '프렛'}`).join(', ');
  return `<svg class="chord-svg" viewBox="0 0 108 108" role="img" aria-label="${name.replace(/[^\w#♯♭/]/g, '')} 코드: ${words}">${s}</svg>`;
}
