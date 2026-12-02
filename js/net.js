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
