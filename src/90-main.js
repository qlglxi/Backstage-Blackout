/* =============================================================================
 * 90-main.js —— 装配与启动
 *   canvas 自适应缩放 / 主循环 / 状态切换 / 主菜单背景 / 错误兜底
 * ========================================================================== */
(function () {
  var G = window.G;
  if (!G) throw new Error('90-main.js 必须在 00-core.js 之后加载');

  var CFG = G.CFG, C = G.C, fx = G.fx;

  /* ------------------------------------------------------------- 错误兜底 --- */

  function showError(e) {
    var el = document.getElementById('err');
    var hint = document.getElementById('boot-hint');
    if (hint) hint.classList.add('gone');
    if (el) {
      el.hidden = false;
      el.textContent = '出错了：\n' + (e && (e.stack || e.message) || e) +
        '\n\n把这段文字发给大肥鱼就能定位。';
    }
    if (window.console) console.error(e);
  }

  window.addEventListener('error', function (ev) { showError(ev.error || ev.message); });

  /* --------------------------------------------------------------- 自适应 --- */

  var canvas = document.getElementById('game');
  var raf = window.requestAnimationFrame || function (cb) { return window.setTimeout(function () { cb(Date.now()); }, 16); };
  var ctx = canvas.getContext('2d');
  if (!ctx) {
    showError(new Error('浏览器不支持 canvas 2d'));
    return;
  }
  function fit() {
    var ratio = CFG.VIEW_W / CFG.VIEW_H;
    var cw = Math.max(1, Math.floor(Math.min(window.innerWidth, window.innerHeight * ratio)));
    var ch = Math.max(1, Math.round(cw / ratio));
    canvas.style.width = cw + 'px';
    canvas.style.height = ch + 'px';
    // 合成画布直接对齐显示设备的像素，避免浏览器又做一次缩放。
    var density = Math.min(window.devicePixelRatio || 1, 2560 / cw);
    var pw = Math.max(1, Math.round(cw * density));
    var ph = Math.max(1, Math.round(ch * density));
    if (canvas.width !== pw) canvas.width = pw;
    if (canvas.height !== ph) canvas.height = ph;
    ctx.setTransform(pw / CFG.VIEW_W, 0, 0, ph / CFG.VIEW_H, 0, 0);
    ctx.imageSmoothingEnabled = false;
  }
  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', fit);

  /* ------------------------------------------------------------ 游戏对象 --- */

  var game = {
    screen: 'menu',      // menu | play
    paused: false,
    run: null,
    lastChar: 'anon',
    t: 0,

    startRun: function (charId, relay, encore) {
      G.Sfx.stopMusic();
      if (!this.run) this.run = new G.Run();
      charId = charId === 'sakiko' ? 'sakiko' : 'anon';
      if (!relay && !encore) this.lastChar = charId;
      this.run.reset(charId, relay, encore);
      this.run.ended = false;
      this.screen = 'play';
      G.UI.screen = 'playing';
      this.paused = false;          // 每次开新局都从"未暂停"开始
      G.Player.god = false;
      if (G.Sfx.enabled) G.Sfx.startMusic();
    },

    startEncore: function (charId) {
      this.startRun(charId || this.lastChar, null, true);
    },

    startPractice: function (slot, bossLook, charId, kit, waveOverride) {
      if (G.WAVES.bossPool[slot] === undefined) return;
      charId = charId === 'sakiko' || charId === 'anon' ? charId : this.lastChar;
      if (charId === 'anon' && bossLook === 'chihaya-anon') charId = 'sakiko';
      if (charId === 'sakiko' && bossLook === 'togawa-sakiko') charId = 'anon';
      G.BossStudio.close();
      var lastFormal = this.lastChar;
      this.startRun(charId);
      this.lastChar = lastFormal;
      this.run.startPractice(slot, bossLook, kit, waveOverride);
      if (G.Sfx.enabled) G.Sfx.startMusic();
    },

    startRelay: function (charId, looks, kits) {
      G.BossStudio.close();
      var relay = { charId: charId, looks: G.BossCatalog.slots(looks),
        kits: G.BossCatalog.kits(kits === undefined ? G.Save.data.bossKits : kits), cleared: 0 };
      this.startRun(charId, relay);
      this.run.beginRelay();
    },

    restartCurrent: function () {
      var practice = this.run.practice;
      var relay = this.run.relay;
      if (this.run.encore) this.startEncore(this.run.encore.charId);
      else if (relay) this.startRelay(relay.charId, relay.looks, relay.kits);
      else if (practice) this.startPractice(practice.slot, practice.look, practice.charId, practice.kit, practice.waveOverride);
      else this.startRun(this.run.charId);
    },

    backToBossStudio: function () {
      this.toMenu();
      G.BossStudio.open();
    },

    toMenu: function () {
      this.screen = 'menu';
      G.UI.screen = 'menu';
      this.paused = false;
      G.Sfx.stopMusic();
      if (this.run) this.run.ended = true;
    },

    /* 主菜单复用场馆图，正中灯牌、频谱和空气中的光点由画布绘制。 */
    drawMenuBackdrop: function (c, t) {
      var W = CFG.VIEW_W, H = CFG.VIEW_H;
      c.save();
      c.imageSmoothingEnabled = false;
      if (!this.stageImage && typeof Image !== 'undefined') {
        this.stageImage = new Image();
        this.stageImage.src = 'assets/live-stage.png';
      }
      var center = 1116;
      c.fillStyle = '#0b0916';
      c.fillRect(0, 0, W, H);
      if (this.stageImage && this.stageImage.complete && this.stageImage.naturalWidth) {
        c.drawImage(this.stageImage, center - W / 2, 0, W, H);
      } else {
        var wash = c.createLinearGradient(0, 0, 0, H);
        wash.addColorStop(0, '#0c0a18');
        wash.addColorStop(0.75, '#402654');
        wash.addColorStop(1, '#17111f');
        c.fillStyle = wash;
        c.fillRect(0, 0, W, H);
        for (var side = -1; side <= 1; side += 2) {
          var lamp = center + side * 250;
          c.fillStyle = 'rgba(255,107,208,0.14)';
          c.beginPath();
          c.moveTo(lamp - 12, 110);
          c.lineTo(lamp + 12, 110);
          c.lineTo(lamp + 165, 724);
          c.lineTo(lamp - 165, 724);
          c.fill();
        }
      }
      // 屏幕在场馆图中的原始位置为 x=528..815、y=288..455。
      c.fillStyle = '#161431';
      c.fillRect(center - 181, 347, 362, 210);
      var screen = c.createLinearGradient(0, 350, 0, 552);
      screen.addColorStop(0, '#312082');
      screen.addColorStop(1, '#171034');
      c.fillStyle = screen;
      c.fillRect(center - 176, 352, 352, 200);
      // 5×7 灯珠字 ON AIR
      var glyphs = [[14,17,17,17,17,17,14], [17,25,25,21,19,19,17],
        [14,17,17,31,17,17,17], [31,4,4,4,4,4,31], [30,17,17,30,20,18,17]];
      c.shadowColor = '#ff50d1';
      c.shadowBlur = 12;
      c.fillStyle = '#fff1fc';
      c.beginPath();
      for (var g = 0; g < glyphs.length; g++) {
        var gx = center - 126 + g * 48 + (g >= 2 ? 24 : 0);
        for (var row = 0; row < 7; row++) {
          for (var col = 0; col < 5; col++) {
            if (glyphs[g][row] & (16 >> col)) c.rect(gx + col * 8, 385 + row * 8, 7, 7);
          }
        }
      }
      c.fill();
      c.shadowBlur = 0;
      for (var i = 0; i < 29; i++) {
        var peak = Math.round(5 + 2.3 * Math.sin(t * 4 + i) + 1.5 * Math.cos(t * 5 - i * 0.7));
        for (var j = 0; j < peak; j++) {
          c.fillStyle = j > 5 ? '#ff98d7' : j > 2 ? '#b490ff' : '#6ea9ff';
          c.fillRect(center - 172 + 12 * i, 542 - j * 9, 8, 6);
        }
      }
      for (i = 0; i < 42; i++) {
        var x = 600 + (i * 353) % 1090, y = 770 - (i * 89 + t * (12 + i % 9)) % 630;
        c.globalAlpha = 0.32 + 0.28 * Math.sin(i + t * 2);
        c.fillStyle = i % 2 ? '#ffb9ec' : '#bbdeff';
        c.fillRect(x, Math.round(y), i % 3 ? 3 : 6, i % 3 ? 3 : 6);
      }
      c.globalAlpha = 1;
      var bottom = c.createLinearGradient(0, H - 203, 0, H);
      bottom.addColorStop(0, 'rgba(11,8,25,0)');
      bottom.addColorStop(0.66, 'rgba(11,8,25,0.86)');
      bottom.addColorStop(1, '#090914');
      c.fillStyle = bottom;
      c.fillRect(0, H - 203, W, 203);
      var shade = c.createLinearGradient(0, 0, 795, 0);
      shade.addColorStop(0, '#0a0814');
      shade.addColorStop(0.38, '#100d1d');
      shade.addColorStop(0.66, 'rgba(14,11,29,0.90)');
      shade.addColorStop(1, 'rgba(14,11,29,0)');
      c.fillStyle = shade;
      c.fillRect(0, 0, 795, H);
      c.restore();
    }
  };
  G.game = game;

  /* ------------------------------------------------------- 自动演示（调试用） --- */
  /* 只在 URL 带 ?autoplay=1 时启用（给无头截图/快速看效果用），
     行为刻意做得笨一点：朝最近保镖走、瞄着它开火、偶尔放技能。 */
  var AutoPlay = {
    enabled: false,
    t: 0,
    apply: function (run, dt) {
      if (!AutoPlay.enabled || !run || game.screen !== 'play') return;
      AutoPlay.t += dt;
      var p = G.Player, I = G.Input;

      var nearest = null, bd = 1e9;
      for (var i = 0; i < G.Zombies.list.length; i++) {
        var z = G.Zombies.list[i];
        var d = G.dist(p.x, p.y, z.x, z.y);
        if (d < bd) { bd = d; nearest = z; }
      }

      if (!nearest) {
        I.pointer.x = CFG.VIEW_W / 2 + Math.cos(AutoPlay.t * 1.4) * 100 * CFG.ZOOM;
        I.pointer.y = CFG.VIEW_H / 2 + Math.sin(AutoPlay.t * 1.4) * 100 * CFG.ZOOM;
        I.pointer.down = false;
        I.keys.a = I.keys.d = I.keys.w = I.keys.s = false;
        return;
      }

      // 瞄准（瞄命中盒中心，不是脚底）
      var aim = run.screenPoint(nearest.x, nearest.y - nearest.size * 0.3);
      I.pointer.x = aim.x;
      I.pointer.y = aim.y;
      I.pointer.down = true;

      var isMelee = run.charId === 'anon';
      var want = isMelee ? 26 : 150;
      // 用方向键模拟走位：靠近了就不再前进
      var ax = nearest.x - p.x, ay = nearest.y - p.y;
      var ad = Math.sqrt(ax * ax + ay * ay) || 1;
      if (ad > want) {
        I.keys.d = ax / ad > 0.35; I.keys.a = ax / ad < -0.35;
        I.keys.s = ay / ad > 0.35; I.keys.w = ay / ad < -0.35;
      } else if (ad < want * 0.6) {
        I.keys.d = ax / ad < -0.35; I.keys.a = ax / ad > 0.35;
        I.keys.s = ay / ad < -0.35; I.keys.w = ay / ad > 0.35;
      } else {
        I.keys.a = I.keys.d = I.keys.w = I.keys.s = false;
      }

      // 技能一好就放；每 5 秒换一次人（方便截图看两个角色）
      if (run.skillCd <= 0) run.castSkill();
      if (run.stageSkillCd <= 0) run.castStageSkill();
      if (AutoPlay.t > 5 && run.swapCd <= 0 && Math.floor(AutoPlay.t / 5) % 2 === 1) run.swapChar();
    }
  };
  G.AutoPlay = AutoPlay;

  /* ------------------------------------------------------------- 主循环 --- */

  var last = 0;
  var acc = 0;
  var FIXED = CFG.SIM_STEP;     // 逻辑固定步长，保证不同显示器手感一致

  function stepOnce(now) {
    if (!last) last = now;
    var dt = (now - last) / 1000;
    last = now;
    if (dt < 0) dt = 0;            // 时间戳回退（切标签页/系统调整时钟）保护
    if (dt > 0.25) dt = 0.25;      // 切标签页回来不要瞬移
    if (G.BossStudio.isOpen() || G.Guide.isOpen() || G.Decks.isOpen() || G.MusicRoom.isOpen()) {
      G.Music.frame(game.run,0,true);
      acc = 0;
      G.Input.endFrame();
      return;
    }
    acc += dt;

    // 全局按键（不分屏幕）
    if (G.Input.wasPressed('u')) {
      G.Music.frame(game.run,0,true);
      G.Guide.open();
      acc = 0;
      return;
    }
    if (G.Input.wasPressed('m')) G.UI.toggleSound();

    if (game.screen === 'menu') {
      acc = 0;
      game.t += dt;
      G.UI.tick(dt);
      // ⚠️ 顺序千万别颠倒：菜单的"点击/回车"判定是在 drawOnce() 里做的
      //（flushHit 读 G.Input.wasPressed('click')），而 endFrame() 会把
      // "这一帧刚按下"的标记清掉 —— 先前写成 endFrame() 再 drawOnce()，
      // 结果主菜单点鼠标、按回车全都没反应（2026-10-09 修）。
      drawOnce();
      G.Input.endFrame();
      return;
    }

    var run = game.run;

    // 暂停/菜单层面的开关
    if (run && run.phase !== 'dead') {
      if (G.Input.wasPressed('p') || G.Input.wasPressed('escape')) {
        game.paused = !game.paused;
        if (game.paused) G.UI.pauseCursor = 0;
        G.Sfx.ui();
      }
    }

    // 自动演示（仅 ?autoplay=1 时）：选卡/过关自动继续，免得截图卡在弹窗上
    if (G.AutoPlay.enabled && run && !game.paused) {
      if (run.phase === 'levelup') run.pickCard(Math.floor(Math.random() * 3));
      else if (run.phase === 'shop') run.closeShop();
    }

    var halted = game.paused || (run && (run.phase === 'levelup' || run.phase === 'shop' || run.phase === 'dead'));
    G.Music.frame(run,dt,halted || document.hidden);
    if (!halted && !document.hidden && G.Input.wasPressed('space')) G.Music.tap(run);

    // 换人（暂停与选卡时不响应）
    if (!halted && run && G.Input.wasPressed('tab')) run.swapChar();
    if (!halted && run && G.Input.wasPressed('e')) run.castStageSkill();
    if (!halted && run && !document.hidden && G.Input.wasPressed('r')) G.Finale.cast(run);
    if (!halted && run && G.Input.wasPressed('shift')) G.Player.startSlide(run);
    if (!halted && run && (G.Input.wasPressed('q') || G.Input.wasPressed('j'))) run.castSkill();

    // 选卡和结算冻结战斗，退场、受击闪光等视觉效果仍会结束。
    if (run && !game.paused) {
      G.Zombies.tickKnockdowns(dt);
      if (halted) {
        fx.update(dt);
        G.Fx2.update(dt);
        run.captionT = Math.max(0, run.captionT - dt);
      }
    }

    // 固定步长推进逻辑
    var steps = 0;
    while (acc >= FIXED && steps < 12) {
      acc -= FIXED;
      steps++;
      if (!halted && run) {
        // 命中顿帧：极短的"时间停止"，打击感来源
        if (fx.hitStop > 0) {
          fx.hitStop -= FIXED;
        } else {
          G.AutoPlay.apply(run, FIXED);
          run.update(FIXED);
          halted = run.phase === 'levelup' || run.phase === 'shop' || run.phase === 'dead';
        }
      }
    }
    if (steps >= 12) acc = 0;

    if (run && (run.phase === 'levelup' || run.phase === 'shop' || run.phase === 'dead')) G.Music.stop();
    G.UI.tick(dt);
    drawOnce();
    G.Input.endFrame();
  }

  /* 主循环外面再包一层 try/catch（2026-10-13 加）。
     原因：用 file:// 打开时，window.onerror 只会拿到 "Script error."（file:// 被当跨源，
     异常详情被屏蔽），页面上那个红框等于什么都没说，玩家和我都只能猜。
     catch 到的 Error 不受屏蔽：message + stack 都是真的 —— 这是"能修"与"只能猜"的区别。
     自检用的 dev/diagnose.js 也是冲着同一件事去的（换 http + CDP 拿真话）。 */
  var running = true;

  function frame(now) {
    if (!running) return;
    try {
      stepOnce(now);
    } catch (e) {
      running = false;        // 出错就停帧：别刷屏，也别让画面看起来还活着
      showError(e);
      return;
    }
    raf(frame);
  }

  function drawOnce() {
    var run = game.screen === 'play' ? game.run : null;
    G.UI.draw(ctx, game, run);
  }

  /* ------------------------------------------------------------------ 启动 --- */

  function boot() {
    // 1) 从内置点阵建立精灵，网页打开即可离线绘制主角。
    var n = G.Sprites.build();

    // 2) 读存档
    var save = G.Save.load();

    // 菜单保持静音，在玩家操作时解锁浏览器音频。
    G.Input.bind(canvas);
    function unlockSound() {
      if (G.Sfx.enabled && G.Sfx.ctx && G.Sfx.ctx.state === 'suspended') G.Sfx.ctx.resume().catch(function () {});
    }
    window.addEventListener('keydown',unlockSound);
    window.addEventListener('pointerdown',unlockSound);
    G.MusicRoom.restore();
    G.Music.prepare();
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && game.screen === 'play' && game.run.phase !== 'dead') {
        G.Music.stop();
        G.Input.clear();
        game.paused = true;
        G.UI.pauseCursor = 0;
      }
    });
    G.Sfx.setEnabled(!!save.pref.sound);

    // 4) 让 run 在实体层就绪后再构造
    game.run = new G.Run();

    // 5) 调试入口：?start=anon|sakiko[&autoplay=1]
    //    给"无头截图/快速复现"用的，普通玩家不用。
    (function applyDebugParams() {
      var q = String(window.location && window.location.search || '');
      var mStart = /[?&]start=([a-z]+)/.exec(q);
      if (mStart) {
        game.startRun(mStart[1] === 'sakiko' ? 'sakiko' : 'anon');
        if (/[?&]autoplay=1/.test(q)) G.AutoPlay.enabled = true;
      }
    })();

    fit();
    var hint = document.getElementById('boot-hint');
    if (hint) hint.classList.add('gone');

    window.__BDZ_READY__ = true;
    G.log('[BACKSTAGE BLACKOUT] 启动完成，精灵组：' + n);
    raf(frame);
  }

  function bootSafely() {
    try {
      boot();
    } catch (e) {
      showError(e);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootSafely, { once: true });
  } else {
    bootSafely();
  }
})();
