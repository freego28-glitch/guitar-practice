import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, normalize, mergeStates, addLog, stats, DAY } from '../js/state.js';
import { applyRating, buildSession, sessionFor, rateExercise, rateSection, daysAway } from '../js/session.js';
import { EXERCISES, STAGES, exerciseById } from '../js/basics.js';
import { OPEN, INTERVALS, parseChord, parseChords, chordShape, chordSvg, shapeNotes, shapeMidi } from '../js/chords.js';
import { STRINGS, detectPitch, nearestString } from '../js/pitch.js';
import { parseVideoId, parseTime, formatTime, checkRange } from '../js/youtube.js';

const NOW = Date.UTC(2026, 11, 26);
const withSong = (st = emptyState()) => {
  st.songs.a = { id: 'a', title: '곡', videoId: '69XVY0RMKkg', sections: [{ id: 'p', name: '전주', rate: 0.5 }], sectionId: 'p', updatedAt: 1 };
  return st;
};
const log = (id, at, more = {}) => ({ id, at, kind: 'basic', ref: 'c2', seconds: 60, rating: null, ...more });

test('10분은 기초 4분과 내 곡 6분', () => {
  const s = buildSession(withSong(), 10, NOW);
  assert.deepEqual(s.steps.map(x => [x.kind, x.seconds]), [['basic', 240], ['song', 360]]);
});
test('5분과 20분도 합이 맞고, 곡이 없으면 기초로 채운다', () => {
  for (const m of [5, 10, 20]) for (const st of [emptyState(), withSong()])
    assert.equal(buildSession(st, m, NOW).steps.reduce((t, x) => t + x.seconds, 0), m * 60);
});
test('6일은 평소대로, 7일부터 5분 복습', () => {
  const st = withSong();
  st.log = [log('1', NOW - 6 * DAY)];
  assert.equal(buildSession(st, 10, NOW).mode, 'normal');
  st.log = [log('1', NOW - 7 * DAY)];
  const s = buildSession(st, 10, NOW);
  assert.equal(s.mode, 'review');
  assert.equal(s.steps[0].ref, 'c2');
  assert.equal(s.steps.reduce((t, x) => t + x.seconds, 0), 300);
  assert.equal(daysAway(emptyState(), NOW), 0);
});
test('하던 세션은 같은 자리에서 이어지고, 오래 쉬었거나 곡을 지웠으면 새로 만든다', () => {
  const st = withSong();
  st.log = [log('1', NOW - DAY)];
  st.session = buildSession(st, 10, NOW);
  st.session.index = 1; st.session.steps[1].elapsed = 100;
  assert.equal(sessionFor(st, 10, NOW).session.steps[1].elapsed, 100);
  st.log = [log('1', NOW - 8 * DAY)];
  assert.equal(sessionFor(st, 10, NOW).session.mode, 'review');
  st.log = [log('1', NOW)];
  st.songs.a.deleted = true;
  assert.equal(sessionFor(st, 10, NOW).resumed, false);
});
test('평가가 속도를 바꾼다', () => {
  const d = exerciseById('c1');
  assert.deepEqual(rateExercise(d, 60, 'hard'), { bpm: 55, advance: false });
  assert.deepEqual(rateExercise(d, 60, 'okay'), { bpm: 60, advance: false });
  assert.deepEqual(rateExercise(d, 60, 'easy'), { bpm: 65, advance: false });
  assert.equal(rateExercise(d, 90, 'easy').advance, true);
  assert.equal(rateExercise(d, 40, 'hard').bpm, 40);
  assert.equal(rateSection({ rate: 0.75 }, true, 'hard').rate, 0.5);
  assert.equal(rateSection({ rate: 0.75 }, true, 'easy').rate, 1);
  assert.equal(rateSection({ rate: 1 }, true, 'easy').advance, true);
  assert.equal(rateSection({ bpm: 60, targetBpm: 90 }, false, 'easy').bpm, 65);
});

test('두 기기의 기록이 합쳐져도 사라지지 않고 지운 곡은 되살아나지 않는다', () => {
  const a = withSong(), b = withSong();
  a.log = [log('1', 1), log('2', 2)]; b.log = [log('2', 2), log('3', 3)];
  a.songs.a = { ...a.songs.a, deleted: true, updatedAt: 9 };
  b.songs.z = { id: 'z', title: '새 곡', sections: [], updatedAt: 5 };
  for (const m of [mergeStates(a, b), mergeStates(b, a)]) {
    assert.deepEqual(m.log.map(e => e.id), ['1', '2', '3']);
    assert.equal(m.songs.a.deleted, true);
    assert.equal(m.songs.z.title, '새 곡');
  }
});
test('깨진 저장 값도 열린다', () => {
  for (const bad of [null, 3, 'x', { songs: [], log: {}, session: { steps: 1 } }]) assert.deepEqual(normalize(bad), emptyState());
});
test('통계', () => {
  const st = emptyState();
  addLog(st, { kind: 'basic', ref: 'c1', seconds: 0.4 });
  assert.equal(st.log.length, 0);
  st.log = [log('1', NOW - 8 * DAY, { seconds: 600 }), log('2', NOW - DAY, { seconds: 300 })];
  st.exercises.c1 = { startBpm: 60, bpm: 75 };
  assert.deepEqual(stats(st, NOW), { totalMinutes: 15, weekMinutes: 5, faster: [{ id: 'c1', from: 60, to: 75 }] });
});

test('기초 연습 데이터가 온전하다', () => {
  for (const s of STAGES) assert.ok(EXERCISES.some(e => e.stage === s.id));
  for (const e of EXERCISES) {
    assert.equal(e.pattern.length, 16, e.id);
    assert.ok(e.pattern.every(p => /^([DUXB]!?|[1-6]|-)$/.test(p)), e.id);
    assert.ok(e.chords.every(chordShape), e.id);
    assert.ok(e.bpm < e.target);
  }
  assert.equal(new Set(EXERCISES.map(e => e.id)).size, EXERCISES.length);
});
test('모든 코드 모양이 그 코드의 음만 내고 필요한 음을 갖는다', () => {
  const roots = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const names = [...Object.keys(OPEN), ...roots.flatMap(r => ['', 'm', '7', 'm7', 'maj7', 'sus4'].map(q => r + q))];
  for (const n of names) {
    const c = parseChord(n), want = INTERVALS[c.quality].map(i => (c.rootIndex + i) % 12).sort((a, b) => a - b);
    const shape = chordShape(n);
    const got = shapeNotes(shape), fifth = (c.rootIndex + 7) % 12;
    // 세븐스 코드는 5도를 생략해 잡는 모양이 표준이다(C7 x32310).
    if (/7/.test(c.quality) && !got.includes(fifth)) want.splice(want.indexOf(fifth), 1);
    assert.deepEqual(got, want, n);
    assert.equal(shapeMidi(shape).find(m => m !== null) % 12, c.rootIndex, n + ' 베이스');
    const p = shape.filter(x => x > 0);
    assert.ok(Math.max(...p) - Math.min(...p) <= 3, n);
  }
});
test('코드 글자 읽기', () => {
  assert.deepEqual(parseChords('G - D | Em, C'), ['G', 'D', 'Em', 'C']);
  assert.deepEqual(chordShape('Bb'), chordShape('A#'));
  assert.deepEqual(chordShape('Em/D'), chordShape('Em'));
  for (const [n, bass] of [['D/F#', 6], ['G/B', 11], ['C/G', 7], ['Am/G', 7]]) assert.equal(shapeMidi(chordShape(n)).find(m => m !== null) % 12, bass, n);
  assert.equal(chordShape('<b>'), null);
  assert.equal(chordSvg('H'), '');
});

test('튜너가 여섯 줄을 배음이 섞여도 1센트 안팎으로 찾는다', () => {
  for (const rate of [44100, 48000]) for (const s of STRINGS) {
    const hz = s.hz * 2 ** (12 / 1200);
    const buf = Float32Array.from({ length: 4096 }, (_, i) => [0.1, 0.12, 0.06, 0.03].reduce((v, a, k) => v + a * Math.sin((2 * Math.PI * hz * (k + 1) * i) / rate + k), 0));
    const got = nearestString(detectPitch(buf, rate));
    assert.equal(got.n, s.n);
    assert.ok(Math.abs(got.cents - 12) < 2, `${s.n}: ${got.cents}`);
  }
  assert.equal(detectPitch(new Float32Array(4096), 48000), null);
});

test('유튜브 주소와 시간', () => {
  const id = '69XVY0RMKkg';
  for (const u of [`https://www.youtube.com/watch?v=${id}&t=3s`, `https://youtu.be/${id}?si=x`, `https://m.youtube.com/watch?app=m&v=${id}`, `https://youtube.com/shorts/${id}`, `youtu.be/${id}`])
    assert.equal(parseVideoId(u), id, u);
  for (const u of ['', '노래', `https://evil.com/watch?v=${id}`, 'https://youtu.be/짧']) assert.equal(parseVideoId(u), null, u);
  assert.equal(parseTime('1:05'), 65);
  assert.equal(parseTime('62.5'), 62.5);
  assert.equal(parseTime('1:02:03'), 3723);
  assert.equal(parseTime('1:75'), null);
  assert.equal(parseTime('가'), null);
  assert.equal(formatTime(65.5), '1:05.5');
  assert.equal(formatTime(59.97), '1:00');
  assert.match(checkRange(10, 5), /끝/);
  assert.match(checkRange(null, 5), /시작/);
  assert.equal(checkRange(5, 10), '');
});

test('평가가 다음 연습에 반영된다', () => {
  const st = withSong();
  st.songs.a.sections.push({ id: 'q', name: '후주', rate: 0.5 });
  applyRating(st, { kind: 'basic', ref: 'c1' }, 'easy', NOW);
  assert.deepEqual(st.exercises.c1, { startBpm: 60, bpm: 65, updatedAt: NOW });
  st.exercises.c1.bpm = 90;
  applyRating(st, { kind: 'basic', ref: 'c1' }, 'easy', NOW);
  assert.equal(st.current.exerciseId, 'c2');
  applyRating(st, { kind: 'song', ref: 'a', sectionId: 'p' }, 'easy', NOW);
  assert.equal(st.songs.a.sections[0].rate, 0.75);
  st.songs.a.sections[0].rate = 1;
  applyRating(st, { kind: 'song', ref: 'a', sectionId: 'p' }, 'easy', NOW);
  assert.equal(st.songs.a.sectionId, 'q');
  assert.equal(st.songs.a.sections[0].mastered, true);
});
test('같은 연습의 기록은 하나로 늘어난다', () => {
  const st = emptyState();
  addLog(st, { id: 's', kind: 'basic', ref: 'c1', seconds: 5 });
  addLog(st, { id: 's', kind: 'basic', ref: 'c1', seconds: 9, rating: 'easy' });
  assert.equal(st.log.length, 1);
  assert.equal(st.log[0].seconds, 9);
});
