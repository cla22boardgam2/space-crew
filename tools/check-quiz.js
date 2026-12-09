// 과목 문제 점검: node tools/check-quiz.js
// - 문제 파일(js/quiz/bank/*.js)의 형식, 보기 겹침, 같은 문제 두 번 쓰기를 찾아요.
// - 수학 자동 출제기를 단원마다 여러 번 돌려 보기가 4개로 잘 나오는지 확인해요.
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const ctx = { console, Math, JSON, Number, String, Set, Object, Array };
vm.createContext(ctx);
vm.runInContext("function shuffle(a){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}\nfunction escapeHtml(s){return String(s);}", ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'js/quiz/core.js'), 'utf8') + '\nthis.QUIZ_BANK = QUIZ_BANK;', ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'js/quiz/math.js'), 'utf8') + '\nthis.MathQ = MathQ;', ctx);

let problems = 0;
const warn = m => { problems++; console.log('  ⚠ ' + m); };
const dir = path.join(root, 'js/quiz/bank');
const files = fs.readdirSync(dir).filter(f => /^g[3-6]-[a-z]+\.js$/.test(f)).sort();
for (const f of files) {
  try { vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), ctx, { filename: f }); }
  catch (e) { warn(f + ': 문법 오류 ' + e.message); }
}
const seenQ = new Map();
const table = [];
for (const g of [3, 4, 5, 6]) {
  const row = { 학년: g };
  for (const sub of ['kor', 'soc', 'sci', 'eng']) {
    const list = (ctx.QUIZ_BANK[g] || {})[sub] || [];
    row[sub] = list.length;
    list.forEach((x, i) => {
      const where = 'g' + g + '-' + sub + ' #' + i;
      const opts = [x.a].concat(x.w);
      if (!x.q || !x.a) warn(where + ': 문제나 정답이 비어 있어요');
      if (x.w.length < 2 || x.w.length > 3) warn(where + ': 오답이 ' + x.w.length + '개예요 (2~3개)');
      if (new Set(opts).size !== opts.length) warn(where + ': 보기가 겹쳐요 → ' + opts.join(' / '));
      if (opts.some(o => typeof o !== 'string' || !o.trim())) warn(where + ': 빈 보기가 있어요');
      const key = sub + '|' + x.q + '|' + x.a;
      if (seenQ.has(key)) warn(where + ': 같은 문제가 또 있어요 (' + seenQ.get(key) + ')');
      else seenQ.set(key, where);
    });
  }
  table.push(row);
}
console.table(table);

for (const g of [3, 4, 5, 6]) {
  for (const fn of ctx.MathQ.MATH_GEN[g]) {
    let bad = 0, ex = '';
    for (let i = 0; i < 2000; i++) {
      let r; try { r = fn(); } catch (e) { bad++; ex = e.message; continue; }
      if (!r || r.length !== 5 || new Set(r.slice(1)).size !== 4 || r.some(s => /NaN|undefined|Infinity/.test(s))) { bad++; ex = JSON.stringify(r); }
    }
    if (bad) warn('수학 ' + g + '학년 ' + fn.name + ': ' + bad + '/2000 실패 ' + ex);
  }
}
console.log(problems ? '\n문제 ' + problems + '개를 고쳐 주세요.' : '\n✅ 이상 없어요.');
process.exitCode = problems ? 1 : 0;
