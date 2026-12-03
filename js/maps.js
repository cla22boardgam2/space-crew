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

/* 4. 화산 탐사기지: 가운데 용암 호수 위로 십자 다리가 놓인 기지 */
MAPS.volcano = {
  id: 'volcano', name: '화산 탐사기지', icon: '🌋', event: 'meteor', bg: '#140805', dots: '255,140,60',
  wall: '#a0705a', wallIn: '#4a2c22', floor: '#2e211d',
  w: 2600, h: 2600, floorY: 1900,
  evSkin: {
    name: '화산 분출', icon: '🌋',
    warn: '🌋 화산 분출! {room}에 {sec}초 뒤 용암이 흘러들어요! 방에 있으면 탈락하니 빨리 나가세요!',
    lock: '🔥 {room} 용암 때문에 출입 통제 중 ({sec}초)',
    kill: '🌋 용암에 휩쓸려 탈락했어요!',
    fall: '🪨', hit: '🔥', warnRgb: '255,90,0', hitRgb: '255,50,0',
  },
  decor: [
    Object.assign(E(1300, 1050, 380, 310), { color: 'rgba(255,80,0,.18)' }),
    Object.assign(E(1300, 1050, 330, 260), { color: '#b33a0a' }),
    Object.assign(E(1300, 1050, 250, 190), { color: '#e8590c' }),
    Object.assign(E(1250, 1000, 120, 80), { color: '#ffa94d' }),
    Object.assign(C(780, 1250, 70), { color: '#b33a0a' }),
    Object.assign(C(1850, 620, 60), { color: '#b33a0a' }),
  ],
  rooms: [].concat(
    ROOM('hall', '지휘 본부', '#3a2a26', [C(1300, 330, 230)]),
    ROOM('drill', '시추실', '#3d3024', [R(150, 200, 400, 300, 60)]),
    ROOM('lab', '암석 연구실', '#2e2a3a', [C(330, 900, 200)]),
    ROOM('med', '의무실', '#263a38', [R(150, 1350, 400, 280, 60)]),
    ROOM('comms', '통신실', '#28304a', [R(2050, 200, 400, 300, 60)]),
    ROOM('power', '지열 발전소', '#45301f', [C(2270, 900, 220)]),
    ROOM('cool', '냉각실', '#213a44', [R(2050, 1350, 400, 280, 60)]),
    ROOM('storage', '장비 창고', '#3a3528', [E(1300, 1650, 260, 140)]),
    ROOM('crater', '분화구 관측소', '#3a2722', [C(700, 2250, 220)]),
    ROOM('spa', '온천 휴게실', '#22384a', [E(1300, 2250, 240, 170)]),
    ROOM('mine', '광물 보관소', '#33304a', [R(1750, 2100, 450, 300, 60)]),
  ),
  corridors: [
    CURVE(95, [1080, 330], [800, 280], [540, 330]),               // 본부 → 시추실
    CURVE(95, [1520, 330], [1800, 280], [2060, 330]),             // 본부 → 통신실
    PATH(95, [[350, 490], [340, 720]]),                           // 시추실 → 연구실
    PATH(95, [[330, 1090], [340, 1360]]),                         // 연구실 → 의무실
    PATH(95, [[2250, 490], [2265, 690]]),                         // 통신실 → 발전소
    PATH(95, [[2265, 1110], [2250, 1360]]),                       // 발전소 → 냉각실
    CURVE(95, [540, 1500], [800, 1620], [1060, 1640]),            // 의무실 → 창고
    CURVE(95, [2060, 1500], [1800, 1620], [1540, 1640]),          // 냉각실 → 창고
    PATH(90, [[1300, 550], [1300, 1530]]),                        // 용암 위 세로 다리
    PATH(90, [[500, 930], [2080, 930]]),                          // 용암 위 가로 다리
    PATH(95, [[900, 2250], [1080, 2250]]),                        // 2층: 관측소 → 온천
    PATH(95, [[1530, 2250], [1760, 2250]]),                       // 2층: 온천 → 보관소
  ],
  obstacles: [
    box(300, 300, 120, 90), box(2200, 860, 140, 90), box(1240, 1610, 120, 70),
    box(650, 2190, 100, 100), box(1800, 2140, 140, 70),
  ],
  stairs: [
    { id: 'st1', x: 1170, y: 1730, to: 'st2' },
    { id: 'st2', x: 1300, y: 2130, to: 'st1' },
    { id: 'st3', x: 250, y: 1580, to: 'st4' },
    { id: 'st4', x: 600, y: 2380, to: 'st3' },
    { id: 'st5', x: 2350, y: 1580, to: 'st6' },
    { id: 'st6', x: 2100, y: 2350, to: 'st5' },
  ],
  stations: [
    { id: 'd1', room: 'drill', name: '드릴 연료 넣기', type: 'hold', x: 190, y: 250 },
    { id: 'd2', room: 'drill', name: '드릴 전선 연결', type: 'wires', x: 200, y: 450 },
    { id: 'l1', room: 'lab', name: '암석 샘플 기억', type: 'simon', x: 250, y: 780 },
    { id: 'l2', room: 'lab', name: '현미경 초점 맞추기', type: 'slider', x: 220, y: 1000 },
    { id: 'm1', room: 'med', name: '체온 조절', type: 'slider', x: 200, y: 1400 },
    { id: 'm2', room: 'med', name: '약품 순서 정리', type: 'sequence', x: 480, y: 1580 },
    { id: 'h1', room: 'hall', name: '탐사 자료 올리기', type: 'download', x: 1160, y: 200 },
    { id: 'h2', room: 'hall', name: '쓰레기 비우기', type: 'hold', x: 1440, y: 460 },
    { id: 'c1', room: 'comms', name: '통신 암호 입력', type: 'code', x: 2100, y: 250 },
    { id: 'c2', room: 'comms', name: '위성 자료 내려받기', type: 'download', x: 2400, y: 450 },
    { id: 'p1', room: 'power', name: '지열 전력 분배', type: 'slider', x: 2400, y: 780 },
    { id: 'p2', room: 'power', name: '증기 밸브 순서', type: 'sequence', x: 2400, y: 1030 },
    { id: 'p3', room: 'power', name: '화산탄 부수기', type: 'meteor', x: 2140, y: 1030 },
    { id: 'o1', room: 'cool', name: '냉각수 필터 청소', type: 'hold', x: 2100, y: 1580 },
    { id: 'o2', room: 'cool', name: '냉각 전선 연결', type: 'wires', x: 2400, y: 1400 },
    { id: 's1', room: 'storage', name: '장비 번호 정리', type: 'sequence', x: 1180, y: 1560 },
    { id: 's2', room: 'storage', name: '용암 온도 재기', type: 'slider', x: 1480, y: 1650 },
    { id: 'u1', room: 'crater', name: '분화구 사진 찍기', type: 'download', x: 560, y: 2160 },
    { id: 'u2', room: 'spa', name: '온천 물 데우기', type: 'hold', x: 1450, y: 2300 },
    { id: 'u3', room: 'mine', name: '보석 패턴 기억', type: 'simon', x: 2150, y: 2150 },
    { id: 'u4', room: 'mine', name: '광석 무게 맞추기', type: 'slider', x: 1800, y: 2350 },
  ],
  button: { x: 1300, y: 330 },
  vents: [
    { id: 'v1', room: 'drill', x: 500, y: 460, links: ['v2', 'v3'] },
    { id: 'v2', room: 'lab', x: 430, y: 1000, links: ['v1', 'v3'] },
    { id: 'v3', room: 'med', x: 500, y: 1400, links: ['v1', 'v2'] },
    { id: 'v4', room: 'comms', x: 2100, y: 450, links: ['v5', 'v6'] },
    { id: 'v5', room: 'power', x: 2270, y: 720, links: ['v4', 'v6'] },
    { id: 'v6', room: 'cool', x: 2230, y: 1560, links: ['v4', 'v5'] },
    { id: 'v7', room: 'hall', x: 1160, y: 460, links: ['v8'] },
    { id: 'v8', room: 'storage', x: 1420, y: 1730, links: ['v7'] },
  ],
  fixes: [
    { id: 'lights', part: 'a', room: 'power', x: 2150, y: 790, name: '전기 스위치' },
    { id: 'comms', part: 'a', room: 'comms', x: 2250, y: 230, name: '통신 안테나' },
    { id: 'oxygen', part: 'a', room: 'cool', x: 2250, y: 1380, name: '산소 키패드' },
    { id: 'oxygen', part: 'b', room: 'hall', x: 1440, y: 200, name: '산소 키패드' },
    { id: 'reactor', part: 'a', room: 'drill', x: 500, y: 250, name: '지열 손 스캐너' },
    { id: 'reactor', part: 'b', room: 'lab', x: 430, y: 800, name: '지열 손 스캐너' },
  ],
  consoles: [
    { id: 'cams', room: 'comms', x: 2400, y: 260, name: '보안 카메라' },
    { id: 'admin', room: 'hall', x: 1160, y: 330, name: '대원 위치판' },
    { id: 'vitals', room: 'med', x: 350, y: 1400, name: '생체 신호' },
  ],
  cameras: [
    { name: '서쪽 길', x: 800, y: 295 },
    { name: '동쪽 길', x: 1800, y: 295 },
    { name: '용암 다리 한가운데', x: 1300, y: 930 },
    { name: '남쪽 길', x: 800, y: 1595 },
  ],
};

/* 5. 정글 유적 탐사대: 강이 섬을 가르고, 다리 세 개로 건너는 정글 */
MAPS.jungle = {
  id: 'jungle', name: '정글 유적 탐사대', icon: '🌴', event: 'current', bg: '#06140a', dots: '200,255,120', roundDots: true,
  wall: '#6f9a5a', wallIn: '#2f4a28', floor: '#283224',
  w: 2800, h: 2500, floorY: 1850,
  evSkin: {
    name: '급류', icon: '🌊',
    text: '🌊 강물이 불어났어요! 화살표가 있는 길에서 몸이 떠밀려요 ({sec}초)',
    rgb: '60,170,255', arrow: '200,240,255',
  },
  decor: [
    Object.assign(PATH(330, [[1420, -40], [1350, 300], [1450, 600], [1360, 900], [1440, 1200], [1380, 1500], [1420, 1790]]), { color: '#0e3d5e' }),
    Object.assign(PATH(240, [[1420, -40], [1350, 300], [1450, 600], [1360, 900], [1440, 1200], [1380, 1500], [1420, 1790]]), { color: '#1b6fa8' }),
    Object.assign(PATH(60, [[1410, -40], [1345, 300], [1440, 600], [1355, 900], [1430, 1200], [1375, 1500], [1415, 1790]]), { color: 'rgba(140,210,255,.45)' }),
  ],
  rooms: [].concat(
    ROOM('camp', '베이스캠프', '#2f3a24', [E(700, 800, 280, 220)]),
    ROOM('tent', '의무 텐트', '#26403a', [C(350, 300, 170)]),
    ROOM('kitchen', '야외 주방', '#3d3424', [R(800, 120, 380, 240, 60)]),
    ROOM('store', '보급 창고', '#3a3428', [R(150, 1300, 400, 280, 60)]),
    ROOM('radio', '무전실', '#28324a', [C(950, 1450, 170)]),
    ROOM('lab', '식물 연구소', '#244030', [R(1750, 100, 400, 260, 60)]),
    ROOM('falls', '폭포 발전소', '#1f3a48', [C(2450, 250, 180)]),
    ROOM('temple', '고대 신전', '#45402a', [R(1800, 600, 500, 420, 40)]),
    ROOM('well', '옛 우물', '#20403a', [C(2450, 1350, 170)]),
    ROOM('ruins', '무너진 탑', '#3a3530', [E(1950, 1450, 220, 160)]),
    ROOM('tree', '나무 위 집', '#3a3220', [C(700, 2150, 200)]),
    ROOM('cave', '박쥐 동굴', '#2a2838', [E(1400, 2150, 230, 170)]),
    ROOM('altar', '비밀 제단', '#402a30', [C(2100, 2150, 200)]),
  ),
  corridors: [
    PATH(90, [[1170, 240], [1760, 230]]),                         // 북쪽 다리
    PATH(90, [[970, 800], [1810, 810]]),                          // 가운데 다리
    PATH(90, [[1110, 1450], [1740, 1450]]),                       // 남쪽 다리
    CURVE(95, [430, 430], [500, 600], [520, 650]),                // 텐트 → 캠프
    CURVE(95, [510, 260], [650, 200], [810, 220]),                // 텐트 → 주방
    PATH(95, [[900, 350], [760, 610]]),                           // 주방 → 캠프
    CURVE(95, [520, 960], [380, 1100], [350, 1310]),              // 캠프 → 창고
    CURVE(95, [800, 1000], [900, 1150], [940, 1290]),             // 캠프 → 무전실
    PATH(95, [[540, 1450], [790, 1450]]),                         // 창고 → 무전실
    CURVE(95, [2140, 230], [2250, 170], [2290, 240]),             // 연구소 → 폭포
    PATH(95, [[1950, 350], [1960, 610]]),                         // 연구소 → 신전
    CURVE(95, [2430, 430], [2400, 520], [2280, 620]),             // 폭포 → 신전
    PATH(95, [[2000, 1010], [1980, 1300]]),                       // 신전 → 탑
    CURVE(95, [2290, 950], [2420, 1050], [2440, 1190]),           // 신전 → 우물
    PATH(95, [[2160, 1450], [2290, 1400]]),                       // 탑 → 우물
    CURVE(95, [890, 2150], [1030, 2080], [1180, 2140]),           // 2층: 나무 집 → 동굴
    CURVE(95, [1620, 2150], [1760, 2220], [1910, 2160]),          // 2층: 동굴 → 제단
  ],
  obstacles: [
    box(1900, 700, 50, 50), box(2150, 700, 50, 50), box(1900, 890, 50, 50), box(2150, 890, 50, 50),
    box(200, 1360, 140, 80), box(1360, 2110, 80, 80), box(640, 2090, 120, 60),
  ],
  stairs: [
    { id: 'st1', x: 700, y: 970, to: 'st2' },
    { id: 'st2', x: 700, y: 2000, to: 'st1' },
    { id: 'st3', x: 1850, y: 980, to: 'st4' },
    { id: 'st4', x: 2100, y: 2300, to: 'st3' },
  ],
  stations: [
    { id: 'h1', room: 'camp', name: '모닥불 지피기', type: 'hold', x: 480, y: 800 },
    { id: 'h2', room: 'camp', name: '탐사 일지 올리기', type: 'download', x: 880, y: 700 },
    { id: 't1', room: 'tent', name: '체온 조절', type: 'slider', x: 260, y: 220 },
    { id: 't2', room: 'tent', name: '약품 순서 정리', type: 'sequence', x: 300, y: 420 },
    { id: 'k1', room: 'kitchen', name: '과일 씻기', type: 'hold', x: 850, y: 170 },
    { id: 'k2', room: 'kitchen', name: '요리 순서 맞추기', type: 'sequence', x: 1120, y: 300 },
    { id: 's1', room: 'store', name: '보급품 번호 정리', type: 'sequence', x: 500, y: 1350 },
    { id: 's2', room: 'store', name: '손전등 전선 연결', type: 'wires', x: 200, y: 1530 },
    { id: 'r1', room: 'radio', name: '무전 암호 입력', type: 'code', x: 850, y: 1530 },
    { id: 'r2', room: 'radio', name: '구조 신호 보내기', type: 'download', x: 1050, y: 1370 },
    { id: 'l1', room: 'lab', name: '꽃가루 패턴 기억', type: 'simon', x: 1800, y: 150 },
    { id: 'l2', room: 'lab', name: '현미경 초점 맞추기', type: 'slider', x: 2100, y: 150 },
    { id: 'f1', room: 'falls', name: '물레방아 전선 연결', type: 'wires', x: 2550, y: 180 },
    { id: 'f2', room: 'falls', name: '수문 높이 맞추기', type: 'slider', x: 2450, y: 390 },
    { id: 'e1', room: 'temple', name: '벽화 순서 맞추기', type: 'sequence', x: 2050, y: 640 },
    { id: 'e2', room: 'temple', name: '석판 암호 풀기', type: 'code', x: 2050, y: 990 },
    { id: 'e3', room: 'temple', name: '굴러오는 돌 부수기', type: 'meteor', x: 2265, y: 810 },
    { id: 'w1', room: 'well', name: '물 길어 오기', type: 'hold', x: 2530, y: 1430 },
    { id: 'n1', room: 'ruins', name: '무너진 돌 정리', type: 'sequence', x: 1850, y: 1500 },
    { id: 'u1', room: 'tree', name: '새 둥지 정리', type: 'hold', x: 580, y: 2230 },
    { id: 'u2', room: 'cave', name: '보석 패턴 기억', type: 'simon', x: 1250, y: 2200 },
    { id: 'u3', room: 'cave', name: '동굴 지도 내려받기', type: 'download', x: 1550, y: 2100 },
    { id: 'u4', room: 'altar', name: '제단 불 켜기', type: 'wires', x: 2220, y: 2070 },
  ],
  button: { x: 700, y: 800 },
  vents: [
    { id: 'v1', room: 'tent', x: 420, y: 220, links: ['v2', 'v3'] },
    { id: 'v2', room: 'store', x: 380, y: 1540, links: ['v1', 'v3'] },
    { id: 'v3', room: 'radio', x: 950, y: 1580, links: ['v1', 'v2'] },
    { id: 'v4', room: 'lab', x: 2050, y: 320, links: ['v5', 'v6'] },
    { id: 'v5', room: 'well', x: 2380, y: 1260, links: ['v4', 'v6'] },
    { id: 'v6', room: 'falls', x: 2350, y: 160, links: ['v4', 'v5'] },
    { id: 'v7', room: 'camp', x: 560, y: 930, links: ['v8'] },
    { id: 'v8', room: 'ruins', x: 2050, y: 1530, links: ['v7'] },
  ],
  fixes: [
    { id: 'lights', part: 'a', room: 'falls', x: 2560, y: 320, name: '발전기 스위치' },
    { id: 'comms', part: 'a', room: 'radio', x: 1050, y: 1530, name: '무전 안테나' },
    { id: 'oxygen', part: 'a', room: 'well', x: 2340, y: 1400, name: '산소 키패드' },
    { id: 'oxygen', part: 'b', room: 'kitchen', x: 1000, y: 170, name: '산소 키패드' },
    { id: 'reactor', part: 'a', room: 'temple', x: 1840, y: 650, name: '신전 손 스캐너' },
    { id: 'reactor', part: 'b', room: 'ruins', x: 2050, y: 1400, name: '신전 손 스캐너' },
  ],
  consoles: [
    { id: 'cams', room: 'camp', x: 600, y: 670, name: '보안 카메라' },
    { id: 'admin', room: 'camp', x: 900, y: 880, name: '대원 위치판' },
    { id: 'vitals', room: 'tent', x: 440, y: 330, name: '생체 신호' },
  ],
  cameras: [
    { name: '북쪽 다리', x: 1450, y: 235 },
    { name: '가운데 다리', x: 1400, y: 805 },
    { name: '남쪽 다리', x: 1420, y: 1450 },
    { name: '신전 북쪽 길', x: 1955, y: 480 },
  ],
};

/* 6. 달 기지: 네모난 모듈을 곧은 통로로 이은 바둑판 모양 기지 */
MAPS.moon = {
  id: 'moon', name: '달 기지', icon: '🌕', event: 'blizzard', bg: '#07080c', dots: '255,255,255',
  wall: '#b8bcc8', wallIn: '#4c505e', floor: '#2b2e38',
  w: 2600, h: 2700, floorY: 2000,
  evSkin: {
    name: '태양 폭풍', icon: '🌞',
    text: '🌞 태양 폭풍! 눈이 부셔서 앞이 잘 안 보여요 ({sec}초)',
    veil: '255,180,80', flake: '255,220,150', streak: true,
  },
  decor: [
    Object.assign(C(1300, 520, 70), { color: 'rgba(150,155,170,.10)' }),
    Object.assign(C(800, 1320, 110), { color: 'rgba(150,155,170,.10)' }),
    Object.assign(C(1800, 1330, 90), { color: 'rgba(150,155,170,.10)' }),
    Object.assign(C(800, 640, 60), { color: 'rgba(150,155,170,.10)' }),
  ],
  rooms: [].concat(
    ROOM('dock', '착륙장', '#30343e', [C(400, 300, 200)]),
    ROOM('comms', '통신 안테나실', '#28304a', [R(1150, 150, 300, 300, 40)]),
    ROOM('lab', '월석 연구실', '#2e2c42', [R(2000, 150, 400, 300, 40)]),
    ROOM('power', '태양광 발전실', '#3d3624', [R(200, 850, 400, 300, 40)]),
    ROOM('hall', '중앙 사령부', '#2d3542', [C(1300, 1000, 250)]),
    ROOM('garage', '월면차 차고', '#33384a', [R(2000, 850, 400, 300, 40)]),
    ROOM('med', '의무실', '#25393c', [R(200, 1500, 400, 300, 40)]),
    ROOM('farm', '산소 농장', '#243c2c', [E(1300, 1650, 250, 150)]),
    ROOM('storage', '창고', '#3c3728', [R(2000, 1500, 400, 300, 40)]),
    ROOM('crater', '크레이터 관측소', '#2a2e44', [C(700, 2350, 230)]),
    ROOM('gym', '저중력 체육관', '#3a2e3a', [R(1150, 2200, 400, 300, 60)]),
    ROOM('dorm', '대원 숙소', '#33304a', [R(1850, 2200, 400, 300, 60)]),
  ),
  corridors: [
    PATH(95, [[590, 300], [1160, 300]]),                          // 착륙장 → 통신실
    PATH(95, [[400, 490], [400, 860]]),                           // 착륙장 → 발전실
    PATH(95, [[1300, 440], [1300, 760]]),                         // 통신실 → 사령부
    PATH(95, [[2200, 440], [2200, 860]]),                         // 연구실 → 차고
    PATH(95, [[590, 1000], [1060, 1000]]),                        // 발전실 → 사령부
    PATH(95, [[1540, 1000], [2010, 1000]]),                       // 사령부 → 차고
    PATH(95, [[1300, 1240], [1300, 1510]]),                       // 사령부 → 농장
    PATH(95, [[2200, 1140], [2200, 1510]]),                       // 차고 → 창고
    PATH(95, [[590, 1650], [1060, 1650]]),                        // 의무실 → 농장
    PATH(95, [[1540, 1650], [2010, 1650]]),                       // 농장 → 창고
    PATH(95, [[920, 2350], [1160, 2350]]),                        // 2층: 관측소 → 체육관
    PATH(95, [[1540, 2350], [1860, 2350]]),                       // 2층: 체육관 → 숙소
  ],
  obstacles: [
    box(340, 240, 120, 120), box(330, 940, 80, 120), box(2140, 930, 140, 80),
    box(2100, 1560, 100, 80), box(650, 2290, 100, 100), box(1450, 2380, 80, 80),
  ],
  stairs: [
    { id: 'st1', x: 1450, y: 1120, to: 'st2' },
    { id: 'st2', x: 1350, y: 2240, to: 'st1' },
    { id: 'st3', x: 400, y: 1650, to: 'st4' },
    { id: 'st4', x: 600, y: 2480, to: 'st3' },
  ],
  stations: [
    { id: 'd1', room: 'dock', name: '착륙선 연료 넣기', type: 'hold', x: 260, y: 200 },
    { id: 'd2', room: 'dock', name: '착륙 신호 맞추기', type: 'slider', x: 260, y: 420 },
    { id: 'c1', room: 'comms', name: '통신 암호 입력', type: 'code', x: 1200, y: 200 },
    { id: 'c2', room: 'comms', name: '지구 소식 내려받기', type: 'download', x: 1400, y: 200 },
    { id: 'l1', room: 'lab', name: '월석 패턴 기억', type: 'simon', x: 2050, y: 200 },
    { id: 'l2', room: 'lab', name: '월석 무게 재기', type: 'slider', x: 2350, y: 200 },
    { id: 'l3', room: 'lab', name: '연구 자료 올리기', type: 'download', x: 2350, y: 400 },
    { id: 'p1', room: 'power', name: '태양광 패널 각도', type: 'slider', x: 520, y: 900 },
    { id: 'p2', room: 'power', name: '배터리 패턴', type: 'simon', x: 520, y: 1100 },
    { id: 'h1', room: 'hall', name: '쓰레기 비우기', type: 'hold', x: 1130, y: 1130 },
    { id: 'h2', room: 'hall', name: '임무 일지 올리기', type: 'download', x: 1130, y: 870 },
    { id: 'g1', room: 'garage', name: '월면차 바퀴 연결', type: 'wires', x: 2050, y: 900 },
    { id: 'g2', room: 'garage', name: '월면차 충전', type: 'hold', x: 2350, y: 1100 },
    { id: 'm1', room: 'med', name: '체온 조절', type: 'slider', x: 250, y: 1550 },
    { id: 'm2', room: 'med', name: '약품 순서 정리', type: 'sequence', x: 550, y: 1750 },
    { id: 'o1', room: 'farm', name: '감자 화분 물 주기', type: 'hold', x: 1150, y: 1700 },
    { id: 'o2', room: 'farm', name: '새싹 순서 심기', type: 'sequence', x: 1450, y: 1600 },
    { id: 's1', room: 'storage', name: '화물 번호 정리', type: 'sequence', x: 2050, y: 1750 },
    { id: 's2', room: 'storage', name: '운석 조각 부수기', type: 'meteor', x: 2350, y: 1550 },
    { id: 'u1', room: 'crater', name: '크레이터 사진 찍기', type: 'download', x: 820, y: 2250 },
    { id: 'u2', room: 'gym', name: '저중력 공 순서', type: 'sequence', x: 1200, y: 2450 },
    { id: 'u3', room: 'dorm', name: '침대 정리하기', type: 'hold', x: 1900, y: 2250 },
    { id: 'u4', room: 'dorm', name: '산소통 전선 연결', type: 'wires', x: 2200, y: 2450 },
  ],
  button: { x: 1300, y: 1000 },
  vents: [
    { id: 'v1', room: 'dock', x: 500, y: 180, links: ['v2', 'v3'] },
    { id: 'v2', room: 'power', x: 250, y: 1100, links: ['v1', 'v3'] },
    { id: 'v3', room: 'med', x: 550, y: 1550, links: ['v1', 'v2'] },
    { id: 'v4', room: 'lab', x: 2050, y: 400, links: ['v5', 'v6'] },
    { id: 'v5', room: 'garage', x: 2050, y: 1100, links: ['v4', 'v6'] },
    { id: 'v6', room: 'storage', x: 2200, y: 1780, links: ['v4', 'v5'] },
    { id: 'v7', room: 'comms', x: 1200, y: 400, links: ['v8'] },
    { id: 'v8', room: 'farm', x: 1300, y: 1760, links: ['v7'] },
  ],
  fixes: [
    { id: 'lights', part: 'a', room: 'power', x: 250, y: 900, name: '전기 스위치' },
    { id: 'comms', part: 'a', room: 'comms', x: 1400, y: 400, name: '통신 안테나' },
    { id: 'oxygen', part: 'a', room: 'farm', x: 1450, y: 1720, name: '산소 키패드' },
    { id: 'oxygen', part: 'b', room: 'dock', x: 520, y: 380, name: '산소 키패드' },
    { id: 'reactor', part: 'a', room: 'garage', x: 2350, y: 900, name: '원자로 손 스캐너' },
    { id: 'reactor', part: 'b', room: 'lab', x: 2200, y: 190, name: '원자로 손 스캐너' },
  ],
  consoles: [
    { id: 'cams', room: 'storage', x: 2350, y: 1760, name: '보안 카메라' },
    { id: 'admin', room: 'hall', x: 1470, y: 870, name: '대원 위치판' },
    { id: 'vitals', room: 'med', x: 250, y: 1750, name: '생체 신호' },
  ],
  cameras: [
    { name: '북쪽 통로', x: 880, y: 300 },
    { name: '서쪽 통로', x: 820, y: 1000 },
    { name: '동쪽 통로', x: 1780, y: 1000 },
    { name: '남동쪽 통로', x: 1780, y: 1650 },
  ],
};

const MAP_IDS = ['ship', 'sea', 'ice', 'volcano', 'jungle', 'moon'];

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
  (m.decor || []).forEach(d => {
    if (d.pts) { d.w = S(d.w); d.pts = d.pts.map(p => [S(p[0]), S(p[1])]); }
    else ['x', 'y', 'w', 'h', 'r', 'cx', 'cy', 'rx', 'ry'].forEach(f => { if (d[f] != null) d[f] = S(d[f]); });
  });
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
