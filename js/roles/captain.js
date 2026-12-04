/* 크루원: 함장 — 투표가 2표로 계산 (패시브) */
registerRole({
  id: 'captain', name: '함장', icon: '🎖', team: 'crew', type: 'passive',
  voteWeight: 2,
  desc: '회의에서 내 투표가 2표로 계산돼요. 신중하게 투표하세요! (저절로 발동)',
  tip: '내 표가 2표라서 회의 결과를 바꿀 수 있어요. 확실하지 않으면 건너뛰기도 좋은 선택이에요.',
});
