import { store } from '../store.js';
import { STAGES, EXERCISES } from '../basics.js';
import { currentExercise } from '../session.js';
import { esc } from '../ui.js';

export function basics(root) {
  const st = store.state, now = currentExercise(st).def.id;
  root.innerHTML = `<div class="wrap page"><h1>기초</h1><p class="lead">순서대로 해도 되고, 원하는 곳부터 해도 됩니다. 고른 연습이 오늘의 10분에도 들어갑니다.</p>
    <div class="stages">${STAGES.map((s, i) => `<section><h2><span>${i + 1}</span>${esc(s.name)}</h2><ul class="list">${EXERCISES.filter(e => e.stage === s.id).map(e => {
      const x = st.exercises[e.id], bpm = x?.bpm || e.bpm;
      return `<li><a href="#/basics/${e.id}" class="${e.id === now ? 'now' : ''}"><b>${esc(e.name)}</b><small>${x?.done ? '목표를 채웠어요' : e.id === now ? '지금 하는 연습' : e.chords.join(', ')}</small><span class="speed">${bpm}<i>/${e.target}</i></span></a></li>`;
    }).join('')}</ul></section>`).join('')}</div></div>`;
  return { refresh: () => basics(root) };
}
