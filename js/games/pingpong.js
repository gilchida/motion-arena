// 탁구: 반대편 로봇 "토토"가 공을 치면, 내 손바닥(탁구채)으로 받아쳐요.
// 좌표: x 좌우(-1~1), y 높이(탁구대 위 0), z 깊이(0 = 내 쪽 끝, 2 = 상대 쪽 끝, 1 = 네트)
(() => {
  const U = MA.util, { clamp, lerp, rand, dist, text, roundRect, circle, ellipse } = U;
  const GRAV = 2.6, BALL_R = 0.045, NET_H = 0.16, WIN = 7;

  function projector(W, H) {
    const d = 1.0, camY = 0.95, horizon = H * 0.16;
    const K = (H * 0.86 - horizon) / camY, KX = Math.min(W * 0.42, H * 0.62);
    return {
      K, KX,
      p(x, y, z) { const s = 1 / (z + d); return { x: W / 2 + x * KX * s, y: horizon + (camY - y) * K * s, s }; },
      size(r, z) { return r * ((K + KX) / 2) / (z + d); },
    };
  }

  function drawPaddle(g, x, y, R, angle, rubber, flash) {
    g.save();
    g.translate(x, y);
    g.rotate(angle + Math.PI / 2);
    // 손잡이 (손목 쪽)
    g.fillStyle = '#c98b4a'; g.strokeStyle = '#7a4d22'; g.lineWidth = R * 0.07;
    roundRect(g, -R * 0.17, R * 0.8, R * 0.34, R * 0.9, R * 0.12); g.fill(); g.stroke();
    // 판
    circle(g, 0, 0, R * 1.05, '#d9a066');
    circle(g, 0, 0, R, rubber);
    g.globalAlpha = 0.25; ellipse(g, -R * 0.3, -R * 0.35, R * 0.45, R * 0.28, '#fff', -0.6); g.globalAlpha = 1;
    if (flash > 0) { g.globalAlpha = flash; circle(g, 0, 0, R * 1.3, '#fff'); g.globalAlpha = 1; }
    g.restore();
  }

  function drawRobot(g, x, y, s, mood, t) {
    g.save();
    g.translate(x, y);
    g.lineWidth = s * 0.07; g.strokeStyle = '#8fa1c4';
    // 몸
    roundRect(g, -s * 0.85, s * 0.85, s * 1.7, s * 1.7, s * 0.4); g.fillStyle = '#dfe7f5'; g.fill(); g.stroke();
    circle(g, 0, s * 1.5, s * 0.28, '#ff8a3d');
    text(g, 'T', 0, s * 1.52, s * 0.36, '#fff');
    // 목
    g.fillStyle = '#b8c5de'; g.fillRect(-s * 0.2, s * 0.68, s * 0.4, s * 0.22);
    // 안테나
    g.beginPath(); g.moveTo(0, -s * 0.8); g.lineTo(0, -s * 1.25); g.stroke();
    circle(g, 0, -s * 1.3 + Math.sin(t * 6) * s * 0.04, s * 0.15, '#ff8a3d');
    // 귀
    circle(g, -s * 1.05, 0, s * 0.18, '#ff8a3d'); circle(g, s * 1.05, 0, s * 0.18, '#ff8a3d');
    // 머리
    roundRect(g, -s, -s * 0.8, s * 2, s * 1.55, s * 0.45); g.fillStyle = '#f1f5fc'; g.fill(); g.stroke();
    roundRect(g, -s * 0.78, -s * 0.58, s * 1.56, s * 1.1, s * 0.3); g.fillStyle = '#1e2a44'; g.fill();
    // 얼굴 화면
    g.strokeStyle = '#5ef2ff'; g.fillStyle = '#5ef2ff'; g.lineWidth = s * 0.1; g.lineCap = 'round';
    const ex = s * 0.36, ey = -s * 0.1;
    if (mood === 'happy') {
      for (const sx of [-1, 1]) { g.beginPath(); g.arc(sx * ex, ey + s * 0.05, s * 0.15, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
      g.beginPath(); g.arc(0, s * 0.14, s * 0.18, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
    } else if (mood === 'sad') {
      for (const sx of [-1, 1]) { g.beginPath(); g.arc(sx * ex, ey - s * 0.08, s * 0.15, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); }
      g.beginPath(); g.arc(0, s * 0.35, s * 0.14, 1.2 * Math.PI, 1.8 * Math.PI); g.stroke();
      ellipse(g, ex + s * 0.08, ey + s * 0.22, s * 0.05, s * 0.09, '#5ef2ff');
    } else {
      const blink = (t % 3.2) < 0.12 ? 0.15 : 1;
      const h = mood === 'focus' ? s * 0.2 : s * 0.32;
      for (const sx of [-1, 1]) { roundRect(g, sx * ex - s * 0.11, ey - (h * blink) / 2, s * 0.22, h * blink, s * 0.1); g.fill(); }
      g.beginPath(); g.moveTo(-s * 0.12, s * 0.28); g.lineTo(s * 0.12, s * 0.28); g.stroke();
    }
    g.restore();
  }

  MA.engine.registerGame({
    id: 'pingpong',
    title: '탁구',
    desc: '손바닥이 탁구채가 돼요!',
    howTo: '공이 오면 손바닥을 공에 갖다 대세요',
    color: '#2ec27e',
    drawIcon(g, x, y, s, t) {
      drawPaddle(g, x - s * 0.1, y + Math.sin(t * 3) * 4, s * 0.32, -Math.PI / 2 - 0.5, '#e63946', 0);
      circle(g, x + s * 0.35, y - s * 0.25 + Math.abs(Math.sin(t * 3)) * -s * 0.12, s * 0.09, '#fff');
    },

    create(E) {
      const st = {
        t: 0, phase: 'ready', timer: 0,
        score: { me: 0, opp: 0 }, rally: 0, best: 0,
        ball: null, trail: [],
        opp: { x: 0, swing: 0, mood: 'idle', moodT: 0, paddleX: 0.25 },
        flash: { left: 0, right: 0 },
        oppWillMiss: false, msg: null, msgT: 0, result: null,
      };
      let P = projector(E.W, E.H);
      const paddleR = () => Math.min(E.W, E.H) * 0.085;

      function aim(b, tx, tz, T) {
        b.vx = (tx - b.x) / T; b.vz = (tz - b.z) / T;
        b.vy = (0 - b.y + 0.5 * GRAV * T * T) / T;
      }
      function say(str, color, time = 1.2) { st.msg = { str, color }; st.msgT = time; }
      function mood(m, time = 1.2) { st.opp.mood = m; st.opp.moodT = time; }

      function serve() {
        st.ball = { x: st.opp.x + st.opp.paddleX, y: 0.35, z: 2.05, vx: 0, vy: 0, vz: 0, owner: 'opp', bouncedMe: false, bouncedOpp: false };
        st.trail = [];
        oppHit();
        st.phase = 'rally';
      }
      function oppHit() {
        const b = st.ball;
        const T = clamp(1.55 - st.rally * 0.05, 0.95, 1.55);
        aim(b, rand(-0.65, 0.65), rand(0.3, 0.6), T);
        b.owner = 'opp'; b.bouncedMe = false;
        st.opp.swing = 1;
        MA.audio.pong();
      }
      function playerHit(h, side) {
        const b = st.ball;
        const sn = h.speed / E.H;              // 휘두른 속도 (화면 높이/초)
        const smash = sn > 2.4;
        const T = clamp(1.25 - sn * 0.18, 0.7, 1.25);
        const tx = clamp(-b.x * 0.2 + (h.vx / E.H) * 0.35 + rand(-0.25, 0.25), -0.85, 0.85);
        aim(b, tx, rand(1.35, 1.75), T);       // 아이용: 항상 상대 탁구대에 들어가요
        b.owner = 'me'; b.bouncedOpp = false;
        st.rally++;
        const miss = 0.12 + (smash ? 0.3 : 0) + (Math.abs(tx) > 0.7 ? 0.12 : 0);
        st.oppWillMiss = Math.random() < miss;
        st.flash[side] = 1;
        const bp = P.p(b.x, b.y, b.z);
        MA.fx.burst(bp.x, bp.y, smash ? '#ffd166' : '#fff', smash ? 22 : 10, smash ? 500 : 260, 5, smash);
        MA.fx.pop(bp.x, bp.y - 50, smash ? '스매시!' : st.rally >= 3 ? `랠리 ${st.rally}!` : '탁!', smash ? '#ffd166' : '#fff', smash ? 64 : 46);
        if (smash) { MA.audio.smash(); E.addShake(10); } else MA.audio.ping();
        mood('focus', 0.8);
      }
      function point(who) {
        st.score[who]++;
        st.best = Math.max(st.best, st.rally);
        st.rally = 0;
        st.phase = 'point'; st.timer = 1.6;
        if (who === 'me') { say('점수 획득!', '#7df9c1'); mood('sad', 1.6); MA.audio.point(); }
        else { say('아쉬워요!', '#ffb4b4'); mood('happy', 1.6); MA.audio.lose(); }
      }

      function step(dt) {
        const b = st.ball;
        b.vy -= GRAV * dt;
        b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
        if (b.y <= 0 && b.vy < 0 && Math.abs(b.x) <= 1.02 && b.z >= 0 && b.z <= 2) {
          b.y = 0; b.vy = -b.vy * 0.82;
          MA.audio.bounce();
          if (b.z < 1 && b.owner === 'opp') b.bouncedMe = true;
          if (b.z >= 1 && b.owner === 'me') b.bouncedOpp = true;
        }
      }

      function updateRally(dt) {
        const b = st.ball, S = MA.input.state;
        for (let i = 0; i < 3; i++) step(dt / 3);
        const bp = P.p(b.x, b.y, b.z);
        st.trail.push({ x: bp.x, y: bp.y, r: P.size(BALL_R, b.z) });
        if (st.trail.length > 10) st.trail.shift();

        if (b.owner === 'opp') {
          // 내 차례: 공이 바운드된 뒤 내 앞으로 오면 손바닥에 닿았는지 확인
          if (b.bouncedMe && b.z < 0.35 && b.z > -0.45 && b.vz < 0) {
            const reach = paddleR() + P.size(BALL_R, b.z) * 1.3;
            for (const side of ['left', 'right']) {
              const h = S.hands[side];
              if (h.visible && dist(h.x, h.y, bp.x, bp.y) < reach) { playerHit(h, side); break; }
            }
          }
          if (b.owner === 'opp' && (b.z < -0.5 || b.y < -0.6)) point('opp');
          st.opp.x = lerp(st.opp.x, 0, dt * 1.5);
        } else {
          // 상대 차례: 공 떨어질 곳으로 이동
          const t = (2.05 - b.z) / Math.max(0.1, b.vz);
          const px = clamp(b.x + b.vx * t - st.opp.paddleX, -1.1, 1.1);
          const maxV = 1.8 * dt;
          st.opp.x += clamp(px - st.opp.x, -maxV, maxV) * (st.oppWillMiss ? 0.45 : 1);
          if (b.bouncedOpp && b.z >= 2.02 && !st.oppWillMiss) { oppHit(); }
          else if (b.z > 2.7 || b.y < -0.6) {
            if (st.oppWillMiss) st.opp.swing = 1;
            point('me');
          }
        }
      }

      return {
        get result() { return st.result; },
        update(dt, running) {
          st.t += dt;
          P = projector(E.W, E.H);
          st.opp.swing = Math.max(0, st.opp.swing - dt * 3);
          st.flash.left = Math.max(0, st.flash.left - dt * 4);
          st.flash.right = Math.max(0, st.flash.right - dt * 4);
          if (st.msgT > 0) st.msgT -= dt;
          if (st.opp.moodT > 0 && (st.opp.moodT -= dt) <= 0) st.opp.mood = 'idle';
          if (!running) return;

          if (st.phase === 'ready') { st.phase = 'serve'; st.timer = 1.0; }
          else if (st.phase === 'serve') { if ((st.timer -= dt) <= 0) serve(); }
          else if (st.phase === 'rally') updateRally(dt);
          else if (st.phase === 'point') {
            if (st.ball && st.ball.y > -1.5 && st.ball.z > -0.8) step(dt);
            if ((st.timer -= dt) <= 0) {
              st.ball = null;
              if (st.score.me >= WIN || st.score.opp >= WIN) {
                const win = st.score.me >= WIN;
                st.phase = 'done';
                mood(win ? 'sad' : 'happy', 99);
                st.result = { win, title: win ? '승리!' : '아쉽다!', sub: `${st.score.me} : ${st.score.opp}   ·   최고 랠리 ${st.best}번` };
              } else { st.phase = 'serve'; st.timer = 0.9; }
            }
          }
        },

        draw(g) {
          const { W, H } = E;
          // 배경: 체육관
          const bg = g.createLinearGradient(0, 0, 0, H);
          bg.addColorStop(0, '#2f4fb8'); bg.addColorStop(0.45, '#3d64d6'); bg.addColorStop(0.46, '#e9a66b'); bg.addColorStop(1, '#c97f45');
          g.fillStyle = bg; g.fillRect(0, 0, W, H);
          g.fillStyle = 'rgba(255,255,255,0.08)';
          for (let i = 0; i < 9; i++) g.fillRect((i * W) / 8 - 3, H * 0.46, 6, H * 0.54);
          // 관중석 불빛
          for (let i = 0; i < 26; i++) circle(g, ((i * 97) % W), H * 0.08 + ((i * 53) % (H * 0.25)), 6, `hsla(${(i * 47) % 360},80%,75%,0.35)`);

          // 상대 로봇 (탁구대 뒤)
          const o = st.opp;
          const head = P.p(o.x, 0.62, 2.4);
          const s = P.size(0.24, 2.4);
          const swingLift = Math.sin(o.swing * Math.PI) * 0.25;
          let bx = o.x + o.paddleX;
          if (st.ball && st.ball.owner === 'me') bx = lerp(bx, st.ball.x, 0.4);
          const pp = P.p(bx, 0.32 + swingLift, 2.15 - o.swing * 0.1);
          drawRobot(g, head.x, head.y, s, o.mood, st.t);
          g.strokeStyle = '#b8c5de'; g.lineWidth = s * 0.25; g.lineCap = 'round';
          g.beginPath(); g.moveTo(head.x + s * 0.8, head.y + s * 1.15); g.lineTo(pp.x, pp.y); g.stroke();

          // 탁구대
          const c = [P.p(-1, 0, 0), P.p(1, 0, 0), P.p(1, 0, 2), P.p(-1, 0, 2)];
          const f = [P.p(-1, -0.08, 0), P.p(1, -0.08, 0)];
          g.fillStyle = '#0f5a3c';
          g.beginPath(); g.moveTo(c[0].x, c[0].y); g.lineTo(c[1].x, c[1].y); g.lineTo(f[1].x, f[1].y); g.lineTo(f[0].x, f[0].y); g.fill();
          g.fillStyle = '#1d8a5b';
          g.beginPath(); c.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y))); g.closePath(); g.fill();
          g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke();
          const m0 = P.p(0, 0, 0), m1 = P.p(0, 0, 2);
          g.lineWidth = 2; g.beginPath(); g.moveTo(m0.x, m0.y); g.lineTo(m1.x, m1.y); g.stroke();

          // 상대 탁구채 (네트 너머)
          drawPaddle(g, pp.x, pp.y, P.size(0.1, 2.15), -Math.PI / 2 + 0.4, '#2f6fe0', 0);

          // 공이 네트 뒤에 있으면 네트보다 먼저 그리기
          const b = st.ball;
          const drawBall = () => {
            if (!b || b.z < -0.8) return;
            if (Math.abs(b.x) <= 1 && b.z >= 0 && b.z <= 2) {
              const sh = P.p(b.x, 0, b.z), r = P.size(BALL_R, b.z);
              g.globalAlpha = clamp(0.4 - b.y * 0.3, 0.08, 0.4);
              ellipse(g, sh.x, sh.y, r * 1.2, r * 0.45, '#000');
              g.globalAlpha = 1;
            }
            st.trail.forEach((q, i) => { g.globalAlpha = (i / st.trail.length) * 0.35; circle(g, q.x, q.y, q.r * 0.8, '#ffe8c2'); });
            g.globalAlpha = 1;
            const bp = P.p(b.x, b.y, b.z), r = P.size(BALL_R, b.z);
            circle(g, bp.x, bp.y, r, '#fff7ea');
            circle(g, bp.x - r * 0.3, bp.y - r * 0.3, r * 0.35, '#fff');
            g.lineWidth = 1.5; g.strokeStyle = '#e0a060'; g.beginPath(); g.arc(bp.x, bp.y, r, 0, 7); g.stroke();
          };
          if (b && b.z > 1) drawBall();

          // 네트
          const n0 = P.p(-1.08, 0, 1), n1 = P.p(1.08, 0, 1), n2 = P.p(1.08, NET_H, 1), n3 = P.p(-1.08, NET_H, 1);
          g.fillStyle = 'rgba(240,245,255,0.35)';
          g.beginPath(); g.moveTo(n0.x, n0.y); g.lineTo(n1.x, n1.y); g.lineTo(n2.x, n2.y); g.lineTo(n3.x, n3.y); g.fill();
          g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 1;
          for (let i = 1; i < 24; i++) { const xx = lerp(n0.x, n1.x, i / 24); g.beginPath(); g.moveTo(xx, n0.y); g.lineTo(xx, n3.y); g.stroke(); }
          g.fillStyle = '#fff'; g.fillRect(n3.x, n3.y - 3, n2.x - n3.x, 5);
          g.fillStyle = '#333'; g.fillRect(n0.x - 4, n3.y - 4, 6, n0.y - n3.y + 4); g.fillRect(n1.x - 2, n2.y - 4, 6, n1.y - n2.y + 4);

          if (b && b.z <= 1) {
            // 받아칠 자리 표시
            if (b.owner === 'opp' && b.bouncedMe && b.vz < 0) {
              const t = (0.05 - b.z) / b.vz;
              if (t > 0) {
                const tp = P.p(b.x + b.vx * t, b.y + b.vy * t - 0.5 * GRAV * t * t, 0.05);
                const pr = paddleR() * (1 + Math.sin(st.t * 12) * 0.08);
                g.setLineDash([10, 8]); g.lineWidth = 4; g.strokeStyle = 'rgba(255,230,110,0.85)';
                g.beginPath(); g.arc(tp.x, tp.y, pr, 0, 7); g.stroke(); g.setLineDash([]);
              }
            }
            drawBall();
          }

          // 내 탁구채 (손바닥)
          const S = MA.input.state, R = paddleR();
          if (S.hands.left.visible) drawPaddle(g, S.hands.left.x, S.hands.left.y, R, S.hands.left.angle, '#e63946', st.flash.left);
          if (S.hands.right.visible) drawPaddle(g, S.hands.right.x, S.hands.right.y, R, S.hands.right.angle, '#e63946', st.flash.right);
          if (!S.hands.left.visible && !S.hands.right.visible) {
            text(g, '손을 카메라에 보여 주세요 ✋', W / 2, H * 0.62, Math.min(W * 0.045, 34), '#fff', { stroke: '#1b2140', strokeWidth: 7 });
          }

          // 점수판
          const sw = Math.min(420, W * 0.56), sh = 70, sx = W / 2 - sw / 2;
          roundRect(g, sx, 14, sw, sh, 20); g.fillStyle = 'rgba(15,22,45,0.82)'; g.fill();
          text(g, '나', sx + sw * 0.14, 14 + sh / 2, 26, '#ffb4b4');
          text(g, String(st.score.me), sx + sw * 0.36, 14 + sh / 2, 48, '#fff');
          text(g, ':', W / 2, 14 + sh / 2, 40, '#8fa1c4');
          text(g, String(st.score.opp), sx + sw * 0.64, 14 + sh / 2, 48, '#fff');
          text(g, '토토', sx + sw * 0.86, 14 + sh / 2, 26, '#9fd8ff');
          text(g, `${WIN}점 먼저 내면 승리`, 24, H - 28, 18, 'rgba(255,255,255,0.85)', { align: 'left' });

          if (st.msg && st.msgT > 0) {
            const k = U.easeOutBack(Math.min(1, (1.2 - st.msgT) * 4 + 0.01));
            text(g, st.msg.str, W / 2, H * 0.4, Math.min(W * 0.1, 84) * k, st.msg.color, { stroke: '#1b2140', strokeWidth: 12 });
          }
        },
      };
    },
  });
})();
