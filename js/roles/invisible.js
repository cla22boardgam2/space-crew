/* 배신자: 투명 요원 — 10초 동안 아무에게도(카메라에도) 보이지 않음 */
const INVIS_SEC = 10;
registerRole({
  id: 'invisible', name: '투명 요원', icon: '👻', team: 'impostor',
  desc: '10초 동안 투명해져서 아무에게도 보이지 않아요. 보안 카메라에도 안 찍혀요! 회의가 열리면 풀려요.',
  tip: '투명해진 동안 다가가서 탈락시키고, 바로 멀어지세요.',
  target: 'none', cooldown: 35, firstCooldown: 15,
  btn: '🫥', label: '투명',
  use(api, me) {
    api.HS.invis = api.HS.invis || {};
    api.HS.invis[me] = api.now() + INVIS_SEC * 1000;
    return true;
  },
});
