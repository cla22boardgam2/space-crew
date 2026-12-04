/* 크루원: 탐정 */
registerRole({
  id: 'detective', name: '탐정', icon: '🔍', team: 'crew',
  desc: '회의 중에 1명을 조사해서 "지난 회의 이후 누군가를 탈락시켰는지"만 알 수 있어요. 게임당 1번! 결과는 나에게만 보여요.',
  tip: '가장 수상한 친구를 조사하세요. 결과를 회의에서 바로 말할지, 숨겨 둘지도 작전이에요.',
  target: 'meeting', uses: 1,
  btn: '🔍', label: '조사',
  use(api, me, a) {
    const t = a.target;
    if (!api.isAlive(t) || t === me) return false;
    const did = api.mem.lastKillers.includes(t);
    api.note(me, '🔍 조사 결과: ' + api.name(t) + '님은 지난 회의 이후 ' + (did ? '누군가를 탈락시켰어요! 🚨' : '아무도 탈락시키지 않았어요.'));
    return true;
  },
});
