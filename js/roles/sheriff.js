/* 크루원: 보안요원 */
registerRole({
  id: 'sheriff', name: '보안요원', icon: '🔫', team: 'crew',
  desc: '가까이 있는 사람을 체포해서 내보낼 수 있어요. 배신자를 잡으면 성공! 하지만 크루원이나 무해한 중립을 잡으면 내가 대신 탈락해요.',
  target: 'player', cooldown: 25, firstCooldown: 15,
  btn: '🔫', label: '체포',
  use(api, me, a) {
    const t = a.target;
    if (!api.canReach(me, t)) return false;
    const def = roleDef(api.jobOf(t));
    if (api.teamOf(t) === 'impostor' || (def && def.harmful)) {
      if (api.kill(t, me)) api.note(me, '🎯 체포 성공! ' + api.name(t) + '님은 ' + (api.teamOf(t) === 'impostor' ? '배신자' : '해로운 중립') + '였어요.');
      else api.note(me, '🛡 무언가가 체포를 막았어요!');
    } else {
      api.note(me, '😢 ' + api.name(t) + '님은 배신자가 아니었어요. 보안요원이 탈락했어요.');
      api.kill(me, null, { self: true });
    }
    return true;
  },
});
