/* 크루원: 분석가 — 지금 살아 있는 배신자 수 (게임당 2번) */
registerRole({
  id: 'analyst', name: '분석가', icon: '🧮', team: 'crew',
  desc: '버튼을 누르면 지금 살아 있는 배신자가 몇 명인지 알려 줘요. 게임당 2번! 결과는 나에게만 보여요.',
  tip: '누군가 추방된 뒤에 써 보면, 그 친구가 배신자였는지 알 수 있어요.',
  target: 'none', uses: 2, cooldown: 20, firstCooldown: 30,
  btn: '🧮', label: '분석',
  use(api, me) {
    const n = Object.keys(api.HS.alive).filter(id => api.isAlive(id) && api.teamOf(id) === 'impostor').length;
    api.note(me, '🧮 지금 살아 있는 배신자는 ' + n + '명이에요.');
    return true;
  },
});
