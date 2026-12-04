/* 크루원: 추적자 — 1명을 20초 동안 추적 (화면에 방향 화살표) */
const TRACK_SEC = 20;
registerRole({
  id: 'tracker', name: '추적자', icon: '📍', team: 'crew',
  desc: '가까운 사람 1명에게 추적기를 붙여요. 20초 동안 그 사람이 어디 있는지 화면 가장자리 화살표와 지도로 볼 수 있어요.',
  tip: '수상한 친구에게 추적기를 붙이고, 그 친구가 어디로 가는지 지켜보세요.',
  target: 'player', cooldown: 40, firstCooldown: 15,
  btn: '📍', label: '추적',
  use(api, me, a) {
    const t = a.target;
    if (!api.canReach(me, t, 2)) return false;
    api.secret(me, { track: { id: t, until: api.now() + TRACK_SEC * 1000 } });
    return true;
  },
});
