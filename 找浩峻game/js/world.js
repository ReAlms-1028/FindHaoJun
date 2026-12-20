/* 找浩峻！— Three.js 低多边形「幸福里社区」与世界动画 */
(function () {
  'use strict';

  const T = window.THREE;
  const D = window.HaojunData;
  const TAU = Math.PI * 2;
  const FONT = '"Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", sans-serif';
  const WORLD_BOUNDS = { minX: -21.6, maxX: 21.6, minZ: -17.2, maxZ: 17.2 };
  const AVATAR_START = { x: 0, z: 1.35 };

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function smooth(k) { return k * k * (3 - 2 * k); }
  function lerpAngle(a, b, k) {
    let d = ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI;
    return a + d * k;
  }
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }
  function makeCanvasTexture(w, h, draw) {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    draw(ctx, w, h);
    const texture = new T.CanvasTexture(canvas);
    texture.encoding = T.sRGBEncoding;
    texture.anisotropy = 4;
    texture.minFilter = T.LinearFilter;
    texture.magFilter = T.LinearFilter;
    texture.generateMipmaps = false;
    return texture;
  }
  function drawLabelCanvas(canvas, relation, name, pal, isTarget, isAvatar) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    const border = isTarget ? '#ffad1f' : (isAvatar ? '#ff6f9f' : pal.dark);
    const fill = isTarget ? '#fff4c9' : '#fffaf2';
    roundRectPath(ctx, 10, 12, W - 20, H - 24, 44);
    ctx.fillStyle = fill; ctx.fill();
    ctx.lineWidth = isTarget ? 13 : 9;
    ctx.strokeStyle = border; ctx.stroke();
    ctx.font = '900 40px ' + FONT;
    const relW = ctx.measureText(relation).width + 32;
    ctx.font = '900 60px ' + FONT;
    const nameW = ctx.measureText(name).width;
    const gap = 14;
    const total = relW + gap + nameW;
    const sx = (W - total) / 2;
    roundRectPath(ctx, sx, 48, relW, 64, 24);
    ctx.fillStyle = isTarget ? '#ffcf46' : pal.primary; ctx.fill();
    ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
    ctx.font = '900 40px ' + FONT;
    ctx.fillStyle = isTarget ? '#4c2e00' : '#fffdf7';
    ctx.fillText(relation, sx + relW / 2, 82);
    ctx.font = '900 60px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#2e2033';
    ctx.fillText(name, sx + relW + gap, 84);
  }
  function makeLabelSprite(relation, name, pal, isTarget, isAvatar) {
    const canvas = document.createElement('canvas');
    canvas.width = 560; canvas.height = 190;
    drawLabelCanvas(canvas, relation, name, pal, isTarget, isAvatar);
    const texture = new T.CanvasTexture(canvas);
    texture.encoding = T.sRGBEncoding;
    texture.minFilter = T.LinearFilter;
    texture.magFilter = T.LinearFilter;
    texture.generateMipmaps = false;
    const material = new T.SpriteMaterial({
      map: texture, transparent: true, depthTest: false, depthWrite: false, fog: false
    });
    const sprite = new T.Sprite(material);
    sprite.scale.set(3.42, 1.16, 1);
    sprite.renderOrder = 40;
    return { sprite, canvas, texture, material };
  }

  class HaojunWorld {
    constructor(canvas) {
      this.canvas = canvas;
      this.familyData = D.family;
      this.palettes = D.palettes;
      this.members = [];
      this.membersById = new Map();
      this.clickTargets = [];
      this.obstacles = [];
      this.pulses = [];
      this.particleList = [];
      this.mode = 'menu';
      this.targetId = null;
      this.revealSet = new Set();
      this.t = 0;
      this.clock = new T.Clock();
      this.onFrame = null;
      this.reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.pointer = new T.Vector2();
      this.raycaster = new T.Raycaster();
      this.tmpVec = new T.Vector3();
      this.camLook = new T.Vector3();
      this.avatarDir = new T.Vector3(0, 0, 1);
      this.avatarTargetYaw = 0;
      this.avatarBase = new T.Vector3(AVATAR_START.x, 0.07, AVATAR_START.z);
      this.avatarMoving = false;
      this.avatarWalkPhase = 0;
      this.matCache = new Map();
      this.isCoarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
      // 画质：默认自适应；?fx=low 强制低画质（适合老旧 / 集显电脑），?fx=high 强制高画质（录屏、截图用）。
      let fx = '';
      try { fx = new URLSearchParams(window.location.search).get('fx') || ''; } catch (e) { fx = ''; }
      this.forceLowFx = fx === 'low';
      this.forceHighFx = fx === 'high';
      this.lowFx = this.forceLowFx;
      this.perf = { frames: 0, time: 0 };
      this.qualityReduced = this.forceLowFx;
      this.setupRenderer();
      this.setupScene();
      this.buildGround();
      this.buildPlaza();
      this.buildPathsAndStations();
      this.buildLandmarks();
      this.buildScatter();
      this.buildCharacters();
      this.buildEffects();
      this.resetRun();
      this.setMode('menu');
      this.setView('menu', true);
      this.resize = this.resize.bind(this);
      window.addEventListener('resize', this.resize);
      this.resize();
      this.loop = this.loop.bind(this);
      this.raf = requestAnimationFrame(this.loop);
    }

    /* ------------------------------------------------------------ setup */
    setupRenderer() {
      const renderer = new T.WebGLRenderer({
        canvas: this.canvas, antialias: !this.forceLowFx, alpha: true,
        powerPreference: 'high-performance', preserveDrawingBuffer: true
      });
      renderer.setPixelRatio(this.targetPixelRatio());
      renderer.setClearColor(0x000000, 0);
      renderer.outputEncoding = T.sRGBEncoding;
      renderer.shadowMap.enabled = !this.lowFx;
      renderer.shadowMap.type = T.PCFSoftShadowMap;
      this.renderer = renderer;
      this.maxAniso = renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 1;
    }

    targetPixelRatio() {
      const dpr = window.devicePixelRatio || 1;
      if (this.forceLowFx) return Math.min(dpr, this.isCoarse ? 0.9 : 0.8);
      if (this.lowFx) return Math.min(dpr, 1);
      return Math.min(dpr, this.isCoarse ? 1.4 : 1.8);
    }

    /** 关闭实时阴影并降低渲染分辨率；不会改变游戏玩法、计时或碰撞。 */
    setLowFx(low) {
      low = !!low;
      if (this.lowFx === low) return;
      this.lowFx = low;
      if (low) this.qualityReduced = true;
      const r = this.renderer;
      r.shadowMap.enabled = !low;
      if (this.sun) this.sun.castShadow = !low;
      this.scene.traverse((o) => {
        if (!o.material) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => { if (m && 'needsUpdate' in m) m.needsUpdate = true; });
      });
      this.resize();
    }

    setupScene() {
      this.scene = new T.Scene();
      this.scene.fog = new T.Fog(0xf5e4d2, 48, 96);
      this.camera = new T.PerspectiveCamera(36, 1, 0.1, 160);
      this.scene.add(this.camera);

      const hemi = new T.HemisphereLight(0xfffaf0, 0x91c6a3, 0.92);
      this.scene.add(hemi);
      const sun = new T.DirectionalLight(0xfff1db, 1.02);
      sun.position.set(-12, 25, 14);
      sun.castShadow = !this.lowFx;
      const size = this.forceLowFx ? 512 : (this.isCoarse ? 1024 : 2048);
      sun.shadow.mapSize.set(size, size);
      sun.shadow.camera.left = -27; sun.shadow.camera.right = 27;
      sun.shadow.camera.top = 25; sun.shadow.camera.bottom = -25;
      sun.shadow.camera.near = 1; sun.shadow.camera.far = 65;
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.035;
      sun.target.position.set(0, 0, 0);
      this.scene.add(sun); this.scene.add(sun.target);
      this.scene.add(sun.target);
      this.sun = sun;
      const fill = new T.DirectionalLight(0xc9e3ff, 0.34);
      fill.position.set(16, 12, -18);
      this.scene.add(fill);
    }

    /* --------------------------------------------------------- mesh utils */
    mat(color, opts) {
      const o = opts || {};
      const key = color + '|' + JSON.stringify(o);
      if (this.matCache.has(key)) return this.matCache.get(key);
      const params = Object.assign({ color: color, roughness: 0.82, metalness: 0 }, o);
      const m = new T.MeshStandardMaterial(params);
      this.matCache.set(key, m);
      return m;
    }

    mesh(parent, geo, colorOrMat, x, y, z, o) {
      const opts = o || {};
      const material = typeof colorOrMat === 'string' ? this.mat(colorOrMat, opts.mat) : colorOrMat;
      const m = new T.Mesh(geo, material);
      m.position.set(x || 0, y || 0, z || 0);
      if (opts.rot) m.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
      if (opts.scale !== undefined) {
        if (Array.isArray(opts.scale)) m.scale.set(opts.scale[0], opts.scale[1], opts.scale[2]);
        else m.scale.setScalar(opts.scale);
      }
      m.castShadow = opts.cast !== false;
      m.receiveShadow = opts.receive !== false;
      if (opts.order !== undefined) m.renderOrder = opts.order;
      parent.add(m);
      return m;
    }
    box(parent, w, h, d, color, x, y, z, o) { return this.mesh(parent, new T.BoxGeometry(w, h, d), color, x, y, z, o); }
    cyl(parent, rt, rb, h, seg, color, x, y, z, o) { return this.mesh(parent, new T.CylinderGeometry(rt, rb, h, seg), color, x, y, z, o); }
    sph(parent, r, color, x, y, z, o) {
      const opt = o || {};
      const ws = opt.widthSeg || 14, hs = opt.heightSeg || 10;
      return this.mesh(parent, new T.SphereGeometry(r, ws, hs), color, x, y, z, opt);
    }
    ico(parent, r, color, x, y, z, o) {
      const opt = o || {};
      return this.mesh(parent, new T.IcosahedronGeometry(r, opt.detail === undefined ? 1 : opt.detail), color, x, y, z, Object.assign({ mat: { flatShading: true, roughness: 0.92 } }, opt));
    }
    plane(parent, w, h, material, x, y, z, o) {
      const opt = o || {};
      const m = new T.Mesh(new T.PlaneGeometry(w, h), material);
      m.position.set(x, y, z);
      if (opt.rot) m.rotation.set(opt.rot[0], opt.rot[1], opt.rot[2]);
      m.castShadow = false; m.receiveShadow = opt.receive === true;
      if (opt.order !== undefined) m.renderOrder = opt.order;
      parent.add(m);
      return m;
    }
    textSign(text, bg, fg, border) {
      const tex = makeCanvasTexture(512, 112, (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        roundRectPath(ctx, 5, 6, w - 10, h - 12, 30);
        ctx.fillStyle = bg; ctx.fill();
        ctx.lineWidth = 6; ctx.strokeStyle = border || 'rgba(46,32,51,.9)'; ctx.stroke();
        ctx.font = '900 48px ' + FONT;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = fg;
        ctx.fillText(text, w / 2, h / 2 + 2);
      });
      return new T.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, side: T.DoubleSide });
    }

    /* ------------------------------------------------------------ ground */
    roundedRectShape(w, h, r) {
      const s = new T.Shape();
      const x = -w / 2, y = -h / 2;
      s.moveTo(x + r, y);
      s.lineTo(x + w - r, y);
      s.quadraticCurveTo(x + w, y, x + w, y + r);
      s.lineTo(x + w, y + h - r);
      s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      s.lineTo(x + r, y + h);
      s.quadraticCurveTo(x, y + h, x, y + h - r);
      s.lineTo(x, y + r);
      s.quadraticCurveTo(x, y, x + r, y);
      return s;
    }

    buildGround() {
      // 岛下的浅蓝泻湖，让整块社区像一座漂浮的小岛
      const lagoonMat = new T.MeshBasicMaterial({ color: 0xa8e2e3, transparent: true, opacity: 0.72 });
      const lagoon = new T.Mesh(new T.CircleGeometry(72, 72), lagoonMat);
      lagoon.rotation.x = -Math.PI / 2; lagoon.position.y = -2.05; lagoon.receiveShadow = false;
      this.scene.add(lagoon);
      this.box(this.scene, 200, 0.2, 160, '#8fd7e1', 0, -2.2, 0, { cast: false, receive: false });
      const sandGeo = new T.ExtrudeGeometry(this.roundedRectShape(52, 44, 5), { depth: 0.62, bevelEnabled: true, bevelSize: 0.22, bevelThickness: 0.18, bevelSegments: 2, curveSegments: 10 });
      const sand = this.mesh(this.scene, sandGeo, '#f3d29d', 0, -1.98, 0, { rot: [-Math.PI / 2, 0, 0], cast: false });
      sand.receiveShadow = true;
      const slabGeo = new T.ExtrudeGeometry(this.roundedRectShape(48.4, 40.4, 4.2), { depth: 1.4, bevelEnabled: true, bevelSize: 0.2, bevelThickness: 0.14, bevelSegments: 2, curveSegments: 12 });
      const slab = this.mesh(this.scene, slabGeo, '#8dcc9a', 0, -1.4, 0, { rot: [-Math.PI / 2, 0, 0], cast: false });
      slab.receiveShadow = true;
      // 草地顶层，略高于侧壁，颜色更明亮
      const topGeo = new T.ExtrudeGeometry(this.roundedRectShape(48, 40, 4.0), { depth: 0.06, bevelEnabled: false, curveSegments: 12 });
      const top = this.mesh(this.scene, topGeo, '#99d6a3', 0, -0.06, 0, { rot: [-Math.PI / 2, 0, 0], cast: false });
      top.receiveShadow = true;
      // 草地上几块浅色草皮，打破整片绿色
      const rand = mulberry32(9217);
      for (let i = 0; i < 16; i++) {
        const x = (rand() - 0.5) * 43, z = (rand() - 0.5) * 35;
        const patch = this.mesh(this.scene, new T.CircleGeometry(1.2 + rand() * 1.5, 20), i % 2 ? '#a5dda8' : '#90cf9f', x, 0.008, z, { rot: [-Math.PI / 2, 0, rand() * TAU], cast: false });
        patch.receiveShadow = true;
      }
      // 岛屿四周的木栅栏
      const fenceColor = '#fff2da';
      const postPositions = [];
      for (let x = -21; x <= 21; x += 3.5) { postPositions.push([x, -18.2], [x, 18.2]); }
      for (let z = -14.7; z <= 14.7; z += 3.5) { postPositions.push([-22.3, z], [22.3, z]); }
      postPositions.forEach(([x, z]) => {
        this.cyl(this.scene, 0.11, 0.14, 0.9, 8, fenceColor, x, 0.42, z, { cast: false });
        this.sph(this.scene, 0.15, '#ff8fa8', x, 0.93, z, { scale: [1, 0.8, 1], cast: false, widthSeg: 10, heightSeg: 8 });
      });
      const rail = '#e6cda8';
      for (let x = -19.25; x <= 19.25; x += 3.5) {
        this.box(this.scene, 3.5, 0.09, 0.09, rail, x, 0.58, -18.2, { cast: false });
        this.box(this.scene, 3.5, 0.09, 0.09, rail, x, 0.58, 18.2, { cast: false });
      }
      for (let z = -12.95; z <= 12.95; z += 3.5) {
        this.box(this.scene, 0.09, 0.09, 3.5, rail, -22.3, 0.58, z, { cast: false });
        this.box(this.scene, 0.09, 0.09, 3.5, rail, 22.3, 0.58, z, { cast: false });
      }
    }

    buildPlaza() {
      const g = new T.Group();
      this.scene.add(g);
      const y = 0.03;
      const disc = this.mesh(g, new T.CircleGeometry(5.62, 64), '#f7d9c2', 0, 0.025, 0, { rot: [-Math.PI / 2, 0, 0], cast: false });
      disc.receiveShadow = true;
      this.mesh(g, new T.RingGeometry(4.55, 5.62, 64), '#ffc3b3', 0, 0.034, 0, { rot: [-Math.PI / 2, 0, 0], cast: false });
      this.mesh(g, new T.RingGeometry(2.72, 4.55, 64), '#f9e9d9', 0, 0.036, 0, { rot: [-Math.PI / 2, 0, 0], cast: false });
      this.mesh(g, new T.CircleGeometry(2.72, 56), '#ffe8d2', 0, 0.04, 0, { rot: [-Math.PI / 2, 0, 0], cast: false });
      this.mesh(g, new T.RingGeometry(5.45, 5.75, 64), '#ffad9f', 0, 0.045, 0, { rot: [-Math.PI / 2, 0, 0], cast: false });
      // 广场外圈彩色地砖
      const tileCols = ['#ffb1c4', '#ffd474', '#9edfd1', '#b5ceff', '#ffc59b', '#c6b4ff'];
      for (let i = 0; i < 18; i++) {
        const a = i / 18 * TAU;
        this.box(g, 0.62, 0.03, 0.38, tileCols[i % tileCols.length], Math.cos(a) * 4.98, 0.058, Math.sin(a) * 4.98, { rot: [0, -a + Math.PI / 2, 0], cast: false, mat: { roughness: 0.95 } });
      }
      // 全家福拍照点地贴
      const photoTex = makeCanvasTexture(1024, 1024, (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        ctx.save();
        ctx.translate(w / 2, h / 2);
        ctx.beginPath(); ctx.arc(0, 0, 445, 0, TAU); ctx.fillStyle = 'rgba(255,247,234,.95)'; ctx.fill();
        ctx.lineWidth = 22; ctx.strokeStyle = '#ff8ea8'; ctx.setLineDash([36, 26]); ctx.beginPath(); ctx.arc(0, 0, 405, 0, TAU); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#ffcf46'; star(ctx, 0, -118, 70, 34, 5);
        ctx.fillStyle = '#ff5f58'; star(ctx, 0, -118, 36, 18, 5);
        ctx.font = '900 84px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#2e2033'; ctx.fillText('全家福拍照点', 0, 72);
        ctx.font = '700 46px ' + FONT; ctx.fillStyle = '#a33c1d'; ctx.fillText('HAOJUN FAMILY · 幸福里', 0, 160);
        ctx.restore();
        function star(c, cx, cy, outer, inner, spikes) {
          let rot = Math.PI / 2 * 3; const step = Math.PI / spikes;
          c.beginPath(); c.moveTo(cx, cy - outer);
          for (let i = 0; i < spikes; i++) {
            c.lineTo(cx + Math.cos(rot) * outer, cy + Math.sin(rot) * outer); rot += step;
            c.lineTo(cx + Math.cos(rot) * inner, cy + Math.sin(rot) * inner); rot += step;
          }
          c.closePath(); c.fill();
        }
      });
      photoTex.anisotropy = Math.min(8, this.maxAniso);
      const photoMat = new T.MeshBasicMaterial({ map: photoTex, transparent: true, depthWrite: false, toneMapped: false });
      const photo = this.plane(g, 5.5, 5.5, photoMat, 0, 0.062, 0, { rot: [-Math.PI / 2, 0, 0], order: 1 });
      photo.receiveShadow = false;

      // 广场边的路灯与彩旗
      const posts = [];
      const n = 6, radius = 7.35, topY = 3.75;
      for (let i = 0; i < n; i++) {
        const a = i / n * TAU + 0.27;
        const x = Math.cos(a) * radius, z = Math.sin(a) * radius;
        this.cyl(g, 0.075, 0.11, topY, 10, '#5e4555', x, topY / 2, z);
        this.cyl(g, 0.2, 0.26, 0.24, 10, '#5e4555', x, 0.12, z);
        const globe = this.sph(g, 0.28, '#ffe7a1', x, topY + 0.12, z, { widthSeg: 14, heightSeg: 10, mat: { roughness: 0.5, emissive: '#ffd66c', emissiveIntensity: 0.55 } });
        globe.castShadow = false;
        const cap = this.mesh(g, new T.ConeGeometry(0.34, 0.26, 10), '#5e4555', x, topY + 0.43, z, { cast: false });
        posts.push([x, topY, z]);
      }
      const flagCols = ['#ff6f84', '#ffd15a', '#6ed2b9', '#8b8df1', '#fff6e7', '#ff9a5b'];
      for (let i = 0; i < n; i++) {
        const p1 = posts[i], p2 = posts[(i + 1) % n];
        const dx = p2[0] - p1[0], dz = p2[2] - p1[2];
        const segLen = Math.sqrt(dx * dx + dz * dz);
        const yaw = Math.atan2(dx, dz);
        for (let k = 1; k <= 8; k++) {
          const u = k / 9;
          const px = p1[0] + dx * u, pz = p1[2] + dz * u;
          const py = topY - 0.05 - Math.sin(Math.PI * u) * 0.52;
          const shape = new T.Shape();
          shape.moveTo(-0.18, 0); shape.lineTo(0.18, 0); shape.lineTo(0, -0.4); shape.closePath();
          const geo = new T.ShapeGeometry(shape);
          const mat = new T.MeshBasicMaterial({ color: flagCols[(i + k) % flagCols.length], side: T.DoubleSide, toneMapped: false });
          const flag = new T.Mesh(geo, mat);
          flag.position.set(px, py, pz);
          flag.rotation.y = yaw + Math.PI / 2;
          flag.castShadow = true;
          g.add(flag);
        }
        // 细绳
        const stringGeo = new T.BufferGeometry().setFromPoints([
          new T.Vector3(p1[0], topY - 0.02, p1[2]),
          new T.Vector3((p1[0] + p2[0]) / 2, topY - 0.52, (p1[2] + p2[2]) / 2),
          new T.Vector3(p2[0], topY - 0.02, p2[2])
        ]);
        const line = new T.Line(stringGeo, new T.LineBasicMaterial({ color: '#5e4555', transparent: true, opacity: 0.75 }));
        g.add(line);
        void segLen;
      }
    }

    stationGeometry(member) {
      const r = Math.sqrt(member.x * member.x + member.z * member.z);
      return {
        r: r,
        nx: member.x / r, nz: member.z / r,
        yaw: Math.atan2(-member.x / r, -member.z / r),
        building: new T.Vector3(member.x + member.x / r * 2.78, 0, member.z + member.z / r * 2.78)
      };
    }

    buildPathsAndStations() {
      const cols = ['#fff2da', '#ffe3d4', '#fff0c2', '#dff4ea'];
      this.familyData.forEach((m, index) => {
        const pal = this.palettes[m.palette];
        const sg = this.stationGeometry(m);
        const innerR0 = 5.72;
        const innerR1 = sg.r - 1.82;
        const length = Math.max(0.5, innerR1 - innerR0);
        const midR = (innerR0 + innerR1) / 2;
        const yaw = Math.atan2(sg.nx, sg.nz);
        this.box(this.scene, 1.32, 0.035, length + 0.2, '#dfb999', sg.nx * midR, 0.014, sg.nz * midR, { rot: [0, yaw, 0], cast: false, mat: { roughness: 0.95 } });
        this.box(this.scene, 1.04, 0.045, length, '#f8e5cb', sg.nx * midR, 0.03, sg.nz * midR, { rot: [0, yaw, 0], cast: false, mat: { roughness: 0.95 } });
        let step = 0;
        for (let d = innerR0 + 0.35; d < innerR1 - 0.15; d += 0.92) {
          const side = (step % 2 ? 0.13 : -0.13);
          const st = this.box(this.scene, 0.58, 0.035, 0.34, cols[(index + step) % cols.length], sg.nx * d - sg.nz * side, 0.064, sg.nz * d + sg.nx * side, { rot: [0, yaw + (step % 2 ? 0.14 : -0.1), 0], cast: false, mat: { roughness: 0.96 } });
          st.receiveShadow = true;
          step++;
        }
        // 每人一块彩色小站台
        this.mesh(this.scene, new T.CircleGeometry(1.86, 48), pal.pale, m.x, 0.048, m.z, { rot: [-Math.PI / 2, 0, 0], cast: false });
        this.mesh(this.scene, new T.RingGeometry(1.86, 2.04, 48), pal.primary, m.x, 0.056, m.z, { rot: [-Math.PI / 2, 0, 0], cast: false });
        for (let k = 0; k < 6; k++) {
          const a = k / 6 * TAU + index * 0.7;
          this.cyl(this.scene, 0.13, 0.15, 0.06, 12, k % 2 ? '#fff6e4' : pal.primary, m.x + Math.cos(a) * 1.95, 0.075, m.z + Math.sin(a) * 1.95, { cast: false, mat: { roughness: 0.95 } });
        }
      });
    }

    /* ---------------------------------------------------------- landmarks */
    buildLandmarks() {
      this.familyData.forEach((m) => {
        const sg = this.stationGeometry(m);
        const pal = this.palettes[m.palette];
        const g = this.buildLandmark(m, pal);
        g.position.set(sg.building.x, 0, sg.building.z);
        g.rotation.y = sg.yaw;
        this.scene.add(g);
        this.addLandmarkObstacle(m, sg);
      });
    }

    addObstacle(x, z, r) { this.obstacles.push({ x: x, z: z, r: r }); }

    addLandmarkObstacle(m, sg) {
      if (['breakfast', 'sweet', 'tea', 'repair', 'flower', 'arcade', 'book', 'classroom', 'chunithm'].indexOf(m.landmark) >= 0) {
        this.addObstacle(sg.building.x, sg.building.z, 2.05);
      } else if (m.landmark === 'chess') {
        this.addObstacle(sg.building.x, sg.building.z, 1.35);
      } else if (m.landmark === 'veggie') {
        this.addObstacle(sg.building.x, sg.building.z, 2.05);
      } else if (m.landmark === 'pond') {
        this.addObstacle(sg.building.x, sg.building.z, 2.15);
      }
    }

    buildLandmark(m, pal) {
      const g = new T.Group();
      g.userData.landmark = m.landmark;
      switch (m.landmark) {
        case 'breakfast':
          this.buildShop(g, {
            wall: '#fff0cf', roof: '#d95a3f', trim: '#fffaf0', door: '#b85a32', window: '#ffdc8a',
            awning: ['#ff7a45', '#fff4dd'], foundation: '#f6d4aa', signBg: pal.dark, signFg: '#fffaf2'
          }, m.station);
          this.decorBreakfast(g);
          break;
        case 'garden':
          this.buildGarden(g, pal, m);
          break;
        case 'sweet':
          this.buildShop(g, {
            wall: '#ffe4eb', roof: '#f06f96', trim: '#fffaf3', door: '#b55a86', window: '#bfe9f7',
            awning: ['#ff86a6', '#fff5fa'], foundation: '#fbd4df', signBg: pal.dark, signFg: '#fffaf7'
          }, m.station);
          this.decorSweet(g);
          break;
        case 'chess':
          this.buildChess(g, pal, m);
          break;
        case 'veggie':
          this.buildVeggie(g, pal, m);
          break;
        case 'dance':
          this.buildDance(g, pal, m);
          break;
        case 'pond':
          this.buildPond(g, pal, m);
          break;
        case 'tea':
          this.buildShop(g, {
            wall: '#e2f5ed', roof: '#269e91', trim: '#fffaf0', door: '#7b4c36', window: '#ffe8a7',
            awning: ['#3bb9ad', '#f9f2dd'], foundation: '#cde9dd', signBg: pal.dark, signFg: '#fffaf2'
          }, m.station);
          this.decorTea(g);
          break;
        case 'repair':
          this.buildShop(g, {
            wall: '#e8edf8', roof: '#4a6ec2', trim: '#fff8e8', door: '#49516c', window: '#b9e4f4',
            awning: ['#5f86d6', '#fff2c6'], foundation: '#cfdcf5', signBg: pal.dark, signFg: '#fffaf2'
          }, m.station);
          this.decorRepair(g);
          break;
        case 'flower':
          this.buildShop(g, {
            wall: '#edf7e8', roof: '#2c9a70', trim: '#fffaf0', door: '#8c5a3c', window: '#d4efff',
            awning: ['#55bf99', '#fff2dc'], foundation: '#d1ebd9', signBg: pal.dark, signFg: '#fffaf2'
          }, m.station);
          this.decorFlower(g);
          break;
        case 'court':
          this.buildCourt(g, pal, m);
          break;
        case 'arcade':
          this.buildShop(g, {
            wall: '#5a4ba8', roof: '#3a2c70', trim: '#ffe17a', door: '#2e2554', window: '#6be3ea',
            awning: ['#8a76e6', '#ffd25e'], foundation: '#b9adf4', signBg: pal.dark, signFg: '#fff7d4'
          }, m.station, true);
          this.decorArcade(g);
          break;
        case 'book':
          this.buildShop(g, {
            wall: '#e1ecfb', roof: '#4c78b8', trim: '#fffaf0', door: '#6c4d40', window: '#ffe8ad',
            awning: ['#7da9e8', '#fff5df'], foundation: '#cfdef6', signBg: pal.dark, signFg: '#fffaf2'
          }, m.station);
          this.decorBook(g);
          break;
        case 'zhongli':
          this.buildShop(g, {
            wall: '#3c3233', roof: '#6e4a16', trim: '#f1d38a', door: '#2a2223', window: '#ffe19a',
            awning: ['#d6a643', '#2e2527'], foundation: '#c8aa76', signBg: pal.dark, signFg: '#fff0c8'
          }, m.station);
          this.decorZhongli(g, pal);
          break;
        case 'classroom':
          this.buildShop(g, {
            wall: '#fff0cd', roof: '#c65336', trim: '#fffaf0', door: '#7a4b32', window: '#bfe4ee',
            awning: ['#e28556', '#fff3d8'], foundation: '#e8cda7', signBg: pal.dark, signFg: '#fff7e4'
          }, m.station);
          this.decorClassroom(g, pal);
          break;
        case 'chunithm':
          this.buildShop(g, {
            wall: '#4e458f', roof: '#2a235a', trim: '#93e6f1', door: '#241d45', window: '#84e4ff',
            awning: ['#6a5bd1', '#8cf2ff'], foundation: '#bdb5f0', signBg: pal.dark, signFg: '#f4f0ff'
          }, m.station);
          this.decorChunithm(g, pal);
          break;
        default:
          break;
      }
      return g;
    }

    buildShop(g, cfg, stationName, neon) {
      // 底座与墙体
      this.box(g, 3.56, 0.22, 2.46, cfg.foundation, 0, 0.11, 0);
      this.box(g, 3.05, 2.55, 1.95, cfg.wall, 0, 1.495, 0);
      this.box(g, 3.16, 0.1, 2.06, cfg.trim, 0, 2.66, 0, { cast: false });
      // 四棱锥屋顶
      this.mesh(g, new T.ConeGeometry(2.58, 1.25, 4), cfg.roof, 0, 3.395, 0, { rot: [0, Math.PI / 4, 0] });
      this.sph(g, 0.15, '#ffd166', 0, 4.07, 0, { widthSeg: 12, heightSeg: 8, mat: { roughness: 0.4, metalness: 0.25, emissive: '#b17709', emissiveIntensity: 0.18 } });
      // 门
      this.box(g, 0.82, 1.4, 0.08, cfg.door, 0.72, 0.94, 1.022);
      this.sph(g, 0.048, '#ffd166', 0.48, 1.02, 1.075, { widthSeg: 10, heightSeg: 8, cast: false });
      this.box(g, 1.02, 0.13, 0.42, cfg.trim, 0.72, 0.225, 1.19, { cast: false });
      // 橱窗
      this.box(g, 0.95, 0.78, 0.07, cfg.trim, -0.72, 1.56, 1.022);
      const glassMat = this.mat(cfg.window, { roughness: 0.32, metalness: 0.05, emissive: cfg.window, emissiveIntensity: 0.24 });
      this.box(g, 0.78, 0.61, 0.1, glassMat, -0.72, 1.56, 1.048, { cast: false });
      this.box(g, 0.045, 0.63, 0.12, cfg.trim, -0.72, 1.56, 1.058, { cast: false });
      this.box(g, 0.8, 0.045, 0.12, cfg.trim, -0.72, 1.56, 1.058, { cast: false });
      // 遮阳棚与波浪边
      const awningTex = makeCanvasTexture(512, 128, (ctx, w, h) => {
        ctx.fillStyle = cfg.awning[0]; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = cfg.awning[1];
        for (let i = 0; i < 8; i += 2) ctx.fillRect(i * 64, 0, 64, h);
      });
      const awningMat = new T.MeshStandardMaterial({ map: awningTex, roughness: 0.86 });
      this.box(g, 3.2, 0.09, 0.88, awningMat, 0, 2.705, 1.4, { rot: [0.3, 0, 0] });
      for (let i = 0; i < 6; i++) {
        this.sph(g, 0.115, i % 2 ? cfg.awning[1] : cfg.awning[0], -1.25 + i * 0.5, 2.56, 1.82, { scale: [1, 0.68, 0.7], cast: false, widthSeg: 10, heightSeg: 8 });
      }
      // 店招
      if (stationName) {
        const signMat = this.textSign(stationName, cfg.signBg, cfg.signFg);
        this.plane(g, 2.38, 0.53, signMat, 0, 2.22, 1.065);
        if (neon) {
          this.box(g, 2.5, 0.04, 0.04, '#ffe17a', 0, 2.51, 1.07, { cast: false, mat: { emissive: '#ffd15a', emissiveIntensity: 0.6 } });
          for (let i = 0; i < 4; i++) this.sph(g, 0.055, ['#6be3ea', '#ff7e9e', '#ffe17a', '#87f0bf'][i], -0.85 + i * 0.57, 2.53, 1.08, { cast: false, widthSeg: 8, heightSeg: 6 });
        }
      }
    }

    flower(parent, x, y, z, petalColor, size, centerColor) {
      const s = size || 0.13;
      this.cyl(parent, s * 0.12, s * 0.16, 0.42, 6, '#4f9b69', x, y + 0.21, z, { cast: false });
      this.ico(parent, s, petalColor, x, y + 0.52, z, { detail: 0, cast: false, mat: { flatShading: false, roughness: 0.85 } });
      this.sph(parent, s * 0.5, centerColor || '#ffcf46', x, y + 0.56, z + s * 0.48, { cast: false, widthSeg: 8, heightSeg: 6 });
      // 两片叶子
      this.box(parent, s * 1.3, 0.035, s * 0.55, '#6dbb7b', x + s * 0.55, y + 0.27, z, { rot: [0, 0, -0.45], cast: false });
    }

    decorBreakfast(g) {
      // 早餐铺：蒸笼、豆浆桶、热气
      this.cyl(g, 0.48, 0.44, 0.68, 18, '#c98d50', -2.0, 0.5, 0.65);
      this.cyl(g, 0.5, 0.5, 0.1, 18, '#e4b57c', -2.0, 0.88, 0.65);
      this.cyl(g, 0.37, 0.34, 0.28, 16, '#f4d29b', -2.0, 1.07, 0.65);
      this.cyl(g, 0.39, 0.39, 0.07, 16, '#d9a366', -2.0, 1.245, 0.65);
      for (let i = 0; i < 3; i++) {
        this.sph(g, 0.13 - i * 0.018, '#ffffff', -2.0 + Math.sin(i * 1.8) * 0.16, 1.45 + i * 0.27, 0.65, { cast: false, widthSeg: 10, heightSeg: 8, mat: { transparent: true, opacity: 0.62 - i * 0.13, roughness: 1 } });
      }
      this.cyl(g, 0.23, 0.26, 0.48, 14, '#f9d678', 2.08, 0.3, 0.62);
      this.cyl(g, 0.26, 0.26, 0.07, 14, '#e9b955', 2.08, 0.57, 0.62);
      this.box(g, 0.7, 0.42, 0.08, '#8e532f', 2.02, 0.78, 0.6, { rot: [0.3, 0, 0], cast: false });
    }

    decorSweet(g) {
      // 巨型冰激凌
      this.mesh(g, new T.CylinderGeometry(0.06, 0.36, 0.95, 16), '#d8a05c', 2.02, 0.6, 0.58);
      this.sph(g, 0.38, '#ff9fb7', 2.02, 1.22, 0.58);
      this.sph(g, 0.33, '#ffe38c', 1.93, 1.56, 0.58);
      this.sph(g, 0.28, '#b2e0c0', 2.08, 1.85, 0.6);
      this.sph(g, 0.1, '#ff5f6d', 2.08, 2.17, 0.62, { widthSeg: 10, heightSeg: 8 });
      // 棒棒糖
      this.cyl(g, 0.045, 0.045, 1.15, 10, '#fff8eb', -2.05, 0.68, 0.68, { cast: false });
      this.mesh(g, new T.CylinderGeometry(0.33, 0.33, 0.09, 24), '#ff8eb4', -2.05, 1.4, 0.68, { rot: [Math.PI / 2, 0, 0], cast: false });
      this.mesh(g, new T.CylinderGeometry(0.19, 0.19, 0.105, 24), '#fff3f6', -2.05, 1.4, 0.68, { rot: [Math.PI / 2, 0, 0], cast: false });
      this.mesh(g, new T.CylinderGeometry(0.08, 0.08, 0.12, 20), '#ffd15a', -2.05, 1.4, 0.68, { rot: [Math.PI / 2, 0, 0], cast: false });
    }

    decorFlower(g) {
      // 花桶与花环
      for (let side = -1; side <= 1; side += 2) {
        const x = side * 2.05;
        this.cyl(g, 0.29, 0.22, 0.46, 14, '#b6d6cf', x, 0.3, 0.7);
        for (let i = 0; i < 5; i++) {
          const a = i * 1.26;
          this.cyl(g, 0.022, 0.022, 0.68, 6, '#4f9b69', x + Math.cos(a) * 0.15, 0.85, 0.7 + Math.sin(a) * 0.14, { rot: [Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3], cast: false });
          this.sph(g, 0.16, ['#ff8fb0', '#ffd15a', '#ff9d62', '#fff5e0', '#b6b3ff'][i], x + Math.cos(a) * 0.22, 1.22, 0.7 + Math.sin(a) * 0.2, { widthSeg: 10, heightSeg: 8 });
          this.sph(g, 0.06, '#8b5a2b', x + Math.cos(a) * 0.3, 1.26, 0.7 + Math.sin(a) * 0.28, { cast: false, widthSeg: 8, heightSeg: 6 });
        }
      }
      for (let i = 0; i < 5; i++) {
        const x = -0.78 + i * 0.39;
        this.flower(g, x, 0.86, 1.11, ['#ff8fb0', '#ffd15a', '#fff5e0', '#ff9d62', '#b6b3ff'][i], 0.11, '#ffcf46');
        this.box(g, 0.36, 0.22, 0.25, '#d29766', x, 0.9, 1.07, { cast: false });
      }
    }

    decorTea(g) {
      // 红灯笼与茶桌
      for (let side = -1; side <= 1; side += 2) {
        const x = side * 1.86;
        this.sph(g, 0.25, '#ff685b', x, 2.25, 1.28, { scale: [0.92, 1.04, 0.92], widthSeg: 12, heightSeg: 10, mat: { roughness: 0.55 } });
        this.cyl(g, 0.15, 0.15, 0.06, 14, '#ffd166', x, 2.51, 1.28, { cast: false });
        this.cyl(g, 0.15, 0.15, 0.06, 14, '#ffd166', x, 1.99, 1.28, { cast: false });
        this.cyl(g, 0.035, 0.045, 0.3, 6, '#ffd166', x, 1.8, 1.28, { cast: false });
        this.box(g, 0.22, 0.4, 0.035, '#ffb03b', x, 1.6, 1.28, { cast: false });
      }
      this.cyl(g, 0.055, 0.08, 0.6, 10, '#8c5d3e', -2.02, 0.45, 0.7);
      this.cyl(g, 0.44, 0.44, 0.07, 20, '#8c5d3e', -2.02, 0.78, 0.7);
      this.cyl(g, 0.15, 0.17, 0.28, 14, '#f8efe2', -2.02, 0.96, 0.7);
      this.sph(g, 0.07, '#9b6a43', -2.02, 1.13, 0.7, { cast: false });
      this.cyl(g, 0.075, 0.085, 0.12, 12, '#8acbb9', -1.68, 0.88, 0.74);
      this.cyl(g, 0.075, 0.085, 0.12, 12, '#8acbb9', -2.32, 0.88, 0.62);
    }

    decorRepair(g) {
      // 轮胎、工具箱、打气筒
      const tires = [[2.05, 0.2, 0.55, '#332d3b'], [2.05, 0.46, 0.55, '#403849'], [2.05, 0.72, 0.55, '#332d3b']];
      tires.forEach(([x, y, z, c], i) => {
        this.mesh(g, new T.TorusGeometry(0.33, 0.125, 10, 20), c, x + (i % 2 ? 0.04 : 0), y, z, { rot: [Math.PI / 2, 0, 0] });
        this.cyl(g, 0.15, 0.15, 0.18, 14, '#d7d4da', x + (i % 2 ? 0.04 : 0), y, z, { cast: false });
      });
      this.box(g, 0.62, 0.35, 0.34, '#e86b47', -2.08, 0.35, 0.65);
      this.box(g, 0.68, 0.07, 0.38, '#ba4c35', -2.08, 0.55, 0.65, { cast: false });
      this.box(g, 0.25, 0.045, 0.06, '#4b3e49', -2.08, 0.62, 0.65, { rot: [0, 0, 0.12], cast: false });
      this.cyl(g, 0.035, 0.035, 0.82, 8, '#fff1c9', 1.55, 0.6, 1.02, { rot: [0, 0, 0.75], cast: false });
      this.cyl(g, 0.11, 0.11, 0.06, 12, '#4a4b5c', 1.84, 0.86, 1.02, { rot: [0, 0, 0.75], cast: false });
    }

    decorArcade(g) {
      // 街机柜
      const x = -2.08, z = 0.42;
      this.box(g, 0.72, 1.6, 0.55, '#3d2e6c', x, 0.86, z);
      this.box(g, 0.76, 0.18, 0.58, '#ffcf46', x, 1.72, z, { cast: false });
      this.box(g, 0.55, 0.42, 0.04, '#6be3ea', x, 1.32, z + 0.29, { cast: false, mat: { emissive: '#45cfda', emissiveIntensity: 0.55, roughness: 0.3 } });
      this.box(g, 0.56, 0.09, 0.32, '#f094bf', x, 1.03, z + 0.38, { rot: [0.28, 0, 0], cast: false });
      this.cyl(g, 0.035, 0.035, 0.17, 8, '#322a4f', x - 0.12, 1.15, z + 0.38, { cast: false });
      this.sph(g, 0.07, '#ff5f6d', x - 0.12, 1.25, z + 0.38, { widthSeg: 10, heightSeg: 8, cast: false });
      for (let i = 0; i < 3; i++) this.sph(g, 0.048, ['#ffd15a', '#6be3ea', '#ff7e9e'][i], x + 0.02 + i * 0.1, 1.12, z + 0.48, { cast: false, widthSeg: 8, heightSeg: 6 });
      // 门口彩色星星灯
      for (let i = 0; i < 4; i++) this.sph(g, 0.1, ['#ffe17a', '#6be3ea', '#ff8eb4', '#b9a3ff'][i], 2.08, 1.0 + i * 0.3, 0.68, { cast: false, widthSeg: 10, heightSeg: 8, mat: { emissive: ['#ffe17a', '#6be3ea', '#ff8eb4', '#b9a3ff'][i], emissiveIntensity: 0.35 } });
    }

    decorBook(g) {
      // 书堆与羽毛笔招牌
      const cols = ['#ff8fb0', '#7da9e8', '#ffcf46', '#65c4a7', '#b8a2f0'];
      for (let i = 0; i < 4; i++) {
        this.box(g, 0.95 - i * 0.08, 0.16, 0.62, cols[i], 2.06 + (i % 2 ? 0.06 : -0.04), 0.14 + i * 0.165, 0.58, { rot: [0, i % 2 ? 0.26 : -0.16, 0] });
        this.box(g, 0.78 - i * 0.08, 0.105, 0.64, '#fff5dd', 2.06 + (i % 2 ? 0.06 : -0.04), 0.14 + i * 0.165, 0.585, { rot: [0, i % 2 ? 0.26 : -0.16, 0], cast: false });
      }
      this.box(g, 0.35, 0.42, 0.35, '#dca15f', -2.02, 0.26, 0.66);
      this.cyl(g, 0.02, 0.025, 1.1, 8, '#fff5dd', -2.02, 0.95, 0.66);
      this.mesh(g, new T.ConeGeometry(0.13, 0.45, 8), '#ffd15a', -2.02, 1.62, 0.66, { rot: [0, 0, 0.18], cast: false });
      this.box(g, 0.24, 0.5, 0.25, '#ff8fb0', -2.02, 0.25, 1.02, { rot: [0, 0.3, 0.2] });
      this.box(g, 0.2, 0.42, 0.23, '#7da9e8', -1.74, 0.2, 0.98, { rot: [0, -0.2, -0.16] });
    }

    decorZhongli(g, pal) {
      // 钟离应援茶座：岩元素方碑、茶桌茶壶和金色岩晶
      const gold = '#e7c36b';
      this.box(g, 0.58, 1.68, 0.36, '#3a3132', -2.02, 0.86, 0.55);
      this.box(g, 0.7, 0.16, 0.46, gold, -2.02, 1.76, 0.55, { cast: false });
      this.mesh(g, new T.OctahedronGeometry(0.28, 0), '#ffcf46', -2.02, 2.2, 0.55, { mat: { emissive: '#b68101', emissiveIntensity: 0.48, roughness: 0.25, metalness: 0.4 }, cast: false });
      this.box(g, 0.38, 0.38, 0.04, '#f6d98f', -2.02, 1.1, 0.745, { cast: false });
      this.cyl(g, 0.42, 0.42, 0.08, 18, '#6b4b32', 2.04, 0.58, 0.62);
      this.cyl(g, 0.065, 0.09, 0.48, 10, '#4a372a', 2.04, 0.32, 0.62);
      this.sph(g, 0.17, '#c49a5b', 2.04, 0.77, 0.62, { scale: [1, 0.78, 1], widthSeg: 12, heightSeg: 8 });
      this.cyl(g, 0.025, 0.035, 0.22, 8, gold, 2.23, 0.81, 0.62, { rot: [0, 0, -0.7], cast: false });
      [-1, 1].forEach((side) => {
        this.mesh(g, new T.OctahedronGeometry(0.15, 0), '#ffcf46', side * 2.58, 0.34, 1.0, { mat: { emissive: '#b68101', emissiveIntensity: 0.35, metalness: 0.3, roughness: 0.35 } });
        this.box(g, 0.46, 0.22, 0.34, '#5a4031', side * 2.58, 0.12, 0.38, { rot: [0, side * 0.3, 0], cast: false });
      });
    }

    decorClassroom(g, pal) {
      // 教室门口的黑板报：阿俊就是对着它打「宛城，炎上！！」的
      this.box(g, 0.12, 1.56, 0.11, '#6e4d36', 2.02, 0.78, 0.58);
      this.box(g, 1.38, 0.98, 0.09, '#24463b', 2.02, 1.65, 0.58);
      this.box(g, 1.46, 0.085, 0.25, '#c98e52', 2.02, 1.15, 0.68, { cast: false });
      this.plane(g, 1.21, 0.64, this.textSign('宛城，炎上！！', '#24463b', '#fff2c6', 'rgba(255,255,255,.12)'), 2.02, 1.68, 0.633, { order: 2 });
      [-0.36, -0.12, 0.16, 0.35].forEach((dx, i) => this.box(g, 0.07, 0.21, 0.03, ['#ffd15a', '#ff8a8a', '#9cd9ff', '#fff4db'][i], 2.02 + dx, 1.255, 0.72, { rot: [0, 0, (i - 1.5) * 0.08], cast: false }));
      // 粉笔音符与红色节拍记号
      this.cyl(g, 0.1, 0.1, 0.028, 16, '#ffcf46', 2.49, 1.37, 0.68, { rot: [Math.PI / 2, 0, 0], cast: false });
      this.box(g, 0.035, 0.31, 0.035, '#fff3c9', 2.57, 1.48, 0.68, { cast: false });
      this.box(g, 0.3, 0.03, 0.03, '#ff8d7a', 2.4, 1.25, 0.7, { rot: [0, 0, -0.35], cast: false });
      // 小黑板前还留着一只「宛城」应援色纸袋
      this.box(g, 0.48, 0.38, 0.3, '#e94f37', 2.3, 0.24, 1.08, { rot: [0, 0.2, 0], cast: false });
      this.box(g, 0.48, 0.08, 0.32, '#fff1d1', 2.3, 0.45, 1.08, { rot: [0, 0.2, 0], cast: false });
    }

    decorChunithm(g, pal) {
      // 中二节奏机台：Acid God 正在选曲画面，旁边是很有存在感的「天魔咆哮」气浪
      this.box(g, 0.84, 1.78, 0.58, '#2d235e', 2.05, 0.91, 0.56);
      this.box(g, 0.92, 0.14, 0.66, '#89eef5', 2.05, 1.82, 0.56, { cast: false, mat: { emissive: '#44cfdb', emissiveIntensity: 0.35 } });
      this.box(g, 0.64, 0.4, 0.05, '#171333', 2.05, 1.43, 0.86, { cast: false });
      this.plane(g, 0.58, 0.27, this.textSign('Acid God', '#1c1640', '#86f7ff', 'rgba(134,247,255,.45)'), 2.05, 1.45, 0.892, { order: 2 });
      this.box(g, 0.65, 0.095, 0.36, '#ffca55', 2.05, 1.095, 0.9, { rot: [0.25, 0, 0], cast: false });
      this.box(g, 0.59, 0.055, 0.34, '#fff4d4', 2.05, 1.14, 0.91, { rot: [0.25, 0, 0], cast: false });
      [-1, 1].forEach((side) => {
        this.mesh(g, new T.TorusGeometry(0.14, 0.045, 8, 20), side > 0 ? '#ff8dc7' : '#83edff', 2.05 + side * 0.51, 0.92, 0.61, { cast: false, mat: { emissive: side > 0 ? '#9d2f77' : '#2b7ba0', emissiveIntensity: 0.3 } });
        this.sph(g, 0.13, side > 0 ? '#ff7db9' : '#65dcff', 2.05 + side * 0.32, 1.69, 0.88, { widthSeg: 12, heightSeg: 8, cast: false });
      });
      // 天魔咆哮：从机台边冒出来的金色气浪与三道嫌弃的「挪远」脚印
      [0, 1, 2].forEach((i) => {
        this.mesh(g, new T.TorusGeometry(0.17 + i * 0.06, 0.03, 6, 18, Math.PI * 1.25), '#f3d067', 2.05 - i * 0.17, 1.74 + i * 0.12, 0.97, { rot: [0.25, 0, 0.65 + i * 0.25], cast: false, mat: { transparent: true, opacity: 0.78 - i * 0.14 } });
        this.sph(g, 0.065 + i * 0.012, '#b9d78c', 2.68 + i * 0.18, 0.78 + i * 0.1, 0.84 - i * 0.12, { widthSeg: 10, heightSeg: 7, cast: false, mat: { transparent: true, opacity: 0.55 } });
      });
      this.plane(g, 0.9, 0.23, this.textSign('天 魔 咆 哮', '#3a2f17', '#ffe68a', 'rgba(255,214,90,.35)'), 2.24, 2.22, 0.96, { rot: [0, 0, -0.08], order: 2 });
      this.box(g, 0.15, 0.035, 0.4, '#93e6f1', 2.84, 0.07, 1.03, { rot: [0, 0.22, 0], cast: false });
      this.box(g, 0.15, 0.035, 0.4, '#93e6f1', 3.16, 0.07, 1.0, { rot: [0, 0.42, 0], cast: false });
    }

    /* ---------------------------------------------- open-air landmarks */
    buildGarden(g, pal, m) {
      // 花园拱门
      const archMat = '#fff6e7';
      this.cyl(g, 0.11, 0.14, 2.3, 10, archMat, -1.35, 1.15, 0.35);
      this.cyl(g, 0.11, 0.14, 2.3, 10, archMat, 1.35, 1.15, 0.35);
      this.mesh(g, new T.TorusGeometry(1.35, 0.13, 10, 36, Math.PI), archMat, 0, 2.3, 0.35);
      for (let i = 0; i <= 10; i++) {
        const a = i / 10 * Math.PI;
        const x = Math.cos(a) * 1.35, y = 2.3 + Math.sin(a) * 1.35;
        const col = ['#ff83a7', '#ffd15a', '#fff8e8', '#ffa56d', '#c3a6ff'][i % 5];
        this.sph(g, 0.18, col, x, y, 0.5, { widthSeg: 12, heightSeg: 8 });
        this.sph(g, 0.06, '#ffcf46', x, y, 0.68, { cast: false, widthSeg: 8, heightSeg: 6 });
        if (i % 2 === 0) {
          this.sph(g, 0.16, '#69b77f', x + 0.17, y - 0.14, 0.44, { widthSeg: 10, heightSeg: 6, mat: { flatShading: true } });
        }
      }
      // 两侧花圃
      for (let side = -1; side <= 1; side += 2) {
        this.box(g, 1.05, 0.36, 0.74, '#fff3dd', side * 2.02, 0.24, 0.58, { rot: [0, side * 0.18, 0] });
        for (let i = 0; i < 7; i++) {
          const fx = side * 2.02 + (i % 4 - 1.5) * 0.22;
          const fz = 0.48 + Math.floor(i / 4) * 0.25 + (i % 2) * 0.06;
          this.flower(g, fx, 0.4, fz, ['#ff83a7', '#ffd15a', '#fff8e8', '#ff9d62', '#c3a6ff'][(i + (side > 0 ? 2 : 0)) % 5], 0.12, '#ffcf46');
        }
      }
      // 长椅
      this.box(g, 1.5, 0.14, 0.45, '#d6a171', 0, 0.58, 1.65);
      this.box(g, 1.5, 0.6, 0.11, '#d6a171', 0, 0.95, 1.91, { rot: [-0.16, 0, 0] });
      [-0.6, 0.6].forEach((x) => { this.box(g, 0.12, 0.58, 0.4, '#8c5c3f', x, 0.3, 1.65); });
      // 树下的小浇水壶
      this.cyl(g, 0.19, 0.22, 0.3, 14, pal.primary, -2.2, 0.2, 1.35);
      this.box(g, 0.06, 0.06, 0.5, pal.primary, -1.95, 0.33, 1.48, { rot: [0.5, -0.55, 0] });
      // 花瓣小路，围绕脚下
      for (let i = 0; i < 8; i++) {
        const a = i * 0.9;
        this.box(g, 0.22, 0.025, 0.13, ['#ff9bb8', '#ffd15a', '#fff6e3'][i % 3], Math.cos(a) * 0.75, 0.05, 0.3 + Math.sin(a) * 0.5, { rot: [0, a, 0], cast: false });
      }
    }

    buildChess(g, pal, m) {
      // 棋亭地台
      this.cyl(g, 1.95, 2.05, 0.16, 28, '#f4ddc4', 0, 0.08, 0.1, { cast: false });
      this.cyl(g, 1.58, 1.62, 0.1, 28, '#ffd9bd', 0, 0.19, 0.1, { cast: false });
      const red = '#b95055', deep = '#8e353f';
      // 四根柱子与横梁
      [[-1.35, -1.05], [1.35, -1.05], [-1.35, 1.12], [1.35, 1.12]].forEach(([x, z]) => {
        this.cyl(g, 0.11, 0.14, 2.55, 12, deep, x, 1.48, z);
        this.cyl(g, 0.17, 0.18, 0.12, 12, '#ffd166', x, 0.29, z, { cast: false });
      });
      this.box(g, 3.0, 0.16, 0.18, deep, 0, 2.75, -1.05);
      this.box(g, 3.0, 0.16, 0.18, deep, 0, 2.75, 1.12);
      this.box(g, 0.18, 0.16, 2.35, deep, -1.35, 2.75, 0.04);
      this.box(g, 0.18, 0.16, 2.35, deep, 1.35, 2.75, 0.04);
      // 双层飞檐
      this.mesh(g, new T.ConeGeometry(2.6, 1.12, 4), red, 0, 3.35, 0.03, { rot: [0, Math.PI / 4, 0] });
      this.mesh(g, new T.ConeGeometry(1.25, 0.8, 4), '#cb5a5f', 0, 4.12, 0.03, { rot: [0, Math.PI / 4, 0] });
      this.sph(g, 0.16, '#ffd166', 0, 4.63, 0.03, { widthSeg: 12, heightSeg: 8, mat: { metalness: 0.25, roughness: 0.4 } });
      // 石桌与棋盘
      this.cyl(g, 0.2, 0.27, 0.62, 14, '#cbb7aa', 0, 0.53, 0.12);
      this.cyl(g, 0.66, 0.66, 0.13, 26, '#fff4e2', 0, 0.89, 0.12);
      const boardTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
        ctx.fillStyle = '#f1d2a2'; ctx.fillRect(0, 0, w, h);
        for (let i = 0; i <= 8; i++) {
          ctx.strokeStyle = '#6d4c37'; ctx.lineWidth = i % 8 === 0 ? 6 : 3;
          ctx.beginPath(); ctx.moveTo(i / 8 * w, 0); ctx.lineTo(i / 8 * w, h); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(0, i / 8 * h); ctx.lineTo(w, i / 8 * h); ctx.stroke();
        }
        ctx.fillStyle = '#6d4c37'; ctx.font = '900 54px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('楚 河', w * 0.5, h * 0.5 + 4);
      });
      const board = this.plane(g, 0.72, 0.72, new T.MeshStandardMaterial({ map: boardTex, roughness: 0.9 }), 0, 0.962, 0.12, { rot: [-Math.PI / 2, 0, 0] });
      board.receiveShadow = true;
      // 棋子
      const pieces = [[-0.22, -0.16, '#a64043'], [0.16, -0.2, '#a64043'], [-0.08, 0.13, '#383040'], [0.24, 0.2, '#383040'], [0.02, -0.02, '#a64043']];
      pieces.forEach(([x, z, c], i) => {
        this.cyl(g, 0.075, 0.085, 0.065, 14, '#fff1d6', x, 1.01, 0.12 + z);
        this.cyl(g, 0.048, 0.048, 0.072, 12, c, x, 1.015, 0.12 + z, { cast: false });
        void i;
      });
      // 石鼓凳
      [-0.95, 0.95].forEach((x) => {
        this.cyl(g, 0.29, 0.34, 0.42, 16, '#d6c0b2', x, 0.41, 0.32);
        this.cyl(g, 0.33, 0.33, 0.08, 16, '#f1dfd0', x, 0.66, 0.32, { cast: false });
      });
      // 蒲扇
      this.mesh(g, new T.CylinderGeometry(0.24, 0.24, 0.04, 20), '#f4d27e', 1.12, 0.82, 0.95, { rot: [Math.PI / 2, 0.2, 0] });
      this.cyl(g, 0.035, 0.035, 0.44, 8, '#a7794c', 1.12, 0.63, 0.93, { cast: false });
    }

    buildVeggie(g, pal, m) {
      // 抬高式菜畦
      this.box(g, 3.55, 0.22, 2.5, '#e8c9a0', 0, 0.17, 0);
      this.box(g, 3.3, 0.13, 2.25, '#aa7654', 0, 0.32, 0, { cast: false });
      const rows = [-0.72, 0, 0.72];
      rows.forEach((z, r) => {
        for (let i = 0; i < 5; i++) {
          const x = -1.25 + i * 0.625;
          if (r === 2 && i < 3) {
            // 胡萝卜：橙色的肩膀露在土上
            this.mesh(g, new T.ConeGeometry(0.18, 0.42, 10), '#ff984c', x, 0.5, z, { rot: [Math.PI, 0, 0] });
            for (let k = 0; k < 3; k++) this.box(g, 0.05, 0.42, 0.07, '#4b9c69', x + (k - 1) * 0.1, 0.82, z + (k % 2 ? 0.07 : -0.05), { rot: [0.1, 0, (k - 1) * 0.38], cast: false });
          } else {
            this.ico(g, 0.3, r === 1 ? '#66bc7c' : '#79c98c', x, 0.56, z, { detail: 1, mat: { flatShading: true, roughness: 0.9 } });
            this.ico(g, 0.2, '#bfe29c', x + 0.04, 0.62, z + 0.08, { detail: 1, mat: { flatShading: true, roughness: 0.9 } });
            this.sph(g, 0.19, '#8ed39a', x - 0.17, 0.55, z, { scale: [1, 0.65, 1], widthSeg: 10, heightSeg: 8 });
          }
        }
      });
      // 小围栏，前面留一个入口
      const wood = '#f6e3c1', woodDark = '#d9bd96';
      [[-1.86, -1.36], [1.86, -1.36], [-1.86, -0.46], [1.86, -0.46], [-1.86, 0.46], [1.86, 0.46], [-1.86, 1.36], [1.86, 1.36]].forEach(([x, z]) => {
        this.box(g, 0.13, 0.88, 0.13, wood, x, 0.44, z);
        this.sph(g, 0.11, woodDark, x, 0.93, z, { scale: [1, 0.7, 1], widthSeg: 8, heightSeg: 6, cast: false });
      });
      [-1.1, -0.3, 0.3, 1.1].forEach((z) => {
        this.box(g, 0.08, 0.11, 0.92, wood, -1.86, 0.4, z, { cast: false });
        this.box(g, 0.08, 0.11, 0.92, wood, 1.86, 0.4, z, { cast: false });
        this.box(g, 0.08, 0.11, 0.92, wood, -1.86, 0.7, z, { cast: false });
        this.box(g, 0.08, 0.11, 0.92, wood, 1.86, 0.7, z, { cast: false });
      });
      [-1.25, -0.42, 0.42, 1.25].forEach((x) => {
        this.box(g, 0.87, 0.11, 0.08, wood, x, 0.4, -1.36, { cast: false });
        this.box(g, 0.87, 0.11, 0.08, wood, x, 0.7, -1.36, { cast: false });
      });
      // 小板凳上的菜篮
      this.cyl(g, 0.34, 0.34, 0.1, 18, '#bb9254', 2.22, 0.48, 1.04);
      [[-0.15, 0.06], [0.08, -0.06], [0.19, 0.08], [-0.03, 0.12]].forEach(([dx, dz], i) => {
        this.sph(g, 0.17, i % 2 ? '#83cf91' : '#62b779', 2.22 + dx, 0.61, 1.04 + dz, { widthSeg: 10, heightSeg: 8 });
      });
      this.mesh(g, new T.TorusGeometry(0.33, 0.035, 8, 20, Math.PI), '#bb9254', 2.22, 0.55, 1.04);
    }

    buildDance(g, pal, m) {
      // 彩色舞池
      const tileCols = ['#ff8fb0', '#ffd15a', '#73d5be', '#b5a1ff', '#ffa36c', '#8cbff5'];
      for (let ix = 0; ix < 4; ix++) {
        for (let iz = 0; iz < 4; iz++) {
          this.box(g, 0.79, 0.07, 0.69, tileCols[(ix + iz * 2) % tileCols.length], -1.22 + ix * 0.81, 0.075 + ((ix + iz) % 2 ? 0.012 : 0), -1.02 + iz * 0.7, { cast: false, mat: { roughness: 0.75 } });
        }
      }
      this.box(g, 3.5, 0.06, 3.0, '#fff0dd', 0, 0.025, 0.04, { cast: false });
      // 复古录音机
      this.box(g, 0.95, 0.56, 0.34, '#3a3048', -2.18, 0.55, 0.72);
      this.box(g, 1.0, 0.12, 0.38, '#ffcf46', -2.18, 0.88, 0.72, { cast: false });
      [-0.24, 0.24].forEach((dx) => {
        this.mesh(g, new T.CylinderGeometry(0.17, 0.17, 0.045, 18), '#27222f', -2.18 + dx, 0.57, 0.905, { rot: [Math.PI / 2, 0, 0], cast: false });
        this.mesh(g, new T.CylinderGeometry(0.075, 0.075, 0.052, 16), '#ff8fb0', -2.18 + dx, 0.57, 0.91, { rot: [Math.PI / 2, 0, 0], cast: false });
      });
      this.mesh(g, new T.TorusGeometry(0.22, 0.035, 8, 18, Math.PI), '#ffcf46', -2.18, 0.95, 0.72);
      this.cyl(g, 0.035, 0.035, 0.8, 8, '#4b3e49', -2.2, 0.4, 0.75, { cast: false });
      this.cyl(g, 0.63, 0.5, 0.035, 18, '#4b3e49', -2.2, 0.03, 0.75, { cast: false });
      // 派对灯杆
      this.cyl(g, 0.075, 0.1, 3.3, 10, '#5e4555', 2.18, 1.65, 0.55);
      this.sph(g, 0.31, '#ffe17a', 2.18, 3.38, 0.55, { widthSeg: 14, heightSeg: 10, mat: { roughness: 0.35, metalness: 0.18, emissive: '#ffd15a', emissiveIntensity: 0.45 } });
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * TAU;
        this.sph(g, 0.075, tileCols[i % tileCols.length], 2.18 + Math.cos(a) * 0.5, 3.38 + Math.sin(a) * 0.5, 0.55, { cast: false, widthSeg: 8, heightSeg: 6, mat: { emissive: tileCols[i % tileCols.length], emissiveIntensity: 0.3 } });
      }
      // 飘在舞池边的小音符（圆球 + 线）
      [[-0.75, 1.25, 0.97], [0.15, 1.55, 0.2], [1.25, 1.2, 0.8]].forEach(([x, y, z], i) => {
        const col = '#7f62b8';
        this.sph(g, 0.12, col, x, y, z, { scale: [1.15, 0.86, 0.5], widthSeg: 10, heightSeg: 8 });
        this.box(g, 0.065, 0.46, 0.055, col, x + 0.12, y + 0.22, z, { rot: [0, 0, -0.06] });
        void i;
      });
    }

    buildPond(g, pal, m) {
      // 鹅卵石外圈 + 水面
      this.mesh(g, new T.CircleGeometry(2.42, 48), '#f0ddbd', 0, 0.07, 0, { rot: [-Math.PI / 2, 0, 0], scale: [1.26, 0.88, 1], cast: false });
      const waterMat = this.mat('#65cde8', { roughness: 0.25, metalness: 0.08, transparent: true, opacity: 0.96 });
      this.mesh(g, new T.CircleGeometry(2.13, 48), waterMat, 0, 0.1, 0, { rot: [-Math.PI / 2, 0, 0], scale: [1.26, 0.88, 1], cast: false });
      const rippleMat = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.38, depthWrite: false });
      [[0.62, 0.88, -0.4, 0], [0.95, 0.68, 0.35, 0.45], [0.34, 0.84, -0.38, 0.3]].forEach(([r1, r2, x, z]) => {
        this.mesh(g, new T.RingGeometry(r1, r2, 28), rippleMat, x, 0.115, z, { rot: [-Math.PI / 2, 0, 0], scale: [1.26, 0.88, 1], cast: false, order: 2 });
      });
      // 睡莲
      [[-1.2, 0.2, 0.33], [0.72, -0.3, 0.3], [1.3, 0.44, 0.26], [-0.45, 0.62, 0.24], [0.2, 0.3, 0.2]].forEach(([x, z, r], i) => {
        this.mesh(g, new T.CylinderGeometry(r, r, 0.035, 18, 1, false, 0.35, 5.45), '#6bc48c', x, 0.135, z, { cast: false, mat: { roughness: 0.9 } });
        if (i % 2 === 0) {
          this.sph(g, 0.11, '#ffa6c0', x + 0.05, 0.21, z + 0.02, { scale: [1, 0.7, 1], widthSeg: 10, heightSeg: 8 });
          this.sph(g, 0.05, '#ffe17a', x + 0.05, 0.27, z + 0.02, { widthSeg: 8, heightSeg: 6, cast: false });
        }
      });
      // 小鱼
      [[-0.7, 0.46, 0.26], [0.4, 0.14, 0.24], [1.1, -0.3, 0.21]].forEach(([x, z, r], i) => {
        const color = ['#ff9d62', '#ffe17a', '#fff4e5'][i];
        this.sph(g, r, color, x, 0.143, z, { scale: [1.55, 0.26, 0.66], rot: [0, i * 0.7, 0], widthSeg: 10, heightSeg: 6, cast: false });
        this.mesh(g, new T.ConeGeometry(r * 0.6, r * 1.1, 4), color, x + 0.28, 0.143, z + 0.11, { rot: [0, 0, -Math.PI / 2], cast: false });
      });
      // 岸边石头
      [[-2.35, 0.75, 0.33], [2.25, -0.62, 0.4], [1.7, 1.05, 0.3], [-1.8, -0.86, 0.28]].forEach(([x, z, r], i) => {
        this.ico(g, r, i % 2 ? '#cfc6c0' : '#ded5cb', x, 0.22, z, { scale: [1.1, 0.68, 0.95], detail: 0 });
      });
      // 鱼竿与浮漂
      this.cyl(g, 0.028, 0.035, 2.1, 8, '#8c5c3f', -1.65, 1.07, 1.0, { rot: [-0.42, 0, -0.4] });
      this.cyl(g, 0.022, 0.022, 0.6, 8, '#fff4dd', -1.14, 1.46, 1.36, { rot: [0.9, 0, 0.6], cast: false });
      this.cyl(g, 0.035, 0.035, 0.15, 8, '#ff6f6f', -0.8, 0.36, 1.5, { cast: false });
      this.cyl(g, 0.035, 0.035, 0.09, 8, '#fff6e8', -0.8, 0.48, 1.5, { cast: false });
      // 水桶
      this.cyl(g, 0.29, 0.22, 0.48, 18, '#6db4d8', 2.1, 0.29, 0.98);
      this.mesh(g, new T.TorusGeometry(0.28, 0.04, 8, 20, Math.PI), '#4c96be', 2.1, 0.52, 0.98);
      // 芦苇
      [[-2.15, -0.76], [-2.0, -0.95], [-2.24, -0.53], [2.2, 0.86]].forEach(([x, z], i) => {
        this.cyl(g, 0.022, 0.03, 1.1 + (i % 2) * 0.2, 6, '#6cb47d', x, 0.65, z, { rot: [0.1, 0, i % 2 ? 0.1 : -0.12], cast: false });
        this.sph(g, 0.075, '#a16c4b', x + (i % 2 ? 0.08 : -0.08), 1.25 + (i % 2) * 0.1, z, { scale: [1, 2.1, 1], widthSeg: 8, heightSeg: 6, cast: false });
      });
    }

    buildCourt(g, pal, m) {
      // 球场地面与画线
      this.box(g, 4.0, 0.06, 2.9, '#ecb983', 0, 0.055, 0, { cast: false, mat: { roughness: 0.95 } });
      this.box(g, 4.0, 0.07, 0.06, '#fff6e5', 0, 0.066, 0, { cast: false });
      this.box(g, 0.07, 0.066, 2.9, '#fff6e5', -2.0, 0.066, 0, { cast: false });
      this.box(g, 0.07, 0.066, 2.9, '#fff6e5', 2.0, 0.066, 0, { cast: false });
      this.mesh(g, new T.RingGeometry(0.55, 0.62, 36), '#fff6e5', 0, 0.072, 0, { rot: [-Math.PI / 2, 0, 0], cast: false });
      this.box(g, 1.16, 0.066, 0.065, '#fff6e5', 1.42, 0.066, 0.7, { cast: false });
      this.box(g, 1.16, 0.066, 0.065, '#fff6e5', 1.42, 0.066, -0.7, { cast: false });
      this.box(g, 0.065, 0.066, 1.4, '#fff6e5', 0.84, 0.066, 0, { cast: false });
      // 篮架
      this.cyl(g, 0.075, 0.1, 3.35, 12, '#5a465d', 1.72, 1.68, 0.98);
      this.box(g, 1.08, 0.74, 0.08, '#fffaf0', 1.55, 3.24, 0.8);
      this.box(g, 0.82, 0.5, 0.085, '#ff8a70', 1.55, 3.2, 0.82, { cast: false });
      this.box(g, 0.7, 0.4, 0.09, '#fffaf0', 1.55, 3.2, 0.83, { cast: false });
      this.mesh(g, new T.TorusGeometry(0.28, 0.038, 8, 24), '#ff6958', 1.17, 3.03, 0.98, { rot: [Math.PI / 2, 0, 0] });
      // 篮网（简化为倒圆锥轮廓）
      const netMat = new T.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.85 });
      this.mesh(g, new T.ConeGeometry(0.27, 0.42, 10, 3, true), netMat, 1.17, 2.8, 0.98, { cast: false, receive: false });
      // 篮球
      [[-1.25, 0.27, 0.82], [0.35, 0.27, -0.78]].forEach(([x, y, z]) => {
        this.sph(g, 0.23, '#f08a47', x, y, z, { widthSeg: 16, heightSeg: 12 });
        this.mesh(g, new T.TorusGeometry(0.231, 0.017, 6, 24), '#70432e', x, y, z, { rot: [Math.PI / 2, 0, 0], cast: false });
        this.mesh(g, new T.TorusGeometry(0.231, 0.017, 6, 24), '#70432e', x, y, z, { rot: [0, Math.PI / 2, 0], cast: false });
      });
      // 场边小记分牌
      this.box(g, 0.08, 1.45, 0.08, '#5a465d', -2.02, 0.74, 1.12);
      this.box(g, 0.82, 0.55, 0.08, '#fff4da', -2.02, 1.56, 1.12);
      this.box(g, 0.68, 0.41, 0.09, '#41314c', -2.02, 1.56, 1.125, { cast: false });
      this.plane(g, 0.56, 0.3, this.textSign('376', '#41314c', '#ffd15a', 'rgba(0,0,0,0)'), -2.02, 1.56, 1.18, { order: 2 });
    }

    /* --------------------------------------------------------- scenery */
    buildScatter() {
      const rand = mulberry32(20261217);
      const stations = this.familyData.map((m) => [m.x, m.z]);
      const allowed = (x, z, margin) => {
        if (Math.abs(x) > 21.4 || Math.abs(z) > 17.3) return false;
        if (Math.sqrt(x * x + z * z) < margin) return false;
        for (let i = 0; i < stations.length; i++) {
          const dx = x - stations[i][0], dz = z - stations[i][1];
          if (dx * dx + dz * dz < 5.2 * 5.2) return false;
        }
        return true;
      };
      const treeSpots = [];
      let guard = 0;
      while (treeSpots.length < 30 && guard++ < 3000) {
        const x = (rand() - 0.5) * 43.5, z = (rand() - 0.5) * 35.5;
        if (!allowed(x, z, 8.4)) continue;
        let ok = true;
        for (let i = 0; i < treeSpots.length; i++) {
          if (Math.hypot(x - treeSpots[i][0], z - treeSpots[i][1]) < 2.1) { ok = false; break; }
        }
        if (ok) treeSpots.push([x, z]);
      }
      const greens = ['#5eaf82', '#74c18f', '#86cf9e', '#4b9c77', '#6cbc8a'];
      treeSpots.forEach(([x, z], i) => {
        const s = 0.78 + rand() * 0.35;
        const tg = new T.Group();
        tg.position.set(x, 0, z); tg.rotation.y = rand() * TAU; tg.scale.setScalar(s);
        this.cyl(tg, 0.15, 0.22, 1.25, 8, '#9a6c4c', 0, 0.62, 0);
        this.ico(tg, 0.86, greens[i % greens.length], 0, 1.7, 0, { detail: 1, scale: [1, 0.95, 1] });
        this.ico(tg, 0.55, greens[(i + 2) % greens.length], 0.5, 1.36, 0.12, { detail: 1 });
        this.ico(tg, 0.43, greens[(i + 1) % greens.length], -0.42, 1.48, -0.2, { detail: 0 });
        this.scene.add(tg);
      });
      // 灌木
      for (let i = 0; i < 26; i++) {
        const x = (rand() - 0.5) * 43, z = (rand() - 0.5) * 35;
        if (!allowed(x, z, 8.0)) continue;
        const col = greens[Math.floor(rand() * greens.length)];
        this.ico(this.scene, 0.45 + rand() * 0.2, col, x, 0.35, z, { detail: 0, scale: [1.25, 0.8, 1], cast: true });
        this.ico(this.scene, 0.3, '#92d5a2', x + 0.38, 0.3, z + 0.1, { detail: 0, scale: [1, 0.8, 1], cast: false });
      }
      // 小花与草簇
      const flowerCols = ['#fff6df', '#ffd15a', '#ff9cba', '#ffad6f', '#c4b1ff', '#8ddbd7'];
      for (let i = 0; i < 68; i++) {
        const x = (rand() - 0.5) * 43, z = (rand() - 0.5) * 35;
        if (!allowed(x, z, 6.8)) continue;
        const col = flowerCols[Math.floor(rand() * flowerCols.length)];
        this.cyl(this.scene, 0.018, 0.022, 0.28, 5, '#66aa74', x, 0.14, z, { cast: false });
        this.sph(this.scene, 0.095, col, x, 0.33, z, { scale: [1, 0.7, 1], widthSeg: 8, heightSeg: 6, cast: false });
        this.sph(this.scene, 0.04, '#ffcf46', x, 0.38, z, { widthSeg: 6, heightSeg: 5, cast: false });
        if (i % 3 === 0) this.sph(this.scene, 0.07, col, x + 0.22, 0.27, z + 0.08, { scale: [1, 0.65, 1], widthSeg: 8, heightSeg: 6, cast: false });
      }
      // 小石头
      for (let i = 0; i < 14; i++) {
        const x = (rand() - 0.5) * 41, z = (rand() - 0.5) * 33;
        if (!allowed(x, z, 8)) continue;
        this.ico(this.scene, 0.22 + rand() * 0.18, i % 2 ? '#d5c7b9' : '#e6d6c3', x, 0.16, z, { detail: 0, scale: [1.2, 0.62, 0.95], cast: false });
      }
      // 广场边的白色长椅，给走累的浩峻歇脚
      [[-5.9, 5.0, 0.55], [6.0, 4.8, -0.55], [-6.1, -4.8, 2.45]].forEach(([x, z, ry]) => {
        const bg = new T.Group();
        bg.position.set(x, 0, z); bg.rotation.y = ry;
        this.box(bg, 1.45, 0.12, 0.42, '#f8e5ca', 0, 0.56, 0);
        this.box(bg, 1.45, 0.45, 0.1, '#f8e5ca', 0, 0.86, 0.22, { rot: [-0.12, 0, 0] });
        this.box(bg, 0.1, 0.55, 0.38, '#a47a66', -0.55, 0.28, 0);
        this.box(bg, 0.1, 0.55, 0.38, '#a47a66', 0.55, 0.28, 0);
        this.scene.add(bg);
      });
      // 广场北侧的两只气球，随风轻摆
      const balloonGroup = new T.Group();
      balloonGroup.position.set(-7.9, 0, 8.2);
      this.cyl(balloonGroup, 0.025, 0.03, 2.4, 6, '#fff5e2', 0, 1.2, 0, { cast: false });
      const a = this.sph(balloonGroup, 0.42, '#ff7590', 0.08, 2.72, 0, { scale: [1, 1.18, 1], widthSeg: 16, heightSeg: 12 });
      const b = this.sph(balloonGroup, 0.36, '#ffd15a', -0.4, 2.4, 0.05, { scale: [1, 1.16, 1], widthSeg: 16, heightSeg: 12 });
      a.castShadow = true; b.castShadow = true;
      this.scene.add(balloonGroup);
      this.balloonGroup = balloonGroup;
    }

    /* -------------------------------------------------------- characters */
    createCharacter(profile, palette, options) {
      const opts = options || {};
      const look = profile.look;
      const s = look.scale || 1;
      const root = new T.Group();
      const body = new T.Group();
      body.scale.setScalar(s);
      root.add(body);
      const skin = look.skin || '#f2c7a4';
      const skinDark = '#e3af8d';
      const hairColor = look.hair || '#2b1d26';
      const hairMat = this.mat(hairColor, { roughness: 0.92 });
      const eyeMat = this.mat('#2c1d28', { roughness: 0.35 });
      const shirtMat = this.mat(look.shirt, { roughness: 0.86 });

      // 腿和鞋
      [-1, 1].forEach((side) => {
        this.cyl(body, 0.15, 0.16, 0.58, 12, look.pants, side * 0.18, 0.37, 0, { mat: { roughness: 0.88 } });
        this.sph(body, 0.19, '#fff7ec', side * 0.18, 0.11, 0.09, { scale: [1.0, 0.63, 1.42], widthSeg: 12, heightSeg: 8 });
        this.box(body, 0.265, 0.045, 0.36, '#ff9aab', side * 0.18, 0.2, 0.12, { cast: false });
      });
      // 圆滚滚的身体
      this.sph(body, 0.5, shirtMat, 0, 1.08, 0, { scale: [0.88, 1.02, 0.66], widthSeg: 22, heightSeg: 16 });
      // 领口
      this.cyl(body, 0.18, 0.21, 0.1, 14, '#fff7e9', 0, 1.53, 0, { cast: false, mat: { roughness: 0.88 } });
      // 脖子
      this.cyl(body, 0.13, 0.15, 0.14, 12, skin, 0, 1.56, 0, { cast: false });
      // 头
      const headY = 1.94;
      this.sph(body, 0.44, skin, 0, headY, 0, { scale: [1, 1.02, 0.97], widthSeg: 24, heightSeg: 18 });
      // 耳朵
      [-1, 1].forEach((side) => this.sph(body, 0.085, skinDark, side * 0.435, 1.93, 0, { scale: [0.6, 1, 0.8], widthSeg: 10, heightSeg: 8, cast: false }));
      // 眼睛、眉毛、鼻子、嘴、腮红
      [-1, 1].forEach((side) => {
        this.sph(body, 0.052, eyeMat, side * 0.145, 1.985, 0.4, { scale: [0.92, 1.24, 0.55], widthSeg: 12, heightSeg: 8, cast: false });
        this.sph(body, 0.014, '#ffffff', side * 0.145 + 0.014, 2.01, 0.427, { widthSeg: 6, heightSeg: 5, cast: false });
        this.box(body, 0.13, 0.035, 0.035, hairMat, side * 0.15, 2.11, 0.385, { rot: [0, 0, side * 0.11], cast: false });
        this.sph(body, 0.062, '#f6ab9e', side * 0.255, 1.85, 0.35, { scale: [1, 0.58, 0.26], widthSeg: 10, heightSeg: 6, cast: false });
      });
      this.sph(body, 0.057, skinDark, 0, 1.91, 0.425, { scale: [1, 0.88, 0.82], widthSeg: 10, heightSeg: 8, cast: false });
      this.mesh(body, new T.TorusGeometry(0.075, 0.021, 6, 14, Math.PI), '#8e4048', 0, 1.8, 0.405, { rot: [0, 0, Math.PI], cast: false });
      // 发型
      const style = look.hairStyle || 'short';
      if (style !== 'bald') {
        const cap = new T.Mesh(new T.SphereGeometry(0.452, 22, 12, 0, TAU, 0, Math.PI * 0.55), hairMat);
        cap.position.set(0, 1.975, -0.01); cap.scale.set(1, 0.92, 1.02); cap.castShadow = true; body.add(cap);
        this.sph(body, 0.3, hairMat, 0.05, 2.2, 0.267, { scale: [1.1, 0.34, 0.55], widthSeg: 16, heightSeg: 8, cast: false });
      } else {
        this.sph(body, 0.38, hairMat, 0, 1.94, -0.08, { scale: [1.08, 0.56, 0.95], widthSeg: 18, heightSeg: 10, cast: false });
        [-1, 1].forEach((side) => this.sph(body, 0.15, hairMat, side * 0.385, 1.98, 0.02, { scale: [0.55, 1.05, 0.85], widthSeg: 10, heightSeg: 8, cast: false }));
      }
      if (style === 'bob') {
        this.sph(body, 0.43, hairMat, 0, 1.8, -0.15, { scale: [1.03, 0.74, 0.7], widthSeg: 18, heightSeg: 10, cast: false });
        [-1, 1].forEach((side) => this.sph(body, 0.2, hairMat, side * 0.38, 1.82, -0.015, { scale: [0.62, 1.3, 0.9], widthSeg: 12, heightSeg: 8, cast: false }));
      } else if (style === 'long') {
        this.sph(body, 0.43, hairMat, 0, 1.67, -0.22, { scale: [1.03, 1.42, 0.65], widthSeg: 18, heightSeg: 10, cast: false });
        [-1, 1].forEach((side) => this.sph(body, 0.17, hairMat, side * 0.39, 1.64, 0.02, { scale: [0.72, 1.9, 0.8], widthSeg: 12, heightSeg: 8, cast: false }));
      } else if (style === 'bun') {
        this.sph(body, 0.2, hairMat, 0, 2.39, -0.12, { widthSeg: 16, heightSeg: 12 });
        this.mesh(body, new T.TorusGeometry(0.115, 0.035, 6, 16), palette.primary, 0, 2.25, -0.1, { rot: [Math.PI / 2, 0, 0], cast: false });
      } else if (style === 'cap') {
        const capMat = this.mat(look.cap || '#ffd15a', { roughness: 0.8 });
        this.sph(body, 0.47, capMat, 0, 2.22, 0.0, { scale: [1, 0.55, 1.03], widthSeg: 20, heightSeg: 10 });
        this.sph(body, 0.36, capMat, 0, 2.2, 0.31, { scale: [1.02, 0.2, 0.95], widthSeg: 16, heightSeg: 8 });
        this.sph(body, 0.06, palette.dark, 0, 2.47, 0, { widthSeg: 8, heightSeg: 6 });
      }
      // 发夹
      if (look.clips) {
        [-1, 1].forEach((side) => this.box(body, 0.13, 0.045, 0.035, side > 0 ? '#ff8fb0' : '#6cd1bc', side * 0.23, 2.24, 0.3, { rot: [0, 0, side * 0.42], cast: false }));
      }
      // 眼镜
      if (look.glasses) {
        [-1, 1].forEach((side) => {
          this.mesh(body, new T.TorusGeometry(0.12, 0.022, 6, 18), '#3d2d38', side * 0.15, 1.99, 0.438, { cast: false });
          this.box(body, 0.31, 0.027, 0.03, '#3d2d38', side * 0.29, 1.995, 0.33, { cast: false, rot: [0, side * 0.55, 0] });
        });
        this.box(body, 0.09, 0.025, 0.03, '#3d2d38', 0, 1.995, 0.446, { cast: false });
      }
      if (look.moustache) {
        [-1, 1].forEach((side) => this.sph(body, 0.085, hairMat, side * 0.075, 1.84, 0.416, { scale: [1.2, 0.42, 0.45], widthSeg: 10, heightSeg: 6, cast: false }));
      }
      if (look.earrings) {
        [-1, 1].forEach((side) => this.sph(body, 0.055, '#ffd166', side * 0.45, 1.82, 0.06, { widthSeg: 10, heightSeg: 8, cast: false }));
      }
      // 手臂
      const armL = new T.Group(), armR = new T.Group();
      armL.position.set(-0.445, 1.35, 0); armR.position.set(0.445, 1.35, 0);
      const makeArm = (side, arm) => {
        arm.rotation.z = side * 0.23;
        this.cyl(arm, 0.14, 0.13, 0.25, 12, shirtMat, 0, -0.12, 0, { cast: true });
        this.cyl(arm, 0.105, 0.105, 0.3, 12, skin, 0, -0.38, 0, { cast: true });
        this.sph(arm, 0.12, skin, 0, -0.56, 0, { widthSeg: 12, heightSeg: 8 });
        body.add(arm);
      };
      makeArm(-1, armL); makeArm(1, armR);
      if (look.accessory === 'book' || look.accessory === 'sunflower') {
        armL.rotation.x = -0.72; armR.rotation.x = -0.72;
        armL.rotation.z = -0.08; armR.rotation.z = 0.08;
      }
      // 配饰：围裙、珍珠、领结、花朵、书本
      if (look.accessory === 'apron') {
        this.box(body, 0.56, 0.62, 0.055, '#fff1d1', 0, 1.04, 0.318, { cast: false, mat: { roughness: 0.9 } });
        [-1, 1].forEach((side) => this.box(body, 0.055, 0.52, 0.05, '#fff1d1', side * 0.2, 1.38, 0.285, { rot: [-0.25, 0, side * 0.14], cast: false }));
        this.box(body, 0.24, 0.15, 0.025, '#ffd69a', 0.06, 0.93, 0.35, { cast: false });
      } else if (look.accessory === 'pearls') {
        for (let i = 0; i < 11; i++) {
          const a = -Math.PI * 0.72 + i * Math.PI * 0.144;
          this.sph(body, 0.045, '#fff9e9', Math.sin(a) * 0.27, 1.47 - Math.cos(a) * 0.075, Math.cos(a) * 0.25 + 0.04, { widthSeg: 8, heightSeg: 6, cast: false, mat: { roughness: 0.35, metalness: 0.05 } });
        }
      } else if (look.accessory === 'collar' || look.accessory === 'polo') {
        [-1, 1].forEach((side) => this.box(body, 0.17, 0.085, 0.045, '#fffaf1', side * 0.105, 1.475, 0.265, { rot: [0.35, 0, side * 0.55], cast: false }));
        if (look.accessory === 'polo') {
          this.sph(body, 0.055, '#ffd15a', 0.23, 1.26, 0.318, { scale: [1, 1, 0.28], widthSeg: 10, heightSeg: 8, cast: false, mat: { roughness: 0.45, emissive: '#b68101', emissiveIntensity: 0.18 } });
        }
      }
      if (look.accessory === 'suit') {
        // 梅西哥的岩金色西装领与方晶领饰，对应他喜欢的钟离
        [-1, 1].forEach((side) => this.box(body, 0.19, 0.1, 0.05, '#e7c36b', side * 0.11, 1.47, 0.27, { rot: [0.35, 0, side * 0.55], cast: false }));
        this.box(body, 0.105, 0.34, 0.03, '#e7c36b', 0, 1.25, 0.326, { cast: false });
        this.mesh(body, new T.OctahedronGeometry(0.075, 0), '#ffd15a', 0, 1.17, 0.34, { mat: { emissive: '#8a5a12', emissiveIntensity: 0.28, metalness: 0.45, roughness: 0.3 }, cast: false });
      }
      if (look.accessory === 'band') {
        // 陈俊甫的运动发带：在黑板前打「宛城，炎上！！」时的应援色
        this.mesh(body, new T.TorusGeometry(0.423, 0.043, 8, 28), '#ffd15a', 0, 2.165, 0.005, { rot: [Math.PI / 2, 0, 0], cast: false });
        this.box(body, 0.14, 0.13, 0.035, '#fff3c9', 0.24, 2.17, 0.37, { rot: [0, 0.26, 0.16], cast: false });
        this.box(body, 0.055, 0.24, 0.055, '#e7c36b', -0.54, 1.1, 0.27, { rot: [0.3, 0, -0.22], cast: false });
        this.box(body, 0.055, 0.24, 0.055, '#e7c36b', 0.54, 1.1, 0.27, { rot: [0.3, 0, 0.22], cast: false });
      }
      if (look.accessory === 'sunflower') {
        const fg = new T.Group();
        fg.position.set(0.4, 1.15, 0.38); fg.rotation.z = -0.12;
        this.cyl(fg, 0.026, 0.03, 0.72, 8, '#4f9b69', 0, 0.2, 0);
        this.box(fg, 0.23, 0.035, 0.11, '#6dbb7b', 0.15, 0.26, 0, { rot: [0, 0, 0.35], cast: false });
        this.sph(fg, 0.135, '#8a5a2b', 0, 0.65, 0.01, { scale: [1, 1, 0.55], widthSeg: 12, heightSeg: 8 });
        for (let i = 0; i < 8; i++) {
          const a = i / 8 * TAU;
          this.sph(fg, 0.095, '#ffd15a', Math.cos(a) * 0.2, 0.65 + Math.sin(a) * 0.2, 0, { scale: [1, 1, 0.5], widthSeg: 10, heightSeg: 6, cast: false });
        }
        body.add(fg);
      }
      if (look.accessory === 'book') {
        const bookG = new T.Group();
        bookG.position.set(0, 1.05, 0.39);
        this.box(bookG, 0.3, 0.4, 0.05, '#ffd15a', -0.15, 0, 0, { rot: [0, -0.38, 0.08], cast: false });
        this.box(bookG, 0.3, 0.4, 0.05, '#6fc7b2', 0.15, 0, 0, { rot: [0, 0.38, -0.08], cast: false });
        this.box(bookG, 0.25, 0.035, 0.31, '#fff7e5', 0.13, 0.1, 0.01, { rot: [0, 0.38, -0.08], cast: false });
        body.add(bookG);
      }

      root.userData.parts = { body: body, armL: armL, armR: armR, baseArmZL: armL.rotation.z, baseArmZR: armR.rotation.z };
      root.userData.holdPose = look.accessory === 'book' || look.accessory === 'sunflower';
      // 便于 raycast 点击的网格
      const id = profile.id;
      body.traverse((child) => {
        if (child.isMesh) {
          child.userData.memberId = id;
          if (!opts.avatar) this.clickTargets.push(child);
        }
      });
      return { root: root, body: body, parts: root.userData.parts, holdPose: root.userData.holdPose, scale: s };
    }

    buildCharacters() {
      this.familyData.forEach((m, index) => {
        const pal = this.palettes[m.palette];
        const sg = this.stationGeometry(m);
        const c = this.createCharacter(m, pal, {});
        c.root.position.set(m.x, 0.065, m.z);
        c.root.rotation.y = sg.yaw;
        this.scene.add(c.root);
        const label = makeLabelSprite(m.relation, m.name, pal, false, false);
        label.sprite.position.set(0, 3.25 * c.scale + 0.08, 0);
        c.root.add(label.sprite);
        label.sprite.visible = false;

        // 目标光圈
        const ringGroup = new T.Group();
        ringGroup.position.y = 0.04;
        ringGroup.visible = false;
        const ringMat = new T.MeshBasicMaterial({ color: pal.primary, transparent: true, opacity: 0.92, side: T.DoubleSide, depthWrite: false, toneMapped: false });
        const goldMat = new T.MeshBasicMaterial({ color: '#ffcf46', transparent: true, opacity: 0.96, side: T.DoubleSide, depthWrite: false, toneMapped: false });
        const ringA = new T.Mesh(new T.RingGeometry(1.38, 1.62, 56), ringMat); ringA.rotation.x = -Math.PI / 2; ringGroup.add(ringA);
        const ringB = new T.Mesh(new T.RingGeometry(1.86, 2.02, 56), goldMat); ringB.rotation.x = -Math.PI / 2; ringGroup.add(ringB);
        for (let k = 0; k < 8; k++) {
          const a = k / 8 * TAU;
          const gem = new T.Mesh(new T.OctahedronGeometry(0.13, 0), goldMat);
          gem.position.set(Math.cos(a) * 2.12, 0.02, Math.sin(a) * 2.12);
          ringGroup.add(gem);
        }
        c.root.add(ringGroup);

        // 悬在头顶的目标箭头
        const marker = new T.Mesh(new T.ConeGeometry(0.28, 0.5, 5), new T.MeshBasicMaterial({ color: '#ffcf46', toneMapped: false }));
        marker.rotation.x = Math.PI; marker.position.set(0, 4.25 * c.scale, 0); marker.visible = false; marker.renderOrder = 35;
        c.root.add(marker);
        // 箭头的小底托（金色顶点小珠）
        const markerGem = new T.Mesh(new T.OctahedronGeometry(0.14, 0), new T.MeshBasicMaterial({ color: '#ff8fb0', toneMapped: false }));
        markerGem.position.y = 0.43; marker.add(markerGem);
        // 雷达光柱
        const beaconMat = new T.MeshBasicMaterial({ color: '#ffe68c', transparent: true, opacity: 0.5, depthWrite: false, side: T.DoubleSide, toneMapped: false });
        const beacon = new T.Mesh(new T.CylinderGeometry(0.3, 0.85, 10, 20, 1, true), beaconMat);
        beacon.position.set(0, 4.3, 0); beacon.visible = false; beacon.renderOrder = 25;
        c.root.add(beacon);
        const beaconRing = new T.Mesh(new T.RingGeometry(1.2, 1.42, 40), new T.MeshBasicMaterial({ color: '#ffe68c', transparent: true, opacity: 0.85, side: T.DoubleSide, depthWrite: false, toneMapped: false }));
        beaconRing.rotation.x = -Math.PI / 2; beaconRing.position.y = 0.06; beacon.add(beaconRing);

        const angle = -Math.PI / 2 + index / this.familyData.length * TAU + 0.14;
        const r = 3.78;
        const gx = Math.cos(angle) * r, gz = Math.sin(angle) * r;
        const member = {
          id: m.id, data: m, palette: pal, root: c.root, body: c.body, parts: c.parts, holdPose: c.holdPose, scale: c.scale,
          baseX: m.x, baseZ: m.z, baseYaw: sg.yaw, phase: index * 0.73,
          state: 'station', walk: null, gatherPos: new T.Vector3(gx, 0.065, gz), gatherYaw: Math.atan2(-gx, -gz),
          ringGroup: ringGroup, marker: marker, beacon: beacon, beaconRing: beaconRing,
          label: label, labelY: 3.25 * c.scale + 0.08, targetLabel: false
        };
        this.members.push(member);
        this.membersById.set(m.id, member);
      });

      // 主角浩峻
      const a = D.avatar;
      const av = this.createCharacter(a, a.palette, { avatar: true });
      av.root.position.set(AVATAR_START.x, 0.07, AVATAR_START.z);
      this.scene.add(av.root);
      const avLabel = makeLabelSprite('你', '马浩峻', a.palette, false, true);
      avLabel.sprite.position.set(0, 3.22 * av.scale + 0.08, 0);
      avLabel.sprite.visible = false;
      av.root.add(avLabel.sprite);
      const boost = new T.Group();
      boost.visible = false;
      const bRing = new T.Mesh(new T.TorusGeometry(0.82, 0.055, 8, 40), new T.MeshBasicMaterial({ color: '#ffd15a', toneMapped: false }));
      bRing.rotation.x = Math.PI / 2; boost.add(bRing);
      for (let i = 0; i < 4; i++) {
        const orb = new T.Mesh(new T.OctahedronGeometry(0.12, 0), new T.MeshBasicMaterial({ color: i % 2 ? '#fff7db' : '#ffad3b', toneMapped: false }));
        orb.position.set(Math.cos(i * Math.PI / 2) * 1.02, 0.5 + (i % 2) * 0.28, Math.sin(i * Math.PI / 2) * 1.02);
        boost.add(orb);
      }
      boost.position.y = 0.12;
      av.root.add(boost);
      this.avatar = {
        root: av.root, body: av.body, parts: av.parts, holdPose: av.holdPose, scale: av.scale,
        label: avLabel, boost: boost, phase: 1.3
      };
      void this.tmpVec;
    }

    buildEffects() {
      // 彩纸粒子
      const MAX = 220;
      this.pMax = MAX;
      this.pPositions = new Float32Array(MAX * 3);
      this.pColors = new Float32Array(MAX * 3);
      for (let i = 0; i < MAX; i++) {
        this.pPositions[i * 3 + 1] = -50;
        this.particleList.push({ life: 0, maxLife: 0, vx: 0, vy: 0, vz: 0, gx: 0, gy: 0 });
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(this.pPositions, 3));
      geo.setAttribute('color', new T.BufferAttribute(this.pColors, 3));
      const mat = new T.PointsMaterial({ size: 0.22, vertexColors: true, transparent: true, opacity: 0.96, depthWrite: false, sizeAttenuation: true });
      this.particlePoints = new T.Points(geo, mat);
      this.particlePoints.frustumCulled = false;
      this.particlePoints.renderOrder = 30;
      this.scene.add(this.particlePoints);

      // 雷达脉冲圈
      this.pulseMat = new T.MeshBasicMaterial({ color: '#ffe68c', transparent: true, opacity: 0.85, side: T.DoubleSide, depthWrite: false, toneMapped: false });
      for (let i = 0; i < 3; i++) {
        const mesh = new T.Mesh(new T.RingGeometry(0.93, 1.0, 72), this.pulseMat.clone());
        mesh.rotation.x = -Math.PI / 2; mesh.position.y = 0.16; mesh.visible = false;
        this.scene.add(mesh);
        this.pulses.push({ mesh: mesh, age: 0, dur: 0 });
      }
    }

    spawnConfetti(x, y, z, count, palette) {
      const cols = palette && palette.length ? palette : ['#ff6f84', '#ffd15a', '#6ed2b9', '#8b8df1', '#fff6e7', '#ff9a5b'];
      let spawned = 0;
      for (let i = 0; i < this.pMax && spawned < count; i++) {
        const p = this.particleList[i];
        if (p.life > 0) continue;
        p.maxLife = p.life = 1.25 + Math.random() * 0.7;
        p.x = x + (Math.random() - 0.5) * 0.5; p.y = y + Math.random() * 0.5; p.z = z + (Math.random() - 0.5) * 0.5;
        const a = Math.random() * TAU, speed = 1.5 + Math.random() * 4.2;
        p.vx = Math.cos(a) * speed; p.vz = Math.sin(a) * speed; p.vy = 4.0 + Math.random() * 4.5;
        const c = new T.Color(cols[Math.floor(Math.random() * cols.length)]);
        this.pColors[i * 3] = c.r; this.pColors[i * 3 + 1] = c.g; this.pColors[i * 3 + 2] = c.b;
        spawned++;
      }
      if (this.particlePoints) {
        this.particlePoints.geometry.attributes.color.needsUpdate = true;
        this.particlePoints.geometry.attributes.position.needsUpdate = true;
      }
    }

    clearParticles() {
      for (let i = 0; i < this.pMax; i++) {
        this.particleList[i].life = 0;
        this.pPositions[i * 3 + 1] = -50;
      }
      if (this.particlePoints) this.particlePoints.geometry.attributes.position.needsUpdate = true;
    }

    /* ------------------------------------------------------- state / view */
    resetRun() {
      this.members.forEach((m) => {
        m.state = 'station'; m.walk = null;
        m.root.position.set(m.baseX, 0.065, m.baseZ);
        m.root.rotation.y = m.baseYaw;
        m.label.sprite.visible = false;
        m.label.sprite.material.opacity = 1;
        m.ringGroup.visible = false; m.marker.visible = false;
        m.beacon.visible = false; m.beaconRing.visible = false;
        m.targetLabel = false;
        drawLabelCanvas(m.label.canvas, m.data.relation, m.data.name, m.palette, false, false);
        m.label.texture.needsUpdate = true;
      });
      this.targetId = null;
      this.revealSet.clear();
      this.avatarBase.set(AVATAR_START.x, 0.07, AVATAR_START.z);
      this.avatar.root.position.copy(this.avatarBase);
      this.avatar.root.rotation.y = 0;
      this.avatarTargetYaw = 0;
      this.avatarMoving = false;
      this.avatarDir.set(0, 0, 1);
      this.avatar.boost.visible = false;
      this.avatar.label.sprite.visible = false;
      this.avatarWalkPhase = 0;
      this.clearParticles();
      this.pulses.forEach((p) => { p.mesh.visible = false; p.dur = 0; });
    }

    setMode(mode) {
      this.mode = mode;
      if (mode !== 'play') {
        this.members.forEach((m) => {
          m.ringGroup.visible = false; m.marker.visible = false; m.beacon.visible = false;
          m.label.sprite.visible = false;
        });
        this.avatar.label.sprite.visible = false;
        this.avatar.boost.visible = false;
        this.revealSet.clear();
      } else {
        this.avatar.label.sprite.visible = true;
        this.members.forEach((m) => {
          m.label.sprite.visible = m.state === 'station' && m.id !== this.targetId;
          const isTarget = m.id === this.targetId && m.state === 'station';
          m.ringGroup.visible = isTarget; m.marker.visible = isTarget;
        });
      }
    }

    setTarget(id) {
      const prev = this.targetId;
      this.targetId = id;
      this.members.forEach((m) => {
        const isTarget = m.id === id && m.state === 'station';
        m.ringGroup.visible = isTarget && this.mode === 'play';
        m.marker.visible = isTarget && this.mode === 'play';
        if (m.targetLabel !== isTarget) {
          m.targetLabel = isTarget;
          drawLabelCanvas(m.label.canvas, m.data.relation, m.data.name, m.palette, isTarget, false);
          m.label.texture.needsUpdate = true;
        }
        m.label.sprite.visible = this.mode === 'play' && m.state === 'station';
      });
      if (prev && prev !== id) {
        const old = this.membersById.get(prev);
        if (old) old.beacon.visible = false;
      }
      this.refreshBeacons();
    }

    clearTarget() { this.setTarget(null); }

    collectMember(id, instant) {
      const m = this.membersById.get(id);
      if (!m || m.state !== 'station') return null;
      m.label.sprite.visible = false; m.ringGroup.visible = false; m.marker.visible = false; m.beacon.visible = false; m.targetLabel = false;
      if (instant) {
        m.state = 'gathered';
        m.root.position.set(m.gatherPos.x, 0.065, m.gatherPos.z);
        m.root.rotation.y = m.gatherYaw;
        return m;
      }
      m.state = 'walking';
      const fx = m.root.position.x, fz = m.root.position.z;
      m.walk = { fx: fx, fz: fz, fyaw: m.root.rotation.y, t: 0, dur: 0.95 };
      return m;
    }

    setAvatarBoost(active) { this.avatar.boost.visible = !!active && this.mode === 'play'; }

    setAvatarTargetYaw(yaw) { this.avatarTargetYaw = yaw; }

    moveAvatar(x, z, dirX, dirZ, moving) {
      this.avatarBase.x = x; this.avatarBase.z = z;
      this.avatarMoving = moving;
      if (moving) {
        this.avatarDir.set(dirX, 0, dirZ);
        this.avatarTargetYaw = Math.atan2(dirX, dirZ);
      }
    }

    placeAvatarForPhoto() {
      this.avatarBase.set(0, 0.07, 0.05);
      this.avatar.root.position.set(0, 0.07, 0.05);
      this.avatarTargetYaw = 0;
      this.avatar.root.rotation.y = 0;
      this.avatarMoving = false;
      this.avatar.boost.visible = false;
    }

    getAvatarPosition() { return this.avatarBase; }
    resolvePosition(x, z) {
      x = clamp(x, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX);
      z = clamp(z, WORLD_BOUNDS.minZ, WORLD_BOUNDS.maxZ);
      const radius = 0.44;
      for (let it = 0; it < 2; it++) {
        for (let i = 0; i < this.obstacles.length; i++) {
          const o = this.obstacles[i];
          const dx = x - o.x, dz = z - o.z;
          const d = Math.sqrt(dx * dx + dz * dz);
          const minD = o.r + radius;
          if (d < minD) {
            if (d < 0.0001) { x += minD; } else { x = o.x + dx / d * minD; z = o.z + dz / d * minD; }
          }
        }
      }
      return { x: clamp(x, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX), z: clamp(z, WORLD_BOUNDS.minZ, WORLD_BOUNDS.maxZ) };
    }

    /* ----------------------------------------------------------- radar */
    setReveal(ids) {
      this.revealSet = new Set(ids);
      this.refreshBeacons();
    }

    refreshBeacons() {
      this.members.forEach((m) => {
        const show = this.mode === 'play' && m.state === 'station' && this.revealSet.has(m.id) && m.id !== this.targetId;
        m.beacon.visible = show; m.beaconRing.visible = false;
      });
    }

    radarPulse() {
      let slot = null;
      for (let i = 0; i < this.pulses.length; i++) { if (this.pulses[i].dur <= 0) { slot = this.pulses[i]; break; } }
      if (!slot) slot = this.pulses[0];
      slot.age = 0; slot.dur = 1.35; slot.mesh.visible = true;
      slot.mesh.position.set(this.avatarBase.x, 0.17, this.avatarBase.z);
      slot.mesh.scale.setScalar(1);
      slot.mesh.material.opacity = 0.9;
    }

    /* -------------------------------------------------------- per-frame */
    loop() {
      this.raf = requestAnimationFrame(this.loop);
      const rawDt = this.clock.getDelta();
      let dt = rawDt;
      if (dt > 0.05) dt = 0.05;
      this.t += dt;
      if (this.onFrame) this.onFrame(dt, this.t);
      this.updateAnimation(dt, this.t);
      this.updateCamera(dt, this.t);
      this.renderer.render(this.scene, this.camera);
      // 自适应画质：持续约 18 fps 以下时自动关闭实时阴影并降到 1x 像素比。
      if (!this.forceHighFx && !this.forceLowFx && !this.lowFx) {
        if (document.hidden || rawDt > 0.6) {
          this.perf.frames = 0; this.perf.time = 0;
        } else {
          this.perf.frames += 1; this.perf.time += rawDt;
          if (this.perf.frames >= 14 && this.perf.time >= 1.4) {
            const avg = this.perf.time / this.perf.frames;
            this.perf.frames = 0; this.perf.time = 0;
            if (avg > 0.055) this.setLowFx(true);
          }
        }
      }
    }

    updateAnimation(dt, t) {
      const clickRay = null; void clickRay;
      // 家人
      this.members.forEach((m) => {
        const parts = m.parts;
        if (m.state === 'walking' && m.walk) {
          const w = m.walk;
          w.t = Math.min(1, w.t + dt / w.dur);
          const k = smooth(w.t);
          m.root.position.x = lerp(w.fx, m.gatherPos.x, k);
          m.root.position.z = lerp(w.fz, m.gatherPos.z, k);
          m.root.position.y = 0.065 + Math.sin(Math.PI * w.t) * 0.72;
          m.root.rotation.y = lerpAngle(w.fyaw, m.gatherYaw, k);
          const ph = w.t * Math.PI * 4 + m.phase;
          parts.armL.rotation.x = Math.sin(ph) * 0.8;
          parts.armR.rotation.x = -Math.sin(ph) * 0.8;
          parts.body.rotation.z = Math.sin(ph) * 0.05;
          if (w.t >= 1) {
            m.state = 'gathered'; m.walk = null;
            m.root.position.set(m.gatherPos.x, 0.065, m.gatherPos.z);
            m.root.rotation.y = m.gatherYaw;
            parts.armL.rotation.x = 0; parts.armR.rotation.x = 0; parts.body.rotation.z = 0;
          }
        } else {
          const bob = Math.sin(t * 2.1 + m.phase) * (this.reducedMotion ? 0.012 : 0.028);
          m.root.position.y = 0.065 + bob;
          if (m.state === 'gathered' && this.mode === 'result') {
            parts.armL.rotation.x = m.holdPose ? -0.72 : Math.sin(t * 2.1 + m.phase) * 0.08;
            parts.armR.rotation.x = m.holdPose ? -0.72 : -Math.sin(t * 2.1 + m.phase) * 0.08;
          } else if (!m.holdPose) {
            parts.armL.rotation.x = Math.sin(t * 1.8 + m.phase) * 0.045;
            parts.armR.rotation.x = -Math.sin(t * 1.8 + m.phase) * 0.045;
          }
          parts.body.rotation.z = Math.sin(t * 1.05 + m.phase) * 0.012;
        }
        if (m.ringGroup.visible) {
          m.ringGroup.rotation.y = t * 1.15;
          const sc = 1 + Math.sin(t * 4.2) * 0.045;
          m.ringGroup.scale.setScalar(sc);
        }
        if (m.marker.visible) {
          m.marker.rotation.y = t * 2.2;
          m.marker.position.y = m.labelY + 1.02 + Math.sin(t * 3.6) * 0.12;
          m.marker.scale.setScalar(1 + Math.sin(t * 4) * 0.06);
        }
        if (m.beacon.visible) {
          m.beacon.material.opacity = 0.34 + Math.sin(t * 3.2 + m.phase) * 0.12;
          m.beacon.rotation.y = t * 0.45;
          m.beaconRing.visible = m.beacon.visible;
        } else {
          m.beaconRing.visible = false;
        }
        if (m.label.sprite.visible) {
          m.label.sprite.position.y = m.labelY + Math.sin(t * 2.1 + m.phase) * 0.025;
        }
      });

      // 主角
      const av = this.avatar;
      if (this.mode === 'result') {
        av.root.position.x = this.avatarBase.x; av.root.position.z = this.avatarBase.z;
        av.root.position.y = 0.07 + Math.sin(t * 2.0 + av.phase) * 0.028;
        av.root.rotation.y = lerpAngle(av.root.rotation.y, this.avatarTargetYaw, 1 - Math.exp(-dt * 7));
        av.parts.armL.rotation.x = Math.sin(t * 2.0 + av.phase) * 0.12;
        av.parts.armR.rotation.x = -Math.sin(t * 2.0 + av.phase) * 0.12;
        av.parts.body.rotation.z = Math.sin(t * 1.1 + av.phase) * 0.015;
      } else if (this.mode === 'play') {
        if (this.avatarMoving) this.avatarWalkPhase += dt * 11;
        const bob = this.avatarMoving ? Math.abs(Math.sin(this.avatarWalkPhase)) * 0.07 : Math.sin(t * 2.1 + 0.7) * 0.026;
        av.root.position.x = this.avatarBase.x; av.root.position.z = this.avatarBase.z;
        av.root.position.y = 0.07 + bob;
        av.root.rotation.y = lerpAngle(av.root.rotation.y, this.avatarTargetYaw, 1 - Math.exp(-dt * 14));
        if (!av.holdPose) {
          const sw = this.avatarMoving ? Math.sin(this.avatarWalkPhase) * 0.72 : Math.sin(t * 2.1) * 0.045;
          av.parts.armL.rotation.x = sw; av.parts.armR.rotation.x = -sw;
        }
        av.parts.body.rotation.z = this.avatarMoving ? Math.sin(this.avatarWalkPhase) * 0.045 : Math.sin(t * 1.3) * 0.012;
        if (av.boost.visible) {
          av.boost.rotation.y = t * 3.0;
          av.boost.position.y = 0.12 + Math.sin(t * 5) * 0.04;
        }
      } else {
        av.root.position.x = this.avatarBase.x; av.root.position.z = this.avatarBase.z;
        av.root.position.y = 0.07 + Math.sin(t * 2.0 + av.phase) * 0.025;
        if (!av.holdPose) { av.parts.armL.rotation.x = Math.sin(t * 1.8) * 0.05; av.parts.armR.rotation.x = -Math.sin(t * 1.8) * 0.05; }
        av.parts.body.rotation.z = Math.sin(t * 1.2) * 0.012;
      }
      if (av.label.sprite.visible) av.label.sprite.position.y = 3.22 * av.scale + 0.08 + Math.sin(t * 2.1) * 0.02;

      if (this.balloonGroup) this.balloonGroup.rotation.z = Math.sin(t * 0.8) * 0.035;

      // 雷达脉冲
      this.pulses.forEach((p) => {
        if (p.dur <= 0) return;
        p.age += dt;
        const k = clamp(p.age / p.dur, 0, 1);
        const e = 1 - Math.pow(1 - k, 2.2);
        p.mesh.scale.setScalar(1 + e * 23.5);
        p.mesh.material.opacity = (1 - k) * 0.82;
        if (k >= 1) { p.dur = 0; p.mesh.visible = false; }
      });

      // 彩纸
      let changed = false;
      for (let i = 0; i < this.pMax; i++) {
        const p = this.particleList[i];
        if (p.life <= 0) continue;
        changed = true;
        p.life -= dt;
        p.vy -= 9.5 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.y < 0.08) { p.y = 0.08; p.vy *= -0.32; p.vx *= 0.62; p.vz *= 0.62; }
        if (p.life <= 0) { p.y = -50; }
        this.pPositions[i * 3] = p.x;
        this.pPositions[i * 3 + 1] = p.y;
        this.pPositions[i * 3 + 2] = p.z;
      }
      if (changed) this.particlePoints.geometry.attributes.position.needsUpdate = true;
    }

    cameraSettings(mode, t) {
      const w = window.innerWidth || 1, h = window.innerHeight || 1;
      const aspect = w / h;
      const wide = aspect > 1.16;
      const mobile = aspect < 0.86;
      const off = new T.Vector3();
      let target = new T.Vector3();
      let fov = 36;
      if (mode === 'play') {
        if (mobile) { off.set(10.0, 17.2, 14.2); fov = 43; }
        else if (!wide) { off.set(11.5, 15.8, 15.2); fov = 39; }
        else { off.set(11.5, 14.0, 13.3); fov = 36; }
        target.set(this.avatarBase.x, 1.0, this.avatarBase.z + 0.45);
        return { position: target.clone().add(off), target: target, fov: fov, smooth: true };
      }
      if (mode === 'result') {
        const cx = wide ? -4.9 : 0;
        const a = 0.55 + Math.sin(t * 0.19) * 0.2;
        const r = wide ? 15.8 : (mobile ? 20.5 : 18.5);
        const height = wide ? 8.6 : 10.4;
        target.set(cx, 1.45, 0.1);
        return { position: new T.Vector3(cx + Math.sin(a) * r, height, 0.1 + Math.cos(a) * r), target: target, fov: wide ? 35 : 42, smooth: false };
      }
      // menu
      const cx = wide ? -5.4 : 0;
      const a = 0.54 + Math.sin(t * 0.13) * 0.13;
      const r = wide ? 23.5 : 23.0;
      const height = wide ? 11.7 : 13.2;
      target.set(cx, 0.75, -0.25);
      return { position: new T.Vector3(cx + Math.sin(a) * r, height, -0.25 + Math.cos(a) * r), target: target, fov: wide ? 35 : 42, smooth: false };
    }

    setView(mode, snap) {
      if (mode !== 'play' || !snap) { /* camera mode is read from this.mode */ }
      if (snap) this.updateCamera(0, this.t, true);
    }

    updateCamera(dt, t, snap) {
      const cs = this.cameraSettings(this.mode, t);
      if (cs.smooth && !snap) {
        const k = 1 - Math.exp(-dt * 6.5);
        this.camera.position.lerp(cs.position, k);
        this.camLook.lerp(cs.target, k);
      } else {
        this.camera.position.copy(cs.position);
        this.camLook.copy(cs.target);
      }
      this.camera.lookAt(this.camLook);
      if (Math.abs(this.camera.fov - cs.fov) > 0.01) {
        this.camera.fov += (cs.fov - this.camera.fov) * (snap ? 1 : (1 - Math.exp(-dt * 5)));
        this.camera.updateProjectionMatrix();
      }
      this.cameraInfo = { position: cs.position, target: cs.target };
    }

    getMoveBasis() {
      const w = window.innerWidth || 1, h = window.innerHeight || 1;
      const aspect = w / h, mobile = aspect < 0.86, wide = aspect > 1.16;
      const off = mobile ? { x: 10.0, z: 14.2 } : (!wide ? { x: 11.5, z: 15.2 } : { x: 11.5, z: 13.3 });
      const len = Math.hypot(off.x, off.z);
      return { fx: -off.x / len, fz: -off.z / len, rx: off.z / len, rz: -off.x / len };
    }

    resize() {
      const w = window.innerWidth || 1, h = window.innerHeight || 1;
      this.renderer.setPixelRatio(this.targetPixelRatio());
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.updateCamera(0, this.t, true);
    }

    /* ------------------------------------------------------ UI helpers */
    projectPosition(x, y, z) {
      this.tmpVec.set(x, y, z).project(this.camera);
      return { x: (this.tmpVec.x * 0.5 + 0.5) * (window.innerWidth || 1), y: (-this.tmpVec.y * 0.5 + 0.5) * (window.innerHeight || 1), visible: this.tmpVec.z < 1 && this.tmpVec.z > -1 };
    }

    pickMemberAt(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const w = rect.width || 1, h = rect.height || 1;
      this.pointer.x = ((clientX - rect.left) / w) * 2 - 1;
      this.pointer.y = -((clientY - rect.top) / h) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.clickTargets, false);
      if (hits.length) return hits[0].object.userData.memberId || null;
      return null;
    }

    drawMinimap(canvas, radarActive) {
      const ctx = canvas.getContext('2d');
      const w = canvas.width, h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const innerW = w - 28, innerH = h - 28;
      const scale = Math.min(innerW / 48, innerH / 40);
      const ox = w / 2, oy = h / 2;
      const X = (x) => ox + x * scale, Z = (z) => oy + z * scale;
      // 圆角底图
      roundRectPath(ctx, 4, 4, w - 8, h - 8, 30);
      ctx.save(); ctx.clip();
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#c9ead5'); bg.addColorStop(1, '#b5dfca');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
      // 浅色小径
      ctx.lineCap = 'round';
      this.familyData.forEach((m) => {
        ctx.strokeStyle = 'rgba(255,245,226,.86)'; ctx.lineWidth = 11;
        ctx.beginPath(); ctx.moveTo(X(0), Z(0)); ctx.lineTo(X(m.x), Z(m.z)); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,.52)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(X(0), Z(0)); ctx.lineTo(X(m.x), Z(m.z)); ctx.stroke();
      });
      // 广场
      ctx.beginPath(); ctx.arc(X(0), Z(0), 5.7 * scale, 0, TAU); ctx.fillStyle = '#ffe5ce'; ctx.fill();
      ctx.lineWidth = 5; ctx.strokeStyle = '#ffb2a1'; ctx.stroke();
      ctx.beginPath(); ctx.arc(X(0), Z(0), 2.3 * scale, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fill();
      // 小地标：鱼塘与菜园
      ctx.save(); ctx.translate(X(8.0), Z(13.8)); ctx.scale(1.26, 0.88);
      ctx.beginPath(); ctx.arc(0, 0, 2.1 * scale, 0, TAU); ctx.fillStyle = '#7fd2e5'; ctx.fill(); ctx.restore();
      ctx.fillStyle = 'rgba(92,160,110,.55)';
      roundRectPath(ctx, X(-14.0) - 1.8 * scale, Z(12.2) - 1.2 * scale, 3.5 * scale, 2.3 * scale, 8); ctx.fill();
      // 家人站点
      const now = performance.now();
      this.members.forEach((m) => {
        const px = X(m.data.x), pz = Z(m.data.z);
        if (m.state === 'station') {
          const isTarget = m.id === this.targetId;
          const revealed = radarActive && this.revealSet.has(m.id);
          if (revealed && !isTarget) {
            const rp = (now / 700 + m.phase) % 1;
            ctx.beginPath(); ctx.arc(px, pz, (7 + rp * 12) * (w / 440), 0, TAU);
            ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,195,55,.85)'; ctx.stroke();
          }
          ctx.beginPath(); ctx.arc(px, pz, 7.3 * (w / 440), 0, TAU);
          ctx.fillStyle = isTarget ? '#ffad1f' : m.palette.primary; ctx.fill();
          ctx.lineWidth = isTarget ? 4 : 2.5; ctx.strokeStyle = '#fffaf1'; ctx.stroke();
          if (isTarget) {
            const pulse = (now % 1300) / 1300;
            ctx.beginPath(); ctx.arc(px, pz, (9 + pulse * 17) * (w / 440), 0, TAU);
            ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(255,173,31,' + (1 - pulse) + ')'; ctx.stroke();
            ctx.fillStyle = '#3a2233'; ctx.font = '900 ' + Math.round(21 * (w / 440)) + 'px ' + FONT;
            ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
            ctx.fillText('目标', px, pz - 10 * (w / 440));
          }
        } else {
          // 已找到：画一颗小对勾
          ctx.beginPath(); ctx.arc(px, pz, 5.5 * (w / 440), 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fill();
          ctx.strokeStyle = '#4c9b7c'; ctx.lineWidth = 3.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
          ctx.beginPath(); ctx.moveTo(px - 4 * (w / 440), pz); ctx.lineTo(px - 1 * (w / 440), pz + 3.5 * (w / 440)); ctx.lineTo(px + 5 * (w / 440), pz - 4 * (w / 440)); ctx.stroke();
        }
      });
      // 浩峻的位置与朝向
      const ax = X(this.avatarBase ? this.avatarBase.x : AVATAR_START.x), az = Z(this.avatarBase ? this.avatarBase.z : AVATAR_START.z);
      ctx.save(); ctx.translate(ax, az); ctx.rotate(-(this.avatar ? this.avatar.root.rotation.y : 0));
      ctx.beginPath(); ctx.arc(0, 0, 11 * (w / 440), 0, TAU); ctx.fillStyle = '#ff5f7e'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = '#fffaf1'; ctx.stroke();
      ctx.fillStyle = '#fffaf1'; ctx.beginPath(); ctx.moveTo(0, 5.5 * (w / 440)); ctx.lineTo(-4.8 * (w / 440), -4.5 * (w / 440)); ctx.lineTo(4.8 * (w / 440), -4.5 * (w / 440)); ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.restore();
      // 外框
      roundRectPath(ctx, 4, 4, w - 8, h - 8, 30);
      ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(46,32,51,.85)'; ctx.stroke();
    }

    /* -------------------------------------------------------- photo out */
    exportPhoto() {
      const prevMode = this.mode;
      const prevLook = this.camLook.clone();
      const prevPos = this.camera.position.clone();
      // 把大家放在画面正中央，临时渲染一帧干净的 3D 全家福
      const aspect = (window.innerWidth || 1) / (window.innerHeight || 1);
      const wide = aspect > 1.16, mobile = aspect < 0.86;
      const radius = mobile ? 20.5 : 15.2, height = mobile ? 10.2 : 8.2;
      this.camera.position.set(Math.sin(0.56) * radius, height, Math.cos(0.56) * radius);
      this.camera.lookAt(0, 1.45, 0.1);
      const prevFov = this.camera.fov;
      this.camera.fov = mobile ? 42 : 35; this.camera.updateProjectionMatrix();
      this.renderer.render(this.scene, this.camera);
      const src = this.renderer.domElement;
      const cw = 1600, ch = 1100;
      const out = document.createElement('canvas'); out.width = cw; out.height = ch;
      const ctx = out.getContext('2d');
      const sky = ctx.createLinearGradient(0, 0, cw, ch);
      sky.addColorStop(0, '#79d6ef'); sky.addColorStop(0.52, '#c8eef0'); sky.addColorStop(1, '#ffd9bc');
      ctx.fillStyle = sky; ctx.fillRect(0, 0, cw, ch);
      // 波点装饰
      ctx.globalAlpha = 0.16; ctx.fillStyle = '#ffffff';
      for (let y = 22; y < ch; y += 28) for (let x = 22; x < cw; x += 28) { ctx.beginPath(); ctx.arc(x, y, 3, 0, TAU); ctx.fill(); }
      ctx.globalAlpha = 1;
      // 照片区域
      const padX = 52, padTop = 44, photoH = 888, photoW = cw - padX * 2;
      ctx.save();
      ctx.shadowColor = 'rgba(46,32,51,.28)'; ctx.shadowBlur = 34; ctx.shadowOffsetY = 16;
      roundRectPath(ctx, padX, padTop, photoW, photoH, 38); ctx.fillStyle = '#fffdf7'; ctx.fill(); ctx.fill();
      ctx.restore();
      roundRectPath(ctx, padX + 16, padTop + 16, photoW - 32, photoH - 32, 28);
      ctx.save(); ctx.clip();
      ctx.fillStyle = '#cfedf2'; ctx.fillRect(padX + 16, padTop + 16, photoW - 32, photoH - 32);
      // 按原比例 contain 进相框
      const sw = src.width, sh = src.height;
      const availW = photoW - 32, availH = photoH - 32;
      const k = Math.min(availW / sw, availH / sh);
      const dw = sw * k, dh = sh * k;
      ctx.drawImage(src, padX + 16 + (availW - dw) / 2, padTop + 16 + (availH - dh) / 2, dw, dh);
      ctx.restore();
      // 底部标题
      ctx.fillStyle = '#2e2033';
      ctx.font = '900 56px ' + FONT; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      ctx.fillText('找浩峻！· 幸福里全家福', padX + 10, 1001);
      ctx.textAlign = 'right'; ctx.fillStyle = '#a33c1d';
      ctx.font = '900 34px ' + FONT;
      ctx.fillText(this.members.length + ' / ' + this.members.length + ' · 一家人整整齐齐', cw - padX - 10, 1003);
      ctx.fillStyle = '#ffcf46'; ctx.beginPath(); ctx.arc(padX + 36, 986, 0, 0, TAU); ctx.fill();
      // 胶带装饰
      ctx.save(); ctx.translate(cw / 2, 44); ctx.rotate(-0.025);
      ctx.fillStyle = 'rgba(255,207,70,.88)'; ctx.fillRect(-140, -24, 280, 48); ctx.restore();
      this.camera.position.copy(prevPos); this.camera.lookAt(prevLook);
      this.camera.fov = prevFov; this.camera.updateProjectionMatrix();
      this.renderer.render(this.scene, this.camera);
      void wide; void prevMode;
      return out.toDataURL('image/png');
    }

    dispose() {
      cancelAnimationFrame(this.raf);
      window.removeEventListener('resize', this.resize);
      this.renderer.dispose();
    }
  }

  window.HaojunWorld = HaojunWorld;
})();
