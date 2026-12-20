/* =============================================================================
 * 10-sprites.js —— 像素美术层
 *   05 和 06 保存主角与保镖点阵，其余点阵在本文件。
 *   点号表示透明，所有角色都从脚底中心绘制。
 * ========================================================================== */
(function () {
  var G = window.G;
  if (!G) throw new Error('10-sprites.js 必须在 00-core.js 之后加载');

  /* ------------------------------------------------------ 点阵：钢琴键 / 音符 */

  // 祥子的远程弹体：一个八分音符（5 色块，够辨识就行）
  var NOTE = [
    '..111',
    '..111',
    '..1.1',
    '..1.1',
    '..1.1',
    '11111',
    '11111',
    '.111.'
  ];
  var PAL_NOTE = { '1': '#DFF3FF' };
  var PAL_NOTE_SAKIKO = { '1': '#BFE6FF' };
  var PAL_NOTE_ANON = { '1': '#FFC2D4' };

  /* --------------------------------------------------- 点阵：经验球 / 金币 */

  var ORB = [
    '.222.',
    '23332',
    '23332',
    '.222.'
  ];
  var PAL_XP = { '2': '#3fbf72', '3': '#c6ffd8' };

  var COIN = [
    '.222.',
    '23332',
    '23332',
    '.222.'
  ];
  var PAL_COIN = { '2': '#c9901c', '3': '#ffe27a' };

  var HEART = [
    '.2.2.',
    '22222',
    '22222',
    '.222.',
    '..2..'
  ];
  var PAL_HP = { '2': '#ff5566' };

  /* ------------------------------------------------------------- 精灵构建器 */

  function makeCanvas(w, h) {
    var cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    return cv;
  }

  /** 由点阵 + 调色板生成一张离屏 canvas */
  function makeSprite(rows, pal, opt) {
    opt = opt || {};
    var h = rows.length, w = rows[0].length;
    var cv = makeCanvas(w, h);
    var ctx = cv.getContext('2d');
    if (!ctx) return cv;
    var outlineMode = !!opt.outline;
    for (var y = 0; y < h; y++) {
      var row = rows[y];
      if (row.length !== w) {
        throw new Error('精灵第 ' + y + ' 行宽度 ' + row.length + '，应为 ' + w);
      }
      for (var x = 0; x < w; x++) {
        var ch = row.charAt(x);
        if (ch === '.') continue;
        if (outlineMode) {
          // 描边层：所有非透明像素一律涂成描边色
          ctx.fillStyle = pal.Z || '#000';
        } else {
          var col = pal[ch];
          if (!col) continue;
          ctx.fillStyle = col;
        }
        ctx.fillRect(x, y, 1, 1);
      }
    }
    if (opt.outline && !outlineMode) {
      return addOutline(cv, pal.Z || '#000');
    }
    return cv;
  }

  /** 把精灵四周扩一圈实心描边（像素游戏里最好用的可读性手段） */
  function addOutline(src, color) {
    var w = src.width, h = src.height;
    var out = makeCanvas(w + 2, h + 2);
    var ctx = out.getContext('2d');
    if (!ctx) return src;
    ctx.drawImage(src, 0, 0 + 1, w, h, 1, 1, w, h); // 占位（最后会被覆盖，见下）
    ctx.clearRect(0, 0, w + 2, h + 2);
    // 先用 8 邻域偏移把描边画出来
    ctx.fillStyle = color;
    var dx, dy;
    for (dy = -1; dy <= 1; dy++) {
      for (dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        ctx.drawImage(src, dx + 1, dy + 1);
      }
    }
    // 但偏移画法会保留源图颜色，所以改成"在源图 alpha 的外围补色"：
    // 用 globalCompositeOperation 把源图作为遮罩以外的部分留下
    ctx.globalCompositeOperation = 'destination-out';
    ctx.drawImage(src, 1, 1);
    ctx.globalCompositeOperation = 'source-over';
    // 描边层已只保留边缘环，中间透明；真正的人物图由调用方叠在上面
    return out;
  }

  /** 水平镜像一张 canvas */
  function mirror(src) {
    var cv = makeCanvas(src.width, src.height);
    var ctx = cv.getContext('2d');
    if (!ctx) return cv;
    ctx.translate(src.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(src, 0, 0);
    return cv;
  }

  /* ------------------------------------------------------------ 精灵仓库 */

  var cache = Object.create(null);
  var playerAngles = Object.create(null);
  var playerSurface = makeCanvas(144, 128);
  var playerCtx = playerSurface.getContext('2d');
  playerCtx.imageSmoothingEnabled = false;

  var PLAYER_VIEWS = {
    down: 'down', downRight: 'downRight', right: 'side', upRight: 'upRight',
    up: 'up', upLeft: 'upRight', left: 'side', downLeft: 'downLeft'
  };
  var PLAYER_MIRROR = { upLeft: true, left: true };
  var PLAYER_RIGS = {
    anon: {
      // 每个视角的裙边高度及两腿根部。侧面的远腿先画。
      headRows: 37,
      hips: { down: [62, 41, 49], downRight: [62, 41, 49], downLeft: [62, 41, 49], side: [62, 49, 57],
        upRight: [62, 47, 55], up: [62, 45, 53] },
      near: ['#f9edde', '#d7bfba', '#495747', '#333b36', '#282d2b', '#535852'],
      far: ['#ddc8c0', '#b79d9c', '#3d493d', '#2a332e', '#242a26', '#424941']
    },
    sakiko: {
      headRows: 41,
      hips: { down: [62, 47, 55], downRight: [62, 47, 55], downLeft: [62, 40, 48], side: [60, 50, 57],
        upRight: [64, 49, 57], up: [64, 47, 55] },
      near: ['#5a5351', '#4b4648', '#57514f', '#403d42', '#27272a', '#47464c'],
      far: ['#4b4648', '#3d383e', '#494348', '#353237', '#242427', '#3b3a3f']
    }
  };

  var ROWS = {};
  var PAL_OF = {};
  Object.keys(G.PlayerPixels).forEach(function (name) {
    var art = G.PlayerPixels[name];
    ROWS[name] = art.views.down;
    PAL_OF[name] = art.palette;
  });
  Object.keys(G.GuardPixels).forEach(function (name) {
    var art = G.GuardPixels[name];
    ROWS[name] = art.rows;
    PAL_OF[name] = art.palette;
  });

  var SIZE = Object.create(null);
  var bossFrames = Object.create(null);

  function spriteEntry(base, outlineColor) {
    var outlined = outlineColor ? addOutline(base, outlineColor) : base;
    var left = mirror(base);
    return {
      w: base.width,
      h: base.height,
      base: base,
      outline: outlined,
      right: base,
      left: left,
      rightOutline: outlined,
      leftOutline: outlined === base ? left : mirror(outlined)
    };
  }

  function guardStep(name, step) {
    var rows = ROWS[name];
    var pixels = rows.map(function (row) { return row.split(''); });
    var strideRow = 46;
    var legs = rows[52];
    var center = (legs.search(/[^.]/) + legs.search(/[^.]\.*$/) + 1) / 2;
    for (var y = strideRow; y < rows.length; y++) pixels[y].fill('.');
    for (y = strideRow; y < rows.length; y++) {
      for (var x = 0; x < rows[y].length; x++) {
        var color = rows[y][x];
        if (color === '.') continue;
        var side = x < center ? -1 : 1;
        var lift = side === step ? Math.round((y - strideRow) * 0.23) : 0;
        var spread = Math.floor((y - strideRow) / 5);
        pixels[y - lift][x + side * spread] = color;
      }
    }
    return makeSprite(pixels.map(function (row) { return row.join(''); }), PAL_OF[name]);
  }

  function entry(name, step) {
    var bossStep = step && bossFrames[name];
    var animated = step && (G.GuardPixels[name] || bossStep);
    var key = animated ? name + (step < 0 ? '-step-left' : '-step-right') : name;
    if (!cache[key]) {
      var base = bossStep ? makeBossStep(cache[name].base, step)
        : animated ? guardStep(name, step) : makeSprite(ROWS[name], PAL_OF[name]);
      cache[key] = spriteEntry(base, bossStep ? null : (PAL_OF[name].Z || '#000'));
      SIZE[name] = { w: base.width, h: base.height };
    }
    return cache[key];
  }

  function makeBossStep(base, step) {
    var canvas = makeCanvas(base.width, base.height);
    var ctx = canvas.getContext('2d');
    var split = 65, mid = base.width / 2, foot = base.height - split;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(base, 0, 0, base.width, split, 0, 0, base.width, split);
    // 只抬起立绘底部的一侧脚，脸、发型、衣领都沿用原图。
    if (step < 0) ctx.drawImage(base, 0, split, mid, foot, -1, split - 2, mid, foot);
    else ctx.drawImage(base, mid, split, mid, foot, mid + 1, split - 2, mid, foot);
    if (step < 0) ctx.drawImage(base, mid, split, mid, foot, mid, split, mid, foot);
    else ctx.drawImage(base, 0, split, mid, foot, 0, split, mid, foot);
    return canvas;
  }

  function preloadBoss(candidate) {
    if (!candidate || !window.Image) return;
    var key = 'boss-look-' + candidate.id;
    if (key in bossFrames) return;
    bossFrames[key] = false;
    var image = new window.Image();
    image.onload = function () {
      if (!candidate.maple && (image.naturalWidth !== 96 || image.naturalHeight !== 96)) return;
      var base = makeCanvas(96, 80);
      if(candidate.maple){
        // 原图留有透明边，按鞋底对齐 80 像素高的战斗画布。
        const ctx=base.getContext('2d');
        ctx.imageSmoothingQuality='high';
        ctx.drawImage(image,0,34,image.naturalWidth,1202,6,0,84,80);
      }else base.getContext('2d').drawImage(image, 0, 8, 96, 80, 0, 0, 96, 80);
      cache[key] = spriteEntry(base, null);
      bossFrames[key] = true;
    };
    image.src = candidate.file;
  }

  function getPlayerFrame(name, facing) {
    var variant = PLAYER_VIEWS[facing];
    if (variant === 'down') return entry(name).base;
    var key = name + '-' + variant;
    if (!(key in playerAngles)) {
      var data = G.PlayerPixels[name];
      var base = makeSprite(data.views[variant], data.palette);
      var canMirror = variant === 'side' || variant === 'upRight';
      playerAngles[key] = { base: base, flipped: canMirror ? mirror(base) : base };
    }
    var angle = playerAngles[key];
    return PLAYER_MIRROR[facing] ? angle.flipped : angle.base;
  }

  function whiteSilhouette(base) {
    var image = makeCanvas(base.width, base.height);
    var ctx = image.getContext('2d');
    ctx.drawImage(base, 0, 0);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, base.width, base.height);
    return image;
  }

  function footPosition(phase, root, ground, pose) {
    // 支撑脚匀速向后，摆动脚抬起后落地。两脚相差半个周期。
    var swing = Math.max(0, (phase - 0.54) / 0.46);
    var reach = swing > 0 ? -Math.cos(swing * Math.PI) : 1 - 2 * phase / 0.54;
    var lift = Math.sin(swing * Math.PI);
    return {
      x: root + reach * pose.gait * pose.walkDX * 14,
      y: ground + pose.gait * (reach * pose.walkDY * 6.4 - lift * 8)
    };
  }

  function drawPlayerLeg(ctx, fromX, fromY, foot, toe, colors, width) {
    var heelY = Math.max(fromY + 4, Math.round(foot.y) - 4);
    for (var y = fromY; y <= heelY; y++) {
      var progress = (y - fromY) / (heelY - fromY);
      var center = Math.round(fromX + (foot.x - fromX) * progress);
      var thigh = progress < 0.53;
      var legWidth = width - (progress > 0.68 ? 1 : 0);
      var left = center - Math.floor(legWidth / 2);
      ctx.fillStyle = colors[thigh ? 1 : 3];
      ctx.fillRect(left, y, legWidth, 1);
      ctx.fillStyle = colors[thigh ? 0 : 2];
      ctx.fillRect(left + 1, y, legWidth - 2, 1);
    }
    var shoeX = Math.round(foot.x) - Math.floor(width / 2) + Math.min(0, toe);
    var shoeW = width + Math.abs(toe);
    ctx.fillStyle = colors[4];
    ctx.fillRect(shoeX + 1, heelY + 1, shoeW - 2, 1);
    ctx.fillRect(shoeX, heelY + 2, shoeW, 2);
    ctx.fillRect(shoeX + 1, heelY + 4, shoeW - 2, 1);
    ctx.fillStyle = colors[5];
    ctx.fillRect(shoeX + 1, heelY + 2, shoeW - 3, 1);
  }

  function drawPlayerParts(ctx, name, img, pose) {
    var variant = PLAYER_VIEWS[pose.facing];
    var rig = PLAYER_RIGS[name];
    var hips = rig.hips[variant];
    var skirtY = hips[0];
    var mirrored = PLAYER_MIRROR[pose.facing];
    var first = mirrored ? img.width - 1 - hips[1] : hips[1];
    var second = mirrored ? img.width - 1 - hips[2] : hips[2];
    var left = -Math.round((first + second) / 2);
    var bodyX = Math.round(pose.bodyX * 2);
    var bodyY = Math.round(pose.bodyY * 2);
    var side = Math.sin(pose.angle);
    var toe = Math.abs(side) > 0.51 ? Math.sign(side) * 2 : 0;
    var farGround = toe ? 77 : 79;
    var far = footPosition(pose.phase, first, farGround, pose);
    var near = footPosition((pose.phase + 0.5) % 1, second, 79, pose);
    if (pose.plant) {
      var lead = (first < second) === (pose.plant < 0) ? far : near;
      var trail = lead === near ? far : near;
      lead.x += pose.plant * 2;
      trail.x -= pose.plant * 0.6;
      lead.y += pose.depth * 2;
      trail.y -= pose.depth;
    }
    var width = name === 'anon' ? 6 : 8;
    ctx.save();
    ctx.translate(left, -img.height);
    if (near.y < far.y - 2) {
      drawPlayerLeg(ctx, second + bodyX, skirtY + bodyY - 2, near, toe, rig.near, width);
      drawPlayerLeg(ctx, first + bodyX, skirtY + bodyY - 2, far, toe, rig.far, width);
    } else {
      drawPlayerLeg(ctx, first + bodyX, skirtY + bodyY - 2, far, toe, rig.far, width);
      drawPlayerLeg(ctx, second + bodyX, skirtY + bodyY - 2, near, toe, rig.near, width);
    }
    // 头部整体位移。衔接量只递减到颈部以下，眼睛和刘海不会分行错位。
    var lean = Math.round(pose.lean * 2);
    if (!lean) {
      ctx.drawImage(img, 0, 0, img.width, skirtY, bodyX, bodyY, img.width, skirtY);
    } else {
      var bandStart = 0;
      var bandShift = lean;
      for (var y = rig.headRows; y <= skirtY; y++) {
        var shift = Math.round(lean * (skirtY - y) / (skirtY - rig.headRows));
        if (shift === bandShift && y !== skirtY) continue;
        var height = y - bandStart;
        ctx.drawImage(img, 0, bandStart, img.width, height, bodyX + bandShift, bodyY + bandStart, img.width, height);
        bandStart = y;
        bandShift = shift;
      }
    }
    ctx.restore();
  }

  var Sprites = {
    ROWS: ROWS,
    SIZE: SIZE,
    PAL_OF: PAL_OF,     // 暴露出去，好让 dev/smoke.js 直接按它校验点阵字符（加新精灵不用改自检）

    register: function (id,canvas) { cache[id] = spriteEntry(canvas,null); },
    preloadBoss: preloadBoss,
    enemySprite: function (definition) {
      var candidate = definition.bossLook;
      if (!candidate) return definition.sprite;
      var key = 'boss-look-' + candidate.id;
      preloadBoss(candidate);
      return bossFrames[key] ? key : definition.sprite;
    },

    /** 全部构建一遍（启动时调用，早点暴露点阵宽度错误） */
    build: function () {
      var n = 0;
      for (var k in ROWS) { entry(k); n++; }
      Object.keys(PLAYER_RIGS).forEach(function (name) {
        Object.keys(PLAYER_VIEWS).forEach(function (facing) { getPlayerFrame(name, facing); });
      });
      // 小道具
      cache.__note = { w: 5, h: 8, base: makeSprite(NOTE, PAL_NOTE), outline: makeSprite(NOTE, PAL_NOTE) };
      cache.__noteAnon = { w: 5, h: 8, base: makeSprite(NOTE, PAL_NOTE_ANON), outline: makeSprite(NOTE, PAL_NOTE_ANON) };
      cache.__noteSakiko = { w: 5, h: 8, base: makeSprite(NOTE, PAL_NOTE_SAKIKO), outline: makeSprite(NOTE, PAL_NOTE_SAKIKO) };
      cache.__xp = { w: 4, h: 4, base: makeSprite(ORB, PAL_XP), outline: makeSprite(ORB, PAL_XP) };
      cache.__coin = { w: 4, h: 4, base: makeSprite(COIN, PAL_COIN), outline: makeSprite(COIN, PAL_COIN) };
      cache.__heart = { w: 5, h: 5, base: makeSprite(HEART, PAL_HP), outline: makeSprite(HEART, PAL_HP) };
      return n;
    },

    get: entry,

    getPlayerFrame: getPlayerFrame,

    drawPlayer: function (ctx, name, x, y, size, pose, flash) {
      var img = getPlayerFrame(name, pose.facing);
      var scale = size / img.height;
      // 动作时让头部固定在离屏画布的同一位置，身体和双腿相对它运动。
      // 最终只对头部锚点取整。非整数缩放时眼睛、刘海也会采样相同的像素。
      var dx = Math.round(pose.bodyX * 2) + Math.round(pose.lean * 2);
      var dy = Math.round(pose.bodyY * 2);
      playerCtx.clearRect(0, 0, playerSurface.width, playerSurface.height);
      playerCtx.save();
      playerCtx.translate(72 - dx, 100 - dy);
      drawPlayerParts(playerCtx, name, img, pose);
      if (flash > 0) {
        playerCtx.globalCompositeOperation = 'source-atop';
        playerCtx.globalAlpha = Math.min(0.58, flash * 3);
        playerCtx.fillStyle = '#fff5f6';
        playerCtx.fillRect(dx-72, dy-100, playerSurface.width, playerSurface.height);
      }
      playerCtx.restore();
      var ax = x + pose.x + dx * scale, ay = y + pose.y + (dy - img.height) * scale;
      var m = ctx.getTransform && ctx.getTransform();
      if (m && !m.b && !m.c && m.a > 0 && m.d > 0) {
        var sx = scale*m.a, sy = scale*m.d;
        ctx.save();
        ctx.setTransform(1,0,0,1,Math.round(ax*m.a+m.e),Math.round(ay*m.d+m.f));
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(playerSurface, -72*sx, (img.height-100)*sy,
          playerSurface.width*sx, playerSurface.height*sy);
        ctx.restore();
      } else {
        ctx.drawImage(playerSurface, ax-72*scale, ay+(img.height-100)*scale,
          playerSurface.width*scale, playerSurface.height*scale);
      }
    },

    /** 取一个道具/弹体的像素图（4x4 / 5x8 这种小图） */
    small: function (key) {
      if (!cache[key]) Sprites.build();
      return cache[key];
    },

    /** 画精灵：以 (x,y) 为脚底中心点，size 为绘制边长（默认 32） */
    draw: function (ctx, name, x, y, dir, frame, opt) {
      opt = opt || {};
      var e = entry(name, opt.step);
      var size = opt.size || 32;
      var scale = size / e.h;
      var w = Math.round(e.w * scale);
      var h = Math.round(size);
      var img = (dir < 0 ? e.left : e.right);
      var imgO = (dir < 0 ? e.leftOutline : e.rightOutline);
      var bob = opt.bob || 0;
      var px = G.snapPixel(x - w / 2);
      var py = G.snapPixel(y - h + bob);
      if (opt.alpha !== undefined) {
        var prev = ctx.globalAlpha;
        ctx.globalAlpha = opt.alpha;
        ctx.drawImage(imgO, px - 1, py - 1, w + 2, h + 2);
        ctx.drawImage(img, px, py, w, h);
        ctx.globalAlpha = prev;
      } else {
        ctx.drawImage(imgO, px - 1, py - 1, w + 2, h + 2);
        ctx.drawImage(img, px, py, w, h);
      }
    },

    /** 画一个小道具（居中于 x,y） */
    drawSmall: function (ctx, key, x, y, scale) {
      var e = Sprites.small(key);
      scale = scale || 1;
      var w = e.w * scale, h = e.h * scale;
      ctx.drawImage(e.base, Math.round(x - w / 2), Math.round(y - h / 2), w, h);
    },

    /** 白闪版精灵（受伤反馈）：把 base 复制一份整体染白 */
    white: function (name, step) {
      var key = '__white_' + name + (step && (G.GuardPixels[name] || bossFrames[name]) ? (step < 0 ? '-left' : '-right') : '');
      if (cache[key]) return cache[key];
      var e = entry(name, step);
      var cv = whiteSilhouette(e.base);
      cache[key] = { w: e.w, h: e.h, base: cv, outline: cv, right: cv, left: mirror(cv) };
      return cache[key];
    }
  };

  G.Sprites = Sprites;
})();
