/* 맵 데이터
 *  rooms      : 방 모양 목록. 한 방이 모양 여러 개로 이루어질 수 있다(같은 id)
 *               R(x,y,w,h,둥근정도) 둥근 사각형 · C(중심x,중심y,반지름) 원 · E(중심x,중심y,가로반지름,세로반지름) 타원
 *  corridors  : 복도. PATH(굵기, [[x,y],[x,y]...]) 점들을 이은 굵은 선. CURVE() 로 휘어진 길을 만들 수 있다
 *  obstacles  : 방 안의 가구·기계 (지나갈 수 없음, 시야는 가리지 않음)
 *  stations   : 미션 장치, button: 긴급 버튼, stairs: 계단(to 로 연결), floorY: 이 y 아래는 2층
 *  vents      : 환풍구(links 로 연결), fixes: 방해 공작 수리 장치(lights a / comms a / oxygen a,b / reactor a,b)
 *  consoles   : cams, admin, vitals, cameras: 보안 카메라 4대
 * 좌표는 MAP_SCALE 을 곱하기 전 값이다.
 */
'use strict';

const R = (x, y, w, h, r) => ({ x, y, w, h, r: r == null ? 50 : r });
const C = (cx, cy, r) => ({ cx, cy, r });
const E = (cx, cy, rx, ry) => ({ cx, cy, rx, ry });
const box = (x, y, w, h) => ({ x, y, w, h });
function ROOM(id, name, tint, shapes) {
  return shapes.map((s, i) => Object.assign({ id, name, tint, sub: i > 0 }, s));
}
const PATH = (w, pts) => ({ w, pts });
// 세 점으로 휘어진 길 (2차 곡선을 점 n 개로)
function CURVE(w, a, b, c, n) {
  n = n || 10;
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    pts.push([u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]]);
  }
  return { w, pts };
}
// 원형으로 도는 복도
function RING(cx, cy, r, w, n) {
  n = n || 64;
  const pts = [];
  for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  return { w, pts, closed: true };
}

const MAPS = {};

/* 1. 우주탐사선: 둥근 엔진 두 개와 둥근 뱃머리가 달린 우주선, 휘어진 복도 */
MAPS.ship = {
  id: 'ship', name: '우주탐사선', icon: '🚀', event: 'meteor', bg: '#04060d', dots: '255,255,255',
  wall: '#6b7a99', wallIn: '#39445e', floor: '#20283a',
  w: 2600, h: 2500, floorY: 1780,
  rooms: [].concat(
    ROOM('hall', '중앙 홀', '#2d3542', [E(1260, 800, 300, 270)]),
    ROOM('bridge', '조종실', '#22344e', [R(2050, 600, 270, 400, 60), C(2380, 800, 130)]),
    ROOM('lab', '연구실', '#2e2c42', [R(980, 90, 420, 220, 50), R(1400, 90, 160, 330, 50)]),
    ROOM('med', '의무실', '#25393c', [R(520, 160, 320, 260, 60)]),
    ROOM('comms', '통신실', '#273244', [C(1910, 280, 172)]),
    ROOM('engine', '엔진실', '#3b302b', [R(80, 420, 360, 300, 60), C(70, 570, 75)]),
    ROOM('power', '전력실', '#3d3223', [R(80, 1000, 360, 300, 60), C(70, 1150, 75)]),
    ROOM('oxy', '산소실', '#243c30', [R(560, 1260, 300, 280, 60), C(920, 1400, 80)]),
    ROOM('storage', '창고', '#3c3728', [R(1080, 1300, 480, 260, 60), R(1180, 1220, 200, 130, 40)]),
    ROOM('deck', '전망대', '#26304a', [C(900, 2150, 230)]),
    ROOM('quarters', '승무원 숙소', '#3a2e3a', [R(1500, 1950, 420, 300, 60), R(1500, 2240, 200, 160, 50)]),
    ROOM('garden', '우주 온실', '#24402c', [E(2330, 2130, 200, 250)]),
  ),
  corridors: [
    CURVE(90, [1540, 805], [1850, 760], [2080, 790]),           // 홀 → 조종실
    PATH(90, [[645, 380], [640, 560], [630, 800], [650, 1050], [700, 1200], [705, 1300]]), // 왼쪽 세로길
    PATH(90, [[645, 805], [820, 800], [980, 800]]),             // 왼쪽 → 홀
    CURVE(90, [420, 600], [540, 640], [645, 610]),              // 엔진실 → 왼쪽 길
    CURVE(90, [420, 1140], [540, 1110], [660, 1140]),           // 전력실 → 왼쪽 길
    PATH(90, [[1255, 290], [1255, 420], [1260, 560]]),          // 연구실 → 홀
    CURVE(90, [1540, 300], [1650, 330], [1760, 280]),           // 연구실 → 통신실
    CURVE(90, [820, 245], [910, 210], [1000, 230]),             // 의무실 → 연구실
    CURVE(90, [1990, 420], [2000, 530], [2090, 640]),           // 통신실 → 조종실 뒷길
    PATH(90, [[2165, 990], [2175, 1200], [2100, 1380], [1900, 1410], [1540, 1410]]), // 조종실 → 창고 긴 길
    PATH(90, [[1265, 1060], [1270, 1160], [1280, 1250]]),       // 홀 → 창고
    CURVE(90, [920, 1400], [1000, 1440], [1100, 1420]),         // 산소실 → 창고
    CURVE(90, [1110, 2130], [1300, 2080], [1510, 2100]),        // 2층: 전망대 → 숙소
    CURVE(90, [1900, 2100], [2020, 2060], [2150, 2110]),        // 2층: 숙소 → 온실
  ],
  obstacles: [
    box(200, 500, 120, 140), box(200, 1080, 120, 140), box(1050, 150, 200, 40),
    box(640, 1320, 80, 80), box(1150, 1360, 80, 80), box(1450, 1450, 70, 70),
    box(860, 2110, 80, 80), box(2250, 2050, 150, 60),
  ],
  stairs: [
    { id: 'st1', x: 1440, y: 980, to: 'st2' },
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
    { id: 'c1', room: 'comms', name: '통신선 연결', type: 'wires', x: 1800, y: 210 },
    { id: 'c2', room: 'comms', name: '통신 암호 입력', type: 'code', x: 2010, y: 360 },
    { id: 'c3', room: 'comms', name: '데이터 내려받기', type: 'download', x: 2010, y: 200 },
    { id: 'f1', room: 'hall', name: '쓰레기 비우기', type: 'hold', x: 1080, y: 960 },
    { id: 'b1', room: 'bridge', name: '항로 좌표 입력', type: 'code', x: 2200, y: 640 },
    { id: 'b2', room: 'bridge', name: '점화 순서 누르기', type: 'sequence', x: 2250, y: 970 },
    { id: 'b3', room: 'bridge', name: '운석 부수기', type: 'meteor', x: 2450, y: 800 },
    { id: 'o1', room: 'oxy', name: '산소 필터 청소', type: 'hold', x: 800, y: 1500 },
    { id: 's1', room: 'storage', name: '화물 번호 정리', type: 'sequence', x: 1500, y: 1340 },
    { id: 's2', room: 'storage', name: '화물 전선 연결', type: 'wires', x: 1120, y: 1520 },
    { id: 'u1', room: 'deck', name: '별자리 순서 맞추기', type: 'sequence', x: 720, y: 2150 },
    { id: 'u2', room: 'quarters', name: '침대 정리하기', type: 'hold', x: 1560, y: 1990 },
    { id: 'u3', room: 'garden', name: '화분에 물 주기', type: 'hold', x: 2230, y: 1980 },
    { id: 'u4', room: 'garden', name: '씨앗 심기', type: 'wires', x: 2440, y: 2150 },
  ],
  button: { x: 1260, y: 800 },
  vents: [
    { id: 'v1', room: 'engine', x: 110, y: 460, links: ['v2', 'v3'] },
    { id: 'v2', room: 'med', x: 790, y: 200, links: ['v1', 'v3'] },
    { id: 'v3', room: 'oxy', x: 930, y: 1420, links: ['v1', 'v2'] },
    { id: 'v4', room: 'lab', x: 1510, y: 130, links: ['v5', 'v6'] },
    { id: 'v5', room: 'hall', x: 1090, y: 640, links: ['v4', 'v6'] },
    { id: 'v6', room: 'storage', x: 1300, y: 1530, links: ['v4', 'v5'] },
    { id: 'v7', room: 'comms', x: 1800, y: 370, links: ['v8', 'v9'] },
    { id: 'v8', room: 'bridge', x: 2100, y: 640, links: ['v7', 'v9'] },
    { id: 'v9', room: 'power', x: 260, y: 1270, links: ['v7', 'v8'] },
  ],
  fixes: [
    { id: 'lights', part: 'a', room: 'power', x: 390, y: 1260, name: '전기 스위치' },
    { id: 'comms', part: 'a', room: 'comms', x: 1910, y: 140, name: '통신 안테나' },
    { id: 'oxygen', part: 'a', room: 'oxy', x: 610, y: 1500, name: '산소 키패드' },
    { id: 'oxygen', part: 'b', room: 'bridge', x: 2360, y: 700, name: '산소 키패드' },
    { id: 'reactor', part: 'a', room: 'engine', x: 390, y: 670, name: '엔진 손 스캐너' },
    { id: 'reactor', part: 'b', room: 'power', x: 120, y: 1050, name: '엔진 손 스캐너' },
  ],
  consoles: [
    { id: 'cams', room: 'bridge', x: 2100, y: 960, name: '보안 카메라' },
    { id: 'admin', room: 'hall', x: 1440, y: 640, name: '승무원 위치판' },
    { id: 'vitals', room: 'med', x: 580, y: 370, name: '생체 신호' },
  ],
  cameras: [
    { name: '홀 서쪽 복도', x: 820, y: 800 },
    { name: '홀 동쪽 복도', x: 1800, y: 785 },
    { name: '왼쪽 세로길', x: 640, y: 1000 },
    { name: '조종실 뒷길', x: 2010, y: 540 },
  ],
};

/* 2. 해저 연구기지: 둥근 돔들을 휘어진 관 모양 통로로 이은 바닷속 기지 */
MAPS.sea = {
  id: 'sea', name: '해저 연구기지', icon: '🐠', event: 'current', bg: '#021019', dots: '120,200,255',
  wall: '#4f8fa8', wallIn: '#1f4a5c', floor: '#163240',
  w: 2700, h: 2400, floorY: 1780,
  rooms: [].concat(
    ROOM('hall', '중앙 광장', '#1f3c46', [C(1400, 850, 270)]),
    ROOM('dock', '잠수정 도크', '#1d3a4a', [R(100, 700, 380, 320, 70)]),
    ROOM('lab', '해양 연구실', '#21364f', [C(650, 330, 180)]),
    ROOM('mess', '식당', '#3a3426', [E(1400, 250, 210, 150)]),
    ROOM('comms', '통신탑', '#24304a', [R(2050, 90, 200, 390, 80)]),
    ROOM('tank', '대형 수족관', '#123f52', [C(2350, 850, 240)]),
    ROOM('med', '의무실', '#23403e', [C(650, 1380, 180)]),
    ROOM('power', '발전실', '#3d3324', [R(1180, 1300, 440, 240, 60), C(1700, 1460, 90)]),
    ROOM('oxy', '산소 공급실', '#1f4234', [E(2150, 1420, 190, 150)]),
    ROOM('dome', '관측 돔', '#1c3550', [C(1400, 2150, 230)]),
    ROOM('dorm', '연구원 숙소', '#33304a', [R(500, 1950, 420, 320, 70)]),
    ROOM('scope', '잠망경실', '#1d4040', [E(2290, 2100, 200, 160)]),
  ),
  corridors: [
    PATH(95, [[460, 850], [700, 830], [900, 870], [1140, 850]]),   // 도크 → 광장 (물결)
    CURVE(95, [1660, 850], [1890, 790], [2120, 850]),             // 광장 → 수족관
    PATH(95, [[1400, 390], [1390, 480], [1400, 600]]),            // 식당 → 광장
    PATH(95, [[1400, 1110], [1410, 1200], [1400, 1310]]),         // 광장 → 발전실
    CURVE(95, [810, 290], [1000, 190], [1200, 240]),              // 연구실 → 식당
    CURVE(95, [1600, 240], [1830, 180], [2060, 250]),             // 식당 → 통신탑
    CURVE(95, [2150, 470], [2170, 590], [2290, 640]),             // 통신탑 → 수족관
    CURVE(95, [600, 500], [440, 560], [400, 720]),                // 연구실 → 도크
    CURVE(95, [400, 1000], [440, 1170], [590, 1230]),             // 도크 → 의무실
    CURVE(95, [820, 1390], [1000, 1440], [1190, 1400]),           // 의무실 → 발전실
    CURVE(95, [1780, 1450], [1880, 1400], [1970, 1420]),          // 발전실 → 산소 공급실
    CURVE(95, [2300, 1080], [2290, 1210], [2190, 1280]),          // 수족관 → 산소 공급실
    CURVE(95, [900, 2110], [1050, 2190], [1180, 2150]),           // 2층: 숙소 → 관측 돔
    CURVE(95, [1620, 2150], [1860, 2080], [2100, 2100]),          // 2층: 관측 돔 → 잠망경실
  ],
  obstacles: [
    box(2290, 790, 120, 120), box(150, 860, 200, 90), box(1340, 230, 120, 60),
    box(600, 220, 120, 40), box(1450, 1420, 100, 80), box(1360, 2110, 80, 80), box(560, 2050, 160, 60),
  ],
  stairs: [
    { id: 'st1', x: 1580, y: 910, to: 'st2' },
    { id: 'st2', x: 1400, y: 1990, to: 'st1' },
    { id: 'st3', x: 430, y: 860, to: 'st4' },
    { id: 'st4', x: 560, y: 2220, to: 'st3' },
  ],
  stations: [
    { id: 'd1', room: 'dock', name: '잠수정 연료 넣기', type: 'hold', x: 150, y: 750 },
    { id: 'd2', room: 'dock', name: '도크 전선 연결', type: 'wires', x: 420, y: 970 },
    { id: 'l1', room: 'lab', name: '해초 샘플 기억', type: 'simon', x: 510, y: 330 },
    { id: 'l2', room: 'lab', name: '현미경 초점 맞추기', type: 'slider', x: 790, y: 330 },
    { id: 'm1', room: 'mess', name: '식판 번호 정리', type: 'sequence', x: 1250, y: 250 },
    { id: 'm2', room: 'mess', name: '음식 데우기', type: 'hold', x: 1550, y: 250 },
    { id: 'c1', room: 'comms', name: '안테나 선 연결', type: 'wires', x: 2100, y: 210 },
    { id: 'c2', room: 'comms', name: '통신 암호 입력', type: 'code', x: 2200, y: 420 },
    { id: 'h1', room: 'hall', name: '쓰레기 비우기', type: 'hold', x: 1190, y: 950 },
    { id: 'h2', room: 'hall', name: '탐사 자료 올리기', type: 'download', x: 1610, y: 750 },
    { id: 't1', room: 'tank', name: '물고기 먹이 순서', type: 'sequence', x: 2170, y: 760 },
    { id: 't2', room: 'tank', name: '수질 맞추기', type: 'slider', x: 2530, y: 940 },
    { id: 't3', room: 'tank', name: '해파리 쫓아내기', type: 'meteor', x: 2350, y: 1040 },
    { id: 'e1', room: 'med', name: '체온 조절', type: 'slider', x: 510, y: 1380 },
    { id: 'e2', room: 'med', name: '약품 순서 정리', type: 'sequence', x: 710, y: 1500 },
    { id: 'p1', room: 'power', name: '전력 분배', type: 'slider', x: 1230, y: 1490 },
    { id: 'p2', room: 'power', name: '배터리 패턴', type: 'simon', x: 1570, y: 1350 },
    { id: 'o1', room: 'oxy', name: '산소 필터 청소', type: 'hold', x: 2020, y: 1420 },
    { id: 'u1', room: 'dome', name: '별 관측 기록', type: 'sequence', x: 1230, y: 2150 },
    { id: 'u2', room: 'dorm', name: '침낭 정리하기', type: 'hold', x: 870, y: 2000 },
    { id: 'u3', room: 'scope', name: '잠망경 초점 맞추기', type: 'slider', x: 2410, y: 2040 },
    { id: 'u4', room: 'scope', name: '심해 사진 내려받기', type: 'download', x: 2410, y: 2170 },
  ],
  button: { x: 1400, y: 850 },
  vents: [
    { id: 'v1', room: 'dock', x: 150, y: 980, links: ['v2', 'v3'] },
    { id: 'v2', room: 'lab', x: 720, y: 440, links: ['v1', 'v3'] },
    { id: 'v3', room: 'med', x: 580, y: 1490, links: ['v1', 'v2'] },
    { id: 'v4', room: 'mess', x: 1490, y: 350, links: ['v5', 'v6'] },
    { id: 'v5', room: 'hall', x: 1190, y: 750, links: ['v4', 'v6'] },
    { id: 'v6', room: 'power', x: 1715, y: 1495, links: ['v4', 'v5'] },
    { id: 'v7', room: 'comms', x: 2100, y: 420, links: ['v8', 'v9'] },
    { id: 'v8', room: 'tank', x: 2430, y: 660, links: ['v7', 'v9'] },
    { id: 'v9', room: 'oxy', x: 2150, y: 1520, links: ['v7', 'v8'] },
  ],
  fixes: [
    { id: 'lights', part: 'a', room: 'power', x: 1230, y: 1350, name: '전기 스위치' },
    { id: 'comms', part: 'a', room: 'comms', x: 2150, y: 140, name: '통신 안테나' },
    { id: 'oxygen', part: 'a', room: 'oxy', x: 2280, y: 1420, name: '산소 키패드' },
    { id: 'oxygen', part: 'b', room: 'dock', x: 420, y: 750, name: '산소 키패드' },
    { id: 'reactor', part: 'a', room: 'tank', x: 2170, y: 940, name: '냉각기 손 스캐너' },
    { id: 'reactor', part: 'b', room: 'tank', x: 2530, y: 760, name: '냉각기 손 스캐너' },
  ],
  consoles: [
    { id: 'cams', room: 'comms', x: 2200, y: 230, name: '보안 카메라' },
    { id: 'admin', room: 'mess', x: 1300, y: 150, name: '승무원 위치판' },
    { id: 'vitals', room: 'med', x: 790, y: 1420, name: '생체 신호' },
  ],
  cameras: [
    { name: '서쪽 통로', x: 800, y: 850 },
    { name: '동쪽 통로', x: 1890, y: 815 },
    { name: '남쪽 통로', x: 1000, y: 1425 },
    { name: '북쪽 통로', x: 1830, y: 205 },
  ],
};

/* 3. 얼음 행성 기지: 중앙 돔을 둥근 순환로가 감싸고, 사방으로 방이 뻗은 기지 */
MAPS.ice = {
  id: 'ice', name: '얼음 행성 기지', icon: '❄️', event: 'blizzard', bg: '#0a1222', dots: '220,235,255',
  wall: '#a9c4dd', wallIn: '#4d6680', floor: '#2a3a52',
  w: 2600, h: 2800, floorY: 2080,
  rooms: [].concat(
    ROOM('hall', '중앙 돔', '#2e4058', [C(1300, 1000, 300)]),
    ROOM('comms', '안테나실', '#2c3350', [E(1300, 130, 220, 100)]),
    ROOM('lab', '얼음 연구실', '#2a3e5a', [R(2050, 100, 420, 300, 70)]),
    ROOM('engine', '엔진실', '#40342e', [C(2300, 1000, 220)]),
    ROOM('power', '발전기실', '#44392a', [R(2050, 1600, 420, 300, 70)]),
    ROOM('oxy', '산소실', '#2a4638', [E(1300, 1870, 220, 100)]),
    ROOM('med', '의무실', '#2a4448', [R(130, 1600, 420, 300, 70)]),
    ROOM('storage', '창고', '#3c3a33', [C(300, 1000, 220)]),
    ROOM('garage', '설상차 차고', '#33384a', [R(130, 100, 420, 300, 70)]),
    ROOM('tower', '관제탑', '#2a3a5e', [C(1300, 2450, 260)]),
    ROOM('heat', '난방실', '#4a3326', [R(250, 2280, 440, 320, 70)]),
    ROOM('snow', '눈 관측소', '#2c4256', [E(2150, 2440, 240, 180)]),
  ),
  corridors: [
    RING(1300, 1000, 650, 100, 72),                                 // 둥근 순환로
    PATH(95, [[1300, 700], [1300, 350]]),                            // 돔 ↔ 순환로 (4방향)
    PATH(95, [[1300, 1300], [1300, 1650]]),
    PATH(95, [[1000, 1000], [650, 1000]]),
    PATH(95, [[1600, 1000], [1950, 1000]]),
    PATH(95, [[1300, 350], [1300, 210]]),                            // 순환로 → 바깥 방
    CURVE(95, [1760, 540], [1900, 380], [2080, 340]),
    PATH(95, [[1950, 1000], [2100, 1000]]),
    CURVE(95, [1760, 1460], [1900, 1620], [2080, 1660]),
    PATH(95, [[1300, 1650], [1300, 1790]]),
    CURVE(95, [840, 1460], [700, 1620], [520, 1660]),
    PATH(95, [[650, 1000], [500, 1000]]),
    CURVE(95, [840, 540], [700, 380], [520, 340]),
    CURVE(95, [680, 2440], [860, 2490], [1050, 2450]),               // 2층: 난방실 → 관제탑
    CURVE(95, [1550, 2450], [1750, 2390], [1920, 2440]),             // 2층: 관제탑 → 눈 관측소
  ],
  obstacles: [
    box(170, 130, 180, 100), box(2260, 920, 140, 160), box(150, 880, 80, 80),
    box(2230, 230, 80, 80), box(1260, 2410, 80, 80), box(400, 2350, 120, 120),
  ],
  stairs: [
    { id: 'st1', x: 1300, y: 1230, to: 'st2' },
    { id: 'st2', x: 1300, y: 2250, to: 'st1' },
    { id: 'st3', x: 330, y: 260, to: 'st4' },
    { id: 'st4', x: 330, y: 2540, to: 'st3' },
  ],
  stations: [
    { id: 'g1', room: 'garage', name: '설상차 연료 넣기', type: 'hold', x: 480, y: 150 },
    { id: 'g2', room: 'garage', name: '바퀴 체인 연결', type: 'wires', x: 480, y: 340 },
    { id: 'c1', room: 'comms', name: '안테나 암호 입력', type: 'code', x: 1140, y: 130 },
    { id: 'c2', room: 'comms', name: '위성 자료 내려받기', type: 'download', x: 1460, y: 130 },
    { id: 'i1', room: 'lab', name: '얼음 샘플 기억', type: 'simon', x: 2140, y: 160 },
    { id: 'i2', room: 'lab', name: '현미경 초점 맞추기', type: 'slider', x: 2400, y: 160 },
    { id: 's1', room: 'storage', name: '화물 번호 정리', type: 'sequence', x: 400, y: 860 },
    { id: 's2', room: 'storage', name: '눈덩이 부수기', type: 'meteor', x: 200, y: 1140 },
    { id: 'h1', room: 'hall', name: '눈 치우기', type: 'hold', x: 1090, y: 1120 },
    { id: 'h2', room: 'hall', name: '탐사 자료 올리기', type: 'download', x: 1510, y: 880 },
    { id: 'e1', room: 'engine', name: '엔진 전선 연결', type: 'wires', x: 2430, y: 870 },
    { id: 'e2', room: 'engine', name: '점화 순서 누르기', type: 'sequence', x: 2430, y: 1130 },
    { id: 'm1', room: 'med', name: '체온 조절', type: 'slider', x: 200, y: 1850 },
    { id: 'm2', room: 'med', name: '약품 순서 정리', type: 'sequence', x: 480, y: 1850 },
    { id: 'o1', room: 'oxy', name: '산소 필터 청소', type: 'hold', x: 1150, y: 1870 },
    { id: 'p1', room: 'power', name: '전력 분배', type: 'slider', x: 2120, y: 1850 },
    { id: 'p2', room: 'power', name: '배터리 패턴', type: 'simon', x: 2400, y: 1850 },
    { id: 'u1', room: 'tower', name: '레이더 순서 맞추기', type: 'sequence', x: 1100, y: 2450 },
    { id: 'u2', room: 'heat', name: '보일러 온도 조절', type: 'slider', x: 620, y: 2330 },
    { id: 'u3', room: 'snow', name: '눈 결정 기억하기', type: 'simon', x: 2290, y: 2350 },
    { id: 'u4', room: 'snow', name: '기상 자료 내려받기', type: 'download', x: 2290, y: 2530 },
  ],
  button: { x: 1300, y: 1000 },
  vents: [
    { id: 'v1', room: 'garage', x: 200, y: 340, links: ['v2', 'v3'] },
    { id: 'v2', room: 'storage', x: 400, y: 1140, links: ['v1', 'v3'] },
    { id: 'v3', room: 'med', x: 450, y: 1650, links: ['v1', 'v2'] },
    { id: 'v4', room: 'lab', x: 2400, y: 330, links: ['v5', 'v6'] },
    { id: 'v5', room: 'engine', x: 2300, y: 1180, links: ['v4', 'v6'] },
    { id: 'v6', room: 'power', x: 2400, y: 1650, links: ['v4', 'v5'] },
    { id: 'v7', room: 'comms', x: 1390, y: 190, links: ['v8', 'v9'] },
    { id: 'v8', room: 'hall', x: 1090, y: 880, links: ['v7', 'v9'] },
    { id: 'v9', room: 'oxy', x: 1300, y: 1930, links: ['v7', 'v8'] },
  ],
  fixes: [
    { id: 'lights', part: 'a', room: 'power', x: 2120, y: 1660, name: '전기 스위치' },
    { id: 'comms', part: 'a', room: 'comms', x: 1300, y: 70, name: '통신 안테나' },
    { id: 'oxygen', part: 'a', room: 'oxy', x: 1450, y: 1870, name: '산소 키패드' },
    { id: 'oxygen', part: 'b', room: 'lab', x: 2270, y: 360, name: '산소 키패드' },
    { id: 'reactor', part: 'a', room: 'engine', x: 2170, y: 870, name: '엔진 손 스캐너' },
    { id: 'reactor', part: 'b', room: 'engine', x: 2170, y: 1130, name: '엔진 손 스캐너' },
  ],
  consoles: [
    { id: 'cams', room: 'garage', x: 200, y: 260, name: '보안 카메라' },
    { id: 'admin', room: 'hall', x: 1510, y: 1120, name: '승무원 위치판' },
    { id: 'vitals', room: 'med', x: 200, y: 1660, name: '생체 신호' },
  ],
  cameras: [
    { name: '북쪽 순환로', x: 1300, y: 350 },
    { name: '남쪽 순환로', x: 1300, y: 1650 },
    { name: '서쪽 순환로', x: 650, y: 1000 },
    { name: '동쪽 순환로', x: 1950, y: 1000 },
  ],
};

const MAP_IDS = ['ship', 'sea', 'ice'];

// 복도가 방으로 들어가는 곳마다 잠글 수 있는 문을 만든다
function computeDoors(m) {
  const doors = [], T = 18;
  const roomOf = (x, y) => m.rooms.find(s => shapeHas(s, x, y));
  m.corridors.forEach(c => {
    if (c.closed) return;
    [false, true].forEach(rev => {
      const pts = rev ? c.pts.slice().reverse() : c.pts;
      const start = roomOf(pts[0][0], pts[0][1]);
      if (!start) return;
      const inRoom = (x, y) => m.rooms.some(s => s.id === start.id && shapeHas(s, x, y));
      // 끝점에서 길을 따라가다 방을 벗어나는 곳 찾기
      for (let i = 0; i < pts.length - 1; i++) {
        const ax = pts[i][0], ay = pts[i][1], bx = pts[i + 1][0], by = pts[i + 1][1];
        const L = Math.hypot(bx - ax, by - ay);
        for (let d = 0; d <= L; d += 4) {
          const x = ax + (bx - ax) * d / L, y = ay + (by - ay) * d / L;
          if (!inRoom(x, y)) {
            const half = c.w / 2 + 6;
            if (Math.abs(bx - ax) > Math.abs(by - ay)) doors.push({ room: start.id, x: x - T / 2, y: y - half, w: T, h: half * 2 });
            else doors.push({ room: start.id, x: x - half, y: y - T / 2, w: half * 2, h: T });
            return;
          }
        }
      }
    });
  });
  return doors;
}

// 맵 크기 배율: 이 숫자를 키우면 모든 맵이 그만큼 넓어진다
const MAP_SCALE = 1.4;
function scaleMap(m, k) {
  const S = v => Math.round(v * k);
  m.w = S(m.w); m.h = S(m.h);
  if (m.floorY) m.floorY = S(m.floorY);
  m.rooms.forEach(s => { ['x', 'y', 'w', 'h', 'r', 'cx', 'cy', 'rx', 'ry'].forEach(f => { if (s[f] != null) s[f] = S(s[f]); }); });
  m.corridors.forEach(c => { c.w = S(c.w); c.pts = c.pts.map(p => [S(p[0]), S(p[1])]); });
  m.obstacles.forEach(r => { r.x = S(r.x); r.y = S(r.y); r.w = S(r.w); r.h = S(r.h); });
  [m.button].concat(m.stations, m.vents, m.fixes, m.consoles, m.cameras, m.stairs).forEach(p => { p.x = S(p.x); p.y = S(p.y); });
}
MAP_IDS.forEach(id => {
  const m = MAPS[id];
  m.obstacles = m.obstacles || [];
  m.stairs = m.stairs || [];
  // 긴급 버튼이 놓인 탁자도 지나갈 수 없는 가구
  m.obstacles.push(box(m.button.x - 50, m.button.y - 50, 100, 100));
  scaleMap(m, MAP_SCALE);
  buildGrid(m);
  m.doors = computeDoors(m);
  // 방 이름표 자리: 방마다 가장 큰 모양
  const best = {};
  m.rooms.forEach(s => {
    const b = shapeBox(s);
    if (!best[s.id] || b.w * b.h > best[s.id].w * best[s.id].h) best[s.id] = Object.assign({ id: s.id, name: s.name }, b);
  });
  m.labels = Object.values(best);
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
