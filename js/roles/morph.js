/* 배신자: 변신술사 */
const MORPH_SEC = 20;
registerRole({
  id: 'morph', name: '변신술사', icon: '🎭', team: 'impostor',
  desc: '가까이 있는 친구의 모습(색깔·이름·모자)으로 20초 동안 변신해요. 보안 카메라도 속일 수 있지만 회의 화면에서는 진짜 모습이 보여요.',
  tip: '변신한 모습으로 탈락시키면 엉뚱한 친구가 의심받아요.',
  target: 'player', cooldown: 30, firstCooldown: 10,
  btn: '🎭', label: '변신',
  use(api, me, a) {
    const t = a.target;
    if (t === me || !api.canReach(me, t, 2.5)) return false;
    api.HS.disguise = api.HS.disguise || {};
    api.HS.disguise[me] = { as: t, until: api.now() + MORPH_SEC * 1000 };
    return true;
  },
});
