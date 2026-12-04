/* 배신자: 해커 — 어디서나 보안 카메라 보기 + 살아 있는 동안 방해 공작 대기시간 절반 */
registerRole({
  id: 'hacker', name: '해커', icon: '💻', team: 'impostor',
  sabHalf: true,
  desc: '어디서나 [카메라] 버튼으로 보안 카메라를 볼 수 있어요. 내가 살아 있는 동안 배신자 팀의 방해 공작 대기시간이 절반으로 줄어요.',
  tip: '카메라로 혼자 있는 친구를 찾아내세요. 방해 공작도 더 자주 쓸 수 있어요.',
  target: 'none', client: 'cams',
  btn: '📹', label: '카메라',
});
