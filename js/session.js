// 오늘 무엇을 연습할지, 평가에 따라 속도를 어떻게 바꿀지 정하는 규칙.
import { DAY, liveSongs, uid } from './state.js';
import { EXERCISES, exerciseById } from './basics.js';

export const AWAY_DAYS = 7;
export const RATES = [0.5, 0.75, 1];
export const RATINGS = { hard: '어려웠다', okay: '괜찮았다', easy: '쉬웠다' };

export function daysAway(state, now = Date.now()) {
  if (!state.log.length) return 0;
  return Math.floor((now - Math.max(...state.log.map(e => e.at))) / DAY);
}

export function currentExercise(state) {
  const def = exerciseById(state.current.exerciseId);
  return { def, bpm: state.exercises[def.id]?.bpm || def.bpm };
}

export function currentSong(state) {
  const songs = liveSongs(state);
  const song = songs.find(s => s.id === state.current.songId) || songs[0] || null;
  if (!song) return { song: null, section: null };
  const section = song.sections.find(s => s.id === song.sectionId) || song.sections[0] || null;
  return { song, section };
}

// 기초 연습 평가 -> 다음 속도와, 다음 연습으로 넘어갈지 여부
export function rateExercise(def, bpm, rating) {
  if (rating === 'hard') return { bpm: Math.max(40, bpm - 5), advance: false };
  if (rating !== 'easy') return { bpm, advance: false };
  if (bpm >= def.target) return { bpm, advance: true };
  return { bpm: Math.min(def.target, bpm + 5), advance: false };
}

// 곡 구간 평가. 영상은 배속을, 책으로 하는 곡은 메트로놈 속도를 바꾼다.
export function rateSection(section, hasVideo, rating) {
  if (hasVideo) {
    const at = RATES.reduce((best, r, i) => (Math.abs(r - section.rate) < Math.abs(RATES[best] - section.rate) ? i : best), 0);
    if (rating === 'hard') return { rate: RATES[Math.max(0, at - 1)], advance: false };
    if (rating !== 'easy') return { rate: section.rate, advance: false };
    return at === RATES.length - 1 ? { rate: 1, advance: true } : { rate: RATES[at + 1], advance: false };
  }
  const bpm = section.bpm || 60, target = section.targetBpm || 90;
  if (rating === 'hard') return { bpm: Math.max(40, bpm - 5), advance: false };
  if (rating !== 'easy') return { bpm, advance: false };
  return bpm >= target ? { bpm, advance: true } : { bpm: Math.min(target, bpm + 5), advance: false };
}

const SPLIT = { 5: [2, 3], 10: [4, 6], 20: [8, 12] };
const step = (kind, ref, minutes, sectionId = null) =>
  ({ id: uid(), kind, ref, sectionId, seconds: Math.round(minutes * 60), elapsed: 0, rating: null });

export function buildSession(state, minutes = 10, now = Date.now(), { forceNormal = false } = {}) {
  const make = (mode, mins, steps) => ({ id: uid(), mode, minutes: mins, steps, index: 0, finished: false, updatedAt: now });
  const { song, section } = currentSong(state);
  const songStep = m => step('song', song.id, m, section?.id || null);

  if (!forceNormal && daysAway(state, now) >= AWAY_DAYS) {
    const lastBasic = [...state.log].reverse().find(e => e.kind === 'basic' && EXERCISES.some(x => x.id === e.ref));
    const basic = lastBasic ? lastBasic.ref : EXERCISES[0].id;
    return make('review', 5, song ? [step('basic', basic, 2), songStep(3)] : [step('basic', basic, 5)]);
  }
  const [b, s] = SPLIT[minutes] || SPLIT[10];
  const { def } = currentExercise(state);
  if (song) return make('normal', minutes, [step('basic', def.id, b), songStep(s)]);
  const next = EXERCISES[(EXERCISES.indexOf(def) + 1) % EXERCISES.length];
  return make('normal', minutes, [step('basic', def.id, minutes / 2), step('basic', next.id, minutes / 2)]);
}

// 이어서 할 세션이 있으면 그것을, 없으면 새 세션을 준다. 오래 쉬었으면 복습이 먼저다.
export function sessionFor(state, minutes, now = Date.now()) {
  const s = state.session;
  const songGone = s?.steps.some(x => x.kind === 'song' && (!state.songs[x.ref] || state.songs[x.ref].deleted));
  const away = daysAway(state, now) >= AWAY_DAYS;
  const resumable = s && !s.finished && !songGone && s.steps.some(x => x.elapsed > 0 || x.rating) && (!away || s.mode === 'review');
  return resumable ? { session: s, resumed: true } : { session: buildSession(state, minutes, now), resumed: false };
}

// 평가를 상태에 반영하고, 화면에 보여 줄 한 문장을 돌려준다.
export function applyRating(state, step, rating, now = Date.now()) {
  if (step.kind === 'basic') {
    const def = exerciseById(step.ref), old = state.exercises[def.id];
    const r = rateExercise(def, old?.bpm || def.bpm, rating);
    state.exercises[def.id] = { startBpm: old?.startBpm || def.bpm, bpm: r.bpm, updatedAt: now };
    if (!r.advance) return `${def.name}: 다음에는 ${r.bpm} 속도로 합니다.`;
    state.exercises[def.id].done = true;
    const next = EXERCISES[EXERCISES.indexOf(def) + 1];
    if (next && exerciseById(state.current.exerciseId) === def) Object.assign(state.current, { exerciseId: next.id, updatedAt: now });
    return next ? `목표 속도를 채웠습니다. 다음은 '${next.name}'입니다.` : '기초 과정의 마지막 연습까지 목표 속도를 채웠습니다.';
  }
  const song = state.songs[step.ref], section = song?.sections.find(s => s.id === step.sectionId);
  if (!section) return '';
  const r = rateSection(section, !!song.videoId, rating);
  if (song.videoId) section.rate = r.rate; else section.bpm = r.bpm;
  song.updatedAt = now;
  if (!r.advance) return `${section.name}: 다음에는 ${song.videoId ? r.rate + '배속' : r.bpm + ' 속도'}로 합니다.`;
  section.mastered = true;
  const next = song.sections[song.sections.indexOf(section) + 1] || song.sections.find(s => !s.mastered);
  if (next && next !== section) { song.sectionId = next.id; return `이 구간을 익혔습니다. 다음은 '${next.name}'입니다.`; }
  return '이 곡의 구간을 모두 익혔습니다.';
}
