/* 배신자: 덫사냥꾼 — 지금 선 자리에 보이지 않는 덫. 밟은 사람은 5초 동안 못 움직임
 * 덫은 한 사람당 2개까지(3번째를 놓으면 가장 오래된 덫이 사라짐), 회의가 열리면 모두 사라진다.
 * 밟았는지는 엔진(engine.js)이 0.25초마다 확인한다. 배신자는 걸리지 않는다.
 */
const TRAP_STUN_SEC = 5;
const TRAP_MAX = 2;
const TRAP_RANGE = 45;
registerRole({
  id: 'trapper', name: '덫사냥꾼', icon: '🪤', team: 'impostor',
  desc: '지금 서 있는 자리에 보이지 않는 덫을 놓아요(2개까지). 덫을 밟은 친구는 5초 동안 움직일 수 없어요. 배신자는 걸리지 않고, 회의가 열리면 덫이 모두 사라져요.',
  tip: '친구들이 자주 지나가는 통로나 문 앞에 덫을 놓으세요.',
  target: 'none', cooldown: 20, firstCooldown: 10,
  btn: '🪤', label: '덫',
  use(api, me) {
    const p = api.pos(me);
    if (!p || p.v) return false;
    const mine = api.mem.traps.filter(t => t.by === me);
    if (mine.length >= TRAP_MAX) api.mem.traps.splice(api.mem.traps.indexOf(mine[0]), 1);
    api.mem.traps.push({ by: me, x: Math.round(p.x), y: Math.round(p.y) });
    api.saveMem();
    api.secret(me, { traps: api.mem.traps.filter(t => t.by === me).map(t => ({ x: t.x, y: t.y })) });
    api.note(me, '🪤 덫을 놓았어요. 다른 친구가 밟으면 알려 줄게요.');
    return true;
  },
});
