// 저장되는 모든 상태와, 두 기기의 상태를 합치는 규칙. 화면을 모르는 순수 모듈.
export const DAY = 86400000;
const LOG_LIMIT = 4000;

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export function emptyState() {
  return {
    version: 1,
    songs: {},      // id -> { id, title, videoId, page, chords, sections[], sectionId, updatedAt, deleted? }
    exercises: {},  // id -> { bpm, startBpm, done, updatedAt }
    current: { songId: null, exerciseId: null, minutes: 10, updatedAt: 0 },
    session: null,  // { id, mode, minutes, steps[], index, finished, updatedAt }
    log: []         // { id, at, kind, ref, name, seconds, rating }
  };
}

export function normalize(raw) {
  const base = emptyState();
  if (!raw || typeof raw !== 'object') return base;
  const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  return {
    ...base,
    songs: obj(raw.songs),
    exercises: obj(raw.exercises),
    current: { ...base.current, ...obj(raw.current) },
    session: raw.session && Array.isArray(raw.session.steps) ? raw.session : null,
    log: Array.isArray(raw.log) ? raw.log : []
  };
}

const newer = (a, b) => ((b?.updatedAt || 0) > (a?.updatedAt || 0) ? b : a);

function mergeMaps(a, b) {
  const out = { ...a };
  for (const [id, item] of Object.entries(b)) out[id] = id in out ? newer(out[id], item) : item;
  return out;
}

export function mergeStates(a, b) {
  a = normalize(a); b = normalize(b);
  const log = new Map();
  for (const e of [...a.log, ...b.log]) {
    const old = log.get(e.id);
    // 같은 연습이 두 번 저장됐으면 더 길게 기록된 쪽이 최신이다.
    if (!old || e.seconds > old.seconds || (e.rating && !old.rating)) log.set(e.id, e);
  }
  return {
    version: 1,
    songs: mergeMaps(a.songs, b.songs),
    exercises: mergeMaps(a.exercises, b.exercises),
    current: newer(a.current, b.current),
    session: a.session && b.session ? newer(a.session, b.session) : a.session || b.session,
    log: [...log.values()].sort((x, y) => x.at - y.at).slice(-LOG_LIMIT)
  };
}

export const liveSongs = state =>
  Object.values(state.songs).filter(s => !s.deleted).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

export function addLog(state, entry) {
  if (!(entry.seconds >= 1)) return;
  const old = entry.id && state.log.findLast(e => e.id === entry.id);
  if (old) { Object.assign(old, entry, { seconds: Math.round(entry.seconds) }); return; }
  state.log.push({ id: uid(), at: Date.now(), rating: null, ...entry, seconds: Math.round(entry.seconds) });
  if (state.log.length > LOG_LIMIT) state.log.splice(0, state.log.length - LOG_LIMIT);
}

export function stats(state, now = Date.now()) {
  const sum = list => Math.round(list.reduce((t, e) => t + e.seconds, 0) / 60);
  return {
    totalMinutes: sum(state.log),
    weekMinutes: sum(state.log.filter(e => now - e.at < 7 * DAY)),
    faster: Object.entries(state.exercises)
      .filter(([, x]) => x.startBpm && x.bpm > x.startBpm)
      .sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0))
      .map(([id, x]) => ({ id, from: x.startBpm, to: x.bpm }))
  };
}
