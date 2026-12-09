/* 과목 문제 미션: 수학 문제 자동 출제 (2022 개정 교육과정 학년별 단원)
 * makeMathQuestion(학년) → ['문제', '정답', '오답1', '오답2', '오답3']
 * 숫자를 그때그때 바꿔서 만들기 때문에 같은 문제가 거의 다시 나오지 않아요.
 * 단원을 더하려면 MATH_GEN[학년] 목록에 함수를 하나 추가하세요.
 */
'use strict';

const MathQ = (function () {
  const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
  const lcm = (a, b) => a / gcd(a, b) * b;
  // 큰 수는 쉼표
  const N = n => (Math.abs(n) >= 10000 ? n.toLocaleString('en-US') : String(n));
  // 소수: 끝의 0 지우기
  const D = (n, p) => String(parseFloat(Number(n).toFixed(p == null ? 4 : p)));
  // 분수 (기약분수로, 1보다 크면 대분수)
  function F(n, d) {
    if (d < 0) { n = -n; d = -d; }
    const g = gcd(n, d); n /= g; d /= g;
    return Fraw(n, d);
  }
  // 분수 (약분하지 않음, 1보다 크면 대분수) - 4학년용
  function Fraw(n, d) {
    if (n % d === 0) return String(n / d);
    if (n > d) return Math.floor(n / d) + '[' + (n % d) + '/' + d + ']';
    return '[' + n + '/' + d + ']';
  }

  // 정답 + 오답 후보 → 문제 한 줄. 겹치거나 모자라면 숫자를 바꿔서 채운다
  function Q(q, ans, cands, fill) {
    ans = String(ans);
    const out = [];
    for (const c of cands) {
      const s = String(c);
      if (s && s !== ans && !out.includes(s) && !/NaN|undefined|Infinity/.test(s) && !/^-/.test(s)) out.push(s);
      if (out.length === 3) break;
    }
    let k = 1;
    while (out.length < 3 && k < 50) {
      const s = String(fill ? fill(k) : (Number(ans) + k * (k % 2 ? 1 : -1)));
      if (s !== ans && !out.includes(s) && !/^-|NaN/.test(s)) out.push(s);
      k++;
    }
    return [q, ans].concat(out);
  }
  const nearN = (a, steps) => steps.map(s => a + s).filter(x => x > 0);
  // 분모 d와 서로소인 분자 (문제 속 분수는 기약분수로)
  /* 받침 여부: 숫자는 읽는 소리(일·이·삼…, 0으로 끝나면 십·백·천), 분수 [n/d]는 'd분의 n'이라 분자로 판단 */
  function bat(x) {
    x = String(x).trim();
    const fr = x.match(/\[(\d+)\/\d+\]$/); if (fr) x = fr[1];
    const c = x[x.length - 1];
    if (/[0-9]/.test(c)) return c === '0' || '13678'.includes(c);
    const k = c.charCodeAt(0);
    return k >= 0xAC00 && k <= 0xD7A3 && (k - 0xAC00) % 28 !== 0;
  }
  const J = (x, withBat, noBat) => x + (bat(x) ? withBat : noBat);
  function coN(d) { for (let i = 0; i < 30; i++) { const n = R(1, d - 1); if (gcd(n, d) === 1) return n; } return 1; }

  /* ---------- 3학년 ---------- */
  const G3 = [
    function add3() {
      const a = R(125, 789), b = R(112, 699), s = a + b;
      return Q(a + ' + ' + b + ' = ?', s, nearN(s, [-100, 10, -10, 100, 1]));
    },
    function sub3() {
      const a = R(400, 980), b = R(115, a - 50), s = a - b;
      return Q(a + ' − ' + b + ' = ?', s, nearN(s, [10, -10, 100, -100, 2]));
    },
    function mul21() {
      const a = R(12, 98), b = R(3, 9), s = a * b;
      return Q(a + ' × ' + b + ' = ?', s, nearN(s, [b, -b, 10, -10, 1]));
    },
    function mul31() {
      const a = R(112, 489), b = R(2, 7), s = a * b;
      return Q(a + ' × ' + b + ' = ?', s, nearN(s, [100, -100, 10, -10, b]));
    },
    function mul22() {
      const a = R(12, 49), b = R(11, 39), s = a * b;
      return Q(a + ' × ' + b + ' = ?', s, nearN(s, [a, -a, 10, -10, b]));
    },
    function divBasic() {
      const b = R(2, 9), q = R(2, 9), a = b * q;
      return Q(a + ' ÷ ' + b + ' = ?', q, [q + 1, q - 1, q + 2, b]);
    },
    function divRem() {
      const b = R(3, 9), q = R(4, 12), r = R(1, b - 1), a = b * q + r;
      const f = (x, y) => x + ' … ' + y;
      return Q(a + ' ÷ ' + b + '의 몫과 나머지는? (몫 … 나머지)', f(q, r), [f(q - 1, r + b), f(q + 1, r), f(q, r + 1), f(q - 1, r)], k => f(q + k, r));
    },
    function lengthMm() {
      const c = R(2, 15), m = R(1, 9);
      return Q(c + 'cm ' + m + 'mm는 몇 mm일까요?', (c * 10 + m) + 'mm', [(c + m) + 'mm', (c * 100 + m) + 'mm', (c * 10 + m + 10) + 'mm', (c * 10 - m) + 'mm']);
    },
    function lengthKm() {
      const k = R(1, 9), m = R(105, 950);
      return Q(k + 'km ' + m + 'm는 몇 m일까요?', (k * 1000 + m) + 'm', [(k * 100 + m) + 'm', (k * 10000 + m) + 'm', (k * 1000 + m + 100) + 'm', (k + m) + 'm']);
    },
    function kmToM() {
      const m = R(1, 9) * 1000 + R(1, 9) * 100 + R(0, 9) * 10;
      const f = (a, b) => a + 'km ' + b + 'm';
      const k = Math.floor(m / 1000), r = m % 1000;
      return Q(m + 'm는 몇 km 몇 m일까요?', f(k, r), [f(k + 1, r), f(Math.floor(m / 100), m % 100), f(k, r + 100), f(k - 1, r)], j => f(k, r + j * 10));
    },
    function timeAdd() {
      const h1 = R(1, 4), m1 = R(15, 55), h2 = R(1, 3), m2 = R(15, 55);
      let tm = m1 + m2, th = h1 + h2; if (tm >= 60) { tm -= 60; th += 1; }
      const f = (h, m) => h + '시간 ' + m + '분';
      return Q(f(h1, m1) + ' + ' + f(h2, m2) + ' = ?', f(th, tm), [f(th - 1, tm), f(th, (tm + 20) % 60), f(th + 1, tm), f(th, (tm + 10) % 60)], k => f(th, (tm + k * 5) % 60));
    },
    function timeSec() {
      const m = R(2, 9), s = R(5, 55);
      return Q(m + '분 ' + s + '초는 몇 초일까요?', (m * 60 + s) + '초', [(m * 100 + s) + '초', (m * 10 + s) + '초', (m * 60 + s + 60) + '초', (m * 60 - s) + '초']);
    },
    function unitFracBig() {
      const ds = shuffle([2, 3, 4, 5, 6, 7, 8, 9, 10, 12]).slice(0, 4);
      const min = Math.min(...ds);
      return Q('다음 중 가장 큰 분수는?', '[1/' + min + ']', ds.filter(d => d !== min).map(d => '[1/' + d + ']'));
    },
    function fracOfWhole() {
      const d = R(2, 6), n = R(1, d - 1), k = R(2, 6), w = d * k;
      return Q(w + '의 ' + J('[' + n + '/' + d + ']', '은', '는') + ' 얼마일까요?', n * k, [k, w - n * k, n * k + 1, d * n]);
    },
    function decimalCount() {
      const n = R(11, 49);
      return Q('0.1이 ' + n + '개인 수는?', D(n / 10), [D(n / 100), String(n), D(n / 10 + 1), D(n / 10 + 0.1)]);
    },
    function decimalBig() {
      const a = R(10, 99) / 10;
      const c = shuffle([a, a + 0.3, a - 0.2, a + 1.1].map(x => D(x, 1)));
      const max = c.reduce((p, x) => (Number(x) > Number(p) ? x : p));
      return Q('다음 중 가장 큰 소수는?', max, c.filter(x => x !== max));
    },
    function circle() {
      const r = R(3, 15);
      return pick([
        () => Q('반지름이 ' + r + 'cm인 원의 지름은?', (r * 2) + 'cm', [r + 'cm', (r * 3) + 'cm', (r + 2) + 'cm']),
        () => Q('지름이 ' + (r * 2) + 'cm인 원의 반지름은?', r + 'cm', [(r * 2) + 'cm', (r * 4) + 'cm', (r + 1) + 'cm']),
      ])();
    },
    function liter() {
      const l = R(1, 9), ml = R(105, 950);
      return Q(l + 'L ' + ml + 'mL는 몇 mL일까요?', (l * 1000 + ml) + 'mL', [(l * 100 + ml) + 'mL', (l + ml) + 'mL', (l * 1000 + ml + 100) + 'mL', (l * 10000 + ml) + 'mL']);
    },
    function weightAdd() {
      const a = R(1, 5), b = R(200, 800), c = R(1, 4), d = R(300, 900);
      let g = b + d, k = a + c; if (g >= 1000) { g -= 1000; k += 1; }
      const f = (x, y) => x + 'kg ' + y + 'g';
      return Q(f(a, b) + ' + ' + f(c, d) + ' = ?', f(k, g), [f(k, (g + 200) % 1000), f(k + 1, g), f(k - 1, g), f(k, (g + 100) % 1000)], j => f(k, (g + j * 10) % 1000));
    },
    function squarePeri() {
      const s = R(3, 15);
      return Q('한 변이 ' + s + 'cm인 정사각형의 네 변의 길이의 합은?', (s * 4) + 'cm', [(s * 2) + 'cm', (s * 3) + 'cm', (s * s) + 'cm', (s * 4 + 4) + 'cm']);
    },
  ];

  /* ---------- 4학년 ---------- */
  const PLACE = [[1e7, '천만'], [1e6, '백만'], [1e5, '십만'], [1e4, '만'], [1e3, '천'], [100, '백']];
  const G4 = [
    function placeValue() {
      const digits = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 8);
      const n = Number(digits.join(''));
      const i = R(0, 5), [pv] = PLACE[i], dg = Number(String(n)[8 - String(pv).length]);
      const val = dg * pv;
      return Q(N(n) + '에서 숫자 ' + J(dg, '이', '가') + ' 나타내는 값은?', N(val), [N(val * 10), N(val / 10), N(val * 100), N(dg)]);
    },
    function bigCount() {
      const a = R(2, 9), b = R(1, 9), c = R(1, 9);
      const n = a * 10000 + b * 1000 + c * 100;
      return Q('10000이 ' + a + '개, 1000이 ' + b + '개, 100이 ' + c + '개인 수는?', N(n), [N(a * 1000 + b * 100 + c * 10), N(a * 100000 + b * 1000 + c * 100), N(a * 10000 + b * 100 + c * 1000), N(n + 10000)]);
    },
    function eok() {
      const a = R(2, 9), b = R(1000, 9999);
      const f = (x, y) => x + '억 ' + y + '만';
      return Q('1억이 ' + a + '개, 1만이 ' + b + '개인 수를 읽으면?', f(a, b), [f(b, a), f(a * 10, b), a + '조 ' + b + '억', f(a, b * 10)], k => f(a + k, b));
    },
    function triAngle() {
      const a = R(30, 80), b = R(25, 150 - a), c = 180 - a - b;
      return Q('삼각형의 두 각이 ' + a + '°, ' + b + '°일 때 나머지 한 각은?', c + '°', [(360 - a - b) + '°', (c + 10) + '°', (a + b) + '°', (c - 10) + '°']);
    },
    function quadAngle() {
      const a = R(70, 110), b = R(60, 120), c = R(60, 120), d = 360 - a - b - c;
      if (d < 40 || d > 170) return quadAngle();
      return Q('사각형의 세 각이 ' + a + '°, ' + b + '°, ' + c + '°일 때 나머지 한 각은?', d + '°', [(d + 10) + '°', (d - 10) + '°', (540 - a - b - c) + '°', (d + 20) + '°']);
    },
    function angleCalc() {
      const a = R(95, 170), b = R(25, 85);
      return pick([
        () => Q(a + '° − ' + b + '° = ?', (a - b) + '°', nearN(a - b, [10, -10, 1, 20]).map(x => x + '°')),
        () => Q(a + '° + ' + b + '° = ?', (a + b) + '°', nearN(a + b, [10, -10, 1, 20]).map(x => x + '°')),
      ])();
    },
    function mul32() {
      const a = R(125, 789), b = R(12, 58), s = a * b;
      return Q(a + ' × ' + b + ' = ?', N(s), nearN(s, [a, -a, 100, -1000, 10]).map(N));
    },
    function div32() {
      const b = R(12, 45), q = R(6, 29), a = b * q;
      return Q(a + ' ÷ ' + b + ' = ?', q, [q + 1, q - 1, q + 10, q * 10]);
    },
    function div32rem() {
      const b = R(13, 42), q = R(5, 24), r = R(1, b - 1), a = b * q + r;
      const f = (x, y) => x + ' … ' + y;
      return Q(a + ' ÷ ' + b + '의 몫과 나머지는? (몫 … 나머지)', f(q, r), [f(q - 1, r + b), f(q + 1, r), f(q, r + 1), f(q, b - r)], k => f(q + k, r));
    },
    function fracAddSame() {
      const d = R(5, 12), a = R(1, d - 1), b = R(1, d - 1);
      return Q('[' + a + '/' + d + '] + [' + b + '/' + d + '] = ?', Fraw(a + b, d), ['[' + (a + b) + '/' + (d * 2) + ']', Fraw(a + b + 1, d), Fraw(Math.abs(a - b) || 1, d), '[' + (a * b) + '/' + d + ']']);
    },
    function fracSubMixed() {
      const d = R(4, 11), w1 = R(3, 6), n1 = R(1, d - 2), w2 = R(1, w1 - 1), n2 = R(n1 + 1, d - 1);
      const tot = (w1 * d + n1) - (w2 * d + n2);
      const ans = Fraw(tot, d);
      return Q(w1 + '[' + n1 + '/' + d + '] − ' + w2 + '[' + n2 + '/' + d + '] = ?', ans,
        [(w1 - w2) + '[' + (n2 - n1) + '/' + d + ']', Fraw(tot + d, d), Fraw(tot - 1, d), Fraw(tot + 1, d)], k => Fraw(tot + k * 2, d));
    },
    function decAdd() {
      const a = R(105, 899) / 100, b = R(105, 699) / 100;
      return pick([
        () => Q(D(a, 2) + ' + ' + D(b, 2) + ' = ?', D(a + b, 2), [D(a + b + 0.1, 2), D(a + b - 1, 2), D(a + b + 1, 2), D(a + b - 0.01, 2)]),
        () => { const x = Math.max(a, b) + 1, y = Math.min(a, b); return Q(D(x, 2) + ' − ' + D(y, 2) + ' = ?', D(x - y, 2), [D(x - y + 0.1, 2), D(x - y - 0.1, 2), D(x - y + 1, 2), D(x - y + 0.01, 2)]); },
      ])();
    },
    function pattern() {
      const st = R(2, 30);
      return pick([
        () => { const d = R(3, 15), s = [0, 1, 2, 3].map(i => st + d * i), n = st + d * 4; return Q('규칙에 맞게 □에 알맞은 수는? ' + s.join(', ') + ', □', n, [n + 1, n - d + 1, n + d, n - 1]); },
        () => { const r = pick([2, 3]), a = R(1, 5), s = [0, 1, 2, 3].map(i => a * Math.pow(r, i)), n = a * Math.pow(r, 4); return Q('규칙에 맞게 □에 알맞은 수는? ' + s.join(', ') + ', □', n, [n + r, s[3] + (s[3] - s[2]), n * r, n - a]); },
      ])();
    },
    function diagonals() {
      const shapes = [[4, '사각형'], [5, '오각형'], [6, '육각형'], [7, '칠각형'], [8, '팔각형']];
      const [n, name] = pick(shapes), d = n * (n - 3) / 2;
      return Q(name + '의 대각선은 모두 몇 개일까요?', d + '개', [n + '개', (n * (n - 3)) + '개', (d + 1) + '개', (n - 3) + '개']);
    },
    function triType() {
      const kind = pick(['acute', 'right', 'obtuse']);
      let a, b, c;
      if (kind === 'right') { a = 90; b = R(25, 40); c = 90 - b; }
      else if (kind === 'obtuse') { a = R(100, 140); b = R(15, 180 - a - 15); c = 180 - a - b; }
      else { a = R(65, 85); b = R(50, 80); c = 180 - a - b; if (c >= 90 || c <= 20) return triType(); }
      if (a === b || b === c || a === c) return triType();
      const name = { acute: '예각삼각형', right: '직각삼각형', obtuse: '둔각삼각형' }[kind];
      return Q('세 각이 ' + a + '°, ' + b + '°, ' + c + '°인 삼각형은 무엇일까요?', name, ['예각삼각형', '직각삼각형', '둔각삼각형', '정삼각형'].filter(x => x !== name));
    },
    function eqTri() {
      const s = R(4, 19);
      return pick([
        () => Q('한 변이 ' + s + 'cm인 정삼각형의 세 변의 길이의 합은?', (s * 3) + 'cm', [(s * 2) + 'cm', (s * 4) + 'cm', (s * 3 + 3) + 'cm']),
        () => Q('세 변의 길이의 합이 ' + (s * 3) + 'cm인 정삼각형의 한 변은?', s + 'cm', [(s * 3) + 'cm', (s + 3) + 'cm', (s - 1) + 'cm']),
      ])();
    },
  ];

  /* ---------- 5학년 ---------- */
  function divisors(n) { const o = []; for (let i = 1; i <= n; i++) if (n % i === 0) o.push(i); return o; }
  const G5 = [
    function mixedCalc() {
      const a = R(20, 60), b = R(2, 6), c = R(2, 9), d = R(1, 15);
      if (a - b * c < 0) return mixedCalc();
      const ans = a - b * c + d, wrong = (a - b) * c + d;
      return Q(a + ' − ' + b + ' × ' + c + ' + ' + d + ' = ?', ans, [wrong, a - b * (c + d), ans + 2, ans - 10]);
    },
    function parenCalc() {
      const c = R(2, 6), q = R(3, 9), sum = c * q, a = R(1, sum - 1), b = sum - a, e = R(2, 5);
      const ans = q * e;
      return Q('(' + a + ' + ' + b + ') ÷ ' + c + ' × ' + e + ' = ?', ans, [ans + e, ans + q, Math.max(1, ans - q), q, sum]);
    },
    function divisorCount() {
      const n = pick([12, 16, 18, 20, 24, 28, 30, 32, 36, 40, 42, 45, 48]);
      const k = divisors(n).length;
      return Q(n + '의 약수는 모두 몇 개일까요?', k + '개', [(k - 1) + '개', (k + 1) + '개', (k + 2) + '개', (k - 2) + '개']);
    },
    function notDivisor() {
      const n = pick([18, 20, 24, 30, 36, 40, 42, 48]);
      const ds = divisors(n).filter(x => x > 1 && x < n);
      const non = [];
      for (let i = 2; i < n; i++) if (n % i) non.push(i);
      const ans = pick(non.filter(x => x < 20));
      return Q('다음 중 ' + n + '의 약수가 아닌 것은?', ans, shuffle(ds));
    },
    function gcdQ() {
      const g = R(2, 9), a = g * R(2, 6), b = g * R(2, 7);
      const G = gcd(a, b);
      if (a === b) return gcdQ();
      return Q(J(a, '과', '와') + ' ' + b + '의 최대공약수는?', G, [lcm(a, b), G * 2, Math.max(1, G - 1), G + 2]);
    },
    function lcmQ() {
      const a = R(3, 12), b = R(4, 15);
      if (a === b || a % b === 0 || b % a === 0) return lcmQ();
      const L = lcm(a, b);
      return Q(J(a, '과', '와') + ' ' + b + '의 최소공배수는?', L, [a * b === L ? L + a : a * b, gcd(a, b) === 1 ? L * 2 : gcd(a, b), L + b, L - a]);
    },
    function reduceF() {
      const d0 = R(3, 9), n0 = R(1, d0 - 1); if (gcd(n0, d0) !== 1) return reduceF();
      const k = R(2, 6), n = n0 * k, d = d0 * k;
      return Q(J('[' + n + '/' + d + ']', '을', '를') + ' 기약분수로 나타내면?', '[' + n0 + '/' + d0 + ']', ['[' + (n / 2 === Math.floor(n / 2) && d % 2 === 0 && k !== 2 ? n / 2 + '/' + d / 2 : (n0 + 1) + '/' + d0) + ']', '[' + d0 + '/' + n0 + ']', '[' + n0 + '/' + (d0 + 1) + ']', '[' + (n0 + k) + '/' + (d0 + k) + ']']);
    },
    function fracAddDiff() {
      const d1 = R(2, 8), d2 = R(3, 9); if (d1 === d2) return fracAddDiff();
      const n1 = coN(d1), n2 = coN(d2);
      const sub = Math.random() < 0.5 && n1 * d2 > n2 * d1;
      const N2 = sub ? n1 * d2 - n2 * d1 : n1 * d2 + n2 * d1, D2 = d1 * d2;
      const op = sub ? ' − ' : ' + ';
      return Q('[' + n1 + '/' + d1 + ']' + op + '[' + n2 + '/' + d2 + '] = ?', F(N2, D2),
        [F(sub ? Math.abs(n1 - n2) || 1 : n1 + n2, d1 + d2), F(N2 + 1, D2), F(N2, D2 * 2), F(sub ? N2 + d1 : Math.max(1, N2 - d1), D2)], k => F(N2 + k, D2));
    },
    function rectArea() {
      const w = R(4, 15), h = R(3, 12);
      return pick([
        () => Q('가로 ' + w + 'cm, 세로 ' + h + 'cm인 직사각형의 넓이는?', (w * h) + 'cm²', [(2 * (w + h)) + 'cm²', (w + h) + 'cm²', (w * h + w) + 'cm²', (w * h - h) + 'cm²', (w * h + 10) + 'cm²']),
        () => Q('가로 ' + w + 'cm, 세로 ' + h + 'cm인 직사각형의 둘레는?', (2 * (w + h)) + 'cm', [(w * h) + 'cm', (w + h) + 'cm', (2 * (w + h) + 2) + 'cm', (2 * w + h) + 'cm', (2 * (w + h) - 2) + 'cm']),
        () => Q('밑변 ' + w + 'cm, 높이 ' + h + 'cm인 평행사변형의 넓이는?', (w * h) + 'cm²', [(w * h / 2) + 'cm²', (2 * (w + h)) + 'cm²', (w * h + h) + 'cm²', (w * h + 10) + 'cm²']),
      ])();
    },
    function triArea() {
      const b = R(3, 14) * 2, h = R(3, 12);
      return pick([
        () => Q('밑변 ' + b + 'cm, 높이 ' + h + 'cm인 삼각형의 넓이는?', (b * h / 2) + 'cm²', [(b * h) + 'cm²', (b + h) + 'cm²', (b * h / 2 + h) + 'cm²', (b * h / 2 + 10) + 'cm²', (b * h * 2) + 'cm²']),
        () => { const t = R(3, 10); return Q('윗변 ' + t + 'cm, 아랫변 ' + b + 'cm, 높이 ' + h + 'cm인 사다리꼴의 넓이는?', ((t + b) * h / 2) + 'cm²', [((t + b) * h) + 'cm²', (t * b * h / 2) + 'cm²', ((t + b) * h / 2 + h) + 'cm²', ((t + b) * h / 2 + 10) + 'cm²', ((t + b) * h / 2 - h) + 'cm²', (t * h + b) + 'cm²']); },
        () => { const d1 = R(3, 12) * 2, d2 = R(3, 12); return Q('두 대각선이 ' + d1 + 'cm, ' + d2 + 'cm인 마름모의 넓이는?', (d1 * d2 / 2) + 'cm²', [(d1 * d2) + 'cm²', (d1 + d2) + 'cm²', (d1 * d2 / 4) + 'cm²', (d1 * d2 / 2 + 10) + 'cm²', (2 * (d1 + d2)) + 'cm²']); },
      ])();
    },
    function rangeQ() {
      const a = R(10, 40), b = a + R(4, 8);
      const kinds = [['이상', '미만', x => x >= a && x < b], ['초과', '이하', x => x > a && x <= b], ['이상', '이하', x => x >= a && x <= b], ['초과', '미만', x => x > a && x < b]];
      const [k1, k2, ok] = pick(kinds);
      const all = [a - 1, a, a + 1, b - 1, b, b + 1];
      const good = all.filter(ok), bad = all.filter(x => !ok(x));
      const ans = pick(good);
      return Q(a + ' ' + k1 + ' ' + b + ' ' + k2 + '인 수는?', ans, shuffle(bad));
    },
    function roundQ() {
      const n = R(1234, 9876);
      const [name, fn] = pick([['올림', Math.ceil], ['버림', Math.floor], ['반올림', Math.round]]);
      const [pv, pn] = pick([[10, '십'], [100, '백'], [1000, '천']]);
      const ans = fn(n / pv) * pv;
      const others = [Math.ceil(n / pv) * pv, Math.floor(n / pv) * pv, Math.round(n / (pv * 10)) * pv * 10, Math.round(n / (pv / 10 || 1)) * (pv / 10 || 1)];
      return Q(J(n, '을', '를') + ' ' + name + '하여 ' + pn + '의 자리까지 나타내면?', ans, others.concat([ans + pv, ans - pv]));
    },
    function fracMul() {
      return pick([
        () => { const d = R(3, 9), n = coN(d), w = R(2, 9); return Q('[' + n + '/' + d + '] × ' + w + ' = ?', F(n * w, d), [F(n, d * w), F(n + w, d), F(n * w + 1, d), F(n * w, d * w), F(n * w + 2, d)]); },
        () => { const d1 = R(2, 7), n1 = coN(d1), d2 = R(2, 9), n2 = coN(d2); return Q('[' + n1 + '/' + d1 + '] × [' + n2 + '/' + d2 + '] = ?', F(n1 * n2, d1 * d2), [F(n1 + n2, d1 + d2), F(n1 * d2, d1 * n2), F(n1 * n2, d1 + d2), F(n1 * n2 + 1, d1 * d2), F(n1 * n2 + 1, d1 * d2 + 1), F(n1 * n2 + 2, d1 * d2)]); },
      ])();
    },
    function decMul() {
      return pick([
        () => { const a = R(11, 99) / 10, b = R(2, 9); return Q(D(a, 1) + ' × ' + b + ' = ?', D(a * b, 2), [D(a * b * 10, 2), D(a * b / 10, 3), D(a * b + 1, 2)]); },
        () => { const a = R(11, 49) / 10, b = R(2, 9) / 10; return Q(D(a, 1) + ' × ' + D(b, 1) + ' = ?', D(a * b, 3), [D(a * b * 10, 3), D(a * b * 100, 3), D(a * b / 10, 4)]); },
      ])();
    },
    function cuboid() {
      const [what, ans, w] = pick([['면', 6, [8, 12, 4]], ['모서리', 12, [6, 8, 10]], ['꼭짓점', 8, [6, 12, 4]]]);
      const shape = pick(['직육면체', '정육면체']);
      return Q(shape + '의 ' + J(what, '은', '는') + ' 모두 몇 개일까요?', ans + '개', w.map(x => x + '개'));
    },
    function average() {
      const k = R(3, 5), m = R(5, 30), xs = [];
      for (let i = 0; i < k - 1; i++) xs.push(m + R(-4, 4));
      const last = m * k - xs.reduce((a, b) => a + b, 0);
      if (last <= 0) return average();
      xs.push(last);
      const sum = xs.reduce((a, b) => a + b, 0);
      return Q(xs.join(', ') + '의 평균은?', m, [m + 1, m - 1, sum, m + 2]);
    },
    function correspond() {
      const k = R(2, 9), x = R(3, 15);
      return pick([
        () => Q('□ = △ × ' + k + '일 때 △가 ' + x + '이면 □는?', x * k, [x + k, x * k + k, x * (k + 1) - 1]),
        () => Q('□ = △ + ' + k + '일 때 △가 ' + x + '이면 □는?', x + k, [x * k, x + k + 1, x - k > 0 ? x - k : x + k + 2]),
      ])();
    },
  ];

  /* ---------- 6학년 ---------- */
  const G6 = [
    function fracDivN() {
      const d = R(3, 9), n = coN(d), w = R(2, 6);
      return Q('[' + n + '/' + d + '] ÷ ' + w + ' = ?', F(n, d * w), [F(n * w, d), F(n, d + w), F(w * d, n), F(n + 1, d * w)]);
    },
    function fracDivF() {
      return pick([
        () => { const d = R(4, 12), b = R(1, 3), k = R(2, 5), a = b * k; if (a >= d) return fracDivF(); return Q('[' + a + '/' + d + '] ÷ [' + b + '/' + d + '] = ?', k, [F(a * b, d), F(b, a), k + 1, F(a, d * b)]); },
        () => { const d1 = R(2, 7), n1 = coN(d1), d2 = R(2, 8), n2 = coN(d2); if (d1 === d2) return fracDivF(); return Q('[' + n1 + '/' + d1 + '] ÷ [' + n2 + '/' + d2 + '] = ?', F(n1 * d2, d1 * n2), [F(n1 * n2, d1 * d2), F(d1 * n2, n1 * d2), F(n1 * d2 + 1, d1 * n2), F(n1 * d2 + 2, d1 * n2), F(n1 * d2, d1 * n2 + 1)]); },
      ])();
    },
    function decDivN() {
      const b = R(2, 9), q = R(11, 99) / 10, a = q * b;
      return Q(D(a, 2) + ' ÷ ' + b + ' = ?', D(q, 2), [D(q * 10, 2), D(q / 10, 3), D(q + 0.1, 2), D(q + 1, 2)]);
    },
    function decDivD() {
      const b = R(2, 9) / 10, q = R(3, 15), a = q * b;
      return Q(D(a, 2) + ' ÷ ' + D(b, 1) + ' = ?', String(q), [D(q / 10, 2), String(q * 10), String(q + 1), D(q / 100, 3)]);
    },
    function ratioDec() {
      const b = pick([2, 4, 5, 8, 10, 20, 25]), a = R(1, b - 1);
      return pick([
        () => Q(a + ' : ' + b + '의 비율을 소수로 나타내면?', D(a / b, 4), [D(b / a, 3), D(a / b + 0.1, 4), D(a / (b * 10), 4), D(a / b * 10, 4)]),
        () => Q(a + ' : ' + b + '의 비율을 백분율로 나타내면?', D(a / b * 100, 2) + '%', [D(a / b * 10, 3) + '%', D(a / b * 1000, 1) + '%', D(b / a * 100, 1) + '%', D(a / b * 100 + 5, 2) + '%']),
      ])();
    },
    function percentOf() {
      const p = pick([10, 20, 25, 30, 40, 50, 60, 75]), base = pick([20, 40, 60, 80, 100, 120, 200, 400]);
      const ans = base * p / 100;
      if (ans !== Math.floor(ans)) return percentOf();
      return Q(base + '의 ' + p + '%는 얼마일까요?', ans, [base * p / 10, ans + 10, base - ans, p]);
    },
    function prism() {
      const ns = [[3, '삼'], [4, '사'], [5, '오'], [6, '육'], [7, '칠'], [8, '팔']];
      const [n, nm] = pick(ns);
      return pick([
        () => { const [w, a] = pick([['면', n + 2], ['모서리', n * 3], ['꼭짓점', n * 2]]); return Q(nm + '각기둥의 ' + J(w, '은', '는') + ' 몇 개일까요?', a + '개', [(n + 2) + '개', (n * 3) + '개', (n * 2) + '개', (n + 1) + '개', (n * 2 + 1) + '개']); },
        () => { const [w, a] = pick([['면', n + 1], ['모서리', n * 2], ['꼭짓점', n + 1]]); return Q(nm + '각뿔의 ' + J(w, '은', '는') + ' 몇 개일까요?', a + '개', [(n + 2) + '개', (n * 3) + '개', (n * 2) + '개', (n + 1) + '개', n + '개']); },
      ])();
    },
    function volume() {
      const a = R(2, 9), b = R(2, 9), c = R(2, 9);
      return pick([
        () => Q('가로 ' + a + 'cm, 세로 ' + b + 'cm, 높이 ' + c + 'cm인 직육면체의 부피는?', (a * b * c) + 'cm³', [((a * b + b * c + a * c) * 2) + 'cm³', (a + b + c) + 'cm³', (a * b * c * 2) + 'cm³', (a * b * c + a * b) + 'cm³', (a * b * c + 10) + 'cm³']),
        () => Q('한 모서리가 ' + a + 'cm인 정육면체의 부피는?', (a * a * a) + 'cm³', [(a * a * 6) + 'cm³', (a * 12) + 'cm³', (a * a) + 'cm³', (a * a * a + a) + 'cm³', (a * 3) + 'cm³']),
        () => Q('한 모서리가 ' + a + 'cm인 정육면체의 겉넓이는?', (a * a * 6) + 'cm²', [(a * a * a) + 'cm²', (a * a * 4) + 'cm²', (a * 6) + 'cm²', (a * a * 6 + a) + 'cm²', (a * a * 8) + 'cm²']),
        () => Q('가로 ' + a + 'cm, 세로 ' + b + 'cm, 높이 ' + c + 'cm인 직육면체의 겉넓이는?', ((a * b + b * c + a * c) * 2) + 'cm²', [(a * b * c) + 'cm²', (a * b + b * c + a * c) + 'cm²', ((a * b + b * c + a * c) * 2 + a * b) + 'cm²', ((a * b + b * c + a * c) * 2 + 10) + 'cm²', (a * b * 6) + 'cm²']),
      ])();
    },
    function m3() {
      const k = R(2, 9);
      return Q(k + 'm³는 몇 cm³일까요?', N(k * 1000000) + 'cm³', [N(k * 1000) + 'cm³', N(k * 100) + 'cm³', N(k * 10000) + 'cm³']);
    },
    function proportion() {
      const a = R(2, 9), b = R(2, 9), k = R(2, 6);
      if (a === b) return proportion();
      return Q('비례식 ' + a + ' : ' + b + ' = ' + (a * k) + ' : □에서 □에 알맞은 수는?', b * k, [a * k, b + k, b * k + 1, a * b]);
    },
    function share() {
      const a = R(1, 5), b = R(2, 7), k = R(3, 9), tot = (a + b) * k;
      if (a === b) return share();
      return Q('사탕 ' + tot + '개를 ' + a + ' : ' + b + '로 나누면 ' + a + '에 해당하는 몫은 몇 개일까요?', (a * k) + '개', [(b * k) + '개', (a * k + 1) + '개', (tot - a) + '개', (a * k - 1) + '개']);
    },
    function simplest() {
      const a = R(1, 7), b = R(2, 9); if (a === b || gcd(a, b) !== 1) return simplest();
      const k = R(2, 8);
      return Q(J((a * k) + ' : ' + (b * k), '을', '를') + ' 가장 간단한 자연수의 비로 나타내면?', a + ' : ' + b, [b + ' : ' + a, (a * 2) + ' : ' + (b * 2) === (a * k) + ' : ' + (b * k) ? (a + 1) + ' : ' + b : (a * 2) + ' : ' + (b * 2), a + ' : ' + (b + 1), (a + 1) + ' : ' + (b + 1)]);
    },
    function circleQ() {
      const r = R(2, 10);
      return pick([
        () => Q('지름이 ' + (r * 2) + 'cm인 원의 원주는? (원주율 3.14)', D(r * 2 * 3.14, 2) + 'cm', [D(r * 3.14, 2) + 'cm', D(r * r * 3.14, 2) + 'cm', D(r * 4 * 3.14, 2) + 'cm', D(r * 2 * 3.14 + 1, 2) + 'cm', D((r * 2 + 1) * 3.14, 2) + 'cm']),
        () => Q('반지름이 ' + r + 'cm인 원의 넓이는? (원주율 3.14)', D(r * r * 3.14, 2) + 'cm²', [D(r * 2 * 3.14, 2) + 'cm²', D(r * 4 * 3.14, 2) + 'cm²', D(r * r * 3.14 * 2, 2) + 'cm²', D((r + 1) * (r + 1) * 3.14, 2) + 'cm²', D(r * r * 3, 2) + 'cm²']),
        () => Q('원주가 ' + D(r * 2 * 3.14, 2) + 'cm인 원의 지름은? (원주율 3.14)', (r * 2) + 'cm', [r + 'cm', (r * 4) + 'cm', (r * 2 + 1) + 'cm']),
      ])();
    },
  ];

  const MATH_GEN = { 3: G3, 4: G4, 5: G5, 6: G6 };
  // 학년 문제 하나 만들기. 혹시 오류가 나면 다른 단원으로 다시
  function make(grade) {
    const list = MATH_GEN[grade] || G3;
    for (let i = 0; i < 20; i++) {
      try {
        const r = pick(list)();
        if (r && r.length === 5 && new Set(r.slice(1)).size === 4) return r;
      } catch (e) { }
    }
    return ['2 + 3 = ?', '5', '4', '6', '7'];
  }
  return { make, MATH_GEN };
})();

function makeMathQuestion(grade) { return MathQ.make(Number(grade) || 3); }
