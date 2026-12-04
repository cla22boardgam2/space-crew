/* 크루원: 방송부원 — 어디서나 방송으로 긴급 회의 열기 (게임당 1번) */
registerRole({
  id: 'broadcaster', name: '방송부원', icon: '📢', team: 'crew',
  desc: '어디에 있든 [방송] 버튼으로 긴급 회의를 열 수 있어요. 게임당 1번! (위급한 고장 중이거나 긴급 버튼을 쓸 수 없을 때는 안 돼요)',
  tip: '수상한 장면을 봤는데 긴급 버튼이 멀리 있을 때 쓰세요. 딱 한 번뿐이에요!',
  target: 'none', uses: 1, cooldown: 0, firstCooldown: 15,
  btn: '📢', label: '방송',
  use(api, me) { return api.emergency(me); },
});
