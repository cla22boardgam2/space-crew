/* 크루원: 신문고 (패시브) */
registerRole({
  id: 'bell', name: '신문고', icon: '🥁', team: 'crew', type: 'passive',
  desc: '내가 탈락하면, 나를 탈락시킨 사람이 자동으로 신고한 것처럼 바로 회의가 열려요. 범인이 회의를 연 사람으로 표시돼요! (저절로 발동, 폭탄으로 탈락하면 발동하지 않아요)',
  tip: '혼자 다녀도 괜찮아요. 내가 탈락하면 범인이 바로 드러나니까 배신자가 나를 함부로 건드리지 못해요.',
  onDeath(api, me, killer, opts) {
    if (opts && opts.bomb) return;   // 폭탄에 터지면 신고되지 않는다
    if (killer && killer !== me) api.autoReport(killer, me);
  },
});
