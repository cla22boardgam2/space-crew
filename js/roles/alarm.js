/* 크루원: 경보병 — 내 근처(같은 층)에서 누군가 탈락하면 바로 알림 (패시브, engine.js 가 처리) */
const ALARM_RANGE = 650;
registerRole({
  id: 'alarm', name: '경보병', icon: '🚨', team: 'crew', type: 'passive',
  alarm: true,
  desc: '내 근처에서 누군가 탈락하면 어느 방 쪽인지 바로 알려 줘요. 누가 했는지는 몰라요! (저절로 발동)',
  tip: '알림이 오면 바로 그 방으로 가 보세요. 범인이 아직 근처에 있을지도 몰라요!',
});
