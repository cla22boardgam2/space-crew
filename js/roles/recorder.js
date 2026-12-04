/* 크루원: 기록관 — 회의가 열릴 때마다 지난 회의 이후 환풍구를 쓴 사람 수 (패시브, engine.js 가 처리) */
registerRole({
  id: 'recorder', name: '기록관', icon: '📓', team: 'crew', type: 'passive',
  ventLog: true,
  desc: '회의가 열릴 때마다, 지난 회의 이후 환풍구를 쓴 사람이 몇 명인지 알려 줘요. (기술자도 환풍구를 쓸 수 있으니 조심!) (저절로 발동)',
});
