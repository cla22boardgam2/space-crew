'use strict';
/* 자동으로 만든 파일입니다. 직접 고치지 마세요. 원래 파일을 고친 뒤 node tools/bump.js 를 실행하세요. */

/* ===== js/config.js ===== */
/*
 * ===== Firebase 설정 =====
 * 설치안내.md 의 순서대로 Firebase 프로젝트를 만든 뒤,
 * 아래 null 을 Firebase 콘솔에서 복사한 설정 객체로 바꿔 넣으세요.
 *
 * 예시)
 * window.FIREBASE_CONFIG = {
 *   apiKey: "AIza....",
 *   authDomain: "space-crew-xxxx.firebaseapp.com",
 *   databaseURL: "https://space-crew-xxxx-default-rtdb.asia-southeast1.firebasedatabase.app",
 *   projectId: "space-crew-xxxx",
 *   appId: "1:1234:web:abcd"
 * };
 *
 * null 로 두면 '로컬 테스트 모드'로 동작합니다.
 * (같은 컴퓨터, 같은 브라우저의 여러 탭끼리만 연결됩니다. 수업 전 혼자 시험해 볼 때 사용)
 */
window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyCFVb0so9zPrQU1cWrAHHMHamd3-YzEb1g",
  authDomain: "space-crew-c8049.firebaseapp.com",
  databaseURL: "https://space-crew-c8049-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "space-crew-c8049",
  storageBucket: "space-crew-c8049.firebasestorage.app",
  messagingSenderId: "834772361571",
  appId: "1:834772361571:web:4063046a57a0a3d81e3356"
};

/* ===== 반별 서버 =====
 * 다른 선생님은 자기 Firebase 데이터베이스를 만든 뒤, 게임 주소 끝에 ?db=데이터베이스주소 를 붙여 쓴다.
 *   예) https://cla22boardgam2.github.io/space-crew/?db=myclass-default-rtdb.asia-southeast1.firebasedatabase.app
 * 한 번 이 주소로 열면 그 태블릿은 다음부터 주소 없이 열어도 같은 서버를 쓴다(기억).
 * ?db=default 로 열면 기억을 지우고 기본 서버로 돌아간다. 서버 주소 만들기는 setup.html 에서 안내.
 */
(function () {
  function normDb(v) {
    v = String(v || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    return /^[a-z0-9][a-z0-9-]*(\.[a-z0-9-]+)*\.(firebasedatabase\.app|firebaseio\.com)$/.test(v) ? v : null;
  }
  window.normDbHost = normDb;
  var q = null, saved = null;
  try { q = new URLSearchParams(location.search).get('db'); } catch (e) { }
  try { saved = localStorage.getItem('sc_db'); } catch (e) { }
  if (q === 'default') { saved = null; try { localStorage.removeItem('sc_db'); } catch (e) { } }
  else if (q && normDb(q)) { saved = normDb(q); try { localStorage.setItem('sc_db', saved); } catch (e) { } }
  if (saved && normDb(saved)) {
    window.CLASS_DB = normDb(saved);
    window.FIREBASE_CONFIG = { databaseURL: 'https://' + window.CLASS_DB };
  }
})();

;

/* ===== js/net.js ===== */
/* 네트워크 계층: Firebase Realtime Database 또는 로컬 테스트(BroadcastChannel) */
(function () {
  'use strict';

  function parts(p) { return String(p).split('/').filter(Boolean); }
  function clone(v) { return v === undefined ? null : JSON.parse(JSON.stringify(v)); }
  function isEmptyObj(o) { return o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === 0; }
  function getAt(root, ps) {
    let o = root;
    for (const k of ps) { if (o == null || typeof o !== 'object') return null; o = o[k]; }
    return o === undefined ? null : o;
  }
  // Firebase 처럼 null 값과 빈 객체는 저장하지 않는다
  function strip(v) {
    if (v === null || v === undefined) return null;
    if (typeof v !== 'object' || Array.isArray(v)) return v;
    const o = {};
    for (const k in v) { const s = strip(v[k]); if (s !== null && !isEmptyObj(s)) o[k] = s; }
    return o;
  }
  function setAt(root, ps, val) {
    val = strip(clone(val));
    if (!ps.length) return (val && typeof val === 'object') ? val : {};
    const chain = [root];
    let o = root;
    for (let i = 0; i < ps.length - 1; i++) {
      const k = ps[i];
      if (o[k] == null || typeof o[k] !== 'object') { if (val === null) return root; o[k] = {}; }
      o = o[k]; chain.push(o);
    }
    const last = ps[ps.length - 1];
    if (val === null || isEmptyObj(val)) delete o[last]; else o[last] = val;
    for (let i = chain.length - 1; i > 0; i--) {
      if (isEmptyObj(chain[i])) delete chain[i - 1][ps[i - 1]]; else break;
    }
    return root;
  }
  function newKey() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  /* ---------- 로컬 테스트 모드 ---------- */
  function LocalNet() {
    const ch = new BroadcastChannel('space-crew-local-v1');
    const me = newKey();
    let store = {};
    const subs = [];
    const onDisc = [];
    let pending = false, synced = false, readyResolve;
    const ready = new Promise(r => (readyResolve = r));

    function notifySoon() {
      if (pending) return;
      pending = true;
      queueMicrotask(() => { pending = false; notify(); });
    }
    function notify() {
      for (const s of subs.slice()) {
        if (s.dead) continue;
        const v = getAt(store, s.ps);
        if (s.kind === 'value') {
          const j = JSON.stringify(v);
          if (j !== s.last) { s.last = j; s.cb(clone(v)); }
        } else {
          const keys = v && typeof v === 'object' ? Object.keys(v) : [];
          for (const k of keys) if (!s.seen.has(k)) s.cb(k, clone(v[k]));
          s.seen = new Set(keys);
        }
      }
    }
    function applyOp(op) {
      if (op.k === 'set') store = setAt(store, parts(op.p), op.v);
      else if (op.k === 'update') {
        for (const key of Object.keys(op.v)) store = setAt(store, parts(op.p).concat(parts(key)), op.v[key]);
      }
      notifySoon();
    }
    function send(op) { applyOp(op); ch.postMessage({ t: 'op', op }); return Promise.resolve(); }

    ch.onmessage = (e) => {
      const m = e.data;
      if (!m) return;
      if (m.t === 'op') applyOp(m.op);
      else if (m.t === 'hello' && synced && Object.keys(store).length) ch.postMessage({ t: 'snap', to: m.from, store });
      else if (m.t === 'snap' && m.to === me && !synced) { synced = true; store = m.store || {}; notifySoon(); readyResolve(); }
    };
    ch.postMessage({ t: 'hello', from: me });
    setTimeout(() => { if (!synced) { synced = true; readyResolve(); } }, 400);
    window.addEventListener('pagehide', () => { for (const op of onDisc) send(op); });

    return {
      mode: 'local',
      ready,
      onConnected: (cb) => { cb(true); return () => { }; },
      now: () => Date.now(),
      set: (p, v) => send({ k: 'set', p, v: clone(v) }),
      update: (p, v) => send({ k: 'update', p, v: clone(v) }),
      remove: (p) => send({ k: 'set', p, v: null }),
      push: (p, v) => { const k = newKey(); send({ k: 'set', p: p + '/' + k, v: clone(v) }); return k; },
      get: (p) => ready.then(() => clone(getAt(store, parts(p)))),
      on: (p, cb) => {
        const s = { kind: 'value', ps: parts(p), cb };
        const v = getAt(store, s.ps);
        s.last = JSON.stringify(v);
        subs.push(s);
        cb(clone(v));
        return () => { s.dead = true; };
      },
      onChildAdded: (p, cb) => {
        const s = { kind: 'child', ps: parts(p), cb, seen: new Set() };
        subs.push(s); notifySoon();
        return () => { s.dead = true; };
      },
      // 항목이 생기거나 바뀌거나 없어질 때 그 항목만 알려 준다
      onChildren: (p, h) => {
        const last = {};
        const s = { kind: 'value', ps: parts(p), last: undefined, cb: v => {
          v = v || {};
          for (const k in v) { const j = JSON.stringify(v[k]); if (!(k in last)) { last[k] = j; h.added && h.added(k, v[k]); } else if (last[k] !== j) { last[k] = j; h.changed && h.changed(k, v[k]); } }
          for (const k in last) if (!(k in v)) { delete last[k]; h.removed && h.removed(k); }
        } };
        const v0 = getAt(store, s.ps);
        s.last = JSON.stringify(v0);
        subs.push(s);
        s.cb(clone(v0));
        return () => { s.dead = true; };
      },
      onDisconnectSet: (p, v) => { onDisc.push({ k: 'set', p, v: clone(v) }); },
      onDisconnectRemove: (p) => { onDisc.push({ k: 'set', p, v: null }); },
    };
  }

  /* ---------- Firebase 모드 ---------- */
  function FireNet(cfg) {
    firebase.initializeApp(cfg);
    const db = firebase.database();
    let offset = 0;
    db.ref('.info/serverTimeOffset').on('value', s => { offset = s.val() || 0; });
    const ref = p => db.ref(p);
    return {
      mode: 'firebase',
      ready: Promise.resolve(),
      // 와이파이가 끊겼다 다시 이어지면 true 가 다시 온다
      onConnected: (cb) => { const r = db.ref('.info/connected'); const h = s => cb(!!s.val()); r.on('value', h); return () => r.off('value', h); },
      now: () => Date.now() + offset,
      set: (p, v) => ref(p).set(clone(v)),
      update: (p, v) => ref(p).update(clone(v)),
      remove: (p) => ref(p).remove(),
      push: (p, v) => { const r = ref(p).push(); r.set(clone(v)); return r.key; },
      get: (p) => ref(p).get().then(s => s.val()),
      on: (p, cb) => { const r = ref(p); const h = s => cb(s.val()); r.on('value', h); return () => r.off('value', h); },
      onChildAdded: (p, cb) => { const r = ref(p); const h = s => cb(s.key, s.val()); r.on('child_added', h); return () => r.off('child_added', h); },
      onChildren: (p, hs) => {
        const r = ref(p);
        const a = s => hs.added && hs.added(s.key, s.val()), c = s => hs.changed && hs.changed(s.key, s.val()), d = s => hs.removed && hs.removed(s.key);
        r.on('child_added', a); r.on('child_changed', c); r.on('child_removed', d);
        return () => { r.off('child_added', a); r.off('child_changed', c); r.off('child_removed', d); };
      },
      onDisconnectSet: (p, v) => ref(p).onDisconnect().set(clone(v)),
      onDisconnectRemove: (p) => ref(p).onDisconnect().remove(),
    };
  }

  window.Net = window.FIREBASE_CONFIG ? FireNet(window.FIREBASE_CONFIG) : LocalNet();
})();

;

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

/* ===== js/maps.js ===== */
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

/* ===== js/engine.js ===== */
/* 게임 판정 엔진: 방장(선생님 화면 또는 방을 만든 학생 태블릿)에서 하나만 돌아갑니다
 *
 * 데이터 위치
 *   rooms/방/state        : 모두가 보는 공개 상태 (살아 있는지, 시체, 회의, 방해 공작 …)
 *   rooms/방/secret/학생  : 그 학생에게만 보내는 비밀 정보 (진영, 직업, 미션, 쿨다운, 폭탄, 조사 결과 …)
 *   rooms/방/engine       : 엔진만 쓰는 기억 (폭탄, 최근에 탈락시킨 사람, 수집 개수) — 방장이 바뀌어도 이어받기 위해 저장
 */
'use strict';

// 빈 방 번호를 찾아 방을 만든다. owner: 방장 id, ownerType: 'teacher' | 'student'
async function createRoom(owner, ownerType) {
  let code = null;
  for (let i = 0; i < 30; i++) {
    const c = String(1000 + Math.floor(Math.random() * 9000));
    if (!(await Net.get('rooms/' + c + '/meta'))) { code = c; break; }
  }
  if (!code) throw new Error('방 번호를 만들지 못했어요');
  await Net.set('rooms/' + code, {
    meta: { createdAt: Net.now(), owner, ownerType },
    settings: DEFAULT_SETTINGS,
    state: { phase: 'lobby', round: 0 },
  });
  return code;
}

async function createEngine(base, myId, onChange) {
  const [hs0, set0] = await Promise.all([Net.get(base + '/state'), Net.get(base + '/settings')]);
  let HS = hs0 || { phase: 'lobby', round: 0 };
  let SET = Object.assign({}, DEFAULT_SETTINGS, set0 || {});
  let P = {}, POS = {};
  let TEAM = {}, JOB = {}, TASKS = {}, ABS = {}, KCD = {};
  let mem = { bomb: null, killedSince: [], lastKillers: [], collected: {}, shields: {}, deaths: {}, silUsed: {}, watch: {}, traps: [], bounty: {} };
  let alive = true;
  const unsubs = [];
  if (HS.map) setMap(HS.map);
  if (HS.phase !== 'lobby') {
    const sec = (await Net.get(base + '/secret')) || {};
    for (const id in sec) {
      TEAM[id] = sec[id].role; JOB[id] = sec[id].job; TASKS[id] = sec[id].tasks || [];
      ABS[id] = sec[id].ab || null; KCD[id] = sec[id].kcd || 0;
    }
    mem = Object.assign(mem, (await Net.get(base + '/engine')) || {});
    mem.killedSince = mem.killedSince || []; mem.lastKillers = mem.lastKillers || []; mem.collected = mem.collected || {};
    mem.shields = mem.shields || {}; mem.deaths = mem.deaths || {}; mem.silUsed = mem.silUsed || {};
    mem.watch = mem.watch || {}; mem.traps = mem.traps || []; mem.bounty = mem.bounty || {};
  }

  const changed = () => { if (alive && onChange) onChange(); };
  const save = () => { if (alive) Net.set(base + '/state', HS); };
  const saveMem = () => { if (alive) Net.set(base + '/engine', mem); };
  const now = () => Net.now();
  const isAlive = id => !!(HS.alive && HS.alive[id]);
  const secret = (id, patch) => { if (alive) Net.update(base + '/secret/' + id, patch); };
  const note = (id, text) => secret(id, { note: { t: now(), text } });
  const name = id => (P[id] && P[id].name) || '??';
  const canReach = (a, b, mult) => {
    if (!isAlive(a) || !isAlive(b) || a === b) return false;
    const pa = POS[a], pb = POS[b];
    if (!pa || !pb || pa.v || pb.v) return false;
    return dist(pa, pb) <= GAME.KILL_RANGE * (mult || 1.8);
  };

  // 직업 코드가 쓰는 도구 모음
  const api = {
    get HS() { return HS; }, get mem() { return mem; },
    now, isAlive, name, note, secret, saveMem, save, canReach,
    teamOf: id => TEAM[id], jobOf: id => JOB[id], pos: id => POS[id], colorOf: id => (P[id] || {}).color,
    totalPlayers: () => Object.keys(HS.alive || {}).length,
    kill: (victim, killer, opts) => killPlayer(victim, killer, opts),
    autoReport: (killer, victim) => { if (HS.phase === 'playing') startMeeting('report', killer, victim); },
    // 어디서나 긴급 회의 (방송부원). 열 수 없으면 알림을 보내고 false
    emergency: id => {
      if (HS.phase !== 'playing' || !isAlive(id)) return false;
      if (HS.sab && SABOTAGE[HS.sab.kind].critical) { note(id, '📢 위급한 고장 중에는 방송할 수 없어요. 먼저 고쳐 주세요!'); return false; }
      const wait = Math.ceil(((HS.buttonReady || 0) - now()) / 1000);
      if (wait > 0) { note(id, '📢 ' + wait + '초 뒤에 방송할 수 있어요.'); return false; }
      startMeeting('emergency', id, null);
      return true;
    },
    endGame: (winner, reason, winnerId) => endGame(winner, reason, winnerId),
  };

  /* ---------- 참가자 + 색깔 배정 ---------- */
  const colorPending = {};
  unsubs.push(Net.on(base + '/players', v => {
    P = v || {};
    const used = new Set(Object.values(P).map(p => p.color).filter(Boolean));
    Object.values(colorPending).forEach(c => used.add(c));
    orderedIds(P).forEach(id => {
      if (P[id].color) { delete colorPending[id]; return; }
      if (colorPending[id]) return;
      const c = COLORS.find(c => !used.has(c.id));
      if (!c) return;
      used.add(c.id); colorPending[id] = c.id;
      Net.update(base + '/players/' + id, { color: c.id });
    });
    // 게임 도중에 나간 사람은 탈락으로 처리
    if (HS.phase !== 'lobby' && HS.phase !== 'ended' && HS.alive) {
      for (const id in HS.alive) if (HS.alive[id] && !P[id]) goneMidGame(id);
    }
    changed();
  }));
  unsubs.push(Net.onChildren(base + '/pos', {
    added: (id, p) => { POS[id] = p; if (p && p.v) ventSeen(id); }, changed: (id, p) => { POS[id] = p; if (p && p.v) ventSeen(id); }, removed: id => { delete POS[id]; },
  }));
  unsubs.push(Net.on(base + '/settings', v => { SET = Object.assign({}, DEFAULT_SETTINGS, v || {}); changed(); }));
  // 다른 사람이 방장이 되면 이 엔진은 멈춘다
  unsubs.push(Net.on(base + '/meta/owner', v => { if (v && v !== myId) destroy(); }));

  /* ---------- 학생 행동 처리 ---------- */
  unsubs.push(Net.onChildAdded(base + '/actions', (key, a) => {
    if (!alive) return;
    Net.remove(base + '/actions/' + key);
    if (!a || !a.pid) return;
    if (a.t && now() - a.t > 10000) return;
    try { handle(a); } catch (e) { console.error(e); }
    changed();
  }));

  // 탈락 처리 (일반 탈락, 보안요원, 폭탄 모두 여기로)
  function killPlayer(victim, killer, opts) {
    opts = opts || {};
    if (!isAlive(victim) || HS.phase !== 'playing') return false;
    // 수호대원의 보호막: 다른 사람의 공격을 한 번 막는다
    if (killer && !opts.self && !opts.force && mem.shields[victim]) {   // 보안요원 체포(force)는 보호막도 뚫는다
      const g = mem.shields[victim];
      delete mem.shields[victim];
      saveMem();
      note(g, '🛡 보호막이 ' + name(victim) + '님을 노린 공격을 막아 냈어요!');
      return false;
    }
    HS.alive[victim] = false;
    mem.deaths[victim] = { t: now(), killer: opts.self ? null : (killer || null) };
    const p = POS[victim] || (killer && POS[killer]) || MAP.button;
    HS.bodies = HS.bodies || {};
    HS.bodies[victim] = { x: p.x, y: p.y };
    if (opts.bomb) HS.bodies[victim].bomb = 1;   // 폭탄으로 터진 몸: 신고할 수 없다
    // 사진기자: 탈락한 순간 근처(같은 층)에 있던 사람 기록 / 경보병: 근처에서 탈락하면 알림
    const bp = HS.bodies[victim], bfl = floorAt(bp.y);
    const nearBody = (id, range) => id !== victim && isAlive(id) && POS[id] && !POS[id].v && floorAt(POS[id].y) === bfl && dist(POS[id], bp) <= range;
    mem.deaths[victim].near = Object.keys(HS.alive).filter(id => nearBody(id, 450));
    Object.keys(HS.alive).forEach(id => {
      const d = roleDef(JOB[id]);
      if (!d || !d.alarm || !nearBody(id, ALARM_RANGE)) return;
      const r = roomAt(bp.x, bp.y);
      note(id, '🚨 가까운 곳(' + (r ? r.name : '통로') + ')에서 누군가 탈락했어요!');
    });
    if (killer && !opts.self) {
      // 변신 중이면 피해자에게는 변신한 모습이 범인으로 보인다
      const d = HS.disguise && HS.disguise[killer];
      const shown = (d && d.until > now()) ? d.as : killer;
      secret(victim, { killedBy: shown });
      if (!mem.killedSince.includes(killer)) mem.killedSince.push(killer);
    }
    if (killer && !opts.self && !opts.bomb) watchAlert(killer, '누군가를 탈락시켰어요! 🚨');
    newBountyFor(victim);
    if (mem.bomb && mem.bomb.holder === victim) clearBomb(); // 폭탄을 든 사람이 다른 이유로 탈락하면 폭탄은 사라진다
    if (HS.disguise) delete HS.disguise[victim];
    saveMem();
    if (checkWin()) return true;
    const def = roleDef(JOB[victim]);
    if (def && def.onDeath) def.onDeath(api, victim, killer, opts);
    if (HS.phase === 'playing') save();
    return true;
  }

  /* ---------- 맵 이벤트 ---------- */
  const gap = () => (EVENT_GAP_SEC[0] + Math.random() * (EVENT_GAP_SEC[1] - EVENT_GAP_SEC[0])) * 1000;
  function startEvent() {
    const t = now(), kind = MAP.event;
    if (kind === 'meteor') {
      // 1층의 방 중에서 (긴급 버튼이 있는 방 빼고) 하나
      const hall = roomAt(MAP.button.x, MAP.button.y);
      const rooms = MAP.labels.filter(r => floorAt(r.y + r.h / 2) === 1 && (!hall || r.id !== hall.id));
      if (!rooms.length) return;
      const r = rooms[Math.floor(Math.random() * rooms.length)];
      const e = MAP_EVENTS.meteor;
      HS.event = { kind, room: r.id, at: t, hitAt: t + e.warnSec * 1000, until: t + (e.warnSec + e.lockSec) * 1000 };
    } else if (kind === 'current') {
      // 1층의 길쭉한 통로 하나
      const cand = [];
      MAP.corridors.forEach((c, i) => {
        if (c.closed) return;
        let L = 0; for (let k = 0; k < c.pts.length - 1; k++) L += Math.hypot(c.pts[k + 1][0] - c.pts[k][0], c.pts[k + 1][1] - c.pts[k][1]);
        if (L > 450 && floorAt(c.pts[0][1]) === 1) cand.push(i);
      });
      if (!cand.length) return;
      HS.event = { kind, idx: cand[Math.floor(Math.random() * cand.length)], dir: Math.random() < 0.5 ? 1 : -1, at: t, until: t + MAP_EVENTS.current.sec * 1000 };
    } else if (kind === 'blizzard') {
      HS.event = { kind, at: t, until: t + MAP_EVENTS.blizzard.sec * 1000 };
    } else return;
    save();
  }
  function tickEvent(t) {
    if (SET.events === false || !MAP.event) { if (HS.event) { HS.event = null; save(); } return; }
    const ev = HS.event;
    if (!ev) {
      if (!mem.nextEvent) { mem.nextEvent = t + gap(); saveMem(); }
      else if (t >= mem.nextEvent) { mem.nextEvent = 0; saveMem(); startEvent(); }
      return;
    }
    if (ev.kind === 'meteor' && !ev.hit && t >= ev.hitAt) {
      // 운석 충돌: 그 방에 남아 있던 사람은 탈락(환풍구 속은 안전), 그 방의 문을 잠근다
      ev.hit = true;
      HS.doors = HS.doors || {};
      HS.doors[ev.room] = Math.max(HS.doors[ev.room] || 0, ev.until);
      const killMsg = evInfo('meteor').kill;
      Object.keys(HS.alive || {}).forEach(id => {
        if (!isAlive(id) || HS.phase !== 'playing') return;
        const p = POS[id];
        if (!p || p.v) return;
        const r = roomAt(p.x, p.y);
        if (r && r.id === ev.room) { note(id, killMsg); killPlayer(id, null, { force: true, bomb: true }); }
      });
      if (HS.phase !== 'playing') return;
      save();
    }
    if (t >= ev.until) { HS.event = null; mem.nextEvent = t + gap(); saveMem(); save(); }
  }

  // 기록관: 지난 회의 이후 환풍구를 쓴 사람
  function ventSeen(id) {
    if (HS.phase !== 'playing') return;
    mem.ventSince = mem.ventSince || {};
    if (mem.ventSince[id]) return;
    mem.ventSince[id] = 1;
    saveMem();
  }
  // 감시자: 감시 중인 사람이 수상한 행동을 하면 감시자에게 알림
  function watchAlert(id, what) {
    const w = mem.watch[id];
    if (!w || w.until < now() || !isAlive(w.by) || w.by === id) return;
    note(w.by, '👁 감시 중인 ' + name(id) + '님이 방금 ' + what);
  }
  // 현상금 사냥꾼: 목표가 추방이 아닌 이유로 사라지면 새 목표
  function newBountyFor(gone) {
    for (const h in mem.bounty) {
      if (mem.bounty[h] !== gone || !isAlive(h)) continue;
      const cand = Object.keys(HS.alive || {}).filter(x => x !== h && x !== gone && isAlive(x));
      if (!cand.length) { delete mem.bounty[h]; secret(h, { bounty: null }); continue; }
      const t = cand[Math.floor(Math.random() * cand.length)];
      mem.bounty[h] = t;
      secret(h, { bounty: t });
      note(h, '🎯 목표가 사라져서 새 목표가 생겼어요: ' + name(t) + '님');
    }
    saveMem();
  }
  // 덫사냥꾼: 덫을 밟은 사람 (배신자는 안 걸림)
  function tickTraps(t) {
    if (!mem.traps.length) return;
    let hit = false;
    for (let i = mem.traps.length - 1; i >= 0; i--) {
      const tr = mem.traps[i];
      const who = Object.keys(HS.alive || {}).find(id => isAlive(id) && TEAM[id] !== 'impostor' && POS[id] && !POS[id].v && dist(POS[id], tr) <= TRAP_RANGE);
      if (!who) continue;
      mem.traps.splice(i, 1);
      hit = true;
      secret(who, { stun: t + TRAP_STUN_SEC * 1000, note: { t, text: '🪤 덫에 걸렸어요! ' + TRAP_STUN_SEC + '초 동안 움직일 수 없어요.' } });
      secret(tr.by, { traps: mem.traps.filter(x => x.by === tr.by).map(x => ({ x: x.x, y: x.y })), note: { t, text: '🪤 ' + name(who) + '님이 덫에 걸렸어요!' } });
      watchAlert(tr.by, '놓아 둔 덫에 ' + name(who) + '님이 걸렸어요!');
    }
    if (hit) saveMem();
  }
  function clearTraps() {
    const owners = new Set(mem.traps.map(x => x.by));
    owners.forEach(o => secret(o, { traps: null }));
    mem.traps = [];
  }

  function clearBomb() {
    if (!mem.bomb) return;
    secret(mem.bomb.holder, { bomb: null });
    mem.bomb = null;
    saveMem();
  }

  function setAbility(id, ab) {
    ABS[id] = ab;
    secret(id, { ab });
  }
  function resetCooldowns(first) {
    const t = now();
    Object.keys(TEAM).forEach(id => {
      if (TEAM[id] === 'impostor') { KCD[id] = t + (first ? 12000 : SET.killCooldown * 1000); secret(id, { kcd: KCD[id] }); }
      const def = roleDef(JOB[id]);
      if (def && def.type === 'active' && ABS[id]) {
        // 회의가 끝나면 쿨다운을 처음부터(전체 시간) 다시 시작
        const wait = (first && def.firstCooldown != null) ? def.firstCooldown : def.cooldown;
        setAbility(id, { ready: t + wait * 1000, left: ABS[id].left });
      }
    });
  }

  function handle(a) {
    const id = a.pid;
    if (a.type === 'kill') {
      if (HS.phase !== 'playing' || TEAM[id] !== 'impostor' || !isAlive(id)) return;
      const kd = roleDef(JOB[id]);
      if (kd && kd.noKill) return;   // 폭탄광은 폭탄으로만 탈락시킬 수 있다
      const t = a.target;
      if (!isAlive(t) || TEAM[t] === 'impostor') return;
      if ((KCD[id] || 0) > now() + 500) return;
      if (!canReach(id, t)) return;
      KCD[id] = now() + SET.killCooldown * 1000;
      secret(id, { kcd: KCD[id] });
      killPlayer(t, id);
    } else if (a.type === 'ability') {
      const def = roleDef(JOB[id]);
      if (!def || def.type !== 'active' || !def.use || !isAlive(id)) return;
      if (def.target === 'meeting' ? HS.phase !== 'meeting' : HS.phase !== 'playing') return;
      const ab = ABS[id] || { ready: 0, left: def.uses };
      if ((ab.ready || 0) > now() + 300) return;
      if (ab.left != null && ab.left <= 0) return;
      if (def.target === 'player' && POS[id] && POS[id].v) return;
      if (!def.use(api, id, a)) return;
      if (!alive) return;
      if (def.target !== 'meeting') watchAlert(id, '[' + def.label + '] 능력을 썼어요!');
      setAbility(id, { ready: now() + def.cooldown * 1000, left: ab.left != null ? ab.left - 1 : null });
      if (HS.phase === 'playing' || HS.phase === 'meeting') save();
    } else if (a.type === 'bombPass') {
      const b = mem.bomb;
      if (HS.phase !== 'playing' || !b || b.holder !== id || !isAlive(id)) return;
      if (now() < b.passReady - 300) return;
      const t = a.target;
      if (t === b.owner) { note(id, '💣 이 사람에게는 폭탄을 넘길 수 없어요!'); return; }
      if (!canReach(id, t)) return;
      b.holder = t;
      b.passReady = now() + BOMB_PASS_SEC * 1000;
      secret(id, { bomb: null });
      secret(t, { bomb: { until: b.at, passReady: b.passReady } });
      saveMem();
    } else if (a.type === 'report') {
      if (HS.phase !== 'playing' || !isAlive(id) || !HS.bodies || !HS.bodies[a.body] || HS.bodies[a.body].bomb) return;
      startMeeting('report', id, a.body);
    } else if (a.type === 'sabotage') {
      if (HS.phase !== 'playing' || TEAM[id] !== 'impostor') return;
      if (fakeCount(id) < (HS.sabNeed || 0)) { note(id, '🎭 가짜 미션을 ' + ((HS.sabNeed || 0) - fakeCount(id)) + '개 더 해야 방해 공작을 쓸 수 있어요.'); return; }
      const t = now();
      if (a.kind === 'doors') {
        if (!MAP.rooms.find(r => r.id === a.room)) return;
        HS.doorReady = HS.doorReady || {};
        if ((HS.doorReady[a.room] || 0) > t || (HS.doorStart || 0) > t) return;
        HS.doors = HS.doors || {};
        HS.doors[a.room] = t + DOOR_CLOSE_SEC * 1000;
        watchAlert(id, '문을 잠갔어요! 🚨');
        HS.doorReady[a.room] = t + DOOR_COOLDOWN_SEC * 1000;
        save();
        return;
      }
      const info = SABOTAGE[a.kind];
      if (!info || HS.sab || (HS.sabReady || 0) > t) return;
      HS.sab = { kind: a.kind, at: t };
      watchAlert(id, '방해 공작을 일으켰어요! 🚨');
      if (info.critical) HS.sab.deadline = t + SAB_CRITICAL_SEC * 1000;
      save();
    } else if (a.type === 'fix') {
      const s = HS.sab;
      if (HS.phase !== 'playing' || !s || s.kind !== a.kind || !isAlive(id)) return;
      if (s.kind === 'oxygen') {
        s.fixed = s.fixed || {};
        s.fixed[a.part] = true;
        if (s.fixed.a && s.fixed.b) clearSab(); else save();
      } else if (s.kind === 'lights' || s.kind === 'comms') clearSab();
    } else if (a.type === 'hold') {
      const s = HS.sab;
      if (HS.phase !== 'playing' || !s || s.kind !== 'reactor' || !isAlive(id)) return;
      s.holds = s.holds || {};
      if (a.on) s.holds[a.part] = { pid: id, t: now() }; else delete s.holds[a.part];
      const ha = s.holds.a, hb = s.holds.b, t = now();
      if (ha && hb && ha.pid !== hb.pid && t - ha.t < 1500 && t - hb.t < 1500) clearSab(); else save();
    } else if (a.type === 'emergency') {
      if (HS.phase !== 'playing' || !isAlive(id)) return;
      if (HS.sab && SABOTAGE[HS.sab.kind].critical) return;
      if ((HS.buttonReady || 0) > now() + 500) return;
      if (HS.emergencyUsed && HS.emergencyUsed[id]) return;
      HS.emergencyUsed = HS.emergencyUsed || {};
      HS.emergencyUsed[id] = true;
      startMeeting('emergency', id, null);
    } else if (a.type === 'fakeTask') {
      if (HS.phase !== 'playing' || TEAM[id] === 'crew' || !(TASKS[id] || []).includes(a.station)) return;
      mem.fake = mem.fake || {};
      mem.fake[id] = mem.fake[id] || {};
      if (mem.fake[id][a.station]) return;
      mem.fake[id][a.station] = true;
      saveMem();
      const n = fakeCount(id);
      secret(id, { ['fdone/' + a.station]: true });
      if (TEAM[id] === 'impostor' && n === (HS.sabNeed || 0)) note(id, '🔓 이제 방해 공작과 문 잠그기를 쓸 수 있어요!');
    } else if (a.type === 'task') {
      if (HS.phase !== 'playing' && HS.phase !== 'meeting') return;
      if (TEAM[id] !== 'crew' || !(TASKS[id] || []).includes(a.station)) return;
      mem.done = mem.done || {};
      const key = id + '|' + a.station;
      if (mem.done[key]) return;
      mem.done[key] = true;
      saveMem();
      secret(id, { ['done/' + a.station]: true });
      HS.taskDone = (HS.taskDone || 0) + 1;
      if (!checkWin()) save();
    } else if (a.type === 'vote') {
      const m = HS.meeting;
      if (HS.phase !== 'meeting' || !m || !isAlive(id)) return;
      if (now() < m.discussEnd - 500) return;
      HS.votes = HS.votes || {};
      if (HS.votes[id]) return;
      if (HS.silenced && HS.silenced[id]) return;   // 침묵술사에게 침묵당함
      if (a.target !== 'skip' && !isAlive(a.target)) return;
      HS.votes[id] = a.target;
      const aliveIds = Object.keys(HS.alive).filter(x => isAlive(x) && P[x] && P[x].online !== false && !(HS.silenced && HS.silenced[x]));
      if (aliveIds.every(x => HS.votes[x])) endVoting(); else save();
    }
  }

  function fakeCount(id) { return Object.keys((mem.fake && mem.fake[id]) || {}).length; }
  function sabCooldownMs() {
    const hacker = Object.keys(JOB).some(id => isAlive(id) && roleDef(JOB[id]) && roleDef(JOB[id]).sabHalf);
    return SAB_COOLDOWN_SEC * 1000 * (hacker ? 0.5 : 1);
  }
  function clearSab() {
    HS.sab = null;
    HS.sabReady = now() + sabCooldownMs();
    save();
  }

  function startMeeting(type, caller, body) {
    const t = now();
    HS.phase = 'meeting';
    HS.sab = null;
    HS.doors = null;
    HS.disguise = null;     // 변신은 회의 때 풀린다
    HS.event = null;        // 맵 이벤트도 멈춘다 (회의가 끝나면 다시 일정)
    mem.nextEvent = 0;
    HS.invis = null;        // 투명도 풀린다
    HS.silenced = null;     // 침묵은 회의마다 새로
    HS.smoke = null;        // 연막도 걷힌다
    clearTraps();           // 덫도 사라진다
    mem.watch = {};         // 감시도 끝
    mem.defended = null;    // 변호는 회의마다 새로
    const vn = Object.keys(mem.ventSince || {}).length;
    Object.keys(HS.alive || {}).forEach(id => { const d = roleDef(JOB[id]); if (d && d.ventLog && isAlive(id)) note(id, '📓 지난 회의 이후 환풍구를 쓴 사람: ' + vn + '명'); });
    mem.ventSince = {};
    mem.shields = {};       // 보호막은 다음 회의 전까지만
    clearBomb();            // 폭탄은 터지지 않고 사라진다
    mem.lastKillers = mem.killedSince.slice();   // 탐정은 '지난 회의 이후'를 조사
    mem.killedSince = [];
    saveMem();
    HS.meeting = {
      id: 'm' + t, type, caller, body: body || null,
      discussEnd: t + SET.discuss * 1000,
      voteEnd: t + (SET.discuss + SET.vote) * 1000,
    };
    HS.votes = null;
    HS.bodies = null;
    save();
  }

  function endVoting() {
    const counts = {};
    let skip = 0;
    const votes = HS.votes || {};
    for (const v in votes) {
      const def = roleDef(JOB[v]);
      const w = (def && def.voteWeight) || 1;     // 함장은 2표
      if (votes[v] === 'skip') skip += w;
      else counts[votes[v]] = (counts[votes[v]] || 0) + w;
    }
    let top = null, topN = 0, tie = false;
    for (const id in counts) {
      if (counts[id] > topN) { top = id; topN = counts[id]; tie = false; }
      else if (counts[id] === topN) tie = true;
    }
    let target = null;
    if (top && !tie && topN > skip) target = top;
    let defended = false;   // 변호사가 변호한 사람은 추방되지 않는다
    if (target && mem.defended === target) { target = null; defended = true; }
    if (target) HS.alive[target] = false;
    HS.phase = 'ejecting';
    HS.eject = {
      target,
      wasImpostor: (target && SET.confirmEject) ? TEAM[target] === 'impostor' : null,
      counts, skip,
      votes: SET.anonymousVotes ? null : Object.assign({}, votes),
      reason: target ? '' : (defended ? '🧑‍⚖️ 변호사의 변호로 아무도 추방되지 않았어요' : tie ? '동점이 나왔어요' : '건너뛰기가 많았어요'),
      endsAt: now() + 6000,
    };
    save();
  }

  function finishEject() {
    const ejected = HS.eject && HS.eject.target;
    HS.meeting = null; HS.votes = null; HS.eject = null; HS.silenced = null;
    HS.phase = 'playing';
    // 중립 단독 승리(예: 관종 외계인 추방)를 다른 승리보다 먼저 판정
    if (ejected) {
      const def = roleDef(JOB[ejected]);
      if (def && def.onEject && def.onEject(api, ejected)) return;
      const hunter = Object.keys(mem.bounty).find(h => mem.bounty[h] === ejected && isAlive(h));
      if (hunter) { endGame('neutral', '🎯 현상금 사냥꾼 ' + name(hunter) + '님이 목표 ' + name(ejected) + '님을 추방시켜 혼자 승리했어요!', hunter); return; }
      newBountyFor(ejected);
    }
    if (checkWin()) return;
    resetCooldowns(false);
    HS.sabReady = now() + sabCooldownMs();
    HS.doorStart = now() + sabCooldownMs();
    HS.buttonReady = now() + 15000;
    save();
  }

  function endGame(winner, reason, winnerId) {
    HS.phase = 'ended';
    HS.winner = winner;
    HS.winnerId = winnerId || null;
    HS.reason = reason;
    const reveal = {};
    Object.keys(TEAM).forEach(id => { reveal[id] = { team: TEAM[id], job: JOB[id] }; });
    HS.reveal = reveal;
    const co = Object.keys(JOB).filter(id => id !== winnerId && isAlive(id) && roleDef(JOB[id]) && roleDef(JOB[id]).coWin);
    HS.coWinners = co.length ? co : null;
    if (co.length) HS.reason = reason + ' (🦎 ' + co.map(name).join(', ') + '님도 끝까지 살아남아 함께 승리!)';
    HS.meeting = null; HS.votes = null; HS.bodies = null; HS.sab = null; HS.doors = null; HS.disguise = null; HS.invis = null; HS.silenced = null; HS.event = null; HS.smoke = null;
    clearBomb();
    clearTraps();
    save();
    changed();
  }

  // 승리 조건 확인. 끝났으면 true
  function checkWin() {
    if (HS.phase === 'lobby' || HS.phase === 'ended' || HS.phase === 'ejecting') return false;
    const ids = Object.keys(HS.alive || {});
    const aliveImp = ids.filter(id => isAlive(id) && TEAM[id] === 'impostor').length;
    const aliveOther = ids.filter(id => isAlive(id) && TEAM[id] !== 'impostor').length; // 크루원 + 중립
    let winner = null, reason = '';
    if (HS.sab && HS.sab.deadline && now() >= HS.sab.deadline) {
      winner = 'impostor';
      reason = HS.sab.kind === 'oxygen' ? '산소가 바닥났어요!' : '엔진이 폭발했어요!';
    }
    else if (aliveImp === 0) { winner = 'crew'; reason = '배신자를 모두 찾아냈어요!'; }
    else if (HS.taskTotal > 0 && HS.taskDone >= HS.taskTotal) { winner = 'crew'; reason = '모든 미션을 완료했어요!'; }
    else if (aliveImp >= aliveOther) { winner = 'impostor'; reason = '배신자의 수가 나머지와 같아졌어요!'; }
    if (!winner) return false;
    endGame(winner, reason, null);
    return true;
  }

  /* ---------- 방장 조작 ---------- */
  function pickJobs(team, n) {
    const off = SET.jobs || {};
    let pool = rolesOfTeam(team).filter(r => off[r.id] !== false).map(r => r.id);
    if (!pool.length) pool = rolesOfTeam(team).map(r => r.id);
    const out = [];
    // 겹치지 않게 먼저 한 바퀴, 모자라면 다시 섞어서 이어 붙인다
    while (out.length < n) out.push(...shuffle(pool));
    return out.slice(0, n);
  }

  function start() {
    if (HS.phase !== 'lobby') return null;
    const ids = orderedIds(P).filter(id => P[id].online !== false && P[id].color);
    if (ids.length < GAME.MIN_PLAYERS) return '최소 ' + GAME.MIN_PLAYERS + '명이 필요해요.';
    orderedIds(P).forEach(id => { if (!ids.includes(id)) Net.remove(base + '/players/' + id); });

    const mapId = SET.map === 'random' ? MAP_IDS[Math.floor(Math.random() * MAP_IDS.length)] : (MAPS[SET.map] ? SET.map : 'ship');
    setMap(mapId);
    const n = ids.length;
    const impN = Math.max(1, Math.min(SET.impostors, maxImpostors(n)));
    const off = SET.jobs || {};
    const neutralPool = rolesOfTeam('neutral').filter(r => off[r.id] !== false).length;
    const neuN = n >= 6 ? Math.max(0, Math.min(SET.neutrals, neutralPool, n - impN - 2)) : 0;
    const order = shuffle(ids);
    TEAM = {}; JOB = {}; TASKS = {}; ABS = {}; KCD = {};
    const imps = order.slice(0, impN), neus = order.slice(impN, impN + neuN), crews = order.slice(impN + neuN);
    const impJobs = pickJobs('impostor', imps.length), neuJobs = pickJobs('neutral', neus.length), crewJobs = pickJobs('crew', crews.length);
    imps.forEach((id, i) => { TEAM[id] = 'impostor'; JOB[id] = impJobs[i]; });
    neus.forEach((id, i) => { TEAM[id] = 'neutral'; JOB[id] = neuJobs[i]; });
    crews.forEach((id, i) => { TEAM[id] = 'crew'; JOB[id] = crewJobs[i]; });

    mem = { bomb: null, killedSince: [], lastKillers: [], collected: {}, done: {}, shields: {}, deaths: {}, silUsed: {}, watch: {}, traps: [], bounty: {} };
    const t = now();
    const secret = {};
    const taskN = Math.min(SET.tasks, MAP.stations.length);
    ids.forEach(id => {
      TASKS[id] = shuffle(MAP.stations.map(s => s.id)).slice(0, taskN);
      const def = roleDef(JOB[id]);
      const s = { role: TEAM[id], job: JOB[id], tasks: TASKS[id], partners: TEAM[id] === 'impostor' ? imps.filter(x => x !== id) : [] };
      if (def && def.type === 'active') {
        const wait = def.firstCooldown != null ? def.firstCooldown : def.cooldown;
        ABS[id] = { ready: t + wait * 1000, left: def.uses };
        s.ab = ABS[id];
      }
      if (TEAM[id] === 'impostor') { KCD[id] = t + 12000; s.kcd = KCD[id]; }
      if (JOB[id] === 'collector') s.goal = collectorGoal(n);
      if (def && def.bounty) {
        const cand = ids.filter(x => x !== id);
        mem.bounty[id] = cand[Math.floor(Math.random() * cand.length)];
        s.bounty = mem.bounty[id];
      }
      secret[id] = s;
    });
    Net.set(base + '/secret', secret);
    Net.set(base + '/engine', mem);
    const al = {};
    ids.forEach(id => { al[id] = true; });
    HS = {
      phase: 'playing',
      map: mapId,
      round: (HS.round || 0) + 1,
      startedAt: t,
      alive: al,
      taskTotal: crews.length * taskN,
      taskDone: 0,
      impCount: impN,
      neuCount: neuN,
      sabReady: t + 15000,
      buttonReady: t + 15000,
    };
    // 시작하자마자 방해 공작을 못 하게: 방해·문 잠그기 모두 쿨다운만큼 기다린 뒤 가능
    HS.sabReady = t + sabCooldownMs();
    HS.doorStart = t + sabCooldownMs();
    HS.sabNeed = Math.min(SAB_NEED_FAKE, taskN);
    mem.fake = {};
    save();
    changed();
    return null;
  }

  function toLobby() {
    HS = { phase: 'lobby', round: HS.round || 0 };
    mem = { bomb: null, killedSince: [], lastKillers: [], collected: {}, shields: {}, deaths: {}, silUsed: {}, watch: {}, traps: [], bounty: {} };
    Net.remove(base + '/secret');
    Net.remove(base + '/engine');
    save();
    changed();
  }

  function goneMidGame(id) {
    if (HS.phase === 'lobby' || HS.phase === 'ended' || !HS.alive || !HS.alive[id]) return;
    HS.alive[id] = false;
    if (mem.bomb && mem.bomb.holder === id) clearBomb();
    newBountyFor(id);
    if (!checkWin()) save();
  }
  function kick(id) {
    Net.remove(base + '/players/' + id);
    Net.remove(base + '/pos/' + id);
    goneMidGame(id);
    changed();
  }

  function setSettings(patch) {
    SET = Object.assign({}, SET, patch);
    Net.set(base + '/settings', SET);
  }

  const timer = setInterval(() => {
    const t = now();
    if (HS.phase === 'meeting' && HS.meeting && t >= HS.meeting.voteEnd) { endVoting(); changed(); }
    else if (HS.phase === 'ejecting' && HS.eject && t >= HS.eject.endsAt) { finishEject(); changed(); }
    else if (HS.phase === 'playing') {
      if (HS.sab && HS.sab.deadline && t >= HS.sab.deadline) { checkWin(); return; }
      // 폭탄 폭발: 그때 들고 있는 사람이 탈락, 범인은 폭탄광
      const b = mem.bomb;
      if (b && t >= b.at) {
        const holder = b.holder, owner = b.owner;
        clearBomb();
        if (isAlive(holder)) killPlayer(holder, owner, { bomb: true });
        changed();
      }
      tickEvent(t);
      tickTraps(t);
      if (HS.phase === 'playing' && HS.smoke && HS.smoke.until <= t) { HS.smoke = null; save(); }
      if (HS.invis) {
        let dirty = false;
        for (const id in HS.invis) if (HS.invis[id] <= t) { delete HS.invis[id]; dirty = true; }
        if (dirty) save();
      }
      // 끝난 변신 정리
      if (HS.disguise) {
        let dirty = false;
        for (const id in HS.disguise) if (HS.disguise[id].until <= t) { delete HS.disguise[id]; dirty = true; }
        if (dirty) save();
      }
    }
  }, 250);

  const beat = () => { if (alive) Net.set(base + '/beat', now()); };
  beat();
  const beatTimer = setInterval(beat, 2000);
  function destroy() {
    if (!alive) return;
    alive = false;
    clearInterval(timer);
    clearInterval(beatTimer);
    unsubs.forEach(f => f());
  }

  if (HS.phase === 'ejecting' && !HS.eject) finishEject();
  checkWin();

  return {
    start, toLobby, kick, setSettings, destroy,
    get state() { return HS; },
    get players() { return P; },
    get roles() { return TEAM; },
    get jobs() { return JOB; },
    get settings() { return SET; },
    get alive() { return alive; },
    isAlive,
  };
}

;

/* ===== js/host.js ===== */
/* 선생님 화면: 방을 만들고 게임 판정 엔진을 돌립니다 */
(async function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const SS = {
    get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { } },
  };

  $('mode').textContent = Net.mode === 'firebase' ? (window.CLASS_DB ? '● 온라인 · 우리 반 서버 (' + window.CLASS_DB.split('.')[0].replace(/-default-rtdb$/, '') + ')' : '● 온라인 모드 (Firebase)') : '● 로컬 테스트 모드 (이 컴퓨터의 탭끼리만 연결)';
  if (Net.mode === 'firebase') $('mode').classList.add('online');
  // 우리 반 서버를 쓰면 학생 주소에도 ?db= 를 붙여 보여 준다
  $('join-url').textContent = location.href.replace(/host\.html.*$/, '').replace(/^https?:\/\//, '') + (window.CLASS_DB ? '?db=' + window.CLASS_DB : '');

  await Net.ready;

  /* ---------- 방 만들기 / 이어서 열기 ---------- */
  let hostId = SS.get('sc_host_id');
  if (!hostId) { hostId = 'teacher-' + Math.random().toString(36).slice(2, 10); SS.set('sc_host_id', hostId); }
  let code = SS.get('sc_host_room');
  if (code) {
    const meta = await Net.get('rooms/' + code + '/meta');
    if (!meta) code = null;
  }
  if (!code) code = await createRoom(hostId, 'teacher');
  SS.set('sc_host_room', code);
  const base = 'rooms/' + code;
  $('code').textContent = code;
  document.title = '방 ' + code + ' · 우주탐사선';
  await Net.update(base + '/meta', { closed: null, hostAt: Net.now(), owner: hostId, ownerType: 'teacher' });
  Net.onDisconnectSet(base + '/meta/closed', true);

  // 엔진이 준비되는 도중(로컬 테스트 모드에서는 바로) 화면 갱신을 부르면 아래 P·HS 가 아직 없어 멈춘다 → 준비가 끝난 뒤부터 그린다(맨 끝에서 한 번 render)
  let E = null;
  E = await createEngine(base, hostId, () => { if (E) render(); });
  const P = () => E.players;
  const HS = () => E.state;
  const pname = id => (P()[id] && P()[id].name) || '??';

  /* ---------- 설정 폼 ---------- */
  const SET_KEYS = ['mission', 'grade', 'map', 'events', 'impostors', 'killCooldown', 'tasks', 'discuss', 'vote', 'confirmEject', 'anonymousVotes', 'maxPlayers'];
  function fillSettings() {
    if (HS().phase === 'lobby') renderJobSettings($('s-jobs'), E.settings, p => E.setSettings(p));
    renderQuizSettings($('s-quiz'), E.settings, p => E.setSettings(p));
    $('row-grade').classList.toggle('hidden', E.settings.mission !== 'quiz');
    SET_KEYS.forEach(k => {
      const el = $('s-' + k);
      if (document.activeElement !== el) {
        if (el.type === 'checkbox') el.checked = !!E.settings[k]; else el.value = E.settings[k];
      }
      el.disabled = HS().phase !== 'lobby';
    });
  }
  SET_KEYS.forEach(k => {
    $('s-' + k).addEventListener('change', e => {
      const el = e.target;
      let v = el.type === 'checkbox' ? el.checked : (k === 'map' || k === 'mission' ? el.value : Number(el.value));
      if (el.type === 'number') {
        v = Math.max(Number(el.min), Math.min(Number(el.max), v || Number(el.min)));
        el.value = v;
      }
      E.setSettings({ [k]: v });
    });
  });

  $('start').onclick = () => { $('start-err').textContent = E.start() || ''; };
  $('to-lobby').onclick = () => {
    if (HS().phase !== 'ended' && !confirm('진행 중인 게임을 끝내고 대기실로 돌아갈까요?')) return;
    E.toLobby();
  };
  $('detail').onchange = render;

  setInterval(renderPhase, 250);
  setInterval(() => Net.update(base + '/meta', { hostAt: Net.now() }), 15000);

  /* ---------- 화면 그리기 ---------- */
  function render() {
    const players = P(), hs = HS(), roles = E.roles;
    const ids = orderedIds(players);
    $('pcount').textContent = ids.length;
    const list = $('plist');
    list.innerHTML = '';
    ids.forEach(id => {
      const p = players[id];
      const c = document.createElement('div');
      c.className = 'pcard' + (p.online === false ? ' off' : '');
      c.appendChild(avatarCanvas(colorHex(p.color), 70, { ghost: hs.alive && hs.alive[id] === false, hat: p.hat || '' }));
      const nm = document.createElement('div');
      nm.className = 'nm';
      nm.textContent = p.name + (p.online === false ? ' (끊김)' : '');
      c.appendChild(nm);
      const k = document.createElement('button');
      k.className = 'kick'; k.textContent = '✕'; k.title = '내보내기';
      k.onclick = () => { if (confirm(pname(id) + ' 학생을 방에서 내보낼까요?')) E.kick(id); };
      c.appendChild(k);
      list.appendChild(c);
    });
    const lobby = hs.phase === 'lobby';
    $('lobby-ctrl').classList.toggle('hidden', !lobby);
    $('game-ctrl').classList.toggle('hidden', lobby);
    $('start').disabled = ids.length < GAME.MIN_PLAYERS;
    fillSettings();
    if (!lobby) {
      $('hbar').style.width = (hs.taskTotal ? (hs.taskDone / hs.taskTotal * 100) : 0) + '%';
      const det = $('detail').checked;
      const al = $('alive');
      al.innerHTML = '';
      orderedIds(players, Object.keys(hs.alive || {})).forEach(id => {
        const s = document.createElement('span');
        if (det || hs.phase === 'ended') {
          const jd = roleDef(E.jobs[id]);
          s.textContent = pname(id) + (jd ? ' · ' + jd.icon + jd.name : '') + (roles[id] === 'impostor' ? ' 🔪' : '');
          if (roles[id] === 'impostor') s.className = 'imp';
          if (!E.isAlive(id)) s.classList.add('dead');
        } else s.textContent = pname(id);
        al.appendChild(s);
      });
    }
    renderPhase();
  }
  function renderPhase() {
    const hs = HS(), ph = $('phase'), sub = $('phase-sub');
    const t = Net.now();
    const ids = Object.keys(hs.alive || {});
    const aliveN = ids.filter(E.isAlive).length;
    if (hs.phase === 'playing') {
      ph.textContent = '🛰 게임 진행 중';
      sub.textContent = '생존 ' + aliveN + '명 / ' + ids.length + '명 · 미션 ' + (hs.taskDone || 0) + '/' + (hs.taskTotal || 0);
    } else if (hs.phase === 'meeting' && hs.meeting) {
      const m = hs.meeting;
      const voting = t >= m.discussEnd;
      const left = Math.max(0, Math.ceil(((voting ? m.voteEnd : m.discussEnd) - t) / 1000));
      ph.textContent = (m.type === 'report' ? '📢 탈락자 발견 회의' : '🚨 긴급 회의') + ' · ' + (voting ? '투표 ' : '토론 ') + left + '초';
      sub.textContent = pname(m.caller) + ' 학생이 회의를 열었어요. 투표 ' + Object.keys(hs.votes || {}).length + '/' + aliveN;
    } else if (hs.phase === 'ejecting' && hs.eject) {
      ph.textContent = '🗳 투표 결과';
      sub.textContent = hs.eject.target ? pname(hs.eject.target) + ' 학생이 추방되었어요.' : '아무도 추방되지 않았어요. (' + hs.eject.reason + ')';
    } else if (hs.phase === 'ended') {
      ph.textContent = hs.winner === 'crew' ? '🎉 크루원 승리!' : '🔪 배신자 승리!';
      sub.textContent = (hs.reason || '') + ' 다음 판은 아래 버튼으로 대기실로 돌아간 뒤 시작하세요.';
    }
    $('to-lobby').textContent = hs.phase === 'ended' ? '↩ 대기실로 (다음 판 준비)' : '⏹ 게임 끝내고 대기실로';
  }
  startUpdateCheck();
  render();
})();

;
