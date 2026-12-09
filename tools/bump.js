// 배포 전에 실행: 게임 코드를 파일 하나로 묶고, 버전 번호를 새로 만들어 넣는다
// 사용법: node tools/bump.js
// - js 폴더의 파일 40개쯤을 js/app.js(학생 화면), js/app-host.js(선생님 화면) 하나로 묶는다.
//   태블릿이 파일을 30번 따로 받지 않아도 되어서 처음 열 때 훨씬 가볍다.
//   ※ app.js, app-host.js 는 자동으로 만들어지는 파일이라 직접 고치지 않는다. 원래 파일을 고친 뒤 이 스크립트를 다시 실행.
// - 브라우저가 옛날 파일을 기억(캐시)하지 않도록 css·js 주소 뒤에 ?v=버전 을 붙인다.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const d = new Date();
const pad = n => String(n).padStart(2, '0');
const v = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}`;

const ROLES = ['core', 'sheriff', 'detective', 'bell', 'bomber', 'morph', 'alien', 'collector', 'medic', 'engineer', 'guardian',
  'tracker', 'captain', 'coroner', 'signaler', 'mechanic', 'invisible', 'silencer', 'cleaner', 'hacker',
  'broadcaster', 'watcher', 'runner', 'lookout', 'trapper', 'smoker', 'agitator', 'bounty', 'survivor',
  'radar', 'lawyer', 'photographer', 'locksmith', 'firefighter', 'recorder', 'analyst', 'alarm'].map(r => 'js/roles/' + r + '.js');
// 과목 문제: 공통·수학 출제기는 화면 파일에 넣고, 학년별 문제는 js/quiz-g3.js 처럼 학년마다 따로 묶어 필요할 때만 받는다
const QUIZ = ['js/quiz/core.js', 'js/quiz/math.js'];
const SUBJECT_FILES = ['kor', 'soc', 'sci', 'eng'];
const BUNDLES = {
  'js/app.js': ['js/config.js', 'js/net.js', 'js/common.js', 'js/sound.js', 'js/maps.js', ...QUIZ, 'js/quiz/play.js', 'js/tasks.js', ...ROLES, 'js/engine.js', 'js/player.js'],
  // 문제 미리 보기(quiz.html)용
  'js/app-quiz.js': ['js/common.js', ...QUIZ],
  // 직업 설명서(roles.html)용: 직업 정보만
  'js/app-roles.js': ['js/common.js', ...ROLES],
  'js/app-host.js': ['js/config.js', 'js/net.js', 'js/common.js', 'js/maps.js', 'js/quiz/core.js', ...ROLES, 'js/engine.js', 'js/host.js'],
};
for (const g of [3, 4, 5, 6]) {
  BUNDLES['js/quiz-g' + g + '.js'] = SUBJECT_FILES.map(sub => 'js/quiz/bank/g' + g + '-' + sub + '.js').filter(f => fs.existsSync(path.join(root, f)));
}
for (const out in BUNDLES) {
  // 원래 파일 대부분이 'use strict' 라서 묶은 파일 전체를 strict 로 둔다
  let code = "'use strict';\n/* 자동으로 만든 파일입니다. 직접 고치지 마세요. 원래 파일을 고친 뒤 node tools/bump.js 를 실행하세요. */\n";
  for (const f of BUNDLES[out]) {
    const src = fs.readFileSync(path.join(root, f), 'utf8');
    // 원래 파일의 'use strict' 범위나 마지막 세미콜론 누락 때문에 이어 붙인 코드가 꼬이지 않도록 줄을 띄우고 ; 로 끝낸다
    code += `\n/* ===== ${f} ===== */\n` + src + '\n;\n';
  }
  fs.writeFileSync(path.join(root, out), code);
}

for (const f of ['index.html', 'host.html', 'roles.html', 'quiz.html']) {
  const p = path.join(root, f);
  let s = fs.readFileSync(p, 'utf8');
  // css/js 주소에 ?v= 붙이기 (이미 있으면 바꾸기)
  s = s.replace(/((?:href|src)="(?:css|js)\/[^"?]+\.(?:css|js))(\?v=[^"]*)?"/g, `$1?v=${v}"`);
  // 페이지가 알고 있는 버전 번호
  if (/window\.APP_VERSION = '[^']*'/.test(s)) s = s.replace(/window\.APP_VERSION = '[^']*'/, `window.APP_VERSION = '${v}'`);
  fs.writeFileSync(p, s);
}
fs.writeFileSync(path.join(root, 'version.json'), JSON.stringify({ v }) + '\n');
const kb = f => Math.round(fs.statSync(path.join(root, f)).size / 1024);
console.log('버전', v, '| app.js', kb('js/app.js') + 'KB', '| app-host.js', kb('js/app-host.js') + 'KB');
