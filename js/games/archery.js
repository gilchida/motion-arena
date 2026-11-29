// 활쏘기: 두 주먹으로 활을 잡고, 뒤쪽 주먹을 당겼다가 손을 쫙 펴면 발사!
// 두 손 사이 거리 = 힘, 두 손을 잇는 기울기 = 각도. 바람을 보고 맞춰요.
// 카메라가 없으면: 화면을 끌어당겼다 놓기(새총처럼), 또는 ↑↓ 각도 + 스페이스 꾹 눌렀다 떼기.
(() => {
  const U = MA.util, { clamp, lerp, rand, text, roundRect, circle, ellipse } = U;
  const G = 9.8, WIND_K = 0.6, V_MIN = 12, V_MAX = 36, MARGIN = 8;
  // 힘 → 화살 속도. 날아가는 거리는 속도의 제곱에 비례해서, 제곱을 고르게 나눠야 힘과 거리가 비례해요
  const speedOf = (p) => Math.sqrt(lerp(V_MIN * V_MIN, V_MAX * V_MAX, clamp(p, 0, 1)));
  const FLIGHT_SPEED = 2.4;   // 화살이 화면에서 날아가는 빠르기 (궤적은 그대로, 시간만 빨리)
  const BEST_KEY = 'motionArena.archery.best';
  // 멀리 있는 걸 맞히면 거리 보너스: 25m 넘어서 10m마다 +1점 (45m +2, 75m +5, 112m +8)
  const distBonus = (x) => Math.max(0, Math.floor((x - 25) / 10));
  const STAGES = [
    { name: '연습 과녁', arrows: 6, goal: 16, wind: 1.5, hill: 0, guide: 0.9, sky: ['#7cc4ff', '#dff1ff'],
      items: [{ t: 'board', x: 30 }, { t: 'board', x: 45 }] },
    { name: '멀리 있는 과녁', arrows: 6, goal: 24, wind: 3, hill: 2, guide: 0.7, sky: ['#5aa9ff', '#cfeaff'],
      items: [{ t: 'board', x: 35 }, { t: 'board', x: 55 }, { t: 'board', x: 75 }] },
    { name: '풍선과 슬라임 병사', arrows: 7, goal: 30, wind: 4.5, hill: 4, guide: 0.5, sky: ['#f7a76c', '#ffe2b8'],
      items: [{ t: 'board', x: 48 }, { t: 'balloon', x: 62, y: 9 }, { t: 'slime', x: 78 }] },
    { name: '언덕 위 적군', arrows: 7, goal: 36, wind: 6, hill: 7, guide: 0.35, sky: ['#8a7fd6', '#f2c6e0'],
      items: [{ t: 'slime', x: 60 }, { t: 'balloon', x: 72, y: 13 }, { t: 'slime', x: 86 }, { t: 'board', x: 100 }] },
    { name: '움직이는 적군', arrows: 8, goal: 44, wind: 7.5, hill: 8, guide: 0.25, sky: ['#2b3a67', '#7b6fb0'],
      items: [{ t: 'balloon', x: 55, y: 11 }, { t: 'slime', x: 70, move: 7 }, { t: 'balloon', x: 88, y: 15 }, { t: 'slime', x: 98, move: 9 }, { t: 'board', x: 112 }] },
  ];

  // ───── 키보드·터치(마우스) 조작 ─────
  const kb = { up: false, down: false, space: false, spaceUp: false };
  const ptr = { down: false, x0: 0, y0: 0, x: 0, y: 0, released: false };
  addEventListener('keydown', (e) => {
    if (e.code === 'ArrowUp') kb.up = true;
    if (e.code === 'ArrowDown') kb.down = true;
    if (e.code === 'Space') { if (!e.repeat) kb.space = true; e.preventDefault(); }
  });
  addEventListener('keyup', (e) => {
    if (e.code === 'ArrowUp') kb.up = false;
    if (e.code === 'ArrowDown') kb.down = false;
    if (e.code === 'Space') { kb.space = false; kb.spaceUp = true; }
  });
  addEventListener('pointerdown', (e) => {
    if (e.target.tagName !== 'CANVAS') return;
    Object.assign(ptr, { down: true, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY });
  });
  addEventListener('pointermove', (e) => { if (ptr.down) { ptr.x = e.clientX; ptr.y = e.clientY; } });
  const up = () => { if (ptr.down) { ptr.down = false; ptr.released = true; } };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);

  function loadBest() {
    try { const b = JSON.parse(localStorage.getItem(BEST_KEY)); if (b && Array.isArray(b.stages)) return b; } catch (e) { /* 없음 */ }
    return { stages: STAGES.map(() => 0), total: 0 };
  }
  function saveBest(b) { try { localStorage.setItem(BEST_KEY, JSON.stringify(b)); } catch (e) { /* 저장 불가 */ } }

  // ───── 그림 ─────
  function drawArrowShape(g, x, y, ang, len) {
    g.save(); g.translate(x, y); g.rotate(ang);
    g.strokeStyle = '#8a5a2b'; g.lineWidth = Math.max(2, len * 0.06); g.lineCap = 'round';
    g.beginPath(); g.moveTo(-len, 0); g.lineTo(0, 0); g.stroke();
    g.fillStyle = '#9aa3b5';
    g.beginPath(); g.moveTo(len * 0.18, 0); g.lineTo(-len * 0.04, -len * 0.08); g.lineTo(-len * 0.04, len * 0.08); g.closePath(); g.fill();
    g.fillStyle = '#e63946';
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(-len, 0); g.lineTo(-len * 0.82, 0); g.lineTo(-len * 0.95, s * len * 0.1); g.closePath(); g.fill(); }
    g.restore();
  }

  function drawArcher(g, x, y, hgt, angDeg, power, nocked, t) {
    const a = (angDeg * Math.PI) / 180, d = { x: Math.cos(a), y: -Math.sin(a) }, p = { x: -d.y, y: d.x };
    // 다리
    g.strokeStyle = '#3b2f5c'; g.lineWidth = hgt * 0.07; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y - hgt * 0.35); g.lineTo(x - hgt * 0.1, y); g.moveTo(x, y - hgt * 0.35); g.lineTo(x + hgt * 0.1, y); g.stroke();
    // 몸통
    roundRect(g, x - hgt * 0.11, y - hgt * 0.68, hgt * 0.22, hgt * 0.36, hgt * 0.07); g.fillStyle = '#2f9e44'; g.fill();
    g.fillStyle = '#8a5a2b'; g.fillRect(x - hgt * 0.11, y - hgt * 0.42, hgt * 0.22, hgt * 0.04);
    // 화살통
    roundRect(g, x - hgt * 0.2, y - hgt * 0.74, hgt * 0.08, hgt * 0.3, hgt * 0.03); g.fillStyle = '#8a5a2b'; g.fill();
    for (let i = 0; i < 3; i++) { g.fillStyle = '#e63946'; g.fillRect(x - hgt * 0.19 + i * hgt * 0.025, y - hgt * 0.8, hgt * 0.02, hgt * 0.07); }
    // 머리 + 모자
    const hx = x, hy = y - hgt * 0.8;
    circle(g, hx, hy, hgt * 0.11, '#ffd6b0');
    g.fillStyle = '#2f9e44';
    g.beginPath(); g.moveTo(hx - hgt * 0.14, hy - hgt * 0.03); g.lineTo(hx + hgt * 0.13, hy - hgt * 0.05); g.lineTo(hx - hgt * 0.06, hy - hgt * 0.24); g.closePath(); g.fill();
    g.strokeStyle = '#e63946'; g.lineWidth = hgt * 0.025;
    g.beginPath(); g.moveTo(hx - hgt * 0.04, hy - hgt * 0.12); g.quadraticCurveTo(hx - hgt * 0.2, hy - hgt * 0.3, hx - hgt * 0.24, hy - hgt * 0.22); g.stroke();
    circle(g, hx + hgt * 0.05, hy, hgt * 0.017, '#2a1a10');
    // 활
    const S = { x: x + hgt * 0.03, y: y - hgt * 0.6 };
    const C = { x: S.x + d.x * hgt * 0.34, y: S.y + d.y * hgt * 0.34 };
    const A = { x: C.x + p.x * hgt * 0.32, y: C.y + p.y * hgt * 0.32 }, B = { x: C.x - p.x * hgt * 0.32, y: C.y - p.y * hgt * 0.32 };
    const pull = hgt * 0.05 + power * hgt * 0.3;
    const Q = { x: C.x - d.x * pull, y: C.y - d.y * pull };
    g.strokeStyle = '#fff'; g.lineWidth = Math.max(1, hgt * 0.012);
    g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(Q.x, Q.y); g.lineTo(B.x, B.y); g.stroke();
    g.strokeStyle = '#8a5a2b'; g.lineWidth = hgt * 0.04;
    g.beginPath(); g.moveTo(A.x, A.y); g.quadraticCurveTo(C.x + d.x * hgt * 0.22, C.y + d.y * hgt * 0.22, B.x, B.y); g.stroke();
    // 팔
    g.strokeStyle = '#ffd6b0'; g.lineWidth = hgt * 0.055;
    g.beginPath(); g.moveTo(S.x, S.y); g.lineTo(C.x, C.y); g.moveTo(S.x, S.y); g.lineTo(Q.x, Q.y); g.stroke();
    if (nocked) drawArrowShape(g, Q.x + d.x * hgt * 0.5, Q.y + d.y * hgt * 0.5, Math.atan2(d.y, d.x), hgt * 0.5);
    return C;
  }

  function drawBoard(g, cx, cy, R, gyL, gyR) {
    g.strokeStyle = '#7a4b2a'; g.lineWidth = Math.max(2, R * 0.12); g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx - R * 0.5, cy); g.lineTo(cx - R * 0.7, gyL); g.moveTo(cx + R * 0.5, cy); g.lineTo(cx + R * 0.7, gyR); g.stroke();
    const cols = ['#ffffff', '#3a86ff', '#e63946', '#ffd166'];
    cols.forEach((c, i) => { circle(g, cx, cy, R * (1 - i * 0.25), c); });
    g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = Math.max(1, R * 0.04);
    g.beginPath(); g.arc(cx, cy, R, 0, 7); g.stroke();
  }
  function drawSlime(g, cx, by, w, h, t, ph) {
    const sq = 1 + Math.sin(t * 4 + ph) * 0.05;
    ellipse(g, cx, by - h * 0.45 * sq, w * 0.5 / sq, h * 0.5 * sq, '#5cc95c');
    ellipse(g, cx, by - h * 0.12, w * 0.46, h * 0.14, '#43a843');
    // 투구
    g.fillStyle = '#9aa3b5';
    g.beginPath(); g.arc(cx, by - h * 0.8 * sq, w * 0.3, Math.PI, 0); g.fill();
    g.fillRect(cx - w * 0.34, by - h * 0.82 * sq, w * 0.68, h * 0.07);
    circle(g, cx, by - h * 1.12 * sq, w * 0.05, '#e63946');
    // 눈 (화난 표정)
    for (const s of [-1, 1]) {
      circle(g, cx + s * w * 0.15, by - h * 0.55 * sq, w * 0.08, '#fff');
      circle(g, cx + s * w * 0.13 - w * 0.02, by - h * 0.54 * sq, w * 0.04, '#1b2140');
      g.strokeStyle = '#1b5e20'; g.lineWidth = Math.max(1, w * 0.04);
      g.beginPath(); g.moveTo(cx + s * w * 0.26, by - h * 0.7 * sq); g.lineTo(cx + s * w * 0.06, by - h * 0.64 * sq); g.stroke();
    }
  }
  function drawBalloon(g, cx, cy, r, t, ph) {
    g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(cx, cy + r * 1.15);
    for (let i = 1; i <= 8; i++) g.lineTo(cx + Math.sin(t * 3 + i + ph) * r * 0.12, cy + r * 1.15 + i * r * 0.3);
    g.stroke();
    ellipse(g, cx, cy, r * 0.88, r * 1.08, '#ff4d6d');
    g.fillStyle = '#d63050'; g.beginPath(); g.moveTo(cx - r * 0.15, cy + r * 1.2); g.lineTo(cx + r * 0.15, cy + r * 1.2); g.lineTo(cx, cy + r * 1.02); g.fill();
    g.globalAlpha = 0.4; ellipse(g, cx - r * 0.3, cy - r * 0.4, r * 0.18, r * 0.3, '#fff', -0.4); g.globalAlpha = 1;
  }

  MA.engine.registerGame({
    id: 'archery',
    title: '활쏘기',
    desc: '바람을 보고 과녁을 맞혀요',
    howTo: '두 주먹으로 활을 잡고, 뒤 손을 당겼다가 쫙 펴면 발사!',
    color: '#5b6fd6',
    previewScale: 1.5,
    previewPosTouch: 'top',   // 휴대폰: 카메라 화면을 위쪽 가운데로 (과녁을 가리지 않게)
    drawIcon(g, x, y, s, t) {
      drawBoard(g, x + s * 0.2, y - s * 0.05, s * 0.3, y + s * 0.4, y + s * 0.4);
      const k = (Math.sin(t * 2) + 1) / 2;
      drawArrowShape(g, x + s * 0.05 + k * s * 0.1, y - s * 0.02, 0.08, s * 0.4);
    },

    create(E) {
      MA.input.setHands(true);
      const best = loadBest();
      const st = {
        t: 0, stage: -1, scores: STAGES.map(() => 0), phase: 'intro', phaseT: 2.4,
        arrowsLeft: 0, wind: 0, angle: 35, power: 0.35, drawing: false, hist: [], openCount: 0, lostT: 0,
        ptrAim: false, kbPower: 0, kbDir: 1, kbCharging: false, lastTickStep: 0,
        arrow: null, stuck: [], lastTrail: null, items: [], hillA: 0, ph1: 0, ph2: 0, passed: false,
        windParts: [], clouds: [],
      };
      for (let i = 0; i < 40; i++) st.windParts.push({ x: Math.random(), y: Math.random() * 0.6, l: rand(0.5, 1) });
      for (let i = 0; i < 5; i++) st.clouds.push({ x: Math.random(), y: rand(0.06, 0.25), s: rand(0.7, 1.3) });

      const ground = (x) => {
        const s = clamp((x - 14) / 22, 0, 1);
        return st.hillA * s * (0.55 + 0.3 * Math.sin(x * 0.07 + st.ph1) + 0.25 * Math.sin(x * 0.16 + st.ph2));
      };
      const SD = () => STAGES[st.stage];
      function view() {
        const W = E.W, H = E.H, worldMax = Math.max(...SD().items.map((i) => i.x)) + 14;
        const ppm = W / (worldMax + MARGIN), gy = H * 0.84;
        const hgt = clamp(H * 0.17, 50, 140);
        return { ppm, gy, hgt, worldMax, sx: (x) => (x + MARGIN) * ppm, sy: (y) => gy - y * ppm };
      }
      function itemPos(it) {
        if (it.t === 'board') return { x: it.x, y: ground(it.x) + it.cy };
        if (it.t === 'slime') { const x = it.x0 + Math.sin(st.t * 0.7 + it.ph) * (it.move || 0); it.x = x; return { x, y: ground(x) + it.h / 2 }; }
        return { x: it.x, y: ground(it.x) + it.y0 + Math.sin(st.t * 1.3 + it.ph) * 1.5 };
      }
      function newWind() { const m = SD().wind; st.wind = Math.round(rand(-m, m) * 2) / 2; }
      function startStage(n) {
        st.stage = n; const D = STAGES[n];
        st.arrowsLeft = D.arrows; st.hillA = D.hill; st.ph1 = rand(0, 6); st.ph2 = rand(0, 6);
        st.items = D.items.map((i) => ({
          ...i, x0: i.x, cy: 2.8, R: 2.0, w: 3.0, h: 2.6, r: 1.4, y0: i.y || 0, ph: rand(0, 6), alive: true,
        }));
        st.stuck = []; st.lastTrail = null; st.arrow = null; st.drawing = false;
        st.phase = 'intro'; st.phaseT = 2.4;
        newWind();
      }
      startStage(0);

      function fire(power, angle) {
        const v = view(), a = (angle * Math.PI) / 180, sp = speedOf(power);
        // 활 위치(화면)를 세계 좌표로 바꿔서 거기서 쏴요
        const bowX = v.sx(0) + Math.cos(a) * v.hgt * 0.34 + v.hgt * 0.03, bowY = v.sy(0) - v.hgt * 0.6 - Math.sin(a) * v.hgt * 0.34;
        st.arrow = { x: bowX / v.ppm - MARGIN, y: (v.gy - bowY) / v.ppm, vx: sp * Math.cos(a), vy: sp * Math.sin(a), trail: [], t: 0 };
        st.phase = 'flight'; st.arrowsLeft--; st.drawing = false; st.hist = [];
        st.power = power; st.angle = angle;
        MA.audio.whoosh();
      }
      function endShot(pts, label, color, stick) {
        const v = view(), a = st.arrow;
        st.scores[st.stage] += pts;
        MA.fx.pop(v.sx(a.x), v.sy(a.y) - 30, label, color, pts ? 46 : 36);
        if (stick) st.stuck.push({ x: a.x, y: a.y, ang: Math.atan2(-a.vy, a.vx) });
        st.lastTrail = a.trail; st.arrow = null;
        st.phase = 'settle'; st.phaseT = 1.3;
      }
      function stepArrow(dt) {
        const a = st.arrow, v = view(), n = 10, h = (dt * FLIGHT_SPEED) / n;
        for (let i = 0; i < n && st.arrow; i++) {
          a.vx += st.wind * WIND_K * h; a.vy -= G * h;
          a.x += a.vx * h; a.y += a.vy * h; a.t += h;
          for (const it of st.items) {
            if (!it.alive) continue;
            const c = itemPos(it);
            if (it.t === 'board') {
              const dd = Math.hypot(a.x - c.x, a.y - c.y);
              if (dd < it.R) {
                const r = dd / it.R, ring = r < 0.25 ? 10 : r < 0.5 ? 8 : r < 0.75 ? 6 : 4, bon = distBonus(c.x);
                MA.audio.point(); MA.fx.burst(v.sx(a.x), v.sy(a.y), '#ffd166', ring === 10 ? 24 : 10, 300, 6, true);
                if (ring === 10) E.addShake(8);
                const head = ring === 10 ? '정중앙! ' : '';
                return endShot(ring + bon, bon ? `${head}${ring}+거리${bon} = ${ring + bon}점` : `${head}${ring}점!`, '#ffd166', true);
              }
            } else if (it.t === 'slime') {
              const ex = (a.x - c.x) / (it.w / 2), ey = (a.y - c.y) / (it.h / 2);
              if (ex * ex + ey * ey < 1) {
                it.alive = false; MA.audio.punch(); E.addShake(10);
                MA.fx.burst(v.sx(c.x), v.sy(c.y), '#5cc95c', 26, 380, 8);
                const bon = distBonus(c.x);
                return endShot(10 + bon, `적군 물리침! +${10 + bon}`, '#7df9c1', false);
              }
            } else if (Math.hypot(a.x - c.x, a.y - c.y) < it.r) {
              it.alive = false; MA.audio.smash();
              MA.fx.burst(v.sx(c.x), v.sy(c.y), '#ff4d6d', 22, 360, 7, true);
              const bon = distBonus(c.x);
              return endShot(15 + bon, `풍선 펑! +${15 + bon}`, '#ff8fab', false);
            }
          }
          if (a.y <= ground(a.x)) { a.y = ground(a.x); MA.audio.bounce(); return endShot(0, '빗나감', '#e6ecff', true); }
          if (a.x > v.worldMax + 25 || a.x < -MARGIN - 5 || a.t > 12) { MA.audio.bounce(); return endShot(0, '멀리 날아갔어요', '#e6ecff', false); }
          if (i % 3 === 0) { a.trail.push({ x: a.x, y: a.y }); if (a.trail.length > 600) a.trail.shift(); }
        }
      }

      // 조준: 카메라(두 주먹) / 끌어당기기 / 키보드
      function aim(dt) {
        const S = MA.input.state, m = Math.min(E.W, E.H);
        if (S.mode === 'camera') {
          const A = S.hands.left, B = S.hands.right;
          if (A.visible && B.visible) {
            st.lostT = 0;
            const front = A.x > B.x ? A : B, back = front === A ? B : A;
            const dx = front.x - back.x, dy = front.y - back.y, dist = Math.hypot(dx, dy);
            // 힘 = 두 손 사이 거리 ÷ 어깨너비. 어깨너비 0.4배 이하면 0, 2.2배(팔을 쭉 펴고 끝까지 당김)면 최대
            const sw = S.shoulderW || m * 0.25;
            const pw = clamp((dist / sw - 0.4) / 1.8, 0, 1);
            const ang = clamp((Math.atan2(-dy, Math.max(1, dx)) * 180) / Math.PI, -5, 85);
            if (!st.drawing) {
              // 두 손 모두 '주먹'으로 확실히 보일 때(0.25초)만 활을 잡아요. 모르는 상태(null)는 안 쳐요
              st.armT = back.open === false && front.open === false ? (st.armT || 0) + dt : 0;
              if (st.armT > 0.25) {
                // 잡는 순간의 손 위치에서 시작 (지난번 힘이 남아 있지 않게)
                st.drawing = true; st.openT = 0; st.maxP = 0; st.hist = []; st.armT = 0;
                st.power = pw; st.angle = ang; MA.audio.tick();
              }
            } else {
              const k = 1 - Math.pow(0.002, dt);
              st.power = lerp(st.power, pw, k); st.angle = lerp(st.angle, ang, k);
              st.hist.push({ t: st.t, p: st.power, a: st.angle });
              while (st.hist.length && st.t - st.hist[0].t > 0.6) st.hist.shift();
              st.maxP = Math.max(st.maxP, st.power);
              st.openT = back.open === true ? st.openT + dt : 0;
              if (st.openT >= 0.1) {
                // 손을 펴는 동안 손이 흔들리니, 펴기 시작하기 조금 전 조준값으로 쏴요
                const old = st.hist.find((h) => h.t >= st.t - st.openT - 0.12) || st.hist[0];
                if (old && st.maxP >= 0.12 && old.p >= 0.08) return fire(old.p, old.a);
                st.drawing = false; st.openT = 0;   // 덜 당기고 손을 폈으면 발사하지 않고 다시 잡기
              }
            }
          } else { st.armT = 0; if (st.drawing) { st.lostT += dt; if (st.lostT > 0.6) st.drawing = false; } }
        }
        // 끌어당기기 (마우스·터치)
        if (ptr.down) {
          const dx = ptr.x0 - ptr.x, dy = ptr.y - ptr.y0, len = Math.hypot(dx, dy);
          if (len > 14) {
            st.ptrAim = true;
            st.power = clamp(len / (m * 0.45), 0, 1);
            st.angle = clamp((Math.atan2(dy, Math.max(1, dx)) * 180) / Math.PI, -5, 85);
          }
        }
        if (ptr.released) {
          ptr.released = false;
          if (st.ptrAim && st.power > 0.05) { st.ptrAim = false; return fire(st.power, st.angle); }
          st.ptrAim = false;
        }
        // 키보드
        if (kb.up) st.angle = clamp(st.angle + 40 * dt, -5, 85);
        if (kb.down) st.angle = clamp(st.angle - 40 * dt, -5, 85);
        if (kb.space) {
          if (!st.kbCharging) { st.kbCharging = true; st.kbPower = 0; st.kbDir = 1; }
          st.kbPower += (st.kbDir * dt) / 1.4;
          if (st.kbPower > 1) { st.kbPower = 1; st.kbDir = -1; }
          if (st.kbPower < 0) { st.kbPower = 0; st.kbDir = 1; }
          st.power = st.kbPower;
        }
        if (kb.spaceUp) {
          kb.spaceUp = false;
          if (st.kbCharging) { st.kbCharging = false; if (st.power > 0.03) return fire(st.power, st.angle); }
        }
        // 당기는 소리
        const step = Math.floor(st.power * 8);
        if ((st.drawing || st.ptrAim || st.kbCharging) && step > st.lastTickStep) MA.audio.tick();
        st.lastTickStep = step;
      }

      const total = () => st.scores.reduce((a, b) => a + b, 0);

      return {
        result: null,
        exit() { MA.input.setHands(false); },
        update(dt, running) {
          if (!running) { ptr.released = false; kb.spaceUp = false; return; }
          st.t += dt;
          for (const p of st.windParts) { p.x += (st.wind * 0.03 + Math.sign(st.wind || 1) * 0.004) * dt * p.l; if (p.x > 1.05) p.x -= 1.1; if (p.x < -0.05) p.x += 1.1; }
          for (const c of st.clouds) { c.x += st.wind * 0.004 * dt; if (c.x > 1.2) c.x -= 1.4; if (c.x < -0.2) c.x += 1.4; }

          if (st.phase === 'intro') {
            st.phaseT -= dt; ptr.released = false; kb.spaceUp = false;
            if (st.phaseT <= 0) st.phase = 'aim';
          } else if (st.phase === 'aim') aim(dt);
          else if (st.phase === 'flight') stepArrow(dt);
          else if (st.phase === 'settle') {
            st.phaseT -= dt; ptr.released = false; kb.spaceUp = false;
            if (st.phaseT <= 0) {
              if (st.arrowsLeft > 0) { st.phase = 'aim'; newWind(); }
              else {
                const sc = st.scores[st.stage];
                st.passed = sc >= SD().goal;
                if (sc > best.stages[st.stage]) best.stages[st.stage] = sc;
                st.phase = 'stageEnd'; st.phaseT = 3.2;
                if (st.passed) MA.audio.win(); else MA.audio.lose();
              }
            }
          } else if (st.phase === 'stageEnd') {
            st.phaseT -= dt; ptr.released = false; kb.spaceUp = false;
            if (st.phaseT <= 0) {
              const last = st.stage === STAGES.length - 1;
              if (st.passed && !last) startStage(st.stage + 1);
              else {
                const tot = total();
                if (tot > best.total) best.total = tot;
                saveBest(best);
                const parts = st.scores.slice(0, st.stage + 1).join(' / ');
                this.result = st.passed && last
                  ? { win: true, title: '활쏘기 마스터!', sub: `총점 ${tot}점  (단계별 ${parts})` }
                  : { win: false, title: `${st.stage + 1}단계에서 멈췄어요`, sub: `총점 ${tot}점  (단계별 ${parts}) · 목표 ${SD().goal}점` };
                st.phase = 'done';
              }
            }
          }
        },

        draw(g) {
          const { W, H } = E, t = E.time, v = view(), D = SD();
          // 하늘
          const sky = g.createLinearGradient(0, 0, 0, v.gy);
          sky.addColorStop(0, D.sky[0]); sky.addColorStop(1, D.sky[1]);
          g.fillStyle = sky; g.fillRect(0, 0, W, H);
          if (st.stage === 4) for (let i = 0; i < 40; i++) circle(g, (i * 97.3) % W, ((i * 53.7) % (H * 0.5)), 1.5, 'rgba(255,255,255,0.7)');
          for (const c of st.clouds) {
            const x = c.x * W, y = c.y * H, s = c.s * Math.min(W, H) * 0.04;
            g.globalAlpha = 0.85;
            for (const [dx, dy, r] of [[0, 0, 1], [0.9, 0.2, 0.75], [-0.9, 0.25, 0.7], [0.3, -0.45, 0.7]]) circle(g, x + dx * s, y + dy * s, r * s, '#fff');
          }
          g.globalAlpha = 1;
          // 먼 산
          g.fillStyle = 'rgba(80,100,140,0.35)';
          g.beginPath(); g.moveTo(0, v.gy);
          for (let x = 0; x <= W + 30; x += 30) g.lineTo(x, v.gy - H * 0.16 - Math.abs(Math.sin(x * 0.006 + st.stage)) * H * 0.12);
          g.lineTo(W, v.gy); g.closePath(); g.fill();
          // 바람 줄
          g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 2; g.lineCap = 'round';
          if (Math.abs(st.wind) >= 0.5) for (const p of st.windParts) {
            const x = p.x * W, y = p.y * H + 20, L = Math.abs(st.wind) * 6 * p.l;
            g.beginPath(); g.moveTo(x, y); g.lineTo(x - Math.sign(st.wind) * L, y); g.stroke();
          }
          // 땅
          g.beginPath(); g.moveTo(0, H);
          for (let x = -MARGIN; x <= v.worldMax + 1; x += 1) g.lineTo(v.sx(x), v.sy(ground(x)));
          g.lineTo(W, v.sy(ground(v.worldMax))); g.lineTo(W, H); g.closePath();
          g.fillStyle = '#7cc66a'; g.fill();
          g.lineWidth = 6; g.strokeStyle = '#5aa84c'; g.stroke();
          // 거리 눈금
          for (let x = 10; x < v.worldMax; x += 10) {
            const sx = v.sx(x), sy = v.sy(ground(x));
            g.fillStyle = 'rgba(255,255,255,0.7)'; g.fillRect(sx - 1, sy, 2, 10);
            text(g, `${x}m`, sx, Math.min(H - 12, sy + 24), 13, 'rgba(255,255,255,0.9)', { stroke: 'rgba(0,0,0,0.35)', strokeWidth: 3 });
          }
          // 바람 깃발 (내 옆)
          const fx = v.sx(-4), fy = v.sy(0);
          g.strokeStyle = '#6b5a4a'; g.lineWidth = 3;
          g.beginPath(); g.moveTo(fx, fy); g.lineTo(fx, fy - v.hgt * 1.1); g.stroke();
          const fl = clamp(Math.abs(st.wind) / 7.5, 0.15, 1) * v.hgt * 0.5, dir = Math.sign(st.wind) || 1;
          g.fillStyle = '#ffd166';
          g.beginPath(); g.moveTo(fx, fy - v.hgt * 1.1);
          g.quadraticCurveTo(fx + dir * fl * 0.5, fy - v.hgt * 1.1 + Math.sin(t * 8) * 5, fx + dir * fl, fy - v.hgt * 1.02);
          g.lineTo(fx, fy - v.hgt * 0.92); g.closePath(); g.fill();

          // 과녁·적군·풍선
          for (const it of st.items) {
            if (!it.alive) continue;
            const c = itemPos(it);
            if (it.t === 'board') drawBoard(g, v.sx(c.x), v.sy(c.y), it.R * v.ppm, v.sy(ground(c.x - it.R * 0.7)), v.sy(ground(c.x + it.R * 0.7)));
            else if (it.t === 'slime') drawSlime(g, v.sx(c.x), v.sy(ground(c.x)), it.w * v.ppm, it.h * v.ppm, t, it.ph);
            else drawBalloon(g, v.sx(c.x), v.sy(c.y), it.r * v.ppm, t, it.ph);
            // 거리 보너스 표시
            const bon = distBonus(c.x);
            if (bon > 0) {
              const top = it.t === 'board' ? c.y + it.R : it.t === 'slime' ? ground(c.x) + it.h * 1.2 : c.y + it.r * 1.1;
              text(g, `+${bon}`, v.sx(c.x), v.sy(top) - 14, Math.max(14, Math.min(22, v.ppm * 1.8)), '#ffd166', { stroke: '#1b2140', strokeWidth: 4 });
            }
          }
          for (const s of st.stuck) drawArrowShape(g, v.sx(s.x), v.sy(s.y), -s.ang, v.hgt * 0.3);
          // 지난번 화살 길 (점선)
          if (st.lastTrail) {
            g.fillStyle = 'rgba(255,255,255,0.55)';
            st.lastTrail.forEach((p, i) => { if (i % 3 === 0) circle(g, v.sx(p.x), v.sy(p.y), 2.2); });
          }
          // 조준 안내선 (처음 조금만, 바람 없이)
          const aiming = st.phase === 'aim';
          if (aiming) {
            const a = (st.angle * Math.PI) / 180, sp = speedOf(st.power);
            const bx = v.sx(0) + Math.cos(a) * v.hgt * 0.34 + v.hgt * 0.03, by = v.sy(0) - v.hgt * 0.6 - Math.sin(a) * v.hgt * 0.34;
            const x0 = bx / v.ppm - MARGIN, y0 = (v.gy - by) / v.ppm;
            g.fillStyle = '#ffffff';
            for (let tt = 0.05; tt < D.guide; tt += 0.05) {
              const x = x0 + sp * Math.cos(a) * tt, y = y0 + sp * Math.sin(a) * tt - 0.5 * G * tt * tt;
              g.globalAlpha = 1 - tt / D.guide; circle(g, v.sx(x), v.sy(y), 3.2);
            }
            g.globalAlpha = 1;
          }
          drawArcher(g, v.sx(0), v.sy(0), v.hgt, st.angle, aiming ? st.power : 0, aiming, t);
          // 날아가는 화살
          if (st.arrow) {
            const a = st.arrow;
            g.fillStyle = 'rgba(255,255,255,0.8)';
            a.trail.forEach((p, i) => { if (i % 2 === 0) circle(g, v.sx(p.x), v.sy(p.y), 1.8); });
            const ax = v.sx(a.x), ay = v.sy(a.y);
            if (ay < 0) { text(g, '▲', clamp(ax, 20, W - 20), 22, 26, '#fff', { stroke: '#1b2140', strokeWidth: 5 }); text(g, `${Math.round(a.y)}m`, clamp(ax, 30, W - 30), 48, 16, '#fff', { stroke: '#1b2140', strokeWidth: 4 }); }
            else drawArrowShape(g, ax, ay, Math.atan2(-a.vy, a.vx), v.hgt * 0.35);
          }

          // ── 손 표시 (카메라 모드)
          const S = MA.input.state;
          if (S.mode === 'camera' && aiming) {
            const A = S.hands.left, B = S.hands.right;
            const front = A.x > B.x ? A : B;
            for (const h of [A, B]) {
              if (!h.visible) continue;
              g.globalAlpha = 0.85;
              circle(g, h.x, h.y, 30, h === front ? 'rgba(91,111,214,0.75)' : 'rgba(255,183,3,0.8)');
              g.globalAlpha = 1;
              text(g, h.open === true ? '✋' : h.open === false ? '✊' : '?', h.x, h.y + 2, 30, '#fff');
              text(g, h === front ? '앞손' : '뒷손', h.x, h.y + 46, 16, '#fff', { stroke: '#1b2140', strokeWidth: 4 });
            }
            if (st.drawing && A.visible && B.visible) {
              g.setLineDash([8, 8]); g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 3;
              g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(B.x, B.y); g.stroke(); g.setLineDash([]);
            }
          }
          if (st.ptrAim && ptr.down) {
            g.setLineDash([6, 6]); g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 3;
            g.beginPath(); g.moveTo(ptr.x0, ptr.y0); g.lineTo(ptr.x, ptr.y); g.stroke(); g.setLineDash([]);
            circle(g, ptr.x0, ptr.y0, 6, '#fff');
          }

          // ── 정보판 (화면 크기에 맞춰 크기 조절)
          const u = clamp(Math.min(W / 1150, H / 650), 0.55, 1.2), Wv = W / u, Hv = H / u;
          g.save(); g.scale(u, u);
          // 바람 (가운데 위)
          roundRect(g, Wv / 2 - 150, 14, 300, 66, 18); g.fillStyle = 'rgba(27,33,64,0.75)'; g.fill();
          text(g, '바람', Wv / 2 - 110, 47, 22, '#c9d4f0');
          roundRect(g, Wv / 2 - 70, 40, 160, 14, 7); g.fillStyle = 'rgba(255,255,255,0.15)'; g.fill();
          g.fillStyle = '#fff'; g.fillRect(Wv / 2 + 9, 36, 2, 22);
          const wl = (st.wind / 7.5) * 78, wc = Math.abs(st.wind) > 5 ? '#ff6b6b' : Math.abs(st.wind) > 2.5 ? '#ffd166' : '#7df9c1';
          if (Math.abs(wl) > 1) {
            roundRect(g, Math.min(Wv / 2 + 10, Wv / 2 + 10 + wl), 41, Math.abs(wl), 12, 6); g.fillStyle = wc; g.fill();
            text(g, st.wind > 0 ? '▶' : '◀', Wv / 2 + 10 + wl + Math.sign(wl) * 10, 47, 18, wc);
          }
          text(g, st.wind === 0 ? '없음' : `${st.wind > 0 ? '→' : '←'} ${Math.abs(st.wind).toFixed(1)}`, Wv / 2 + 115, 47, 20, '#fff');
          // 단계 정보 (왼쪽 위, 메뉴 버튼 아래)
          roundRect(g, 16, 80, 250, 132, 18); g.fillStyle = 'rgba(27,33,64,0.75)'; g.fill();
          text(g, `${st.stage + 1}단계 · ${D.name}`, 141, 104, 20, '#ffd166');
          text(g, `${st.scores[st.stage]}`, 100, 146, 46, '#fff');
          text(g, `/ 목표 ${D.goal}점`, 186, 152, 19, '#c9d4f0');
          for (let i = 0; i < D.arrows; i++) {
            const left = i < st.arrowsLeft + (st.phase === 'flight' ? 0 : 0);
            g.globalAlpha = left ? 1 : 0.25;
            drawArrowShape(g, 40 + i * 27, 192, -Math.PI / 2, 26);
          }
          g.globalAlpha = 1;
          // 단계별 점수표 (오른쪽 위)
          const tx = Wv - 236;
          roundRect(g, tx, 14, 220, 52 + STAGES.length * 30 + 34, 18); g.fillStyle = 'rgba(27,33,64,0.75)'; g.fill();
          text(g, '단계별 점수', tx + 110, 38, 20, '#fff');
          text(g, '최고', tx + 180, 38, 14, '#c9d4f0');
          STAGES.forEach((s, i) => {
            const y = 70 + i * 30, cur = i === st.stage;
            if (cur) { roundRect(g, tx + 8, y - 13, 204, 26, 10); g.fillStyle = 'rgba(255,209,102,0.25)'; g.fill(); }
            const done = i < st.stage || (i === st.stage && (st.phase === 'stageEnd' || st.phase === 'done'));
            text(g, `${i + 1}단계`, tx + 42, y, 17, i > st.stage ? 'rgba(255,255,255,0.4)' : '#fff');
            const mark = done ? (st.scores[i] >= s.goal ? ' ✓' : ' ✗') : '';
            text(g, i > st.stage ? '-' : `${st.scores[i]}${mark}`, tx + 112, y, 19, cur ? '#ffd166' : '#fff');
            text(g, `${best.stages[i] || 0}`, tx + 180, y, 15, '#c9d4f0');
          });
          const ty = 70 + STAGES.length * 30;
          text(g, `총점 ${total()}  ·  최고 ${best.total}`, tx + 110, ty + 4, 17, '#7df9c1');
          // 각도·힘 (왼쪽 아래)
          roundRect(g, 16, Hv - 74, 290, 58, 16); g.fillStyle = 'rgba(27,33,64,0.75)'; g.fill();
          text(g, `각도 ${Math.round(st.angle)}°`, 76, Hv - 45, 22, '#fff');
          text(g, '힘', 150, Hv - 45, 20, '#c9d4f0');
          roundRect(g, 168, Hv - 54, 124, 18, 9); g.fillStyle = 'rgba(255,255,255,0.15)'; g.fill();
          if (st.power > 0.02) {
            const gr = g.createLinearGradient(168, 0, 292, 0);
            gr.addColorStop(0, '#7df9c1'); gr.addColorStop(0.6, '#ffd166'); gr.addColorStop(1, '#ff6b6b');
            roundRect(g, 168, Hv - 54, 124 * st.power, 18, 9); g.fillStyle = gr; g.fill();
          }
          g.restore();

          // ── 안내 문구
          let tip = '';
          if (st.phase === 'aim') {
            if (S.mode === 'camera') {
              if (S.handModel === 'loading') tip = '손 모양 인식 준비 중…';
              else if (!st.drawing) tip = '두 주먹을 쥐고 활을 잡아요 ✊ ✊';
              else if (st.power < 0.12) tip = '뒤쪽 주먹을 뒤로 쭉 당겨요!';
              else tip = '손을 쫙 펴면 발사! ✋';
            } else tip = E.touch ? '화면을 뒤로 끌었다가 놓으면 발사!' : '화면을 뒤로 끌었다 놓으면 발사 · ↑↓ 각도, 스페이스 꾹→떼기';
          }
          const topPrev = E.scene && E.scene.previewPos === 'top' && E.showPreview && E.previewRect;
          const tipY = topPrev ? H * 0.94 : H * 0.2;
          if (tip) text(g, tip, W / 2, tipY, Math.min(W * 0.04, 34, (W * 0.9) / (tip.length * 0.95)), '#fff', { stroke: '#1b2140', strokeWidth: 8 });
          if (st.phase === 'intro') {
            text(g, `${st.stage + 1}단계 · ${D.name}`, W / 2, topPrev ? H * 0.55 : H * 0.36, Math.min(W * 0.08, 70), '#ffd166', { stroke: '#1b2140', strokeWidth: 12 });
            text(g, `화살 ${D.arrows}개로 ${D.goal}점 넘기기!  바람 최대 ${D.wind}`, W / 2, topPrev ? H * 0.66 : H * 0.47, Math.min(W * 0.035, 32), '#fff', { stroke: '#1b2140', strokeWidth: 7 });
          }
          if (st.phase === 'stageEnd') {
            g.fillStyle = 'rgba(10,16,40,0.45)'; g.fillRect(0, 0, W, H);
            const sc = st.scores[st.stage];
            text(g, st.passed ? `${st.stage + 1}단계 통과!` : '아쉬워요!', W / 2, topPrev ? H * 0.52 : H * 0.36, Math.min(W * 0.09, 80), st.passed ? '#7df9c1' : '#ff8fab', { stroke: '#1b2140', strokeWidth: 12 });
            text(g, `이번 단계 ${sc}점 / 목표 ${D.goal}점`, W / 2, topPrev ? H * 0.64 : H * 0.48, Math.min(W * 0.045, 38), '#fff', { stroke: '#1b2140', strokeWidth: 7 });
            if (st.passed && st.stage < STAGES.length - 1) text(g, `다음: ${st.stage + 2}단계 ${STAGES[st.stage + 1].name}`, W / 2, topPrev ? H * 0.74 : H * 0.57, Math.min(W * 0.035, 28), '#ffd166', { stroke: '#1b2140', strokeWidth: 6 });
          }
        },
      };
    },
  });
})();
