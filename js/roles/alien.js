/* 중립: 관종 외계인 (패시브) */
registerRole({
  id: 'alien', name: '관종 외계인', icon: '👽', team: 'neutral', type: 'passive',
  desc: '회의에서 투표로 우주에 추방되면 나 혼자 승리해요! 적당히 수상하게 행동해서 표를 모아 보세요. (저절로 발동)',
  tip: '너무 티 나면 아무도 안 믿어 줘요. 적당히 수상하게!',
  onEject(api, me) {
    api.endGame('neutral', '👽 관종 외계인 ' + api.name(me) + '님이 추방되어 혼자 승리했어요!', me);
    return true;
  },
});
