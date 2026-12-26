// 유튜브 주소 읽기와 구간 반복 플레이어.
export function parseVideoId(text) {
  let u;
  try { u = new URL(/^https?:\/\//.test(text.trim()) ? text.trim() : 'https://' + text.trim()); } catch { return null; }
  const host = u.hostname.replace(/^(www|m|music)\./, '');
  let id = null;
  if (host === 'youtu.be') id = u.pathname.split('/')[1];
  else if (host === 'youtube.com') id = u.searchParams.get('v') || /^\/(?:shorts|embed|live)\/([^/]+)/.exec(u.pathname)?.[1];
  return /^[\w-]{11}$/.test(id || '') ? id : null;
}

export function parseTime(text) {
  const t = String(text ?? '').trim();
  if (!/^(\d+:){0,2}\d+(\.\d+)?$/.test(t)) return null;
  const p = t.split(':').map(Number);
  if (p.slice(1).some(x => x >= 60)) return null;
  return p.reduce((a, b) => a * 60 + b, 0);
}

export function formatTime(sec) {
  const tenths = Math.round((sec || 0) * 10), m = Math.floor(tenths / 600), s = (tenths % 600) / 10;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function checkRange(start, end) {
  if (start === null) return '시작 시간을 1:05처럼 적어 주세요.';
  if (end === null) return '끝 시간을 1:05처럼 적어 주세요.';
  if (end - start < 1) return '끝 시간이 시작 시간보다 1초 이상 뒤여야 합니다.';
  return '';
}

export const watchUrl = (id, start = 0) => `https://www.youtube.com/watch?v=${id}${start ? `&t=${Math.floor(start)}s` : ''}`;

let api;
function loadApi() {
  api ||= new Promise((ok, fail) => {
    const s = document.createElement('script');
    const timer = setTimeout(() => fail(new Error('timeout')), 12000);
    window.onYouTubeIframeAPIReady = () => { clearTimeout(timer); ok(window.YT); };
    s.onerror = () => { clearTimeout(timer); fail(new Error('blocked')); };
    s.src = 'https://www.youtube.com/iframe_api';
    document.head.append(s);
  }).catch(e => { api = null; throw e; });
  return api;
}

// holder 안에 플레이어를 만든다. onFail(이유)는 재생할 수 없을 때 한 번 불린다.
export function createPlayer(holder, videoId, { onFail, onState } = {}) {
  let player = null, dead = false, ready = false, range = null, rate = 1, poll;
  const failure = code => ({ 100: '지워졌거나 비공개인 영상입니다.', 101: '영상 주인이 다른 사이트에서의 재생을 막아 두었습니다.', 150: '영상 주인이 다른 사이트에서의 재생을 막아 두었습니다.' }[code] || '여기서는 영상을 재생할 수 없습니다.');
  const fail = code => { if (!dead) { onFail?.(failure(code)); } };
  loadApi().then(YT => {
    if (dead) return;
    const el = document.createElement('div');
    holder.replaceChildren(el);
    player = new YT.Player(el, {
      videoId, width: '100%', height: '100%', // youtube-nocookie.com은 유튜브 로그인을 알아보지 못한다. 로그인 확인이나 Premium이 풀리지 않게 일반 주소를 쓴다.
      host: 'https://www.youtube.com',
      playerVars: { playsinline: 1, rel: 0, origin: location.origin, start: Math.floor(range?.start || 0) },
      events: {
        onReady: () => { ready = true; player.setPlaybackRate(rate); if (range) { player.seekTo(range.start, true); player.pauseVideo(); } },
        onError: e => fail(e.data),
        onStateChange: e => {
          if (e.data === 1) player.setPlaybackRate(rate);
          if (e.data === 0 && range?.loop) { player.seekTo(range.start, true); player.playVideo(); }
          onState?.(e.data === 1);
        }
      }
    });
  }, () => fail());
  poll = setInterval(() => {
    if (!ready || !range?.loop || player.getPlayerState() !== 1) return;
    const t = player.getCurrentTime();
    if (t >= range.end || t < range.start - 1) player.seekTo(range.start, true);
  }, 100);
  return {
    time: () => (ready ? player.getCurrentTime() : null),
    playing: () => ready && player.getPlayerState() === 1,
    play: () => ready && player.playVideo(),
    pause: () => ready && player.pauseVideo(),
    seek: t => ready && player.seekTo(Math.max(0, t), true),
    setRate: r => { rate = r; if (ready) player.setPlaybackRate(r); },
    setRange: (r, jump = true) => { range = r; if (ready && r && jump) player.seekTo(r.start, true); },
    destroy: () => { dead = true; clearInterval(poll); try { player?.destroy(); } catch { /* 이미 사라짐 */ } }
  };
}
