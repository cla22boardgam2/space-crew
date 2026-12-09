'use strict';
/* 자동으로 만든 파일입니다. 직접 고치지 마세요. 원래 파일을 고친 뒤 node tools/bump.js 를 실행하세요. */

/* ===== js/common.js ===== */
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
  MAX_PLAYERS: 30,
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
  maxPlayers: 30,
  map: 'ship',
  neutrals: 1,      // 중립 인원 (6명 이상일 때)
  events: true,     // 맵 이벤트 (운석·해류·눈보라)
  jobs: {},         // 끈 직업: { 직업id: false }
  mission: 'game',  // 미션 종류: 'game' 미니게임, 'quiz' 과목 문제
  grade: 3,         // 과목 문제 학년 (3~6)
  subjectsOff: {},  // 끈 과목: { soc: true }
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
  { id: 'black', name: '검정', hex: '#37474f' },
  { id: 'mint', name: '민트', hex: '#64ffda' },
  { id: 'lavender', name: '라벤더', hex: '#b39ddb' },
  { id: 'peach', name: '살구', hex: '#ffab91' },
  { id: 'wine', name: '자주', hex: '#880e4f' },
  { id: 'gold', name: '금색', hex: '#c79100' },
  { id: 'magenta', name: '자홍', hex: '#d500f9' },
  { id: 'khaki', name: '카키', hex: '#827717' },
  { id: 'sky', name: '연파랑', hex: '#90caf9' },
  { id: 'forest', name: '진초록', hex: '#1b5e20' },
  { id: 'choco', name: '고동', hex: '#4e342e' },
  { id: 'rose', name: '연분홍', hex: '#f8bbd0' },
  { id: 'lemon', name: '연노랑', hex: '#fff59d' },
  { id: 'violet', name: '남보라', hex: '#5e35b1' },
  { id: 'crimson', name: '진빨강', hex: '#b71c1c' },
  { id: 'beige', name: '베이지', hex: '#d7c4a3' },
];
function colorHex(id) { const c = COLORS.find(c => c.id === id); return c ? c.hex : '#9e9e9e'; }
function colorName(id) { const c = COLORS.find(c => c.id === id); return c ? c.name : ''; }

// 새 버전이 배포되면 화면 위에 알림을 띄운다 (1분마다 version.json 확인)
function startUpdateCheck() {
  if (!window.APP_VERSION || !window.fetch) return;
  let shown = false;
  const check = () => {
    if (shown) return;
    fetch('version.json?t=' + Date.now(), { cache: 'no-store' })
      .then(r => r.ok ? r.json() : null)
      .then(j => {
        if (!j || !j.v || j.v === window.APP_VERSION || shown) return;
        shown = true;
        const b = document.createElement('div');
        b.className = 'update-banner';
        b.innerHTML = '✨ 새 버전이 나왔어요! <button>새로고침</button>';
        b.querySelector('button').onclick = () => location.reload();
        document.body.appendChild(b);
      })
      .catch(() => { });
  };
  setTimeout(check, 5000);
  setInterval(check, 60000);
}

// 인원에 따라 허용하는 배신자 수: 6명 이하 1명, 7~9명 2명, 10~15명 3명, 16명 이상 4명
const IMP_MIN_PLAYERS = { 1: 0, 2: 7, 3: 10, 4: 16 };
function maxImpostors(n) { return n >= 16 ? 4 : n >= 10 ? 3 : n >= 7 ? 2 : 1; }

// 맵 데이터와 setMap 은 js/maps.js 에 있다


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
// 맵 이벤트
// 문구·그림·색은 맵의 evSkin 으로 바꿀 수 있다 ({room} 방 이름, {sec} 남은 초)
const MAP_EVENTS = {
  meteor: {
    name: '운석 경보', icon: '☄️', warnSec: 6, lockSec: 8,
    warn: '☄️ 운석 경보! {room}에 {sec}초 뒤 운석이 떨어져요! 방에 있으면 탈락하니 빨리 나가세요!',
    lock: '💥 {room} 출입 통제 중 ({sec}초)',
    kill: '☄️ 운석에 맞아 탈락했어요!',
    fall: '☄️', hit: '💥', warnRgb: '255,60,40', hitRgb: '255,140,40',
  },
  current: {
    name: '해류', icon: '🌊', sec: 15, push: 170,
    text: '🌊 해류 발생! 화살표가 있는 통로에서 몸이 떠밀려요 ({sec}초)',
    rgb: '80,200,255', arrow: '160,230,255',
  },
  blizzard: {
    name: '눈보라', icon: '🌨', sec: 12, vision: 0.55,
    text: '🌨 눈보라! 앞이 잘 안 보여요 ({sec}초)',
    veil: '230,240,255', flake: '255,255,255', streak: false,
  },
};
function evInfo(kind) { return Object.assign({}, MAP_EVENTS[kind], (typeof MAP !== 'undefined' && MAP && MAP.evSkin) || {}); }
function evText(tpl, room, sec) { return String(tpl).replace('{room}', room || '').replace('{sec}', sec); }
// 맵 바닥 장식(용암 호수·강물 등): 걸을 수 없는 배경 위에 그린다
function paintDecor(g, m) {
  (m.decor || []).forEach(d => {
    g.save();
    if (d.pts) { corridorPath(g, d); g.strokeStyle = d.color; g.lineWidth = d.w; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(); }
    else { shapePath(g, d, 0); g.fillStyle = d.color; g.fill(); }
    g.restore();
  });
}
const EVENT_GAP_SEC = [40, 70];   // 이벤트 사이 간격(초): 이 범위에서 무작위
const SAB_CRITICAL_SEC = 45;
const SAB_COOLDOWN_SEC = 30;
const SAB_NEED_FAKE = 2;   // 배신자가 가짜 미션을 이만큼 해야 방해 공작·문 잠그기를 쓸 수 있다 (미션 수가 더 적으면 그만큼)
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
/* ---------- 모양 (방: 둥근 사각형·원·타원 / 복도: 굵은 곡선) ---------- */
// 방 모양 s 안에 점이 있는지
function shapeHas(s, x, y) {
  if (s.rx != null) { const a = (x - s.cx) / s.rx, b = (y - s.cy) / s.ry; return a * a + b * b <= 1; }
  if (s.cx != null) { const a = x - s.cx, b = y - s.cy; return a * a + b * b <= s.r * s.r; }
  if (x < s.x || x > s.x + s.w || y < s.y || y > s.y + s.h) return false;
  const r = s.r || 0;
  if (!r) return true;
  const cx = Math.max(s.x + r, Math.min(s.x + s.w - r, x)), cy = Math.max(s.y + r, Math.min(s.y + s.h - r, y));
  const a = x - cx, b = y - cy;
  return a * a + b * b <= r * r;
}
// 복도(굵기 w 인 선) 안에 점이 있는지
function pathHas(c, x, y) {
  const r2 = (c.w / 2) * (c.w / 2), p = c.pts;
  for (let i = 0; i < p.length - 1; i++) {
    const ax = p[i][0], ay = p[i][1], bx = p[i + 1][0], by = p[i + 1][1];
    const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
    let t = L ? ((x - ax) * dx + (y - ay) * dy) / L : 0;
    t = Math.max(0, Math.min(1, t));
    const ex = ax + dx * t - x, ey = ay + dy * t - y;
    if (ex * ex + ey * ey <= r2) return true;
  }
  return false;
}
// 맵 m 에서 걸을 수 있는 곳인지 (느린 계산 — 맵을 준비할 때 격자로 미리 계산해 둔다)
function walkRaw(m, x, y) {
  for (const s of m.rooms) if (shapeHas(s, x, y)) return true;
  for (const c of m.corridors) if (pathHas(c, x, y)) return true;
  return false;
}
const GRID = 8;
function buildGrid(m) {
  const W = Math.ceil(m.w / GRID), H = Math.ceil(m.h / GRID);
  const g = new Uint8Array(W * H);
  // 모양마다 자기 둘레 상자 안의 칸만 검사한다 (맵 전체를 모양 수만큼 도는 것보다 훨씬 빠름)
  const mark = (x0, y0, x1, y1, has) => {
    const gx0 = Math.max(0, Math.floor(x0 / GRID)), gy0 = Math.max(0, Math.floor(y0 / GRID));
    const gx1 = Math.min(W - 1, Math.floor(x1 / GRID)), gy1 = Math.min(H - 1, Math.floor(y1 / GRID));
    for (let y = gy0; y <= gy1; y++) for (let x = gx0; x <= gx1; x++) {
      const i = y * W + x;
      if (!g[i] && has(x * GRID + GRID / 2, y * GRID + GRID / 2)) g[i] = 1;
    }
  };
  for (const s of m.rooms) {
    const b = s.rx != null ? [s.cx - s.rx, s.cy - s.ry, s.cx + s.rx, s.cy + s.ry]
      : s.cx != null ? [s.cx - s.r, s.cy - s.r, s.cx + s.r, s.cy + s.r] : [s.x, s.y, s.x + s.w, s.y + s.h];
    mark(b[0], b[1], b[2], b[3], (x, y) => shapeHas(s, x, y));
  }
  for (const c of m.corridors) {
    const h = c.w / 2;
    for (let i = 0; i < c.pts.length - 1; i++) {
      const a = c.pts[i], b = c.pts[i + 1], seg = { w: c.w, pts: [a, b] };
      mark(Math.min(a[0], b[0]) - h, Math.min(a[1], b[1]) - h, Math.max(a[0], b[0]) + h, Math.max(a[1], b[1]) + h, (x, y) => pathHas(seg, x, y));
    }
  }
  m.grid = g; m.gridW = W; m.gridH = H;
}
function inWalk(x, y) {
  const gx = Math.floor(x / GRID), gy = Math.floor(y / GRID);
  if (gx < 0 || gy < 0 || gx >= MAP.gridW || gy >= MAP.gridH) return false;
  return MAP.grid[gy * MAP.gridW + gx] === 1;
}
// 방 모양을 그리기 위한 경로 (e 만큼 넓혀서)
function shapePath(g, s, e) {
  e = e || 0;
  g.beginPath();
  if (s.rx != null) g.ellipse(s.cx, s.cy, s.rx + e, s.ry + e, 0, 0, Math.PI * 2);
  else if (s.cx != null) g.arc(s.cx, s.cy, s.r + e, 0, Math.PI * 2);
  else rrect(g, s.x - e, s.y - e, s.w + 2 * e, s.h + 2 * e, Math.max(1, Math.min((s.r || 0) + e, (s.w + 2 * e) / 2, (s.h + 2 * e) / 2)));
}
function corridorPath(g, c) {
  g.beginPath();
  c.pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]));
  if (c.closed) g.closePath();
}
// 걸을 수 있는 곳 전체를 한 색으로 칠하기 (e 만큼 넓혀서: 벽 그릴 때 사용)
function paintWalk(g, m, color, e) {
  e = e || 0;
  g.save();
  g.fillStyle = color; g.strokeStyle = color; g.lineCap = 'round'; g.lineJoin = 'round';
  m.corridors.forEach(c => { corridorPath(g, c); g.lineWidth = c.w + 2 * e; g.stroke(); });
  m.rooms.forEach(s => { shapePath(g, s, e); g.fill(); });
  g.restore();
}
function shapeBox(s) {
  if (s.rx != null) return { x: s.cx - s.rx, y: s.cy - s.ry, w: s.rx * 2, h: s.ry * 2 };
  if (s.cx != null) return { x: s.cx - s.r, y: s.cy - s.r, w: s.r * 2, h: s.r * 2 };
  return { x: s.x, y: s.y, w: s.w, h: s.h };
}
function inRect(x, y, r) { return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; }
// closed: 지금 잠긴 문 목록
function isOpen(x, y, closed) {
  if (!inWalk(x, y)) return false;
  for (const o of MAP.obstacles) if (inRect(x, y, o)) return false;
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
// 눈으로 볼 수 있는 곳: 벽과 잠긴 문만 시야를 가린다 (탁자·상자 같은 가구 너머는 보인다)
function seeThrough(x, y, closed) {
  if (!inWalk(x, y)) return false;
  if (closed) for (const d of closed) if (inRect(x, y, d)) return false;
  return true;
}
function lineOfSight(a, b, closed) {
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
  const n = Math.ceil(len / 12);
  for (let i = 1; i < n; i++) {
    if (!seeThrough(a.x + dx * i / n, a.y + dy * i / n, closed)) return false;
  }
  return true;
}
// 계단을 타면 도착 계단 옆의 빈자리(아래 → 위 → 오른쪽 → 왼쪽 순)에 내린다
const STAIR_LAND = 80;
function stairLanding(st) {
  const tries = [[0, STAIR_LAND], [0, -STAIR_LAND], [STAIR_LAND, 0], [-STAIR_LAND, 0], [0, 45], [0, -45]];
  for (const [dx, dy] of tries) if (canStand(st.x + dx, st.y + dy)) return { x: st.x + dx, y: st.y + dy };
  return { x: st.x, y: st.y };
}
// 몇 층인지 (맵 아래쪽 floorY 아래는 2층)
function floorAt(y) { return MAP.floorY && y > MAP.floorY ? 2 : 1; }
function roomAt(x, y) {
  for (const r of MAP.rooms) if (shapeHas(r, x, y)) return r;
  return null;
}
// 회의 후 중앙 홀 탁자 주변 자리
function spawnSlot(i, n) {
  // 21명 이상이면 바깥 줄(60%)과 안쪽 줄 두 겹으로 선다
  let k = i, m = n, big = n > 14 ? 1.45 : n > 10 ? 1.25 : 1, off = 0;
  if (n > 20) {
    const outer = Math.ceil(n * 0.6);
    if (i < outer) { m = outer; big = 1.45; } else { k = i - outer; m = n - outer; big = 1; off = 0.5; }
  }
  const a = ((k + off) / Math.max(1, m)) * Math.PI * 2 - Math.PI / 2;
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
    const lg = o.lg != null ? o.lg : (o.moving ? Math.sin(t) * 4 : 0);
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
// 색을 어둡게 (k: 0 = 검정, 1 = 그대로)
function darken(hex, k) {
  const n = parseInt(String(hex).replace('#', ''), 16);
  const r = Math.round(((n >> 16) & 255) * k), g = Math.round(((n >> 8) & 255) * k), b = Math.round((n & 255) * k);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}
// 폭탄에 터진 몸: 그을린 폭발 자국 + 까맣게 탄 몸 + 연기와 불씨
function drawBombBody(ctx, x, y, hex) {
  ctx.save();
  ctx.translate(x, y);
  // 그을린 자국 (들쭉날쭉한 별 모양)
  ctx.fillStyle = 'rgba(20,14,10,.75)';
  ctx.beginPath();
  for (let i = 0; i < 18; i++) {
    const a = i / 18 * Math.PI * 2, r = (i % 2 ? 40 : 66) + ((i * 37) % 11);
    const px = Math.cos(a) * r, py = Math.sin(a) * r * 0.5 + 6;
    i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  }
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,120,30,.18)';
  ctx.beginPath(); ctx.ellipse(0, 6, 34, 14, 0, 0, Math.PI * 2); ctx.fill();
  // 까맣게 탄 몸
  ctx.save();
  ctx.rotate(-Math.PI / 2);
  drawCrew(ctx, 0, 0, darken(hex, 0.28), { dead: true });
  ctx.restore();
  // 불씨
  ctx.fillStyle = '#ff9800';
  [[-30, 2], [24, -6], [36, 12], [-14, 18], [8, -14]].forEach(([px, py]) => { ctx.beginPath(); ctx.arc(px, py, 3, 0, Math.PI * 2); ctx.fill(); });
  // 연기
  const t = (typeof performance !== 'undefined' ? performance.now() : 0) / 1000;
  for (let i = 0; i < 3; i++) {
    const k = (t * 0.5 + i / 3) % 1;
    ctx.fillStyle = 'rgba(120,120,120,' + (0.45 * (1 - k)).toFixed(2) + ')';
    ctx.beginPath(); ctx.arc(-14 + i * 14 + Math.sin(t + i) * 6, -10 - k * 60, 10 + k * 14, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
function drawBody(ctx, x, y, hex, bomb) {
  if (bomb) return drawBombBody(ctx, x, y, hex);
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

;

/* ===== js/quiz/core.js ===== */
/* 과목 문제 미션: 공통 부분 (학생 화면·선생님 화면·문제 미리 보기에서 함께 씀)
 *
 * 문제 파일: js/quiz/bank/g3-kor.js 처럼 학년·과목마다 하나.
 *   registerQuiz(3, 'kor', [
 *     ['문제', '정답', '오답1', '오답2', '오답3'],
 *     ...
 *   ]);
 * - 보기는 화면에 나올 때 섞여요. 정답은 항상 두 번째 칸에 적어요.
 * - 문제 번호(중복 방지 기록에 쓰임)는 목록 안의 순서예요. 새 문제는 **맨 뒤에** 붙이고,
 *   중간 문제를 지우거나 순서를 바꾸지 마세요. 고칠 문제는 그 자리에서 내용만 고치면 돼요.
 * - 분수는 [3/4], 대분수는 2[1/3] 처럼 쓰면 위아래로 쌓인 분수로 보여요.
 * - 수학은 js/quiz/math.js 가 문제를 그때그때 만들어요 (문제 파일 없음).
 * - 문제 파일은 node tools/bump.js 가 학년마다 js/quiz-g3.js 같은 파일 하나로 묶어요.
 */
'use strict';

const QUIZ_SUBJECTS = [
  { id: 'kor', name: '국어', icon: '📖' },
  { id: 'math', name: '수학', icon: '🔢' },
  { id: 'soc', name: '사회', icon: '🌏' },
  { id: 'sci', name: '과학', icon: '🔬' },
  { id: 'eng', name: '영어', icon: '🔤' },
];
const QUIZ_GRADES = [3, 4, 5, 6];
const QUIZ_WRONG_WAIT = 5000; // 틀리면 5초 뒤에 새 문제

const QUIZ_BANK = {}; // QUIZ_BANK[3].kor = [{ id, q, a, w: [...] }]
function registerQuiz(grade, subject, list) {
  const g = QUIZ_BANK[grade] = QUIZ_BANK[grade] || {};
  g[subject] = list.map((row, i) => ({ id: subject + grade + '-' + i, q: row[0], a: row[1], w: row.slice(2) }));
}
function quizSubject(id) { return QUIZ_SUBJECTS.find(s => s.id === id) || null; }

// 켜진 과목 목록 (모두 꺼져 있으면 전부 켠 것으로)
function quizSubjectsOn(settings) {
  const off = (settings && settings.subjectsOff) || {};
  const on = QUIZ_SUBJECTS.filter(s => off[s.id] !== true).map(s => s.id);
  return on.length ? on : QUIZ_SUBJECTS.map(s => s.id);
}

// 글자 안전하게 + [a/b] 를 쌓인 분수로
function quizHtml(s) {
  return escapeHtml(s).replace(/\[(\d+)\/(\d+)\]/g, '<span class="qfrac"><span>$1</span><span>$2</span></span>');
}

// 학년 문제 파일 불러오기 (학생 화면: 필요할 때만 받아서 처음 화면을 가볍게)
const _quizLoading = {};
function loadQuizGrade(grade) {
  grade = Number(grade);
  if (QUIZ_BANK[grade] && QUIZ_BANK[grade]._ready) return Promise.resolve(true);
  if (_quizLoading[grade]) return _quizLoading[grade];
  _quizLoading[grade] = new Promise(resolve => {
    const s = document.createElement('script');
    s.src = 'js/quiz-g' + grade + '.js?v=' + (window.APP_VERSION || '');
    s.onload = () => { (QUIZ_BANK[grade] = QUIZ_BANK[grade] || {})._ready = true; resolve(true); };
    s.onerror = () => { delete _quizLoading[grade]; resolve(false); };
    document.head.appendChild(s);
  });
  return _quizLoading[grade];
}

// 대기실의 과목 문제 설정 (방장·선생님 공용): 과목 켜기/끄기. settings.subjectsOff = { soc: true }
function renderQuizSettings(box, settings, onChange) {
  const quiz = settings.mission === 'quiz';
  const off = settings.subjectsOff || {};
  const sig = (quiz ? 1 : 0) + '|' + JSON.stringify(off) + '|' + settings.grade;
  if (box.dataset.sig === sig) return;
  box.dataset.sig = sig;
  box.innerHTML = '';
  if (!quiz) return;
  const wrap = document.createElement('div');
  wrap.className = 'quiz-subj';
  const lab = document.createElement('span');
  lab.className = 'quiz-subj-lab';
  lab.textContent = settings.grade + '학년 과목';
  wrap.appendChild(lab);
  QUIZ_SUBJECTS.forEach(s => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'quiz-chip' + (off[s.id] === true ? '' : ' on');
    b.textContent = s.icon + ' ' + s.name;
    b.onclick = () => {
      const next = Object.assign({}, off);
      if (next[s.id] === true) delete next[s.id];
      else {
        next[s.id] = true;
        // 마지막 하나는 끌 수 없어요
        if (QUIZ_SUBJECTS.every(x => next[x.id] === true)) return;
      }
      onChange({ subjectsOff: next });
    };
    wrap.appendChild(b);
  });
  box.appendChild(wrap);
}

// 대기실에 보여 줄 한 줄 설명
function missionLabel(settings) {
  if (!settings || settings.mission !== 'quiz') return '🎮 미션: 미니게임';
  const on = quizSubjectsOn(settings).map(id => quizSubject(id).name);
  return '📚 미션: ' + settings.grade + '학년 과목 문제 (' + on.join('·') + ')';
}

;

/* ===== js/quiz/math.js ===== */
/* 과목 문제 미션: 수학 문제 자동 출제 (2022 개정 교육과정 학년별 단원)
 * makeMathQuestion(학년) → ['문제', '정답', '오답1', '오답2', '오답3']
 * 숫자를 그때그때 바꿔서 만들기 때문에 같은 문제가 거의 다시 나오지 않아요.
 * 단원을 더하려면 MATH_GEN[학년] 목록에 함수를 하나 추가하세요.
 */
'use strict';

const MathQ = (function () {
  const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
  const lcm = (a, b) => a / gcd(a, b) * b;
  // 큰 수는 쉼표
  const N = n => (Math.abs(n) >= 10000 ? n.toLocaleString('en-US') : String(n));
  // 소수: 끝의 0 지우기
  const D = (n, p) => String(parseFloat(Number(n).toFixed(p == null ? 4 : p)));
  // 분수 (기약분수로, 1보다 크면 대분수)
  function F(n, d) {
    if (d < 0) { n = -n; d = -d; }
    const g = gcd(n, d); n /= g; d /= g;
    return Fraw(n, d);
  }
  // 분수 (약분하지 않음, 1보다 크면 대분수) - 4학년용
  function Fraw(n, d) {
    if (n % d === 0) return String(n / d);
    if (n > d) return Math.floor(n / d) + '[' + (n % d) + '/' + d + ']';
    return '[' + n + '/' + d + ']';
  }

  // 정답 + 오답 후보 → 문제 한 줄. 겹치거나 모자라면 숫자를 바꿔서 채운다
  function Q(q, ans, cands, fill) {
    ans = String(ans);
    const out = [];
    for (const c of cands) {
      const s = String(c);
      if (s && s !== ans && !out.includes(s) && !/NaN|undefined|Infinity/.test(s) && !/^-/.test(s)) out.push(s);
      if (out.length === 3) break;
    }
    let k = 1;
    while (out.length < 3 && k < 50) {
      const s = String(fill ? fill(k) : (Number(ans) + k * (k % 2 ? 1 : -1)));
      if (s !== ans && !out.includes(s) && !/^-|NaN/.test(s)) out.push(s);
      k++;
    }
    return [q, ans].concat(out);
  }
  const nearN = (a, steps) => steps.map(s => a + s).filter(x => x > 0);
  // 분모 d와 서로소인 분자 (문제 속 분수는 기약분수로)
  /* 받침 여부: 숫자는 읽는 소리(일·이·삼…, 0으로 끝나면 십·백·천), 분수 [n/d]는 'd분의 n'이라 분자로 판단 */
  function bat(x) {
    x = String(x).trim();
    const fr = x.match(/\[(\d+)\/\d+\]$/); if (fr) x = fr[1];
    const c = x[x.length - 1];
    if (/[0-9]/.test(c)) return c === '0' || '13678'.includes(c);
    const k = c.charCodeAt(0);
    return k >= 0xAC00 && k <= 0xD7A3 && (k - 0xAC00) % 28 !== 0;
  }
  const J = (x, withBat, noBat) => x + (bat(x) ? withBat : noBat);
  function coN(d) { for (let i = 0; i < 30; i++) { const n = R(1, d - 1); if (gcd(n, d) === 1) return n; } return 1; }

  /* ---------- 3학년 ---------- */
  const G3 = [
    function add3() {
      const a = R(125, 789), b = R(112, 699), s = a + b;
      return Q(a + ' + ' + b + ' = ?', s, nearN(s, [-100, 10, -10, 100, 1]));
    },
    function sub3() {
      const a = R(400, 980), b = R(115, a - 50), s = a - b;
      return Q(a + ' − ' + b + ' = ?', s, nearN(s, [10, -10, 100, -100, 2]));
    },
    function mul21() {
      const a = R(12, 98), b = R(3, 9), s = a * b;
      return Q(a + ' × ' + b + ' = ?', s, nearN(s, [b, -b, 10, -10, 1]));
    },
    function mul31() {
      const a = R(112, 489), b = R(2, 7), s = a * b;
      return Q(a + ' × ' + b + ' = ?', s, nearN(s, [100, -100, 10, -10, b]));
    },
    function mul22() {
      const a = R(12, 49), b = R(11, 39), s = a * b;
      return Q(a + ' × ' + b + ' = ?', s, nearN(s, [a, -a, 10, -10, b]));
    },
    function divBasic() {
      const b = R(2, 9), q = R(2, 9), a = b * q;
      return Q(a + ' ÷ ' + b + ' = ?', q, [q + 1, q - 1, q + 2, b]);
    },
    function divRem() {
      const b = R(3, 9), q = R(4, 12), r = R(1, b - 1), a = b * q + r;
      const f = (x, y) => x + ' … ' + y;
      return Q(a + ' ÷ ' + b + '의 몫과 나머지는? (몫 … 나머지)', f(q, r), [f(q - 1, r + b), f(q + 1, r), f(q, r + 1), f(q - 1, r)], k => f(q + k, r));
    },
    function lengthMm() {
      const c = R(2, 15), m = R(1, 9);
      return Q(c + 'cm ' + m + 'mm는 몇 mm일까요?', (c * 10 + m) + 'mm', [(c + m) + 'mm', (c * 100 + m) + 'mm', (c * 10 + m + 10) + 'mm', (c * 10 - m) + 'mm']);
    },
    function lengthKm() {
      const k = R(1, 9), m = R(105, 950);
      return Q(k + 'km ' + m + 'm는 몇 m일까요?', (k * 1000 + m) + 'm', [(k * 100 + m) + 'm', (k * 10000 + m) + 'm', (k * 1000 + m + 100) + 'm', (k + m) + 'm']);
    },
    function kmToM() {
      const m = R(1, 9) * 1000 + R(1, 9) * 100 + R(0, 9) * 10;
      const f = (a, b) => a + 'km ' + b + 'm';
      const k = Math.floor(m / 1000), r = m % 1000;
      return Q(m + 'm는 몇 km 몇 m일까요?', f(k, r), [f(k + 1, r), f(Math.floor(m / 100), m % 100), f(k, r + 100), f(k - 1, r)], j => f(k, r + j * 10));
    },
    function timeAdd() {
      const h1 = R(1, 4), m1 = R(15, 55), h2 = R(1, 3), m2 = R(15, 55);
      let tm = m1 + m2, th = h1 + h2; if (tm >= 60) { tm -= 60; th += 1; }
      const f = (h, m) => h + '시간 ' + m + '분';
      return Q(f(h1, m1) + ' + ' + f(h2, m2) + ' = ?', f(th, tm), [f(th - 1, tm), f(th, (tm + 20) % 60), f(th + 1, tm), f(th, (tm + 10) % 60)], k => f(th, (tm + k * 5) % 60));
    },
    function timeSec() {
      const m = R(2, 9), s = R(5, 55);
      return Q(m + '분 ' + s + '초는 몇 초일까요?', (m * 60 + s) + '초', [(m * 100 + s) + '초', (m * 10 + s) + '초', (m * 60 + s + 60) + '초', (m * 60 - s) + '초']);
    },
    function unitFracBig() {
      const ds = shuffle([2, 3, 4, 5, 6, 7, 8, 9, 10, 12]).slice(0, 4);
      const min = Math.min(...ds);
      return Q('다음 중 가장 큰 분수는?', '[1/' + min + ']', ds.filter(d => d !== min).map(d => '[1/' + d + ']'));
    },
    function fracOfWhole() {
      const d = R(2, 6), n = R(1, d - 1), k = R(2, 6), w = d * k;
      return Q(w + '의 ' + J('[' + n + '/' + d + ']', '은', '는') + ' 얼마일까요?', n * k, [k, w - n * k, n * k + 1, d * n]);
    },
    function decimalCount() {
      const n = R(11, 49);
      return Q('0.1이 ' + n + '개인 수는?', D(n / 10), [D(n / 100), String(n), D(n / 10 + 1), D(n / 10 + 0.1)]);
    },
    function decimalBig() {
      const a = R(10, 99) / 10;
      const c = shuffle([a, a + 0.3, a - 0.2, a + 1.1].map(x => D(x, 1)));
      const max = c.reduce((p, x) => (Number(x) > Number(p) ? x : p));
      return Q('다음 중 가장 큰 소수는?', max, c.filter(x => x !== max));
    },
    function circle() {
      const r = R(3, 15);
      return pick([
        () => Q('반지름이 ' + r + 'cm인 원의 지름은?', (r * 2) + 'cm', [r + 'cm', (r * 3) + 'cm', (r + 2) + 'cm']),
        () => Q('지름이 ' + (r * 2) + 'cm인 원의 반지름은?', r + 'cm', [(r * 2) + 'cm', (r * 4) + 'cm', (r + 1) + 'cm']),
      ])();
    },
    function liter() {
      const l = R(1, 9), ml = R(105, 950);
      return Q(l + 'L ' + ml + 'mL는 몇 mL일까요?', (l * 1000 + ml) + 'mL', [(l * 100 + ml) + 'mL', (l + ml) + 'mL', (l * 1000 + ml + 100) + 'mL', (l * 10000 + ml) + 'mL']);
    },
    function weightAdd() {
      const a = R(1, 5), b = R(200, 800), c = R(1, 4), d = R(300, 900);
      let g = b + d, k = a + c; if (g >= 1000) { g -= 1000; k += 1; }
      const f = (x, y) => x + 'kg ' + y + 'g';
      return Q(f(a, b) + ' + ' + f(c, d) + ' = ?', f(k, g), [f(k, (g + 200) % 1000), f(k + 1, g), f(k - 1, g), f(k, (g + 100) % 1000)], j => f(k, (g + j * 10) % 1000));
    },
    function squarePeri() {
      const s = R(3, 15);
      return Q('한 변이 ' + s + 'cm인 정사각형의 네 변의 길이의 합은?', (s * 4) + 'cm', [(s * 2) + 'cm', (s * 3) + 'cm', (s * s) + 'cm', (s * 4 + 4) + 'cm']);
    },
  ];

  /* ---------- 4학년 ---------- */
  const PLACE = [[1e7, '천만'], [1e6, '백만'], [1e5, '십만'], [1e4, '만'], [1e3, '천'], [100, '백']];
  const G4 = [
    function placeValue() {
      const digits = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 8);
      const n = Number(digits.join(''));
      const i = R(0, 5), [pv] = PLACE[i], dg = Number(String(n)[8 - String(pv).length]);
      const val = dg * pv;
      return Q(N(n) + '에서 숫자 ' + J(dg, '이', '가') + ' 나타내는 값은?', N(val), [N(val * 10), N(val / 10), N(val * 100), N(dg)]);
    },
    function bigCount() {
      const a = R(2, 9), b = R(1, 9), c = R(1, 9);
      const n = a * 10000 + b * 1000 + c * 100;
      return Q('10000이 ' + a + '개, 1000이 ' + b + '개, 100이 ' + c + '개인 수는?', N(n), [N(a * 1000 + b * 100 + c * 10), N(a * 100000 + b * 1000 + c * 100), N(a * 10000 + b * 100 + c * 1000), N(n + 10000)]);
    },
    function eok() {
      const a = R(2, 9), b = R(1000, 9999);
      const f = (x, y) => x + '억 ' + y + '만';
      return Q('1억이 ' + a + '개, 1만이 ' + b + '개인 수를 읽으면?', f(a, b), [f(b, a), f(a * 10, b), a + '조 ' + b + '억', f(a, b * 10)], k => f(a + k, b));
    },
    function triAngle() {
      const a = R(30, 80), b = R(25, 150 - a), c = 180 - a - b;
      return Q('삼각형의 두 각이 ' + a + '°, ' + b + '°일 때 나머지 한 각은?', c + '°', [(360 - a - b) + '°', (c + 10) + '°', (a + b) + '°', (c - 10) + '°']);
    },
    function quadAngle() {
      const a = R(70, 110), b = R(60, 120), c = R(60, 120), d = 360 - a - b - c;
      if (d < 40 || d > 170) return quadAngle();
      return Q('사각형의 세 각이 ' + a + '°, ' + b + '°, ' + c + '°일 때 나머지 한 각은?', d + '°', [(d + 10) + '°', (d - 10) + '°', (540 - a - b - c) + '°', (d + 20) + '°']);
    },
    function angleCalc() {
      const a = R(95, 170), b = R(25, 85);
      return pick([
        () => Q(a + '° − ' + b + '° = ?', (a - b) + '°', nearN(a - b, [10, -10, 1, 20]).map(x => x + '°')),
        () => Q(a + '° + ' + b + '° = ?', (a + b) + '°', nearN(a + b, [10, -10, 1, 20]).map(x => x + '°')),
      ])();
    },
    function mul32() {
      const a = R(125, 789), b = R(12, 58), s = a * b;
      return Q(a + ' × ' + b + ' = ?', N(s), nearN(s, [a, -a, 100, -1000, 10]).map(N));
    },
    function div32() {
      const b = R(12, 45), q = R(6, 29), a = b * q;
      return Q(a + ' ÷ ' + b + ' = ?', q, [q + 1, q - 1, q + 10, q * 10]);
    },
    function div32rem() {
      const b = R(13, 42), q = R(5, 24), r = R(1, b - 1), a = b * q + r;
      const f = (x, y) => x + ' … ' + y;
      return Q(a + ' ÷ ' + b + '의 몫과 나머지는? (몫 … 나머지)', f(q, r), [f(q - 1, r + b), f(q + 1, r), f(q, r + 1), f(q, b - r)], k => f(q + k, r));
    },
    function fracAddSame() {
      const d = R(5, 12), a = R(1, d - 1), b = R(1, d - 1);
      return Q('[' + a + '/' + d + '] + [' + b + '/' + d + '] = ?', Fraw(a + b, d), ['[' + (a + b) + '/' + (d * 2) + ']', Fraw(a + b + 1, d), Fraw(Math.abs(a - b) || 1, d), '[' + (a * b) + '/' + d + ']']);
    },
    function fracSubMixed() {
      const d = R(4, 11), w1 = R(3, 6), n1 = R(1, d - 2), w2 = R(1, w1 - 1), n2 = R(n1 + 1, d - 1);
      const tot = (w1 * d + n1) - (w2 * d + n2);
      const ans = Fraw(tot, d);
      return Q(w1 + '[' + n1 + '/' + d + '] − ' + w2 + '[' + n2 + '/' + d + '] = ?', ans,
        [(w1 - w2) + '[' + (n2 - n1) + '/' + d + ']', Fraw(tot + d, d), Fraw(tot - 1, d), Fraw(tot + 1, d)], k => Fraw(tot + k * 2, d));
    },
    function decAdd() {
      const a = R(105, 899) / 100, b = R(105, 699) / 100;
      return pick([
        () => Q(D(a, 2) + ' + ' + D(b, 2) + ' = ?', D(a + b, 2), [D(a + b + 0.1, 2), D(a + b - 1, 2), D(a + b + 1, 2), D(a + b - 0.01, 2)]),
        () => { const x = Math.max(a, b) + 1, y = Math.min(a, b); return Q(D(x, 2) + ' − ' + D(y, 2) + ' = ?', D(x - y, 2), [D(x - y + 0.1, 2), D(x - y - 0.1, 2), D(x - y + 1, 2), D(x - y + 0.01, 2)]); },
      ])();
    },
    function pattern() {
      const st = R(2, 30);
      return pick([
        () => { const d = R(3, 15), s = [0, 1, 2, 3].map(i => st + d * i), n = st + d * 4; return Q('규칙에 맞게 □에 알맞은 수는? ' + s.join(', ') + ', □', n, [n + 1, n - d + 1, n + d, n - 1]); },
        () => { const r = pick([2, 3]), a = R(1, 5), s = [0, 1, 2, 3].map(i => a * Math.pow(r, i)), n = a * Math.pow(r, 4); return Q('규칙에 맞게 □에 알맞은 수는? ' + s.join(', ') + ', □', n, [n + r, s[3] + (s[3] - s[2]), n * r, n - a]); },
      ])();
    },
    function diagonals() {
      const shapes = [[4, '사각형'], [5, '오각형'], [6, '육각형'], [7, '칠각형'], [8, '팔각형']];
      const [n, name] = pick(shapes), d = n * (n - 3) / 2;
      return Q(name + '의 대각선은 모두 몇 개일까요?', d + '개', [n + '개', (n * (n - 3)) + '개', (d + 1) + '개', (n - 3) + '개']);
    },
    function triType() {
      const kind = pick(['acute', 'right', 'obtuse']);
      let a, b, c;
      if (kind === 'right') { a = 90; b = R(25, 40); c = 90 - b; }
      else if (kind === 'obtuse') { a = R(100, 140); b = R(15, 180 - a - 15); c = 180 - a - b; }
      else { a = R(65, 85); b = R(50, 80); c = 180 - a - b; if (c >= 90 || c <= 20) return triType(); }
      if (a === b || b === c || a === c) return triType();
      const name = { acute: '예각삼각형', right: '직각삼각형', obtuse: '둔각삼각형' }[kind];
      return Q('세 각이 ' + a + '°, ' + b + '°, ' + c + '°인 삼각형은 무엇일까요?', name, ['예각삼각형', '직각삼각형', '둔각삼각형', '정삼각형'].filter(x => x !== name));
    },
    function eqTri() {
      const s = R(4, 19);
      return pick([
        () => Q('한 변이 ' + s + 'cm인 정삼각형의 세 변의 길이의 합은?', (s * 3) + 'cm', [(s * 2) + 'cm', (s * 4) + 'cm', (s * 3 + 3) + 'cm']),
        () => Q('세 변의 길이의 합이 ' + (s * 3) + 'cm인 정삼각형의 한 변은?', s + 'cm', [(s * 3) + 'cm', (s + 3) + 'cm', (s - 1) + 'cm']),
      ])();
    },
  ];

  /* ---------- 5학년 ---------- */
  function divisors(n) { const o = []; for (let i = 1; i <= n; i++) if (n % i === 0) o.push(i); return o; }
  const G5 = [
    function mixedCalc() {
      const a = R(20, 60), b = R(2, 6), c = R(2, 9), d = R(1, 15);
      if (a - b * c < 0) return mixedCalc();
      const ans = a - b * c + d, wrong = (a - b) * c + d;
      return Q(a + ' − ' + b + ' × ' + c + ' + ' + d + ' = ?', ans, [wrong, a - b * (c + d), ans + 2, ans - 10]);
    },
    function parenCalc() {
      const c = R(2, 6), q = R(3, 9), sum = c * q, a = R(1, sum - 1), b = sum - a, e = R(2, 5);
      const ans = q * e;
      return Q('(' + a + ' + ' + b + ') ÷ ' + c + ' × ' + e + ' = ?', ans, [ans + e, ans + q, Math.max(1, ans - q), q, sum]);
    },
    function divisorCount() {
      const n = pick([12, 16, 18, 20, 24, 28, 30, 32, 36, 40, 42, 45, 48]);
      const k = divisors(n).length;
      return Q(n + '의 약수는 모두 몇 개일까요?', k + '개', [(k - 1) + '개', (k + 1) + '개', (k + 2) + '개', (k - 2) + '개']);
    },
    function notDivisor() {
      const n = pick([18, 20, 24, 30, 36, 40, 42, 48]);
      const ds = divisors(n).filter(x => x > 1 && x < n);
      const non = [];
      for (let i = 2; i < n; i++) if (n % i) non.push(i);
      const ans = pick(non.filter(x => x < 20));
      return Q('다음 중 ' + n + '의 약수가 아닌 것은?', ans, shuffle(ds));
    },
    function gcdQ() {
      const g = R(2, 9), a = g * R(2, 6), b = g * R(2, 7);
      const G = gcd(a, b);
      if (a === b) return gcdQ();
      return Q(J(a, '과', '와') + ' ' + b + '의 최대공약수는?', G, [lcm(a, b), G * 2, Math.max(1, G - 1), G + 2]);
    },
    function lcmQ() {
      const a = R(3, 12), b = R(4, 15);
      if (a === b || a % b === 0 || b % a === 0) return lcmQ();
      const L = lcm(a, b);
      return Q(J(a, '과', '와') + ' ' + b + '의 최소공배수는?', L, [a * b === L ? L + a : a * b, gcd(a, b) === 1 ? L * 2 : gcd(a, b), L + b, L - a]);
    },
    function reduceF() {
      const d0 = R(3, 9), n0 = R(1, d0 - 1); if (gcd(n0, d0) !== 1) return reduceF();
      const k = R(2, 6), n = n0 * k, d = d0 * k;
      return Q(J('[' + n + '/' + d + ']', '을', '를') + ' 기약분수로 나타내면?', '[' + n0 + '/' + d0 + ']', ['[' + (n / 2 === Math.floor(n / 2) && d % 2 === 0 && k !== 2 ? n / 2 + '/' + d / 2 : (n0 + 1) + '/' + d0) + ']', '[' + d0 + '/' + n0 + ']', '[' + n0 + '/' + (d0 + 1) + ']', '[' + (n0 + k) + '/' + (d0 + k) + ']']);
    },
    function fracAddDiff() {
      const d1 = R(2, 8), d2 = R(3, 9); if (d1 === d2) return fracAddDiff();
      const n1 = coN(d1), n2 = coN(d2);
      const sub = Math.random() < 0.5 && n1 * d2 > n2 * d1;
      const N2 = sub ? n1 * d2 - n2 * d1 : n1 * d2 + n2 * d1, D2 = d1 * d2;
      const op = sub ? ' − ' : ' + ';
      return Q('[' + n1 + '/' + d1 + ']' + op + '[' + n2 + '/' + d2 + '] = ?', F(N2, D2),
        [F(sub ? Math.abs(n1 - n2) || 1 : n1 + n2, d1 + d2), F(N2 + 1, D2), F(N2, D2 * 2), F(sub ? N2 + d1 : Math.max(1, N2 - d1), D2)], k => F(N2 + k, D2));
    },
    function rectArea() {
      const w = R(4, 15), h = R(3, 12);
      return pick([
        () => Q('가로 ' + w + 'cm, 세로 ' + h + 'cm인 직사각형의 넓이는?', (w * h) + 'cm²', [(2 * (w + h)) + 'cm²', (w + h) + 'cm²', (w * h + w) + 'cm²', (w * h - h) + 'cm²', (w * h + 10) + 'cm²']),
        () => Q('가로 ' + w + 'cm, 세로 ' + h + 'cm인 직사각형의 둘레는?', (2 * (w + h)) + 'cm', [(w * h) + 'cm', (w + h) + 'cm', (2 * (w + h) + 2) + 'cm', (2 * w + h) + 'cm', (2 * (w + h) - 2) + 'cm']),
        () => Q('밑변 ' + w + 'cm, 높이 ' + h + 'cm인 평행사변형의 넓이는?', (w * h) + 'cm²', [(w * h / 2) + 'cm²', (2 * (w + h)) + 'cm²', (w * h + h) + 'cm²', (w * h + 10) + 'cm²']),
      ])();
    },
    function triArea() {
      const b = R(3, 14) * 2, h = R(3, 12);
      return pick([
        () => Q('밑변 ' + b + 'cm, 높이 ' + h + 'cm인 삼각형의 넓이는?', (b * h / 2) + 'cm²', [(b * h) + 'cm²', (b + h) + 'cm²', (b * h / 2 + h) + 'cm²', (b * h / 2 + 10) + 'cm²', (b * h * 2) + 'cm²']),
        () => { const t = R(3, 10); return Q('윗변 ' + t + 'cm, 아랫변 ' + b + 'cm, 높이 ' + h + 'cm인 사다리꼴의 넓이는?', ((t + b) * h / 2) + 'cm²', [((t + b) * h) + 'cm²', (t * b * h / 2) + 'cm²', ((t + b) * h / 2 + h) + 'cm²', ((t + b) * h / 2 + 10) + 'cm²', ((t + b) * h / 2 - h) + 'cm²', (t * h + b) + 'cm²']); },
        () => { const d1 = R(3, 12) * 2, d2 = R(3, 12); return Q('두 대각선이 ' + d1 + 'cm, ' + d2 + 'cm인 마름모의 넓이는?', (d1 * d2 / 2) + 'cm²', [(d1 * d2) + 'cm²', (d1 + d2) + 'cm²', (d1 * d2 / 4) + 'cm²', (d1 * d2 / 2 + 10) + 'cm²', (2 * (d1 + d2)) + 'cm²']); },
      ])();
    },
    function rangeQ() {
      const a = R(10, 40), b = a + R(4, 8);
      const kinds = [['이상', '미만', x => x >= a && x < b], ['초과', '이하', x => x > a && x <= b], ['이상', '이하', x => x >= a && x <= b], ['초과', '미만', x => x > a && x < b]];
      const [k1, k2, ok] = pick(kinds);
      const all = [a - 1, a, a + 1, b - 1, b, b + 1];
      const good = all.filter(ok), bad = all.filter(x => !ok(x));
      const ans = pick(good);
      return Q(a + ' ' + k1 + ' ' + b + ' ' + k2 + '인 수는?', ans, shuffle(bad));
    },
    function roundQ() {
      const n = R(1234, 9876);
      const [name, fn] = pick([['올림', Math.ceil], ['버림', Math.floor], ['반올림', Math.round]]);
      const [pv, pn] = pick([[10, '십'], [100, '백'], [1000, '천']]);
      const ans = fn(n / pv) * pv;
      const others = [Math.ceil(n / pv) * pv, Math.floor(n / pv) * pv, Math.round(n / (pv * 10)) * pv * 10, Math.round(n / (pv / 10 || 1)) * (pv / 10 || 1)];
      return Q(J(n, '을', '를') + ' ' + name + '하여 ' + pn + '의 자리까지 나타내면?', ans, others.concat([ans + pv, ans - pv]));
    },
    function fracMul() {
      return pick([
        () => { const d = R(3, 9), n = coN(d), w = R(2, 9); return Q('[' + n + '/' + d + '] × ' + w + ' = ?', F(n * w, d), [F(n, d * w), F(n + w, d), F(n * w + 1, d), F(n * w, d * w), F(n * w + 2, d)]); },
        () => { const d1 = R(2, 7), n1 = coN(d1), d2 = R(2, 9), n2 = coN(d2); return Q('[' + n1 + '/' + d1 + '] × [' + n2 + '/' + d2 + '] = ?', F(n1 * n2, d1 * d2), [F(n1 + n2, d1 + d2), F(n1 * d2, d1 * n2), F(n1 * n2, d1 + d2), F(n1 * n2 + 1, d1 * d2), F(n1 * n2 + 1, d1 * d2 + 1), F(n1 * n2 + 2, d1 * d2)]); },
      ])();
    },
    function decMul() {
      return pick([
        () => { const a = R(11, 99) / 10, b = R(2, 9); return Q(D(a, 1) + ' × ' + b + ' = ?', D(a * b, 2), [D(a * b * 10, 2), D(a * b / 10, 3), D(a * b + 1, 2)]); },
        () => { const a = R(11, 49) / 10, b = R(2, 9) / 10; return Q(D(a, 1) + ' × ' + D(b, 1) + ' = ?', D(a * b, 3), [D(a * b * 10, 3), D(a * b * 100, 3), D(a * b / 10, 4)]); },
      ])();
    },
    function cuboid() {
      const [what, ans, w] = pick([['면', 6, [8, 12, 4]], ['모서리', 12, [6, 8, 10]], ['꼭짓점', 8, [6, 12, 4]]]);
      const shape = pick(['직육면체', '정육면체']);
      return Q(shape + '의 ' + J(what, '은', '는') + ' 모두 몇 개일까요?', ans + '개', w.map(x => x + '개'));
    },
    function average() {
      const k = R(3, 5), m = R(5, 30), xs = [];
      for (let i = 0; i < k - 1; i++) xs.push(m + R(-4, 4));
      const last = m * k - xs.reduce((a, b) => a + b, 0);
      if (last <= 0) return average();
      xs.push(last);
      const sum = xs.reduce((a, b) => a + b, 0);
      return Q(xs.join(', ') + '의 평균은?', m, [m + 1, m - 1, sum, m + 2]);
    },
    function correspond() {
      const k = R(2, 9), x = R(3, 15);
      return pick([
        () => Q('□ = △ × ' + k + '일 때 △가 ' + x + '이면 □는?', x * k, [x + k, x * k + k, x * (k + 1) - 1]),
        () => Q('□ = △ + ' + k + '일 때 △가 ' + x + '이면 □는?', x + k, [x * k, x + k + 1, x - k > 0 ? x - k : x + k + 2]),
      ])();
    },
  ];

  /* ---------- 6학년 ---------- */
  const G6 = [
    function fracDivN() {
      const d = R(3, 9), n = coN(d), w = R(2, 6);
      return Q('[' + n + '/' + d + '] ÷ ' + w + ' = ?', F(n, d * w), [F(n * w, d), F(n, d + w), F(w * d, n), F(n + 1, d * w)]);
    },
    function fracDivF() {
      return pick([
        () => { const d = R(4, 12), b = R(1, 3), k = R(2, 5), a = b * k; if (a >= d) return fracDivF(); return Q('[' + a + '/' + d + '] ÷ [' + b + '/' + d + '] = ?', k, [F(a * b, d), F(b, a), k + 1, F(a, d * b)]); },
        () => { const d1 = R(2, 7), n1 = coN(d1), d2 = R(2, 8), n2 = coN(d2); if (d1 === d2) return fracDivF(); return Q('[' + n1 + '/' + d1 + '] ÷ [' + n2 + '/' + d2 + '] = ?', F(n1 * d2, d1 * n2), [F(n1 * n2, d1 * d2), F(d1 * n2, n1 * d2), F(n1 * d2 + 1, d1 * n2), F(n1 * d2 + 2, d1 * n2), F(n1 * d2, d1 * n2 + 1)]); },
      ])();
    },
    function decDivN() {
      const b = R(2, 9), q = R(11, 99) / 10, a = q * b;
      return Q(D(a, 2) + ' ÷ ' + b + ' = ?', D(q, 2), [D(q * 10, 2), D(q / 10, 3), D(q + 0.1, 2), D(q + 1, 2)]);
    },
    function decDivD() {
      const b = R(2, 9) / 10, q = R(3, 15), a = q * b;
      return Q(D(a, 2) + ' ÷ ' + D(b, 1) + ' = ?', String(q), [D(q / 10, 2), String(q * 10), String(q + 1), D(q / 100, 3)]);
    },
    function ratioDec() {
      const b = pick([2, 4, 5, 8, 10, 20, 25]), a = R(1, b - 1);
      return pick([
        () => Q(a + ' : ' + b + '의 비율을 소수로 나타내면?', D(a / b, 4), [D(b / a, 3), D(a / b + 0.1, 4), D(a / (b * 10), 4), D(a / b * 10, 4)]),
        () => Q(a + ' : ' + b + '의 비율을 백분율로 나타내면?', D(a / b * 100, 2) + '%', [D(a / b * 10, 3) + '%', D(a / b * 1000, 1) + '%', D(b / a * 100, 1) + '%', D(a / b * 100 + 5, 2) + '%']),
      ])();
    },
    function percentOf() {
      const p = pick([10, 20, 25, 30, 40, 50, 60, 75]), base = pick([20, 40, 60, 80, 100, 120, 200, 400]);
      const ans = base * p / 100;
      if (ans !== Math.floor(ans)) return percentOf();
      return Q(base + '의 ' + p + '%는 얼마일까요?', ans, [base * p / 10, ans + 10, base - ans, p]);
    },
    function prism() {
      const ns = [[3, '삼'], [4, '사'], [5, '오'], [6, '육'], [7, '칠'], [8, '팔']];
      const [n, nm] = pick(ns);
      return pick([
        () => { const [w, a] = pick([['면', n + 2], ['모서리', n * 3], ['꼭짓점', n * 2]]); return Q(nm + '각기둥의 ' + J(w, '은', '는') + ' 몇 개일까요?', a + '개', [(n + 2) + '개', (n * 3) + '개', (n * 2) + '개', (n + 1) + '개', (n * 2 + 1) + '개']); },
        () => { const [w, a] = pick([['면', n + 1], ['모서리', n * 2], ['꼭짓점', n + 1]]); return Q(nm + '각뿔의 ' + J(w, '은', '는') + ' 몇 개일까요?', a + '개', [(n + 2) + '개', (n * 3) + '개', (n * 2) + '개', (n + 1) + '개', n + '개']); },
      ])();
    },
    function volume() {
      const a = R(2, 9), b = R(2, 9), c = R(2, 9);
      return pick([
        () => Q('가로 ' + a + 'cm, 세로 ' + b + 'cm, 높이 ' + c + 'cm인 직육면체의 부피는?', (a * b * c) + 'cm³', [((a * b + b * c + a * c) * 2) + 'cm³', (a + b + c) + 'cm³', (a * b * c * 2) + 'cm³', (a * b * c + a * b) + 'cm³', (a * b * c + 10) + 'cm³']),
        () => Q('한 모서리가 ' + a + 'cm인 정육면체의 부피는?', (a * a * a) + 'cm³', [(a * a * 6) + 'cm³', (a * 12) + 'cm³', (a * a) + 'cm³', (a * a * a + a) + 'cm³', (a * 3) + 'cm³']),
        () => Q('한 모서리가 ' + a + 'cm인 정육면체의 겉넓이는?', (a * a * 6) + 'cm²', [(a * a * a) + 'cm²', (a * a * 4) + 'cm²', (a * 6) + 'cm²', (a * a * 6 + a) + 'cm²', (a * a * 8) + 'cm²']),
        () => Q('가로 ' + a + 'cm, 세로 ' + b + 'cm, 높이 ' + c + 'cm인 직육면체의 겉넓이는?', ((a * b + b * c + a * c) * 2) + 'cm²', [(a * b * c) + 'cm²', (a * b + b * c + a * c) + 'cm²', ((a * b + b * c + a * c) * 2 + a * b) + 'cm²', ((a * b + b * c + a * c) * 2 + 10) + 'cm²', (a * b * 6) + 'cm²']),
      ])();
    },
    function m3() {
      const k = R(2, 9);
      return Q(k + 'm³는 몇 cm³일까요?', N(k * 1000000) + 'cm³', [N(k * 1000) + 'cm³', N(k * 100) + 'cm³', N(k * 10000) + 'cm³']);
    },
    function proportion() {
      const a = R(2, 9), b = R(2, 9), k = R(2, 6);
      if (a === b) return proportion();
      return Q('비례식 ' + a + ' : ' + b + ' = ' + (a * k) + ' : □에서 □에 알맞은 수는?', b * k, [a * k, b + k, b * k + 1, a * b]);
    },
    function share() {
      const a = R(1, 5), b = R(2, 7), k = R(3, 9), tot = (a + b) * k;
      if (a === b) return share();
      return Q('사탕 ' + tot + '개를 ' + a + ' : ' + b + '로 나누면 ' + a + '에 해당하는 몫은 몇 개일까요?', (a * k) + '개', [(b * k) + '개', (a * k + 1) + '개', (tot - a) + '개', (a * k - 1) + '개']);
    },
    function simplest() {
      const a = R(1, 7), b = R(2, 9); if (a === b || gcd(a, b) !== 1) return simplest();
      const k = R(2, 8);
      return Q(J((a * k) + ' : ' + (b * k), '을', '를') + ' 가장 간단한 자연수의 비로 나타내면?', a + ' : ' + b, [b + ' : ' + a, (a * 2) + ' : ' + (b * 2) === (a * k) + ' : ' + (b * k) ? (a + 1) + ' : ' + b : (a * 2) + ' : ' + (b * 2), a + ' : ' + (b + 1), (a + 1) + ' : ' + (b + 1)]);
    },
    function circleQ() {
      const r = R(2, 10);
      return pick([
        () => Q('지름이 ' + (r * 2) + 'cm인 원의 원주는? (원주율 3.14)', D(r * 2 * 3.14, 2) + 'cm', [D(r * 3.14, 2) + 'cm', D(r * r * 3.14, 2) + 'cm', D(r * 4 * 3.14, 2) + 'cm', D(r * 2 * 3.14 + 1, 2) + 'cm', D((r * 2 + 1) * 3.14, 2) + 'cm']),
        () => Q('반지름이 ' + r + 'cm인 원의 넓이는? (원주율 3.14)', D(r * r * 3.14, 2) + 'cm²', [D(r * 2 * 3.14, 2) + 'cm²', D(r * 4 * 3.14, 2) + 'cm²', D(r * r * 3.14 * 2, 2) + 'cm²', D((r + 1) * (r + 1) * 3.14, 2) + 'cm²', D(r * r * 3, 2) + 'cm²']),
        () => Q('원주가 ' + D(r * 2 * 3.14, 2) + 'cm인 원의 지름은? (원주율 3.14)', (r * 2) + 'cm', [r + 'cm', (r * 4) + 'cm', (r * 2 + 1) + 'cm']),
      ])();
    },
  ];

  const MATH_GEN = { 3: G3, 4: G4, 5: G5, 6: G6 };
  // 학년 문제 하나 만들기. 혹시 오류가 나면 다른 단원으로 다시
  function make(grade) {
    const list = MATH_GEN[grade] || G3;
    for (let i = 0; i < 20; i++) {
      try {
        const r = pick(list)();
        if (r && r.length === 5 && new Set(r.slice(1)).size === 4) return r;
      } catch (e) { }
    }
    return ['2 + 3 = ?', '5', '4', '6', '7'];
  }
  return { make, MATH_GEN };
})();

function makeMathQuestion(grade) { return MathQ.make(Number(grade) || 3); }

;
