/* Spider Bomb Arena — pure game logic (tanpa dependensi rendering).
   UMD: bisa di-require di Node untuk test, atau dimuat via <script> di browser (window.GameLogic).

   Mengimplementasikan core loop PRD v0.2:
   - 50 pemain (1 manusia + 49 bot) di arena 120x120 dengan rintangan tambahan
   - 2 Bom Laba-laba mengevaluasi ulang pemain bebas terdekat di seluruh arena (BFS flow field + wall collision)
   - Attach -> fuse 5.0 dtk; setiap berhasil dilepas, fuse attach berikutnya turun 0.5 dtk (floor 1.0)
   - Mash untuk lepas (12 tap, min interval 60 ms); setelah lepas bom cooldown 1.5 dtk
    - Ledakan -> eliminasi; arena menyusut 2% setiap 5 eliminasi (min 40%)
   - Ronde maks 5 menit -> sudden death (fuse 0.9 dtk, bom lebih cepat, arena menyusut)
   - Pemenang = pemain terakhir yang bertahan
*/
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GameLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const CFG = {
    ARENA: 120,
    ARENA_HALF: 60,
    WALL_H: 3,

    PLAYER_SPEED: 10.8,
    PLAYER_ACCEL: 40,
    PLAYER_BRAKE: 50,
    PLAYER_RADIUS: 1.05,

    BOT_MIN_SPEED: 0.90,          // pengali PLAYER_SPEED (bot lebih lambat sedikit dari pemain)
    BOT_MAX_SPEED: 0.985,

    BOMB_COUNT: 2,
    BOMB_SPEED: 11.2,             // bom sedikit lebih cepat dari pemain agar bisa mengejar target
    BOMB_SPEED_STEP: 0.5,         // kenaikan setelah berhasil dilepas
    BOMB_MAX_SPEED_BONUS: 2.0,    // maksimum PLAYER_SPEED + 2
    BOMB_ACCEL: 32,
    BOMB_THROW_DISTANCE: 1.8,
    BOMB_THROW_DURATION: 0.24,
    BOMB_THROW_HEIGHT: 1.15,
    BOMB_RADIUS: 1.90,
    BOMB_ATTACH_DIST: 2.55,
    BOMB_ATTACH_OFFSET: 1.62,     // posisi bom saat menempel (menempel di punggung/dada)
    BOMB_THINK_INTERVAL: 0.05,    // pilih ulang target terdekat 20 kali per detik
    BOMB_START_DELAY: 0.6,        // jeda sebelum mulai memburu setelah "MULAI"

    FUSE_START: 5.0,
    FUSE_DECAY: 0.5,              // berkurang setiap berhasil detach
    FUSE_MIN: 1.0,
    ATTACH_COOLDOWN: 1.5,         // cooldown bom setelah dilepas
    DETACH_MASH: 12,              // jumlah mash untuk lepas
    MASH_MIN_INTERVAL: 0.06,      // anti auto-clicker (min 60 ms antar tap)

    SHRINK_PER_ELIM: 0.02,        // 2% ukuran awal tiap tahap
    SHRINK_EVERY_ELIMS: 5,
    SHRINK_MIN_FACTOR: 0.40,      // min 40% ukuran awal

    ROUND_TIME: 300,              // 5 menit
    COUNTDOWN: 3.0,
    RESPAWN_DELAY: 0.7,
    RESPAWN_COOLDOWN: 0.8,

    SUDDEN_FUSE: 0.9,
    SUDDEN_SPEED_MULT: 1.6,
    SUDDEN_SHRINK_PER_SEC: 0.9,

    MAX_PLAYERS: 50,
    BOT_COUNT: 49
  };

  // Rintangan interior arena 120x120. Semua tetap berada di dalam batas +/-60.
  const FRAGS = [
    [-40, -36, 28, 3.2], [28, -40, 3.2, 24], [-16, -16, 20, 3.2],
    [36, -12, 3.2, 28], [0, 0, 3.2, 32], [-48.8, 10, 3.2, 28],
    [16, 20, 24, 3.2], [-28, 36, 24, 3.2], [48, 32, 24, 3.2],
    [-8, 49, 3.2, 22], [49, -48, 22, 3.2], [-51.4, -12, 17.2, 3.2],
    [-42, -10, 3.2, 18], [-30, -50, 24, 3.2], [-4, -38, 18, 3.2],
    [20, -30, 3.2, 18], [44.5, -24, 21, 3.2], [-49.5, 24, 21, 3.2],
    [-34, 52, 18, 15.2], [6, 38, 3.2, 18], [30, 48, 22, 3.2],
    [58.2, 12, 3.2, 20], [47, 4, 24, 3.2], [-10.7, 8, 19.4, 3.2],
    [8, -4, 3.2, 18], [-22, 4, 3.2, 16], [20, 12, 3.2, 16]
  ];

  // Titik spawn berada di lorong terbuka dan punya clearance untuk seluruh badan bom.
  const BOMB_SPAWNS = [{ x: 0, z: -50 }, { x: 0, z: 50 }]; // fallback posisi spawn

  const BOT_NAMES = [
    'Budi', 'Siti', 'Rizky', 'Andi', 'Dewi', 'Joko', 'Agus', 'Rina', 'Tono', 'Wati',
    'Bayu', 'Nina', 'Fajar', 'Lia', 'Dimas', 'Tari', 'Yoga', 'Sari', 'Eko', 'Ayu',
    'Bima', 'Citra', 'Doni', 'Fitri', 'Galih', 'Hana', 'Ilham', 'Intan', 'Jaya', 'Kiki',
    'Lutfi', 'Maya', 'Naufal', 'Okta', 'Putra', 'Qori', 'Raka', 'Salsa', 'Tegar', 'Umi',
    'Vino', 'Wulan', 'Yudi', 'Zaki', 'Asep', 'Dinda', 'Farhan', 'Gita', 'Hendra', 'Indah',
    'Jihan', 'Kevin', 'Lestari', 'Mamat', 'Nadia', 'Oscar', 'Pandu', 'Satria', 'Taufik', 'Utari',
    'Vega', 'Wahyu', 'Yuni', 'Bagas', 'Cinta', 'Danu', 'Elin', 'Gilang'
  ];

  // ---------------- utility ----------------
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function hashString(str) {
    let h = 2166136261 >>> 0;
    str = String(str == null ? '' : str);
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function angleLerp(from, to, t) {
    let d = (to - from) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return from + d * Math.min(1, t);
  }

  function sanitizeName(name) {
    let s = String(name == null ? '' : name).replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim();
    if (!s) s = 'Pemain';
    if (s.length > 14) s = s.slice(0, 14).trim();
    return s;
  }

  function pickBotNames(seed, count) {
    const rng = mulberry32((seed ^ 0x9e3779b9) >>> 0);
    const pool = BOT_NAMES.slice();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
    }
    const out = [];
    for (let i = 0; i < count; i++) {
      const base = pool[i % pool.length];
      out.push(i < pool.length ? base : base + ' ' + (Math.floor(i / pool.length) + 1));
    }
    return out;
  }

  function randomRoomCode(seed) {
    const rng = mulberry32((seed != null ? seed : (Date.now() ^ 0x51ed270b)) >>> 0);
    const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // tanpa 0/O/1/I biar tidak ambigu
    let s = '';
    for (let i = 0; i < 6; i++) s += abc[Math.floor(rng() * abc.length)];
    return s;
  }

  // ---------------- collision helpers ----------------
  const ALL_WALL_IDS = FRAGS.map(function (_, i) { return i; });

  function hitsWallPoint(x, z, margin, ids) {
    const list = ids || ALL_WALL_IDS;
    for (let k = 0; k < list.length; k++) {
      const f = FRAGS[list[k]];
      if (Math.abs(x - f[0]) < f[2] * 0.5 + margin && Math.abs(z - f[1]) < f[3] * 0.5 + margin) return true;
    }
    return false;
  }

  // dorong lingkaran (x,z,r) keluar dari semua AABB tembok aktif; return [x,z]
  function pushOutWalls(x, z, r, ids) {
    const list = ids || ALL_WALL_IDS;
    for (let pass = 0; pass < 6; pass++) {
      for (let k = 0; k < list.length; k++) {
        const f = FRAGS[list[k]];
        const hw = f[2] * 0.5, hd = f[3] * 0.5;
        const cx = clamp(x, f[0] - hw, f[0] + hw);
        const cz = clamp(z, f[1] - hd, f[1] + hd);
        let dx = x - cx, dz = z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 < r * r) {
          if (d2 > 1e-9) {
            const d = Math.sqrt(d2);
            const push = r - d;
            x += (dx / d) * push;
            z += (dz / d) * push;
          } else {
            // pusat berada di dalam kotak: dorong ke sisi terdekat
            const left = x - (f[0] - hw), right = (f[0] + hw) - x;
            const up = z - (f[1] - hd), down = (f[1] + hd) - z;
            const m = Math.min(left, right, up, down);
            if (m === left) x = f[0] - hw - r;
            else if (m === right) x = f[0] + hw + r;
            else if (m === up) z = f[1] - hd - r;
            else z = f[1] + hd + r;
          }
        }
      }
    }
    return [x, z];
  }

  // Gerakkan entity bertahap agar satu langkah tidak bisa melompati tembok tipis.
  // return { movedX, movedZ }
  function moveEntity(sim, ent, dx, dz, radius) {
    const ox = ent.x, oz = ent.z;
    const lim = Math.max(2, sim.halfSize - radius);
    const distance = Math.hypot(dx, dz);
    const steps = Math.max(1, Math.ceil(distance / Math.max(0.18, radius * 0.42)));
    const stepX = dx / steps, stepZ = dz / steps;
    for (let i = 0; i < steps; i++) {
      let nx = clamp(ent.x + stepX, -lim, lim);
      let nz = clamp(ent.z + stepZ, -lim, lim);
      const pushed = pushOutWalls(nx, nz, radius, sim.wallIds);
      nx = clamp(pushed[0], -lim, lim);
      nz = clamp(pushed[1], -lim, lim);
      ent.x = nx; ent.z = nz;
    }
    return { movedX: ent.x - ox, movedZ: ent.z - oz };
  }

  function pointBlocked(sim, x, z, radius) {
    if (Math.abs(x) > sim.halfSize - radius || Math.abs(z) > sim.halfSize - radius) return true;
    return hitsWallPoint(x, z, radius, sim.wallIds);
  }

  // ---------------- grid / flow field untuk bom ----------------
  const GRID_N = 80;
  const GRID_CELL = CFG.ARENA / GRID_N; // 1.5 unit navigation cells

  function cellCenter(g) { return -CFG.ARENA_HALF + (g + 0.5) * GRID_CELL; }
  function toCell(v) { return clamp(Math.floor((v + CFG.ARENA_HALF) / GRID_CELL), 0, GRID_N - 1); }

  function gridBlocked(half, ids, x, z, margin) {
    if (Math.abs(x) > half - margin || Math.abs(z) > half - margin) return true;
    return hitsWallPoint(x, z, margin, ids);
  }

  // BFS dari sel target → Int16Array jarak (langkah) ke target, -1 = tidak terjangkau
  function computeField(half, ids, tx, tz, margin, out) {
    const dist = out || new Int16Array(GRID_N * GRID_N);
    dist.fill(-1);
    const queue = computeField._queue || (computeField._queue = new Int32Array(GRID_N * GRID_N));
    let sx = toCell(tx), sz = toCell(tz);

    if (gridBlocked(half, ids, cellCenter(sx), cellCenter(sz), margin)) {
      let found = false;
      for (let r = 1; r <= 8 && !found; r++) {
        for (let dz = -r; dz <= r && !found; dz++) {
          for (let dx = -r; dx <= r && !found; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
            const nx = sx + dx, nz = sz + dz;
            if (nx < 0 || nz < 0 || nx >= GRID_N || nz >= GRID_N) continue;
            if (!gridBlocked(half, ids, cellCenter(nx), cellCenter(nz), margin)) {
              sx = nx; sz = nz; found = true;
            }
          }
        }
      }
      if (!found) return dist;
    }

    let head = 0, tail = 0;
    const start = sz * GRID_N + sx;
    dist[start] = 0;
    queue[tail++] = start;
    while (head < tail) {
      const idx = queue[head++];
      const cx = idx % GRID_N, cz = (idx - cx) / GRID_N;
      const nd = dist[idx] + 1;
      // 4 tetangga
      if (cx + 1 < GRID_N) {
        const ni = idx + 1;
        if (dist[ni] === -1 && !gridBlocked(half, ids, cellCenter(cx + 1), cellCenter(cz), margin)) { dist[ni] = nd; queue[tail++] = ni; }
      }
      if (cx - 1 >= 0) {
        const ni = idx - 1;
        if (dist[ni] === -1 && !gridBlocked(half, ids, cellCenter(cx - 1), cellCenter(cz), margin)) { dist[ni] = nd; queue[tail++] = ni; }
      }
      if (cz + 1 < GRID_N) {
        const ni = idx + GRID_N;
        if (dist[ni] === -1 && !gridBlocked(half, ids, cellCenter(cx), cellCenter(cz + 1), margin)) { dist[ni] = nd; queue[tail++] = ni; }
      }
      if (cz - 1 >= 0) {
        const ni = idx - GRID_N;
        if (dist[ni] === -1 && !gridBlocked(half, ids, cellCenter(cx), cellCenter(cz - 1), margin)) { dist[ni] = nd; queue[tail++] = ni; }
      }
    }
    return dist;
  }

  function losClear(sim, x0, z0, x1, z1, margin) {
    const dx = x1 - x0, dz = z1 - z0;
    const d = Math.hypot(dx, dz);
    if (d < 1e-6) return true;
    const steps = Math.max(1, Math.ceil(d / 0.45));
    const lim = sim.halfSize - margin;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const x = x0 + dx * t, z = z0 + dz * t;
      if (Math.abs(x) > lim || Math.abs(z) > lim) return false;
      if (hitsWallPoint(x, z, margin, sim.wallIds)) return false;
    }
    return true;
  }

  // ---------------- simulasi ----------------
  function createSim(options) {
    options = options || {};
    const cfg = Object.assign({}, CFG, options.cfg || {});
    const seed = (options.seed != null ? options.seed : 1) >>> 0;
    const rosterSeed = (options.rosterSeed != null ? options.rosterSeed : seed) >>> 0;
    const rng = mulberry32((seed ^ 0x2545f491) >>> 0);
    const total = clamp(1 + (options.botCount != null ? options.botCount : cfg.BOT_COUNT), 2, cfg.MAX_PLAYERS);
    const humanName = sanitizeName(options.playerName || 'Kamu');
    const botNames = pickBotNames(rosterSeed, total - 1);
    const selectedLook = options.playerLook || {};
    const humanLook = {
      female: selectedLook.gender === 'female' || selectedLook.female === true,
      shirt: selectedLook.shirt != null ? selectedLook.shirt : 0x4fc3f7,
      shirtStyle: selectedLook.shirtStyle || 'hoodie',
      skin: selectedLook.skin != null ? selectedLook.skin : 0xffd7ae,
      faceShape: selectedLook.faceShape || 'normal',
      hairStyle: selectedLook.hairStyle || ((selectedLook.gender === 'female' || selectedLook.female === true) ? 'long' : 'short'),
      pants: selectedLook.pants != null ? selectedLook.pants : 0x2b3145,
      hair: selectedLook.hair != null ? selectedLook.hair : 0x2b2118
    };

    const sim = {
      cfg: cfg,
      seed: seed,
      rng: rng,
      time: 0,
      elapsed: 0,
      phase: 'countdown',          // countdown | playing | ended
      countdown: cfg.COUNTDOWN,
      totalPlayers: total,
      aliveCount: total,
      players: [],
      bombs: [],
      events: [],
      humanId: 0,
      humanAlive: true,
      eliminations: 0,
      eliminationOrder: [],
      baseHalf: cfg.ARENA_HALF,
      halfSize: cfg.ARENA_HALF,
      wallIds: ALL_WALL_IDS.slice(),
      bombSpawns: [],
      extraShrink: 0,
      suddenDeath: false,
      winnerId: -1,
      timeLeft: cfg.ROUND_TIME,
      lastMashAt: -999,
      inputX: 0,
      inputZ: 0,
      stats: { attaches: 0, detaches: 0, explosions: 0, humanMashes: 0, humanDetaches: 0 }
    };

    // ---------- spawn pemain ----------
    const placed = [];
    const bombSpawns = [];
    const bombSpawnRange = Math.max(3, cfg.ARENA_HALF - cfg.BOMB_RADIUS - 3);
    for (let b = 0; b < cfg.BOMB_COUNT; b++) {
      let spawn = null;
      for (let attempt = 0; attempt < 500; attempt++) {
        const x = (rng() * 2 - 1) * bombSpawnRange;
        const z = (rng() * 2 - 1) * bombSpawnRange;
        if (hitsWallPoint(x, z, cfg.BOMB_RADIUS + 0.35)) continue;
        if (bombSpawns.some(function (other) { return Math.hypot(x - other.x, z - other.z) < 28; })) continue;
        spawn = { x: x, z: z };
        break;
      }
      if (!spawn) spawn = BOMB_SPAWNS[b % BOMB_SPAWNS.length];
      bombSpawns.push(spawn);
    }
    sim.bombSpawns = bombSpawns.map(function (sp) { return { x: sp.x, z: sp.z }; });
    let tries = 0;
    while (placed.length < total && tries < 40000) {
      tries++;
      const x = (rng() - 0.5) * (cfg.ARENA - 6);
      const z = (rng() - 0.5) * (cfg.ARENA - 6);
      if (hitsWallPoint(x, z, 1.7)) continue;
      let ok = true;
      for (let i = 0; i < bombSpawns.length; i++) {
        if (Math.hypot(x - bombSpawns[i].x, z - bombSpawns[i].z) < 5.0) { ok = false; break; }
      }
      if (!ok) continue;
      for (let i = 0; i < placed.length; i++) {
        if (Math.hypot(x - placed[i].x, z - placed[i].z) < 2.6) { ok = false; break; }
      }
      if (!ok) continue;
      placed.push({ x: x, z: z });
    }
    // fallback kalau kuantitas tidak tercapai (hampir mustahil)
    while (placed.length < total) placed.push({ x: 0, z: 0 });

    for (let i = 0; i < total; i++) {
      const isHuman = i === 0;
      const p = {
        id: i,
        name: isHuman ? humanName : botNames[i - 1],
        isHuman: isHuman,
        alive: true,
        rank: 0,
        x: placed[i].x,
        z: placed[i].z,
        vx: 0, vz: 0,
        yaw: rng() * Math.PI * 2,
        speed: isHuman ? cfg.PLAYER_SPEED : cfg.PLAYER_SPEED * (cfg.BOT_MIN_SPEED + rng() * (cfg.BOT_MAX_SPEED - cfg.BOT_MIN_SPEED)),
        // look (dipakai renderer; deterministik per id)
        look: isHuman ? humanLook : {
          female: i % 2 === 1,
          shirt: [0x4fc3f7, 0xffd54f, 0x81c784, 0xf06292, 0xba68c8, 0xff8a65, 0x4db6ac, 0xfff176][i % 8],
          shirtStyle: i % 3 === 0 ? 'hoodie' : (i % 3 === 1 ? 'jacket' : 'tee'),
          pants: [0x2b3145, 0x3a2f3f, 0x2f3b34, 0x3a2f2f, 0x33415c][(i * 3 + 1) % 5],
          skin: [0xffd7ae, 0xf1c27d, 0xe0a370, 0xc68642, 0x8d5524][(i * 2) % 5],
          faceShape: i % 2 === 1 ? ['round', 'oval', 'beautiful'][i % 3] : ['strong', 'normal', 'ugly', 'handsome'][i % 4],
          hairStyle: (i % 2 === 1 ? ['long', 'ponytail', 'bob', 'bondol'] : ['short', 'spiky', 'fringe', 'bondol'])[Math.floor(i / 2) % 4],
          hair: [0x2b2118, 0x3a2418, 0x1c1713, 0x4a3524, 0x5b4636][(i * 3) % 5]
        },
        // bot
        mashInterval: 0.07 + rng() * 0.15,
        nextMashAt: 0,
        fearRadius: 10 + rng() * 8,
        wpX: placed[i].x, wpZ: placed[i].z,
        nextWpAt: 0,
        stuckT: 0,
        idleTime: 0,
        fleeTime: 0,
        wanderAngle: rng() * Math.PI * 2,
        // attach
        attachedBombId: -1,
        mash: 0,
        knockdownT: 0,
        knockdownDuration: 0,
        knockdownDirX: 0,
        knockdownDirZ: 1,
        pushVX: 0,
        pushVZ: 0,
        deathX: 0, deathZ: 0
      };
      sim.players.push(p);
    }

    // ---------- bombs ----------
    for (let b = 0; b < cfg.BOMB_COUNT; b++) {
      const sp = bombSpawns[b % bombSpawns.length];
      sim.bombs.push({
        id: b,
        x: sp.x, z: sp.z,
        yaw: rng() * Math.PI * 2,
        state: 'idle',             // idle | hunt | attached | cooldown | respawn
        fuse: cfg.FUSE_START,
        fuseMax: cfg.FUSE_START,
        nextFuse: cfg.FUSE_START,
        speed: cfg.BOMB_SPEED,
        attachCount: 0,
        targetId: -1,
        cooldown: 0,
        timer: 0,
        nextThink: 0,
        field: null,
        fieldTarget: -1,
        fieldN: -1,
        nextFieldAt: 0,
        stuckT: 0,
        led: '',
        vx: 0, vz: 0,
        launchT: 0, launchX: 0, launchZ: 0,
        launchDirX: 0, launchDirZ: 0, launchHeight: 0
      });
    }

    // ---------- helper internal ----------
    function recalcHalfSize() {
      const cfgL = sim.cfg;
      const shrinkSteps = Math.floor(sim.eliminations / cfgL.SHRINK_EVERY_ELIMS);
      const byElim = sim.baseHalf * (1 - cfgL.SHRINK_PER_ELIM * shrinkSteps);
      sim.halfSize = Math.max(sim.baseHalf * cfgL.SHRINK_MIN_FACTOR, byElim - sim.extraShrink);
      // tembok yang terpotong/berada di luar batas arena ikut runtuh,
      // supaya tidak ada kantong sempit yang tak bisa dimasuki bom (anti-stalemate).
      const next = [];
      // Sisa celah antara ujung tembok dan batas arena harus cukup lebar untuk
      // badan bom, supaya tidak terbentuk kantong yang mustahil dijangkau.
      const edgePad = cfgL.BOMB_RADIUS + 2.2;
      for (let i = 0; i < FRAGS.length; i++) {
        const f = FRAGS[i];
        if (Math.abs(f[0]) + f[2] * 0.5 <= sim.halfSize - edgePad &&
            Math.abs(f[1]) + f[3] * 0.5 <= sim.halfSize - edgePad) {
          next.push(i);
        }
      }
      if (next.length !== sim.wallIds.length) {
        const removed = [];
        for (let i = 0; i < sim.wallIds.length; i++) {
          if (next.indexOf(sim.wallIds[i]) < 0) removed.push(sim.wallIds[i]);
        }
        sim.wallIds = next;
        sim.events.push({ type: 'walls', ids: next.slice(), removed: removed });
        // field BFS lama tidak valid lagi
        for (let b = 0; b < sim.bombs.length; b++) sim.bombs[b].field = null;
      }
    }

    function confineAll() {
      for (let i = 0; i < sim.players.length; i++) {
        const p = sim.players[i];
        if (!p.alive) continue;
        if (p.attachedBombId >= 0) {
          // yang menempel ikut posisi target nanti; clamp ringan saja
          const lim = Math.max(2, sim.halfSize - sim.cfg.PLAYER_RADIUS);
          p.x = clamp(p.x, -lim, lim); p.z = clamp(p.z, -lim, lim);
        } else {
          moveEntity(sim, p, 0, 0, sim.cfg.PLAYER_RADIUS);
        }
      }
      for (let b = 0; b < sim.bombs.length; b++) {
        const bomb = sim.bombs[b];
        if (bomb.state === 'attached' || bomb.state === 'idle') continue;
        if (bomb.state === 'respawn') { bomb.x = clamp(bomb.x, -(sim.halfSize - 1), sim.halfSize - 1); bomb.z = clamp(bomb.z, -(sim.halfSize - 1), sim.halfSize - 1); continue; }
        moveEntity(sim, bomb, 0, 0, sim.cfg.BOMB_RADIUS);
      }
    }

    function pickWaypoint(p) {
      const c = sim.cfg;
      const range = Math.max(3, sim.halfSize - 4);
      let tries = 0;
      do {
        p.wpX = (sim.rng() - 0.5) * 2 * range;
        p.wpZ = (sim.rng() - 0.5) * 2 * range;
        tries++;
      } while ((pointBlocked(sim, p.wpX, p.wpZ, 1.3) || Math.hypot(p.wpX - p.x, p.wpZ - p.z) < 5) && tries < 10);
      p.nextWpAt = sim.time + 1.4 + sim.rng() * 2.8;
    }

    function nearestTargetFor(bomb) {
      let bestFree = -1, bestFreeScore = Infinity;
      let bestAny = -1, bestAnyScore = Infinity;
      for (let i = 0; i < sim.players.length; i++) {
        const p = sim.players[i];
        if (!p.alive || p.attachedBombId >= 0) continue;
        const dx = p.x - bomb.x, dz = p.z - bomb.z;
        const d2 = dx * dx + dz * dz;
        const edge = Math.min(sim.halfSize - Math.abs(p.x), sim.halfSize - Math.abs(p.z));
        const cornerPriority = clamp((8 - edge) / 8, 0, 1);
        const idlePriority = clamp(p.idleTime / 3, 0, 1);
        const score = d2 * (1 - cornerPriority * 0.32 - idlePriority * 0.38);
        if (score < bestAnyScore - 1e-9 || (Math.abs(score - bestAnyScore) <= 1e-9 && p.id < bestAny)) {
          bestAnyScore = score;
          bestAny = p.id;
        }
        let claimed = false;
        for (let b = 0; b < sim.bombs.length; b++) {
          const other = sim.bombs[b];
          if (other.id !== bomb.id && other.state === 'hunt' && other.targetId === p.id) {
            claimed = true;
            break;
          }
        }
        if (!claimed && (score < bestFreeScore - 1e-9 || (Math.abs(score - bestFreeScore) <= 1e-9 && p.id < bestFree))) {
          bestFreeScore = score;
          bestFree = p.id;
        }
      }
      // Utamakan pemain yang belum diburu bom lain; fallback jika hanya tersisa satu pemain.
      return bestFree >= 0 ? bestFree : bestAny;
    }

    function attachedBombPosition(target, allowTurn) {
      const c = sim.cfg;
      // Hanya di belakang badan (prioritas) atau tepat di depan badan.
      // allowTurn dipakai saat baru menempel: bila kedua sisi terhalang tembok,
      // badan diputar ke arah terdekat yang punya ruang agar bom tetap di depan/belakang.
      const maxTurn = allowTurn ? 12 : 0;
      for (let t = 0; t <= maxTurn; t++) {
        const turn = t === 0 ? 0 : Math.ceil(t / 2) * (Math.PI / 12) * (t % 2 ? 1 : -1);
        const yaw = target.yaw + turn;
        const angles = [yaw + Math.PI, yaw];
        for (let i = 0; i < angles.length; i++) {
          const angle = angles[i];
          const x = target.x + Math.sin(angle) * c.BOMB_ATTACH_OFFSET;
          const z = target.z + Math.cos(angle) * c.BOMB_ATTACH_OFFSET;
          if (!pointBlocked(sim, x, z, c.BOMB_RADIUS) && losClear(sim, target.x, target.z, x, z, 0.08)) {
            if (allowTurn && turn !== 0) target.yaw = yaw;
            return { x: x, z: z };
          }
        }
      }
      return null;
    }

    function attachBomb(bomb, target) {
      const c = sim.cfg;
      const safePos = attachedBombPosition(target, true);
      if (!safePos) return false;
      bomb.state = 'attached';
      bomb.targetId = target.id;
      bomb.x = safePos.x; bomb.z = safePos.z;
      let fuse = bomb.nextFuse;
      if (sim.suddenDeath) fuse = Math.min(fuse, c.SUDDEN_FUSE);
      bomb.fuse = fuse;
      bomb.fuseMax = fuse;
      bomb.attachCount++;
      bomb.field = null;
      target.attachedBombId = bomb.id;
      target.mash = 0;
      target.nextMashAt = sim.time + 0.22 + sim.rng() * 0.22; // reaksi bot
      target.vx = 0; target.vz = 0;
      sim.stats.attaches++;
      sim.events.push({
        type: 'attach', bombId: bomb.id, playerId: target.id, name: target.name,
        isHuman: target.isHuman, fuse: bomb.fuse, nextFuse: bomb.nextFuse,
        x: target.x, z: target.z
      });
      return true;
    }

    function detachBomb(bomb, player) {
      const c = sim.cfg;
      if (!bomb || bomb.state !== 'attached') return;
      bomb.state = 'cooldown';
      bomb.cooldown = c.ATTACH_COOLDOWN;
      bomb.targetId = -1;
      bomb.field = null;
      const dx = bomb.x - player.x, dz = bomb.z - player.z;
      const d = Math.hypot(dx, dz) || 1;
      bomb.launchX = bomb.x; bomb.launchZ = bomb.z;
      bomb.launchDirX = dx / d; bomb.launchDirZ = dz / d;
      bomb.launchT = c.BOMB_THROW_DURATION;
      bomb.launchHeight = 0;
      bomb.vx = bomb.launchDirX * c.BOMB_THROW_DISTANCE / c.BOMB_THROW_DURATION;
      bomb.vz = bomb.launchDirZ * c.BOMB_THROW_DISTANCE / c.BOMB_THROW_DURATION;
      // Setiap pelepasan yang berhasil membuat ledakan berikutnya lebih cepat.
      bomb.nextFuse = Math.max(c.FUSE_MIN, bomb.nextFuse - c.FUSE_DECAY);
      bomb.speed = Math.min(c.PLAYER_SPEED + c.BOMB_MAX_SPEED_BONUS, bomb.speed + c.BOMB_SPEED_STEP);
      player.attachedBombId = -1;
      player.mash = 0;
      sim.stats.detaches++;
      if (player.isHuman) sim.stats.humanDetaches++;
      sim.events.push({
        type: 'detach', bombId: bomb.id, playerId: player.id, name: player.name,
        isHuman: player.isHuman, x: bomb.x, z: bomb.z,
        fromX: bomb.launchX, fromZ: bomb.launchZ,
        throwDistance: c.BOMB_THROW_DISTANCE, throwDuration: c.BOMB_THROW_DURATION,
        nextFuse: bomb.nextFuse
      });
    }

    function pickBombRespawn() {
      const c = sim.cfg;
      const margin = c.BOMB_RADIUS + 0.8;
      let bestX = 0, bestZ = 0, bestScore = -1;
      const candidates = [];
      for (let i = 0; i < sim.bombSpawns.length; i++) candidates.push(sim.bombSpawns[i]);
      const range = Math.max(2, sim.halfSize - margin - 0.5);
      for (let i = 0; i < 26; i++) {
        candidates.push({ x: (sim.rng() - 0.5) * 2 * range, z: (sim.rng() - 0.5) * 2 * range });
      }
      for (let i = 0; i < candidates.length; i++) {
        const cx = candidates[i].x, cz = candidates[i].z;
        if (Math.abs(cx) > sim.halfSize - margin || Math.abs(cz) > sim.halfSize - margin) continue;
        if (hitsWallPoint(cx, cz, margin, sim.wallIds)) continue;
        let minD = Infinity;
        for (let j = 0; j < sim.players.length; j++) {
          const p = sim.players[j];
          if (!p.alive) continue;
          const d = Math.hypot(p.x - cx, p.z - cz);
          if (d < minD) minD = d;
        }
        if (minD === Infinity) minD = 0;
        // sedikit preferensi ke spawn tetap biar mudah diprediksi penonton
        const score = minD + (i < BOMB_SPAWNS.length ? 1.5 : 0) + sim.rng() * 0.5;
        if (score > bestScore) { bestScore = score; bestX = cx; bestZ = cz; }
      }
      return { x: bestX, z: bestZ };
    }

    function endRound() {
      if (sim.phase === 'ended') return;
      sim.phase = 'ended';
      let winner = null;
      for (let i = 0; i < sim.players.length; i++) {
        if (sim.players[i].alive) { winner = sim.players[i]; break; }
      }
      if (winner) {
        winner.rank = 1;
        sim.winnerId = winner.id;
      }
      sim.events.push({
        type: 'end',
        winnerId: sim.winnerId,
        winnerName: winner ? winner.name : '-',
        isHumanWinner: !!(winner && winner.isHuman)
      });
    }

    function explodeBomb(bomb, victim) {
      const c = sim.cfg;
      victim.alive = false;
      victim.attachedBombId = -1;
      victim.mash = 0;
      victim.rank = sim.aliveCount;
      victim.deathX = victim.x;
      victim.deathZ = victim.z;
      sim.aliveCount--;
      sim.eliminations++;
      sim.eliminationOrder.push(victim.id);
      sim.stats.explosions++;
      if (victim.isHuman) sim.humanAlive = false;

      const oldHalfSize = sim.halfSize;
      recalcHalfSize();
      confineAll();

      bomb.state = 'respawn';
      bomb.timer = c.RESPAWN_DELAY;
      bomb.targetId = -1;
      bomb.field = null;
      bomb.vx = 0; bomb.vz = 0; bomb.launchT = 0; bomb.launchHeight = 0;
      bomb.x = victim.x;
      bomb.z = victim.z;

      sim.events.push({
        type: 'explode', bombId: bomb.id, playerId: victim.id, name: victim.name,
        isHuman: victim.isHuman, rank: victim.rank, x: victim.x, z: victim.z
      });
      sim.events.push({
        type: 'eliminate', playerId: victim.id, name: victim.name, rank: victim.rank,
        isHuman: victim.isHuman, alive: sim.aliveCount
      });
      if (sim.halfSize < oldHalfSize - 1e-9) {
        sim.events.push({
          type: 'shrink', half: sim.halfSize, factor: sim.halfSize / sim.baseHalf,
          eliminations: sim.eliminations
        });
      }

      if (sim.aliveCount <= 1) endRound();
    }

    // arah gerak bom menuju target (LOS langsung atau ikuti flow field BFS)
    function bombDirection(bomb, target) {
      const c = sim.cfg;
      const margin = c.BOMB_RADIUS - 0.05;
      if (losClear(sim, bomb.x, bomb.z, target.x, target.z, margin)) {
        const dx = target.x - bomb.x, dz = target.z - bomb.z;
        const d = Math.hypot(dx, dz) || 1;
        return { x: dx / d, z: dz / d };
      }
      if (!bomb.field || bomb.fieldTarget !== target.id || sim.time >= bomb.nextFieldAt || bomb.fieldN !== sim.wallIds.length) {
        // Clearance mendekati radius tabrak bom agar lorong yang benar-benar bisa dilewati
        // tidak dianggap tertutup oleh grid navigasi.
        bomb.field = computeField(sim.halfSize, sim.wallIds, target.x, target.z, c.BOMB_RADIUS + 0.15, bomb.field);
        bomb.fieldTarget = target.id;
        bomb.fieldN = sim.wallIds.length;
        bomb.nextFieldAt = sim.time + 0.35;
      }
      const gx = toCell(bomb.x), gz = toCell(bomb.z);
      const cur = bomb.field[gz * GRID_N + gx];
      let bestVal = cur >= 0 ? cur : 32767;
      let bx = -1, bz = -1;
      const neighbors = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (let i = 0; i < neighbors.length; i++) {
        const nx = gx + neighbors[i][0], nz = gz + neighbors[i][1];
        if (nx < 0 || nz < 0 || nx >= GRID_N || nz >= GRID_N) continue;
        const v = bomb.field[nz * GRID_N + nx];
        if (v >= 0 && v < bestVal) { bestVal = v; bx = nx; bz = nz; }
      }
      if (bx < 0 && cur < 0) {
        let bestEscape = Infinity;
        for (let r = 1; r <= 8; r++) {
          for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
            const nx = gx + dx, nz = gz + dz;
            if (nx < 0 || nz < 0 || nx >= GRID_N || nz >= GRID_N) continue;
            const v = bomb.field[nz * GRID_N + nx];
            if (v >= 0 && v + r * 2 < bestEscape) { bestEscape = v + r * 2; bx = nx; bz = nz; }
          }
        }
      }
      if (bx < 0 && cur >= 0) {
        let fallbackVal = Infinity;
        for (let i = 0; i < neighbors.length; i++) {
          const nx = gx + neighbors[i][0], nz = gz + neighbors[i][1];
          if (nx < 0 || nz < 0 || nx >= GRID_N || nz >= GRID_N) continue;
          const v = bomb.field[nz * GRID_N + nx];
          if (v >= 0 && v < fallbackVal) { fallbackVal = v; bx = nx; bz = nz; }
        }
      }
      if (bx >= 0) {
        const cx = cellCenter(bx), cz = cellCenter(bz);
        // lookahead kecil: kalau sel berikutnya sudah sejajar, pakai arah sel itu saja (mengurangi patah-patah)
        const dx = cx - bomb.x, dz = cz - bomb.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.12) return { x: dx / d, z: dz / d };
      }
      const tx = target.x - bomb.x, tz = target.z - bomb.z;
      const td = Math.hypot(tx, tz) || 1;
      const targetDirX = tx / td, targetDirZ = tz / td;
      let openX = targetDirX, openZ = targetDirZ, openScore = -Infinity;
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        const dx = Math.sin(a), dz = Math.cos(a);
        if (!pointBlocked(sim, bomb.x + dx * 2.2, bomb.z + dz * 2.2, c.BOMB_RADIUS)) {
          const score = dx * targetDirX + dz * targetDirZ;
          if (score > openScore) { openScore = score; openX = dx; openZ = dz; }
        }
      }
      if (openScore > -Infinity) return { x: openX, z: openZ };
      const dx = target.x - bomb.x, dz = target.z - bomb.z;
      const d = Math.hypot(dx, dz) || 1;
      return { x: dx / d, z: dz / d };
    }

    function updateBomb(bomb, dt) {
      const c = sim.cfg;
      switch (bomb.state) {
        case 'idle':
          break;

        case 'cooldown': {
          if (bomb.launchT > 0) {
            bomb.launchT = Math.max(0, bomb.launchT - dt);
            const t = 1 - bomb.launchT / c.BOMB_THROW_DURATION;
            const ease = 1 - (1 - t) * (1 - t);
            const tx = bomb.launchX + bomb.launchDirX * c.BOMB_THROW_DISTANCE * ease;
            const tz = bomb.launchZ + bomb.launchDirZ * c.BOMB_THROW_DISTANCE * ease;
            moveEntity(sim, bomb, tx - bomb.x, tz - bomb.z, c.BOMB_RADIUS);
            bomb.launchHeight = Math.sin(Math.PI * t) * c.BOMB_THROW_HEIGHT;
          } else {
            bomb.launchHeight = 0;
            bomb.vx = 0; bomb.vz = 0;
          }
          bomb.cooldown -= dt;
          if (bomb.cooldown <= 0) {
            bomb.cooldown = 0;
            bomb.state = 'hunt';
            bomb.targetId = -1;
            bomb.nextThink = 0;
            bomb.field = null;
          }
          break;
        }

        case 'hunt': {
          if (sim.time >= bomb.nextThink || bomb.targetId < 0) {
            // Re-target setiap 0.05 dtk agar pemain terdekat selalu bisa diambil alih.
            bomb.targetId = nearestTargetFor(bomb);
            bomb.nextThink = sim.time + c.BOMB_THINK_INTERVAL;
          }
          const target = bomb.targetId >= 0 ? sim.players[bomb.targetId] : null;
          if (!target || !target.alive || target.attachedBombId >= 0) {
            bomb.targetId = nearestTargetFor(bomb);
            bomb.nextThink = sim.time + c.BOMB_THINK_INTERVAL;
            if (bomb.targetId < 0) break;
          }
          const tgt = sim.players[bomb.targetId];
          const distBefore = Math.hypot(tgt.x - bomb.x, tgt.z - bomb.z);
          if (distBefore <= c.BOMB_ATTACH_DIST &&
              losClear(sim, bomb.x, bomb.z, tgt.x, tgt.z, 0.05)) {
            attachBomb(bomb, tgt);
            break;
          }
          const dir = bombDirection(bomb, tgt);
          const maxSpd = c.PLAYER_SPEED + c.BOMB_MAX_SPEED_BONUS;
          const spd = Math.min(maxSpd, bomb.speed * (sim.suddenDeath ? c.SUDDEN_SPEED_MULT : 1));
          const dvx = dir.x * spd - bomb.vx, dvz = dir.z * spd - bomb.vz;
          const dv = Math.hypot(dvx, dvz), maxDv = c.BOMB_ACCEL * dt;
          const k = dv > maxDv && dv > 1e-8 ? maxDv / dv : 1;
          bomb.vx += dvx * k; bomb.vz += dvz * k;
          const moved = moveEntity(sim, bomb, bomb.vx * dt, bomb.vz * dt, c.BOMB_RADIUS);
          const movedSpeed = Math.hypot(moved.movedX, moved.movedZ) / dt;
          if (movedSpeed < spd * 0.22) bomb.stuckT += dt;
          else bomb.stuckT = Math.max(0, bomb.stuckT - dt * 2.5);
          if (movedSpeed > spd * 1.15) {
            // Push-out tembok tidak boleh membuat kecepatan meloncat tajam.
            bomb.vx = 0; bomb.vz = 0;
          } else {
            bomb.vx = moved.movedX / dt; bomb.vz = moved.movedZ / dt;
          }
          if (bomb.stuckT >= 0.38) {
            // Segarkan rencana jalur saat collision membuat bom berputar di tempat.
            bomb.field = null;
            bomb.fieldTarget = -1;
            bomb.nextFieldAt = 0;
            bomb.vx = 0; bomb.vz = 0;
            bomb.stuckT = 0;
          }
          bomb.yaw = angleLerp(bomb.yaw, Math.atan2(dir.x, dir.z), 10 * dt);
          const distAfter = Math.hypot(tgt.x - bomb.x, tgt.z - bomb.z);
          if (distAfter <= c.BOMB_ATTACH_DIST &&
              losClear(sim, bomb.x, bomb.z, tgt.x, tgt.z, 0.05)) {
            attachBomb(bomb, tgt);
          }
          break;
        }

        case 'attached': {
          const target = sim.players[bomb.targetId];
          if (!target || !target.alive) {
            // seharusnya tidak terjadi; lepaskan aman
            bomb.state = 'cooldown';
            bomb.cooldown = c.ATTACH_COOLDOWN;
            bomb.targetId = -1;
            break;
          }
          const safePos = attachedBombPosition(target);
          if (!safePos) {
            // Jika tembok menyisakan ruang terlalu sempit, lepaskan bom dengan aman.
            bomb.state = 'cooldown';
            bomb.cooldown = c.ATTACH_COOLDOWN;
            bomb.targetId = -1;
            bomb.vx = 0; bomb.vz = 0;
            target.attachedBombId = -1;
            target.mash = 0;
            bomb.field = null;
            sim.events.push({ type: 'detach', bombId: bomb.id, playerId: target.id, name: target.name,
              isHuman: target.isHuman, x: bomb.x, z: bomb.z, fromX: bomb.x, fromZ: bomb.z, safeRelease: true });
            break;
          }
          bomb.x = safePos.x; bomb.z = safePos.z;
          bomb.yaw = Math.atan2(target.x - bomb.x, target.z - bomb.z);
          bomb.fuse -= dt;
          if (bomb.fuse <= 0) {
            bomb.fuse = 0;
            explodeBomb(bomb, target);
          }
          break;
        }

        case 'respawn': {
          bomb.timer -= dt;
          if (bomb.timer <= 0) {
            const sp = pickBombRespawn();
            bomb.x = sp.x; bomb.z = sp.z;
            bomb.yaw = sim.rng() * Math.PI * 2;
            bomb.state = 'cooldown';
            bomb.cooldown = c.RESPAWN_COOLDOWN;
            bomb.targetId = -1;
            bomb.field = null;
            bomb.vx = 0; bomb.vz = 0;
          }
          break;
        }
      }
    }

    function updateBot(p, dt) {
      const c = sim.cfg;
      if (p.attachedBombId >= 0) {
        // berjuang lepas: mash berkala sesuai skill
        if (sim.time >= p.nextMashAt) {
          p.nextMashAt = sim.time + p.mashInterval;
          p.mash++;
          const bomb = sim.bombs[p.attachedBombId];
          if (bomb && bomb.state === 'attached' && p.mash >= c.DETACH_MASH) {
            detachBomb(bomb, p);
          }
        }
        p.vx = 0; p.vz = 0;
        return;
      }

      let fx = 0, fz = 0;
      let threat = 0;

      // (1) menjauh dari bom yang memburu / cooldown dekat
      for (let b = 0; b < sim.bombs.length; b++) {
        const bomb = sim.bombs[b];
        const dx = p.x - bomb.x, dz = p.z - bomb.z;
        const d = Math.hypot(dx, dz) || 0.001;
        if (bomb.state === 'hunt') {
          const R = p.fearRadius;
          if (d < R) {
            const w = (R - d) / R;
            fx += (dx / d) * w * 1.7;
            fz += (dz / d) * w * 1.7;
            if (w > threat) threat = w;
          }
        } else if (bomb.state === 'cooldown') {
          if (d < 4.6) {
            const w = (4.6 - d) / 4.6;
            fx += (dx / d) * w * 0.9;
            fz += (dz / d) * w * 0.9;
          }
        }
      }

      // (2) hindari batas arena yang menyusut
      const margin = 3.4;
      const lim = sim.halfSize - margin;
      if (lim > 0.5) {
        if (p.x > lim) fx -= (p.x - lim) / margin * 1.8;
        if (p.x < -lim) fx += (-p.x - lim) / margin * 1.8;
        if (p.z > lim) fz -= (p.z - lim) / margin * 1.8;
        if (p.z < -lim) fz += (-p.z - lim) / margin * 1.8;
      }

      // (3) waypoint / eksplorasi
      const wpOutside = Math.abs(p.wpX) > sim.halfSize - 3 || Math.abs(p.wpZ) > sim.halfSize - 3;
      if (sim.time >= p.nextWpAt || wpOutside || Math.hypot(p.wpX - p.x, p.wpZ - p.z) < 1.4) pickWaypoint(p);
      const wdx = p.wpX - p.x, wdz = p.wpZ - p.z;
      const wd = Math.hypot(wdx, wdz) || 1;
      const wWeight = threat > 0.3 ? 0.22 : (threat > 0.05 ? 0.45 : 0.85);
      fx += (wdx / wd) * wWeight;
      fz += (wdz / wd) * wWeight;

      // (4) pisah dari pemain lain (biar tidak menumpuk)
      for (let j = 0; j < sim.players.length; j++) {
        if (j === p.id) continue;
        const o = sim.players[j];
        if (!o.alive) continue;
        const dx = p.x - o.x, dz = p.z - o.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < 2.1 && d2 > 1e-6) {
          const d = Math.sqrt(d2);
          const w = (1.45 - d) / 1.45;
          if (w > 0) {
            fx += (dx / d) * w * 1.15;
            fz += (dz / d) * w * 1.15;
          }
        }
      }

      let fl = Math.hypot(fx, fz);
      if (fl < 1e-4) {
        const wa = p.id * 1.7 + sim.time * 0.6;
        fx = Math.cos(wa); fz = Math.sin(wa);
        fl = 1;
      }
      fx /= fl; fz /= fl;

      // (5) wall avoidance: kalau titik di depan kena tembok/boundary, coba belok
      const look = 1.75;
      if (pointBlocked(sim, p.x + fx * look, p.z + fz * look, 0.85)) {
        const base = Math.atan2(fx, fz);
        const offsets = [0.7, -0.7, 1.35, -1.35, 2.1, -2.1, Math.PI];
        let found = false;
        for (let k = 0; k < offsets.length; k++) {
          const a = base + offsets[k];
          const tx = Math.sin(a), tz = Math.cos(a);
          if (!pointBlocked(sim, p.x + tx * look, p.z + tz * look, 0.85)) {
            fx = tx; fz = tz; found = true; break;
          }
        }
        if (!found) { fx = -fx; fz = -fz; }
      }

      // (6) kecepatan: lari saat terancam, santai saat aman
      const fleeing = threat > 0.12;
      const speed = p.speed * (fleeing ? 1.0 : 0.66);
      if (fleeing) p.fleeTime += dt; else p.fleeTime = Math.max(0, p.fleeTime - dt * 2);
      // bot yang lari lama bisa tersandung (biar tidak kiting selamanya)
      let stumble = false;
      if (p.fleeTime > 2.5 && sim.rng() < dt * 0.35) {
        p.stuckT = 0.28;
        p.fleeTime = 0;
      }
      if (p.stuckT > 0) {
        p.stuckT -= dt;
        stumble = true;
      }

      if (stumble) {
        p.vx = 0; p.vz = 0;
        p.yaw = angleLerp(p.yaw, Math.atan2(fx, fz), 6 * dt);
        return;
      }

      const dvx = fx * speed - p.vx, dvz = fz * speed - p.vz;
      const dv = Math.hypot(dvx, dvz), maxDv = (fleeing ? c.PLAYER_ACCEL : c.PLAYER_BRAKE) * dt;
      const k = dv > maxDv && dv > 1e-8 ? maxDv / dv : 1;
      p.vx += dvx * k; p.vz += dvz * k;
      const res = moveEntity(sim, p, p.vx * dt, p.vz * dt, c.PLAYER_RADIUS);
      const actualSpeed = Math.hypot(res.movedX, res.movedZ) / dt;
      if (actualSpeed > speed * 1.15) {
        p.vx = 0; p.vz = 0;
      } else {
        p.vx = res.movedX / dt; p.vz = res.movedZ / dt;
      }
      const moved = Math.hypot(res.movedX, res.movedZ);
      if (moved < Math.min(speed, Math.hypot(p.vx, p.vz)) * dt * 0.3) {
        p.stuckT = Math.max(p.stuckT, 0.25);
        p.wanderAngle = sim.rng() * Math.PI * 2;
        pickWaypoint(p);
      }
      if (moved > 1e-5) {
          p.yaw = angleLerp(p.yaw, Math.atan2(res.movedX, res.movedZ), 7 * dt);
      }
    }

    function updateHuman(dt) {
      const c = sim.cfg;
      const p = sim.players[0];
      if (!p.alive) return;
      let ix = sim.inputX, iz = sim.inputZ;
      const il = Math.hypot(ix, iz);
      if (il > 1) { ix /= il; iz /= il; }
      const attached = p.attachedBombId >= 0;
      const speed = c.PLAYER_SPEED * (attached ? 0.82 : 1);
      const tx = ix * speed, tz = iz * speed;
      const dvx = tx - p.vx, dvz = tz - p.vz;
      const dv = Math.hypot(dvx, dvz);
      const accel = il > 0.05 ? c.PLAYER_ACCEL : c.PLAYER_BRAKE;
      const maxDv = accel * dt;
      const k = dv > maxDv && dv > 1e-8 ? maxDv / dv : 1;
      p.vx += dvx * k; p.vz += dvz * k;
      const res = moveEntity(sim, p, p.vx * dt, p.vz * dt, c.PLAYER_RADIUS);
      const actualSpeed = Math.hypot(res.movedX, res.movedZ) / dt;
      if (actualSpeed > speed * 1.15) {
        p.vx = 0; p.vz = 0;
      } else {
        p.vx = res.movedX / dt; p.vz = res.movedZ / dt;
      }
      if (il > 0.05) {
        p.yaw = angleLerp(p.yaw, Math.atan2(ix, iz), 9 * dt);
      }
    }

    function updateKnockdown(p, dt) {
      if (!(p.knockdownT > 0)) return false;
      const moved = moveEntity(sim, p, p.pushVX * dt, p.pushVZ * dt, sim.cfg.PLAYER_RADIUS);
      p.pushVX *= Math.exp(-dt * 7.5);
      p.pushVZ *= Math.exp(-dt * 7.5);
      p.vx = moved.movedX / dt;
      p.vz = moved.movedZ / dt;
      p.knockdownT = Math.max(0, p.knockdownT - dt);
      if (Math.hypot(p.pushVX, p.pushVZ) < 0.08) p.pushVX = p.pushVZ = 0;
      return true;
    }

    function startRound() {
      sim.phase = 'playing';
      sim.countdown = 0;
      for (let b = 0; b < sim.bombs.length; b++) {
        const bomb = sim.bombs[b];
        bomb.state = 'cooldown';
        bomb.cooldown = cfg.BOMB_START_DELAY;
        bomb.targetId = -1;
      }
      sim.events.push({ type: 'start' });
    }

    // ---------- public API ----------
    sim.setInput = function (x, z) {
      if (!isFinite(x)) x = 0;
      if (!isFinite(z)) z = 0;
      sim.inputX = x;
      sim.inputZ = z;
    };

    sim.nearestPushTarget = function (range) {
      if (sim.phase !== 'playing' || !sim.players[0] || !sim.players[0].alive) return null;
      const human = sim.players[0];
      const maxRange = range || 3.7;
      let closest = null, closestD = maxRange;
      for (let i = 1; i < sim.players.length; i++) {
        const p = sim.players[i];
        if (!p.alive || p.knockdownT > 0.08) continue;
        const d = Math.hypot(p.x - human.x, p.z - human.z);
        if (d < closestD) { closest = p; closestD = d; }
      }
      return closest ? { player: closest, distance: closestD } : null;
    };

    sim.pushNearby = function (range) {
      if (sim.phase !== 'playing' || !sim.players[0] || !sim.players[0].alive) return false;
      if (sim.time - (sim.lastPushAt || -999) < 1.15) return false;
      const human = sim.players[0];
      const found = sim.nearestPushTarget(range || 3.7);
      if (!found) return false;
      const target = found.player;
      let dx = target.x - human.x, dz = target.z - human.z;
      const d = Math.hypot(dx, dz);
      if (d < 1e-6) { dx = Math.sin(human.yaw); dz = Math.cos(human.yaw); }
      else { dx /= d; dz /= d; }
      // Telungkup sebentar lalu jeda 0,2 dtk sebelum berdiri kembali.
      target.knockdownT = 1.15;
      target.knockdownDuration = 1.15;
      target.knockdownDirX = dx;
      target.knockdownDirZ = dz;
      target.pushVX = dx * 5.8;
      target.pushVZ = dz * 5.8;
      target.vx = target.pushVX;
      target.vz = target.pushVZ;
      target.yaw = Math.atan2(dx, dz);
      target.nextWpAt = sim.time + 1.15;
      sim.lastPushAt = sim.time;
      sim.events.push({ type: 'push', playerId: target.id, name: target.name, isHuman: target.isHuman,
        fromX: human.x, fromZ: human.z, x: target.x, z: target.z, dirX: dx, dirZ: dz });
      return true;
    };

    sim.mash = function () {
      if (sim.phase !== 'playing') return false;
      const human = sim.players[0];
      if (!human.alive) return false;
      if (sim.time - sim.lastMashAt < cfg.MASH_MIN_INTERVAL - 1e-9) return false;
      sim.lastMashAt = sim.time;
      sim.stats.humanMashes++;
      if (human.attachedBombId >= 0) {
        const bomb = sim.bombs[human.attachedBombId];
        if (bomb && bomb.state === 'attached' && bomb.targetId === human.id) {
          human.mash++;
          if (human.mash >= cfg.DETACH_MASH) {
            detachBomb(bomb, human);
          }
        }
      }
      return true;
    };

    sim.step = function (dt) {
      sim.events.length = 0;
      if (sim.phase === 'ended') return;
      if (!(dt > 0)) return;
      if (dt > 0.1) dt = 0.1;
      sim.time += dt;

      if (sim.phase === 'countdown') {
        sim.countdown -= dt;
        if (sim.countdown <= 0) startRound();
        return;
      }

      // playing
      sim.elapsed += dt;
      sim.timeLeft = Math.max(0, cfg.ROUND_TIME - sim.elapsed);

      if (!sim.suddenDeath && sim.elapsed >= cfg.ROUND_TIME) {
        sim.suddenDeath = true;
        sim.events.push({ type: 'sudden_death' });
      }
      if (sim.suddenDeath) {
        const before = sim.halfSize;
        sim.extraShrink += cfg.SUDDEN_SHRINK_PER_SEC * dt;
        recalcHalfSize();
        if (sim.halfSize < before - 1e-9) {
          confineAll();
          sim.events.push({ type: 'shrink', half: sim.halfSize, factor: sim.halfSize / sim.baseHalf, eliminations: sim.eliminations });
        }
      }

      const human = sim.players[0];
      if (!updateKnockdown(human, dt)) updateHuman(dt);
      for (let i = 1; i < sim.players.length; i++) {
        const p = sim.players[i];
        if (p.alive && !updateKnockdown(p, dt)) updateBot(p, dt);
      }
      for (let i = 0; i < sim.players.length; i++) {
        const p = sim.players[i];
        if (!p.alive) continue;
        if (Math.hypot(p.vx, p.vz) < 1.2) p.idleTime += dt;
        else p.idleTime = Math.max(0, p.idleTime - dt * 2);
      }
      for (let b = 0; b < sim.bombs.length; b++) {
        updateBomb(sim.bombs[b], dt);
        if (sim.phase === 'ended') break;
      }
    };

    sim.results = function () {
      return sim.players
        .filter(function (p) { return p.rank > 0; })
        .slice()
        .sort(function (a, b) { return a.rank - b.rank; });
    };

    sim.getHuman = function () { return sim.players[0]; };

    return sim;
  }

  return {
    CFG: CFG,
    FRAGS: FRAGS,
    BOMB_SPAWNS: BOMB_SPAWNS,
    BOT_NAMES: BOT_NAMES,
    createSim: createSim,
    pickBotNames: pickBotNames,
    randomRoomCode: randomRoomCode,
    hashString: hashString,
    sanitizeName: sanitizeName,
    hitsWallPoint: hitsWallPoint,
    _internal: { computeField: computeField, GRID_N: GRID_N, GRID_CELL: GRID_CELL }
  };
});
