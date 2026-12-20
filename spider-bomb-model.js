/* Spider Bomb Arena — procedural low-poly "Bom Laba-laba" model (Three.js r128).
   Shared by prototype/index.html (map) and prototype/spider-bomb.html (asset render).

   Usage:
     const bomb = SpiderBombModel.create({ timerText: '5.0' });
     scene.add(bomb);
     bomb.userData = { rig, spark, light, glow, bandMat, eyeMat, timer }
*/
(function (global) {
  'use strict';

  const DEG = Math.PI / 180;

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function makeTimerTexture(THREE, text) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 112;
    const ctx = canvas.getContext('2d');
    const texture = new THREE.CanvasTexture(canvas);

    function draw(txt) {
      ctx.clearRect(0, 0, 256, 112);

      // dark glass backing
      ctx.fillStyle = '#07090f';
      roundRect(ctx, 2, 2, 252, 108, 16);
      ctx.fill();

      // glowing frame
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#ff6a3a';
      ctx.shadowColor = '#ff5a2e';
      ctx.shadowBlur = 14;
      roundRect(ctx, 8, 8, 240, 96, 12);
      ctx.stroke();
      ctx.shadowBlur = 0;

      // LED digits
      ctx.font = '900 78px Consolas, "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = '#ff5a1f';
      ctx.shadowBlur = 20;
      ctx.fillStyle = '#ffd27a';
      ctx.fillText(txt, 128, 59);
      ctx.shadowBlur = 0;

      // scanlines
      ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
      for (let y = 10; y < 102; y += 4) ctx.fillRect(10, y, 236, 1.5);

      texture.needsUpdate = true;
    }

    draw(text || '5.0');
    return { canvas: canvas, texture: texture, draw: draw };
  }

  let cachedGlowTexture = null;
  function getGlowTexture(THREE) {
    if (cachedGlowTexture) return cachedGlowTexture;
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const x = c.getContext('2d');
    const grd = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0.0, 'rgba(255, 236, 180, 1)');
    grd.addColorStop(0.22, 'rgba(255, 170, 80, 0.72)');
    grd.addColorStop(0.55, 'rgba(255, 100, 45, 0.22)');
    grd.addColorStop(1.0, 'rgba(255, 60, 30, 0)');
    x.fillStyle = grd;
    x.fillRect(0, 0, 128, 128);
    cachedGlowTexture = new THREE.CanvasTexture(c);
    return cachedGlowTexture;
  }

  function segmentBetween(THREE, parent, a, b, rStart, rEnd, mat, radialSegs) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const geo = new THREE.CylinderGeometry(rEnd, rStart, len, radialSegs || 6, 1);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(a).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    parent.add(mesh);
    return mesh;
  }

  function create(options) {
    options = options || {};
    const THREE = global.THREE;
    const g = new THREE.Group();
    const rig = new THREE.Group();          // animated sub-group
    g.add(rig);

    const BODY_Y = 1.85;
    const R = 1.5;
    const V = function (x, y, z) { return new THREE.Vector3(x, y, z); };

    // ---------------- materials ----------------
    const matBody = new THREE.MeshStandardMaterial({ color: 0x252834, roughness: 0.34, metalness: 0.55 });
    const matBodyDark = new THREE.MeshStandardMaterial({ color: 0x13151c, roughness: 0.6, metalness: 0.35 });
    const matLeg = new THREE.MeshStandardMaterial({ color: 0x7186a6, roughness: 0.38, metalness: 0.48, flatShading: true, emissive: 0x101827, emissiveIntensity: 0.5 });
    const matJoint = new THREE.MeshStandardMaterial({ color: 0xff6a3d, roughness: 0.35, metalness: 0.25, emissive: 0x8c2008, emissiveIntensity: 0.55 });
    const matBand = new THREE.MeshStandardMaterial({ color: 0xff4433, roughness: 0.35, metalness: 0.25, emissive: 0xd42412, emissiveIntensity: 0.85 });
    const matGold = new THREE.MeshStandardMaterial({ color: 0xffc247, roughness: 0.4, metalness: 0.3, emissive: 0x8a4a00, emissiveIntensity: 0.6 });
    const matSteel = new THREE.MeshStandardMaterial({ color: 0x7e8aa3, roughness: 0.32, metalness: 0.75 });
    const matFuseRope = new THREE.MeshStandardMaterial({ color: 0xd6ad74, roughness: 0.85, metalness: 0.0 });
    const matEye = new THREE.MeshStandardMaterial({ color: 0xfff3c4, roughness: 0.25, metalness: 0.0, emissive: 0xffcf66, emissiveIntensity: 0.55 });
    const matPupil = new THREE.MeshStandardMaterial({ color: 0x0f1015, roughness: 0.25, metalness: 0.1 });
    const matBrow = new THREE.MeshStandardMaterial({ color: 0xff4a36, roughness: 0.4, metalness: 0.2, emissive: 0x9c180b, emissiveIntensity: 0.7 });
    const matFang = new THREE.MeshStandardMaterial({ color: 0xe8edf7, roughness: 0.3, metalness: 0.4 });
    const matSpark = new THREE.MeshBasicMaterial({ color: 0xffb347 });
    const matSparkCore = new THREE.MeshBasicMaterial({ color: 0xfff7d6 });

    // ---------------- body ----------------
    const body = new THREE.Mesh(new THREE.SphereGeometry(R, 20, 14), matBody);
    body.position.y = BODY_Y;
    rig.add(body);

    // glowing equator band + thin gold seam above it
    const band = new THREE.Mesh(
      new THREE.SphereGeometry(R + 0.015, 24, 3, 0, Math.PI * 2, 1.40, 0.36),
      matBand
    );
    band.position.y = BODY_Y;
    rig.add(band);

    const seam = new THREE.Mesh(
      new THREE.SphereGeometry(R + 0.012, 24, 1, 0, Math.PI * 2, 1.24, 0.075),
      matGold
    );
    seam.position.y = BODY_Y;
    rig.add(seam);

    // bottom plunger cap
    const bottomCap = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 0.22, 10), matSteel);
    bottomCap.position.y = BODY_Y - R + 0.03;
    rig.add(bottomCap);
    const bottomRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 6, 14), matBodyDark);
    bottomRing.rotation.x = Math.PI / 2;
    bottomRing.position.y = BODY_Y - R - 0.04;
    rig.add(bottomRing);

    // ---------------- face ----------------
    // eyes
    const eyeGeo = new THREE.SphereGeometry(0.36, 12, 9);
    const pupilGeo = new THREE.SphereGeometry(0.15, 10, 7);
    const glintGeo = new THREE.SphereGeometry(0.042, 6, 5);

    [-1, 1].forEach(function (s) {
      const eye = new THREE.Group();
      eye.position.set(s * 0.52, 2.50, 1.22);
      eye.rotation.y = s * 0.18;

      const white = new THREE.Mesh(eyeGeo, matEye);
      white.scale.set(0.92, 1.06, 0.6);
      white.castShadow = false;

      const pupil = new THREE.Mesh(pupilGeo, matPupil);
      pupil.position.set(-s * 0.045, -0.02, 0.185);
      pupil.scale.set(1, 1.18, 0.5);

      const glint = new THREE.Mesh(glintGeo, matSparkCore);
      glint.position.set(-0.095, 0.10, 0.245);

      eye.add(white, pupil, glint);
      rig.add(eye);

      // angry-cute brow
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.15, 0.2), matBrow);
      brow.position.set(s * 0.53, 2.97, 0.95);
      brow.rotation.z = s * 0.36;
      brow.rotation.x = -0.18;
      rig.add(brow);
    });

    // fangs on a small dark jaw plate
    const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.30, 10, 6), matBodyDark);
    jaw.position.set(0, 1.36, 1.34);
    jaw.scale.set(1.25, 0.52, 0.4);
    rig.add(jaw);

    const fangGeo = new THREE.ConeGeometry(0.085, 0.30, 5);
    [-1, 1].forEach(function (s) {
      const fang = new THREE.Mesh(fangGeo, matFang);
      fang.position.set(s * 0.20, 1.28, 1.43);
      fang.rotation.x = Math.PI * 0.88;
      rig.add(fang);
    });

    // ---------------- LED fuse timer (on the belt) ----------------
    const timerInfo = makeTimerTexture(THREE, options.timerText || '5.0');
    const timerPlate = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.48, 0.12), matBodyDark);
    timerPlate.position.set(0, BODY_Y, 1.50);
    rig.add(timerPlate);

    const timerMat = new THREE.MeshBasicMaterial({ map: timerInfo.texture });
    const timerPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.37), timerMat);
    timerPlane.position.set(0, BODY_Y, 1.562);
    timerPlane.castShadow = false;
    rig.add(timerPlane);

    // ---------------- top collar + fuse ----------------
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.26, 10), matSteel);
    collar.position.y = BODY_Y + R + 0.05;
    rig.add(collar);

    const collarTop = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.32, 0.12, 10), matBodyDark);
    collarTop.position.y = BODY_Y + R + 0.21;
    rig.add(collarTop);

    const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.045, 6, 16), matJoint);
    collarRing.rotation.x = Math.PI / 2;
    collarRing.position.y = BODY_Y + R + 0.175;
    rig.add(collarRing);

    const fuseCurve = new THREE.CatmullRomCurve3([
      V(0.00, 3.52, 0.00),
      V(0.02, 3.78, 0.02),
      V(0.14, 4.02, 0.05),
      V(0.40, 4.20, 0.08),
      V(0.66, 4.20, 0.08),
      V(0.80, 4.12, 0.06)
    ]);
    const fuse = new THREE.Mesh(new THREE.TubeGeometry(fuseCurve, 24, 0.085, 6, false), matFuseRope);
    rig.add(fuse);

    // spark at fuse tip
    const sparkPos = V(0.80, 4.12, 0.06);
    const spark = new THREE.Group();
    spark.position.copy(sparkPos);
    rig.add(spark);

    const sparkCore = new THREE.Mesh(new THREE.SphereGeometry(0.135, 8, 6), matSparkCore);
    spark.add(sparkCore);

    const spikeGeo = new THREE.ConeGeometry(0.06, 0.36, 4);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const spike = new THREE.Mesh(spikeGeo, matSpark);
      spike.position.set(Math.cos(a) * 0.16, Math.sin(a) * 0.16, 0);
      spike.rotation.z = a - Math.PI / 2;
      spark.add(spike);
    }

    const emberGeo = new THREE.TetrahedronGeometry(0.06, 0);
    [[0.36, 0.16, 0.06], [-0.30, 0.26, -0.08], [0.10, -0.32, 0.16], [-0.20, -0.22, 0.10]].forEach(function (p, i) {
      const ember = new THREE.Mesh(emberGeo, matSpark);
      ember.position.set(p[0], p[1], p[2]);
      ember.rotation.set(i * 0.7, i * 1.1, i * 0.4);
      spark.add(ember);
    });

    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: getGlowTexture(THREE),
      color: 0xffffff,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true
    }));
    glow.position.copy(sparkPos);
    glow.scale.set(1.9, 1.9, 1);
    rig.add(glow);

    const sparkLight = new THREE.PointLight(0xff9a3c, 1.4, 9, 2);
    sparkLight.position.copy(sparkPos);
    rig.add(sparkLight);

    // ---------------- 8 articulated legs ----------------
    const THETA = [44, 78, 112, 146];          // degrees from +Z toward the side
    const KNEE_R = [1.22, 1.28, 1.32, 1.27];
    const KNEE_Y = [2.72, 2.86, 2.90, 2.80];
    const FOOT_R = [1.36, 1.42, 1.46, 1.40];
    const KNEE_SWEEP = [-8, -3, 2, 8];
    const FOOT_SWEEP = [-18, -8, 4, 16];

    const jointGeo = new THREE.IcosahedronGeometry(0.20, 0);
    const socketGeo = new THREE.IcosahedronGeometry(0.18, 0);
    const footGeo = new THREE.SphereGeometry(0.10, 6, 4);
    const legs = [];

    function polar(side, deg, radius, y) {
      const a = deg * DEG;
      return V(side * Math.sin(a) * radius, y, Math.cos(a) * radius);
    }

    [-1, 1].forEach(function (side) {
      for (let i = 0; i < 4; i++) {
        const root = polar(side, THETA[i] + KNEE_SWEEP[i] * 0.25, 1.22, BODY_Y - 0.23);
        const knee = polar(side, THETA[i] + KNEE_SWEEP[i], KNEE_R[i], KNEE_Y[i]);
        const foot = polar(side, THETA[i] + FOOT_SWEEP[i], FOOT_R[i], 0.10);
        const leg = new THREE.Group();
        leg.position.copy(root);
        leg.userData.stepPhase = i * Math.PI * 0.5 + (side < 0 ? Math.PI : 0);
        leg.userData.side = side;
        rig.add(leg);

        const kneeLocal = knee.clone().sub(root);
        const footLocal = foot.clone().sub(root);
        segmentBetween(THREE, leg, new THREE.Vector3(0, 0, 0), kneeLocal, 0.15, 0.125, matLeg, 6);
        segmentBetween(THREE, leg, kneeLocal, footLocal, 0.13, 0.05, matLeg, 6);

        const socket = new THREE.Mesh(socketGeo, matBodyDark);
        socket.position.set(0, 0, 0);
        leg.add(socket);

        const joint = new THREE.Mesh(jointGeo, matJoint);
        joint.position.copy(kneeLocal);
        joint.rotation.set(i * 0.9 + side, i * 0.5, side * 0.6);
        leg.add(joint);

        const footCap = new THREE.Mesh(footGeo, matLeg);
        footCap.position.copy(footLocal);
        leg.add(footCap);
        legs.push(leg);
      }
    });

    // ---------------- shadows ----------------
    rig.traverse(function (o) {
      if (o.isMesh) {
        o.castShadow = o !== timerPlane;
        o.receiveShadow = true;
      }
    });

    g.userData = {
      rig: rig,
      spark: spark,
      light: sparkLight,
      glow: glow,
      bandMat: matBand,
      eyeMat: matEye,
      jointMat: matJoint,
      timer: timerInfo,
      legs: legs,
      bodyY: BODY_Y
    };
    return g;
  }

  global.SpiderBombModel = { create: create };
})(window);
