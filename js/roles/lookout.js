/* 크루원: 관측병 — 더 멀리 보고, 정전에도 덜 어두움 (패시브, 화면에서만 처리) */
registerRole({
  id: 'lookout', name: '관측병', icon: '🔭', team: 'crew', type: 'passive',
  vision: 1.35, lightsVision: 0.5,
  desc: '다른 크루원보다 더 멀리 볼 수 있고, 정전이 되어도 덜 어두워요. (저절로 발동)',
  tip: '멀리 보이니까 넓은 방 가운데에 서서 누가 어디로 가는지 지켜보세요.',
});
