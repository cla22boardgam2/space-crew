/* 배신자: 선동가 — 회의에서 투표가 2표 (패시브) */
registerRole({
  id: 'agitator', name: '선동가', icon: '🗣', team: 'impostor', type: 'passive',
  voteWeight: 2,
  desc: '회의에서 내 투표가 2표로 계산돼요. 말솜씨로 친구들을 설득해서 크루원을 추방시켜 보세요! (저절로 발동)',
  tip: '회의에서 자신 있게 말하세요. 함장인 척하는 것도 작전이에요.',
});
