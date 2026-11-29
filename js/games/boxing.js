// 권투: 곰돌이 챔프의 얼굴을 펀치! 상대 펀치는 몸을 옆으로 기울여 피하거나, 두 손을 얼굴 앞에 모아 막아요.
(() => {
  const U = MA.util, { clamp, lerp, rand, dist, text, roundRect, circle, ellipse } = U;
  const ROUND_TIME = 60;

  // 권투 글러브: 손목→손가락 방향(angle)으로 그려요
  function drawGlove(g, x, y, r, angle, color, mirror, glow = 0) {
    g.save();
    g.translate(x, y);
    g.rotate(angle + Math.PI / 2);
    if (mirror) g.scale(-1, 1);
    if (glow > 0) { g.globalAlpha = glow * 0.5; circle(g, 0, 0, r * 1.5, '#fff6a8'); g.globalAlpha = 1; }
    const dark = 'rgba(0,0,0,0.28)';
    // 손목 밴드
    roundRect(g, -r * 0.58, r * 0.55, r * 1.16, r * 0.62, r * 0.2);
    g.fillStyle = '#f4f4f8'; g.fill(); g.lineWidth = r * 0.06; g.strokeStyle = dark; g.stroke();
    g.fillStyle = color; g.fillRect(-r * 0.58, r * 0.78, r * 1.16, r * 0.14);
    // 주먹
    ellipse(g, 0, -r * 0.05, r * 0.95, r * 1.0, color); g.strokeStyle = dark; g.stroke();
    // 엄지
    ellipse(g, -r * 0.8, r * 0.18, r * 0.32, r * 0.52, color, -0.35); g.stroke();
    // 손가락 주름 & 반짝이
    g.strokeStyle = dark; g.lineWidth = r * 0.07; g.lineCap = 'round';
    g.beginPath(); g.arc(0, -r * 0.2, r * 0.6, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
    g.globalAlpha = 0.35; ellipse(g, r * 0.3, -r * 0.5, r * 0.3, r * 0.2, '#fff', -0.5); g.globalAlpha = 1;
    g.restore();
  }

  function drawBear(g, fx, fy, R, face, t, flash) {
    // 귀
    for (const sx of [-1, 1]) { circle(g, fx + sx * R * 0.72, fy - R * 0.72, R * 0.32, '#9a5f33'); circle(g, fx + sx * R * 0.72, fy - R * 0.72, R * 0.17, '#e8a1a1'); }
    // 머리
    circle(g, fx, fy, R, '#b07445');
    // 머리띠
    g.save(); circle(g, fx, fy, R); g.clip();
    g.fillStyle = '#e63946'; g.fillRect(fx - R, fy - R * 0.66, R * 2, R * 0.2);
    g.restore();
    // 볼
    g.globalAlpha = 0.45; circle(g, fx - R * 0.6, fy + R * 0.2, R * 0.16, '#ff7a8a'); circle(g, fx + R * 0.6, fy + R * 0.2, R * 0.16, '#ff7a8a'); g.globalAlpha = 1;
    // 주둥이 & 코
    ellipse(g, fx, fy + R * 0.36, R * 0.45, R * 0.34, '#f1d1a8');
    ellipse(g, fx, fy + R * 0.2, R * 0.15, R * 0.1, '#3b2618');
    // 눈
    g.strokeStyle = '#2a1a10'; g.fillStyle = '#2a1a10'; g.lineWidth = R * 0.07; g.lineCap = 'round';
    const ex = R * 0.36, ey = fy - R * 0.12;
    if (face === 'hurt') {
      for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(fx + sx * ex - sx * R * 0.1, ey - R * 0.08); g.lineTo(fx + sx * ex + sx * R * 0.06, ey); g.lineTo(fx + sx * ex - sx * R * 0.1, ey + R * 0.08); g.stroke(); }
    } else if (face === 'ko') {
      for (const sx of [-1, 1]) { const cx = fx + sx * ex, d = R * 0.09; g.beginPath(); g.moveTo(cx - d, ey - d); g.lineTo(cx + d, ey + d); g.moveTo(cx + d, ey - d); g.lineTo(cx - d, ey + d); g.stroke(); }
    } else if (face === 'happy') {
      for (const sx of [-1, 1]) { g.beginPath(); g.arc(fx + sx * ex, ey + R * 0.04, R * 0.1, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
    } else {
      const blink = (t % 3.5) < 0.12 ? 0.2 : 1;
      for (const sx of [-1, 1]) { ellipse(g, fx + sx * ex, ey, R * 0.09, R * 0.11 * blink, '#2a1a10'); if (blink === 1) circle(g, fx + sx * ex + R * 0.03, ey - R * 0.04, R * 0.03, '#fff'); }
      if (face === 'angry') {
        for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(fx + sx * (ex + R * 0.14), ey - R * 0.24); g.lineTo(fx + sx * (ex - R * 0.1), ey - R * 0.14); g.stroke(); }
      }
    }
    // 입
    const my = fy + R * 0.44;
    g.lineWidth = R * 0.05;
    if (face === 'hurt') ellipse(g, fx, my + R * 0.04, R * 0.08, R * 0.1, '#5a2a1a');
    else if (face === 'happy') { g.beginPath(); g.arc(fx, my - R * 0.02, R * 0.16, 0.1 * Math.PI, 0.9 * Math.PI); g.fillStyle = '#c0392b'; g.fill(); }
    else if (face === 'ko') { g.beginPath(); g.moveTo(fx - R * 0.15, my); for (let i = 1; i <= 6; i++) g.lineTo(fx - R * 0.15 + i * R * 0.05, my + (i % 2 ? R * 0.04 : -R * 0.02)); g.stroke(); ellipse(g, fx + R * 0.06, my + R * 0.09, R * 0.06, R * 0.08, '#ff7a8a'); }
    else if (face === 'angry') { g.beginPath(); g.moveTo(fx - R * 0.12, my + R * 0.02); g.lineTo(fx + R * 0.12, my + R * 0.02); g.stroke(); }
    else { g.beginPath(); g.arc(fx - R * 0.07, my - R * 0.02, R * 0.07, 0.1 * Math.PI, 0.9 * Math.PI); g.arc(fx + R * 0.07, my - R * 0.02, R * 0.07, 0.1 * Math.PI, 0.9 * Math.PI); g.stroke(); }
    if (flash > 0) { g.globalAlpha = flash * 0.6; circle(g, fx, fy, R * 1.02, '#fff'); g.globalAlpha = 1; }
    if (face === 'ko') {
      for (let i = 0; i < 4; i++) {
        const a = t * 3 + (i * Math.PI) / 2;
        U.star(g, fx + Math.cos(a) * R * 1.1, fy - R * 0.9 + Math.sin(a) * R * 0.25, R * 0.14, 5, 0.45, t * 4);
        g.fillStyle = '#ffd166'; g.fill();
      }
    }
  }

  MA.engine.registerGame({
    id: 'boxing',
    title: '권투',
    desc: '곰돌이 챔프를 펀치!',
    howTo: '빠르게 펀치! 상대가 주먹을 들면 옆으로 피하거나 두 손으로 막아요',
    color: '#ff6b6b',
    drawIcon(g, x, y, s, t) {
      const k = Math.max(0, Math.sin(t * 4)) * s * 0.06;
      drawGlove(g, x - s * 0.28 - k, y, s * 0.26, -Math.PI / 2 + 0.25, '#e63946', true);
      drawGlove(g, x + s * 0.28 + k, y, s * 0.26, -Math.PI / 2 - 0.25, '#e63946', false);
    },

    create(E) {
      const st = {
        t: 0, time: ROUND_TIME, result: null, phase: 'fight', endT: 0,
        opp: { hp: 100, sway: 0, x: 0, state: 'idle', timer: 2.2, side: 1, punchP: 0, flash: 0, hurtDir: 0, guardT: 0 },
        me: { hp: 100, hurtT: 0 },
        cool: { left: 0, right: 0 }, glow: { left: 0, right: 0 },
        combo: 0, comboT: 0, maxCombo: 0, hits: 0, warnBeep: 0,
      };

      const faceR = () => Math.min(E.W, E.H) * 0.15;
      const gloveR = () => Math.min(E.W, E.H) * 0.085;
      function faceCenter() {
        const o = st.opp, R = faceR();
        let fx = E.W / 2 + o.x * E.W * 0.17 + o.hurtDir * R * 0.35 * o.flash;
        let fy = E.H * 0.38;
        if (o.state === 'ko') { fy += Math.min(1, st.endT * 1.5) * R * 0.6; }
        return { fx, fy, R };
      }
      // 상대 글러브 위치 계산
      function oppGloves() {
        const o = st.opp, { fx, fy, R } = faceCenter(), gr = R * 0.55;
        const base = [{ x: fx - R * 1.25, y: fy + R * 0.95, r: gr }, { x: fx + R * 1.25, y: fy + R * 0.95, r: gr }];
        if (o.state === 'guard') {
          base[0] = { x: fx - R * 0.42, y: fy + R * 0.15, r: gr * 1.15 };
          base[1] = { x: fx + R * 0.42, y: fy + R * 0.15, r: gr * 1.15 };
        } else if (o.state === 'windup' || o.state === 'punch') {
          const i = o.side < 0 ? 0 : 1;
          const wx = fx + o.side * R * 1.55 + (o.state === 'windup' ? Math.sin(st.t * 40) * 3 : 0), wy = fy - R * 0.2;
          if (o.state === 'windup') base[i] = { x: wx, y: wy, r: gr * 0.9 };
          else {
            const p = o.punchP, tx = E.W / 2 + o.side * E.W * 0.2, ty = E.H * 0.55;
            base[i] = { x: lerp(wx, tx, p), y: lerp(wy, ty, p), r: lerp(gr * 0.9, gr * 4.2, p * p) };
          }
          const j = 1 - i;
          base[j] = { x: fx - o.side * R * 0.5, y: fy + R * 0.3, r: gr * 1.05 };
        } else if (o.state === 'win') {
          const up = Math.abs(Math.sin(st.t * 6)) * R * 0.3;
          base[0] = { x: fx - R * 1.3, y: fy - R * 0.8 - up, r: gr };
          base[1] = { x: fx + R * 1.3, y: fy - R * 0.8 - up, r: gr };
        } else if (o.state === 'ko') {
          base[0].y += R * 0.6; base[1].y += R * 0.6;
        }
        return base;
      }

      function setState(s, timer) { st.opp.state = s; st.opp.timer = timer; }

      function oppImpact() {
        const S = MA.input.state, o = st.opp, h = S.head, W = E.W;
        const L = S.hands.left, Rh = S.hands.right, hr = Math.max(h.r, Math.min(W, E.H) * 0.06);
        const near = (q) => q.visible && dist(q.x, q.y, h.x, h.y) < hr * 3.2 && q.y < h.y + hr * 2.2;
        const blocked = near(L) && near(Rh);
        const dodged = (h.x - W / 2) * o.side < -W * 0.06;
        const tx = W / 2 + o.side * W * 0.2, ty = E.H * 0.55;
        if (dodged) { MA.fx.pop(W / 2 - o.side * W * 0.22, E.H * 0.5, '피했다!', '#7df9c1', 60); MA.audio.whoosh(); }
        else if (blocked) { MA.fx.pop(tx, ty - 60, '막았다!', '#9fd8ff', 60); MA.fx.burst(tx, ty, '#9fd8ff', 14, 400, 6); MA.audio.block(); E.addShake(5); }
        else {
          st.me.hp = Math.max(0, st.me.hp - 12);
          st.me.hurtT = 0.6;
          MA.fx.pop(tx, ty - 60, '아야!', '#ffb4b4', 64);
          MA.audio.hurt(); E.addShake(16);
          st.combo = 0;
        }
      }

      function updateOpp(dt) {
        const o = st.opp;
        o.flash = Math.max(0, o.flash - dt * 3);
        const angerK = 0.6 + 0.4 * (o.hp / 100);  // 체력이 줄면 더 빨라져요
        if (o.state === 'idle' || o.state === 'guard') {
          o.sway += dt * (1 + (1 - o.hp / 100) * 0.8);
          o.x = Math.sin(o.sway * 0.9) * 0.6;
        }
        o.timer -= dt;
        switch (o.state) {
          case 'idle':
            if (o.timer <= 0) {
              if (Math.random() < 0.25) { setState('guard', rand(1.2, 1.8)); }
              else {
                const h = MA.input.state.head;
                o.side = h.x < E.W / 2 ? -1 : 1;        // 내가 있는 쪽으로 펀치
                setState('windup', 1.1 * angerK + 0.25);
                st.warnBeep = 0;
              }
            }
            break;
          case 'guard': if (o.timer <= 0) setState('idle', rand(0.5, 1.0)); break;
          case 'windup':
            st.warnBeep -= dt;
            if (st.warnBeep <= 0) { MA.audio.warn(); st.warnBeep = 0.3; }
            if (o.timer <= 0) { setState('punch', 0.22); o.punchP = 0; MA.audio.whoosh(); }
            break;
          case 'punch':
            o.punchP = clamp(1 - o.timer / 0.22, 0, 1);
            if (o.timer <= 0) { oppImpact(); setState('recover', 0.45); }
            break;
          case 'recover': if (o.timer <= 0) setState('idle', rand(1.1, 2.2) * angerK); break;
          case 'hurt': if (o.timer <= 0) setState('idle', rand(0.5, 1.0)); break;
        }
      }

      function checkPunches(dt) {
        const S = MA.input.state, o = st.opp, { fx, fy, R } = faceCenter(), gr = gloveR();
        for (const side of ['left', 'right']) {
          st.cool[side] -= dt;
          st.glow[side] = Math.max(0, st.glow[side] - dt * 4);
          const h = S.hands[side];
          if (!h.visible || st.cool[side] > 0) continue;
          if (h.speed < E.H * 1.3) continue;                       // 빠르게 뻗어야 펀치
          if (dist(h.x, h.y, fx, fy) > R + gr * 0.5) continue;      // 얼굴에 닿아야 해요
          st.cool[side] = 0.35;
          st.glow[side] = 1;
          if (o.state === 'guard') {
            MA.fx.pop(h.x, h.y - 50, '가드!', '#9fd8ff', 46);
            MA.fx.burst(h.x, h.y, '#9fd8ff', 8, 250, 5);
            MA.audio.block();
            continue;
          }
          const counter = o.state === 'windup';
          const dmg = Math.round(6 + Math.min(6, (h.speed / E.H - 1.3) * 4) + (counter ? 4 : 0));
          o.hp = Math.max(0, o.hp - dmg);
          o.flash = 1; o.hurtDir = h.vx >= 0 ? 1 : -1;
          setState('hurt', 0.35);
          st.hits++;
          st.combo++; st.comboT = 1.6; st.maxCombo = Math.max(st.maxCombo, st.combo);
          const word = counter ? '카운터!' : st.combo >= 3 ? `${st.combo} 콤보!` : U.pick(['펑!', '퍽!', '빵!']);
          MA.fx.pop(h.x, h.y - 60, word, counter ? '#ff9f1c' : '#ffd166', counter || st.combo >= 3 ? 64 : 54);
          MA.fx.burst(h.x, h.y, '#ffd166', 14, 420, 9, true);
          MA.audio.punch(); E.addShake(counter ? 12 : 7);
        }
      }

      return {
        get result() { return st.result; },
        update(dt, running) {
          st.t += dt;
          st.me.hurtT = Math.max(0, st.me.hurtT - dt);
          if (st.comboT > 0 && (st.comboT -= dt) <= 0) st.combo = 0;
          if (st.phase !== 'fight') {
            st.endT += dt;
            st.opp.flash = Math.max(0, st.opp.flash - dt * 3);
            return;
          }
          if (!running) { st.opp.sway += dt; st.opp.x = Math.sin(st.opp.sway * 0.9) * 0.6; return; }
          st.time -= dt;
          updateOpp(dt);
          checkPunches(dt);
          const o = st.opp;
          if (o.hp <= 0) {
            st.phase = 'end'; setState('ko', 99);
            st.result = { win: true, title: 'KO 승리!', sub: `펀치 ${st.hits}번 · 최대 콤보 ${st.maxCombo}` };
          } else if (st.me.hp <= 0) {
            st.phase = 'end'; setState('win', 99);
            st.result = { win: false, title: '다음엔 이길 수 있어!', sub: `펀치 ${st.hits}번 · 곰돌이 체력 ${o.hp} 남음` };
          } else if (st.time <= 0) {
            st.time = 0; st.phase = 'end';
            const win = st.me.hp > o.hp;
            setState(win ? 'ko' : 'win', 99);
            st.result = { win, title: win ? '판정승!' : '판정패…', sub: `나 ${st.me.hp} : ${o.hp} 곰돌이 · 펀치 ${st.hits}번` };
          }
        },

        draw(g) {
          const { W, H } = E, o = st.opp;
          // 배경: 링
          const bg = g.createLinearGradient(0, 0, 0, H);
          bg.addColorStop(0, '#5b2a86'); bg.addColorStop(0.7, '#a23b72'); bg.addColorStop(0.7, '#7fb7e8'); bg.addColorStop(1, '#5d97cf');
          g.fillStyle = bg; g.fillRect(0, 0, W, H);
          const spot = g.createRadialGradient(W / 2, H * 0.3, 10, W / 2, H * 0.3, Math.max(W, H) * 0.6);
          spot.addColorStop(0, 'rgba(255,240,200,0.35)'); spot.addColorStop(1, 'rgba(255,240,200,0)');
          g.fillStyle = spot; g.fillRect(0, 0, W, H);
          ['#ff4d6d', '#ffffff', '#4d8bff'].forEach((c, i) => {
            const y = H * (0.5 + i * 0.07);
            g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(0, y + 4, W, 8);
            g.fillStyle = c; g.fillRect(0, y, W, 8);
          });
          g.fillStyle = '#e63946'; roundRect(g, W * 0.04, H * 0.45, 22, H * 0.3, 8); g.fill();
          g.fillStyle = '#3d6fe0'; roundRect(g, W * 0.96 - 22, H * 0.45, 22, H * 0.3, 8); g.fill();

          // 경고: 상대가 주먹을 들었을 때
          if (o.state === 'windup' && st.phase === 'fight') {
            const a = 0.18 + Math.sin(st.t * 18) * 0.08;
            g.fillStyle = `rgba(255,60,60,${a})`;
            g.fillRect(o.side < 0 ? 0 : W / 2, 0, W / 2, H);
            const safeX = W / 2 - o.side * W * 0.25;
            text(g, o.side < 0 ? '피해요! →' : '← 피해요!', safeX, H * 0.82, Math.min(W * 0.06, 52), '#7df9c1', { stroke: '#1b2140', strokeWidth: 9 });
            text(g, '또는 두 손으로 얼굴 막기', safeX, H * 0.9, Math.min(W * 0.03, 24), '#fff', { stroke: '#1b2140', strokeWidth: 5 });
          }

          // 곰돌이 몸통 & 팔
          const { fx, fy, R } = faceCenter();
          const gl = oppGloves();
          ellipse(g, fx, fy + R * 1.95, R * 1.5, R * 1.1, '#9a5f33');
          ellipse(g, fx, fy + R * 2.05, R * 0.85, R * 0.7, '#d9a877');
          g.strokeStyle = '#9a5f33'; g.lineWidth = R * 0.42; g.lineCap = 'round';
          const sh = [{ x: fx - R * 1.15, y: fy + R * 1.45 }, { x: fx + R * 1.15, y: fy + R * 1.45 }];
          const punching = o.state === 'punch';
          gl.forEach((q, i) => {
            if (punching && i === (o.side < 0 ? 0 : 1)) return;
            g.beginPath(); g.moveTo(sh[i].x, sh[i].y); g.lineTo(q.x, q.y + q.r * 0.6); g.stroke();
          });
          const face = o.state === 'ko' ? 'ko' : o.state === 'hurt' ? 'hurt' : o.state === 'win' ? 'happy' : (o.state === 'windup' || o.state === 'punch') ? 'angry' : 'idle';
          drawBear(g, fx, fy, R, face, st.t, o.flash);
          if (o.state === 'windup') text(g, '!', fx + o.side * R * 1.55, fy - R * 1.1, R * 0.7, '#ffd166', { stroke: '#1b2140', strokeWidth: 8 });
          // 상대 글러브 (날아오는 주먹은 맨 앞에)
          gl.forEach((q, i) => { if (!(punching && i === (o.side < 0 ? 0 : 1))) drawGlove(g, q.x, q.y, q.r, -Math.PI / 2, '#3b82f6', i === 0); });
          if (o.state === 'guard') text(g, '가드 중', fx, fy - R * 1.25, R * 0.3, '#9fd8ff', { stroke: '#1b2140', strokeWidth: 6 });

          // 내 머리 위치 표시 (피하기 연습용)
          const S = MA.input.state, hd = S.head;
          if (hd.visible && st.phase === 'fight') {
            g.setLineDash([8, 8]); g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,0.45)';
            g.beginPath(); g.arc(hd.x, hd.y, Math.max(hd.r, 40), 0, 7); g.stroke(); g.setLineDash([]);
          }

          // 날아오는 주먹
          if (punching) { const q = gl[o.side < 0 ? 0 : 1]; drawGlove(g, q.x, q.y, q.r, -Math.PI / 2, '#3b82f6', o.side < 0); }

          // 내 글러브
          const gr = gloveR();
          for (const side of ['left', 'right']) {
            const h = S.hands[side];
            if (!h.visible) continue;
            if (h.speed > E.H * 1.3) { g.globalAlpha = 0.3; drawGlove(g, h.x - h.vx * 0.04, h.y - h.vy * 0.04, gr, h.angle, '#e63946', side === 'left'); g.globalAlpha = 1; }
            drawGlove(g, h.x, h.y, gr, h.angle, '#e63946', side === 'left', st.glow[side]);
          }
          if (!S.hands.left.visible && !S.hands.right.visible && st.phase === 'fight') {
            text(g, '두 손을 카메라에 보여 주세요', W / 2, H * 0.66, Math.min(W * 0.045, 34), '#fff', { stroke: '#1b2140', strokeWidth: 7 });
          }

          // 맞았을 때 화면 빨갛게
          if (st.me.hurtT > 0) {
            const v = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
            v.addColorStop(0, 'rgba(255,0,0,0)'); v.addColorStop(1, `rgba(255,30,30,${st.me.hurtT})`);
            g.fillStyle = v; g.fillRect(0, 0, W, H);
          }

          // 체력바 & 시간
          const barW = Math.min(300, (W - 360) / 2), barY = 24;
          const drawBar = (x, label, hp, color, alignRight) => {
            roundRect(g, x, barY, barW, 30, 15); g.fillStyle = 'rgba(15,22,45,0.82)'; g.fill();
            const w = (barW - 8) * (hp / 100);
            if (w > 0) { roundRect(g, alignRight ? x + barW - 4 - w : x + 4, barY + 4, w, 22, 11); g.fillStyle = hp > 30 ? color : '#ffd166'; g.fill(); }
            text(g, label, alignRight ? x + barW - 8 : x + 8, barY + 50, 22, '#fff', { align: alignRight ? 'right' : 'left', stroke: '#1b2140', strokeWidth: 5 });
          };
          if (barW > 80) {
            drawBar(W / 2 - 70 - barW, `나 ${st.me.hp}`, st.me.hp, '#ff4d6d', false);
            drawBar(W / 2 + 70, `곰돌이 챔프 ${o.hp}`, o.hp, '#4d8bff', true);
          }
          roundRect(g, W / 2 - 52, 14, 104, 56, 18); g.fillStyle = 'rgba(15,22,45,0.9)'; g.fill();
          text(g, String(Math.ceil(st.time)), W / 2, 43, 38, st.time < 10 ? '#ffd166' : '#fff');
          if (st.combo >= 2 && st.phase === 'fight') text(g, `${st.combo} 콤보`, W / 2, 96, 30, '#ffd166', { stroke: '#1b2140', strokeWidth: 6 });
          if (o.state === 'ko' && st.endT > 0.2) text(g, 'K.O.!', W / 2, H * 0.2, Math.min(W * 0.14, 120), '#ffd166', { stroke: '#1b2140', strokeWidth: 14 });
        },
      };
    },
  });
})();
