/* 크루원: 사진기자 — 탈락한 몸을 찍으면, 탈락한 순간 그 근처에 있던 사람들 (범인이 섞여 있음) */
registerRole({
  id: 'photographer', name: '사진기자', icon: '📸', team: 'crew',
  desc: '탈락한 친구의 몸을 사진으로 찍으면, 그 친구가 탈락한 순간 근처에 있던 사람들의 이름을 알려 줘요. 그중에 범인이 섞여 있을지도! 결과는 나에게만 보여요.',
  tip: '여러 사진에 자꾸 나오는 친구가 수상해요.',
  target: 'body', cooldown: 20, firstCooldown: 0,
  btn: '📸', label: '촬영',
  use(api, me, a) {
    const t = a.body;
    const body = api.HS.bodies && api.HS.bodies[t];
    const p = api.pos(me);
    if (!body || !p || dist(p, body) > GAME.REPORT_RANGE * 1.8) return false;
    const d = api.mem.deaths[t];
    const near = (d && d.near) || [];
    api.note(me, '📸 ' + api.name(t) + '님이 탈락할 때 근처에 있던 사람: ' + (near.length ? shuffle(near).map(api.name).join(', ') : '아무도 없었어요'));
    return true;
  },
});
