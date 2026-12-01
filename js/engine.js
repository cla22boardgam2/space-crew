/* 게임 판정 엔진: 방장(선생님 화면 또는 방을 만든 학생 태블릿)에서 하나만 돌아갑니다 */
'use strict';

// 빈 방 번호를 찾아 방을 만든다. owner: 방장 id, ownerType: 'teacher' | 'student'
async function createRoom(owner, ownerType) {
  let code = null;
  for (let i = 0; i < 30; i++) {
    const c = String(1000 + Math.floor(Math.random() * 9000));
    if (!(await Net.get('rooms/' + c + '/meta'))) { code = c; break; }
  }
  if (!code) throw new Error('방 번호를 만들지 못했어요');
  await Net.set('rooms/' + code, {
    meta: { createdAt: Net.now(), owner, ownerType },
    settings: DEFAULT_SETTINGS,
    state: { phase: 'lobby', round: 0 },
  });
  return code;
}

async function createEngine(base, myId, onChange) {
  let HS = (await Net.get(base + '/state')) || { phase: 'lobby', round: 0 };
  let SET = Object.assign({}, DEFAULT_SETTINGS, (await Net.get(base + '/settings')) || {});
  let P = {}, POS = {};
  let ROLES = {}, TASKS = {};
  let alive = true;
  const unsubs = [];
  if (HS.map) setMap(HS.map);
  if (HS.phase !== 'lobby') {
    const sec = (await Net.get(base + '/secret')) || {};
    for (const id in sec) { ROLES[id] = sec[id].role; TASKS[id] = sec[id].tasks || []; }
  }

  const changed = () => { if (alive && onChange) onChange(); };
  const save = () => { if (alive) Net.set(base + '/state', HS); };
  const now = () => Net.now();
  const isAlive = id => !!(HS.alive && HS.alive[id]);

  /* ---------- 참가자 + 색깔 배정 ---------- */
  const colorPending = {};
  unsubs.push(Net.on(base + '/players', v => {
    P = v || {};
    const used = new Set(Object.values(P).map(p => p.color).filter(Boolean));
    Object.values(colorPending).forEach(c => used.add(c));
    orderedIds(P).forEach(id => {
      if (P[id].color) { delete colorPending[id]; return; }
      if (colorPending[id]) return;
      const c = COLORS.find(c => !used.has(c.id));
      if (!c) return;
      used.add(c.id); colorPending[id] = c.id;
      Net.update(base + '/players/' + id, { color: c.id });
    });
    changed();
  }));
  unsubs.push(Net.on(base + '/pos', v => { POS = v || {}; }));
  unsubs.push(Net.on(base + '/settings', v => { SET = Object.assign({}, DEFAULT_SETTINGS, v || {}); changed(); }));
  // 다른 사람이 방장이 되면 이 엔진은 멈춘다
  unsubs.push(Net.on(base + '/meta/owner', v => { if (v && v !== myId) destroy(); }));

  /* ---------- 학생 행동 처리 ---------- */
  unsubs.push(Net.onChildAdded(base + '/actions', (key, a) => {
    if (!alive) return;
    Net.remove(base + '/actions/' + key);
    if (!a || !a.pid) return;
    try { handle(a); } catch (e) { console.error(e); }
    changed();
  }));

  function handle(a) {
    const id = a.pid;
    if (a.type === 'kill') {
      if (HS.phase !== 'playing' || ROLES[id] !== 'impostor' || !isAlive(id)) return;
      const t = a.target;
      if (!isAlive(t) || ROLES[t] !== 'crew') return;
      if (((HS.cooldown && HS.cooldown[id]) || 0) > now() + 500) return;
      const pk = POS[id], pt = POS[t];
      if (pk && pk.v) return; // 환풍구 안에서는 불가
      if (pk && pt && dist(pk, pt) > GAME.KILL_RANGE * 1.8) return;
      HS.alive[t] = false;
      HS.bodies = HS.bodies || {};
      HS.bodies[t] = { x: pt ? pt.x : (pk ? pk.x : MAP.button.x), y: pt ? pt.y : (pk ? pk.y : MAP.button.y) };
      HS.killedBy = HS.killedBy || {};
      HS.killedBy[t] = id;
      HS.cooldown[id] = now() + SET.killCooldown * 1000;
      if (!checkWin()) save();
    } else if (a.type === 'report') {
      if (HS.phase !== 'playing' || !isAlive(id) || !HS.bodies || !HS.bodies[a.body]) return;
      startMeeting('report', id, a.body);
    } else if (a.type === 'sabotage') {
      if (HS.phase !== 'playing' || ROLES[id] !== 'impostor') return;
      const t = now();
      if (a.kind === 'doors') {
        if (!MAP.rooms.find(r => r.id === a.room)) return;
        HS.doorReady = HS.doorReady || {};
        if ((HS.doorReady[a.room] || 0) > t) return;
        HS.doors = HS.doors || {};
        HS.doors[a.room] = t + DOOR_CLOSE_SEC * 1000;
        HS.doorReady[a.room] = t + DOOR_COOLDOWN_SEC * 1000;
        save();
        return;
      }
      const info = SABOTAGE[a.kind];
      if (!info || HS.sab || (HS.sabReady || 0) > t) return;
      HS.sab = { kind: a.kind, at: t };
      if (info.critical) HS.sab.deadline = t + SAB_CRITICAL_SEC * 1000;
      save();
    } else if (a.type === 'fix') {
      const s = HS.sab;
      if (HS.phase !== 'playing' || !s || s.kind !== a.kind || !isAlive(id)) return;
      if (s.kind === 'oxygen') {
        s.fixed = s.fixed || {};
        s.fixed[a.part] = true;
        if (s.fixed.a && s.fixed.b) clearSab(); else save();
      } else if (s.kind === 'lights' || s.kind === 'comms') clearSab();
    } else if (a.type === 'hold') {
      const s = HS.sab;
      if (HS.phase !== 'playing' || !s || s.kind !== 'reactor' || !isAlive(id)) return;
      s.holds = s.holds || {};
      if (a.on) s.holds[a.part] = { pid: id, t: now() }; else delete s.holds[a.part];
      const ha = s.holds.a, hb = s.holds.b, t = now();
      if (ha && hb && ha.pid !== hb.pid && t - ha.t < 1500 && t - hb.t < 1500) clearSab(); else save();
    } else if (a.type === 'emergency') {
      if (HS.phase !== 'playing' || !isAlive(id)) return;
      if (HS.sab && SABOTAGE[HS.sab.kind].critical) return;
      if ((HS.buttonReady || 0) > now() + 500) return;
      if (HS.emergencyUsed && HS.emergencyUsed[id]) return;
      HS.emergencyUsed = HS.emergencyUsed || {};
      HS.emergencyUsed[id] = true;
      startMeeting('emergency', id, null);
    } else if (a.type === 'task') {
      if (HS.phase !== 'playing' && HS.phase !== 'meeting') return;
      if (ROLES[id] !== 'crew' || !(TASKS[id] || []).includes(a.station)) return;
      HS.done = HS.done || {};
      HS.done[id] = HS.done[id] || {};
      if (HS.done[id][a.station]) return;
      HS.done[id][a.station] = true;
      HS.taskDone = (HS.taskDone || 0) + 1;
      if (!checkWin()) save();
    } else if (a.type === 'vote') {
      const m = HS.meeting;
      if (HS.phase !== 'meeting' || !m || !isAlive(id)) return;
      if (now() < m.discussEnd - 500) return;
      HS.votes = HS.votes || {};
      if (HS.votes[id]) return;
      if (a.target !== 'skip' && !isAlive(a.target)) return;
      HS.votes[id] = a.target;
      const aliveIds = Object.keys(HS.alive).filter(x => isAlive(x) && P[x] && P[x].online !== false);
      if (aliveIds.every(x => HS.votes[x])) endVoting(); else save();
    } else if (a.type === 'start' && id === myId) {
      start();
    } else if (a.type === 'lobby' && id === myId) {
      toLobby();
    }
  }

  function clearSab() {
    HS.sab = null;
    HS.sabReady = now() + SAB_COOLDOWN_SEC * 1000;
    save();
  }

  function startMeeting(type, caller, body) {
    const t = now();
    HS.phase = 'meeting';
    HS.sab = null;
    HS.doors = null;
    HS.meeting = {
      id: 'm' + t, type, caller, body: body || null,
      discussEnd: t + SET.discuss * 1000,
      voteEnd: t + (SET.discuss + SET.vote) * 1000,
    };
    HS.votes = null;
    HS.bodies = null;
    save();
  }

  function endVoting() {
    const counts = {};
    let skip = 0;
    const votes = HS.votes || {};
    for (const v in votes) {
      if (votes[v] === 'skip') skip++;
      else counts[votes[v]] = (counts[votes[v]] || 0) + 1;
    }
    let top = null, topN = 0, tie = false;
    for (const id in counts) {
      if (counts[id] > topN) { top = id; topN = counts[id]; tie = false; }
      else if (counts[id] === topN) tie = true;
    }
    let target = null;
    if (top && !tie && topN > skip) target = top;
    if (target) HS.alive[target] = false;
    HS.phase = 'ejecting';
    HS.eject = {
      target,
      wasImpostor: (target && SET.confirmEject) ? ROLES[target] === 'impostor' : null,
      counts, skip,
      votes: SET.anonymousVotes ? null : Object.assign({}, votes),
      reason: target ? '' : (tie ? '동점이 나왔어요' : '건너뛰기가 많았어요'),
      endsAt: now() + 6000,
    };
    save();
  }

  function finishEject() {
    HS.meeting = null; HS.votes = null; HS.eject = null;
    HS.phase = 'playing';
    if (checkWin()) return;
    const cd = {};
    Object.keys(ROLES).forEach(id => { if (ROLES[id] === 'impostor') cd[id] = now() + SET.killCooldown * 1000; });
    HS.cooldown = cd;
    HS.sabReady = now() + 15000;
    HS.buttonReady = now() + 15000;
    save();
  }

  // 승리 조건 확인. 끝났으면 true
  function checkWin() {
    if (HS.phase === 'lobby' || HS.phase === 'ended' || HS.phase === 'ejecting') return false;
    const ids = Object.keys(HS.alive || {});
    const aliveImp = ids.filter(id => isAlive(id) && ROLES[id] === 'impostor').length;
    const aliveCrew = ids.filter(id => isAlive(id) && ROLES[id] === 'crew').length;
    let winner = null, reason = '';
    if (HS.sab && HS.sab.deadline && now() >= HS.sab.deadline) {
      winner = 'impostor';
      reason = HS.sab.kind === 'oxygen' ? '산소가 바닥났어요!' : '엔진이 폭발했어요!';
    }
    else if (aliveImp === 0) { winner = 'crew'; reason = '배신자를 모두 찾아냈어요!'; }
    else if (HS.taskTotal > 0 && HS.taskDone >= HS.taskTotal) { winner = 'crew'; reason = '모든 미션을 완료했어요!'; }
    else if (aliveImp >= aliveCrew) { winner = 'impostor'; reason = '배신자의 수가 크루원과 같아졌어요!'; }
    if (!winner) return false;
    HS.phase = 'ended';
    HS.winner = winner;
    HS.reason = reason;
    HS.reveal = Object.assign({}, ROLES);
    HS.meeting = null; HS.votes = null; HS.bodies = null; HS.sab = null; HS.doors = null;
    save();
    changed();
    return true;
  }

  /* ---------- 방장 조작 ---------- */
  function start() {
    if (HS.phase !== 'lobby') return null;
    const ids = orderedIds(P).filter(id => P[id].online !== false && P[id].color);
    if (ids.length < GAME.MIN_PLAYERS) return '최소 ' + GAME.MIN_PLAYERS + '명이 필요해요.';
    orderedIds(P).forEach(id => { if (!ids.includes(id)) Net.remove(base + '/players/' + id); });

    const mapId = SET.map === 'random' ? MAP_IDS[Math.floor(Math.random() * MAP_IDS.length)] : (MAPS[SET.map] ? SET.map : 'ship');
    setMap(mapId);
    let impN = Math.max(1, Math.min(SET.impostors, Math.floor((ids.length - 1) / 2)));
    if (ids.length <= 5) impN = 1;
    const imps = shuffle(ids).slice(0, impN);
    ROLES = {}; TASKS = {};
    const secret = {};
    const taskN = Math.min(SET.tasks, MAP.stations.length);
    ids.forEach(id => {
      ROLES[id] = imps.includes(id) ? 'impostor' : 'crew';
      TASKS[id] = shuffle(MAP.stations.map(s => s.id)).slice(0, taskN);
      secret[id] = { role: ROLES[id], tasks: TASKS[id], partners: ROLES[id] === 'impostor' ? imps.filter(x => x !== id) : [] };
    });
    Net.set(base + '/secret', secret);
    const al = {}, cooldown = {};
    ids.forEach(id => { al[id] = true; });
    imps.forEach(id => { cooldown[id] = now() + 12000; });
    HS = {
      phase: 'playing',
      map: mapId,
      round: (HS.round || 0) + 1,
      startedAt: now(),
      alive: al, cooldown,
      taskTotal: (ids.length - impN) * taskN,
      taskDone: 0,
      impCount: impN,
      sabReady: now() + 15000,
      buttonReady: now() + 15000,
    };
    save();
    changed();
    return null;
  }

  function toLobby() {
    HS = { phase: 'lobby', round: HS.round || 0 };
    Net.remove(base + '/secret');
    save();
    changed();
  }

  function kick(id) {
    Net.remove(base + '/players/' + id);
    Net.remove(base + '/pos/' + id);
    if (HS.phase !== 'lobby' && HS.alive && id in HS.alive) {
      HS.alive[id] = false;
      if (!checkWin()) save();
    }
    changed();
  }

  function setSettings(patch) {
    SET = Object.assign({}, SET, patch);
    Net.set(base + '/settings', SET);
  }

  const timer = setInterval(() => {
    if (HS.phase === 'meeting' && HS.meeting && now() >= HS.meeting.voteEnd) { endVoting(); changed(); }
    else if (HS.phase === 'ejecting' && HS.eject && now() >= HS.eject.endsAt) { finishEject(); changed(); }
    else if (HS.phase === 'playing' && HS.sab && HS.sab.deadline && now() >= HS.sab.deadline) { checkWin(); }
  }, 250);

  function destroy() {
    if (!alive) return;
    alive = false;
    clearInterval(timer);
    unsubs.forEach(f => f());
  }

  if (HS.phase === 'ejecting' && !HS.eject) finishEject();
  checkWin();

  return {
    start, toLobby, kick, setSettings, destroy,
    get state() { return HS; },
    get players() { return P; },
    get roles() { return ROLES; },
    get settings() { return SET; },
    get alive() { return alive; },
    isAlive,
  };
}
