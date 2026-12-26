import { store } from '../store.js';
import { stats } from '../state.js';
import { sessionFor, buildSession, currentExercise, currentSong } from '../session.js';
import { exerciseById } from '../basics.js';
import { RECOMMENDED } from '../recommended.js';
import { esc, clock, fretboard } from '../ui.js';

export function describe(state, step) {
  if (step.kind === 'basic') {
    const def = exerciseById(step.ref);
    return { area: '기초', name: def.name, detail: `속도 ${state.exercises[def.id]?.bpm || def.bpm}` };
  }
  const song = state.songs[step.ref], sec = song?.sections.find(s => s.id === step.sectionId);
  return { area: '내 곡', name: song?.title || '', detail: sec ? `${sec.name}, ${song.videoId ? sec.rate + '배속' : '속도 ' + (sec.bpm || 60)}` : '' };
}

export function home(root) {
  const draw = () => {
    const st = store.state, { session, resumed } = sessionFor(st, st.current.minutes);
    const { song, section } = currentSong(st), { def } = currentExercise(st), s = stats(st);
    const title = resumed ? '멈춘 곳에서 이어서 해요' : session.mode === 'review' ? '5분만 가볍게 손 풀기' : `오늘의 ${session.minutes}분`;
    const lead = resumed ? `${session.index + 1}번째 연습부터 시작합니다.`
      : session.mode === 'review' ? '새로운 것은 없습니다. 이미 해본 연습만 짧게 해요.'
      : song ? `지금 연습 중인 곡은 '${song.title}'${section ? `, ${section.name}` : ''}입니다.` : '아직 등록한 곡이 없어서 기초 연습으로 채웠습니다.';
    root.innerHTML = `
      <section class="hero">
        <div class="wrap hero-text"><h1>${esc(title)}</h1><p>${esc(lead)}</p></div>
        ${fretboard(def.chords[0])}
        <p class="wrap board-note">오늘의 첫 코드 <b>${esc(def.chords[0])}</b></p>
      </section>
      <div class="wrap home-grid">
        <section>
          ${resumed || session.mode === 'review' ? '' : `<div class="seg" role="group" aria-label="연습 시간">${[5, 10, 20].map(m => `<button data-min="${m}" aria-pressed="${m === session.minutes}">${m}분</button>`).join('')}</div>`}
          <ol class="steps">${session.steps.map((x, i) => {
            const d = describe(st, x), left = Math.max(0, x.seconds - x.elapsed);
            return `<li class="${x.rating ? 'past' : i === session.index ? 'now' : ''}"><span>${d.area}</span><div><b>${esc(d.name)}</b><small>${esc(d.detail)}</small></div><time>${x.rating ? '마침' : clock(left)}</time></li>`;
          }).join('')}</ol>
          <button class="primary big" id="go">${resumed ? '이어서 시작' : '시작'}</button>
          ${resumed ? '<button class="text" id="fresh">새로 짜기</button>' : session.mode === 'review' ? '<button class="text" id="skip-review">복습 없이 10분 연습하기</button>' : ''}
        </section>
        <aside>
          ${song ? '' : `<h2>곡을 하나 골라 볼까요?</h2><ul class="list">${RECOMMENDED.slice(0, 3).map(r => `<li><a href="#/songs"><b>${esc(r.title)}</b><small>${esc(r.why)}</small></a></li>`).join('')}</ul>`}
          ${s.totalMinutes ? `<h2>지금까지 쌓은 연습</h2>
            <p class="figure"><b>${s.totalMinutes}</b>분</p><p class="soft">최근 7일 동안 ${s.weekMinutes}분</p>
            ${s.faster.length ? `<ul class="faster">${s.faster.slice(0, 4).map(f => `<li><span>${esc(exerciseById(f.id).name)}</span><b>${f.from} → ${f.to}</b></li>`).join('')}</ul>` : ''}`
            : `<h2>이렇게 이어집니다</h2><p class="soft">연습이 끝날 때마다 느낀 난이도를 누르면 다음 속도가 정해집니다. 중간에 꺼도 그 자리가 저장됩니다.</p>`}
        </aside>
      </div>`;
    const begin = sess => { store.update(x => { x.session = { ...sess, updatedAt: Date.now() }; }); location.hash = '#/practice'; };
    root.querySelectorAll('[data-min]').forEach(b => { b.onclick = () => { store.update(x => { Object.assign(x.current, { minutes: +b.dataset.min, updatedAt: Date.now() }); }); draw(); }; });
    root.querySelector('#go').onclick = () => begin(session);
    const fresh = root.querySelector('#fresh'), skip = root.querySelector('#skip-review');
    if (fresh) fresh.onclick = () => { store.update(x => { x.session = { ...buildSession(x, x.current.minutes), updatedAt: Date.now() }; }); draw(); };
    if (skip) skip.onclick = () => begin(buildSession(store.state, 10, Date.now(), { forceNormal: true }));
  };
  draw();
  return { refresh: draw };
}
