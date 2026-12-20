/* Spider Bomb Arena — browser glue: render 3D, input, HUD, lobby, hasil, suara.
   Simulasi ada di game-logic.js (sumber kebenaran). File ini hanya presentasi + kontrol. */
(function () {
  'use strict';

  const GL = window.GameLogic;
  const $ = function (id) { return document.getElementById(id); };
  const clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  const params = new URLSearchParams(location.search);
  const STEP = 1 / 60;
  const manualClock = params.get('manual') === '1'; // jam simulasi deterministik untuk pengujian browser
  const testNoRender = manualClock && params.get('render') === 'off';

  function fmtTime(sec) {
    sec = Math.max(0, Math.ceil(sec));
    return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
  }
  function fmtElapsed(sec) {
    sec = Math.max(0, Math.floor(sec));
    return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
  }
  function repeatChar(ch, n) { return new Array(n + 1).join(ch); }

  // ---------- palet (sama dengan map.html) ----------
  const SHIRTS = [0x4fc3f7, 0xffd54f, 0x81c784, 0xf06292, 0xba68c8, 0xff8a65, 0x4db6ac, 0xfff176];
  const SHIRT_CSS = ['#4fc3f7', '#ffd54f', '#81c784', '#f06292', '#ba68c8', '#ff8a65', '#4db6ac', '#fff176'];
  const PANTS = [0x2b3145, 0x3a2f3f, 0x2f3b34, 0x3a2f2f, 0x33415c];
  const HAIRS = [0x2b2118, 0x3a2418, 0x1c1713, 0x4a3524, 0x5b4636];
  const SKINS = [0xffd7ae, 0xf1c27d, 0xe0a370, 0xc68642, 0x8d5524];
  const SHIRT_OPTIONS = [
    { id: 'hoodie', label: 'Hoodie' },
    { id: 'jacket', label: 'Jaket' },
    { id: 'tee', label: 'Kaos' }
  ];
  const SHIRT_COLORS = [
    { hex: 0x4fc3f7, css: '#4fc3f7', label: 'Biru' },
    { hex: 0xffd54f, css: '#ffd54f', label: 'Kuning' },
    { hex: 0x81c784, css: '#81c784', label: 'Hijau' },
    { hex: 0xf06292, css: '#f06292', label: 'Merah muda' },
    { hex: 0xba68c8, css: '#ba68c8', label: 'Ungu' },
    { hex: 0xff8a65, css: '#ff8a65', label: 'Jingga' },
    { hex: 0x4db6ac, css: '#4db6ac', label: 'Toska' },
    { hex: 0x33415c, css: '#33415c', label: 'Navy' }
  ];
  const SKIN_OPTIONS = [
    { hex: 0x5a3525, css: '#5a3525', label: 'Hitam' },
    { hex: 0xffe0c2, css: '#ffe0c2', label: 'Putih' },
    { hex: 0x8d5524, css: '#8d5524', label: 'Coklat' },
    { hex: 0xc68642, css: '#c68642', label: 'Sawo matang' }
  ];
  const FACE_OPTIONS = {
    male: [
      { id: 'strong', label: 'Kekar' },
      { id: 'normal', label: 'Biasa' },
      { id: 'ugly', label: 'Jelek' },
      { id: 'handsome', label: 'Tampan' }
    ],
    female: [
      { id: 'round', label: 'Bulat' },
      { id: 'oval', label: 'Oval' },
      { id: 'beautiful', label: 'Cantik' }
    ]
  };
  const HAIR_STYLE_OPTIONS = {
    male: [
      { id: 'short', label: 'Pendek' },
      { id: 'spiky', label: 'Jabrik' },
      { id: 'fringe', label: 'Poni' },
      { id: 'bondol', label: 'Bondol' }
    ],
    female: [
      { id: 'long', label: 'Panjang' },
      { id: 'ponytail', label: 'Kuncir' },
      { id: 'bob', label: 'Bob' },
      { id: 'bondol', label: 'Bondol' }
    ]
  };
  const ARENA_THEME_OPTIONS = [
    { id: 'forest', label: 'Hutan' },
    { id: 'ruins', label: 'Gedung Hancur' },
    { id: 'classic', label: 'Klasik' }
  ];
  const ARENA_WEATHER_OPTIONS = [
    { id: 'day', label: 'Siang' },
    { id: 'night', label: 'Malam' }
  ];
  const BOT_HAIR_STYLES = {
    male: ['short', 'spiky', 'fringe', 'bondol'],
    female: ['long', 'ponytail', 'bob', 'bondol']
  };
  let arenaLook = { theme: 'forest', weather: 'day' };
  try {
    const savedArena = JSON.parse(localStorage.getItem('sba_arena') || 'null');
    if (savedArena) {
      if (ARENA_THEME_OPTIONS.some(function (item) { return item.id === savedArena.theme; })) arenaLook.theme = savedArena.theme;
      if (ARENA_WEATHER_OPTIONS.some(function (item) { return item.id === savedArena.weather; })) arenaLook.weather = savedArena.weather;
    }
  } catch (e) {}
  function saveArenaLook() {
    try { localStorage.setItem('sba_arena', JSON.stringify(arenaLook)); } catch (e) {}
  }
  function arenaLabel(options, id, fallback) {
    const found = options.find(function (item) { return item.id === id; });
    return found ? found.label : fallback;
  }
  function arenaSummaryText() {
    return arenaLabel(ARENA_THEME_OPTIONS, arenaLook.theme, 'Hutan') + ' · ' +
      arenaLabel(ARENA_WEATHER_OPTIONS, arenaLook.weather, 'Siang');
  }
  function defaultHairStyle(gender) { return gender === 'female' ? 'long' : 'short'; }
  let playerLook = {
    gender: 'male', faceShape: 'normal', hairStyle: 'short', shirtStyle: 'hoodie', shirt: 0x4fc3f7,
    skin: 0xffe0c2, pants: 0x2b3145, hair: 0x2b2118
  };
  try {
    const savedLook = JSON.parse(localStorage.getItem('sba_look') || 'null');
    if (savedLook && (savedLook.gender === 'male' || savedLook.gender === 'female')) playerLook = Object.assign(playerLook, savedLook);
  } catch (e) {}
  (function normalizePlayerLook() {
    const faces = FACE_OPTIONS[playerLook.gender] || FACE_OPTIONS.male;
    if (!faces.some(function (face) { return face.id === playerLook.faceShape; })) playerLook.faceShape = faces[0].id;
    const hairs = HAIR_STYLE_OPTIONS[playerLook.gender] || HAIR_STYLE_OPTIONS.male;
    if (!hairs.some(function (hair) { return hair.id === playerLook.hairStyle; })) playerLook.hairStyle = defaultHairStyle(playerLook.gender);
  })();

  function savePlayerLook() {
    try { localStorage.setItem('sba_look', JSON.stringify(playerLook)); } catch (e) {}
  }

  function shirtCss(hex) {
    const found = SHIRT_COLORS.find(function (c) { return c.hex === hex; });
    return found ? found.css : '#4fc3f7';
  }

  function lookOf(i) {
    if (i === 0) return Object.assign({}, playerLook, { female: playerLook.gender === 'female', css: shirtCss(playerLook.shirt) });
    const female = i % 2 === 1;
    return {
      female: female,
      shirt: SHIRT_COLORS[i % SHIRT_COLORS.length].hex,
      shirtStyle: i % 3 === 0 ? 'hoodie' : (i % 3 === 1 ? 'jacket' : 'tee'),
      faceShape: female ? ['round', 'oval', 'beautiful'][i % 3] : ['strong', 'normal', 'ugly', 'handsome'][i % 4],
      hairStyle: BOT_HAIR_STYLES[female ? 'female' : 'male'][Math.floor(i / 2) % 4],
      pants: PANTS[(i * 3 + 1) % PANTS.length],
      skin: [0xffe0c2, 0xf1c27d, 0xe0a370, 0xc68642, 0x8d5524][(i * 2) % 5],
      hair: HAIRS[(i * 3) % HAIRS.length],
      css: SHIRT_COLORS[i % SHIRT_COLORS.length].css
    };
  }

  // ---------- toast / feed / clipboard ----------
  function toast(text, kind, ms) {
    const wrap = $('toast-wrap');
    if (!wrap) return;
    const el = document.createElement('div');
    el.className = 'toast' + (kind ? ' ' + kind : '');
    el.textContent = text;
    wrap.appendChild(el);
    while (wrap.children.length > 3) wrap.removeChild(wrap.firstChild);
    setTimeout(function () {
      el.classList.add('out');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 320);
    }, ms || 2200);
  }

  function addFeed(rank, name, isMe) {
    const feed = $('feed');
    const row = document.createElement('div');
    row.className = 'feed-row' + (isMe ? ' me' : '');
    const rk = document.createElement('span'); rk.className = 'rk'; rk.textContent = '#' + rank;
    const nm = document.createElement('b'); nm.textContent = name;
    const tx = document.createElement('span'); tx.textContent = isMe ? 'KAMU meledak!' : 'terkena ledakan';
    row.appendChild(rk); row.appendChild(nm); row.appendChild(tx);
    feed.insertBefore(row, feed.firstChild);
    while (feed.children.length > 5) feed.removeChild(feed.lastChild);
    setTimeout(function () {
      row.classList.add('out');
      setTimeout(function () { if (row.parentNode) row.parentNode.removeChild(row); }, 420);
    }, 5200);
  }

  function copyText(text, okMsg) {
    function fallback() {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.left = '-9999px'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      toast(ok ? okMsg : 'Gagal menyalin — salin manual ya', ok ? 'good' : 'warn');
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () { toast(okMsg, 'good'); }, fallback);
    } else fallback();
  }

  function vibrate(pattern) {
    try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) {}
  }

  // ---------- audio (WebAudio synth sederhana, tanpa file) ----------
  const sfx = (function () {
    let ctx = null, master = null, muted = false, noiseBuf = null;
    function ensure() {
      if (muted) return null;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!ctx) {
        try {
          ctx = new AC();
          master = ctx.createGain(); master.gain.value = 0.4; master.connect(ctx.destination);
        } catch (e) { ctx = null; return null; }
      }
      if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
      return ctx;
    }
    function tone(type, f0, f1, dur, vol, delay) {
      if (muted) return; const c = ensure(); if (!c) return;
      const t = c.currentTime + (delay || 0);
      const o = c.createOscillator(), g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(Math.max(20, f0), t);
      if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.04);
    }
    function noise(dur, vol, freq, q) {
      if (muted) return; const c = ensure(); if (!c) return;
      if (!noiseBuf) {
        noiseBuf = c.createBuffer(1, Math.floor(c.sampleRate * 1.2), c.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      const t = c.currentTime;
      const src = c.createBufferSource(); src.buffer = noiseBuf;
      const f = c.createBiquadFilter(); f.type = 'lowpass';
      f.frequency.setValueAtTime(freq, t);
      f.frequency.exponentialRampToValueAtTime(Math.max(60, freq * 0.16), t + dur);
      f.Q.value = q || 0.8;
      const g = c.createGain(); g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(master); src.start(t); src.stop(t + dur + 0.05);
    }
    return {
      unlock: function () { ensure(); },
      toggle: function () {
        muted = !muted;
        if (master) master.gain.value = muted ? 0 : 0.4;
        if (!muted) ensure();
        return muted;
      },
      click: function () { tone('triangle', 660, 880, 0.07, 0.16); },
      tick: function () { tone('square', 420, 420, 0.1, 0.14); },
      go: function () { tone('square', 620, 990, 0.24, 0.18); },
      attach: function () { tone('sawtooth', 200, 70, 0.42, 0.3); tone('square', 95, 60, 0.3, 0.16, 0.05); },
      tap: function (step) { tone('triangle', 300 + step * 44, 430 + step * 48, 0.05, 0.18); },
      detach: function () { tone('sine', 320, 900, 0.22, 0.24); noise(0.16, 0.1, 2400, 1.2); },
      boom: function (big) { noise(big ? 0.85 : 0.5, big ? 0.7 : 0.3, big ? 900 : 720, 0.9); tone('sine', big ? 135 : 110, 34, big ? 0.7 : 0.45, big ? 0.55 : 0.24); },
      shrink: function () { tone('sawtooth', 420, 190, 0.28, 0.1); },
      sudden: function () {
        for (let i = 0; i < 3; i++) {
          tone('sawtooth', 520, 780, 0.22, 0.2, i * 0.26);
          tone('sawtooth', 780, 520, 0.22, 0.2, i * 0.26 + 0.13);
        }
      },
      win: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone('triangle', f, f, 0.3, 0.22, i * 0.13); }); },
      lose: function () { [392, 330, 262, 196].forEach(function (f, i) { tone('triangle', f, f, 0.3, 0.17, i * 0.14); }); }
    };
  })();

  // ============================================================
  // SCENE 3D
  // ============================================================
  const touchMode = params.get('touch') === '1' ||
    (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
    (('ontouchstart' in window) && navigator.maxTouchPoints > 0);
  if (touchMode) document.documentElement.classList.add('touch');

  const W = 120, D = 120, WALL_T = 1.2, WALL_H = 3;
  const FRAGS = GL.FRAGS;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0f17);

  const cam = new THREE.OrthographicCamera(-40, 40, 40, -40, 1, 400);
  const tpCam = new THREE.PerspectiveCamera(60, 1, 0.1, 400);
  const CAM_TARGET = new THREE.Vector3(0, 0.6, 0);
  const CAM_DIR = new THREE.Vector3(1, 1, 1).normalize();
  const CAM_DIST = 110;
  const CAM_BASE = CAM_TARGET.clone().addScaledVector(CAM_DIR, CAM_DIST);
  const Y_AXIS = new THREE.Vector3(0, 1, 0);
  const TWO_PI = Math.PI * 2;
  const CAM_ROT_STEP = Math.PI * 2 / 3;
  const CAM_DRAG_SENS = 0.0082;     // rad per piksel drag (sekitar 255 px = 120°)
  const CAM_SMOOTH = 19;            // kecepatan kamera menyusul target
  const CAM_KEY_SPEED = 2.15;       // rad/detik saat menahan Q/E
  const CAM_INERTIA_DAMP = 3.6;
  const CAM_INERTIA_MAX = 7.5;
  function normAngle(a) { a %= TWO_PI; if (a < 0) a += TWO_PI; return a; }
  function angleDelta(from, to) { return ((to - from + Math.PI) % TWO_PI + TWO_PI) % TWO_PI - Math.PI; }
  let cameraRotation = 0;           // sudut kamera saat ini (halus, mengikuti target)
  let cameraTarget = 0;             // sudut tujuan hasil drag / tombol / Q-E
  let cameraInertia = 0;            // sisa momentum setelah drag dilepas
  let cameraPointer = null;
  const cameraPointers = new Map();
  let cameraSaveAccum = 0, cameraDirty = false;
  try {
    const savedRotation = parseFloat(localStorage.getItem('sba_map_rotation'));
    if (isFinite(savedRotation)) {
      cameraRotation = normAngle(savedRotation);
      cameraTarget = cameraRotation;
    }
  } catch (e) {}
  function markCameraDirty() { cameraDirty = true; }
  function flushCameraSave(dt, force) {
    cameraSaveAccum += dt || 0;
    if (!force) {
      if (!cameraDirty || cameraSaveAccum < 0.35) return;
    }
    cameraSaveAccum = 0; cameraDirty = false;
    try { localStorage.setItem('sba_map_rotation', String(cameraTarget)); } catch (e) {}
  }
  function updateCameraOrbit(dt, allowKeys) {
    dt = Math.max(0, Math.min(dt || 0, 0.1));
    let keyDir = 0;
    if (allowKeys && screen === 'game') {
      if (keys['KeyQ'] || keys['BracketLeft']) keyDir -= 1;
      if (keys['KeyE'] || keys['BracketRight']) keyDir += 1;
    }
    if (keyDir) {
      cameraInertia = 0;
      cameraTarget = normAngle(cameraTarget + keyDir * CAM_KEY_SPEED * dt);
      markCameraDirty();
    } else if (!cameraPointer && Math.abs(cameraInertia) > 0.002) {
      cameraTarget = normAngle(cameraTarget + cameraInertia * dt);
      cameraInertia *= Math.exp(-dt * CAM_INERTIA_DAMP);
      markCameraDirty();
    } else if (!cameraPointer) {
      cameraInertia = 0;
    }
    const diff = angleDelta(cameraRotation, cameraTarget);
    if (Math.abs(diff) > 0.00004) {
      cameraRotation = normAngle(cameraRotation + diff * (1 - Math.exp(-dt * CAM_SMOOTH)));
    } else if (cameraRotation !== cameraTarget) {
      cameraRotation = cameraTarget;
    }
    if (screen !== 'game' && cameraRotation !== lastFitRotation) fitCamera();
    if (cameraDirty) flushCameraSave(dt, false);
  }
  window.addEventListener('pagehide', function () { flushCameraSave(0, true); });
  const CAM_FWD = CAM_DIR.clone().negate();
  const CAM_RIGHT = new THREE.Vector3().crossVectors(CAM_FWD, new THREE.Vector3(0, 1, 0)).normalize();
  const CAM_SCREEN_UP = new THREE.Vector3().crossVectors(CAM_RIGHT, CAM_FWD).normalize();
  let baseViewH = 80;
  let baseViewW = 80;

  // Perangkat dengan RAM/CPU terbatas memakai resolusi dan bayangan lebih ringan.
  const lightDevice = (navigator.deviceMemory && navigator.deviceMemory <= 4) || navigator.hardwareConcurrency <= 2;
  const lowGfx = params.get('gfx') === 'low' || (params.get('gfx') !== 'high' && lightDevice);
  const renderer = new THREE.WebGLRenderer({ antialias: !lowGfx, powerPreference: 'high-performance' });
  renderer.setPixelRatio(manualClock ? 0.5 : Math.min(window.devicePixelRatio || 1, lowGfx ? 1 : 1.5));
  renderer.domElement.style.touchAction = 'none';
  renderer.shadowMap.enabled = !lowGfx;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  $('stage').appendChild(renderer.domElement);

  // framing: proyeksikan kotak arena ke bidang kamera supaya selalu pas
  // pada setiap sudut orbit 120°.
  cam.position.copy(CAM_BASE);
  cam.up.set(0, 1, 0);
  cam.lookAt(CAM_TARGET);
  cam.updateMatrixWorld(true);

  const camBoundPoints = (function () {
    const half = W / 2 + WALL_T / 2 + 0.1;
    const points = [];
    for (let ix = -1; ix <= 1; ix += 2) {
      for (let iz = -1; iz <= 1; iz += 2) {
        for (let iy = 0; iy < 2; iy++) {
          points.push(new THREE.Vector3(ix * half, iy ? WALL_H + 0.24 : 0, iz * half).sub(CAM_TARGET));
        }
      }
    }
    return points;
  })();

  let lastRenderW = 0, lastRenderH = 0, lastFitRotation = NaN;
  function fitCamera() {
    const aspect = window.innerWidth / window.innerHeight;
    const cr = Math.cos(cameraRotation), sr = Math.sin(cameraRotation);
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < camBoundPoints.length; i++) {
      const pt = camBoundPoints[i];
      // Kamera mengorbit +cameraRotation, jadi sudut pandang ekuivalen dengan
      // memutar titik arena -cameraRotation sebelum diproyeksikan ke kamera dasar.
      const rx = cr * pt.x - sr * pt.z;
      const rz = sr * pt.x + cr * pt.z;
      const px = rx * CAM_RIGHT.x + rz * CAM_RIGHT.z;
      const py = rx * CAM_SCREEN_UP.x + pt.y * CAM_SCREEN_UP.y + rz * CAM_SCREEN_UP.z;
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
    const bw = maxX - minX;
    const bh = maxY - minY;
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const mapFill = 0.94;
    baseViewH = Math.max(bh / mapFill, (bw / mapFill) / aspect);
    baseViewW = baseViewH * aspect;
    const viewH = baseViewH;
    const viewW = baseViewW;
    cam.left = cx - viewW / 2; cam.right = cx + viewW / 2;
    cam.top = cy + viewH / 2; cam.bottom = cy - viewH / 2;
    cam.updateProjectionMatrix();
    lastFitRotation = cameraRotation;
    tpCam.aspect = aspect;
    tpCam.updateProjectionMatrix();
    if (lastRenderW !== window.innerWidth || lastRenderH !== window.innerHeight) {
      lastRenderW = window.innerWidth; lastRenderH = window.innerHeight;
      renderer.setSize(window.innerWidth, window.innerHeight);
    }
  }
  fitCamera();
  window.addEventListener('resize', fitCamera);

  // ---------- lights ----------
  const hemi = new THREE.HemisphereLight(0xcfe0ff, 0x1a2030, 0.62);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1dd, 0.95);
  sun.position.set(22, 52, -30);
  sun.castShadow = !lowGfx;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -110; sun.shadow.camera.right = 110;
  sun.shadow.camera.top = 110; sun.shadow.camera.bottom = -110;
  sun.shadow.camera.near = 5; sun.shadow.camera.far = 150;
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  const rim = new THREE.DirectionalLight(0x6ea8ff, 0.4);
  rim.position.set(-26, 30, 34);
  scene.add(rim);

  // ---------- langit dinamis (kubah gradasi, awan, matahari/bulan, bintang) ----------
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 8; skyCanvas.height = 256;
  const skyCtx = skyCanvas.getContext('2d');
  const skyTexture = new THREE.CanvasTexture(skyCanvas);
  skyTexture.minFilter = THREE.LinearFilter;
  skyTexture.magFilter = THREE.LinearFilter;
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(270, 24, 16),
    new THREE.MeshBasicMaterial({ map: skyTexture, side: THREE.BackSide, fog: false, depthWrite: false })
  );
  skyDome.renderOrder = -20; skyDome.frustumCulled = false; scene.add(skyDome);

  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, fog: false, depthWrite: false });
  const cloudGeo = new THREE.IcosahedronGeometry(1, 1);
  const cloudGroup = new THREE.Group();
  const cloudRng = makeThemeRng(0xc10d5);
  for (let i = 0; i < 7; i++) {
    const ang = (i / 7) * TWO_PI + cloudRng() * 0.5;
    const dist = 150 + cloudRng() * 55;
    const cloud = new THREE.Group();
    cloud.position.set(Math.cos(ang) * dist, 56 + cloudRng() * 26, Math.sin(ang) * dist);
    for (let k = 0; k < 4; k++) {
      const blob = new THREE.Mesh(cloudGeo, cloudMat);
      blob.position.set((k - 1.5) * 5.2 + (cloudRng() - 0.5) * 2.2, (cloudRng() - 0.5) * 1.6, (cloudRng() - 0.5) * 3.5);
      const s = 3.4 + cloudRng() * 2.8;
      blob.scale.set(s * (1.3 + cloudRng() * 0.5), s * 0.55, s);
      blob.rotation.y = cloudRng() * TWO_PI;
      blob.renderOrder = -18;
      cloud.add(blob);
    }
    cloudGroup.add(cloud);
  }
  scene.add(cloudGroup);

  const sunDisc = new THREE.Mesh(
    new THREE.CircleGeometry(13, 36),
    new THREE.MeshBasicMaterial({ color: 0xfff1c2, fog: false, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide })
  );
  sunDisc.position.set(22, 52, -30).normalize().multiplyScalar(236);
  sunDisc.lookAt(0, 0, 0);
  sunDisc.renderOrder = -19; scene.add(sunDisc);

  const starCount = 280;
  const starPositions = new Float32Array(starCount * 3);
  const starRng = makeThemeRng(0x57a25);
  for (let i = 0; i < starCount; i++) {
    const a = starRng() * TWO_PI;
    const y = 0.12 + starRng() * 0.88;
    const r = Math.sqrt(Math.max(0, 1 - y * y)) * 244;
    starPositions[i * 3] = Math.cos(a) * r;
    starPositions[i * 3 + 1] = y * 244;
    starPositions[i * 3 + 2] = Math.sin(a) * r;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
    color: 0xdbe8ff, size: 1.65, sizeAttenuation: true, transparent: true, opacity: 0.85,
    depthWrite: false, fog: false
  }));
  stars.renderOrder = -19; stars.frustumCulled = false; stars.visible = false; scene.add(stars);

  function paintSky(style, isNight) {
    const top = new THREE.Color(style.bg);
    const horizon = new THREE.Color(style.fogColor);
    if (isNight) {
      top.multiplyScalar(0.6);
      horizon.lerp(new THREE.Color(0xb9d1ff), 0.2);
    } else {
      top.multiplyScalar(0.78);
      horizon.lerp(new THREE.Color(0xffffff), 0.5);
    }
    const g = skyCtx.createLinearGradient(0, 0, 0, skyCanvas.height);
    g.addColorStop(0, '#' + top.getHexString());
    g.addColorStop(0.36, '#' + top.clone().lerp(horizon, 0.55).getHexString());
    g.addColorStop(0.5, '#' + horizon.getHexString());
    g.addColorStop(1, '#' + horizon.clone().multiplyScalar(0.86).getHexString());
    skyCtx.fillStyle = g; skyCtx.fillRect(0, 0, skyCanvas.width, skyCanvas.height);
    skyTexture.needsUpdate = true;
  }

  // ---------- tekstur prosedural lantai & dinding ----------
  function makeCanvasTexture(size, draw, repeatX, repeatY) {
    const tile = document.createElement('canvas'); tile.width = tile.height = size;
    draw(tile.getContext('2d'), size);
    const tex = new THREE.CanvasTexture(tile);
    // Cermin-sambung membuat motif acak/grid mulus di batas ubin tanpa mipmap seam.
    tex.wrapS = tex.wrapT = THREE.MirroredRepeatWrapping;
    tex.repeat.set(repeatX || 1, repeatY || 1);
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 1);
    return tex;
  }

  function drawForestFloor(x, s) {
    const rng = makeThemeRng(0x1f0e57);
    x.fillStyle = '#35633b'; x.fillRect(0, 0, s, s);
    const tones = ['#2d5834', '#3c7044', '#29522f', '#448052', '#3a6a3a', '#4a7f45'];
    for (let i = 0; i < 95; i++) {
      const cx = rng() * s, cy = rng() * s, r = 16 + rng() * 58;
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      const col = tones[i % tones.length];
      g.addColorStop(0, col + 'b0'); g.addColorStop(1, col + '00');
      x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    const blades = ['#5b9a57', '#4c8a4d', '#2a5630', '#66a65d', '#3a703d'];
    for (let i = 0; i < 3000; i++) {
      const px = rng() * s, py = rng() * s, len = 3 + rng() * 7, lean = (rng() - 0.5) * 4;
      x.strokeStyle = blades[i % blades.length];
      x.globalAlpha = 0.28 + rng() * 0.34;
      x.lineWidth = rng() < 0.2 ? 2 : 1;
      x.beginPath(); x.moveTo(px, py); x.lineTo(px + lean, py - len); x.stroke();
    }
    for (let i = 0; i < 90; i++) {
      x.fillStyle = ['#dfe9a7', '#9fd18a', '#f2e6a2'][i % 3];
      x.globalAlpha = 0.32;
      x.beginPath(); x.arc(rng() * s, rng() * s, 1 + rng() * 1.3, 0, TWO_PI); x.fill();
    }
    x.globalAlpha = 1;
  }
  function drawRuinsFloor(x, s) {
    const rng = makeThemeRng(0x2b1a5);
    x.fillStyle = '#6b665f'; x.fillRect(0, 0, s, s);
    for (let gy = 0; gy < 4; gy++) {
      for (let gx = 0; gx < 4; gx++) {
        x.fillStyle = ['#6f6a62', '#68635c', '#746e65', '#635e58'][Math.floor(rng() * 4)];
        x.fillRect(gx * s / 4, gy * s / 4, s / 4, s / 4);
      }
    }
    for (let i = 0; i < 44; i++) {
      const cx = rng() * s, cy = rng() * s, r = 18 + rng() * 55;
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      const col = i % 3 === 0 ? '#5d644f' : (i % 3 === 1 ? '#56514b' : '#80796d');
      g.addColorStop(0, col + '55'); g.addColorStop(1, col + '00');
      x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    x.strokeStyle = 'rgba(35,32,29,0.55)'; x.lineWidth = 3;
    for (let i = 0; i <= 4; i++) {
      x.beginPath(); x.moveTo(i * s / 4, 0); x.lineTo(i * s / 4, s); x.stroke();
      x.beginPath(); x.moveTo(0, i * s / 4); x.lineTo(s, i * s / 4); x.stroke();
    }
    x.strokeStyle = 'rgba(255,245,230,0.10)'; x.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      x.beginPath(); x.moveTo(i * s / 4 + 2, 0); x.lineTo(i * s / 4 + 2, s); x.stroke();
      x.beginPath(); x.moveTo(0, i * s / 4 + 2); x.lineTo(s, i * s / 4 + 2); x.stroke();
    }
    for (let i = 0; i < 18; i++) {
      let px = rng() * s, py = rng() * s;
      x.strokeStyle = 'rgba(28,25,22,0.55)'; x.lineWidth = 1 + rng() * 0.8;
      x.beginPath(); x.moveTo(px, py);
      for (let k = 0; k < 5; k++) { px += (rng() - 0.5) * 38; py += (rng() - 0.5) * 38; x.lineTo(px, py); }
      x.stroke();
    }
    for (let i = 0; i < 900; i++) {
      x.fillStyle = rng() < 0.5 ? 'rgba(255,245,230,0.10)' : 'rgba(20,18,16,0.14)';
      const sz = 0.8 + rng() * 1.8;
      x.fillRect(rng() * s, rng() * s, sz, sz);
    }
  }
  function drawClassicFloor(x, s) {
    const rng = makeThemeRng(0xc1a551c);
    x.fillStyle = '#2b3a54'; x.fillRect(0, 0, s, s);
    const n = 4, cell = s / n;
    for (let gy = 0; gy < n; gy++) {
      for (let gx = 0; gx < n; gx++) {
        x.fillStyle = ['#2d3d58', '#2a3850', '#31425e', '#28364c'][(gx + gy * 2) % 4];
        x.fillRect(gx * cell + 2, gy * cell + 2, cell - 4, cell - 4);
        x.strokeStyle = 'rgba(125,170,230,0.16)'; x.lineWidth = 1.2;
        x.strokeRect(gx * cell + 9, gy * cell + 9, cell - 18, cell - 18);
      }
    }
    x.strokeStyle = 'rgba(10,15,25,0.85)'; x.lineWidth = 4;
    for (let i = 0; i <= n; i++) {
      x.beginPath(); x.moveTo(i * cell, 0); x.lineTo(i * cell, s); x.stroke();
      x.beginPath(); x.moveTo(0, i * cell); x.lineTo(s, i * cell); x.stroke();
    }
    x.strokeStyle = 'rgba(95,208,245,0.28)'; x.lineWidth = 1.5;
    for (let i = 0; i <= n; i++) {
      x.beginPath(); x.moveTo(i * cell + 3, 0); x.lineTo(i * cell + 3, s); x.stroke();
      x.beginPath(); x.moveTo(0, i * cell + 3); x.lineTo(s, i * cell + 3); x.stroke();
    }
    for (let i = 0; i < 160; i++) {
      x.fillStyle = rng() < 0.55 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.10)';
      x.fillRect(rng() * s, rng() * s, 2 + rng() * 5, 1 + rng() * 2);
    }
  }
  const floorTextures = {
    forest: makeCanvasTexture(512, drawForestFloor, 9, 9),
    ruins: makeCanvasTexture(512, drawRuinsFloor, 9, 9),
    classic: makeCanvasTexture(512, drawClassicFloor, 8, 8)
  };

  // tekstur dinding netral (diwarnai oleh material.color tema)
  function drawWallTexture(kind) {
    return function (x, s) {
      const rng = makeThemeRng(kind === 'tech' ? 0x7ec4a : (kind === 'concrete' ? 0xc0c0a : 0x305527));
      x.fillStyle = '#f4f4f4'; x.fillRect(0, 0, s, s);
      if (kind === 'moss') {
        const rows = 4, rowH = s / rows;
        for (let r = 0; r < rows; r++) {
          const y = r * rowH;
          let bx = r % 2 ? -rowH * 0.55 : 0;
          while (bx < s) {
            const bw = rowH * (1.1 + rng() * 0.7);
            x.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.07)';
            x.fillRect(bx + 2, y + 2, bw - 4, rowH - 4);
            x.fillStyle = 'rgba(25,35,25,0.5)';
            x.fillRect(bx - 1, y, 3, rowH);
            bx += bw;
          }
          x.fillStyle = 'rgba(25,35,25,0.42)';
          x.fillRect(0, y - 1, s, 3);
        }
        for (let i = 0; i < 34; i++) {
          const cx = rng() * s, cy = rng() * s, r = 5 + rng() * 16;
          x.fillStyle = 'rgba(150,205,115,0.20)';
          x.beginPath(); x.ellipse(cx, cy, r, r * 0.6, rng() * 3, 0, TWO_PI); x.fill();
        }
        for (let i = 0; i < 320; i++) {
          x.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.14)';
          x.fillRect(rng() * s, rng() * s, 1 + rng() * 2.5, 1 + rng() * 2.5);
        }
      } else if (kind === 'concrete') {
        x.fillStyle = 'rgba(0,0,0,0.06)';
        for (let i = 0; i < 26; i++) x.fillRect(rng() * s, rng() * s, 20 + rng() * 70, 8 + rng() * 24);
        x.strokeStyle = 'rgba(30,28,25,0.42)'; x.lineWidth = 3;
        for (let i = 0; i < 2; i++) {
          const y = i * s / 2 + 1;
          x.beginPath(); x.moveTo(0, y); x.lineTo(s, y); x.stroke();
          const px = i * s / 2 + s / 4;
          x.beginPath(); x.moveTo(px, i * s / 2); x.lineTo(px, (i + 1) * s / 2); x.stroke();
        }
        x.strokeStyle = 'rgba(255,255,255,0.22)'; x.lineWidth = 1.5;
        x.beginPath(); x.moveTo(0, 3); x.lineTo(s, 3); x.stroke();
        for (let i = 0; i < 8; i++) {
          x.fillStyle = 'rgba(25,23,21,0.32)';
          x.beginPath(); x.arc(rng() * s, rng() * s, 2.2, 0, TWO_PI); x.fill();
        }
        for (let i = 0; i < 7; i++) {
          let px = rng() * s, py = rng() * s;
          x.strokeStyle = 'rgba(28,25,22,0.45)'; x.lineWidth = 1.2;
          x.beginPath(); x.moveTo(px, py);
          for (let k = 0; k < 5; k++) { px += (rng() - 0.5) * 36; py += (rng() - 0.5) * 42; x.lineTo(px, py); }
          x.stroke();
        }
        for (let i = 0; i < 380; i++) {
          x.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.12)';
          const sz = 1 + rng() * 2.5;
          x.fillRect(rng() * s, rng() * s, sz, sz);
        }
      } else {
        // panel teknologi: bingkai, garis aksen, baut
        x.strokeStyle = 'rgba(25,32,45,0.55)'; x.lineWidth = 4;
        x.strokeRect(7, 7, s - 14, s - 14);
        x.strokeStyle = 'rgba(255,255,255,0.35)'; x.lineWidth = 1.5;
        x.strokeRect(13, 13, s - 26, s - 26);
        x.fillStyle = 'rgba(0,0,0,0.14)';
        x.fillRect(0, s * 0.64, s, s * 0.13);
        x.fillStyle = 'rgba(255,255,255,0.5)';
        for (let i = 0; i < 4; i++) x.fillRect(34 + i * 46, s * 0.30, 30, 5);
        x.fillStyle = 'rgba(0,0,0,0.35)';
        [[20, 20], [s - 20, 20], [20, s - 20], [s - 20, s - 20]].forEach(function (p) {
          x.beginPath(); x.arc(p[0], p[1], 4.2, 0, TWO_PI); x.fill();
        });
        x.fillStyle = 'rgba(0,0,0,0.12)';
        for (let i = 0; i < 170; i++) x.fillRect(rng() * s, rng() * s, 1 + rng() * 3, 1 + rng() * 2);
      }
    };
  }
  const wallTextures = {
    forest: makeCanvasTexture(256, drawWallTexture('moss'), 1, 1),
    ruins: makeCanvasTexture(256, drawWallTexture('concrete'), 1, 1),
    classic: makeCanvasTexture(256, drawWallTexture('tech'), 1, 1)
  };
  function tileBoxUV(geo, w, h, d, tileW, tileH) {
    const uv = geo.attributes.uv;
    const spans = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]; // +x -x +y -y +z -z
    for (let f = 0; f < 6; f++) {
      const su = spans[f][0] / tileW, sv = spans[f][1] / tileH;
      for (let k = 0; k < 4; k++) {
        const idx = f * 4 + k;
        uv.setXY(idx, uv.getX(idx) * su, uv.getY(idx) * sv);
      }
    }
    uv.needsUpdate = true;
  }

  // ---------- arena floor ----------
  const apron = new THREE.Mesh(new THREE.BoxGeometry(W + 8, 0.6, D + 8), new THREE.MeshStandardMaterial({ color: 0x161d2b, roughness: 0.95 }));
  apron.position.y = -0.55; apron.receiveShadow = true; scene.add(apron);
  const floorMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0.02, map: floorTextures.forest });
  const floor = new THREE.Mesh(new THREE.BoxGeometry(W, 0.5, D), floorMat);
  floor.position.y = -0.25; floor.receiveShadow = true; scene.add(floor);
  const grid = new THREE.GridHelper(W, 20, 0x4c5f7d, 0x3a4860);
  grid.position.y = 0.016; grid.material.transparent = true; grid.material.opacity = 0.85; scene.add(grid);

  // emblem lantai arena (ring dekoratif, bukan rintangan)
  const emblemMat = new THREE.MeshBasicMaterial({ color: 0xd7f2b0, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
  const arenaEmblem = new THREE.Group();
  const emblemRingOuter = new THREE.Mesh(new THREE.RingGeometry(26.6, 27.15, 72), emblemMat);
  emblemRingOuter.rotation.x = -Math.PI / 2; arenaEmblem.add(emblemRingOuter);
  const emblemRingInner = new THREE.Mesh(new THREE.RingGeometry(21.7, 22.08, 64), emblemMat);
  emblemRingInner.rotation.x = -Math.PI / 2; arenaEmblem.add(emblemRingInner);
  for (let i = 0; i < 4; i++) {
    const arc = new THREE.Mesh(new THREE.RingGeometry(17.0, 17.38, 24, 1, i * Math.PI / 2 + 0.14, Math.PI / 2 - 0.28), emblemMat);
    arc.rotation.x = -Math.PI / 2; arenaEmblem.add(arc);
  }
  arenaEmblem.position.y = 0.03; scene.add(arenaEmblem);

  // ---------- walls ----------
  const wallMat = {
    innerBody: new THREE.MeshStandardMaterial({ color: 0x8f9bb3, roughness: 0.82, map: wallTextures.forest }),
    innerCap: new THREE.MeshStandardMaterial({ color: 0xc9d4e6, roughness: 0.72 }),
    outerBody: new THREE.MeshStandardMaterial({ color: 0x3f4d68, roughness: 0.86, map: wallTextures.forest }),
    outerCap: new THREE.MeshStandardMaterial({ color: 0x59b9df, roughness: 0.6, emissive: 0x082b3a, emissiveIntensity: 0.45 }),
    plinth: new THREE.MeshStandardMaterial({ color: 0x243a28, roughness: 0.94 })
  };
  function addWall(x, z, w, d, bodyMat, capMat) {
    const bodyGeo = new THREE.BoxGeometry(w, WALL_H, d);
    tileBoxUV(bodyGeo, w, WALL_H, d, 4, 3);
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.set(x, WALL_H / 2, z); body.castShadow = true; body.receiveShadow = true; scene.add(body);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.18, d + 0.14), capMat);
    cap.position.set(x, WALL_H + 0.09, z); cap.castShadow = true; cap.receiveShadow = true; scene.add(cap);
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.34, d + 0.16), wallMat.plinth);
    plinth.position.set(x, 0.17, z); plinth.castShadow = false; plinth.receiveShadow = true; scene.add(plinth);
    return [body, cap, plinth];
  }
  const T = WALL_T;
  addWall(0, -D / 2, W + T * 2, T, wallMat.outerBody, wallMat.outerCap);
  addWall(0, D / 2, W + T * 2, T, wallMat.outerBody, wallMat.outerCap);
  addWall(-W / 2, 0, T, D + T * 2, wallMat.outerBody, wallMat.outerCap);
  addWall(W / 2, 0, T, D + T * 2, wallMat.outerBody, wallMat.outerCap);
  const innerWalls = FRAGS.map(function (f) { return addWall(f[0], f[1], f[2], f[3], wallMat.innerBody, wallMat.innerCap); });
  function applyWalls(ids) {
    for (let i = 0; i < innerWalls.length; i++) {
      const on = ids.indexOf(i) >= 0;
      for (let j = 0; j < innerWalls[i].length; j++) innerWalls[i][j].visible = on;
    }
  }

  // ---------- bantalan spawn bom di lantai arena ----------
  const padBaseMat = new THREE.MeshStandardMaterial({ color: 0x1b2434, roughness: 0.55, metalness: 0.42 });
  const padDeckMat = new THREE.MeshStandardMaterial({ color: 0x2b3a52, roughness: 0.5, metalness: 0.35 });
  const padGlowMat = new THREE.MeshBasicMaterial({ color: 0xff7a3b, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false });
  const padGlowMatSoft = new THREE.MeshBasicMaterial({ color: 0xffc46b, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false });
  const padBaseGeo = new THREE.CylinderGeometry(3.2, 3.45, 0.14, 32);
  const padDeckGeo = new THREE.CylinderGeometry(2.82, 2.96, 0.08, 32);
  const padRingGeo = new THREE.RingGeometry(2.46, 2.72, 40); padRingGeo.rotateX(-Math.PI / 2);
  const padOuterGeo = new THREE.RingGeometry(3.46, 3.62, 48); padOuterGeo.rotateX(-Math.PI / 2);
  const padTickGeo = new THREE.BoxGeometry(0.56, 0.035, 0.18);
  const padGroups = [];
  GL.BOMB_SPAWNS.forEach(function (sp, idx) {
    const g = new THREE.Group(); g.position.set(sp.x, 0, sp.z);
    const base = new THREE.Mesh(padBaseGeo, padBaseMat); base.position.y = 0.07; base.receiveShadow = true; g.add(base);
    const deck = new THREE.Mesh(padDeckGeo, padDeckMat); deck.position.y = 0.15; deck.receiveShadow = true; g.add(deck);
    const ring = new THREE.Mesh(padRingGeo, padGlowMat); ring.position.y = 0.205; g.add(ring);
    const outer = new THREE.Mesh(padOuterGeo, padGlowMatSoft); outer.position.y = 0.038; g.add(outer);
    const ticks = new THREE.Group();
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TWO_PI;
      const tick = new THREE.Mesh(padTickGeo, padGlowMat);
      tick.position.set(Math.cos(a) * 3.02, 0.205, Math.sin(a) * 3.02);
      tick.rotation.y = -a;
      ticks.add(tick);
    }
    g.add(ticks);
    scene.add(g);
    padGroups.push({ g: g, ring: ring, outer: outer, ticks: ticks, x: sp.x, z: sp.z, phase: idx * 2.1 });
  });
  function updateArenaDecor(t) {
    arenaEmblem.rotation.y = t * 0.03;
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.4);
    padGlowMat.opacity = 0.46 + 0.26 * pulse;
    padGlowMatSoft.opacity = 0.26 + 0.22 * (0.5 + 0.5 * Math.sin(t * 2.0 + 1.1));
    for (let i = 0; i < padGroups.length; i++) {
      const pad = padGroups[i];
      pad.g.position.x = pad.x; pad.g.position.z = pad.z;
      pad.g.visible = Math.abs(pad.x) < visHalf - 2.5 && Math.abs(pad.z) < visHalf - 2.5;
      pad.ticks.rotation.y = t * 0.42 + pad.phase;
      const sc = 1 + 0.035 * Math.sin(t * 3.1 + pad.phase);
      pad.ring.scale.setScalar(sc); pad.outer.scale.setScalar(2 - sc);
    }
  }

  // ---------- batas arena menyusut (force field + zona gelap di luar) ----------
  const boundaryMat = new THREE.MeshBasicMaterial({ color: 0x5fd0f5, transparent: true, opacity: 0.9 });
  const boundaryGroup = new THREE.Group();
  const beamGeo = new THREE.BoxGeometry(1, 1, 1);
  for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(beamGeo, boundaryMat); m.position.y = 0.3; boundaryGroup.add(m); }
  scene.add(boundaryGroup);
  const dangerMat = new THREE.MeshBasicMaterial({ color: 0x04060b, transparent: true, opacity: 0.68, depthWrite: false });
  const dangerGroup = new THREE.Group();
  const planeGeo = new THREE.PlaneGeometry(1, 1); planeGeo.rotateX(-Math.PI / 2);
  for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(planeGeo, dangerMat); m.position.y = 0.045; dangerGroup.add(m); }
  scene.add(dangerGroup);
  let visHalf = 60;
  function setBoundaryVisual(h) {
    h = clamp(h, 23, 60);
    const TT = 0.4, H = 0.62, side = 2 * h;
    const b = boundaryGroup.children; // 0:-z 1:+z 2:-x 3:+x
    b[0].scale.set(side + TT, H, TT); b[0].position.set(0, 0.3, -h);
    b[1].scale.set(side + TT, H, TT); b[1].position.set(0, 0.3, h);
    b[2].scale.set(TT, H, side + TT); b[2].position.set(-h, 0.3, 0);
    b[3].scale.set(TT, H, side + TT); b[3].position.set(h, 0.3, 0);
    const gap = 60 - h;
    const d = dangerGroup.children; // 0:-z 1:+z 2:-x 3:+x
    if (gap > 0.01) {
      dangerGroup.visible = true;
      d[0].scale.set(120, 1, gap); d[0].position.set(0, 0.045, -(h + gap / 2));
      d[1].scale.set(120, 1, gap); d[1].position.set(0, 0.045, (h + gap / 2));
      d[2].scale.set(gap, 1, side); d[2].position.set(-(h + gap / 2), 0.045, 0);
      d[3].scale.set(gap, 1, side); d[3].position.set((h + gap / 2), 0.045, 0);
    } else dangerGroup.visible = false;
  }
  setBoundaryVisual(60);

  // ---------- tema arena + cuaca siang/malam ----------
  const ARENA_STYLES = {
    forest: {
      day: {
        bg: 0x6fa9be, fogColor: 0x7ea89c, fogDensity: 0.0028,
        hemiSky: 0xc8e6f2, hemiGround: 0x243c26, hemiInt: 0.68,
        sunColor: 0xfff0cc, sunInt: 1.02, rimColor: 0x86c4ea, rimInt: 0.24,
        floor: 0x2a5633, apron: 0x1a3625, outer: 0x142d1d,
        wallBody: 0x3f5d3f, wallCap: 0x6f9f5a, outerBody: 0x2c4735, outerCap: 0x5b8d55,
        grid: false
      },
      night: {
        bg: 0x060d18, fogColor: 0x0a1a2a, fogDensity: 0.0058,
        hemiSky: 0x4f73aa, hemiGround: 0x081511, hemiInt: 0.72,
        sunColor: 0xa8c6ff, sunInt: 0.94, rimColor: 0x4c84c8, rimInt: 0.42,
        floor: 0x16382d, apron: 0x0d211d, outer: 0x0a1c18,
        wallBody: 0x2e473c, wallCap: 0x486951, outerBody: 0x1d332e, outerCap: 0x3c5a49,
        grid: false
      }
    },
    ruins: {
      day: {
        bg: 0x9ea9a7, fogColor: 0xb1a797, fogDensity: 0.0034,
        hemiSky: 0xe4dfd4, hemiGround: 0x3d3730, hemiInt: 0.66,
        sunColor: 0xffdfb4, sunInt: 1.04, rimColor: 0x9fb9d0, rimInt: 0.24,
        floor: 0x5b544b, apron: 0x3e3934, outer: 0x36322e,
        wallBody: 0x756f67, wallCap: 0x9a9183, outerBody: 0x59554f, outerCap: 0x8a8478,
        grid: false
      },
      night: {
        bg: 0x0a0f1a, fogColor: 0x101622, fogDensity: 0.005,
        hemiSky: 0x6a82b8, hemiGround: 0x20212d, hemiInt: 0.82,
        sunColor: 0xb9ceff, sunInt: 1.02, rimColor: 0x7d9bd0, rimInt: 0.38,
        floor: 0x34363f, apron: 0x23252d, outer: 0x1b1d26,
        wallBody: 0x646570, wallCap: 0x858792, outerBody: 0x54555f, outerCap: 0x7e808c,
        grid: false
      }
    },
    classic: {
      day: {
        bg: 0x18263a, fogColor: 0x1a2940, fogDensity: 0.0028,
        hemiSky: 0xdbe8ff, hemiGround: 0x222d3a, hemiInt: 0.74,
        sunColor: 0xfff1dd, sunInt: 1.02, rimColor: 0x6ea8ff, rimInt: 0.32,
        floor: 0x34425b, apron: 0x182130, outer: 0x111927,
        wallBody: 0x8f9bb3, wallCap: 0xc9d4e6, outerBody: 0x3f4d68, outerCap: 0x59b9df,
        grid: true, gridOpacity: 0.26
      },
      night: {
        bg: 0x070b13, fogColor: 0x070b13, fogDensity: 0.0042,
        hemiSky: 0x4f67a0, hemiGround: 0x0b111c, hemiInt: 0.63,
        sunColor: 0xaac4ff, sunInt: 0.78, rimColor: 0x52b9e8, rimInt: 0.46,
        floor: 0x1d2738, apron: 0x101722, outer: 0x0c111b,
        wallBody: 0x515c72, wallCap: 0x7c879f, outerBody: 0x2a3448, outerCap: 0x3c8bab,
        grid: true, gridOpacity: 0.2
      }
    }
  };

  const outerGround = new THREE.Mesh(
    new THREE.BoxGeometry(230, 0.2, 230),
    new THREE.MeshStandardMaterial({ color: 0x1f3b28, roughness: 0.98 })
  );
  outerGround.position.y = -0.36; outerGround.receiveShadow = true; scene.add(outerGround);

  function makeThemeRng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }
  function fragOccupied(x, z, pad) {
    for (let i = 0; i < FRAGS.length; i++) {
      const f = FRAGS[i];
      if (Math.abs(x - f[0]) < f[2] / 2 + pad && Math.abs(z - f[1]) < f[3] / 2 + pad) return true;
    }
    return false;
  }

  // ----- HUTAN -----
  const forestGroup = new THREE.Group(); forestGroup.name = 'tema-hutan'; scene.add(forestGroup);
  const forestNightGroup = new THREE.Group(); forestGroup.add(forestNightGroup);
  const treeTrunkMat = new THREE.MeshStandardMaterial({ color: 0x5a3b26, roughness: 0.94 });
  const leafMats = [
    new THREE.MeshStandardMaterial({ color: 0x2c7037, roughness: 0.88 }),
    new THREE.MeshStandardMaterial({ color: 0x3b803f, roughness: 0.88 }),
    new THREE.MeshStandardMaterial({ color: 0x23602e, roughness: 0.9 }),
    new THREE.MeshStandardMaterial({ color: 0x428a45, roughness: 0.86 })
  ];
  const treeTrunkGeo = new THREE.CylinderGeometry(0.38, 0.66, 3.8, 6);
  const pineLowerGeo = new THREE.ConeGeometry(2.7, 4.1, 7);
  const pineUpperGeo = new THREE.ConeGeometry(2.0, 3.2, 7);
  const leafBlobGeo = new THREE.IcosahedronGeometry(2.1, 0);
  const bushGeo = new THREE.IcosahedronGeometry(1.0, 0);
  const rockGeo = new THREE.DodecahedronGeometry(1.05, 0);
  const forestRockMat = new THREE.MeshStandardMaterial({ color: 0x6d7168, roughness: 0.95 });
  const forestRng = makeThemeRng(0x51a7f00d);

  function addForestTree(x, z, scale, broadleaf, matIdx) {
    const tree = new THREE.Group();
    tree.position.set(x, -0.26, z);
    const trunk = new THREE.Mesh(treeTrunkGeo, treeTrunkMat);
    trunk.position.y = 1.9 * scale; trunk.scale.set(scale, scale, scale); tree.add(trunk);
    if (broadleaf) {
      const m1 = leafMats[matIdx % leafMats.length];
      const m2 = leafMats[(matIdx + 1) % leafMats.length];
      const main = new THREE.Mesh(leafBlobGeo, m1);
      main.position.set(0, 4.7 * scale, 0); main.scale.set(1.25 * scale, 1.08 * scale, 1.25 * scale); tree.add(main);
      const sideA = new THREE.Mesh(leafBlobGeo, m2);
      sideA.position.set(1.3 * scale, 4.15 * scale, 0.5 * scale); sideA.scale.set(0.9 * scale, 0.8 * scale, 0.9 * scale); tree.add(sideA);
      const sideB = new THREE.Mesh(leafBlobGeo, m1);
      sideB.position.set(-1.2 * scale, 4.45 * scale, -0.45 * scale); sideB.scale.set(0.84 * scale, 0.78 * scale, 0.84 * scale); tree.add(sideB);
    } else {
      const low = new THREE.Mesh(pineLowerGeo, leafMats[matIdx % 2]);
      low.position.y = 4.15 * scale; low.scale.set(scale, scale, scale); tree.add(low);
      const high = new THREE.Mesh(pineUpperGeo, leafMats[(matIdx + 2) % leafMats.length]);
      high.position.y = 5.92 * scale; high.scale.set(scale, scale, scale); tree.add(high);
    }
    forestGroup.add(tree);
  }
  // pepohonan di belakang dan samping arena
  for (let x = -60; x <= 60; x += 10) {
    addForestTree(x + (forestRng() - 0.5) * 4, -67 - forestRng() * 7, 0.96 + forestRng() * 0.34, forestRng() < 0.5, Math.floor(forestRng() * 4));
  }
  for (let z = -45; z <= 50; z += 11) {
    addForestTree(-67 - forestRng() * 7, z + (forestRng() - 0.5) * 4, 0.9 + forestRng() * 0.3, forestRng() < 0.55, Math.floor(forestRng() * 4));
  }
  for (let z = -48; z <= 48; z += 15) {
    addForestTree(65.5 + forestRng() * 5, z + (forestRng() - 0.5) * 3, 0.7 + forestRng() * 0.24, forestRng() < 0.6, Math.floor(forestRng() * 4));
  }
  for (let x = -34; x <= 40; x += 14) {
    addForestTree(x + (forestRng() - 0.5) * 3, 66 + forestRng() * 5, 0.66 + forestRng() * 0.22, forestRng() < 0.65, Math.floor(forestRng() * 4));
  }
  // semak & batu di tepi luar
  for (let i = 0; i < 28; i++) {
    const side = i % 4;
    const t = (forestRng() - 0.5) * 118;
    let x, z;
    if (side === 0) { x = t; z = -62.3 - forestRng() * 2.2; }
    else if (side === 1) { x = -62.3 - forestRng() * 2.2; z = t; }
    else if (side === 2) { x = 62.3 + forestRng() * 2.2; z = t; }
    else { x = t; z = 62.3 + forestRng() * 2.2; }
    const sc = 0.55 + forestRng() * 0.8;
    const bush = new THREE.Mesh(bushGeo, leafMats[i % leafMats.length]);
    bush.position.set(x, -0.26 + 0.55 * sc, z);
    bush.scale.set(sc * (0.9 + forestRng() * 0.35), sc * 0.75, sc * (0.9 + forestRng() * 0.35));
    bush.rotation.y = forestRng() * 6.28;
    forestGroup.add(bush);
  }
  for (let i = 0; i < 15; i++) {
    const a = forestRng() * Math.PI * 2;
    const r = 67 + forestRng() * 7;
    const sc = 0.7 + forestRng() * 1.15;
    const rock = new THREE.Mesh(rockGeo, forestRockMat);
    rock.position.set(Math.cos(a) * r, -0.26 + 0.42 * sc, Math.sin(a) * r);
    rock.scale.set(sc, sc * (0.65 + forestRng() * 0.35), sc);
    rock.rotation.set(forestRng() * 3, forestRng() * 6.28, forestRng() * 3);
    forestGroup.add(rock);
  }
  // rumput & bunga kecil di dalam arena (dekorasi, bukan rintangan)
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x4b8542, roughness: 0.9 });
  const grassGeo = new THREE.ConeGeometry(0.15, 0.72, 4);
  const grassCount = 190;
  const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
  const dummy = new THREE.Object3D();
  let grassPlaced = 0, grassTries = 0;
  while (grassPlaced < grassCount && grassTries < 2000) {
    grassTries++;
    const x = (forestRng() - 0.5) * 114, z = (forestRng() - 0.5) * 114;
    if (fragOccupied(x, z, 0.55)) continue;
    const sc = 0.55 + forestRng() * 0.85;
    dummy.position.set(x, 0.32 * sc, z);
    dummy.rotation.set(0, forestRng() * 6.28, (forestRng() - 0.5) * 0.25);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    grassInst.setMatrixAt(grassPlaced++, dummy.matrix);
  }
  grassInst.count = grassPlaced; grassInst.frustumCulled = false; forestGroup.add(grassInst);

  const flowerSpecs = [
    { color: 0xffe066, count: 24 },
    { color: 0xff8fa3, count: 20 },
    { color: 0xf5f7ff, count: 20 }
  ];
  const flowerGeo = new THREE.IcosahedronGeometry(0.13, 0);
  flowerSpecs.forEach(function (spec, si) {
    const mat = new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.7, emissive: spec.color, emissiveIntensity: 0.08 });
    const inst = new THREE.InstancedMesh(flowerGeo, mat, spec.count);
    let placed = 0, tries = 0;
    while (placed < spec.count && tries < 800) {
      tries++;
      const x = (forestRng() - 0.5) * 112, z = (forestRng() - 0.5) * 112;
      if (fragOccupied(x, z, 0.55)) continue;
      const sc = 0.8 + forestRng() * 0.8;
      dummy.position.set(x, 0.26 + forestRng() * 0.15, z);
      dummy.rotation.set(0, forestRng() * 6.28, 0);
      dummy.scale.set(sc, sc * 0.8, sc);
      dummy.updateMatrix();
      inst.setMatrixAt(placed++, dummy.matrix);
    }
    inst.count = placed; inst.frustumCulled = false; forestGroup.add(inst);
  });

  // lentera hangat + kunang-kunang saat malam
  const forestPostMat = new THREE.MeshStandardMaterial({ color: 0x3d2c20, roughness: 0.88 });
  const forestLampMat = new THREE.MeshStandardMaterial({ color: 0x7b6b4a, emissive: 0xffb24d, emissiveIntensity: 0.12, roughness: 0.45 });
  const forestLampLights = [];
  [[-63, -63], [63, -63], [-63, 63], [63, 63]].forEach(function (p) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 4.6, 0.24), forestPostMat);
    post.position.set(p[0], 2.04, p[1]); forestGroup.add(post);
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.28, 0.72), forestPostMat);
    base.position.set(p[0], -0.12, p[1]); forestGroup.add(base);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 0.62), forestLampMat);
    lamp.position.set(p[0], 4.65, p[1]); forestGroup.add(lamp);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.58, 0.36, 4), forestPostMat);
    roof.position.set(p[0], 5.19, p[1]); roof.rotation.y = Math.PI / 4; forestGroup.add(roof);
    const light = new THREE.PointLight(0xffc46b, 0, 40, 1.6);
    light.position.set(p[0], 4.65, p[1]); forestNightGroup.add(light); forestLampLights.push(light);
  });
  function makeGlowTexture() {
    const c = document.createElement('canvas'); c.width = 32; c.height = 32;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,244,170,0.95)'); g.addColorStop(1, 'rgba(255,220,100,0)');
    x.fillStyle = g; x.fillRect(0, 0, 32, 32);
    return new THREE.CanvasTexture(c);
  }
  const fireflyCount = 72;
  const fireflyPos = new Float32Array(fireflyCount * 3);
  for (let i = 0; i < fireflyCount; i++) {
    fireflyPos[i * 3] = (forestRng() - 0.5) * 112;
    fireflyPos[i * 3 + 1] = 0.9 + forestRng() * 4.0;
    fireflyPos[i * 3 + 2] = (forestRng() - 0.5) * 112;
  }
  const fireflyGeo = new THREE.BufferGeometry();
  fireflyGeo.setAttribute('position', new THREE.BufferAttribute(fireflyPos, 3));
  const fireflyMat = new THREE.PointsMaterial({
    color: 0xffe68a, size: 0.55, map: makeGlowTexture(), transparent: true, opacity: 0.85,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false
  });
  const fireflies = new THREE.Points(fireflyGeo, fireflyMat);
  fireflies.frustumCulled = false; forestNightGroup.add(fireflies);

  // ----- GEDUNG HANCUR -----
  const ruinsGroup = new THREE.Group(); ruinsGroup.name = 'tema-gedung-hancur'; scene.add(ruinsGroup);
  const ruinsFireGroup = new THREE.Group(); ruinsGroup.add(ruinsFireGroup);
  const concreteMain = new THREE.MeshStandardMaterial({ color: 0x716b62, roughness: 0.96 });
  const concreteAlt = new THREE.MeshStandardMaterial({ color: 0x605b54, roughness: 0.97 });
  const concreteDark = new THREE.MeshStandardMaterial({ color: 0x4b4742, roughness: 0.98 });
  const concreteLight = new THREE.MeshStandardMaterial({ color: 0x878074, roughness: 0.95 });
  const concreteMats = [concreteMain, concreteAlt, concreteDark, concreteLight];
  const ruinInteriorMat = new THREE.MeshStandardMaterial({ color: 0x141519, roughness: 1 });
  const rebarMat = new THREE.MeshStandardMaterial({ color: 0x4a2d22, roughness: 0.65, metalness: 0.3 });
  const rubbleBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  const rubbleRockGeo = new THREE.DodecahedronGeometry(1, 0);
  const ruinWallT = 0.9;

  function addRuinBox(parent, w, h, d, mat, x, y, z, rx, ry, rz) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    if (rx) m.rotation.x = rx;
    if (ry) m.rotation.y = ry;
    if (rz) m.rotation.z = rz;
    parent.add(m);
    return m;
  }
  function makeRuinFacade(width, floors, seed, opts) {
    opts = opts || {};
    const rng = makeThemeRng(seed);
    const g = new THREE.Group();
    const floorH = opts.floorH || 3.15;
    const H = floors * floorH;
    const half = width / 2;
    const edgeW = Math.max(1.45, width * 0.095);
    const centerW = Math.max(0.9, width * 0.06);
    const T = ruinWallT;
    // pondasi
    addRuinBox(g, width + 0.5, 0.8, T + 0.3, concreteDark, 0, 0.4, 0);
    // dinding interior gelap supaya lubang jendela terlihat seperti ruangan
    addRuinBox(g, width - 1.0, H * 0.78, 0.25, ruinInteriorMat, 0, H * 0.39, -1.45);
    // tiang kiri, tengah, kanan dengan patahan berbeda
    const leftTop = H * (opts.leftHeight || 0.88);
    const rightTop = H * (opts.rightHeight || 0.96);
    const centerTop = H * (opts.centerHeight || 0.72);
    addRuinBox(g, edgeW, leftTop, T, concreteMain, -half + edgeW / 2, leftTop / 2, 0);
    addRuinBox(g, edgeW, rightTop, T, concreteAlt, half - edgeW / 2, rightTop / 2, 0);
    addRuinBox(g, centerW, centerTop, T, concreteDark, 0, centerTop / 2, 0);
    // balok antar lantai + bukaan jendela
    for (let f = 0; f < floors; f++) {
      const y0 = f * floorH;
      if (f > 0) addRuinBox(g, width + 0.12, 0.58, T + 0.05, f % 2 ? concreteAlt : concreteMain, 0, y0 + 0.29, 0);
      if (f < floors - 1) {
        addRuinBox(g, width + 0.12, 0.64, T + 0.05, f % 2 ? concreteMain : concreteAlt, 0, y0 + floorH - 0.32, 0);
      }
    }
    // puncak dinding yang runtuh tidak rata
    let bx = -half + edgeW * 0.5;
    while (bx < half - edgeW * 0.5) {
      const chunkW = 1.5 + rng() * 2.6;
      const w = Math.min(chunkW, half - edgeW * 0.5 - bx);
      if (w > 0.35 && rng() > 0.3) {
        const chunkH = 0.45 + rng() * 1.15;
        addRuinBox(g, w, chunkH, T + 0.05, concreteMats[Math.floor(rng() * 4)], bx + w / 2, H - chunkH / 2 - rng() * 0.25, 0);
      }
      bx += chunkW;
    }
    // dinding samping yang tersisa
    const sideDepth = 2.6 + rng() * 2.0;
    const sideH = H * (0.42 + rng() * 0.2);
    addRuinBox(g, T, sideH, sideDepth, concreteDark, -half + T / 2, sideH / 2, -sideDepth / 2);
    // puing beton miring di depan
    addRuinBox(g, 4.4, 0.38, 2.2, concreteAlt, width * 0.2, 0.55, 1.35, 0.08, -0.24, -0.35);
    addRuinBox(g, 2.8, 0.32, 1.8, concreteMain, -width * 0.24, 0.42, 1.0, -0.05, 0.32, 0.22);
    // besi beton menjulang
    for (let i = 0; i < 4; i++) {
      const rx = (rng() - 0.5) * width * 0.8;
      const baseTop = Math.abs(rx) < centerW ? centerTop : (rx < 0 ? leftTop : rightTop);
      const rod = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.95 + rng() * 0.7, 0.075), rebarMat);
      rod.position.set(rx, baseTop - 0.05 + 0.35, 0.1 + rng() * 0.2);
      rod.rotation.z = (rng() - 0.5) * 0.75;
      rod.rotation.x = (rng() - 0.5) * 0.45;
      g.add(rod);
    }
    return g;
  }
  function placeRuinFacade(x, z, rotY, width, floors, seed, opts) {
    const g = makeRuinFacade(width, floors, seed, opts);
    g.position.set(x, -0.26, z); g.rotation.y = rotY; ruinsGroup.add(g);
    return g;
  }
  placeRuinFacade(-43, -68.5, 0, 20, 3, 101, { leftHeight: 0.86, rightHeight: 0.97, centerHeight: 0.68 });
  placeRuinFacade(3, -69.5, 0, 21, 2, 202, { floorH: 3.3, leftHeight: 0.95, rightHeight: 0.8, centerHeight: 0.88 });
  placeRuinFacade(35, -68.5, 0, 17, 3, 303, { leftHeight: 0.82, rightHeight: 0.94, centerHeight: 0.76 });
  placeRuinFacade(-69, -29, Math.PI / 2, 21, 3, 404, { leftHeight: 0.9, rightHeight: 0.82, centerHeight: 0.7 });
  placeRuinFacade(-70, 28, Math.PI / 2, 17, 2, 505, { floorH: 3.25, leftHeight: 0.92, rightHeight: 0.88, centerHeight: 0.8 });

  function addRubbleCluster(cx, cz, count, spreadX, spreadZ, seed) {
    const rng = makeThemeRng(seed);
    for (let i = 0; i < count; i++) {
      const x = cx + (rng() - 0.5) * 2 * spreadX;
      const z = cz + (rng() - 0.5) * 2 * spreadZ;
      if (Math.abs(x) < 62.4 && Math.abs(z) < 62.4) continue;
      const sc = 0.32 + rng() * 0.95;
      const m = new THREE.Mesh(rng() < 0.52 ? rubbleBoxGeo : rubbleRockGeo, concreteMats[Math.floor(rng() * 4)]);
      const sy = sc * (0.55 + rng() * 0.65);
      m.position.set(x, -0.26 + sy * 0.48, z);
      m.scale.set(sc * (0.8 + rng() * 0.7), sy, sc * (0.75 + rng() * 0.55));
      m.rotation.set(rng() * 2.6, rng() * 6.28, rng() * 2.2);
      ruinsGroup.add(m);
    }
  }
  addRubbleCluster(-43, -65.2, 10, 8.5, 1.7, 611);
  addRubbleCluster(3, -65.4, 9, 9.0, 1.7, 622);
  addRubbleCluster(35, -65.1, 8, 7.5, 1.7, 633);
  addRubbleCluster(-65.2, -29, 10, 1.7, 9.0, 644);
  addRubbleCluster(-65.4, 28, 8, 1.7, 7.0, 655);

  // pilar patah di tepi luar
  function addRuinPillar(x, z, h, seed) {
    const rng = makeThemeRng(seed);
    addRuinBox(ruinsGroup, 1.5, 0.38, 1.5, concreteDark, x, -0.26 + 0.19, z);
    addRuinBox(ruinsGroup, 1.05, h, 1.05, rng() < 0.5 ? concreteMain : concreteAlt, x, -0.26 + 0.38 + h / 2, z, 0, rng() * 0.25, 0);
    addRuinBox(ruinsGroup, 1.25, 0.28, 1.25, concreteLight, x, -0.26 + 0.38 + h + 0.08, z, 0.08, rng(), 0.08);
    const rod = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.8, 0.07), rebarMat);
    rod.position.set(x + 0.18, -0.26 + 0.38 + h + 0.48, z); rod.rotation.z = 0.32; ruinsGroup.add(rod);
  }
  addRuinPillar(64.9, -36, 3.6, 701);
  addRuinPillar(65.2, 25, 2.9, 702);
  addRuinPillar(-25, 64.9, 3.4, 703);
  addRuinPillar(31, 65.1, 2.6, 704);
  // puing rendah di sisi depan
  addRubbleCluster(64.5, -8, 5, 1.1, 5.5, 711);
  addRubbleCluster(62.5, 42, 5, 1.1, 4.5, 712);
  addRubbleCluster(8, 64.5, 5, 5.5, 1.1, 713);
  addRubbleCluster(-46, 63.5, 4, 4.5, 1.1, 714);

  // bara api saat malam
  const ruinBarrelMat = new THREE.MeshStandardMaterial({ color: 0x2f2c2c, roughness: 0.72, metalness: 0.45 });
  const ruinsFireMat = new THREE.MeshStandardMaterial({ color: 0xff9a44, emissive: 0xff5a1f, emissiveIntensity: 2.4, roughness: 0.4 });
  const ruinsFireCoreMat = new THREE.MeshBasicMaterial({ color: 0xffe28a });
  const ruinsFireLights = [];
  const ruinFireMeshes = [];
  const ruinFireGlows = [];
  [[64, -28], [64, 22], [-22, 64], [28, 64]].forEach(function (p, i) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.68, 0.95, 7), ruinBarrelMat);
    barrel.position.set(p[0], 0.22, p[1]); ruinsGroup.add(barrel);
    const fire = new THREE.Group();
    fire.position.set(p[0], 0.66, p[1]);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.15, 5), ruinsFireMat);
    flame.position.y = 0.55; flame.rotation.y = i * 0.6; fire.add(flame);
    const core = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.68, 5), ruinsFireCoreMat);
    core.position.y = 0.42; core.rotation.y = i * 0.6 + 0.4; fire.add(core);
    ruinsFireGroup.add(fire);
    ruinFireMeshes.push(fire);
    const glow = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 0), ruinsFireCoreMat);
    glow.position.set(p[0], 0.88, p[1]); ruinsFireGroup.add(glow);
    ruinFireGlows.push(glow);
    const light = new THREE.PointLight(0xff8a3d, 0, 68, 1.35);
    light.position.set(p[0], 2.2, p[1]); ruinsFireGroup.add(light); ruinsFireLights.push(light);
  });

  // retakan & puing kecil di lantai arena
  const crackMat = new THREE.MeshStandardMaterial({ color: 0x2c2926, roughness: 1 });
  const crackGeo = new THREE.BoxGeometry(1, 0.025, 0.09);
  const crackCount = 38;
  const crackInst = new THREE.InstancedMesh(crackGeo, crackMat, crackCount);
  const ruinsRng = makeThemeRng(0xc0ffee);
  let crackPlaced = 0, crackTries = 0;
  while (crackPlaced < crackCount && crackTries < 800) {
    crackTries++;
    const x = (ruinsRng() - 0.5) * 110, z = (ruinsRng() - 0.5) * 110;
    if (fragOccupied(x, z, 0.6)) continue;
    const len = 1.6 + ruinsRng() * 4.5;
    dummy.position.set(x, 0.036, z);
    dummy.rotation.set(0, ruinsRng() * Math.PI, 0);
    dummy.scale.set(len, 1, 0.7 + ruinsRng() * 0.9);
    dummy.updateMatrix();
    crackInst.setMatrixAt(crackPlaced++, dummy.matrix);
  }
  crackInst.count = crackPlaced; crackInst.frustumCulled = false; ruinsGroup.add(crackInst);
  const ruinSmallCount = 24;
  const ruinSmallInst = new THREE.InstancedMesh(rubbleRockGeo, concreteAlt, ruinSmallCount);
  let smallPlaced = 0, smallTries = 0;
  while (smallPlaced < ruinSmallCount && smallTries < 800) {
    smallTries++;
    const x = (ruinsRng() - 0.5) * 108, z = (ruinsRng() - 0.5) * 108;
    if (fragOccupied(x, z, 0.7)) continue;
    const sc = 0.16 + ruinsRng() * 0.26;
    dummy.position.set(x, 0.12 + sc * 0.35, z);
    dummy.rotation.set(ruinsRng() * 3, ruinsRng() * 6.28, ruinsRng() * 3);
    dummy.scale.set(sc, sc * 0.7, sc);
    dummy.updateMatrix();
    ruinSmallInst.setMatrixAt(smallPlaced++, dummy.matrix);
  }
  ruinSmallInst.count = smallPlaced; ruinSmallInst.frustumCulled = false; ruinsGroup.add(ruinSmallInst);

  function updateArenaSummary() {
    const label = arenaSummaryText();
    const summary = $('arena-summary');
    if (summary) summary.textContent = label;
    const hudArena = $('hud-arena');
    if (hudArena) hudArena.textContent = label;
  }

  function applyArenaTheme() {
    const theme = arenaLook.theme;
    const weather = arenaLook.weather;
    const styles = ARENA_STYLES[theme] || ARENA_STYLES.forest;
    const style = styles[weather] || styles.day;
    const isNight = weather === 'night';
    scene.background.setHex(style.bg);
    if (!(scene.fog instanceof THREE.FogExp2)) scene.fog = new THREE.FogExp2(style.fogColor, style.fogDensity);
    scene.fog.color.setHex(style.fogColor);
    scene.fog.density = style.fogDensity;
    hemi.color.setHex(style.hemiSky); hemi.groundColor.setHex(style.hemiGround); hemi.intensity = style.hemiInt;
    sun.color.setHex(style.sunColor); sun.intensity = style.sunInt;
    rim.color.setHex(style.rimColor); rim.intensity = style.rimInt;
    floorMat.map = floorTextures[theme] || floorTextures.forest;
    floorMat.color.setHex(isNight ? 0xa8b7d4 : 0xffffff);
    apron.material.color.setHex(style.apron);
    outerGround.material.color.setHex(style.outer);
    outerGround.visible = theme !== 'classic';
    grid.visible = !!style.grid;
    if (grid.visible) grid.material.opacity = style.gridOpacity;
    wallMat.innerBody.color.setHex(style.wallBody); wallMat.innerCap.color.setHex(style.wallCap);
    wallMat.outerBody.color.setHex(style.outerBody); wallMat.outerCap.color.setHex(style.outerCap);
    const wallTexture = wallTextures[theme] || wallTextures.forest;
    wallMat.innerBody.map = wallTexture; wallMat.outerBody.map = wallTexture;
    wallMat.plinth.color.setHex(style.wallBody).multiplyScalar(0.62);
    wallMat.outerCap.emissive.setHex(theme === 'classic' ? 0x082b3a : 0x000000);
    wallMat.outerCap.emissiveIntensity = theme === 'classic' ? (isNight ? 0.65 : 0.45) : 0;

    // langit & pencahayaan suasana
    paintSky(style, isNight);
    sunDisc.material.color.setHex(isNight ? 0xd6e4ff : 0xfff1c2);
    sunDisc.scale.setScalar(isNight ? 0.72 : 1);
    sunDisc.material.opacity = isNight ? 0.9 : 0.95;
    stars.visible = isNight;
    cloudMat.color.setHex(isNight ? 0x3a4d70 : (theme === 'ruins' ? 0xf1e5d0 : 0xffffff));
    cloudMat.opacity = isNight ? 0.2 : (theme === 'ruins' ? 0.42 : 0.55);
    emblemMat.color.setHex(theme === 'classic' ? 0x5fd0f5 : (theme === 'ruins' ? 0xffc27a : 0xd7f2b0));
    emblemMat.opacity = isNight ? 0.3 : 0.22;
    padGlowMat.color.setHex(isNight ? 0xff8a45 : 0xff7a3b);
    padGlowMatSoft.color.setHex(isNight ? 0xffd27a : 0xffc46b);

    const forestOn = theme === 'forest';
    const ruinsOn = theme === 'ruins';
    forestGroup.visible = forestOn;
    ruinsGroup.visible = ruinsOn;
    forestNightGroup.visible = forestOn && isNight;
    ruinsFireGroup.visible = ruinsOn && isNight;
    forestLampMat.color.setHex(isNight ? 0xffd58a : 0x7b6b4a);
    forestLampMat.emissiveIntensity = isNight ? 2.4 : 0.12;
    forestLampLights.forEach(function (l) { l.intensity = forestOn && isNight ? 1.2 : 0; });
    ruinsFireMat.emissiveIntensity = isNight ? 2.5 : 0.35;
    ruinsFireLights.forEach(function (l) { l.intensity = ruinsOn && isNight ? 2.35 : 0; });
    ruinFireGlows.forEach(function (g) { g.visible = ruinsOn && isNight; });
    if (isNight && forestOn) fireflies.visible = true; else fireflies.visible = false;
    updateArenaSummary();
  }

  function updateArenaAmbient(t) {
    cloudGroup.rotation.y = t * 0.004;
    const isNight = arenaLook.weather === 'night';
    if (!isNight) return;
    if (arenaLook.theme === 'forest') {
      fireflies.rotation.y = Math.sin(t * 0.12) * 0.07;
      fireflies.position.y = Math.sin(t * 0.7) * 0.22;
      fireflyMat.opacity = 0.66 + 0.22 * Math.sin(t * 1.7);
      for (let i = 0; i < forestLampLights.length; i++) {
        forestLampLights[i].intensity = 1.16 + 0.08 * Math.sin(t * 3.1 + i * 1.7);
      }
    } else if (arenaLook.theme === 'ruins') {
      for (let i = 0; i < ruinsFireLights.length; i++) {
        ruinsFireLights[i].intensity = 2.3 + 0.38 * Math.sin(t * 7.2 + i * 1.9) + 0.14 * Math.sin(t * 13.4 + i * 2.3);
      }
      for (let i = 0; i < ruinFireMeshes.length; i++) {
        const s = 1 + 0.12 * Math.sin(t * 9.5 + i * 2.1);
        ruinFireMeshes[i].scale.set(s, 1 + 0.2 * Math.sin(t * 11.3 + i), s);
        const gs = 0.88 + 0.16 * Math.sin(t * 8.3 + i * 1.7);
        ruinFireGlows[i].scale.setScalar(gs);
      }
    }
  }

  // ---------- ledakan FX pool ----------
  const fxList = [];
  (function initFx() {
    const pGeo = new THREE.BoxGeometry(0.42, 0.42, 0.42);
    const ringGeo = new THREE.RingGeometry(0.82, 1.0, 48); ringGeo.rotateX(-Math.PI / 2);
    const cols = [0xffe066, 0xff9a3d, 0xff5a2e, 0xfff3c4, 0xff7a45];
    for (let i = 0; i < 3; i++) {
      const group = new THREE.Group(); group.visible = false; scene.add(group);
      const parts = [];
      for (let k = 0; k < 18; k++) {
        const mat = new THREE.MeshBasicMaterial({ color: cols[k % cols.length], transparent: true, opacity: 1 });
        const m = new THREE.Mesh(pGeo, mat); group.add(m);
        parts.push({ m: m, mat: mat, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0 });
      }
      const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
      const ring = new THREE.Mesh(ringGeo, ringMat); ring.position.y = 0.25; group.add(ring);
      const light = new THREE.PointLight(0xffb060, 0, 26, 1.6); light.position.y = 2.2; group.add(light);
      fxList.push({ group: group, parts: parts, ring: ring, ringMat: ringMat, light: light, life: 0, dur: 0.8, active: false, big: false });
    }
  })();
  let fxCursor = 0;
  function spawnExplosion(x, z, big) {
    const fx = fxList[fxCursor++ % fxList.length];
    fx.active = true; fx.life = 0; fx.dur = big ? 0.95 : 0.8; fx.big = !!big;
    fx.group.visible = true; fx.group.position.set(x, 0.55, z);
    const power = big ? 1.28 : 1.0;
    for (let k = 0; k < fx.parts.length; k++) {
      const p = fx.parts[k];
      const a = (k / fx.parts.length) * Math.PI * 2 + Math.random() * 0.5;
      const sp = (4.5 + Math.random() * 9.5) * power;
      p.vx = Math.cos(a) * sp; p.vz = Math.sin(a) * sp; p.vy = (4 + Math.random() * 9) * power;
      p.rx = (Math.random() - 0.5) * 14; p.rz = (Math.random() - 0.5) * 14;
      p.m.position.set(Math.cos(a) * 0.4, Math.random() * 1.2, Math.sin(a) * 0.4);
      p.m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      p.m.scale.setScalar(0.7 + Math.random() * 0.9);
      p.mat.opacity = 1;
    }
    fx.ring.scale.setScalar(0.6); fx.ringMat.opacity = 0.85;
    fx.light.intensity = big ? 4.5 : 2.8;
  }
  function updateFx(dt) {
    for (let i = 0; i < fxList.length; i++) {
      const fx = fxList[i]; if (!fx.active) continue;
      fx.life += dt;
      const k = fx.life / fx.dur;
      if (k >= 1) { fx.active = false; fx.group.visible = false; fx.light.intensity = 0; continue; }
      for (let j = 0; j < fx.parts.length; j++) {
        const p = fx.parts[j];
        p.vy -= 24 * dt;
        p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt;
        if (p.m.position.y < 0.1) { p.m.position.y = 0.1; p.vy *= -0.35; p.vx *= 0.7; p.vz *= 0.7; }
        p.m.rotation.x += p.rx * dt; p.m.rotation.z += p.rz * dt;
        const s = Math.max(0.01, 1 - k * (0.9 + (j % 3) * 0.25));
        p.m.scale.setScalar(s * (fx.big ? 1.25 : 1));
        p.mat.opacity = Math.max(0, 1 - k * 1.05);
      }
      fx.ring.scale.setScalar(0.6 + k * (fx.big ? 14 : 10));
      fx.ringMat.opacity = Math.max(0, 0.85 * (1 - k * 1.4));
      fx.light.intensity = (fx.big ? 4.5 : 2.8) * Math.pow(1 - k, 2);
    }
  }

  // ---------- state bersama ----------
  let screen = 'menu';            // menu | lobby | game | results
  let sim = null;
  let pushBtn = null;
  let attachUiOn = false;
  let resultsShown = false;
  let attractPositions = [];

  // ---------- 50 karakter (detail 'lite' untuk performa) ----------
  const TOTAL = 50;
  const avatars = [];
  function createAvatarModel(i, look) {
    const g = CharacterModel.create({
      gender: look.female ? 'female' : 'male',
      faceShape: look.faceShape,
      shirtStyle: look.shirtStyle,
      hairStyle: look.hairStyle,
      shirt: look.shirt, pants: look.pants, skin: look.skin, hair: look.hair,
      shoes: 0xf1f5f9, accent: 0xffd166, detail: 'lite'
    });
    g.userData.anim = { phase: (i * 1.37) % 6.28, amp: 0, fall: 0 };
    g.userData.idx = i;
    return g;
  }
  for (let i = 0; i < TOTAL; i++) {
    const look = lookOf(i);
    const g = createAvatarModel(i, look);
    scene.add(g);
    avatars.push(g);
  }

  function refreshPlayerAvatar() {
    const old = avatars[0];
    const replacement = createAvatarModel(0, lookOf(0));
    if (old) {
      replacement.position.copy(old.position);
      replacement.rotation.copy(old.rotation);
      replacement.userData.anim = old.userData.anim;
      scene.remove(old);
    }
    scene.add(replacement);
    avatars[0] = replacement;
    refreshPreviewCharacter();
  }

  // ---------- preview karakter 3D di menu ----------
  const preview = {
    renderer: null, scene: null, camera: null, model: null, stage: null, canvas: null,
    ring: null, ringMat: null, glowMat: null, w: 0, h: 0,
    yaw: 0.32, spin: 0, dragging: false, pointerId: null, lastX: 0, lastMoveT: 0,
    idleSince: -2000, animT: 0
  };

  function createPreviewModel() {
    const look = lookOf(0);
    return CharacterModel.create({
      gender: look.female ? 'female' : 'male',
      faceShape: look.faceShape,
      shirtStyle: look.shirtStyle,
      hairStyle: look.hairStyle,
      shirt: look.shirt, pants: look.pants, skin: look.skin, hair: look.hair,
      shoes: 0xf1f5f9, accent: 0xffd166, detail: 'full'
    });
  }

  function refreshPreviewCharacter() {
    if (!preview.scene) return;
    if (preview.model) preview.scene.remove(preview.model);
    const model = createPreviewModel();
    model.position.y = 0.045;
    model.rotation.y = preview.yaw;
    preview.model = model;
    preview.scene.add(model);
    preview.idleSince = performance.now() - 2000;
  }

  function updatePreviewRenderSize() {
    if (!preview.renderer || !preview.stage) return;
    const w = Math.max(1, Math.floor(preview.stage.clientWidth));
    const h = Math.max(1, Math.floor(preview.stage.clientHeight));
    if (w === preview.w && h === preview.h) return;
    preview.w = w; preview.h = h;
    preview.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    preview.renderer.setSize(w, h, false);
    preview.camera.aspect = w / h;
    preview.camera.updateProjectionMatrix();
  }

  function initCharacterPreview() {
    if (preview.renderer) return true;
    const canvas = $('preview-canvas'), stage = $('preview-stage'), loading = $('preview-loading');
    if (!canvas || !stage) return false;
    preview.canvas = canvas; preview.stage = stage;
    try {
      const renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, powerPreference: 'default' });
      renderer.setClearColor(0x000000, 0);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      preview.renderer = renderer;
    } catch (err) {
      if (loading) loading.textContent = 'Preview 3D tidak tersedia di perangkat ini.';
      return false;
    }
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(25, 1, 0.1, 80);
    camera.position.set(0, 3.08, 10.82);
    camera.lookAt(0, 2.03, 0);

    scene.add(new THREE.HemisphereLight(0xd8eaff, 0x182338, 0.9));
    const keyLight = new THREE.DirectionalLight(0xfff2df, 1.12);
    keyLight.position.set(-3.7, 7.4, 6.15);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -4.1; keyLight.shadow.camera.right = 4.1;
    keyLight.shadow.camera.top = 5.7; keyLight.shadow.camera.bottom = -1.6;
    keyLight.shadow.camera.near = 0.5; keyLight.shadow.camera.far = 23;
    keyLight.shadow.bias = -0.0008;
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x5fd0f5, 0.85);
    rimLight.position.set(4.1, 4.1, -3.7);
    scene.add(rimLight);
    const warmLight = new THREE.PointLight(0xff9a5c, 0.55, 15);
    warmLight.position.set(-4.1, 2, 4.1);
    scene.add(warmLight);

    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(1.8, 1.98, 0.2, 56),
      new THREE.MeshStandardMaterial({ color: 0x152238, roughness: 0.62, metalness: 0.28 })
    );
    base.position.y = -0.1; base.receiveShadow = true; scene.add(base);
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(1.64, 1.74, 0.06, 56),
      new THREE.MeshStandardMaterial({ color: 0x213653, roughness: 0.54, metalness: 0.24 })
    );
    cap.position.y = 0.012; cap.receiveShadow = true; scene.add(cap);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x5fd0f5, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.87, 1.97, 72), ringMat);
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.008; scene.add(ring);
    const glowMat = new THREE.MeshBasicMaterial({ color: 0x5fd0f5, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false });
    const glow = new THREE.Mesh(new THREE.RingGeometry(2.02, 2.23, 72), glowMat);
    glow.rotation.x = -Math.PI / 2; glow.position.y = 0.006; scene.add(glow);

    preview.scene = scene; preview.camera = camera;
    preview.ring = ring; preview.ringMat = ringMat; preview.glowMat = glowMat;

    canvas.addEventListener('pointerdown', function (e) {
      preview.dragging = true; preview.pointerId = e.pointerId;
      preview.lastX = e.clientX; preview.lastMoveT = performance.now();
      preview.spin = 0; preview.idleSince = 0;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!preview.dragging || e.pointerId !== preview.pointerId) return;
      const now = performance.now();
      const dx = e.clientX - preview.lastX;
      const dtm = Math.max(8, now - preview.lastMoveT) / 1000;
      preview.lastX = e.clientX; preview.lastMoveT = now;
      preview.yaw += dx * 0.012;
      preview.spin = clamp((dx * 0.012) / dtm, -8, 8);
      preview.idleSince = 0;
    });
    function endPreviewDrag(e) {
      if (e.pointerId !== preview.pointerId) return;
      preview.dragging = false; preview.pointerId = null;
      preview.idleSince = performance.now();
      try { canvas.releasePointerCapture(e.pointerId); } catch (err) {}
    }
    canvas.addEventListener('pointerup', endPreviewDrag);
    canvas.addEventListener('pointercancel', endPreviewDrag);
    canvas.addEventListener('lostpointercapture', endPreviewDrag);
    canvas.addEventListener('wheel', function (e) { e.preventDefault(); }, { passive: false });

    if (loading) loading.classList.add('hidden');
    refreshPreviewCharacter();
    updatePreviewRenderSize();
    return true;
  }

  function updateCharacterPreview(dt, t) {
    if (!preview.renderer || !preview.model) return;
    updatePreviewRenderSize();
    if (!preview.dragging) {
      preview.yaw += preview.spin * dt;
      preview.spin *= Math.exp(-dt * 3.2);
      if (Math.abs(preview.spin) < 0.015) preview.spin = 0;
      if (preview.idleSince && performance.now() - preview.idleSince > 1600) {
        const target = Math.sin(t * 0.62) * 0.42;
        const diff = Math.atan2(Math.sin(target - preview.yaw), Math.cos(target - preview.yaw));
        preview.yaw += diff * Math.min(1, dt * 2.6);
      }
    }
    const model = preview.model, u = model.userData;
    model.rotation.y = preview.yaw;
    preview.animT += dt;
    const a = preview.animT;
    u.rig.position.y = Math.sin(a * 1.9) * 0.018;
    u.rig.rotation.z = Math.sin(a * 0.9) * 0.012;
    u.head.rotation.y = Math.sin(a * 0.75) * 0.07;
    u.head.rotation.x = Math.sin(a * 0.6 + 0.8) * 0.022;
    if (u.armL && u.armR) {
      u.armL.rotation.x = Math.sin(a * 1.2) * 0.04;
      u.armL.rotation.z = -0.05 - Math.sin(a * 1.7) * 0.025;
      u.armR.rotation.x = -Math.sin(a * 1.2) * 0.04;
      u.armR.rotation.z = 0.05 + Math.sin(a * 1.7) * 0.025;
    }
    if (u.ponytail) u.ponytail.rotation.x = 0.08 + Math.sin(a * 1.8) * 0.05;
    if (preview.ringMat) {
      preview.ringMat.opacity = 0.45 + 0.2 * Math.sin(t * 2.4);
      if (preview.ring) preview.ring.scale.setScalar(1 + 0.025 * Math.sin(t * 2.4));
      if (preview.glowMat) preview.glowMat.opacity = 0.07 + 0.04 * Math.sin(t * 2.4);
    }
    preview.renderer.render(preview.scene, preview.camera);
  }

  // ---------- highlight karakter sendiri: ring + panah + label KAMU ----------
  function rr(x, a, b, w, h, r) {
    x.beginPath(); x.moveTo(a + r, b);
    x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r);
    x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath();
  }
  function makeLabelSprite(text, bg, fg, border) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 96;
    const x = c.getContext('2d');
    rr(x, 18, 14, 220, 68, 22); x.fillStyle = bg; x.fill();
    x.lineWidth = 6; x.strokeStyle = border; x.stroke();
    x.font = '900 44px "Segoe UI", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = fg; x.fillText(text, 128, 51);
    const tex = new THREE.CanvasTexture(c); tex.anisotropy = 4;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
    sp.renderOrder = 30;
    return sp;
  }
  const ownGroup = new THREE.Group();
  const ownRingGeo = new THREE.RingGeometry(0.96, 1.28, 44); ownRingGeo.rotateX(-Math.PI / 2);
  const ownRingMat = new THREE.MeshBasicMaterial({ color: 0x5fd0f5, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false });
  const ownRing = new THREE.Mesh(ownRingGeo, ownRingMat); ownRing.position.y = 0.075; ownGroup.add(ownRing);
  const ownPulseGeo = new THREE.RingGeometry(1.42, 1.58, 44); ownPulseGeo.rotateX(-Math.PI / 2);
  const ownPulseMat = new THREE.MeshBasicMaterial({ color: 0x5fd0f5, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false });
  const ownPulse = new THREE.Mesh(ownPulseGeo, ownPulseMat); ownPulse.position.y = 0.07; ownGroup.add(ownPulse);
  const ownArrowGeo = new THREE.ConeGeometry(0.42, 0.82, 4);
  ownArrowGeo.rotateZ(Math.PI); ownArrowGeo.rotateY(Math.PI / 4);
  const ownArrowMat = new THREE.MeshBasicMaterial({ color: 0x8fe6ff });
  const ownArrow = new THREE.Mesh(ownArrowGeo, ownArrowMat); ownGroup.add(ownArrow);
  const ownLabel = makeLabelSprite('KAMU', 'rgba(7,13,23,0.94)', '#a8ecff', 'rgba(95,208,245,0.95)');
  ownLabel.scale.set(2.5, 0.94, 1); ownGroup.add(ownLabel);
  ownGroup.visible = false; scene.add(ownGroup);

  // ---------- bom laba-laba ----------
  function makeBombVis() {
    const g = SpiderBombModel.create({ timerText: '5.0' });
    // Tinggi visual bom dibuat sebanding dengan avatar (~4.4 unit).
    g.scale.setScalar(0.5);
    const u = g.userData;
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xff5a4d, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(3.2, 3.75, 56), ringMat);
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.07; g.add(ring);
    scene.add(g);
    return { g: g, u: u, ring: ring, ringMat: ringMat, timerStr: '5.0', scaleVis: 1, prevState: '', yVis: 0 };
  }
  const bombs = [makeBombVis(), makeBombVis()];

  // ---------- sinkronisasi scene ----------
  function syncAvatars(dt, t, activeSim) {
    for (let i = 0; i < TOTAL; i++) {
      const a = avatars[i], u = a.userData, anim = u.anim;
      const p = activeSim ? activeSim.players[i] : attractPositions[i];
      if (!p || (activeSim && !p.alive)) { a.visible = false; continue; }
      a.visible = true;
      let px = p.x, pz = p.z;
      const smooth = 1 - Math.exp(-Math.max(0, dt) * 22);
      let yawDelta = (p.yaw - a.rotation.y + Math.PI * 3) % (Math.PI * 2) - Math.PI;
      a.rotation.y += yawDelta * smooth;
      const attached = !!(activeSim && p.attachedBombId >= 0 && p.alive);
      const moving = activeSim ? Math.hypot(p.vx || 0, p.vz || 0) : 0;
      const maxSpeed = (activeSim && activeSim.cfg && activeSim.cfg.PLAYER_SPEED) || 9.2;
      const speedF = clamp(moving / (maxSpeed * 0.9), 0, 1);
      anim.amp += (speedF - anim.amp) * Math.min(1, dt * 10);
      anim.phase += dt * (4.9 + moving * 1.08);
      const amp = anim.amp;
      if (attached) {
        const fl = Math.sin(t * 26 + i * 1.3);
        if (u.armL) { u.armL.rotation.x = -2.5 + fl * 0.5; u.armL.rotation.z = -0.25 + fl * 0.15; }
        if (u.armR) { u.armR.rotation.x = -2.5 - fl * 0.5; u.armR.rotation.z = 0.25 + fl * 0.15; }
        if (u.legL) u.legL.rotation.x = fl * 0.35;
        if (u.legR) u.legR.rotation.x = -fl * 0.35;
        u.rig.position.y = Math.abs(Math.sin(t * 17 + i)) * 0.2;
        u.rig.rotation.x = -0.06;
        u.rig.rotation.z = Math.sin(t * 31 + i) * 0.07;
        if (u.head) {
          u.head.rotation.x = Math.sin(t * 27 + i * 2.1) * 0.07;
          u.head.rotation.y = Math.sin(t * 21 + i * 1.7) * 0.11;
          u.head.rotation.z = Math.sin(t * 24 + i) * 0.05;
        }
        px += Math.sin(t * 47 + i * 3) * 0.045;
        pz += Math.cos(t * 41 + i * 2) * 0.045;
      } else {
        const sw = Math.sin(anim.phase) * amp;
        const sw2 = -sw;
        if (u.legL) u.legL.rotation.x = sw * 0.88;
        if (u.legR) u.legR.rotation.x = sw2 * 0.88;
        if (u.armL) {
          u.armL.rotation.x = sw2 * 0.70 + Math.sin(t * 1.8 + i) * 0.018 * (1 - amp);
          u.armL.rotation.z = -0.065 - amp * 0.035;
        }
        if (u.armR) {
          u.armR.rotation.x = sw * 0.70 - Math.sin(t * 1.8 + i) * 0.018 * (1 - amp);
          u.armR.rotation.z = 0.065 + amp * 0.035;
        }
        u.rig.position.y = Math.abs(Math.sin(anim.phase)) * 0.085 * amp
          + (1 - amp) * (0.012 + Math.sin(t * 2.0 + i * 0.7) * 0.01);
        u.rig.rotation.x = amp * 0.095;
        u.rig.rotation.z = sw * 0.022;
        if (u.head) {
          u.head.rotation.x = -amp * 0.05 + Math.sin(t * 1.6 + i * 0.9) * 0.015;
          u.head.rotation.y = (1 - amp) * Math.sin(t * 0.55 + i * 1.3) * 0.10;
          u.head.rotation.z = 0;
        }
      }
      if (u.ponytail) {
        u.ponytail.rotation.x = 0.18 * amp + Math.sin(anim.phase + i) * 0.16 * amp + (attached ? Math.sin(t * 20 + i) * 0.25 : 0) + Math.sin(t * 1.5 + i) * 0.02;
        u.ponytail.rotation.z = Math.sin(anim.phase * 0.5 + i) * 0.06 * amp;
      }
      // Dorongan menjatuhkan badan telungkup ke depan. Setelah knockdown habis,
      // karakter berjeda sebentar lalu berdiri kembali dalam 0,2 dtk terakhir.
      const kdLeft = activeSim ? (p.knockdownT || 0) : 0;
      const fallTarget = kdLeft > 0 ? (kdLeft <= 0.2 ? clamp(kdLeft / 0.2, 0, 1) : 1) : 0;
      anim.fall += (fallTarget - anim.fall) * (1 - Math.exp(-Math.max(0, dt) * (fallTarget > anim.fall ? 20 : 15)));
      if (anim.fall > 0.002) {
        const f = anim.fall;
        u.rig.rotation.x += 1.5 * f;
        u.rig.position.y += 0.52 * f;
        u.rig.position.z += 0.12 * f;
        if (u.armL) {
          u.armL.rotation.x = u.armL.rotation.x + (-2.78 - u.armL.rotation.x) * f;
          u.armL.rotation.z = -0.065 - 0.32 * f;
        }
        if (u.armR) {
          u.armR.rotation.x = u.armR.rotation.x + (-2.78 - u.armR.rotation.x) * f;
          u.armR.rotation.z = 0.065 + 0.32 * f;
        }
        if (u.legL) u.legL.rotation.x *= (1 - 0.55 * f);
        if (u.legR) u.legR.rotation.x *= (1 - 0.55 * f);
        if (u.head) u.head.rotation.x += 0.16 * f;
      }
      a.position.x += (px - a.position.x) * smooth;
      a.position.z += (pz - a.position.z) * smooth;
    }
  }

  // ---------- debu langkah pemain (umpan balik gerak di kamera orang ketiga) ----------
  const dustPool = [];
  (function initDust() {
    const geo = new THREE.RingGeometry(0.16, 0.30, 12); geo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xb7dd9d, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
      const m = new THREE.Mesh(geo, mat); m.visible = false; m.frustumCulled = false; scene.add(m);
      dustPool.push({ m: m, mat: mat, life: 0, dur: 0.55, active: false });
    }
  })();
  let dustCursor = 0, dustTimer = 0, dustStep = 0;
  function spawnDust(x, z, color) {
    const d = dustPool[dustCursor++ % dustPool.length];
    d.active = true; d.life = 0; d.dur = 0.55;
    d.m.visible = true; d.m.position.set(x, 0.072, z); d.m.scale.setScalar(0.6);
    d.mat.color.setHex(color); d.mat.opacity = 0.4;
  }
  function updateFootsteps(dt, activeSim) {
    for (let i = 0; i < dustPool.length; i++) {
      const d = dustPool[i]; if (!d.active) continue;
      d.life += dt;
      const k = d.life / d.dur;
      if (k >= 1) { d.active = false; d.m.visible = false; continue; }
      d.m.scale.setScalar(0.6 + k * 1.85);
      d.mat.opacity = 0.4 * Math.pow(1 - k, 1.4);
    }
    if (screen !== 'game' || !activeSim || activeSim.phase !== 'playing') return;
    const p = activeSim.players[0];
    if (!p || !p.alive) return;
    const speed = Math.hypot(p.vx || 0, p.vz || 0);
    if (speed > 2.4 && p.attachedBombId < 0) {
      dustTimer -= dt;
      if (dustTimer <= 0) {
        dustTimer = 0.17;
        dustStep++;
        const side = (dustStep % 2) ? 1 : -1;
        const sinY = Math.sin(p.yaw), cosY = Math.cos(p.yaw);
        const bx = p.x - sinY * 0.38 + cosY * side * 0.24;
        const bz = p.z - cosY * 0.38 - sinY * side * 0.24;
        const col = arenaLook.theme === 'classic' ? 0x8fe3ff : (arenaLook.theme === 'ruins' ? 0xe2d4b8 : 0xb7dd9d);
        spawnDust(bx, bz, col);
      }
    } else {
      dustTimer = Math.min(dustTimer, 0.04);
    }
  }

  function syncBombs(dt, t, activeSim) {
    for (let b = 0; b < bombs.length; b++) {
      const vis = bombs[b], u = vis.u, g = vis.g, ring = vis.ring, ringMat = vis.ringMat;
      const s = activeSim ? activeSim.bombs[b] : null;
      const sp = (activeSim && activeSim.bombSpawns && activeSim.bombSpawns[b]) || GL.BOMB_SPAWNS[b];
      let state = 'idle';
      let x = sp.x, z = sp.z;
      let yaw = Math.sin(t * 0.45 + b * 2.1) * 0.45;
      let fuseText = '5.0';
      if (s) { state = s.state; x = s.x; z = s.z; yaw = s.yaw; fuseText = s.nextFuse.toFixed(1); }
      if (s && state === 'respawn') { g.visible = false; vis.scaleVis = 0.05; vis.timerStr = ''; vis.prevState = state; continue; }
      if (s && vis.prevState === 'respawn') vis.scaleVis = 0.1;
      if (s) vis.prevState = state;
      vis.scaleVis += (1 - vis.scaleVis) * Math.min(1, dt * 9);
      const sc = vis.scaleVis;
      g.visible = true;
      g.scale.setScalar(sc * 0.5);
      const smooth = 1 - Math.exp(-Math.max(0, dt) * 25);
      g.position.x += (x - g.position.x) * smooth;
      g.position.z += (z - g.position.z) * smooth;
      // Saat menempel, badan bom diangkat ke punggung/dada karakter.
      const yTarget = state === 'attached' ? 1.28 : 0;
      vis.yVis += (yTarget - vis.yVis) * (1 - Math.exp(-Math.max(0, dt) * 16));
      g.position.y = vis.yVis;
      let yawDelta = (yaw - g.rotation.y + Math.PI * 3) % (Math.PI * 2) - Math.PI;
      g.rotation.y += yawDelta * smooth;
      ring.rotation.z = t * 0.6;

      let pulseRate = 6, bob = 0.14, hop = 0, ringOp = 0.16, ringCol = 0xff8a6a, ringScale = 1;
      if (state === 'attached' && s) {
        pulseRate = 18; hop = 0.22;
        ringOp = 0;
        fuseText = Math.max(0, s.fuse).toFixed(1);
        g.position.x = x + Math.sin(t * 53 + b) * 0.04;
        g.position.z = z + Math.cos(t * 47 + b) * 0.04;
      } else if (state === 'hunt' && s) {
        pulseRate = 7; hop = 0.18;
        ringOp = 0.22 + 0.16 * (0.5 + 0.5 * Math.sin(t * 5.5 + b * 1.7)); ringCol = 0xff4d4d;
        ringScale = 1 + 0.05 * Math.sin(t * 5.5 + b * 1.7);
      } else if (state === 'cooldown' && s) {
        pulseRate = 3.5; ringOp = 0.16; ringCol = 0xffb347;
      } else {
        ringOp = 0.14 + 0.06 * Math.sin(t * 2 + b); ringCol = 0xff8f6a;
      }
      if (state === 'attached') {
        u.rig.position.y = Math.abs(Math.sin(t * 16 + b * 2)) * hop;
        u.rig.rotation.z = 0;
      } else {
        const launch = s && state === 'cooldown' && s.launchT > 0;
        u.rig.position.y = (launch ? s.launchHeight : 0) + Math.abs(Math.sin(t * 2.2 + b * 1.7)) * bob + (state === 'hunt' ? Math.abs(Math.sin(t * 9 + b)) * hop : 0);
        u.rig.rotation.z = launch ? Math.sin(t * 42 + b) * 0.24 : 0;
      }
      if (u.legs) {
        const speedRatio = s && s.speed ? s.speed / GL.CFG.BOMB_SPEED : 1;
        const cadence = state === 'hunt' ? 15 * speedRatio : (state === 'attached' ? 20 : 6);
        const stride = state === 'hunt' ? 0.24 : (state === 'attached' ? 0.13 : 0.08);
        for (let i = 0; i < u.legs.length; i++) {
          const leg = u.legs[i];
          const phase = t * cadence + leg.userData.stepPhase + b * 0.7;
          const step = Math.sin(phase);
          const lift = Math.max(0, step);
          leg.rotation.y = step * stride * leg.userData.side;
          leg.rotation.x = lift * (state === 'hunt' ? 0.18 : 0.10);
          leg.rotation.z = Math.sin(phase + Math.PI * 0.5) * 0.045 * leg.userData.side;
        }
      }

      const pulse = 0.75 + 0.25 * Math.sin(t * pulseRate + b * 2.4);
      u.spark.scale.setScalar((state === 'attached' ? 1.05 : 0.8) + 0.35 * pulse);
      u.spark.rotation.z = t * 1.4 + b;
      if (u.glow) u.glow.scale.setScalar((state === 'attached' ? 2.3 : 1.9) + 0.5 * pulse);
      u.light.intensity = (state === 'attached' ? 1.2 : 0.65) + 0.55 * pulse;
      if (u.bandMat) u.bandMat.emissiveIntensity = 0.72 + 0.22 * pulse;
      ringMat.opacity = clamp(ringOp * sc, 0, 1);
      ringMat.color.setHex(ringCol);
      ring.scale.setScalar(ringScale);
      if (fuseText !== vis.timerStr) { vis.timerStr = fuseText; u.timer.draw(fuseText); }
    }
  }

  let shrinkFlash = 0;
  function syncBoundary(dt, t, activeSim) {
    const target = activeSim ? activeSim.halfSize : 60;
    if (Math.abs(target - visHalf) > 4) visHalf = target;
    visHalf += (target - visHalf) * Math.min(1, dt * 6);
    if (Math.abs(target - visHalf) < 0.01) visHalf = target;
    setBoundaryVisual(visHalf);
    shrinkFlash = Math.max(0, shrinkFlash - dt * 2.2);
    const sudden = !!(activeSim && activeSim.suddenDeath);
    boundaryMat.color.setHex(shrinkFlash > 0.08 ? 0xffe066 : (sudden ? 0xff5a4d : 0x5fd0f5));
    boundaryMat.opacity = clamp(0.78 + 0.14 * Math.sin(t * (sudden ? 7 : 2.6)) + shrinkFlash * 0.2, 0, 1);
  }

  function syncHighlight(t, activeSim) {
    if (screen !== 'game' || !activeSim || resultsShown) { ownGroup.visible = false; return; }
    const p = activeSim.players[0];
    if (!p.alive) { ownGroup.visible = false; return; }
    ownGroup.visible = true;
    ownGroup.position.set(p.x, 0, p.z);
    // Di kamera orang ketiga, penanda panah/label di atas kepala tidak perlu
    // karena kamera sudah mengikuti karakter sendiri.
    ownArrow.visible = false;
    ownLabel.visible = false;
    const attached = p.attachedBombId >= 0;
    const col = attached ? 0xff5548 : 0x5fd0f5;
    ownRingMat.color.setHex(col); ownPulseMat.color.setHex(col);
    ownArrowMat.color.setHex(attached ? 0xff6a55 : 0x8fe6ff);
    const hover = 5.55 + Math.sin(t * 3.4) * 0.22;
    ownArrow.position.y = hover;
    ownLabel.position.y = hover + 0.98;
    ownPulse.scale.setScalar(1 + 0.12 * (0.5 + 0.5 * Math.sin(t * 4.2)));
    ownPulseMat.opacity = 0.3 + 0.3 * (0.5 + 0.5 * Math.sin(t * 4.2 + Math.PI));
  }

  // ---------- kamera + shake + render ----------
  let shakeT = 0, shakeDur = 0.35, shakeAmp = 0;
  function addShake(amp, dur) { shakeAmp = Math.max(shakeAmp, amp); shakeDur = dur || 0.35; shakeT = Math.max(shakeT, shakeDur); }
  const camPos = new THREE.Vector3();
  const camDriftDir = new THREE.Vector3();

  // Kamera orang ketiga untuk gameplay: perspektif, mengikuti pemain dari
  // belakang. Dinding arena hanya setinggi 3 unit sehingga kamera yang lebih
  // tinggi tetap melihat karakter dengan jelas di atas labirin.
  const TP_FOV_BASE = 60;
  const TP_FOV_SPRINT = 7;
  const TP_DIST = 11.8;
  const TP_HEIGHT = 7.6;
  const TP_LOOK_AHEAD = 4.4;
  const TP_LOOK_Y = 3.0;
  const TP_CAM_BOUND = W / 2 + 4;
  const tpLook = new THREE.Vector3();
  const tpDesired = new THREE.Vector3();
  const tpFocusPos = new THREE.Vector3();
  let tpFocusIdx = 0, tpFocusInit = false;
  let tpSpeedSmooth = 0;

  function pickThirdPersonIndex(activeSim) {
    const players = activeSim.players;
    if (players[0] && players[0].alive) return 0;
    if (tpFocusIdx > 0 && players[tpFocusIdx] && players[tpFocusIdx].alive) return tpFocusIdx;
    let best = -1, bestD = Infinity;
    const fx = tpFocusPos.x, fz = tpFocusPos.z;
    for (let i = 1; i < players.length; i++) {
      const p = players[i];
      if (!p.alive) continue;
      const d = Math.hypot(p.x - fx, p.z - fz);
      if (d < bestD) { bestD = d; best = i; }
    }
    if (best < 0) {
      for (let i = 0; i < players.length; i++) if (players[i] && players[i].alive) return i;
    }
    return best >= 0 ? best : 0;
  }

  function updateThirdPersonCamera(dt, activeSim) {
    const nextIdx = pickThirdPersonIndex(activeSim);
    const p = activeSim.players[nextIdx];
    if (!p) return false;
    if (nextIdx !== tpFocusIdx || !tpFocusInit) {
      tpFocusIdx = nextIdx;
      tpFocusPos.set(p.x, 0, p.z);
      tpFocusInit = true;
    } else {
      const smooth = 1 - Math.exp(-Math.max(0, dt) * 16);
      tpFocusPos.x += (p.x - tpFocusPos.x) * smooth;
      tpFocusPos.z += (p.z - tpFocusPos.z) * smooth;
    }
    // Arah pandang sama dengan arah "atas-layar" kamera isometrik lama, jadi
    // tombol/swipe putar 120° kini mengorbit kamera orang ketiga.
    const yaw = cameraRotation - Math.PI * 0.75;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const offX = -fx * TP_DIST, offZ = -fz * TP_DIST;
    tpDesired.set(tpFocusPos.x + offX, TP_HEIGHT, tpFocusPos.z + offZ);
    // Jangan biarkan kamera masuk ke hutan/puing di luar dinding arena; kecilkan
    // jarak secara radial agar arah pandang tetap lurus dengan arah gerak.
    let boundT = 1;
    if (offX > 1e-4 && tpDesired.x > TP_CAM_BOUND) boundT = Math.min(boundT, (TP_CAM_BOUND - tpFocusPos.x) / offX);
    else if (offX < -1e-4 && tpDesired.x < -TP_CAM_BOUND) boundT = Math.min(boundT, (-TP_CAM_BOUND - tpFocusPos.x) / offX);
    if (offZ > 1e-4 && tpDesired.z > TP_CAM_BOUND) boundT = Math.min(boundT, (TP_CAM_BOUND - tpFocusPos.z) / offZ);
    else if (offZ < -1e-4 && tpDesired.z < -TP_CAM_BOUND) boundT = Math.min(boundT, (-TP_CAM_BOUND - tpFocusPos.z) / offZ);
    boundT = clamp(boundT, 0.25, 1);
    if (boundT < 1) {
      tpDesired.x = tpFocusPos.x + offX * boundT;
      tpDesired.z = tpFocusPos.z + offZ * boundT;
    }
    const actualDist = Math.hypot(tpDesired.x - tpFocusPos.x, tpDesired.z - tpFocusPos.z);
    // FOV dinamis + look-ahead mengikuti kecepatan agar gerak terasa hidup.
    const speed = Math.hypot(p.vx || 0, p.vz || 0);
    const maxSpeed = (activeSim.cfg && activeSim.cfg.PLAYER_SPEED) || 9.2;
    const speedF = clamp(speed / (maxSpeed * 0.95), 0, 1);
    tpSpeedSmooth += (speedF - tpSpeedSmooth) * (1 - Math.exp(-Math.max(0, dt) * 5.2));
    const ahead = TP_LOOK_AHEAD * clamp(actualDist / TP_DIST, 0.35, 1) * (1 + tpSpeedSmooth * 0.2);
    const leadX = clamp((p.vx || 0) * 0.16, -1.3, 1.3);
    const leadZ = clamp((p.vz || 0) * 0.16, -1.3, 1.3);
    tpLook.set(tpFocusPos.x + fx * ahead + leadX, TP_LOOK_Y - tpSpeedSmooth * 0.15, tpFocusPos.z + fz * ahead + leadZ);
    const targetFov = TP_FOV_BASE + tpSpeedSmooth * TP_FOV_SPRINT;
    if (Math.abs(tpCam.fov - targetFov) > 0.01) {
      tpCam.fov += (targetFov - tpCam.fov) * (1 - Math.exp(-Math.max(0, dt) * 5.5));
      tpCam.updateProjectionMatrix();
    }
    return true;
  }

  function renderFrame(dt, t) {
    let k = 0;
    if (shakeT > 0) {
      shakeT = Math.max(0, shakeT - dt);
      const f = shakeT / shakeDur;
      k = shakeAmp * f * f;
      if (shakeT <= 0) shakeAmp = 0;
    }
    if (attachUiOn && screen === 'game') k += 0.055;

    if (screen === 'game' && sim && updateThirdPersonCamera(dt, sim)) {
      if (k > 0) {
        const s = k * 0.7;
        tpCam.position.set(
          tpDesired.x + Math.sin(t * 97) * s,
          tpDesired.y + Math.sin(t * 113 + 1.3) * s * 0.6,
          tpDesired.z + Math.cos(t * 89) * s
        );
      } else {
        tpCam.position.copy(tpDesired);
      }
      tpCam.up.set(0, 1, 0);
      tpCam.lookAt(tpLook);
      renderer.render(scene, tpCam);
      return;
    }

    const inGame = screen === 'game' || screen === 'results';
    const viewTarget = CAM_TARGET.clone();
    if (inGame) {
      // Kamera menu/hasil tetap isometrik mengorbit arena.
      camPos.copy(CAM_BASE).sub(CAM_TARGET).applyAxisAngle(Y_AXIS, cameraRotation).add(CAM_TARGET);
    } else {
      const ang = Math.sin(t * 0.14) * 0.045;
      camDriftDir.copy(CAM_DIR).applyAxisAngle(Y_AXIS, cameraRotation + ang);
      camPos.copy(CAM_TARGET).addScaledVector(camDriftDir, CAM_DIST);
    }
    if (k > 0) {
      camPos.x += Math.sin(t * 97) * k;
      camPos.y += Math.sin(t * 113 + 1.3) * k * 0.6;
      camPos.z += Math.cos(t * 89) * k;
    }
    cam.position.copy(camPos);
    cam.up.set(0, 1, 0);
    cam.lookAt(viewTarget);
    renderer.render(scene, cam);
  }

  // ============================================================
  // FLOW GAME + HUD
  // ============================================================
  let roomCode = '';
  let playerName = 'Pemain';
  let lobbyTimer = null;
  let lobbyReady = false;
  let roomPeer = null;
  let roomConn = null;
  let roomConnections = [];
  let roomPlayers = [];
  let roomIsHost = false;
  const MIN_ROOM_PLAYERS = 3;
  let gameBotCount = 9;
  let pendingResults = false;
  let resultsAt = 0;
  let elimAutoTimer = null;
  let cdLast = '';
  let suddenBannerTimer = null;
  let fastFactor = 1;
  let debugMode = '';
  let debugAttachDone = false;
  let hudCache = {};

  const attractSim = GL.createSim({ seed: 4242, rosterSeed: 20261217, playerName: 'Kamu', botCount: 9 });
  attractPositions = attractSim.players.map(function (p) { return { x: p.x, z: p.z, yaw: p.yaw }; });

  function setText(id, txt) {
    if (hudCache[id] !== txt) { hudCache[id] = txt; const el = $(id); if (el) el.textContent = txt; }
  }

  function humanHasAttachedBomb() {
    const human = sim ? sim.players[0] : null;
    return !!(sim && sim.phase === 'playing' && human && human.alive && human.attachedBombId >= 0);
  }

  function updateAttachUI() {
    const human = sim ? sim.players[0] : null;
    const attached = humanHasAttachedBomb();
    if (attached !== attachUiOn) {
      attachUiOn = attached;
      $('attach-panel').classList.toggle('hidden', !attached);
      $('alarm').classList.toggle('on', attached);
      $('mash-btn').classList.toggle('urgent', attached);
      if (!attached) $('alarm').classList.remove('crit');
    }
    if (!attached) return;
    const bomb = sim.bombs[human.attachedBombId];
    if (!bomb) return;
    const f = clamp(bomb.fuse / (bomb.fuseMax || 5), 0, 1);
    $('fuse-fill').style.width = (f * 100).toFixed(1) + '%';
    $('fuse-text').textContent = Math.max(0, bomb.fuse).toFixed(1) + 's';
    const m = clamp(human.mash / sim.cfg.DETACH_MASH, 0, 1);
    $('mash-fill').style.width = (m * 100).toFixed(0) + '%';
    $('mash-text').textContent = human.mash + '/' + sim.cfg.DETACH_MASH;
    $('alarm').classList.toggle('crit', bomb.fuse < 2.0);
  }

  function resetAttachUi() {
    attachUiOn = false;
    $('attach-panel').classList.add('hidden');
    $('alarm').classList.remove('on');
    $('alarm').classList.remove('crit');
    $('mash-btn').classList.remove('urgent');
  }

  function updateGameHud() {
    if (!sim) return;
    setText('alive-n', String(sim.aliveCount));
    setText('arena-pct', Math.round(sim.halfSize / sim.baseHalf * 100) + '%');
    setText('wall-count', String(sim.wallIds.length));
    setText('timer-text', fmtTime(sim.timeLeft));
    setText('spec-left', String(Math.max(0, sim.aliveCount)));
    $('timer-pill').classList.toggle('sudden', sim.suddenDeath);
    $('phase-badge').classList.toggle('hidden', !sim.suddenDeath);
    updatePushButtons();
    updateAttachUI();
  }

  function updatePushButtons() {
    if (!sim) return;
    const attached = humanHasAttachedBomb();
    const ready = !attached && !!(sim.nearestPushTarget && sim.nearestPushTarget(3.7));
    const cooldown = attached ? 0 : Math.max(0, 1.15 - (sim.time - (sim.lastPushAt || -999)));
    const canPush = ready && cooldown <= 0;
    const label = attached ? 'MASH' : 'DORONG';
    const sub = attached ? 'tekan cepat!' : (ready && cooldown > 0 ? 'tunggu...' : 'tekan teman');
    if (pushBtn) {
      if (pushBtn.textContent !== label) pushBtn.textContent = label;
      pushBtn.disabled = !attached && !canPush;
      pushBtn.classList.toggle('ready', attached || canPush);
      pushBtn.title = attached ? 'Tepuk cepat untuk melepas bom (Spasi/F)'
        : (ready ? (cooldown > 0 ? 'Dorong siap dalam ' + cooldown.toFixed(1) + ' dtk' : 'Dorong pemain di dekatmu (F)') : 'Dekati pemain untuk mendorong');
    }
    if (mashBtn) {
      // Satu tombol aksi di kanan bawah: DORONG saat bebas, MASH saat bom menempel.
      mashBtn.disabled = !attached && !canPush;
      mashBtn.classList.toggle('push-mode', !attached);
      mashBtn.classList.toggle('ready', !attached && canPush);
      const modeKey = attached ? 'mash' : (ready && cooldown > 0 ? 'push-cool' : 'push');
      if (mashBtn.dataset.mode !== modeKey) {
        mashBtn.dataset.mode = modeKey;
        mashBtn.innerHTML = label + '<small>' + sub + '</small>';
      }
      mashBtn.title = attached ? 'Tepuk cepat untuk melepas bom!'
        : (ready ? (cooldown > 0 ? 'Dorong siap dalam ' + cooldown.toFixed(1) + ' dtk' : 'Dorong pemain di dekatmu') : 'Dekati pemain untuk mendorong');
      mashBtn.setAttribute('aria-label', attached ? 'MASH untuk melepas bom' : 'Dorong pemain di dekatmu');
    }
  }

  function updateCountdownUI() {
    const el = $('countdown'), num = $('countdown-num');
    if (!sim || screen !== 'game') { el.classList.add('hidden'); return; }
    if (sim.phase === 'countdown') {
      const n = Math.max(1, Math.ceil(sim.countdown));
      if (String(n) !== cdLast) {
        cdLast = String(n);
        el.classList.remove('hidden'); num.classList.remove('go'); num.textContent = String(n);
        num.style.animation = 'none'; void num.offsetWidth; num.style.animation = '';
        sfx.tick();
      }
    } else if (sim.phase === 'playing' && sim.elapsed < 0.95 && cdLast !== 'GO') {
      cdLast = 'GO';
      el.classList.remove('hidden'); num.textContent = 'MULAI!'; num.classList.add('go');
      num.style.animation = 'none'; void num.offsetWidth; num.style.animation = '';
      sfx.go();
    } else if (cdLast !== 'done' && cdLast !== '' && (sim.phase === 'ended' || sim.elapsed >= 0.95)) {
      cdLast = 'done'; el.classList.add('hidden');
    }
  }

  function showSuddenBanner() {
    const el = $('sudden-banner');
    el.classList.remove('hidden');
    el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
    if (suddenBannerTimer) clearTimeout(suddenBannerTimer);
    suddenBannerTimer = setTimeout(function () { el.classList.add('hidden'); suddenBannerTimer = null; }, 3600);
  }

  function flashWhite() {
    const el = $('whiteflash');
    el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
  }

  function nearHuman(x, z, r) {
    if (!sim) return false;
    const h = sim.players[0];
    return h.alive && Math.hypot(h.x - x, h.z - z) <= (r || 14);
  }

  function handleEvents(events) {
    for (let i = 0; i < events.length; i++) {
      const e = events[i];
      if (e.type === 'start') {
        toast('Bom mulai memburu! Tepuk Spasi / tombol MASH saat menempel.', '', 2600);
      } else if (e.type === 'attach') {
        if (e.isHuman) {
          sfx.attach(); vibrate([90, 40, 90]);
          toast('BOM MENEMPEL! Tepuk cepat untuk melepas!', 'warn', 1800);
        }
      } else if (e.type === 'detach') {
        if (e.isHuman) {
          sfx.detach(); vibrate(40);
          if (sim.players[0].alive) toast('Lepas! Bom cooldown 1.5 dtk sebelum memburu lagi.', 'good', 1700);
        }
      } else if (e.type === 'explode') {
        const close = e.isHuman || nearHuman(e.x, e.z, 16);
        spawnExplosion(e.x, e.z, e.isHuman || nearHuman(e.x, e.z, 8));
        addShake(e.isHuman ? 1.15 : (close ? 0.42 : 0.14), e.isHuman ? 0.55 : 0.32);
        if (close) sfx.boom(e.isHuman);
        if (e.isHuman) { flashWhite(); vibrate([140, 60, 200]); }
      } else if (e.type === 'push') {
        if (e.isHuman) {
          vibrate(35);
          toast('Kamu didorong ' + e.name + '!', 'warn', 1500);
        }
      } else if (e.type === 'eliminate') {
        addFeed(e.rank, e.name, e.isHuman);
        if (e.isHuman) onHumanEliminated(e);
      } else if (e.type === 'shrink') {
        if (shrinkFlash < 0.05) {
          shrinkFlash = 1;
          if (!sim.suddenDeath && sim.players[0].alive) sfx.shrink();
        }
      } else if (e.type === 'walls') {
        applyWalls(e.ids);
        if (sim.players[0].alive) toast('Tembok di tepi arena runtuh mengikuti batas baru!', 'warn', 2000);
      } else if (e.type === 'sudden_death') {
        showSuddenBanner(); sfx.sudden(); addShake(0.5, 0.5);
        toast('SUDDEN DEATH! Fuse jadi 0.9 dtk — arena menyusut cepat!', 'warn', 3200);
      } else if (e.type === 'end') {
        onRoundEnded(e);
      }
    }
  }

  function flushEvents() {
    if (sim && sim.events.length) handleEvents(sim.events.splice(0));
  }

  function startSpectating() {
    if (elimAutoTimer) { clearTimeout(elimAutoTimer); elimAutoTimer = null; }
    $('elim-overlay').classList.add('hidden');
    if (screen === 'game' && sim && sim.phase === 'playing' && !sim.players[0].alive) $('spectator-bar').classList.remove('hidden');
  }

  function onHumanEliminated(e) {
    resetAttachUi();
    ownGroup.visible = false;
    $('elim-rank').textContent = '#' + e.rank;
    $('elim-total').textContent = String(sim.totalPlayers);
    $('elim-sub').textContent = 'Bertahan ' + fmtElapsed(sim.elapsed) + ' dtk · jadi penonton sampai ronde selesai.';
    $('elim-overlay').classList.remove('hidden');
    sfx.lose();
    if (elimAutoTimer) clearTimeout(elimAutoTimer);
    if (sim.aliveCount > 1) elimAutoTimer = setTimeout(startSpectating, 5000);
  }

  function onRoundEnded(e) {
    resetAttachUi();
    $('elim-overlay').classList.add('hidden');
    $('spectator-bar').classList.add('hidden');
    $('countdown').classList.add('hidden');
    if (elimAutoTimer) { clearTimeout(elimAutoTimer); elimAutoTimer = null; }
    if (e.isHumanWinner) addShake(0.3, 0.5);
    pendingResults = true;
    resultsAt = performance.now() + 1400;
  }

  function showResults() {
    if (!sim) return;
    pendingResults = false;
    resultsShown = true;
    screen = 'results';
    document.documentElement.setAttribute('data-screen', 'results');
    resetAttachUi();
    $('elim-overlay').classList.add('hidden'); $('spectator-bar').classList.add('hidden');
    $('hud').classList.add('hidden');
    const human = sim.players[0];
    const winner = sim.players[sim.winnerId];
    const humanWon = sim.winnerId === 0;
    const results = sim.results();
    const pct = Math.round(sim.halfSize / sim.baseHalf * 100);
    $('res-eyebrow').textContent = 'HASIL RONDE · ROOM ' + roomCode;
    $('res-title').textContent = humanWon ? 'KAMU JUARA ARENA!' : 'JUARA ARENA';
    $('res-sub').textContent = winner.name + ' bertahan dari ' + sim.totalPlayers + ' pemain · ' + fmtElapsed(sim.elapsed) + ' · arena akhir ' + pct + '%';

    for (let r = 1; r <= 3; r++) {
      const slot = $('pod-' + r);
      slot.innerHTML = '';
      const p = results[r - 1];
      if (!p) { slot.classList.add('hidden'); continue; }
      slot.classList.remove('hidden');
      const medal = document.createElement('div'); medal.className = 'pod-medal';
      medal.textContent = r === 1 ? '\uD83E\uDD47' : (r === 2 ? '\uD83E\uDD48' : '\uD83E\uDD49');
      const rk = document.createElement('div'); rk.className = 'pod-rank'; rk.textContent = 'PERINGKAT #' + r;
      const look = lookOf(p.id);
      const av = document.createElement('div'); av.className = 'pod-av'; av.style.background = look.css;
      av.textContent = p.name.charAt(0).toUpperCase();
      const nm = document.createElement('div'); nm.className = 'pod-name'; nm.textContent = p.name;
      slot.appendChild(medal); slot.appendChild(rk); slot.appendChild(av); slot.appendChild(nm);
      if (p.isHuman) { const y = document.createElement('span'); y.className = 'pod-you'; y.textContent = 'KAMU'; slot.appendChild(y); }
      const sub = document.createElement('div'); sub.className = 'pod-sub';
      sub.textContent = r === 1 ? 'Pemain terakhir bertahan' : ('Tereliminasi ke-' + (sim.totalPlayers - r + 1));
      slot.appendChild(sub);
    }

    const stats = $('res-stats'); stats.innerHTML = '';
    const statItems = [
      ['Peringkat Kamu', '#' + human.rank],
      ['Waktu Ronde', fmtElapsed(sim.elapsed)],
      ['Total Ledakan', String(sim.eliminations)],
      ['Arena Akhir', pct + '%']
    ];
    statItems.forEach(function (it) {
      const d = document.createElement('div'); d.className = 'stat';
      const b = document.createElement('b'); b.textContent = it[1];
      const s = document.createElement('span'); s.textContent = it[0];
      d.appendChild(b); d.appendChild(s); stats.appendChild(d);
    });

    const list = $('res-list'); list.innerHTML = '';
    let meRow = null;
    results.forEach(function (p) {
      const row = document.createElement('div'); row.className = 'res-row' + (p.isHuman ? ' me' : '');
      const r = document.createElement('span'); r.className = 'r' + (p.rank <= 3 ? ' top' : ''); r.textContent = '#' + p.rank;
      const look = lookOf(p.id);
      const dot = document.createElement('span');
      dot.style.cssText = 'width:10px;height:10px;border-radius:3px;flex:none;background:' + look.css;
      const n = document.createElement('span'); n.className = 'n'; n.textContent = p.name + (p.isHuman ? ' (kamu)' : '');
      const t = document.createElement('span'); t.className = 't'; t.textContent = p.rank === 1 ? 'pemenang' : 'tereliminasi';
      row.appendChild(r); row.appendChild(dot); row.appendChild(n); row.appendChild(t);
      list.appendChild(row);
      if (p.isHuman) meRow = row;
    });
    $('results').classList.remove('hidden');
    if (meRow) list.scrollTop = Math.max(0, meRow.offsetTop - 60);
    sfx.win();
  }

  function buildResultText() {
    if (!sim) return '';
    const results = sim.results();
    const me = sim.players[0];
    const lines = [];
    lines.push('\uD83D\uDD78\uFE0F SPIDER BOMB ARENA — ROOM ' + roomCode);
    lines.push('\uD83C\uDFC6 Juara: ' + results[0].name + ' (' + sim.totalPlayers + ' pemain · ' + fmtElapsed(sim.elapsed) + ')');
    lines.push(results.slice(0, 3).map(function (p) { return '#' + p.rank + ' ' + p.name; }).join('  |  '));
    lines.push('Kamu: #' + me.rank + ' dari ' + sim.totalPlayers + ' — ' + me.name);
    lines.push('Arena akhir ' + Math.round(sim.halfSize / sim.baseHalf * 100) + '% · ' + sim.eliminations + ' ledakan');
    return lines.join('\n');
  }

  function shareCode() {
    const text = 'Ayo main Spider Bomb Arena! Buka game → Gabung Room → masukkan kode: ' + roomCode;
    if (navigator.share) {
      navigator.share({ title: 'Spider Bomb Arena', text: text }).catch(function (err) {
        if (err && err.name === 'AbortError') return;
        copyText(text, 'Undangan disalin — kirim ke temanmu!');
      });
    } else copyText(text, 'Undangan disalin — kirim ke temanmu!');
  }

  // ---------- lobby ----------
  function stopLobbyFill() {
    if (lobbyTimer) { clearInterval(lobbyTimer); lobbyTimer = null; }
  }

  function closeRoomTransport() {
    for (let i = 0; i < roomConnections.length; i++) {
      try { roomConnections[i].close(); } catch (e) {}
    }
    roomConnections = [];
    if (roomConn) { try { roomConn.close(); } catch (e) {} roomConn = null; }
    if (roomPeer) { try { roomPeer.destroy(); } catch (e) {} roomPeer = null; }
    roomPlayers = [];
    roomIsHost = false;
  }

  function roomPeerId(code) { return 'sba-room-' + code.toLowerCase(); }

  function renderLobbyPlayers() {
    const list = $('lobby-list');
    list.innerHTML = '';
    for (let i = 0; i < roomPlayers.length; i++) {
      const p = roomPlayers[i];
      const badge = p.host ? 'HOST' : (roomPeer && p.id === roomPeer.id ? 'KAMU' : 'PLAYER');
      list.appendChild(makeSeat(p.name, lookOf(i).css, badge));
    }
    const seats = Math.max(10, Math.min(50, roomPlayers.length + 9));
    for (let i = roomPlayers.length; i < seats; i++) {
      const empty = document.createElement('div');
      empty.className = 'seat empty';
      empty.textContent = 'Menunggu pemain undangan';
      list.appendChild(empty);
    }
    $('lobby-n').textContent = String(roomPlayers.length);
    updateLobbyStart();
  }

  function updateLobbyStart() {
    const ready = roomIsHost && roomPlayers.length >= MIN_ROOM_PLAYERS;
    lobbyReady = ready;
    $('btn-start').disabled = !ready;
    $('btn-start').textContent = ready ? 'Mulai Permainan (3 pemain)' : 'Menunggu 3 pemain';
    if (roomIsHost && !ready) {
      $('lobby-status').textContent = 'Minimal 3 pemain untuk mulai · sekarang ' + roomPlayers.length + ' pemain.';
    }
  }

  function startRoomGame(seed) {
    if (!roomIsHost || roomPlayers.length < MIN_ROOM_PLAYERS || screen !== 'lobby') return;
    const roomSeed = seed != null ? seed >>> 0 : ((GL.hashString(roomCode + '|' + Date.now()) ^ ((Math.random() * 0xffffffff) >>> 0)) >>> 0);
    // Simulasi lokal memakai tiga kursi agar ronde dapat dimulai saat room mencapai 3 pemain.
    gameBotCount = MIN_ROOM_PLAYERS - 1;
    for (let i = 0; i < roomConnections.length; i++) {
      const c = roomConnections[i];
      if (c && c.open) { try { c.send({ type: 'start', code: roomCode, seed: roomSeed, players: roomPlayers.slice() }); } catch (e) {} }
    }
    startGame(roomSeed);
  }

  function sendLobbyState() {
    const msg = { type: 'room-state', code: roomCode, players: roomPlayers.slice() };
    for (let i = 0; i < roomConnections.length; i++) {
      const c = roomConnections[i];
      if (c && c.open) { try { c.send(msg); } catch (e) {} }
    }
    renderLobbyPlayers();
  }

  function roomErrorMessage(err) {
    const type = err && (err.type || err.message) || '';
    if (/unavailable|not found|peer-unavailable/i.test(type)) return 'Room tidak ditemukan. Minta host membuat room baru dan kirim kode terbaru.';
    if (/taken|unavailable-id/i.test(type)) return 'Kode room sedang dipakai. Buat kode room baru.';
    return 'Koneksi room gagal. Periksa internet lalu coba lagi.';
  }

  function handleHostConnection(conn) {
    roomConnections.push(conn);
    conn.on('data', function (msg) {
      if (!msg || msg.type !== 'join') return;
      const name = GL.sanitizeName(msg.name || 'Pemain');
      const old = roomPlayers.find(function (p) { return p.id === conn.peer; });
      if (!old) roomPlayers.push({ id: conn.peer, name: name, host: false });
      conn.send({ type: 'room-state', code: roomCode, players: roomPlayers.slice() });
      sendLobbyState();
    });
    conn.on('close', function () {
      roomConnections = roomConnections.filter(function (c) { return c !== conn; });
      roomPlayers = roomPlayers.filter(function (p) { return p.id !== conn.peer; });
      sendLobbyState();
    });
  }

  function connectRoom(code, isHost, name) {
    closeRoomTransport();
    if (typeof window.Peer !== 'function') {
      toast('Layanan room online belum termuat. Muat ulang halaman.', 'warn', 3000);
      return;
    }
    roomCode = code;
    roomIsHost = isHost;
    const peer = isHost ? new window.Peer(roomPeerId(code)) : new window.Peer();
    roomPeer = peer;
    peer.on('error', function (err) {
      if (screen !== 'lobby' && screen !== 'menu') return;
      closeRoomTransport();
      toast(roomErrorMessage(err), 'warn', 3500);
    });
    peer.on('open', function () {
      if (isHost) {
        roomPlayers = [{ id: peer.id, name: name, host: true }];
        openLobby(code, false, true);
        return;
      }
      const conn = peer.connect(roomPeerId(code), { reliable: true });
      roomConn = conn;
      conn.on('open', function () { conn.send({ type: 'join', name: name }); });
      conn.on('data', function (msg) {
        if (!msg || msg.code !== code) return;
        if (msg.type === 'start') {
          roomPlayers = msg.players || roomPlayers;
          gameBotCount = MIN_ROOM_PLAYERS - 1;
          startGame(msg.seed);
          return;
        }
        if (msg.type !== 'room-state') return;
        roomPlayers = msg.players || [];
        if (screen !== 'lobby') openLobby(code, true, false);
        else renderLobbyPlayers();
        $('lobby-status').textContent = 'Terhubung ke room host · ' + roomPlayers.length + ' pemain.';
      });
      conn.on('close', function () {
        if (screen === 'lobby') {
          closeRoomTransport();
          toast('Koneksi host terputus. Gabung ulang dengan kode room.', 'warn', 3000);
          enterMenu();
        }
      });
    });
    if (isHost) peer.on('connection', handleHostConnection);
  }

  function makeSeat(name, css, badge) {
    const isHost = badge === 'HOST';
    const seat = document.createElement('div');
    seat.className = 'seat' + (isHost ? ' host' : '');
    const av = document.createElement('span'); av.className = 'av'; av.style.background = css;
    av.textContent = name.charAt(0).toUpperCase();
    const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = name;
    const tag = document.createElement('span'); tag.className = badge === 'BOT' ? 'bot' : 'tag';
    tag.textContent = badge;
    seat.appendChild(av); seat.appendChild(nm); seat.appendChild(tag);
    return seat;
  }

  function openLobby(code, joinMode, isHost) {
    stopLobbyFill();
    if (suddenBannerTimer) { clearTimeout(suddenBannerTimer); suddenBannerTimer = null; }
    roomCode = code;
    screen = 'lobby';
    document.documentElement.setAttribute('data-screen', 'lobby');
    $('menu').classList.add('hidden');
    $('results').classList.add('hidden');
    $('hud').classList.add('hidden');
    $('elim-overlay').classList.add('hidden');
    $('lobby').classList.remove('hidden');
    $('lobby-code').textContent = roomCode;
    const list = $('lobby-list'); list.innerHTML = '';
    lobbyReady = false;
    $('btn-start').disabled = true;
    $('btn-start').textContent = 'Menunggu 3 pemain';
    $('lobby-status').textContent = isHost
      ? 'Room online dibuat. Bagikan kode ini kepada teman.'
      : 'Terhubung ke room host.';
    renderLobbyPlayers();
  }

  function resetBombTimerTexts() {
    for (let b = 0; b < bombs.length; b++) {
      bombs[b].prevState = ''; bombs[b].scaleVis = 1; bombs[b].timerStr = '5.0';
      bombs[b].u.timer.draw('5.0');
    }
  }

  function enterMenu() {
    stopLobbyFill();
    closeRoomTransport();
    if (suddenBannerTimer) { clearTimeout(suddenBannerTimer); suddenBannerTimer = null; }
    if (elimAutoTimer) { clearTimeout(elimAutoTimer); elimAutoTimer = null; }
    screen = 'menu';
    sim = null; pendingResults = false; resultsShown = false; debugAttachDone = false; attachUiOn = false;
    document.documentElement.setAttribute('data-screen', 'menu');
    $('hud').classList.add('hidden');
    $('lobby').classList.add('hidden');
    $('results').classList.add('hidden');
    $('menu').classList.remove('hidden');
    $('elim-overlay').classList.add('hidden');
    $('spectator-bar').classList.add('hidden');
    $('attach-panel').classList.add('hidden');
    $('countdown').classList.add('hidden');
    $('sudden-banner').classList.add('hidden');
    $('alarm').classList.remove('on');
    $('alarm').classList.remove('crit');
    $('feed').innerHTML = '';
    $('toast-wrap').innerHTML = '';
    $('timer-pill').classList.remove('sudden');
    $('phase-badge').classList.add('hidden');
    $('whiteflash').classList.remove('go');
    ownGroup.visible = false;
    tpFocusIdx = 0; tpFocusInit = false;
    visHalf = 60; shrinkFlash = 0;
    applyWalls(FRAGS.map(function (_, i) { return i; }));
    resetBombTimerTexts();
    updateBombPads();
  }

  // ---------- mulai / ulangi ronde ----------
  function startGame(seedOverride) {
    stopLobbyFill();
    sfx.unlock();
    try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (e) {}
    if (suddenBannerTimer) { clearTimeout(suddenBannerTimer); suddenBannerTimer = null; }
    if (elimAutoTimer) { clearTimeout(elimAutoTimer); elimAutoTimer = null; }
    screen = 'game';
    document.documentElement.setAttribute('data-screen', 'game');
    $('menu').classList.add('hidden'); $('lobby').classList.add('hidden'); $('results').classList.add('hidden');
    $('hud').classList.remove('hidden');
    $('feed').innerHTML = ''; $('toast-wrap').innerHTML = '';
    $('elim-overlay').classList.add('hidden'); $('spectator-bar').classList.add('hidden');
    $('sudden-banner').classList.add('hidden'); $('countdown').classList.add('hidden');
    resetAttachUi();
    hudCache = {}; cdLast = ''; attachUiOn = false; pendingResults = false; resultsShown = false;
    debugAttachDone = false;
    tpFocusIdx = 0; tpFocusInit = false;
    // ?seed=123 di URL membuat ronde deterministik walau dimulai lewat tombol lobby (tes/debug)
    const urlSeed = parseInt(params.get('seed'), 10);
    const seed = (seedOverride != null) ? (seedOverride >>> 0)
      : (isFinite(urlSeed) ? (urlSeed >>> 0)
        : ((GL.hashString(roomCode + '|' + Date.now()) ^ ((Math.random() * 0xffffffff) >>> 0)) >>> 0));
    sim = GL.createSim({ seed: seed, rosterSeed: GL.hashString(roomCode), playerName: playerName, botCount: gameBotCount, playerLook: playerLook });
    if (params.has('countdown')) {
      const cd = parseFloat(params.get('countdown'));
      if (isFinite(cd) && cd >= 0.05) sim.countdown = cd;
    }
    shrinkFlash = 0; visHalf = sim.baseHalf; acc = 0;
    applyWalls(sim.wallIds.slice());
    for (let b = 0; b < bombs.length; b++) { bombs[b].prevState = ''; bombs[b].scaleVis = 1; bombs[b].timerStr = ''; bombs[b].yVis = 0; bombs[b].g.position.y = 0; }
    updateBombPads();
    $('timer-pill').classList.remove('sudden');
    $('phase-badge').classList.add('hidden');
    $('whiteflash').classList.remove('go');
    $('hud-code').textContent = roomCode;
    setText('alive-total', String(sim.totalPlayers));
    keysReset();
    if (debugMode === 'attach') debugAttachAt = 0.8;
    // debug/tes: majukan simulasi N detik sebelum frame pertama (tidak dipakai saat main normal)
    const warpSec = parseFloat(params.get('warp'));
    if (isFinite(warpSec) && warpSec > 0) {
      const totalSteps = Math.min(60 * 420, Math.round(warpSec * 60));
      for (let i = 0; i < totalSteps; i++) {
        if (sim.phase === 'playing') { debugAttachTick(); sim.setInput(0, 0); }
        sim.step(STEP);
        flushEvents();
        if (sim.phase === 'ended') break;
      }
      if (sim.phase === 'ended') { pendingResults = false; showResults(); return; }
      updateCountdownUI();
      updateGameHud();
      return;
    }
    updateGameHud();
    updateCountdownUI();
    sfx.click();
  }

  // ============================================================
  // INPUT
  // ============================================================
  const keys = {};
  const input = { x: 0, z: 0 };
  const joyEl = $('joystick'), joyKnob = $('joy-knob'), mashBtn = $('mash-btn');
  let joyActive = false, joyPointer = null, joyCx = 0, joyCy = 0;
  const joyVec = { x: 0, y: 0 };

  function keysReset() {
    for (const k in keys) keys[k] = false;
    joyActive = false; joyPointer = null; joyVec.x = 0; joyVec.y = 0;
    joyKnob.style.transform = 'translate(0px, 0px)';
  }

  function doMash() {
    if (screen !== 'game' || !sim || sim.phase !== 'playing') return;
    const human = sim.players[0];
    if (!human.alive) return;
    const ok = sim.mash();
    if (!ok) return;
    flushEvents();
    updateAttachUI();
    updatePushButtons();
    sfx.unlock();
    if (human.attachedBombId >= 0) sfx.tap(human.mash);
  }

  function doAction() {
    if (humanHasAttachedBomb()) doMash();
    else doPush();
  }

  function updateBombPads() {
    const spawns = (sim && sim.bombSpawns && sim.bombSpawns.length) ? sim.bombSpawns : GL.BOMB_SPAWNS;
    for (let i = 0; i < padGroups.length; i++) {
      const sp = spawns[i % spawns.length];
      if (!sp) continue;
      padGroups[i].x = sp.x; padGroups[i].z = sp.z;
      padGroups[i].g.position.set(sp.x, 0, sp.z);
    }
  }

  function doPush() {
    if (screen !== 'game' || !sim || sim.phase !== 'playing') return;
    if (!sim.pushNearby(3.7)) return;
    flushEvents();
    updateGameHud();
    sfx.unlock();
    vibrate(22);
  }

  window.addEventListener('keydown', function (e) {
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (screen === 'game') {
      if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) doMash(); return; }
      if (e.code === 'KeyF') { e.preventDefault(); if (!e.repeat) doAction(); return; }
      if (e.code.indexOf('Arrow') === 0) e.preventDefault();
      keys[e.code] = true;
    }
  });
  window.addEventListener('keyup', function (e) { keys[e.code] = false; });
  window.addEventListener('blur', keysReset);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { keysReset(); acc = 0; lastTs = 0; }
  });

  // WASD / panah / joystick relatif terhadap layar kamera orang ketiga.
  // W bergerak menjauh dari kamera, D ke kanan-layar; tombol putar 120°
  // mengorbit kamera sehingga arah gerak ikut berputar.
  function readInput() {
    let sx = 0, sy = 0;
    if (keys['KeyW'] || keys['ArrowUp']) sy += 1;
    if (keys['KeyS'] || keys['ArrowDown']) sy -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) sx += 1;
    if (keys['KeyA'] || keys['ArrowLeft']) sx -= 1;
    if (joyActive) { sx += joyVec.x; sy += joyVec.y; }
    const screenLen = Math.hypot(sx, sy);
    const amount = Math.min(1, screenLen);
    if (screenLen < 1e-6) { input.x = 0; input.z = 0; return; }
    sx /= screenLen; sy /= screenLen;
    const yaw = cameraRotation - Math.PI * 0.75;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    // Kanan-layar = arah pandang x atas.
    const rx = -fz, rz = fx;
    input.x = (sx * rx + sy * fx) * amount;
    input.z = (sx * rz + sy * fz) * amount;
  }

  function updateJoy(e) {
    const maxR = 46;
    let dx = e.clientX - joyCx, dy = e.clientY - joyCy;
    const len = Math.hypot(dx, dy);
    if (len > maxR) { dx *= maxR / len; dy *= maxR / len; }
    joyKnob.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
    joyVec.x = dx / maxR; joyVec.y = -dy / maxR;
  }
  joyEl.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    if (joyPointer !== null) return;
    joyPointer = e.pointerId;
    try { joyEl.setPointerCapture(e.pointerId); } catch (err) {}
    const r = joyEl.getBoundingClientRect();
    joyCx = r.left + r.width / 2; joyCy = r.top + r.height / 2;
    joyActive = true; updateJoy(e); sfx.unlock();
  });
  joyEl.addEventListener('pointermove', function (e) { if (e.pointerId === joyPointer) { e.preventDefault(); updateJoy(e); } });
  function endJoy(e) {
    if (e.pointerId !== joyPointer) return;
    joyPointer = null; joyActive = false; joyVec.x = 0; joyVec.y = 0;
    joyKnob.style.transform = 'translate(0px, 0px)';
  }
  joyEl.addEventListener('pointerup', endJoy);
  joyEl.addEventListener('pointercancel', endJoy);
  joyEl.addEventListener('lostpointercapture', endJoy);

  // Orbit kamera: target yaw kontinu + smoothing eksponensial + inertia.
  // Drag horizontal mouse/sentuh di canvas langsung memutar target; pinch dua
  // jari diabaikan; klik mouse tanpa geser tetap memicu mash.
  function perfNow() { return (window.performance && performance.now) ? performance.now() : Date.now(); }
  function changeCameraRotation(delta, persist) {
    if (delta) {
      cameraInertia = 0;
      cameraTarget = normAngle(cameraTarget + delta);
      markCameraDirty();
      if (screen !== 'game') fitCamera();
    }
    if (persist) flushCameraSave(0, true);
  }
  function rotateMap(direction) {
    changeCameraRotation(direction * CAM_ROT_STEP, true);
    sfx.click();
  }
  // Jumlah pointer aktif di canvas (untuk mendeteksi pinch dua jari).
  const cameraTouches = new Set();
  function cancelCameraDrag() {
    cameraPointer = null;
  }
  renderer.domElement.addEventListener('pointerdown', function (e) {
    if (screen !== 'game' && screen !== 'results') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    cameraTouches.add(e.pointerId);
    try { renderer.domElement.setPointerCapture(e.pointerId); } catch (err) {}
    if (cameraTouches.size === 1) {
      cameraPointer = {
        id: e.pointerId,
        pointerType: e.pointerType || 'mouse',
        lastX: e.clientX, lastY: e.clientY,
        startX: e.clientX, startY: e.clientY,
        moved: false,
        vel: 0,
        lastT: perfNow(),
        sens: CAM_DRAG_SENS * (e.pointerType === 'touch' || e.pointerType === 'pen' ? 1.15 : 1)
      };
      cameraInertia = 0;
    } else {
      // Dua jari atau lebih: pinch tidak mengubah kamera sama sekali.
      cancelCameraDrag();
      cameraInertia = 0;
    }
  });
  renderer.domElement.addEventListener('pointermove', function (e) {
    if (!cameraPointer || cameraPointer.id !== e.pointerId || cameraTouches.size !== 1) return;
    const dx = e.clientX - cameraPointer.lastX;
    const dy = e.clientY - cameraPointer.lastY;
    if (dx === 0 && dy === 0) return;
    cameraPointer.lastX = e.clientX;
    cameraPointer.lastY = e.clientY;
    if (!cameraPointer.moved &&
        Math.hypot(e.clientX - cameraPointer.startX, e.clientY - cameraPointer.startY) > 4) {
      cameraPointer.moved = true;
    }
    if (!cameraPointer.moved) return;
    const now = perfNow();
    const dtm = Math.max(0.008, Math.min(0.12, (now - cameraPointer.lastT) / 1000));
    // Geseran layar menentukan arah orbit yang terlihat: geser kanan memutar
    // tampilan ke kanan dan geser kiri ke kiri.
    const orbitDelta = -dx * cameraPointer.sens;
    const instVel = clamp(orbitDelta / dtm, -11, 11);
    cameraPointer.vel += (instVel - cameraPointer.vel) * 0.42;
    cameraPointer.lastT = now;
    cameraTarget = normAngle(cameraTarget + orbitDelta);
    markCameraDirty();
    if (screen !== 'game') fitCamera();
    e.preventDefault();
  });
  function endCameraPointer(e) {
    if (!cameraTouches.has(e.pointerId)) return;
    cameraTouches.delete(e.pointerId);
    const active = cameraPointer && cameraPointer.id === e.pointerId ? cameraPointer : null;
    if (!active) {
      if (cameraTouches.size === 0) cameraInertia = 0;
      return;
    }
    cameraPointer = null;
    if (e.type !== 'pointerup') return;
    if (active.pointerType === 'mouse' && !active.moved) {
      if (screen === 'game') { sfx.unlock(); doMash(); }
      return;
    }
    if (active.moved && cameraTouches.size === 0) {
      const idle = perfNow() - active.lastT;
      if (idle < 110) {
        const mult = active.pointerType === 'mouse' ? 0.58 : 0.72;
        cameraInertia = clamp(active.vel * mult, -CAM_INERTIA_MAX, CAM_INERTIA_MAX);
      }
    }
  }
  renderer.domElement.addEventListener('pointerup', endCameraPointer);
  renderer.domElement.addEventListener('pointercancel', endCameraPointer);
  renderer.domElement.addEventListener('lostpointercapture', endCameraPointer);

  mashBtn.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    if (screen !== 'game') return;
    sfx.unlock();
    if (humanHasAttachedBomb()) { doMash(); vibrate(14); }
    else doPush();
  });
  pushBtn = $('push-btn');
  [pushBtn, mashBtn].forEach(function (btn) {
    if (!btn) return;
    btn.addEventListener('click', function (e) { e.preventDefault(); doAction(); });
  });
  // ============================================================
  // BINDING UI
  // ============================================================
  function selectedLabel(list, value, fallback) {
    const found = list.find(function (item) { return item.id === value || item.hex === value; });
    return found ? found.label : fallback;
  }

  function updateCharacterSummary() {
    const gender = playerLook.gender === 'female' ? 'Perempuan' : 'Laki-laki';
    const faces = FACE_OPTIONS[playerLook.gender];
    const face = selectedLabel(faces, playerLook.faceShape, playerLook.gender === 'female' ? 'Oval' : 'Biasa');
    const hairs = HAIR_STYLE_OPTIONS[playerLook.gender] || HAIR_STYLE_OPTIONS.male;
    const hair = selectedLabel(hairs, playerLook.hairStyle, playerLook.gender === 'female' ? 'Panjang' : 'Pendek');
    const shirt = selectedLabel(SHIRT_OPTIONS, playerLook.shirtStyle, 'Hoodie');
    const shirtColor = selectedLabel(SHIRT_COLORS, playerLook.shirt, 'Biru');
    const skin = selectedLabel(SKIN_OPTIONS, playerLook.skin, 'Putih');
    const text = gender + ' · muka ' + face.toLowerCase() + ' · rambut ' + hair.toLowerCase() + ' · ' + shirt.toLowerCase() + ' ' + shirtColor.toLowerCase() + ' · kulit ' + skin.toLowerCase();
    const summary = $('custom-summary');
    const lobbySummary = $('lobby-character-summary');
    if (summary) summary.textContent = text;
    if (lobbySummary) lobbySummary.textContent = 'Karakter kamu: ' + text;
    const genderLabel = $('custom-gender-label');
    if (genderLabel) genderLabel.textContent = gender;
    const previewTitle = $('preview-title');
    if (previewTitle) previewTitle.textContent = gender + ' · Muka ' + face;
    const previewChip = $('preview-chip');
    if (previewChip) previewChip.textContent = shirt + ' · ' + shirtColor;
    const pfFace = $('pf-face');
    if (pfFace) pfFace.textContent = face;
    const pfHair = $('pf-hair');
    if (pfHair) pfHair.textContent = hair;
    const pfShirt = $('pf-shirt');
    if (pfShirt) pfShirt.textContent = shirt + ' · ' + shirtColor;
    const pfSkin = $('pf-skin');
    if (pfSkin) pfSkin.textContent = skin;
    const pfShirtSw = $('pf-shirt-sw');
    if (pfShirtSw) pfShirtSw.style.background = shirtCss(playerLook.shirt);
    const skinOpt = SKIN_OPTIONS.find(function (item) { return item.hex === playerLook.skin; });
    const pfSkinSw = $('pf-skin-sw');
    if (pfSkinSw) pfSkinSw.style.background = skinOpt ? skinOpt.css : '#ffe0c2';
  }

  function renderCharacterCustomizer() {
    const genderWrap = $('custom-gender-options');
    const faceWrap = $('custom-face-options');
    const hairWrap = $('custom-hair-options');
    const shirtWrap = $('custom-shirt-options');
    const shirtColorWrap = $('custom-shirt-colors');
    const skinWrap = $('custom-skin-colors');
    if (!genderWrap || !faceWrap || !hairWrap || !shirtWrap || !shirtColorWrap || !skinWrap) return;
    function choiceButton(label, active, onClick, className, title) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = (className || 'choice-btn') + (active ? ' active' : '');
      button.textContent = label;
      if (title) { button.title = title; button.setAttribute('aria-label', title); }
      button.addEventListener('click', function () { sfx.click(); onClick(); });
      return button;
    }
    genderWrap.innerHTML = '';
    [['male', 'Laki-laki'], ['female', 'Perempuan']].forEach(function (item) {
      genderWrap.appendChild(choiceButton(item[1], playerLook.gender === item[0], function () {
        playerLook.gender = item[0];
        const allowed = FACE_OPTIONS[playerLook.gender];
        if (!allowed.some(function (face) { return face.id === playerLook.faceShape; })) playerLook.faceShape = allowed[0].id;
        const allowedHair = HAIR_STYLE_OPTIONS[playerLook.gender];
        if (!allowedHair.some(function (hair) { return hair.id === playerLook.hairStyle; })) playerLook.hairStyle = defaultHairStyle(playerLook.gender);
        if (playerLook.gender === 'female' && playerLook.shirtStyle === 'hoodie') playerLook.shirtStyle = 'jacket';
        savePlayerLook(); refreshPlayerAvatar(); renderCharacterCustomizer();
      }));
    });
    faceWrap.innerHTML = '';
    FACE_OPTIONS[playerLook.gender].forEach(function (item) {
      faceWrap.appendChild(choiceButton(item.label, playerLook.faceShape === item.id, function () {
        playerLook.faceShape = item.id; savePlayerLook(); refreshPlayerAvatar(); renderCharacterCustomizer();
      }));
    });
    hairWrap.innerHTML = '';
    HAIR_STYLE_OPTIONS[playerLook.gender].forEach(function (item) {
      hairWrap.appendChild(choiceButton(item.label, playerLook.hairStyle === item.id, function () {
        playerLook.hairStyle = item.id; savePlayerLook(); refreshPlayerAvatar(); renderCharacterCustomizer();
      }));
    });
    shirtWrap.innerHTML = '';
    SHIRT_OPTIONS.forEach(function (item) {
      shirtWrap.appendChild(choiceButton(item.label, playerLook.shirtStyle === item.id, function () {
        playerLook.shirtStyle = item.id; savePlayerLook(); refreshPlayerAvatar(); renderCharacterCustomizer();
      }));
    });
    shirtColorWrap.innerHTML = '';
    SHIRT_COLORS.forEach(function (item) {
      shirtColorWrap.appendChild(choiceButton('', playerLook.shirt === item.hex, function () {
        playerLook.shirt = item.hex; savePlayerLook(); refreshPlayerAvatar(); renderCharacterCustomizer();
      }, 'color-btn', item.label));
      shirtColorWrap.lastChild.style.background = item.css;
    });
    skinWrap.innerHTML = '';
    SKIN_OPTIONS.forEach(function (item) {
      skinWrap.appendChild(choiceButton('', playerLook.skin === item.hex, function () {
        playerLook.skin = item.hex; savePlayerLook(); refreshPlayerAvatar(); renderCharacterCustomizer();
      }, 'color-btn', item.label));
      skinWrap.lastChild.style.background = item.css;
    });
    updateCharacterSummary();
  }

  function setupCharacterCustomizer() {
    renderCharacterCustomizer();
    initCharacterPreview();
    updateCharacterSummary();
  }

  function renderArenaCustomizer() {
    const themeWrap = $('arena-theme-options');
    const weatherWrap = $('arena-weather-options');
    if (!themeWrap || !weatherWrap) return;
    function optionButton(label, active, onClick) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'choice-btn' + (active ? ' active' : '');
      button.textContent = label;
      button.addEventListener('click', function () { sfx.click(); onClick(); });
      return button;
    }
    themeWrap.innerHTML = '';
    ARENA_THEME_OPTIONS.forEach(function (item) {
      themeWrap.appendChild(optionButton(item.label, arenaLook.theme === item.id, function () {
        arenaLook.theme = item.id; saveArenaLook(); applyArenaTheme(); renderArenaCustomizer();
      }));
    });
    weatherWrap.innerHTML = '';
    ARENA_WEATHER_OPTIONS.forEach(function (item) {
      weatherWrap.appendChild(optionButton(item.label, arenaLook.weather === item.id, function () {
        arenaLook.weather = item.id; saveArenaLook(); applyArenaTheme(); renderArenaCustomizer();
      }));
    });
    updateArenaSummary();
  }

  function setupArenaCustomizer() {
    renderArenaCustomizer();
    applyArenaTheme();
  }

  function bindUi() {
    const inpName = $('inp-name'), inpCode = $('inp-code');
    setupCharacterCustomizer();
    setupArenaCustomizer();
    let saved = '';
    try { saved = localStorage.getItem('sba_name') || ''; } catch (e) {}
    if (params.get('name')) inpName.value = params.get('name');
    else if (saved) inpName.value = saved;
    inpName.addEventListener('input', function () {
      try { localStorage.setItem('sba_name', inpName.value.trim().slice(0, 14)); } catch (e) {}
    });
    inpCode.addEventListener('input', function () {
      inpCode.value = inpCode.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    });

    function getName() {
      const raw = inpName.value.trim();
      if (!raw) {
        inpName.classList.remove('shake'); void inpName.offsetWidth; inpName.classList.add('shake');
        toast('Isi nickname dulu ya!', 'warn', 1800); inpName.focus(); return null;
      }
      const nm = GL.sanitizeName(raw);
      inpName.value = nm;
      try { localStorage.setItem('sba_name', nm); } catch (e) {}
      return nm;
    }
    function createRoom() {
      sfx.unlock(); sfx.click();
      const nm = getName(); if (!nm) return;
      playerName = nm;
      connectRoom(GL.randomRoomCode((Date.now() ^ ((Math.random() * 0xffffffff) >>> 0)) >>> 0), true, playerName);
    }
    function startSolo() {
      sfx.unlock(); sfx.click();
      const nm = getName(); if (!nm) return;
      playerName = nm;
      const selected = parseInt($('bot-count').value, 10);
      gameBotCount = isFinite(selected) ? clamp(selected, 1, 49) : 9;
      roomCode = 'SOLO' + String(gameBotCount).padStart(2, '0');
      startGame();
    }
    function joinRoom() {
      sfx.unlock(); sfx.click();
      const nm = getName(); if (!nm) return;
      const code = inpCode.value.trim().toUpperCase();
      if (!/^[A-Z0-9]{6}$/.test(code)) {
        inpCode.classList.remove('shake'); void inpCode.offsetWidth; inpCode.classList.add('shake');
        toast('Kode room harus 6 karakter (huruf/angka).', 'warn', 2000); inpCode.focus(); return;
      }
      playerName = nm;
      toast('Mencari host room ' + code + '…', '', 1800);
      connectRoom(code, false, playerName);
    }
    $('btn-create').addEventListener('click', startSolo);
    $('btn-invite').addEventListener('click', createRoom);
    $('btn-join').addEventListener('click', joinRoom);
    inpName.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); startSolo(); } });
    inpCode.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); joinRoom(); } });

    $('btn-copy-code').addEventListener('click', function () { sfx.click(); copyText(roomCode, 'Kode room disalin: ' + roomCode); });
    $('btn-share-code').addEventListener('click', function () { sfx.click(); shareCode(); });
    $('btn-leave-lobby').addEventListener('click', function () { sfx.click(); enterMenu(); });
    $('btn-start').addEventListener('click', function () {
      if (!lobbyReady || screen !== 'lobby') return;
      sfx.click(); startRoomGame();
    });
    $('btn-spec-watch').addEventListener('click', function () { sfx.click(); startSpectating(); });
    $('btn-again').addEventListener('click', function () { if (screen === 'results') { sfx.click(); startGame(); } });
    $('btn-share-result').addEventListener('click', function () { sfx.click(); copyText(buildResultText(), 'Hasil ronde disalin!'); });
    $('btn-menu').addEventListener('click', function () { sfx.click(); enterMenu(); });
    $('btn-sound').addEventListener('click', function () {
      const m = sfx.toggle();
      $('btn-sound').innerHTML = m ? '&#128263;' : '&#128266;';
      $('btn-sound').title = m ? 'Suara mati' : 'Suara nyala';
    });
    $('btn-quit').addEventListener('click', function () { sfx.click(); enterMenu(); });
    $('btn-rotate-left').addEventListener('click', function () { rotateMap(-1); });
    $('btn-rotate-right').addEventListener('click', function () { rotateMap(1); });
  }

  // ============================================================
  // LOOP UTAMA + DEBUG
  // ============================================================
  let acc = 0, lastTs = 0;
  let lowLastRender = 0;
  let debugAttachAt = 2.2;

  function debugAttachTick() {
    if (debugMode !== 'attach' || debugAttachDone || !sim || sim.phase !== 'playing') return;
    if (sim.elapsed < debugAttachAt) return;
    debugAttachDone = true;
    const human = sim.players[0];
    if (!human.alive || human.attachedBombId >= 0) return;
    const b = sim.bombs[0];
    if (b.state === 'attached' && b.targetId !== 0) {
      const old = sim.players[b.targetId];
      if (old) { old.attachedBombId = -1; old.mash = 0; }
    }
    b.state = 'hunt'; b.targetId = 0; b.nextThink = sim.time + 30; b.field = null; b.fieldTarget = -1;
    b.x = human.x + 1.4; b.z = human.z + 0.4; b.yaw = 0;
  }

  function frame(ts) {
    requestAnimationFrame(frame);
    const now = ts / 1000;
    let dt = lastTs ? now - lastTs : 0.016;
    lastTs = now;
    if (!(dt > 0)) dt = 0.016;
    if (dt > 0.1) dt = 0.1;
    const t = now;

    updateCameraOrbit(dt, screen === 'game');
    if (screen === 'game' && sim) {
      readInput();
      if (sim.phase !== 'ended' && !manualClock && !document.hidden) {
        acc += dt * fastFactor;
        const maxSteps = 6 * Math.max(1, Math.ceil(fastFactor));
        let steps = 0;
        while (acc >= STEP && steps < maxSteps) {
          if (sim.phase === 'playing') { debugAttachTick(); sim.setInput(input.x, input.z); }
          sim.step(STEP);
          flushEvents();
          acc -= STEP; steps++;
          if (sim.phase === 'ended') { acc = 0; break; }
        }
        if (steps >= maxSteps && acc > STEP * 4) acc = 0;
      }
      updateCountdownUI();
      if (!pendingResults) updateGameHud();
      if (pendingResults && ts >= resultsAt) showResults();
    }

    if (testNoRender || document.hidden) return;
    // Batasi render pada perangkat ringan; simulasi dan input tetap memakai timestep 60 Hz.
    if (lowGfx) {
      if (ts - lowLastRender < 32) return;
      lowLastRender = ts;
    }

    const activeSim = (screen === 'game' || screen === 'results') ? sim : null;
    syncAvatars(dt, t, activeSim);
    syncBombs(dt, t, activeSim);
    syncBoundary(dt, t, activeSim);
    syncHighlight(t, activeSim);
    updateFx(dt);
    updateArenaAmbient(t);
    updateArenaDecor(t);
    updateFootsteps(dt, activeSim);
    renderFrame(dt, t);
    if (screen === 'menu') updateCharacterPreview(dt, t);
  }

  function init() {
    bindUi();
    enterMenu();
    const sp = parseFloat(params.get('speed'));
    if (isFinite(sp) && sp > 1) fastFactor = Math.min(240, sp);
    debugMode = params.get('debug') || '';
    if (params.get('autostart') === '1') {
      playerName = GL.sanitizeName(params.get('name') || $('inp-name').value || 'Raka');
      $('inp-name').value = $('inp-name').value || playerName;
      const codeParam = (params.get('code') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      roomCode = codeParam.length === 6 ? codeParam : GL.randomRoomCode((Date.now() ^ 0x51ed270b) >>> 0);
      const seedN = parseInt(params.get('seed'), 10);
      startGame(isFinite(seedN) ? seedN : undefined);
    }
    requestAnimationFrame(frame);

    window.__arena = {
      get screen() { return screen; },
      get sim() { return sim; },
      get arenaLook() { return { theme: arenaLook.theme, weather: arenaLook.weather }; },
      get roomCode() { return roomCode; },
      get playerName() { return playerName; },
      get touch() { return document.documentElement.classList.contains('touch'); },
      start: function (opts) {
        opts = opts || {};
        playerName = GL.sanitizeName(opts.name || playerName || 'Raka');
        roomCode = (opts.code || roomCode || GL.randomRoomCode(Date.now())).toUpperCase();
        if (opts.debug) debugMode = opts.debug;
        startGame(opts.seed);
        return sim;
      },
      menu: enterMenu,
      mash: doMash,
      push: doPush,
      avatarFall: function (idx) {
        const a = avatars[idx];
        return a ? { fall: a.userData.anim.fall, rotX: a.userData.rig.rotation.x, rotZ: a.userData.rig.rotation.z, y: a.userData.rig.position.y } : null;
      },
      attachNow: function () { debugMode = 'attach'; debugAttachAt = -1; debugAttachDone = false; debugAttachTick(); },
      get camera() { return { rotation: cameraRotation, target: cameraTarget, inertia: cameraInertia, fov: tpCam.fov }; },
      rotate: rotateMap,
      orbit: function (dt, allowKeys) {
        updateCameraOrbit(dt, allowKeys !== false);
        fitCamera();
        return { rotation: cameraRotation, target: cameraTarget, inertia: cameraInertia, fov: tpCam.fov };
      },
      setRotation: function (rot) {
        cameraRotation = cameraTarget = normAngle(rot || 0);
        cameraInertia = 0; cameraPointer = null; cameraTouches.clear();
        flushCameraSave(0, true); fitCamera();
      },
      step: function (n) {
        if (!sim) return;
        for (let i = 0; i < (n || 1); i++) {
          updateCameraOrbit(STEP, true);
          readInput();
          if (sim.phase === 'playing') { debugAttachTick(); sim.setInput(input.x, input.z); }
          sim.step(STEP);
          flushEvents();
          if (sim.phase === 'ended') break;
        }
        updateGameHud();
        updateCountdownUI();
      }
    };
  }

  init();
})();
