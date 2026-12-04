/* 크루원: 통신병 — 회의 중 무작위 1명의 진영 힌트 (게임당 2번) */
registerRole({
  id: 'signaler', name: '통신병', icon: '📡', team: 'crew',
  desc: '회의 중에 버튼을 누르면 무작위로 고른 1명이 "믿을 만한지(크루원)" 또는 "수상한지(배신자 또는 중립)" 알려 줘요. 게임당 2번! 결과는 나에게만 보여요.',
  tip: '"수상해요"가 나와도 중립일 수 있어요. 다른 단서와 함께 생각하세요.',
  target: 'meeting', pick: false, uses: 2,
  btn: '📡', label: '도청',
  use(api, me) {
    const cand = Object.keys(api.HS.alive).filter(id => api.isAlive(id) && id !== me);
    if (!cand.length) return false;
    const t = cand[Math.floor(Math.random() * cand.length)];
    const ok = api.teamOf(t) === 'crew';
    api.note(me, '📡 도청 결과: ' + api.name(t) + '님은 ' + (ok ? '믿을 만해요 (크루원) ✅' : '수상해요 (배신자 또는 중립) ⚠️'));
    return true;
  },
});
