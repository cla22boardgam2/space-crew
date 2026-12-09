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
