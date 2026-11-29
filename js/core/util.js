// 공용 도우미 함수
window.MA = window.MA || {};

MA.util = {
  FONT: '"Jua", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif',
  clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
  lerp: (a, b, t) => a + (b - a) * t,
  rand: (a, b) => a + Math.random() * (b - a),
  pick: (arr) => arr[Math.floor(Math.random() * arr.length)],
  dist: (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by),
  easeOutBack(t) { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  font(size) { return `${Math.round(size)}px ${MA.util.FONT}`; },

  roundRect(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  },

  circle(g, x, y, r, fill) {
    g.beginPath(); g.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
    if (fill) { g.fillStyle = fill; g.fill(); }
  },

  ellipse(g, x, y, rx, ry, fill, rot = 0) {
    g.beginPath(); g.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, Math.PI * 2);
    if (fill) { g.fillStyle = fill; g.fill(); }
  },

  // 테두리 있는 글자
  text(g, str, x, y, size, color, o = {}) {
    g.font = MA.util.font(size);
    g.textAlign = o.align || 'center';
    g.textBaseline = o.baseline || 'middle';
    if (o.stroke) {
      g.lineJoin = 'round';
      g.lineWidth = o.strokeWidth || size * 0.2;
      g.strokeStyle = o.stroke;
      g.strokeText(str, x, y);
    }
    g.fillStyle = color;
    g.fillText(str, x, y);
  },

  star(g, x, y, r, points = 5, inner = 0.5, rot = 0) {
    g.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const a = rot + (i * Math.PI) / points - Math.PI / 2;
      const rr = i % 2 === 0 ? r : r * inner;
      g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    g.closePath();
  },
};
