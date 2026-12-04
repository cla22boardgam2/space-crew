/* 배신자: 청소부 — 탈락한 몸을 치워서 신고하지 못하게 함 */
registerRole({
  id: 'cleaner', name: '청소부', icon: '🧹', team: 'impostor',
  desc: '탈락한 친구의 몸을 깨끗이 치워서 아무도 신고하지 못하게 해요.',
  tip: '몸을 치우면 아무도 신고하지 못해요. 치우는 장면만 들키지 마세요.',
  target: 'body', cooldown: 25, firstCooldown: 10,
  btn: '🧹', label: '청소',
  use(api, me, a) {
    const t = a.body;
    const body = api.HS.bodies && api.HS.bodies[t];
    const p = api.pos(me);
    if (!body || !p || dist(p, body) > GAME.REPORT_RANGE * 1.8) return false;
    delete api.HS.bodies[t];
    return true;
  },
});
