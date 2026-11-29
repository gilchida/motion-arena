// 파티클 & 튀어오르는 글자 효과
MA.fx = (() => {
  const P = [], T = [];
  const { rand, text, star, circle } = MA.util;

  return {
    burst(x, y, color, n = 12, speed = 300, size = 6, isStar = false) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, sp = speed * rand(0.4, 1);
        const life = rand(0.4, 0.8);
        P.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life, max: life,
          color, size: size * rand(0.7, 1.3), isStar, rot: Math.random() * 6 });
      }
    },
    pop(x, y, str, color = '#fff', size = 48) {
      T.push({ x, y, str, color, size, life: 0.9, max: 0.9 });
    },
    update(dt) {
      for (let i = P.length - 1; i >= 0; i--) {
        const p = P[i];
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.vx *= Math.pow(0.05, dt); p.vy = p.vy * Math.pow(0.05, dt) + (p.isStar ? 0 : 500 * dt);
        p.rot += dt * 6;
        if ((p.life -= dt) <= 0) P.splice(i, 1);
      }
      for (let i = T.length - 1; i >= 0; i--) {
        const t = T[i];
        t.y -= 60 * dt;
        if ((t.life -= dt) <= 0) T.splice(i, 1);
      }
    },
    draw(g) {
      for (const p of P) {
        g.globalAlpha = Math.max(0, p.life / p.max);
        if (p.isStar) { star(g, p.x, p.y, p.size, 5, 0.45, p.rot); g.fillStyle = p.color; g.fill(); }
        else circle(g, p.x, p.y, p.size, p.color);
      }
      g.globalAlpha = 1;
      for (const t of T) {
        const k = 1 - t.life / t.max;
        const s = t.size * (k < 0.15 ? 0.6 + (k / 0.15) * 0.6 : 1.2 - Math.min(0.2, (k - 0.15)));
        g.globalAlpha = Math.min(1, t.life / 0.3);
        text(g, t.str, t.x, t.y, s, t.color, { stroke: '#1b2140' });
      }
      g.globalAlpha = 1;
    },
    clear() { P.length = 0; T.length = 0; },
  };
})();
