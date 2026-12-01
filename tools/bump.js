// 배포 전에 실행: 버전 번호를 새로 만들어 index.html, host.html, version.json 에 넣는다
// 사용법: node tools/bump.js
// 브라우저가 옛날 파일을 기억(캐시)하지 않도록 css·js 주소 뒤에 ?v=버전 을 붙인다.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const d = new Date();
const pad = n => String(n).padStart(2, '0');
const v = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}`;

for (const f of ['index.html', 'host.html']) {
  const p = path.join(root, f);
  let s = fs.readFileSync(p, 'utf8');
  // css/js 주소에 ?v= 붙이기 (이미 있으면 바꾸기)
  s = s.replace(/((?:href|src)="(?:css|js)\/[^"?]+\.(?:css|js))(\?v=[^"]*)?"/g, `$1?v=${v}"`);
  // 페이지가 알고 있는 버전 번호
  if (/window\.APP_VERSION = '[^']*'/.test(s)) s = s.replace(/window\.APP_VERSION = '[^']*'/, `window.APP_VERSION = '${v}'`);
  else s = s.replace('<script src="js/config.js', `<script>window.APP_VERSION = '${v}';</script>\n<script src="js/config.js`);
  fs.writeFileSync(p, s);
}
fs.writeFileSync(path.join(root, 'version.json'), JSON.stringify({ v }) + '\n');
console.log('버전', v);
