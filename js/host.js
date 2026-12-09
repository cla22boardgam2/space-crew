/* 선생님 화면: 방을 만들고 게임 판정 엔진을 돌립니다 */
(async function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const SS = {
    get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { } },
  };

  $('mode').textContent = Net.mode === 'firebase' ? (window.CLASS_DB ? '● 온라인 · 우리 반 서버 (' + window.CLASS_DB.split('.')[0].replace(/-default-rtdb$/, '') + ')' : '● 온라인 모드 (Firebase)') : '● 로컬 테스트 모드 (이 컴퓨터의 탭끼리만 연결)';
  if (Net.mode === 'firebase') $('mode').classList.add('online');
  // 우리 반 서버를 쓰면 학생 주소에도 ?db= 를 붙여 보여 준다
  $('join-url').textContent = location.href.replace(/host\.html.*$/, '').replace(/^https?:\/\//, '') + (window.CLASS_DB ? '?db=' + window.CLASS_DB : '');

  await Net.ready;

  /* ---------- 방 만들기 / 이어서 열기 ---------- */
  let hostId = SS.get('sc_host_id');
  if (!hostId) { hostId = 'teacher-' + Math.random().toString(36).slice(2, 10); SS.set('sc_host_id', hostId); }
  let code = SS.get('sc_host_room');
  if (code) {
    const meta = await Net.get('rooms/' + code + '/meta');
    if (!meta) code = null;
  }
  if (!code) code = await createRoom(hostId, 'teacher');
  SS.set('sc_host_room', code);
  const base = 'rooms/' + code;
  $('code').textContent = code;
  document.title = '방 ' + code + ' · 우주탐사선';
  await Net.update(base + '/meta', { closed: null, hostAt: Net.now(), owner: hostId, ownerType: 'teacher' });
  Net.onDisconnectSet(base + '/meta/closed', true);

  // 엔진이 준비되는 도중(로컬 테스트 모드에서는 바로) 화면 갱신을 부르면 아래 P·HS 가 아직 없어 멈춘다 → 준비가 끝난 뒤부터 그린다(맨 끝에서 한 번 render)
  let E = null;
  E = await createEngine(base, hostId, () => { if (E) render(); });
  const P = () => E.players;
  const HS = () => E.state;
  const pname = id => (P()[id] && P()[id].name) || '??';

  /* ---------- 설정 폼 ---------- */
  const SET_KEYS = ['mission', 'grade', 'map', 'events', 'impostors', 'killCooldown', 'tasks', 'discuss', 'vote', 'confirmEject', 'anonymousVotes', 'maxPlayers'];
  function fillSettings() {
    if (HS().phase === 'lobby') renderJobSettings($('s-jobs'), E.settings, p => E.setSettings(p));
    renderQuizSettings($('s-quiz'), E.settings, p => E.setSettings(p));
    $('row-grade').classList.toggle('hidden', E.settings.mission !== 'quiz');
    SET_KEYS.forEach(k => {
      const el = $('s-' + k);
      if (document.activeElement !== el) {
        if (el.type === 'checkbox') el.checked = !!E.settings[k]; else el.value = E.settings[k];
      }
      el.disabled = HS().phase !== 'lobby';
    });
  }
  SET_KEYS.forEach(k => {
    $('s-' + k).addEventListener('change', e => {
      const el = e.target;
      let v = el.type === 'checkbox' ? el.checked : (k === 'map' || k === 'mission' ? el.value : Number(el.value));
      if (el.type === 'number') {
        v = Math.max(Number(el.min), Math.min(Number(el.max), v || Number(el.min)));
        el.value = v;
      }
      E.setSettings({ [k]: v });
    });
  });

  $('start').onclick = () => { $('start-err').textContent = E.start() || ''; };
  $('to-lobby').onclick = () => {
    if (HS().phase !== 'ended' && !confirm('진행 중인 게임을 끝내고 대기실로 돌아갈까요?')) return;
    E.toLobby();
  };
  $('detail').onchange = render;

  setInterval(renderPhase, 250);
  setInterval(() => Net.update(base + '/meta', { hostAt: Net.now() }), 15000);

  /* ---------- 화면 그리기 ---------- */
  function render() {
    const players = P(), hs = HS(), roles = E.roles;
    const ids = orderedIds(players);
    $('pcount').textContent = ids.length;
    const list = $('plist');
    list.innerHTML = '';
    ids.forEach(id => {
      const p = players[id];
      const c = document.createElement('div');
      c.className = 'pcard' + (p.online === false ? ' off' : '');
      c.appendChild(avatarCanvas(colorHex(p.color), 70, { ghost: hs.alive && hs.alive[id] === false, hat: p.hat || '' }));
      const nm = document.createElement('div');
      nm.className = 'nm';
      nm.textContent = p.name + (p.online === false ? ' (끊김)' : '');
      c.appendChild(nm);
      const k = document.createElement('button');
      k.className = 'kick'; k.textContent = '✕'; k.title = '내보내기';
      k.onclick = () => { if (confirm(pname(id) + ' 학생을 방에서 내보낼까요?')) E.kick(id); };
      c.appendChild(k);
      list.appendChild(c);
    });
    const lobby = hs.phase === 'lobby';
    $('lobby-ctrl').classList.toggle('hidden', !lobby);
    $('game-ctrl').classList.toggle('hidden', lobby);
    $('start').disabled = ids.length < GAME.MIN_PLAYERS;
    fillSettings();
    if (!lobby) {
      $('hbar').style.width = (hs.taskTotal ? (hs.taskDone / hs.taskTotal * 100) : 0) + '%';
      const det = $('detail').checked;
      const al = $('alive');
      al.innerHTML = '';
      orderedIds(players, Object.keys(hs.alive || {})).forEach(id => {
        const s = document.createElement('span');
        if (det || hs.phase === 'ended') {
          const jd = roleDef(E.jobs[id]);
          s.textContent = pname(id) + (jd ? ' · ' + jd.icon + jd.name : '') + (roles[id] === 'impostor' ? ' 🔪' : '');
          if (roles[id] === 'impostor') s.className = 'imp';
          if (!E.isAlive(id)) s.classList.add('dead');
        } else s.textContent = pname(id);
        al.appendChild(s);
      });
    }
    renderPhase();
  }
  function renderPhase() {
    const hs = HS(), ph = $('phase'), sub = $('phase-sub');
    const t = Net.now();
    const ids = Object.keys(hs.alive || {});
    const aliveN = ids.filter(E.isAlive).length;
    if (hs.phase === 'playing') {
      ph.textContent = '🛰 게임 진행 중';
      sub.textContent = '생존 ' + aliveN + '명 / ' + ids.length + '명 · 미션 ' + (hs.taskDone || 0) + '/' + (hs.taskTotal || 0);
    } else if (hs.phase === 'meeting' && hs.meeting) {
      const m = hs.meeting;
      const voting = t >= m.discussEnd;
      const left = Math.max(0, Math.ceil(((voting ? m.voteEnd : m.discussEnd) - t) / 1000));
      ph.textContent = (m.type === 'report' ? '📢 탈락자 발견 회의' : '🚨 긴급 회의') + ' · ' + (voting ? '투표 ' : '토론 ') + left + '초';
      sub.textContent = pname(m.caller) + ' 학생이 회의를 열었어요. 투표 ' + Object.keys(hs.votes || {}).length + '/' + aliveN;
    } else if (hs.phase === 'ejecting' && hs.eject) {
      ph.textContent = '🗳 투표 결과';
      sub.textContent = hs.eject.target ? pname(hs.eject.target) + ' 학생이 추방되었어요.' : '아무도 추방되지 않았어요. (' + hs.eject.reason + ')';
    } else if (hs.phase === 'ended') {
      ph.textContent = hs.winner === 'crew' ? '🎉 크루원 승리!' : '🔪 배신자 승리!';
      sub.textContent = (hs.reason || '') + ' 다음 판은 아래 버튼으로 대기실로 돌아간 뒤 시작하세요.';
    }
    $('to-lobby').textContent = hs.phase === 'ended' ? '↩ 대기실로 (다음 판 준비)' : '⏹ 게임 끝내고 대기실로';
  }
  startUpdateCheck();
  render();
})();
