/* 크루원: 소방대원 — 위급한 고장(산소·엔진)의 남은 시간을 15초 늘림. 고장 한 번에 1번, 게임당 2번 */
const FIRE_EXTRA_SEC = 15;
registerRole({
  id: 'firefighter', name: '소방대원', icon: '🧯', team: 'crew',
  desc: '산소 고장이나 엔진 과열이 났을 때 버튼을 누르면 남은 시간이 15초 늘어나요. 친구들이 고칠 시간을 벌어 주세요! 게임당 2번.',
  tip: '산소·엔진 경보가 울리면 바로 누르세요. 친구들이 고칠 시간이 늘어나요.',
  target: 'none', uses: 2, cooldown: 5, firstCooldown: 0,
  btn: '🧯', label: '시간 벌기',
  use(api, me) {
    const s = api.HS.sab;
    if (!s || !s.deadline) { api.note(me, '🧯 산소 고장이나 엔진 과열이 났을 때만 쓸 수 있어요.'); return false; }
    if (s.ext) { api.note(me, '🧯 이번 고장에는 이미 시간을 늘렸어요.'); return false; }
    s.deadline += FIRE_EXTRA_SEC * 1000;
    s.ext = true;
    api.note(me, '🧯 남은 시간을 ' + FIRE_EXTRA_SEC + '초 늘렸어요! 빨리 고쳐 주세요!');
    return true;
  },
});
