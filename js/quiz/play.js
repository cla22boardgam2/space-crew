/* 과목 문제 미션: 학생 화면에서 문제 고르기 + 이미 본 문제 기록
 *
 * - 한 번 화면에 나온 문제는 다시 나오지 않아요. 과목 하나의 문제를 모두 보면 그 과목만 처음부터 다시.
 * - 기록은 학생 이름으로 저장해요: 이 태블릿(localStorage) + 서버(rooms/_quiz/seen/g학년/이름열쇠).
 *   그래서 다음 시간에 방 번호가 바뀌거나 태블릿을 바꿔 써도 이어져요. 서버에는 이름 대신 이름을 바꾼 열쇠만 저장해요.
 * - 문제를 풀다가 창을 닫으면 다음에 같은 문제가 다시 나와요 (어려운 문제 건너뛰기 방지).
 * - 수학은 문제를 그때그때 새로 만들어서 기록하지 않아요.
 */
'use strict';

const QuizPlay = (function () {
  let grade = 0, nameKey = '', seen = {}, prepared = null;
  let pending = null;       // 아직 답하지 않은 문제
  let wrongUntil = 0;       // 틀린 뒤 기다리는 시각 (performance.now 기준)

  function keyOf(name) {
    // 이름 → 짧은 열쇠 (FNV-1a). 띄어쓰기는 무시
    const s = String(name || '').replace(/\s+/g, '');
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return 'n' + h.toString(36);
  }
  const localKey = () => 'sc_quiz_seen_g' + grade + '_' + nameKey;
  const remotePath = () => 'rooms/_quiz/seen/g' + grade + '/' + nameKey;
  function saveLocal() { try { localStorage.setItem(localKey(), JSON.stringify(seen)); } catch (e) { } }

  // 게임 시작 전·시작할 때 불러 두기 (여러 번 불러도 한 번만 받음)
  function prepare(g, name) {
    g = Number(g) || 3;
    const k = keyOf(name);
    if (prepared && grade === g && nameKey === k) return prepared;
    grade = g; nameKey = k; seen = {}; pending = null;
    try { seen = JSON.parse(localStorage.getItem(localKey()) || '{}') || {}; } catch (e) { seen = {}; }
    const myGrade = g, myKey = k;
    prepared = Promise.all([
      loadQuizGrade(g),
      Promise.resolve(typeof Net !== 'undefined' ? Net.get(remotePath()) : null).catch(() => null),
    ]).then(([, remote]) => {
      if (grade !== myGrade || nameKey !== myKey) return;
      if (remote && typeof remote === 'object') Object.assign(seen, remote);
      saveLocal();
    });
    return prepared;
  }

  function markSeen(id) {
    if (!id || seen[id]) return;
    seen[id] = 1;
    saveLocal();
    if (typeof Net !== 'undefined') Promise.resolve(Net.update(remotePath(), { [id]: 1 })).catch(() => { });
  }
  function resetSubject(subj) {
    const prefix = subj + grade + '-';
    const patch = {};
    Object.keys(seen).forEach(id => { if (id.indexOf(prefix) === 0) { delete seen[id]; patch[id] = null; } });
    saveLocal();
    if (typeof Net !== 'undefined' && Object.keys(patch).length) Promise.resolve(Net.update(remotePath(), patch)).catch(() => { });
  }

  function fromBank(subj) {
    const list = (QUIZ_BANK[grade] || {})[subj];
    if (!list || !list.length) return null;
    let pool = list.filter(x => !seen[x.id]);
    if (!pool.length) { resetSubject(subj); pool = list.slice(); }
    const x = pool[Math.floor(Math.random() * pool.length)];
    return { id: x.id, subj, q: x.q, a: x.a, w: x.w };
  }
  function fromMath() {
    const r = makeMathQuestion(grade);
    return { id: null, subj: 'math', q: r[0], a: r[1], w: r.slice(2) };
  }

  // 다음 문제 (답하지 않은 문제가 있으면 그것)
  function current(settings) {
    if (pending) return pending;
    const subs = shuffle(quizSubjectsOn(settings));
    let x = null;
    for (const s of subs) {
      x = s === 'math' ? fromMath() : fromBank(s);
      if (x) break;
    }
    if (!x) x = fromMath(); // 문제 파일을 못 받았을 때도 수학은 나와요
    x.options = shuffle([x.a].concat(x.w));
    pending = x;
    markSeen(x.id);
    return x;
  }
  function answered(correct) {
    pending = null;
    if (!correct) wrongUntil = performance.now() + QUIZ_WRONG_WAIT;
  }
  function waitLeft() { return Math.max(0, wrongUntil - performance.now()); }

  return { prepare, current, answered, waitLeft, keyOf };
})();
