// 연습 화면. 오늘의 세션과 하나만 골라 하는 연습이 같은 화면을 쓴다.
import { store } from '../store.js';
import { addLog, uid } from '../state.js';
import { applyRating, RATINGS } from '../session.js';
import { exerciseById } from '../basics.js';
import { cloud, syncLabel } from '../cloud.js';
import { chime, audio } from '../audio.js';
import { esc, clock, toast, keepAwake } from '../ui.js';
import { exercisePlayer } from './exercise-player.js';
import { songPlayer } from './song-player.js';
import { describe } from './home.js';

export function practice(root, single = null) {
  let step, player, running = false, timer = null, last = 0, body;
  const session = () => (single ? null : store.state.session);

  function open() {
    const s = session();
    step = single || s.steps[s.index];
    const d = describe(store.state, step), limit = step.seconds;
    root.innerHTML = `
      <div class="practice">
        <header class="practice-head"><div class="wrap">
          <a class="back" href="${single ? (step.kind === 'song' ? '#/song/' + step.ref : '#/basics') : '#/'}" aria-label="나가기">←</a>
          <div><h1>${esc(d.name)}</h1><p>${s ? `${s.steps.length}개 중 ${s.index + 1}번째, ` : ''}${esc(step.kind === 'song' ? d.detail : d.area)}</p>${cloud.user ? `<p class="sync-now" data-sync>${syncLabel()}</p>` : ''}</div>
          <time id="time">${clock(limit ? Math.max(0, limit - step.elapsed) : step.elapsed)}</time>
        </div>${limit ? '<div class="bar"><i></i></div>' : ''}</header>
        <div class="wrap" id="body"></div>
        <footer class="practice-foot"><div class="wrap">
          <button class="primary big" id="run">시작</button>
          <div class="rate" role="group" aria-label="이번 연습은 어땠나요?"><p id="ask">마쳤으면 어땠는지 눌러 주세요</p>
            ${Object.entries(RATINGS).map(([k, v]) => `<button data-rating="${k}">${v}</button>`).join('')}</div>
        </div></footer>
      </div>`;
    body = root.querySelector('#body');
    if (step.kind === 'basic') {
      const def = exerciseById(step.ref);
      player = exercisePlayer(body, def, store.state.exercises[def.id]?.bpm || def.bpm);
    } else {
      const song = store.state.songs[step.ref];
      player = songPlayer(body, song, song.sections.find(x => x.id === step.sectionId) || null);
    }
    root.querySelector('#run').onclick = () => (running ? pause() : run());
    root.querySelectorAll('[data-rating]').forEach(b => { b.onclick = () => finish(b.dataset.rating); });
    paint();
    scrollTo(0, 0);
  }

  function paint() {
    const limit = step.seconds, left = limit - step.elapsed;
    root.querySelector('#time').textContent = clock(limit ? Math.max(0, Math.ceil(left)) : step.elapsed);
    const bar = root.querySelector('.bar i');
    if (bar) bar.style.width = Math.min(100, (step.elapsed / limit) * 100) + '%';
  }

  // 화면이 들고 있는 step을 저장된 상태에도 옮긴다. 다른 기기의 기록이 합쳐지면 상태 객체가 바뀔 수 있기 때문이다.
  function save(urgent, rating = null) {
    store.update(st => {
      const d = describe(st, step);
      addLog(st, { id: step.id, kind: step.kind, ref: step.ref, name: d.name, seconds: step.elapsed, rating });
      const live = st.session?.steps.find(x => x.id === step.id);
      if (live) { Object.assign(live, { elapsed: step.elapsed, rating }); st.session.updatedAt = Date.now(); }
    }, urgent);
  }

  function tick() {
    const now = performance.now(), before = step.elapsed;
    step.elapsed += Math.min(2, (now - last) / 1000);
    last = now;
    paint();
    if (Math.floor(step.elapsed) !== Math.floor(before)) save(false);
    if (step.seconds && before < step.seconds && step.elapsed >= step.seconds) {
      pause();
      chime();
      root.querySelector('#ask').textContent = '시간이 다 됐어요. 어땠나요?';
      root.querySelector('.rate').classList.add('ready');
      root.querySelector('#run').textContent = '조금 더 하기';
    }
  }

  function run() {
    audio();
    running = true; last = performance.now();
    if (step.kind === 'basic' && single) store.update(st => { Object.assign(st.current, { exerciseId: step.ref, updatedAt: Date.now() }); }, false);
    player.start();
    timer = setInterval(tick, 250);
    keepAwake(true);
    root.querySelector('#run').textContent = '잠깐 멈춤';
  }

  function pause() {
    if (!running) return;
    running = false;
    clearInterval(timer);
    player.stop();
    keepAwake(false);
    root.querySelector('#run').textContent = '이어서 하기';
    save(true);
  }

  function finish(rating) {
    pause();
    // 연습하면서 직접 바꾼 속도를 기준으로 다음 속도를 정한다.
    const message = store.update(st => {
      if (step.kind === 'basic') {
        const def = exerciseById(step.ref), old = st.exercises[def.id];
        st.exercises[def.id] = { startBpm: def.bpm, ...old, bpm: player.bpm(), updatedAt: Date.now() };
      } else {
        const sec = st.songs[step.ref]?.sections.find(x => x.id === step.sectionId);
        if (sec) { sec.rate = player.rate(); sec.bpm = player.bpm(); }
      }
      return applyRating(st, step, rating);
    }, false);
    step.rating = rating;
    save(false, rating);
    player.destroy();
    const s = session();
    if (single || !s) { store.flush(); if (message) toast(message); location.hash = step.kind === 'song' ? '#/song/' + step.ref : '#/basics'; return; }
    const next = s.steps.findIndex(x => !x.rating);
    store.update(st => { st.session.index = next < 0 ? s.steps.length - 1 : next; st.session.finished = next < 0; st.session.updatedAt = Date.now(); });
    if (message) toast(message);
    if (next < 0) done(s); else open();
  }

  function done(s) {
    player = null;
    const min = Math.max(1, Math.round(s.steps.reduce((t, x) => t + x.elapsed, 0) / 60));
    root.innerHTML = `<section class="done"><div class="wrap"><h1>오늘 연습을 마쳤습니다</h1><p>${min}분 연습했습니다. 다음에 열면 여기서 이어집니다.</p>
      <p class="done-actions"><a class="button primary" href="#/">첫 화면으로</a><a class="button" href="#/songs">내 곡 더 연습하기</a></p></div></section>`;
  }

  const hide = () => { if (document.hidden) pause(); };
  const key = e => { if (e.code === 'Space' && player && !/INPUT|TEXTAREA|BUTTON|SUMMARY|A/.test(e.target.tagName)) { e.preventDefault(); running ? pause() : run(); } };
  document.addEventListener('visibilitychange', hide);
  document.addEventListener('keydown', key);
  if (single) single = { id: uid(), sectionId: null, seconds: 0, elapsed: 0, rating: null, ...single };
  else if (!session() || session().finished) { location.hash = '#/'; return {}; }
  open();
  return {
    destroy() {
      if (player) { pause(); player.destroy(); }
      document.removeEventListener('visibilitychange', hide);
      document.removeEventListener('keydown', key);
    }
  };
}
