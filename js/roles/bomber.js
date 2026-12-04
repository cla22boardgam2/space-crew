/* 배신자: 폭탄광
 * - 가까운 1명에게 폭탄을 붙인다. 20초 뒤 그때 폭탄을 들고 있는 사람이 탈락한다.
 * - 폭탄을 든 사람은 가까운 사람에게 넘길 수 있다(넘기기 쿨다운 3초, 폭탄광에게는 못 넘김).
 * - 회의가 시작되면 폭탄은 사라지고, 폭탄광의 쿨다운은 처음부터 다시 시작한다.
 * - 폭탄은 한 번에 하나만. 폭탄으로 탈락해도 시체가 남는다.
 * - 폭탄광은 일반 탈락시키기를 쓸 수 없고 폭탄으로만 탈락시킨다 (noKill).
 * 폭탄의 상태는 엔진(api.mem.bomb)에 있고, 넘기기·폭발은 engine.js 가 처리한다.
 */
const BOMB_SEC = 20;
const BOMB_PASS_SEC = 3;
registerRole({
  id: 'bomber', name: '폭탄광', icon: '💣', team: 'impostor', noKill: true,
  desc: '가까운 사람에게 20초짜리 폭탄을 붙여요. 폭탄은 사람들끼리 넘길 수 있고, 터질 때 들고 있는 사람이 탈락해요. 폭탄광은 폭탄으로만 탈락시킬 수 있어요!',
  tip: '폭탄을 붙인 뒤에는 멀리 떨어지세요. 친구들끼리 폭탄을 주고받으며 범인이 헷갈려요!',
  target: 'player', cooldown: 30, firstCooldown: 15,
  btn: '💣', label: '폭탄',
  use(api, me, a) {
    const t = a.target;
    if (api.mem.bomb) { api.note(me, '💣 폭탄은 한 번에 하나만 쓸 수 있어요.'); return false; }
    if (t === me || !api.canReach(me, t)) return false;
    const at = api.now() + BOMB_SEC * 1000;
    api.mem.bomb = { holder: t, owner: me, at, passReady: api.now() + BOMB_PASS_SEC * 1000 };
    api.secret(t, { bomb: { until: at, passReady: api.mem.bomb.passReady } });
    api.saveMem();
    return true;
  },
});
