/* 크루원: 검시관 — 시체를 조사해 단서 얻기 */
// 범인 색깔 계열 힌트에 쓰는 묶음
const COLOR_GROUPS = {
  warm: { name: '따뜻한 색(빨강·주황·노랑·분홍·갈색·살구·자주·금색·자홍·고동·연분홍·연노랑·진빨강·베이지)', ids: ['red', 'orange', 'yellow', 'pink', 'brown', 'peach', 'wine', 'gold', 'magenta', 'choco', 'rose', 'lemon', 'crimson', 'beige'] },
  cool: { name: '차가운 색(파랑·초록·하늘·보라·남색·청록·연두·민트·라벤더·카키·연파랑·진초록·남보라)', ids: ['blue', 'green', 'cyan', 'purple', 'navy', 'teal', 'lime', 'mint', 'lavender', 'khaki', 'sky', 'forest', 'violet'] },
  plain: { name: '무채색(흰색·회색·검정)', ids: ['white', 'gray', 'black'] },
};
registerRole({
  id: 'coroner', name: '검시관', icon: '🩻', team: 'crew',
  desc: '탈락한 친구의 몸을 조사하면 "탈락한 지 몇 초 됐는지"와 "범인 옷 색깔이 어떤 계열인지" 단서를 알려 줘요. 결과는 나에게만 보여요.',
  tip: '몸을 발견하면 신고하기 전에 먼저 검시하세요! 범인 옷 색 계열로 용의자를 줄일 수 있어요.',
  target: 'body', cooldown: 15, firstCooldown: 0,
  btn: '🩻', label: '검시',
  use(api, me, a) {
    const t = a.body;
    const body = api.HS.bodies && api.HS.bodies[t];
    const p = api.pos(me);
    if (!body || !p || dist(p, body) > GAME.REPORT_RANGE * 1.8) return false;
    const d = api.mem.deaths[t];
    if (!d || !d.killer) { api.note(me, '🩻 ' + api.name(t) + '님: 범인의 흔적이 없어요. (스스로 탈락)'); return true; }
    const sec = Math.round((api.now() - d.t) / 1000);
    const color = api.colorOf(d.killer);
    const g = Object.values(COLOR_GROUPS).find(g => g.ids.includes(color));
    api.note(me, '🩻 ' + api.name(t) + '님: 탈락한 지 ' + sec + '초 · 범인 옷은 ' + (g ? g.name : '알 수 없는 색') + ' 계열이에요.');
    return true;
  },
});
