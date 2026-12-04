/* 배신자: 연막탄병 — 지금 있는 방에 12초 동안 연막. 그 방 안의 크루원·중립은 앞이 거의 안 보임 */
const SMOKE_SEC = 12;
registerRole({
  id: 'smoker', name: '연막탄병', icon: '🌫', team: 'impostor',
  desc: '지금 있는 방에 연막탄을 터뜨려요. 12초 동안 그 방 안의 친구들은 앞이 거의 안 보여요. 배신자는 연막 속에서도 잘 보여요. (통로에서는 쓸 수 없어요)',
  tip: '연막 속에서는 크루원이 앞을 거의 못 봐요. 그때가 기회예요!',
  target: 'none', cooldown: 35, firstCooldown: 15,
  btn: '🌫', label: '연막',
  use(api, me) {
    const p = api.pos(me);
    const r = p && !p.v && roomAt(p.x, p.y);
    if (!r) { api.note(me, '🌫 방 안에서만 연막탄을 쓸 수 있어요.'); return false; }
    api.HS.smoke = { room: r.id, until: api.now() + SMOKE_SEC * 1000 };
    return true;
  },
});
