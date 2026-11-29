// 장면: 시작 화면 → 게임 고르기 → 게임
(() => {
  const E = MA.engine;
  const { text, roundRect, circle } = MA.util;
  const { HoverButton, EndScreen, drawHandCursor } = MA.ui;

  function drawBackdrop(g, t) {
    const { W, H } = E;
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#3a6df0'); gr.addColorStop(1, '#7b4fd8');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // 떠다니는 동그라미
    for (let i = 0; i < 14; i++) {
      const x = ((i * 197 + t * (12 + i * 3)) % (W + 200)) - 100;
      const y = (i * 131) % H + Math.sin(t + i) * 12;
      g.globalAlpha = 0.08 + (i % 3) * 0.03;
      circle(g, x, y, 30 + (i % 5) * 18, '#fff');
    }
    g.globalAlpha = 1;
  }

  // ───── 시작 화면 ─────
  const TitleScene = {
    preview: false,
    enter() {
      this.t = 0;
      this.btn = new HoverButton({
        label: '시작하기', sub: '눌러서 카메라 켜기', color: '#ff6b6b', size: 44, dwell: 1.0,
        onSelect: () => { E.goFullscreen(); MA.audio.init(); MA.input.start(); E.go(MenuScene); },
      });
    },
    update(dt) {
      this.t += dt;
      const { W, H } = E;
      this.btn.w = Math.min(380, W * 0.7); this.btn.h = Math.min(130, H * 0.17);
      this.btn.x = W / 2 - this.btn.w / 2; this.btn.y = H * 0.6;
      this.btn.update(dt);
    },
    draw(g) {
      const { W, H } = E;
      drawBackdrop(g, this.t);
      const bob = Math.sin(this.t * 2) * 6;
      text(g, '무브 아레나', W / 2, H * 0.3 + bob, Math.min(W * 0.14, 130), '#ffd166', { stroke: '#1b2140', strokeWidth: 14 });
      text(g, '몸을 움직여서 하는 스포츠 게임', W / 2, H * 0.45, Math.min(W * 0.05, 36), '#fff');
      this.btn.draw(g);
      text(g, '카메라에서 2~3걸음 떨어져서 상체가 다 보이게 서 주세요', W / 2, H * 0.88, Math.min(W * 0.032, 22), 'rgba(255,255,255,0.85)');
    },
  };

  // ───── 게임 고르기 ─────
  const MenuScene = {
    enter() {
      this.t = 0;
      this.cards = E.games.map((game) => new HoverButton({
        label: game.title, sub: game.desc, color: game.color, size: 46, dwell: 1.2,
        icon: (g, x, y, s) => game.drawIcon(g, x, y, s, this.t),
        onSelect: () => openGame(game),
      }));
    },
    layout() {
      const { W, H } = E, n = this.cards.length;
      const portrait = W < H * 0.9;
      if (portrait) {
        const cw = Math.min(420, W - 48), ch = Math.min((H * 0.62 - 24 * (n - 1)) / n, cw * 0.8);
        this.cards.forEach((c, i) => { c.w = cw; c.h = ch; c.x = W / 2 - cw / 2; c.y = H * 0.24 + i * (ch + 24); });
      } else {
        const gap = W < 900 ? 16 : 40, cw = Math.min(400, (W - 80 - gap * (n - 1)) / n), ch = Math.min(cw * 1.05, H * 0.6);
        const total = n * cw + (n - 1) * gap;
        this.cards.forEach((c, i) => { c.w = cw; c.h = ch; c.x = W / 2 - total / 2 + i * (cw + gap); c.y = H * 0.27; });
      }
      // 카드가 작아지면(휴대폰·게임이 많을 때) 글자도 같이 줄여요
      this.cards.forEach((c) => { c.size = Math.min(46, c.w * 0.17, c.h * 0.17); });
    },
    update(dt) {
      this.t += dt;
      this.layout();
      this.cards.forEach((c) => c.update(dt));
    },
    draw(g) {
      const { W, H } = E;
      drawBackdrop(g, this.t);
      text(g, '어떤 게임을 할까요?', W / 2, H * 0.1, Math.min(W * 0.07, 60), '#fff', { stroke: '#1b2140', strokeWidth: 10 });
      text(g, '손바닥을 카드 위에 1초 동안 올려 두면 시작해요', W / 2, H * 0.18, Math.min(W * 0.035, 26), '#ffe8a3');
      this.cards.forEach((c) => c.draw(g));
      const S = MA.input.state;
      drawHandCursor(g, S.hands.left, '#ffb703');
      drawHandCursor(g, S.hands.right, '#fb8500');
    },
    onKey(code) {
      const i = parseInt(code.replace('Digit', ''), 10) - 1;
      if (E.games[i]) openGame(E.games[i]);
    },
  };

  // 따로 된 페이지 게임(link)은 그 페이지로 이동, 나머지는 여기서 실행
  function openGame(game) {
    if (game.link) { location.href = game.link; return; }
    E.go(game.characters ? CharSelectScene(game) : GameScene(game));
  }

  // ───── 캐릭터 고르기 (game.characters 가 있는 게임) ─────
  function CharSelectScene(game) {
    return {
      enter() {
        this.t = 0;
        this.cards = game.characters.map((ch) => new HoverButton({
          label: ch.name, sub: ch.desc, color: ch.color, size: 40, dwell: 1.2,
          icon: (g, x, y, s) => ch.drawIcon(g, x, y, s, this.t),
          onSelect: () => { game.selected = ch.id; E.go(GameScene(game)); },
        }));
        this.back = new HoverButton({ label: '◀ 메뉴', color: 'rgba(40,50,90,0.85)', size: 24, dwell: 1.5, onSelect: () => E.go(MenuScene) });
      },
      update(dt) {
        this.t += dt;
        MenuScene.layout.call(this);
        this.cards.forEach((c) => c.update(dt));
        this.back.x = 16; this.back.y = 16; this.back.w = 132; this.back.h = 52;
        this.back.update(dt);
      },
      draw(g) {
        const { W, H } = E;
        drawBackdrop(g, this.t);
        text(g, '캐릭터를 골라요', W / 2, H * 0.1, Math.min(W * 0.06, 54), '#fff', { stroke: '#1b2140', strokeWidth: 10 });
        text(g, '손바닥을 카드 위에 1초 동안 올려 두면 골라져요', W / 2, H * 0.18, Math.min(W * 0.035, 26), '#ffe8a3');
        this.cards.forEach((c) => c.draw(g));
        this.back.draw(g);
        const S = MA.input.state;
        drawHandCursor(g, S.hands.left, '#ffb703');
        drawHandCursor(g, S.hands.right, '#fb8500');
      },
      onKey(code) {
        if (code === 'Escape') return E.go(MenuScene);
        const i = parseInt(code.replace('Digit', ''), 10) - 1;
        if (game.characters[i]) { game.selected = game.characters[i].id; E.go(GameScene(game)); }
      },
    };
  }

  // ───── 게임 공통 틀: 카운트다운, 메뉴 버튼, 결과 화면 ─────
  function GameScene(game) {
    return {
      // 휴대폰(터치)에서는 게임마다 미리보기 크기·위치를 따로 정할 수 있어요
      previewScale: (E.touch && game.previewScaleTouch != null ? game.previewScaleTouch : game.previewScale) || 1,
      previewPos: (E.touch && game.previewPosTouch) || game.previewPos || 'corner',
      exit() { if (this.inst && this.inst.exit) this.inst.exit(); },
      enter() {
        this.inst = game.create(E);
        this.count = 3;
        this.lastNum = 4;
        this.end = null;
        this.endDelay = 1.4;
        this.back = new HoverButton({ label: '◀ 메뉴', color: 'rgba(40,50,90,0.85)', size: 24, dwell: 1.5, onSelect: () => E.go(MenuScene) });
      },
      update(dt) {
        this.back.x = 16; this.back.y = 16; this.back.w = 132; this.back.h = 52;
        if (this.count > -0.8) {
          this.count -= dt;
          const n = Math.ceil(this.count);
          if (n !== this.lastNum) { this.lastNum = n; if (n > 0) MA.audio.count(); else if (n === 0) MA.audio.go(); }
        }
        const running = this.count <= 0 && !this.inst.result;
        this.inst.update(dt, running);
        if (this.inst.result && !this.end) {
          this.endDelay -= dt;
          if (this.endDelay <= 0) {
            const r = this.inst.result;
            this.end = new EndScreen({ ...r, onRetry: () => E.go(GameScene(game)), onMenu: () => E.go(MenuScene) });
          }
        }
        if (this.end) this.end.update(dt);
        else this.back.update(dt);
      },
      draw(g) { this.inst.draw(g); },
      drawOverlay(g) {
        const { W, H } = E;
        if (!this.end) this.back.draw(g);
        if (this.count > -0.8) {
          const n = Math.ceil(this.count);
          const frac = this.count - Math.floor(this.count);
          const s = Math.min(W, H) * 0.25 * (0.7 + frac * 0.5);
          if (n > 0) text(g, String(n), W / 2, H / 2, s, '#ffd166', { stroke: '#1b2140', strokeWidth: 16 });
          else text(g, '시작!', W / 2, H / 2, Math.min(W, H) * 0.2, '#7df9c1', { stroke: '#1b2140', strokeWidth: 16 });
          if (n === 3 && game.howTo) text(g, game.howTo, W / 2, H * 0.72, Math.min(W * 0.04, 30), '#fff', { stroke: '#1b2140', strokeWidth: 7 });
        }
        if (this.end) this.end.draw(g);
      },
      onKey(code) { if (code === 'Escape') E.go(MenuScene); },
    };
  }

  // ───── 시작 ─────
  const boot = () => { E.init(document.getElementById('game')); E.go(TitleScene); };
  if (document.fonts && document.fonts.load) {
    Promise.race([document.fonts.load('40px "Jua"'), new Promise((r) => setTimeout(r, 1500))]).finally(boot);
  } else boot();
})();
