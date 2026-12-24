/* =============================================================================
 * 30-entities.js —— 实体层
 *   玩家 / 保镖 / 弹体 / 经验球 / 金币 / 粒子 / 飘字 / 攻击弧 / 污渍
 *   一律用「对象池 + 数组压缩」，避免打保镖时触发 GC 卡顿。
 * ========================================================================== */
(function () {
  var G = window.G;
  if (!G) throw new Error('30-entities.js 必须在 00-core.js 之后加载');

  var C = G.C, CFG = G.CFG, World = G.World, Sprites = G.Sprites, fx = G.fx;
  var clamp = G.clamp, rnd = G.rnd, rndInt = G.rndInt, dist = G.dist;
  var GUARD_PULSE_COLOR = '#ffb66c';
  var KASUMI_GOLD = '#ffe08c', KASUMI_PINK = '#ff98bf', KASUMI_BLUE = '#b7eafa';
  var DASH_WINDUP = 0.45, LEAP_WINDUP = 0.40, WAIL_WINDUP = 0.50;
  var DASH_DRAG = 1.6;
  var SLIDE_DURATION = 0.2, SLIDE_RANGE = 66, PERFECT_WINDOW = 0.12;
  var FACINGS = ['down', 'downRight', 'right', 'upRight', 'up', 'upLeft', 'left', 'downLeft'];
  var OCTANT = Math.PI / 4, TURN = 2 * Math.PI;

  function facingAt(angle) {
    return FACINGS[(Math.round(angle / OCTANT) % 8 + 8) % 8];
  }

  function angleDelta(from, to) {
    return Math.atan2(Math.sin(to - from), Math.cos(to - from));
  }

  /* ============================================================== 玩家 ==== */

  var Player = {
    // 位置与运动
    x: 0, y: 0, vx: 0, vy: 0, facing: 'down', faceAngle: 0,
    renderAngle: 0, renderFacing: 'down', turnLean: 0, diagonalGrace: 0,
    r: CFG.PLAYER_R,
    god: false,          // 调试用：置 true 后玩家不掉血
    // 状态（护盾统一放在 run.shield，血量统一放在 run.hp，
    //   Player 上都不再另存一份，免得两处不同步 —— 见文件末尾的 Player.hp 访问器）
    flash: 0, hurtCd: 0, holdLift: 0,
    slideCd: 0, slideT: 0, slideX: 0, slideY: 0,
    slideRewarded: false, perfectSlides: 0,
    walking: false, walkT: 0, gait: 0, walkDX: 0, walkDY: 1,
    atkT: 0, atkDuration: 0.2, atkAng: 0,
    skillT: 0, skillAngle: 0,
    dead: false,

    reset: function (x, y) {
      Player.x = x; Player.y = y;
      Player.vx = 0; Player.vy = 0;
      Player.facing = Player.renderFacing = 'down';
      Player.faceAngle = Player.renderAngle = Player.turnLean = 0;
      Player.diagonalGrace = 0;
      Player.flash = 0; Player.hurtCd = 0; Player.holdLift = 0;
      Player.queuedSlide = null;
      Player.slideCd = Player.slideT = Player.perfectSlides = 0;
      Player.slideRewarded = false;
      Player.walking = false; Player.walkT = Player.gait = 0;
      Player.walkDX = 0; Player.walkDY = 1;
      Player.atkT = 0; Player.atkDuration = 0.2; Player.atkAng = 0;
      Player.skillT = 0; Player.skillAngle = 0;
      Player.dead = false;
    },

    pos: function () { return { x: Player.x, y: Player.y }; },

    face: function (dx, dy) {
      if (Math.abs(dx) + Math.abs(dy) < 0.01) return;
      Player.faceAngle = Math.atan2(dx, dy);
      Player.facing = facingAt(Player.faceAngle);
    },

    updateFacing: function (run, dt) {
      if (Player.skillT > 0 && run.char().skill.id === 'spin') return;
      var delta = angleDelta(Player.renderAngle, Player.faceAngle);
      var maxStep = (Player.atkT > 0 ? 35 : 20) * dt;
      Player.renderAngle = angleDelta(0, Player.renderAngle + clamp(delta, -maxStep, maxStep));
      var current = FACINGS.indexOf(Player.renderFacing) * OCTANT;
      // 给角度分界留少量余量，准星擦过边界时不会反复跳帧。
      if (Math.abs(angleDelta(current, Player.renderAngle)) > OCTANT / 2 + 0.055) {
        Player.renderFacing = facingAt(Player.renderAngle);
      }
      var lean = Math.sin(Player.faceAngle) - Math.sin(Player.renderAngle);
      Player.turnLean = G.lerp(Player.turnLean, lean * 0.9, 1 - Math.exp(-18 * dt));
    },

    // 只缓存冷却最后 100ms 的一次按下，使用当时的移动方向。换场、暂停和松焦均作废。
    slideInput: function(run,active,pressed) {
      if(!active||run.ended||Player.dead||run.finale?.blink||run.kasumiHold||
          !['wave','rest','intro'].includes(run.phase)){
        Player.queuedSlide=null;return false;
      }
      const buffered=Player.queuedSlide;
      if(buffered&&(buffered.run!==run||buffered.phase!==run.phase||buffered.wave!==run.wave||
          Player.slideCd>.101||!G.Tutorial.allowed(run,'shift')))Player.queuedSlide=null;
      if(pressed){
        Player.queuedSlide=null;
        if(Player.slideCd>0&&Player.slideCd<=.1){
          Player.queuedSlide={run,phase:run.phase,wave:run.wave,axis:{...G.Input.axis()}};
          return false;
        }
        return Player.startSlide(run);
      }
      if(Player.queuedSlide&&Player.slideCd<=0){
        const {axis}=Player.queuedSlide;Player.queuedSlide=null;
        return Player.startSlide(run,axis);
      }
      return false;
    },
    startSlide: function (run, direction) {
      if (Player.dead || G.game.paused || run.ended || run.finale?.blink || run.kasumiHold || Player.slideCd > 0) return false;
      if (run.phase !== 'wave' && run.phase !== 'intro' && run.phase !== 'rest') return false;
      var axis = direction||G.Input.axis();
      if (axis.len > 0) {
        Player.slideX = axis.x;
        Player.slideY = axis.y;
      } else {
        var aim = run.aimWorld();
        var dx = aim.x - Player.x, dy = aim.y - Player.y;
        var length = Math.hypot(dx, dy);
        Player.slideX = length > 0.01 ? dx / length : Math.sin(Player.faceAngle);
        Player.slideY = length > 0.01 ? dy / length : Math.cos(Player.faceAngle);
      }
      Player.slideT = SLIDE_DURATION;
      Player.slideCd = 2.2 * (run.stats.slideCdMul || 1);
      if(run.tower)G.Support.event(run,'slide');
      G.Music.action(run);
      Player.slideRewarded = false;
      Player.vx = Player.vy = 0;
      Player.face(Player.slideX, Player.slideY);
      G.Acts.prime(run);
      G.Riffs.emit(run,'slide',{x:Player.x,y:Player.y,a:Math.atan2(Player.slideY,Player.slideX)});
      G.Fx2.burst(Player.x, Player.y + 3, run.char().color, 9, 80);
      G.Sfx.blip({ type: 'triangle', f0: 680, f1: 220, dur: 0.1, gain: 0.09 });
      return true;
    },

    avoidHit: function (run) {
      if (Player.slideT <= 0) return false;
      if (Player.slideRewarded || Player.slideT <= SLIDE_DURATION - PERFECT_WINDOW) return true;
      Player.slideRewarded = true;
      Player.perfectSlides++;
      G.Riffs.emit(run,'perfect',Player);
      run.skillCd = Math.max(0, run.skillCd - 1);
      if (run.stats.slideWard && run.shield < 100) run.shield = Math.min(100, run.shield + run.stats.slideWard);
      if (run.stats.slideEncore) run.stageSkillCd = Math.max(0, run.stageSkillCd - run.stats.slideEncore);
      G.Fx2.float(Player.x, Player.y - 34, '精准滑步', '#b8f3e1', 0.65);
      G.Fx2.arc(Player.x, Player.y, 0, 27, TURN, '#b8f3e1', 0.25, 1);
      G.Sfx.blip({ type: 'sine', f0: 640, f1: 1030, dur: 0.16, gain: 0.14 });
      return true;
    },

    /** 玩家本帧的移动（朝向 + 贴墙滑行 + 轻微惯性） */
    move: function (run, dt) {
      if (dt <= 0) return;
      Player.slideCd = Math.max(0, Player.slideCd - dt);
      Player.diagonalGrace = Math.max(0, Player.diagonalGrace - dt);
      if (Player.slideT > 0) {
        Player.diagonalGrace = 0;
        // 二次缓出。按剩余距离作差，帧率变化时也会滑出相同距离。
        var before = Player.slideT / SLIDE_DURATION;
        Player.slideT = Math.max(0, Player.slideT - dt);
        if (Player.slideT < 1e-8) {
          Player.slideT=0;
          if(run.tower&&run.charId==="anon"&&G.Signature.level(run,8,3))G.Signature.pick(run,1);
        }
        var after = Player.slideT / SLIDE_DURATION;
        var distance = SLIDE_RANGE * (before * before - after * after);
        var steps = Math.ceil(distance / Player.r);
        for (var i = 0; i < steps; i++) {
          World.moveCircle(Player, Player.slideX * distance / steps, Player.slideY * distance / steps, Player.r);
        }
        Player.walking = false;
        Player.gait = 0;
        return;
      }
      var ax = G.Input.axis();
      var char = run.char();
      var spd = char.speed * run.stats.speedMul * G.Riffs.factor(run,'speed') * (run.musicScene?.grade.moveSpeed || 1);
      if(run.tower?.support?.haste>0)spd*=1.25;
      var targetVx = ax.x * spd, targetVy = ax.y * spd;
      var reversing=Player.vx*targetVx+Player.vy*targetVy<0;
      var accel = run.tower?.field?.ice ? (ax.len ? 5 : 1.6) : (!ax.len ? 23 : reversing ? 24 : 18);   // 加减速系数，给一点点惯性，手感不至于太"硬"
      Player.vx = G.lerp(Player.vx, targetVx, clamp(accel * dt, 0, 1));
      Player.vy = G.lerp(Player.vy, targetVy, clamp(accel * dt, 0, 1));
      if (Math.abs(Player.vx) < 1) Player.vx = 0;
      if (Math.abs(Player.vy) < 1) Player.vy = 0;

      var beforeX = Player.x, beforeY = Player.y;
      World.moveCircle(Player, Player.vx * dt, Player.vy * dt, Player.r);
      var dx = Player.x - beforeX, dy = Player.y - beforeY;
      var travelled = Math.hypot(dx, dy);
      Player.walking = ax.len > 0.05 && travelled > 0.02;
      var stride = Player.walking ? clamp(travelled / (char.speed * dt * 0.82), 0, 1) : 0;
      Player.gait = G.lerp(Player.gait, stride, 1 - Math.exp((stride > Player.gait ? -19 : -23) * dt));
      if (travelled > 0.02) {
        Player.walkDX = dx / travelled;
        Player.walkDY = dy / travelled;
        Player.walkT = (Player.walkT + travelled / 50) % 1;
      }
      if (Player.gait < 0.01 && !Player.walking) {
        Player.gait = 0;
        Player.walkT = 0;
      }
      // 持续攻击的两次动作之间保持瞄准，避免边走边打时来回翻脸。
      if (Player.skillT > 0 || Player.atkT > 0 || G.Input.pointer.down) Player.diagonalGrace = 0;
      if (Player.skillT <= 0 && G.Input.pointer.down) {
        var target = run.aimWorld();
        if (G.dist(Player.x,Player.y,target.x,target.y)>4) Player.face(target.x-Player.x,target.y-Player.y);
      } else if (ax.len > 0.05 && Player.atkT <= 0 && Player.skillT <= 0) {
        // 两键很少同时松开。仅短暂保留斜下的画面朝向，位移和反向操作即时生效。
        var diagonal = ax.y > 0 && ax.x !== 0;
        var trailingKey = !diagonal && Player.diagonalGrace > 0 &&
          (ax.y > 0 || (ax.y === 0 && ax.x * Math.sin(Player.faceAngle) > 0));
        if (!trailingKey) {
          Player.face(ax.x, ax.y);
          Player.diagonalGrace = diagonal ? 0.055 : 0;
        }
      } else if (!ax.len) Player.diagonalGrace = 0;
    },

    /** 受到伤害：先扣护盾，再扣血 */
    hurt: function (run, amount, trap) {
      if (Player.dead || run.kasumiHold || run.finale?.blink) return 0;
      if (Player.god) return 0;              // 调试/自检用的无敌开关
      if (Player.hurtCd > 0) return 0;
      if (amount > 0 && Player.avoidHit(run)) return 0;
      if(amount>0&&run.tower&&G.Support.guard(run))return 0;
      /* 「滑步闪避」：有概率完全免伤。先判定再设冷却 —— 闪中只上 0.12 秒短冷却，
         免得连闪时音效刷屏，也不让闪避白白吃掉那 0.34 秒的无敌时间。 */
      if (run.stats.dodge && Math.random() < run.stats.dodge) {
        Player.hurtCd = 0.12;
        G.Fx2.float(Player.x, Player.y - 30, '闪避', '#9ed4f6', 0.7);
        fx.addFlash(0.1, '#9ed4f6');
        G.Sfx.ui();
        return 0;
      }
      _hpRun = run;                          // 血量真相源 = 本局的 run.hp（见文件末尾访问器）
      Player.hurtCd = 0.34;
      var dmg = Math.max(1, amount * run.stats.dmgTakenMul);
      if (run.riffs) dmg = G.Riffs.emit(run,'guard',{dmg:dmg * G.Riffs.factor(run,'guard')}).dmg;
      /* 修 bug（2026-10-09）：原来这里扣的是 Player.shield，而商店「和声护盾」、
         复活护盾写的都是 run.shield —— 两边从来没同步过，于是护盾只在 HUD 上好看，
         实际一点伤害都不挡。现在统一吃 run.shield。 */
      var absorbed = Math.min(run.shield || 0, dmg);
      if (absorbed > 0) {
        run.shield = (run.shield || 0) - absorbed;
        /* 「护盾爆发」：护盾替你挡下的那部分，按比例回敬给周围的敌人（护盾流联动） */
        if (run.stats.shieldBurst) {
          var sbR = 96;
          var back = absorbed * run.stats.shieldBurst;
          for (var sbi = 0; sbi < Zombies.list.length; sbi++) {
            var sbz = Zombies.list[sbi];
            if (sbz.dead) continue;
            if (dist(Player.x, Player.y, sbz.x, sbz.y) < sbR + sbz.r) Zombies.damage(sbz, back, run, false);
          }
          G.Fx2.arc(Player.x, Player.y - 8, 0, sbR, Math.PI * 2, '#9ed4f6', 0.3, 1);
        }
      }
      dmg -= absorbed;
      if(run.tutorial)dmg=Math.max(0,Math.min(dmg,run.hp-1));
      if(run.tower?.report){
        const a=run.tower.report,loss=Math.min(Math.max(0,run.hp),dmg);
        a.lost+=loss;a.shield+=absorbed;
        if(trap)a.trapLost+=loss;
      }
      Player.hp -= dmg;
      if (dmg > 0) G.Music.breakCombo(run);
      if (dmg > 0 || absorbed > 0) {G.Finale.hurt(run);if(run.tower?.floor.i===2)G.FactoryStory.hurt(run);}
      run.waveLost += dmg;
      if (run.riffs) G.Riffs.emit(run,'hurt',{lost:dmg,blocked:absorbed});

      Player.flash = 0.22;
      fx.addShake(3.4);
      fx.addFlash(0.16, '#ff5050');
      G.Sfx.hurt();
      run.emitLine('hurt', 0.25);
      run.hurtStreak++;
      if (Player.hp <= 0) {
        Player.hp = 0;
        if (run.tryRevive()) return dmg;
        Player.dead = true;
        run.onDeath();
      }
      return dmg;
    },

    /** 招式、移动和受击取自实战计时，所有偏移只作用于绘制。 */
    pose: function (run) {
      var p = { state: Player.walking ? 'walk' : 'idle', facing: Player.renderFacing,
        angle: Player.renderAngle, progress: 0, gesture: 0, x: 0, y: 0,
        lean: Player.turnLean, gait: Player.gait, phase: Player.walkT,
        walkDX: Player.walkDX, walkDY: Player.walkDY };
      var sx = Math.sin(p.angle), sy = Math.cos(p.angle);
      if (Player.flash > 0) {
        var impact = Math.pow(clamp(Player.flash / 0.22, 0, 1), 1.45);
        p.state = 'hurt';
        p.x = -sx * impact * 2.5;
        p.y = -impact - sy * impact * 1.5;
        p.lean -= sx * impact * 3;
        p.gait *= 1 - impact * 0.6;
      } else if (Player.skillT > 0) {
        var skill = run.char().skill;
        p.state = 'skill';
        p.progress = clamp(1 - Player.skillT / skill.dur, 0, 1);
        var arc = p.gesture = Math.sin(p.progress * Math.PI);
        p.y = -4 * arc;
        p.gait *= 1 - arc * 0.72;
        if (skill.id === 'spin') {
          p.angle = Player.skillAngle + p.progress * 2 * TURN;
          p.facing = facingAt(p.angle);
          p.lean += Math.sin(p.angle) * arc * 2;
        } else {
          p.lean += sx * arc * 2;
        }
      } else if (Player.atkT > 0) {
        p.state = 'attack';
        p.progress = clamp(1 - Player.atkT / Player.atkDuration, 0, 1);
      }
      var step = Math.sin(p.phase * TURN);
      p.bodyY = -Math.abs(step) * p.gait * 1.35;
      p.bodyX = step * p.gait * 0.8 * Math.abs(p.walkDY);
      if (p.facing === 'downLeft' || p.facing === 'downRight') {
        // 斜走时靠腿部交替表现步幅，头部不再左右摆动，最多起伏一个原生像素。
        p.bodyX = 0;
        p.bodyY = -Math.abs(step) * p.gait * 0.5;
      }
      G.Acts.pose(run,p);
      return p;
    },

    /** 绘制动作、武器和技能提示，脚底始终沿用实体锚点。 */
    draw: function (ctx, run) {
      var char = run.char();
      if (run.finale?.blink) return;
      var pose = Player.pose(run);

      ctx.save();
      var shadowX = Math.round(Player.x), shadowY = Math.round(Player.y) + 8;
      ctx.fillStyle = 'rgba(10,14,24,0.25)';
      ctx.fillRect(shadowX - 7, shadowY - 1, 14, 3);
      ctx.fillStyle = 'rgba(10,14,24,0.15)';
      ctx.fillRect(shadowX - 10, shadowY, 20, 1);
      if (Player.slideT > 0) {
        var slideProgress = 1 - Player.slideT / SLIDE_DURATION;
        ctx.save();
        ctx.translate(Player.x, Player.y);
        ctx.rotate(Math.atan2(Player.slideY, Player.slideX));
        ctx.globalAlpha = 0.8 * Math.sin(Math.PI * slideProgress);
        ctx.fillStyle = Player.slideRewarded ? '#b8f3e1' : char.color;
        ctx.fillRect(-27, -4, 20, 1);
        ctx.fillRect(-35, 0, 26, 1.5);
        ctx.fillRect(-22, 4, 14, 1);
        ctx.restore();
      }
      if (run.musicScene && (!run.tutorial || run.tutorial.rhythm)) {
        if (!run.finale) G.Music.drawBeatRing(ctx,run.musicScene,run.zoom);
        if (run.musicScene.grade.letter === 'S') G.Music.drawAura(ctx,run.musicScene);
      }
      if (char.look) G.TowerMotion.player(ctx,run,pose);
      else G.Acts.draw(ctx,run,pose);

      // 回旋斩光环
      if (Player.skillT > 0 && char.skill.id === 'spin') {
        /* 2026-10-13 修崩溃（真机 IndexSizeError: 半径为负）：
           动画进度必须按**技能时长**归一化，不能拿"冷却时间"当分母。
           castSkill 里 skillT 是按 sk.dur 起手的，而这里以前除以 dur * cdSkillMul ——
           一旦点了减技能冷却的卡（cdSkillMul < 1），分母就小于 skillT 的初值 → t 变负 →
           sin(t*π) 落进负半周 → 半径 rr 变成 -3 这种负数 → ctx.arc 抛 IndexSizeError，
           而错误发生在渲染帧里 → 用了新加的 try/catch 之后整局直接停帧。
           两层修：① t 按动画时长归一化并夹到 [0,1]；② 半径再兜一层，绝不给 canvas 传负值。 */
        var t = clamp(1 - Player.skillT / char.skill.dur, 0, 1);
        var rr = Math.max(1, 30 + Math.sin(t * Math.PI) * 34);
        ctx.globalAlpha = 0.55 * (1 - t * 0.4);
        ctx.strokeStyle = C.pink;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(Player.x, Player.y, rr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 0.25;
        ctx.strokeStyle = C.white;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(Player.x, Player.y, rr + 4, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();
    }
  };


  /* ============================================================ 保镖池 ==== */

  var spawnSerial = 0;
  var Zombies = {
    list: [],
    pool: [],
    knockdowns: [],

    reset: function () {
      Zombies.list.length = 0;
      Zombies.knockdowns.length = 0;
    },

    spawn: function (def, x, y, wave, opts) {
      opts = opts || {};
      var z = Zombies.pool.pop() || {};
      var W = G.WAVES;
      var hpMul = W.hpMul(wave) * (opts.hpMul || 1);
      var elite = !!opts.elite;
      if (elite) {
        hpMul *= W.eliteMul.hp;
      }
      z.spawnId=++spawnSerial;z.stars=z.ice=z.starEnd=z.iceEnd=z.echoEnd=z.frostBurstEnd=z.iceGiftEnd=z.fireworkEnd=0;
      z.def = def;
      z.x = x; z.y = y;
      z.vx = 0; z.vy = 0;
      z.r = def.r * (elite ? W.eliteMul.size : 1);
      z.size = def.size * (elite ? W.eliteMul.size : 1);
      z.hpMax = Math.round(def.hp * hpMul);
      z.hp = z.hpMax;
      z.speed = def.speed * W.speedMul(wave) * rnd(0.94, 1.06) * (elite ? 1.12 : 1);
      z.dmg = def.dmg * W.dmgMul(wave) * (elite ? W.eliteMul.dmg : 1);
      z.xp = Math.round(def.xp * (elite ? W.eliteMul.xp : 1));
      z.coin = Math.round(def.coin * (elite ? W.eliteMul.coin : 1));
      z.elite = elite;
      z.isBoss = !!def.isBoss;
      z.dir = 1;
      z.walkT = rnd(0, 4);
      z.walking = false;
      z.flash = 0;
      z.touchCd = rnd(0, 0.4);
      z.slow = 0;
      z.slowT = 0;
      z.state = 'walk';
      z.stateT = rnd(0.6, 2.2);
      z.shotCd = def.shotCd ? rnd(0.4, 1.2) : 0;
      z.dashCd = def.dashCd ? rnd(1.6, 3.2) : 0;
      z.ringCd = def.ringCd ? rnd(1.2, 2.6) : 0;
      z.attackAngle = 0;
      z.landing = null;
      z.burn = 0; z.burnT = 0;
      z.stunT = 0;            // 「定音鼓」定身剩余时间
      /* 2026-10-13 新增怪物的计时器 / 状态（没有对应 ai 时是 0，不影响老怪） */
      z.armor = def.armor || 0;
      z.leapCd = def.leapCd ? rnd(1.2, 2.6) : 0;
      z.summonCd = def.summonCd ? rnd(1.2, 3.0) : 0;
      z.healCd = def.healCd ? rnd(0.8, 2.0) : 0;
      z.wailCd = def.wailCd ? rnd(1.0, 2.4) : 0;
      z.spotCd = def.spotCd ? rnd(1.1, 3.2) : 0;
      z.spot = null;
      z.spotsRemaining = 0;
      z.armed = false; z.patternStep = 0; z.cue = null; z.motion = null; z.stepDX = z.stepDY = 0;
      z.performance = null;
      z.performanceCd = def.performance ? def.performance.open : 0;
      z.bossLift = 0;
      if (def.ai === 'kasumi') {
        z.starCd = 1.05;
        z.dodgeCd = 0;
        z.blinkCd = 3.5;
        z.grabCd = 0;
      }
      z.spawnT = 0.0001;      // 出场淡入
      z.dead = false;
      z.lastHitBy = null;
      Zombies.list.push(z);
      return z;
    },

    kill: function (z, run) {
      if (z.dead) return;
      z.dead = true;
      if (run.kasumiHold && run.kasumiHold.owner === z) run.endKasumiHold();
      // 退场画面独立保留，不占碰撞、索敌和过波名额。
      Zombies.knockdowns.push({
        sprite: Sprites.enemySprite(z.def), x: z.x, y: z.y, size: z.size, dir: z.dir,
        side: z.x >= Player.x ? 1 : -1, age: 0,
        fallTime: z.isBoss ? 0.36 : 0.24, duration: z.isBoss ? 1.14 : 0.82
      });
      run.kills++;
      G.Residence.drop(run,z);
      if(run.tower?.floor?.i===1)G.Tide.death(run,z);
      G.Riffs.emit(run,'kill',z);
      if(run.tower)G.Support.event(run,'kill');
      if (run.encore) G.Encore.scoreKill(run, z);
      run.stats.lifesteal > 0 && (run.hp = Math.min(run.stats.hpMax, run.hp + run.stats.lifesteal));
      // 掉落
      var i;
      if (!run.practice && !run.tutorial) {
        var orbs = z.isBoss ? 10 : (z.elite ? 4 : 1);
        for (i = 0; i < orbs; i++) {
          G.Pickups.spawnOrb(z.x + rnd(-10, 10), z.y + rnd(-10, 10), Math.max(1, Math.round(z.xp / orbs)));
        }
        var coins = run.encore ? 0 : z.isBoss ? 10 : (z.elite ? 3 : 1);
        for (i = 0; i < coins; i++) {
          G.Pickups.spawnCoin(z.x + rnd(-8, 8), z.y + rnd(-8, 8), Math.max(1, Math.round(z.coin / coins)));
        }
        G.Fx2.float(z.x, z.y - 22, '+' + z.xp + ' EXP', z.elite || z.isBoss ? C.gold : C.xp, 0.9);
      }
      G.Fx2.spark(z.x, z.y - 6, '#c7c9bb', z.isBoss ? 8 : 3);
      fx.addShake(z.isBoss ? 8 : 1.2);
      G.Sfx.knockdown();
      if (z.isBoss) {
        fx.addFlash(0.26, '#e6ece5');
        run.bossAlive = null;
        if (run.tower && z.def.guardian) G.Tower.awaken(run);
        G.Sfx.boss();
      }
      // 「余音绕梁」：击杀时炸开一圈。
      // 递归安全：已经死透的怪会被 Zombies.damage 开头的 z.dead 判断挡掉。
      if (run.stats.deathBlast) {
        var blastR = 86;
        for (var bi = 0; bi < Zombies.list.length; bi++) {
          var bz = Zombies.list[bi];
          if (bz === z || bz.dead) continue;
          if (dist(z.x, z.y, bz.x, bz.y) < blastR + bz.r) {
            Zombies.damage(bz, run.stats.deathBlast, run, false);
          }
        }
        G.Fx2.arc(z.x, z.y - 8, 0, blastR, Math.PI * 2, C.sakiko, 0.28, 1);
      }

      /* 震荡保镖靠近或退场时触发装置。
         玩家受击有无敌帧，其他保镖只受 60% 伤害。 */
      if (z.def.bombR) {
        var bombR = z.def.bombR;
        var bombDmg = (z.def.bombDmg || 20) * G.WAVES.dmgMul(run.wave);
        if (!Player.dead && dist(z.x, z.y, Player.x, Player.y) < bombR + Player.r) {
          Player.hurt(run, bombDmg);
        }
        for (var bj = 0; bj < Zombies.list.length; bj++) {
          var bzj = Zombies.list[bj];
          if (bzj === z || bzj.dead) continue;
          if (dist(z.x, z.y, bzj.x, bzj.y) < bombR + bzj.r) {
            Zombies.damage(bzj, bombDmg * 0.6, run, false);
          }
        }
        G.Fx2.arc(z.x, z.y - 6, 0, bombR, Math.PI * 2, '#ff9a3c', 0.3, 1);
        G.Fx2.burst(z.x, z.y - 6, '#ff9a3c', 16, 180);
        fx.addShake(4);
        G.Sfx.hurt();
      }

      /* 调度保镖被击败时呼来两名增援，增援不会再次呼人 */
      if (z.def.splitInto && Zombies.list.length < 90) {
        var sdef2 = G.ENEMIES[z.def.splitInto];
        if (sdef2) {
          var nSplit = z.def.splitCount || 2;
          for (var sj2 = 0; sj2 < nSplit; sj2++) {
            var sa3 = rnd(0, Math.PI * 2);
            var sz3 = Zombies.spawn(sdef2, z.x + Math.cos(sa3) * 16, z.y + Math.sin(sa3) * 16, run.wave, {});
            sz3.spawnT = 0.16;
          }
          G.Fx2.burst(z.x, z.y, '#aebfd2', 14, 130);
        }
      }

      /* 「爆音回响」+「连锁反应」：只有**被点燃的**敌人死亡才触发（火系联动）。
         两者都靠 Zombies.damage / kill 开头的 z.dead 判断自然收敛，不需要额外防护。 */
      if (z.burnT > 0 && (run.stats.spread || run.stats.detonate)) {
        var i2;
        if (run.stats.detonate) {
          var dR = 84;
          for (i2 = 0; i2 < Zombies.list.length; i2++) {
            var dz = Zombies.list[i2];
            if (dz === z || dz.dead) continue;
            if (dist(z.x, z.y, dz.x, dz.y) < dR + dz.r) Zombies.damage(dz, run.stats.detonate, run, false);
          }
          G.Fx2.arc(z.x, z.y - 8, 0, dR, Math.PI * 2, '#ff9a3c', 0.26, 1);
          fx.addShake(2);
        }
        if (run.stats.spread) {
          var carry = [];
          for (i2 = 0; i2 < Zombies.list.length; i2++) {
            var cz2 = Zombies.list[i2];
            if (cz2 === z || cz2.dead) continue;
            var cd3 = dist(z.x, z.y, cz2.x, cz2.y);
            if (cd3 < 130 + cz2.r) carry.push({ z: cz2, d: cd3 });
          }
          carry.sort(function (a, b) { return a.d - b.d; });
          var nSprd = Math.min(run.stats.spread * 2, carry.length);
          for (i2 = 0; i2 < nSprd; i2++) {
            carry[i2].z.burnT = Math.max(carry[i2].z.burnT, z.burnT);
            carry[i2].z.burn = 0.5;
          }
          if (nSprd) G.Fx2.arc(z.x, z.y - 8, 0, 130, Math.PI * 2, '#ffb066', 0.2, 1);
        }
      }
    }
  };

  Zombies.tickKnockdowns = function (dt) {
    var downs = Zombies.knockdowns;
    var keep = 0;
    for (var i = 0; i < downs.length; i++) {
      var d = downs[i];
      d.age += dt;
      if (d.age < d.duration) downs[keep++] = d;
    }
    downs.length = keep;
  };

  Zombies.drawKnockdowns = function (ctx, view) {
    var downs = Zombies.knockdowns;
    for (var i = 0; i < downs.length; i++) {
      var d = downs[i];
      if (view && !view.contains(d.x, d.y, d.size + 4)) continue;
      var progress = clamp(d.age / d.fallTime, 0, 1);
      var tilt = progress * progress * (3 - 2 * progress);
      var alpha = clamp((d.duration - d.age) / 0.30, 0, 1);
      var x = G.snapPixel(d.x + d.side * d.size * 0.08 * tilt);
      var y = G.snapPixel(d.y + d.size * 0.34);
      ctx.save();
      ctx.globalAlpha = 0.27 * alpha;
      ctx.fillStyle = '#10181b';
      ctx.beginPath();
      ctx.ellipse(x + d.side * d.size * 0.43 * tilt, y + 1,
        d.size * (0.19 + tilt * 0.30), d.size * (0.085 + tilt * 0.035),
        0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(x, y - d.size * 0.035 * tilt);
      ctx.scale(1, 1 - 0.22 * tilt);
      ctx.rotate(d.side * (Math.PI / 2 + 0.08) * tilt);
      Sprites.draw(ctx, d.sprite, 0, 0, d.dir, 0, { size: d.size, alpha: alpha });
      ctx.restore();
    }
  };

  function advanceDash(body, dt) {
    World.moveCircle(body, body.vx * dt, body.vy * dt, body.r);
    var friction = Math.max(0, 1 - dt * DASH_DRAG);
    body.vx *= friction;
    body.vy *= friction;
  }

  function dashDestination(z, angle) {
    var body = { x: z.x, y: z.y, r: z.r,
      vx: Math.cos(angle) * z.def.dashSpeed, vy: Math.sin(angle) * z.def.dashSpeed };
    var left = z.def.dashDur;
    var points = [{ x: body.x, y: body.y }];
    var frames = 0;
    while (left > 0.00001) {
      var dt = Math.min(left, CFG.SIM_STEP);
      advanceDash(body, dt);
      left -= dt;
      if (++frames % 6 === 0 || left <= 0.00001) {
        var previous = points[points.length - 1];
        if (dist(previous.x, previous.y, body.x, body.y) > 0.01) points.push({ x: body.x, y: body.y });
      }
    }
    return { x: body.x, y: body.y, points: points };
  }

  function leapDestination(z, angle) {
    var range = z.def.leapSpeed * z.def.leapDur;
    var vx = Math.cos(angle), vy = Math.sin(angle);
    for (var offset = range; offset > 0; offset -= 4) {
      var x = z.x + vx * offset, y = z.y + vy * offset;
      if (!World.blocked(x, y, z.r)) return { x: x, y: y };
    }
    return { x: z.x, y: z.y };
  }

  function refreshRushLanding(z, isDash) {
    if (z.landing && z.x === z.rushX && z.y === z.rushY) return;
    z.rushX = z.x; z.rushY = z.y;
    z.landing = isDash ? dashDestination(z, z.attackAngle) : leapDestination(z, z.attackAngle);
  }

  function beginRush(z, target, isDash) {
    z.attackAngle = G.angleTo(z.x, z.y, target.x, target.y);
    var facing = Math.cos(z.attackAngle);
    if (Math.abs(facing) > 0.04) z.dir = facing < 0 ? -1 : 1;
    refreshRushLanding(z, isDash);
    z.state = isDash ? 'windup' : 'crouch';
    z.stateT = isDash ? DASH_WINDUP : LEAP_WINDUP;
  }

  function circleWarning(ctx, x, y, radius, progress, color) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.25;
    ctx.globalAlpha = 0.55 + progress * 0.33;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha *= 0.22;
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }

  function starPath(ctx, x, y, radius, rotation) {
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var r = i % 2 ? radius * 0.46 : radius;
      var angle = rotation + i * Math.PI / 5;
      var px = x + Math.cos(angle) * r, py = y + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function starAngle(z, index) {
    return z.attackAngle + z.def.starSpread * (2 * index / (z.def.starCount - 1) - 1);
  }

  function starWarning(ctx, z) {
    var progress = clamp(1 - z.stateT / z.def.starWindup, 0, 1);
    ctx.save();
    ctx.strokeStyle = G.rgba(KASUMI_GOLD, 0.22 + progress * 0.44);
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    for (var i = 0; i < z.def.starCount; i++) {
      var angle = starAngle(z, i), dx = Math.cos(angle), dy = Math.sin(angle);
      ctx.moveTo(z.x + dx * 17, z.y - 12 + dy * 17);
      ctx.lineTo(z.x + dx * 135, z.y - 12 + dy * 135);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = KASUMI_GOLD;
    starPath(ctx, z.x, z.y - 25, 8 + progress * 8, -Math.PI / 2 + progress * 0.8);
    ctx.fill();
    ctx.restore();
  }

  function dashWarning(ctx, z, progress) {
    var points = z.landing.points;
    var radius = z.r + Player.r + 3;
    if (points.length < 2) {
      circleWarning(ctx, z.x, z.y, radius, progress, '#ffab90');
      return;
    }
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.lineWidth = radius * 2;
    ctx.strokeStyle = G.rgba('#f97d67', 0.15 + progress * 0.19);
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (var i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
    ctx.stroke();
    ctx.lineWidth = 1.25;
    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = G.rgba('#ffab90', 0.55 + progress * 0.36);
    ctx.stroke();
    ctx.setLineDash([]);

    var end = points[points.length - 1], last = points[points.length - 2];
    ctx.translate(end.x, end.y);
    ctx.rotate(Math.atan2(end.y - last.y, end.x - last.x));
    ctx.beginPath();
    ctx.moveTo(-7, -5);
    ctx.lineTo(0, 0);
    ctx.lineTo(-7, 5);
    ctx.stroke();
    ctx.restore();
  }

  Zombies.drawWarnings = function (ctx) {
    for (var i = 0; i < Zombies.list.length; i++) {
      var z = Zombies.list[i];
      if (z.dead) continue;
      if (z.def.coverRadius && z.stunT <= 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(120,214,191,0.32)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 7]);
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.def.coverRadius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      if (z.state === 'windup' && z.landing) {
        var progress = clamp(1 - z.stateT / DASH_WINDUP, 0, 1);
        dashWarning(ctx, z, progress);
        if (z.def.quakeR) circleWarning(ctx, z.landing.x, z.landing.y, z.def.quakeR, progress, C.gold);
      } else if (z.state === 'crouch' && z.landing) {
        circleWarning(ctx, z.landing.x, z.landing.y, 48, clamp(1 - z.stateT / LEAP_WINDUP, 0, 1), '#c395ed');
      } else if (z.state === 'leap' && z.landing) {
        circleWarning(ctx, z.landing.x, z.landing.y, 48, 1, '#c395ed');
      } else if (z.state === 'dash' && z.landing && z.def.quakeR) {
        circleWarning(ctx, z.landing.x, z.landing.y, z.def.quakeR, 1, C.gold);
      } else if (z.state === 'wail-cast') {
        circleWarning(ctx, z.x, z.y, 60, clamp(1 - z.stateT / WAIL_WINDUP, 0, 1), '#7de0ff');
      } else if (z.performance) {
        G.CharacterBosses.drawWarnings(ctx, z, circleWarning);
      } else if (z.state === 'kasumi-stars') {
        starWarning(ctx, z);
      } else if (z.state === 'kasumi-blink' && z.landing) {
        var blinkProgress = clamp(1 - z.stateT / z.def.blinkWindup, 0, 1);
        circleWarning(ctx, z.x, z.y, z.r, blinkProgress, KASUMI_BLUE);
        circleWarning(ctx, z.landing.x, z.landing.y, 32, blinkProgress, KASUMI_BLUE);
      } else if (z.state === 'kasumi-grab') {
        circleWarning(ctx, z.x, z.y, z.def.grabRange,
          clamp(1 - z.stateT / z.def.grabWindup, 0, 1), KASUMI_PINK);
      } else if (z.state === 'kasumi-hold') {
        circleWarning(ctx, z.x, z.y, 31, 0.8, KASUMI_PINK);
      } else if (z.state === 'spotlight' && z.spot) {
        circleWarning(ctx, z.spot.x, z.spot.y, z.def.spotRadius,
          clamp(1 - z.stateT / z.spot.duration, 0, 1), '#ffba70');
        if (z.isBoss) {
          ctx.save();
          ctx.textAlign = 'center';
          ctx.font = 'bold 10px Consolas, monospace';
          ctx.fillStyle = '#ffcf9a';
          ctx.fillText((z.def.spotCount - z.spotsRemaining + 1) + '/' + z.def.spotCount,
            z.spot.x, z.spot.y - z.def.spotRadius + 15);
          ctx.restore();
        }
      } else if (z.isBoss && z.def.ai === 'summon' && z.summonCd > 0 && z.summonCd < 0.48) {
        circleWarning(ctx, z.x, z.y, 36, clamp(1 - z.summonCd / 0.48, 0, 1), '#b999ed');
      }
    }
  };

  function aimSpotlight(z, target, duration) {
    z.spot = { x: target.x, y: target.y, duration: duration };
    z.state = 'spotlight';
    z.stateT = duration;
  }

  function kasumiBlinkTarget(z) {
    var angle = G.angleTo(z.x, z.y, Player.x, Player.y);
    var turn = rnd(0, 1) < 0.5 ? -1 : 1;
    for (var i = 0; i < 8; i++) {
      var a = angle + turn * i * Math.PI / 4;
      var x = Player.x + Math.cos(a) * 128, y = Player.y + Math.sin(a) * 128;
      if (dist(z.x, z.y, x, y) > 70 && !World.blocked(x, y, z.r) &&
          World.lineClear(x, y, Player.x, Player.y)) return { x: x, y: y };
    }
    return null;
  }

  function tryKasumiDodge(z) {
    if (z.state === 'kasumi-dodge') return true;
    if (z.state !== 'walk' || z.dodgeCd > 0) return false;
    var angle = G.angleTo(z.x, z.y, Player.x, Player.y) + Math.PI / 2;
    var dx = Math.cos(angle), dy = Math.sin(angle);
    var side = rnd(0, 1) < 0.5 ? -1 : 1;
    for (var i = 0; i < 2; i++, side = -side) {
      var mx = z.x + dx * 18 * side, my = z.y + dy * 18 * side;
      var x = z.x + dx * 36 * side, y = z.y + dy * 36 * side;
      if (World.blocked(mx, my, z.r) || World.blocked(x, y, z.r) || !World.lineClear(z.x, z.y, x, y)) continue;
      z.landing = { x: x, y: y, fromX: z.x, fromY: z.y };
      z.state = 'kasumi-dodge';
      z.stateT = z.def.dodgeDur;
      z.dodgeCd = z.def.dodgeCd;
      G.Fx2.float(z.x, z.y - z.size * 0.7, '闪避', KASUMI_BLUE, 0.55);
      G.Fx2.burst(z.x, z.y - 12, KASUMI_BLUE, 7, 75);
      return true;
    }
    return false;
  }

  function updateKasumi(z, run, dt, distance, canSee, speed) {
    var def = z.def;
    z.starCd -= dt;
    z.dodgeCd -= dt;
    z.blinkCd -= dt;
    z.grabCd -= dt;
    if (z.state === 'kasumi-hold') return;
    if (z.state !== 'walk') {
      if (z.state === 'kasumi-dodge') {
        var rest = clamp(z.stateT / def.dodgeDur, 0, 1);
        var progress = 1 - rest * rest;
        z.x = G.lerp(z.landing.fromX, z.landing.x, progress);
        z.y = G.lerp(z.landing.fromY, z.landing.y, progress);
      }
      if (z.stateT > 0) return;
      if (z.state === 'kasumi-grab' && canSee && distance <= def.grabRange &&
          !Player.avoidHit(run) && run.beginKasumiHold(z)) {
        z.state = 'kasumi-hold';
        G.Sfx.blip({ type: 'sine', f0: 450, f1: 680, dur: 0.22, gain: 0.15 });
        return;
      }
      if (z.state === 'kasumi-blink') {
        G.Fx2.burst(z.x, z.y - 13, KASUMI_BLUE, 14, 115);
        z.x = z.landing.x; z.y = z.landing.y;
        z.dir = Player.x >= z.x ? 1 : -1;
        G.Fx2.burst(z.x, z.y - 13, KASUMI_BLUE, 16, 105);
        G.Sfx.blip({ type: 'sine', f0: 280, f1: 810, dur: 0.13, gain: 0.12 });
      } else if (z.state === 'kasumi-stars') {
        for (var j = 0; j < def.starCount; j++) {
          var a = starAngle(z, j), dx = Math.cos(a), dy = Math.sin(a);
          Bullets.spawn(z.x + dx * 12, z.y - 12 + dy * 12, dx * def.starSpeed, dy * def.starSpeed,
            def.starDmg * G.WAVES.dmgMul(run.wave), { friendly: false, kind: 'kasumi-star', r: 6, life: 2.4, owner: z });
        }
        G.Fx2.burst(z.x, z.y - 12, KASUMI_GOLD, 16, 115);
        G.Sfx.blip({ type: 'triangle', f0: 1050, f1: 500, dur: 0.19, gain: 0.15 });
      }
      z.landing = null;
      z.state = 'walk';
      return;
    }
    if (!run.kasumiHold && !Player.dead && canSee && distance <= def.grabRange && z.grabCd <= 0) {
      z.grabCd = def.grabCd;
      z.state = 'kasumi-grab';
      z.stateT = def.grabWindup;
    } else if (z.blinkCd <= 0) {
      z.landing = kasumiBlinkTarget(z);
      z.blinkCd = z.landing ? def.blinkCd : 0.75;
      if (z.landing) {
        z.state = 'kasumi-blink';
        z.stateT = def.blinkWindup;
        return;
      }
      stepToward(z, Player, speed, dt);
    } else if (canSee && distance <= def.starRange && z.starCd <= 0) {
      z.starCd = def.starCd;
      z.attackAngle = G.angleTo(z.x, z.y, Player.x, Player.y);
      z.state = 'kasumi-stars';
      z.stateT = def.starWindup;
    } else {
      stepToward(z, Player, speed, dt);
    }
  }

  Zombies.update = function (z, run, dt) {
    if (run.finale) dt *= G.Finale.timeScale(run, z);
    var def = z.def;
    var p = Player;
    var d = dist(z.x, z.y, p.x, p.y);
    var startX = z.x, startY = z.y;
    z.walking = false;
    z.flash = Math.max(0, z.flash - dt * 5);
    z.spawnT = Math.max(0, z.spawnT - dt);
    /* 燃烧（「爆音」）：z.burn 是"下一跳"的计时器，burnT 是总时长。
       跳伤与时长都按卡层数走 —— 没点这张卡时 burnT 恒为 0，这段不会触发。 */
    if (z.burnT > 0) {
      var burnLv = run.stats.burn || 1;
      z.burnT -= dt;
      z.burn -= dt * 6;
      if (z.burn <= 0) {
        z.burn = 0.5;
        var resoBurn = 1 + 0.15 * (run.stats.resonance || 0);   // 「共鸣」同样强化燃烧跳伤
        Zombies.damage(z, (2 + 1.5 * (burnLv - 1)) * resoBurn, run, false, 'burn');
      }
    }
    if (z.dead) return;
    if (z.slowT > 0) { z.slowT -= dt; if (z.slowT <= 0) z.slow = 0; }
    /* 「定音鼓」定身：本帧暂停移动和攻击（燃烧 / 减速的结算已经走完了） */
    if (z.stunT > 0) { z.stunT -= dt; return; }

    var spd = z.speed * (1 - z.slow);
    // 追击一律用流向场绕障；
    // 但"射击/保持距离"这类行为必须真的看得见玩家，否则隔墙也会朝墙开火。
    var canSee = d < 760 && World.lineClear(z.x, z.y, p.x, p.y);
    z.stateT -= dt;

    if (canSee && z.state === 'walk') {
      z.dir = p.x >= z.x ? 1 : -1;
    }

    /* --- AI --- */
    if (def.ai === 'rift') {
      if (!G.TowerCombat.think(z,run,dt,d,canSee)) stepToward(z,p,spd,dt);
    } else if (def.ai === 'kasumi') {
      updateKasumi(z, run, dt, d, canSee, spd);
    } else if (def.ai === 'performance') {
      if (!G.CharacterBosses.update(z, run, dt, d, canSee)) stepToward(z, p, spd, dt);
    } else if (def.ai === 'ranged') {
      z.shotCd -= dt;
      if (canSee && d < def.shotRange && z.shotCd <= 0) {
        z.shotCd = def.shotCd * rnd(0.85, 1.2);
        var a = G.angleTo(z.x, z.y, p.x, p.y);
        if(def.rift) G.TowerCombat.volley(run,z,a);
        else G.Bullets.spawnEnemy(z.x, z.y - 10, Math.cos(a) * def.shotSpeed, Math.sin(a) * def.shotSpeed, def.shotDmg * G.WAVES.dmgMul(run.wave), z);
        G.Fx2.burst(z.x, z.y - 10, GUARD_PULSE_COLOR, 5, 50);
        G.Sfx.shootSakiko();
      }
      // 远程怪保持中距：能看见且太近才后退，否则往前走找视野
      if (canSee && d < 150) {
        var ax = (z.x - p.x) / (d || 1), ay = (z.y - p.y) / (d || 1);
        World.moveCircle(z, ax * spd * 0.7 * dt, ay * spd * 0.7 * dt, z.r);
      } else if (!canSee || d > def.shotRange * 0.75) {
        stepToward(z, p, spd, dt);
      }
    } else if (def.ai === 'dash') {
      // BOSS：平时慢慢压上来，隔一阵子蓄力冲刺 + 定期放音符环
      z.dashCd -= dt;
      z.ringCd -= dt;
      if (z.state === 'walk') {
        stepToward(z, p, spd, dt);
        if (z.dashCd <= 0 && d < def.dashRange && canSee) {
          beginRush(z, p, true);
          z.dashCd = def.dashCd * rnd(0.9, 1.15);
          G.Fx2.burst(z.x, z.y, '#F2243C', 10, 90);
          G.Sfx.boss();
        } else if (z.ringCd <= 0) {
          z.ringCd = def.ringCd * rnd(0.9, 1.2);
          var n = def.ringCount;
          for (var i = 0; i < n; i++) {
            var ang = (i / n) * Math.PI * 2 + rnd(-0.05, 0.05);
            G.Bullets.spawnEnemy(z.x, z.y, Math.cos(ang) * def.ringSpeed, Math.sin(ang) * def.ringSpeed, def.ringDmg * G.WAVES.dmgMul(run.wave), z);
          }
          G.Sfx.slashAnon();
        }
      } else if (z.state === 'windup') {
        refreshRushLanding(z, true);
        if (z.stateT <= 0.00001) {
          z.state = 'dash';
          z.stateT = def.dashDur;
          z.vx = Math.cos(z.attackAngle) * def.dashSpeed;
          z.vy = Math.sin(z.attackAngle) * def.dashSpeed;
          fx.addShake(3);
        }
      } else if (z.state === 'dash') {
        advanceDash(z, Math.min(dt, Math.max(0, z.stateT + dt)));
        G.Fx2.burst(z.x, z.y, '#7A1F30', 1, 30);
        if (z.stateT <= 0.00001) {
          z.state = 'walk'; z.stateT = rnd(0.8, 1.6); z.landing = null;
          // 「安保主管」：冲刺落地砸出一圈地震（冲刺型 BOSS 的收招威胁）
          if (def.quakeR) {
            if (dist(z.x, z.y, p.x, p.y) < def.quakeR) {
              p.hurt(run, def.quakeDmg * G.WAVES.dmgMul(run.wave));
            }
            G.Fx2.arc(z.x, z.y - 6, 0, def.quakeR, Math.PI * 2, '#f0c33c', 0.3, 1);
            fx.addShake(4.5);
          }
        }
      }
    } else if (def.ai === 'leap') {
      /* 「跨障保镖」：蹲一下 → 起跳（空中无视碰撞，能跨掩体）→ 落地砸一圈。
         它的意义是"掩体不再绝对安全"：以前躲在墙后就能白嫖，现在会被跳过墙。 */
      z.leapCd -= dt;
      if (z.state === 'walk') {
        stepToward(z, p, spd, dt);
        if (z.leapCd <= 0 && d < def.leapRange && d > 70) {
          beginRush(z, p, false);
          z.leapCd = def.leapCd * rnd(0.85, 1.2);
          G.Fx2.burst(z.x, z.y, '#a97fd8', 8, 70);
        }
      } else if (z.state === 'crouch') {
        refreshRushLanding(z, false);
        if (z.stateT <= 0.00001) {
          z.state = 'leap'; z.stateT = def.leapDur;
          z.vx = (z.landing.x - z.x) / def.leapDur;
          z.vy = (z.landing.y - z.y) / def.leapDur;
          G.Sfx.swap();
        }
      } else if (z.state === 'leap') {
        var leapStep = dt > 0 ? dt / Math.max(dt, z.stateT + dt) : 0;
        z.x = G.lerp(z.x, z.landing.x, leapStep);
        z.y = G.lerp(z.y, z.landing.y, leapStep);
        G.Fx2.burst(z.x, z.y, '#e0a0ff', 1, 20);
        if (z.stateT <= 0.00001) {
          z.state = 'walk'; z.stateT = rnd(0.6, 1.2); z.landing = null;
          if (dist(z.x, z.y, p.x, p.y) < 48) p.hurt(run, def.leapDmg * G.WAVES.dmgMul(run.wave));
          G.Fx2.arc(z.x, z.y - 6, 0, 48, Math.PI * 2, '#a97fd8', 0.3, 1);
          fx.addShake(2.4);
        }
      }
    } else if (def.ai === 'summon') {
      /* 通讯保镖与护卫总管保持距离并用对讲机呼援。护卫总管还会发射环状脉冲 */
      z.summonCd -= dt;
      var keep = def.keepDist || 240;
      if (canSee && d < keep * 0.8) {
        World.moveCircle(z, ((z.x - p.x) / (d || 1)) * spd * 0.8 * dt,
          ((z.y - p.y) / (d || 1)) * spd * 0.8 * dt, z.r);
      } else if (!canSee || d > keep) {
        stepToward(z, p, spd, dt);
      }
      if (z.summonCd <= 0) {
        z.summonCd = def.summonCd * rnd(0.85, 1.15);
        var live = 0;
        for (var li = 0; li < Zombies.list.length; li++) if (!Zombies.list[li].dead) live++;
        if (live < 26) {                 // 场上总量护栏：别把屏幕塞爆、也别把帧数拖垮
          var sdef = G.ENEMIES[def.summonId || 'walker'];
          if (sdef) {
            var times = def.isBoss ? 2 : 1;
            for (var sn2 = 0; sn2 < times; sn2++) {
              var sa2 = rnd(0, Math.PI * 2);
              Zombies.spawn(sdef, z.x + Math.cos(sa2) * 36, z.y + Math.sin(sa2) * 36, run.wave, {});
            }
            G.Fx2.arc(z.x, z.y - 6, 0, 40, Math.PI * 2, '#7a5fa0', 0.3, 1);
            G.Sfx.deny();
          }
        }
      }
      if (def.ringCd) {
        z.ringCd -= dt;
        if (z.ringCd <= 0) {
          z.ringCd = def.ringCd * rnd(0.9, 1.15);
          for (var ri2 = 0; ri2 < def.ringCount; ri2++) {
            var ra2 = (ri2 / def.ringCount) * Math.PI * 2 + rnd(-0.05, 0.05);
            G.Bullets.spawnEnemy(z.x, z.y, Math.cos(ra2) * def.ringSpeed, Math.sin(ra2) * def.ringSpeed,
              def.ringDmg * G.WAVES.dmgMul(run.wave), z);
          }
          G.Sfx.slashAnon();
        }
      }
    } else if (def.ai === 'healer') {
      /* 「医疗保镖」：给周围同伴回血 —— 不先杀它，前面打的全白打 */
      z.healCd -= dt;
      var keepH = def.keepDist || 220;
      if (canSee && d < keepH * 0.8) {
        World.moveCircle(z, ((z.x - p.x) / (d || 1)) * spd * 0.8 * dt,
          ((z.y - p.y) / (d || 1)) * spd * 0.8 * dt, z.r);
      } else if (!canSee || d > keepH) {
        stepToward(z, p, spd, dt);
      }
      if (z.healCd <= 0) {
        z.healCd = def.healCd * rnd(0.85, 1.15);
        var healed = 0;
        for (var hi = 0; hi < Zombies.list.length; hi++) {
          var hz = Zombies.list[hi];
          if (hz === z || hz.dead || hz.hp >= hz.hpMax) continue;
          if (dist(z.x, z.y, hz.x, hz.y) > def.healR) continue;
          hz.hp = Math.min(hz.hpMax, hz.hp + hz.hpMax * def.healPct);
          healed++;
        }
        if (healed) {
          G.Fx2.arc(z.x, z.y - 6, 0, def.healR, Math.PI * 2, '#f0c33c', 0.28, 1);
          G.Fx2.float(z.x, z.y - 30, '治疗 ×' + healed, '#8ce08c', 0.9);
        }
      }
    } else if (def.ai === 'spotlight') {
      z.spotCd -= dt;
      if (z.state !== 'spotlight') {
        if (z.spotCd <= 0 && canSee && d < def.spotRange) {
          z.spotsRemaining = def.spotCount || 1;
          aimSpotlight(z, p, def.spotWindup);
        } else if (canSee && d < 105 && z.spotCd > 0) {
          var retreat = 0.76 * spd * dt / (d || 1);
          World.moveCircle(z, (z.x - p.x) * retreat, (z.y - p.y) * retreat, z.r);
        } else if (!canSee || d > def.spotRange * 0.72) {
          stepToward(z, p, spd * 0.8, dt);
        }
      } else if (z.stateT <= 0.00001) {
        var spot = z.spot;
        if (G.dist2(spot.x, spot.y, p.x, p.y) < def.spotRadius * def.spotRadius &&
            World.lineClear(spot.x, spot.y, p.x, p.y)) p.hurt(run, def.spotDmg * G.WAVES.dmgMul(run.wave));
        G.Fx2.arc(spot.x, spot.y, 0, def.spotRadius, Math.PI * 2, def.color, 0.38, 1);
        G.Fx2.burst(spot.x, spot.y, def.color, 14, 100);
        G.Sfx.blip({ type: 'triangle', f0: 430, f1: 105, dur: 0.2, gain: 0.18 });
        if (--z.spotsRemaining > 0 && !p.dead) aimSpotlight(z, p, def.spotInterval);
        else {
          z.state = 'walk';
          z.spot = null;
          z.spotCd = def.spotCd * rnd(0.9, 1.12);
        }
      }
    } else if (def.ai === 'wail') {
      /* 「声波指挥官」：环状音波 + 把玩家往自己身上拽（不直接造成伤害，逼你走位） */
      z.wailCd -= dt;
      if (z.state !== 'wail-cast') {
        stepToward(z, p, spd * 0.6, dt);
        if (z.wailCd <= 0 && canSee) {
          z.state = 'wail-cast';
          z.stateT = WAIL_WINDUP;
        }
      } else if (z.stateT <= 0.00001) {
        z.state = 'walk';
        z.wailCd = def.wailCd * rnd(0.9, 1.1);
        for (var wi = 0; wi < def.wailCount; wi++) {
          var wa = (wi / def.wailCount) * Math.PI * 2 + (run.time % 1);
          G.Bullets.spawnEnemy(z.x, z.y, Math.cos(wa) * def.wailSpeed, Math.sin(wa) * def.wailSpeed,
            def.wailDmg * G.WAVES.dmgMul(run.wave), z);
        }
        G.Fx2.arc(z.x, z.y - 8, 0, 60, Math.PI * 2, '#7de0ff', 0.35, 1);
        G.Sfx.boss();
        fx.addShake(3);
      }
      if (d < def.pullR && !run.finale?.blink && !run.kasumiHold && Player.slideT <= 0) {
        var pa3 = G.angleTo(p.x, p.y, z.x, z.y);
        var pull = def.pullPow * (1 - d / def.pullR) * dt;
        World.moveCircle(p, Math.cos(pa3) * pull, Math.sin(pa3) * pull, p.r);
      }
    } else {
      stepToward(z, p, spd, dt);
    }

    var moved = Math.hypot(z.x - startX, z.y - startY);
    if (z.state === 'walk' && moved > 0.015) {
      z.walking = true;
      if(z.def.guardian){ z.stepDX=(z.x-startX)/moved; z.stepDY=(z.y-startY)/moved; }
      z.walkT = (z.walkT + moved / (z.size * 0.7)) % 1;
    }

    /* 震荡保镖靠近就触发装置，与被击败时共用结算 */
    if (def.bombArmAt && !z.dead && d < def.bombArmAt) {
      Zombies.kill(z, run);
      return;
    }

    /* --- 碰到玩家 --- */
    z.touchCd -= dt;
    d = dist(z.x, z.y, p.x, p.y);
    if (z.state !== 'leap' && z.state !== 'kasumi-grab' && z.state !== 'kasumi-dodge' &&
        !z.bossLift && !run.kasumiHold && d < z.r + p.r + 3 && z.touchCd <= 0 && !p.dead) {
      z.touchCd = def.touch;
      p.hurt(run, z.dmg);
      if (p.slideT > 0 || run.finale?.blink) return;
      var kb = 40;
      World.moveCircle(p, (p.x - z.x) / (d || 1) * kb * dt * 8, (p.y - z.y) / (d || 1) * kb * dt * 8, p.r);
    }
  };

  /** 朝玩家推进：优先用流向场绕障，直线上没人挡才走直线 */
  function stepToward(z, p, spd, dt) {
    var dx = p.x - z.x, dy = p.y - z.y;
    var d = Math.sqrt(dx * dx + dy * dy) || 1;
    var nx = dx / d, ny = dy / d;
    // 即便近在咫尺，隔墙也要沿流场绕行。瞄准下一格中心，给拐角留出脚下空间。
    var radius = z.r * 0.7;
    var near = d < 96 && World.lineClear(z.x, z.y, p.x, p.y);
    if (!near || World.blocked(z.x + nx * 8, z.y + ny * 8, radius + 2)) {
      var flow = G.Flow.dirAt(z.x, z.y, radius);
      if (flow && (flow.x || flow.y)) { nx = flow.x; ny = flow.y; }
    }
    // 大体型贴墙时按实际圆形逐轴试走，避免跨格时被碰撞推出而突然加速。
    if (radius > G.CFG.TILE / 2 && !World.blocked(z.x, z.y, radius)) {
      var nextX = z.x + nx * spd * dt, nextY = z.y + ny * spd * dt;
      if (!World.blocked(nextX, z.y, radius)) z.x = nextX;
      if (!World.blocked(z.x, nextY, radius)) z.y = nextY;
    } else {
      World.moveCircle(z, nx * spd * dt, ny * spd * dt, radius);
    }

    // 保镖之间互相推开，避免叠成一坨
    var list = Zombies.list;
    for (var i = 0; i < list.length; i++) {
      var o = list[i];
      if (o === z || o.dead) continue;
      var ox = z.x - o.x, oy = z.y - o.y;
      var od2 = ox * ox + oy * oy;
      var minD = (z.r + o.r) * 0.85;
      if (od2 > 0.0001 && od2 < minD * minD) {
        var od = Math.sqrt(od2);
        var push = (minD - od) * 0.5;
        World.moveCircle(z, (ox / od) * push, (oy / od) * push, z.r * 0.7);
      }
    }
  }

  /* 链式伤害的防重入闸：暴击爆炸（「爆裂和弦」）与溅射（「音爆回响」）内部还会再调
     Zombies.damage，开闸期间不再触发新的链式效果 —— 否则一群怪会互相引爆到卡死。 */
  var _chainGuard = false;

  function coverReduction(target) {
    if (target.isBoss || target.def.coverRadius) return 0;
    for (var i = 0; i < Zombies.list.length; i++) {
      var guard = Zombies.list[i];
      var radius = guard.def.coverRadius;
      if (radius && !guard.dead && guard.stunT <= 0 &&
          G.dist2(target.x, target.y, guard.x, guard.y) < radius * radius &&
          World.lineClear(target.x, target.y, guard.x, guard.y)) return guard.def.coverReduction;
    }
    return 0;
  }

  // 机关与常规攻击共用扣血、破甲、受击反馈。各来源完成命中效果后再结算击杀。
  Zombies.loseHp = function (z, dmg, run, trap) {
    const a=run.tower?.report;
    if(a&&dmg>0&&z.hp>0){
      const actual=Math.min(z.hp,dmg);
      a.total+=actual;
      if(trap){
        a.trap+=actual;
        if(z.isBoss)a.bossHits++;
        if(dmg>=z.hp)a.trapKills++;
      }
    }
    z.hp -= dmg;
    if (z.armor > 0 && z.hp <= z.hpMax * (z.def.armorBreakAt || 0.5)) {
      z.armor = 0;
      G.Fx2.float(z.x, z.y - z.size * 0.7, '装甲破碎', '#ffd24a', 0.9, true);
      fx.addShake(2.2);
    }
    z.flash = 0.16;
  };

  Zombies.damage = function (z, amount, run, showNum, source) {
    if (z.dead) return 0;
    var finale = source === 'finale';
    if (!finale && z.def.ai === 'kasumi' && showNum !== false && amount > 0 && tryKasumiDodge(z)) return 0;
    var crit = !finale && Math.random() < run.stats.crit;
    var dmg = amount * (crit ? run.stats.critMul : 1);
    var direct = showNum !== false && !finale;
    // 离我远一点！仅命中昆虫时结算，机关、灼烧和连锁不重复放大。
    if (z.def.insect && (source === 'anon' || (!source && direct && run.charId === 'anon') ||
        (finale && run.finale?.blink))) dmg *= 1.35;
    // 只对直接命中结算一次节拍倍率，避免连锁伤害再乘一遍。
    if(direct&&amount>0&&run.tower?.floor.i===2)dmg*=G.FactoryStory.hit(run,z,source||run.charId);
    if (direct && run.musicScene) dmg *= run.musicScene.grade.mul;
    if (z.isBoss && run.stats.bossDmg) dmg *= 1 + run.stats.bossDmg;
    if (direct && run.shield > 0 && run.stats.shieldDmg) dmg *= 1 + run.stats.shieldDmg;
    // 「终曲」：对残血敌人加伤
    if (run.stats.execute && z.hpMax > 0 && z.hp / z.hpMax < 0.3) dmg *= (1 + run.stats.execute);
    // 「安魂曲」：被减速的敌人吃更多伤害（配合「休止符」）
    if (run.stats.slowAmp && z.slow > 0) dmg *= (1 + run.stats.slowAmp);
    // 「背水一战」：自己残血时加伤
    if (run.stats.laststand && run.stats.hpMax > 0 && run.hp / run.stats.hpMax < 0.4) {
      dmg *= (1 + run.stats.laststand);
    }
    // 「冰火两重天」：既被减速又被点燃的敌人吃巨额加伤（「休止符」×「爆音/引燃」联动）
    if (run.stats.thermal && z.slow > 0 && z.burnT > 0) dmg *= (1 + run.stats.thermal);
    // 「节奏积累」：连击层数直接加成（层数在命中与受伤时维护）
    if (run.stats.groove && run.grooveStacks > 0) dmg *= (1 + 0.04 * run.grooveStacks);
    // 「装甲尸」：护甲按比例减伤（掉到一半血时破甲，之后就是普通壮尸）
    var protection = direct ? 1 - (run.stats.armourBeat || 0) : 1;
    dmg *= (1 - z.armor * protection) * (1 - coverReduction(z) * protection);
    if (direct && run.riffs) dmg = G.Riffs.emit(run,'hit',{z:z,crit:crit,dmg:dmg * G.Riffs.factor(run,'power')}).dmg;
    Zombies.loseHp(z, dmg, run);
    // 「爆音」：命中即点燃（跳伤在 Zombies.update 里按层数结算，这里只负责续时长）
    if (!finale && source !== 'burn' && run.stats.burn) {
      var bl = run.stats.burn;
      z.burnT = Math.max(z.burnT, 1.1 + 0.6 * (bl - 1));
    }
    // 「引燃」：命中被减速的敌人必定点燃（跟「休止符」联动；每层再延长 50% 燃烧）
    if (!finale && source !== 'burn' && run.stats.ignite && z.slow > 0) {
      var burnLen = 1.1 + 0.6 * ((run.stats.burn || 1) - 1);
      z.burnT = Math.max(z.burnT, burnLen * (1 + 0.5 * (run.stats.ignite - 1)));
    }
    // 「定音鼓」：命中有概率定身（BOSS 免疫，不然能把 BOSS 定在原地白打）
    if (!finale && source !== 'burn' && run.stats.stun && !z.isBoss && Math.random() < 0.22) {
      z.stunT = Math.max(z.stunT, 0.6 * run.stats.stun);
    }
    if (showNum !== false) {
      G.Fx2.float(z.x + rnd(-6, 6), z.y - z.size * 0.7, String(Math.round(dmg)), crit ? C.gold : C.white, crit ? 0.85 : 0.6, crit);
      /* 「节奏积累」：只统计"玩家直接命中" —— 持续伤害 / 链式爆炸传进来的 showNum 是 false，
         否则一次点燃就能靠跳伤把层数刷满。 */
      if (run.stats.groove) {
        run.grooveHits = (run.grooveHits || 0) + 1;
        if (run.grooveHits >= 6) {
          run.grooveHits = 0;
          var grooveCap = 6 * run.stats.groove;
          if ((run.grooveStacks || 0) < grooveCap) {
            run.grooveStacks = (run.grooveStacks || 0) + 1;
            G.Fx2.float(Player.x, Player.y - 46, '节奏 ×' + run.grooveStacks, C.gold, 0.8, true);
          }
        }
      }
      /* 「狂暴之刃（羊刀）」：同样只认玩家直接命中 —— 命中就叠一层，并把"停手清零"倒计时拨回 10 秒 */
      if (run.charId === 'anon' && run.stats.rageblade) {
        var rageCap = 8 + (run.stats.rageblade - 1) * 4;
        if ((run.rageStacks || 0) < rageCap) {
          run.rageStacks = (run.rageStacks || 0) + 1;
          if (run.rageStacks % 4 === 0) {     // 每 4 层提示一次，别刷屏
            G.Fx2.float(Player.x, Player.y - 46, '狂暴 ×' + run.rageStacks, C.pink, 0.7, true);
          }
        }
        run.rageT = 10;
      }
    }
    if (crit) { G.Sfx.crit(); fx.addShake(1.1); }
    G.Fx2.burst(z.x, z.y - z.size * 0.45, z.def.color || C.zombie, crit ? 6 : 3, 70);
    if (z.hp <= 0) Zombies.kill(z, run);

    /* 链式效果统一放在"本体结算完"之后，并共用防重入闸 */
    if (!finale && source !== 'burn' && !_chainGuard && ((crit && run.stats.critBlast) || run.stats.chain)) {
      _chainGuard = true;
      // 「爆裂和弦」：暴击炸一圈
      if (crit && run.stats.critBlast) {
        var cbR = 74;
        for (var bi = 0; bi < Zombies.list.length; bi++) {
          var bz = Zombies.list[bi];
          if (bz === z || bz.dead) continue;
          if (dist(z.x, z.y, bz.x, bz.y) < cbR + bz.r) {
            Zombies.damage(bz, run.stats.critBlast, run, false);
          }
        }
        G.Fx2.arc(z.x, z.y - 8, 0, cbR, Math.PI * 2, C.gold, 0.26, 1);
        fx.addShake(2.4);
      }
      // 「音爆回响」：溅射给最近的 N 只（每层 +1 只）
      if (run.stats.chain) {
        var cand = [];
        for (var ci = 0; ci < Zombies.list.length; ci++) {
          var cz = Zombies.list[ci];
          if (cz === z || cz.dead) continue;
          var cd2 = dist(z.x, z.y, cz.x, cz.y);
          if (cd2 < 100 + cz.r) cand.push({ z: cz, d: cd2 });
        }
        cand.sort(function (a, b) { return a.d - b.d; });
        var links = Math.min(run.stats.chain, cand.length);
        for (var cj = 0; cj < links; cj++) Zombies.damage(cand[cj].z, dmg * 0.45, run, false);
        if (links) G.Fx2.arc(z.x, z.y - 8, 0, 100, Math.PI * 2, '#9ed4f6', 0.2, 1);
      }
      _chainGuard = false;
    }
    return dmg;
  };

  Zombies.draw = function (ctx, z, run) {
    var alpha = z.spawnT > 0 ? 0.4 : 1;
    if (z.state === 'kasumi-dodge') alpha *= 0.58;
    var stride = z.walking ? Math.floor((z.walkT % 1) * 4) : 0;
    var step = stride === 1 ? -1 : stride === 3 ? 1 : 0;
    var bob = (stride % 2 ? -0.8 : 0) - (z.bossLift || 0);
    if (z.state === 'windup' || z.state === 'crouch') bob += 2;
    else if (z.state === 'leap') bob -= Math.sin(Math.PI * clamp(z.stateT / z.def.leapDur, 0, 1)) * 12;

    // 精英光环
    if (z.elite || z.isBoss) {
      ctx.save();
      ctx.globalAlpha = 0.27 + Math.sin(run.time * 6) * 0.08;
      ctx.strokeStyle = z.isBoss ? '#F08086' : C.gold;
      ctx.lineWidth = z.isBoss ? 1.45 : 1;
      ctx.beginPath();
      ctx.ellipse(z.x, z.y + z.size * 0.30, z.r * 1.14, z.r * 0.50, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 影子
    ctx.save();
    ctx.globalAlpha = 0.28 * alpha;
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.ellipse(z.x, z.y + z.size * 0.30, z.r * 1.05, z.r * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if(z.def.guardian) return G.TowerMotion.boss(ctx,z,run,alpha);
    var sprite = Sprites.enemySprite(z.def);
    Sprites.draw(ctx, sprite, z.x, z.y + z.size * 0.34, z.dir, z.walkT, {
      size: z.size, bob: bob, alpha: alpha, step: step
    });

    // 受击白闪
    if (z.flash > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, z.flash * 4);
      var w = Sprites.white(sprite, step);
      var h = Math.round(z.size), ww = Math.round(w.w * (z.size / w.h));
      ctx.drawImage(z.dir < 0 ? w.left : w.right,
        G.snapPixel(z.x - ww / 2), G.snapPixel(z.y + z.size * 0.34 - h + bob), ww, h);
      ctx.restore();
    }

    // 血条（精英/BOSS/受伤后短暂显示）
    if (z.hp < z.hpMax && !z.isBoss) {
      var bw = Math.max(14, z.r * 2.4), bh = 2;
      var bx = Math.round(z.x - bw / 2), by = Math.round(z.y - z.size * 0.72);
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
      ctx.fillStyle = z.elite ? C.gold : '#c8404d';
      ctx.fillRect(bx, by, Math.max(0, bw * (z.hp / z.hpMax)), bh);
    }
  };

  /* ============================================================ 弹体池 ==== */

  var Bullets = {
    list: [],
    pool: [],

    reset: function () { Bullets.list.length = 0; },

    /** 玩家的音符（祥子）/ 近战冲击波（爱音）不算这里 */
    spawn: function (x, y, vx, vy, dmg, opt) {
      opt = opt || {};
      var b = Bullets.pool.pop() || {};
      b.x = x; b.y = y; b.vx = vx; b.vy = vy;
      b.dmg = dmg;
      b.r = opt.r || 4;
      b.life = opt.life || 1.6;
      b.pierce = opt.pierce || 0;
      b.hitList = [];
      b.giftHits=null;b.erase=b.third=false;b.invite=null;b.lock = b.leaf = b.slot = null; b.lockId = b.bounces = 0;
      b.towerInk = null; b.towerRank = null; b.closing = null; b.track = 0;
      b.friendly = opt.friendly !== false;
      b.attacker = b.friendly && G.game?.run?.tower?.floor?.i===0 ? G.game.run.charId : null;
      b.kind = opt.kind || 'note';
      b.sprite = opt.sprite || '__noteSakiko';
      b.owner = opt.owner || null;      // 敌方弹体记录发射者，避免自伤
      b.spin = opt.spin || 0;
      b.phrase = opt.phrase || 0;
      b.voice = opt.voice || 0;
      b.light = opt.light || null;
      b.homing = opt.homing || 0;      // >0 表示追踪半径（像素）
      b.turn = opt.turn || 6;          // 每秒最大转向弧度
      b.trail = [];
      Bullets.list.push(b);
      return b;
    },

    spawnEnemy: function (x, y, vx, vy, dmg, owner) {
      return Bullets.spawn(x, y, vx, vy, dmg, {
        friendly: false, sprite: '__note', r: 5, kind: 'guard-pulse', life: 2.4, owner: owner
      });
    },

    update: function (b, run, dt) {
      if(!b.friendly&&G.Support.active(run,4))return;
      if (run.finale) dt *= G.Finale.timeScale(run, b);
      b.life -= dt;
      if(b.lock)G.Instruments.steer(b);
      if(b.erase)for(const e of Bullets.list){
        if(!e.friendly&&e.life>0&&G.dist2(b.x,b.y,e.x,e.y)<16*16){e.life=0;G.Fx2.spark(e.x,e.y,G.C.pink,4);}
      }
      if(b.track > 0){
        b.track -= dt;
        var angle = G.angleTo(b.x,b.y,Player.x,Player.y-12);
        b.vx=G.lerp(b.vx,155*Math.cos(angle),dt*4); b.vy=G.lerp(b.vy,155*Math.sin(angle),dt*4);
      }

      // 音符轻微追踪最近的目标：既有人设味（琴音追着人跑），
      // 也顺手解决"远程在 100px 外命中率只有三成"的手感问题。
      if (b.friendly && b.kind === 'note' && b.homing) {
        var tgt = null, td = b.homing * b.homing;
        for (var hi = 0; hi < Zombies.list.length; hi++) {
          var hz = Zombies.list[hi];
          if (hz.dead) continue;
          var hd = G.dist2(b.x, b.y, hz.x, hz.y);
          if (hd < td) { td = hd; tgt = hz; }
        }
        if (tgt) {
          var aimY = b.towerRank===7 ? tgt.y-tgt.size*.3 : tgt.y;
          var want = Math.atan2(aimY - b.y, tgt.x - b.x);
          var cur = Math.atan2(b.vy, b.vx);
          var diff = want - cur;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          var maxTurn = (b.turn || 6) * dt;
          if (diff > maxTurn) diff = maxTurn;
          else if (diff < -maxTurn) diff = -maxTurn;
          var na = cur + diff;
          var sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
          b.vx = Math.cos(na) * sp;
          b.vy = Math.sin(na) * sp;
        }
      }

      // 上一帧位置用来做"扫掠命中"：速度快时不能只看当前点，否则会穿过去打空
      var px = b.x, py = b.y;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.kind === 'note' && b.vx !== 0) {
        // 音符上下轻微漂浮，看着更"音乐"
        b.y += Math.sin(run.time * 14 + b.x * 0.05) * 12 * dt;
      }
      if (b.life <= 0 || World.solidAt(b.x, b.y)) {
        b.life = 0;
        G.Fx2.burst(b.x, b.y, b.friendly ? C.sakiko : b.kind === 'kasumi-star' ? KASUMI_GOLD : GUARD_PULSE_COLOR, 4, 60);
        return;
      }
      if (b.friendly) {
        // 命中保镖（线段近似：把上一帧到这一帧的位移采 3 个点判定）
        var list = Zombies.list;
        var segs = 3;
        for (var s = 1; s <= segs && b.life > 0; s++) {
          var sx = px + (b.x - px) * (s / segs);
          var sy = py + (b.y - py) * (s / segs);
          for (var i = 0; i < list.length; i++) {
            var z = list[i];
            if (z.dead) continue;
            if (b.kind==='star-note' && b.lock && z!==b.lock) continue;
            if (b.hitList.indexOf(z) >= 0) continue;
            var rr = z.r + b.r;
            if (G.dist2(sx, sy, z.x, z.y - z.size * 0.3) < rr * rr) {
              // 同一礼盒的散射弹最多两枚直击同一目标，剩余彩球继续向外飞。
              if(b.giftHits){
                var count=b.giftHits.get(z.spawnId)||0;
                if(count>=2)continue;
                b.giftHits.set(z.spawnId,count+1);
              }
              var damage = b.kind === 'riff' ? Zombies.damage(z,b.dmg,run,false,'riff') : Zombies.damage(z,b.dmg,run,true,b.attacker);
              // 同一拍发出的多枚音弹共享收拍合声，首个有效命中结算一次。
              if (damage > 0 && b.closing?.heal && !run.ended) {
                run.hp = Math.min(run.stats.hpMax,run.hp + b.closing.heal);
                b.closing.heal = 0;
              }
              if (damage > 0 && b.kind === 'note') {
                // 「休止符」会一起提高减速力度与时长
                z.slow = Math.max(z.slow, Math.min(0.78, 0.3 + (run.stats.slow || 0)));
                z.slowT = Math.max(z.slowT, 0.7 + (run.stats.slowT || 0));
              }
              b.hitList.push(z);
              if(b.kind==="key-echo")b.lock=null;
              if (damage>0 && run.tower && b.towerRank!=null && b.slot!=null) G.Instruments.bulletHit(run,b,z);
              /* 「共鸣箱」：还能继续穿透时，下一段伤害更高（跟穿透流联动：穿透越多收益越大） */
              if (run.stats.resonanceBox && b.hitList.length <= b.pierce) {
                b.dmg *= (1 + 0.15 * run.stats.resonanceBox);
              }
              fx.addShake(0.5);
              if (b.hitList.length > b.pierce) { b.life = 0; break; }
            }
          }
        }
      } else {
        var rr2 = Player.r + b.r;
        if (!Player.dead && G.dist2(b.x, b.y, Player.x, Player.y - 12) < rr2 * rr2) {
          Player.hurt(run, b.dmg);
          b.life = 0;
          G.Fx2.burst(b.x, b.y, b.kind === 'kasumi-star' ? KASUMI_GOLD : GUARD_PULSE_COLOR, 6, 70);
        }
      }
    },

    draw: function (ctx, b, run) {
      if (b.kind==="key-echo"||b.kind==="chord-blade")return G.Signature.projectile(ctx,b);
      if (b.towerInk) return G.TowerArt.shot(ctx,b);
      if (b.kind === 'kasumi-star') {
        ctx.save();
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(255,164,192,0.55)';
        ctx.beginPath();
        ctx.moveTo(b.x - b.vx * 0.085, b.y - b.vy * 0.085);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        starPath(ctx, b.x, b.y, b.r + 3, Math.atan2(b.vy, b.vx) + b.life * 5);
        ctx.fillStyle = KASUMI_GOLD;
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = '#fff5d8';
        ctx.stroke();
        ctx.restore();
        return;
      }
      if (b.kind === 'guard-pulse') {
        ctx.save();
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = GUARD_PULSE_COLOR;
        ctx.beginPath();
        ctx.arc(Math.round(b.x), Math.round(b.y), b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff0c5';
        ctx.fillRect(Math.round(b.x - 1), Math.round(b.y - 1), 2, 2);
        ctx.restore();
        return;
      }
      if (b.phrase) { G.Acts.note(ctx,b); return; }
      // 音符：背后拖一条淡色尾迹
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = b.sprite === '__noteAnon' ? C.pink : C.sakiko;
      ctx.fillRect(Math.round(b.x - b.vx * 0.02 - 3), Math.round(b.y - b.vy * 0.02 - 3), 6, 6);
      ctx.globalAlpha = 1;
      Sprites.drawSmall(ctx, b.sprite, b.x, b.y, 1.6);
      ctx.restore();
    }
  };

  /* ====================================================== 掉落：经验/金币 == */

  var Pickups = {
    orbs: [],
    coins: [],

    reset: function () { Pickups.orbs.length = 0; Pickups.coins.length = 0; },

    spawnOrb: function (x, y, value) {
      Pickups.orbs.push({ x: x, y: y, vx: rnd(-40, 40), vy: rnd(-40, 40), v: value, t: 0, life: 26 });
    },

    spawnCoin: function (x, y, value) {
      Pickups.coins.push({ x: x, y: y, vx: rnd(-60, 60), vy: rnd(-60, 60), v: value, t: 0, life: 30, bob: rnd(0, 6) });
    },

    update: function (run, dt) {
      var p = Player;
      var pickR = 78 * run.stats.pickMul * (run.tower?.support?.i===5?1.6:1);
      var i, o, dx, dy, d;
      var keep = [];

      for (i = 0; i < Pickups.orbs.length; i++) {
        o = Pickups.orbs[i];
        o.t += dt; o.life -= dt;
        dx = p.x - o.x; dy = p.y - o.y; d = Math.sqrt(dx * dx + dy * dy) || 1;
        if (o.t < 0.35) {
          o.x += o.vx * dt; o.y += o.vy * dt;
          o.vx *= (1 - dt * 4); o.vy *= (1 - dt * 4);
        } else if (d < pickR) {
          var pull = 240 * (1 - d / pickR) + 60;
          o.x += (dx / d) * pull * dt;
          o.y += (dy / d) * pull * dt;
        }
        if (d < 14) {
          G.Riffs.emit(run,'orb',o);
          run.gainXp(o.v);
          // 「掌声回血」：每个经验球回一点血（层数 × 1.5）
          if (run.stats.clap) run.hp = Math.min(run.stats.hpMax, run.hp + run.stats.clap * 1.5);
          G.Sfx.orb();
          continue;
        }
        if (o.life > 0) keep.push(o);
      }
      Pickups.orbs = keep;

      keep = [];
      for (i = 0; i < Pickups.coins.length; i++) {
        o = Pickups.coins[i];
        o.t += dt; o.life -= dt;
        o.bob += dt * 6;
        dx = p.x - o.x; dy = p.y - o.y; d = Math.sqrt(dx * dx + dy * dy) || 1;
        if (o.t < 0.4) {
          o.x += o.vx * dt; o.y += o.vy * dt;
          o.vx *= (1 - dt * 5); o.vy *= (1 - dt * 5);
          if (World.solidAt(o.x, o.y)) { o.vx *= -0.5; o.vy *= -0.5; o.x -= o.vx * dt * 2; o.y -= o.vy * dt * 2; }
        } else if (d < pickR * 0.85) {
          var pull2 = 210 * (1 - d / (pickR * 0.85)) + 40;
          o.x += (dx / d) * pull2 * dt;
          o.y += (dy / d) * pull2 * dt;
        }
        if (d < 14) {
          G.Riffs.emit(run,'coin',o);
          run.gainCoin(o.v);
          G.Sfx.coin();
          continue;
        }
        if (o.life > 0) keep.push(o);
      }
      Pickups.coins = keep;
    },

    draw: function (ctx, run, view) {
      var i, o;
      for (i = 0; i < Pickups.orbs.length; i++) {
        o = Pickups.orbs[i];
        if (view && !view.contains(o.x, o.y, 10)) continue;
        if (o.life < 4 && Math.floor(o.life * 8) % 2 === 0) continue;
        var s = 1.6 + Math.sin((run.time + o.t) * 5) * 0.12;
        ctx.save();
        ctx.globalAlpha = 0.3;
        ctx.fillStyle = C.xp;
        ctx.beginPath();
        ctx.arc(o.x, o.y, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        Sprites.drawSmall(ctx, '__xp', o.x, o.y, s);
      }
      for (i = 0; i < Pickups.coins.length; i++) {
        o = Pickups.coins[i];
        if (view && !view.contains(o.x, o.y, 12)) continue;
        if (o.life < 4 && Math.floor(o.life * 8) % 2 === 0) continue;
        var yy = o.y + Math.sin(o.bob) * 1.5;
        Sprites.drawSmall(ctx, '__coin', o.x, yy, 1.8);
      }
    }
  };

  /* ================================================= 粒子 / 飘字 / 污渍 === */

  var Fx2 = {
    parts: [],
    floats: [],
    arcs: [],
    decals: [],

    reset: function () {
      Fx2.parts.length = 0;
      Fx2.floats.length = 0;
      Fx2.arcs.length = 0;
      Fx2.decals.length = 0;
    },

    burst: function (x, y, color, n, speed) {
      for (var i = 0; i < n; i++) {
        var a = rnd(0, Math.PI * 2), s = rnd(speed * 0.3, speed);
        Fx2.parts.push({
          x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20,
          life: rnd(0.25, 0.6), max: 0.6, color: color, size: rndInt(1, 3), grav: 1
        });
      }
    },

    spark: function (x, y, color, n) {
      for (var i = 0; i < n; i++) {
        var a = rnd(-Math.PI, 0), s = rnd(60, 190);
        Fx2.parts.push({
          x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
          life: rnd(0.12, 0.3), max: 0.3, color: color, size: rndInt(1, 2), grav: 0.4
        });
      }
    },

    blood: function (x, y, n) {
      for (var i = 0; i < n; i++) {
        var a = rnd(0, Math.PI * 2), r = rnd(2, 16);
        Fx2.decals.push({
          x: x + Math.cos(a) * r, y: y + Math.sin(a) * r,
          r: rnd(1.6, 4.4), a: rnd(0.25, 0.55), life: rnd(14, 30), max: 30
        });
      }
      if (Fx2.decals.length > 420) Fx2.decals.splice(0, Fx2.decals.length - 420);
    },

    float: function (x, y, text, color, life, big) {
      Fx2.floats.push({
        x: x, y: y, text: text, color: color || C.white,
        life: life || 0.7, max: life || 0.7, big: !!big, vy: big ? -46 : -34,
        margin: Math.max(18, String(text).length * (big ? 9 : 7) + 3)
      });
    },

    arc: function (x, y, ang, range, arc, color, life, dirMul) {
      Fx2.arcs.push({
        x: x, y: y, ang: ang, range: range, arc: arc,
        color: color, life: life, max: life, dirMul: dirMul || 1
      });
    },

    update: function (dt) {
      var i, p, keep = 0;
      for (i = 0; i < Fx2.parts.length; i++) {
        p = Fx2.parts[i];
        p.life -= dt;
        if (p.life <= 0) continue;
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.vy += 260 * p.grav * dt;
        p.vx *= (1 - dt * 2.2);
        Fx2.parts[keep++] = p;
      }
      Fx2.parts.length = keep;

      keep = 0;
      for (i = 0; i < Fx2.floats.length; i++) {
        p = Fx2.floats[i];
        p.life -= dt;
        if (p.life <= 0) continue;
        p.y += p.vy * dt;
        p.vy *= (1 - dt * 1.6);
        Fx2.floats[keep++] = p;
      }
      Fx2.floats.length = keep;

      keep = 0;
      for (i = 0; i < Fx2.arcs.length; i++) {
        p = Fx2.arcs[i];
        p.life -= dt;
        if (p.life > 0) Fx2.arcs[keep++] = p;
      }
      Fx2.arcs.length = keep;

      keep = 0;
      for (i = 0; i < Fx2.decals.length; i++) {
        p = Fx2.decals[i];
        p.life -= dt;
        if (p.life > 0) Fx2.decals[keep++] = p;
      }
      Fx2.decals.length = keep;
    },

    drawDecals: function (ctx, view) {
      var i, p;
      for (i = 0; i < Fx2.decals.length; i++) {
        p = Fx2.decals[i];
        if (view && !view.contains(p.x, p.y, p.r + 1)) continue;
        ctx.save();
        ctx.globalAlpha = p.a * Math.min(1, p.life / 4);
        ctx.fillStyle = '#5e1119';
        ctx.beginPath();
        ctx.arc(Math.round(p.x), Math.round(p.y), p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    },

    drawParts: function (ctx, view) {
      var i, p;
      for (i = 0; i < Fx2.parts.length; i++) {
        p = Fx2.parts[i];
        if (view && !view.contains(p.x, p.y, p.size + 1)) continue;
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.max));
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      }
      ctx.globalAlpha = 1;
    },

    drawArcs: function (ctx, view) {
      var i, a;
      for (i = 0; i < Fx2.arcs.length; i++) {
        a = Fx2.arcs[i];
        var t = 1 - a.life / a.max;
        var radius = a.range * (0.75 + t * 0.3);
        if (view && !view.contains(a.x, a.y, radius + 3)) continue;
        if (a.beat) { G.Acts.drawSweep(ctx,a,t); continue; }
        ctx.save();
        ctx.globalAlpha = 0.55 * (1 - t);
        ctx.strokeStyle = a.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        var base = a.dirMul > 0 ? a.ang - a.arc / 2 : a.ang + a.arc / 2;
        ctx.arc(a.x, a.y, radius, base, base + a.arc * a.dirMul, a.dirMul < 0);
        ctx.stroke();
        ctx.globalAlpha = 0.9 * (1 - t);
        ctx.lineWidth = 1;
        ctx.strokeStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(a.x, a.y, radius + 2, base, base + a.arc * a.dirMul, a.dirMul < 0);
        ctx.stroke();
        ctx.restore();
      }
    },

    drawFloats: function (ctx, view) {
      var i, p;
      ctx.textAlign = 'center';
      for (i = 0; i < Fx2.floats.length; i++) {
        p = Fx2.floats[i];
        if (view && !view.contains(p.x, p.y, p.margin)) continue;
        var a = Math.min(1, p.life / (p.max * 0.6));
        ctx.save();
        ctx.globalAlpha = a;
        ctx.font = (p.big ? 'bold 16px ' : 'bold 11px ') + '"JetBrains Mono","Microsoft YaHei",monospace';
        ctx.fillStyle = '#000';
        ctx.fillText(p.text, Math.round(p.x) + 1, Math.round(p.y) + 1);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, Math.round(p.x), Math.round(p.y));
        ctx.restore();
      }
      ctx.textAlign = 'left';
      ctx.globalAlpha = 1;
    }
  };

  /* ========================================================= 血量唯一真相源 ====
     2026-10-13 修：主人反馈「受到伤害的判断没问题，但生命值条不会掉」。

     病根与 2026-10-09 那次「护盾形同虚设」是同一个：**同一个概念存了两份变量**。
       · HUD 的血条宽度与「xx / xx」数字读的是 `run.hp`（50-ui.js）
       · 而 Player.hurt 扣的却是 Player 自己那份 `hp`（初始化写死 100）
     两份从不同步，于是被咬了：
       · 血条一动不动、数字不变（看着像没掉血，其实是"你掉的那份没人看"）；
       · 死亡判定用的是 Player.hp，玩家会在血条满格的状态下突然倒下；
       · 更要命的是角色血量（爱音 158 / 祥子 132）、升级卡「体力训练」、商店治疗、
         复活回血、吸血与回血，全都写在 run.hp 上 → 对"真实血量"完全无效。
         也就是说爱音那次「血量 130→158」的加强，从来没落到过她身上（实际一直是 100）。

     修法：让 `Player.hp` 变成 `run.hp` 的访问器（读写都转发）。
       · 旧代码 `Player.hp -= dmg` / `Player.hp <= 0` 一行都不用改，语义自动正确；
       · dev/ 下的探针（smoke / balance / shot）里读 `G.Player.hp` 的断言继续有效；
       · 结构上不可能再分叉：血量只有 run.hp 一份。
     兜底：run 还没造出来时（纯数值自检）用一个内部值顶着，不会抛错。 */

  var _hpRun = null;        // 最近一次参与结算的 run（Player.hurt 里登记）
  var _hpFallback = 100;    // 没有 run 可转发时的兜底值

  function _activeRun() {
    return _hpRun || (G.game && G.game.run) || null;
  }

  Object.defineProperty(Player, 'hp', {
    enumerable: true,
    configurable: true,
    get: function () {
      var r = _activeRun();
      return r ? r.hp : _hpFallback;
    },
    set: function (v) {
      var r = _activeRun();
      if (r) r.hp = v; else _hpFallback = v;
    }
  });

  G.Player = Player;
  G.Zombies = Zombies;
  G.Bullets = Bullets;
  G.Pickups = Pickups;
  G.Fx2 = Fx2;
})();
