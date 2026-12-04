/* 크루원: 레이더병 — 내 주변 넓은 원 안에 배신자가 몇 명 있는지 */
const RADAR_RANGE = 520;
registerRole({
  id: 'radar', name: '레이더병', icon: '🛰', team: 'crew',
  desc: '버튼을 누르면 내 주변(넓은 원 안, 같은 층)에 배신자가 몇 명 있는지 알려 줘요. 누구인지는 몰라요! 결과는 나에게만 보여요.',
  tip: '사람이 많은 곳보다 2~3명만 있는 곳에서 쓰면 범인을 좁히기 쉬워요.',
  target: 'none', cooldown: 35, firstCooldown: 20,
  btn: '🛰', label: '탐지',
  use(api, me) {
    const p = api.pos(me);
    if (!p || p.v) return false;
    const n = Object.keys(api.HS.alive).filter(id => {
      const q = api.pos(id);
      return id !== me && api.isAlive(id) && api.teamOf(id) === 'impostor' && q && floorAt(q.y) === floorAt(p.y) && dist(p, q) <= RADAR_RANGE;
    }).length;
    api.note(me, '🛰 내 주변에 배신자가 ' + (n ? n + '명 있어요! ⚠️' : '없어요.'));
    return true;
  },
});
