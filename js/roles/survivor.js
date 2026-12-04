/* 중립: 생존왕 — 게임이 끝날 때까지 살아 있으면 이긴 팀과 함께 승리 (패시브) */
registerRole({
  id: 'survivor', name: '생존왕', icon: '🦎', team: 'neutral', type: 'passive',
  coWin: true,
  desc: '어느 팀이 이기든, 게임이 끝날 때 살아 있기만 하면 나도 함께 승리해요! 배신자를 피해 끝까지 살아남으세요. (저절로 발동)',
  tip: '사람이 많은 곳에 붙어 다니면 안전해요. 끝까지 살아남으세요!',
});
