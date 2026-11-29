// 효과음: 파일 없이 WebAudio로 직접 합성
MA.audio = (() => {
  let ctx = null, master = null, noiseBuf = null;

  function init() {
    if (ctx) { resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  function resume() { if (ctx && ctx.state === 'suspended') ctx.resume(); }

  function tone(freq, dur, type = 'sine', vol = 0.3, slideTo = null, delay = 0) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const o = ctx.createOscillator(), gn = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gn.gain.setValueAtTime(vol, t0);
    gn.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(gn); gn.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }
  function noise(dur, vol = 0.3, freq = 1000, type = 'lowpass', delay = 0) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), gn = ctx.createGain();
    s.buffer = noiseBuf; f.type = type; f.frequency.value = freq;
    gn.gain.setValueAtTime(vol, t0);
    gn.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    s.connect(f); f.connect(gn); gn.connect(master);
    s.start(t0); s.stop(t0 + dur + 0.02);
  }
  const arp = (notes, step = 0.1, type = 'triangle', vol = 0.25) =>
    notes.forEach((n, i) => tone(n, step * 1.6, type, vol, null, i * step));

  return {
    init, resume,
    select() { tone(660, 0.08, 'triangle', 0.25); tone(990, 0.12, 'triangle', 0.25, null, 0.07); },
    tick() { tone(1200, 0.03, 'sine', 0.08); },
    count() { tone(520, 0.15, 'square', 0.12); },
    go() { tone(1040, 0.3, 'square', 0.14); },
    ping() { tone(1500, 0.07, 'sine', 0.4); noise(0.04, 0.2, 4000, 'highpass'); },
    pong() { tone(900, 0.07, 'sine', 0.3); noise(0.03, 0.15, 3000, 'highpass'); },
    bounce() { tone(500, 0.05, 'triangle', 0.22, 380); },
    smash() { tone(1800, 0.1, 'sawtooth', 0.15, 600); noise(0.12, 0.35, 5000, 'highpass'); },
    punch() { noise(0.16, 0.7, 800); tone(150, 0.2, 'sine', 0.7, 50); },
    block() { tone(320, 0.08, 'square', 0.14); tone(260, 0.1, 'square', 0.1, null, 0.05); },
    whoosh() { noise(0.3, 0.3, 1800, 'bandpass'); },
    hurt() { tone(300, 0.25, 'sawtooth', 0.15, 120); noise(0.15, 0.4, 600); },
    warn() { tone(880, 0.1, 'square', 0.1); },
    point() { arp([660, 880, 1320], 0.08); },
    lose() { arp([520, 390], 0.14, 'sine', 0.25); },
    win() { arp([523, 659, 784, 1046, 1318], 0.11, 'triangle', 0.3); },
    fail() { arp([440, 370, 311, 262], 0.16, 'sine', 0.25); },
  };
})();
