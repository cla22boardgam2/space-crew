/* 맵 데이터
 * 모든 맵은 같은 구조를 가진다:
 *  rooms      : 걸을 수 있는 방. 한 방이 사각형 여러 개로 이루어질 수 있다(같은 id, 두 번째부터 sub)
 *  corridors  : 걸을 수 있는 복도. 계단처럼 겹쳐 놓으면 비스듬한 통로가 된다
 *  obstacles  : 방 안의 가구·기계. 지나갈 수 없고 시야도 가린다
 *  stations   : 미션 장치, button: 긴급 버튼
 *  vents      : 환풍구(links 로 연결), fixes: 방해 공작 수리 장치(lights a / comms a / oxygen a,b / reactor a,b)
 *  consoles   : cams, admin, vitals, cameras: 보안 카메라 4대
 * 좌표는 MAP_SCALE 을 곱하기 전 값이다.
 */
'use strict';

// 방 만들기 도우미: 사각형 여러 개를 하나의 방으로
function ROOM(id, name, tint, rects) {
  return rects.map((r, i) => Object.assign({ id, name, tint, sub: i > 0 }, r));
}
// 모서리를 깎은 팔각형 방(사각형 2개)
function OCT(cx, cy, w, h, c) {
  return [
    { x: cx - w / 2, y: cy - h / 2 + c, w, h: h - 2 * c },
    { x: cx - w / 2 + c, y: cy - h / 2, w: w - 2 * c, h },
  ];
}
const box = (x, y, w, h) => ({ x, y, w, h });

const MAPS = {};

/* 1. 우주탐사선: 왼쪽에 엔진 두 개, 오른쪽에 뾰족한 조종실이 달린 우주선 모양 */
MAPS.ship = {
  id: 'ship', name: '우주탐사선', icon: '🚀', bg: '#04060d', dots: '255,255,255',
  wall: '#6b7a99', wallIn: '#39445e', floor: '#20283a',
  w: 2600, h: 2500, floorY: 1780,
  rooms: [].concat(
    ROOM('deck', '전망대', '#26304a', OCT(900, 2150, 520, 420, 100)),
    ROOM('quarters', '승무원 숙소', '#3a2e3a', [box(1500, 1950, 420, 300), box(1500, 2250, 200, 150)]),
    ROOM('garden', '우주 온실', '#24402c', [box(2150, 1900, 360, 460)]),
    ROOM('hall', '중앙 홀', '#2d3542', [box(1000, 560, 520, 480), box(1160, 480, 200, 80), box(1160, 1040, 200, 80)]),
    ROOM('bridge', '조종실', '#22344e', [box(2050, 580, 260, 440), box(2310, 660, 130, 280), box(2440, 740, 90, 120)]),
    ROOM('lab', '연구실', '#2e2c42', [box(980, 90, 420, 220), box(1400, 90, 160, 330)]),
    ROOM('med', '의무실', '#25393c', [box(520, 160, 320, 260)]),
    ROOM('comms', '통신실', '#273244', [box(1760, 160, 300, 240), box(1800, 120, 220, 40), box(1800, 400, 220, 40)]),
    ROOM('engine', '엔진실', '#3b302b', [box(80, 420, 360, 300), box(40, 480, 40, 180)]),
    ROOM('power', '전력실', '#3d3223', [box(80, 1000, 360, 300), box(40, 1060, 40, 180)]),
    ROOM('oxy', '산소실', '#243c30', [box(560, 1260, 300, 280), box(860, 1340, 120, 120)]),
    ROOM('storage', '창고', '#3c3728', [box(1080, 1300, 480, 260), box(1180, 1220, 200, 80)]),
  ),
  corridors: [
    box(1520, 760, 530, 90),   // 홀 → 조종실
    box(600, 420, 90, 840),    // 왼쪽 세로 복도
    box(690, 760, 310, 90),    // 왼쪽 복도 → 홀
    box(440, 560, 160, 90),    // 엔진실 → 세로 복도
    box(440, 1100, 160, 90),   // 전력실 → 세로 복도
    box(1210, 310, 90, 170),   // 연구실 → 홀
    box(1560, 250, 200, 90),   // 연구실 → 통신실
    box(840, 200, 140, 90),    // 의무실 → 연구실
    box(1900, 440, 90, 250),   // 통신실 아래 꺾인 길
    box(1990, 600, 60, 90),    //   → 조종실
    box(2120, 1020, 90, 420),  // 조종실 아래 꺾인 길
    box(1560, 1350, 560, 90),  //   → 창고
    box(1220, 1120, 90, 100),  // 홀 → 창고
    box(980, 1370, 100, 80),   // 산소실 → 창고
    box(1160, 2080, 340, 90),  // 2층: 전망대 → 숙소
    box(1920, 2050, 230, 90),  // 2층: 숙소 → 온실
  ],
  obstacles: [
    box(200, 500, 120, 140),   // 엔진 본체
    box(200, 1080, 120, 140),  // 발전기
    box(1050, 150, 200, 40),   // 실험대
    box(640, 1320, 80, 80),    // 산소 탱크
    box(1150, 1350, 80, 80),   // 화물 상자
    box(1450, 1450, 70, 70),   // 화물 상자
    box(860, 2110, 80, 80),    // 2층: 망원경
    box(2250, 2050, 150, 60),  // 2층: 화분대
  ],
  stairs: [
    { id: 'st1', x: 1460, y: 990, to: 'st2' },
    { id: 'st2', x: 900, y: 1990, to: 'st1' },
    { id: 'st3', x: 2250, y: 860, to: 'st4' },
    { id: 'st4', x: 2330, y: 2320, to: 'st3' },
  ],
  stations: [
    { id: 'e1', room: 'engine', name: '엔진 연료 넣기', type: 'hold', x: 380, y: 470 },
    { id: 'e2', room: 'engine', name: '엔진 전선 연결', type: 'wires', x: 130, y: 690 },
    { id: 'p1', room: 'power', name: '전력 분배', type: 'slider', x: 380, y: 1040 },
    { id: 'p2', room: 'power', name: '배터리 패턴', type: 'simon', x: 120, y: 1270 },
    { id: 'm1', room: 'med', name: '약품 순서 정리', type: 'sequence', x: 580, y: 200 },
    { id: 'm2', room: 'med', name: '체온 조절', type: 'slider', x: 790, y: 380 },
    { id: 'l1', room: 'lab', name: '샘플 패턴 기억', type: 'simon', x: 1020, y: 260 },
    { id: 'l2', room: 'lab', name: '현미경 초점 맞추기', type: 'slider', x: 1500, y: 380 },
    { id: 'l3', room: 'lab', name: '연구 자료 올리기', type: 'download', x: 1330, y: 130 },
    { id: 'c1', room: 'comms', name: '통신선 연결', type: 'wires', x: 1800, y: 200 },
    { id: 'c2', room: 'comms', name: '통신 암호 입력', type: 'code', x: 2020, y: 360 },
    { id: 'c3', room: 'comms', name: '데이터 내려받기', type: 'download', x: 2020, y: 200 },
    { id: 'f1', room: 'hall', name: '쓰레기 비우기', type: 'hold', x: 1050, y: 1000 },
    { id: 'b1', room: 'bridge', name: '항로 좌표 입력', type: 'code', x: 2200, y: 620 },
    { id: 'b2', room: 'bridge', name: '점화 순서 누르기', type: 'sequence', x: 2250, y: 980 },
    { id: 'b3', room: 'bridge', name: '운석 부수기', type: 'meteor', x: 2480, y: 800 },
    { id: 'o1', room: 'oxy', name: '산소 필터 청소', type: 'hold', x: 800, y: 1500 },
    { id: 's1', room: 'storage', name: '화물 번호 정리', type: 'sequence', x: 1500, y: 1340 },
    { id: 's2', room: 'storage', name: '화물 전선 연결', type: 'wires', x: 1120, y: 1520 },
    { id: 'u1', room: 'deck', name: '별자리 순서 맞추기', type: 'sequence', x: 720, y: 2150 },
    { id: 'u2', room: 'quarters', name: '침대 정리하기', type: 'hold', x: 1560, y: 1990 },
    { id: 'u3', room: 'garden', name: '화분에 물 주기', type: 'hold', x: 2200, y: 1950 },
    { id: 'u4', room: 'garden', name: '씨앗 심기', type: 'wires', x: 2460, y: 2150 },
  ],
  button: { x: 1260, y: 800 },
  vents: [
    { id: 'v1', room: 'engine', x: 100, y: 450, links: ['v2', 'v3'] },
    { id: 'v2', room: 'med', x: 800, y: 190, links: ['v1', 'v3'] },
    { id: 'v3', room: 'oxy', x: 920, y: 1440, links: ['v1', 'v2'] },
    { id: 'v4', room: 'lab', x: 1520, y: 120, links: ['v5', 'v6'] },
    { id: 'v5', room: 'hall', x: 1050, y: 600, links: ['v4', 'v6'] },
    { id: 'v6', room: 'storage', x: 1300, y: 1530, links: ['v4', 'v5'] },
    { id: 'v7', room: 'comms', x: 1780, y: 380, links: ['v8', 'v9'] },
    { id: 'v8', room: 'bridge', x: 2100, y: 620, links: ['v7', 'v9'] },
    { id: 'v9', room: 'power', x: 260, y: 1270, links: ['v7', 'v8'] },
  ],
  fixes: [
    { id: 'lights', part: 'a', room: 'power', x: 390, y: 1270, name: '전기 스위치' },
    { id: 'comms', part: 'a', room: 'comms', x: 1910, y: 135, name: '통신 안테나' },
    { id: 'oxygen', part: 'a', room: 'oxy', x: 600, y: 1500, name: '산소 키패드' },
    { id: 'oxygen', part: 'b', room: 'bridge', x: 2360, y: 700, name: '산소 키패드' },
    { id: 'reactor', part: 'a', room: 'engine', x: 400, y: 680, name: '엔진 손 스캐너' },
    { id: 'reactor', part: 'b', room: 'power', x: 120, y: 1040, name: '엔진 손 스캐너' },
  ],
  consoles: [
    { id: 'cams', room: 'bridge', x: 2090, y: 980, name: '보안 카메라' },
    { id: 'admin', room: 'hall', x: 1470, y: 600, name: '승무원 위치판' },
    { id: 'vitals', room: 'med', x: 580, y: 380, name: '생체 신호' },
  ],
  cameras: [
    { name: '홀 서쪽 복도', x: 850, y: 805 },
    { name: '홀 동쪽 복도', x: 1780, y: 805 },
    { name: '왼쪽 세로 복도', x: 645, y: 1000 },
    { name: '조종실 뒷길', x: 1945, y: 560 },
  ],
};

/* 2. 해저 연구기지: 둥근 돔들을 비스듬한 계단식 통로로 이은 바닷속 기지 */
MAPS.sea = {
  id: 'sea', name: '해저 연구기지', icon: '🐠', bg: '#021019', dots: '120,200,255',
  wall: '#4f8fa8', wallIn: '#1f4a5c', floor: '#163240',
  w: 2700, h: 2400, floorY: 1780,
  rooms: [].concat(
    ROOM('dome', '관측 돔', '#1c3550', OCT(1400, 2150, 480, 420, 100)),
    ROOM('dorm', '연구원 숙소', '#33304a', [box(500, 1950, 420, 320)]),
    ROOM('scope', '잠망경실', '#1d4040', [box(2100, 1950, 380, 300)]),
    ROOM('hall', '중앙 광장', '#1f3c46', OCT(1400, 850, 520, 480, 110)),
    ROOM('dock', '잠수정 도크', '#1d3a4a', [box(100, 700, 380, 320)]),
    ROOM('lab', '해양 연구실', '#21364f', OCT(650, 330, 380, 300, 80)),
    ROOM('mess', '식당', '#3a3426', OCT(1400, 250, 400, 280, 70)),
    ROOM('comms', '통신탑', '#24304a', [box(2050, 120, 200, 360), box(2090, 60, 120, 60)]),
    ROOM('tank', '대형 수족관', '#123f52', OCT(2350, 850, 460, 460, 120)),
    ROOM('med', '의무실', '#23403e', OCT(650, 1380, 380, 300, 80)),
    ROOM('power', '발전실', '#3d3324', [box(1180, 1300, 440, 240), box(1620, 1380, 160, 160)]),
    ROOM('oxy', '산소 공급실', '#1f4234', OCT(2150, 1420, 360, 280, 70)),
  ),
  corridors: [
    box(480, 800, 660, 90),    // 도크 → 광장
    box(1660, 810, 460, 90),   // 광장 → 수족관
    box(1355, 390, 90, 220),   // 식당 → 광장
    box(1355, 1090, 90, 210),  // 광장 → 발전실
    box(840, 290, 200, 80),    // 연구실 → 식당 (계단)
    box(1000, 240, 200, 80),
    box(1600, 200, 450, 80),   // 식당 → 통신탑
    box(2160, 480, 90, 120),   // 통신탑 → 수족관 (꺾임)
    box(2160, 540, 190, 80),
    box(560, 480, 90, 120),    // 연구실 → 도크 (계단)
    box(380, 560, 270, 80),
    box(380, 600, 90, 100),
    box(380, 1020, 90, 120),   // 도크 → 의무실 (계단)
    box(380, 1100, 270, 80),
    box(560, 1140, 90, 90),
    box(840, 1340, 340, 80),   // 의무실 → 발전실
    box(1780, 1400, 190, 80),  // 발전실 → 산소 공급실
    box(2250, 1080, 90, 120),  // 수족관 → 산소 공급실 (꺾임)
    box(2160, 1150, 180, 80),
    box(2160, 1200, 90, 80),
    box(920, 2100, 240, 90),   // 2층: 숙소 → 관측 돔
    box(1640, 2100, 460, 90),  // 2층: 관측 돔 → 잠망경실
  ],
  obstacles: [
    box(2290, 790, 120, 120),  // 수족관 유리 기둥
    box(150, 860, 200, 90),    // 잠수정
    box(1340, 230, 120, 60),   // 식탁
    box(600, 220, 120, 40),    // 실험대
    box(1450, 1420, 100, 80),  // 발전기
    box(1360, 2110, 80, 80),   // 2층: 망원경
    box(560, 2050, 160, 60),   // 2층: 침대
  ],
  stairs: [
    { id: 'st1', x: 1580, y: 910, to: 'st2' },
    { id: 'st2', x: 1400, y: 1990, to: 'st1' },
    { id: 'st3', x: 430, y: 860, to: 'st4' },
    { id: 'st4', x: 540, y: 2230, to: 'st3' },
  ],
  stations: [
    { id: 'd1', room: 'dock', name: '잠수정 연료 넣기', type: 'hold', x: 140, y: 740 },
    { id: 'd2', room: 'dock', name: '도크 전선 연결', type: 'wires', x: 430, y: 980 },
    { id: 'l1', room: 'lab', name: '해초 샘플 기억', type: 'simon', x: 500, y: 330 },
    { id: 'l2', room: 'lab', name: '현미경 초점 맞추기', type: 'slider', x: 800, y: 330 },
    { id: 'm1', room: 'mess', name: '식판 번호 정리', type: 'sequence', x: 1240, y: 250 },
    { id: 'm2', room: 'mess', name: '음식 데우기', type: 'hold', x: 1560, y: 250 },
    { id: 'c1', room: 'comms', name: '안테나 선 연결', type: 'wires', x: 2090, y: 200 },
    { id: 'c2', room: 'comms', name: '통신 암호 입력', type: 'code', x: 2210, y: 420 },
    { id: 'h1', room: 'hall', name: '쓰레기 비우기', type: 'hold', x: 1180, y: 950 },
    { id: 'h2', room: 'hall', name: '탐사 자료 올리기', type: 'download', x: 1620, y: 750 },
    { id: 't1', room: 'tank', name: '물고기 먹이 순서', type: 'sequence', x: 2160, y: 760 },
    { id: 't2', room: 'tank', name: '수질 맞추기', type: 'slider', x: 2540, y: 940 },
    { id: 't3', room: 'tank', name: '해파리 쫓아내기', type: 'meteor', x: 2350, y: 1050 },
    { id: 'e1', room: 'med', name: '체온 조절', type: 'slider', x: 500, y: 1380 },
    { id: 'e2', room: 'med', name: '약품 순서 정리', type: 'sequence', x: 720, y: 1500 },
    { id: 'p1', room: 'power', name: '전력 분배', type: 'slider', x: 1220, y: 1500 },
    { id: 'p2', room: 'power', name: '배터리 패턴', type: 'simon', x: 1580, y: 1340 },
    { id: 'o1', room: 'oxy', name: '산소 필터 청소', type: 'hold', x: 2010, y: 1420 },
    { id: 'u1', room: 'dome', name: '별 관측 기록', type: 'sequence', x: 1220, y: 2150 },
    { id: 'u2', room: 'dorm', name: '침낭 정리하기', type: 'hold', x: 880, y: 1990 },
    { id: 'u3', room: 'scope', name: '잠망경 초점 맞추기', type: 'slider', x: 2440, y: 2000 },
    { id: 'u4', room: 'scope', name: '심해 사진 내려받기', type: 'download', x: 2440, y: 2200 },
  ],
  button: { x: 1400, y: 850 },
  vents: [
    { id: 'v1', room: 'dock', x: 140, y: 990, links: ['v2', 'v3'] },
    { id: 'v2', room: 'lab', x: 720, y: 450, links: ['v1', 'v3'] },
    { id: 'v3', room: 'med', x: 580, y: 1500, links: ['v1', 'v2'] },
    { id: 'v4', room: 'mess', x: 1500, y: 360, links: ['v5', 'v6'] },
    { id: 'v5', room: 'hall', x: 1180, y: 750, links: ['v4', 'v6'] },
    { id: 'v6', room: 'power', x: 1720, y: 1500, links: ['v4', 'v5'] },
    { id: 'v7', room: 'comms', x: 2090, y: 420, links: ['v8', 'v9'] },
    { id: 'v8', room: 'tank', x: 2420, y: 660, links: ['v7', 'v9'] },
    { id: 'v9', room: 'oxy', x: 2150, y: 1530, links: ['v7', 'v8'] },
  ],
  fixes: [
    { id: 'lights', part: 'a', room: 'power', x: 1220, y: 1340, name: '전기 스위치' },
    { id: 'comms', part: 'a', room: 'comms', x: 2150, y: 80, name: '통신 안테나' },
    { id: 'oxygen', part: 'a', room: 'oxy', x: 2290, y: 1420, name: '산소 키패드' },
    { id: 'oxygen', part: 'b', room: 'dock', x: 430, y: 740, name: '산소 키패드' },
    { id: 'reactor', part: 'a', room: 'tank', x: 2160, y: 940, name: '냉각기 손 스캐너' },
    { id: 'reactor', part: 'b', room: 'tank', x: 2540, y: 760, name: '냉각기 손 스캐너' },
  ],
  consoles: [
    { id: 'cams', room: 'comms', x: 2210, y: 200, name: '보안 카메라' },
    { id: 'admin', room: 'mess', x: 1300, y: 140, name: '승무원 위치판' },
    { id: 'vitals', room: 'med', x: 800, y: 1420, name: '생체 신호' },
  ],
  cameras: [
    { name: '서쪽 통로', x: 800, y: 845 },
    { name: '동쪽 통로', x: 1890, y: 855 },
    { name: '남쪽 통로', x: 1010, y: 1380 },
    { name: '북쪽 통로', x: 1825, y: 240 },
  ],
};

/* 3. 얼음 행성 기지: 팔각형 순환로가 중앙 돔을 감싸고, 바깥에 모양이 제각각인 방들이 붙은 기지 */
MAPS.ice = {
  id: 'ice', name: '얼음 행성 기지', icon: '❄️', bg: '#0a1222', dots: '220,235,255',
  wall: '#a9c4dd', wallIn: '#4d6680', floor: '#2a3a52',
  w: 2600, h: 2800, floorY: 2080,
  rooms: [].concat(
    ROOM('tower', '관제탑', '#2a3a5e', OCT(1300, 2450, 520, 460, 110)),
    ROOM('heat', '난방실', '#4a3326', [box(300, 2250, 420, 340)]),
    ROOM('snow', '눈 관측소', '#2c4256', [box(1900, 2250, 420, 340)]),
    ROOM('hall', '중앙 돔', '#2e4058', OCT(1300, 1000, 560, 560, 140)),
    ROOM('garage', '설상차 차고', '#33384a', [box(80, 80, 420, 240), box(80, 320, 200, 200)]),
    ROOM('comms', '안테나실', '#2c3350', [box(1100, 60, 400, 120), box(1180, 180, 240, 80)]),
    ROOM('lab', '얼음 연구실', '#2a3e5a', [box(2100, 80, 420, 220), box(2230, 300, 160, 340)]),
    ROOM('storage', '창고', '#3c3a33', [box(80, 820, 380, 360)]),
    ROOM('engine', '엔진실', '#40342e', [box(2140, 800, 380, 400)]),
    ROOM('med', '의무실', '#2a4448', [box(80, 1680, 420, 240), box(200, 1380, 180, 300)]),
    ROOM('oxy', '산소실', '#2a4638', [box(1100, 1720, 400, 200), box(1180, 1680, 240, 40)]),
    ROOM('power', '발전기실', '#44392a', [box(2100, 1700, 420, 220), box(2320, 1380, 200, 320)]),
  ),
  corridors: [
    // 팔각형 순환로
    box(900, 380, 800, 90), box(900, 1530, 800, 90), box(560, 720, 90, 560), box(1950, 720, 90, 560),
    // 네 모서리의 비스듬한 계단 길
    box(800, 420, 160, 100), box(700, 480, 160, 100), box(600, 540, 160, 100), box(560, 600, 90, 140),
    box(1640, 420, 160, 100), box(1740, 480, 160, 100), box(1840, 540, 160, 100), box(1950, 600, 90, 140),
    box(800, 1480, 160, 100), box(700, 1420, 160, 100), box(600, 1360, 160, 100), box(560, 1260, 90, 140),
    box(1640, 1480, 160, 100), box(1740, 1420, 160, 100), box(1840, 1360, 160, 100), box(1950, 1260, 90, 140),
    // 순환로 → 중앙 돔
    box(1255, 470, 90, 250), box(1255, 1280, 90, 250), box(650, 955, 370, 90), box(1580, 955, 370, 90),
    // 순환로 → 바깥 방
    box(280, 430, 520, 80),    // 차고
    box(1255, 260, 90, 120),   // 안테나실
    box(2000, 560, 230, 70),   // 연구실
    box(460, 955, 100, 90),    // 창고
    box(2040, 955, 100, 90),   // 엔진실
    box(380, 1390, 220, 70),   // 의무실
    box(1255, 1620, 90, 60),   // 산소실
    box(2000, 1380, 320, 70),  // 발전기실
    box(720, 2400, 320, 90),   // 2층: 난방실 → 관제탑
    box(1560, 2400, 340, 90),  // 2층: 관제탑 → 눈 관측소
  ],
  obstacles: [
    box(120, 120, 180, 100),   // 설상차
    box(2260, 920, 140, 160),  // 엔진 본체
    box(150, 880, 80, 80),     // 상자
    box(2200, 120, 80, 80),    // 얼음 샘플 통
    box(1260, 2410, 80, 80),   // 2층: 관제 콘솔
    box(400, 2350, 120, 120),  // 2층: 보일러
  ],
  stairs: [
    { id: 'st1', x: 1540, y: 1000, to: 'st2' },
    { id: 'st2', x: 1300, y: 2280, to: 'st1' },
    { id: 'st3', x: 200, y: 380, to: 'st4' },
    { id: 'st4', x: 340, y: 2550, to: 'st3' },
  ],
  stations: [
    { id: 'g1', room: 'garage', name: '설상차 연료 넣기', type: 'hold', x: 440, y: 120 },
    { id: 'g2', room: 'garage', name: '바퀴 체인 연결', type: 'wires', x: 440, y: 280 },
    { id: 'c1', room: 'comms', name: '안테나 암호 입력', type: 'code', x: 1140, y: 110 },
    { id: 'c2', room: 'comms', name: '위성 자료 내려받기', type: 'download', x: 1460, y: 110 },
    { id: 'i1', room: 'lab', name: '얼음 샘플 기억', type: 'simon', x: 2140, y: 260 },
    { id: 'i2', room: 'lab', name: '현미경 초점 맞추기', type: 'slider', x: 2470, y: 120 },
    { id: 's1', room: 'storage', name: '화물 번호 정리', type: 'sequence', x: 420, y: 850 },
    { id: 's2', room: 'storage', name: '눈덩이 부수기', type: 'meteor', x: 120, y: 1140 },
    { id: 'h1', room: 'hall', name: '눈 치우기', type: 'hold', x: 1060, y: 1100 },
    { id: 'h2', room: 'hall', name: '탐사 자료 올리기', type: 'download', x: 1540, y: 900 },
    { id: 'e1', room: 'engine', name: '엔진 전선 연결', type: 'wires', x: 2480, y: 840 },
    { id: 'e2', room: 'engine', name: '점화 순서 누르기', type: 'sequence', x: 2480, y: 1160 },
    { id: 'm1', room: 'med', name: '체온 조절', type: 'slider', x: 120, y: 1880 },
    { id: 'm2', room: 'med', name: '약품 순서 정리', type: 'sequence', x: 460, y: 1880 },
    { id: 'o1', room: 'oxy', name: '산소 필터 청소', type: 'hold', x: 1140, y: 1880 },
    { id: 'p1', room: 'power', name: '전력 분배', type: 'slider', x: 2140, y: 1880 },
    { id: 'p2', room: 'power', name: '배터리 패턴', type: 'simon', x: 2480, y: 1880 },
    { id: 'u1', room: 'tower', name: '레이더 순서 맞추기', type: 'sequence', x: 1100, y: 2450 },
    { id: 'u2', room: 'heat', name: '보일러 온도 조절', type: 'slider', x: 680, y: 2290 },
    { id: 'u3', room: 'snow', name: '눈 결정 기억하기', type: 'simon', x: 2280, y: 2290 },
    { id: 'u4', room: 'snow', name: '기상 자료 내려받기', type: 'download', x: 2280, y: 2550 },
  ],
  button: { x: 1300, y: 1000 },
  vents: [
    { id: 'v1', room: 'garage', x: 240, y: 290, links: ['v2', 'v3'] },
    { id: 'v2', room: 'storage', x: 420, y: 1140, links: ['v1', 'v3'] },
    { id: 'v3', room: 'med', x: 460, y: 1720, links: ['v1', 'v2'] },
    { id: 'v4', room: 'lab', x: 2310, y: 600, links: ['v5', 'v6'] },
    { id: 'v5', room: 'engine', x: 2330, y: 1170, links: ['v4', 'v6'] },
    { id: 'v6', room: 'power', x: 2140, y: 1740, links: ['v4', 'v5'] },
    { id: 'v7', room: 'comms', x: 1390, y: 230, links: ['v8', 'v9'] },
    { id: 'v8', room: 'hall', x: 1060, y: 900, links: ['v7', 'v9'] },
    { id: 'v9', room: 'oxy', x: 1300, y: 1890, links: ['v7', 'v8'] },
  ],
  fixes: [
    { id: 'lights', part: 'a', room: 'power', x: 2480, y: 1420, name: '전기 스위치' },
    { id: 'comms', part: 'a', room: 'comms', x: 1300, y: 90, name: '통신 안테나' },
    { id: 'oxygen', part: 'a', room: 'oxy', x: 1460, y: 1880, name: '산소 키패드' },
    { id: 'oxygen', part: 'b', room: 'lab', x: 2470, y: 260, name: '산소 키패드' },
    { id: 'reactor', part: 'a', room: 'engine', x: 2180, y: 840, name: '엔진 손 스캐너' },
    { id: 'reactor', part: 'b', room: 'engine', x: 2180, y: 1160, name: '엔진 손 스캐너' },
  ],
  consoles: [
    { id: 'cams', room: 'garage', x: 130, y: 480, name: '보안 카메라' },
    { id: 'admin', room: 'hall', x: 1540, y: 1100, name: '승무원 위치판' },
    { id: 'vitals', room: 'med', x: 240, y: 1420, name: '생체 신호' },
  ],
  cameras: [
    { name: '북쪽 순환로', x: 1300, y: 425 },
    { name: '남쪽 순환로', x: 1300, y: 1575 },
    { name: '서쪽 순환로', x: 605, y: 1000 },
    { name: '동쪽 순환로', x: 1995, y: 1000 },
  ],
};

const MAP_IDS = ['ship', 'sea', 'ice'];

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
  // 문이 다른 걸을 수 있는 곳 한가운데를 막지 않도록, 문 영역이 방·복도 밖으로 나가지 않는 것만 남긴다
  return doors;
}

// 맵 크기 배율: 이 숫자를 키우면 모든 맵이 그만큼 넓어진다 (방·복도·장치 위치가 함께 커짐)
const MAP_SCALE = 1.4;
function scaleMap(m, k) {
  const R = v => Math.round(v * k);
  m.w = R(m.w); m.h = R(m.h);
  if (m.floorY) m.floorY = R(m.floorY);
  m.rooms.concat(m.corridors, m.obstacles).forEach(r => { r.x = R(r.x); r.y = R(r.y); r.w = R(r.w); r.h = R(r.h); });
  [m.button].concat(m.stations, m.vents, m.fixes, m.consoles, m.cameras, m.stairs || []).forEach(p => { p.x = R(p.x); p.y = R(p.y); });
}
MAP_IDS.forEach(id => {
  const m = MAPS[id];
  m.obstacles = m.obstacles || [];
  m.stairs = m.stairs || [];
  // 긴급 버튼이 놓인 탁자도 지나갈 수 없는 가구
  m.obstacles.push(box(m.button.x - 50, m.button.y - 50, 100, 100));
  scaleMap(m, MAP_SCALE);
  m.walk = m.rooms.concat(m.corridors);
  m.doors = computeDoors(m);
  // 방 이름표를 붙일 대표 사각형(가장 큰 것)
  m.labels = [];
  const seen = {};
  m.rooms.forEach(r => {
    const a = r.w * r.h;
    if (!seen[r.id] || a > seen[r.id].w * seen[r.id].h) seen[r.id] = r;
  });
  Object.keys(seen).forEach(k => m.labels.push(seen[k]));
});

// 지금 쓰는 맵. 게임이 시작되면 setMap 으로 바뀐다
let MAP = MAPS.ship;
let MAP_ID = 'ship';
function setMap(id) {
  MAP_ID = MAPS[id] ? id : 'ship';
  MAP = MAPS[MAP_ID];
  return MAP;
}
function mapName(id) { return id === 'random' ? '🎲 무작위' : (MAPS[id] ? MAPS[id].icon + ' ' + MAPS[id].name : ''); }
