/* 크루원: 감시자 — 1명에게 감시 표식. 25초 안에 그 사람이 탈락시키기·직업 능력·방해 공작을 쓰면 나에게 알림 */
const WATCH_SEC = 25;
registerRole({
  id: 'watcher', name: '감시자', icon: '👁', team: 'crew',
  desc: '가까운 사람 1명을 25초 동안 몰래 감시해요. 그동안 그 사람이 누군가를 탈락시키거나, 직업 능력이나 방해 공작을 쓰면 나에게 바로 알려 줘요. 결과는 나에게만 보여요.',
  tip: '가장 의심되는 친구를 감시하고, 조금 떨어져서 지켜보세요.',
  target: 'player', cooldown: 35, firstCooldown: 15,
  btn: '👁', label: '감시',
  use(api, me, a) {
    const t = a.target;
    if (t === me || !api.canReach(me, t, 2)) return false;
    api.mem.watch[t] = { by: me, until: api.now() + WATCH_SEC * 1000 };
    api.saveMem();
    api.note(me, '👁 ' + api.name(t) + '님을 ' + WATCH_SEC + '초 동안 감시해요.');
    return true;
  },
});
