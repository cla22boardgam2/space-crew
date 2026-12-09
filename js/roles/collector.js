/* 중립: 수집가
 * 시체를 모아요. 전체 인원의 20%(소수점 올림, 최소 2개)만큼 모으면 혼자 승리. 모은 시체는 사라져서 신고할 수 없다.
 */
registerRole({
  id: 'collector', name: '수집가', icon: '🧺', team: 'neutral',
  desc: '탈락한 친구의 몸을 모아요. 전체 인원의 20%(소수점 올림, 최소 2개)만큼 모으면 혼자 승리! 모은 몸은 사라져서 아무도 신고할 수 없어요.',
  tip: '다른 친구가 신고하기 전에 빨리 모으세요. 모으는 장면을 들키면 의심받아요.',
  target: 'body', cooldown: 8, firstCooldown: 0,
  btn: '🧺', label: '수집',
  use(api, me, a) {
    const t = a.body;
    const body = api.HS.bodies && api.HS.bodies[t];
    const p = api.pos(me);
    if (!body || !p || dist(p, body) > GAME.REPORT_RANGE * 1.8) return false;
    delete api.HS.bodies[t];
    api.mem.collected[me] = (api.mem.collected[me] || 0) + 1;
    const n = api.mem.collected[me], goal = collectorGoal(api.totalPlayers());
    api.secret(me, { collected: n });
    api.saveMem();
    api.note(me, '🧺 ' + n + ' / ' + goal + '개 모았어요!');
    if (n >= goal) api.endGame('neutral', '🧺 수집가 ' + api.name(me) + '님이 ' + goal + '개를 모두 모아 혼자 승리했어요!', me);
    return true;
  },
});
