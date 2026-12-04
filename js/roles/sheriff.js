/* 크루원: 보안요원
 * - 체포하면 상대는 무조건 탈락한다 (수호대원 보호막도 소용없음).
 * - 상대가 배신자나 해로운 중립이 아니었다면 보안요원도 함께 탈락한다.
 */
registerRole({
  id: 'sheriff', name: '보안요원', icon: '🔫', team: 'crew',
  desc: '가까이 있는 사람을 체포해서 무조건 탈락시켜요. 배신자를 잡으면 성공! 하지만 크루원이나 무해한 중립을 잡으면 나도 함께 탈락해요.',
  tip: '확실할 때만 체포하세요! 틀리면 나도 함께 탈락해요. 누군가 탈락시키는 장면을 직접 봤을 때가 기회예요.',
  target: 'player', cooldown: 25, firstCooldown: 15,
  btn: '🔫', label: '체포',
  use(api, me, a) {
    const t = a.target;
    if (!api.canReach(me, t)) return false;
    const def = roleDef(api.jobOf(t));
    const guilty = api.teamOf(t) === 'impostor' || (def && def.harmful);
    const who = api.teamOf(t) === 'impostor' ? '배신자' : api.teamOf(t) === 'neutral' ? '중립' : '크루원';
    api.kill(t, me, { force: true });
    if (guilty) {
      api.note(me, '🎯 체포 성공! ' + api.name(t) + '님은 ' + (api.teamOf(t) === 'impostor' ? '배신자' : '해로운 중립') + '였어요.');
    } else {
      api.note(me, '😢 ' + api.name(t) + '님은 ' + who + '이었어요. 보안요원도 함께 탈락했어요.');
      api.kill(me, null, { self: true });
    }
    return true;
  },
});
