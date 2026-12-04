/* 크루원: 의무관 — 어디서나 생체 신호 보기 (화면에서만 처리) */
registerRole({
  id: 'medic', name: '의무관', icon: '🩺', team: 'crew',
  desc: '어디에 있든 [생체 신호] 버튼으로 누가 탈락했는지 바로 볼 수 있어요.',
  tip: '생체 신호를 자주 확인해서 누가 언제 탈락했는지 회의 때 알려 주세요.',
  target: 'none', client: 'vitals',
  btn: '💓', label: '생체 신호',
});
