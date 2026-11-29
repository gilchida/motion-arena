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

  E.touch = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);

  function resize() {
    // 휴대폰은 화면이 촘촘해서 해상도를 조금 낮춰야 동작 인식이 버벅이지 않아요
    E.dpr = Math.min(E.touch ? 1.5 : 2, window.devicePixelRatio || 1);
    const vv = window.visualViewport;
    E.W = Math.round(vv ? vv.width : window.innerWidth); E.H = Math.round(vv ? vv.height : window.innerHeight);
    canvas.width = Math.round(E.W * E.dpr); canvas.height = Math.round(E.H * E.dpr);
    // 주소창이 생겼다 사라지는 휴대폰에서도 터치 좌표가 맞도록 화면 크기를 px로 고정
    canvas.style.width = E.W + 'px'; canvas.style.height = E.H + 'px';
    MA.input.setSize(E.W, E.H);
  }

  // 휴대폰: 시작할 때 전체 화면 + 가로 화면으로 (안 되는 기기는 그냥 넘어가요)
  E.goFullscreen = () => {
    if (!E.touch) return;
    const el = document.documentElement;
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    try {
      const p = req && req.call(el, { navigationUI: 'hide' });
      Promise.resolve(p).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape')).catch(() => {});
    } catch (e) { /* 지원 안 함 */ }
  };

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
      const ar = MA.input.videoAspect();
      let w = Math.min(176 * k, E.W * 0.22 * k), h = w / ar;
      const maxH = E.H * (E.H < 500 ? 0.3 : 0.4);   // 휴대폰 가로 화면은 낮아서 조금 더 작게
      if (h > maxH) { h = maxH; w = h * ar; }
      const top = E.scene.previewPos === 'top';   // 'top' = 화면 위 가운데 (아래쪽 과녁을 가리지 않게)
      E.previewRect = top ? { x: E.W / 2 - w / 2, y: Math.min(56, E.H * 0.14), w, h } : { x: E.W - w - 16, y: E.H - h - 16, w, h };
      MA.input.drawPreview(g, E.previewRect.x, E.previewRect.y, w, h);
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
    window.addEventListener('orientationchange', () => setTimeout(resize, 300));
    if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) MA.audio.resume(); });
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
