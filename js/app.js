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

/* ===== js/sound.js ===== */
/* 소리와 진동
 * 소리 파일 없이 브라우저(Web Audio)에서 직접 만든다.
 * 브라우저는 화면을 한 번 터치해야 소리를 낼 수 있어서, 첫 터치 때 소리 장치를 깨운다.
 * 켜기/끄기는 기기마다 따로 기억한다(localStorage).
 */
const Sound = (() => {
  let ctx = null, noise = null;
  let on = true;
  try { on = localStorage.getItem('sound') !== 'off'; } catch (e) {}

  function wake() {
    try {
      if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') ctx.resume();
    } catch (e) { ctx = null; }
  }
  ['pointerdown', 'touchstart', 'keydown'].forEach(ev => window.addEventListener(ev, wake, { passive: true }));

  function ready() { return on && ctx && ctx.state === 'running'; }

  // 짧은 삑 소리 하나
  function beep(freq, dur, type, vol, when) {
    const t0 = ctx.currentTime + (when || 0);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.2, t0 + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  function noiseBuf() {
    if (noise) return noise;
    const len = ctx.sampleRate * 1.2;
    noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return noise;
  }

  function vibrate(p) {
    if (!on) return;
    try { navigator.vibrate && navigator.vibrate(p); } catch (e) {}
  }

  let tickHigh = false;
  return {
    get on() { return on; },
    toggle() {
      on = !on;
      try { localStorage.setItem('sound', on ? 'on' : 'off'); } catch (e) {}
      if (on) wake();
      else try { navigator.vibrate && navigator.vibrate(0); } catch (e) {}
      return on;
    },
    vibrate,
    // 째깍: 번갈아 높은 소리·낮은 소리, 급할수록 높고 크게
    tick(urgent) {
      if (!ready()) return;
      tickHigh = !tickHigh;
      const f = urgent ? (tickHigh ? 1750 : 1500) : (tickHigh ? 1250 : 950);
      beep(f, 0.05, 'square', urgent ? 0.22 : 0.14);
    },
    // 폭탄을 받았을 때: 경고음 두 번
    alarm() {
      if (ready()) { beep(880, 0.12, 'sawtooth', 0.18); beep(660, 0.16, 'sawtooth', 0.18, 0.14); }
      vibrate([150, 80, 150]);
    },
    // 넘겼을 때: 짧게 올라가는 소리
    whoosh() {
      if (!ready()) return;
      const t0 = ctx.currentTime;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(300, t0);
      o.frequency.exponentialRampToValueAtTime(1200, t0 + 0.2);
      g.gain.setValueAtTime(0.18, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.25);
      o.connect(g); g.connect(ctx.destination);
      o.start(t0); o.stop(t0 + 0.3);
    },
    // 펑!
    boom() {
      vibrate([400, 100, 300]);
      if (!ready()) return;
      const t0 = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf();
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2500, t0);
      lp.frequency.exponentialRampToValueAtTime(120, t0 + 1.0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.9, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 1.1);
      src.connect(lp); lp.connect(g); g.connect(ctx.destination);
      src.start(t0); src.stop(t0 + 1.2);
      // 낮게 쿵
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(110, t0);
      o.frequency.exponentialRampToValueAtTime(35, t0 + 0.6);
      og.gain.setValueAtTime(0.8, t0);
      og.gain.exponentialRampToValueAtTime(0.001, t0 + 0.7);
      o.connect(og); og.connect(ctx.destination);
      o.start(t0); o.stop(t0 + 0.75);
    },
  };
})();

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

/* ===== js/quiz/play.js ===== */
/* 과목 문제 미션: 학생 화면에서 문제 고르기 + 이미 본 문제 기록
 *
 * - 한 번 화면에 나온 문제는 다시 나오지 않아요. 과목 하나의 문제를 모두 보면 그 과목만 처음부터 다시.
 * - 기록은 학생 이름으로 저장해요: 이 태블릿(localStorage) + 서버(rooms/_quiz/seen/g학년/이름열쇠).
 *   그래서 다음 시간에 방 번호가 바뀌거나 태블릿을 바꿔 써도 이어져요. 서버에는 이름 대신 이름을 바꾼 열쇠만 저장해요.
 * - 문제를 풀다가 창을 닫으면 다음에 같은 문제가 다시 나와요 (어려운 문제 건너뛰기 방지).
 * - 수학은 문제를 그때그때 새로 만들어서 기록하지 않아요.
 */
'use strict';

const QuizPlay = (function () {
  let grade = 0, nameKey = '', seen = {}, prepared = null;
  let pending = null;       // 아직 답하지 않은 문제
  let wrongUntil = 0;       // 틀린 뒤 기다리는 시각 (performance.now 기준)

  function keyOf(name) {
    // 이름 → 짧은 열쇠 (FNV-1a). 띄어쓰기는 무시
    const s = String(name || '').replace(/\s+/g, '');
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return 'n' + h.toString(36);
  }
  const localKey = () => 'sc_quiz_seen_g' + grade + '_' + nameKey;
  const remotePath = () => 'rooms/_quiz/seen/g' + grade + '/' + nameKey;
  function saveLocal() { try { localStorage.setItem(localKey(), JSON.stringify(seen)); } catch (e) { } }

  // 게임 시작 전·시작할 때 불러 두기 (여러 번 불러도 한 번만 받음)
  function prepare(g, name) {
    g = Number(g) || 3;
    const k = keyOf(name);
    if (prepared && grade === g && nameKey === k) return prepared;
    grade = g; nameKey = k; seen = {}; pending = null;
    try { seen = JSON.parse(localStorage.getItem(localKey()) || '{}') || {}; } catch (e) { seen = {}; }
    const myGrade = g, myKey = k;
    prepared = Promise.all([
      loadQuizGrade(g),
      Promise.resolve(typeof Net !== 'undefined' ? Net.get(remotePath()) : null).catch(() => null),
    ]).then(([, remote]) => {
      if (grade !== myGrade || nameKey !== myKey) return;
      if (remote && typeof remote === 'object') Object.assign(seen, remote);
      saveLocal();
    });
    return prepared;
  }

  function markSeen(id) {
    if (!id || seen[id]) return;
    seen[id] = 1;
    saveLocal();
    if (typeof Net !== 'undefined') Promise.resolve(Net.update(remotePath(), { [id]: 1 })).catch(() => { });
  }
  function resetSubject(subj) {
    const prefix = subj + grade + '-';
    const patch = {};
    Object.keys(seen).forEach(id => { if (id.indexOf(prefix) === 0) { delete seen[id]; patch[id] = null; } });
    saveLocal();
    if (typeof Net !== 'undefined' && Object.keys(patch).length) Promise.resolve(Net.update(remotePath(), patch)).catch(() => { });
  }

  function fromBank(subj) {
    const list = (QUIZ_BANK[grade] || {})[subj];
    if (!list || !list.length) return null;
    let pool = list.filter(x => !seen[x.id]);
    if (!pool.length) { resetSubject(subj); pool = list.slice(); }
    const x = pool[Math.floor(Math.random() * pool.length)];
    return { id: x.id, subj, q: x.q, a: x.a, w: x.w };
  }
  function fromMath() {
    const r = makeMathQuestion(grade);
    return { id: null, subj: 'math', q: r[0], a: r[1], w: r.slice(2) };
  }

  // 다음 문제 (답하지 않은 문제가 있으면 그것)
  function current(settings) {
    if (pending) return pending;
    const subs = shuffle(quizSubjectsOn(settings));
    let x = null;
    for (const s of subs) {
      x = s === 'math' ? fromMath() : fromBank(s);
      if (x) break;
    }
    if (!x) x = fromMath(); // 문제 파일을 못 받았을 때도 수학은 나와요
    x.options = shuffle([x.a].concat(x.w));
    pending = x;
    markSeen(x.id);
    return x;
  }
  function answered(correct) {
    pending = null;
    if (!correct) wrongUntil = performance.now() + QUIZ_WRONG_WAIT;
  }
  function waitLeft() { return Math.max(0, wrongUntil - performance.now()); }

  return { prepare, current, answered, waitLeft, keyOf };
})();

;

/* ===== js/tasks.js ===== */
/* 미션 미니게임 6종: wires, sequence, hold, slider, code, simon */
'use strict';

const Tasks = (function () {
  let overlay = null, cleanups = [], finished = false;

  function h(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function later(fn, ms) { const id = setTimeout(fn, ms); cleanups.push(() => clearTimeout(id)); }

  function close() {
    cleanups.forEach(f => f()); cleanups = [];
    if (overlay) { overlay.remove(); overlay = null; }
  }

  function open(type, title, onDone, opts) {
    close();
    finished = false;
    overlay = h('div', 'task-overlay');
    const panel = h('div', 'task-panel');
    const head = h('div', 'task-head', '<span>' + escapeHtml(title) + '</span>');
    const x = h('button', 'task-close', '✕');
    x.onclick = close;
    head.appendChild(x);
    const body = h('div', 'task-body');
    panel.appendChild(head);
    if (opts && opts.fake) panel.appendChild(h('div', 'task-fake', '🎭 배신자는 미션이 기록되지 않아요. 하는 척만 하세요!'));
    panel.appendChild(body);
    overlay.appendChild(panel);
    document.body.appendChild(overlay);
    const done = () => {
      if (finished) return;
      finished = true;
      body.innerHTML = '<div class="task-done">✅ 미션 완료!</div>';
      later(() => { close(); if (onDone) onDone(); }, 800);
    };
    (BUILDERS[type] || BUILDERS.hold)(body, done, opts || {});
  }

  const BUILDERS = {
    /* 과목 문제 (4지선다). 틀리면 정답을 보여 주고 5초 뒤 새 문제. opts.quiz = { settings, name } */
    quiz(body, done, opts) {
      const q = opts.quiz || {};
      const box = h('div', 'quiz');
      body.appendChild(box);
      let ticker = null;
      const stopTick = () => { if (ticker) { clearInterval(ticker); ticker = null; } };
      cleanups.push(stopTick);

      function waitThen(msgFn, then) {
        stopTick();
        const step = () => {
          const left = QuizPlay.waitLeft();
          if (left <= 0) { stopTick(); then(); return; }
          msgFn(Math.ceil(left / 1000));
        };
        step();
        if (QuizPlay.waitLeft() > 0) ticker = setInterval(step, 200);
      }

      function show() {
        if (!box.isConnected) return;
        const x = QuizPlay.current(q.settings);
        const sub = quizSubject(x.subj) || { icon: '❓', name: '' };
        box.innerHTML = '';
        box.appendChild(h('div', 'quiz-tag', sub.icon + ' ' + sub.name));
        box.appendChild(h('div', 'quiz-q', quizHtml(x.q)));
        const grid = h('div', 'quiz-opts');
        const msg = h('div', 'quiz-msg', '');
        let locked = false;
        x.options.forEach(opt => {
          const b = h('button', 'quiz-opt', quizHtml(opt));
          b.onclick = () => {
            if (locked) return;
            locked = true;
            const ok = opt === x.a;
            QuizPlay.answered(ok);
            grid.querySelectorAll('.quiz-opt').forEach(o => { o.disabled = true; });
            if (ok) {
              b.classList.add('right');
              msg.className = 'quiz-msg good';
              msg.textContent = '정답이에요! 🎉';
              later(done, 700);
              return;
            }
            b.classList.add('wrong');
            grid.querySelectorAll('.quiz-opt').forEach(o => { if (o.dataset.a === '1') o.classList.add('right'); });
            msg.className = 'quiz-msg bad';
            waitThen(n => { msg.innerHTML = '아쉬워요! 초록색이 정답이에요.<br>' + n + '초 뒤에 새 문제가 나와요'; }, show);
          };
          if (opt === x.a) b.dataset.a = '1';
          grid.appendChild(b);
        });
        box.appendChild(grid);
        box.appendChild(msg);
      }

      // 방금 틀렸으면 남은 시간만큼 기다린 뒤 문제
      box.appendChild(h('div', 'quiz-wait', '문제를 불러오는 중…'));
      Promise.resolve(QuizPlay.prepare(q.settings && q.settings.grade, q.name)).then(() => {
        if (!overlay || !box.isConnected) return;
        if (QuizPlay.waitLeft() > 0) {
          waitThen(n => { box.innerHTML = '<div class="quiz-wait">⏳ 조금 전에 틀렸어요.<br>' + n + '초 뒤에 새 문제가 나와요</div>'; }, show);
        } else show();
      });
    },

    /* 같은 색 전선 연결하기 */
    wires(body, done) {
      const cols = ['#e53935', '#1e88e5', '#fdd835', '#43a047'];
      body.appendChild(h('p', 'task-hint', '왼쪽 전선을 누른 다음, 같은 색 오른쪽 단자를 누르세요'));
      const box = h('div', 'wires');
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'wires-svg');
      const L = h('div', 'wcol'), R = h('div', 'wcol');
      box.appendChild(svg); box.appendChild(L); box.appendChild(R);
      body.appendChild(box);
      let sel = null, count = 0;
      const lefts = {}, rights = {};
      shuffle([0, 1, 2, 3]).forEach(i => {
        const b = h('button', 'wnode'); b.style.background = cols[i];
        b.onclick = () => {
          if (b.classList.contains('ok')) return;
          Object.values(lefts).forEach(x => x.classList.remove('sel'));
          sel = i; b.classList.add('sel');
        };
        lefts[i] = b; L.appendChild(b);
      });
      shuffle([0, 1, 2, 3]).forEach(i => {
        const b = h('button', 'wnode'); b.style.background = cols[i];
        b.onclick = () => {
          if (sel === null || b.classList.contains('ok')) return;
          if (sel !== i) { b.classList.add('bad'); later(() => b.classList.remove('bad'), 300); return; }
          lefts[i].classList.remove('sel'); lefts[i].classList.add('ok'); b.classList.add('ok');
          const br = box.getBoundingClientRect(), a = lefts[i].getBoundingClientRect(), c = b.getBoundingClientRect();
          const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
          line.setAttribute('x1', a.right - br.left); line.setAttribute('y1', a.top + a.height / 2 - br.top);
          line.setAttribute('x2', c.left - br.left); line.setAttribute('y2', c.top + c.height / 2 - br.top);
          line.setAttribute('stroke', cols[i]); line.setAttribute('stroke-width', '12'); line.setAttribute('stroke-linecap', 'round');
          svg.appendChild(line);
          sel = null;
          if (++count === 4) done();
        };
        rights[i] = b; R.appendChild(b);
      });
    },

    /* 1부터 순서대로 누르기 */
    sequence(body, done) {
      body.appendChild(h('p', 'task-hint', '1부터 9까지 순서대로 누르세요'));
      const grid = h('div', 'grid3');
      body.appendChild(grid);
      let next = 1;
      const btns = [];
      shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]).forEach(n => {
        const b = h('button', 'gbtn', String(n));
        b.onclick = () => {
          if (b.classList.contains('ok')) return;
          if (n === next) {
            b.classList.add('ok'); next++;
            if (next === 10) done();
          } else {
            b.classList.add('bad');
            later(() => { btns.forEach(x => x.classList.remove('ok', 'bad')); next = 1; }, 350);
          }
        };
        btns.push(b); grid.appendChild(b);
      });
    },

    /* 버튼 꾹 누르고 있기 */
    hold(body, done) {
      body.appendChild(h('p', 'task-hint', '버튼을 꾹 누르고 게이지가 찰 때까지 기다리세요'));
      const bar = h('div', 'pbar', '<div class="pfill"></div>');
      const btn = h('button', 'holdbtn', '꾹 누르기');
      body.appendChild(bar); body.appendChild(btn);
      const fill = bar.firstChild;
      let p = 0, holding = false, last = performance.now(), raf;
      const down = (e) => { e.preventDefault(); holding = true; btn.classList.add('on'); };
      const up = () => { holding = false; btn.classList.remove('on'); };
      btn.addEventListener('pointerdown', down);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
      const loop = (t) => {
        const dt = Math.min(0.1, (t - last) / 1000); last = t;
        p = Math.max(0, Math.min(1, p + (holding ? dt / 3 : -dt / 2)));
        fill.style.width = (p * 100) + '%';
        if (p >= 1) { done(); return; }
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
      cleanups.push(() => {
        cancelAnimationFrame(raf);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
      });
    },

    /* 슬라이더를 표시선에 맞추기 */
    slider(body, done) {
      body.appendChild(h('p', 'task-hint', '세 개의 막대를 노란 표시선에 맞추세요'));
      const rows = [];
      for (let i = 0; i < 3; i++) {
        const t = 12 + Math.floor(Math.random() * 76);
        let v = Math.floor(Math.random() * 100);
        while (Math.abs(v - t) < 20) v = Math.floor(Math.random() * 100);
        const row = h('div', 'srow');
        const mark = h('div', 'smark'); mark.style.left = 'calc(' + t + '% + ' + (18 - t * 0.36) + 'px)';
        const inp = h('input', 'srange'); inp.type = 'range'; inp.min = 0; inp.max = 100; inp.value = v;
        row.appendChild(mark); row.appendChild(inp);
        body.appendChild(row);
        rows.push({ t, inp, row });
      }
      const check = () => {
        let all = true;
        rows.forEach(r => {
          const ok = Math.abs(Number(r.inp.value) - r.t) <= 4;
          r.row.classList.toggle('ok', ok);
          if (!ok) all = false;
        });
        if (all) done();
      };
      rows.forEach(r => r.inp.addEventListener('input', check));
    },

    /* 암호 보고 입력하기 */
    code(body, done, opts) {
      const code = opts.code || String(1000 + Math.floor(Math.random() * 9000));
      body.appendChild(h('p', 'task-hint', '메모에 적힌 숫자 4개를 입력하세요'));
      const wrap = h('div', 'code-wrap');
      wrap.appendChild(h('div', 'code-memo', '📝 메모<br><b>' + code + '</b>'));
      const right = h('div', 'code-right');
      const disp = h('div', 'code-disp', '');
      const pad = h('div', 'keypad');
      let val = '';
      const render = () => { disp.textContent = val.padEnd(4, '·'); };
      ['1', '2', '3', '4', '5', '6', '7', '8', '9', '←', '0', '확인'].forEach(k => {
        const b = h('button', 'kbtn', k);
        b.onclick = () => {
          if (k === '←') val = val.slice(0, -1);
          else if (k === '확인') {
            if (val === code) { done(); return; }
            disp.classList.add('bad'); later(() => disp.classList.remove('bad'), 400); val = '';
          } else if (val.length < 4) val += k;
          render();
        };
        pad.appendChild(b);
      });
      render();
      right.appendChild(disp); right.appendChild(pad);
      wrap.appendChild(right);
      body.appendChild(wrap);
    },

    /* 불빛 순서 기억하기 */
    simon(body, done) {
      const hint = h('p', 'task-hint', '불빛이 켜지는 순서를 잘 보세요...');
      body.appendChild(hint);
      const grid = h('div', 'grid3');
      body.appendChild(grid);
      const pads = [];
      for (let i = 0; i < 9; i++) { const b = h('button', 'gbtn pad'); grid.appendChild(b); pads.push(b); }
      const seq = [];
      while (seq.length < 4) { const n = Math.floor(Math.random() * 9); if (seq[seq.length - 1] !== n) seq.push(n); }
      let input = 0, locked = true;
      const flash = (i, cls, ms) => { pads[i].classList.add(cls); later(() => pads[i].classList.remove(cls), ms); };
      const play = () => {
        locked = true; input = 0;
        hint.textContent = '불빛이 켜지는 순서를 잘 보세요...';
        seq.forEach((n, k) => later(() => flash(n, 'lit', 450), 600 + k * 650));
        later(() => { locked = false; hint.textContent = '이제 같은 순서로 눌러 보세요!'; }, 600 + seq.length * 650);
      };
      pads.forEach((b, i) => {
        b.onclick = () => {
          if (locked) return;
          if (i === seq[input]) {
            flash(i, 'lit', 200);
            if (++input === seq.length) done();
          } else {
            flash(i, 'bad', 400);
            hint.textContent = '틀렸어요! 다시 보여 줄게요';
            locked = true;
            later(play, 900);
          }
        };
      });
      play();
    },

    /* 데이터 내려받기: 버튼을 누르고 진행 막대가 찰 때까지 기다리기 */
    download(body, done) {
      body.appendChild(h('p', 'task-hint', '[전송 시작]을 누르고 막대가 다 찰 때까지 기다리세요'));
      const bar = h('div', 'pbar', '<div class="pfill"></div>');
      const pct = h('p', 'task-hint', '0%');
      const btn = h('button', 'btn full', '📶 전송 시작');
      body.appendChild(bar); body.appendChild(pct); body.appendChild(btn);
      btn.onclick = () => {
        btn.disabled = true;
        let p = 0;
        const id = setInterval(() => {
          p = Math.min(100, p + 2 + Math.random() * 3);
          bar.firstChild.style.width = p + '%';
          pct.textContent = Math.floor(p) + '% · 남은 시간 ' + Math.ceil((100 - p) / 4 * 0.15) + '초';
          if (p >= 100) { clearInterval(id); done(); }
        }, 150);
        cleanups.push(() => clearInterval(id));
      };
    },

    /* 운석 부수기: 날아오는 운석 10개 누르기 */
    meteor(body, done) {
      const hint = h('p', 'task-hint', '날아오는 운석을 눌러 10개 부수세요! (0/10)');
      const box = h('div', 'meteor-box');
      body.appendChild(hint); body.appendChild(box);
      let hit = 0;
      const spawn = () => {
        if (hit >= 10) return;
        const m = h('button', 'meteor', '☄️');
        const y = 10 + Math.random() * 75;
        m.style.top = y + '%';
        m.style.animationDuration = (2.2 + Math.random() * 1.5) + 's';
        m.onclick = () => {
          if (m.classList.contains('boom')) return;
          m.classList.add('boom'); m.textContent = '💥';
          hit++; hint.textContent = '날아오는 운석을 눌러 10개 부수세요! (' + hit + '/10)';
          later(() => m.remove(), 250);
          if (hit >= 10) done();
        };
        m.addEventListener('animationend', () => m.remove());
        box.appendChild(m);
      };
      const id = setInterval(spawn, 600);
      spawn();
      cleanups.push(() => clearInterval(id));
    },

    /* 불 켜기: 꺼진 스위치를 모두 켜기 */
    switches(body, done) {
      body.appendChild(h('p', 'task-hint', '스위치를 모두 위(켜짐)로 올리세요'));
      const row = h('div', 'switch-row');
      body.appendChild(row);
      const st = [];
      for (let i = 0; i < 5; i++) st.push(Math.random() < 0.5);
      if (st.every(Boolean)) st[2] = false;
      st.forEach((on, i) => {
        const b = h('button', 'switch' + (on ? ' on' : ''), '<span></span>');
        b.onclick = () => {
          st[i] = !st[i]; b.classList.toggle('on', st[i]);
          if (st.every(Boolean)) done();
        };
        row.appendChild(b);
      });
    },

    /* 통신 복구: 다이얼을 돌려 신호 맞추기 */
    dial(body, done) {
      const target = 15 + Math.floor(Math.random() * 70);
      body.appendChild(h('p', 'task-hint', '막대를 움직여 잡음이 사라지는 곳을 찾으세요'));
      const wave = h('div', 'dial-wave', '〰〰〰〰〰〰');
      const inp = h('input', 'srange'); inp.type = 'range'; inp.min = 0; inp.max = 100;
      inp.value = target > 50 ? 5 : 95;
      body.appendChild(wave); body.appendChild(inp);
      let okSince = 0;
      const check = () => {
        const d = Math.abs(Number(inp.value) - target);
        const q = Math.max(0, 1 - d / 40);
        wave.style.opacity = 0.3 + q * 0.7;
        wave.style.letterSpacing = (1 - q) * 14 + 'px';
        wave.style.color = d <= 3 ? '#69f0ae' : '#ff8a80';
        wave.textContent = d <= 3 ? '📡 신호 잡힘!' : (q > 0.6 ? '〰〰 지지직 〰〰' : '〰〰〰〰〰〰');
        if (d <= 3) { if (!okSince) okSince = performance.now(); } else okSince = 0;
      };
      inp.addEventListener('input', check);
      const id = setInterval(() => { if (okSince && performance.now() - okSince > 600) { clearInterval(id); done(); } }, 100);
      cleanups.push(() => clearInterval(id));
      check();
    },

    /* 엔진 손 스캐너: 반대쪽 스캐너와 동시에 누르고 있기 */
    scanner(body, done, opts) {
      body.appendChild(h('p', 'task-hint', '손바닥을 대고 계속 누르고 있으세요. 반대쪽 스캐너도 다른 친구가 동시에 눌러야 해요!'));
      const pad = h('button', 'holdbtn scanner', '✋<br>누르고 있기');
      const status = h('p', 'task-hint', '');
      body.appendChild(pad); body.appendChild(status);
      let holding = false, beat = null;
      const down = (e) => {
        e.preventDefault();
        if (holding) return;
        holding = true; pad.classList.add('on');
        opts.onHold && opts.onHold(true);
        beat = setInterval(() => opts.onHold && opts.onHold(true), 400);
      };
      const up = () => {
        if (!holding) return;
        holding = false; pad.classList.remove('on');
        clearInterval(beat);
        opts.onHold && opts.onHold(false);
      };
      pad.addEventListener('pointerdown', down);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
      const id = setInterval(() => { status.textContent = opts.status ? opts.status() : ''; }, 200);
      cleanups.push(() => {
        up(); clearInterval(id);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
      });
    },
  };

  return { open, close, isOpen: () => !!overlay };
})();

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

/* ===== js/player.js ===== */
/* 학생(플레이어) 화면 */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  // 로컬 테스트 모드에서는 탭마다 다른 사람이 되도록 sessionStorage 사용
  const store = (() => { try { return Net.mode === 'local' ? sessionStorage : localStorage; } catch (e) { return null; } })();
  const LS = {
    get(k) { try { return store && store.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { store && store.setItem(k, v); } catch (e) { } },
  };
  // 한 컴퓨터에서 여러 명을 시험할 때: index.html?p=2 처럼 번호를 붙이면 다른 사람으로 접속
  const slot = (new URLSearchParams(location.search).get('p') || '').replace(/\W/g, '');
  const PID_KEY = 'sc_pid' + slot;
  let pid = LS.get(PID_KEY);
  if (!pid) { pid = 'p' + Math.random().toString(36).slice(2, 10); LS.set(PID_KEY, pid); }

  $('mode').textContent = Net.mode === 'firebase' ? (window.CLASS_DB ? '● 온라인 · 우리 반 서버 (' + window.CLASS_DB.split('.')[0].replace(/-default-rtdb$/, '') + ')' : '● 온라인') : '● 로컬 테스트 모드';
  if (Net.mode === 'firebase') $('mode').classList.add('online');
  $('in-name').value = LS.get('sc_name') || '';
  $('in-code').value = LS.get('sc_code') || '';

  let code = null, base = null, joined = false;
  let P = {}, S = null, SEC = null, POS = {};
  let unsubs = [];
  const me = { x: MAP.button.x, y: MAP.button.y + 120, f: 1, moving: false, walk: 0 };
  const others = {};
  const fakeDone = {};
  let lastRound = null, lastMeetingId = null, wasAlive = null;
  let splashUntil = 0;
  let venting = null;          // 들어가 있는 환풍구 id
  let stunUntil = 0;           // 운석 충격으로 못 움직이는 시간 (performance 시간)
  let stunnedBy = null;        // 이미 어질어질 처리한 운석 이벤트
  let fixing = null;           // 고치는 중인 방해 공작 {kind, part}
  let panel = null;            // 열려 있는 정보 창: sab | cams | admin | vitals

  /* ---------- 도우미 ---------- */
  function show(id) {
    ['screen-join', 'screen-lobby', 'game'].forEach(s => $(s).classList.toggle('hidden', s !== id));
  }
  function overlay(id, on) { $(id).classList.toggle('hidden', !on); }
  function message(text) { $('msg-text').innerHTML = text; overlay('ov-msg', true); }
  $('msg-ok').onclick = () => overlay('ov-msg', false);
  const hexOf = id => colorHex((P[id] || {}).color);
  const hatOf = id => (P[id] || {}).hat || '';
  const nameOf = id => (P[id] || {}).name || '??';
  const av = (id, size, o) => avatarCanvas(hexOf(id), size, Object.assign({ hat: hatOf(id) }, o || {}));
  const now = () => Net.now();
  const _txt = new Map();
  function setText(id, v) {
    v = String(v);
    if (_txt.get(id) === v) return;
    _txt.set(id, v);
    $(id).textContent = v;
  }
  function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }

  /* ---------- 방장(방을 만든 학생) ---------- */
  let META = {}, engine = null, enginePending = false, transferTimer = null;
  const iAmOwner = () => META.owner === pid;
  let beatAt = 0;
  const ownerGone = () => {
    const o = META.owner;
    if (!o || !P[o] || P[o].online === false) return true;
    return o !== pid && beatAt > 0 && Net.now() - beatAt > 8000;
  };
  setInterval(() => { if (joined && META.ownerType === 'student') syncOwner(); }, 2000);
  async function syncOwner() {
    if (!joined) return;
    if (engine && !engine.alive) engine = null;
    if (iAmOwner()) {
      if (!engine && !enginePending) {
        enginePending = true;
        try { engine = await createEngine(base, pid, () => { renderLobby(); }); } catch (e) { console.error(e); }
        enginePending = false;
        renderLobby();
      }
    } else if (engine) { engine.destroy(); engine = null; }
    // 학생이 만든 방에서 방장이 나가거나 연결이 끊기면, 먼저 들어온 학생이 이어받는다
    if (META.ownerType === 'student' && ownerGone() && !transferTimer) {
      transferTimer = setTimeout(() => {
        transferTimer = null;
        if (!joined || !ownerGone()) return;
        // 잠든 방장은 '접속 중'으로 남아 있을 수 있어서 후보에서 뺀다
        const next = orderedIds(P).find(id => P[id].online !== false && id !== META.owner);
        if (next === pid) Net.update(base + '/meta', { owner: pid });
      }, 3000);
    }
  }

  $('btn-create').onclick = async () => {
    const err = $('join-err');
    if (!$('in-name').value.trim()) { err.textContent = '이름을 먼저 입력해 주세요.'; return; }
    err.textContent = '방을 만드는 중...';
    $('btn-create').disabled = true;
    try {
      await Net.ready;
      $('in-code').value = await createRoom(pid, 'student');
      await join();
    } catch (e) {
      console.error(e);
      err.textContent = '방을 만들지 못했어요. 인터넷 연결을 확인해 주세요.';
    } finally { $('btn-create').disabled = false; }
  };
  $('btn-start').onclick = () => { if (engine) $('start-err').textContent = engine.start() || ''; };
  $('btn-again').onclick = () => { if (engine) engine.toLobby(); };
  $('btn-abort').onclick = () => { if (engine && confirm('게임을 끝내고 모두 대기실로 돌아갈까요?')) engine.toLobby(); };
  ['impostors', 'tasks', 'discuss'].forEach(k => {
    $('o-' + k).addEventListener('change', e => { if (engine) engine.setSettings({ [k]: Number(e.target.value) }); });
  });
  $('o-map').addEventListener('change', e => { if (engine) engine.setSettings({ map: e.target.value }); });
  $('o-events').addEventListener('change', e => { if (engine) engine.setSettings({ events: e.target.value === '1' }); });
  $('o-mission').addEventListener('change', e => { if (engine) engine.setSettings({ mission: e.target.value }); });
  $('o-grade').addEventListener('change', e => { if (engine) engine.setSettings({ grade: Number(e.target.value) }); });
  let SETTINGS = Object.assign({}, DEFAULT_SETTINGS);

  /* ---------- 참가 ---------- */
  $('btn-join').onclick = join;
  $('in-code').addEventListener('keydown', e => { if (e.key === 'Enter') join(); });
  async function join() {
    const err = $('join-err');
    const name = $('in-name').value.trim();
    const c = $('in-code').value.trim();
    if (!name) { err.textContent = '이름을 입력해 주세요.'; return; }
    if (!/^\d{4}$/.test(c)) { err.textContent = '방 번호 4자리를 입력해 주세요.'; return; }
    err.textContent = '접속 중...';
    $('btn-join').disabled = true;
    try {
      await Net.ready;
      // 네 가지를 한꺼번에 물어본다 (하나씩 기다리면 인터넷 왕복이 네 번)
      const r = 'rooms/' + c + '/';
      const [meta, players0, phase, settings0] = await Promise.all([
        Net.get(r + 'meta'), Net.get(r + 'players'), Net.get(r + 'state/phase'), Net.get(r + 'settings')]);
      if (!meta || meta.closed) { err.textContent = '방을 찾을 수 없어요. 번호를 확인해 주세요.'; return; }
      const players = players0 || {};
      const state = { phase };
      const settings = Object.assign({}, DEFAULT_SETTINGS, settings0 || {});
      const existing = players[pid];
      if (!existing) {
        if (state.phase && state.phase !== 'lobby') { err.textContent = '이미 게임이 시작됐어요. 다음 판을 기다려 주세요.'; return; }
        if (Object.keys(players).length >= settings.maxPlayers) { err.textContent = '방이 가득 찼어요. (최대 ' + settings.maxPlayers + '명)'; return; }
      }
      LS.set('sc_name', name); LS.set('sc_code', c); LS.set('sc_at', String(Date.now()));
      code = c; base = 'rooms/' + c;
      const data = { name, joinedAt: existing ? existing.joinedAt : Net.now(), online: true };
      if (!existing && LS.get('sc_hat')) data.hat = LS.get('sc_hat');
      await Net.update(base + '/players/' + pid, data);
      Net.onDisconnectSet(base + '/players/' + pid + '/online', false);
      err.textContent = '';
      joined = true;
      startLoop();
      subscribe();
      goFullscreen();
    } catch (e) {
      console.error(e);
      err.textContent = '접속에 실패했어요. 인터넷 연결을 확인해 주세요.';
    } finally {
      $('btn-join').disabled = false;
    }
  }
  function leave(msg) {
    unsubs.forEach(f => f()); unsubs = [];
    if (engine) { engine.destroy(); engine = null; }
    if (transferTimer) { clearTimeout(transferTimer); transferTimer = null; }
    META = {};
    joined = false; S = null; SEC = null; P = {}; POS = {};
    Object.keys(others).forEach(k => delete others[k]);
    lastRound = null; lastMeetingId = null; wasAlive = null; venting = null;
    Tasks.close(); closePanel();
    ['ov-role', 'ov-dead', 'ov-meeting', 'ov-eject', 'ov-end'].forEach(o => overlay(o, false));
    closeMinimap();
    $('bomb-alert').classList.add('hidden');   // 게임 화면 밖에 있는 알림이라 따로 치운다
    show('screen-join');
    if (msg) message(msg);
  }
  function leaveRoom() {
    if (base && iAmOwner() && META.ownerType === 'student') {
      const next = orderedIds(P).find(id => id !== pid && P[id].online !== false);
      if (next) Net.update(base + '/meta', { owner: next });
    }
    if (base) { Net.remove(base + '/players/' + pid); Net.remove(base + '/pos/' + pid); }
    LS.set('sc_at', '0');
    leave();
  }
  $('btn-leave').onclick = leaveRoom;
  // 게임 도중에 나가기: 나가면 이번 판에서는 탈락으로 처리된다
  const exitAsk = () => {
    const playing = S && S.phase !== 'lobby' && S.phase !== 'ended' && inGame();
    if (confirm(playing ? '게임에서 나갈까요?\n나가면 이번 판에서는 탈락 처리되고, 다음 판부터 다시 들어올 수 있어요.' : '방에서 나갈까요?')) leaveRoom();
  };
  $('btn-exit').onclick = exitAsk;
  $('btn-exit-end').onclick = exitAsk;

  // 전체화면은 쓰지 않는다 (선생님 요청). 화면이 꺼지지 않게만 한다
  function goFullscreen() {
    try { if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => { }); } catch (e) { }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && joined) {
      try { if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => { }); } catch (e) { }
      Net.update(base + '/players/' + pid, { online: true });
    }
  });

  function subscribe() {
    beatAt = 0;
    unsubs.push(Net.on(base + '/beat', v => { beatAt = v || 1; }));
    // 와이파이가 잠깐 끊겼다 이어지면 다시 '접속 중'으로 표시 (안 하면 계속 '끊김'으로 남아 투표·시작 인원에서 빠짐)
    unsubs.push(Net.onConnected(c => {
      if (!c || !joined) return;
      Net.onDisconnectSet(base + '/players/' + pid + '/online', false);
      Net.update(base + '/players/' + pid, { online: true });
    }));
    unsubs.push(Net.on(base + '/players', v => {
      P = v || {};
      if (joined && !P[pid]) { leave('방장이 방에서 내보냈어요.'); return; }
      syncOwner();
      renderLobby();
    }));
    unsubs.push(Net.on(base + '/secret/' + pid, v => {
      const prevNote = SEC && SEC.note && SEC.note.t;
      SEC = v;
      renderTaskList();
      if (SEC && SEC.note && SEC.note.t !== prevNote && Net.now() - SEC.note.t < 15000) toast(SEC.note.text);
      if (!$('ov-dead').classList.contains('hidden')) renderDeadBy();
      if (S && S.phase === 'meeting') renderMeeting();
    }));
    const onPos = (id, p) => {
      if (!p) return;
      POS[id] = p;
      if (id === pid) return;
      let o = others[id];
      if (!o) o = others[id] = { x: p.x, y: p.y, walk: 0 };
      o.tx = p.x; o.ty = p.y; o.f = p.f; o.m = p.m; o.v = p.v || null;
    };
    unsubs.push(Net.onChildren(base + '/pos', {
      added: onPos, changed: onPos,
      removed: id => { delete POS[id]; delete others[id]; },
    }));
    unsubs.push(Net.on(base + '/meta', v => {
      const wasClosed = META.closed;
      META = v || {};
      if (META.closed && !wasClosed && joined && META.ownerType !== 'student') message('선생님 화면이 닫혔어요.<br>선생님이 다시 열 때까지 기다려 주세요.');
      syncOwner();
      renderLobby();
      $('btn-abort').classList.toggle('hidden', !iAmOwner());
    }));
    unsubs.push(Net.on(base + '/settings', v => { SETTINGS = Object.assign({}, DEFAULT_SETTINGS, v || {}); renderLobby(); }));
    unsubs.push(Net.on(base + '/state', v => { S = v || { phase: 'lobby' }; onState(); }));
  }

  /* ---------- 상태 변화 처리 ---------- */
  function inGame() { return !!(S && S.alive && pid in S.alive); }
  function amAlive() { return !!(S && S.alive && S.alive[pid]); }
  function isImp() { return !!(SEC && SEC.role === 'impostor'); }
  function myJob() { return SEC ? roleDef(SEC.job) : null; }
  function fakeTasks() { return !!(SEC && SEC.role !== 'crew'); }
  // 덫에 걸려 못 움직이는 중
  function stunned() { return !!(SEC && SEC.stun && SEC.stun > Net.now() && amAlive()); }
  function canVent() { const j = myJob(); return isImp() || !!(j && j.vents); }
  function isInvis(id) { return !!(S && S.invis && S.invis[id] > Net.now()); }
  // 변신술사가 변신 중이면 다른 사람 모습으로 보인다
  function lookOf(id) {
    const d = S && S.disguise && S.disguise[id];
    return (d && d.until > Net.now() && P[d.as]) ? d.as : id;
  }
  let toastTimer = null;
  function toast(text) {
    const t = $('toast');
    t.textContent = text;
    t.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.add('hidden'), 6000);
  }
  function commsDown() { return !!(S && S.sab && S.sab.kind === 'comms'); }

  function onState() {
    const ph = S.phase;
    if (ph === 'lobby' || !inGame()) {
      Tasks.close(); closePanel(); venting = null;
      ['ov-role', 'ov-dead', 'ov-meeting', 'ov-eject', 'ov-end'].forEach(o => overlay(o, false));
      show('screen-lobby');
      lastRound = S.round; wasAlive = null;
      renderLobby();
      return;
    }
    // 이번 판 맵으로 바꾸기
    const mid = S.map || 'ship';
    if (mid !== drawnMap) { setMap(mid); drawStaticMap(); }
    show('game');
    resize();
    // 새 게임 시작
    if (S.round !== lastRound) {
      lastRound = S.round;
      lastMeetingId = null;
      Object.keys(fakeDone).forEach(k => delete fakeDone[k]);
      wasAlive = true; venting = null;
      placeAtSpawn();
      if (ph === 'playing' && Net.now() - (S.startedAt || 0) < 8000) showRole();
    }
    // 내가 탈락함
    const alive = amAlive();
    if (wasAlive && !alive && ph === 'playing') {
      Tasks.close(); closePanel(); venting = null;
      renderDeadBy();
      overlay('ov-dead', true);
      setTimeout(() => overlay('ov-dead', false), 4000);
    }
    wasAlive = alive;

    // 고치던 방해 공작이 끝났으면 창 닫기
    if (fixing) {
      const s = S.sab;
      if (!s || s.kind !== fixing.kind || (s.kind === 'oxygen' && s.fixed && s.fixed[fixing.part])) { Tasks.close(); fixing = null; }
    }

    if (ph === 'meeting' && S.meeting) {
      if (S.meeting.id !== lastMeetingId) {
        lastMeetingId = S.meeting.id;
        Tasks.close(); closePanel(); fixing = null; venting = null;
        closeMinimap();
        overlay('ov-dead', false);
        placeAtSpawn();
        selVote = null;
      }
      overlay('ov-meeting', true);
      renderMeeting();
    } else overlay('ov-meeting', false);

    if (ph === 'ejecting' && S.eject) { overlay('ov-eject', true); renderEject(); } else overlay('ov-eject', false);
    if (ph === 'ended') { Tasks.close(); closePanel(); overlay('ov-end', true); renderEnd(); } else overlay('ov-end', false);

    renderTaskList();
  }

  function renderDeadBy() {
    const killer = SEC && SEC.killedBy;
    const by = $('dead-by');
    by.innerHTML = '';
    if (killer) {
      by.appendChild(av(killer, 110));
      by.appendChild(el('p', 'mid', '<b style="color:var(--imp)">' + escapeHtml(nameOf(killer)) + '</b>에게 당했어요!'));
    }
  }

  function placeAtSpawn() {
    const ids = orderedIds(P, Object.keys(S.alive || {}));
    const i = Math.max(0, ids.indexOf(pid));
    const p = spawnSlot(i, ids.length);
    me.x = p.x; me.y = p.y;
    sendPos(true);
  }

  function showRole() {
    if (!SEC) { setTimeout(showRole, 200); return; }
    const box = $('role-box');
    box.innerHTML = '';
    const imp = isImp();
    const job = myJob();
    const teamCls = imp ? 'role-imp' : (SEC.role === 'neutral' ? 'role-neu' : 'role-crew');
    box.appendChild(el('p', 'big ' + teamCls, (job ? job.icon + ' ' + job.name : (imp ? '배신자' : '크루원'))));
    box.appendChild(el('p', 'mid', '<b class="' + teamCls + '">' + TEAM_LABEL[SEC.role] + '</b>' + (job ? '<br>' + escapeHtml(job.desc) : '')));
    if (SEC.bounty) box.appendChild(el('p', 'mid role-neu', '🎯 내 목표: <b>' + escapeHtml(nameOf(SEC.bounty)) + '</b>'));
    box.appendChild(av(pid, 130));
    if (SEC.role === 'neutral') {
      box.appendChild(el('p', 'mid', '나만의 승리 조건을 노리세요! 미션 목록은 하는 척만 할 수 있어요.'));
    } else if (imp) {
      const partners = (SEC.partners || []).map(nameOf);
      box.appendChild(el('p', 'mid', '들키지 않게 크루원을 탈락시키세요!<br>⚡방해 공작과 🕳환풍구를 쓸 수 있어요.' +
        (partners.length ? '<br><b style="color:var(--imp)">함께하는 배신자: ' + partners.map(escapeHtml).join(', ') + '</b>' : '')));
    } else {
      box.appendChild(el('p', 'mid', '미션을 모두 완료하고,<br>우리 중에 숨은 배신자를 찾아내세요!<br>배신자는 ' + (S.impCount || 1) + '명입니다.'));
    }
    overlay('ov-role', true);
    splashUntil = performance.now() + 4000;
    setTimeout(() => overlay('ov-role', false), 4000);
  }

  /* ---------- 대기실 ---------- */
  function renderLobby() {
    if (!joined) return;
    $('lb-code').textContent = code;
    const ids = orderedIds(P);
    $('lb-count').textContent = ids.length;
    const owner = iAmOwner();
    $('lb-wait').textContent = owner
      ? '👑 내가 방장이에요! 친구들에게 방 번호를 알려 주세요. ' + GAME.MIN_PLAYERS + '명 이상 모이면 시작할 수 있어요.'
      : (META.ownerType === 'student'
        ? '👑 방장 ' + ((P[META.owner] || {}).name || '') + '이(가) 게임을 시작할 때까지 기다려 주세요.'
        : '선생님이 게임을 시작할 때까지 기다려 주세요.');
    $('owner-ctrl').classList.toggle('hidden', !owner || !engine);
    // 이번 판 맵
    const mid = SETTINGS.map || 'ship';
    $('map-name').textContent = mapName(mid);
    drawPreview(mid);
    $('mission-name').textContent = missionLabel(SETTINGS);
    // 과목 문제 모드면 문제와 내 기록을 미리 받아 둔다
    if (SETTINGS.mission === 'quiz' && P[pid] && P[pid].name) QuizPlay.prepare(SETTINGS.grade, P[pid].name);
    if (owner && engine) {
      const s = engine.settings;
      renderJobSettings($('o-jobs'), s, p => engine.setSettings(p));
      renderQuizSettings($('o-quiz'), s, p => engine.setSettings(p));
      $('o-grade-row').classList.toggle('hidden', s.mission !== 'quiz');
      if (document.activeElement !== $('o-mission')) $('o-mission').value = s.mission === 'quiz' ? 'quiz' : 'game';
      if (document.activeElement !== $('o-grade')) $('o-grade').value = String(s.grade || 3);
      if (document.activeElement !== $('o-events')) $('o-events').value = s.events === false ? '0' : '1';
      ['impostors', 'tasks', 'discuss', 'map'].forEach(k => { const e = $('o-' + k); if (document.activeElement !== e) e.value = String(s[k]); });
      const onlineN = ids.filter(id => P[id].online !== false).length;
      $('btn-start').disabled = onlineN < GAME.MIN_PLAYERS;
      const realImp = Math.max(1, Math.min(s.impostors, maxImpostors(onlineN)));
      $('imp-hint').textContent = '지금 ' + onlineN + '명 → 배신자 ' + realImp + '명으로 시작해요' +
        (realImp < s.impostors ? ' (배신자 ' + s.impostors + '명은 ' + IMP_MIN_PLAYERS[s.impostors] + '명 이상일 때 가능)' : '') + ' · 최대 ' + GAME.MAX_PLAYERS + '명';
    }
    const list = $('lb-list');
    // 명단이 그대로면 다시 그리지 않는다 (친구가 들어올 때마다 모두의 태블릿이 전부 다시 그리면 느려짐)
    const lsig = ids.map(id => id + ':' + P[id].name + ':' + P[id].color + ':' + (P[id].hat || '') + ':' + (P[id].online === false ? 0 : 1)).join(',') + '|' + META.owner + '|' + (owner && engine ? 1 : 0);
    if (list.dataset.sig === lsig) return renderHats();
    list.dataset.sig = lsig;
    list.innerHTML = '';
    ids.forEach(id => {
      const p = P[id];
      const c = el('div', 'pcard' + (id === pid ? ' me' : '') + (p.online === false ? ' off' : ''));
      c.appendChild(av(id, 72));
      const nm = el('div', 'nm'); nm.textContent = p.name + (id === pid ? ' (나)' : '');
      c.appendChild(nm);
      if (id === META.owner) c.appendChild(el('span', 'crown', '👑'));
      if (owner && engine && id !== pid) {
        const k = el('button', 'kick', '✕');
        k.onclick = () => { if (confirm(p.name + '을(를) 방에서 내보낼까요?')) engine.kick(id); };
        c.appendChild(k);
      }
      list.appendChild(c);
    });
    renderHats();
  }
  function renderHats() {
    // 모자 고르기
    const row = $('hat-row');
    const mine = hatOf(pid);
    if (row.dataset.sig !== (P[pid] || {}).color + '|' + mine) {
      row.dataset.sig = (P[pid] || {}).color + '|' + mine;
      row.innerHTML = '';
      HATS.forEach(hat => {
        const b = el('button', 'hatbtn' + (hat.id === mine ? ' sel' : ''));
        b.title = hat.name;
        b.appendChild(avatarCanvas(hexOf(pid), 56, { hat: hat.id }));
        b.onclick = () => { LS.set('sc_hat', hat.id); Net.update(base + '/players/' + pid, { hat: hat.id || null }); };
        row.appendChild(b);
      });
    }
  }

  /* ---------- 미션 목록 ---------- */
  function myDone(sid) {
    if (fakeTasks()) return !!(fakeDone[sid] || (SEC && SEC.fdone && SEC.fdone[sid]));
    return !!(SEC && SEC.done && SEC.done[sid]);
  }
  // 배신자: 방해 공작을 쓰려면 앞으로 해야 할 가짜 미션 수
  function sabNeedLeft() {
    if (!isImp() || !S) return 0;
    const done = (SEC.tasks || []).filter(sid => myDone(sid)).length;
    return Math.max(0, (S.sabNeed || 0) - done);
  }
  let nearStation = null;
  function renderTaskList() {
    if (!SEC || !S || !inGame()) return;
    const imp = isImp();
    const job = myJob();
    $('role-chip').textContent = (job ? job.icon + ' ' + job.name : (imp ? '🔪 배신자' : '🧑‍🚀 크루원')) + (SEC.bounty ? ' · 목표 ' + nameOf(SEC.bounty) : '');
    $('role-chip').className = imp ? 'imp' : (SEC.role === 'neutral' ? 'neu' : 'crew');
    const ul = $('tl');
    ul.innerHTML = '';
    if (commsDown() && !fakeTasks()) {
      $('tl-title').textContent = '📡 통신 장애';
      ul.appendChild(el('li', '', '미션 목록을 볼 수 없어요'));
      $('tbar').style.width = '0%';
    } else {
      const need = sabNeedLeft();
      $('tl-title').textContent = fakeTasks() ? (need > 0 ? '🎭 가짜 미션 · ' + need + '개 더 하면 방해 공작 가능' : '🎭 가짜 미션 (하는 척만!)') : '내 미션';
      (SEC.tasks || []).forEach(sid => {
        const s = stationById(sid);
        if (!s) return;
        const li = el('li');
        li.textContent = (myDone(sid) ? '✔ ' : '• ') + roomName(s.room) + ': ' + s.name;
        if (myDone(sid)) li.className = 'done';
        else if (nearStation && nearStation.id === sid) li.className = 'near';
        ul.appendChild(li);
      });
      $('tbar').style.width = (S.taskTotal ? S.taskDone / S.taskTotal * 100 : 0) + '%';
    }
    $('btn-kill').classList.toggle('hidden', !imp || !amAlive() || !!(job && job.noKill));
    $('btn-sab').classList.toggle('hidden', !imp);
    $('ghost-banner').classList.toggle('hidden', amAlive());
  }

  /* ---------- 행동 ---------- */
  function act(type, data) {
    if (!base) return;
    Net.push(base + '/actions', Object.assign({ pid, type, t: Net.now() }, data || {}));
  }
  let near = {};
  function canAct() { return S && S.phase === 'playing' && !Tasks.isOpen() && !panel && performance.now() > splashUntil; }

  $('btn-use').onclick = () => {
    if (!canAct() || venting) return;
    if (near.button) {
      if (near.buttonWait > 0) return;
      if (confirm('긴급 회의를 열까요? (한 게임에 한 번만 쓸 수 있어요)')) act('emergency');
      return;
    }
    if (near.fix) { openFix(near.fix); return; }
    if (near.stairs) { useStairs(near.stairs); return; }
    if (near.console) { openPanel(near.console.id); return; }
    const s = near.station;
    if (!s) return;
    const fake = fakeTasks();
    const quiz = SETTINGS.mission === 'quiz';
    Tasks.open(quiz ? 'quiz' : s.type, s.name, () => {
      if (fake) { fakeDone[s.id] = true; renderTaskList(); act('fakeTask', { station: s.id }); }
      else act('task', { station: s.id });
    }, { fake, quiz: quiz ? { settings: SETTINGS, name: (P[pid] || {}).name || pid } : null });
    stopJoy();
  };
  $('btn-report').onclick = () => { if (canAct() && near.body) act('report', { body: near.body }); };
  $('btn-kill').onclick = () => {
    if (!canAct() || !near.target || venting) return;
    if (((SEC && SEC.kcd) || 0) > Net.now()) return;
    const t = others[near.target];
    act('kill', { target: near.target });
    if (t) { me.x = t.x; me.y = t.y; sendPos(true); } // 탈락시킨 자리로 순간 이동
  };
  $('btn-ab').onclick = () => {
    const job = myJob();
    if (!job || !canAct() || venting) return;
    if (job.client) { openPanel(job.client); return; }
    if (job.target === 'player' && near.abTarget) act('ability', { job: job.id, target: near.abTarget });
    else if (job.target === 'body' && near.abBody) act('ability', { job: job.id, body: near.abBody });
    else if (job.target === 'none') act('ability', { job: job.id });
  };
  $('btn-pass').onclick = () => { if (canAct() && near.passTarget) act('bombPass', { target: near.passTarget }); };
  $('role-chip').onclick = () => {
    const job = myJob();
    if (job) message('<b>' + job.icon + ' ' + escapeHtml(job.name) + '</b> · ' + TEAM_LABEL[SEC.role] + '<br><br>' + escapeHtml(job.desc) + (job.tip ? '<br><br>💡 ' + escapeHtml(job.tip) : '') +
      (SEC.bounty ? '<br><br>🎯 내 목표: <b>' + escapeHtml(nameOf(SEC.bounty)) + '</b>' : ''));
  };
  $('btn-sab').onclick = () => { if (S && S.phase === 'playing' && !Tasks.isOpen()) openPanel('sab'); };
  $('btn-vent').onclick = () => {
    if (!canAct() || !near.vent) return;
    venting = near.vent.id;
    me.x = near.vent.x; me.y = near.vent.y;
    sendPos(true); stopJoy(); renderVentUI();
  };
  function renderSoundBtn() { $('btn-sound').textContent = Sound.on ? '🔊' : '🔇'; }
  $('btn-sound').onclick = () => { Sound.toggle(); renderSoundBtn(); toast(Sound.on ? '🔊 소리·진동 켜짐' : '🔇 소리·진동 꺼짐'); };
  renderSoundBtn();
  $('btn-map').onclick = () => {
    mapOpen = !mapOpen;
    $('minimap').classList.toggle('hidden', !mapOpen);
    if (mapOpen) drawMinimap();
  };

  function renderVentUI() {
    const ui = $('vent-ui');
    ui.classList.toggle('hidden', !venting);
    if (!venting) return;
    const v = MAP.vents.find(x => x.id === venting);
    const box = $('vent-links');
    box.innerHTML = '';
    v.links.forEach(lid => {
      const l = MAP.vents.find(x => x.id === lid);
      const b = el('button', 'btn', '➡ ' + roomName(l.room));
      b.onclick = () => { venting = l.id; me.x = l.x; me.y = l.y; sendPos(true); renderVentUI(); };
      box.appendChild(b);
    });
    const out = el('button', 'btn green', '⬆ 나가기');
    out.onclick = () => { venting = null; sendPos(true); renderVentUI(); };
    box.appendChild(out);
  }

  /* ---------- 계단 ---------- */
  function useStairs(st) {
    const to = MAP.stairs.find(x => x.id === st.to);
    if (!to) return;
    stopJoy();
    const fade = $('stair-fade');
    fade.textContent = floorAt(to.y) === 2 ? '⬆ 2층으로 올라가는 중...' : '⬇ 1층으로 내려가는 중...';
    fade.classList.remove('hidden');
    splashUntil = performance.now() + 600;
    setTimeout(() => {
      const p = stairLanding(to);
      me.x = p.x; me.y = p.y;
      sendPos(true);
      setTimeout(() => fade.classList.add('hidden'), 250);
    }, 350);
  }

  /* ---------- 방해 공작 고치기 ---------- */
  function openFix(f) {
    const job = myJob();
    if (job && job.quickFix && f.id !== 'reactor') {
      act('fix', { kind: f.id, part: f.part });
      toast('🛠 수리공 솜씨로 바로 고쳤어요!');
      return;
    }
    fixing = { kind: f.id, part: f.part };
    const clear = () => { fixing = null; };
    if (f.id === 'lights') Tasks.open('switches', f.name, () => { act('fix', { kind: 'lights' }); clear(); });
    else if (f.id === 'comms') Tasks.open('dial', f.name, () => { act('fix', { kind: 'comms' }); clear(); });
    else if (f.id === 'oxygen') Tasks.open('code', f.name + ' (' + roomName(f.room) + ')', () => { act('fix', { kind: 'oxygen', part: f.part }); clear(); }, { code: OXYGEN_CODE });
    else if (f.id === 'reactor') {
      const other = f.part === 'a' ? 'b' : 'a';
      Tasks.open('scanner', f.name, null, {
        onHold: on => act('hold', { part: f.part, on }),
        status: () => {
          const h = S && S.sab && S.sab.holds && S.sab.holds[other];
          return (h && now() - h.t < 1500) ? '반대쪽 스캐너: ✅ ' + nameOf(h.pid) + '이(가) 누르는 중!' : '반대쪽 스캐너: 아무도 누르고 있지 않아요...';
        },
      });
    }
    stopJoy();
  }

  /* ---------- 정보 창 ---------- */
  $('panel-close').onclick = closePanel;
  function closePanel() { panel = null; overlay('ov-panel', false); }
  function openPanel(kind) {
    panel = kind;
    stopJoy();
    $('panel-title').textContent = { sab: '⚡ 방해 공작', cams: '📹 보안 카메라', admin: '🗺 승무원 위치판', vitals: '💓 생체 신호' }[kind];
    const body = $('panel-body');
    body.innerHTML = '';
    if (kind === 'cams') {
      const g = el('div', 'cam-grid');
      MAP.cameras.forEach((c, i) => {
        const f = el('figure');
        const cv2 = document.createElement('canvas'); cv2.width = 480; cv2.height = 320; cv2.id = 'cam' + i;
        f.appendChild(cv2); f.appendChild(el('figcaption', '', escapeHtml(c.name)));
        g.appendChild(f);
      });
      body.appendChild(g);
    } else if (kind === 'admin') {
      const cv2 = document.createElement('canvas'); cv2.id = 'admin-cv'; cv2.style.width = '100%'; cv2.style.borderRadius = '12px';
      cv2.width = 960; cv2.height = Math.round(960 * MAP.h / MAP.w);
      body.appendChild(cv2);
    }
    overlay('ov-panel', true);
    refreshPanel();
  }
  function refreshPanel() {
    if (!panel || !S) return;
    if (S.phase !== 'playing') { closePanel(); return; }
    const body = $('panel-body');
    const t = now();
    if (panel === 'sab') {
      body.innerHTML = '';
      const ready = Math.ceil(((S.sabReady || 0) - t) / 1000);
      const needLeft = sabNeedLeft();
      body.appendChild(el('p', 'hint', needLeft > 0 ? '🔒 가짜 미션을 ' + needLeft + '개 더 해야 방해 공작과 문 잠그기를 쓸 수 있어요.' : S.sab ? '지금 방해 공작이 진행 중이에요.' : (ready > 0 ? '다음 방해 공작까지 ' + ready + '초' : '하나를 골라 방해하세요!')));
      const g = el('div', 'sab-grid');
      Object.keys(SABOTAGE).forEach(k => {
        const info = SABOTAGE[k];
        const b = el('button', 'btn', info.icon + ' ' + info.name + '<small>' + (info.critical ? '⏱ ' + SAB_CRITICAL_SEC + '초 안에 못 고치면 배신자 승리' : '크루원을 불편하게 해요') + '</small>');
        b.disabled = !!S.sab || ready > 0 || needLeft > 0;
        b.onclick = () => { act('sabotage', { kind: k }); closePanel(); };
        g.appendChild(b);
      });
      body.appendChild(g);
      body.appendChild(el('h3', '', '🚪 문 잠그기 (' + DOOR_CLOSE_SEC + '초)'));
      const dg = el('div', 'door-grid');
      MAP.labels.forEach(r => {
        const left = Math.ceil((Math.max(((S.doorReady || {})[r.id]) || 0, S.doorStart || 0) - t) / 1000);
        const b = el('button', 'btn', '🚪 ' + r.name + (left > 0 ? ' (' + left + ')' : ''));
        b.disabled = left > 0 || needLeft > 0;
        b.onclick = () => { act('sabotage', { kind: 'doors', room: r.id }); };
        dg.appendChild(b);
      });
      body.appendChild(dg);
    } else if (panel === 'vitals') {
      body.innerHTML = '';
      if (commsDown()) { body.appendChild(el('p', 'mid', '📡 통신 장애로 볼 수 없어요')); return; }
      const g = el('div', 'vitals');
      orderedIds(P, Object.keys(S.alive || {})).forEach(id => {
        const d = el('div');
        d.appendChild(av(id, 40));
        d.appendChild(el('span', '', escapeHtml(nameOf(id))));
        const off = P[id] && P[id].online === false;
        const st = S.alive[id] ? (off ? ['off', '연결 끊김'] : ['ok', '정상']) : ['dead', '탈락'];
        d.appendChild(el('span', 'st ' + st[0], st[1]));
        g.appendChild(d);
      });
      body.appendChild(g);
    }
  }
  function drawCams() {
    const closed = closedDoors(S, now());
    MAP.cameras.forEach((c, i) => {
      const cv2 = $('cam' + i);
      if (!cv2) return;
      const g = cv2.getContext('2d');
      if (commsDown()) {
        for (let k = 0; k < 400; k++) { const v = Math.random() * 255 | 0; g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'; g.fillRect(Math.random() * 480, Math.random() * 320, 8, 8); }
        g.fillStyle = '#000a'; g.fillRect(140, 135, 200, 50);
        g.fillStyle = '#fff'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center'; g.fillText('신호 없음', 240, 168);
        return;
      }
      const vw = 600 * MAP_SCALE, vh = 400 * MAP_SCALE, sx = c.x - vw / 2, sy = c.y - vh / 2, k = 480 / vw;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = '#000'; g.fillRect(0, 0, 480, 320);
      g.drawImage(mapCv, sx * MAP_RES, sy * MAP_RES, vw * MAP_RES, vh * MAP_RES, 0, 0, 480, 320);
      g.setTransform(k, 0, 0, k, -sx * k, -sy * k);
      drawDoors(g, closed);
      if (S.bodies) for (const id in S.bodies) drawBody(g, S.bodies[id].x, S.bodies[id].y, hexOf(id), S.bodies[id].bomb);
      const list = [];
      for (const id in others) {
        const o = others[id];
        if (!S.alive[id] || o.v || isInvis(id)) continue;
        list.push({ id, x: o.x, y: o.y, f: o.f, walk: o.walk, moving: !!o.m });
      }
      if (amAlive() && !venting && !isInvis(pid)) list.push({ id: pid, x: me.x, y: me.y, f: me.f, walk: me.walk, moving: me.moving });
      list.sort((a, b) => a.y - b.y).forEach(p => { const lk = lookOf(p.id); drawCrew(g, p.x, p.y, hexOf(lk), { facing: p.f, walk: p.walk, moving: p.moving, hat: hatOf(lk) }); });
      g.setTransform(1, 0, 0, 1, 0, 0);
    });
  }
  function drawAdmin() {
    const cv2 = $('admin-cv');
    if (!cv2) return;
    const g = cv2.getContext('2d');
    const k = cv2.width / MAP.w, ky = cv2.height / MAP.h;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#0b1226'; g.fillRect(0, 0, cv2.width, cv2.height);
    if (commsDown()) { g.fillStyle = '#fff'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.fillText('📡 통신 장애로 볼 수 없어요', cv2.width / 2, cv2.height / 2); return; }
    g.setTransform(k, 0, 0, ky, 0, 0);
    paintWalk(g, MAP, '#2a3552', 0);
    const count = {};
    const add = (x, y) => { const r = roomAt(x, y); if (r) count[r.id] = (count[r.id] || 0) + 1; };
    for (const id in others) if (S.alive[id] && !others[id].v) add(others[id].x, others[id].y);
    if (amAlive() && !venting) add(me.x, me.y);
    if (S.bodies) for (const id in S.bodies) add(S.bodies[id].x, S.bodies[id].y);
    MAP.labels.forEach(r => {
      g.fillStyle = '#fff'; g.font = 'bold 44px sans-serif'; g.textAlign = 'center';
      g.fillText(r.name, r.x + r.w / 2, r.y + 60);
      const n = count[r.id] || 0;
      for (let i = 0; i < n; i++) {
        g.fillStyle = '#b0bec5';
        g.beginPath(); g.arc(r.x + r.w / 2 - (n - 1) * 30 + i * 60, r.y + r.h / 2 + 30, 22, 0, Math.PI * 2); g.fill();
      }
    });
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  // 폭탄 소리: 받으면 경고음, 남은 시간에 맞춰 째깍(5초부터 빠르게, 3초부터 더 빠르게), 넘기면 슉, 터지면 펑
  let bombSnd = null;
  function bombSound(bomb, t) {
    if (bomb) {
      if (!bombSnd || bombSnd.until !== bomb.until) {
        bombSnd = { until: bomb.until, next: t + 600 };
        Sound.alarm();
        toast('💣 나에게 폭탄이 붙었어요! ' + Math.max(1, Math.ceil((bomb.until - t) / 1000)) + '초 안에 다른 사람 가까이 가서 [넘기기]를 누르세요!');
      }
      const left = bomb.until - t;
      if (t >= bombSnd.next && left > 0) {
        const urgent = left <= 3000;
        Sound.tick(urgent);
        if (urgent) Sound.vibrate(40);
        bombSnd.next = t + (left > 5000 ? 1000 : left > 3000 ? 500 : 250);
      }
      $('bomb-alert').classList.toggle('urgent', left <= 3000);
    } else if (bombSnd) {
      // 터질 시간이 되어서 없어졌으면 폭발, 그 전에 없어졌으면 넘긴 것
      if (t >= bombSnd.until - 800) Sound.boom(); else Sound.whoosh();
      bombSnd = null;
      $('bomb-alert').classList.remove('urgent');
    }
  }

  function updateNear() {
    const myP = S && S.players && S.players[pid];
    bombSound(S && S.phase === 'playing' && inGame() && SEC && SEC.bomb && !(myP && myP.dead) ? SEC.bomb : null, Net.now());
    if (!S || S.phase !== 'playing' || !inGame()) {
      // 게임 중이 아니면 폭탄·능력 표시를 치운다
      $('bomb-alert').classList.add('hidden');
      $('btn-pass').classList.add('hidden');
      $('event-alert').classList.add('hidden');
      return;
    }
    const alive = amAlive();
    const t = now();
    const closed = closedDoors(S, t);
    near = { button: false, station: null, body: null, target: null, fix: null, console: null, vent: null, stairs: null };
    if (!venting) MAP.stairs.forEach(st => { if (dist(me, st) < GAME.USE_RANGE) near.stairs = st; });
    const fl = floorAt(me.y);
    setText('floor-chip', fl === 2 ? '🏢 2층' : '🏠 1층');
    $('floor-chip').classList.toggle('hidden', !MAP.floorY);
    if (alive && dist(me, MAP.button) < GAME.BUTTON_RANGE && !(S.emergencyUsed && S.emergencyUsed[pid])) {
      near.button = true;
      const crit = S.sab && SABOTAGE[S.sab.kind].critical;
      near.buttonWait = crit ? 999 : Math.ceil(((S.buttonReady || 0) - t) / 1000);
    }
    if (alive && S.sab) {
      MAP.fixes.forEach(f => {
        if (f.id !== S.sab.kind) return;
        if (f.id === 'oxygen' && S.sab.fixed && S.sab.fixed[f.part]) return;
        if (dist(me, f) < GAME.USE_RANGE + 10) near.fix = f;
      });
    }
    if (alive || !isImp()) {
      MAP.consoles.forEach(c => { if (dist(me, c) < GAME.USE_RANGE) near.console = c; });
    }
    if (SEC) {
      let best = GAME.USE_RANGE;
      (SEC.tasks || []).forEach(sid => {
        const s = stationById(sid);
        if (!s || myDone(sid)) return;
        const d = dist(me, s);
        if (d < best) { best = d; near.station = s; }
      });
    }
    if (alive && S.bodies) {
      let best = GAME.REPORT_RANGE;
      for (const id in S.bodies) { if (S.bodies[id].bomb) continue; const d = dist(me, S.bodies[id]); if (d < best && lineOfSight(me, S.bodies[id], closed)) { best = d; near.body = id; } }
    }
    if (alive && isImp() && !venting) {
      let best = GAME.KILL_RANGE;
      const partners = SEC.partners || [];
      for (const id in others) {
        const o = others[id];
        if (!S.alive[id] || partners.includes(id) || o.v || isInvis(id)) continue;
        const d = dist(me, o);
        if (d < best && lineOfSight(me, o, closed)) { best = d; near.target = id; }
      }
    }
    if (alive && canVent() && !venting) MAP.vents.forEach(v => { if (dist(me, v) < 75) near.vent = v; });
    const prevStation = nearStation;
    nearStation = near.station;
    if ((prevStation && prevStation.id) !== (nearStation && nearStation.id)) renderTaskList();

    // 버튼 상태
    let ic = '✋', lbl = '미션', can = !!near.station;
    if (near.button) { ic = '🚨'; lbl = near.buttonWait > 0 ? (near.buttonWait >= 999 ? '고장 수리 먼저' : '긴급 (' + near.buttonWait + ')') : '긴급 회의'; can = near.buttonWait <= 0; }
    else if (near.fix) { ic = '🔧'; lbl = '고치기'; can = true; }
    else if (near.stairs) { const up = floorAt(near.stairs.y) === 1; ic = up ? '⬆' : '⬇'; lbl = up ? '2층으로' : '1층으로'; can = true; }
    else if (near.station) { ic = '✋'; lbl = '미션'; can = true; }
    else if (near.console) { ic = near.console.id === 'cams' ? '📹' : near.console.id === 'admin' ? '🗺' : '💓'; lbl = near.console.name; can = true; }
    setText('use-ic', ic); setText('use-lbl', lbl);
    $('btn-use').disabled = !can || !!venting;
    $('btn-report').disabled = !near.body;
    $('btn-report').classList.toggle('hidden', !alive);
    if (isImp()) {
      const left = Math.ceil((((SEC && SEC.kcd) || 0) - t) / 1000);
      const cd = $('kill-cd');
      cd.classList.toggle('hidden', left <= 0 || !alive);
      setText('kill-cd', left > 0 ? left : '');
      $('btn-kill').disabled = !alive || left > 0 || !near.target;
      $('btn-kill').classList.toggle('hidden', !alive || !!(myJob() && myJob().noKill));
      const sl = Math.ceil(((S.sabReady || 0) - t) / 1000);
      const nl = sabNeedLeft();
      $('sab-cd').classList.toggle('hidden', !(nl > 0 || sl > 0) || !!S.sab);
      setText('sab-cd', nl > 0 ? '🔒' : sl > 0 ? sl : '');
    }
    if (alive && canVent()) {
      $('btn-vent').classList.toggle('hidden', !!venting);
      $('btn-vent').disabled = !near.vent;
    } else {
      $('btn-vent').classList.add('hidden');
    }
    // 직업 능력 버튼
    const job = myJob();
    near.abTarget = null; near.abBody = null; near.passTarget = null;
    const nearestPlayer = (exclude) => {
      let best = GAME.KILL_RANGE, who = null;
      for (const id in others) {
        const o = others[id];
        if (!S.alive[id] || o.v || isInvis(id) || (exclude && exclude.includes(id))) continue;
        const d = dist(me, o);
        if (d < best && lineOfSight(me, o, closed)) { best = d; who = id; }
      }
      return who;
    };
    const abBtn = $('btn-ab');
    if (job && job.type === 'active' && job.target !== 'meeting' && alive && SEC.ab) {
      abBtn.classList.remove('hidden');
      setText('ab-ic', job.btn);
      let lbl = job.label;
      if (job.id === 'collector') lbl += ' ' + (SEC.collected || 0) + '/' + (SEC.goal || '?');
      if (SEC.ab.left != null) lbl += ' (' + SEC.ab.left + ')';
      setText('ab-lbl', lbl);
      const left = Math.ceil(((SEC.ab.ready || 0) - t) / 1000);
      $('ab-cd').classList.toggle('hidden', left <= 0);
      setText('ab-cd', left > 0 ? left : '');
      if (job.target === 'player' && !venting) near.abTarget = nearestPlayer();
      if (job.target === 'body' && S.bodies) {
        let best = GAME.REPORT_RANGE;
        for (const id in S.bodies) { const d = dist(me, S.bodies[id]); if (d < best && lineOfSight(me, S.bodies[id], closed)) { best = d; near.abBody = id; } }
      }
      const hasTarget = job.target === 'none' || near.abTarget || near.abBody;
      abBtn.disabled = left > 0 || (SEC.ab.left != null && SEC.ab.left <= 0) || !hasTarget || !!venting;
    } else abBtn.classList.add('hidden');
    // 폭탄을 들고 있을 때
    const bomb = SEC && SEC.bomb;
    if (bomb && alive) {
      const sec = Math.max(0, Math.ceil((bomb.until - t) / 1000));
      setText('bomb-alert', '💣 폭탄을 들고 있어요! ' + sec + '초 · 다른 사람 가까이 가서 [넘기기]');
      $('bomb-alert').classList.remove('hidden');
      near.passTarget = nearestPlayer();
      $('btn-pass').classList.remove('hidden');
      const wait = Math.ceil(((bomb.passReady || 0) - t) / 1000);
      $('pass-cd').classList.toggle('hidden', wait <= 0);
      setText('pass-cd', wait > 0 ? wait : '');
      $('btn-pass').disabled = wait > 0 || !near.passTarget || !!venting;
    } else {
      $('bomb-alert').classList.add('hidden');
      $('btn-pass').classList.add('hidden');
    }
    renderSabAlert();
    renderEventAlert();
    if (panel && panel !== 'cams' && panel !== 'admin' && ++panelTick % 5 === 0) refreshPanel();
  }
  let panelTick = 0;

  function renderEventAlert() {
    const ev = S && S.phase === 'playing' && S.event;
    const t = Net.now();
    const box = $('event-alert');
    if (!ev || t >= ev.until) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    const sec = n => Math.max(0, Math.ceil((n - t) / 1000));
    const info = evInfo(ev.kind);
    if (ev.kind === 'meteor') {
      setText('event-alert', t < ev.hitAt ? evText(info.warn, roomName(ev.room), sec(ev.hitAt)) : evText(info.lock, roomName(ev.room), sec(ev.until)));
    } else if (info.text) {
      setText('event-alert', evText(info.text, '', sec(ev.until)));
    }
  }
  function renderSabAlert() {
    const a = $('sab-alert');
    const s = S && S.phase === 'playing' && S.sab;
    a.classList.toggle('hidden', !s);
    if (!s) return;
    const info = SABOTAGE[s.kind];
    let txt = info.icon + ' ' + info.alert + ' (' + sabRooms(s.kind) + ')';
    if (s.deadline) txt += ' · ⏱ ' + Math.max(0, Math.ceil((s.deadline - now()) / 1000)) + '초';
    if (s.kind === 'oxygen') txt += ' (' + Object.keys(s.fixed || {}).length + '/2)';
    setText('sab-alert', txt);
    a.classList.toggle('calm', !info.critical);
  }

  /* ---------- 회의 ---------- */
  let selVote = null;
  $('btn-skip').onclick = () => { if (canVote()) { act('vote', { target: 'skip' }); selVote = 'skip'; renderMeeting(); } };
  $('btn-vote').onclick = () => { if (canVote() && selVote && selVote !== 'skip') act('vote', { target: selVote }); };
  function canInvestigate() {
    const job = myJob();
    return !!(S && S.phase === 'meeting' && amAlive() && job && job.target === 'meeting' && SEC.ab && (SEC.ab.left == null || SEC.ab.left > 0));
  }
  $('btn-ab-meet').onclick = () => {
    if (!canInvestigate()) return;
    if (myJob().pick === false) { act('ability', { job: SEC.job }); $('btn-ab-meet').disabled = true; return; }
    if (!selVote || selVote === 'skip' || selVote === pid) return;
    act('ability', { job: SEC.job, target: selVote });
    $('btn-ab-meet').disabled = true;
  };
  function canVote() {
    return S && S.phase === 'meeting' && S.meeting && amAlive() && Net.now() >= S.meeting.discussEnd && !(S.votes && S.votes[pid]) && !(S.silenced && S.silenced[pid]);
  }
  function renderMeeting() {
    if (!S || !S.meeting) return;
    const m = S.meeting;
    const caller = nameOf(m.caller);
    $('mt-title').textContent = m.type === 'report'
      ? '📢 ' + caller + '님이 탈락한 ' + nameOf(m.body) + '님을 발견했어요!'
      : '🚨 ' + caller + '님이 긴급 회의를 열었어요!';
    const grid = $('mt-grid');
    grid.innerHTML = '';
    const ids = orderedIds(P, Object.keys(S.alive || {}));
    grid.classList.toggle('many', ids.length > 20);   // 사람이 많으면 카드를 작게 해서 한 화면에
    const votes = S.votes || {};
    const myVote = votes[pid];
    ids.forEach(id => {
      const dead = !S.alive[id];
      const c = el('button', 'vcard' + (dead ? ' dead' : '') + ((selVote === id || myVote === id) ? ' sel' : ''));
      c.appendChild(av(id, ids.length > 20 ? 44 : 56, { dead }));
      const info = el('div');
      const nm = el('div', 'nm'); nm.textContent = nameOf(id) + (id === pid ? ' (나)' : '');
      const tag = el('div', 'tag');
      tag.textContent = dead ? '탈락' : (id === m.caller ? '회의 소집' : '');
      if (!dead && isImp() && (SEC.partners || []).includes(id)) { tag.textContent += ' 🔪동료'; tag.style.color = 'var(--imp)'; }
      info.appendChild(nm); info.appendChild(tag);
      c.appendChild(info);
      if (votes[id]) c.appendChild(el('span', 'voted', '투표 완료'));
      if (S.silenced && S.silenced[id]) c.appendChild(el('span', 'silenced', '🤐 침묵'));
      c.onclick = () => { if (dead || !(canVote() || canInvestigate())) return; selVote = id; renderMeeting(); };
      grid.appendChild(c);
    });
    updateMeetingTimer();
  }
  let lastVotingState = null;
  function updateMeetingTimer() {
    if (!S || S.phase !== 'meeting' || !S.meeting) return;
    const m = S.meeting, t = Net.now();
    const voting = t >= m.discussEnd;
    const left = Math.max(0, Math.ceil(((voting ? m.voteEnd : m.discussEnd) - t) / 1000));
    const e = $('mt-timer');
    setText('mt-timer', (voting ? '🗳 투표 ' : '💬 토론 ') + left + '초');
    e.classList.toggle('vote', voting);
    const voted = !!(S.votes && S.votes[pid]);
    let msg;
    if (!amAlive()) msg = '👻 유령은 투표할 수 없고, 말해도 안 돼요.';
    else if (S.silenced && S.silenced[pid]) msg = '🤐 침묵술사 때문에 이번 회의에서는 투표할 수 없어요. (말은 할 수 있어요)';
    else if (!voting) msg = '지금은 토론 시간! 얼굴을 보고 말로 이야기하세요. 투표는 잠시 후에 열려요.';
    else if (voted) msg = '투표를 마쳤어요. 다른 친구들을 기다려 주세요.';
    else msg = '의심되는 친구를 누른 뒤 [투표하기], 모르겠으면 [건너뛰기]' + (myJob() && myJob().voteWeight ? ' · ' + myJob().icon + ' 내 표는 ' + myJob().voteWeight + '표!' : '');
    setText('mt-msg', msg);
    const can = canVote();
    $('btn-skip').disabled = !can;
    $('btn-vote').disabled = !can || !selVote || selVote === 'skip';
    const inv = canInvestigate(), job = myJob();
    $('btn-ab-meet').classList.toggle('hidden', !inv);
    if (inv) {
      $('btn-ab-meet').textContent = job.btn + ' ' + job.label + '하기';
      $('btn-ab-meet').disabled = job.pick === false ? false : (!selVote || selVote === 'skip' || selVote === pid);
    }
    if (voting !== lastVotingState) { lastVotingState = voting; renderMeeting(); }
  }

  function renderEject() {
    const e = S.eject;
    const box = $('eject-box');
    box.innerHTML = '';
    if (e.target) {
      const nm = nameOf(e.target);
      box.appendChild(av(e.target, 140, { dead: true }));
      box.appendChild(el('p', 'big', escapeHtml(nm) + '님이 우주로 추방되었어요'));
      if (e.wasImpostor !== undefined && e.wasImpostor !== null) {
        box.appendChild(el('p', 'mid', e.wasImpostor
          ? '<b class="role-imp">' + escapeHtml(nm) + '님은 배신자였어요!</b>'
          : '<b class="role-crew">' + escapeHtml(nm) + '님은 배신자가 아니었어요...</b>'));
      }
    } else {
      box.appendChild(el('p', 'big', '아무도 추방되지 않았어요'));
      box.appendChild(el('p', 'mid', escapeHtml(e.reason || '')));
    }
    if (e.votes) {
      const by = {};
      for (const v in e.votes) {
        const t = e.votes[v];
        if (!by[t]) by[t] = [];
        by[t].push(nameOf(v));
      }
      Object.keys(by).forEach(t => {
        box.appendChild(el('p', 'vote-who', (t === 'skip' ? '건너뛰기' : escapeHtml(nameOf(t))) + ' ← ' + by[t].map(escapeHtml).join(', ')));
      });
    } else {
      const parts = Object.keys(e.counts || {}).map(id => escapeHtml(nameOf(id)) + ' ' + e.counts[id] + '표');
      parts.push('건너뛰기 ' + (e.skip || 0) + '표');
      box.appendChild(el('p', 'mid', parts.join(' · ')));
    }
  }

  function renderEnd() {
    const box = $('end-box');
    box.innerHTML = '';
    const crewWin = S.winner === 'crew';
    const coWin = (S.coWinners || []).includes(pid);   // 생존왕
    const myWin = coWin || (S.winner === 'neutral' ? S.winnerId === pid : (S.winner === 'impostor' ? isImp() : (SEC && SEC.role === 'crew')));
    const title = S.winner === 'neutral' ? ['role-neu', '🎭 중립 단독 승리!'] : (crewWin ? ['role-crew', '🎉 크루원 승리!'] : ['role-imp', '🔪 배신자 승리!']);
    box.appendChild(el('p', 'big ' + title[0], title[1]));
    box.appendChild(el('p', 'mid', escapeHtml(S.reason || '') + '<br><b style="color:var(--text)">' + (myWin ? '우리 팀이 이겼어요! 🥳' : '아쉽게 졌어요. 다음엔 꼭!') + '</b>'));
    const rv = el('div', 'reveal');
    orderedIds(P, Object.keys(S.reveal || {})).forEach(id => {
      const r = S.reveal[id] || {};
      const team = r.team || r;
      const job = roleDef(r.job);
      const cls = team === 'impostor' ? 'role-imp' : (team === 'neutral' ? 'role-neu' : 'role-crew');
      const c = el('div', 'pcard' + (team === 'impostor' ? ' imp' : '') + (team === 'neutral' ? ' neu' : '') + (S.winnerId === id || (S.coWinners || []).includes(id) ? ' win' : ''));
      c.appendChild(av(id, 70));
      const nm = el('div', 'nm'); nm.textContent = nameOf(id);
      c.appendChild(nm);
      c.appendChild(el('div', cls, job ? job.icon + ' ' + job.name : (TEAM_LABEL[team] || '')));
      rv.appendChild(c);
    });
    box.appendChild(rv);
    const owner = iAmOwner() && !!engine;
    $('btn-again').classList.toggle('hidden', !owner);
    $('end-wait').classList.toggle('hidden', owner);
    $('end-wait').textContent = (META.ownerType === 'student' ? '방장이' : '선생님이') + ' 다음 판을 준비하고 있어요...';
  }

  /* ---------- 입력: 조이스틱 + 키보드 ---------- */
  const joy = { id: null, ox: 0, oy: 0, dx: 0, dy: 0 };
  const keys = {};
  $('game').addEventListener('pointerdown', e => {
    if (e.target !== $('cv')) return;
    if (joy.id !== null) return;
    if (e.clientX > window.innerWidth * 0.6) return;
    joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY; joy.dx = 0; joy.dy = 0;
    const j = $('joy'); j.style.left = joy.ox + 'px'; j.style.top = joy.oy + 'px'; j.classList.remove('hidden');
    $('joy-knob').style.transform = 'translate(-50%,-50%)';
  });
  window.addEventListener('pointermove', e => {
    if (e.pointerId !== joy.id) return;
    let dx = e.clientX - joy.ox, dy = e.clientY - joy.oy;
    const len = Math.hypot(dx, dy), max = 60;
    if (len > max) { dx = dx / len * max; dy = dy / len * max; }
    joy.dx = dx / max; joy.dy = dy / max;
    $('joy-knob').style.transform = 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px))';
  });
  const endJoy = e => { if (e.pointerId === joy.id) stopJoy(); };
  window.addEventListener('pointerup', endJoy);
  window.addEventListener('pointercancel', endJoy);
  function stopJoy() { joy.id = null; joy.dx = 0; joy.dy = 0; $('joy').classList.add('hidden'); }
  window.addEventListener('keydown', e => { keys[e.key.toLowerCase()] = true; });
  window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; stopJoy(); });
  document.addEventListener('contextmenu', e => e.preventDefault());

  /* ---------- 이동 / 위치 전송 ---------- */
  let lastSend = 0, lastSent = '';
  // 위치 보내는 간격(ms): 사람이 많으면 서버로 오가는 데이터가 사람 수의 제곱만큼 늘어나서 간격을 늘린다
  function posGap() { const n = Object.keys((S && S.alive) || P || {}).length; return n > 23 ? 250 : n > 14 ? 200 : 150; }
  function sendPos(force) {
    if (!base) return;
    const t = performance.now();
    const data = { x: Math.round(me.x), y: Math.round(me.y), f: me.f, m: me.moving ? 1 : 0 };
    if (venting) data.v = venting;
    const s = JSON.stringify(data);
    if (!force && (t - lastSend < posGap() || (s === lastSent && t - lastSend < 2000))) return;
    lastSend = t; lastSent = s;
    Net.set(base + '/pos/' + pid, data);
  }
  function update(dt) {
    let vx = joy.dx, vy = joy.dy;
    if (keys['arrowleft'] || keys['a']) vx -= 1;
    if (keys['arrowright'] || keys['d']) vx += 1;
    if (keys['arrowup'] || keys['w']) vy -= 1;
    if (keys['arrowdown'] || keys['s']) vy += 1;
    const len = Math.hypot(vx, vy);
    if (len > 1) { vx /= len; vy /= len; }
    const canMove = S && S.phase === 'playing' && inGame() && !Tasks.isOpen() && !panel && !venting && performance.now() > splashUntil && performance.now() > stunUntil && !stunned();
    me.moving = false;
    if (canMove && len > 0.15) {
      const ghost = !amAlive();
      const jb = myJob();
      const sp = GAME.SPEED * dt * (!ghost && jb && jb.speed ? jb.speed : 1);   // 육상부는 더 빠르다
      const nx = me.x + vx * sp, ny = me.y + vy * sp;
      if (ghost) {
        me.x = Math.max(30, Math.min(MAP.w - 30, nx));
        me.y = Math.max(30, Math.min(MAP.h - 30, ny));
      } else {
        const closed = closedDoors(S, now());
        if (canStand(nx, me.y, closed)) me.x = nx;
        if (canStand(me.x, ny, closed)) me.y = ny;
      }
      if (Math.abs(vx) > 0.1) me.f = vx < 0 ? -1 : 1;
      me.moving = true;
      me.walk += dt * 14;
    }
    // 해류: 표시된 통로 안에 있으면 한쪽으로 떠밀린다
    const ev = S && S.phase === 'playing' && S.event;
    if (ev && ev.kind === 'current' && Net.now() < ev.until && amAlive() && !venting && inGame()) {
      const c = MAP.corridors[ev.idx];
      if (c && pathHas(c, me.x, me.y)) {
        let best = 1e9, vx2 = 0, vy2 = 0;
        for (let i = 0; i < c.pts.length - 1; i++) {
          const ax = c.pts[i][0], ay = c.pts[i][1], bx = c.pts[i + 1][0], by = c.pts[i + 1][1];
          const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1;
          let tt = ((me.x - ax) * dx + (me.y - ay) * dy) / (L * L); tt = Math.max(0, Math.min(1, tt));
          const d = Math.hypot(ax + dx * tt - me.x, ay + dy * tt - me.y);
          if (d < best) { best = d; vx2 = dx / L; vy2 = dy / L; }
        }
        const sp = MAP_EVENTS.current.push * dt * ev.dir;
        const closed = closedDoors(S, Net.now());
        if (canStand(me.x + vx2 * sp, me.y, closed)) me.x += vx2 * sp;
        if (canStand(me.x, me.y + vy2 * sp, closed)) me.y += vy2 * sp;
      }
    }
    if (S && S.phase === 'playing') sendPos(false);
    for (const id in others) {
      const o = others[id];
      if (o.tx === undefined) continue;
      const d = Math.hypot(o.tx - o.x, o.ty - o.y);
      if (d > 400) { o.x = o.tx; o.y = o.ty; }
      else { const k = Math.min(1, dt * 12); o.x += (o.tx - o.x) * k; o.y += (o.ty - o.y) * k; }
      if (o.m) o.walk = (o.walk || 0) + dt * 14;
    }
  }

  /* ---------- 그리기 ---------- */
  const cv = $('cv'), ctx = cv.getContext('2d');
  let dpr = 1, W = 0, H = 0;
  // 화질: 느린 기기에서는 자동으로 낮춘다
  const Q = { low: false, frame: 16, slowFor: 0 };
  const MAP_RES = 1;     // 맵 그림 해상도 (1 = 원래 화질)
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    if (cv.width !== Math.round(W * dpr)) cv.width = Math.round(W * dpr);
    if (cv.height !== Math.round(H * dpr)) cv.height = Math.round(H * dpr);
  }
  // 이름·방 번호를 쓸 때 키보드가 오르내리며 크기 변경이 수십 번 일어난다 → 게임 화면일 때만, 한 프레임에 한 번만
  let resizeQueued = false;
  window.addEventListener('resize', () => {
    if (resizeQueued || $('game').classList.contains('hidden')) return;
    resizeQueued = true;
    requestAnimationFrame(() => { resizeQueued = false; resize(); });
  });

  // 맵은 맵이 바뀔 때만 한 번 그려 두고 재사용
  const mapCv = document.createElement('canvas');
  let drawnMap = null;
  // 크롬은 화면이 꺼지거나 다른 앱에 다녀오면 미리 그려 둔 그림을 지울 때가 있다(그러면 맵이 까맣게 보임).
  // 돌아왔을 때와 그림이 지워졌다고 알려 줄 때 다시 그린다.
  function redrawAll() {
    SPRITES.clear(); LABELS.clear(); visCache = null;
    resize();
    if (drawnMap && MAP) drawStaticMap();
    previewFor = null;
    if (joined) renderLobby();
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(redrawAll, 300); });
  window.addEventListener('pageshow', e => { if (e.persisted) redrawAll(); });
  mapCv.addEventListener('contextrestored', () => { if (drawnMap) drawStaticMap(); });
  cv.addEventListener('contextrestored', () => redrawAll());
  function lostCtx(c) { try { const g = c.getContext('2d'); return !g || (g.isContextLost && g.isContextLost()); } catch (e) { return true; } }
  // 용암·강물 같은 바닥 장식은 어둠 위에도 은은하게 보이도록 따로 작게(1/4) 그려 둔다 (걸을 수 있는 곳·벽은 비움)
  let decorCv = null;
  function buildDecor() {
    decorCv = null;
    if (!MAP.decor) return;
    const k = 0.25, c = document.createElement('canvas');
    c.width = Math.ceil(MAP.w * k); c.height = Math.ceil(MAP.h * k);
    const g = c.getContext('2d');
    g.setTransform(k, 0, 0, k, 0, 0);
    paintDecor(g, MAP);
    g.globalCompositeOperation = 'destination-out';
    paintWalk(g, MAP, '#000', 20);
    decorCv = { c, k };
  }
  function drawStaticMap() {
    drawnMap = MAP_ID;
    buildDecor();
    mapCv.width = Math.ceil(MAP.w * MAP_RES); mapCv.height = Math.ceil(MAP.h * MAP_RES);
    const g = mapCv.getContext('2d');
    g.setTransform(MAP_RES, 0, 0, MAP_RES, 0, 0);
    g.fillStyle = MAP.bg; g.fillRect(0, 0, MAP.w, MAP.h);
    for (let i = 0; i < 400; i++) {
      g.fillStyle = 'rgba(' + MAP.dots + ',' + (0.2 + Math.random() * 0.6) + ')';
      const s = Math.random() < 0.85 ? 1.5 : 3;
      if (MAP_ID === 'sea' || MAP.roundDots) { g.beginPath(); g.arc(Math.random() * MAP.w, Math.random() * MAP.h, s * 1.6, 0, Math.PI * 2); g.fill(); }
      else g.fillRect(Math.random() * MAP.w, Math.random() * MAP.h, s, s);
    }
    paintDecor(g, MAP);
    // 벽 바깥 빛 → 벽 → 벽 안쪽 → 복도 바닥 → 복도 가운데 줄 → 방 바닥
    paintWalk(g, MAP, 'rgba(' + MAP.dots + ',.08)', 34);
    paintWalk(g, MAP, MAP.wall, 18);
    paintWalk(g, MAP, MAP.wallIn, 11);
    g.save();
    g.lineCap = 'round'; g.lineJoin = 'round';
    MAP.corridors.forEach(c => { corridorPath(g, c); g.strokeStyle = MAP.floor; g.lineWidth = c.w; g.stroke(); });
    g.setLineDash([26, 18]);
    MAP.corridors.forEach(c => { corridorPath(g, c); g.strokeStyle = 'rgba(255,214,0,.13)'; g.lineWidth = 6; g.stroke(); });
    g.restore();
    MAP.rooms.forEach(r => {
      shapePath(g, r, 0); g.fillStyle = r.tint; g.fill();
      g.save();
      shapePath(g, r, 0); g.clip();
      const b = shapeBox(r);
      g.strokeStyle = 'rgba(255,255,255,.05)'; g.lineWidth = 2;
      for (let x = b.x; x < b.x + b.w; x += 50) { g.beginPath(); g.moveTo(x, b.y); g.lineTo(x, b.y + b.h); g.stroke(); }
      for (let y = b.y; y < b.y + b.h; y += 50) { g.beginPath(); g.moveTo(b.x, y); g.lineTo(b.x + b.w, y); g.stroke(); }
      // 가장자리 안쪽 그림자로 둥근 느낌
      shapePath(g, r, 0); g.lineWidth = 26; g.strokeStyle = 'rgba(0,0,0,.18)'; g.stroke();
      g.restore();
    });
    // 문틀
    g.fillStyle = 'rgba(160,175,205,.25)';
    MAP.doors.forEach(d => g.fillRect(d.x, d.y, d.w, d.h));
    // 가구·기계 (지나갈 수 없음)
    MAP.obstacles.forEach((o, i) => {
      if (Math.abs(o.x + o.w / 2 - MAP.button.x) < 5 && Math.abs(o.y + o.h / 2 - MAP.button.y) < 5) return; // 탁자는 아래에서 그림
      g.fillStyle = 'rgba(0,0,0,.35)'; rrect(g, o.x + 6, o.y + 10, o.w, o.h, 10); g.fill();
      g.fillStyle = MAP.wallIn; rrect(g, o.x, o.y, o.w, o.h, 10); g.fill();
      g.strokeStyle = MAP.wall; g.lineWidth = 4; g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(o.x + 10, o.y + o.h / 3); g.lineTo(o.x + o.w - 10, o.y + o.h / 3); g.stroke();
      g.beginPath(); g.moveTo(o.x + 10, o.y + o.h * 2 / 3); g.lineTo(o.x + o.w - 10, o.y + o.h * 2 / 3); g.stroke();
      g.fillStyle = ['#ffca28', '#4fc3f7', '#ef5350', '#66bb6a'][i % 4];
      g.beginPath(); g.arc(o.x + o.w - 14, o.y + 14, 5, 0, Math.PI * 2); g.fill();
    });
    g.font = 'bold 30px sans-serif'; g.textBaseline = 'top';
    g.textAlign = 'center';
    MAP.labels.forEach(r => { g.fillStyle = 'rgba(255,255,255,.35)'; g.fillText(r.name, r.x + r.w / 2, r.y + Math.max(16, r.h * 0.12)); });
    g.textAlign = 'left';
    MAP.stations.forEach(s => {
      g.fillStyle = '#1b2236'; rrect(g, s.x - 28, s.y - 22, 56, 44, 8); g.fill();
      g.strokeStyle = '#8fa3c8'; g.lineWidth = 3; g.stroke();
      g.fillStyle = '#4fc3f7'; g.fillRect(s.x - 18, s.y - 13, 36, 16);
      g.fillStyle = '#ffca28'; g.beginPath(); g.arc(s.x - 10, s.y + 11, 4, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ef5350'; g.beginPath(); g.arc(s.x + 10, s.y + 11, 4, 0, Math.PI * 2); g.fill();
    });
    // 방해 공작 수리 장치 (주황)
    MAP.fixes.forEach(f => {
      g.fillStyle = '#3a2410'; rrect(g, f.x - 24, f.y - 24, 48, 48, 8); g.fill();
      g.strokeStyle = '#ffa726'; g.lineWidth = 3; g.stroke();
      g.fillStyle = '#ffa726'; g.font = 'bold 26px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('⚙', f.x, f.y + 1);
    });
    // 정보 장치 (초록)
    MAP.consoles.forEach(c => {
      g.fillStyle = '#10301c'; rrect(g, c.x - 32, c.y - 22, 64, 44, 8); g.fill();
      g.strokeStyle = '#66bb6a'; g.lineWidth = 3; g.stroke();
      g.fillStyle = '#a5d6a7'; g.fillRect(c.x - 24, c.y - 14, 48, 22);
    });
    // 카메라
    MAP.cameras.forEach(c => {
      g.fillStyle = '#263238'; g.beginPath(); g.arc(c.x, c.y - 40, 10, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ff5252'; g.beginPath(); g.arc(c.x, c.y - 40, 4, 0, Math.PI * 2); g.fill();
    });
    MAP.vents.forEach(v => drawVent(g, v, false));
    // 계단
    MAP.stairs.forEach(st => drawStairs(g, st));
    // 2층 구역 표시
    if (MAP.floorY) {
      g.fillStyle = 'rgba(255,255,255,.18)'; g.font = 'bold 60px sans-serif'; g.textAlign = 'left'; g.textBaseline = 'top';
      g.fillText('🏢 2층', 40, MAP.floorY + 20);
    }
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    const b = MAP.button;
    g.fillStyle = '#4b5a78'; g.beginPath(); g.arc(b.x, b.y, 70, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#8fa3c8'; g.lineWidth = 5; g.stroke();
    g.fillStyle = '#b71c1c'; g.beginPath(); g.arc(b.x, b.y, 26, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ff5252'; g.beginPath(); g.arc(b.x, b.y - 4, 22, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.font = 'bold 16px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('긴급', b.x, b.y - 4);
  }
  drawStaticMap();

  // 대기실의 맵 미리보기
  let previewFor = null;
  function drawPreview(id) {
    if (previewFor === id) return;
    previewFor = id;
    const c = $('map-preview'), g = c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#05070f'; g.fillRect(0, 0, c.width, c.height);
    if (!MAPS[id]) {
      g.fillStyle = '#fff'; g.font = 'bold 60px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('🎲', c.width / 2, c.height / 2);
      return;
    }
    const m = MAPS[id];
    const k = Math.min(c.width / m.w, c.height / m.h);
    g.setTransform(k, 0, 0, k, (c.width - m.w * k) / 2, (c.height - m.h * k) / 2);
    g.fillStyle = m.bg; g.fillRect(0, 0, m.w, m.h);
    paintDecor(g, m);
    g.fillStyle = m.wall;
    paintWalk(g, m, m.wall, 20);
    paintWalk(g, m, m.floor, 0);
    m.rooms.forEach(r => { shapePath(g, r, 0); g.fillStyle = r.tint; g.fill(); });
    g.fillStyle = m.wallIn;
    m.obstacles.forEach(o => g.fillRect(o.x, o.y, o.w, o.h));
    g.fillStyle = '#ff5252'; g.beginPath(); g.arc(m.button.x, m.button.y, 40, 0, Math.PI * 2); g.fill();
  }

  // 같은 모습(색·모자·방향·걸음 자세)은 한 번만 그려 두고 붙여 넣는다. 화면 밀도에 맞춰 만들어서 화질은 그대로
  const SPRITES = new Map(), LABELS = new Map();
  let spriteRes = 0;
  function checkRes(res) { if (res !== spriteRes) { SPRITES.clear(); LABELS.clear(); spriteRes = res; } }
  function crewSprite(hex, o, res) {
    checkRes(res);
    const lg = o.moving ? Math.round(Math.sin(o.walk || 0) * 4) : 0;
    const key = hex + '|' + (o.hat || '') + '|' + (o.facing < 0 ? -1 : 1) + '|' + (o.ghost ? 1 : 0) + '|' + lg;
    let c = SPRITES.get(key);
    if (!c) {
      if (SPRITES.size > 600) SPRITES.clear();
      c = document.createElement('canvas');
      c.width = Math.ceil(90 * res); c.height = Math.ceil(130 * res);
      const g = c.getContext('2d');
      g.scale(res, res);
      drawCrew(g, 45, 95, hex, Object.assign({}, o, { lg }));
      SPRITES.set(key, c);
    }
    return c;
  }
  function nameSprite(text, color, res) {
    checkRes(res);
    const key = text + '|' + color;
    let c = LABELS.get(key);
    if (!c) {
      if (LABELS.size > 300) LABELS.clear();
      const m = document.createElement('canvas').getContext('2d');
      m.font = 'bold 18px sans-serif';
      const w = Math.ceil(m.measureText(text).width) + 12;
      c = document.createElement('canvas');
      c.width = Math.ceil(w * res); c.height = Math.ceil(28 * res);
      c.lw = w;
      const g = c.getContext('2d');
      g.scale(res, res);
      g.font = 'bold 18px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'bottom';
      g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.8)'; g.lineJoin = 'round';
      g.strokeText(text, w / 2, 24);
      g.fillStyle = color; g.fillText(text, w / 2, 24);
      LABELS.set(key, c);
    }
    return c;
  }

  function drawStairs(g, st) {
    const up = floorAt(st.y) === 1;
    g.save();
    g.fillStyle = '#2b2f3f'; rrect(g, st.x - 40, st.y - 30, 80, 60, 8); g.fill();
    g.strokeStyle = up ? '#ffd54f' : '#80deea'; g.lineWidth = 4; g.stroke();
    g.fillStyle = up ? 'rgba(255,213,79,.5)' : 'rgba(128,222,234,.5)';
    for (let i = 0; i < 4; i++) g.fillRect(st.x - 30 + i * 8, st.y + 18 - i * 12, 60 - i * 16, 8);
    g.fillStyle = '#fff'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(up ? '⬆2층' : '⬇1층', st.x, st.y - 44);
    g.restore();
  }

  function drawDoors(g, closed) {
    closed.forEach(d => {
      g.fillStyle = '#8d99b5'; g.fillRect(d.x - 2, d.y - 2, d.w + 4, d.h + 4);
      g.fillStyle = '#c62828';
      if (d.w < d.h) for (let y = d.y + 6; y < d.y + d.h - 4; y += 14) g.fillRect(d.x + 3, y, d.w - 6, 6);
      else for (let x = d.x + 6; x < d.x + d.w - 4; x += 14) g.fillRect(x, d.y + 3, 6, d.h - 6);
    });
  }

  // 벽에 가려지는 시야 다각형
  function visionPoly(R, closed) {
    const pts = [];
    const N = 180;
    for (let i = 0; i < N; i++) {
      const a = i / N * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a);
      let d = 0, hit = false;
      while (d < R) {
        const nd = Math.min(R, d + 10);
        if (!seeThrough(me.x + dx * nd, me.y + dy * nd, closed)) { hit = true; break; }
        d = nd;
      }
      if (hit) {
        // 벽에 닿은 지점을 정확한 모양으로 다시 찾아서 둥근 벽을 매끄럽게
        const exact = (x, y) => {
          if (!walkRaw(MAP, x, y)) return false;
          if (closed) for (const c of closed) if (inRect(x, y, c)) return false;
          return true;
        };
        let lo = Math.max(0, d - 10), hi = d + 10;
        if (!exact(me.x + dx * lo, me.y + dy * lo)) lo = 0;
        for (let k = 0; k < 6; k++) {
          const mid = (lo + hi) / 2;
          if (exact(me.x + dx * mid, me.y + dy * mid)) lo = mid; else hi = mid;
        }
        d = Math.min(R, lo + 18); // 벽 표면까지는 보이게
      } else d = R;
      pts.push(me.x + dx * d, me.y + dy * d);
    }
    return pts;
  }

  let visCache = null;
  const SNOW = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random(), vx: 0.12 + Math.random() * 0.15, vy: 0.08 + Math.random() * 0.12, r: 1.5 + Math.random() * 2.5 }));
  function render(t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#04060d'; ctx.fillRect(0, 0, W, H);
    if (!S || !inGame()) return;
    const zoom = Math.max(0.55, Math.min(1.4, H / 720));
    const camX = me.x - W / 2 / zoom, camY = me.y - H / 2 / zoom;
    const alive = amAlive();
    const tnow = now();
    const closed = closedDoors(S, tnow);
    let vision = isImp() ? GAME.VISION_IMP : GAME.VISION_CREW;
    const vj = myJob();
    if (!isImp() && vj && vj.vision) vision *= vj.vision;   // 관측병
    if (!isImp() && S.sab && S.sab.kind === 'lights') vision *= (vj && vj.lightsVision) || 0.35;
    const evNow = S.event && tnow < S.event.until ? S.event : null;
    if (evNow && evNow.kind === 'blizzard') vision *= MAP_EVENTS.blizzard.vision;
    // 연막탄: 연기 낀 방 안에서는 크루원·중립의 시야가 아주 좁아진다
    const smoke = S.smoke && S.smoke.until > tnow ? S.smoke : null;
    if (smoke && alive && !isImp()) { const sr = roomAt(me.x, me.y); if (sr && sr.id === smoke.room) vision = Math.min(vision, 110); }
    const seeAll = !alive;
    const visible = p => seeAll || (dist(me, p) <= vision + 20 && lineOfSight(me, p, closed));

    ctx.save();
    ctx.scale(zoom, zoom);
    ctx.translate(-camX, -camY);
    {
      const x0 = Math.max(0, camX), y0 = Math.max(0, camY);
      const x1 = Math.min(MAP.w, camX + W / zoom), y1 = Math.min(MAP.h, camY + H / zoom);
      if (x1 > x0 && y1 > y0) ctx.drawImage(mapCv, x0 * MAP_RES, y0 * MAP_RES, (x1 - x0) * MAP_RES, (y1 - y0) * MAP_RES, x0, y0, x1 - x0, y1 - y0);
    }
    drawDoors(ctx, closed);
    const pulse = 0.5 + 0.5 * Math.sin(t / 250);

    // 내 미션 장치 표시
    if (SEC && !(commsDown() && !isImp())) {
      (SEC.tasks || []).forEach(sid => {
        if (myDone(sid)) return;
        const s = stationById(sid);
        ctx.strokeStyle = 'rgba(255,214,0,' + (0.5 + pulse * 0.5) + ')';
        ctx.lineWidth = 5;
        rrect(ctx, s.x - 34, s.y - 28, 68, 56, 10); ctx.stroke();
        ctx.fillStyle = '#ffd600'; ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
        ctx.fillText('!', s.x, s.y - 34 - pulse * 6);
      });
    }
    // 고장 난 장치 표시
    const brokenFixes = [];
    if (S.sab && S.phase === 'playing') {
      MAP.fixes.forEach(f => {
        if (f.id !== S.sab.kind || (f.id === 'oxygen' && S.sab.fixed && S.sab.fixed[f.part])) return;
        brokenFixes.push(f);
        ctx.strokeStyle = 'rgba(255,82,82,' + (0.5 + pulse * 0.5) + ')';
        ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(f.x, f.y, 40 + pulse * 6, 0, Math.PI * 2); ctx.stroke();
      });
    }
    // 맵 이벤트 표시
    const evI = evNow ? evInfo(evNow.kind) : null;
    if (evNow && evNow.kind === 'meteor') {
      const warn = tnow < evNow.hitAt;
      MAP.rooms.forEach(r => {
        if (r.id !== evNow.room) return;
        shapePath(ctx, r, 0);
        ctx.fillStyle = warn ? 'rgba(' + evI.warnRgb + ',' + (0.15 + 0.2 * pulse) + ')' : 'rgba(' + evI.hitRgb + ',.22)';
        ctx.fill();
      });
      const lb = MAP.labels.find(l => l.id === evNow.room);
      if (lb) {
        ctx.font = 'bold 90px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        if (warn) {
          // 떨어지는 운석: 위에서 점점 내려온다
          const k = 1 - (evNow.hitAt - tnow) / (MAP_EVENTS.meteor.warnSec * 1000);
          ctx.globalAlpha = 0.9;
          ctx.fillText(evI.fall, lb.x + lb.w / 2 + (1 - k) * 260, lb.y + lb.h / 2 - (1 - k) * 420);
          ctx.globalAlpha = 1;
        } else {
          ctx.fillText(evI.hit, lb.x + lb.w / 2, lb.y + lb.h / 2);
        }
      }
    }
    if (evNow && evNow.kind === 'current') {
      const c = MAP.corridors[evNow.idx];
      if (c) {
        ctx.save();
        corridorPath(ctx, c); ctx.strokeStyle = 'rgba(' + evI.rgb + ',.18)'; ctx.lineWidth = c.w; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
        ctx.fillStyle = 'rgba(' + evI.arrow + ',.75)';
        const shift = (t / 12) % 70;
        for (let i = 0; i < c.pts.length - 1; i++) {
          const ax = c.pts[i][0], ay = c.pts[i][1], bx = c.pts[i + 1][0], by = c.pts[i + 1][1];
          const L = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / L * evNow.dir, uy = (by - ay) / L * evNow.dir;
          for (let d = shift; d < L; d += 70) {
            const p = evNow.dir > 0 ? d : L - d;
            const x = ax + (bx - ax) * p / L, y = ay + (by - ay) * p / L;
            ctx.beginPath();
            ctx.moveTo(x + ux * 14, y + uy * 14);
            ctx.lineTo(x - ux * 10 - uy * 12, y - uy * 10 + ux * 12);
            ctx.lineTo(x - ux * 10 + uy * 12, y - uy * 10 - ux * 12);
            ctx.closePath(); ctx.fill();
          }
        }
        ctx.restore();
      }
    }
    // 연막 낀 방
    if (smoke) {
      MAP.rooms.forEach(r => {
        if (r.id !== smoke.room) return;
        shapePath(ctx, r, 0);
        ctx.fillStyle = 'rgba(170,176,188,' + (0.35 + 0.12 * pulse) + ')';
        ctx.fill();
      });
    }
    // 덫사냥꾼: 내가 놓은 덫 (나에게만 보임)
    if (alive && SEC && SEC.traps) {
      ctx.save();
      ctx.globalAlpha = 0.65; ctx.font = '34px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      Object.values(SEC.traps).forEach(tp => { if (tp && visible(tp)) ctx.fillText('🪤', tp.x, tp.y); });
      ctx.restore();
    }
    // 탈락한 몸
    if (S.bodies) {
      for (const id in S.bodies) {
        const b = S.bodies[id];
        if (!visible(b)) continue;
        drawBody(ctx, b.x, b.y, hexOf(id), b.bomb);
      }
    }
    // 캐릭터들 (y 순서대로)
    const list = [];
    for (const id in others) {
      if (!(id in (S.alive || {}))) continue;
      const o = others[id];
      const oAlive = !!S.alive[id];
      if (!oAlive && alive) continue;           // 산 사람은 유령을 못 봄
      if (o.v) continue;                         // 환풍구 안
      if (isInvis(id)) continue;                 // 투명 요원
      if (!visible(o)) continue;
      list.push({ id, x: o.x, y: o.y, f: o.f, walk: o.walk, moving: !!o.m, ghost: !oAlive });
    }
    if (!venting) list.push({ id: pid, x: me.x, y: me.y, f: me.f, walk: me.walk, moving: me.moving, ghost: !alive || isInvis(pid) });
    list.sort((a, b) => a.y - b.y);
    const partners = (SEC && SEC.partners) || [];
    ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    const res = zoom * dpr;
    // 기기 화소에 딱 맞춰 붙여서 흐려지지 않게
    const snapX = x => Math.round((x - camX) * res) / res + camX, snapY = y => Math.round((y - camY) * res) / res + camY;
    list.forEach(c => {
      const lk = lookOf(c.id);
      const sp = crewSprite(hexOf(lk), { facing: c.f, walk: c.walk, moving: c.moving, ghost: c.ghost, hat: hatOf(lk) }, res);
      ctx.drawImage(sp, snapX(c.x - 45), snapY(c.y - 95), sp.width / res, sp.height / res);
      const nm = nameOf(lk) + (c.id === pid && lk !== pid ? ' (변신 중)' : '');
      const color = (isImp() && (partners.includes(c.id) || c.id === pid)) ? '#ff5252' : '#fff';
      const ny = c.y - (hatOf(lk) ? 74 : 58);
      const ns = nameSprite(nm, color, res);
      ctx.drawImage(ns, snapX(c.x - ns.lw / 2), snapY(ny - 24), ns.width / res, ns.height / res);
    });
    if (venting) drawVent(ctx, MAP.vents.find(v => v.id === venting), true);
    if (stunned()) {
      ctx.font = '34px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('🪤', me.x, me.y + 14);
    }

    // 시야 (벽에 가려짐)
    if (!seeAll) {
      const vkey = MAP_ID + '|' + Math.round(me.x) + '|' + Math.round(me.y) + '|' + Math.round(vision) + '|' + closed.map(d => d.x + '_' + d.y).join(',');
      if (!visCache || visCache.key !== vkey) visCache = { key: vkey, poly: visionPoly(vision, closed) };
      const poly = visCache.poly;
      ctx.beginPath();
      ctx.rect(camX - 50, camY - 50, W / zoom + 100, H / zoom + 100);
      ctx.moveTo(poly[0], poly[1]);
      for (let i = 2; i < poly.length; i += 2) ctx.lineTo(poly[i], poly[i + 1]);
      ctx.closePath();
      ctx.fillStyle = 'rgba(2,4,10,0.9)';
      ctx.fill('evenodd');
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(poly[0], poly[1]);
      for (let i = 2; i < poly.length; i += 2) ctx.lineTo(poly[i], poly[i + 1]);
      ctx.closePath();
      ctx.clip();
      const gr = ctx.createRadialGradient(me.x, me.y, vision * 0.6, me.x, me.y, vision);
      gr.addColorStop(0, 'rgba(2,4,10,0)');
      gr.addColorStop(1, 'rgba(2,4,10,0.9)');
      ctx.fillStyle = gr;
      ctx.fillRect(me.x - vision, me.y - vision, vision * 2, vision * 2);
      ctx.restore();
      if (decorCv) {
        const k = decorCv.k;
        const x0 = Math.max(0, camX), y0 = Math.max(0, camY);
        const x1 = Math.min(MAP.w, camX + W / zoom), y1 = Math.min(MAP.h, camY + H / zoom);
        if (x1 > x0 && y1 > y0) {
          ctx.globalAlpha = 0.5;
          ctx.drawImage(decorCv.c, x0 * k, y0 * k, (x1 - x0) * k, (y1 - y0) * k, x0, y0, x1 - x0, y1 - y0);
          ctx.globalAlpha = 1;
        }
      }
    }
    ctx.restore();

    // 눈보라: 화면에 눈송이
    if (evNow && evNow.kind === 'blizzard') {
      const bz = evInfo('blizzard');
      ctx.fillStyle = 'rgba(' + bz.veil + ',' + (bz.streak ? 0.16 : 0.10) + ')'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(' + bz.flake + ',.85)';
      ctx.strokeStyle = 'rgba(' + bz.flake + ',.55)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (let i = 0; i < SNOW.length; i++) {
        const f = SNOW[i];
        const x = ((f.x * W + t * f.vx) % W + W) % W, y = ((f.y * H + t * f.vy) % H + H) % H;
        if (bz.streak) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - f.vx * 160, y - f.vy * 160); ctx.stroke(); }
        else { ctx.beginPath(); ctx.arc(x, y, f.r, 0, Math.PI * 2); ctx.fill(); }
      }
    }
    // 추적자: 추적 중인 사람 방향
    const tr = SEC && SEC.track;
    if (alive && tr && tr.until > tnow && others[tr.id] && S.alive[tr.id]) {
      const o = others[tr.id];
      const sx = (o.x - camX) * zoom, sy = (o.y - camY) * zoom;
      const a = Math.atan2(sy - H / 2, sx - W / 2);
      const onScreen = sx > 0 && sx < W && sy > 0 && sy < H;
      const r = Math.min(W, H) / 2 - 70;
      const ax = onScreen ? sx : W / 2 + Math.cos(a) * r, ay = onScreen ? sy - 90 : H / 2 + Math.sin(a) * r;
      ctx.save(); ctx.translate(ax, ay);
      ctx.rotate(onScreen ? Math.PI / 2 : a);
      ctx.fillStyle = '#26c6da';
      ctx.beginPath(); ctx.moveTo(22, 0); ctx.lineTo(-12, -14); ctx.lineTo(-12, 14); ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#26c6da'; ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText('📍' + nameOf(tr.id) + ' ' + Math.max(0, Math.ceil((tr.until - tnow) / 1000)) + '초', ax, ay + 18);
    }
    // 고칠 곳 방향 화살표
    if (alive && brokenFixes.length) {
      let best = null, bd = 1e9;
      brokenFixes.forEach(f => { const d = dist(me, f); if (d < bd) { bd = d; best = f; } });
      const sx = (best.x - camX) * zoom, sy = (best.y - camY) * zoom;
      if (sx < 0 || sx > W || sy < 0 || sy > H) {
        const a = Math.atan2(sy - H / 2, sx - W / 2);
        const r = Math.min(W, H) / 2 - 50;
        const ax = W / 2 + Math.cos(a) * r, ay = H / 2 + Math.sin(a) * r;
        ctx.save(); ctx.translate(ax, ay); ctx.rotate(a);
        ctx.fillStyle = '#ff5252';
        ctx.beginPath(); ctx.moveTo(24, 0); ctx.lineTo(-12, -16); ctx.lineTo(-12, 16); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }
  }

  // 지도: 게임 화면 위에 반투명하게 띄우고, 켜 둔 채로 움직일 수 있다
  let mapOpen = false, mapTimer = 0;
  function closeMinimap() { mapOpen = false; $('minimap').classList.add('hidden'); }
  function drawMinimap() {
    const c = $('map-cv');
    const maxW = window.innerWidth * 0.62, maxH = window.innerHeight * 0.72;
    const sc = Math.min(maxW / MAP.w, maxH / MAP.h);
    const d = Math.min(2, window.devicePixelRatio || 1);
    const cw = Math.round(MAP.w * sc * d), ch = Math.round(MAP.h * sc * d);
    if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
    c.style.width = MAP.w * sc + 'px'; c.style.height = MAP.h * sc + 'px';
    const g = c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    g.setTransform(sc * d, 0, 0, sc * d, 0, 0);
    if (MAP.decor) { g.globalAlpha = 0.6; paintDecor(g, MAP); g.globalAlpha = 1; }
    paintWalk(g, MAP, 'rgba(150,180,230,.55)', 10);
    paintWalk(g, MAP, 'rgba(30,45,80,.72)', 0);
    g.fillStyle = 'rgba(0,0,0,.35)';
    MAP.obstacles.forEach(o => g.fillRect(o.x, o.y, o.w, o.h));
    g.font = 'bold 46px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 8; g.strokeStyle = 'rgba(0,0,0,.6)'; g.fillStyle = '#fff';
    MAP.labels.forEach(r => { g.strokeText(r.name, r.x + r.w / 2, r.y + r.h / 2); g.fillText(r.name, r.x + r.w / 2, r.y + r.h / 2); });
    if (SEC && !(commsDown() && !isImp())) (SEC.tasks || []).forEach(sid => {
      if (myDone(sid)) return;
      const s = stationById(sid);
      g.fillStyle = '#ffd600'; g.beginPath(); g.arc(s.x, s.y, 22, 0, Math.PI * 2); g.fill();
    });
    if (S && S.sab) MAP.fixes.forEach(f => {
      if (f.id !== S.sab.kind) return;
      g.fillStyle = '#ff5252'; g.beginPath(); g.arc(f.x, f.y, 26, 0, Math.PI * 2); g.fill();
    });
    g.fillStyle = '#66bb6a';
    MAP.consoles.forEach(cn => { g.beginPath(); g.arc(cn.x, cn.y, 18, 0, Math.PI * 2); g.fill(); });
    if (canVent()) MAP.vents.forEach(v => drawVent(g, v, false));
    MAP.stairs.forEach(st => drawStairs(g, st));
    if (MAP.floorY) {
      g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 6; g.setLineDash([30, 20]);
      g.beginPath(); g.moveTo(0, MAP.floorY); g.lineTo(MAP.w, MAP.floorY); g.stroke(); g.setLineDash([]);
      g.fillStyle = '#ffd54f'; g.font = 'bold 56px sans-serif'; g.textAlign = 'left'; g.textBaseline = 'top';
      g.fillText('🏢 2층 (계단으로 이동)', 30, MAP.floorY + 20);
      g.fillText('🏠 1층', 30, 20);
      g.textBaseline = 'middle';
    }
    g.fillStyle = '#ff5252'; g.beginPath(); g.arc(MAP.button.x, MAP.button.y, 18, 0, Math.PI * 2); g.fill();
    // 운석 경보 구역
    const mev = S && S.event;
    if (mev && mev.kind === 'meteor' && Net.now() < mev.until) {
      const mi = evInfo('meteor');
      MAP.rooms.forEach(r => { if (r.id === mev.room) { shapePath(g, r, 0); g.fillStyle = 'rgba(' + mi.warnRgb + ',.55)'; g.fill(); } });
    }
    // 추적자: 추적 중인 사람
    const tr = SEC && SEC.track;
    if (tr && tr.until > Net.now() && others[tr.id] && S.alive[tr.id]) {
      g.fillStyle = '#26c6da'; g.beginPath(); g.arc(others[tr.id].x, others[tr.id].y, 30, 0, Math.PI * 2); g.fill();
    }
    // 나 (깜빡이는 테두리)
    g.strokeStyle = 'rgba(255,255,255,' + (0.5 + 0.5 * Math.sin(performance.now() / 200)) + ')'; g.lineWidth = 10;
    g.beginPath(); g.arc(me.x, me.y - 20, 70, 0, Math.PI * 2); g.stroke();
    drawCrew(g, me.x, me.y, hexOf(pid), { scale: 1.8, hat: hatOf(pid) });
    g.fillStyle = 'rgba(220,230,255,.85)'; g.font = 'bold 34px sans-serif'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillText('노랑 = 내 미션 · 빨강 = 고장/긴급 버튼 · 초록 = 카메라/위치판/생체 신호 · 🗺 지도 버튼을 다시 누르면 닫혀요', 30, MAP.h - 30);
  }

  /* ---------- 메인 루프 ---------- */
  let last = performance.now(), hudTimer = 0;
  // 성능 측정: 한 장면 그리는 시간(ms)의 평균
  const PERF = { render: 0, n: 0 };
  let lostCheck = 0;
  function loop(t) {
    const dt = Math.min(0.1, (t - last) / 1000);
    last = t;
    try { frame(t, dt); loopErr = 0; } catch (e) {
      console.error(e);
      if (++loopErr === 30) showCrash(e);
    }
    if (joined) requestAnimationFrame(loop); else looping = false;
  }
  let loopErr = 0, looping = false;
  function startLoop() { if (looping) return; looping = true; last = performance.now(); requestAnimationFrame(loop); }
  function frame(t, dt) {
    if (joined && S) {
      update(dt);
      if (!$('game').classList.contains('hidden')) {
        const t0 = performance.now();
        if (++lostCheck % 120 === 0 && drawnMap && lostCtx(mapCv)) drawnMap = null;
        if (!drawnMap && MAP) drawStaticMap();
        render(t);
        const ms = performance.now() - t0;
        PERF.render = PERF.n ? PERF.render * 0.9 + ms * 0.1 : ms; PERF.n++;
      }
      if (panel === 'cams') drawCams();
      if (mapOpen) { mapTimer += dt; if (mapTimer > 0.16) { mapTimer = 0; drawMinimap(); } }
      if (panel === 'admin') drawAdmin();
      hudTimer += dt;
      if (hudTimer > 0.1) { hudTimer = 0; updateNear(); updateMeetingTimer(); }
    }
  }
  // 고칠 수 없는 오류가 계속되면 까만 화면 대신 안내와 [다시 시작] 버튼
  function showCrash(e) {
    if ($('ov-crash')) return;
    const o = el('div', 'overlay');
    o.id = 'ov-crash';
    o.innerHTML = '<div class="card" style="text-align:center"><p class="mid" style="color:var(--text)">화면에 문제가 생겼어요 😢<br>아래 버튼을 눌러 다시 시작해 주세요.</p>' +
      '<button class="btn" id="btn-crash">🔄 다시 시작</button><p style="opacity:.5;font-size:12px;margin-top:8px">' + String(e && e.message || e).replace(/</g, '&lt;').slice(0, 120) + '</p></div>';
    document.body.appendChild(o);
    $('btn-crash').onclick = () => location.reload();
  }
  resize();
  // 시험용: 주소에 ?debug 가 있을 때만 순간 이동 등을 쓸 수 있다
  if (new URLSearchParams(location.search).has('debug')) {
    window.__test = { me, act, tp: (x, y) => { me.x = x; me.y = y; sendPos(true); }, state: () => S, near: () => near, sec: () => SEC, engine: () => engine, base: () => base, pid, perf: () => PERF, quality: () => Q };
  }

  startUpdateCheck();

  // 새로고침했을 때 같은 방으로 자동 재접속
  // 오래전에 하던 방(어제 수업 등)으로 갑자기 들어가지 않도록, 20분 안에 하던 방일 때만 다시 들어간다
  Net.ready.then(async () => {
    const c = LS.get('sc_code');
    if (!c || !LS.get('sc_name')) return;
    if (Date.now() - Number(LS.get('sc_at') || 0) > 20 * 60 * 1000) return;
    $('join-err').textContent = '하던 방(' + c + ')으로 다시 들어가는 중...';
    try {
      const [pl, meta] = await Promise.all([Net.get('rooms/' + c + '/players/' + pid), Net.get('rooms/' + c + '/meta')]);
      if (pl && meta && !meta.closed && !joined) join(); else $('join-err').textContent = '';
    } catch (e) { $('join-err').textContent = ''; }
  });
  // 방에 있는 동안 "최근에 하던 방" 시각을 남겨 둔다
  setInterval(() => { if (joined) LS.set('sc_at', String(Date.now())); }, 30000);

  // 진단 표시: 주소 끝에 ?diag 를 붙이면 왼쪽 위에 연결 방식·입력 지연·멈춤 시간을 보여 준다 (렉 원인 찾기용)
  if (new URLSearchParams(location.search).has('diag')) {
    const box = el('div');
    box.style.cssText = 'position:fixed;left:6px;top:6px;z-index:999;background:#000c;color:#0f0;font:13px/1.45 monospace;padding:6px 9px;border-radius:8px;pointer-events:none;white-space:pre';
    document.body.appendChild(box);
    // 입력 지연은 크롬이 직접 재 주는 값(키를 누른 순간 ~ 화면에 그려진 순간)을 쓴다. 16ms 넘는 것만 기록됨
    const lags = [];
    let keys = 0;
    document.addEventListener('keydown', () => keys++, true);
    document.addEventListener('input', () => keys++, true);
    try {
      new PerformanceObserver(l => l.getEntries().forEach(e => {
        if (!/key|input|composition|pointer|click|touch/.test(e.name)) return;
        lags.push(e.duration); if (lags.length > 40) lags.shift();
      })).observe({ type: 'event', durationThreshold: 16, buffered: true });
    } catch (e) { }
    let stall = 0, stallMax = 0, prev = performance.now(), conn = '?', connDrops = 0, wasConn = null;
    setInterval(() => { const n = performance.now(); stall = Math.max(stall, n - prev - 100); prev = n; }, 100);
    if (Net.onConnected) Net.onConnected(c => { conn = c ? '연결됨' : '끊김'; if (wasConn && !c) connDrops++; wasConn = c; });
    const t0 = performance.now();
    setInterval(() => {
      const res = performance.getEntriesByType('resource');
      const lp = res.filter(r => /firebasedatabase|firebaseio/.test(r.name) && /\.lp/.test(r.name)).length;
      let wsFail = null; try { wsFail = localStorage.getItem('firebase:previous_websocket_failure'); } catch (e) { }
      const avg = lags.length ? Math.round(lags.reduce((a, b) => a + b, 0) / lags.length) : '-';
      const max = lags.length ? Math.round(Math.max(...lags)) : '-';
      stallMax = Math.max(stallMax, stall);
      const mem = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) + 'MB' : '?';
      box.textContent =
        '버전 ' + window.APP_VERSION + ' · ' + Math.round((performance.now() - t0) / 1000) + '초\n' +
        '서버: ' + conn + ' (끊긴 횟수 ' + connDrops + ')\n' +
        '연결 방식: ' + (lp > 0 ? '⚠ 느린 방식(long-polling) ' + lp + '번' : '빠른 방식(websocket)') + (wsFail ? ' · 전에 websocket 실패 기록 있음' : '') + '\n' +
        '입력 지연: ' + (lags.length ? '느린 입력 ' + lags.length + '번 · 평균 ' + avg + 'ms · 최대 ' + max + 'ms' : (keys ? '모두 16ms 안 (빠름)' : '(글자를 쳐 보세요)')) + '\n' +
        '멈춤: 지금 ' + Math.round(stall) + 'ms · 최대 ' + Math.round(stallMax) + 'ms\n' +
        '메모리 ' + mem + ' · 화면 요소 ' + document.getElementsByTagName('*').length + '개';
      stall = 0;
    }, 1000);
  }
})();

;
