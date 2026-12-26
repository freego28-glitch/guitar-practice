// 기초 연습 하나: 코드 그림, 박자에 맞춰 움직이는 패턴, 메트로놈과 예시 소리.
import { STAGES } from '../basics.js';
import { sequencer, click, playToken, damp } from '../audio.js';
import { chordCards, esc } from '../ui.js';

const LABEL = { D: '↓', U: '↑', X: '×', B: '베', '-': '·' };
const say = { D: '내려치기', U: '올려치기', X: '뮤트', B: '베이스', '-': '쉼' };

export function exercisePlayer(root, def, startBpm) {
  let bpm = startBpm, sound = true, tick = true;
  root.innerHTML = `
    <p class="note">${esc(def.note)}</p>
    ${chordCards(def.chords)}
    <div class="pattern" aria-label="${def.pattern.map(p => say[p[0]] || p + '번 줄').join(', ')}">
      ${def.pattern.map((p, i) => `<span class="${p.endsWith('!') ? 'loud' : ''}${p === '-' ? ' rest' : ''}">${LABEL[p[0]] || p}</span>${i % 4 === 3 ? '' : ''}`).join('')}
    </div>
    <div class="controls">
      <div class="tempo"><button data-d="-5" aria-label="느리게">−</button><output><b>${bpm}</b><small>속도</small></output><button data-d="5" aria-label="빠르게">+</button></div>
      <button class="toggle" data-t="sound" aria-pressed="true">예시 소리</button>
      <button class="toggle" data-t="tick" aria-pressed="true">메트로놈</button>
    </div>
    <details class="tip"><summary>${esc(STAGES.find(s => s.id === def.stage).name)} 요령</summary><p>${esc(STAGES.find(s => s.id === def.stage).tip)}</p></details>`;
  const cells = [...root.querySelectorAll('.pattern span')], cards = [...root.querySelectorAll('[data-chord]')];
  const out = root.querySelector('output b'), slot = () => 60 / bpm / 4, chordAt = bar => def.chords[bar % def.chords.length];
  // 앞의 16칸은 '하나 둘 셋 넷' 예비박이다.
  const seq = sequencer({
    interval: slot,
    schedule(n, when) {
      const i = n % 16, count = n < 16;
      if ((tick || count) && i % 4 === 0) click(when, i === 0);
      if (count || !sound) return;
      const bar = Math.floor(n / 16) - 1;
      if (i === 0 && chordAt(bar) !== chordAt(bar - 1)) damp(when);
      playToken(def.pattern[i], chordAt(bar), when, slot());
    },
    show(n) {
      const i = n % 16, bar = Math.max(0, Math.floor(n / 16) - 1);
      cells.forEach((c, k) => c.classList.toggle('on', n >= 16 && k === i));
      cards.forEach(c => c.classList.toggle('on', c.dataset.chord === chordAt(bar)));
    }
  });
  root.querySelectorAll('[data-d]').forEach(b => { b.onclick = () => { bpm = Math.min(200, Math.max(40, bpm + +b.dataset.d)); out.textContent = bpm; }; });
  root.querySelectorAll('[data-t]').forEach(b => {
    b.onclick = () => {
      const on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', on);
      if (b.dataset.t === 'sound') { sound = on; if (!on) damp(); } else tick = on;
    };
  });
  return { start: () => seq.start(), stop: () => seq.stop(), destroy: () => seq.stop(), bpm: () => bpm };
}
