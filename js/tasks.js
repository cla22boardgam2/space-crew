/* 미션 미니게임 6종: wires, sequence, hold, slider, code, simon */
'use strict';

const Tasks = (function () {
  let overlay = null, cleanups = [], finished = false;

  function h(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function later(fn, ms) { const id = setTimeout(fn, ms); cleanups.push(() => clearTimeout(id)); }

  function close() {
    cleanups.forEach(f => f()); cleanups = [];
    if (overlay) { overlay.remove(); overlay = null; }
  }

  function open(type, title, onDone, opts) {
    close();
    finished = false;
    overlay = h('div', 'task-overlay');
    const panel = h('div', 'task-panel');
    const head = h('div', 'task-head', '<span>' + escapeHtml(title) + '</span>');
    const x = h('button', 'task-close', '✕');
    x.onclick = close;
    head.appendChild(x);
    const body = h('div', 'task-body');
    panel.appendChild(head);
    if (opts && opts.fake) panel.appendChild(h('div', 'task-fake', '🎭 배신자는 미션이 기록되지 않아요. 하는 척만 하세요!'));
    panel.appendChild(body);
    overlay.appendChild(panel);
    document.body.appendChild(overlay);
    const done = () => {
      if (finished) return;
      finished = true;
      body.innerHTML = '<div class="task-done">✅ 미션 완료!</div>';
      later(() => { close(); if (onDone) onDone(); }, 800);
    };
    (BUILDERS[type] || BUILDERS.hold)(body, done, opts || {});
  }

  const BUILDERS = {
    /* 과목 문제 (4지선다). 틀리면 정답을 보여 주고 5초 뒤 새 문제. opts.quiz = { settings, name } */
    quiz(body, done, opts) {
      const q = opts.quiz || {};
      const box = h('div', 'quiz');
      body.appendChild(box);
      let ticker = null;
      const stopTick = () => { if (ticker) { clearInterval(ticker); ticker = null; } };
      cleanups.push(stopTick);

      function waitThen(msgFn, then) {
        stopTick();
        const step = () => {
          const left = QuizPlay.waitLeft();
          if (left <= 0) { stopTick(); then(); return; }
          msgFn(Math.ceil(left / 1000));
        };
        step();
        if (QuizPlay.waitLeft() > 0) ticker = setInterval(step, 200);
      }

      function show() {
        if (!box.isConnected) return;
        const x = QuizPlay.current(q.settings);
        const sub = quizSubject(x.subj) || { icon: '❓', name: '' };
        box.innerHTML = '';
        box.appendChild(h('div', 'quiz-tag', sub.icon + ' ' + sub.name));
        box.appendChild(h('div', 'quiz-q', quizHtml(x.q)));
        const grid = h('div', 'quiz-opts');
        const msg = h('div', 'quiz-msg', '');
        let locked = false;
        x.options.forEach(opt => {
          const b = h('button', 'quiz-opt', quizHtml(opt));
          b.onclick = () => {
            if (locked) return;
            locked = true;
            const ok = opt === x.a;
            QuizPlay.answered(ok);
            grid.querySelectorAll('.quiz-opt').forEach(o => { o.disabled = true; });
            if (ok) {
              b.classList.add('right');
              msg.className = 'quiz-msg good';
              msg.textContent = '정답이에요! 🎉';
              later(done, 700);
              return;
            }
            b.classList.add('wrong');
            grid.querySelectorAll('.quiz-opt').forEach(o => { if (o.dataset.a === '1') o.classList.add('right'); });
            msg.className = 'quiz-msg bad';
            waitThen(n => { msg.innerHTML = '아쉬워요! 초록색이 정답이에요.<br>' + n + '초 뒤에 새 문제가 나와요'; }, show);
          };
          if (opt === x.a) b.dataset.a = '1';
          grid.appendChild(b);
        });
        box.appendChild(grid);
        box.appendChild(msg);
      }

      // 방금 틀렸으면 남은 시간만큼 기다린 뒤 문제
      box.appendChild(h('div', 'quiz-wait', '문제를 불러오는 중…'));
      Promise.resolve(QuizPlay.prepare(q.settings && q.settings.grade, q.name)).then(() => {
        if (!overlay || !box.isConnected) return;
        if (QuizPlay.waitLeft() > 0) {
          waitThen(n => { box.innerHTML = '<div class="quiz-wait">⏳ 조금 전에 틀렸어요.<br>' + n + '초 뒤에 새 문제가 나와요</div>'; }, show);
        } else show();
      });
    },

    /* 같은 색 전선 연결하기 */
    wires(body, done) {
      const cols = ['#e53935', '#1e88e5', '#fdd835', '#43a047'];
      body.appendChild(h('p', 'task-hint', '왼쪽 전선을 누른 다음, 같은 색 오른쪽 단자를 누르세요'));
      const box = h('div', 'wires');
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'wires-svg');
      const L = h('div', 'wcol'), R = h('div', 'wcol');
      box.appendChild(svg); box.appendChild(L); box.appendChild(R);
      body.appendChild(box);
      let sel = null, count = 0;
      const lefts = {}, rights = {};
      shuffle([0, 1, 2, 3]).forEach(i => {
        const b = h('button', 'wnode'); b.style.background = cols[i];
        b.onclick = () => {
          if (b.classList.contains('ok')) return;
          Object.values(lefts).forEach(x => x.classList.remove('sel'));
          sel = i; b.classList.add('sel');
        };
        lefts[i] = b; L.appendChild(b);
      });
      shuffle([0, 1, 2, 3]).forEach(i => {
        const b = h('button', 'wnode'); b.style.background = cols[i];
        b.onclick = () => {
          if (sel === null || b.classList.contains('ok')) return;
          if (sel !== i) { b.classList.add('bad'); later(() => b.classList.remove('bad'), 300); return; }
          lefts[i].classList.remove('sel'); lefts[i].classList.add('ok'); b.classList.add('ok');
          const br = box.getBoundingClientRect(), a = lefts[i].getBoundingClientRect(), c = b.getBoundingClientRect();
          const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
          line.setAttribute('x1', a.right - br.left); line.setAttribute('y1', a.top + a.height / 2 - br.top);
          line.setAttribute('x2', c.left - br.left); line.setAttribute('y2', c.top + c.height / 2 - br.top);
          line.setAttribute('stroke', cols[i]); line.setAttribute('stroke-width', '12'); line.setAttribute('stroke-linecap', 'round');
          svg.appendChild(line);
          sel = null;
          if (++count === 4) done();
        };
        rights[i] = b; R.appendChild(b);
      });
    },

    /* 1부터 순서대로 누르기 */
    sequence(body, done) {
      body.appendChild(h('p', 'task-hint', '1부터 9까지 순서대로 누르세요'));
      const grid = h('div', 'grid3');
      body.appendChild(grid);
      let next = 1;
      const btns = [];
      shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]).forEach(n => {
        const b = h('button', 'gbtn', String(n));
        b.onclick = () => {
          if (b.classList.contains('ok')) return;
          if (n === next) {
            b.classList.add('ok'); next++;
            if (next === 10) done();
          } else {
            b.classList.add('bad');
            later(() => { btns.forEach(x => x.classList.remove('ok', 'bad')); next = 1; }, 350);
          }
        };
        btns.push(b); grid.appendChild(b);
      });
    },

    /* 버튼 꾹 누르고 있기 */
    hold(body, done) {
      body.appendChild(h('p', 'task-hint', '버튼을 꾹 누르고 게이지가 찰 때까지 기다리세요'));
      const bar = h('div', 'pbar', '<div class="pfill"></div>');
      const btn = h('button', 'holdbtn', '꾹 누르기');
      body.appendChild(bar); body.appendChild(btn);
      const fill = bar.firstChild;
      let p = 0, holding = false, last = performance.now(), raf;
      const down = (e) => { e.preventDefault(); holding = true; btn.classList.add('on'); };
      const up = () => { holding = false; btn.classList.remove('on'); };
      btn.addEventListener('pointerdown', down);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
      const loop = (t) => {
        const dt = Math.min(0.1, (t - last) / 1000); last = t;
        p = Math.max(0, Math.min(1, p + (holding ? dt / 3 : -dt / 2)));
        fill.style.width = (p * 100) + '%';
        if (p >= 1) { done(); return; }
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
      cleanups.push(() => {
        cancelAnimationFrame(raf);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
      });
    },

    /* 슬라이더를 표시선에 맞추기 */
    slider(body, done) {
      body.appendChild(h('p', 'task-hint', '세 개의 막대를 노란 표시선에 맞추세요'));
      const rows = [];
      for (let i = 0; i < 3; i++) {
        const t = 12 + Math.floor(Math.random() * 76);
        let v = Math.floor(Math.random() * 100);
        while (Math.abs(v - t) < 20) v = Math.floor(Math.random() * 100);
        const row = h('div', 'srow');
        const mark = h('div', 'smark'); mark.style.left = 'calc(' + t + '% + ' + (18 - t * 0.36) + 'px)';
        const inp = h('input', 'srange'); inp.type = 'range'; inp.min = 0; inp.max = 100; inp.value = v;
        row.appendChild(mark); row.appendChild(inp);
        body.appendChild(row);
        rows.push({ t, inp, row });
      }
      const check = () => {
        let all = true;
        rows.forEach(r => {
          const ok = Math.abs(Number(r.inp.value) - r.t) <= 4;
          r.row.classList.toggle('ok', ok);
          if (!ok) all = false;
        });
        if (all) done();
      };
      rows.forEach(r => r.inp.addEventListener('input', check));
    },

    /* 암호 보고 입력하기 */
    code(body, done, opts) {
      const code = opts.code || String(1000 + Math.floor(Math.random() * 9000));
      body.appendChild(h('p', 'task-hint', '메모에 적힌 숫자 4개를 입력하세요'));
      const wrap = h('div', 'code-wrap');
      wrap.appendChild(h('div', 'code-memo', '📝 메모<br><b>' + code + '</b>'));
      const right = h('div', 'code-right');
      const disp = h('div', 'code-disp', '');
      const pad = h('div', 'keypad');
      let val = '';
      const render = () => { disp.textContent = val.padEnd(4, '·'); };
      ['1', '2', '3', '4', '5', '6', '7', '8', '9', '←', '0', '확인'].forEach(k => {
        const b = h('button', 'kbtn', k);
        b.onclick = () => {
          if (k === '←') val = val.slice(0, -1);
          else if (k === '확인') {
            if (val === code) { done(); return; }
            disp.classList.add('bad'); later(() => disp.classList.remove('bad'), 400); val = '';
          } else if (val.length < 4) val += k;
          render();
        };
        pad.appendChild(b);
      });
      render();
      right.appendChild(disp); right.appendChild(pad);
      wrap.appendChild(right);
      body.appendChild(wrap);
    },

    /* 불빛 순서 기억하기 */
    simon(body, done) {
      const hint = h('p', 'task-hint', '불빛이 켜지는 순서를 잘 보세요...');
      body.appendChild(hint);
      const grid = h('div', 'grid3');
      body.appendChild(grid);
      const pads = [];
      for (let i = 0; i < 9; i++) { const b = h('button', 'gbtn pad'); grid.appendChild(b); pads.push(b); }
      const seq = [];
      while (seq.length < 4) { const n = Math.floor(Math.random() * 9); if (seq[seq.length - 1] !== n) seq.push(n); }
      let input = 0, locked = true;
      const flash = (i, cls, ms) => { pads[i].classList.add(cls); later(() => pads[i].classList.remove(cls), ms); };
      const play = () => {
        locked = true; input = 0;
        hint.textContent = '불빛이 켜지는 순서를 잘 보세요...';
        seq.forEach((n, k) => later(() => flash(n, 'lit', 450), 600 + k * 650));
        later(() => { locked = false; hint.textContent = '이제 같은 순서로 눌러 보세요!'; }, 600 + seq.length * 650);
      };
      pads.forEach((b, i) => {
        b.onclick = () => {
          if (locked) return;
          if (i === seq[input]) {
            flash(i, 'lit', 200);
            if (++input === seq.length) done();
          } else {
            flash(i, 'bad', 400);
            hint.textContent = '틀렸어요! 다시 보여 줄게요';
            locked = true;
            later(play, 900);
          }
        };
      });
      play();
    },

    /* 데이터 내려받기: 버튼을 누르고 진행 막대가 찰 때까지 기다리기 */
    download(body, done) {
      body.appendChild(h('p', 'task-hint', '[전송 시작]을 누르고 막대가 다 찰 때까지 기다리세요'));
      const bar = h('div', 'pbar', '<div class="pfill"></div>');
      const pct = h('p', 'task-hint', '0%');
      const btn = h('button', 'btn full', '📶 전송 시작');
      body.appendChild(bar); body.appendChild(pct); body.appendChild(btn);
      btn.onclick = () => {
        btn.disabled = true;
        let p = 0;
        const id = setInterval(() => {
          p = Math.min(100, p + 2 + Math.random() * 3);
          bar.firstChild.style.width = p + '%';
          pct.textContent = Math.floor(p) + '% · 남은 시간 ' + Math.ceil((100 - p) / 4 * 0.15) + '초';
          if (p >= 100) { clearInterval(id); done(); }
        }, 150);
        cleanups.push(() => clearInterval(id));
      };
    },

    /* 운석 부수기: 날아오는 운석 10개 누르기 */
    meteor(body, done) {
      const hint = h('p', 'task-hint', '날아오는 운석을 눌러 10개 부수세요! (0/10)');
      const box = h('div', 'meteor-box');
      body.appendChild(hint); body.appendChild(box);
      let hit = 0;
      const spawn = () => {
        if (hit >= 10) return;
        const m = h('button', 'meteor', '☄️');
        const y = 10 + Math.random() * 75;
        m.style.top = y + '%';
        m.style.animationDuration = (2.2 + Math.random() * 1.5) + 's';
        m.onclick = () => {
          if (m.classList.contains('boom')) return;
          m.classList.add('boom'); m.textContent = '💥';
          hit++; hint.textContent = '날아오는 운석을 눌러 10개 부수세요! (' + hit + '/10)';
          later(() => m.remove(), 250);
          if (hit >= 10) done();
        };
        m.addEventListener('animationend', () => m.remove());
        box.appendChild(m);
      };
      const id = setInterval(spawn, 600);
      spawn();
      cleanups.push(() => clearInterval(id));
    },

    /* 불 켜기: 꺼진 스위치를 모두 켜기 */
    switches(body, done) {
      body.appendChild(h('p', 'task-hint', '스위치를 모두 위(켜짐)로 올리세요'));
      const row = h('div', 'switch-row');
      body.appendChild(row);
      const st = [];
      for (let i = 0; i < 5; i++) st.push(Math.random() < 0.5);
      if (st.every(Boolean)) st[2] = false;
      st.forEach((on, i) => {
        const b = h('button', 'switch' + (on ? ' on' : ''), '<span></span>');
        b.onclick = () => {
          st[i] = !st[i]; b.classList.toggle('on', st[i]);
          if (st.every(Boolean)) done();
        };
        row.appendChild(b);
      });
    },

    /* 통신 복구: 다이얼을 돌려 신호 맞추기 */
    dial(body, done) {
      const target = 15 + Math.floor(Math.random() * 70);
      body.appendChild(h('p', 'task-hint', '막대를 움직여 잡음이 사라지는 곳을 찾으세요'));
      const wave = h('div', 'dial-wave', '〰〰〰〰〰〰');
      const inp = h('input', 'srange'); inp.type = 'range'; inp.min = 0; inp.max = 100;
      inp.value = target > 50 ? 5 : 95;
      body.appendChild(wave); body.appendChild(inp);
      let okSince = 0;
      const check = () => {
        const d = Math.abs(Number(inp.value) - target);
        const q = Math.max(0, 1 - d / 40);
        wave.style.opacity = 0.3 + q * 0.7;
        wave.style.letterSpacing = (1 - q) * 14 + 'px';
        wave.style.color = d <= 3 ? '#69f0ae' : '#ff8a80';
        wave.textContent = d <= 3 ? '📡 신호 잡힘!' : (q > 0.6 ? '〰〰 지지직 〰〰' : '〰〰〰〰〰〰');
        if (d <= 3) { if (!okSince) okSince = performance.now(); } else okSince = 0;
      };
      inp.addEventListener('input', check);
      const id = setInterval(() => { if (okSince && performance.now() - okSince > 600) { clearInterval(id); done(); } }, 100);
      cleanups.push(() => clearInterval(id));
      check();
    },

    /* 엔진 손 스캐너: 반대쪽 스캐너와 동시에 누르고 있기 */
    scanner(body, done, opts) {
      body.appendChild(h('p', 'task-hint', '손바닥을 대고 계속 누르고 있으세요. 반대쪽 스캐너도 다른 친구가 동시에 눌러야 해요!'));
      const pad = h('button', 'holdbtn scanner', '✋<br>누르고 있기');
      const status = h('p', 'task-hint', '');
      body.appendChild(pad); body.appendChild(status);
      let holding = false, beat = null;
      const down = (e) => {
        e.preventDefault();
        if (holding) return;
        holding = true; pad.classList.add('on');
        opts.onHold && opts.onHold(true);
        beat = setInterval(() => opts.onHold && opts.onHold(true), 400);
      };
      const up = () => {
        if (!holding) return;
        holding = false; pad.classList.remove('on');
        clearInterval(beat);
        opts.onHold && opts.onHold(false);
      };
      pad.addEventListener('pointerdown', down);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
      const id = setInterval(() => { status.textContent = opts.status ? opts.status() : ''; }, 200);
      cleanups.push(() => {
        up(); clearInterval(id);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
      });
    },
  };

  return { open, close, isOpen: () => !!overlay };
})();
