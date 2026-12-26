// 곡 구간 하나: 영상 구간 반복과 느린 재생. 영상이 없는 곡은 메트로놈으로 연습한다.
import { createPlayer, formatTime, watchUrl } from '../youtube.js';
import { sequencer, click } from '../audio.js';
import { RATES } from '../session.js';
import { chordCards, esc } from '../ui.js';

export const rangeOf = (section, loop = true) => ({ start: section?.start || 0, end: section?.end ?? Infinity, loop });

export function videoFallback(holder, videoId, start, reason) {
  holder.classList.add('failed');
  holder.innerHTML = `<p>${esc(reason)}</p><a class="button" href="${watchUrl(videoId, start)}" target="_blank" rel="noopener">유튜브에서 열기</a>`;
}

export function songPlayer(root, song, section) {
  const video = !!song.videoId, chords = section?.chords || song.chords;
  let rate = section?.rate || 0.75, bpm = section?.bpm || 60, loop = true, player = null;
  root.innerHTML = `
    <div class="song-play ${video ? 'has-video' : ''}">
      ${video ? '<div class="video" id="video"><p>영상을 불러오는 중</p></div>' : ''}
      <div>
        ${!video && song.page ? `<p class="note">책 ${esc(song.page)}</p>` : ''}
        ${section && video && section.end ? `<p class="note">${formatTime(section.start)}부터 ${formatTime(section.end)}까지 반복합니다.</p>` : ''}
        ${video ? `<div class="controls">
            <div class="seg" role="group" aria-label="재생 속도">${RATES.map(r => `<button data-rate="${r}" aria-pressed="${r === rate}">${r}배</button>`).join('')}</div>
            <button id="again">처음으로</button><button class="toggle" id="loop" aria-pressed="true">반복</button></div>`
          : `<div class="controls"><div class="tempo"><button data-d="-5" aria-label="느리게">−</button><output><b>${bpm}</b><small>속도</small></output><button data-d="5" aria-label="빠르게">+</button></div></div>`}
        ${chordCards(chords)}
        ${section?.memo ? `<p class="memo">${esc(section.memo)}</p>` : ''}
        ${video && song.sections.length < 2 ? `<p class="soft">어려운 곳만 반복하려면 <a href="#/song/${song.id}">구간을 저장</a>하세요.</p>` : ''}
      </div>
    </div>`;
  const seq = sequencer({ interval: () => 60 / bpm, schedule: (n, when) => click(when, n % 4 === 0) });
  if (video) {
    const holder = root.querySelector('#video');
    player = createPlayer(holder, song.videoId, { onFail: why => videoFallback(holder, song.videoId, section?.start || 0, why) });
    player.setRate(rate);
    player.setRange(rangeOf(section, loop));
    root.querySelectorAll('[data-rate]').forEach(b => {
      b.onclick = () => { rate = +b.dataset.rate; player.setRate(rate); root.querySelectorAll('[data-rate]').forEach(x => x.setAttribute('aria-pressed', x === b)); };
    });
    root.querySelector('#again').onclick = () => { player.seek(section?.start || 0); player.play(); };
    root.querySelector('#loop').onclick = e => { loop = !loop; e.currentTarget.setAttribute('aria-pressed', loop); player.setRange(rangeOf(section, loop), false); };
  } else {
    const out = root.querySelector('output b');
    root.querySelectorAll('[data-d]').forEach(b => { b.onclick = () => { bpm = Math.min(200, Math.max(40, bpm + +b.dataset.d)); out.textContent = bpm; }; });
  }
  return {
    start: () => (video ? player.play() : seq.start()),
    stop: () => (video ? player.pause() : seq.stop()),
    destroy: () => { seq.stop(); player?.destroy(); },
    rate: () => rate, bpm: () => bpm
  };
}
