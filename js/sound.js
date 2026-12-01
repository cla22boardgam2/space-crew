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
