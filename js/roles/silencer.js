/* 배신자: 침묵술사 — 회의 중 1명을 골라 이번 회의에서 투표하지 못하게 함 (회의마다 1번) */
registerRole({
  id: 'silencer', name: '침묵술사', icon: '🤐', team: 'impostor',
  desc: '회의 중에 1명을 골라 이번 회의에서 투표하지 못하게 해요. 회의마다 1번! 그 친구 카드에 🤐 표시가 생겨요.',
  tip: '나를 의심하는 친구를 침묵시키면 표를 줄일 수 있어요. 너무 티 나면 들켜요!',
  target: 'meeting',
  btn: '🤐', label: '침묵',
  use(api, me, a) {
    const t = a.target, m = api.HS.meeting;
    if (!m || !api.isAlive(t) || t === me) return false;
    if (api.mem.silUsed[me] === m.id) { api.note(me, '🤐 이번 회의에서는 이미 썼어요.'); return false; }
    if (api.HS.votes && api.HS.votes[t]) { api.note(me, '🤐 ' + api.name(t) + '님은 이미 투표했어요.'); return false; }
    api.mem.silUsed[me] = m.id;
    api.saveMem();
    api.HS.silenced = api.HS.silenced || {};
    api.HS.silenced[t] = true;
    return true;
  },
});
