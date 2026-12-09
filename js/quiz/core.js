/* 과목 문제 미션: 공통 부분 (학생 화면·선생님 화면·문제 미리 보기에서 함께 씀)
 *
 * 문제 파일: js/quiz/bank/g3-kor.js 처럼 학년·과목마다 하나.
 *   registerQuiz(3, 'kor', [
 *     ['문제', '정답', '오답1', '오답2', '오답3'],
 *     ...
 *   ]);
 * - 보기는 화면에 나올 때 섞여요. 정답은 항상 두 번째 칸에 적어요.
 * - 문제 번호(중복 방지 기록에 쓰임)는 목록 안의 순서예요. 새 문제는 **맨 뒤에** 붙이고,
 *   중간 문제를 지우거나 순서를 바꾸지 마세요. 고칠 문제는 그 자리에서 내용만 고치면 돼요.
 * - 분수는 [3/4], 대분수는 2[1/3] 처럼 쓰면 위아래로 쌓인 분수로 보여요.
 * - 수학은 js/quiz/math.js 가 문제를 그때그때 만들어요 (문제 파일 없음).
 * - 문제 파일은 node tools/bump.js 가 학년마다 js/quiz-g3.js 같은 파일 하나로 묶어요.
 */
'use strict';

const QUIZ_SUBJECTS = [
  { id: 'kor', name: '국어', icon: '📖' },
  { id: 'math', name: '수학', icon: '🔢' },
  { id: 'soc', name: '사회', icon: '🌏' },
  { id: 'sci', name: '과학', icon: '🔬' },
  { id: 'eng', name: '영어', icon: '🔤' },
];
const QUIZ_GRADES = [3, 4, 5, 6];
const QUIZ_WRONG_WAIT = 5000; // 틀리면 5초 뒤에 새 문제

const QUIZ_BANK = {}; // QUIZ_BANK[3].kor = [{ id, q, a, w: [...] }]
function registerQuiz(grade, subject, list) {
  const g = QUIZ_BANK[grade] = QUIZ_BANK[grade] || {};
  g[subject] = list.map((row, i) => ({ id: subject + grade + '-' + i, q: row[0], a: row[1], w: row.slice(2) }));
}
function quizSubject(id) { return QUIZ_SUBJECTS.find(s => s.id === id) || null; }

// 켜진 과목 목록 (모두 꺼져 있으면 전부 켠 것으로)
function quizSubjectsOn(settings) {
  const off = (settings && settings.subjectsOff) || {};
  const on = QUIZ_SUBJECTS.filter(s => off[s.id] !== true).map(s => s.id);
  return on.length ? on : QUIZ_SUBJECTS.map(s => s.id);
}

// 글자 안전하게 + [a/b] 를 쌓인 분수로
function quizHtml(s) {
  return escapeHtml(s).replace(/\[(\d+)\/(\d+)\]/g, '<span class="qfrac"><span>$1</span><span>$2</span></span>');
}

// 학년 문제 파일 불러오기 (학생 화면: 필요할 때만 받아서 처음 화면을 가볍게)
const _quizLoading = {};
function loadQuizGrade(grade) {
  grade = Number(grade);
  if (QUIZ_BANK[grade] && QUIZ_BANK[grade]._ready) return Promise.resolve(true);
  if (_quizLoading[grade]) return _quizLoading[grade];
  _quizLoading[grade] = new Promise(resolve => {
    const s = document.createElement('script');
    s.src = 'js/quiz-g' + grade + '.js?v=' + (window.APP_VERSION || '');
    s.onload = () => { (QUIZ_BANK[grade] = QUIZ_BANK[grade] || {})._ready = true; resolve(true); };
    s.onerror = () => { delete _quizLoading[grade]; resolve(false); };
    document.head.appendChild(s);
  });
  return _quizLoading[grade];
}

// 대기실의 과목 문제 설정 (방장·선생님 공용): 과목 켜기/끄기. settings.subjectsOff = { soc: true }
function renderQuizSettings(box, settings, onChange) {
  const quiz = settings.mission === 'quiz';
  const off = settings.subjectsOff || {};
  const sig = (quiz ? 1 : 0) + '|' + JSON.stringify(off) + '|' + settings.grade;
  if (box.dataset.sig === sig) return;
  box.dataset.sig = sig;
  box.innerHTML = '';
  if (!quiz) return;
  const wrap = document.createElement('div');
  wrap.className = 'quiz-subj';
  const lab = document.createElement('span');
  lab.className = 'quiz-subj-lab';
  lab.textContent = settings.grade + '학년 과목';
  wrap.appendChild(lab);
  QUIZ_SUBJECTS.forEach(s => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'quiz-chip' + (off[s.id] === true ? '' : ' on');
    b.textContent = s.icon + ' ' + s.name;
    b.onclick = () => {
      const next = Object.assign({}, off);
      if (next[s.id] === true) delete next[s.id];
      else {
        next[s.id] = true;
        // 마지막 하나는 끌 수 없어요
        if (QUIZ_SUBJECTS.every(x => next[x.id] === true)) return;
      }
      onChange({ subjectsOff: next });
    };
    wrap.appendChild(b);
  });
  box.appendChild(wrap);
}

// 대기실에 보여 줄 한 줄 설명
function missionLabel(settings) {
  if (!settings || settings.mission !== 'quiz') return '🎮 미션: 미니게임';
  const on = quizSubjectsOn(settings).map(id => quizSubject(id).name);
  return '📚 미션: ' + settings.grade + '학년 과목 문제 (' + on.join('·') + ')';
}
