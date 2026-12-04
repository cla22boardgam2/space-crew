/* 크루원: 열쇠공 — 배신자가 잠근 문을 모두 바로 연다 (운석으로 잠긴 방은 제외) */
registerRole({
  id: 'locksmith', name: '열쇠공', icon: '🔑', team: 'crew',
  desc: '배신자가 잠근 문을 버튼 한 번으로 모두 열어요. 갇힌 친구를 구해 주세요! (운석·용암으로 잠긴 방은 열 수 없어요)',
  tip: '문이 잠기면 그 안의 친구가 위험할 수 있어요. 빨리 열어 주세요.',
  target: 'none', cooldown: 30, firstCooldown: 10,
  btn: '🔑', label: '문 열기',
  use(api, me) {
    const doors = api.HS.doors || {}, t = api.now();
    const ev = api.HS.event;
    const keep = ev && ev.kind === 'meteor' && ev.hit ? ev.room : null;
    const shut = Object.keys(doors).filter(r => doors[r] > t && r !== keep);
    if (!shut.length) { api.note(me, '🔑 지금 잠긴 문이 없어요.'); return false; }
    shut.forEach(r => { delete doors[r]; });
    api.note(me, '🔑 잠긴 문 ' + shut.length + '곳을 열었어요!');
    return true;
  },
});
