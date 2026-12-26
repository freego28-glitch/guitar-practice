// 실제 브라우저로 전체 흐름을 확인한다: node tests/e2e.mjs [스크린샷 폴더]
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = createRequire(process.env.PW_FROM || import.meta.url)('playwright');
const shots = process.argv[2], type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer(async (q, r) => {
  try { const p = q.url.split('?')[0]; const f = await readFile(join(import.meta.dirname, '..', p === '/' ? 'index.html' : p)); r.setHeader('content-type', type[extname(p)] || 'text/html'); r.end(f); } catch { r.statusCode = 404; r.end(); }
}).listen(0);
const url = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });

// 유튜브 대신 쓰는 가짜 플레이어. mode=blocked면 외부 재생이 막힌 영상처럼 군다.
const fakeYT = mode => `window.YT={Player:class{constructor(el,o){window.__host=o.host;window.__p=this;this.t=0;this.r=1;this.s=2;this.o=o;this.k=setInterval(()=>{if(this.s===1)this.t+=.05*this.r*(window.__fast||1)},50);
 setTimeout(()=>${mode === 'blocked' ? 'o.events.onError({data:150})' : 'o.events.onReady()'},30)}
 set(s){this.s=s;this.o.events.onStateChange({data:s})} playVideo(){this.set(1)} pauseVideo(){this.set(2)} seekTo(t){this.t=t;(window.__seeks||=[]).push(t)} getCurrentTime(){return this.t} getPlayerState(){return this.s} setPlaybackRate(r){this.r=r} destroy(){clearInterval(this.k)}}};onYouTubeIframeAPIReady();`;

async function open(width, height, mode = 'ok', state = null) {
  const ctx = await browser.newContext({ viewport: { width, height }, permissions: ['microphone'], colorScheme: mode === 'dark' ? 'dark' : 'light' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route(/jsdelivr/, r => r.abort());
  await page.route(/youtube\.com\/iframe_api/, r => (mode === 'offline' ? r.abort() : r.fulfill({ contentType: 'text/javascript', body: fakeYT(mode) })));
  if (state) await page.addInitScript(s => { if (!localStorage.getItem('guitar-practice-v1')) localStorage.setItem('guitar-practice-v1', s); }, JSON.stringify(state));
  await page.goto(url);
  page.errors = errors;
  page.saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('guitar-practice-v1')));
  page.fit = async name => {
    await page.waitForTimeout(80);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(over <= 0, `${name} ${width}px 가로 넘침 ${over}`);
    const small = await page.evaluate(() => [...document.querySelectorAll('button')].filter(b => b.offsetParent && b.offsetHeight < 44).map(b => b.textContent));
    assert.deepEqual(small, [], name);
    if (shots) await page.screenshot({ path: `${shots}/${name}-${width}${mode === 'dark' ? '-dark' : ''}.png` });
  };
  return page;
}
const ok = text => console.log('✓', text);

for (const [w, h, mode] of [[360, 740], [820, 1180], [1280, 800], [390, 844, 'dark']]) {
  const p = await open(w, h, mode);
  await p.fit('home-empty');
  await p.click('nav >> text=내 곡'); await p.fit('songs');
  await p.click('#add button');
  assert.match(await p.textContent('#add .error'), /곡 이름/);
  await p.fill('#f-title', '<b>내 노래</b>'); await p.fill('#f-url', 'https://naver.com/x'); await p.click('#add button');
  assert.match(await p.textContent('#add .error'), /유튜브/);
  await p.fill('#f-url', 'https://youtu.be/69XVY0RMKkg?si=a'); await p.fill('#f-chords', 'G D/F# Em7 Cadd9 H'); await p.click('#add button');
  await p.waitForSelector('#sections');
  assert.equal(await p.textContent('h1'), '<b>내 노래</b>');
  await p.fill('#s-name', '전주'); await p.fill('#s-start', '0:20'); await p.fill('#s-end', '0:12'); await p.click('#sec .primary');
  assert.match(await p.textContent('#sec .error'), /뒤여야/);
  await p.evaluate(() => { __p.t = 24.5; }); await p.click('[data-mark=end]');
  assert.equal(await p.inputValue('#s-end'), '0:24.5');
  await p.click('#sec .primary'); await p.fit('song');
  assert.equal((await p.saved()).songs[Object.keys((await p.saved()).songs)[0]].sections[0].name, '전주');
  await p.click('nav >> text=기초'); await p.fit('basics');
  await p.click('nav >> text=도구'); await p.fit('tools');
  await p.click('#m-run'); await p.waitForSelector('#beats i.on'); await p.click('#mic'); await p.waitForTimeout(400);
  assert.equal(await p.textContent('#mic'), '마이크 끄기'); assert.equal(await p.textContent('#m-run'), '시작');
  await p.click('nav >> text=오늘'); await p.fit('home');
  await p.click('#go'); await p.click('#run'); await p.waitForSelector('.pattern .on', { timeout: 9000 }); await p.fit('practice-basic');
  await p.click('[data-rating=easy]'); await p.waitForSelector('#video');
  await p.click('#run'); await p.waitForTimeout(300); await p.fit('practice-song');
  // 구간 끝을 넘으면 시작으로 돌아간다
  await p.evaluate(() => { __p.t = 24.6; __seeks = []; }); await p.waitForTimeout(1200);
  assert.equal(await p.evaluate(() => __seeks[0]), 20);
  await p.click('[data-rating=okay]'); await p.waitForSelector('.done'); await p.fit('done');
  const st = await p.saved();
  assert.equal(st.exercises.c1.bpm, 65); assert.equal(st.session.finished, true); assert.equal(st.log.length, 2);
  assert.deepEqual(p.errors, []);
  ok(`전체 흐름 ${w}px ${mode || ''}`);
  await p.context().close();
}
{
  const p = await open(390, 844);
  await p.click('#go'); await p.click('#run'); await p.waitForTimeout(2600);
  await p.reload();
  const left = await p.textContent('#time');
  assert.match(left, /^4:5[78]$/);
  await p.click('.back'); await p.waitForSelector('.hero'); assert.match(await p.textContent('h1'), /이어서/); await p.fit('resume');
  assert.deepEqual(p.errors, []);
  ok('연습 중 닫아도 같은 자리: ' + left); await p.context().close();
}
{
  const p = await open(390, 844);
  await p.click('#go');
  await p.evaluate(async () => { const { store } = await import('./js/store.js'); store.state.session.steps[0].seconds = 1; });
  await p.click('#run'); await p.waitForSelector('.rate.ready');
  assert.match(await p.textContent('#ask'), /시간이 다/); await p.fit('time-up');
  await p.click('#run'); await p.waitForTimeout(700); assert.equal(await p.textContent('#run'), '잠깐 멈춤');
  ok('시간이 끝나면 묻고, 더 할 수도 있다'); await p.context().close();
}
for (const mode of ['blocked', 'offline']) {
  const p = await open(390, 844, mode);
  await p.click('nav >> text=내 곡'); await p.click('[data-rec]'); await p.waitForSelector('.video.failed');
  assert.match(await p.getAttribute('.video a', 'href'), /watch\?v=/);
  await p.click('nav >> text=오늘'); await p.click('#go'); await p.click('[data-rating=okay]'); await p.waitForSelector('.video.failed');
  await p.click('#run'); await p.waitForTimeout(1300); assert.notEqual(await p.textContent('#time'), '6:00');
  await p.fit('video-' + mode);
  assert.deepEqual(p.errors, []);
  ok('영상 재생 불가: ' + mode); await p.context().close();
}
{
  const week = { version: 1, songs: {}, exercises: {}, current: { minutes: 10 }, log: [{ id: 'x', at: Date.now() - 8 * 864e5, kind: 'basic', ref: 'e3', seconds: 600 }] };
  const p = await open(390, 844, 'ok', week);
  assert.match(await p.textContent('h1'), /가볍게/); assert.match(await p.textContent('.steps'), /기본 리듬/); await p.fit('review');
  await p.click('#skip-review'); assert.equal((await p.saved()).session.mode, 'normal');
  ok('1주일 쉬면 복습 먼저, 건너뛰기 가능'); await p.context().close();
}
{
  const p = await open(390, 844);
  await p.click('nav >> text=내 곡'); await p.fill('#f-title', '책 곡'); await p.fill('#f-page', '32쪽'); await p.click('#add button');
  await p.click('#sections a'); await p.click('#run'); await p.waitForTimeout(1200); await p.fit('book');
  await p.click('[data-rating=easy]'); await p.waitForSelector('#sections');
  assert.match(await p.textContent('#sections'), /속도 65/);
  await p.click('.edit summary'); await p.click('#del-song'); await p.click('#del-song');
  assert.doesNotMatch(await p.textContent('.two > section'), /책 곡/);
  assert.deepEqual(p.errors, []);
  ok('책으로 하는 곡, 곡 지우기'); await p.context().close();
}
{
  // 가짜 Firebase로 두 기기를 이어 본다. 실제 Firebase 연결은 설정 뒤에 따로 확인한다.
  let doc = null, version = 0;
  const device = async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }), page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.exposeFunction('dbRead', () => ({ doc, version }));
    await page.exposeFunction('dbWrite', (d, v) => { if (v !== version) return false; doc = d; version++; return true; });
    await page.route(/youtube\.com\/iframe_api/, r => r.fulfill({ contentType: 'text/javascript', body: fakeYT('ok') }));
    await page.route(/jsdelivr/, r => r.abort());
    await page.route(/js\/config\.js/, r => r.fulfill({ contentType: 'text/javascript', body: 'export const firebaseConfig = {};' }));
    await page.route(/firebasejs/, r => {
      const js = /firebase-app/.test(r.request().url()) ? 'export const initializeApp=()=>({});'
        : /auth/.test(r.request().url()) ? `const a={currentUser:null};let cb;export const getAuth=()=>a;export const onAuthStateChanged=(x,f)=>{cb=f;f(null)};export class GoogleAuthProvider{};export const signInWithPopup=async()=>{a.currentUser={uid:'u',email:'me@example.com'};cb(a.currentUser)};export const signOut=async()=>{a.currentUser=null;cb(null)};`
        : `export const getFirestore=()=>({});export const doc=()=>({});export const serverTimestamp=()=>0;const snap=d=>({data:()=>d||undefined});
           export const onSnapshot=(r,f)=>{let v=-1;const t=setInterval(async()=>{const x=await dbRead();if(x.version!==v){v=x.version;f(snap(x.doc))}},100);return()=>clearInterval(t)};
           export const runTransaction=async(db,f)=>{for(;;){const x=await dbRead();let w=null;const out=await f({get:async()=>snap(x.doc),set:(r,d)=>{w=d}});if(!w||await dbWrite(w,x.version))return out}};`;
      return r.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: js });
    });
    await page.goto(url); page.errors = errors;
    page.add = async title => { await page.click('nav >> text=내 곡'); await page.fill('#f-title', title); await page.click('#add button'); await page.waitForSelector('#sections'); };
    page.login = async () => { await page.click('nav >> text=도구'); await page.click('#in'); await page.waitForSelector('text=모든 기록이 저장'); };
    page.titles = () => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('guitar-practice-v1')).songs).filter(s => !s.deleted).map(s => s.title).sort());
    return page;
  };
  const a = await device(), b = await device();
  await a.add('휴대폰 곡'); await b.add('컴퓨터 곡');
  await a.login(); await b.login(); await a.waitForTimeout(400);
  assert.deepEqual(await a.titles(), ['컴퓨터 곡', '휴대폰 곡']); assert.deepEqual(await b.titles(), ['컴퓨터 곡', '휴대폰 곡']);
  // 유튜브 곡을 틀어도, 나갔다 와도 로그인이 유지되고 화면에 보인다
  await a.click('nav >> text=내 곡'); await a.click('[data-rec]'); await a.click('#sections a'); await a.click('#run'); await a.waitForTimeout(500);
  assert.match(await a.textContent('.practice-head [data-sync]'), /로그인됨/); assert.equal(await a.evaluate(() => __host), 'https://www.youtube.com');
  if (shots) await a.screenshot({ path: `${shots}/login-play.png` });
  await a.click('.back'); await a.waitForSelector('#sections'); assert.match(await a.textContent('#sync'), /로그인됨/);
  await a.click('.edit summary'); await a.click('#del-song'); await a.click('#del-song');
  await a.click('nav >> text=내 곡'); await a.click('text=컴퓨터 곡'); await a.click('.edit summary'); await a.click('#del-song'); await a.click('#del-song');
  await b.waitForTimeout(2200);
  assert.deepEqual(await b.titles(), ['휴대폰 곡']);
  assert.deepEqual([...a.errors, ...b.errors], []);
  ok('두 기기의 기록이 합쳐지고, 지운 곡도 함께 사라진다');
}
await browser.close(); server.close();
