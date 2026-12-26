// 상태 하나를 들고 이 기기에 먼저 저장한다. 로그인하면 cloud.js가 병합을 맡는다.
import { normalize, mergeStates } from './state.js';

const KEY = 'guitar-practice-v1';
let state, storageOk = true;
try { state = normalize(JSON.parse(localStorage.getItem(KEY))); } catch { state = normalize(null); }

const listeners = new Set();
let push = null;

function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); storageOk = true; } catch { storageOk = false; }
}

export const store = {
  get state() { return state; },
  get storageOk() { return storageOk; },
  // urgent=false는 연습 중 초마다 부르는 저장이다. 클라우드에는 나중에 한꺼번에 보낸다.
  update(change, urgent = true) {
    const result = change(state);
    persist();
    if (urgent) push?.();
    return result;
  },
  mergeRemote(remote) {
    const before = JSON.stringify(state);
    state = mergeStates(state, remote);
    if (JSON.stringify(state) === before) return;
    persist();
    listeners.forEach(fn => fn());
  },
  onRemoteChange(fn) { listeners.add(fn); },
  setPush(fn) { push = fn; },
  flush() { push?.(true); }
};

// 같은 기기의 다른 탭에서 연습한 것도 합친다.
addEventListener('storage', e => {
  if (e.key === KEY && e.newValue) try { store.mergeRemote(JSON.parse(e.newValue)); } catch { /* 깨진 값은 무시 */ }
});
