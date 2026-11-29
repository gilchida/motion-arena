// 동작 인식 입력 (웹캠 + MediaPipe Pose)
// 게임은 MA.input.state 만 읽으면 됩니다:
//   hands.left / hands.right : { x, y (화면 px), vx, vy, speed (px/s), angle (손목→손가락 방향), visible }
//   head : { x, y, r, visible }
// 카메라를 못 쓰면 마우스(오른손)와 ←/→ 키(머리)로 대신 움직입니다.
MA.input = (() => {
  const CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/';
  const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
  const ZOOM = 1.25;          // 화면 끝까지 손이 닿도록 살짝 확대
  const LOST_MS = 350;        // 이 시간 동안 안 보이면 손이 사라진 것으로 처리
  const { lerp, clamp } = MA.util;

  const mkHand = () => ({ x: 0, y: 0, vx: 0, vy: 0, speed: 0, angle: -Math.PI / 2, visible: false, lastSeen: -1e9 });
  const S = {
    mode: 'idle', // idle | loading | camera | mouse
    status: '',
    hands: { left: mkHand(), right: mkHand() },
    head: { x: 0, y: 0, r: 60, visible: false, lastSeen: -1e9 },
    landmarks: null, video: null, W: 1, H: 1,
  };
  let landmarker = null, lastVideoTime = -1;
  const mouse = { x: 0, y: 0, has: false };
  const keys = {};

  function setSize(W, H) {
    S.W = W; S.H = H;
    if (!S.head.visible) { S.head.x = W / 2; S.head.y = H * 0.45; }
  }
  function map(lm) {
    let x = 1 - lm.x, y = lm.y;                 // 거울처럼 좌우 반전
    x = (x - 0.5) * ZOOM + 0.5; y = (y - 0.5) * ZOOM + 0.5;
    return { x: x * S.W, y: y * S.H };
  }

  async function start() {
    if (S.mode === 'loading' || S.mode === 'camera') return;
    S.mode = 'loading';
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('no-camera-api');
      S.status = '카메라 켜는 중… 브라우저에서 "허용"을 눌러 주세요';
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }, audio: false,
      });
      const v = document.createElement('video');
      v.playsInline = true; v.muted = true; v.srcObject = stream;
      await v.play();
      S.video = v;
      S.status = '동작 인식 준비 중… (처음엔 조금 걸려요)';
      // 1순위: 프로젝트 안 vendor/ 폴더 (학교망 등 CDN 차단 대비), 2순위: 인터넷 CDN
      let vision, files, model;
      const local = new URL('vendor/mediapipe/', location.href).href;
      try {
        if (location.protocol === 'file:') throw new Error('file-protocol');
        vision = await import(local + 'vision_bundle.mjs');
        files = await vision.FilesetResolver.forVisionTasks(local + 'wasm');
        model = local + 'pose_landmarker_lite.task';
      } catch (e) {
        vision = await import(CDN + 'vision_bundle.mjs');
        files = await vision.FilesetResolver.forVisionTasks(CDN + 'wasm');
        model = MODEL;
      }
      const opts = (delegate) => ({
        baseOptions: { modelAssetPath: model, delegate },
        runningMode: 'VIDEO', numPoses: 1,
        minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
      });
      try { landmarker = await vision.PoseLandmarker.createFromOptions(files, opts('GPU')); }
      catch (e) { landmarker = await vision.PoseLandmarker.createFromOptions(files, opts('CPU')); }
      S.mode = 'camera';
      S.status = '';
    } catch (err) {
      console.warn('[input] camera unavailable:', err);
      S.mode = 'mouse';
      S.status = err && err.name === 'NotAllowedError'
        ? '카메라 권한이 거부됐어요 · 마우스와 ←/→ 키로 놀 수 있어요'
        : '카메라를 쓸 수 없어요 · 마우스와 ←/→ 키로 놀 수 있어요';
      setTimeout(() => { if (S.mode === 'mouse') S.status = ''; }, 6000);
    }
  }

  function feedHand(h, p, angle, now) {
    if (!h.visible || now - h.lastSeen > LOST_MS) {
      h.x = p.x; h.y = p.y; h.vx = 0; h.vy = 0;
    } else {
      const dt = Math.max(0.012, (now - h.lastSeen) / 1000);
      const nx = lerp(h.x, p.x, 0.7), ny = lerp(h.y, p.y, 0.7);
      h.vx = lerp(h.vx, (nx - h.x) / dt, 0.6);
      h.vy = lerp(h.vy, (ny - h.y) / dt, 0.6);
      h.x = nx; h.y = ny;
    }
    h.angle = angle;
    h.speed = Math.hypot(h.vx, h.vy);
    h.visible = true;
    h.lastSeen = now;
  }

  function update(now) {
    if (S.mode === 'camera' && landmarker && S.video && S.video.readyState >= 2 && S.video.currentTime !== lastVideoTime) {
      lastVideoTime = S.video.currentTime;
      let res = null;
      try { res = landmarker.detectForVideo(S.video, now); } catch (e) { res = null; }
      const L = res && res.landmarks && res.landmarks[0];
      S.landmarks = L || null;
      if (L) {
        // 자세 랜드마크: 15/16 손목, 17/18 새끼, 19/20 검지 (사람 기준 왼쪽/오른쪽)
        for (const [side, w, p, i] of [['left', 15, 17, 19], ['right', 16, 18, 20]]) {
          if ((L[w].visibility ?? 1) < 0.35) continue;
          const W = map(L[w]), P = map(L[p]), I = map(L[i]);
          const mx = (P.x + I.x) / 2, my = (P.y + I.y) / 2;
          const palm = { x: lerp(W.x, mx, 0.85), y: lerp(W.y, my, 0.85) };   // 손바닥 중심
          feedHand(S.hands[side], palm, Math.atan2(my - W.y, mx - W.x), now);
        }
        if ((L[0].visibility ?? 1) > 0.4) {
          const n = map(L[0]), e1 = map(L[7]), e2 = map(L[8]);
          const hd = S.head;
          hd.x = lerp(hd.x, n.x, 0.6); hd.y = lerp(hd.y, n.y, 0.6);
          hd.r = lerp(hd.r, clamp(Math.hypot(e1.x - e2.x, e1.y - e2.y) * 0.75, 30, 200), 0.3);
          hd.visible = true; hd.lastSeen = now;
        }
      }
    } else if (S.mode !== 'camera') {
      if (mouse.has) feedHand(S.hands.right, mouse, -Math.PI / 2, now);
      const hd = S.head, dir = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0);
      hd.x = clamp(hd.x + dir * S.W * 1.4 * (1 / 60), S.W * 0.1, S.W * 0.9);
      hd.y = S.H * 0.45; hd.r = Math.min(S.W, S.H) * 0.08;
      hd.visible = true; hd.lastSeen = now;
    }
    for (const h of [S.hands.left, S.hands.right]) {
      if (now - h.lastSeen > LOST_MS) { h.visible = false; h.speed = 0; h.vx = h.vy = 0; }
    }
    if (now - S.head.lastSeen > 800) S.head.visible = false;
  }

  // 오른쪽 아래 작은 카메라 미리보기 (아이가 자기 위치를 확인)
  const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24]];
  function drawPreview(g, x, y, w, h) {
    const { roundRect, text } = MA.util;
    g.save();
    roundRect(g, x, y, w, h, 14);
    g.fillStyle = 'rgba(15,22,45,0.75)'; g.fill();
    g.clip();
    if (S.video && S.video.readyState >= 2) {
      g.save();
      g.translate(x + w, y); g.scale(-1, 1);
      g.globalAlpha = 0.9;
      g.drawImage(S.video, 0, 0, w, h);
      g.restore();
      const L = S.landmarks;
      if (L) {
        const P = (i) => ({ x: x + (1 - L[i].x) * w, y: y + L[i].y * h });
        g.strokeStyle = '#7df9c1'; g.lineWidth = 2;
        for (const [a, b] of BONES) { const A = P(a), B = P(b); g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(B.x, B.y); g.stroke(); }
        for (const i of [0, 15, 16]) { const A = P(i); g.beginPath(); g.arc(A.x, A.y, 4, 0, 7); g.fillStyle = i ? '#ffd166' : '#ff6b9a'; g.fill(); }
      } else if (S.mode === 'camera') {
        text(g, '몸이 안 보여요', x + w / 2, y + h - 16, 15, '#fff', { stroke: '#000', strokeWidth: 3 });
      }
    } else {
      const label = S.mode === 'mouse' ? '마우스 모드' : S.mode === 'loading' ? '준비 중…' : '카메라 꺼짐';
      text(g, label, x + w / 2, y + h / 2, 17, '#c9d4f0');
    }
    g.restore();
    roundRect(g, x, y, w, h, 14);
    g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 2; g.stroke();
  }

  return {
    state: S, start, update, setSize, drawPreview,
    onMouse(x, y) { mouse.x = x; mouse.y = y; mouse.has = true; },
    onKey(code, down) { keys[code] = down; },
    forceMouse() { S.mode = 'mouse'; },
  };
})();
