import { store } from '../store.js';
import { liveSongs, uid } from '../state.js';
import { currentSong } from '../session.js';
import { parseVideoId, parseTime, formatTime, checkRange, createPlayer } from '../youtube.js';
import { parseChords, chordShape } from '../chords.js';
import { RECOMMENDED } from '../recommended.js';
import { esc, toast } from '../ui.js';
import { videoFallback } from './song-player.js';

function addSong({ title, videoId = null, page = '', chords = '' }) {
  const id = uid(), whole = uid();
  store.update(st => {
    st.songs[id] = { id, title, videoId, page, chords, sections: [{ id: whole, name: '곡 전체', start: 0, end: null, chords: '', memo: '', rate: 0.75, bpm: 60 }], sectionId: whole, updatedAt: Date.now() };
    Object.assign(st.current, { songId: id, updatedAt: Date.now() });
  });
  return id;
}

const unknownChords = text => parseChords(text).filter(n => !chordShape(n));

export function songs(root) {
  const st = store.state, list = liveSongs(st), now = currentSong(st).song?.id, have = new Set(list.map(s => s.videoId));
  const rec = RECOMMENDED.filter(r => !have.has(r.videoId));
  root.innerHTML = `<div class="wrap page"><h1>내 곡</h1><div class="two">
    <section>${list.length ? `<ul class="list">${list.map(s => {
      const sec = s.sections.find(x => x.id === s.sectionId);
      return `<li><a href="#/song/${s.id}" class="${s.id === now ? 'now' : ''}"><b>${esc(s.title)}</b><small>${s.id === now ? '지금 연습 중, ' : ''}${esc(sec?.name || '')}${s.videoId ? '' : ', 책'}</small></a></li>`;
    }).join('')}</ul>` : '<p class="lead">연습하고 싶은 곡을 하나만 넣어 보세요. 오늘의 10분에 바로 들어갑니다.</p>'}
      ${rec.length ? `<h2>추천곡</h2><p class="soft">제목과 유튜브 강좌 영상만 넣어 두었습니다.</p><ul class="list">${rec.map(r => `<li class="row"><div><b>${esc(r.title)}</b><small>${esc(r.why)}</small></div><button data-rec="${r.videoId}">넣기</button></li>`).join('')}</ul>` : ''}
    </section>
    <form id="add" class="panel" novalidate><h2>곡 넣기</h2>
      <label>곡 이름<input id="f-title" maxlength="80" autocomplete="off" required></label>
      <label>유튜브 주소 <small>책으로 연습하면 비워 두세요</small><input id="f-url" inputmode="url" autocomplete="off" placeholder="https://youtu.be/..."></label>
      <label>책 이름과 쪽수 <small>선택</small><input id="f-page" maxlength="60" autocomplete="off"></label>
      <label>코드 <small>선택, 띄어쓰기로 구분</small><input id="f-chords" maxlength="200" autocomplete="off" autocapitalize="off" placeholder="G D Em C"></label>
      <p class="error" role="alert"></p><button class="primary big">넣기</button></form></div></div>`;
  root.querySelectorAll('[data-rec]').forEach(b => { b.onclick = () => { location.hash = '#/song/' + addSong(RECOMMENDED.find(r => r.videoId === b.dataset.rec)); }; });
  root.querySelector('#add').onsubmit = e => {
    e.preventDefault();
    const v = id => root.querySelector('#f-' + id).value.trim(), err = root.querySelector('.error');
    const videoId = v('url') ? parseVideoId(v('url')) : null;
    if (!v('title')) { err.textContent = '곡 이름을 적어 주세요.'; root.querySelector('#f-title').focus(); return; }
    if (v('url') && !videoId) { err.textContent = '유튜브 영상 주소가 아닙니다. 영상의 공유 버튼에서 주소를 복사해 주세요.'; root.querySelector('#f-url').focus(); return; }
    const odd = unknownChords(v('chords'));
    if (odd.length) toast(`${odd.join(', ')}는 그림 없이 이름만 보여 줍니다.`);
    location.hash = '#/song/' + addSong({ title: v('title'), videoId, page: v('page'), chords: v('chords') });
  };
  return {};
}

export function songDetail(root, id) {
  let song = store.state.songs[id], player = null, editing = null;
  if (!song || song.deleted) { location.hash = '#/songs'; return {}; }
  const video = !!song.videoId;
  root.innerHTML = `<div class="wrap page"><a class="crumb" href="#/songs">← 내 곡</a><h1>${esc(song.title)}</h1>
    <div class="two">
      <section>${video ? '<div class="video" id="video"><p>영상을 불러오는 중</p></div>' : ''}<h2>연습할 구간</h2><ul class="list" id="sections"></ul>
        <details class="edit"><summary>곡 정보 고치기</summary>
          <label>곡 이름<input id="e-title" maxlength="80" value="${esc(song.title)}"></label>
          <label>책 이름과 쪽수<input id="e-page" maxlength="60" value="${esc(song.page)}"></label>
          <label>코드<input id="e-chords" maxlength="200" autocapitalize="off" value="${esc(song.chords)}"></label>
          <p class="row"><button id="save-song">저장</button><button class="text danger" id="del-song">곡 지우기</button></p></details>
      </section>
      <form class="panel" id="sec" novalidate></form>
    </div></div>`;

  const change = fn => { store.update(st => { fn(st.songs[id], st); st.songs[id].updatedAt = Date.now(); }); song = store.state.songs[id]; };

  function drawList() {
    root.querySelector('#sections').innerHTML = song.sections.map(s => `<li class="row"><a href="#/play/${id}/${s.id}" class="${s.id === song.sectionId ? 'now' : ''}"><b>${esc(s.name)}</b><small>${video && s.end ? `${formatTime(s.start)}~${formatTime(s.end)}, ` : ''}${video ? s.rate + '배속' : '속도 ' + s.bpm}${s.mastered ? ', 익혔어요' : ''}</small></a><button data-edit="${s.id}">고치기</button></li>`).join('');
    root.querySelectorAll('[data-edit]').forEach(b => { b.onclick = () => { drawForm(song.sections.find(s => s.id === b.dataset.edit)); root.querySelector('#sec').scrollIntoView({ block: 'nearest' }); }; });
  }

  function drawForm(sec = null) {
    editing = sec?.id || null;
    const whole = sec && sec.end === null && video, form = root.querySelector('#sec');
    form.innerHTML = `<h2>${sec ? '구간 고치기' : '구간 저장하기'}</h2>
      ${sec ? '' : `<p class="soft">${video ? '영상을 틀어 놓고, 어려운 곳이 시작될 때와 끝날 때 버튼을 누르세요.' : '책에서 연습할 부분을 나눠 적어 두세요.'}</p>`}
      <label>구간 이름<input id="s-name" maxlength="40" autocomplete="off" placeholder="전주" value="${esc(sec?.name)}"></label>
      ${video && !whole ? ['start', 'end'].map((k, i) => `<div class="time-row"><label>${i ? '끝' : '시작'}<input id="s-${k}" autocomplete="off" placeholder="0:00" value="${sec ? formatTime(sec[k]) : ''}"></label>
        <button type="button" data-mark="${k}">지금 위치</button><button type="button" data-nudge="${k}" data-by="-0.5" aria-label="0.5초 앞으로 당기기">−0.5</button><button type="button" data-nudge="${k}" data-by="0.5" aria-label="0.5초 뒤로 미루기">+0.5</button></div>`).join('') : ''}
      <label>이 구간의 코드 <small>선택</small><input id="s-chords" maxlength="200" autocomplete="off" autocapitalize="off" value="${esc(sec?.chords)}"></label>
      <label>메모 <small>선택</small><textarea id="s-memo" maxlength="400" rows="2">${esc(sec?.memo)}</textarea></label>
      <p class="error" role="alert"></p><button class="primary big">${sec ? '저장' : '구간 저장'}</button>
      ${sec ? `<p class="row"><button type="button" class="text" id="cancel">새 구간 만들기</button>${song.sections.length > 1 ? '<button type="button" class="text danger" id="del-sec">구간 지우기</button>' : ''}</p>` : ''}`;
    const el = k => form.querySelector('#s-' + k), err = form.querySelector('.error');
    form.querySelectorAll('[data-mark]').forEach(b => {
      b.onclick = () => { const t = player?.time(); if (t === null || t === undefined) { err.textContent = '영상이 아직 준비되지 않았습니다. 시간을 직접 적어도 됩니다.'; return; } el(b.dataset.mark).value = formatTime(t); err.textContent = ''; };
    });
    form.querySelectorAll('[data-nudge]').forEach(b => {
      b.onclick = () => { const t = Math.max(0, (parseTime(el(b.dataset.nudge).value) || 0) + +b.dataset.by); el(b.dataset.nudge).value = formatTime(t); player?.seek(t); };
    });
    form.onsubmit = e => {
      e.preventDefault();
      const timed = video && !whole, start = timed ? parseTime(el('start').value) : 0, end = timed ? parseTime(el('end').value) : null;
      const problem = !el('name').value.trim() ? '구간 이름을 적어 주세요.' : timed ? checkRange(start, end) : '';
      if (problem) { err.textContent = problem; return; }
      const data = { name: el('name').value.trim(), start, end, chords: el('chords').value.trim(), memo: el('memo').value.trim() };
      change(s => {
        const old = s.sections.find(x => x.id === editing);
        if (old) Object.assign(old, data);
        else { const n = { id: uid(), rate: 0.75, bpm: 60, ...data }; s.sections.push(n); s.sectionId = n.id; }
        // 구간은 곡 순서대로, '곡 전체'는 맨 뒤에 둔다.
        if (video) s.sections.sort((a, b) => (a.end === null) - (b.end === null) || a.start - b.start);
      });
      store.update(st => { Object.assign(st.current, { songId: id, updatedAt: Date.now() }); });
      drawList(); drawForm(); toast(`'${data.name}' 구간을 저장했습니다.`);
    };
    const cancel = form.querySelector('#cancel'), del = form.querySelector('#del-sec');
    if (cancel) cancel.onclick = () => drawForm();
    if (del) twice(del, () => { change(s => { s.sections = s.sections.filter(x => x.id !== editing); if (!s.sections.some(x => x.id === s.sectionId)) s.sectionId = s.sections[0].id; }); drawList(); drawForm(); });
  }

  drawList(); drawForm();
  if (video) {
    const holder = root.querySelector('#video');
    player = createPlayer(holder, song.videoId, { onFail: why => videoFallback(holder, song.videoId, 0, why) });
  }
  root.querySelector('#save-song').onclick = () => {
    const title = root.querySelector('#e-title').value.trim();
    if (!title) { toast('곡 이름을 적어 주세요.'); return; }
    change(s => Object.assign(s, { title, page: root.querySelector('#e-page').value.trim(), chords: root.querySelector('#e-chords').value.trim() }));
    root.querySelector('h1').textContent = title;
    toast('저장했습니다.');
  };
  twice(root.querySelector('#del-song'), () => { change(s => { s.deleted = true; }); location.hash = '#/songs'; });
  return { destroy: () => player?.destroy() };
}

// 지우기는 두 번 눌러야 된다.
function twice(button, act) {
  const text = button.textContent;
  let armed = false;
  button.onclick = () => {
    if (armed) { act(); return; }
    armed = true; button.textContent = '한 번 더 누르면 지웁니다';
    setTimeout(() => { armed = false; button.textContent = text; }, 3500);
  };
}
