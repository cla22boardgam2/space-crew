/* 학생(플레이어) 화면 */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  // 로컬 테스트 모드에서는 탭마다 다른 사람이 되도록 sessionStorage 사용
  const store = (() => { try { return Net.mode === 'local' ? sessionStorage : localStorage; } catch (e) { return null; } })();
  const LS = {
    get(k) { try { return store && store.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { store && store.setItem(k, v); } catch (e) { } },
  };
  // 한 컴퓨터에서 여러 명을 시험할 때: index.html?p=2 처럼 번호를 붙이면 다른 사람으로 접속
  const slot = (new URLSearchParams(location.search).get('p') || '').replace(/\W/g, '');
  const PID_KEY = 'sc_pid' + slot;
  let pid = LS.get(PID_KEY);
  if (!pid) { pid = 'p' + Math.random().toString(36).slice(2, 10); LS.set(PID_KEY, pid); }

  $('mode').textContent = Net.mode === 'firebase' ? (window.CLASS_DB ? '● 온라인 · 우리 반 서버 (' + window.CLASS_DB.split('.')[0].replace(/-default-rtdb$/, '') + ')' : '● 온라인') : '● 로컬 테스트 모드';
  if (Net.mode === 'firebase') $('mode').classList.add('online');
  $('in-name').value = LS.get('sc_name') || '';
  $('in-code').value = LS.get('sc_code') || '';

  let code = null, base = null, joined = false;
  let P = {}, S = null, SEC = null, POS = {};
  let unsubs = [];
  const me = { x: MAP.button.x, y: MAP.button.y + 120, f: 1, moving: false, walk: 0 };
  const others = {};
  const fakeDone = {};
  let lastRound = null, lastMeetingId = null, wasAlive = null;
  let splashUntil = 0;
  let venting = null;          // 들어가 있는 환풍구 id
  let stunUntil = 0;           // 운석 충격으로 못 움직이는 시간 (performance 시간)
  let stunnedBy = null;        // 이미 어질어질 처리한 운석 이벤트
  let fixing = null;           // 고치는 중인 방해 공작 {kind, part}
  let panel = null;            // 열려 있는 정보 창: sab | cams | admin | vitals

  /* ---------- 도우미 ---------- */
  function show(id) {
    ['screen-join', 'screen-lobby', 'game'].forEach(s => $(s).classList.toggle('hidden', s !== id));
  }
  function overlay(id, on) { $(id).classList.toggle('hidden', !on); }
  function message(text) { $('msg-text').innerHTML = text; overlay('ov-msg', true); }
  $('msg-ok').onclick = () => overlay('ov-msg', false);
  const hexOf = id => colorHex((P[id] || {}).color);
  const hatOf = id => (P[id] || {}).hat || '';
  const nameOf = id => (P[id] || {}).name || '??';
  const av = (id, size, o) => avatarCanvas(hexOf(id), size, Object.assign({ hat: hatOf(id) }, o || {}));
  const now = () => Net.now();
  const _txt = new Map();
  function setText(id, v) {
    v = String(v);
    if (_txt.get(id) === v) return;
    _txt.set(id, v);
    $(id).textContent = v;
  }
  function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }

  /* ---------- 방장(방을 만든 학생) ---------- */
  let META = {}, engine = null, enginePending = false, transferTimer = null;
  const iAmOwner = () => META.owner === pid;
  let beatAt = 0;
  const ownerGone = () => {
    const o = META.owner;
    if (!o || !P[o] || P[o].online === false) return true;
    return o !== pid && beatAt > 0 && Net.now() - beatAt > 8000;
  };
  setInterval(() => { if (joined && META.ownerType === 'student') syncOwner(); }, 2000);
  async function syncOwner() {
    if (!joined) return;
    if (engine && !engine.alive) engine = null;
    if (iAmOwner()) {
      if (!engine && !enginePending) {
        enginePending = true;
        try { engine = await createEngine(base, pid, () => { renderLobby(); }); } catch (e) { console.error(e); }
        enginePending = false;
        renderLobby();
      }
    } else if (engine) { engine.destroy(); engine = null; }
    // 학생이 만든 방에서 방장이 나가거나 연결이 끊기면, 먼저 들어온 학생이 이어받는다
    if (META.ownerType === 'student' && ownerGone() && !transferTimer) {
      transferTimer = setTimeout(() => {
        transferTimer = null;
        if (!joined || !ownerGone()) return;
        // 잠든 방장은 '접속 중'으로 남아 있을 수 있어서 후보에서 뺀다
        const next = orderedIds(P).find(id => P[id].online !== false && id !== META.owner);
        if (next === pid) Net.update(base + '/meta', { owner: pid });
      }, 3000);
    }
  }

  $('btn-create').onclick = async () => {
    const err = $('join-err');
    if (!$('in-name').value.trim()) { err.textContent = '이름을 먼저 입력해 주세요.'; return; }
    err.textContent = '방을 만드는 중...';
    $('btn-create').disabled = true;
    try {
      await Net.ready;
      $('in-code').value = await createRoom(pid, 'student');
      await join();
    } catch (e) {
      console.error(e);
      err.textContent = '방을 만들지 못했어요. 인터넷 연결을 확인해 주세요.';
    } finally { $('btn-create').disabled = false; }
  };
  $('btn-start').onclick = () => { if (engine) $('start-err').textContent = engine.start() || ''; };
  $('btn-again').onclick = () => { if (engine) engine.toLobby(); };
  $('btn-abort').onclick = () => { if (engine && confirm('게임을 끝내고 모두 대기실로 돌아갈까요?')) engine.toLobby(); };
  ['impostors', 'tasks', 'discuss'].forEach(k => {
    $('o-' + k).addEventListener('change', e => { if (engine) engine.setSettings({ [k]: Number(e.target.value) }); });
  });
  $('o-map').addEventListener('change', e => { if (engine) engine.setSettings({ map: e.target.value }); });
  $('o-events').addEventListener('change', e => { if (engine) engine.setSettings({ events: e.target.value === '1' }); });
  $('o-mission').addEventListener('change', e => { if (engine) engine.setSettings({ mission: e.target.value }); });
  $('o-grade').addEventListener('change', e => { if (engine) engine.setSettings({ grade: Number(e.target.value) }); });
  let SETTINGS = Object.assign({}, DEFAULT_SETTINGS);

  /* ---------- 참가 ---------- */
  $('btn-join').onclick = join;
  $('in-code').addEventListener('keydown', e => { if (e.key === 'Enter') join(); });
  async function join() {
    const err = $('join-err');
    const name = $('in-name').value.trim();
    const c = $('in-code').value.trim();
    if (!name) { err.textContent = '이름을 입력해 주세요.'; return; }
    if (!/^\d{4}$/.test(c)) { err.textContent = '방 번호 4자리를 입력해 주세요.'; return; }
    err.textContent = '접속 중...';
    $('btn-join').disabled = true;
    try {
      await Net.ready;
      // 네 가지를 한꺼번에 물어본다 (하나씩 기다리면 인터넷 왕복이 네 번)
      const r = 'rooms/' + c + '/';
      const [meta, players0, phase, settings0] = await Promise.all([
        Net.get(r + 'meta'), Net.get(r + 'players'), Net.get(r + 'state/phase'), Net.get(r + 'settings')]);
      if (!meta || meta.closed) { err.textContent = '방을 찾을 수 없어요. 번호를 확인해 주세요.'; return; }
      const players = players0 || {};
      const state = { phase };
      const settings = Object.assign({}, DEFAULT_SETTINGS, settings0 || {});
      const existing = players[pid];
      if (!existing) {
        if (state.phase && state.phase !== 'lobby') { err.textContent = '이미 게임이 시작됐어요. 다음 판을 기다려 주세요.'; return; }
        if (Object.keys(players).length >= settings.maxPlayers) { err.textContent = '방이 가득 찼어요. (최대 ' + settings.maxPlayers + '명)'; return; }
      }
      LS.set('sc_name', name); LS.set('sc_code', c); LS.set('sc_at', String(Date.now()));
      code = c; base = 'rooms/' + c;
      const data = { name, joinedAt: existing ? existing.joinedAt : Net.now(), online: true };
      if (!existing && LS.get('sc_hat')) data.hat = LS.get('sc_hat');
      await Net.update(base + '/players/' + pid, data);
      Net.onDisconnectSet(base + '/players/' + pid + '/online', false);
      err.textContent = '';
      joined = true;
      startLoop();
      subscribe();
      goFullscreen();
    } catch (e) {
      console.error(e);
      err.textContent = '접속에 실패했어요. 인터넷 연결을 확인해 주세요.';
    } finally {
      $('btn-join').disabled = false;
    }
  }
  function leave(msg) {
    unsubs.forEach(f => f()); unsubs = [];
    if (engine) { engine.destroy(); engine = null; }
    if (transferTimer) { clearTimeout(transferTimer); transferTimer = null; }
    META = {};
    joined = false; S = null; SEC = null; P = {}; POS = {};
    Object.keys(others).forEach(k => delete others[k]);
    lastRound = null; lastMeetingId = null; wasAlive = null; venting = null;
    Tasks.close(); closePanel();
    ['ov-role', 'ov-dead', 'ov-meeting', 'ov-eject', 'ov-end'].forEach(o => overlay(o, false));
    closeMinimap();
    $('bomb-alert').classList.add('hidden');   // 게임 화면 밖에 있는 알림이라 따로 치운다
    show('screen-join');
    if (msg) message(msg);
  }
  function leaveRoom() {
    if (base && iAmOwner() && META.ownerType === 'student') {
      const next = orderedIds(P).find(id => id !== pid && P[id].online !== false);
      if (next) Net.update(base + '/meta', { owner: next });
    }
    if (base) { Net.remove(base + '/players/' + pid); Net.remove(base + '/pos/' + pid); }
    LS.set('sc_at', '0');
    leave();
  }
  $('btn-leave').onclick = leaveRoom;
  // 게임 도중에 나가기: 나가면 이번 판에서는 탈락으로 처리된다
  const exitAsk = () => {
    const playing = S && S.phase !== 'lobby' && S.phase !== 'ended' && inGame();
    if (confirm(playing ? '게임에서 나갈까요?\n나가면 이번 판에서는 탈락 처리되고, 다음 판부터 다시 들어올 수 있어요.' : '방에서 나갈까요?')) leaveRoom();
  };
  $('btn-exit').onclick = exitAsk;
  $('btn-exit-end').onclick = exitAsk;

  // 전체화면은 쓰지 않는다 (선생님 요청). 화면이 꺼지지 않게만 한다
  function goFullscreen() {
    try { if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => { }); } catch (e) { }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && joined) {
      try { if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => { }); } catch (e) { }
      Net.update(base + '/players/' + pid, { online: true });
    }
  });

  function subscribe() {
    beatAt = 0;
    unsubs.push(Net.on(base + '/beat', v => { beatAt = v || 1; }));
    // 와이파이가 잠깐 끊겼다 이어지면 다시 '접속 중'으로 표시 (안 하면 계속 '끊김'으로 남아 투표·시작 인원에서 빠짐)
    unsubs.push(Net.onConnected(c => {
      if (!c || !joined) return;
      Net.onDisconnectSet(base + '/players/' + pid + '/online', false);
      Net.update(base + '/players/' + pid, { online: true });
    }));
    unsubs.push(Net.on(base + '/players', v => {
      P = v || {};
      if (joined && !P[pid]) { leave('방장이 방에서 내보냈어요.'); return; }
      syncOwner();
      renderLobby();
    }));
    unsubs.push(Net.on(base + '/secret/' + pid, v => {
      const prevNote = SEC && SEC.note && SEC.note.t;
      SEC = v;
      renderTaskList();
      if (SEC && SEC.note && SEC.note.t !== prevNote && Net.now() - SEC.note.t < 15000) toast(SEC.note.text);
      if (!$('ov-dead').classList.contains('hidden')) renderDeadBy();
      if (S && S.phase === 'meeting') renderMeeting();
    }));
    const onPos = (id, p) => {
      if (!p) return;
      POS[id] = p;
      if (id === pid) return;
      let o = others[id];
      if (!o) o = others[id] = { x: p.x, y: p.y, walk: 0 };
      o.tx = p.x; o.ty = p.y; o.f = p.f; o.m = p.m; o.v = p.v || null;
    };
    unsubs.push(Net.onChildren(base + '/pos', {
      added: onPos, changed: onPos,
      removed: id => { delete POS[id]; delete others[id]; },
    }));
    unsubs.push(Net.on(base + '/meta', v => {
      const wasClosed = META.closed;
      META = v || {};
      if (META.closed && !wasClosed && joined && META.ownerType !== 'student') message('선생님 화면이 닫혔어요.<br>선생님이 다시 열 때까지 기다려 주세요.');
      syncOwner();
      renderLobby();
      $('btn-abort').classList.toggle('hidden', !iAmOwner());
    }));
    unsubs.push(Net.on(base + '/settings', v => { SETTINGS = Object.assign({}, DEFAULT_SETTINGS, v || {}); renderLobby(); }));
    unsubs.push(Net.on(base + '/state', v => { S = v || { phase: 'lobby' }; onState(); }));
  }

  /* ---------- 상태 변화 처리 ---------- */
  function inGame() { return !!(S && S.alive && pid in S.alive); }
  function amAlive() { return !!(S && S.alive && S.alive[pid]); }
  function isImp() { return !!(SEC && SEC.role === 'impostor'); }
  function myJob() { return SEC ? roleDef(SEC.job) : null; }
  function fakeTasks() { return !!(SEC && SEC.role !== 'crew'); }
  // 덫에 걸려 못 움직이는 중
  function stunned() { return !!(SEC && SEC.stun && SEC.stun > Net.now() && amAlive()); }
  function canVent() { const j = myJob(); return isImp() || !!(j && j.vents); }
  function isInvis(id) { return !!(S && S.invis && S.invis[id] > Net.now()); }
  // 변신술사가 변신 중이면 다른 사람 모습으로 보인다
  function lookOf(id) {
    const d = S && S.disguise && S.disguise[id];
    return (d && d.until > Net.now() && P[d.as]) ? d.as : id;
  }
  let toastTimer = null;
  function toast(text) {
    const t = $('toast');
    t.textContent = text;
    t.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.add('hidden'), 6000);
  }
  function commsDown() { return !!(S && S.sab && S.sab.kind === 'comms'); }

  function onState() {
    const ph = S.phase;
    if (ph === 'lobby' || !inGame()) {
      Tasks.close(); closePanel(); venting = null;
      ['ov-role', 'ov-dead', 'ov-meeting', 'ov-eject', 'ov-end'].forEach(o => overlay(o, false));
      show('screen-lobby');
      lastRound = S.round; wasAlive = null;
      renderLobby();
      return;
    }
    // 이번 판 맵으로 바꾸기
    const mid = S.map || 'ship';
    if (mid !== drawnMap) { setMap(mid); drawStaticMap(); }
    show('game');
    resize();
    // 새 게임 시작
    if (S.round !== lastRound) {
      lastRound = S.round;
      lastMeetingId = null;
      Object.keys(fakeDone).forEach(k => delete fakeDone[k]);
      wasAlive = true; venting = null;
      placeAtSpawn();
      if (ph === 'playing' && Net.now() - (S.startedAt || 0) < 8000) showRole();
    }
    // 내가 탈락함
    const alive = amAlive();
    if (wasAlive && !alive && ph === 'playing') {
      Tasks.close(); closePanel(); venting = null;
      renderDeadBy();
      overlay('ov-dead', true);
      setTimeout(() => overlay('ov-dead', false), 4000);
    }
    wasAlive = alive;

    // 고치던 방해 공작이 끝났으면 창 닫기
    if (fixing) {
      const s = S.sab;
      if (!s || s.kind !== fixing.kind || (s.kind === 'oxygen' && s.fixed && s.fixed[fixing.part])) { Tasks.close(); fixing = null; }
    }

    if (ph === 'meeting' && S.meeting) {
      if (S.meeting.id !== lastMeetingId) {
        lastMeetingId = S.meeting.id;
        Tasks.close(); closePanel(); fixing = null; venting = null;
        closeMinimap();
        overlay('ov-dead', false);
        placeAtSpawn();
        selVote = null;
      }
      overlay('ov-meeting', true);
      renderMeeting();
    } else overlay('ov-meeting', false);

    if (ph === 'ejecting' && S.eject) { overlay('ov-eject', true); renderEject(); } else overlay('ov-eject', false);
    if (ph === 'ended') { Tasks.close(); closePanel(); overlay('ov-end', true); renderEnd(); } else overlay('ov-end', false);

    renderTaskList();
  }

  function renderDeadBy() {
    const killer = SEC && SEC.killedBy;
    const by = $('dead-by');
    by.innerHTML = '';
    if (killer) {
      by.appendChild(av(killer, 110));
      by.appendChild(el('p', 'mid', '<b style="color:var(--imp)">' + escapeHtml(nameOf(killer)) + '</b>에게 당했어요!'));
    }
  }

  function placeAtSpawn() {
    const ids = orderedIds(P, Object.keys(S.alive || {}));
    const i = Math.max(0, ids.indexOf(pid));
    const p = spawnSlot(i, ids.length);
    me.x = p.x; me.y = p.y;
    sendPos(true);
  }

  function showRole() {
    if (!SEC) { setTimeout(showRole, 200); return; }
    const box = $('role-box');
    box.innerHTML = '';
    const imp = isImp();
    const job = myJob();
    const teamCls = imp ? 'role-imp' : (SEC.role === 'neutral' ? 'role-neu' : 'role-crew');
    box.appendChild(el('p', 'big ' + teamCls, (job ? job.icon + ' ' + job.name : (imp ? '배신자' : '크루원'))));
    box.appendChild(el('p', 'mid', '<b class="' + teamCls + '">' + TEAM_LABEL[SEC.role] + '</b>' + (job ? '<br>' + escapeHtml(job.desc) : '')));
    if (SEC.bounty) box.appendChild(el('p', 'mid role-neu', '🎯 내 목표: <b>' + escapeHtml(nameOf(SEC.bounty)) + '</b>'));
    box.appendChild(av(pid, 130));
    if (SEC.role === 'neutral') {
      box.appendChild(el('p', 'mid', '나만의 승리 조건을 노리세요! 미션 목록은 하는 척만 할 수 있어요.'));
    } else if (imp) {
      const partners = (SEC.partners || []).map(nameOf);
      box.appendChild(el('p', 'mid', '들키지 않게 크루원을 탈락시키세요!<br>⚡방해 공작과 🕳환풍구를 쓸 수 있어요.' +
        (partners.length ? '<br><b style="color:var(--imp)">함께하는 배신자: ' + partners.map(escapeHtml).join(', ') + '</b>' : '')));
    } else {
      box.appendChild(el('p', 'mid', '미션을 모두 완료하고,<br>우리 중에 숨은 배신자를 찾아내세요!<br>배신자는 ' + (S.impCount || 1) + '명입니다.'));
    }
    overlay('ov-role', true);
    splashUntil = performance.now() + 4000;
    setTimeout(() => overlay('ov-role', false), 4000);
  }

  /* ---------- 대기실 ---------- */
  function renderLobby() {
    if (!joined) return;
    $('lb-code').textContent = code;
    const ids = orderedIds(P);
    $('lb-count').textContent = ids.length;
    const owner = iAmOwner();
    $('lb-wait').textContent = owner
      ? '👑 내가 방장이에요! 친구들에게 방 번호를 알려 주세요. ' + GAME.MIN_PLAYERS + '명 이상 모이면 시작할 수 있어요.'
      : (META.ownerType === 'student'
        ? '👑 방장 ' + ((P[META.owner] || {}).name || '') + '이(가) 게임을 시작할 때까지 기다려 주세요.'
        : '선생님이 게임을 시작할 때까지 기다려 주세요.');
    $('owner-ctrl').classList.toggle('hidden', !owner || !engine);
    // 이번 판 맵
    const mid = SETTINGS.map || 'ship';
    $('map-name').textContent = mapName(mid);
    drawPreview(mid);
    $('mission-name').textContent = missionLabel(SETTINGS);
    // 과목 문제 모드면 문제와 내 기록을 미리 받아 둔다
    if (SETTINGS.mission === 'quiz' && P[pid] && P[pid].name) QuizPlay.prepare(SETTINGS.grade, P[pid].name);
    if (owner && engine) {
      const s = engine.settings;
      renderJobSettings($('o-jobs'), s, p => engine.setSettings(p));
      renderQuizSettings($('o-quiz'), s, p => engine.setSettings(p));
      $('o-grade-row').classList.toggle('hidden', s.mission !== 'quiz');
      if (document.activeElement !== $('o-mission')) $('o-mission').value = s.mission === 'quiz' ? 'quiz' : 'game';
      if (document.activeElement !== $('o-grade')) $('o-grade').value = String(s.grade || 3);
      if (document.activeElement !== $('o-events')) $('o-events').value = s.events === false ? '0' : '1';
      ['impostors', 'tasks', 'discuss', 'map'].forEach(k => { const e = $('o-' + k); if (document.activeElement !== e) e.value = String(s[k]); });
      const onlineN = ids.filter(id => P[id].online !== false).length;
      $('btn-start').disabled = onlineN < GAME.MIN_PLAYERS;
      const realImp = Math.max(1, Math.min(s.impostors, maxImpostors(onlineN)));
      $('imp-hint').textContent = '지금 ' + onlineN + '명 → 배신자 ' + realImp + '명으로 시작해요' +
        (realImp < s.impostors ? ' (배신자 ' + s.impostors + '명은 ' + IMP_MIN_PLAYERS[s.impostors] + '명 이상일 때 가능)' : '') + ' · 최대 ' + GAME.MAX_PLAYERS + '명';
    }
    const list = $('lb-list');
    // 명단이 그대로면 다시 그리지 않는다 (친구가 들어올 때마다 모두의 태블릿이 전부 다시 그리면 느려짐)
    const lsig = ids.map(id => id + ':' + P[id].name + ':' + P[id].color + ':' + (P[id].hat || '') + ':' + (P[id].online === false ? 0 : 1)).join(',') + '|' + META.owner + '|' + (owner && engine ? 1 : 0);
    if (list.dataset.sig === lsig) return renderHats();
    list.dataset.sig = lsig;
    list.innerHTML = '';
    ids.forEach(id => {
      const p = P[id];
      const c = el('div', 'pcard' + (id === pid ? ' me' : '') + (p.online === false ? ' off' : ''));
      c.appendChild(av(id, 72));
      const nm = el('div', 'nm'); nm.textContent = p.name + (id === pid ? ' (나)' : '');
      c.appendChild(nm);
      if (id === META.owner) c.appendChild(el('span', 'crown', '👑'));
      if (owner && engine && id !== pid) {
        const k = el('button', 'kick', '✕');
        k.onclick = () => { if (confirm(p.name + '을(를) 방에서 내보낼까요?')) engine.kick(id); };
        c.appendChild(k);
      }
      list.appendChild(c);
    });
    renderHats();
  }
  function renderHats() {
    // 모자 고르기
    const row = $('hat-row');
    const mine = hatOf(pid);
    if (row.dataset.sig !== (P[pid] || {}).color + '|' + mine) {
      row.dataset.sig = (P[pid] || {}).color + '|' + mine;
      row.innerHTML = '';
      HATS.forEach(hat => {
        const b = el('button', 'hatbtn' + (hat.id === mine ? ' sel' : ''));
        b.title = hat.name;
        b.appendChild(avatarCanvas(hexOf(pid), 56, { hat: hat.id }));
        b.onclick = () => { LS.set('sc_hat', hat.id); Net.update(base + '/players/' + pid, { hat: hat.id || null }); };
        row.appendChild(b);
      });
    }
  }

  /* ---------- 미션 목록 ---------- */
  function myDone(sid) {
    if (fakeTasks()) return !!(fakeDone[sid] || (SEC && SEC.fdone && SEC.fdone[sid]));
    return !!(SEC && SEC.done && SEC.done[sid]);
  }
  // 배신자: 방해 공작을 쓰려면 앞으로 해야 할 가짜 미션 수
  function sabNeedLeft() {
    if (!isImp() || !S) return 0;
    const done = (SEC.tasks || []).filter(sid => myDone(sid)).length;
    return Math.max(0, (S.sabNeed || 0) - done);
  }
  let nearStation = null;
  function renderTaskList() {
    if (!SEC || !S || !inGame()) return;
    const imp = isImp();
    const job = myJob();
    $('role-chip').textContent = (job ? job.icon + ' ' + job.name : (imp ? '🔪 배신자' : '🧑‍🚀 크루원')) + (SEC.bounty ? ' · 목표 ' + nameOf(SEC.bounty) : '');
    $('role-chip').className = imp ? 'imp' : (SEC.role === 'neutral' ? 'neu' : 'crew');
    const ul = $('tl');
    ul.innerHTML = '';
    if (commsDown() && !fakeTasks()) {
      $('tl-title').textContent = '📡 통신 장애';
      ul.appendChild(el('li', '', '미션 목록을 볼 수 없어요'));
      $('tbar').style.width = '0%';
    } else {
      const need = sabNeedLeft();
      $('tl-title').textContent = fakeTasks() ? (need > 0 ? '🎭 가짜 미션 · ' + need + '개 더 하면 방해 공작 가능' : '🎭 가짜 미션 (하는 척만!)') : '내 미션';
      (SEC.tasks || []).forEach(sid => {
        const s = stationById(sid);
        if (!s) return;
        const li = el('li');
        li.textContent = (myDone(sid) ? '✔ ' : '• ') + roomName(s.room) + ': ' + s.name;
        if (myDone(sid)) li.className = 'done';
        else if (nearStation && nearStation.id === sid) li.className = 'near';
        ul.appendChild(li);
      });
      $('tbar').style.width = (S.taskTotal ? S.taskDone / S.taskTotal * 100 : 0) + '%';
    }
    $('btn-kill').classList.toggle('hidden', !imp || !amAlive() || !!(job && job.noKill));
    $('btn-sab').classList.toggle('hidden', !imp);
    $('ghost-banner').classList.toggle('hidden', amAlive());
  }

  /* ---------- 행동 ---------- */
  function act(type, data) {
    if (!base) return;
    Net.push(base + '/actions', Object.assign({ pid, type, t: Net.now() }, data || {}));
  }
  let near = {};
  function canAct() { return S && S.phase === 'playing' && !Tasks.isOpen() && !panel && performance.now() > splashUntil; }

  $('btn-use').onclick = () => {
    if (!canAct() || venting) return;
    if (near.button) {
      if (near.buttonWait > 0) return;
      if (confirm('긴급 회의를 열까요? (한 게임에 한 번만 쓸 수 있어요)')) act('emergency');
      return;
    }
    if (near.fix) { openFix(near.fix); return; }
    if (near.stairs) { useStairs(near.stairs); return; }
    if (near.console) { openPanel(near.console.id); return; }
    const s = near.station;
    if (!s) return;
    const fake = fakeTasks();
    const quiz = SETTINGS.mission === 'quiz';
    Tasks.open(quiz ? 'quiz' : s.type, s.name, () => {
      if (fake) { fakeDone[s.id] = true; renderTaskList(); act('fakeTask', { station: s.id }); }
      else act('task', { station: s.id });
    }, { fake, quiz: quiz ? { settings: SETTINGS, name: (P[pid] || {}).name || pid } : null });
    stopJoy();
  };
  $('btn-report').onclick = () => { if (canAct() && near.body) act('report', { body: near.body }); };
  $('btn-kill').onclick = () => {
    if (!canAct() || !near.target || venting) return;
    if (((SEC && SEC.kcd) || 0) > Net.now()) return;
    const t = others[near.target];
    act('kill', { target: near.target });
    if (t) { me.x = t.x; me.y = t.y; sendPos(true); } // 탈락시킨 자리로 순간 이동
  };
  $('btn-ab').onclick = () => {
    const job = myJob();
    if (!job || !canAct() || venting) return;
    if (job.client) { openPanel(job.client); return; }
    if (job.target === 'player' && near.abTarget) act('ability', { job: job.id, target: near.abTarget });
    else if (job.target === 'body' && near.abBody) act('ability', { job: job.id, body: near.abBody });
    else if (job.target === 'none') act('ability', { job: job.id });
  };
  $('btn-pass').onclick = () => { if (canAct() && near.passTarget) act('bombPass', { target: near.passTarget }); };
  $('role-chip').onclick = () => {
    const job = myJob();
    if (job) message('<b>' + job.icon + ' ' + escapeHtml(job.name) + '</b> · ' + TEAM_LABEL[SEC.role] + '<br><br>' + escapeHtml(job.desc) + (job.tip ? '<br><br>💡 ' + escapeHtml(job.tip) : '') +
      (SEC.bounty ? '<br><br>🎯 내 목표: <b>' + escapeHtml(nameOf(SEC.bounty)) + '</b>' : ''));
  };
  $('btn-sab').onclick = () => { if (S && S.phase === 'playing' && !Tasks.isOpen()) openPanel('sab'); };
  $('btn-vent').onclick = () => {
    if (!canAct() || !near.vent) return;
    venting = near.vent.id;
    me.x = near.vent.x; me.y = near.vent.y;
    sendPos(true); stopJoy(); renderVentUI();
  };
  function renderSoundBtn() { $('btn-sound').textContent = Sound.on ? '🔊' : '🔇'; }
  $('btn-sound').onclick = () => { Sound.toggle(); renderSoundBtn(); toast(Sound.on ? '🔊 소리·진동 켜짐' : '🔇 소리·진동 꺼짐'); };
  renderSoundBtn();
  $('btn-map').onclick = () => {
    mapOpen = !mapOpen;
    $('minimap').classList.toggle('hidden', !mapOpen);
    if (mapOpen) drawMinimap();
  };

  function renderVentUI() {
    const ui = $('vent-ui');
    ui.classList.toggle('hidden', !venting);
    if (!venting) return;
    const v = MAP.vents.find(x => x.id === venting);
    const box = $('vent-links');
    box.innerHTML = '';
    v.links.forEach(lid => {
      const l = MAP.vents.find(x => x.id === lid);
      const b = el('button', 'btn', '➡ ' + roomName(l.room));
      b.onclick = () => { venting = l.id; me.x = l.x; me.y = l.y; sendPos(true); renderVentUI(); };
      box.appendChild(b);
    });
    const out = el('button', 'btn green', '⬆ 나가기');
    out.onclick = () => { venting = null; sendPos(true); renderVentUI(); };
    box.appendChild(out);
  }

  /* ---------- 계단 ---------- */
  function useStairs(st) {
    const to = MAP.stairs.find(x => x.id === st.to);
    if (!to) return;
    stopJoy();
    const fade = $('stair-fade');
    fade.textContent = floorAt(to.y) === 2 ? '⬆ 2층으로 올라가는 중...' : '⬇ 1층으로 내려가는 중...';
    fade.classList.remove('hidden');
    splashUntil = performance.now() + 600;
    setTimeout(() => {
      const p = stairLanding(to);
      me.x = p.x; me.y = p.y;
      sendPos(true);
      setTimeout(() => fade.classList.add('hidden'), 250);
    }, 350);
  }

  /* ---------- 방해 공작 고치기 ---------- */
  function openFix(f) {
    const job = myJob();
    if (job && job.quickFix && f.id !== 'reactor') {
      act('fix', { kind: f.id, part: f.part });
      toast('🛠 수리공 솜씨로 바로 고쳤어요!');
      return;
    }
    fixing = { kind: f.id, part: f.part };
    const clear = () => { fixing = null; };
    if (f.id === 'lights') Tasks.open('switches', f.name, () => { act('fix', { kind: 'lights' }); clear(); });
    else if (f.id === 'comms') Tasks.open('dial', f.name, () => { act('fix', { kind: 'comms' }); clear(); });
    else if (f.id === 'oxygen') Tasks.open('code', f.name + ' (' + roomName(f.room) + ')', () => { act('fix', { kind: 'oxygen', part: f.part }); clear(); }, { code: OXYGEN_CODE });
    else if (f.id === 'reactor') {
      const other = f.part === 'a' ? 'b' : 'a';
      Tasks.open('scanner', f.name, null, {
        onHold: on => act('hold', { part: f.part, on }),
        status: () => {
          const h = S && S.sab && S.sab.holds && S.sab.holds[other];
          return (h && now() - h.t < 1500) ? '반대쪽 스캐너: ✅ ' + nameOf(h.pid) + '이(가) 누르는 중!' : '반대쪽 스캐너: 아무도 누르고 있지 않아요...';
        },
      });
    }
    stopJoy();
  }

  /* ---------- 정보 창 ---------- */
  $('panel-close').onclick = closePanel;
  function closePanel() { panel = null; overlay('ov-panel', false); }
  function openPanel(kind) {
    panel = kind;
    stopJoy();
    $('panel-title').textContent = { sab: '⚡ 방해 공작', cams: '📹 보안 카메라', admin: '🗺 승무원 위치판', vitals: '💓 생체 신호' }[kind];
    const body = $('panel-body');
    body.innerHTML = '';
    if (kind === 'cams') {
      const g = el('div', 'cam-grid');
      MAP.cameras.forEach((c, i) => {
        const f = el('figure');
        const cv2 = document.createElement('canvas'); cv2.width = 480; cv2.height = 320; cv2.id = 'cam' + i;
        f.appendChild(cv2); f.appendChild(el('figcaption', '', escapeHtml(c.name)));
        g.appendChild(f);
      });
      body.appendChild(g);
    } else if (kind === 'admin') {
      const cv2 = document.createElement('canvas'); cv2.id = 'admin-cv'; cv2.style.width = '100%'; cv2.style.borderRadius = '12px';
      cv2.width = 960; cv2.height = Math.round(960 * MAP.h / MAP.w);
      body.appendChild(cv2);
    }
    overlay('ov-panel', true);
    refreshPanel();
  }
  function refreshPanel() {
    if (!panel || !S) return;
    if (S.phase !== 'playing') { closePanel(); return; }
    const body = $('panel-body');
    const t = now();
    if (panel === 'sab') {
      body.innerHTML = '';
      const ready = Math.ceil(((S.sabReady || 0) - t) / 1000);
      const needLeft = sabNeedLeft();
      body.appendChild(el('p', 'hint', needLeft > 0 ? '🔒 가짜 미션을 ' + needLeft + '개 더 해야 방해 공작과 문 잠그기를 쓸 수 있어요.' : S.sab ? '지금 방해 공작이 진행 중이에요.' : (ready > 0 ? '다음 방해 공작까지 ' + ready + '초' : '하나를 골라 방해하세요!')));
      const g = el('div', 'sab-grid');
      Object.keys(SABOTAGE).forEach(k => {
        const info = SABOTAGE[k];
        const b = el('button', 'btn', info.icon + ' ' + info.name + '<small>' + (info.critical ? '⏱ ' + SAB_CRITICAL_SEC + '초 안에 못 고치면 배신자 승리' : '크루원을 불편하게 해요') + '</small>');
        b.disabled = !!S.sab || ready > 0 || needLeft > 0;
        b.onclick = () => { act('sabotage', { kind: k }); closePanel(); };
        g.appendChild(b);
      });
      body.appendChild(g);
      body.appendChild(el('h3', '', '🚪 문 잠그기 (' + DOOR_CLOSE_SEC + '초)'));
      const dg = el('div', 'door-grid');
      MAP.labels.forEach(r => {
        const left = Math.ceil((Math.max(((S.doorReady || {})[r.id]) || 0, S.doorStart || 0) - t) / 1000);
        const b = el('button', 'btn', '🚪 ' + r.name + (left > 0 ? ' (' + left + ')' : ''));
        b.disabled = left > 0 || needLeft > 0;
        b.onclick = () => { act('sabotage', { kind: 'doors', room: r.id }); };
        dg.appendChild(b);
      });
      body.appendChild(dg);
    } else if (panel === 'vitals') {
      body.innerHTML = '';
      if (commsDown()) { body.appendChild(el('p', 'mid', '📡 통신 장애로 볼 수 없어요')); return; }
      const g = el('div', 'vitals');
      orderedIds(P, Object.keys(S.alive || {})).forEach(id => {
        const d = el('div');
        d.appendChild(av(id, 40));
        d.appendChild(el('span', '', escapeHtml(nameOf(id))));
        const off = P[id] && P[id].online === false;
        const st = S.alive[id] ? (off ? ['off', '연결 끊김'] : ['ok', '정상']) : ['dead', '탈락'];
        d.appendChild(el('span', 'st ' + st[0], st[1]));
        g.appendChild(d);
      });
      body.appendChild(g);
    }
  }
  function drawCams() {
    const closed = closedDoors(S, now());
    MAP.cameras.forEach((c, i) => {
      const cv2 = $('cam' + i);
      if (!cv2) return;
      const g = cv2.getContext('2d');
      if (commsDown()) {
        for (let k = 0; k < 400; k++) { const v = Math.random() * 255 | 0; g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'; g.fillRect(Math.random() * 480, Math.random() * 320, 8, 8); }
        g.fillStyle = '#000a'; g.fillRect(140, 135, 200, 50);
        g.fillStyle = '#fff'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center'; g.fillText('신호 없음', 240, 168);
        return;
      }
      const vw = 600 * MAP_SCALE, vh = 400 * MAP_SCALE, sx = c.x - vw / 2, sy = c.y - vh / 2, k = 480 / vw;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = '#000'; g.fillRect(0, 0, 480, 320);
      g.drawImage(mapCv, sx * MAP_RES, sy * MAP_RES, vw * MAP_RES, vh * MAP_RES, 0, 0, 480, 320);
      g.setTransform(k, 0, 0, k, -sx * k, -sy * k);
      drawDoors(g, closed);
      if (S.bodies) for (const id in S.bodies) drawBody(g, S.bodies[id].x, S.bodies[id].y, hexOf(id), S.bodies[id].bomb);
      const list = [];
      for (const id in others) {
        const o = others[id];
        if (!S.alive[id] || o.v || isInvis(id)) continue;
        list.push({ id, x: o.x, y: o.y, f: o.f, walk: o.walk, moving: !!o.m });
      }
      if (amAlive() && !venting && !isInvis(pid)) list.push({ id: pid, x: me.x, y: me.y, f: me.f, walk: me.walk, moving: me.moving });
      list.sort((a, b) => a.y - b.y).forEach(p => { const lk = lookOf(p.id); drawCrew(g, p.x, p.y, hexOf(lk), { facing: p.f, walk: p.walk, moving: p.moving, hat: hatOf(lk) }); });
      g.setTransform(1, 0, 0, 1, 0, 0);
    });
  }
  function drawAdmin() {
    const cv2 = $('admin-cv');
    if (!cv2) return;
    const g = cv2.getContext('2d');
    const k = cv2.width / MAP.w, ky = cv2.height / MAP.h;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#0b1226'; g.fillRect(0, 0, cv2.width, cv2.height);
    if (commsDown()) { g.fillStyle = '#fff'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.fillText('📡 통신 장애로 볼 수 없어요', cv2.width / 2, cv2.height / 2); return; }
    g.setTransform(k, 0, 0, ky, 0, 0);
    paintWalk(g, MAP, '#2a3552', 0);
    const count = {};
    const add = (x, y) => { const r = roomAt(x, y); if (r) count[r.id] = (count[r.id] || 0) + 1; };
    for (const id in others) if (S.alive[id] && !others[id].v) add(others[id].x, others[id].y);
    if (amAlive() && !venting) add(me.x, me.y);
    if (S.bodies) for (const id in S.bodies) add(S.bodies[id].x, S.bodies[id].y);
    MAP.labels.forEach(r => {
      g.fillStyle = '#fff'; g.font = 'bold 44px sans-serif'; g.textAlign = 'center';
      g.fillText(r.name, r.x + r.w / 2, r.y + 60);
      const n = count[r.id] || 0;
      for (let i = 0; i < n; i++) {
        g.fillStyle = '#b0bec5';
        g.beginPath(); g.arc(r.x + r.w / 2 - (n - 1) * 30 + i * 60, r.y + r.h / 2 + 30, 22, 0, Math.PI * 2); g.fill();
      }
    });
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  // 폭탄 소리: 받으면 경고음, 남은 시간에 맞춰 째깍(5초부터 빠르게, 3초부터 더 빠르게), 넘기면 슉, 터지면 펑
  let bombSnd = null;
  function bombSound(bomb, t) {
    if (bomb) {
      if (!bombSnd || bombSnd.until !== bomb.until) {
        bombSnd = { until: bomb.until, next: t + 600 };
        Sound.alarm();
        toast('💣 나에게 폭탄이 붙었어요! ' + Math.max(1, Math.ceil((bomb.until - t) / 1000)) + '초 안에 다른 사람 가까이 가서 [넘기기]를 누르세요!');
      }
      const left = bomb.until - t;
      if (t >= bombSnd.next && left > 0) {
        const urgent = left <= 3000;
        Sound.tick(urgent);
        if (urgent) Sound.vibrate(40);
        bombSnd.next = t + (left > 5000 ? 1000 : left > 3000 ? 500 : 250);
      }
      $('bomb-alert').classList.toggle('urgent', left <= 3000);
    } else if (bombSnd) {
      // 터질 시간이 되어서 없어졌으면 폭발, 그 전에 없어졌으면 넘긴 것
      if (t >= bombSnd.until - 800) Sound.boom(); else Sound.whoosh();
      bombSnd = null;
      $('bomb-alert').classList.remove('urgent');
    }
  }

  function updateNear() {
    const myP = S && S.players && S.players[pid];
    bombSound(S && S.phase === 'playing' && inGame() && SEC && SEC.bomb && !(myP && myP.dead) ? SEC.bomb : null, Net.now());
    if (!S || S.phase !== 'playing' || !inGame()) {
      // 게임 중이 아니면 폭탄·능력 표시를 치운다
      $('bomb-alert').classList.add('hidden');
      $('btn-pass').classList.add('hidden');
      $('event-alert').classList.add('hidden');
      return;
    }
    const alive = amAlive();
    const t = now();
    const closed = closedDoors(S, t);
    near = { button: false, station: null, body: null, target: null, fix: null, console: null, vent: null, stairs: null };
    if (!venting) MAP.stairs.forEach(st => { if (dist(me, st) < GAME.USE_RANGE) near.stairs = st; });
    const fl = floorAt(me.y);
    setText('floor-chip', fl === 2 ? '🏢 2층' : '🏠 1층');
    $('floor-chip').classList.toggle('hidden', !MAP.floorY);
    if (alive && dist(me, MAP.button) < GAME.BUTTON_RANGE && !(S.emergencyUsed && S.emergencyUsed[pid])) {
      near.button = true;
      const crit = S.sab && SABOTAGE[S.sab.kind].critical;
      near.buttonWait = crit ? 999 : Math.ceil(((S.buttonReady || 0) - t) / 1000);
    }
    if (alive && S.sab) {
      MAP.fixes.forEach(f => {
        if (f.id !== S.sab.kind) return;
        if (f.id === 'oxygen' && S.sab.fixed && S.sab.fixed[f.part]) return;
        if (dist(me, f) < GAME.USE_RANGE + 10) near.fix = f;
      });
    }
    if (alive || !isImp()) {
      MAP.consoles.forEach(c => { if (dist(me, c) < GAME.USE_RANGE) near.console = c; });
    }
    if (SEC) {
      let best = GAME.USE_RANGE;
      (SEC.tasks || []).forEach(sid => {
        const s = stationById(sid);
        if (!s || myDone(sid)) return;
        const d = dist(me, s);
        if (d < best) { best = d; near.station = s; }
      });
    }
    if (alive && S.bodies) {
      let best = GAME.REPORT_RANGE;
      for (const id in S.bodies) { if (S.bodies[id].bomb) continue; const d = dist(me, S.bodies[id]); if (d < best && lineOfSight(me, S.bodies[id], closed)) { best = d; near.body = id; } }
    }
    if (alive && isImp() && !venting) {
      let best = GAME.KILL_RANGE;
      const partners = SEC.partners || [];
      for (const id in others) {
        const o = others[id];
        if (!S.alive[id] || partners.includes(id) || o.v || isInvis(id)) continue;
        const d = dist(me, o);
        if (d < best && lineOfSight(me, o, closed)) { best = d; near.target = id; }
      }
    }
    if (alive && canVent() && !venting) MAP.vents.forEach(v => { if (dist(me, v) < 75) near.vent = v; });
    const prevStation = nearStation;
    nearStation = near.station;
    if ((prevStation && prevStation.id) !== (nearStation && nearStation.id)) renderTaskList();

    // 버튼 상태
    let ic = '✋', lbl = '미션', can = !!near.station;
    if (near.button) { ic = '🚨'; lbl = near.buttonWait > 0 ? (near.buttonWait >= 999 ? '고장 수리 먼저' : '긴급 (' + near.buttonWait + ')') : '긴급 회의'; can = near.buttonWait <= 0; }
    else if (near.fix) { ic = '🔧'; lbl = '고치기'; can = true; }
    else if (near.stairs) { const up = floorAt(near.stairs.y) === 1; ic = up ? '⬆' : '⬇'; lbl = up ? '2층으로' : '1층으로'; can = true; }
    else if (near.station) { ic = '✋'; lbl = '미션'; can = true; }
    else if (near.console) { ic = near.console.id === 'cams' ? '📹' : near.console.id === 'admin' ? '🗺' : '💓'; lbl = near.console.name; can = true; }
    setText('use-ic', ic); setText('use-lbl', lbl);
    $('btn-use').disabled = !can || !!venting;
    $('btn-report').disabled = !near.body;
    $('btn-report').classList.toggle('hidden', !alive);
    if (isImp()) {
      const left = Math.ceil((((SEC && SEC.kcd) || 0) - t) / 1000);
      const cd = $('kill-cd');
      cd.classList.toggle('hidden', left <= 0 || !alive);
      setText('kill-cd', left > 0 ? left : '');
      $('btn-kill').disabled = !alive || left > 0 || !near.target;
      $('btn-kill').classList.toggle('hidden', !alive || !!(myJob() && myJob().noKill));
      const sl = Math.ceil(((S.sabReady || 0) - t) / 1000);
      const nl = sabNeedLeft();
      $('sab-cd').classList.toggle('hidden', !(nl > 0 || sl > 0) || !!S.sab);
      setText('sab-cd', nl > 0 ? '🔒' : sl > 0 ? sl : '');
    }
    if (alive && canVent()) {
      $('btn-vent').classList.toggle('hidden', !!venting);
      $('btn-vent').disabled = !near.vent;
    } else {
      $('btn-vent').classList.add('hidden');
    }
    // 직업 능력 버튼
    const job = myJob();
    near.abTarget = null; near.abBody = null; near.passTarget = null;
    const nearestPlayer = (exclude) => {
      let best = GAME.KILL_RANGE, who = null;
      for (const id in others) {
        const o = others[id];
        if (!S.alive[id] || o.v || isInvis(id) || (exclude && exclude.includes(id))) continue;
        const d = dist(me, o);
        if (d < best && lineOfSight(me, o, closed)) { best = d; who = id; }
      }
      return who;
    };
    const abBtn = $('btn-ab');
    if (job && job.type === 'active' && job.target !== 'meeting' && alive && SEC.ab) {
      abBtn.classList.remove('hidden');
      setText('ab-ic', job.btn);
      let lbl = job.label;
      if (job.id === 'collector') lbl += ' ' + (SEC.collected || 0) + '/' + (SEC.goal || '?');
      if (SEC.ab.left != null) lbl += ' (' + SEC.ab.left + ')';
      setText('ab-lbl', lbl);
      const left = Math.ceil(((SEC.ab.ready || 0) - t) / 1000);
      $('ab-cd').classList.toggle('hidden', left <= 0);
      setText('ab-cd', left > 0 ? left : '');
      if (job.target === 'player' && !venting) near.abTarget = nearestPlayer();
      if (job.target === 'body' && S.bodies) {
        let best = GAME.REPORT_RANGE;
        for (const id in S.bodies) { const d = dist(me, S.bodies[id]); if (d < best && lineOfSight(me, S.bodies[id], closed)) { best = d; near.abBody = id; } }
      }
      const hasTarget = job.target === 'none' || near.abTarget || near.abBody;
      abBtn.disabled = left > 0 || (SEC.ab.left != null && SEC.ab.left <= 0) || !hasTarget || !!venting;
    } else abBtn.classList.add('hidden');
    // 폭탄을 들고 있을 때
    const bomb = SEC && SEC.bomb;
    if (bomb && alive) {
      const sec = Math.max(0, Math.ceil((bomb.until - t) / 1000));
      setText('bomb-alert', '💣 폭탄을 들고 있어요! ' + sec + '초 · 다른 사람 가까이 가서 [넘기기]');
      $('bomb-alert').classList.remove('hidden');
      near.passTarget = nearestPlayer();
      $('btn-pass').classList.remove('hidden');
      const wait = Math.ceil(((bomb.passReady || 0) - t) / 1000);
      $('pass-cd').classList.toggle('hidden', wait <= 0);
      setText('pass-cd', wait > 0 ? wait : '');
      $('btn-pass').disabled = wait > 0 || !near.passTarget || !!venting;
    } else {
      $('bomb-alert').classList.add('hidden');
      $('btn-pass').classList.add('hidden');
    }
    renderSabAlert();
    renderEventAlert();
    if (panel && panel !== 'cams' && panel !== 'admin' && ++panelTick % 5 === 0) refreshPanel();
  }
  let panelTick = 0;

  function renderEventAlert() {
    const ev = S && S.phase === 'playing' && S.event;
    const t = Net.now();
    const box = $('event-alert');
    if (!ev || t >= ev.until) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    const sec = n => Math.max(0, Math.ceil((n - t) / 1000));
    const info = evInfo(ev.kind);
    if (ev.kind === 'meteor') {
      setText('event-alert', t < ev.hitAt ? evText(info.warn, roomName(ev.room), sec(ev.hitAt)) : evText(info.lock, roomName(ev.room), sec(ev.until)));
    } else if (info.text) {
      setText('event-alert', evText(info.text, '', sec(ev.until)));
    }
  }
  function renderSabAlert() {
    const a = $('sab-alert');
    const s = S && S.phase === 'playing' && S.sab;
    a.classList.toggle('hidden', !s);
    if (!s) return;
    const info = SABOTAGE[s.kind];
    let txt = info.icon + ' ' + info.alert + ' (' + sabRooms(s.kind) + ')';
    if (s.deadline) txt += ' · ⏱ ' + Math.max(0, Math.ceil((s.deadline - now()) / 1000)) + '초';
    if (s.kind === 'oxygen') txt += ' (' + Object.keys(s.fixed || {}).length + '/2)';
    setText('sab-alert', txt);
    a.classList.toggle('calm', !info.critical);
  }

  /* ---------- 회의 ---------- */
  let selVote = null;
  $('btn-skip').onclick = () => { if (canVote()) { act('vote', { target: 'skip' }); selVote = 'skip'; renderMeeting(); } };
  $('btn-vote').onclick = () => { if (canVote() && selVote && selVote !== 'skip') act('vote', { target: selVote }); };
  function canInvestigate() {
    const job = myJob();
    return !!(S && S.phase === 'meeting' && amAlive() && job && job.target === 'meeting' && SEC.ab && (SEC.ab.left == null || SEC.ab.left > 0));
  }
  $('btn-ab-meet').onclick = () => {
    if (!canInvestigate()) return;
    if (myJob().pick === false) { act('ability', { job: SEC.job }); $('btn-ab-meet').disabled = true; return; }
    if (!selVote || selVote === 'skip' || selVote === pid) return;
    act('ability', { job: SEC.job, target: selVote });
    $('btn-ab-meet').disabled = true;
  };
  function canVote() {
    return S && S.phase === 'meeting' && S.meeting && amAlive() && Net.now() >= S.meeting.discussEnd && !(S.votes && S.votes[pid]) && !(S.silenced && S.silenced[pid]);
  }
  function renderMeeting() {
    if (!S || !S.meeting) return;
    const m = S.meeting;
    const caller = nameOf(m.caller);
    $('mt-title').textContent = m.type === 'report'
      ? '📢 ' + caller + '님이 탈락한 ' + nameOf(m.body) + '님을 발견했어요!'
      : '🚨 ' + caller + '님이 긴급 회의를 열었어요!';
    const grid = $('mt-grid');
    grid.innerHTML = '';
    const ids = orderedIds(P, Object.keys(S.alive || {}));
    grid.classList.toggle('many', ids.length > 20);   // 사람이 많으면 카드를 작게 해서 한 화면에
    const votes = S.votes || {};
    const myVote = votes[pid];
    ids.forEach(id => {
      const dead = !S.alive[id];
      const c = el('button', 'vcard' + (dead ? ' dead' : '') + ((selVote === id || myVote === id) ? ' sel' : ''));
      c.appendChild(av(id, ids.length > 20 ? 44 : 56, { dead }));
      const info = el('div');
      const nm = el('div', 'nm'); nm.textContent = nameOf(id) + (id === pid ? ' (나)' : '');
      const tag = el('div', 'tag');
      tag.textContent = dead ? '탈락' : (id === m.caller ? '회의 소집' : '');
      if (!dead && isImp() && (SEC.partners || []).includes(id)) { tag.textContent += ' 🔪동료'; tag.style.color = 'var(--imp)'; }
      info.appendChild(nm); info.appendChild(tag);
      c.appendChild(info);
      if (votes[id]) c.appendChild(el('span', 'voted', '투표 완료'));
      if (S.silenced && S.silenced[id]) c.appendChild(el('span', 'silenced', '🤐 침묵'));
      c.onclick = () => { if (dead || !(canVote() || canInvestigate())) return; selVote = id; renderMeeting(); };
      grid.appendChild(c);
    });
    updateMeetingTimer();
  }
  let lastVotingState = null;
  function updateMeetingTimer() {
    if (!S || S.phase !== 'meeting' || !S.meeting) return;
    const m = S.meeting, t = Net.now();
    const voting = t >= m.discussEnd;
    const left = Math.max(0, Math.ceil(((voting ? m.voteEnd : m.discussEnd) - t) / 1000));
    const e = $('mt-timer');
    setText('mt-timer', (voting ? '🗳 투표 ' : '💬 토론 ') + left + '초');
    e.classList.toggle('vote', voting);
    const voted = !!(S.votes && S.votes[pid]);
    let msg;
    if (!amAlive()) msg = '👻 유령은 투표할 수 없고, 말해도 안 돼요.';
    else if (S.silenced && S.silenced[pid]) msg = '🤐 침묵술사 때문에 이번 회의에서는 투표할 수 없어요. (말은 할 수 있어요)';
    else if (!voting) msg = '지금은 토론 시간! 얼굴을 보고 말로 이야기하세요. 투표는 잠시 후에 열려요.';
    else if (voted) msg = '투표를 마쳤어요. 다른 친구들을 기다려 주세요.';
    else msg = '의심되는 친구를 누른 뒤 [투표하기], 모르겠으면 [건너뛰기]' + (myJob() && myJob().voteWeight ? ' · ' + myJob().icon + ' 내 표는 ' + myJob().voteWeight + '표!' : '');
    setText('mt-msg', msg);
    const can = canVote();
    $('btn-skip').disabled = !can;
    $('btn-vote').disabled = !can || !selVote || selVote === 'skip';
    const inv = canInvestigate(), job = myJob();
    $('btn-ab-meet').classList.toggle('hidden', !inv);
    if (inv) {
      $('btn-ab-meet').textContent = job.btn + ' ' + job.label + '하기';
      $('btn-ab-meet').disabled = job.pick === false ? false : (!selVote || selVote === 'skip' || selVote === pid);
    }
    if (voting !== lastVotingState) { lastVotingState = voting; renderMeeting(); }
  }

  function renderEject() {
    const e = S.eject;
    const box = $('eject-box');
    box.innerHTML = '';
    if (e.target) {
      const nm = nameOf(e.target);
      box.appendChild(av(e.target, 140, { dead: true }));
      box.appendChild(el('p', 'big', escapeHtml(nm) + '님이 우주로 추방되었어요'));
      if (e.wasImpostor !== undefined && e.wasImpostor !== null) {
        box.appendChild(el('p', 'mid', e.wasImpostor
          ? '<b class="role-imp">' + escapeHtml(nm) + '님은 배신자였어요!</b>'
          : '<b class="role-crew">' + escapeHtml(nm) + '님은 배신자가 아니었어요...</b>'));
      }
    } else {
      box.appendChild(el('p', 'big', '아무도 추방되지 않았어요'));
      box.appendChild(el('p', 'mid', escapeHtml(e.reason || '')));
    }
    if (e.votes) {
      const by = {};
      for (const v in e.votes) {
        const t = e.votes[v];
        if (!by[t]) by[t] = [];
        by[t].push(nameOf(v));
      }
      Object.keys(by).forEach(t => {
        box.appendChild(el('p', 'vote-who', (t === 'skip' ? '건너뛰기' : escapeHtml(nameOf(t))) + ' ← ' + by[t].map(escapeHtml).join(', ')));
      });
    } else {
      const parts = Object.keys(e.counts || {}).map(id => escapeHtml(nameOf(id)) + ' ' + e.counts[id] + '표');
      parts.push('건너뛰기 ' + (e.skip || 0) + '표');
      box.appendChild(el('p', 'mid', parts.join(' · ')));
    }
  }

  function renderEnd() {
    const box = $('end-box');
    box.innerHTML = '';
    const crewWin = S.winner === 'crew';
    const coWin = (S.coWinners || []).includes(pid);   // 생존왕
    const myWin = coWin || (S.winner === 'neutral' ? S.winnerId === pid : (S.winner === 'impostor' ? isImp() : (SEC && SEC.role === 'crew')));
    const title = S.winner === 'neutral' ? ['role-neu', '🎭 중립 단독 승리!'] : (crewWin ? ['role-crew', '🎉 크루원 승리!'] : ['role-imp', '🔪 배신자 승리!']);
    box.appendChild(el('p', 'big ' + title[0], title[1]));
    box.appendChild(el('p', 'mid', escapeHtml(S.reason || '') + '<br><b style="color:var(--text)">' + (myWin ? '우리 팀이 이겼어요! 🥳' : '아쉽게 졌어요. 다음엔 꼭!') + '</b>'));
    const rv = el('div', 'reveal');
    orderedIds(P, Object.keys(S.reveal || {})).forEach(id => {
      const r = S.reveal[id] || {};
      const team = r.team || r;
      const job = roleDef(r.job);
      const cls = team === 'impostor' ? 'role-imp' : (team === 'neutral' ? 'role-neu' : 'role-crew');
      const c = el('div', 'pcard' + (team === 'impostor' ? ' imp' : '') + (team === 'neutral' ? ' neu' : '') + (S.winnerId === id || (S.coWinners || []).includes(id) ? ' win' : ''));
      c.appendChild(av(id, 70));
      const nm = el('div', 'nm'); nm.textContent = nameOf(id);
      c.appendChild(nm);
      c.appendChild(el('div', cls, job ? job.icon + ' ' + job.name : (TEAM_LABEL[team] || '')));
      rv.appendChild(c);
    });
    box.appendChild(rv);
    const owner = iAmOwner() && !!engine;
    $('btn-again').classList.toggle('hidden', !owner);
    $('end-wait').classList.toggle('hidden', owner);
    $('end-wait').textContent = (META.ownerType === 'student' ? '방장이' : '선생님이') + ' 다음 판을 준비하고 있어요...';
  }

  /* ---------- 입력: 조이스틱 + 키보드 ---------- */
  const joy = { id: null, ox: 0, oy: 0, dx: 0, dy: 0 };
  const keys = {};
  $('game').addEventListener('pointerdown', e => {
    if (e.target !== $('cv')) return;
    if (joy.id !== null) return;
    if (e.clientX > window.innerWidth * 0.6) return;
    joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY; joy.dx = 0; joy.dy = 0;
    const j = $('joy'); j.style.left = joy.ox + 'px'; j.style.top = joy.oy + 'px'; j.classList.remove('hidden');
    $('joy-knob').style.transform = 'translate(-50%,-50%)';
  });
  window.addEventListener('pointermove', e => {
    if (e.pointerId !== joy.id) return;
    let dx = e.clientX - joy.ox, dy = e.clientY - joy.oy;
    const len = Math.hypot(dx, dy), max = 60;
    if (len > max) { dx = dx / len * max; dy = dy / len * max; }
    joy.dx = dx / max; joy.dy = dy / max;
    $('joy-knob').style.transform = 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px))';
  });
  const endJoy = e => { if (e.pointerId === joy.id) stopJoy(); };
  window.addEventListener('pointerup', endJoy);
  window.addEventListener('pointercancel', endJoy);
  function stopJoy() { joy.id = null; joy.dx = 0; joy.dy = 0; $('joy').classList.add('hidden'); }
  window.addEventListener('keydown', e => { keys[e.key.toLowerCase()] = true; });
  window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; stopJoy(); });
  document.addEventListener('contextmenu', e => e.preventDefault());

  /* ---------- 이동 / 위치 전송 ---------- */
  let lastSend = 0, lastSent = '';
  // 위치 보내는 간격(ms): 사람이 많으면 서버로 오가는 데이터가 사람 수의 제곱만큼 늘어나서 간격을 늘린다
  function posGap() { const n = Object.keys((S && S.alive) || P || {}).length; return n > 23 ? 250 : n > 14 ? 200 : 150; }
  function sendPos(force) {
    if (!base) return;
    const t = performance.now();
    const data = { x: Math.round(me.x), y: Math.round(me.y), f: me.f, m: me.moving ? 1 : 0 };
    if (venting) data.v = venting;
    const s = JSON.stringify(data);
    if (!force && (t - lastSend < posGap() || (s === lastSent && t - lastSend < 2000))) return;
    lastSend = t; lastSent = s;
    Net.set(base + '/pos/' + pid, data);
  }
  function update(dt) {
    let vx = joy.dx, vy = joy.dy;
    if (keys['arrowleft'] || keys['a']) vx -= 1;
    if (keys['arrowright'] || keys['d']) vx += 1;
    if (keys['arrowup'] || keys['w']) vy -= 1;
    if (keys['arrowdown'] || keys['s']) vy += 1;
    const len = Math.hypot(vx, vy);
    if (len > 1) { vx /= len; vy /= len; }
    const canMove = S && S.phase === 'playing' && inGame() && !Tasks.isOpen() && !panel && !venting && performance.now() > splashUntil && performance.now() > stunUntil && !stunned();
    me.moving = false;
    if (canMove && len > 0.15) {
      const ghost = !amAlive();
      const jb = myJob();
      const sp = GAME.SPEED * dt * (!ghost && jb && jb.speed ? jb.speed : 1);   // 육상부는 더 빠르다
      const nx = me.x + vx * sp, ny = me.y + vy * sp;
      if (ghost) {
        me.x = Math.max(30, Math.min(MAP.w - 30, nx));
        me.y = Math.max(30, Math.min(MAP.h - 30, ny));
      } else {
        const closed = closedDoors(S, now());
        if (canStand(nx, me.y, closed)) me.x = nx;
        if (canStand(me.x, ny, closed)) me.y = ny;
      }
      if (Math.abs(vx) > 0.1) me.f = vx < 0 ? -1 : 1;
      me.moving = true;
      me.walk += dt * 14;
    }
    // 해류: 표시된 통로 안에 있으면 한쪽으로 떠밀린다
    const ev = S && S.phase === 'playing' && S.event;
    if (ev && ev.kind === 'current' && Net.now() < ev.until && amAlive() && !venting && inGame()) {
      const c = MAP.corridors[ev.idx];
      if (c && pathHas(c, me.x, me.y)) {
        let best = 1e9, vx2 = 0, vy2 = 0;
        for (let i = 0; i < c.pts.length - 1; i++) {
          const ax = c.pts[i][0], ay = c.pts[i][1], bx = c.pts[i + 1][0], by = c.pts[i + 1][1];
          const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1;
          let tt = ((me.x - ax) * dx + (me.y - ay) * dy) / (L * L); tt = Math.max(0, Math.min(1, tt));
          const d = Math.hypot(ax + dx * tt - me.x, ay + dy * tt - me.y);
          if (d < best) { best = d; vx2 = dx / L; vy2 = dy / L; }
        }
        const sp = MAP_EVENTS.current.push * dt * ev.dir;
        const closed = closedDoors(S, Net.now());
        if (canStand(me.x + vx2 * sp, me.y, closed)) me.x += vx2 * sp;
        if (canStand(me.x, me.y + vy2 * sp, closed)) me.y += vy2 * sp;
      }
    }
    if (S && S.phase === 'playing') sendPos(false);
    for (const id in others) {
      const o = others[id];
      if (o.tx === undefined) continue;
      const d = Math.hypot(o.tx - o.x, o.ty - o.y);
      if (d > 400) { o.x = o.tx; o.y = o.ty; }
      else { const k = Math.min(1, dt * 12); o.x += (o.tx - o.x) * k; o.y += (o.ty - o.y) * k; }
      if (o.m) o.walk = (o.walk || 0) + dt * 14;
    }
  }

  /* ---------- 그리기 ---------- */
  const cv = $('cv'), ctx = cv.getContext('2d');
  let dpr = 1, W = 0, H = 0;
  // 화질: 느린 기기에서는 자동으로 낮춘다
  const Q = { low: false, frame: 16, slowFor: 0 };
  const MAP_RES = 1;     // 맵 그림 해상도 (1 = 원래 화질)
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    if (cv.width !== Math.round(W * dpr)) cv.width = Math.round(W * dpr);
    if (cv.height !== Math.round(H * dpr)) cv.height = Math.round(H * dpr);
  }
  // 이름·방 번호를 쓸 때 키보드가 오르내리며 크기 변경이 수십 번 일어난다 → 게임 화면일 때만, 한 프레임에 한 번만
  let resizeQueued = false;
  window.addEventListener('resize', () => {
    if (resizeQueued || $('game').classList.contains('hidden')) return;
    resizeQueued = true;
    requestAnimationFrame(() => { resizeQueued = false; resize(); });
  });

  // 맵은 맵이 바뀔 때만 한 번 그려 두고 재사용
  const mapCv = document.createElement('canvas');
  let drawnMap = null;
  // 크롬은 화면이 꺼지거나 다른 앱에 다녀오면 미리 그려 둔 그림을 지울 때가 있다(그러면 맵이 까맣게 보임).
  // 돌아왔을 때와 그림이 지워졌다고 알려 줄 때 다시 그린다.
  function redrawAll() {
    SPRITES.clear(); LABELS.clear(); visCache = null;
    resize();
    if (drawnMap && MAP) drawStaticMap();
    previewFor = null;
    if (joined) renderLobby();
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(redrawAll, 300); });
  window.addEventListener('pageshow', e => { if (e.persisted) redrawAll(); });
  mapCv.addEventListener('contextrestored', () => { if (drawnMap) drawStaticMap(); });
  cv.addEventListener('contextrestored', () => redrawAll());
  function lostCtx(c) { try { const g = c.getContext('2d'); return !g || (g.isContextLost && g.isContextLost()); } catch (e) { return true; } }
  // 용암·강물 같은 바닥 장식은 어둠 위에도 은은하게 보이도록 따로 작게(1/4) 그려 둔다 (걸을 수 있는 곳·벽은 비움)
  let decorCv = null;
  function buildDecor() {
    decorCv = null;
    if (!MAP.decor) return;
    const k = 0.25, c = document.createElement('canvas');
    c.width = Math.ceil(MAP.w * k); c.height = Math.ceil(MAP.h * k);
    const g = c.getContext('2d');
    g.setTransform(k, 0, 0, k, 0, 0);
    paintDecor(g, MAP);
    g.globalCompositeOperation = 'destination-out';
    paintWalk(g, MAP, '#000', 20);
    decorCv = { c, k };
  }
  function drawStaticMap() {
    drawnMap = MAP_ID;
    buildDecor();
    mapCv.width = Math.ceil(MAP.w * MAP_RES); mapCv.height = Math.ceil(MAP.h * MAP_RES);
    const g = mapCv.getContext('2d');
    g.setTransform(MAP_RES, 0, 0, MAP_RES, 0, 0);
    g.fillStyle = MAP.bg; g.fillRect(0, 0, MAP.w, MAP.h);
    for (let i = 0; i < 400; i++) {
      g.fillStyle = 'rgba(' + MAP.dots + ',' + (0.2 + Math.random() * 0.6) + ')';
      const s = Math.random() < 0.85 ? 1.5 : 3;
      if (MAP_ID === 'sea' || MAP.roundDots) { g.beginPath(); g.arc(Math.random() * MAP.w, Math.random() * MAP.h, s * 1.6, 0, Math.PI * 2); g.fill(); }
      else g.fillRect(Math.random() * MAP.w, Math.random() * MAP.h, s, s);
    }
    paintDecor(g, MAP);
    // 벽 바깥 빛 → 벽 → 벽 안쪽 → 복도 바닥 → 복도 가운데 줄 → 방 바닥
    paintWalk(g, MAP, 'rgba(' + MAP.dots + ',.08)', 34);
    paintWalk(g, MAP, MAP.wall, 18);
    paintWalk(g, MAP, MAP.wallIn, 11);
    g.save();
    g.lineCap = 'round'; g.lineJoin = 'round';
    MAP.corridors.forEach(c => { corridorPath(g, c); g.strokeStyle = MAP.floor; g.lineWidth = c.w; g.stroke(); });
    g.setLineDash([26, 18]);
    MAP.corridors.forEach(c => { corridorPath(g, c); g.strokeStyle = 'rgba(255,214,0,.13)'; g.lineWidth = 6; g.stroke(); });
    g.restore();
    MAP.rooms.forEach(r => {
      shapePath(g, r, 0); g.fillStyle = r.tint; g.fill();
      g.save();
      shapePath(g, r, 0); g.clip();
      const b = shapeBox(r);
      g.strokeStyle = 'rgba(255,255,255,.05)'; g.lineWidth = 2;
      for (let x = b.x; x < b.x + b.w; x += 50) { g.beginPath(); g.moveTo(x, b.y); g.lineTo(x, b.y + b.h); g.stroke(); }
      for (let y = b.y; y < b.y + b.h; y += 50) { g.beginPath(); g.moveTo(b.x, y); g.lineTo(b.x + b.w, y); g.stroke(); }
      // 가장자리 안쪽 그림자로 둥근 느낌
      shapePath(g, r, 0); g.lineWidth = 26; g.strokeStyle = 'rgba(0,0,0,.18)'; g.stroke();
      g.restore();
    });
    // 문틀
    g.fillStyle = 'rgba(160,175,205,.25)';
    MAP.doors.forEach(d => g.fillRect(d.x, d.y, d.w, d.h));
    // 가구·기계 (지나갈 수 없음)
    MAP.obstacles.forEach((o, i) => {
      if (Math.abs(o.x + o.w / 2 - MAP.button.x) < 5 && Math.abs(o.y + o.h / 2 - MAP.button.y) < 5) return; // 탁자는 아래에서 그림
      g.fillStyle = 'rgba(0,0,0,.35)'; rrect(g, o.x + 6, o.y + 10, o.w, o.h, 10); g.fill();
      g.fillStyle = MAP.wallIn; rrect(g, o.x, o.y, o.w, o.h, 10); g.fill();
      g.strokeStyle = MAP.wall; g.lineWidth = 4; g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(o.x + 10, o.y + o.h / 3); g.lineTo(o.x + o.w - 10, o.y + o.h / 3); g.stroke();
      g.beginPath(); g.moveTo(o.x + 10, o.y + o.h * 2 / 3); g.lineTo(o.x + o.w - 10, o.y + o.h * 2 / 3); g.stroke();
      g.fillStyle = ['#ffca28', '#4fc3f7', '#ef5350', '#66bb6a'][i % 4];
      g.beginPath(); g.arc(o.x + o.w - 14, o.y + 14, 5, 0, Math.PI * 2); g.fill();
    });
    g.font = 'bold 30px sans-serif'; g.textBaseline = 'top';
    g.textAlign = 'center';
    MAP.labels.forEach(r => { g.fillStyle = 'rgba(255,255,255,.35)'; g.fillText(r.name, r.x + r.w / 2, r.y + Math.max(16, r.h * 0.12)); });
    g.textAlign = 'left';
    MAP.stations.forEach(s => {
      g.fillStyle = '#1b2236'; rrect(g, s.x - 28, s.y - 22, 56, 44, 8); g.fill();
      g.strokeStyle = '#8fa3c8'; g.lineWidth = 3; g.stroke();
      g.fillStyle = '#4fc3f7'; g.fillRect(s.x - 18, s.y - 13, 36, 16);
      g.fillStyle = '#ffca28'; g.beginPath(); g.arc(s.x - 10, s.y + 11, 4, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ef5350'; g.beginPath(); g.arc(s.x + 10, s.y + 11, 4, 0, Math.PI * 2); g.fill();
    });
    // 방해 공작 수리 장치 (주황)
    MAP.fixes.forEach(f => {
      g.fillStyle = '#3a2410'; rrect(g, f.x - 24, f.y - 24, 48, 48, 8); g.fill();
      g.strokeStyle = '#ffa726'; g.lineWidth = 3; g.stroke();
      g.fillStyle = '#ffa726'; g.font = 'bold 26px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('⚙', f.x, f.y + 1);
    });
    // 정보 장치 (초록)
    MAP.consoles.forEach(c => {
      g.fillStyle = '#10301c'; rrect(g, c.x - 32, c.y - 22, 64, 44, 8); g.fill();
      g.strokeStyle = '#66bb6a'; g.lineWidth = 3; g.stroke();
      g.fillStyle = '#a5d6a7'; g.fillRect(c.x - 24, c.y - 14, 48, 22);
    });
    // 카메라
    MAP.cameras.forEach(c => {
      g.fillStyle = '#263238'; g.beginPath(); g.arc(c.x, c.y - 40, 10, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ff5252'; g.beginPath(); g.arc(c.x, c.y - 40, 4, 0, Math.PI * 2); g.fill();
    });
    MAP.vents.forEach(v => drawVent(g, v, false));
    // 계단
    MAP.stairs.forEach(st => drawStairs(g, st));
    // 2층 구역 표시
    if (MAP.floorY) {
      g.fillStyle = 'rgba(255,255,255,.18)'; g.font = 'bold 60px sans-serif'; g.textAlign = 'left'; g.textBaseline = 'top';
      g.fillText('🏢 2층', 40, MAP.floorY + 20);
    }
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    const b = MAP.button;
    g.fillStyle = '#4b5a78'; g.beginPath(); g.arc(b.x, b.y, 70, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#8fa3c8'; g.lineWidth = 5; g.stroke();
    g.fillStyle = '#b71c1c'; g.beginPath(); g.arc(b.x, b.y, 26, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ff5252'; g.beginPath(); g.arc(b.x, b.y - 4, 22, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.font = 'bold 16px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('긴급', b.x, b.y - 4);
  }
  drawStaticMap();

  // 대기실의 맵 미리보기
  let previewFor = null;
  function drawPreview(id) {
    if (previewFor === id) return;
    previewFor = id;
    const c = $('map-preview'), g = c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#05070f'; g.fillRect(0, 0, c.width, c.height);
    if (!MAPS[id]) {
      g.fillStyle = '#fff'; g.font = 'bold 60px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('🎲', c.width / 2, c.height / 2);
      return;
    }
    const m = MAPS[id];
    const k = Math.min(c.width / m.w, c.height / m.h);
    g.setTransform(k, 0, 0, k, (c.width - m.w * k) / 2, (c.height - m.h * k) / 2);
    g.fillStyle = m.bg; g.fillRect(0, 0, m.w, m.h);
    paintDecor(g, m);
    g.fillStyle = m.wall;
    paintWalk(g, m, m.wall, 20);
    paintWalk(g, m, m.floor, 0);
    m.rooms.forEach(r => { shapePath(g, r, 0); g.fillStyle = r.tint; g.fill(); });
    g.fillStyle = m.wallIn;
    m.obstacles.forEach(o => g.fillRect(o.x, o.y, o.w, o.h));
    g.fillStyle = '#ff5252'; g.beginPath(); g.arc(m.button.x, m.button.y, 40, 0, Math.PI * 2); g.fill();
  }

  // 같은 모습(색·모자·방향·걸음 자세)은 한 번만 그려 두고 붙여 넣는다. 화면 밀도에 맞춰 만들어서 화질은 그대로
  const SPRITES = new Map(), LABELS = new Map();
  let spriteRes = 0;
  function checkRes(res) { if (res !== spriteRes) { SPRITES.clear(); LABELS.clear(); spriteRes = res; } }
  function crewSprite(hex, o, res) {
    checkRes(res);
    const lg = o.moving ? Math.round(Math.sin(o.walk || 0) * 4) : 0;
    const key = hex + '|' + (o.hat || '') + '|' + (o.facing < 0 ? -1 : 1) + '|' + (o.ghost ? 1 : 0) + '|' + lg;
    let c = SPRITES.get(key);
    if (!c) {
      if (SPRITES.size > 600) SPRITES.clear();
      c = document.createElement('canvas');
      c.width = Math.ceil(90 * res); c.height = Math.ceil(130 * res);
      const g = c.getContext('2d');
      g.scale(res, res);
      drawCrew(g, 45, 95, hex, Object.assign({}, o, { lg }));
      SPRITES.set(key, c);
    }
    return c;
  }
  function nameSprite(text, color, res) {
    checkRes(res);
    const key = text + '|' + color;
    let c = LABELS.get(key);
    if (!c) {
      if (LABELS.size > 300) LABELS.clear();
      const m = document.createElement('canvas').getContext('2d');
      m.font = 'bold 18px sans-serif';
      const w = Math.ceil(m.measureText(text).width) + 12;
      c = document.createElement('canvas');
      c.width = Math.ceil(w * res); c.height = Math.ceil(28 * res);
      c.lw = w;
      const g = c.getContext('2d');
      g.scale(res, res);
      g.font = 'bold 18px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'bottom';
      g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.8)'; g.lineJoin = 'round';
      g.strokeText(text, w / 2, 24);
      g.fillStyle = color; g.fillText(text, w / 2, 24);
      LABELS.set(key, c);
    }
    return c;
  }

  function drawStairs(g, st) {
    const up = floorAt(st.y) === 1;
    g.save();
    g.fillStyle = '#2b2f3f'; rrect(g, st.x - 40, st.y - 30, 80, 60, 8); g.fill();
    g.strokeStyle = up ? '#ffd54f' : '#80deea'; g.lineWidth = 4; g.stroke();
    g.fillStyle = up ? 'rgba(255,213,79,.5)' : 'rgba(128,222,234,.5)';
    for (let i = 0; i < 4; i++) g.fillRect(st.x - 30 + i * 8, st.y + 18 - i * 12, 60 - i * 16, 8);
    g.fillStyle = '#fff'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(up ? '⬆2층' : '⬇1층', st.x, st.y - 44);
    g.restore();
  }

  function drawDoors(g, closed) {
    closed.forEach(d => {
      g.fillStyle = '#8d99b5'; g.fillRect(d.x - 2, d.y - 2, d.w + 4, d.h + 4);
      g.fillStyle = '#c62828';
      if (d.w < d.h) for (let y = d.y + 6; y < d.y + d.h - 4; y += 14) g.fillRect(d.x + 3, y, d.w - 6, 6);
      else for (let x = d.x + 6; x < d.x + d.w - 4; x += 14) g.fillRect(x, d.y + 3, 6, d.h - 6);
    });
  }

  // 벽에 가려지는 시야 다각형
  function visionPoly(R, closed) {
    const pts = [];
    const N = 180;
    for (let i = 0; i < N; i++) {
      const a = i / N * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a);
      let d = 0, hit = false;
      while (d < R) {
        const nd = Math.min(R, d + 10);
        if (!seeThrough(me.x + dx * nd, me.y + dy * nd, closed)) { hit = true; break; }
        d = nd;
      }
      if (hit) {
        // 벽에 닿은 지점을 정확한 모양으로 다시 찾아서 둥근 벽을 매끄럽게
        const exact = (x, y) => {
          if (!walkRaw(MAP, x, y)) return false;
          if (closed) for (const c of closed) if (inRect(x, y, c)) return false;
          return true;
        };
        let lo = Math.max(0, d - 10), hi = d + 10;
        if (!exact(me.x + dx * lo, me.y + dy * lo)) lo = 0;
        for (let k = 0; k < 6; k++) {
          const mid = (lo + hi) / 2;
          if (exact(me.x + dx * mid, me.y + dy * mid)) lo = mid; else hi = mid;
        }
        d = Math.min(R, lo + 18); // 벽 표면까지는 보이게
      } else d = R;
      pts.push(me.x + dx * d, me.y + dy * d);
    }
    return pts;
  }

  let visCache = null;
  const SNOW = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random(), vx: 0.12 + Math.random() * 0.15, vy: 0.08 + Math.random() * 0.12, r: 1.5 + Math.random() * 2.5 }));
  function render(t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#04060d'; ctx.fillRect(0, 0, W, H);
    if (!S || !inGame()) return;
    const zoom = Math.max(0.55, Math.min(1.4, H / 720));
    const camX = me.x - W / 2 / zoom, camY = me.y - H / 2 / zoom;
    const alive = amAlive();
    const tnow = now();
    const closed = closedDoors(S, tnow);
    let vision = isImp() ? GAME.VISION_IMP : GAME.VISION_CREW;
    const vj = myJob();
    if (!isImp() && vj && vj.vision) vision *= vj.vision;   // 관측병
    if (!isImp() && S.sab && S.sab.kind === 'lights') vision *= (vj && vj.lightsVision) || 0.35;
    const evNow = S.event && tnow < S.event.until ? S.event : null;
    if (evNow && evNow.kind === 'blizzard') vision *= MAP_EVENTS.blizzard.vision;
    // 연막탄: 연기 낀 방 안에서는 크루원·중립의 시야가 아주 좁아진다
    const smoke = S.smoke && S.smoke.until > tnow ? S.smoke : null;
    if (smoke && alive && !isImp()) { const sr = roomAt(me.x, me.y); if (sr && sr.id === smoke.room) vision = Math.min(vision, 110); }
    const seeAll = !alive;
    const visible = p => seeAll || (dist(me, p) <= vision + 20 && lineOfSight(me, p, closed));

    ctx.save();
    ctx.scale(zoom, zoom);
    ctx.translate(-camX, -camY);
    {
      const x0 = Math.max(0, camX), y0 = Math.max(0, camY);
      const x1 = Math.min(MAP.w, camX + W / zoom), y1 = Math.min(MAP.h, camY + H / zoom);
      if (x1 > x0 && y1 > y0) ctx.drawImage(mapCv, x0 * MAP_RES, y0 * MAP_RES, (x1 - x0) * MAP_RES, (y1 - y0) * MAP_RES, x0, y0, x1 - x0, y1 - y0);
    }
    drawDoors(ctx, closed);
    const pulse = 0.5 + 0.5 * Math.sin(t / 250);

    // 내 미션 장치 표시
    if (SEC && !(commsDown() && !isImp())) {
      (SEC.tasks || []).forEach(sid => {
        if (myDone(sid)) return;
        const s = stationById(sid);
        ctx.strokeStyle = 'rgba(255,214,0,' + (0.5 + pulse * 0.5) + ')';
        ctx.lineWidth = 5;
        rrect(ctx, s.x - 34, s.y - 28, 68, 56, 10); ctx.stroke();
        ctx.fillStyle = '#ffd600'; ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
        ctx.fillText('!', s.x, s.y - 34 - pulse * 6);
      });
    }
    // 고장 난 장치 표시
    const brokenFixes = [];
    if (S.sab && S.phase === 'playing') {
      MAP.fixes.forEach(f => {
        if (f.id !== S.sab.kind || (f.id === 'oxygen' && S.sab.fixed && S.sab.fixed[f.part])) return;
        brokenFixes.push(f);
        ctx.strokeStyle = 'rgba(255,82,82,' + (0.5 + pulse * 0.5) + ')';
        ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(f.x, f.y, 40 + pulse * 6, 0, Math.PI * 2); ctx.stroke();
      });
    }
    // 맵 이벤트 표시
    const evI = evNow ? evInfo(evNow.kind) : null;
    if (evNow && evNow.kind === 'meteor') {
      const warn = tnow < evNow.hitAt;
      MAP.rooms.forEach(r => {
        if (r.id !== evNow.room) return;
        shapePath(ctx, r, 0);
        ctx.fillStyle = warn ? 'rgba(' + evI.warnRgb + ',' + (0.15 + 0.2 * pulse) + ')' : 'rgba(' + evI.hitRgb + ',.22)';
        ctx.fill();
      });
      const lb = MAP.labels.find(l => l.id === evNow.room);
      if (lb) {
        ctx.font = 'bold 90px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        if (warn) {
          // 떨어지는 운석: 위에서 점점 내려온다
          const k = 1 - (evNow.hitAt - tnow) / (MAP_EVENTS.meteor.warnSec * 1000);
          ctx.globalAlpha = 0.9;
          ctx.fillText(evI.fall, lb.x + lb.w / 2 + (1 - k) * 260, lb.y + lb.h / 2 - (1 - k) * 420);
          ctx.globalAlpha = 1;
        } else {
          ctx.fillText(evI.hit, lb.x + lb.w / 2, lb.y + lb.h / 2);
        }
      }
    }
    if (evNow && evNow.kind === 'current') {
      const c = MAP.corridors[evNow.idx];
      if (c) {
        ctx.save();
        corridorPath(ctx, c); ctx.strokeStyle = 'rgba(' + evI.rgb + ',.18)'; ctx.lineWidth = c.w; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
        ctx.fillStyle = 'rgba(' + evI.arrow + ',.75)';
        const shift = (t / 12) % 70;
        for (let i = 0; i < c.pts.length - 1; i++) {
          const ax = c.pts[i][0], ay = c.pts[i][1], bx = c.pts[i + 1][0], by = c.pts[i + 1][1];
          const L = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / L * evNow.dir, uy = (by - ay) / L * evNow.dir;
          for (let d = shift; d < L; d += 70) {
            const p = evNow.dir > 0 ? d : L - d;
            const x = ax + (bx - ax) * p / L, y = ay + (by - ay) * p / L;
            ctx.beginPath();
            ctx.moveTo(x + ux * 14, y + uy * 14);
            ctx.lineTo(x - ux * 10 - uy * 12, y - uy * 10 + ux * 12);
            ctx.lineTo(x - ux * 10 + uy * 12, y - uy * 10 - ux * 12);
            ctx.closePath(); ctx.fill();
          }
        }
        ctx.restore();
      }
    }
    // 연막 낀 방
    if (smoke) {
      MAP.rooms.forEach(r => {
        if (r.id !== smoke.room) return;
        shapePath(ctx, r, 0);
        ctx.fillStyle = 'rgba(170,176,188,' + (0.35 + 0.12 * pulse) + ')';
        ctx.fill();
      });
    }
    // 덫사냥꾼: 내가 놓은 덫 (나에게만 보임)
    if (alive && SEC && SEC.traps) {
      ctx.save();
      ctx.globalAlpha = 0.65; ctx.font = '34px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      Object.values(SEC.traps).forEach(tp => { if (tp && visible(tp)) ctx.fillText('🪤', tp.x, tp.y); });
      ctx.restore();
    }
    // 탈락한 몸
    if (S.bodies) {
      for (const id in S.bodies) {
        const b = S.bodies[id];
        if (!visible(b)) continue;
        drawBody(ctx, b.x, b.y, hexOf(id), b.bomb);
      }
    }
    // 캐릭터들 (y 순서대로)
    const list = [];
    for (const id in others) {
      if (!(id in (S.alive || {}))) continue;
      const o = others[id];
      const oAlive = !!S.alive[id];
      if (!oAlive && alive) continue;           // 산 사람은 유령을 못 봄
      if (o.v) continue;                         // 환풍구 안
      if (isInvis(id)) continue;                 // 투명 요원
      if (!visible(o)) continue;
      list.push({ id, x: o.x, y: o.y, f: o.f, walk: o.walk, moving: !!o.m, ghost: !oAlive });
    }
    if (!venting) list.push({ id: pid, x: me.x, y: me.y, f: me.f, walk: me.walk, moving: me.moving, ghost: !alive || isInvis(pid) });
    list.sort((a, b) => a.y - b.y);
    const partners = (SEC && SEC.partners) || [];
    ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    const res = zoom * dpr;
    // 기기 화소에 딱 맞춰 붙여서 흐려지지 않게
    const snapX = x => Math.round((x - camX) * res) / res + camX, snapY = y => Math.round((y - camY) * res) / res + camY;
    list.forEach(c => {
      const lk = lookOf(c.id);
      const sp = crewSprite(hexOf(lk), { facing: c.f, walk: c.walk, moving: c.moving, ghost: c.ghost, hat: hatOf(lk) }, res);
      ctx.drawImage(sp, snapX(c.x - 45), snapY(c.y - 95), sp.width / res, sp.height / res);
      const nm = nameOf(lk) + (c.id === pid && lk !== pid ? ' (변신 중)' : '');
      const color = (isImp() && (partners.includes(c.id) || c.id === pid)) ? '#ff5252' : '#fff';
      const ny = c.y - (hatOf(lk) ? 74 : 58);
      const ns = nameSprite(nm, color, res);
      ctx.drawImage(ns, snapX(c.x - ns.lw / 2), snapY(ny - 24), ns.width / res, ns.height / res);
    });
    if (venting) drawVent(ctx, MAP.vents.find(v => v.id === venting), true);
    if (stunned()) {
      ctx.font = '34px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('🪤', me.x, me.y + 14);
    }

    // 시야 (벽에 가려짐)
    if (!seeAll) {
      const vkey = MAP_ID + '|' + Math.round(me.x) + '|' + Math.round(me.y) + '|' + Math.round(vision) + '|' + closed.map(d => d.x + '_' + d.y).join(',');
      if (!visCache || visCache.key !== vkey) visCache = { key: vkey, poly: visionPoly(vision, closed) };
      const poly = visCache.poly;
      ctx.beginPath();
      ctx.rect(camX - 50, camY - 50, W / zoom + 100, H / zoom + 100);
      ctx.moveTo(poly[0], poly[1]);
      for (let i = 2; i < poly.length; i += 2) ctx.lineTo(poly[i], poly[i + 1]);
      ctx.closePath();
      ctx.fillStyle = 'rgba(2,4,10,0.9)';
      ctx.fill('evenodd');
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(poly[0], poly[1]);
      for (let i = 2; i < poly.length; i += 2) ctx.lineTo(poly[i], poly[i + 1]);
      ctx.closePath();
      ctx.clip();
      const gr = ctx.createRadialGradient(me.x, me.y, vision * 0.6, me.x, me.y, vision);
      gr.addColorStop(0, 'rgba(2,4,10,0)');
      gr.addColorStop(1, 'rgba(2,4,10,0.9)');
      ctx.fillStyle = gr;
      ctx.fillRect(me.x - vision, me.y - vision, vision * 2, vision * 2);
      ctx.restore();
      if (decorCv) {
        const k = decorCv.k;
        const x0 = Math.max(0, camX), y0 = Math.max(0, camY);
        const x1 = Math.min(MAP.w, camX + W / zoom), y1 = Math.min(MAP.h, camY + H / zoom);
        if (x1 > x0 && y1 > y0) {
          ctx.globalAlpha = 0.5;
          ctx.drawImage(decorCv.c, x0 * k, y0 * k, (x1 - x0) * k, (y1 - y0) * k, x0, y0, x1 - x0, y1 - y0);
          ctx.globalAlpha = 1;
        }
      }
    }
    ctx.restore();

    // 눈보라: 화면에 눈송이
    if (evNow && evNow.kind === 'blizzard') {
      const bz = evInfo('blizzard');
      ctx.fillStyle = 'rgba(' + bz.veil + ',' + (bz.streak ? 0.16 : 0.10) + ')'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(' + bz.flake + ',.85)';
      ctx.strokeStyle = 'rgba(' + bz.flake + ',.55)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (let i = 0; i < SNOW.length; i++) {
        const f = SNOW[i];
        const x = ((f.x * W + t * f.vx) % W + W) % W, y = ((f.y * H + t * f.vy) % H + H) % H;
        if (bz.streak) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - f.vx * 160, y - f.vy * 160); ctx.stroke(); }
        else { ctx.beginPath(); ctx.arc(x, y, f.r, 0, Math.PI * 2); ctx.fill(); }
      }
    }
    // 추적자: 추적 중인 사람 방향
    const tr = SEC && SEC.track;
    if (alive && tr && tr.until > tnow && others[tr.id] && S.alive[tr.id]) {
      const o = others[tr.id];
      const sx = (o.x - camX) * zoom, sy = (o.y - camY) * zoom;
      const a = Math.atan2(sy - H / 2, sx - W / 2);
      const onScreen = sx > 0 && sx < W && sy > 0 && sy < H;
      const r = Math.min(W, H) / 2 - 70;
      const ax = onScreen ? sx : W / 2 + Math.cos(a) * r, ay = onScreen ? sy - 90 : H / 2 + Math.sin(a) * r;
      ctx.save(); ctx.translate(ax, ay);
      ctx.rotate(onScreen ? Math.PI / 2 : a);
      ctx.fillStyle = '#26c6da';
      ctx.beginPath(); ctx.moveTo(22, 0); ctx.lineTo(-12, -14); ctx.lineTo(-12, 14); ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#26c6da'; ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText('📍' + nameOf(tr.id) + ' ' + Math.max(0, Math.ceil((tr.until - tnow) / 1000)) + '초', ax, ay + 18);
    }
    // 고칠 곳 방향 화살표
    if (alive && brokenFixes.length) {
      let best = null, bd = 1e9;
      brokenFixes.forEach(f => { const d = dist(me, f); if (d < bd) { bd = d; best = f; } });
      const sx = (best.x - camX) * zoom, sy = (best.y - camY) * zoom;
      if (sx < 0 || sx > W || sy < 0 || sy > H) {
        const a = Math.atan2(sy - H / 2, sx - W / 2);
        const r = Math.min(W, H) / 2 - 50;
        const ax = W / 2 + Math.cos(a) * r, ay = H / 2 + Math.sin(a) * r;
        ctx.save(); ctx.translate(ax, ay); ctx.rotate(a);
        ctx.fillStyle = '#ff5252';
        ctx.beginPath(); ctx.moveTo(24, 0); ctx.lineTo(-12, -16); ctx.lineTo(-12, 16); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }
  }

  // 지도: 게임 화면 위에 반투명하게 띄우고, 켜 둔 채로 움직일 수 있다
  let mapOpen = false, mapTimer = 0;
  function closeMinimap() { mapOpen = false; $('minimap').classList.add('hidden'); }
  function drawMinimap() {
    const c = $('map-cv');
    const maxW = window.innerWidth * 0.62, maxH = window.innerHeight * 0.72;
    const sc = Math.min(maxW / MAP.w, maxH / MAP.h);
    const d = Math.min(2, window.devicePixelRatio || 1);
    const cw = Math.round(MAP.w * sc * d), ch = Math.round(MAP.h * sc * d);
    if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
    c.style.width = MAP.w * sc + 'px'; c.style.height = MAP.h * sc + 'px';
    const g = c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    g.setTransform(sc * d, 0, 0, sc * d, 0, 0);
    if (MAP.decor) { g.globalAlpha = 0.6; paintDecor(g, MAP); g.globalAlpha = 1; }
    paintWalk(g, MAP, 'rgba(150,180,230,.55)', 10);
    paintWalk(g, MAP, 'rgba(30,45,80,.72)', 0);
    g.fillStyle = 'rgba(0,0,0,.35)';
    MAP.obstacles.forEach(o => g.fillRect(o.x, o.y, o.w, o.h));
    g.font = 'bold 46px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 8; g.strokeStyle = 'rgba(0,0,0,.6)'; g.fillStyle = '#fff';
    MAP.labels.forEach(r => { g.strokeText(r.name, r.x + r.w / 2, r.y + r.h / 2); g.fillText(r.name, r.x + r.w / 2, r.y + r.h / 2); });
    if (SEC && !(commsDown() && !isImp())) (SEC.tasks || []).forEach(sid => {
      if (myDone(sid)) return;
      const s = stationById(sid);
      g.fillStyle = '#ffd600'; g.beginPath(); g.arc(s.x, s.y, 22, 0, Math.PI * 2); g.fill();
    });
    if (S && S.sab) MAP.fixes.forEach(f => {
      if (f.id !== S.sab.kind) return;
      g.fillStyle = '#ff5252'; g.beginPath(); g.arc(f.x, f.y, 26, 0, Math.PI * 2); g.fill();
    });
    g.fillStyle = '#66bb6a';
    MAP.consoles.forEach(cn => { g.beginPath(); g.arc(cn.x, cn.y, 18, 0, Math.PI * 2); g.fill(); });
    if (canVent()) MAP.vents.forEach(v => drawVent(g, v, false));
    MAP.stairs.forEach(st => drawStairs(g, st));
    if (MAP.floorY) {
      g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 6; g.setLineDash([30, 20]);
      g.beginPath(); g.moveTo(0, MAP.floorY); g.lineTo(MAP.w, MAP.floorY); g.stroke(); g.setLineDash([]);
      g.fillStyle = '#ffd54f'; g.font = 'bold 56px sans-serif'; g.textAlign = 'left'; g.textBaseline = 'top';
      g.fillText('🏢 2층 (계단으로 이동)', 30, MAP.floorY + 20);
      g.fillText('🏠 1층', 30, 20);
      g.textBaseline = 'middle';
    }
    g.fillStyle = '#ff5252'; g.beginPath(); g.arc(MAP.button.x, MAP.button.y, 18, 0, Math.PI * 2); g.fill();
    // 운석 경보 구역
    const mev = S && S.event;
    if (mev && mev.kind === 'meteor' && Net.now() < mev.until) {
      const mi = evInfo('meteor');
      MAP.rooms.forEach(r => { if (r.id === mev.room) { shapePath(g, r, 0); g.fillStyle = 'rgba(' + mi.warnRgb + ',.55)'; g.fill(); } });
    }
    // 추적자: 추적 중인 사람
    const tr = SEC && SEC.track;
    if (tr && tr.until > Net.now() && others[tr.id] && S.alive[tr.id]) {
      g.fillStyle = '#26c6da'; g.beginPath(); g.arc(others[tr.id].x, others[tr.id].y, 30, 0, Math.PI * 2); g.fill();
    }
    // 나 (깜빡이는 테두리)
    g.strokeStyle = 'rgba(255,255,255,' + (0.5 + 0.5 * Math.sin(performance.now() / 200)) + ')'; g.lineWidth = 10;
    g.beginPath(); g.arc(me.x, me.y - 20, 70, 0, Math.PI * 2); g.stroke();
    drawCrew(g, me.x, me.y, hexOf(pid), { scale: 1.8, hat: hatOf(pid) });
    g.fillStyle = 'rgba(220,230,255,.85)'; g.font = 'bold 34px sans-serif'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillText('노랑 = 내 미션 · 빨강 = 고장/긴급 버튼 · 초록 = 카메라/위치판/생체 신호 · 🗺 지도 버튼을 다시 누르면 닫혀요', 30, MAP.h - 30);
  }

  /* ---------- 메인 루프 ---------- */
  let last = performance.now(), hudTimer = 0;
  // 성능 측정: 한 장면 그리는 시간(ms)의 평균
  const PERF = { render: 0, n: 0 };
  let lostCheck = 0;
  function loop(t) {
    const dt = Math.min(0.1, (t - last) / 1000);
    last = t;
    try { frame(t, dt); loopErr = 0; } catch (e) {
      console.error(e);
      if (++loopErr === 30) showCrash(e);
    }
    if (joined) requestAnimationFrame(loop); else looping = false;
  }
  let loopErr = 0, looping = false;
  function startLoop() { if (looping) return; looping = true; last = performance.now(); requestAnimationFrame(loop); }
  function frame(t, dt) {
    if (joined && S) {
      update(dt);
      if (!$('game').classList.contains('hidden')) {
        const t0 = performance.now();
        if (++lostCheck % 120 === 0 && drawnMap && lostCtx(mapCv)) drawnMap = null;
        if (!drawnMap && MAP) drawStaticMap();
        render(t);
        const ms = performance.now() - t0;
        PERF.render = PERF.n ? PERF.render * 0.9 + ms * 0.1 : ms; PERF.n++;
      }
      if (panel === 'cams') drawCams();
      if (mapOpen) { mapTimer += dt; if (mapTimer > 0.16) { mapTimer = 0; drawMinimap(); } }
      if (panel === 'admin') drawAdmin();
      hudTimer += dt;
      if (hudTimer > 0.1) { hudTimer = 0; updateNear(); updateMeetingTimer(); }
    }
  }
  // 고칠 수 없는 오류가 계속되면 까만 화면 대신 안내와 [다시 시작] 버튼
  function showCrash(e) {
    if ($('ov-crash')) return;
    const o = el('div', 'overlay');
    o.id = 'ov-crash';
    o.innerHTML = '<div class="card" style="text-align:center"><p class="mid" style="color:var(--text)">화면에 문제가 생겼어요 😢<br>아래 버튼을 눌러 다시 시작해 주세요.</p>' +
      '<button class="btn" id="btn-crash">🔄 다시 시작</button><p style="opacity:.5;font-size:12px;margin-top:8px">' + String(e && e.message || e).replace(/</g, '&lt;').slice(0, 120) + '</p></div>';
    document.body.appendChild(o);
    $('btn-crash').onclick = () => location.reload();
  }
  resize();
  // 시험용: 주소에 ?debug 가 있을 때만 순간 이동 등을 쓸 수 있다
  if (new URLSearchParams(location.search).has('debug')) {
    window.__test = { me, act, tp: (x, y) => { me.x = x; me.y = y; sendPos(true); }, state: () => S, near: () => near, sec: () => SEC, engine: () => engine, base: () => base, pid, perf: () => PERF, quality: () => Q };
  }

  startUpdateCheck();

  // 새로고침했을 때 같은 방으로 자동 재접속
  // 오래전에 하던 방(어제 수업 등)으로 갑자기 들어가지 않도록, 20분 안에 하던 방일 때만 다시 들어간다
  Net.ready.then(async () => {
    const c = LS.get('sc_code');
    if (!c || !LS.get('sc_name')) return;
    if (Date.now() - Number(LS.get('sc_at') || 0) > 20 * 60 * 1000) return;
    $('join-err').textContent = '하던 방(' + c + ')으로 다시 들어가는 중...';
    try {
      const [pl, meta] = await Promise.all([Net.get('rooms/' + c + '/players/' + pid), Net.get('rooms/' + c + '/meta')]);
      if (pl && meta && !meta.closed && !joined) join(); else $('join-err').textContent = '';
    } catch (e) { $('join-err').textContent = ''; }
  });
  // 방에 있는 동안 "최근에 하던 방" 시각을 남겨 둔다
  setInterval(() => { if (joined) LS.set('sc_at', String(Date.now())); }, 30000);

  // 진단 표시: 주소 끝에 ?diag 를 붙이면 왼쪽 위에 연결 방식·입력 지연·멈춤 시간을 보여 준다 (렉 원인 찾기용)
  if (new URLSearchParams(location.search).has('diag')) {
    const box = el('div');
    box.style.cssText = 'position:fixed;left:6px;top:6px;z-index:999;background:#000c;color:#0f0;font:13px/1.45 monospace;padding:6px 9px;border-radius:8px;pointer-events:none;white-space:pre';
    document.body.appendChild(box);
    // 입력 지연은 크롬이 직접 재 주는 값(키를 누른 순간 ~ 화면에 그려진 순간)을 쓴다. 16ms 넘는 것만 기록됨
    const lags = [];
    let keys = 0;
    document.addEventListener('keydown', () => keys++, true);
    document.addEventListener('input', () => keys++, true);
    try {
      new PerformanceObserver(l => l.getEntries().forEach(e => {
        if (!/key|input|composition|pointer|click|touch/.test(e.name)) return;
        lags.push(e.duration); if (lags.length > 40) lags.shift();
      })).observe({ type: 'event', durationThreshold: 16, buffered: true });
    } catch (e) { }
    let stall = 0, stallMax = 0, prev = performance.now(), conn = '?', connDrops = 0, wasConn = null;
    setInterval(() => { const n = performance.now(); stall = Math.max(stall, n - prev - 100); prev = n; }, 100);
    if (Net.onConnected) Net.onConnected(c => { conn = c ? '연결됨' : '끊김'; if (wasConn && !c) connDrops++; wasConn = c; });
    const t0 = performance.now();
    setInterval(() => {
      const res = performance.getEntriesByType('resource');
      const lp = res.filter(r => /firebasedatabase|firebaseio/.test(r.name) && /\.lp/.test(r.name)).length;
      let wsFail = null; try { wsFail = localStorage.getItem('firebase:previous_websocket_failure'); } catch (e) { }
      const avg = lags.length ? Math.round(lags.reduce((a, b) => a + b, 0) / lags.length) : '-';
      const max = lags.length ? Math.round(Math.max(...lags)) : '-';
      stallMax = Math.max(stallMax, stall);
      const mem = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) + 'MB' : '?';
      box.textContent =
        '버전 ' + window.APP_VERSION + ' · ' + Math.round((performance.now() - t0) / 1000) + '초\n' +
        '서버: ' + conn + ' (끊긴 횟수 ' + connDrops + ')\n' +
        '연결 방식: ' + (lp > 0 ? '⚠ 느린 방식(long-polling) ' + lp + '번' : '빠른 방식(websocket)') + (wsFail ? ' · 전에 websocket 실패 기록 있음' : '') + '\n' +
        '입력 지연: ' + (lags.length ? '느린 입력 ' + lags.length + '번 · 평균 ' + avg + 'ms · 최대 ' + max + 'ms' : (keys ? '모두 16ms 안 (빠름)' : '(글자를 쳐 보세요)')) + '\n' +
        '멈춤: 지금 ' + Math.round(stall) + 'ms · 최대 ' + Math.round(stallMax) + 'ms\n' +
        '메모리 ' + mem + ' · 화면 요소 ' + document.getElementsByTagName('*').length + '개';
      stall = 0;
    }, 1000);
  }
})();
