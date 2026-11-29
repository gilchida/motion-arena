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

  const HAND_MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

  // open: 손을 폈으면 true, 주먹이면 false, 모르면 null (setHands(true) 일 때만 계산)
  const mkHand = () => ({ x: 0, y: 0, vx: 0, vy: 0, speed: 0, angle: -Math.PI / 2, visible: false, lastSeen: -1e9, open: null, shapeSeen: -1e9 });
  const S = {
    mode: 'idle', // idle | loading | camera | mouse
    handModel: 'off', // off | loading | hand(손가락 인식) | pose(자세로 어림)
    status: '',
    hands: { left: mkHand(), right: mkHand() },
    head: { x: 0, y: 0, r: 60, visible: false, lastSeen: -1e9 },
    landmarks: null, video: null, W: 1, H: 1,
  };
  let landmarker = null, lastVideoTime = -1;
  let detectErrors = 0, cpuRetry = false, recreateCpu = () => {};
  let visionMod = null, filesRes = null, handLm = null, handsWanted = false, handsLoading = false, handsFailed = false, lastHandTime = -1;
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
      // 휴대폰 브라우저는 https 주소(또는 localhost)에서만 카메라를 열어 줘요
      if (!window.isSecureContext) throw Object.assign(new Error('insecure'), { name: 'InsecureContext' });
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('no-camera-api');
      S.status = '카메라 켜는 중… 브라우저에서 "허용"을 눌러 주세요';
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }, audio: false,
        });
      } catch (e) {
        if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) throw e;
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false }); // 조건을 못 맞추는 기기
      }
      const v = document.createElement('video');
      // 아이폰(사파리)은 video가 화면(DOM)에 붙어 있고 playsinline 이어야 영상이 계속 들어와요
      v.setAttribute('playsinline', ''); v.setAttribute('muted', ''); v.setAttribute('autoplay', '');
      v.playsInline = true; v.muted = true; v.autoplay = true; v.srcObject = stream;
      Object.assign(v.style, { position: 'fixed', left: '0', top: '0', width: '2px', height: '2px', opacity: '0', pointerEvents: 'none', zIndex: '-1' });
      document.body.appendChild(v);
      await v.play();
      if (!v.videoWidth) await new Promise((r) => { v.onloadedmetadata = r; setTimeout(r, 1500); });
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
      visionMod = vision; filesRes = files;
      recreateCpu = async () => {
        try { const lm = await vision.PoseLandmarker.createFromOptions(files, opts('CPU')); landmarker = lm; lastVideoTime = -1; }
        catch (e) { console.warn('[input] CPU fallback failed', e); }
      };
      S.mode = 'camera';
      S.status = '';
      if (handsWanted) loadHands();
    } catch (err) {
      console.warn('[input] camera unavailable:', err);
      S.mode = 'mouse';
      const name = err && err.name;
      S.status = name === 'InsecureContext'
        ? '카메라는 https:// 주소에서만 켜져요 (휴대폰은 https 주소로 열어 주세요)'
        : name === 'NotAllowedError'
          ? '카메라 권한이 거부됐어요 · 브라우저 설정에서 카메라를 허용해 주세요'
          : '카메라를 쓸 수 없어요 · 터치·마우스·키보드로 놀 수 있어요';
      setTimeout(() => { if (S.mode === 'mouse') S.status = ''; }, name === 'InsecureContext' ? 12000 : 6000);
    }
  }

  // 손가락 인식 모델 (주먹/편 손 구분용) — 필요한 게임에서만 켜요
  async function loadHands() {
    if (handLm || handsLoading || handsFailed || !visionMod) return;
    handsLoading = true; S.handModel = 'loading';
    let model = HAND_MODEL;
    try {
      if (location.protocol !== 'file:') {
        const local = new URL('vendor/mediapipe/hand_landmarker.task', location.href).href;
        const r = await fetch(local, { method: 'HEAD' });
        if (r.ok) model = local;
      }
    } catch (e) { /* 로컬 파일 없으면 인터넷에서 */ }
    const opts = (delegate) => ({
      baseOptions: { modelAssetPath: model, delegate }, runningMode: 'VIDEO', numHands: 2,
      minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5,
    });
    try { handLm = await visionMod.HandLandmarker.createFromOptions(filesRes, opts('GPU')); }
    catch (e) {
      try { handLm = await visionMod.HandLandmarker.createFromOptions(filesRes, opts('CPU')); }
      catch (e2) { console.warn('[input] hand model unavailable, using pose estimate:', e2); handsFailed = true; }
    }
    handsLoading = false;
    S.handModel = handLm ? 'hand' : 'pose';
  }
  function setHands(on) {
    handsWanted = on;
    if (on && S.mode === 'camera') loadHands();
    if (!on) for (const h of [S.hands.left, S.hands.right]) h.open = null;
  }

  function detectHandShapes(now, L) {
    if (S.video.currentTime === lastHandTime) return;
    lastHandTime = S.video.currentTime;
    let res = null;
    try { res = handLm.detectForVideo(S.video, now); } catch (e) { res = null; }
    const list = (res && res.landmarks) || [];
    for (const hl of list) {
      // 자세 모델의 손목과 가까운 쪽으로 왼손/오른손을 정해요
      let side;
      if (L) {
        const d = (p) => Math.hypot(hl[0].x - p.x, hl[0].y - p.y);
        side = d(L[15]) < d(L[16]) ? 'left' : 'right';
      } else side = 1 - hl[0].x < 0.5 ? 'left' : 'right';
      const dd = (a, b) => Math.hypot(hl[a].x - hl[b].x, hl[a].y - hl[b].y);
      let ext = 0;
      for (const [pip, tip] of [[6, 8], [10, 12], [14, 16], [18, 20]]) if (dd(0, tip) > dd(0, pip) * 1.12) ext++;
      const h = S.hands[side];
      h.open = ext >= 3 ? true : ext <= 1 ? false : h.open;
      h.shapeSeen = now;
    }
    for (const h of [S.hands.left, S.hands.right]) if (now - h.shapeSeen > 500) h.open = null;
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
      try { res = landmarker.detectForVideo(S.video, now); detectErrors = 0; }
      catch (e) {
        res = null;
        // 일부 휴대폰은 GPU 모드가 켜지긴 하는데 계속 실패해요 → CPU 모드로 다시 만들어요
        if (++detectErrors === 20 && !cpuRetry) { cpuRetry = true; recreateCpu(); }
      }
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
          // 손가락 모델이 없을 때: 손목→검지 길이 / 손목→팔꿈치 길이로 주먹·편 손을 어림해요
          if (handsWanted && !handLm) {
            const El = map(L[side === 'left' ? 13 : 14]);
            const r = Math.hypot(I.x - W.x, I.y - W.y) / Math.max(1, Math.hypot(El.x - W.x, El.y - W.y));
            const h = S.hands[side];
            h.open = r > 0.5 ? true : r < 0.38 ? false : h.open;
            h.shapeSeen = now;
          }
        }
        // 어깨너비(화면 px): 몸 크기 기준 자 — 화면·카메라 거리와 상관없이 동작 크기를 재요
        if ((L[11].visibility ?? 1) > 0.4 && (L[12].visibility ?? 1) > 0.4) {
          const a = map(L[11]), b = map(L[12]), d = Math.hypot(a.x - b.x, a.y - b.y);
          S.shoulderW = S.shoulderW ? lerp(S.shoulderW, d, 0.2) : d;
        }
        if (handsWanted && handLm) detectHandShapes(now, L);
        else if (handsWanted && !handsLoading && !handsFailed) loadHands();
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
      const touch = window.matchMedia && matchMedia('(pointer: coarse)').matches;
      const label = S.mode === 'mouse' ? (touch ? '터치 모드' : '마우스 모드') : S.mode === 'loading' ? '준비 중…' : '카메라 꺼짐';
      text(g, label, x + w / 2, y + h / 2, 17, '#c9d4f0');
    }
    g.restore();
    roundRect(g, x, y, w, h, 14);
    g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 2; g.stroke();
  }

  return {
    state: S, start, update, setSize, drawPreview, setHands,
    // 카메라 영상의 가로÷세로 (휴대폰을 세우면 세로 영상이 와요)
    videoAspect() { const v = S.video; return v && v.videoWidth && v.videoHeight ? v.videoWidth / v.videoHeight : 4 / 3; },
    onMouse(x, y) { mouse.x = x; mouse.y = y; mouse.has = true; },
    onKey(code, down) { keys[code] = down; },
    forceMouse() { S.mode = 'mouse'; },
  };
})();
