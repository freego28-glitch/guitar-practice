import { audio, sequencer, click, pluck } from '../audio.js';
import { STRINGS, detectPitch, nearestString } from '../pitch.js';
import { OPEN_MIDI } from '../chords.js';
import { store } from '../store.js';
import { cloud, onCloudChange } from '../cloud.js';
import { esc, keepAwake } from '../ui.js';

export function tools(root) {
  root.innerHTML = `<div class="wrap page"><h1>도구</h1><div class="two">
    <section class="panel" id="tuner"><h2>튜너</h2>
      <p class="tuner-note" id="t-note">－</p>
      <div class="meter" aria-hidden="true"><i id="needle"></i></div>
      <p id="t-say" role="status">마이크를 켜고 줄을 하나만 튕기세요.</p>
      <button class="primary big" id="mic">마이크 켜기</button>
      <p class="soft">기준음 듣기</p>
      <div class="strings">${STRINGS.map(s => `<button data-string="${s.n}"><b>${s.name}</b><small>${s.n}번</small></button>`).join('')}</div>
    </section>
    <section class="panel" id="metro"><h2>메트로놈</h2>
      <div class="beats" id="beats"></div>
      <div class="tempo wide"><button data-d="-5" aria-label="5 느리게">−5</button><button data-d="-1" aria-label="1 느리게">−1</button><output><b id="m-bpm">70</b><small>속도</small></output><button data-d="1" aria-label="1 빠르게">+1</button><button data-d="5" aria-label="5 빠르게">+5</button></div>
      <div class="controls"><div class="seg" role="group" aria-label="박자">${[2, 3, 4, 6].map(b => `<button data-beats="${b}" aria-pressed="${b === 4}">${b}박</button>`).join('')}</div>
        <button id="tap">손으로 맞추기</button><button class="toggle" id="ramp" aria-pressed="false">4마디마다 +2</button></div>
      <button class="primary big" id="m-run">시작</button>
    </section></div>
    <section class="account" id="account"></section></div>`;

  let bpm = 70, beats = 4, ramp = false, taps = [], from = 0;
  const $ = q => root.querySelector(q), dots = () => { $('#beats').innerHTML = '<i></i>'.repeat(beats); };
  const setBpm = v => { bpm = Math.min(220, Math.max(30, Math.round(v))); $('#m-bpm').textContent = bpm; };
  const seq = sequencer({
    interval: () => 60 / bpm,
    schedule: (n, when) => { const k = n - from; if (ramp && k && k % (beats * 4) === 0) bpm = Math.min(220, bpm + 2); click(when, k % beats === 0); },
    show: n => { $('#m-bpm').textContent = bpm; const at = (((n - from) % beats) + beats) % beats; [...$('#beats').children].forEach((d, i) => d.classList.toggle('on', i === at)); }
  });
  const stopMetro = () => { seq.stop(); keepAwake(false); $('#m-run').textContent = '시작'; [...$('#beats').children].forEach(d => d.classList.remove('on')); };
  const startMetro = () => { stopMic(); seq.start(); keepAwake(true); $('#m-run').textContent = '멈추기'; };
  dots();
  root.querySelectorAll('[data-d]').forEach(b => { b.onclick = () => setBpm(bpm + +b.dataset.d); });
  root.querySelectorAll('[data-beats]').forEach(b => { b.onclick = () => { beats = +b.dataset.beats; root.querySelectorAll('[data-beats]').forEach(x => x.setAttribute('aria-pressed', x === b)); dots(); if (seq.running) { stopMetro(); startMetro(); } }; });
  $('#ramp').onclick = e => { ramp = !ramp; e.currentTarget.setAttribute('aria-pressed', ramp); };
  $('#tap').onclick = () => { const t = performance.now(); taps = taps.filter(x => t - x < 4000).concat(t).slice(-6); if (taps.length > 2) setBpm(60000 / ((taps.at(-1) - taps[0]) / (taps.length - 1))); };
  $('#m-run').onclick = () => (seq.running ? stopMetro() : startMetro());

  let stream = null, frame = null, recent = [], quiet = 0, asking = false, gone = false;
  function stopMic() {
    stream?.getTracks().forEach(t => t.stop());
    stream = null; clearInterval(frame);
    $('#mic').textContent = '마이크 켜기';
  }
  async function startMic() {
    if (asking) return;
    asking = true;
    if (seq.running) stopMetro();
    try {
      const got = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      if (gone) { got.getTracks().forEach(t => t.stop()); return; }
      stream = got;
    } catch (e) {
      $('#t-say').textContent = e?.name === 'NotAllowedError' ? '마이크가 막혀 있습니다. 주소창의 자물쇠에서 마이크를 허용하거나, 아래 기준음을 들으며 맞추세요.' : '마이크를 쓸 수 없습니다. 아래 기준음을 들으며 맞추세요.';
      return;
    } finally { asking = false; }
    const c = audio(), node = c.createAnalyser(), buf = new Float32Array(4096);
    node.fftSize = 4096;
    c.createMediaStreamSource(stream).connect(node);
    $('#mic').textContent = '마이크 끄기';
    $('#t-say').textContent = '줄을 하나만 튕기세요.';
    frame = setInterval(() => {
      node.getFloatTimeDomainData(buf);
      const hz = detectPitch(buf, c.sampleRate);
      if (!hz) { if (++quiet > 8) recent = []; return; }
      quiet = 0;
      recent = [...recent, hz].slice(-5);
      const s = nearestString([...recent].sort((a, b) => a - b)[recent.length >> 1]), off = Math.max(-50, Math.min(50, s.cents)), ok = Math.abs(s.cents) < 5;
      $('#t-note').textContent = s.name; $('#t-note').classList.toggle('ok', ok);
      $('#needle').style.left = 50 + off + '%';
      $('#t-say').textContent = `${s.n}번 줄: ${ok ? '맞았습니다' : s.cents < 0 ? '낮습니다. 조이세요' : '높습니다. 푸세요'}`;
    }, 90);
  }
  $('#mic').onclick = () => (stream ? stopMic() : startMic());
  root.querySelectorAll('[data-string]').forEach(b => { b.onclick = () => { audio(); pluck(OPEN_MIDI[6 - +b.dataset.string], 0, 0.6, 2.4); }; });

  function account(message = '') {
    const box = $('#account'); if (!box) return;
    const say = { off: '지금은 이 기기에만 저장합니다. 구글 로그인을 연결하면 휴대폰, 태블릿, 컴퓨터에서 이어집니다.', loading: '로그인 상태를 확인하는 중입니다.', out: '지금은 이 기기에만 저장합니다. 로그인하면 다른 기기와 이어집니다.', syncing: '기록을 합치는 중입니다.', synced: '모든 기록이 저장되었습니다.', error: '지금은 저장소에 연결되지 않습니다. 기록은 이 기기에 있고, 연결되면 다시 합칩니다.' }[cloud.status];
    box.innerHTML = `<h2>기록 저장</h2><p>${esc(message || say)}</p>${store.storageOk ? '' : '<p class="error">이 브라우저가 저장을 막고 있습니다. 비공개 창이라면 일반 창에서 열어 주세요.</p>'}
      ${cloud.enabled && cloud.status !== 'loading' ? (cloud.user ? `<p class="row"><span>${esc(cloud.user.email)}</span><button id="out">로그아웃</button></p>` : '<button class="primary" id="in">구글로 로그인</button>') : ''}
      <p class="soft">아이폰에서 소리가 안 나면 옆면의 무음 스위치를 확인하세요.</p>`;
    const i = box.querySelector('#in'), o = box.querySelector('#out');
    if (i) i.onclick = async () => account(await cloud.signIn());
    if (o) o.onclick = () => cloud.signOut();
  }
  account();
  const off = onCloudChange(() => account());
  return { destroy: () => { gone = true; seq.stop(); keepAwake(false); stopMic(); off?.(); } };
}
