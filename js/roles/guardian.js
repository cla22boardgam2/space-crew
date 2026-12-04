/* 크루원: 수호대원 — 1명에게 보호막. 다음 회의 전까지 한 번 공격을 막아 준다 */
registerRole({
  id: 'guardian', name: '수호대원', icon: '🛡', team: 'crew',
  desc: '가까운 친구 1명에게 보호막을 씌워요. 다음 회의 전까지 그 친구를 노린 공격(탈락시키기·체포·폭탄)을 한 번 막아 줘요. 나 자신에게는 쓸 수 없어요.',
  tip: '혼자 다니는 친구나 단서를 많이 아는 친구에게 보호막을 씌워 주세요.',
  target: 'player', cooldown: 30, firstCooldown: 15,
  btn: '🛡', label: '보호',
  use(api, me, a) {
    const t = a.target;
    if (t === me || !api.canReach(me, t, 2)) return false;
    api.mem.shields[t] = me;
    api.saveMem();
    api.note(me, '🛡 ' + api.name(t) + '님에게 보호막을 씌웠어요. (다음 회의 전까지)');
    return true;
  },
});
