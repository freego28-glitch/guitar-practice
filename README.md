# 기타 10분 연습

바쁜 날에도 10분이면 이어 갈 수 있는 혼자 연습용 웹사이트입니다. 빌드 과정이 없는 HTML, CSS, JavaScript입니다.

- 실행: `npm start` 뒤 http://localhost:8080
- 규칙 테스트: `npm test`
- 브라우저 테스트: `node tests/e2e.mjs` (Playwright 필요)

## 인터넷에 올리기 (GitHub Pages)
1. 이 저장소의 Settings > General 맨 아래에서 공개(Public)로 바꿉니다. 무료 계정에서는 공개 저장소만 Pages를 쓸 수 있습니다.
2. Settings > Pages에서 Source를 `Deploy from a branch`, Branch를 `main`, 폴더를 `/ (root)`로 고르고 저장합니다.

여기까지만 해도 쓸 수 있습니다. 기록은 기기마다 따로 저장됩니다.

## 기기끼리 이어 하기 (Firebase)
1. https://console.firebase.google.com 에서 프로젝트를 만듭니다. 무료 요금제(Spark) 그대로 둡니다.
2. Authentication > Sign-in method에서 Google을 켭니다.
3. Authentication > Settings > 승인된 도메인에 `아이디.github.io`를 넣습니다.
4. Firestore Database를 프로덕션 모드로 만들고, 규칙(Rules)에 `firestore.rules` 내용을 붙여 넣어 게시합니다.
5. 프로젝트 설정 > 내 앱에서 웹 앱을 추가하고, 나온 `firebaseConfig` 값을 `js/config.js`에 넣습니다. 이 값은 비밀번호가 아닙니다. 기록은 4번의 규칙이 지킵니다.

## 저작권
연습 문제는 이 툴을 위해 새로 만들었습니다. 추천곡은 제목과 유튜브 링크만 담고 악보와 가사는 넣지 않습니다.
