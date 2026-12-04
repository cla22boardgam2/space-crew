/* 게임 판정 엔진: 방장(선생님 화면 또는 방을 만든 학생 태블릿)에서 하나만 돌아갑니다
 *
 * 데이터 위치
 *   rooms/방/state        : 모두가 보는 공개 상태 (살아 있는지, 시체, 회의, 방해 공작 …)
 *   rooms/방/secret/학생  : 그 학생에게만 보내는 비밀 정보 (진영, 직업, 미션, 쿨다운, 폭탄, 조사 결과 …)
 *   rooms/방/engine       : 엔진만 쓰는 기억 (폭탄, 최근에 탈락시킨 사람, 수집 개수) — 방장이 바뀌어도 이어받기 위해 저장
 */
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
  const [hs0, set0] = await Promise.all([Net.get(base + '/state'), Net.get(base + '/settings')]);
  let HS = hs0 || { phase: 'lobby', round: 0 };
  let SET = Object.assign({}, DEFAULT_SETTINGS, set0 || {});
  let P = {}, POS = {};
  let TEAM = {}, JOB = {}, TASKS = {}, ABS = {}, KCD = {};
  let mem = { bomb: null, killedSince: [], lastKillers: [], collected: {}, shields: {}, deaths: {}, silUsed: {}, watch: {}, traps: [], bounty: {} };
  let alive = true;
  const unsubs = [];
  if (HS.map) setMap(HS.map);
  if (HS.phase !== 'lobby') {
    const sec = (await Net.get(base + '/secret')) || {};
    for (const id in sec) {
      TEAM[id] = sec[id].role; JOB[id] = sec[id].job; TASKS[id] = sec[id].tasks || [];
      ABS[id] = sec[id].ab || null; KCD[id] = sec[id].kcd || 0;
    }
    mem = Object.assign(mem, (await Net.get(base + '/engine')) || {});
    mem.killedSince = mem.killedSince || []; mem.lastKillers = mem.lastKillers || []; mem.collected = mem.collected || {};
    mem.shields = mem.shields || {}; mem.deaths = mem.deaths || {}; mem.silUsed = mem.silUsed || {};
    mem.watch = mem.watch || {}; mem.traps = mem.traps || []; mem.bounty = mem.bounty || {};
  }

  const changed = () => { if (alive && onChange) onChange(); };
  const save = () => { if (alive) Net.set(base + '/state', HS); };
  const saveMem = () => { if (alive) Net.set(base + '/engine', mem); };
  const now = () => Net.now();
  const isAlive = id => !!(HS.alive && HS.alive[id]);
  const secret = (id, patch) => { if (alive) Net.update(base + '/secret/' + id, patch); };
  const note = (id, text) => secret(id, { note: { t: now(), text } });
  const name = id => (P[id] && P[id].name) || '??';
  const canReach = (a, b, mult) => {
    if (!isAlive(a) || !isAlive(b) || a === b) return false;
    const pa = POS[a], pb = POS[b];
    if (!pa || !pb || pa.v || pb.v) return false;
    return dist(pa, pb) <= GAME.KILL_RANGE * (mult || 1.8);
  };

  // 직업 코드가 쓰는 도구 모음
  const api = {
    get HS() { return HS; }, get mem() { return mem; },
    now, isAlive, name, note, secret, saveMem, save, canReach,
    teamOf: id => TEAM[id], jobOf: id => JOB[id], pos: id => POS[id], colorOf: id => (P[id] || {}).color,
    totalPlayers: () => Object.keys(HS.alive || {}).length,
    kill: (victim, killer, opts) => killPlayer(victim, killer, opts),
    autoReport: (killer, victim) => { if (HS.phase === 'playing') startMeeting('report', killer, victim); },
    // 어디서나 긴급 회의 (방송부원). 열 수 없으면 알림을 보내고 false
    emergency: id => {
      if (HS.phase !== 'playing' || !isAlive(id)) return false;
      if (HS.sab && SABOTAGE[HS.sab.kind].critical) { note(id, '📢 위급한 고장 중에는 방송할 수 없어요. 먼저 고쳐 주세요!'); return false; }
      const wait = Math.ceil(((HS.buttonReady || 0) - now()) / 1000);
      if (wait > 0) { note(id, '📢 ' + wait + '초 뒤에 방송할 수 있어요.'); return false; }
      startMeeting('emergency', id, null);
      return true;
    },
    endGame: (winner, reason, winnerId) => endGame(winner, reason, winnerId),
  };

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
    // 게임 도중에 나간 사람은 탈락으로 처리
    if (HS.phase !== 'lobby' && HS.phase !== 'ended' && HS.alive) {
      for (const id in HS.alive) if (HS.alive[id] && !P[id]) goneMidGame(id);
    }
    changed();
  }));
  unsubs.push(Net.onChildren(base + '/pos', {
    added: (id, p) => { POS[id] = p; if (p && p.v) ventSeen(id); }, changed: (id, p) => { POS[id] = p; if (p && p.v) ventSeen(id); }, removed: id => { delete POS[id]; },
  }));
  unsubs.push(Net.on(base + '/settings', v => { SET = Object.assign({}, DEFAULT_SETTINGS, v || {}); changed(); }));
  // 다른 사람이 방장이 되면 이 엔진은 멈춘다
  unsubs.push(Net.on(base + '/meta/owner', v => { if (v && v !== myId) destroy(); }));

  /* ---------- 학생 행동 처리 ---------- */
  unsubs.push(Net.onChildAdded(base + '/actions', (key, a) => {
    if (!alive) return;
    Net.remove(base + '/actions/' + key);
    if (!a || !a.pid) return;
    if (a.t && now() - a.t > 10000) return;
    try { handle(a); } catch (e) { console.error(e); }
    changed();
  }));

  // 탈락 처리 (일반 탈락, 보안요원, 폭탄 모두 여기로)
  function killPlayer(victim, killer, opts) {
    opts = opts || {};
    if (!isAlive(victim) || HS.phase !== 'playing') return false;
    // 수호대원의 보호막: 다른 사람의 공격을 한 번 막는다
    if (killer && !opts.self && !opts.force && mem.shields[victim]) {   // 보안요원 체포(force)는 보호막도 뚫는다
      const g = mem.shields[victim];
      delete mem.shields[victim];
      saveMem();
      note(g, '🛡 보호막이 ' + name(victim) + '님을 노린 공격을 막아 냈어요!');
      return false;
    }
    HS.alive[victim] = false;
    mem.deaths[victim] = { t: now(), killer: opts.self ? null : (killer || null) };
    const p = POS[victim] || (killer && POS[killer]) || MAP.button;
    HS.bodies = HS.bodies || {};
    HS.bodies[victim] = { x: p.x, y: p.y };
    if (opts.bomb) HS.bodies[victim].bomb = 1;   // 폭탄으로 터진 몸: 신고할 수 없다
    // 사진기자: 탈락한 순간 근처(같은 층)에 있던 사람 기록 / 경보병: 근처에서 탈락하면 알림
    const bp = HS.bodies[victim], bfl = floorAt(bp.y);
    const nearBody = (id, range) => id !== victim && isAlive(id) && POS[id] && !POS[id].v && floorAt(POS[id].y) === bfl && dist(POS[id], bp) <= range;
    mem.deaths[victim].near = Object.keys(HS.alive).filter(id => nearBody(id, 450));
    Object.keys(HS.alive).forEach(id => {
      const d = roleDef(JOB[id]);
      if (!d || !d.alarm || !nearBody(id, ALARM_RANGE)) return;
      const r = roomAt(bp.x, bp.y);
      note(id, '🚨 가까운 곳(' + (r ? r.name : '통로') + ')에서 누군가 탈락했어요!');
    });
    if (killer && !opts.self) {
      // 변신 중이면 피해자에게는 변신한 모습이 범인으로 보인다
      const d = HS.disguise && HS.disguise[killer];
      const shown = (d && d.until > now()) ? d.as : killer;
      secret(victim, { killedBy: shown });
      if (!mem.killedSince.includes(killer)) mem.killedSince.push(killer);
    }
    if (killer && !opts.self && !opts.bomb) watchAlert(killer, '누군가를 탈락시켰어요! 🚨');
    newBountyFor(victim);
    if (mem.bomb && mem.bomb.holder === victim) clearBomb(); // 폭탄을 든 사람이 다른 이유로 탈락하면 폭탄은 사라진다
    if (HS.disguise) delete HS.disguise[victim];
    saveMem();
    if (checkWin()) return true;
    const def = roleDef(JOB[victim]);
    if (def && def.onDeath) def.onDeath(api, victim, killer, opts);
    if (HS.phase === 'playing') save();
    return true;
  }

  /* ---------- 맵 이벤트 ---------- */
  const gap = () => (EVENT_GAP_SEC[0] + Math.random() * (EVENT_GAP_SEC[1] - EVENT_GAP_SEC[0])) * 1000;
  function startEvent() {
    const t = now(), kind = MAP.event;
    if (kind === 'meteor') {
      // 1층의 방 중에서 (긴급 버튼이 있는 방 빼고) 하나
      const hall = roomAt(MAP.button.x, MAP.button.y);
      const rooms = MAP.labels.filter(r => floorAt(r.y + r.h / 2) === 1 && (!hall || r.id !== hall.id));
      if (!rooms.length) return;
      const r = rooms[Math.floor(Math.random() * rooms.length)];
      const e = MAP_EVENTS.meteor;
      HS.event = { kind, room: r.id, at: t, hitAt: t + e.warnSec * 1000, until: t + (e.warnSec + e.lockSec) * 1000 };
    } else if (kind === 'current') {
      // 1층의 길쭉한 통로 하나
      const cand = [];
      MAP.corridors.forEach((c, i) => {
        if (c.closed) return;
        let L = 0; for (let k = 0; k < c.pts.length - 1; k++) L += Math.hypot(c.pts[k + 1][0] - c.pts[k][0], c.pts[k + 1][1] - c.pts[k][1]);
        if (L > 450 && floorAt(c.pts[0][1]) === 1) cand.push(i);
      });
      if (!cand.length) return;
      HS.event = { kind, idx: cand[Math.floor(Math.random() * cand.length)], dir: Math.random() < 0.5 ? 1 : -1, at: t, until: t + MAP_EVENTS.current.sec * 1000 };
    } else if (kind === 'blizzard') {
      HS.event = { kind, at: t, until: t + MAP_EVENTS.blizzard.sec * 1000 };
    } else return;
    save();
  }
  function tickEvent(t) {
    if (SET.events === false || !MAP.event) { if (HS.event) { HS.event = null; save(); } return; }
    const ev = HS.event;
    if (!ev) {
      if (!mem.nextEvent) { mem.nextEvent = t + gap(); saveMem(); }
      else if (t >= mem.nextEvent) { mem.nextEvent = 0; saveMem(); startEvent(); }
      return;
    }
    if (ev.kind === 'meteor' && !ev.hit && t >= ev.hitAt) {
      // 운석 충돌: 그 방에 남아 있던 사람은 탈락(환풍구 속은 안전), 그 방의 문을 잠근다
      ev.hit = true;
      HS.doors = HS.doors || {};
      HS.doors[ev.room] = Math.max(HS.doors[ev.room] || 0, ev.until);
      const killMsg = evInfo('meteor').kill;
      Object.keys(HS.alive || {}).forEach(id => {
        if (!isAlive(id) || HS.phase !== 'playing') return;
        const p = POS[id];
        if (!p || p.v) return;
        const r = roomAt(p.x, p.y);
        if (r && r.id === ev.room) { note(id, killMsg); killPlayer(id, null, { force: true, bomb: true }); }
      });
      if (HS.phase !== 'playing') return;
      save();
    }
    if (t >= ev.until) { HS.event = null; mem.nextEvent = t + gap(); saveMem(); save(); }
  }

  // 기록관: 지난 회의 이후 환풍구를 쓴 사람
  function ventSeen(id) {
    if (HS.phase !== 'playing') return;
    mem.ventSince = mem.ventSince || {};
    if (mem.ventSince[id]) return;
    mem.ventSince[id] = 1;
    saveMem();
  }
  // 감시자: 감시 중인 사람이 수상한 행동을 하면 감시자에게 알림
  function watchAlert(id, what) {
    const w = mem.watch[id];
    if (!w || w.until < now() || !isAlive(w.by) || w.by === id) return;
    note(w.by, '👁 감시 중인 ' + name(id) + '님이 방금 ' + what);
  }
  // 현상금 사냥꾼: 목표가 추방이 아닌 이유로 사라지면 새 목표
  function newBountyFor(gone) {
    for (const h in mem.bounty) {
      if (mem.bounty[h] !== gone || !isAlive(h)) continue;
      const cand = Object.keys(HS.alive || {}).filter(x => x !== h && x !== gone && isAlive(x));
      if (!cand.length) { delete mem.bounty[h]; secret(h, { bounty: null }); continue; }
      const t = cand[Math.floor(Math.random() * cand.length)];
      mem.bounty[h] = t;
      secret(h, { bounty: t });
      note(h, '🎯 목표가 사라져서 새 목표가 생겼어요: ' + name(t) + '님');
    }
    saveMem();
  }
  // 덫사냥꾼: 덫을 밟은 사람 (배신자는 안 걸림)
  function tickTraps(t) {
    if (!mem.traps.length) return;
    let hit = false;
    for (let i = mem.traps.length - 1; i >= 0; i--) {
      const tr = mem.traps[i];
      const who = Object.keys(HS.alive || {}).find(id => isAlive(id) && TEAM[id] !== 'impostor' && POS[id] && !POS[id].v && dist(POS[id], tr) <= TRAP_RANGE);
      if (!who) continue;
      mem.traps.splice(i, 1);
      hit = true;
      secret(who, { stun: t + TRAP_STUN_SEC * 1000, note: { t, text: '🪤 덫에 걸렸어요! ' + TRAP_STUN_SEC + '초 동안 움직일 수 없어요.' } });
      secret(tr.by, { traps: mem.traps.filter(x => x.by === tr.by).map(x => ({ x: x.x, y: x.y })), note: { t, text: '🪤 ' + name(who) + '님이 덫에 걸렸어요!' } });
      watchAlert(tr.by, '놓아 둔 덫에 ' + name(who) + '님이 걸렸어요!');
    }
    if (hit) saveMem();
  }
  function clearTraps() {
    const owners = new Set(mem.traps.map(x => x.by));
    owners.forEach(o => secret(o, { traps: null }));
    mem.traps = [];
  }

  function clearBomb() {
    if (!mem.bomb) return;
    secret(mem.bomb.holder, { bomb: null });
    mem.bomb = null;
    saveMem();
  }

  function setAbility(id, ab) {
    ABS[id] = ab;
    secret(id, { ab });
  }
  function resetCooldowns(first) {
    const t = now();
    Object.keys(TEAM).forEach(id => {
      if (TEAM[id] === 'impostor') { KCD[id] = t + (first ? 12000 : SET.killCooldown * 1000); secret(id, { kcd: KCD[id] }); }
      const def = roleDef(JOB[id]);
      if (def && def.type === 'active' && ABS[id]) {
        // 회의가 끝나면 쿨다운을 처음부터(전체 시간) 다시 시작
        const wait = (first && def.firstCooldown != null) ? def.firstCooldown : def.cooldown;
        setAbility(id, { ready: t + wait * 1000, left: ABS[id].left });
      }
    });
  }

  function handle(a) {
    const id = a.pid;
    if (a.type === 'kill') {
      if (HS.phase !== 'playing' || TEAM[id] !== 'impostor' || !isAlive(id)) return;
      const kd = roleDef(JOB[id]);
      if (kd && kd.noKill) return;   // 폭탄광은 폭탄으로만 탈락시킬 수 있다
      const t = a.target;
      if (!isAlive(t) || TEAM[t] === 'impostor') return;
      if ((KCD[id] || 0) > now() + 500) return;
      if (!canReach(id, t)) return;
      KCD[id] = now() + SET.killCooldown * 1000;
      secret(id, { kcd: KCD[id] });
      killPlayer(t, id);
    } else if (a.type === 'ability') {
      const def = roleDef(JOB[id]);
      if (!def || def.type !== 'active' || !def.use || !isAlive(id)) return;
      if (def.target === 'meeting' ? HS.phase !== 'meeting' : HS.phase !== 'playing') return;
      const ab = ABS[id] || { ready: 0, left: def.uses };
      if ((ab.ready || 0) > now() + 300) return;
      if (ab.left != null && ab.left <= 0) return;
      if (def.target === 'player' && POS[id] && POS[id].v) return;
      if (!def.use(api, id, a)) return;
      if (!alive) return;
      if (def.target !== 'meeting') watchAlert(id, '[' + def.label + '] 능력을 썼어요!');
      setAbility(id, { ready: now() + def.cooldown * 1000, left: ab.left != null ? ab.left - 1 : null });
      if (HS.phase === 'playing' || HS.phase === 'meeting') save();
    } else if (a.type === 'bombPass') {
      const b = mem.bomb;
      if (HS.phase !== 'playing' || !b || b.holder !== id || !isAlive(id)) return;
      if (now() < b.passReady - 300) return;
      const t = a.target;
      if (t === b.owner) { note(id, '💣 이 사람에게는 폭탄을 넘길 수 없어요!'); return; }
      if (!canReach(id, t)) return;
      b.holder = t;
      b.passReady = now() + BOMB_PASS_SEC * 1000;
      secret(id, { bomb: null });
      secret(t, { bomb: { until: b.at, passReady: b.passReady } });
      saveMem();
    } else if (a.type === 'report') {
      if (HS.phase !== 'playing' || !isAlive(id) || !HS.bodies || !HS.bodies[a.body] || HS.bodies[a.body].bomb) return;
      startMeeting('report', id, a.body);
    } else if (a.type === 'sabotage') {
      if (HS.phase !== 'playing' || TEAM[id] !== 'impostor') return;
      if (fakeCount(id) < (HS.sabNeed || 0)) { note(id, '🎭 가짜 미션을 ' + ((HS.sabNeed || 0) - fakeCount(id)) + '개 더 해야 방해 공작을 쓸 수 있어요.'); return; }
      const t = now();
      if (a.kind === 'doors') {
        if (!MAP.rooms.find(r => r.id === a.room)) return;
        HS.doorReady = HS.doorReady || {};
        if ((HS.doorReady[a.room] || 0) > t || (HS.doorStart || 0) > t) return;
        HS.doors = HS.doors || {};
        HS.doors[a.room] = t + DOOR_CLOSE_SEC * 1000;
        watchAlert(id, '문을 잠갔어요! 🚨');
        HS.doorReady[a.room] = t + DOOR_COOLDOWN_SEC * 1000;
        save();
        return;
      }
      const info = SABOTAGE[a.kind];
      if (!info || HS.sab || (HS.sabReady || 0) > t) return;
      HS.sab = { kind: a.kind, at: t };
      watchAlert(id, '방해 공작을 일으켰어요! 🚨');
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
    } else if (a.type === 'fakeTask') {
      if (HS.phase !== 'playing' || TEAM[id] === 'crew' || !(TASKS[id] || []).includes(a.station)) return;
      mem.fake = mem.fake || {};
      mem.fake[id] = mem.fake[id] || {};
      if (mem.fake[id][a.station]) return;
      mem.fake[id][a.station] = true;
      saveMem();
      const n = fakeCount(id);
      secret(id, { ['fdone/' + a.station]: true });
      if (TEAM[id] === 'impostor' && n === (HS.sabNeed || 0)) note(id, '🔓 이제 방해 공작과 문 잠그기를 쓸 수 있어요!');
    } else if (a.type === 'task') {
      if (HS.phase !== 'playing' && HS.phase !== 'meeting') return;
      if (TEAM[id] !== 'crew' || !(TASKS[id] || []).includes(a.station)) return;
      mem.done = mem.done || {};
      const key = id + '|' + a.station;
      if (mem.done[key]) return;
      mem.done[key] = true;
      saveMem();
      secret(id, { ['done/' + a.station]: true });
      HS.taskDone = (HS.taskDone || 0) + 1;
      if (!checkWin()) save();
    } else if (a.type === 'vote') {
      const m = HS.meeting;
      if (HS.phase !== 'meeting' || !m || !isAlive(id)) return;
      if (now() < m.discussEnd - 500) return;
      HS.votes = HS.votes || {};
      if (HS.votes[id]) return;
      if (HS.silenced && HS.silenced[id]) return;   // 침묵술사에게 침묵당함
      if (a.target !== 'skip' && !isAlive(a.target)) return;
      HS.votes[id] = a.target;
      const aliveIds = Object.keys(HS.alive).filter(x => isAlive(x) && P[x] && P[x].online !== false && !(HS.silenced && HS.silenced[x]));
      if (aliveIds.every(x => HS.votes[x])) endVoting(); else save();
    }
  }

  function fakeCount(id) { return Object.keys((mem.fake && mem.fake[id]) || {}).length; }
  function sabCooldownMs() {
    const hacker = Object.keys(JOB).some(id => isAlive(id) && roleDef(JOB[id]) && roleDef(JOB[id]).sabHalf);
    return SAB_COOLDOWN_SEC * 1000 * (hacker ? 0.5 : 1);
  }
  function clearSab() {
    HS.sab = null;
    HS.sabReady = now() + sabCooldownMs();
    save();
  }

  function startMeeting(type, caller, body) {
    const t = now();
    HS.phase = 'meeting';
    HS.sab = null;
    HS.doors = null;
    HS.disguise = null;     // 변신은 회의 때 풀린다
    HS.event = null;        // 맵 이벤트도 멈춘다 (회의가 끝나면 다시 일정)
    mem.nextEvent = 0;
    HS.invis = null;        // 투명도 풀린다
    HS.silenced = null;     // 침묵은 회의마다 새로
    HS.smoke = null;        // 연막도 걷힌다
    clearTraps();           // 덫도 사라진다
    mem.watch = {};         // 감시도 끝
    mem.defended = null;    // 변호는 회의마다 새로
    const vn = Object.keys(mem.ventSince || {}).length;
    Object.keys(HS.alive || {}).forEach(id => { const d = roleDef(JOB[id]); if (d && d.ventLog && isAlive(id)) note(id, '📓 지난 회의 이후 환풍구를 쓴 사람: ' + vn + '명'); });
    mem.ventSince = {};
    mem.shields = {};       // 보호막은 다음 회의 전까지만
    clearBomb();            // 폭탄은 터지지 않고 사라진다
    mem.lastKillers = mem.killedSince.slice();   // 탐정은 '지난 회의 이후'를 조사
    mem.killedSince = [];
    saveMem();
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
      const def = roleDef(JOB[v]);
      const w = (def && def.voteWeight) || 1;     // 함장은 2표
      if (votes[v] === 'skip') skip += w;
      else counts[votes[v]] = (counts[votes[v]] || 0) + w;
    }
    let top = null, topN = 0, tie = false;
    for (const id in counts) {
      if (counts[id] > topN) { top = id; topN = counts[id]; tie = false; }
      else if (counts[id] === topN) tie = true;
    }
    let target = null;
    if (top && !tie && topN > skip) target = top;
    let defended = false;   // 변호사가 변호한 사람은 추방되지 않는다
    if (target && mem.defended === target) { target = null; defended = true; }
    if (target) HS.alive[target] = false;
    HS.phase = 'ejecting';
    HS.eject = {
      target,
      wasImpostor: (target && SET.confirmEject) ? TEAM[target] === 'impostor' : null,
      counts, skip,
      votes: SET.anonymousVotes ? null : Object.assign({}, votes),
      reason: target ? '' : (defended ? '🧑‍⚖️ 변호사의 변호로 아무도 추방되지 않았어요' : tie ? '동점이 나왔어요' : '건너뛰기가 많았어요'),
      endsAt: now() + 6000,
    };
    save();
  }

  function finishEject() {
    const ejected = HS.eject && HS.eject.target;
    HS.meeting = null; HS.votes = null; HS.eject = null; HS.silenced = null;
    HS.phase = 'playing';
    // 중립 단독 승리(예: 관종 외계인 추방)를 다른 승리보다 먼저 판정
    if (ejected) {
      const def = roleDef(JOB[ejected]);
      if (def && def.onEject && def.onEject(api, ejected)) return;
      const hunter = Object.keys(mem.bounty).find(h => mem.bounty[h] === ejected && isAlive(h));
      if (hunter) { endGame('neutral', '🎯 현상금 사냥꾼 ' + name(hunter) + '님이 목표 ' + name(ejected) + '님을 추방시켜 혼자 승리했어요!', hunter); return; }
      newBountyFor(ejected);
    }
    if (checkWin()) return;
    resetCooldowns(false);
    HS.sabReady = now() + sabCooldownMs();
    HS.doorStart = now() + sabCooldownMs();
    HS.buttonReady = now() + 15000;
    save();
  }

  function endGame(winner, reason, winnerId) {
    HS.phase = 'ended';
    HS.winner = winner;
    HS.winnerId = winnerId || null;
    HS.reason = reason;
    const reveal = {};
    Object.keys(TEAM).forEach(id => { reveal[id] = { team: TEAM[id], job: JOB[id] }; });
    HS.reveal = reveal;
    const co = Object.keys(JOB).filter(id => id !== winnerId && isAlive(id) && roleDef(JOB[id]) && roleDef(JOB[id]).coWin);
    HS.coWinners = co.length ? co : null;
    if (co.length) HS.reason = reason + ' (🦎 ' + co.map(name).join(', ') + '님도 끝까지 살아남아 함께 승리!)';
    HS.meeting = null; HS.votes = null; HS.bodies = null; HS.sab = null; HS.doors = null; HS.disguise = null; HS.invis = null; HS.silenced = null; HS.event = null; HS.smoke = null;
    clearBomb();
    clearTraps();
    save();
    changed();
  }

  // 승리 조건 확인. 끝났으면 true
  function checkWin() {
    if (HS.phase === 'lobby' || HS.phase === 'ended' || HS.phase === 'ejecting') return false;
    const ids = Object.keys(HS.alive || {});
    const aliveImp = ids.filter(id => isAlive(id) && TEAM[id] === 'impostor').length;
    const aliveOther = ids.filter(id => isAlive(id) && TEAM[id] !== 'impostor').length; // 크루원 + 중립
    let winner = null, reason = '';
    if (HS.sab && HS.sab.deadline && now() >= HS.sab.deadline) {
      winner = 'impostor';
      reason = HS.sab.kind === 'oxygen' ? '산소가 바닥났어요!' : '엔진이 폭발했어요!';
    }
    else if (aliveImp === 0) { winner = 'crew'; reason = '배신자를 모두 찾아냈어요!'; }
    else if (HS.taskTotal > 0 && HS.taskDone >= HS.taskTotal) { winner = 'crew'; reason = '모든 미션을 완료했어요!'; }
    else if (aliveImp >= aliveOther) { winner = 'impostor'; reason = '배신자의 수가 나머지와 같아졌어요!'; }
    if (!winner) return false;
    endGame(winner, reason, null);
    return true;
  }

  /* ---------- 방장 조작 ---------- */
  function pickJobs(team, n) {
    const off = SET.jobs || {};
    let pool = rolesOfTeam(team).filter(r => off[r.id] !== false).map(r => r.id);
    if (!pool.length) pool = rolesOfTeam(team).map(r => r.id);
    const out = [];
    // 겹치지 않게 먼저 한 바퀴, 모자라면 다시 섞어서 이어 붙인다
    while (out.length < n) out.push(...shuffle(pool));
    return out.slice(0, n);
  }

  function start() {
    if (HS.phase !== 'lobby') return null;
    const ids = orderedIds(P).filter(id => P[id].online !== false && P[id].color);
    if (ids.length < GAME.MIN_PLAYERS) return '최소 ' + GAME.MIN_PLAYERS + '명이 필요해요.';
    orderedIds(P).forEach(id => { if (!ids.includes(id)) Net.remove(base + '/players/' + id); });

    const mapId = SET.map === 'random' ? MAP_IDS[Math.floor(Math.random() * MAP_IDS.length)] : (MAPS[SET.map] ? SET.map : 'ship');
    setMap(mapId);
    const n = ids.length;
    const impN = Math.max(1, Math.min(SET.impostors, maxImpostors(n)));
    const off = SET.jobs || {};
    const neutralPool = rolesOfTeam('neutral').filter(r => off[r.id] !== false).length;
    const neuN = n >= 6 ? Math.max(0, Math.min(SET.neutrals, neutralPool, n - impN - 2)) : 0;
    const order = shuffle(ids);
    TEAM = {}; JOB = {}; TASKS = {}; ABS = {}; KCD = {};
    const imps = order.slice(0, impN), neus = order.slice(impN, impN + neuN), crews = order.slice(impN + neuN);
    const impJobs = pickJobs('impostor', imps.length), neuJobs = pickJobs('neutral', neus.length), crewJobs = pickJobs('crew', crews.length);
    imps.forEach((id, i) => { TEAM[id] = 'impostor'; JOB[id] = impJobs[i]; });
    neus.forEach((id, i) => { TEAM[id] = 'neutral'; JOB[id] = neuJobs[i]; });
    crews.forEach((id, i) => { TEAM[id] = 'crew'; JOB[id] = crewJobs[i]; });

    mem = { bomb: null, killedSince: [], lastKillers: [], collected: {}, done: {}, shields: {}, deaths: {}, silUsed: {}, watch: {}, traps: [], bounty: {} };
    const t = now();
    const secret = {};
    const taskN = Math.min(SET.tasks, MAP.stations.length);
    ids.forEach(id => {
      TASKS[id] = shuffle(MAP.stations.map(s => s.id)).slice(0, taskN);
      const def = roleDef(JOB[id]);
      const s = { role: TEAM[id], job: JOB[id], tasks: TASKS[id], partners: TEAM[id] === 'impostor' ? imps.filter(x => x !== id) : [] };
      if (def && def.type === 'active') {
        const wait = def.firstCooldown != null ? def.firstCooldown : def.cooldown;
        ABS[id] = { ready: t + wait * 1000, left: def.uses };
        s.ab = ABS[id];
      }
      if (TEAM[id] === 'impostor') { KCD[id] = t + 12000; s.kcd = KCD[id]; }
      if (JOB[id] === 'collector') s.goal = collectorGoal(n);
      if (def && def.bounty) {
        const cand = ids.filter(x => x !== id);
        mem.bounty[id] = cand[Math.floor(Math.random() * cand.length)];
        s.bounty = mem.bounty[id];
      }
      secret[id] = s;
    });
    Net.set(base + '/secret', secret);
    Net.set(base + '/engine', mem);
    const al = {};
    ids.forEach(id => { al[id] = true; });
    HS = {
      phase: 'playing',
      map: mapId,
      round: (HS.round || 0) + 1,
      startedAt: t,
      alive: al,
      taskTotal: crews.length * taskN,
      taskDone: 0,
      impCount: impN,
      neuCount: neuN,
      sabReady: t + 15000,
      buttonReady: t + 15000,
    };
    // 시작하자마자 방해 공작을 못 하게: 방해·문 잠그기 모두 쿨다운만큼 기다린 뒤 가능
    HS.sabReady = t + sabCooldownMs();
    HS.doorStart = t + sabCooldownMs();
    HS.sabNeed = Math.min(SAB_NEED_FAKE, taskN);
    mem.fake = {};
    save();
    changed();
    return null;
  }

  function toLobby() {
    HS = { phase: 'lobby', round: HS.round || 0 };
    mem = { bomb: null, killedSince: [], lastKillers: [], collected: {}, shields: {}, deaths: {}, silUsed: {}, watch: {}, traps: [], bounty: {} };
    Net.remove(base + '/secret');
    Net.remove(base + '/engine');
    save();
    changed();
  }

  function goneMidGame(id) {
    if (HS.phase === 'lobby' || HS.phase === 'ended' || !HS.alive || !HS.alive[id]) return;
    HS.alive[id] = false;
    if (mem.bomb && mem.bomb.holder === id) clearBomb();
    newBountyFor(id);
    if (!checkWin()) save();
  }
  function kick(id) {
    Net.remove(base + '/players/' + id);
    Net.remove(base + '/pos/' + id);
    goneMidGame(id);
    changed();
  }

  function setSettings(patch) {
    SET = Object.assign({}, SET, patch);
    Net.set(base + '/settings', SET);
  }

  const timer = setInterval(() => {
    const t = now();
    if (HS.phase === 'meeting' && HS.meeting && t >= HS.meeting.voteEnd) { endVoting(); changed(); }
    else if (HS.phase === 'ejecting' && HS.eject && t >= HS.eject.endsAt) { finishEject(); changed(); }
    else if (HS.phase === 'playing') {
      if (HS.sab && HS.sab.deadline && t >= HS.sab.deadline) { checkWin(); return; }
      // 폭탄 폭발: 그때 들고 있는 사람이 탈락, 범인은 폭탄광
      const b = mem.bomb;
      if (b && t >= b.at) {
        const holder = b.holder, owner = b.owner;
        clearBomb();
        if (isAlive(holder)) killPlayer(holder, owner, { bomb: true });
        changed();
      }
      tickEvent(t);
      tickTraps(t);
      if (HS.phase === 'playing' && HS.smoke && HS.smoke.until <= t) { HS.smoke = null; save(); }
      if (HS.invis) {
        let dirty = false;
        for (const id in HS.invis) if (HS.invis[id] <= t) { delete HS.invis[id]; dirty = true; }
        if (dirty) save();
      }
      // 끝난 변신 정리
      if (HS.disguise) {
        let dirty = false;
        for (const id in HS.disguise) if (HS.disguise[id].until <= t) { delete HS.disguise[id]; dirty = true; }
        if (dirty) save();
      }
    }
  }, 250);

  const beat = () => { if (alive) Net.set(base + '/beat', now()); };
  beat();
  const beatTimer = setInterval(beat, 2000);
  function destroy() {
    if (!alive) return;
    alive = false;
    clearInterval(timer);
    clearInterval(beatTimer);
    unsubs.forEach(f => f());
  }

  if (HS.phase === 'ejecting' && !HS.eject) finishEject();
  checkWin();

  return {
    start, toLobby, kick, setSettings, destroy,
    get state() { return HS; },
    get players() { return P; },
    get roles() { return TEAM; },
    get jobs() { return JOB; },
    get settings() { return SET; },
    get alive() { return alive; },
    isAlive,
  };
}
