/* 중립: 현상금 사냥꾼 — 목표 1명을 회의에서 추방시키면 혼자 승리
 * 목표는 게임이 시작될 때 정해진다. 목표가 추방이 아닌 다른 이유로 탈락하거나 나가면 새 목표가 생긴다.
 * 목표 정하기·승리 판정은 engine.js 가 처리한다 (def.bounty).
 */
registerRole({
  id: 'bounty', name: '현상금 사냥꾼', icon: '🎯', team: 'neutral', type: 'passive',
  bounty: true, harmful: true,
  desc: '게임이 시작되면 목표 1명이 정해져요. 그 친구를 회의에서 추방시키면 혼자 승리! 목표가 다른 이유로 탈락하면 새 목표가 생겨요. (저절로 발동)',
});
