// 사계절 달리기: 제자리에서 팔을 앞뒤로 흔들면 달리고, 몸을 왼쪽·오른쪽으로 옮겨 장애물을 피해요.
// 동전을 먹으면 점수! 1단계 봄 → 2단계 여름 → 3단계 가을 → 4단계 겨울, 갈수록 어려워져요.
// 카메라가 없으면: F/J 키 번갈아(또는 스페이스 연타) = 달리기, ←/→ = 옆으로 피하기
(() => {
  const U = MA.util, { clamp, lerp, rand, text, roundRect, circle, ellipse } = U;
  const MAX_V = 6.5;          // 실제 움직이는 최고 속도 m/s
  const SHOW = 0.5;           // 화면에 보여 주는 숫자(속도·거리)는 절반으로 (최고 약 12 km/h)
  const STAGE_M = 200;        // 한 단계(계절) 길이(m)
  const STAGES = 4;
  const FAR = 110;            // 보이는 가장 먼 거리(m)
  const CAM_H = 1.6;          // 눈 높이(m)
  const ROAD_W = 3.2;         // 길 반폭(m)
  const LANES = [-1.8, 0, 1.8];
  const LAT_MAX = 2.3;        // 몸이 갈 수 있는 좌우 끝(m)
  const PZ = 2.6;             // 내 몸(실루엣)이 서 있는 깊이(m) — 여기서 부딪힘을 판정
  const ME_HALF = 0.42;       // 내 몸 반폭(m)

  // ───── 키보드 대체 입력 ─────
  const keyIn = { taps: 0, last: '' };
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.code === 'Space') { keyIn.taps++; e.preventDefault(); return; }
    if (e.code !== 'KeyF' && e.code !== 'KeyJ') return;
    if (e.code !== keyIn.last) keyIn.taps++;
    keyIn.last = e.code;
  });
  // 터치: 화면을 톡톡 두드리면 달리고, 누른 채 좌우로 움직이면 피해요 (카메라 없을 때)
  const touchIn = { down: false, x: 0 };
  window.addEventListener('pointerdown', (e) => { if (e.target.tagName === 'CANVAS') { keyIn.taps++; touchIn.down = true; touchIn.x = e.clientX; } });
  window.addEventListener('pointermove', (e) => { if (touchIn.down) touchIn.x = e.clientX; });
  window.addEventListener('pointerup', () => { touchIn.down = false; });
  window.addEventListener('pointercancel', () => { touchIn.down = false; });

  // ───── 계절 = 단계 ─────
  const SEASONS = [
    { name: '봄', icon: '🌸', msg: '1단계 · 봄 벚꽃 길',
      skyTop: '#7cc4ff', skyBot: '#e3f3ff', grassA: '#9ad86e', grassB: '#8ccc62', road: '#8a8f99', mount: '#9fc7a8', snowCap: false, sun: '#fff3b0',
      obs: ['crate', 'cone'] },
    { name: '여름', icon: '🌻', msg: '2단계 · 쨍쨍 여름 길',
      skyTop: '#2f8cff', skyBot: '#bde4ff', grassA: '#4dbb4a', grassB: '#43ad41', road: '#7f848e', mount: '#4f9a63', snowCap: false, sun: '#fff08a',
      obs: ['watermelon', 'cone'] },
    { name: '가을', icon: '🍁', msg: '3단계 · 알록달록 가을 길',
      skyTop: '#f7a76c', skyBot: '#ffe2b8', grassA: '#d5a54a', grassB: '#c99a40', road: '#857d78', mount: '#b8734a', snowCap: false, sun: '#ffd27a',
      obs: ['pumpkin', 'crate'] },
    { name: '겨울', icon: '⛄', msg: '4단계 · 하얀 겨울 눈길',
      skyTop: '#9bb3cf', skyBot: '#e8eef6', grassA: '#f4f7fb', grassB: '#e6ecf4', road: '#a3a9b3', mount: '#8a9bb3', snowCap: true, sun: '#ffffff',
      obs: ['snowball', 'snowman'] },
  ];
  // 단계별 난이도: 장애물 간격, 두 칸 막힐 확률, 움직이는 장애물 확률, 움직임 빠르기
  const LEVEL = [
    { gap: 22, two: 0.0,  move: 0.0,  spd: 0 },
    { gap: 17, two: 0.25, move: 0.0,  spd: 0 },
    { gap: 14, two: 0.35, move: 0.25, spd: 1.2 },
    { gap: 11, two: 0.5,  move: 0.35, spd: 1.7 },
  ];
  const seasonAt = (w) => clamp(Math.floor(w / STAGE_M), 0, STAGES - 1);

  const hex = (c) => (c[0] === '#' ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) : c.match(/\d+/g).slice(0, 3).map(Number));
  const mix = (a, b, t) => { const A = hex(a), B = hex(b); return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], t))).join(',')})`; };
  const hash = (k) => { const s = Math.sin(k * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };

  // ───── 길가 그림 (x, y = 땅에 닿는 점, h = 높이 px) ─────
  function trunk(g, x, y, h, col = '#7a4b2a') {
    roundRect(g, x - h * 0.05, y - h * 0.55, h * 0.1, h * 0.55, h * 0.03); g.fillStyle = col; g.fill();
  }
  function blobTree(g, x, y, h, cols, k) {
    trunk(g, x, y, h);
    const r = h * 0.24;
    const pts = [[0, -0.72, 1.15], [-0.22, -0.6, 0.9], [0.22, -0.6, 0.9], [-0.12, -0.86, 0.85], [0.14, -0.84, 0.8]];
    pts.forEach(([dx, dy, s], i) => circle(g, x + dx * h, y + dy * h, r * s, cols[(i + Math.floor(k * 10)) % cols.length]));
    g.globalAlpha *= 0.25; circle(g, x - h * 0.08, y - h * 0.82, r * 0.45, '#fff'); g.globalAlpha /= 0.25;
  }
  function pine(g, x, y, h) {
    trunk(g, x, y, h * 0.6, '#5a3a22');
    for (let i = 0; i < 3; i++) {
      const by = y - h * (0.22 + i * 0.22), w = h * (0.34 - i * 0.08), th = h * 0.36;
      g.beginPath(); g.moveTo(x - w, by); g.lineTo(x + w, by); g.lineTo(x, by - th); g.closePath();
      g.fillStyle = '#2f6b4f'; g.fill();
      g.beginPath(); g.moveTo(x - w * 0.45, by - th * 0.55); g.lineTo(x + w * 0.45, by - th * 0.55); g.lineTo(x, by - th); g.closePath();
      g.fillStyle = '#ffffff'; g.fill();
    }
  }
  function snowman(g, x, y, h) {
    circle(g, x, y - h * 0.22, h * 0.22, '#fff'); circle(g, x, y - h * 0.6, h * 0.16, '#fff');
    g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = Math.max(1, h * 0.01);
    g.beginPath(); g.arc(x, y - h * 0.22, h * 0.22, 0, 7); g.stroke();
    circle(g, x - h * 0.05, y - h * 0.63, h * 0.025, '#222'); circle(g, x + h * 0.05, y - h * 0.63, h * 0.025, '#222');
    g.beginPath(); g.moveTo(x, y - h * 0.58); g.lineTo(x + h * 0.14, y - h * 0.56); g.lineTo(x, y - h * 0.54); g.fillStyle = '#ff8c1a'; g.fill();
    g.fillStyle = '#e63946'; g.fillRect(x - h * 0.15, y - h * 0.47, h * 0.3, h * 0.06);
  }
  function sunflower(g, x, y, h) {
    g.strokeStyle = '#3d8b37'; g.lineWidth = Math.max(1, h * 0.05);
    g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - h * 0.75); g.stroke();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      ellipse(g, x + Math.cos(a) * h * 0.13, y - h * 0.82 + Math.sin(a) * h * 0.13, h * 0.08, h * 0.04, '#ffd23f', a);
    }
    circle(g, x, y - h * 0.82, h * 0.09, '#7a4b2a');
  }
  function bush(g, x, y, h, cols) {
    circle(g, x - h * 0.3, y - h * 0.3, h * 0.35, cols[0]);
    circle(g, x + h * 0.3, y - h * 0.3, h * 0.35, cols[0]);
    circle(g, x, y - h * 0.45, h * 0.4, cols[1] || cols[0]);
    if (cols[2]) for (let i = 0; i < 5; i++) circle(g, x + (hash(i + 3) - 0.5) * h, y - h * (0.3 + hash(i * 3 + 1) * 0.4), h * 0.07, cols[2]);
  }
  function drawScenery(g, kind, season, x, y, px, k) {
    if (season === 0) {
      if (kind === 'small') bush(g, x, y, px * 0.9, ['#7cc66a', '#8fd17a', '#ffd1dc']);
      else blobTree(g, x, y, px * 5, ['#ffb7c5', '#ffc9d6', '#ff9fb8', '#fff0f4'], k);
    } else if (season === 1) {
      if (kind === 'small') sunflower(g, x, y, px * 1.6);
      else blobTree(g, x, y, px * 5.5, ['#2e9e4f', '#3fb25e', '#57c26b'], k);
    } else if (season === 2) {
      if (kind === 'small') bush(g, x, y, px * 0.9, ['#c9732e', '#e09040', '#ffd166']);
      else blobTree(g, x, y, px * 5, ['#e63946', '#f4a261', '#e85d2a', '#ffb703'], k);
    } else {
      if (kind === 'small') snowman(g, x, y, px * 1.4);
      else pine(g, x, y, px * 5.5);
    }
  }

  // ───── 장애물 (sc = 1m당 px) ─────
  function drawObstacle(g, kind, x, y, sc) {
    g.globalAlpha *= 0.25; ellipse(g, x, y, sc * 0.6, sc * 0.12, '#000'); g.globalAlpha /= 0.25;
    if (kind === 'crate') {
      const s = sc * 1.0;
      g.fillStyle = '#b07445'; g.fillRect(x - s / 2, y - s, s, s);
      g.strokeStyle = '#6e4423'; g.lineWidth = Math.max(1, s * 0.07);
      g.strokeRect(x - s / 2, y - s, s, s);
      g.beginPath(); g.moveTo(x - s / 2, y - s); g.lineTo(x + s / 2, y); g.moveTo(x + s / 2, y - s); g.lineTo(x - s / 2, y); g.stroke();
    } else if (kind === 'cone') {
      const w = sc * 0.75, h = sc * 1.0;
      g.fillStyle = '#ff7b1c';
      g.beginPath(); g.moveTo(x - w / 2, y); g.lineTo(x + w / 2, y); g.lineTo(x + w * 0.08, y - h); g.lineTo(x - w * 0.08, y - h); g.closePath(); g.fill();
      g.fillStyle = '#fff'; g.fillRect(x - w * 0.3, y - h * 0.55, w * 0.6, h * 0.14);
      g.fillStyle = '#e0631a'; g.fillRect(x - w * 0.6, y - h * 0.06, w * 1.2, h * 0.08);
    } else if (kind === 'watermelon') {
      ellipse(g, x, y - sc * 0.42, sc * 0.6, sc * 0.44, '#2e9e4f');
      g.strokeStyle = '#1b5e30'; g.lineWidth = Math.max(1, sc * 0.06);
      for (const k of [-0.35, 0, 0.35]) { g.beginPath(); g.ellipse(x + k * sc * 0.6, y - sc * 0.42, sc * 0.12, sc * 0.42, 0, 0, 7); g.stroke(); }
      g.globalAlpha *= 0.3; ellipse(g, x - sc * 0.2, y - sc * 0.65, sc * 0.18, sc * 0.08, '#fff'); g.globalAlpha /= 0.3;
    } else if (kind === 'pumpkin') {
      for (const k of [-0.32, 0.32, 0]) ellipse(g, x + k * sc, y - sc * 0.4, sc * 0.36, sc * 0.4, k ? '#e0701a' : '#f4892b');
      g.fillStyle = '#4a7a2a'; g.fillRect(x - sc * 0.05, y - sc * 0.92, sc * 0.1, sc * 0.16);
      g.fillStyle = '#5a2a0a';
      g.beginPath(); g.moveTo(x - sc * 0.25, y - sc * 0.5); g.lineTo(x - sc * 0.12, y - sc * 0.5); g.lineTo(x - sc * 0.18, y - sc * 0.6); g.fill();
      g.beginPath(); g.moveTo(x + sc * 0.25, y - sc * 0.5); g.lineTo(x + sc * 0.12, y - sc * 0.5); g.lineTo(x + sc * 0.18, y - sc * 0.6); g.fill();
    } else if (kind === 'snowball') {
      circle(g, x, y - sc * 0.55, sc * 0.58, '#ffffff');
      g.strokeStyle = 'rgba(80,110,150,0.35)'; g.lineWidth = Math.max(1, sc * 0.04); g.stroke();
      g.globalAlpha *= 0.15; circle(g, x + sc * 0.18, y - sc * 0.4, sc * 0.3, '#6b85a8'); g.globalAlpha /= 0.15;
    } else if (kind === 'snowman') {
      snowman(g, x, y, sc * 1.5);
    }
  }
  function drawCoin(g, x, y, sc, t, k) {
    const r = sc * 0.28, w = Math.abs(Math.cos(t * 4 + k)) * 0.85 + 0.15;
    const cy = y - sc * 0.65 - Math.sin(t * 3 + k) * sc * 0.06;
    g.globalAlpha *= 0.2; ellipse(g, x, y, r, r * 0.25, '#000'); g.globalAlpha /= 0.2;
    ellipse(g, x, cy, r * w, r, '#e0a800');
    ellipse(g, x, cy, r * w * 0.78, r * 0.78, '#ffd23f');
    if (w > 0.5) text(g, '★', x, cy + r * 0.04, r * 0.9, '#e0a800');
  }

  // ───── 내 캐릭터 (뒤에서 본 모습) ─────
  // 캐릭터마다 같은 자세 정보(K)를 받아 그려요. 팔·머리는 카메라 자세를 따라 움직여요.
  const CHARACTERS = [
    { id: 'shadow', name: '내 그림자', desc: '내 몸 모양 그대로', color: '#5b6fd6' },
    { id: 'cat', name: '통통 고양이', desc: '꼬리 살랑 줄무늬 고양이', color: '#f4a261' },
    { id: 'robot', name: '로봇 전사', desc: '등에서 불꽃 슝!', color: '#2a9d8f' },
  ];

  // 카메라가 없을 때 쓰는 가짜 자세 (팔을 앞뒤로 흔들어요)
  function fakePose(cx, shY, size, phase, moving) {
    const sw = Math.sin(phase) * (moving ? 1 : 0.15);
    const f = {
      0: [0, -0.15], 7: [-0.07, -0.14], 8: [0.07, -0.14], 11: [-0.13, 0], 12: [0.13, 0],
      13: [-0.17, 0.15 - sw * 0.05], 14: [0.17, 0.15 + sw * 0.05],
      15: [-0.15, 0.25 - sw * 0.17], 16: [0.15, 0.25 + sw * 0.17],
    };
    return (i) => ({ x: cx + f[i][0] * size, y: shY + f[i][1] * size, ok: true });
  }

  function buildK(c, cx, footY, size, phase, moving, P) {
    const shY = footY - size * 0.8, swT = size * 0.26, hipY = shY + size * 0.36;
    P = P || fakePose(cx, shY, size, phase, moving);
    const limb = (pts, w, col, cap = 'round') => {
      c.strokeStyle = col; c.lineWidth = w; c.lineCap = cap; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(pts[0].x, pts[0].y); for (const p of pts.slice(1)) c.lineTo(p.x, p.y); c.stroke();
    };
    const arm = (s, e, w) => {
      const A = P(s), B = P(e), C = P(w);
      if (B.ok) return C.ok ? [A, B, C] : [A, B];
      return [A, { x: A.x + (s === 11 ? -1 : 1) * size * 0.03, y: A.y + size * 0.3 }];   // 안 보이면 아래로
    };
    const e7 = P(7), e8 = P(8), n0 = P(0);
    const hc = e7.ok && e8.ok ? { x: (e7.x + e8.x) / 2, y: (e7.y + e8.y) / 2 } : n0;
    const hr = clamp(Math.hypot(e7.x - e8.x, e7.y - e8.y) * 0.62, swT * 0.3, swT * 0.48);
    const legLift = (i) => Math.max(0, Math.sin(phase + i * Math.PI)) * size * 0.13 * (moving ? 1 : 0);
    return { c, P, p11: P(11), p12: P(12), cx, footY, size, shY, swT, hipY, phase, moving, arms: [arm(11, 13, 15), arm(12, 14, 16)], hc, hr, legLift, limb };
  }

  // 기본: 하얀 테두리의 짙은 그림자
  function drawShadowChar(K) {
    const { c, p11, p12, cx, footY, size, swT, hipY, arms, hc, hr, legLift, limb } = K;
    const shape = (col, grow) => {
      for (const [i, sx] of [[0, -1], [1, 1]]) {
        const lift = legLift(i), hx = cx + sx * size * 0.065;
        limb([{ x: hx, y: hipY }, { x: hx + sx * size * 0.01, y: hipY + size * 0.2 - lift * 0.7 }, { x: hx, y: footY - lift }], size * 0.085 + grow, col);
      }
      c.fillStyle = col; c.strokeStyle = col; c.lineWidth = grow * 2 + 1; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(p11.x, p11.y); c.lineTo(p12.x, p12.y);
      c.lineTo(cx + swT * 0.42, hipY + size * 0.03); c.lineTo(cx - swT * 0.42, hipY + size * 0.03); c.closePath();
      c.fill(); if (grow) c.stroke();
      limb([{ x: (p11.x + p12.x) / 2, y: (p11.y + p12.y) / 2 }, hc], size * 0.08 + grow, col);
      c.beginPath(); c.arc(hc.x, hc.y, hr + grow, 0, Math.PI * 2); c.fill();
      for (const a of arms) limb(a, size * 0.075 + grow, col);
    };
    shape('#ffffff', size * 0.012);
    shape('#1b2140', 0);
  }

  // 통통 고양이: 회색 줄무늬, 빨간 목도리, 살랑이는 꼬리
  function drawCatChar(K) {
    const { c, p11, p12, cx, footY, size, shY, swT, hipY, phase, arms, hc, hr, legLift, limb } = K;
    const fur = '#9aa4b1', stripe = '#6b7685', line = '#4a5260', pink = '#ffb3c6';
    const ol = Math.max(1.5, size * 0.012);
    // 꼬리
    const sway = Math.sin(phase * 0.5) * size * 0.22;
    const tail = (w, col) => {
      c.lineCap = 'round'; c.strokeStyle = col; c.lineWidth = w;
      c.beginPath(); c.moveTo(cx, hipY - size * 0.02); c.quadraticCurveTo(cx + sway * 0.4 + size * 0.15, hipY + size * 0.05, cx + sway, hipY - size * 0.28); c.stroke();
    };
    tail(size * 0.075 + ol * 2, line); tail(size * 0.075, fur);
    U.circle(c, cx + sway, hipY - size * 0.28, size * 0.04, stripe);
    // 짧은 다리 + 발
    for (const [i, sx] of [[0, -1], [1, 1]]) {
      const lift = legLift(i), hx = cx + sx * size * 0.1;
      limb([{ x: hx, y: hipY }, { x: hx, y: footY - lift - size * 0.03 }], size * 0.12 + ol * 2, line);
      limb([{ x: hx, y: hipY }, { x: hx, y: footY - lift - size * 0.03 }], size * 0.12, fur);
      U.ellipse(c, hx, footY - lift - size * 0.02, size * 0.075, size * 0.045, '#eef1f6');
    }
    // 통통한 몸 + 등 줄무늬
    const by = (shY + hipY) / 2 + size * 0.04, rx = swT * 0.78, ry = (hipY - shY) * 0.7;
    U.ellipse(c, cx, by, rx + ol, ry + ol, line); U.ellipse(c, cx, by, rx, ry, fur);
    c.save(); c.beginPath(); c.ellipse(cx, by, rx, ry, 0, 0, Math.PI * 2); c.clip();
    c.strokeStyle = stripe; c.lineWidth = size * 0.035;
    for (const k of [-0.45, -0.1, 0.25]) { c.beginPath(); c.arc(cx, by + ry * k - ry * 1.2, ry * 1.25, Math.PI * 0.32, Math.PI * 0.68); c.stroke(); }
    c.restore();
    // 팔 + 하얀 발
    for (const a of arms) {
      limb(a, size * 0.09 + ol * 2, line); limb(a, size * 0.09, fur);
      const e = a[a.length - 1]; U.circle(c, e.x, e.y, size * 0.055, '#eef1f6');
    }
    // 큰 머리 + 귀 + 머리 줄무늬
    const R = hr * 1.45;
    for (const s of [-1, 1]) {
      const ex = hc.x + s * R * 0.62, ey = hc.y - R * 0.55;
      const tri = (k, col) => {
        c.fillStyle = col; c.beginPath();
        c.moveTo(ex - s * R * 0.42 * k, ey + R * 0.25 * k); c.lineTo(ex + s * R * 0.1, ey - R * 0.6 * k); c.lineTo(ex + s * R * 0.34 * k, ey + R * 0.2 * k);
        c.closePath(); c.fill();
      };
      tri(1.08, line); tri(0.92, fur); tri(0.5, pink);
    }
    U.circle(c, hc.x, hc.y, R + ol, line); U.circle(c, hc.x, hc.y, R, fur);
    c.strokeStyle = stripe; c.lineWidth = size * 0.03; c.lineCap = 'round';
    for (const k of [-0.3, 0, 0.3]) { c.beginPath(); c.moveTo(hc.x + k * R, hc.y - R * 0.9); c.lineTo(hc.x + k * R * 0.8, hc.y - R * 0.45); c.stroke(); }
    // 빨간 목도리 (끝이 펄럭)
    const ny = Math.max(p11.y, p12.y) - size * 0.01;
    U.roundRect(c, cx - swT * 0.55, ny - size * 0.035, swT * 1.1, size * 0.07, size * 0.03); c.fillStyle = '#e63946'; c.fill();
    const flap = Math.sin(phase * 1.3) * size * 0.04;
    c.beginPath(); c.moveTo(cx + swT * 0.15, ny); c.lineTo(cx + swT * 0.4 + flap, ny + size * 0.16); c.lineTo(cx + swT * 0.15 + flap, ny + size * 0.17); c.lineTo(cx, ny); c.fill();
  }

  // 로봇 전사: 청록·주황 갑옷, 등에 추진기 (달리면 불꽃)
  function drawRobotChar(K) {
    const { c, p11, p12, cx, footY, size, shY, swT, hipY, phase, moving, arms, hc, hr, legLift, limb } = K;
    const main = '#2a9d8f', accent = '#f4a261', metal = '#3d4451', line = '#1b2140';
    const ol = Math.max(1.5, size * 0.012);
    // 각진 다리
    for (const [i, sx] of [[0, -1], [1, 1]]) {
      const lift = legLift(i), hx = cx + sx * size * 0.085, ky = hipY + size * 0.2 - lift * 0.7;
      limb([{ x: hx, y: hipY }, { x: hx, y: ky }, { x: hx, y: footY - lift - size * 0.04 }], size * 0.11 + ol * 2, line, 'butt');
      limb([{ x: hx, y: hipY }, { x: hx, y: ky }], size * 0.11, metal, 'butt');
      limb([{ x: hx, y: ky }, { x: hx, y: footY - lift - size * 0.04 }], size * 0.11, main, 'butt');
      U.roundRect(c, hx - size * 0.07, ky - size * 0.03, size * 0.14, size * 0.06, size * 0.015); c.fillStyle = accent; c.fill();
      U.roundRect(c, hx - size * 0.08, footY - lift - size * 0.06, size * 0.16, size * 0.06, size * 0.015); c.fillStyle = metal; c.fill();
    }
    // 어깨가 넓은 몸통
    c.beginPath();
    c.moveTo(p11.x - swT * 0.12, p11.y - size * 0.02); c.lineTo(p12.x + swT * 0.12, p12.y - size * 0.02);
    c.lineTo(cx + swT * 0.4, hipY + size * 0.03); c.lineTo(cx - swT * 0.4, hipY + size * 0.03); c.closePath();
    c.fillStyle = main; c.fill(); c.strokeStyle = line; c.lineWidth = ol * 2; c.stroke();
    // 등 추진기 + 불꽃
    const bw = swT * 0.55, bh = (hipY - shY) * 0.62, bx = cx - bw / 2, byy = shY + (hipY - shY) * 0.12;
    U.roundRect(c, bx, byy, bw, bh, size * 0.02); c.fillStyle = metal; c.fill(); c.strokeStyle = line; c.lineWidth = ol; c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.25)';
    for (let k = 0; k < 3; k++) c.fillRect(bx + bw * 0.2, byy + bh * (0.18 + k * 0.2), bw * 0.6, bh * 0.06);
    for (const s of [-1, 1]) {
      const nx = cx + s * bw * 0.28, ny = byy + bh;
      U.roundRect(c, nx - size * 0.03, ny - size * 0.01, size * 0.06, size * 0.05, size * 0.01); c.fillStyle = '#20252f'; c.fill();
      if (moving) {
        const fl = size * (0.1 + 0.06 * Math.abs(Math.sin(phase * 3 + s)));
        c.fillStyle = '#ffb703'; c.beginPath(); c.moveTo(nx - size * 0.028, ny + size * 0.04); c.lineTo(nx + size * 0.028, ny + size * 0.04); c.lineTo(nx, ny + size * 0.04 + fl); c.closePath(); c.fill();
        c.fillStyle = '#fff3b0'; c.beginPath(); c.moveTo(nx - size * 0.013, ny + size * 0.04); c.lineTo(nx + size * 0.013, ny + size * 0.04); c.lineTo(nx, ny + size * 0.04 + fl * 0.55); c.closePath(); c.fill();
      }
    }
    // 팔 + 네모 손 + 어깨 보호대
    for (const a of arms) {
      limb(a, size * 0.085 + ol * 2, line); limb(a, size * 0.085, metal);
      const e = a[a.length - 1];
      U.roundRect(c, e.x - size * 0.045, e.y - size * 0.045, size * 0.09, size * 0.09, size * 0.02); c.fillStyle = main; c.fill(); c.strokeStyle = line; c.lineWidth = ol; c.stroke();
    }
    for (const p of [p11, p12]) {
      U.roundRect(c, p.x - size * 0.075, p.y - size * 0.06, size * 0.15, size * 0.1, size * 0.03); c.fillStyle = accent; c.fill(); c.strokeStyle = line; c.lineWidth = ol; c.stroke();
    }
    // 네모난 투구 + 안테나 하나
    const R = hr * 1.1;
    c.strokeStyle = line; c.lineWidth = size * 0.02; c.lineCap = 'round';
    c.beginPath(); c.moveTo(hc.x, hc.y - R); c.lineTo(hc.x, hc.y - R * 1.8); c.stroke();
    U.circle(c, hc.x, hc.y - R * 1.85, size * 0.022, '#ff4d6d');
    U.roundRect(c, hc.x - R, hc.y - R, R * 2, R * 1.9, R * 0.4); c.fillStyle = main; c.fill(); c.strokeStyle = line; c.lineWidth = ol * 2; c.stroke();
    c.fillStyle = metal;
    for (let k = 0; k < 3; k++) c.fillRect(hc.x - R * 0.5, hc.y - R * 0.3 + k * R * 0.3, R, R * 0.12);
    c.fillStyle = accent;
    U.roundRect(c, hc.x - R * 1.1, hc.y - R * 0.1, R * 0.25, R * 0.6, R * 0.1); c.fill();
    U.roundRect(c, hc.x + R * 0.85, hc.y - R * 0.1, R * 0.25, R * 0.6, R * 0.1); c.fill();
  }

  const DRAW_CHAR = { shadow: drawShadowChar, cat: drawCatChar, robot: drawRobotChar };

  let sil = null, silG = null;
  function drawSilhouette(g, W, H, cx, footY, size, phase, moving, hurt, charId) {
    if (!sil || sil.width !== Math.ceil(W) || sil.height !== Math.ceil(H)) {
      sil = document.createElement('canvas'); sil.width = Math.ceil(W); sil.height = Math.ceil(H); silG = sil.getContext('2d');
    }
    const c = silG; c.clearRect(0, 0, sil.width, sil.height);
    const S = MA.input.state, L = S.landmarks;
    const shY = footY - size * 0.8, swT = size * 0.26;
    let P = null;
    if (L && S.mode === 'camera') {
      // 카메라에 잡힌 자세를 어깨 기준으로 옮겨 그려요 (화면 거울 방향과 같게)
      const ar = MA.input.videoAspect(), X = (i) => (1 - L[i].x) * ar, Y = (i) => L[i].y;
      const sw = Math.max(0.08, Math.abs(X(11) - X(12)));
      const F = swT / sw, mx = (X(11) + X(12)) / 2, my = (Y(11) + Y(12)) / 2;
      P = (i) => ({ x: cx + (X(i) - mx) * F, y: Math.min(footY - size * 0.15, shY + (Y(i) - my) * F), ok: (L[i].visibility ?? 1) > 0.3 });
    }
    (DRAW_CHAR[charId] || drawShadowChar)(buildK(c, cx, footY, size, phase, moving, P));
    if (hurt) {   // 부딪히면 빨갛게
      c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(230,57,70,0.6)'; c.fillRect(0, 0, sil.width, sil.height);
      c.globalCompositeOperation = 'source-over';
    }
    // 그림자는 반투명, 캐릭터는 살짝만 투명하게 (뒤 장애물이 조금 보이게)
    g.globalAlpha = charId === 'cat' || charId === 'robot' ? 0.88 : 0.62;
    g.drawImage(sil, 0, 0, W, H); g.globalAlpha = 1;
  }

  // 캐릭터 고르기 화면에서 쓰는 그림
  for (const ch of CHARACTERS) {
    ch.drawIcon = (g, x, y, s, t) => DRAW_CHAR[ch.id](buildK(g, x, y + s * 0.62, s * 1.05, t * 8, true, null));
  }

  const RUN_GAME = {
    id: 'running',
    title: '사계절 달리기',
    desc: '달리면서 피하고 동전 먹기!',
    howTo: '팔을 앞뒤로 흔들면 달려요! 몸을 옆으로 옮겨 장애물을 피해요',
    color: '#ffb703',
    previewScale: 2,
    previewScaleTouch: 2 / 3,   // 휴대폰에서는 1/3 크기로
    characters: CHARACTERS,     // 시작 전에 캐릭터 고르기 화면이 나와요 (main.js)
    drawIcon(g, x, y, s, t) {
      const hz = y - s * 0.05;
      g.save();
      roundRect(g, x - s * 0.5, y - s * 0.45, s, s * 0.9, s * 0.12); g.clip();
      g.fillStyle = '#9fd8ff'; g.fillRect(x - s * 0.5, y - s * 0.45, s, s * 0.45);
      g.fillStyle = '#8fd17a'; g.fillRect(x - s * 0.5, hz, s, s * 0.6);
      g.beginPath(); g.moveTo(x - s * 0.04, hz); g.lineTo(x + s * 0.04, hz); g.lineTo(x + s * 0.32, y + s * 0.45); g.lineTo(x - s * 0.32, y + s * 0.45); g.closePath();
      g.fillStyle = '#8a8f99'; g.fill();
      drawCoin(g, x - s * 0.08, hz + s * 0.12, s * 0.12, t, 0);
      drawObstacle(g, 'cone', x + s * 0.1, hz + s * 0.2, s * 0.14);
      g.restore();
      blobTree(g, x - s * 0.36, y + s * 0.2, s * 0.45, ['#ffb7c5', '#ff9fb8'], 0);
      blobTree(g, x + s * 0.36, y + s * 0.2, s * 0.45, ['#e63946', '#f4a261'], 1);
    },

    create(E) {
      const st = {
        t: 0, d: 0, v: 0, power: 0, phase: 0, best: 0,
        headVy: 0, prevHeadY: null, tapRate: 0, tapsSeen: keyIn.taps, lazyT: 0,
        lat: 0, stage: 1, hearts: 3, coins: 0, bonus: 0, inv: 0, stumble: 0, hitFlash: 0, dodged: 0,
        banner: 3, bannerText: SEASONS[0].msg, parts: [], obs: [], coinList: [],
      };

      // 단계마다 장애물과 동전을 미리 깔아 둬요
      for (let n = 0; n < STAGES; n++) {
        const Lv = LEVEL[n], kinds = SEASONS[n].obs;
        let w = n * STAGE_M + (n === 0 ? 30 : 18);
        while (w < (n + 1) * STAGE_M - 12) {
          const order = [0, 1, 2].sort(() => Math.random() - 0.5);
          if (Math.random() < Lv.move) {
            st.obs.push({ w, move: true, ph: rand(0, 6), spd: Lv.spd, kind: kinds[0], done: false, hit: false });
          } else {
            const cnt = Math.random() < Lv.two ? 2 : 1;
            for (let i = 0; i < cnt; i++) st.obs.push({ w, lat: LANES[order[i]], kind: U.pick(kinds), done: false, hit: false });
          }
          const gap = Lv.gap * rand(0.85, 1.2);
          if (Math.random() < 0.8) {
            const lane = LANES[order[2]], num = 3 + Math.floor(Math.random() * 3);
            for (let i = 0; i < num; i++) {
              const cw = w + gap * 0.3 + i * 2.2;
              if (cw < w + gap - 3) st.coinList.push({ w: cw, lat: lane, got: false, k: Math.random() * 6 });
            }
          }
          w += gap;
        }
      }
      const obLat = (o) => (o.move ? Math.sin(st.t * o.spd + o.ph) * 1.9 : o.lat);
      const score = () => Math.floor(st.d) + st.coins * 10 + st.bonus;

      function readInput(dt) {
        const S = MA.input.state, L = S.hands.left, R = S.hands.right, h = S.head, H = E.H, W = E.W;
        const dts = Math.max(dt, 1 / 120);
        if (S.mode !== 'camera' && touchIn.down) h.x = clamp(touchIn.x, W * 0.25, W * 0.75); // 터치로 피하기
        if (h.visible) {
          if (st.prevHeadY == null) st.prevHeadY = h.y;
          st.headVy = lerp(st.headVy, (h.y - st.prevHeadY) / dts, 0.5);
          st.prevHeadY = h.y;
          // 몸(머리)의 좌우 위치 → 길 위 좌우 위치
          const tgt = clamp((h.x / W - 0.5) / 0.2, -1, 1) * LAT_MAX;
          st.lat = lerp(st.lat, tgt, 1 - Math.pow(0.0005, dt));
        } else st.headVy *= 0.8;
        // 팔 흔들기: 손이 위아래로 움직이는 빠르기 (+ 몸 들썩임 조금)
        let pump = 0;
        if (L.visible) pump += Math.abs(L.vy) * 0.85 + Math.abs(L.vx) * 0.1;
        if (R.visible) pump += Math.abs(R.vy) * 0.85 + Math.abs(R.vx) * 0.1;
        pump += Math.abs(st.headVy) * 0.8;
        let raw = Math.max(0, pump / H - 0.2) / 1.6;
        const newTaps = keyIn.taps - st.tapsSeen; st.tapsSeen = keyIn.taps;
        st.tapRate = lerp(st.tapRate, newTaps / dts, 1 - Math.pow(0.15, dt));
        raw = Math.max(raw, st.tapRate / 8);
        const target = clamp(raw, 0, 1);
        st.power = lerp(st.power, target, 1 - Math.pow(target > st.power ? 0.05 : 0.3, dt));
      }

      function spawnPart(any) {
        return { x: Math.random() * E.W, y: any ? Math.random() * E.H : -20 - Math.random() * E.H * 0.3,
          s: 0.6 + Math.random() * 0.9, rot: Math.random() * 6, spin: (Math.random() - 0.5) * 4, sway: Math.random() * 6 };
      }
      for (let i = 0; i < 60; i++) st.parts.push(spawnPart(true));

      // 화면 시점 (실루엣과 장애물이 같은 카메라를 써요)
      const view = () => {
        const H = E.H, bob = Math.sin(st.phase * 2) * Math.min(1, st.v / 3) * H * 0.006;
        return { hz: H * 0.4 + bob, D: H * 0.85, camLat: st.lat * 0.55 };
      };

      return {
        result: null,
        update(dt, running) {
          readInput(dt);
          const W = E.W, H = E.H;
          if (running) st.t += dt;
          if (st.inv > 0) st.inv -= dt;
          if (st.stumble > 0) st.stumble -= dt;
          if (st.hitFlash > 0) st.hitFlash -= dt;
          let tv = running ? MAX_V * Math.pow(st.power, 0.8) : 0;
          if (st.stumble > 0) tv = Math.min(tv, 1.2);
          st.v = tv > st.v ? Math.min(tv, st.v + 4 * dt) : Math.max(tv, st.v - 2.5 * dt);
          const prevD = st.d;
          st.d += st.v * dt;
          st.best = Math.max(st.best, st.v);
          const before = st.phase;
          st.phase += dt * (st.v * 1.6 + (st.v > 0.2 ? 3 : 0));
          if (Math.floor(before / Math.PI) !== Math.floor(st.phase / Math.PI) && st.v > 0.8) MA.audio.tick();
          st.lazyT = running && st.power < 0.12 ? st.lazyT + dt : 0;

          const { D, hz, camLat } = view();
          const meX = W / 2 + (st.lat - camLat) * (D / PZ), meY = hz + CAM_H * (D / PZ);

          if (running && !this.result) {
            // 장애물: 내 몸 깊이를 지나는 순간 판정
            for (const o of st.obs) {
              if (o.done || !(prevD + PZ < o.w && st.d + PZ >= o.w)) continue;
              o.done = true;
              if (Math.abs(st.lat - obLat(o)) < 0.55 + ME_HALF && st.inv <= 0) {
                o.hit = true; st.hearts--; st.inv = 1.3; st.stumble = 0.8; st.hitFlash = 0.35; st.v *= 0.3;
                MA.audio.hurt(); E.addShake(18);
                MA.fx.pop(meX, meY - H * 0.55, '쿵!', '#ff6b6b', 52);
                if (st.hearts <= 0) {
                  this.result = { win: false, title: '다음엔 더 멀리!', sub: `${st.stage}단계 · 점수 ${score()} · 동전 ${st.coins}개 · ${(st.d * SHOW / 1000).toFixed(2)}km` };
                  MA.audio.fail();
                }
              } else st.dodged++;
            }
            // 동전
            for (const c of st.coinList) {
              if (c.got || !(prevD + PZ < c.w + 0.6 && st.d + PZ >= c.w - 0.6)) continue;
              if (Math.abs(st.lat - c.lat) < 0.8) {
                c.got = true; st.coins++;
                MA.audio.ping();
                MA.fx.pop(meX, meY - H * 0.5, '+10', '#ffd166', 38);
                MA.fx.burst(meX, meY - H * 0.4, '#ffd23f', 8, 260, 5, true);
              }
            }
            // 단계 통과
            if (!this.result && st.d >= st.stage * STAGE_M) {
              st.bonus += 100;
              if (st.stage >= STAGES) {
                const mm = Math.floor(st.t / 60), ss = String(Math.floor(st.t % 60)).padStart(2, '0');
                this.result = { win: true, title: '사계절 완주!', sub: `점수 ${score()} · 동전 ${st.coins}개 · 기록 ${mm}:${ss}` };
                MA.audio.win(); MA.fx.burst(W / 2, H * 0.4, '#ffd166', 50, 600, 8, true);
              } else {
                st.stage++;
                st.hearts = Math.min(3, st.hearts + 1);
                st.banner = 3; st.bannerText = `${SEASONS[st.stage - 1].msg} · 더 어려워져요!`;
                MA.audio.win();
                MA.fx.pop(W / 2, H * 0.36, '단계 통과! +100', '#7df9c1', 48);
              }
            }
          }
          if (st.banner > 0) st.banner -= dt;

          // 날씨 알갱이: 가운데(멀리)에서 바깥쪽(가까이)으로
          const season = seasonAt(st.d), cx = W / 2, cy = hz, sp = st.v / MAX_V;
          for (const p of st.parts) {
            const fall = season === 3 ? 70 : season === 1 ? 0 : 55;
            p.x += ((p.x - cx) * sp * 1.4 + Math.sin(st.t * 2 + p.sway) * 25) * dt;
            p.y += (fall * p.s + (p.y - cy) * sp * 1.4) * dt;
            p.rot += p.spin * dt;
            if (p.y > H + 30 || p.x < -40 || p.x > W + 40) {
              Object.assign(p, spawnPart(false));
              if (sp > 0.3 && Math.random() < 0.5) { p.x = cx + (Math.random() - 0.5) * W * 0.5; p.y = cy + (Math.random() - 0.5) * H * 0.3; p.s *= 0.5; }
            }
          }
        },

        draw(g) {
          const { W, H } = E, t = E.time;
          const { hz, D, camLat } = view();
          const curve = Math.sin(st.d / 140) * 0.0026 + Math.sin(st.d / 57) * 0.001;
          const xOff = (z) => curve * z * z;
          const toX = (z, lat) => W / 2 + (xOff(z) + lat - camLat) * (D / z);

          // 하늘 (단계 끝에서 다음 계절로 서서히)
          const f = (st.d % STAGE_M) / STAGE_M, si = seasonAt(st.d), cur = SEASONS[si], nxt = SEASONS[Math.min(STAGES - 1, si + 1)];
          const bt = clamp((f - 0.85) / 0.15, 0, 1);
          const sky = g.createLinearGradient(0, 0, 0, hz);
          sky.addColorStop(0, mix(cur.skyTop, nxt.skyTop, bt)); sky.addColorStop(1, mix(cur.skyBot, nxt.skyBot, bt));
          g.fillStyle = sky; g.fillRect(0, 0, W, hz + 2);
          const sunX = W * 0.78 - curve * W * 60 - camLat * 20;
          const sunCol = mix(cur.sun, nxt.sun, bt);
          g.globalAlpha = 0.35; circle(g, sunX, H * 0.13, Math.min(W, H) * 0.09, sunCol); g.globalAlpha = 1;
          circle(g, sunX, H * 0.13, Math.min(W, H) * 0.055, sunCol);
          for (let i = 0; i < 5; i++) {
            const span = W + 300, x = ((((i * 330 + t * 8 - curve * W * 80) % span) + span) % span) - 150, y = H * (0.07 + (i % 3) * 0.06);
            g.globalAlpha = 0.8;
            for (const [dx, dy, r] of [[0, 0, 30], [28, 5, 22], [-28, 7, 20], [10, -12, 20]]) circle(g, x + dx, y + dy, r, '#fff');
          }
          g.globalAlpha = 1;
          // 먼 산
          const shift = -curve * W * 120 - camLat * 30;
          const mcol = mix(cur.mount, nxt.mount, bt);
          for (let layer = 0; layer < 2; layer++) {
            g.beginPath(); g.moveTo(0, hz);
            const peaks = [];
            for (let x = -60; x <= W + 60; x += 30) {
              const k = (x - shift * (0.5 + layer * 0.5)) / W;
              const y = hz - H * (0.06 - layer * 0.02) - Math.abs(Math.sin(k * 7 + layer * 2)) * H * (0.09 - layer * 0.03) - Math.sin(k * 17) * H * 0.012;
              g.lineTo(x, y); peaks.push([x, y]);
            }
            g.lineTo(W + 60, hz); g.closePath();
            g.fillStyle = layer ? mcol : mix(mcol, '#ffffff', 0.35); g.fill();
            if ((cur.snowCap && bt < 0.5) || (nxt.snowCap && bt >= 0.5)) {
              g.fillStyle = 'rgba(255,255,255,0.9)';
              for (const [x, y] of peaks) if (y < hz - H * (0.12 - layer * 0.03)) { g.beginPath(); g.arc(x, y + 4, 10, Math.PI, 0); g.fill(); }
            }
          }

          // 땅과 길 (멀리서 가까이로 띠 — 띠 색은 그 자리의 계절)
          const ZN = 1.0, skyFog = mix(cur.skyBot, nxt.skyBot, bt);
          const zs = [];
          for (let z = FAR; z >= ZN; z -= z > 40 ? 3 : z > 12 ? 1.5 : 0.5) zs.push(z);
          zs.push(ZN);
          let prev = null;
          for (const z of zs) {
            const sc = D / z, y = hz + CAM_H * sc, cxp = toX(z, 0);
            if (prev) {
              const w = st.d + z, S = SEASONS[seasonAt(w)];
              const stripe = Math.floor(w / 2) % 2 === 0;
              const fog = clamp((z - 50) / (FAR - 50), 0, 1) * 0.55;
              const fogged = (c) => (fog > 0 ? mix(c, skyFog, fog) : c);
              g.fillStyle = fogged(stripe ? S.grassA : S.grassB);
              g.fillRect(0, prev.y, W, y - prev.y + 1);
              const quad = (w1, col) => {
                g.beginPath(); g.moveTo(prev.cx - w1 * prev.sc, prev.y); g.lineTo(prev.cx + w1 * prev.sc, prev.y);
                g.lineTo(cxp + w1 * sc, y + 1); g.lineTo(cxp - w1 * sc, y + 1); g.closePath(); g.fillStyle = col; g.fill();
              };
              quad(ROAD_W * 1.12, fogged(stripe ? '#e9ecf5' : '#e63946'));
              quad(ROAD_W, fogged(stripe ? S.road : mix(S.road, '#000000', 0.06)));
              // 세 칸 나누는 점선
              if (Math.floor(w / 3) % 2 === 0) {
                for (const lx of [-0.9, 0.9]) {
                  g.beginPath();
                  g.moveTo(prev.cx + (lx - 0.05) * prev.sc, prev.y); g.lineTo(prev.cx + (lx + 0.05) * prev.sc, prev.y);
                  g.lineTo(cxp + (lx + 0.05) * sc, y + 1); g.lineTo(cxp + (lx - 0.05) * sc, y + 1); g.closePath();
                  g.fillStyle = fogged('#ffffff'); g.fill();
                }
              }
            }
            prev = { y, cx: cxp, sc };
          }

          // 길가 나무 + 장애물 + 동전: 먼 것부터
          const items = [];
          const first = Math.floor((st.d + ZN) / 4), last = Math.floor((st.d + FAR * 0.85) / 4);
          for (let k = first; k <= last; k++) {
            const w = k * 4, z = w - st.d;
            if (z < 1.3) continue;
            for (const side of [-1, 1]) {
              const hk = hash(k * 2 + (side > 0 ? 1 : 0));
              if (hk < 0.25) continue;
              const small = hk < 0.45;
              const lat = side * (ROAD_W + (small ? 1.2 : 2.4) + hash(k * 7 + side) * (small ? 1 : 5));
              items.push({ z, lat, type: small ? 'small' : 'tree', season: seasonAt(w), k: hk });
            }
          }
          for (const o of st.obs) { const z = o.w - st.d; if (z > 1.1 && z < FAR * 0.85) items.push({ z, lat: obLat(o), type: 'obs', o }); }
          for (const c of st.coinList) { const z = c.w - st.d; if (!c.got && z > 1.1 && z < FAR * 0.7) items.push({ z, lat: c.lat, type: 'coin', c }); }
          items.sort((a, b) => b.z - a.z);
          const drawItem = (it) => {
            const sc = D / it.z, x = toX(it.z, it.lat), y = hz + CAM_H * sc;
            if (x < -W * 0.6 || x > W * 1.6) return;
            g.globalAlpha = clamp((FAR * 0.85 - it.z) / 20, 0, 1);
            if (it.type === 'obs') {
              if (it.o.hit) g.globalAlpha *= 0.45;
              drawObstacle(g, it.o.kind, x, y, sc);
              if (it.o.move && it.z < 40 && !it.o.done) text(g, '↔', x, y - sc * 1.35, sc * 0.45, '#ffd166', { stroke: '#1b2140', strokeWidth: Math.max(2, sc * 0.06) });
            } else if (it.type === 'coin') drawCoin(g, x, y, sc, t, it.c.k);
            else drawScenery(g, it.type, it.season, x, y, sc, it.k);
            g.globalAlpha = 1;
          };
          for (const it of items) if (it.z >= PZ) drawItem(it);

          // 내 실루엣 (뒤에서 본 내 모습)
          const meX = W / 2 + (st.lat - camLat) * (D / PZ), footY = hz + CAM_H * (D / PZ);
          const blink = st.inv > 0 && Math.floor(st.inv * 10) % 2 === 0;
          if (!blink) drawSilhouette(g, W, H, meX, footY, 1.55 * (D / PZ) * 0.62, st.phase, st.v > 0.3, st.hitFlash > 0, RUN_GAME.selected || 'shadow');
          for (const it of items) if (it.z < PZ) drawItem(it);

          // 날씨 알갱이
          for (const p of st.parts) {
            const r = Math.min(W, H) * 0.008 * p.s;
            g.save(); g.translate(p.x, p.y); g.rotate(p.rot);
            if (si === 0) ellipse(g, 0, 0, r * 1.4, r * 0.8, '#ffc0d0');
            else if (si === 1) { g.globalAlpha = 0.35; circle(g, 0, 0, r * 0.6, '#fffbd0'); }
            else if (si === 2) ellipse(g, 0, 0, r * 1.6, r * 0.9, p.s > 1 ? '#e85d2a' : '#f4a261');
            else circle(g, 0, 0, r * 0.9, '#ffffff');
            g.restore();
          }
          g.globalAlpha = 1;
          if (st.hitFlash > 0) { g.fillStyle = `rgba(230,57,70,${st.hitFlash})`; g.fillRect(0, 0, W, H); }

          // 정보판은 화면 크기에 맞춰 함께 줄이거나 키워요
          const u = clamp(Math.min(W / 1150, H / 650), 0.55, 1.2), Wv = W / u;
          g.save(); g.scale(u, u);
          // ── 왼쪽 정보판: 속도·거리·시간
          const kmh = st.v * 3.6 * SHOW, sp = st.v / MAX_V;
          const pw = Math.min(240, Wv * 0.3), ph = 146, px = 16, py = 80;
          roundRect(g, px, py, pw, ph, 18); g.fillStyle = 'rgba(27,33,64,0.7)'; g.fill();
          text(g, kmh.toFixed(1), px + pw * 0.42, py + 50, 54, '#ffd166');
          text(g, 'km/h', px + pw * 0.83, py + 60, 20, '#fff');
          text(g, `거리 ${(st.d * SHOW / 1000).toFixed(2)} km`, px + pw / 2, py + 98, 21, '#fff');
          const mm = Math.floor(st.t / 60), ss = Math.floor(st.t % 60);
          text(g, `시간 ${mm}:${String(ss).padStart(2, '0')}  ·  최고 ${(st.best * 3.6 * SHOW).toFixed(1)}`, px + pw / 2, py + 128, 16, '#c9d4f0');
          const bw = pw - 24;
          roundRect(g, px + 12, py + ph + 8, bw, 12, 6); g.fillStyle = 'rgba(27,33,64,0.6)'; g.fill();
          if (sp > 0.02) {
            const gr = g.createLinearGradient(px + 12, 0, px + 12 + bw, 0);
            gr.addColorStop(0, '#7df9c1'); gr.addColorStop(0.6, '#ffd166'); gr.addColorStop(1, '#ff6b6b');
            roundRect(g, px + 12, py + ph + 8, bw * sp, 12, 6); g.fillStyle = gr; g.fill();
          }

          // ── 가운데 위: 단계 & 남은 거리
          const left = Math.max(0, st.stage * STAGE_M - st.d);
          const tag = `${st.stage}단계 ${SEASONS[st.stage - 1].icon} ${SEASONS[st.stage - 1].name}  ·  남은 거리 ${Math.ceil(left * SHOW)}m`;
          g.font = U.font(22);
          const tw = g.measureText(tag).width + 36;
          roundRect(g, Wv / 2 - tw / 2, 16, tw, 44, 22); g.fillStyle = 'rgba(27,33,64,0.7)'; g.fill();
          text(g, tag, Wv / 2, 38, 22, '#fff');
          const bx = Wv / 2 - tw / 2 + 18, bw2 = tw - 36;
          roundRect(g, bx, 66, bw2, 8, 4); g.fillStyle = 'rgba(27,33,64,0.5)'; g.fill();
          const prog = clamp(1 - left / STAGE_M, 0, 1);
          if (prog > 0.02) { roundRect(g, bx, 66, bw2 * prog, 8, 4); g.fillStyle = '#7df9c1'; g.fill(); }

          // ── 오른쪽 위: 목숨 · 점수 · 동전
          const rw = 200, rx = Wv - rw - 16;
          roundRect(g, rx, 16, rw, 112, 18); g.fillStyle = 'rgba(27,33,64,0.7)'; g.fill();
          for (let i = 0; i < 3; i++) text(g, '♥', rx + 60 + i * 40, 42, 34, i < st.hearts ? '#ff4d6d' : 'rgba(255,255,255,0.25)');
          text(g, `점수 ${score()}`, rx + rw / 2, 76, 24, '#ffd166');
          text(g, `동전 ${st.coins}  ·  피함 ${st.dodged}`, rx + rw / 2, 106, 17, '#c9d4f0');

          g.restore();

          // 알림들
          if (st.banner > 0) {
            g.globalAlpha = clamp(Math.min(st.banner / 0.5, (3 - st.banner) / 0.3), 0, 1);
            text(g, st.bannerText, W / 2, H * 0.27, Math.min(W * 0.055, 48), '#fff', { stroke: '#1b2140', strokeWidth: 10 });
            g.globalAlpha = 1;
          } else if (st.lazyT > 1.5 && !this.result) {
            text(g, '팔을 앞뒤로 힘차게 흔들어요!', W / 2, H * 0.27, Math.min(W * 0.05, 42), '#ffd166', { stroke: '#1b2140', strokeWidth: 9 });
          }
          if (MA.input.state.mode === 'mouse') {
            text(g, E.touch ? '화면을 톡톡 두드리면 달리기 · 누른 채 좌우로 = 피하기' : 'F/J 번갈아(또는 스페이스 연타) = 달리기  ·  ←/→ = 피하기', W / 2, MA.input.state.status ? H - 90 : H - 22, 18, '#fff', { stroke: '#1b2140', strokeWidth: 5 });
          }
        },
      };
    },
  };
  MA.engine.registerGame(RUN_GAME);
})();
