// 손을 올려두면 눌리는 버튼 (클릭도 가능), 결과 화면
MA.ui = (() => {
  const { roundRect, text, clamp } = MA.util;

  class HoverButton {
    constructor(o) {
      Object.assign(this, { x: 0, y: 0, w: 220, h: 80, label: '', sub: '', color: '#ff7a59',
        dwell: 1.2, progress: 0, hover: false, size: 34, icon: null, onSelect: null, fired: false }, o);
    }
    contains(px, py) { return px >= this.x && px <= this.x + this.w && py >= this.y && py <= this.y + this.h; }
    update(dt) {
      const S = MA.input.state, m = MA.engine.mouse;
      let handOver = false;
      for (const h of [S.hands.left, S.hands.right]) if (h.visible && this.contains(h.x, h.y)) handOver = true;
      this.hover = handOver || this.contains(m.x, m.y);
      if (m.clicked && this.contains(m.x, m.y)) return this.fire();
      if (handOver) {
        const before = Math.floor(this.progress * 4);
        this.progress += dt / this.dwell;
        if (Math.floor(this.progress * 4) > before) MA.audio.tick();
        if (this.progress >= 1) this.fire();
      } else {
        this.progress = Math.max(0, this.progress - dt * 2);
      }
    }
    fire() {
      if (this.fired) return;
      this.fired = true;
      this.progress = 0;
      MA.audio.select();
      setTimeout(() => (this.fired = false), 400);
      this.onSelect && this.onSelect();
    }
    draw(g) {
      const s = this.hover ? 1.04 : 1;
      const cx = this.x + this.w / 2, cy = this.y + this.h / 2;
      g.save();
      g.translate(cx, cy); g.scale(s, s); g.translate(-cx, -cy);
      roundRect(g, this.x, this.y + 6, this.w, this.h, 22);
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fill();
      roundRect(g, this.x, this.y, this.w, this.h, 22);
      g.fillStyle = this.color; g.fill();
      g.lineWidth = 4; g.strokeStyle = 'rgba(255,255,255,0.85)'; g.stroke();
      if (this.progress > 0) {
        g.save();
        roundRect(g, this.x, this.y, this.w, this.h, 22); g.clip();
        g.fillStyle = 'rgba(255,255,255,0.35)';
        g.fillRect(this.x, this.y, this.w * clamp(this.progress, 0, 1), this.h);
        g.restore();
      }
      let ty = cy;
      if (this.icon) {
        const isz = Math.min(this.w * 0.55, this.h * 0.5);
        this.icon(g, cx, this.y + this.h * 0.36, isz);
        ty = this.y + this.h * 0.72;
      }
      if (this.sub) {
        const ls = Math.min(this.size, (this.w * 0.92) / (this.label.length * 0.95));
        text(g, this.label, cx, ty - this.size * 0.3, ls, '#fff', { stroke: 'rgba(0,0,0,0.35)', strokeWidth: 5 });
        text(g, this.sub, cx, ty + this.size * 0.75, Math.min(this.size * 0.5, (this.w * 0.92) / (this.sub.length * 0.95)), 'rgba(255,255,255,0.92)');
      } else {
        text(g, this.label, cx, ty, this.size, '#fff', { stroke: 'rgba(0,0,0,0.35)', strokeWidth: 5 });
      }
      g.restore();
    }
  }

  // 메뉴 등에서 쓰는 기본 손 커서
  function drawHandCursor(g, h, color) {
    if (!h.visible) return;
    const r = 22;
    g.save();
    g.translate(h.x, h.y);
    g.rotate(h.angle + Math.PI / 2);
    g.fillStyle = color; g.strokeStyle = '#fff'; g.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      const fx = -r * 0.6 + i * r * 0.4;
      roundRect(g, fx - r * 0.16, -r * 1.55 + Math.abs(i - 1.5) * r * 0.15, r * 0.32, r * 0.95, r * 0.16);
      g.fill(); g.stroke();
    }
    roundRect(g, -r * 1.25, -r * 0.2, r * 0.6, r * 0.32, r * 0.16); g.fill(); g.stroke();
    MA.util.circle(g, 0, 0, r * 0.82); g.fill(); g.stroke();
    g.restore();
  }

  class EndScreen {
    constructor({ title, sub, win, onRetry, onMenu }) {
      this.title = title; this.sub = sub; this.win = win; this.t = 0;
      this.retry = new HoverButton({ label: '다시 하기', color: '#2ec27e', onSelect: onRetry, dwell: 1.3 });
      this.menu = new HoverButton({ label: '메뉴로', color: '#5b6fd6', onSelect: onMenu, dwell: 1.3 });
      if (win) MA.audio.win(); else MA.audio.fail();
    }
    layout(W, H) {
      const bw = Math.min(260, W * 0.36), bh = Math.min(96, H * 0.13), gap = 24;
      this.retry.w = this.menu.w = bw; this.retry.h = this.menu.h = bh;
      this.retry.x = W / 2 - bw - gap / 2; this.menu.x = W / 2 + gap / 2;
      this.retry.y = this.menu.y = H * 0.6;
    }
    update(dt) {
      this.t += dt;
      this.layout(MA.engine.W, MA.engine.H);
      if (this.t > 0.8) { this.retry.update(dt); this.menu.update(dt); }
    }
    draw(g) {
      const { W, H } = MA.engine;
      g.fillStyle = `rgba(10,16,40,${Math.min(0.65, this.t * 1.5)})`;
      g.fillRect(0, 0, W, H);
      const k = MA.util.easeOutBack(Math.min(1, this.t * 2));
      text(g, this.title, W / 2, H * 0.3, Math.min(W * 0.12, 110) * k, this.win ? '#ffd166' : '#fff', { stroke: '#1b2140', strokeWidth: 12 });
      text(g, this.sub, W / 2, H * 0.44, Math.min(W * 0.045, 36), '#e6ecff');
      if (this.t > 0.8) { this.retry.draw(g); this.menu.draw(g); }
      const S = MA.input.state;
      drawHandCursor(g, S.hands.left, '#ffb703');
      drawHandCursor(g, S.hands.right, '#fb8500');
    }
  }

  return { HoverButton, EndScreen, drawHandCursor };
})();
