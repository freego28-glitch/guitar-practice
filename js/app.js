import { store } from './store.js';
import { initCloud, cloud, onCloudChange } from './cloud.js';
import { home } from './views/home.js';
import { practice } from './views/practice.js';
import { basics } from './views/basics.js';
import { songs, songDetail } from './views/songs.js';
import { tools } from './views/tools.js';
import { EXERCISES } from './basics.js';

const root = document.getElementById('view');
let view = null;

function route() {
  view?.destroy?.();
  view = null;
  const [, page = '', a, b] = location.hash.split('/');
  const go = {
    practice: () => practice(root),
    basics: () => (EXERCISES.some(e => e.id === a) ? practice(root, { kind: 'basic', ref: a }) : basics(root)),
    songs: () => songs(root),
    song: () => songDetail(root, a),
    play: () => (store.state.songs[a] && !store.state.songs[a].deleted ? practice(root, { kind: 'song', ref: a, sectionId: b }) : songs(root)),
    tools: () => tools(root)
  }[page] || (() => home(root));
  const tab = { song: 'songs', play: 'songs' }[page] || page;
  document.querySelectorAll('nav a').forEach(x => { if (x.dataset.tab === tab) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current'); });
  document.body.classList.toggle('playing', page === 'practice' || page === 'play' || (page === 'basics' && !!a));
  scrollTo(0, 0);
  view = go();
}

addEventListener('hashchange', route);
store.onRemoteChange(() => view?.refresh?.());
const mark = () => { document.getElementById('sync').textContent = { off: '이 기기에 저장', loading: '확인 중', out: '로그인', syncing: '합치는 중', synced: '저장됨', error: '연결 안 됨' }[cloud.status]; };
onCloudChange(mark);
mark();
route();
initCloud();
