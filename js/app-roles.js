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

/* ===== js/roles/core.js ===== */
/* 직업(역할) 시스템 공통 부분
 *
 * 새 직업 추가 방법:
 *   1) js/roles/ 에 새 파일을 만들고 registerRole({...}) 을 부른다 (아래 항목 참고)
 *   2) index.html, host.html 에 <script src="js/roles/새파일.js"> 한 줄을 추가한다 (core.js 뒤, engine.js 앞)
 *
 * registerRole 항목
 *   id, name, icon, team('crew'|'impostor'|'neutral'), desc(설명)
 *   type      : 'active'(버튼으로 사용) | 'passive'(저절로 발동)
 *   target    : 'player'(가까운 사람) | 'body'(가까운 시체) | 'meeting'(회의 중 1명 고르기) | 'none'
 *   cooldown  : 다시 쓰기까지 걸리는 초, firstCooldown: 게임 시작·회의 뒤 첫 대기 초 (없으면 cooldown)
 *   uses      : 게임당 사용 횟수 (null 이면 제한 없음)
 *   harmful   : 중립 중 '해로운' 직업이면 true (보안요원이 잡으면 성공)
 *   btn, label: 능력 버튼의 아이콘과 글자
 *   use(api, me, action)        : 방장 엔진에서 능력을 처리. 성공하면 true
 *   onDeath(api, me, killer, opts) : 내가 탈락했을 때 (패시브). opts.bomb 이면 폭탄으로 탈락
 *   onEject(api, me)            : 내가 투표로 추방됐을 때. true 를 돌려주면 게임이 끝난 것
 *   그 밖의 표시: voteWeight(투표 수), vents(환풍구), quickFix(바로 수리), noKill(탈락시키기 못 씀), sabHalf,
 *     speed·vision·lightsVision(화면에서 이동 속도·시야 배율), bounty(현상금 목표), coWin(살아 있으면 함께 승리),
 *     alarm(근처 탈락 알림), ventLog(회의 때 환풍구 사용자 수)
 */
'use strict';

const ROLE_DEFS = {};
const TEAM_LABEL = { crew: '🧑‍🚀 크루원', impostor: '🔪 배신자', neutral: '🎭 중립' };
const ROLE_ORDER = [];

function registerRole(def) {
  ROLE_DEFS[def.id] = Object.assign({
    type: 'active', target: 'none', cooldown: 0, firstCooldown: null, uses: null,
    harmful: false, btn: '✨', label: '능력',
  }, def);
  ROLE_ORDER.push(def.id);
}
function roleDef(id) { return ROLE_DEFS[id] || null; }
function rolesOfTeam(team) { return ROLE_ORDER.map(id => ROLE_DEFS[id]).filter(r => r.team === team); }
// 수집가 목표: 전체 인원의 20%, 소수점은 올림, 최소 2개
function collectorGoal(n) { return Math.max(2, Math.ceil(n * 0.2)); }

// 대기실의 직업 설정 화면 (방장·선생님 공용). settings.jobs 에 꺼진 직업이 { id: false } 로 들어간다
function renderJobSettings(box, settings, onChange) {
  const off = settings.jobs || {};
  const sig = JSON.stringify(off) + '|' + settings.neutrals;
  if (box.dataset.sig === sig) return;
  box.dataset.sig = sig;
  box.innerHTML = '';
  const det = document.createElement('details');
  det.className = 'jobs-box';
  if (box.dataset.open) det.open = true;
  det.addEventListener('toggle', () => { box.dataset.open = det.open ? '1' : ''; });
  const onCount = ROLE_ORDER.filter(id => off[id] !== false).length;
  const sum = document.createElement('summary');
  sum.textContent = '🎭 직업 설정 (켜진 직업 ' + onCount + '개 / 중립 ' + settings.neutrals + '명)';
  det.appendChild(sum);
  const nl = document.createElement('label');
  nl.className = 'setrow';
  nl.innerHTML = '중립 인원 (6명 이상일 때) <select><option value="0">0명</option><option value="1">1명</option><option value="2">2명</option><option value="3">3명</option></select>';
  const sel = nl.querySelector('select');
  sel.value = String(settings.neutrals);
  sel.onchange = () => onChange({ neutrals: Number(sel.value) });
  det.appendChild(nl);
  ['crew', 'impostor', 'neutral'].forEach(team => {
    const h = document.createElement('div');
    h.className = 'jobs-team';
    h.textContent = TEAM_LABEL[team];
    det.appendChild(h);
    const g = document.createElement('div');
    g.className = 'jobs-grid';
    rolesOfTeam(team).forEach(r => {
      const l = document.createElement('label');
      l.title = r.desc;
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = off[r.id] !== false;
      cb.onchange = () => {
        const next = Object.assign({}, off);
        if (cb.checked) delete next[r.id]; else next[r.id] = false;
        onChange({ jobs: next });
      };
      l.appendChild(cb);
      l.appendChild(document.createTextNode(r.icon + ' ' + r.name));
      g.appendChild(l);
    });
    det.appendChild(g);
  });
  const hint = document.createElement('p');
  hint.className = 'hint';
  hint.innerHTML = '모든 학생이 직업을 하나씩 받아요. 켜진 직업이 사람보다 적으면 같은 직업이 겹칠 수 있어요. <a href="roles.html" target="_blank" style="color:var(--accent)">📖 직업 설명서</a>';
  det.appendChild(hint);
  box.appendChild(det);
}

;

/* ===== js/roles/sheriff.js ===== */
/* 크루원: 보안요원
 * - 체포하면 상대는 무조건 탈락한다 (수호대원 보호막도 소용없음).
 * - 상대가 배신자나 해로운 중립이 아니었다면 보안요원도 함께 탈락한다.
 */
registerRole({
  id: 'sheriff', name: '보안요원', icon: '🔫', team: 'crew',
  desc: '가까이 있는 사람을 체포해서 무조건 탈락시켜요. 배신자를 잡으면 성공! 하지만 크루원이나 무해한 중립을 잡으면 나도 함께 탈락해요.',
  tip: '확실할 때만 체포하세요! 틀리면 나도 함께 탈락해요. 누군가 탈락시키는 장면을 직접 봤을 때가 기회예요.',
  target: 'player', cooldown: 25, firstCooldown: 15,
  btn: '🔫', label: '체포',
  use(api, me, a) {
    const t = a.target;
    if (!api.canReach(me, t)) return false;
    const def = roleDef(api.jobOf(t));
    const guilty = api.teamOf(t) === 'impostor' || (def && def.harmful);
    const who = api.teamOf(t) === 'impostor' ? '배신자' : api.teamOf(t) === 'neutral' ? '중립' : '크루원';
    api.kill(t, me, { force: true });
    if (guilty) {
      api.note(me, '🎯 체포 성공! ' + api.name(t) + '님은 ' + (api.teamOf(t) === 'impostor' ? '배신자' : '해로운 중립') + '였어요.');
    } else {
      api.note(me, '😢 ' + api.name(t) + '님은 ' + who + '이었어요. 보안요원도 함께 탈락했어요.');
      api.kill(me, null, { self: true });
    }
    return true;
  },
});

;

/* ===== js/roles/detective.js ===== */
/* 크루원: 탐정 */
registerRole({
  id: 'detective', name: '탐정', icon: '🔍', team: 'crew',
  desc: '회의 중에 1명을 조사해서 "지난 회의 이후 누군가를 탈락시켰는지"만 알 수 있어요. 게임당 1번! 결과는 나에게만 보여요.',
  tip: '가장 수상한 친구를 조사하세요. 결과를 회의에서 바로 말할지, 숨겨 둘지도 작전이에요.',
  target: 'meeting', uses: 1,
  btn: '🔍', label: '조사',
  use(api, me, a) {
    const t = a.target;
    if (!api.isAlive(t) || t === me) return false;
    const did = api.mem.lastKillers.includes(t);
    api.note(me, '🔍 조사 결과: ' + api.name(t) + '님은 지난 회의 이후 ' + (did ? '누군가를 탈락시켰어요! 🚨' : '아무도 탈락시키지 않았어요.'));
    return true;
  },
});

;

/* ===== js/roles/bell.js ===== */
/* 크루원: 신문고 (패시브) */
registerRole({
  id: 'bell', name: '신문고', icon: '🥁', team: 'crew', type: 'passive',
  desc: '내가 탈락하면, 나를 탈락시킨 사람이 자동으로 신고한 것처럼 바로 회의가 열려요. 범인이 회의를 연 사람으로 표시돼요! (저절로 발동, 폭탄으로 탈락하면 발동하지 않아요)',
  tip: '혼자 다녀도 괜찮아요. 내가 탈락하면 범인이 바로 드러나니까 배신자가 나를 함부로 건드리지 못해요.',
  onDeath(api, me, killer, opts) {
    if (opts && opts.bomb) return;   // 폭탄에 터지면 신고되지 않는다
    if (killer && killer !== me) api.autoReport(killer, me);
  },
});

;

/* ===== js/roles/bomber.js ===== */
/* 배신자: 폭탄광
 * - 가까운 1명에게 폭탄을 붙인다. 20초 뒤 그때 폭탄을 들고 있는 사람이 탈락한다.
 * - 폭탄을 든 사람은 가까운 사람에게 넘길 수 있다(넘기기 쿨다운 3초, 폭탄광에게는 못 넘김).
 * - 회의가 시작되면 폭탄은 사라지고, 폭탄광의 쿨다운은 처음부터 다시 시작한다.
 * - 폭탄은 한 번에 하나만. 폭탄으로 탈락해도 시체가 남는다.
 * - 폭탄광은 일반 탈락시키기를 쓸 수 없고 폭탄으로만 탈락시킨다 (noKill).
 * 폭탄의 상태는 엔진(api.mem.bomb)에 있고, 넘기기·폭발은 engine.js 가 처리한다.
 */
const BOMB_SEC = 20;
const BOMB_PASS_SEC = 3;
registerRole({
  id: 'bomber', name: '폭탄광', icon: '💣', team: 'impostor', noKill: true,
  desc: '가까운 사람에게 20초짜리 폭탄을 붙여요. 폭탄은 사람들끼리 넘길 수 있고, 터질 때 들고 있는 사람이 탈락해요. 폭탄광은 폭탄으로만 탈락시킬 수 있어요!',
  tip: '폭탄을 붙인 뒤에는 멀리 떨어지세요. 친구들끼리 폭탄을 주고받으며 범인이 헷갈려요!',
  target: 'player', cooldown: 30, firstCooldown: 15,
  btn: '💣', label: '폭탄',
  use(api, me, a) {
    const t = a.target;
    if (api.mem.bomb) { api.note(me, '💣 폭탄은 한 번에 하나만 쓸 수 있어요.'); return false; }
    if (t === me || !api.canReach(me, t)) return false;
    const at = api.now() + BOMB_SEC * 1000;
    api.mem.bomb = { holder: t, owner: me, at, passReady: api.now() + BOMB_PASS_SEC * 1000 };
    api.secret(t, { bomb: { until: at, passReady: api.mem.bomb.passReady } });
    api.saveMem();
    return true;
  },
});

;

/* ===== js/roles/morph.js ===== */
/* 배신자: 변신술사 */
const MORPH_SEC = 20;
registerRole({
  id: 'morph', name: '변신술사', icon: '🎭', team: 'impostor',
  desc: '가까이 있는 친구의 모습(색깔·이름·모자)으로 20초 동안 변신해요. 보안 카메라도 속일 수 있지만 회의 화면에서는 진짜 모습이 보여요.',
  tip: '변신한 모습으로 탈락시키면 엉뚱한 친구가 의심받아요.',
  target: 'player', cooldown: 30, firstCooldown: 10,
  btn: '🎭', label: '변신',
  use(api, me, a) {
    const t = a.target;
    if (t === me || !api.canReach(me, t, 2.5)) return false;
    api.HS.disguise = api.HS.disguise || {};
    api.HS.disguise[me] = { as: t, until: api.now() + MORPH_SEC * 1000 };
    return true;
  },
});

;

/* ===== js/roles/alien.js ===== */
/* 중립: 관종 외계인 (패시브) */
registerRole({
  id: 'alien', name: '관종 외계인', icon: '👽', team: 'neutral', type: 'passive',
  desc: '회의에서 투표로 우주에 추방되면 나 혼자 승리해요! 적당히 수상하게 행동해서 표를 모아 보세요. (저절로 발동)',
  tip: '너무 티 나면 아무도 안 믿어 줘요. 적당히 수상하게!',
  onEject(api, me) {
    api.endGame('neutral', '👽 관종 외계인 ' + api.name(me) + '님이 추방되어 혼자 승리했어요!', me);
    return true;
  },
});

;

/* ===== js/roles/collector.js ===== */
/* 중립: 수집가
 * 시체를 모아요. 전체 인원의 20%(소수점 올림, 최소 2개)만큼 모으면 혼자 승리. 모은 시체는 사라져서 신고할 수 없다.
 */
registerRole({
  id: 'collector', name: '수집가', icon: '🧺', team: 'neutral',
  desc: '탈락한 친구의 몸을 모아요. 전체 인원의 20%(소수점 올림, 최소 2개)만큼 모으면 혼자 승리! 모은 몸은 사라져서 아무도 신고할 수 없어요.',
  tip: '다른 친구가 신고하기 전에 빨리 모으세요. 모으는 장면을 들키면 의심받아요.',
  target: 'body', cooldown: 8, firstCooldown: 0,
  btn: '🧺', label: '수집',
  use(api, me, a) {
    const t = a.body;
    const body = api.HS.bodies && api.HS.bodies[t];
    const p = api.pos(me);
    if (!body || !p || dist(p, body) > GAME.REPORT_RANGE * 1.8) return false;
    delete api.HS.bodies[t];
    api.mem.collected[me] = (api.mem.collected[me] || 0) + 1;
    const n = api.mem.collected[me], goal = collectorGoal(api.totalPlayers());
    api.secret(me, { collected: n });
    api.saveMem();
    api.note(me, '🧺 ' + n + ' / ' + goal + '개 모았어요!');
    if (n >= goal) api.endGame('neutral', '🧺 수집가 ' + api.name(me) + '님이 ' + goal + '개를 모두 모아 혼자 승리했어요!', me);
    return true;
  },
});

;

/* ===== js/roles/medic.js ===== */
/* 크루원: 의무관 — 어디서나 생체 신호 보기 (화면에서만 처리) */
registerRole({
  id: 'medic', name: '의무관', icon: '🩺', team: 'crew',
  desc: '어디에 있든 [생체 신호] 버튼으로 누가 탈락했는지 바로 볼 수 있어요.',
  tip: '생체 신호를 자주 확인해서 누가 언제 탈락했는지 회의 때 알려 주세요.',
  target: 'none', client: 'vitals',
  btn: '💓', label: '생체 신호',
});

;

/* ===== js/roles/engineer.js ===== */
/* 크루원: 기술자 — 환풍구 사용 (패시브) */
registerRole({
  id: 'engineer', name: '기술자', icon: '🔧', team: 'crew', type: 'passive',
  vents: true,
  desc: '크루원이지만 환풍구를 타고 이동할 수 있어요. 환풍구 근처에서 [환풍구] 버튼을 누르세요. (배신자로 오해받지 않게 조심!)',
  tip: '환풍구로 미션 장소에 빨리 갈 수 있어요. 하지만 환풍구에서 나오는 걸 들키면 배신자로 의심받아요!',
});

;

/* ===== js/roles/guardian.js ===== */
/* 크루원: 수호대원 — 1명에게 보호막. 다음 회의 전까지 한 번 공격을 막아 준다 */
registerRole({
  id: 'guardian', name: '수호대원', icon: '🛡', team: 'crew',
  desc: '가까운 친구 1명에게 보호막을 씌워요. 다음 회의 전까지 그 친구를 노린 공격(탈락시키기·체포·폭탄)을 한 번 막아 줘요. 나 자신에게는 쓸 수 없어요.',
  tip: '혼자 다니는 친구나 단서를 많이 아는 친구에게 보호막을 씌워 주세요.',
  target: 'player', cooldown: 30, firstCooldown: 15,
  btn: '🛡', label: '보호',
  use(api, me, a) {
    const t = a.target;
    if (t === me || !api.canReach(me, t, 2)) return false;
    api.mem.shields[t] = me;
    api.saveMem();
    api.note(me, '🛡 ' + api.name(t) + '님에게 보호막을 씌웠어요. (다음 회의 전까지)');
    return true;
  },
});

;

/* ===== js/roles/tracker.js ===== */
/* 크루원: 추적자 — 1명을 20초 동안 추적 (화면에 방향 화살표) */
const TRACK_SEC = 20;
registerRole({
  id: 'tracker', name: '추적자', icon: '📍', team: 'crew',
  desc: '가까운 사람 1명에게 추적기를 붙여요. 20초 동안 그 사람이 어디 있는지 화면 가장자리 화살표와 지도로 볼 수 있어요.',
  tip: '수상한 친구에게 추적기를 붙이고, 그 친구가 어디로 가는지 지켜보세요.',
  target: 'player', cooldown: 40, firstCooldown: 15,
  btn: '📍', label: '추적',
  use(api, me, a) {
    const t = a.target;
    if (!api.canReach(me, t, 2)) return false;
    api.secret(me, { track: { id: t, until: api.now() + TRACK_SEC * 1000 } });
    return true;
  },
});

;

/* ===== js/roles/captain.js ===== */
/* 크루원: 함장 — 투표가 2표로 계산 (패시브) */
registerRole({
  id: 'captain', name: '함장', icon: '🎖', team: 'crew', type: 'passive',
  voteWeight: 2,
  desc: '회의에서 내 투표가 2표로 계산돼요. 신중하게 투표하세요! (저절로 발동)',
  tip: '내 표가 2표라서 회의 결과를 바꿀 수 있어요. 확실하지 않으면 건너뛰기도 좋은 선택이에요.',
});

;

/* ===== js/roles/coroner.js ===== */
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

;

/* ===== js/roles/signaler.js ===== */
/* 크루원: 통신병 — 회의 중 무작위 1명의 진영 힌트 (게임당 2번) */
registerRole({
  id: 'signaler', name: '통신병', icon: '📡', team: 'crew',
  desc: '회의 중에 버튼을 누르면 무작위로 고른 1명이 "믿을 만한지(크루원)" 또는 "수상한지(배신자 또는 중립)" 알려 줘요. 게임당 2번! 결과는 나에게만 보여요.',
  tip: '"수상해요"가 나와도 중립일 수 있어요. 다른 단서와 함께 생각하세요.',
  target: 'meeting', pick: false, uses: 2,
  btn: '📡', label: '도청',
  use(api, me) {
    const cand = Object.keys(api.HS.alive).filter(id => api.isAlive(id) && id !== me);
    if (!cand.length) return false;
    const t = cand[Math.floor(Math.random() * cand.length)];
    const ok = api.teamOf(t) === 'crew';
    api.note(me, '📡 도청 결과: ' + api.name(t) + '님은 ' + (ok ? '믿을 만해요 (크루원) ✅' : '수상해요 (배신자 또는 중립) ⚠️'));
    return true;
  },
});

;

/* ===== js/roles/mechanic.js ===== */
/* 크루원: 수리공 — 방해 공작을 미니게임 없이 바로 고침 (패시브) */
registerRole({
  id: 'mechanic', name: '수리공', icon: '🛠', team: 'crew', type: 'passive',
  quickFix: true,
  desc: '정전·통신 장애·산소 고장을 미니게임 없이 버튼 한 번으로 바로 고쳐요. (엔진 과열은 다른 친구와 함께 눌러야 해요)',
  tip: '방해 공작이 나면 제일 먼저 달려가세요. 미니게임 없이 바로 고칠 수 있어요.',
});

;

/* ===== js/roles/invisible.js ===== */
/* 배신자: 투명 요원 — 10초 동안 아무에게도(카메라에도) 보이지 않음 */
const INVIS_SEC = 10;
registerRole({
  id: 'invisible', name: '투명 요원', icon: '👻', team: 'impostor',
  desc: '10초 동안 투명해져서 아무에게도 보이지 않아요. 보안 카메라에도 안 찍혀요! 회의가 열리면 풀려요.',
  tip: '투명해진 동안 다가가서 탈락시키고, 바로 멀어지세요.',
  target: 'none', cooldown: 35, firstCooldown: 15,
  btn: '🫥', label: '투명',
  use(api, me) {
    api.HS.invis = api.HS.invis || {};
    api.HS.invis[me] = api.now() + INVIS_SEC * 1000;
    return true;
  },
});

;

/* ===== js/roles/silencer.js ===== */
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

;

/* ===== js/roles/cleaner.js ===== */
/* 배신자: 청소부 — 탈락한 몸을 치워서 신고하지 못하게 함 */
registerRole({
  id: 'cleaner', name: '청소부', icon: '🧹', team: 'impostor',
  desc: '탈락한 친구의 몸을 깨끗이 치워서 아무도 신고하지 못하게 해요.',
  tip: '몸을 치우면 아무도 신고하지 못해요. 치우는 장면만 들키지 마세요.',
  target: 'body', cooldown: 25, firstCooldown: 10,
  btn: '🧹', label: '청소',
  use(api, me, a) {
    const t = a.body;
    const body = api.HS.bodies && api.HS.bodies[t];
    const p = api.pos(me);
    if (!body || !p || dist(p, body) > GAME.REPORT_RANGE * 1.8) return false;
    delete api.HS.bodies[t];
    return true;
  },
});

;

/* ===== js/roles/hacker.js ===== */
/* 배신자: 해커 — 어디서나 보안 카메라 보기 + 살아 있는 동안 방해 공작 대기시간 절반 */
registerRole({
  id: 'hacker', name: '해커', icon: '💻', team: 'impostor',
  sabHalf: true,
  desc: '어디서나 [카메라] 버튼으로 보안 카메라를 볼 수 있어요. 내가 살아 있는 동안 배신자 팀의 방해 공작 대기시간이 절반으로 줄어요.',
  tip: '카메라로 혼자 있는 친구를 찾아내세요. 방해 공작도 더 자주 쓸 수 있어요.',
  target: 'none', client: 'cams',
  btn: '📹', label: '카메라',
});

;

/* ===== js/roles/broadcaster.js ===== */
/* 크루원: 방송부원 — 어디서나 방송으로 긴급 회의 열기 (게임당 1번) */
registerRole({
  id: 'broadcaster', name: '방송부원', icon: '📢', team: 'crew',
  desc: '어디에 있든 [방송] 버튼으로 긴급 회의를 열 수 있어요. 게임당 1번! (위급한 고장 중이거나 긴급 버튼을 쓸 수 없을 때는 안 돼요)',
  tip: '수상한 장면을 봤는데 긴급 버튼이 멀리 있을 때 쓰세요. 딱 한 번뿐이에요!',
  target: 'none', uses: 1, cooldown: 0, firstCooldown: 15,
  btn: '📢', label: '방송',
  use(api, me) { return api.emergency(me); },
});

;

/* ===== js/roles/watcher.js ===== */
/* 크루원: 감시자 — 1명에게 감시 표식. 25초 안에 그 사람이 탈락시키기·직업 능력·방해 공작을 쓰면 나에게 알림 */
const WATCH_SEC = 25;
registerRole({
  id: 'watcher', name: '감시자', icon: '👁', team: 'crew',
  desc: '가까운 사람 1명을 25초 동안 몰래 감시해요. 그동안 그 사람이 누군가를 탈락시키거나, 직업 능력이나 방해 공작을 쓰면 나에게 바로 알려 줘요. 결과는 나에게만 보여요.',
  tip: '가장 의심되는 친구를 감시하고, 조금 떨어져서 지켜보세요.',
  target: 'player', cooldown: 35, firstCooldown: 15,
  btn: '👁', label: '감시',
  use(api, me, a) {
    const t = a.target;
    if (t === me || !api.canReach(me, t, 2)) return false;
    api.mem.watch[t] = { by: me, until: api.now() + WATCH_SEC * 1000 };
    api.saveMem();
    api.note(me, '👁 ' + api.name(t) + '님을 ' + WATCH_SEC + '초 동안 감시해요.');
    return true;
  },
});

;

/* ===== js/roles/runner.js ===== */
/* 크루원: 육상부 — 다른 사람보다 빨리 달림 (패시브, 화면에서만 처리) */
registerRole({
  id: 'runner', name: '육상부', icon: '🏃', team: 'crew', type: 'passive',
  speed: 1.3,
  desc: '다른 친구들보다 1.3배 빨리 달려요. 사건 현장에 제일 먼저 달려가 보세요! (저절로 발동)',
  tip: '빠른 발로 미션을 먼저 끝내고, 사건이 나면 가장 먼저 달려가 보세요.',
});

;

/* ===== js/roles/lookout.js ===== */
/* 크루원: 관측병 — 더 멀리 보고, 정전에도 덜 어두움 (패시브, 화면에서만 처리) */
registerRole({
  id: 'lookout', name: '관측병', icon: '🔭', team: 'crew', type: 'passive',
  vision: 1.35, lightsVision: 0.5,
  desc: '다른 크루원보다 더 멀리 볼 수 있고, 정전이 되어도 덜 어두워요. (저절로 발동)',
  tip: '멀리 보이니까 넓은 방 가운데에 서서 누가 어디로 가는지 지켜보세요.',
});

;

/* ===== js/roles/trapper.js ===== */
/* 배신자: 덫사냥꾼 — 지금 선 자리에 보이지 않는 덫. 밟은 사람은 5초 동안 못 움직임
 * 덫은 한 사람당 2개까지(3번째를 놓으면 가장 오래된 덫이 사라짐), 회의가 열리면 모두 사라진다.
 * 밟았는지는 엔진(engine.js)이 0.25초마다 확인한다. 배신자는 걸리지 않는다.
 */
const TRAP_STUN_SEC = 5;
const TRAP_MAX = 2;
const TRAP_RANGE = 45;
registerRole({
  id: 'trapper', name: '덫사냥꾼', icon: '🪤', team: 'impostor',
  desc: '지금 서 있는 자리에 보이지 않는 덫을 놓아요(2개까지). 덫을 밟은 친구는 5초 동안 움직일 수 없어요. 배신자는 걸리지 않고, 회의가 열리면 덫이 모두 사라져요.',
  tip: '친구들이 자주 지나가는 통로나 문 앞에 덫을 놓으세요.',
  target: 'none', cooldown: 20, firstCooldown: 10,
  btn: '🪤', label: '덫',
  use(api, me) {
    const p = api.pos(me);
    if (!p || p.v) return false;
    const mine = api.mem.traps.filter(t => t.by === me);
    if (mine.length >= TRAP_MAX) api.mem.traps.splice(api.mem.traps.indexOf(mine[0]), 1);
    api.mem.traps.push({ by: me, x: Math.round(p.x), y: Math.round(p.y) });
    api.saveMem();
    api.secret(me, { traps: api.mem.traps.filter(t => t.by === me).map(t => ({ x: t.x, y: t.y })) });
    api.note(me, '🪤 덫을 놓았어요. 다른 친구가 밟으면 알려 줄게요.');
    return true;
  },
});

;

/* ===== js/roles/smoker.js ===== */
/* 배신자: 연막탄병 — 지금 있는 방에 12초 동안 연막. 그 방 안의 크루원·중립은 앞이 거의 안 보임 */
const SMOKE_SEC = 12;
registerRole({
  id: 'smoker', name: '연막탄병', icon: '🌫', team: 'impostor',
  desc: '지금 있는 방에 연막탄을 터뜨려요. 12초 동안 그 방 안의 친구들은 앞이 거의 안 보여요. 배신자는 연막 속에서도 잘 보여요. (통로에서는 쓸 수 없어요)',
  tip: '연막 속에서는 크루원이 앞을 거의 못 봐요. 그때가 기회예요!',
  target: 'none', cooldown: 35, firstCooldown: 15,
  btn: '🌫', label: '연막',
  use(api, me) {
    const p = api.pos(me);
    const r = p && !p.v && roomAt(p.x, p.y);
    if (!r) { api.note(me, '🌫 방 안에서만 연막탄을 쓸 수 있어요.'); return false; }
    api.HS.smoke = { room: r.id, until: api.now() + SMOKE_SEC * 1000 };
    return true;
  },
});

;

/* ===== js/roles/agitator.js ===== */
/* 배신자: 선동가 — 회의에서 투표가 2표 (패시브) */
registerRole({
  id: 'agitator', name: '선동가', icon: '🗣', team: 'impostor', type: 'passive',
  voteWeight: 2,
  desc: '회의에서 내 투표가 2표로 계산돼요. 말솜씨로 친구들을 설득해서 크루원을 추방시켜 보세요! (저절로 발동)',
  tip: '회의에서 자신 있게 말하세요. 함장인 척하는 것도 작전이에요.',
});

;

/* ===== js/roles/bounty.js ===== */
/* 중립: 현상금 사냥꾼 — 목표 1명을 회의에서 추방시키면 혼자 승리
 * 목표는 게임이 시작될 때 정해진다. 목표가 추방이 아닌 다른 이유로 탈락하거나 나가면 새 목표가 생긴다.
 * 목표 정하기·승리 판정은 engine.js 가 처리한다 (def.bounty).
 */
registerRole({
  id: 'bounty', name: '현상금 사냥꾼', icon: '🎯', team: 'neutral', type: 'passive',
  bounty: true, harmful: true,
  desc: '게임이 시작되면 목표 1명이 정해져요. 그 친구를 회의에서 추방시키면 혼자 승리! 목표가 다른 이유로 탈락하면 새 목표가 생겨요. (저절로 발동)',
  tip: '목표 친구가 수상하다고 회의에서 자연스럽게 말해 보세요.',
});

;

/* ===== js/roles/survivor.js ===== */
/* 중립: 생존왕 — 게임이 끝날 때까지 살아 있으면 이긴 팀과 함께 승리 (패시브) */
registerRole({
  id: 'survivor', name: '생존왕', icon: '🦎', team: 'neutral', type: 'passive',
  coWin: true,
  desc: '어느 팀이 이기든, 게임이 끝날 때 살아 있기만 하면 나도 함께 승리해요! 배신자를 피해 끝까지 살아남으세요. (저절로 발동)',
  tip: '사람이 많은 곳에 붙어 다니면 안전해요. 끝까지 살아남으세요!',
});

;

/* ===== js/roles/radar.js ===== */
/* 크루원: 레이더병 — 내 주변 넓은 원 안에 배신자가 몇 명 있는지 */
const RADAR_RANGE = 520;
registerRole({
  id: 'radar', name: '레이더병', icon: '🛰', team: 'crew',
  desc: '버튼을 누르면 내 주변(넓은 원 안, 같은 층)에 배신자가 몇 명 있는지 알려 줘요. 누구인지는 몰라요! 결과는 나에게만 보여요.',
  tip: '사람이 많은 곳보다 2~3명만 있는 곳에서 쓰면 범인을 좁히기 쉬워요.',
  target: 'none', cooldown: 35, firstCooldown: 20,
  btn: '🛰', label: '탐지',
  use(api, me) {
    const p = api.pos(me);
    if (!p || p.v) return false;
    const n = Object.keys(api.HS.alive).filter(id => {
      const q = api.pos(id);
      return id !== me && api.isAlive(id) && api.teamOf(id) === 'impostor' && q && floorAt(q.y) === floorAt(p.y) && dist(p, q) <= RADAR_RANGE;
    }).length;
    api.note(me, '🛰 내 주변에 배신자가 ' + (n ? n + '명 있어요! ⚠️' : '없어요.'));
    return true;
  },
});

;

/* ===== js/roles/lawyer.js ===== */
/* 크루원: 변호사 — 회의 중 1명을 변호. 이번 회의에서 그 사람이 가장 많은 표를 받아도 추방되지 않음 (게임당 1번) */
registerRole({
  id: 'lawyer', name: '변호사', icon: '🧑‍⚖️', team: 'crew',
  desc: '회의 중에 1명을 골라 변호해요. 이번 회의에서 그 친구가 표를 가장 많이 받아도 추방되지 않아요. 억울한 친구를 지켜 주세요! 게임당 1번, 나 자신은 안 돼요.',
  tip: '억울하게 몰리는 친구를 지켜 주세요. 하지만 배신자를 변호하면 큰일이에요!',
  target: 'meeting', uses: 1,
  btn: '🧑‍⚖️', label: '변호',
  use(api, me, a) {
    const t = a.target;
    if (!api.isAlive(t) || t === me) return false;
    api.mem.defended = t;
    api.saveMem();
    api.note(me, '🧑‍⚖️ ' + api.name(t) + '님을 변호했어요. 이번 회의에서는 추방되지 않아요.');
    return true;
  },
});

;

/* ===== js/roles/photographer.js ===== */
/* 크루원: 사진기자 — 탈락한 몸을 찍으면, 탈락한 순간 그 근처에 있던 사람들 (범인이 섞여 있음) */
registerRole({
  id: 'photographer', name: '사진기자', icon: '📸', team: 'crew',
  desc: '탈락한 친구의 몸을 사진으로 찍으면, 그 친구가 탈락한 순간 근처에 있던 사람들의 이름을 알려 줘요. 그중에 범인이 섞여 있을지도! 결과는 나에게만 보여요.',
  tip: '여러 사진에 자꾸 나오는 친구가 수상해요.',
  target: 'body', cooldown: 20, firstCooldown: 0,
  btn: '📸', label: '촬영',
  use(api, me, a) {
    const t = a.body;
    const body = api.HS.bodies && api.HS.bodies[t];
    const p = api.pos(me);
    if (!body || !p || dist(p, body) > GAME.REPORT_RANGE * 1.8) return false;
    const d = api.mem.deaths[t];
    const near = (d && d.near) || [];
    api.note(me, '📸 ' + api.name(t) + '님이 탈락할 때 근처에 있던 사람: ' + (near.length ? shuffle(near).map(api.name).join(', ') : '아무도 없었어요'));
    return true;
  },
});

;

/* ===== js/roles/locksmith.js ===== */
/* 크루원: 열쇠공 — 배신자가 잠근 문을 모두 바로 연다 (운석으로 잠긴 방은 제외) */
registerRole({
  id: 'locksmith', name: '열쇠공', icon: '🔑', team: 'crew',
  desc: '배신자가 잠근 문을 버튼 한 번으로 모두 열어요. 갇힌 친구를 구해 주세요! (운석·용암으로 잠긴 방은 열 수 없어요)',
  tip: '문이 잠기면 그 안의 친구가 위험할 수 있어요. 빨리 열어 주세요.',
  target: 'none', cooldown: 30, firstCooldown: 10,
  btn: '🔑', label: '문 열기',
  use(api, me) {
    const doors = api.HS.doors || {}, t = api.now();
    const ev = api.HS.event;
    const keep = ev && ev.kind === 'meteor' && ev.hit ? ev.room : null;
    const shut = Object.keys(doors).filter(r => doors[r] > t && r !== keep);
    if (!shut.length) { api.note(me, '🔑 지금 잠긴 문이 없어요.'); return false; }
    shut.forEach(r => { delete doors[r]; });
    api.note(me, '🔑 잠긴 문 ' + shut.length + '곳을 열었어요!');
    return true;
  },
});

;

/* ===== js/roles/firefighter.js ===== */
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

;

/* ===== js/roles/recorder.js ===== */
/* 크루원: 기록관 — 회의가 열릴 때마다 지난 회의 이후 환풍구를 쓴 사람 수 (패시브, engine.js 가 처리) */
registerRole({
  id: 'recorder', name: '기록관', icon: '📓', team: 'crew', type: 'passive',
  ventLog: true,
  desc: '회의가 열릴 때마다, 지난 회의 이후 환풍구를 쓴 사람이 몇 명인지 알려 줘요. (기술자도 환풍구를 쓸 수 있으니 조심!) (저절로 발동)',
  tip: '환풍구를 쓴 사람 수가 배신자 수보다 많으면 기술자가 있다는 뜻이에요.',
});

;

/* ===== js/roles/analyst.js ===== */
/* 크루원: 분석가 — 지금 살아 있는 배신자 수 (게임당 2번) */
registerRole({
  id: 'analyst', name: '분석가', icon: '🧮', team: 'crew',
  desc: '버튼을 누르면 지금 살아 있는 배신자가 몇 명인지 알려 줘요. 게임당 2번! 결과는 나에게만 보여요.',
  tip: '누군가 추방된 뒤에 써 보면, 그 친구가 배신자였는지 알 수 있어요.',
  target: 'none', uses: 2, cooldown: 20, firstCooldown: 30,
  btn: '🧮', label: '분석',
  use(api, me) {
    const n = Object.keys(api.HS.alive).filter(id => api.isAlive(id) && api.teamOf(id) === 'impostor').length;
    api.note(me, '🧮 지금 살아 있는 배신자는 ' + n + '명이에요.');
    return true;
  },
});

;

/* ===== js/roles/alarm.js ===== */
/* 크루원: 경보병 — 내 근처(같은 층)에서 누군가 탈락하면 바로 알림 (패시브, engine.js 가 처리) */
const ALARM_RANGE = 650;
registerRole({
  id: 'alarm', name: '경보병', icon: '🚨', team: 'crew', type: 'passive',
  alarm: true,
  desc: '내 근처에서 누군가 탈락하면 어느 방 쪽인지 바로 알려 줘요. 누가 했는지는 몰라요! (저절로 발동)',
  tip: '알림이 오면 바로 그 방으로 가 보세요. 범인이 아직 근처에 있을지도 몰라요!',
});

;
