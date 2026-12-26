// 구글 로그인과 기록 이어 하기. 사용자마다 문서 하나(users/{uid})를 쓴다.
import { firebaseConfig } from './config.js';
import { mergeStates } from './state.js';
import { store } from './store.js';

const SDK = 'https://www.gstatic.com/firebasejs/12.6.0/';
export const cloud = { enabled: !!firebaseConfig, user: null, status: firebaseConfig ? 'loading' : 'off', signIn, signOut };
export const syncLabel = () => ({ off: '이 기기에 저장', loading: '확인 중', out: '로그인', syncing: '로그인됨, 합치는 중', synced: '로그인됨', error: cloud.user ? '로그인됨, 연결 대기' : '연결 안 됨' }[cloud.status]);
const listeners = new Set();
export const onCloudChange = fn => { listeners.add(fn); return () => listeners.delete(fn); };
const set = (status, user = cloud.user) => { Object.assign(cloud, { status, user }); listeners.forEach(f => f()); };

let A, F, auth, db, stopWatch, timer, sending = false, again = false;

export async function initCloud() {
  if (!firebaseConfig) return;
  try {
    let app;
    [app, A, F] = await Promise.all(['app', 'auth', 'firestore'].map(n => import(`${SDK}firebase-${n}.js`)));
    const fb = app.initializeApp(firebaseConfig);
    auth = A.getAuth(fb);
    db = F.getFirestore(fb);
  } catch { set('error', null); return; }
  A.onAuthStateChanged(auth, user => {
    stopWatch?.(); stopWatch = null;
    if (!user) { store.setPush(null); set('out', null); return; }
    set('syncing', user);
    store.setPush(now => { clearTimeout(timer); timer = setTimeout(send, now ? 0 : 1500); });
    stopWatch = F.onSnapshot(ref(), snap => {
      const text = snap.data()?.state;
      if (text) try { store.mergeRemote(JSON.parse(text)); } catch { /* 깨진 문서는 덮어쓴다 */ }
    }, () => set('error'));
    send();
  });
}

const ref = () => F.doc(db, 'users', auth.currentUser.uid);

async function send() {
  if (!auth?.currentUser) return;
  if (sending) { again = true; return; }
  sending = true;
  try {
    // 다른 기기가 방금 쓴 내용을 덮어쓰지 않도록, 읽고 합쳐서 쓰는 일을 한 번에 한다.
    const merged = await F.runTransaction(db, async tx => {
      const snap = await tx.get(ref());
      let remote = null;
      try { remote = JSON.parse(snap.data()?.state || 'null'); } catch { /* 깨진 문서 */ }
      const next = remote ? mergeStates(store.state, remote) : store.state;
      const text = JSON.stringify(next);
      if (text !== snap.data()?.state) tx.set(ref(), { state: text, savedAt: F.serverTimestamp() });
      return next;
    });
    store.mergeRemote(merged);
    set('synced');
  } catch { set('error'); }
  sending = false;
  if (again) { again = false; send(); }
}

async function signIn() {
  try { await A.signInWithPopup(auth, new A.GoogleAuthProvider()); return ''; }
  catch (e) {
    if (/popup-closed|cancelled/.test(e.code)) return '';
    if (/popup-blocked|disallowed|operation-not-supported/.test(e.code)) return '로그인 창이 막혔습니다. 카카오톡 안에서 열었다면 크롬이나 사파리에서 다시 열어 주세요.';
    if (/operation-not-allowed/.test(e.code)) return 'Firebase의 Authentication에서 Google 로그인이 아직 꺼져 있습니다.';
    if (/unauthorized-domain/.test(e.code)) return '이 주소가 Firebase의 승인된 도메인에 없습니다. 설정 안내의 3단계를 확인해 주세요.';
    return `로그인하지 못했습니다. 잠시 뒤 다시 눌러 주세요. (${e.code || '알 수 없는 오류'})`;
  }
}
async function signOut() { await send(); await A.signOut(auth); }

addEventListener('online', () => store.flush());
addEventListener('visibilitychange', () => { if (document.hidden) store.flush(); });
