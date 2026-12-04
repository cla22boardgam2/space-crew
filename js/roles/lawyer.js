/* 크루원: 변호사 — 회의 중 1명을 변호. 이번 회의에서 그 사람이 가장 많은 표를 받아도 추방되지 않음 (게임당 1번) */
registerRole({
  id: 'lawyer', name: '변호사', icon: '🧑‍⚖️', team: 'crew',
  desc: '회의 중에 1명을 골라 변호해요. 이번 회의에서 그 친구가 표를 가장 많이 받아도 추방되지 않아요. 억울한 친구를 지켜 주세요! 게임당 1번, 나 자신은 안 돼요.',
  tip: '억울하게 몰리는 친구를 지켜 주세요. 하지만 배신자를 변호하면 큰일이에요!',
  target: 'meeting', uses: 1,
  btn: '🧑‍⚖️', label: '변호',
  use(api, me, a) {
    const t = a.target;
    if (!api.isAlive(t) || t === me) return false;
    api.mem.defended = t;
    api.saveMem();
    api.note(me, '🧑‍⚖️ ' + api.name(t) + '님을 변호했어요. 이번 회의에서는 추방되지 않아요.');
    return true;
  },
});
