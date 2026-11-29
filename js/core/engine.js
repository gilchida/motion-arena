// 게임 엔진: 화면 크기, 루프, 장면 전환, 게임 등록
MA.engine = (() => {
  const E = {
    games: [], W: 0, H: 0, dpr: 1, time: 0, shake: 0, scene: null, showPreview: true,
    mouse: { x: -1, y: -1, clicked: false },
  };
  let canvas, g, last = 0;

  // 게임 등록: { id, title, desc, color, drawIcon(g,x,y,size), create(E) -> { update(dt, running), draw(g), result } }
  E.registerGame = (game) => E.games.push(game);

  E.go = (scene) => {
    if (E.scene && E.scene.exit) E.scene.exit();
    E.scene = scene;
    E.shake = 0;
    MA.fx.clear();
    scene.enter && scene.enter();
  };
  E.addShake = (a) => { E.shake = Math.max(E.shake, a); };

  function resize() {
    E.dpr = Math.min(2, window.devicePixelRatio || 1);
    E.W = window.innerWidth; E.H = window.innerHeight;
    canvas.width = Math.round(E.W * E.dpr); canvas.height = Math.round(E.H * E.dpr);
    MA.input.setSize(E.W, E.H);
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now; E.time += dt;
    MA.input.update(now, dt);
    if (E.scene) E.scene.update(dt);
    MA.fx.update(dt);

    g.setTransform(E.dpr, 0, 0, E.dpr, 0, 0);
    g.clearRect(0, 0, E.W, E.H);
    g.save();
    if (E.shake > 0.5) {
      g.translate((Math.random() - 0.5) * E.shake, (Math.random() - 0.5) * E.shake);
      E.shake = Math.max(0, E.shake - dt * 45);
    }
    if (E.scene) E.scene.draw(g);
    MA.fx.draw(g);
    g.restore();
    if (E.scene && E.scene.drawOverlay) E.scene.drawOverlay(g);
    drawSystem(g);
    E.mouse.clicked = false;
    requestAnimationFrame(frame);
  }

  function drawSystem(g) {
    const S = MA.input.state;
    if (E.showPreview && E.scene && E.scene.preview !== false) {
      const k = E.scene.previewScale || 1;   // 게임마다 미리보기 크기를 키울 수 있어요
      const w = Math.min(176 * k, E.W * 0.22 * k, (E.H * 0.4) / 0.75), h = w * 0.75;
      MA.input.drawPreview(g, E.W - w - 16, E.H - h - 16, w, h);
    }
    if (S.status) {
      const { text, roundRect } = MA.util;
      g.font = MA.util.font(20);
      const tw = g.measureText(S.status).width + 40;
      roundRect(g, E.W / 2 - tw / 2, E.H - 64, tw, 44, 22);
      g.fillStyle = 'rgba(15,22,45,0.85)'; g.fill();
      text(g, S.status, E.W / 2, E.H - 42, 20, '#fff');
    }
  }

  E.init = (c) => {
    canvas = c; g = c.getContext('2d');
    resize();
    window.addEventListener('resize', resize);
    c.addEventListener('pointermove', (e) => { E.mouse.x = e.clientX; E.mouse.y = e.clientY; MA.input.onMouse(e.clientX, e.clientY); });
    c.addEventListener('pointerdown', (e) => {
      E.mouse.x = e.clientX; E.mouse.y = e.clientY; E.mouse.clicked = true;
      MA.input.onMouse(e.clientX, e.clientY);
      MA.audio.resume();
    });
    window.addEventListener('keydown', (e) => {
      MA.input.onKey(e.code, true);
      if (e.code === 'KeyP') E.showPreview = !E.showPreview;
      if (E.scene && E.scene.onKey) E.scene.onKey(e.code);
    });
    window.addEventListener('keyup', (e) => MA.input.onKey(e.code, false));
    requestAnimationFrame((t) => { last = t; frame(t); });
  };

  return E;
})();
