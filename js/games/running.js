// 사계절 달리기: 제자리에서 팔을 앞뒤로 힘차게 흔들면 앞으로 달려요.
// 빨리 흔들수록 경치가 빨리 다가오고, 봄 → 여름 → 가을 → 겨울 길을 지나가요.
// 카메라가 없으면 ←/→(또는 F/J) 키를 번갈아 누르면 달려요.
(() => {
  const U = MA.util, { clamp, lerp, text, roundRect, circle, ellipse } = U;
  const MAX_V = 6.5;          // 최고 속도 m/s (약 23 km/h)
  const SEASON_M = 300;       // 계절 하나의 길이(m)
  const FAR = 140;            // 보이는 가장 먼 거리(m)
  const CAM_H = 1.6;          // 눈 높이(m)
  const ROAD_W = 3.2;         // 길 반폭(m)

  // ───── 키보드 대체 입력 ─────
  const keyIn = { taps: 0, last: '' };
  window.addEventListener('keydown', (e) => {
    if (e.repeat || !['ArrowLeft', 'ArrowRight', 'KeyF', 'KeyJ'].includes(e.code)) return;
    const side = e.code === 'ArrowLeft' || e.code === 'KeyF' ? 'L' : 'R';
    if (side !== keyIn.last) keyIn.taps++;
    keyIn.last = side;
  });

  // ───── 계절 ─────
  const SEASONS = [
    { name: '봄', icon: '🌸', msg: '봄이 왔어요! 벚꽃 길',
      skyTop: '#7cc4ff', skyBot: '#e3f3ff', grassA: '#9ad86e', grassB: '#8ccc62', road: '#8a8f99', mount: '#9fc7a8', snowCap: false, sun: '#fff3b0' },
    { name: '여름', icon: '🌻', msg: '여름! 쨍쨍 초록 길',
      skyTop: '#2f8cff', skyBot: '#bde4ff', grassA: '#4dbb4a', grassB: '#43ad41', road: '#7f848e', mount: '#4f9a63', snowCap: false, sun: '#fff08a' },
    { name: '가을', icon: '🍁', msg: '가을! 알록달록 단풍 길',
      skyTop: '#f7a76c', skyBot: '#ffe2b8', grassA: '#d5a54a', grassB: '#c99a40', road: '#857d78', mount: '#b8734a', snowCap: false, sun: '#ffd27a' },
    { name: '겨울', icon: '⛄', msg: '겨울! 하얀 눈길',
      skyTop: '#9bb3cf', skyBot: '#e8eef6', grassA: '#f4f7fb', grassB: '#e6ecf4', road: '#a3a9b3', mount: '#8a9bb3', snowCap: true, sun: '#ffffff' },
  ];
  const seasonAt = (w) => ((Math.floor(w / SEASON_M) % 4) + 4) % 4;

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
    g.globalAlpha = 0.25; circle(g, x - h * 0.08, y - h * 0.82, r * 0.45, '#fff'); g.globalAlpha = 1;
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
    if (cols[2]) for (let i = 0; i < 5; i++) circle(g, x + (hash(i + x) - 0.5) * h, y - h * (0.3 + hash(i * 3 + y) * 0.4), h * 0.07, cols[2]);
  }
  function milestone(g, x, y, h, km) {
    g.fillStyle = '#6b7a99'; g.fillRect(x - h * 0.03, y - h, h * 0.06, h);
    roundRect(g, x - h * 0.42, y - h * 1.25, h * 0.84, h * 0.4, h * 0.08); g.fillStyle = '#2f9e75'; g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = Math.max(1, h * 0.03); g.stroke();
    if (h > 18) text(g, `${km}km`, x, y - h * 1.05, h * 0.22, '#fff');
  }

  // 길가 물건 하나를 계절에 맞게 그리기
  function drawThing(g, kind, season, x, y, px, k) {
    if (kind === 'sign') return milestone(g, x, y, px * 2.2, k);
    if (season === 0) { // 봄
      if (kind === 'small') bush(g, x, y, px * 0.9, ['#7cc66a', '#8fd17a', '#ffd1dc']);
      else blobTree(g, x, y, px * 5, ['#ffb7c5', '#ffc9d6', '#ff9fb8', '#fff0f4'], k);
    } else if (season === 1) { // 여름
      if (kind === 'small') sunflower(g, x, y, px * 1.6);
      else blobTree(g, x, y, px * 5.5, ['#2e9e4f', '#3fb25e', '#57c26b'], k);
    } else if (season === 2) { // 가을
      if (kind === 'small') bush(g, x, y, px * 0.9, ['#c9732e', '#e09040', '#ffd166']);
      else blobTree(g, x, y, px * 5, ['#e63946', '#f4a261', '#e85d2a', '#ffb703'], k);
    } else { // 겨울
      if (kind === 'small') snowman(g, x, y, px * 1.4);
      else pine(g, x, y, px * 5.5);
    }
  }

  MA.engine.registerGame({
    id: 'running',
    title: '사계절 달리기',
    desc: '팔을 흔들어 경치 속을 달려요',
    howTo: '제자리에서 팔을 앞뒤로 힘차게 흔들어요! 빨리 흔들면 빨리 달려요',
    color: '#ffb703',
    drawIcon(g, x, y, s, t) {
      const hz = y - s * 0.05;
      g.save();
      roundRect(g, x - s * 0.5, y - s * 0.45, s, s * 0.9, s * 0.12); g.clip();
      g.fillStyle = '#9fd8ff'; g.fillRect(x - s * 0.5, y - s * 0.45, s, s * 0.45);
      g.fillStyle = '#8fd17a'; g.fillRect(x - s * 0.5, hz, s, s * 0.6);
      g.beginPath(); g.moveTo(x - s * 0.04, hz); g.lineTo(x + s * 0.04, hz); g.lineTo(x + s * 0.32, y + s * 0.45); g.lineTo(x - s * 0.32, y + s * 0.45); g.closePath();
      g.fillStyle = '#8a8f99'; g.fill();
      const m = (t * 0.8) % 1;
      g.fillStyle = '#fff';
      for (let i = 0; i < 3; i++) { const p = ((i / 3 + m) % 1); const yy = hz + p * p * s * 0.5; g.fillRect(x - s * 0.01 * (1 + p * 3), yy, s * 0.02 * (1 + p * 3), s * 0.05 * p + 1); }
      g.restore();
      blobTree(g, x - s * 0.33, y + s * 0.2, s * 0.5, ['#ffb7c5', '#ff9fb8'], 0);
      blobTree(g, x + s * 0.33, y + s * 0.2, s * 0.5, ['#e63946', '#f4a261'], 1);
    },

    create(E) {
      const st = {
        t: 0, d: 0, v: 0, power: 0, phase: 0, best: 0,
        headVy: 0, prevHeadY: null, tapRate: 0, tapsSeen: keyIn.taps, lazyT: 0,
        season: 0, banner: 2.8, parts: [],
      };

      function readInput(dt) {
        const S = MA.input.state, L = S.hands.left, R = S.hands.right, h = S.head, H = E.H;
        const dts = Math.max(dt, 1 / 120);
        if (h.visible) {
          if (st.prevHeadY == null) st.prevHeadY = h.y;
          st.headVy = lerp(st.headVy, (h.y - st.prevHeadY) / dts, 0.5);
          st.prevHeadY = h.y;
        } else st.headVy *= 0.8;
        // 팔 흔들기: 손이 위아래로 움직이는 빠르기 (+ 몸이 들썩이는 것도 조금)
        let pump = 0;
        if (L.visible) pump += Math.abs(L.vy) * 0.85 + Math.abs(L.vx) * 0.15;
        if (R.visible) pump += Math.abs(R.vy) * 0.85 + Math.abs(R.vx) * 0.15;
        pump += Math.abs(st.headVy) * 1.2;
        let raw = Math.max(0, pump / H - 0.18) / 1.6;
        const newTaps = keyIn.taps - st.tapsSeen; st.tapsSeen = keyIn.taps;
        st.tapRate = lerp(st.tapRate, newTaps / dts, 1 - Math.pow(0.15, dt));
        raw = Math.max(raw, st.tapRate / 8);
        const target = clamp(raw, 0, 1);
        st.power = lerp(st.power, target, 1 - Math.pow(target > st.power ? 0.05 : 0.3, dt));
      }

      // 계절에 맞는 날씨 알갱이 (꽃잎·햇살·낙엽·눈)
      function spawnPart(any) {
        const W = E.W, H = E.H;
        return {
          x: Math.random() * W, y: any ? Math.random() * H : -20 - Math.random() * H * 0.3,
          s: 0.6 + Math.random() * 0.9, rot: Math.random() * 6, spin: (Math.random() - 0.5) * 4, sway: Math.random() * 6,
        };
      }
      for (let i = 0; i < 70; i++) st.parts.push(spawnPart(true));

      return {
        result: null,
        update(dt, running) {
          readInput(dt);
          if (running) st.t += dt;
          const tv = running ? MAX_V * Math.pow(st.power, 0.8) : 0;
          st.v = tv > st.v ? Math.min(tv, st.v + 4 * dt) : Math.max(tv, st.v - 2.5 * dt);
          st.d += st.v * dt;
          st.best = Math.max(st.best, st.v);
          const before = st.phase;
          st.phase += dt * (st.v * 1.6 + (st.v > 0.2 ? 3 : 0));
          if (Math.floor(before / Math.PI) !== Math.floor(st.phase / Math.PI) && st.v > 0.8) MA.audio.tick();
          st.lazyT = running && st.power < 0.12 ? st.lazyT + dt : 0;

          const s = seasonAt(st.d);
          if (s !== st.season) { st.season = s; st.banner = 2.8; MA.audio.point(); }
          if (st.banner > 0) st.banner -= dt;

          // 알갱이: 화면 가운데(멀리)에서 바깥쪽(가까이)으로 → 달리는 느낌
          const W = E.W, H = E.H, cx = W / 2, cy = H * 0.42, sp = st.v / MAX_V;
          for (const p of st.parts) {
            const fall = st.season === 3 ? 70 : st.season === 1 ? 0 : 55;
            p.x += ((p.x - cx) * sp * 1.4 + Math.sin(st.t * 2 + p.sway) * 25) * dt;
            p.y += (fall * p.s + (p.y - cy) * sp * 1.4) * dt;
            p.rot += p.spin * dt;
            if (p.y > H + 30 || p.x < -40 || p.x > W + 40) {
              Object.assign(p, spawnPart(false));
              if (sp > 0.25 && Math.random() < 0.6) { p.x = cx + (Math.random() - 0.5) * W * 0.5; p.y = cy + (Math.random() - 0.5) * H * 0.3; p.s *= 0.5; }
            }
          }
        },

        draw(g) {
          const { W, H } = E, t = E.time;
          const bob = Math.sin(st.phase * 2) * Math.min(1, st.v / 3) * H * 0.008;
          const hz = H * 0.42 + bob;              // 지평선
          const D = H * 0.9;                       // 초점 거리(px)
          const curve = Math.sin(st.d / 140) * 0.0028 + Math.sin(st.d / 57) * 0.0012;   // 길 굽이
          const xOff = (z) => curve * z * z;       // 멀수록 옆으로 휘어짐

          // 하늘: 지금 계절 → 다음 계절로 서서히
          const f = (st.d % SEASON_M) / SEASON_M, cur = SEASONS[seasonAt(st.d)], nxt = SEASONS[seasonAt(st.d + SEASON_M)];
          const bt = clamp((f - 0.85) / 0.15, 0, 1);
          const sky = g.createLinearGradient(0, 0, 0, hz);
          sky.addColorStop(0, mix(cur.skyTop, nxt.skyTop, bt)); sky.addColorStop(1, mix(cur.skyBot, nxt.skyBot, bt));
          g.fillStyle = sky; g.fillRect(0, 0, W, hz + 2);
          const sunX = W * 0.78 - curve * W * 60;
          g.globalAlpha = 0.35; circle(g, sunX, H * 0.13, Math.min(W, H) * 0.09, mix(cur.sun, nxt.sun, bt)); g.globalAlpha = 1;
          circle(g, sunX, H * 0.13, Math.min(W, H) * 0.055, mix(cur.sun, nxt.sun, bt));
          // 구름
          for (let i = 0; i < 5; i++) {
            const span = W + 300, x = ((((i * 330 + t * 8 - curve * W * 80) % span) + span) % span) - 150, y = H * (0.07 + (i % 3) * 0.06);
            g.globalAlpha = 0.8;
            for (const [dx, dy, r] of [[0, 0, 30], [28, 5, 22], [-28, 7, 20], [10, -12, 20]]) circle(g, x + dx, y + dy, r, '#fff');
          }
          g.globalAlpha = 1;
          // 먼 산
          const shift = -curve * W * 120;
          const mcol = mix(cur.mount, nxt.mount, bt);
          for (let layer = 0; layer < 2; layer++) {
            g.beginPath(); g.moveTo(0, hz);
            const peaks = [];
            for (let x = -60; x <= W + 60; x += 30) {
              const k = (x - shift * (0.5 + layer * 0.5)) / W;
              const y = hz - H * (0.06 + layer * -0.02) - Math.abs(Math.sin(k * 7 + layer * 2)) * H * (0.09 - layer * 0.03) - Math.sin(k * 17) * H * 0.012;
              g.lineTo(x, y); peaks.push([x, y]);
            }
            g.lineTo(W + 60, hz); g.closePath();
            g.fillStyle = layer ? mcol : mix(mcol, '#ffffff', 0.35); g.fill();
            if ((cur.snowCap && bt < 0.5) || (nxt.snowCap && bt >= 0.5)) {
              g.fillStyle = 'rgba(255,255,255,0.9)';
              for (const [x, y] of peaks) if (y < hz - H * (0.12 - layer * 0.03)) { g.beginPath(); g.arc(x, y + 4, 10, Math.PI, 0); g.fill(); }
            }
          }

          // 땅과 길: 멀리서 가까이로 띠를 그려요. 띠 색은 그 자리의 계절 → 다음 계절이 다가오는 게 보여요
          const ZN = 1.2, skyFogCol = mix(cur.skyBot, nxt.skyBot, bt);
          let prev = null;
          const zs = [];
          for (let z = FAR; z >= ZN; z -= z > 40 ? 3 : z > 12 ? 1.5 : 0.6) zs.push(z);
          zs.push(ZN);
          for (const z of zs) {
            const sc = D / z, y = hz + CAM_H * sc, cxp = W / 2 + xOff(z) * sc, rw = ROAD_W * sc;
            if (prev) {
              const w = st.d + z, S = SEASONS[seasonAt(w)];
              const stripe = Math.floor(w / 3) % 2 === 0;
              const fog = clamp((z - 60) / (FAR - 60), 0, 1) * 0.55;
              const fogged = (c) => (fog > 0 ? mix(c, skyFogCol, fog) : c);
              g.fillStyle = fogged(stripe ? S.grassA : S.grassB);
              g.fillRect(0, prev.y, W, y - prev.y + 1);
              // 길
              const quad = (w1, w2, col) => {
                g.beginPath(); g.moveTo(prev.cx - w1 * prev.sc, prev.y); g.lineTo(prev.cx + w1 * prev.sc, prev.y);
                g.lineTo(cxp + w2 * sc, y + 1); g.lineTo(cxp - w2 * sc, y + 1); g.closePath(); g.fillStyle = col; g.fill();
              };
              quad(ROAD_W * 1.12, ROAD_W * 1.12, fogged(stripe ? '#e9ecf5' : '#e63946'));
              quad(ROAD_W, ROAD_W, fogged(stripe ? S.road : mix(S.road, '#000000', 0.06)));
              if (Math.floor(w / 4) % 2 === 0) quad(0.08, 0.08, fogged('#ffffff'));
            }
            prev = { y, cx: cxp, sc };
          }

          // 길가 물건: 4m마다 양옆에. 먼 것부터 그려요
          const items = [];
          const first = Math.floor((st.d + ZN) / 4), last = Math.floor((st.d + FAR * 0.85) / 4);
          for (let k = first; k <= last; k++) {
            const w = k * 4, z = w - st.d;
            if (z < 1.4) continue;
            for (const side of [-1, 1]) {
              const hk = hash(k * 2 + (side > 0 ? 1 : 0));
              if (hk < 0.25) continue;
              const small = hk < 0.45;
              const lat = side * (ROAD_W + (small ? 1.2 : 2.4) + hash(k * 7 + side) * (small ? 1 : 5));
              items.push({ z, lat, kind: small ? 'small' : 'tree', season: seasonAt(w), k: hk });
            }
            if (k % 50 === 0 && k > 0) items.push({ z, lat: ROAD_W + 0.8, kind: 'sign', season: 0, k: (w / 1000).toFixed(1) });
          }
          items.sort((a, b) => b.z - a.z);
          for (const it of items) {
            const sc = D / it.z, x = W / 2 + (xOff(it.z) + it.lat) * sc, y = hz + CAM_H * sc;
            if (x < -W * 0.6 || x > W * 1.6) continue;
            g.globalAlpha = clamp((FAR * 0.85 - it.z) / 25, 0, 1);
            drawThing(g, it.kind, it.season, x, y, sc, it.k);
          }
          g.globalAlpha = 1;

          // 날씨 알갱이
          const ps = seasonAt(st.d);
          for (const p of st.parts) {
            const r = Math.min(W, H) * 0.008 * p.s;
            g.save(); g.translate(p.x, p.y); g.rotate(p.rot);
            if (ps === 0) { ellipse(g, 0, 0, r * 1.4, r * 0.8, '#ffc0d0'); }
            else if (ps === 1) { g.globalAlpha = 0.35; circle(g, 0, 0, r * 0.6, '#fffbd0'); }
            else if (ps === 2) { ellipse(g, 0, 0, r * 1.6, r * 0.9, p.s > 1 ? '#e85d2a' : '#f4a261'); }
            else { circle(g, 0, 0, r * 0.9, '#ffffff'); }
            g.restore();
          }
          g.globalAlpha = 1;

          // 속도선 (빠를 때)
          const sp = st.v / MAX_V;
          if (sp > 0.5) {
            g.strokeStyle = `rgba(255,255,255,${(sp - 0.5) * 0.5})`; g.lineWidth = 2;
            for (let i = 0; i < 14; i++) {
              const a = hash(i + Math.floor(t * 12)) * Math.PI * 2, r0 = Math.min(W, H) * 0.45, r1 = r0 + Math.min(W, H) * 0.25 * sp;
              g.beginPath(); g.moveTo(W / 2 + Math.cos(a) * r0, hz + Math.sin(a) * r0); g.lineTo(W / 2 + Math.cos(a) * r1, hz + Math.sin(a) * r1); g.stroke();
            }
          }

          // ── 정보판
          const kmh = st.v * 3.6;
          const pw = Math.min(250, W * 0.3), ph = 150, px = 20, py = 84;
          roundRect(g, px, py, pw, ph, 18); g.fillStyle = 'rgba(27,33,64,0.7)'; g.fill();
          text(g, kmh.toFixed(1), px + pw * 0.42, py + 52, 58, '#ffd166', { align: 'center' });
          text(g, 'km/h', px + pw * 0.82, py + 62, 22, '#fff');
          text(g, `달린 거리 ${(st.d / 1000).toFixed(2)} km`, px + pw / 2, py + 102, 22, '#fff');
          const mm = Math.floor(st.t / 60), ss = Math.floor(st.t % 60);
          text(g, `시간 ${mm}:${String(ss).padStart(2, '0')}  ·  최고 ${(st.best * 3.6).toFixed(0)}`, px + pw / 2, py + 132, 17, '#c9d4f0');
          // 속도 막대
          const bw = pw - 24;
          roundRect(g, px + 12, py + ph + 10, bw, 14, 7); g.fillStyle = 'rgba(27,33,64,0.6)'; g.fill();
          if (sp > 0.02) {
            const gr = g.createLinearGradient(px + 12, 0, px + 12 + bw, 0);
            gr.addColorStop(0, '#7df9c1'); gr.addColorStop(0.6, '#ffd166'); gr.addColorStop(1, '#ff6b6b');
            roundRect(g, px + 12, py + ph + 10, bw * sp, 14, 7); g.fillStyle = gr; g.fill();
          }
          // 지금 계절 & 다음 계절까지
          const toNext = SEASON_M - (st.d % SEASON_M);
          const tag = `${cur.icon} ${cur.name}  ·  ${nxt.name}까지 ${Math.ceil(toNext)}m`;
          g.font = U.font(22);
          const tw = g.measureText(tag).width + 36;
          roundRect(g, W / 2 - tw / 2, 18, tw, 46, 23); g.fillStyle = 'rgba(27,33,64,0.7)'; g.fill();
          text(g, tag, W / 2, 41, 22, '#fff');

          // 계절 바뀜 알림
          if (st.banner > 0) {
            const a = Math.min(1, st.banner / 0.5, (2.8 - st.banner) / 0.3);
            g.globalAlpha = clamp(a, 0, 1);
            text(g, `${cur.icon} ${cur.msg}`, W / 2, H * 0.24, Math.min(W * 0.07, 60), '#fff', { stroke: '#1b2140', strokeWidth: 10 });
            g.globalAlpha = 1;
          }
          if (st.lazyT > 1.5) {
            text(g, '팔을 앞뒤로 힘차게 흔들어요!', W / 2, H * 0.34, Math.min(W * 0.055, 46), '#ffd166', { stroke: '#1b2140', strokeWidth: 9 });
          }
          if (MA.input.state.mode === 'mouse') {
            text(g, '←/→ 키를 번갈아 눌러도 달려요', W / 2, MA.input.state.status ? H - 90 : H - 22, 18, '#fff', { stroke: '#1b2140', strokeWidth: 5 });
          }
        },
      };
    },
  });
})();
