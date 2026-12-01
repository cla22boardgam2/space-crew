/* 공통: 게임 상수, 맵, 캐릭터 그리기, 도우미 함수 */
'use strict';

const GAME = {
  SPEED: 290,          // 이동 속도 (px/초)
  RADIUS: 22,          // 캐릭터 충돌 반경
  KILL_RANGE: 110,
  REPORT_RANGE: 140,
  USE_RANGE: 95,
  BUTTON_RANGE: 120,
  VISION_CREW: 330,
  VISION_IMP: 460,
  MAX_PLAYERS: 14,
  MIN_PLAYERS: 3,
};

const DEFAULT_SETTINGS = {
  impostors: 1,
  killCooldown: 25,
  tasks: 4,
  discuss: 60,
  vote: 30,
  confirmEject: true,
  anonymousVotes: false,
  maxPlayers: 14,
  map: 'ship',
};

const COLORS = [
  { id: 'red', name: '빨강', hex: '#e53935' },
  { id: 'blue', name: '파랑', hex: '#1e88e5' },
  { id: 'green', name: '초록', hex: '#43a047' },
  { id: 'yellow', name: '노랑', hex: '#fdd835' },
  { id: 'orange', name: '주황', hex: '#fb8c00' },
  { id: 'purple', name: '보라', hex: '#8e24aa' },
  { id: 'pink', name: '분홍', hex: '#ec407a' },
  { id: 'cyan', name: '하늘', hex: '#4dd0e1' },
  { id: 'brown', name: '갈색', hex: '#8d6e63' },
  { id: 'white', name: '흰색', hex: '#eceff1' },
  { id: 'lime', name: '연두', hex: '#c0ca33' },
  { id: 'navy', name: '남색', hex: '#3949ab' },
  { id: 'gray', name: '회색', hex: '#90a4ae' },
  { id: 'teal', name: '청록', hex: '#00897b' },
];
function colorHex(id) { const c = COLORS.find(c => c.id === id); return c ? c.hex : '#9e9e9e'; }
function colorName(id) { const c = COLORS.find(c => c.id === id); return c ? c.name : ''; }

/* ---------- 맵 ----------
 * 모든 맵은 같은 구조를 가진다:
 * rooms/corridors(걸을 수 있는 사각형), stations(미션), button(긴급 버튼),
 * vents(환풍구, links 로 연결), fixes(방해 공작 수리 장치: lights a / comms a / oxygen a,b / reactor a,b),
 * consoles(cams, admin, vitals), cameras(4대)
 */
const MAPS = {};

/* 1. 우주탐사선 */
MAPS.ship = {
  id: 'ship', name: '우주탐사선', icon: '🚀', bg: '#04060d', dots: '255,255,255',
  wall: '#6b7a99', wallIn: '#39445e', floor: '#20283a',
  w: 2400, h: 1600,
  rooms: [
    { id: 'engine', name: '엔진실', x: 100, y: 550, w: 380, h: 400, tint: '#3b302b' },
    { id: 'med', name: '의무실', x: 520, y: 100, w: 360, h: 300, tint: '#25393c' },
    { id: 'lab', name: '연구실', x: 1000, y: 80, w: 400, h: 300, tint: '#2e2c42' },
    { id: 'comms', name: '통신실', x: 1520, y: 100, w: 360, h: 300, tint: '#273244' },
    { id: 'bridge', name: '조종실', x: 1920, y: 550, w: 380, h: 400, tint: '#22344e' },
    { id: 'hall', name: '중앙 홀', x: 950, y: 520, w: 500, h: 460, tint: '#2d3542' },
    { id: 'oxy', name: '산소실', x: 520, y: 1200, w: 360, h: 300, tint: '#243c30' },
    { id: 'storage', name: '창고', x: 1000, y: 1220, w: 400, h: 300, tint: '#3c3728' },
    { id: 'power', name: '전력실', x: 1520, y: 1200, w: 360, h: 300, tint: '#3d3223' },
  ],
  corridors: [
    { x: 880, y: 200, w: 120, h: 90 },
    { x: 1400, y: 200, w: 120, h: 90 },
    { x: 880, y: 1320, w: 120, h: 90 },
    { x: 1400, y: 1320, w: 120, h: 90 },
    { x: 1155, y: 380, w: 90, h: 140 },
    { x: 1155, y: 980, w: 90, h: 240 },
    { x: 480, y: 705, w: 470, h: 90 },
    { x: 1450, y: 705, w: 470, h: 90 },
    { x: 655, y: 400, w: 90, h: 800 },
    { x: 1655, y: 400, w: 90, h: 800 },
  ],
  stations: [
    { id: 'e1', room: 'engine', name: '엔진 연료 넣기', type: 'hold', x: 200, y: 640 },
    { id: 'e2', room: 'engine', name: '엔진 전선 연결', type: 'wires', x: 400, y: 880 },
    { id: 'm1', room: 'med', name: '약품 순서 정리', type: 'sequence', x: 600, y: 180 },
    { id: 'm2', room: 'med', name: '체온 조절', type: 'slider', x: 820, y: 330 },
    { id: 'l1', room: 'lab', name: '샘플 패턴 기억', type: 'simon', x: 1090, y: 150 },
    { id: 'l2', room: 'lab', name: '현미경 초점 맞추기', type: 'slider', x: 1330, y: 320 },
    { id: 'c1', room: 'comms', name: '통신선 연결', type: 'wires', x: 1600, y: 170 },
    { id: 'c2', room: 'comms', name: '통신 암호 입력', type: 'code', x: 1820, y: 330 },
    { id: 'b1', room: 'bridge', name: '항로 좌표 입력', type: 'code', x: 2200, y: 640 },
    { id: 'b2', room: 'bridge', name: '점화 순서 누르기', type: 'sequence', x: 2220, y: 880 },
    { id: 'o1', room: 'oxy', name: '산소 필터 청소', type: 'hold', x: 600, y: 1280 },
    { id: 's1', room: 'storage', name: '화물 번호 정리', type: 'sequence', x: 1320, y: 1460 },
    { id: 'p1', room: 'power', name: '전력 분배', type: 'slider', x: 1600, y: 1440 },
    { id: 'p2', room: 'power', name: '배터리 패턴', type: 'simon', x: 1820, y: 1270 },
    { id: 'f1', room: 'hall', name: '쓰레기 비우기', type: 'hold', x: 1010, y: 930 },
    { id: 'c3', room: 'comms', name: '데이터 내려받기', type: 'download', x: 1700, y: 320 },
    { id: 'l3', room: 'lab', name: '연구 자료 올리기', type: 'download', x: 1200, y: 290 },
    { id: 'b3', room: 'bridge', name: '운석 부수기', type: 'meteor', x: 2150, y: 770 },
  ],
  button: { x: 1200, y: 750 },
  // 배신자만 쓰는 환풍구. 같은 그룹끼리 이동할 수 있다
  vents: [
    { id: 'v1', room: 'engine', x: 160, y: 760, links: ['v2', 'v3'] },
    { id: 'v2', room: 'med', x: 850, y: 140, links: ['v1', 'v3'] },
    { id: 'v3', room: 'oxy', x: 560, y: 1460, links: ['v1', 'v2'] },
    { id: 'v4', room: 'lab', x: 1370, y: 110, links: ['v5', 'v6'] },
    { id: 'v5', room: 'hall', x: 1420, y: 955, links: ['v4', 'v6'] },
    { id: 'v6', room: 'storage', x: 1040, y: 1490, links: ['v4', 'v5'] },
    { id: 'v7', room: 'comms', x: 1560, y: 370, links: ['v8', 'v9'] },
    { id: 'v8', room: 'bridge', x: 2270, y: 580, links: ['v7', 'v9'] },
    { id: 'v9', room: 'power', x: 1850, y: 1470, links: ['v7', 'v8'] },
  ],
  // 방해 공작을 고치는 장치
  fixes: [
    { id: 'lights', part: 'a', room: 'power', x: 1560, y: 1250, name: '전기 스위치' },
    { id: 'comms', part: 'a', room: 'comms', x: 1760, y: 140, name: '통신 안테나' },
    { id: 'oxygen', part: 'a', room: 'oxy', x: 820, y: 1450, name: '산소 키패드' },
    { id: 'oxygen', part: 'b', room: 'bridge', x: 1990, y: 900, name: '산소 키패드' },
    { id: 'reactor', part: 'a', room: 'engine', x: 150, y: 880, name: '엔진 손 스캐너' },
    { id: 'reactor', part: 'b', room: 'engine', x: 420, y: 600, name: '엔진 손 스캐너' },
  ],
  // 정보 장치
  consoles: [
    { id: 'cams', room: 'bridge', x: 1990, y: 610, name: '보안 카메라' },
    { id: 'admin', room: 'storage', x: 1060, y: 1290, name: '승무원 위치판' },
    { id: 'vitals', room: 'med', x: 560, y: 340, name: '생체 신호' },
  ],
  cameras: [
    { name: '왼쪽 복도', x: 700, y: 750 },
    { name: '오른쪽 복도', x: 1700, y: 750 },
    { name: '연구실 입구', x: 1200, y: 430 },
    { name: '창고 입구', x: 1200, y: 1100 },
  ],
};

/* 2. 해저 연구기지: 가운데 긴 복도를 따라 방이 위아래로 늘어선 바닷속 기지 */
MAPS.sea = {
  id: 'sea', name: '해저 연구기지', icon: '🐠', bg: '#021019', dots: '120,200,255',
  wall: '#4f8fa8', wallIn: '#1f4a5c', floor: '#163240',
  w: 2600, h: 1500,
  rooms: [
    { id: 'dock', name: '잠수정 도크', x: 100, y: 550, w: 400, h: 400, tint: '#1d3a4a' },
    { id: 'lab', name: '해양 연구실', x: 350, y: 80, w: 380, h: 300, tint: '#21364f' },
    { id: 'mess', name: '식당', x: 1110, y: 80, w: 380, h: 300, tint: '#3a3426' },
    { id: 'comms', name: '통신탑', x: 1870, y: 80, w: 380, h: 300, tint: '#24304a' },
    { id: 'hall', name: '중앙 광장', x: 1100, y: 550, w: 400, h: 400, tint: '#1f3c46' },
    { id: 'tank', name: '대형 수족관', x: 2100, y: 550, w: 400, h: 400, tint: '#123f52' },
    { id: 'med', name: '의무실', x: 350, y: 1120, w: 380, h: 300, tint: '#23403e' },
    { id: 'power', name: '발전실', x: 1110, y: 1120, w: 380, h: 300, tint: '#3d3324' },
    { id: 'oxy', name: '산소 공급실', x: 1870, y: 1120, w: 380, h: 300, tint: '#1f4234' },
  ],
  corridors: [
    { x: 500, y: 705, w: 600, h: 90 },
    { x: 1500, y: 705, w: 600, h: 90 },
    { x: 540, y: 380, w: 90, h: 325 },
    { x: 540, y: 795, w: 90, h: 325 },
    { x: 1255, y: 380, w: 90, h: 170 },
    { x: 1255, y: 950, w: 90, h: 170 },
    { x: 1970, y: 380, w: 90, h: 325 },
    { x: 1970, y: 795, w: 90, h: 325 },
    { x: 730, y: 185, w: 380, h: 90 },
    { x: 1490, y: 185, w: 380, h: 90 },
    { x: 730, y: 1225, w: 380, h: 90 },
    { x: 1490, y: 1225, w: 380, h: 90 },
  ],
  stations: [
    { id: 'd1', room: 'dock', name: '잠수정 연료 넣기', type: 'hold', x: 200, y: 620 },
    { id: 'd2', room: 'dock', name: '도크 전선 연결', type: 'wires', x: 420, y: 900 },
    { id: 'l1', room: 'lab', name: '해초 샘플 기억', type: 'simon', x: 420, y: 150 },
    { id: 'l2', room: 'lab', name: '현미경 초점 맞추기', type: 'slider', x: 680, y: 330 },
    { id: 'm1', room: 'mess', name: '식판 번호 정리', type: 'sequence', x: 1170, y: 150 },
    { id: 'm2', room: 'mess', name: '음식 데우기', type: 'hold', x: 1440, y: 330 },
    { id: 'c1', room: 'comms', name: '안테나 선 연결', type: 'wires', x: 1930, y: 150 },
    { id: 'c2', room: 'comms', name: '통신 암호 입력', type: 'code', x: 2200, y: 330 },
    { id: 'h1', room: 'hall', name: '쓰레기 비우기', type: 'hold', x: 1160, y: 900 },
    { id: 'h2', room: 'hall', name: '탐사 자료 올리기', type: 'download', x: 1440, y: 600 },
    { id: 't1', room: 'tank', name: '물고기 먹이 순서', type: 'sequence', x: 2200, y: 620 },
    { id: 't2', room: 'tank', name: '수질 맞추기', type: 'slider', x: 2300, y: 900 },
    { id: 't3', room: 'tank', name: '해파리 쫓아내기', type: 'meteor', x: 2440, y: 760 },
    { id: 'e1', room: 'med', name: '체온 조절', type: 'slider', x: 420, y: 1180 },
    { id: 'e2', room: 'med', name: '약품 순서 정리', type: 'sequence', x: 680, y: 1370 },
    { id: 'p1', room: 'power', name: '전력 분배', type: 'slider', x: 1170, y: 1370 },
    { id: 'p2', room: 'power', name: '배터리 패턴', type: 'simon', x: 1440, y: 1180 },
    { id: 'o1', room: 'oxy', name: '산소 필터 청소', type: 'hold', x: 1930, y: 1370 },
  ],
  button: { x: 1300, y: 750 },
  vents: [
    { id: 'v1', room: 'dock', x: 140, y: 900, links: ['v2', 'v3'] },
    { id: 'v2', room: 'lab', x: 380, y: 340, links: ['v1', 'v3'] },
    { id: 'v3', room: 'med', x: 380, y: 1390, links: ['v1', 'v2'] },
    { id: 'v4', room: 'mess', x: 1460, y: 120, links: ['v5', 'v6'] },
    { id: 'v5', room: 'hall', x: 1140, y: 580, links: ['v4', 'v6'] },
    { id: 'v6', room: 'power', x: 1460, y: 1390, links: ['v4', 'v5'] },
    { id: 'v7', room: 'comms', x: 2070, y: 130, links: ['v8', 'v9'] },
    { id: 'v8', room: 'tank', x: 2470, y: 930, links: ['v7', 'v9'] },
    { id: 'v9', room: 'oxy', x: 2220, y: 1160, links: ['v7', 'v8'] },
  ],
  fixes: [
    { id: 'lights', part: 'a', room: 'power', x: 1300, y: 1380, name: '전기 스위치' },
    { id: 'comms', part: 'a', room: 'comms', x: 2200, y: 150, name: '통신 안테나' },
    { id: 'oxygen', part: 'a', room: 'oxy', x: 2200, y: 1380, name: '산소 키패드' },
    { id: 'oxygen', part: 'b', room: 'dock', x: 160, y: 760, name: '산소 키패드' },
    { id: 'reactor', part: 'a', room: 'tank', x: 2140, y: 900, name: '냉각기 손 스캐너' },
    { id: 'reactor', part: 'b', room: 'tank', x: 2460, y: 600, name: '냉각기 손 스캐너' },
  ],
  consoles: [
    { id: 'cams', room: 'comms', x: 1930, y: 330, name: '보안 카메라' },
    { id: 'admin', room: 'mess', x: 1310, y: 140, name: '승무원 위치판' },
    { id: 'vitals', room: 'med', x: 680, y: 1180, name: '생체 신호' },
  ],
  cameras: [
    { name: '서쪽 통로', x: 800, y: 750 },
    { name: '동쪽 통로', x: 1800, y: 750 },
    { name: '식당 입구', x: 1300, y: 465 },
    { name: '발전실 입구', x: 1300, y: 1035 },
  ],
};

/* 3. 얼음 행성 기지: 중앙 돔을 둥근 순환 복도가 감싸고, 바깥에 방들이 붙어 있는 기지 */
MAPS.ice = {
  id: 'ice', name: '얼음 행성 기지', icon: '❄️', bg: '#0a1222', dots: '220,235,255',
  wall: '#a9c4dd', wallIn: '#4d6680', floor: '#2a3a52',
  w: 2400, h: 1800,
  rooms: [
    { id: 'garage', name: '설상차 차고', x: 40, y: 60, w: 360, h: 330, tint: '#33384a' },
    { id: 'lab', name: '얼음 연구실', x: 2000, y: 60, w: 360, h: 330, tint: '#2a3e5a' },
    { id: 'comms', name: '안테나실', x: 1000, y: 20, w: 400, h: 200, tint: '#2c3350' },
    { id: 'storage', name: '창고', x: 60, y: 740, w: 340, h: 320, tint: '#3c3a33' },
    { id: 'hall', name: '중앙 돔', x: 950, y: 650, w: 500, h: 500, tint: '#2e4058' },
    { id: 'engine', name: '엔진실', x: 2000, y: 740, w: 360, h: 320, tint: '#40342e' },
    { id: 'med', name: '의무실', x: 40, y: 1410, w: 360, h: 330, tint: '#2a4448' },
    { id: 'oxy', name: '산소실', x: 1000, y: 1580, w: 400, h: 200, tint: '#2a4638' },
    { id: 'power', name: '발전기실', x: 2000, y: 1410, w: 360, h: 330, tint: '#44392a' },
  ],
  corridors: [
    { x: 500, y: 300, w: 1400, h: 90 },
    { x: 500, y: 1410, w: 1400, h: 90 },
    { x: 500, y: 300, w: 90, h: 1200 },
    { x: 1810, y: 300, w: 90, h: 1200 },
    { x: 400, y: 300, w: 100, h: 80 },
    { x: 1900, y: 300, w: 100, h: 80 },
    { x: 400, y: 1420, w: 100, h: 80 },
    { x: 1900, y: 1420, w: 100, h: 80 },
    { x: 1155, y: 220, w: 90, h: 80 },
    { x: 1155, y: 1500, w: 90, h: 80 },
    { x: 400, y: 855, w: 100, h: 90 },
    { x: 1900, y: 855, w: 100, h: 90 },
    { x: 1155, y: 390, w: 90, h: 260 },
    { x: 1155, y: 1150, w: 90, h: 260 },
    { x: 590, y: 855, w: 360, h: 90 },
    { x: 1450, y: 855, w: 360, h: 90 },
  ],
  stations: [
    { id: 'g1', room: 'garage', name: '설상차 연료 넣기', type: 'hold', x: 120, y: 120 },
    { id: 'g2', room: 'garage', name: '바퀴 체인 연결', type: 'wires', x: 300, y: 160 },
    { id: 'i1', room: 'lab', name: '얼음 샘플 기억', type: 'simon', x: 2080, y: 120 },
    { id: 'i2', room: 'lab', name: '현미경 초점 맞추기', type: 'slider', x: 2300, y: 330 },
    { id: 'c1', room: 'comms', name: '안테나 암호 입력', type: 'code', x: 1060, y: 80 },
    { id: 'c2', room: 'comms', name: '위성 자료 내려받기', type: 'download', x: 1340, y: 80 },
    { id: 's1', room: 'storage', name: '화물 번호 정리', type: 'sequence', x: 120, y: 800 },
    { id: 's2', room: 'storage', name: '눈덩이 부수기', type: 'meteor', x: 120, y: 1000 },
    { id: 'h1', room: 'hall', name: '눈 치우기', type: 'hold', x: 1010, y: 1090 },
    { id: 'h2', room: 'hall', name: '탐사 자료 올리기', type: 'download', x: 1390, y: 700 },
    { id: 'e1', room: 'engine', name: '엔진 전선 연결', type: 'wires', x: 2300, y: 800 },
    { id: 'e2', room: 'engine', name: '점화 순서 누르기', type: 'sequence', x: 2300, y: 1000 },
    { id: 'm1', room: 'med', name: '체온 조절', type: 'slider', x: 120, y: 1680 },
    { id: 'm2', room: 'med', name: '약품 순서 정리', type: 'sequence', x: 300, y: 1680 },
    { id: 'o1', room: 'oxy', name: '산소 필터 청소', type: 'hold', x: 1060, y: 1720 },
    { id: 'p1', room: 'power', name: '전력 분배', type: 'slider', x: 2300, y: 1680 },
    { id: 'p2', room: 'power', name: '배터리 패턴', type: 'simon', x: 2080, y: 1680 },
  ],
  button: { x: 1200, y: 900 },
  vents: [
    { id: 'v1', room: 'garage', x: 80, y: 350, links: ['v2', 'v3'] },
    { id: 'v2', room: 'storage', x: 360, y: 1020, links: ['v1', 'v3'] },
    { id: 'v3', room: 'med', x: 80, y: 1450, links: ['v1', 'v2'] },
    { id: 'v4', room: 'lab', x: 2320, y: 100, links: ['v5', 'v6'] },
    { id: 'v5', room: 'engine', x: 2200, y: 1030, links: ['v4', 'v6'] },
    { id: 'v6', room: 'power', x: 2320, y: 1450, links: ['v4', 'v5'] },
    { id: 'v7', room: 'comms', x: 1380, y: 190, links: ['v8', 'v9'] },
    { id: 'v8', room: 'hall', x: 990, y: 690, links: ['v7', 'v9'] },
    { id: 'v9', room: 'oxy', x: 1360, y: 1620, links: ['v7', 'v8'] },
  ],
  fixes: [
    { id: 'lights', part: 'a', room: 'power', x: 2180, y: 1460, name: '전기 스위치' },
    { id: 'comms', part: 'a', room: 'comms', x: 1200, y: 60, name: '통신 안테나' },
    { id: 'oxygen', part: 'a', room: 'oxy', x: 1340, y: 1730, name: '산소 키패드' },
    { id: 'oxygen', part: 'b', room: 'lab', x: 2300, y: 200, name: '산소 키패드' },
    { id: 'reactor', part: 'a', room: 'engine', x: 2060, y: 780, name: '엔진 손 스캐너' },
    { id: 'reactor', part: 'b', room: 'engine', x: 2060, y: 1020, name: '엔진 손 스캐너' },
  ],
  consoles: [
    { id: 'cams', room: 'garage', x: 300, y: 330, name: '보안 카메라' },
    { id: 'admin', room: 'hall', x: 1390, y: 1090, name: '승무원 위치판' },
    { id: 'vitals', room: 'med', x: 300, y: 1480, name: '생체 신호' },
  ],
  cameras: [
    { name: '서쪽 순환로', x: 545, y: 600 },
    { name: '동쪽 순환로', x: 1855, y: 600 },
    { name: '북쪽 순환로', x: 800, y: 345 },
    { name: '남쪽 순환로', x: 1600, y: 1455 },
  ],
};

const MAP_IDS = ['ship', 'sea', 'ice'];

// 인원에 따라 허용하는 배신자 수: 6명 이하 1명, 7~9명 2명, 10명 이상 3명
function maxImpostors(n) { return n >= 10 ? 3 : n >= 7 ? 2 : 1; }

// 방과 복도가 만나는 곳마다 잠글 수 있는 문을 만든다
function computeDoors(m) {
  const doors = [], T = 16;
  m.rooms.forEach(r => m.corridors.forEach(c => {
    if (c.w > c.h) {
      if (c.y >= r.y && c.y + c.h <= r.y + r.h) {
        if (c.x < r.x && c.x + c.w >= r.x) doors.push({ room: r.id, x: r.x - T, y: c.y, w: T, h: c.h });
        if (c.x <= r.x + r.w && c.x + c.w > r.x + r.w) doors.push({ room: r.id, x: r.x + r.w, y: c.y, w: T, h: c.h });
      }
    } else if (c.x >= r.x && c.x + c.w <= r.x + r.w) {
      if (c.y < r.y && c.y + c.h >= r.y) doors.push({ room: r.id, x: c.x, y: r.y - T, w: c.w, h: T });
      if (c.y <= r.y + r.h && c.y + c.h > r.y + r.h) doors.push({ room: r.id, x: c.x, y: r.y + r.h, w: c.w, h: T });
    }
  }));
  return doors;
}
// 맵 크기 배율: 이 숫자를 키우면 모든 맵이 그만큼 넓어진다 (방·복도·장치 위치가 함께 커짐)
const MAP_SCALE = 1.4;
function scaleMap(m, k) {
  const R = v => Math.round(v * k);
  m.w = R(m.w); m.h = R(m.h);
  m.rooms.concat(m.corridors).forEach(r => { r.x = R(r.x); r.y = R(r.y); r.w = R(r.w); r.h = R(r.h); });
  [m.button].concat(m.stations, m.vents, m.fixes, m.consoles, m.cameras).forEach(p => { p.x = R(p.x); p.y = R(p.y); });
}
MAP_IDS.forEach(id => {
  const m = MAPS[id];
  scaleMap(m, MAP_SCALE);
  m.walk = m.rooms.concat(m.corridors);
  m.doors = computeDoors(m);
});

// 지금 쓰는 맵. 게임이 시작되면 setMap 으로 바뀐다
let MAP = MAPS.ship;
let MAP_ID = 'ship';
function setMap(id) {
  MAP_ID = MAPS[id] ? id : 'ship';
  MAP = MAPS[MAP_ID];
  return MAP;
}
function mapName(id) { return id === 'random' ? '무작위' : (MAPS[id] ? MAPS[id].icon + ' ' + MAPS[id].name : ''); }

const SABOTAGE = {
  lights: { name: '불 끄기', icon: '💡', alert: '정전! 스위치를 켜세요', critical: false },
  comms: { name: '통신 끊기', icon: '📡', alert: '통신 장애! 안테나를 고치세요', critical: false },
  oxygen: { name: '산소 고장', icon: '🫁', alert: '산소 고장! 키패드 2곳을 고치세요', critical: true },
  reactor: { name: '엔진 과열', icon: '🔥', alert: '과열! 스캐너 2곳을 두 명이 동시에 누르세요', critical: true },
};
// 방해 공작을 고칠 수 있는 방 이름들
function sabRooms(kind) {
  const names = [];
  MAP.fixes.forEach(f => { if (f.id === kind && !names.includes(roomName(f.room))) names.push(roomName(f.room)); });
  return names.join(' · ');
}
const SAB_CRITICAL_SEC = 45;
const SAB_COOLDOWN_SEC = 30;
const DOOR_CLOSE_SEC = 10;
const DOOR_COOLDOWN_SEC = 25;
const OXYGEN_CODE = '2580';

const HATS = [
  { id: '', name: '없음' }, { id: 'crown', name: '왕관' }, { id: 'cap', name: '모자' },
  { id: 'ribbon', name: '리본' }, { id: 'flower', name: '꽃' }, { id: 'phones', name: '헤드폰' },
  { id: 'wizard', name: '마법사' }, { id: 'sprout', name: '새싹' }, { id: 'party', name: '고깔' },
];

function roomName(id) { const r = MAP.rooms.find(r => r.id === id); return r ? r.name : ''; }
function stationById(id) { return MAP.stations.find(s => s.id === id); }
function inWalk(x, y) {
  for (const r of MAP.walk) if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return true;
  return false;
}
function inRect(x, y, r) { return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; }
// closed: 지금 잠긴 문 목록
function isOpen(x, y, closed) {
  if (!inWalk(x, y)) return false;
  if (closed) for (const d of closed) if (inRect(x, y, d)) return false;
  return true;
}
function canStand(x, y, closed) {
  const r = GAME.RADIUS;
  return isOpen(x, y, closed) && isOpen(x - r, y, closed) && isOpen(x + r, y, closed) && isOpen(x, y - r, closed) && isOpen(x, y + r * 0.6, closed);
}
function closedDoors(state, now) {
  const out = [];
  const d = (state && state.doors) || {};
  for (const room in d) if (d[room] > now) MAP.doors.forEach(x => { if (x.room === room) out.push(x); });
  return out;
}
// 두 점 사이가 벽에 막히지 않았는지
function lineOfSight(a, b, closed) {
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
  const n = Math.ceil(len / 12);
  for (let i = 1; i < n; i++) {
    if (!isOpen(a.x + dx * i / n, a.y + dy * i / n, closed)) return false;
  }
  return true;
}
function roomAt(x, y) {
  for (const r of MAP.rooms) if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r;
  return null;
}
// 회의 후 중앙 홀 탁자 주변 자리
function spawnSlot(i, n) {
  const a = (i / Math.max(1, n)) * Math.PI * 2 - Math.PI / 2;
  const big = n > 10 ? 1.25 : 1;
  return { x: MAP.button.x + Math.cos(a) * 200 * big, y: MAP.button.y + Math.sin(a) * 150 * big };
}
function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
// 참가 순서대로 정렬된 플레이어 id 목록
function orderedIds(players, ids) {
  ids = ids || Object.keys(players || {});
  return ids.slice().sort((a, b) => ((players[a] || {}).joinedAt || 0) - ((players[b] || {}).joinedAt || 0) || (a < b ? -1 : 1));
}

/* ---------- 캐릭터 그리기 (우주 탐사대원) ---------- */
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const f = amt < 0 ? 1 + amt : 1;
  const add = amt > 0 ? 255 * amt : 0;
  r = Math.min(255, Math.round(r * f + add)); g = Math.min(255, Math.round(g * f + add)); b = Math.min(255, Math.round(b * f + add));
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}
function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function drawCrew(ctx, x, y, hex, o) {
  o = o || {};
  const s = o.scale || 1, f = o.facing < 0 ? -1 : 1, t = o.walk || 0;
  const dark = shade(hex, -0.45);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s * f, s);
  if (o.ghost) ctx.globalAlpha = 0.45;
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#0b0f1a';
  if (!o.ghost) {
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.beginPath(); ctx.ellipse(0, 22, 20, 6, 0, 0, Math.PI * 2); ctx.fill();
    // 다리
    const lg = o.moving ? Math.sin(t) * 4 : 0;
    ctx.fillStyle = dark;
    rrect(ctx, -14, 8 + lg, 11, 14, 4); ctx.fill(); ctx.stroke();
    rrect(ctx, 3, 8 - lg, 11, 14, 4); ctx.fill(); ctx.stroke();
  }
  // 몸통 (우주복)
  ctx.fillStyle = hex;
  rrect(ctx, -18, -14, 36, 28, 11); ctx.fill(); ctx.stroke();
  // 가슴 엠블럼 (별)
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 2.2 : 5;
    ctx.lineTo(-6 + Math.cos(a) * rr, 1 + Math.sin(a) * rr);
  }
  ctx.closePath(); ctx.fill();
  // 팔
  ctx.fillStyle = shade(hex, -0.15);
  rrect(ctx, 13, -8, 9, 16, 4); ctx.fill(); ctx.stroke();
  // 헬멧
  ctx.fillStyle = '#eef3f8';
  ctx.beginPath(); ctx.arc(0, -26, 16, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // 바이저
  const g = ctx.createLinearGradient(0, -34, 0, -18);
  g.addColorStop(0, '#3d5a80'); g.addColorStop(1, '#13203a');
  ctx.fillStyle = g;
  rrect(ctx, -6, -33, 19, 13, 6); ctx.fill();
  ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.7)';
  ctx.beginPath(); ctx.arc(7, -29, 2.5, 0, Math.PI * 2); ctx.fill();
  if (o.dead) {
    ctx.strokeStyle = '#ff5252'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(-2, -31); ctx.lineTo(9, -22); ctx.moveTo(9, -31); ctx.lineTo(-2, -22); ctx.stroke();
  }
  if (o.hat) drawHat(ctx, o.hat, hex);
  else {
    // 안테나
    ctx.strokeStyle = '#0b0f1a'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(-4, -41); ctx.lineTo(-8, -50); ctx.stroke();
    ctx.fillStyle = hex;
    ctx.beginPath(); ctx.arc(-8, -51, 4, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.restore();
}
// 헬멧 꼭대기(0,-42) 위에 모자를 그린다
function drawHat(ctx, id, hex) {
  ctx.lineWidth = 2; ctx.strokeStyle = '#0b0f1a';
  const P = (pts, fill) => { ctx.fillStyle = fill; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.fill(); ctx.stroke(); };
  const C = (x, y, r, fill) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); };
  if (id === 'crown') {
    P([[-12, -38], [-12, -50], [-6, -44], [0, -53], [6, -44], [12, -50], [12, -38]], '#ffd54f');
    C(0, -47, 2, '#e53935');
  } else if (id === 'cap') {
    ctx.fillStyle = hex; ctx.beginPath(); ctx.arc(0, -38, 14, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    P([[4, -39], [22, -39], [22, -35], [4, -35]], shade(hex, -0.3));
  } else if (id === 'ribbon') {
    P([[0, -42], [-14, -52], [-14, -36]], '#ff4081');
    P([[0, -42], [14, -52], [14, -36]], '#ff4081');
    C(0, -43, 4, '#f50057');
  } else if (id === 'flower') {
    ['#fff176', '#fff176', '#fff176', '#fff176', '#fff176'].forEach((c, i) => {
      const a = i * Math.PI * 2 / 5; C(6 + Math.cos(a) * 6, -46 + Math.sin(a) * 6, 4.5, '#f48fb1');
    });
    C(6, -46, 4, '#ffeb3b');
  } else if (id === 'phones') {
    ctx.strokeStyle = '#263238'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, -28, 18, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    ctx.lineWidth = 2; ctx.strokeStyle = '#0b0f1a';
    P([[-21, -32], [-14, -32], [-14, -20], [-21, -20]], '#26c6da');
    P([[14, -32], [21, -32], [21, -20], [14, -20]], '#26c6da');
  } else if (id === 'wizard') {
    P([[-16, -38], [16, -38], [4, -72]], '#5e35b1');
    ctx.fillStyle = '#ffd54f'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('★', 2, -48);
  } else if (id === 'sprout') {
    ctx.strokeStyle = '#2e7d32'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, -41); ctx.lineTo(0, -52); ctx.stroke();
    ctx.lineWidth = 2; ctx.strokeStyle = '#0b0f1a';
    ctx.fillStyle = '#66bb6a';
    ctx.beginPath(); ctx.ellipse(-7, -54, 8, 4, -0.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(7, -54, 8, 4, 0.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else if (id === 'party') {
    P([[-11, -39], [11, -39], [0, -66]], '#29b6f6');
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-6, -47); ctx.lineTo(6, -47); ctx.moveTo(-3, -55); ctx.lineTo(3, -55); ctx.stroke();
    ctx.strokeStyle = '#0b0f1a';
    C(0, -67, 4, '#ff7043');
  }
}
function drawVent(ctx, v, open) {
  ctx.save();
  ctx.fillStyle = '#11151f'; ctx.strokeStyle = '#7d8aa8'; ctx.lineWidth = 3;
  rrect(ctx, v.x - 26, v.y - 16, 52, 32, 6); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = open ? '#ff5252' : '#4a5672'; ctx.lineWidth = 3;
  for (let i = -16; i <= 16; i += 8) { ctx.beginPath(); ctx.moveTo(v.x + i, v.y - 10); ctx.lineTo(v.x + i, v.y + 10); ctx.stroke(); }
  ctx.restore();
}
function drawBody(ctx, x, y, hex) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(255,40,40,.25)';
  ctx.beginPath(); ctx.ellipse(0, 6, 46, 18, 0, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(-Math.PI / 2);
  drawCrew(ctx, 0, 0, hex, { dead: true });
  ctx.restore();
}
function avatarCanvas(hex, size, o) {
  const c = document.createElement('canvas');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = size * dpr; c.height = size * dpr;
  c.style.width = size + 'px'; c.style.height = size + 'px';
  const ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);
  const s = size / 100;
  drawCrew(ctx, size / 2, size * 0.74, hex, Object.assign({ scale: s }, o || {}));
  return c;
}
