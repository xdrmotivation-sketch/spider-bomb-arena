/* Spider Bomb Arena — procedural low-poly Roblox-like character model (Three.js r128).
   Shared by prototype/characters.html (asset render), prototype/map.html (map render)
   and prototype/index.html (playable game).

   Usage:
     const avatar = CharacterModel.create({
        gender: 'male' | 'female', faceShape: 'normal', shirtStyle: 'hoodie', hairStyle: 'short',
        shirt: 0x4fc3f7, pants: 0x2b3145, skin: 0xffd7ae, hair: 0x2b2118,
       shoes: 0xf1f5f9, accent: 0xffd166, detail: 'full' | 'map' | 'lite'
     });
   detail: 'full' = semua detail (asset render), 'map' = tanpa detail kecil,
           'lite' = paling ringan untuk 50 pemain aktif (tanpa wajah/detail kecil).
*/
(function (global) {
  'use strict';

  const geoCache = new Map();
  const matCache = new Map();

  function boxGeo(w, h, d) {
    const key = w + '|' + h + '|' + d;
    let g = geoCache.get(key);
    if (!g) {
      g = new THREE.BoxGeometry(w, h, d);
      geoCache.set(key, g);
    }
    return g;
  }

  function material(color, roughness, metalness) {
    const key = color + '|' + roughness + '|' + metalness;
    let m = matCache.get(key);
    if (!m) {
      m = new THREE.MeshStandardMaterial({
        color: color,
        roughness: roughness == null ? 0.62 : roughness,
        metalness: metalness == null ? 0 : metalness
      });
      matCache.set(key, m);
    }
    return m;
  }

  function shade(color, factor) {
    const r = Math.min(255, Math.round(((color >> 16) & 255) * factor));
    const g = Math.min(255, Math.round(((color >> 8) & 255) * factor));
    const b = Math.min(255, Math.round((color & 255) * factor));
    return (r << 16) | (g << 8) | b;
  }

  function hexCss(c) { return '#' + ('000000' + (c >>> 0).toString(16)).slice(-6); }

  function roundedRect(x, px, py, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    x.beginPath();
    x.moveTo(px + r, py);
    x.arcTo(px + w, py, px + w, py + h, r);
    x.arcTo(px + w, py + h, px, py + h, r);
    x.arcTo(px, py + h, px, py, r);
    x.arcTo(px, py, px + w, py, r);
    x.closePath();
  }

  // Wajah 2D hemat draw-call untuk avatar mode 'lite' (satu tekstur per
  // kombinasi kulit/rambut/gender/bentuk wajah, dipakai ulang semua avatar).
  const faceTexCache = new Map();
  const faceMatCache = new Map();
  function faceMaterial(skin, hair, isFemale, faceShape) {
    const key = [skin, hair, isFemale ? 'f' : 'm', faceShape].join('|');
    let mat = faceMatCache.get(key);
    if (mat) return mat;
    let tex = faceTexCache.get(key);
    if (!tex) {
      const S = 128;
      const c = document.createElement('canvas'); c.width = c.height = S;
      const x = c.getContext('2d');
      x.fillStyle = hexCss(skin); x.fillRect(0, 0, S, S);
      // pipi merona halus
      x.fillStyle = 'rgba(255,120,125,0.15)';
      x.beginPath(); x.ellipse(25, 84, 13, 7, 0, 0, Math.PI * 2); x.fill();
      x.beginPath(); x.ellipse(103, 84, 13, 7, 0, 0, Math.PI * 2); x.fill();
      const round = faceShape === 'round';
      const eyeY = round ? 58 : 54;
      const eyeW = isFemale ? 25 : 23, eyeH = isFemale ? 27 : 25;
      [-1, 1].forEach(function (s) {
        const cx = 64 + s * 27;
        x.fillStyle = '#f8fafc';
        roundedRect(x, cx - eyeW / 2, eyeY - eyeH / 2, eyeW, eyeH, isFemale ? 10 : 7); x.fill();
        const pr = isFemale ? 7.4 : 6.4;
        x.fillStyle = '#141821';
        x.beginPath(); x.arc(cx + s * 1.2, eyeY + 1.2, pr, 0, Math.PI * 2); x.fill();
        x.fillStyle = '#ffffff';
        x.beginPath(); x.arc(cx + s * 1.2 - 2.2, eyeY - 1.2, 2.1, 0, Math.PI * 2); x.fill();
        // alis
        x.strokeStyle = hexCss(hair); x.lineWidth = isFemale ? 4.2 : 5.6; x.lineCap = 'round';
        x.beginPath();
        x.moveTo(cx - s * 12, eyeY - 20 + (s > 0 ? 1 : 0));
        x.quadraticCurveTo(cx, eyeY - 26, cx + s * 12, eyeY - 21 - (s > 0 ? 1 : 0));
        x.stroke();
        if (isFemale) {
          // bulu mata
          x.strokeStyle = '#1c1f28'; x.lineWidth = 2.4;
          x.beginPath(); x.moveTo(cx + s * 12, eyeY - 7); x.lineTo(cx + s * 17, eyeY - 10); x.stroke();
        }
      });
      // hidung
      x.strokeStyle = 'rgba(110,64,40,0.34)'; x.lineWidth = 3; x.lineCap = 'round';
      x.beginPath(); x.moveTo(60, 72); x.quadraticCurveTo(64, 81, 69, 74); x.stroke();
      // mulut
      x.strokeStyle = isFemale ? '#c25563' : '#8a4b3e'; x.lineWidth = isFemale ? 5 : 4.4;
      x.beginPath(); x.moveTo(48, 97); x.quadraticCurveTo(64, 110, 80, 97); x.stroke();
      if (isFemale) {
        x.strokeStyle = 'rgba(194,85,99,0.7)'; x.lineWidth = 2.4;
        x.beginPath(); x.moveTo(54, 106); x.quadraticCurveTo(64, 111, 74, 106); x.stroke();
      }
      tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = 4;
      faceTexCache.set(key, tex);
    }
    mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.66, metalness: 0 });
    faceMatCache.set(key, mat);
    return mat;
  }

  function addBox(parent, w, h, d, mat, x, y, z, rot, opts) {
    opts = opts || {};
    const m = new THREE.Mesh(boxGeo(w, h, d), mat);
    m.position.set(x, y, z);
    if (rot) m.rotation.set(rot.x || 0, rot.y || 0, rot.z || 0);
    m.castShadow = opts.shadow !== false;
    m.receiveShadow = opts.shadow !== false;
    parent.add(m);
    return m;
  }

  function create(options) {
    options = options || {};
    const THREE = global.THREE;
    const isFemale = options.gender === 'female';
    const detail = options.detail || 'full';
    const full = detail === 'full';
    const lite = detail === 'lite';
    const faceShape = options.faceShape || (isFemale ? 'oval' : 'normal');
    const shirtStyle = options.shirtStyle || (isFemale ? 'jacket' : 'hoodie');
    const hairStyle = options.hairStyle || (isFemale ? 'ponytail' : 'short');

    const shirt = options.shirt != null ? options.shirt : (isFemale ? 0xf472b6 : 0x4fc3f7);
    const skin = options.skin != null ? options.skin : 0xffd7ae;
    const hair = options.hair != null ? options.hair : 0x2b2118;
    const pants = options.pants != null ? options.pants : 0x2b3145;
    const shoes = options.shoes != null ? options.shoes : 0xf1f5f9;
    const accent = options.accent != null ? options.accent : 0xffd166;

    const matShirt = material(shirt, 0.62, 0.02);
    const matShirtDark = material(shade(shirt, 0.74), 0.68, 0.02);
    const matInner = material(isFemale ? 0xf1f5f9 : shade(shirt, 0.7), 0.66, 0.02);
    const matPants = material(pants, 0.72, 0.02);
    const matSkin = material(skin, 0.65, 0);
    const matSkinDark = material(shade(skin, 0.86), 0.68, 0);
    const matHair = material(hair, 0.82, 0);
    const matShoe = material(shoes, 0.55, 0.02);
    const matAccent = material(accent, 0.5, 0.06);
    const matDark = material(0x1b1e27, 0.6, 0.06);
    const matEyeWhite = material(0xf8fafc, 0.35, 0);
    const matPupil = material(0x101218, 0.35, 0);
    const matMouth = material(0x7a4034, 0.6, 0);
    const matGlint = new THREE.MeshBasicMaterial({ color: 0xffffff });

    // ---------------- proportions ----------------
    const torsoW = isFemale ? 1.28 : 1.5;
    const torsoH = 1.5;
    const torsoD = isFemale ? 0.76 : 0.8;
    const hipY = 1.31;
    const torsoCenter = hipY + torsoH / 2;     // 2.06
    const torsoTop = hipY + torsoH;            // 2.81

    const armW = isFemale ? 0.34 : 0.4;
    const armD = isFemale ? 0.48 : 0.52;
    const armLen = 1.12;
    const shoulderY = torsoTop - 0.16;
    const shoulderX = torsoW / 2 + armW / 2 + 0.02;

    const legW = isFemale ? 0.44 : 0.48;
    const legD = isFemale ? 0.58 : 0.6;
    const hipX = isFemale ? 0.3 : 0.34;
    const legLen = 1.05;

    // ---------------- root / rig ----------------
    const g = new THREE.Group();
    const rig = new THREE.Group();
    g.add(rig);

    // ---------------- torso / outfit ----------------
    addBox(rig, torsoW, torsoH, torsoD, matShirt, 0, torsoCenter, 0);

    // belt + buckle
    addBox(rig, torsoW + 0.03, 0.14, torsoD + 0.03, matDark, 0, hipY + 0.1, 0);
    if (!lite) {
      addBox(rig, 0.17, 0.1, 0.03, matAccent, 0, hipY + 0.1, torsoD / 2 + 0.03, null, { shadow: false });
    }
    // saku belakang celana (detail map/full)
    if (!lite) {
      [-1, 1].forEach(function (s) {
        addBox(rig, legW * 0.92, 0.3, 0.04, matPants, s * hipX, hipY - 0.08, -legD / 2 - 0.03, null, { shadow: false });
        addBox(rig, legW * 1.02, 0.055, 0.045, matDark, s * hipX, hipY + 0.07, -legD / 2 - 0.032, null, { shadow: false });
      });
    }
    // ---------- tas punggung / aksesori (terlihat jelas dari kamera belakang) ----------
    const packGroup = new THREE.Group();
    rig.add(packGroup);
    if (shirtStyle === 'tee') {
      // tas pinggang kecil
      addBox(packGroup, torsoW * 0.48, 0.34, 0.22, matShirtDark, 0, hipY + 0.32, -torsoD / 2 - 0.11);
      addBox(packGroup, 0.2, 0.08, 0.045, matAccent, 0, hipY + 0.34, -torsoD / 2 - 0.235, null, { shadow: false });
      if (!lite) {
        addBox(packGroup, torsoW * 0.52, 0.07, 0.26, matDark, 0, hipY + 0.48, -torsoD / 2 - 0.10, null, { shadow: false });
      }
    } else {
      const packW = torsoW * 0.62, packH = torsoH * 0.52, packD = 0.28;
      const packZ = -torsoD / 2 - packD / 2 - 0.02;
      const packCY = torsoCenter - 0.06;
      addBox(packGroup, packW, packH, packD, matShirtDark, 0, packCY, packZ);
      // tutup atas
      addBox(packGroup, packW + 0.05, 0.17, packD + 0.05, matShirt, 0, packCY + packH / 2 - 0.03, packZ, null, { shadow: false });
      if (!lite) {
        // saku depan, gesper, dan tali bahu
        addBox(packGroup, packW * 0.7, packH * 0.36, 0.09, matShirt, 0, packCY - packH * 0.22, packZ - packD / 2 - 0.03, null, { shadow: false });
        addBox(packGroup, 0.16, 0.09, 0.04, matAccent, 0, packCY + 0.02, packZ - packD / 2 - 0.045, null, { shadow: false });
        [-1, 1].forEach(function (s) {
          addBox(packGroup, 0.13, torsoH * 0.74, 0.035, matDark, s * torsoW * 0.25, torsoCenter + 0.1, torsoD / 2 + 0.022, null, { shadow: false });
        });
        if (full) addBox(packGroup, 0.1, 0.16, 0.07, matAccent, packW * 0.34, packCY - 0.04, packZ - packD / 2 - 0.055, { z: 0.25 }, { shadow: false });
      } else {
        addBox(packGroup, packW * 0.66, 0.07, 0.04, matAccent, 0, packCY + 0.05, packZ - packD / 2 - 0.02, null, { shadow: false });
      }
    }

    if (shirtStyle === 'jacket') {
      // jaket terbuka: panel dalam, kerah, dan garis lapel
      addBox(rig, torsoW * 0.44, torsoH * 0.66, 0.03, matInner, 0, torsoCenter + 0.02, torsoD / 2 + 0.012);
      addBox(rig, torsoW * 0.5, 0.18, 0.06, matShirt, 0, torsoTop - 0.1, torsoD / 2 - 0.04);
      if (!lite) {
        addBox(rig, 0.05, torsoH * 0.86, 0.034, matDark, 0, torsoCenter, torsoD / 2 + 0.018, null, { shadow: false });
        addBox(rig, 0.12, 0.09, 0.04, matAccent, 0, torsoCenter + 0.2, torsoD / 2 + 0.036, null, { shadow: false });
      }
      if (full) {
        addBox(rig, 0.075, torsoH * 0.72, 0.032, matShirtDark, -torsoW * 0.27, torsoCenter + 0.04, torsoD / 2 + 0.02, null, { shadow: false });
        addBox(rig, 0.075, torsoH * 0.72, 0.032, matShirtDark, torsoW * 0.27, torsoCenter + 0.04, torsoD / 2 + 0.02, null, { shadow: false });
        [-1, 1].forEach(function (s) {
          addBox(rig, torsoW * 0.24, 0.07, 0.04, matShirtDark, s * torsoW * 0.22, torsoCenter - 0.34, torsoD / 2 + 0.026, { z: s * 0.16 }, { shadow: false });
        });
      }
    } else if (shirtStyle === 'hoodie') {
      // hoodie: zipper + hood + chest patch + saku kanguru
      if (!lite) {
        addBox(rig, 0.055, torsoH * 0.84, 0.03, matDark, 0, torsoCenter - 0.02, torsoD / 2 + 0.014, null, { shadow: false });
        addBox(rig, torsoW * 0.56, 0.34, 0.05, matShirtDark, 0, torsoCenter - 0.34, torsoD / 2 + 0.02, null, { shadow: false });
        [-1, 1].forEach(function (s) {
          addBox(rig, 0.055, 0.34, 0.04, matEyeWhite, s * torsoW * 0.13, torsoTop - 0.28, torsoD / 2 + 0.03, null, { shadow: false });
        });
      }
      addBox(rig, torsoW * 0.64, 0.26, 0.3, matShirtDark, 0, torsoTop - 0.16, -torsoD / 2 + 0.02);
      if (full) {
        addBox(rig, 0.2, 0.2, 0.03, matAccent, -torsoW * 0.27, torsoCenter + 0.28, torsoD / 2 + 0.022, null, { shadow: false });
      }
    } else {
      // kaos sederhana dengan garis kerah dan strip dada
      addBox(rig, torsoW * 0.42, 0.08, 0.035, matShirtDark, 0, torsoTop - 0.18, torsoD / 2 + 0.02, null, { shadow: false });
      if (!lite) addBox(rig, torsoW * 0.5, 0.08, 0.035, matAccent, 0, torsoCenter + 0.18, torsoD / 2 + 0.02, null, { shadow: false });
      if (full) addBox(rig, torsoW * 0.12, 0.12, 0.036, matDark, torsoW * 0.2, torsoCenter + 0.31, torsoD / 2 + 0.022, null, { shadow: false });
      // ujung lengan kaos
      addBox(rig, torsoW * 0.95, 0.055, torsoD * 0.9, matShirtDark, 0, torsoCenter - torsoH * 0.34, 0, null, { shadow: false });
    }

    // ---------------- neck / head ----------------
    addBox(rig, 0.38, 0.18, 0.38, matSkin, 0, torsoTop + 0.06, 0);

    const head = new THREE.Group();
    head.position.set(0, 3.44, 0);
    rig.add(head);

    const faceDims = faceShape === 'strong' ? [1.16, 1.0, 1.05]
      : faceShape === 'ugly' ? [0.92, 1.08, 0.96]
        : faceShape === 'handsome' ? [1.05, 1.08, 1.0]
          : faceShape === 'round' ? [1.12, 1.0, 1.04]
            : faceShape === 'beautiful' ? [1.02, 1.08, 0.98]
              : [1.0, 1.0, 1.0];
    const faceW = faceDims[0], faceH = faceDims[1], faceZ = faceDims[2] / 2;
    addBox(head, faceW, faceH, faceDims[2], matSkin, 0, 0, 0);

    // wajah 2D untuk avatar 'lite' (tetap menampilkan ekspresi di balik 50 pemain)
    if (lite) {
      const faceW2 = faceW * 0.92, faceH2 = faceH * 0.9;
      const facePlane = addBox(
        head, faceW2, faceH2, 0.03,
        faceMaterial(skin, hair, isFemale, faceShape),
        0, -0.02, faceZ + 0.016,
        null, { shadow: false }
      );
      facePlane.castShadow = false; facePlane.receiveShadow = false;
    }

    // face (tidak dibuat pada mode 'lite')
    if (!lite) {
      const eyeX = 0.22 * faceW;
      [-1, 1].forEach(function (s) {
        addBox(head, 0.19, 0.22, 0.025, matEyeWhite, s * eyeX, 0.08 * faceH, faceZ + 0.006, null, { shadow: false });
        addBox(head, 0.10, 0.15, 0.03, matPupil, s * eyeX, 0.075 * faceH, faceZ + 0.022, null, { shadow: false });
        if (full) {
          addBox(head, 0.035, 0.035, 0.012, matGlint, s * eyeX - 0.035, 0.13 * faceH, faceZ + 0.04, null, { shadow: false });
        }
        addBox(
          head,
          isFemale ? 0.20 : 0.24,
          0.045,
          0.025,
          matHair,
          s * eyeX,
          0.27 * faceH,
          faceZ + 0.012,
          { z: isFemale ? s * 0.12 : s * 0.06 },
          { shadow: false }
        );
        if (isFemale && full) {
          addBox(head, 0.06, 0.03, 0.02, matPupil, s * (eyeX + 0.09), 0.115 * faceH, faceZ + 0.025, { z: s * 0.45 }, { shadow: false });
        }
      });

      // nose (detail penuh, terlihat di preview karakter)
      if (full) addBox(head, 0.13, 0.17, 0.12, matSkinDark, 0, -0.025 * faceH, faceZ + 0.055, null, { shadow: false });

      // smile (3 little bars)
      addBox(head, 0.16 * faceW, 0.035, 0.02, matMouth, 0, -0.2 * faceH, faceZ + 0.012, null, { shadow: false });
      addBox(head, 0.07, 0.035, 0.02, matMouth, -0.105 * faceW, -0.18 * faceH, faceZ + 0.012, { z: 0.4 }, { shadow: false });
      addBox(head, 0.07, 0.035, 0.02, matMouth, 0.105 * faceW, -0.18 * faceH, faceZ + 0.012, { z: -0.4 }, { shadow: false });
    }

    // ---------------- hair ----------------
    const hairTop = faceH / 2;
    let ponytail = null;

    function addBondolHair() {
      // bondol: botak total, tidak ada mesh rambut
    }

    function addPonytailHair() {
      // kuncir ekor kuda (gaya bawaan perempuan)
      addBox(head, faceW + 0.08, 0.30, faceDims[2] + 0.08, matHair, 0, hairTop + 0.01, -0.02);
      addBox(head, faceW + 0.05, 0.16, 0.26, matHair, 0, hairTop - 0.10, faceZ - 0.08);
      [-1, 1].forEach(function (s) {
        addBox(head, 0.15, 0.72, 0.34, matHair, s * (faceW / 2 + 0.045), hairTop - 0.40, 0.1);
        addBox(head, 0.17, 0.50, 0.20, matHair, s * (faceW / 2 - 0.04), hairTop - 0.34, faceZ - 0.10, { z: -s * 0.06 });
      });
      addBox(head, faceW + 0.02, 0.82, 0.30, matHair, 0, hairTop - 0.56, -faceZ + 0.02);

      ponytail = new THREE.Group();
      ponytail.position.set(0, hairTop - 0.20, -faceZ - 0.08);
      head.add(ponytail);
      addBox(ponytail, 0.46, 0.12, 0.12, matAccent, 0, 0.02, -0.05, null, { shadow: false });
      addBox(ponytail, 0.42, 0.32, 0.34, matHair, 0, -0.14, -0.12);
      addBox(ponytail, 0.34, 0.50, 0.30, matHair, 0, -0.48, -0.22, { x: 0.22 });
      addBox(ponytail, 0.24, 0.42, 0.24, matHair, 0, -0.88, -0.30, { x: 0.12 });
    }

    if (isFemale) {
      if (hairStyle === 'long') {
        // rambut panjang: menutupi kepala, membingkai wajah, dan panjang ke belakang
        addBox(head, faceW + 0.10, 0.28, faceDims[2] + 0.10, matHair, 0, hairTop + 0.02, -0.01);
        addBox(head, faceW + 0.04, 0.20, 0.25, matHair, 0, hairTop - 0.09, faceZ - 0.065);
        [-1, 1].forEach(function (s) {
          addBox(head, 0.17, 0.40, 0.18, matHair, s * (faceW / 2 - 0.035), hairTop - 0.22, faceZ - 0.01);
          addBox(head, 0.20, 1.34, 0.34, matHair, s * (faceW / 2 + 0.01), hairTop - 0.82, faceZ - 0.10);
          if (full) {
            addBox(head, 0.08, 1.05, 0.28, matHair, s * (faceW / 2 + 0.115), hairTop - 0.72, faceZ - 0.14, { z: -s * 0.03 });
          }
        });
        addBox(head, faceW + 0.24, 1.62, 0.28, matHair, 0, hairTop - 0.83, -faceZ - 0.10);
        if (full) {
          addBox(head, faceW * 0.52, 1.28, 0.18, matHair, 0, hairTop - 0.72, -faceZ - 0.26);
        }
      } else if (hairStyle === 'bob') {
        // bob: menutupi kepala dan sisi wajah sampai dagu
        addBox(head, faceW + 0.10, 0.28, faceDims[2] + 0.10, matHair, 0, hairTop + 0.02, -0.01);
        addBox(head, faceW + 0.02, 0.20, 0.25, matHair, 0, hairTop - 0.09, faceZ - 0.065);
        [-1, 1].forEach(function (s) {
          addBox(head, 0.20, 0.86, 0.44, matHair, s * (faceW / 2 + 0.015), hairTop - 0.52, 0.05);
          if (full) {
            addBox(head, 0.15, 0.34, 0.18, matHair, s * (faceW / 2 - 0.045), hairTop - 0.23, faceZ - 0.005, { z: -s * 0.05 });
          }
        });
        addBox(head, faceW + 0.22, 0.98, 0.30, matHair, 0, hairTop - 0.51, -faceZ + 0.02);
      } else if (hairStyle === 'bondol') {
        addBondolHair();
      } else {
        addPonytailHair();
      }
    } else {
      if (hairStyle === 'spiky') {
        // jabrik: poni pendek dengan jambul runcing
        addBox(head, faceW + 0.06, 0.22, faceDims[2] + 0.06, matHair, 0, hairTop - 0.02, -0.01);
        addBox(head, faceW + 0.02, 0.12, 0.20, matHair, 0, hairTop - 0.11, faceZ - 0.07);
        [-1, 1].forEach(function (s) {
          addBox(head, 0.08, 0.28, 0.28, matHair, s * (faceW / 2 + 0.035), hairTop - 0.32, 0.08);
        });
        addBox(head, 0.26, 0.38, 0.28, matHair, 0, hairTop + 0.13, 0.02, { x: 0.08 });
        addBox(head, 0.22, 0.36, 0.24, matHair, -0.34 * faceW, hairTop + 0.08, -0.04, { z: 0.42, x: -0.08 });
        addBox(head, 0.22, 0.34, 0.24, matHair, 0.34 * faceW, hairTop + 0.09, 0.0, { z: -0.42, x: 0.06 });
        addBox(head, 0.22, 0.30, 0.22, matHair, 0.08 * faceW, hairTop + 0.07, faceZ - 0.14, { x: 0.46, z: -0.16 });
        addBox(head, 0.24, 0.30, 0.24, matHair, -0.08 * faceW, hairTop + 0.07, -faceZ + 0.11, { x: -0.46, z: 0.18 });
      } else if (hairStyle === 'fringe') {
        // poni: rambut depan turun menutupi dahi
        addBox(head, faceW + 0.08, 0.28, faceDims[2] + 0.08, matHair, 0, hairTop + 0.02, -0.01);
        addBox(head, faceW + 0.03, 0.42, 0.12, matHair, 0, hairTop - 0.30, -faceZ - 0.01);
        [-1, 1].forEach(function (s) {
          addBox(head, 0.10, 0.42, 0.34, matHair, s * (faceW / 2 + 0.045), hairTop - 0.31, 0.08);
        });
        addBox(head, faceW + 0.02, 0.24, 0.22, matHair, 0, hairTop - 0.13, faceZ - 0.04);
        addBox(head, 0.36, 0.24, 0.20, matHair, -0.20 * faceW, hairTop - 0.155, faceZ - 0.005, { z: -0.16 });
        addBox(head, 0.28, 0.21, 0.18, matHair, 0.22 * faceW, hairTop - 0.14, faceZ - 0.005, { z: 0.18 });
      } else if (hairStyle === 'bondol') {
        addBondolHair();
      } else {
        // pendek: gaya bawaan laki-laki
        addBox(head, faceW + 0.08, 0.28, faceDims[2] + 0.08, matHair, 0, hairTop + 0.02, -0.01);
        addBox(head, faceW + 0.04, 0.18, 0.24, matHair, 0, hairTop - 0.12, faceZ - 0.07);
        addBox(head, 0.32, 0.28, 0.30, matHair, -0.24 * faceW, hairTop + 0.18, 0.08, { z: 0.32, x: -0.05 });
        addBox(head, 0.28, 0.24, 0.28, matHair, 0.12 * faceW, hairTop + 0.22, 0.02, { z: -0.18 });
        addBox(head, 0.22, 0.20, 0.24, matHair, 0.36 * faceW, hairTop + 0.12, 0.18, { z: -0.4 });
        [-1, 1].forEach(function (s) {
          addBox(head, 0.09, 0.30, 0.30, matHair, s * (faceW / 2 + 0.045), hairTop - 0.30, 0.10);
        });
      }
    }

    // ---------------- arms ----------------
    let armL = null, armR = null;
    [-1, 1].forEach(function (s) {
      const arm = new THREE.Group();
      arm.position.set(s * shoulderX, shoulderY, 0);
      rig.add(arm);

      addBox(arm, armW, armLen, armD, matShirt, 0, -armLen / 2, 0);
      if (!lite) {
        // manset lengan + gelang/arloji
        addBox(arm, armW + 0.02, 0.1, armD + 0.02, matShirtDark, 0, -armLen + 0.05, 0, null, { shadow: false });
        addBox(arm, armW + 0.04, 0.13, armD + 0.04, s < 0 ? matAccent : matDark, 0, -armLen + 0.01, 0, null, { shadow: false });
      }
      if (full) {
        addBox(arm, armW + 0.02, 0.1, armD + 0.02, matShirtDark, 0, -armLen + 0.16, 0, null, { shadow: false });
      }
      addBox(arm, armW * 0.9, 0.28, armD * 0.92, matSkin, 0, -armLen - 0.12, 0);

      arm.rotation.z = s * 0.05;
      if (s < 0) armL = arm; else armR = arm;
    });

    // ---------------- legs / shoes ----------------
    let legL = null, legR = null;
    [-1, 1].forEach(function (s) {
      const leg = new THREE.Group();
      leg.position.set(s * hipX, hipY, 0);
      rig.add(leg);

      addBox(leg, legW, legLen, legD, matPants, 0, -legLen / 2, 0);
      // strip samping celana (map/full)
      if (!lite) {
        addBox(leg, 0.06, legLen * 0.72, legD + 0.02, matDark, s * (legW / 2 + 0.004), -legLen * 0.48, 0, null, { shadow: false });
      }
      // sepatu: sol putih + hak beraksen
      addBox(leg, legW + 0.06, 0.26, legD + 0.28, matShoe, 0, -hipY + 0.13, 0.13);
      if (!lite) {
        addBox(leg, legW + 0.085, 0.075, legD + 0.31, matEyeWhite, 0, -hipY + 0.04, 0.13, null, { shadow: false });
        addBox(leg, legW * 0.72, 0.07, 0.06, matAccent, 0, -hipY + 0.18, 0.13 + (legD + 0.28) / 2 + 0.012, null, { shadow: false });
      }
      if (full) {
        addBox(leg, legW + 0.08, 0.06, legD + 0.3, matAccent, 0, -hipY + 0.03, 0.13, null, { shadow: false });
      }

      if (s < 0) legL = leg; else legR = leg;
    });

    g.userData = {
      rig: rig,
      head: head,
      armL: armL,
      armR: armR,
      legL: legL,
      legR: legR,
      ponytail: ponytail,
      pack: packGroup,
      hairStyle: hairStyle,
      gender: isFemale ? 'female' : 'male'
    };
    return g;
  }

  global.CharacterModel = { create: create };
})(window);
