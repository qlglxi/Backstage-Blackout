/* =============================================================================
 * 40-run.js —— 一局游戏的全部逻辑
 *   波次调度 / 难度曲线 / 自动攻击 / 技能 / 升级三选一 / 中场商店 / 结算
 * ========================================================================== */
(function () {
  var G = window.G;
  if (!G) throw new Error('40-run.js 必须在 00-core.js 之后加载');

  var C = G.C, CFG = G.CFG, World = G.World, fx = G.fx;
  var Player = G.Player, Zombies = G.Zombies, Bullets = G.Bullets, Pickups = G.Pickups, Fx2 = G.Fx2;
  var clamp = G.clamp, rnd = G.rnd, rndInt = G.rndInt, dist = G.dist, pick = G.pick, chance = G.chance;
  var relayOmissions = ['magnet', 'coin', 'doublexp', 'stageGift', 'clap'];

  /** 离 (x,y) 最近的活保镖（超出 maxD 返回 null）——「支援乐手」用 */
  function nearestZombie(x, y, maxD) {
    var best = null, bd = maxD * maxD;
    for (var i = 0; i < Zombies.list.length; i++) {
      var z = Zombies.list[i];
      if (z.dead) continue;
      var dx = z.x - x, dy = z.y - y;
      var d2 = dx * dx + dy * dy;
      if (d2 < bd) { bd = d2; best = z; }
    }
    return best;
  }

  function Run() {
    this.drawActors = [];
    this.view = {
      ready: false, left: 0, top: 0, right: 0, bottom: 0,
      contains: function (x, y, margin) {
        return x + margin >= this.left && x - margin <= this.right &&
          y + margin >= this.top && y - margin <= this.bottom;
      }
    };
    this.reset('sakiko');
  }

  /* ------------------------------------------------------------ 生命周期 */

  Run.prototype.reset = function (charId, relay, encore, tower) {
    this.tutorial = null;
    this.portraitId = null;
    this.banter = null;
    this.tower = tower || null;
    this.zoom=CFG.ZOOM;this.vw=CFG.VW;this.vh=CFG.VH;
    var Save = G.Save;
    var saved = Save.data || Save.load();
    var meta = relay || encore ? Save.defaults() : saved;

    this.time = 0;
    this.wave = 0;
    this.bestWaveAtStart = meta.bestWave;
    this.phase = 'intro';        // intro | rest | wave | shop | levelup | dead
    this.phaseT = 1.2;
    this.charId = charId || 'sakiko';
    this.practice = null;
    this.practiceWon = false;
    this.relay = relay || null;
    this.encore = null;
    this.bossLooks = relay ? relay.looks : G.BossCatalog.slots(saved.bossLooks);
    this.bossKits = relay ? relay.kits : G.BossCatalog.kits(saved.bossKits);
    this.bossLooks.forEach(function (id) { G.Sprites.preloadBoss(G.BossCatalog.lookup(id)); });
    Object.keys(G.WAVES.bossEncounters).forEach(function (wave) {
      G.Sprites.preloadBoss(G.BossCatalog.lookup(G.WAVES.bossEncounters[wave].look));
    });
    this.kills = 0;
    this.coins = 0;
    this.coinsEarned = 0;
    this.killsSinceDrop = 0;
    this.hurtStreak = 0;
    this.hurtStreakT = 0;
    this.deathWall = null;      // 记录触发受伤连续次数的计时

    this.level = 1 + (meta.unlocked && meta.unlocked.m_lv || 0);
    this.xp = 0;
    this.pendingLevels = 0;
    this.cards = null;
    this.cardHover = 0;

    this.bossAlive = null;
    this.bossIntroT = 0;

    this.toast = null;
    this.toastT = 0;
    this.toastColor = C.text;
    this.resumePhase = 'wave';
    this.captionT = 0;
    this.caption = null;
    this.lineFlags = {};
    this.revivesLeft = (meta.unlocked && meta.unlocked.m_revive || 0);

    this.swapCd = 0;
    this.stageSkillCd = 0;
    this.stageCast = null;
    this.finale = null;
    this.kasumiHold = null;
    this.auraT = 0;
    this.pulseT = 0;      // 音波脉冲计时
    this.shieldT = 0;     // 舞台护盾计时
    this.droneT = 0;      // 支援乐手计时
    this.encoreT = 0;     // 余韵（技能后攻速）剩余时间
    this.grooveStacks = 0;  // 「节奏积累」当前层数
    this.grooveHits = 0;    // 「节奏积累」距离下一层还差几次命中
    this.nextHitMul = 1;    // 「安可加演」留给下一次攻击的伤害倍率
    this.rageStacks = 0;    // 「狂暴之刃（羊刀）」当前层数
    this.rageT = 0;         // 「狂暴之刃」距离"停手清零"还剩几秒

    // ---- 本局属性（基础 + 永久强化 + 局内加成）----
    var base = G.CHARS[this.charId];
    this.stats = {
      hpMax: base.hpMax,
      speedMul: 1,
      dmgMul: 1,
      cdMul: 1,
      rangeMul: 1,
      knockMul: 1,
      crit: base.crit,
      critMul: 1.8,
      swapCdMul: 1,
      swapWard: 0,
      armourBeat: 0,
      bossDmg: 0,
      skillSlow: 0,
      stageCdMul: 1,
      stageDamage: 0,
      extraStageBeats: 0,
      stageSwapRefund: 0,
      stageShield: 0,
      guitarStageRange: 0,
      keysStageSlow: 0,
      stageFinalHeal: 0,
      shieldDmg: 0,
      pickMul: 1,
      coinMul: 1,
      xpMul: 1,
      dmgTakenMul: 1,
      cdSkillMul: 1,
      multi: 0,
      pierce: base.pierce,
      lifesteal: 0,
      regen: 0,
      startLevel: 0,
      revive: 0,
      // ---- 2026-10-09 新强化用到的字段（一律给默认值，卡片 apply 才不会累出 NaN）----
      arcMul: 1,          // 爱音横扫弧度倍率
      skillDmgMul: 1,     // 技能伤害倍率
      skillCount: 0,      // 祥子技能额外音符数
      execute: 0,         // 「终曲」对残血敌人的加伤
      deathBlast: 0,      // 「余音绕梁」击杀爆炸伤害
      pulse: 0,           // 「音波脉冲」层数
      slow: 0,            // 「休止符」额外减速
      slowT: 0,           // 「休止符」额外减速时长
      extraCard: 0,       // 升级时多几张候选卡
      swapBlast: 0,       // 「双人协奏」换人音爆层数
      shieldGen: 0,       // 「舞台护盾」回盾层数
      // ---- 2026-10-13 新一批升级卡用到的字段（同样一律给默认值）----
      burn: 0,            // 「爆音」点燃层数（跳伤与时长都按它算）
      chain: 0,           // 「音爆回响」溅射目标数
      dodge: 0,           // 「滑步闪避」闪避概率
      critBlast: 0,       // 「爆裂和弦」暴击爆炸伤害
      slowAmp: 0,         // 「安魂曲」对被减速敌人的加伤
      encore: 0,          // 「余韵」技能后攻速层数
      drone: 0,           // 「支援乐手」每轮自动音符数
      laststand: 0,       // 「背水一战」残血加伤
      clap: 0,            // 「掌声回血」拾取经验回血层数
      stun: 0,            // 「定音鼓」定身层数
      wall: 0,            // 「音墙」横扫命中加护盾层数（爱音专属）
      overtone: 0,        // 「泛音列」音符伤害层数（祥子专属）
      // ---- 2026-10-13 第二批「联动卡」用到的字段 ----
      resonance: 0,       // 「共鸣」定时/持续效果强度层数
      ensemble: 0,        // 「协奏」按定时类卡层数换攻速
      thermal: 0,         // 「冰火两重天」双状态加伤
      ignite: 0,          // 「引燃」减速敌人必被点燃的层数
      spread: 0,          // 「连锁反应」死亡传火只数
      detonate: 0,        // 「爆音回响」燃烧致死爆炸伤害
      echoCast: 0,        // 「回响」技能刷新定时效果
      shieldBurst: 0,     // 「护盾爆发」挡伤回敬倍率
      groove: 0,          // 「节奏积累」层数上限倍率
      encorePlus: 0,      // 「安可加演」换人重置技能 + 下次攻击加成
      resonanceBox: 0,    // 「共鸣箱」穿透增伤层数
      stageGift: 0,       // 「舞台馈赠」商店白送层数
      rageblade: 0        // 「狂暴之刃（羊刀）」层数上限倍率（爱音专属）
    };
    // 永久强化逐条套用
    for (var i = 0; i < G.META.length; i++) {
      var m = G.META[i];
      var lv = (meta.unlocked && meta.unlocked[m.id]) || 0;
      if (lv > 0) m.apply(this.stats, lv);
    }
    // 两个角色共用一套属性成长，但"角色专属"卡片只影响对应角色的武器
    this.upgradeStacks = {};
    this.cardSources = { inherited: {}, gift: {}, shop: {} };
    this.riffs = null;
    this.rental = null;
    var deck = relay || encore || !G.Pools ? null : G.Pools.active();
    this.cardPool = deck && deck.key !== 'all' ? {name:deck.name,ids:new Set(deck.ids)} : null;
    this.picks = 0;
    this.waveLost = 0;
    this.lastEntrance = 0;

    this.hp = this.stats.hpMax;
    this.shield = 0;
    this.skillCd = 0;
    this.skillReady = true;
    this.weaponCd = 0;
    G.Acts.reset(this);
    this.musicScene = relay || encore ? null : G.Music.create(saved.setlist);

    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.waveTotal = 0;

    this.shopOffer = null;
    this.shopCursor = 0;
    this.shopT = 0;

    this.cam = { x: 0, y: 0 };
    this.view.ready = false;
    this.endStats = null;

    // 世界与实体复位
    World.reset();
    Zombies.reset();
    Bullets.reset();
    Pickups.reset();
    Fx2.reset();
    if (G.Flow) { G.Flow.ok = false; G.Flow._px = -9999; G.Flow._py = -9999; G.Flow._t = 1; }
    if (this.tower) G.TowerArt.layout(this.tower.floor);
    var start = this.tower ? {x:37.5*CFG.TILE,y:25.5*CFG.TILE} : World.findSpawn(CFG.ARENA_W / 2, 25.6 * CFG.TILE, 0, 35);
    Player.reset(start.x, start.y);
    if(this.tower){
      this.tower.field=G.Field.create(this.tower.floor.i);
      this.tower.report={time:0,total:0,trap:0,trapKills:0,bossHits:0,lost:0,trapLost:0,shield:0};
    }
    this.cam.x = Player.x - this.vw / 2;
    this.cam.y = Player.y - this.vh / 2;

    fx.shake = 0;
    fx.hitStop = 0;
    fx.flash = 0.6;
    fx.flashColor = '#FF8899';

    if (encore) G.Encore.start(this);
    else this.say('start');
  };

  Run.prototype.char = function () { return G.CHARS[this.charId]; };
  Run.prototype.other = function () {
    if (this.tower) return G.CHARS[this.tower.team.find(id => id !== this.charId)];
    return G.CHARS[this.charId === 'anon' ? 'sakiko' : 'anon'];
  };

  /* -------------------------------------------------------------- 对白 ---- */

  Run.prototype.say = function (key) {
    if (this.tower) return;
    var arr = G.LINES[key];
    if (!arr || !arr.length) return;
    this.caption = pick(arr);
    this.captionT = 3.2;
  };

  /** 同一句台词在一次游戏里不要刷屏 */
  Run.prototype.emitLine = function (key, prob) {
    if (this.lineFlags[key]) return;
    if (!chance(prob === undefined ? 0.5 : prob)) return;
    this.lineFlags[key] = true;
    this.say(key);
  };

  /* ----------------------------------------------------------- 经验/金币 -- */

  Run.prototype.gainXp = function (v) {
    if (this.practice) return;
    this.xp += v * this.stats.xpMul;
    var need = G.xpToNext(this.level);
    while (this.xp >= need) {
      this.xp -= need;
      this.level++;
      this.pendingLevels++;
      need = G.xpToNext(this.level);
      fx.addFlash(0.25, '#8ce08c');
      G.Sfx.levelup();
    }
    if (this.pendingLevels > 0 && this.phase !== 'levelup' && this.phase !== 'shop' && this.phase !== 'dead') {
      this.openLevelUp();
    }
  };

  Run.prototype.gainCoin = function (v) {
    if (this.practice) return 0;
    var got = Math.max(1, Math.round(v * this.stats.coinMul));
    this.coins += got;
    this.coinsEarned += got;
  };

  /* --------------------------------------------------------- 升级三选一 --- */

  Run.prototype.openLevelUp = function () {
    var self = this;
    // 抽 N 张不重复的、未叠满的卡（「精选歌单」会把 N 变成 4）
    var want = 3 + (this.stats.extraCard || 0);
    var pool = (this.tower ? G.Tower.cards(this) : G.UPGRADES).filter(function (u) {
      if (self.cardPool && !self.cardPool.ids.has(u.id)) return false;
      if (u.mode === 'normal' && (self.relay || self.encore)) return false;
      if (self.relay && (u.mode === 'crowd' || u.event === 'orb' || u.event === 'kill')) return false;
      if (self.relay && relayOmissions.indexOf(u.id) >= 0) return false;
      if (self.encore && (u.id === 'stageGift' || u.id === 'coin')) return false;
      if (u.charOnly && u.char !== self.charId) return false;
      var st = self.upgradeStacks[u.id] || 0;
      if (u.max && st >= u.max) return false;
      return true;
    });
    // 全是有层数上限的卡也可以组牌。真正抽空后跳过本次选卡，不塞入池外卡。
    if (!pool.length && this.cardPool) {
      this.pendingLevels = 0;
      if (this.phase === 'levelup') this.phase = this.resumePhase || 'wave';
      this.cards = null;
      this.toastMsg('本角色的卡组已满级，换人后可抽取其专属卡。', C.gold);
      return;
    }
    var chosen = [];
    if (this.tower) {
      var reserved = G.Signature.reserve(this,pool);
      if(reserved>=0)chosen.push(pool.splice(reserved,1)[0]);
    }
    // 前两格各从基础卡、机制卡中抽一次。某一组抽空时回退到完整候选池。
    while (chosen.length < want && pool.length) {
      var group = chosen.length < 2 ? chosen.length === 1 : null;
      var guaranteed = chosen.length === 2 && (self.picks+1)%5 === 0 &&
        !chosen.some(function (u) { return u.rarity === 'legendary'; }) &&
        pool.some(function (u) { return u.rarity === 'legendary'; });
      if (group !== null && !pool.some(function (u) { return !!u.event === group; })) group = null;
      var weights = pool.map(function (u) {
        if (guaranteed) return u.rarity === 'legendary' ? 1 : 0;
        return group === null || !!u.event === group ? Math.max(1, Math.round(u.weight || 50)) : 0;
      });
      var total = weights.reduce(function (sum, weight) { return sum + weight; }, 0);
      var remainder = Math.floor(Math.random() * total);
      var index = 0;
      while (remainder >= weights[index]) remainder -= weights[index++];
      chosen.push(pool[index]);
      pool.splice(index, 1);
    }
    this.cards = chosen;
    this.cardHover = 0;
    // 记住升级前的阶段，选完卡片要还回去（否则波次推进会断掉）
    if (this.phase !== 'levelup') this.resumePhase = this.phase;
    this.phase = 'levelup';
    this.phaseT = 0;
  };

  Run.prototype.applyUpgrade = function (u) {
    this.picks++;
    u.apply(this);
    this.upgradeStacks[u.id] = (this.upgradeStacks[u.id] || 0) + 1;
    this.hp = Math.min(this.hp, this.stats.hpMax);
    this.pendingLevels--;
    Fx2.float(Player.x, Player.y - 30, u.name, C.gold, 1.1, true);
    fx.addFlash(0.18, '#f0c33c');
    G.Sfx.pick();
    if (this.pendingLevels > 0) this.openLevelUp();
    else this.phase = this.resumePhase || 'wave';
  };

  /** 回到主菜单/死亡时，别让定时器继续念台词 */
  Run.prototype.silence = function () { this.caption = null; this.captionT = 0; };

  Run.prototype.pickCard = function (i) {
    if (this.phase !== 'levelup' || !this.cards || !this.cards[i]) return;
    this.applyUpgrade(this.cards[i]);
  };

  /* --------------------------------------------------------- 换人 / 技能 -- */

  Run.prototype.swapChar = function () {
    if (this.finale || this.kasumiHold) return;
    if (this.swapCd > 0) { G.Sfx.deny(); G.el.ui.toast('换人冷却中（' + this.swapCd.toFixed(1) + 's）'); return; }
    if(this.tower){G.Instruments.cancelRecast(this);this.tower.motion=null;}
    var previous = this.char();
    this.charId = this.other().id;
    var current = this.char();
    this.stats.crit += current.crit - previous.crit;
    this.stats.pierce += current.pierce - previous.pierce;
    this.swapCd = 6 * this.stats.swapCdMul;
    this.stageSkillCd = Math.max(0, this.stageSkillCd - this.stats.stageSwapRefund);
    // 换成祥子时给一点护盾，换成爱音时回一点血：鼓励真的换着打
    if (this.charId === 'sakiko') this.shield += 18;
    else this.hp = Math.min(this.stats.hpMax, this.hp + 16);
    if (this.stats.swapWard > 0 && this.shield < 84) this.shield = Math.min(84, this.shield + this.stats.swapWard);
    // 「双人协奏」：换人来一发音爆，顺便回血（鼓励真的换着打）
    if (this.stats.swapBlast) {
      var sd = 70 * this.stats.swapBlast * this.stats.dmgMul;
      for (var si = 0; si < Zombies.list.length; si++) {
        var sz = Zombies.list[si];
        if (!sz.dead && dist(Player.x, Player.y, sz.x, sz.y) < 150) Zombies.damage(sz, sd, this);
      }
      Fx2.arc(Player.x, Player.y - 8, 0, 150, Math.PI * 2, this.char().color, 0.42, 1);
      this.hp = Math.min(this.stats.hpMax, this.hp + this.stats.hpMax * 0.12);
    }
    /* 「安可加演」：换人不只是换个武器 —— 技能立刻可用，而且下一击翻倍 */
    if (this.stats.encorePlus) {
      this.skillCd = 0;
      this.nextHitMul = 2.5;
    }
    /* 「狂暴之刃」是爱音的武器特性：换到祥子手里不保留 */
    if (this.charId === 'sakiko') { this.rageStacks = 0; this.rageT = 0; }
    Player.atkT = 0; Player.skillT = 0;
    G.Acts.reset(this);
    this.weaponCd = 0.18;
    fx.addFlash(0.3, this.char().color);
    Fx2.burst(Player.x, Player.y - 14, this.char().color, 18, 130);
    G.Sfx.swap();
    G.Riffs.emit(this,'swap',this.charId);
    if(this.tower)G.Support.event(this,'swap');
    this.say(this.charId === 'sakiko' ? 'swapToSakiko' : 'swapToAnon');
  };

  Run.prototype.castSkill = function () {
    if (this.finale?.blink || this.kasumiHold) return;
    var ch = this.char(), sk = ch.skill;
    if (this.skillCd > 0) { G.Sfx.deny(); return; }
    this.skillCd = sk.cd * this.stats.cdSkillMul;
    if(this.tower)G.Support.event(this,'q');
    G.Music.action(this);
    Player.skillT = sk.dur;
    Player.skillAngle = Player.renderAngle;
    var baseDmg = ch.dmg * this.stats.dmgMul * (this.stats.skillDmgMul || 1);

    if (ch.look) G.TowerCombat.skill(this,baseDmg);
    else if (sk.id === 'spin') {
      // 爱音：回旋斩
      var range = ch.range * this.stats.rangeMul * sk.rangeMul;
      var pull = (sk.radius || 0) * this.stats.rangeMul;   // 吸附半径：终于真的用上了
      var spinHit = false;
      var d = baseDmg * sk.dmgMul;
      for (var i = 0; i < Zombies.list.length; i++) {
        var z = Zombies.list[i];
        if (z.dead) continue;
        var dd = dist(Player.x, Player.y, z.x, z.y);
        if (dd < range + z.r) {
          // 先把保镖往身前拽一把（离得近就不拽，免得糊脸），再抡飞
          if (dd > 18) {
            var pa = G.angleTo(z.x, z.y, Player.x, Player.y);
            var step = Math.min(dd - 16, pull * 0.42);
            World.moveCircle(z, Math.cos(pa) * step, Math.sin(pa) * step, z.r * 0.6);
          }
          if(Zombies.damage(z, d, this)>0)spinHit=true;
          // 击退
          var a = G.angleTo(Player.x, Player.y, z.x, z.y);
          var kb = sk.knock * this.stats.knockMul * (1 - z.def.knockResist);
          World.moveCircle(z, Math.cos(a) * kb * 0.12, Math.sin(a) * kb * 0.12, z.r * 0.6);
        }
      }
      Fx2.arc(Player.x, Player.y - 8, 0, range, Math.PI * 2, C.pink, 0.45, 1);
      fx.addShake(5);
      Fx2.burst(Player.x, Player.y - 8, C.pink, 26, 220);
      G.Sfx.slashAnon();
      this.skillReady = false;
      this.emitLine('skillUnlock', 1);
    } else if (sk.id === 'storm') {
      // 祥子：全方位音符风暴
      var n = 12 + (this.stats.skillCount || 0);
      var speed = ch.bulletSpeed;
      var dmg2 = baseDmg * sk.dmgMul;
      for (var k = 0; k < n; k++) {
        var ang = (k / n) * Math.PI * 2;
        Bullets.spawn(Player.x + Math.cos(ang) * 10, Player.y - 12 + Math.sin(ang) * 10,
          Math.cos(ang) * speed * 0.82, Math.sin(ang) * speed * 0.82,
          dmg2, { sprite: '__noteSakiko', pierce: this.stats.pierce + 1, r: 5, life: 1.5, kind: 'note',
                  homing: 110, turn: 5 });
      }
      Fx2.arc(Player.x, Player.y - 8, 0, 46, Math.PI * 2, C.sakiko, 0.4, 1);
      fx.addShake(3);
      Fx2.burst(Player.x, Player.y - 8, C.sakiko, 20, 160);
      G.Sfx.shootSakiko();
      this.emitLine('skillUnlock', 1);
    }
    if(this.tower&&!ch.look)G.Signature.play(this,1,spinHit);
    // 「余韵」：技能放完 → 接下来 3.5 秒攻速加成（playerAttack 里读 encoreT）
    if (this.stats.encore) this.encoreT = 3.5;
    if (this.stats.skillSlow) {
      var radius = 112;
      for (var si = 0; si < Zombies.list.length; si++) {
        var target = Zombies.list[si];
        if (!target.dead && G.dist2(Player.x, Player.y, target.x, target.y) < radius * radius) {
          target.slow = Math.max(target.slow, 0.30);
          target.slowT = Math.max(target.slowT, this.stats.skillSlow);
        }
      }
      Fx2.arc(Player.x, Player.y, 0, radius, Math.PI * 2, '#8acde0', 0.4, 1);
    }
    /* 「回响」：技能把所有定时效果"催"一次 —— 把计时器清零，
       下一帧 Run.update 里的 `<= 0` 判定就会立刻触发（脉冲 / 乐手 / 护盾）。 */
    if (this.stats.echoCast) { this.pulseT = 0; this.droneT = 0; this.shieldT = 0; }
    G.Riffs.emit(this,'skill',Player);
  };

  /* ----------------------------------------------------------- 玩家攻击 --- */

  Run.prototype.castStageSkill = function () {
    if (this.finale?.blink || this.stageSkillCd > 0 || this.stageCast || this.ended || Player.dead || this.kasumiHold) return;
    var ch = this.char(), skill = ch.stageSkill;
    var aim = this.aimWorld();
    var dx = aim.x - Player.x, dy = aim.y - Player.y;
    var distance = Math.hypot(dx, dy);
    var x = Player.x, y = Player.y;
    var angle = distance > 0.01 ? Math.atan2(dy, dx) : Math.PI / 2 - Player.faceAngle;
    if (skill.placement) {
      for (var length = Math.min(distance, skill.placement); length > 0; length -= 6) {
        var tx = Player.x + Math.cos(angle) * length, ty = Player.y + Math.sin(angle) * length;
        if (!World.blocked(tx, ty, 6) && World.lineClear(Player.x, Player.y, tx, ty)) {
          x = tx; y = ty;
          break;
        }
      }
    }
    this.stageSkillCd = skill.cd * this.stats.stageCdMul;
    if(this.tower)G.Support.event(this,'e');
    G.Music.action(this);
    this.stageCast = {
      performer: ch.id, x: x, y: y, angle: angle, arc: skill.arc || Math.PI * 2, direction: !!skill.arc,
      range: skill.range * (skill.arc ? 1 + this.stats.guitarStageRange : 1),
      damage: ch.dmg * this.stats.dmgMul * skill.damage * (1 + this.stats.stageDamage),
      slow: skill.placement ? this.stats.keysStageSlow : 0,
      heal: this.stats.stageFinalHeal,
      color: ch.color, remaining: 3 + this.stats.extraStageBeats, after: 0.14, interval: skill.interval
    };
    if (this.stats.stageShield && this.shield < 100) this.shield = Math.min(100, this.shield + this.stats.stageShield);
    this.stageCast.beat = 0;
    if(ch.look)G.Instruments.onCast(this,ch,2,this.stageCast);
    else if(this.tower)G.Signature.play(this,2);
    G.Riffs.emit(this,'stage',this.stageCast);
    Player.face(Math.cos(angle), Math.sin(angle));
    G.Sfx.blip({ type: 'triangle', f0: skill.arc ? 294 : 523, dur: 0.1, gain: 0.12 });
  };

  Run.prototype.updateStageSkill = function (dt) {
    this.stageSkillCd = Math.max(0, this.stageSkillCd - dt);
    var cast = this.stageCast;
    if (!cast) return;
    cast.after -= dt;
    while (cast.after <= 0 && cast.remaining > 0 && !this.ended) {
      cast.after += cast.interval;
      cast.remaining--;
      cast.beat++;
      G.Riffs.emit(this,'beat',cast);
      if (cast.performer === this.charId && Player.skillT <= 0) {
        G.Acts.animate(cast.angle, cast.remaining ? 1 + (cast.beat-1)%2 : 3, 0.22, true);
        Player.face(Math.cos(cast.angle), Math.sin(cast.angle));
      }
      var custom = G.CHARS[cast.performer].look;
      var hit = custom ? G.TowerCombat.stage(this,cast) : false;
      var targetCount = custom ? 0 : Zombies.list.length;
      for (var i = 0; i < targetCount; i++) {
        var z = Zombies.list[i];
        if (z.dead || dist(cast.x, cast.y, z.x, z.y) > cast.range + z.r) continue;
        if (!World.lineClear(cast.x, cast.y, z.x, z.y)) continue;
        if (cast.direction) {
          var offset = G.angleTo(cast.x, cast.y, z.x, z.y) - cast.angle;
          if (Math.abs(Math.atan2(Math.sin(offset), Math.cos(offset))) > cast.arc / 2) continue;
        }
        if (Zombies.damage(z, cast.damage, this, true, cast.performer) <= 0) continue;
        hit = true;
        if (cast.slow && !z.dead) {
          z.slow = Math.max(0.25, z.slow);
          z.slowT = Math.max(z.slowT, cast.slow);
        }
        if (this.ended) break;
      }
      if (!cast.remaining && hit && !this.ended) this.hp = Math.min(this.stats.hpMax, this.hp + cast.heal);
      if (custom) continue;
      Fx2.arc(cast.x, cast.y, cast.angle, cast.range, cast.arc, cast.color, 0.31, 1);
      Fx2.burst(cast.x, cast.y, cast.color, 8, 95);
      G.Sfx.blip({ type: cast.direction ? 'triangle' : 'sine', f0: 330 + cast.remaining * 53, dur: 0.15, gain: 0.15 });
    }
    if (!cast.remaining || this.ended) this.stageCast = null;
  };

  /** 屏幕坐标（鼠标）→ 世界坐标。画面放大 ZOOM 倍之后不能再直接加 cam */
  Run.prototype.aimWorld = function () {
    return {
      x: (this.view.ready ? this.view.left : G.snapPixel(this.cam.x)) + G.Input.pointer.x / this.zoom,
      y: (this.view.ready ? this.view.top : G.snapPixel(this.cam.y)) + G.Input.pointer.y / this.zoom
    };
  };

  Run.prototype.screenPoint = function (x, y) {
    return {
      x: (x - (this.view.ready ? this.view.left : G.snapPixel(this.cam.x))) * this.zoom,
      y: (y - (this.view.ready ? this.view.top : G.snapPixel(this.cam.y))) * this.zoom
    };
  };

  // Preview the same attack interval without consuming attack effects.
  Run.prototype.attackInterval = function (ch, inspect=false) {
    /* 「余韵」：刚放完技能的一小段时间里攻速更高（每层 -20%，最多比原来快 40%） */
    var encoreMul = (this.encoreT > 0 && this.stats.encore)
      ? Math.max(0.6, 1 - 0.2 * this.stats.encore) : 1;
    /* 「协奏」：每有一层定时类卡（脉冲 / 乐手 / 护盾 / 聚光灯），攻速再快 6%，最多 +30% */
    var ensMul = 1;
    if (this.stats.ensemble) {
      var timedStacks = (this.upgradeStacks.pulse || 0) + (this.upgradeStacks.drone || 0) +
        (this.upgradeStacks.harmony || 0) + (this.upgradeStacks.aura || 0);
      ensMul = 1 - Math.min(0.3, 0.06 * timedStacks * this.stats.ensemble);
    }
    /* 「狂暴之刃（羊刀）」：叠起来的狂暴层数直接换成攻速（层数在命中时涨、停手 10 秒清零） */
    var rageMul = 1;
    if (ch.id === 'anon' && this.stats.rageblade && this.rageStacks > 0) {
      rageMul = 1 / (1 + 0.04 * this.rageStacks);
    }
    return ch.cd * this.stats.cdMul * encoreMul * ensMul * rageMul * G.Riffs.factor(this,'tempo',inspect) * (G.Support.active(this,0) ? .75 : 1) / (this.musicScene?.grade.attackSpeed || 1);
  };

  Run.prototype.playerAttack = function () {
    var ch = this.char();
    if (this.finale?.blink || this.weaponCd > 0 || this.kasumiHold) return;
    /* 「安可加演」：换人时攒下的那一下加成，用掉就清（打空也算用掉） */
    var hitMul = 1;
    if (this.nextHitMul > 1) { hitMul = this.nextHitMul; this.nextHitMul = 1; }
    this.weaponCd = this.attackInterval(ch);
    G.Music.action(this);
    var aim = this.aimWorld();
    var ang = G.angleTo(Player.x, Player.y, aim.x, aim.y);
    if (Player.skillT <= 0) Player.face(aim.x - Player.x, aim.y - Player.y);
    if (this.riffs) hitMul = G.Riffs.emit(this,'attack',{a:ang,mul:hitMul}).mul;
    // 先处理攻速卡，再让动作跟随本次实际间隔。每次出手只触发一次普攻事件。
    var beat = G.Acts.attack(this,ang);
    var accent = beat === 3;
    if(accent&&this.tower)G.Support.event(this,'third');
    const alt=G.Armory.active(this);
    if(alt&&ch.look)return G.Armory.attack(this,ch,ang,hitMul,accent,aim);
    if (ch.look) return G.TowerCombat.attack(this,ch,ang,hitMul,accent);

    if (ch.id === 'anon') {
      var range = ch.range * this.stats.rangeMul * (alt ? 1.78 : 1) * (accent ? 1.2 : 1);
      var arc = ch.arc * (this.stats.arcMul || 1);      // 「弧光扩张」
      var half = arc / 2;
      var hitAny = false;
      var dmg = ch.dmg * this.stats.dmgMul * hitMul * (accent ? 1.35 : 1);
      for (var i = 0; i < Zombies.list.length; i++) {
        var z = Zombies.list[i];
        if (z.dead) continue;
        var dx = z.x - Player.x, dy = (z.y - z.size * 0.25) - Player.y;
        var d = Math.sqrt(dx * dx + dy * dy);
        if (d > range + z.r) continue;
        var za = Math.atan2(dy, dx);
        var diff = Math.abs(((za - ang + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        if(alt){
          if(diff>Math.PI/2||d*Math.sin(diff)>z.r+(accent?17:9)*(this.stats.arcMul||1)||!World.lineClear(Player.x,Player.y,z.x,z.y))continue;
        }else if (diff > half) continue;
        if (Zombies.damage(z, dmg, this, true) <= 0) continue;
        // 「休止符」：近战命中同样减速
        if (this.stats.slow) {
          z.slow = Math.max(z.slow, Math.min(0.78, this.stats.slow));
          z.slowT = Math.max(z.slowT, 0.9);
        }
        var kb = ch.knock * this.stats.knockMul * (1 - z.def.knockResist) * (accent ? 1.25 : 1);
        World.moveCircle(z, Math.cos(za) * kb * 0.1, Math.sin(za) * kb * 0.1, z.r * 0.6);
        // 「音墙」：横扫每刮到一只就攒一点护盾（近战的续航手段）
        if (this.stats.wall) this.shield = Math.min(240, this.shield + 3 * this.stats.wall);
        hitAny = true;
      }
      if(this.tower)G.Signature.attack(this,ang,hitAny,accent);
      if(alt)G.Armory.beam(this,Player,Player.x+Math.cos(ang)*range,Player.y+Math.sin(ang)*range,ch.color,accent?12:6);
      else G.Acts.sweep(ang,range,arc,beat);
      if (hitAny) {
        fx.addShake(accent ? 2.8 : 1.25);
        fx.hitStop = Math.min(this.weaponCd * 0.14, accent ? 0.047 : 0.018);
      }
    } else {
      if(this.tower)G.Signature.attack(this,ang,false,accent);
      if(alt)return G.Armory.keys(this,ch,ang,hitMul,accent);
      var shots = 1 + this.stats.multi;
      var spread = 0.09 * (shots - 1);
      // 和弦固定加两个泛音，放在原扇形两侧，多重音符不会再次乘三。
      for (var k = 0; k < shots + (accent ? 2 : 0); k++) {
        var voice = k < shots ? 0 : (k === shots ? -1 : 1);
        var a = ang + (voice ? voice * (spread * (shots - 1) / 2 + 0.26) : (k - (shots - 1) / 2) * spread);
        var bs = ch.bulletSpeed;
        Bullets.spawn(Player.x + Math.cos(a) * 12, Player.y - 12 + Math.sin(a) * 12,
          Math.cos(a) * bs, Math.sin(a) * bs,
          ch.dmg * this.stats.dmgMul * (1 + (this.stats.overtone || 0) * 0.18) * hitMul * (voice ? 0.35 : 1),
          { sprite: '__noteSakiko', pierce: this.stats.pierce, r: 4, life: 1.5, kind: 'note',
            homing: 150, turn: voice ? 4 : 7, phrase:beat, voice:voice });
      }
      Fx2.burst(Player.x + Math.cos(ang) * 14, Player.y - 12 + Math.sin(ang) * 14, C.sakiko, 4, 90);
    }
  };

  /* ---------------------------------------------------------------- 波次 -- */

  Run.prototype.startWave = function () {
    if (this.tower) {
      if (this.tower.training) return G.Tower.wave(this);
      return G.Director.play(G.Director.key(this.tower.floor.i,this.wave+1),()=>{
        const start=()=>G.Tower.wave(this);
        if(this.tower.floor.i===0&&this.wave===24)return G.MapleAlbum.guardian(start);
        start();
      });
    }
    var w = this.wave + 1;
    this.wave = w;
    var W = G.WAVES;
    var count = Math.round(W.countBase + w * W.countGrow);
    var isBoss = (w % W.bossEvery === 0);
    var bossId = null;
    var bossLook = null;
    var queue = [];
    var i;

    if (isBoss) {
      var encounter = W.bossEncounters[w];
      if (encounter) {
        bossId = encounter.kit;
        bossLook = encounter.look;
      } else {
        var slot = (w / W.bossEvery - 1) % W.bossPool.length;
        bossId = G.BossCatalog.kit(slot, this.bossKits[slot]);
        bossLook = this.bossLooks[slot];
      }
      queue.push({ id: bossId, look: bossLook, t: 1.2, boss: true });
      count = Math.round(count * 0.55);
    }

    // 按权重选小怪
    var pool = W.pool.filter(function (p) { return w >= p.from; });
    var debuts = pool.filter(function (p) { return p.debut && p.from === w; });
    var bag = [];
    pool.forEach(function (p) {
      for (var j = 0; j < p.weight; j++) bag.push(p.id);
    });
    for (i = 0; i < count; i++) {
      queue.push({
        id: i < debuts.length ? debuts[i].id : pick(bag),
        t: 0.4 + i * W.spawnGap(w) * rnd(0.7, 1.3),
        elite: w >= W.eliteFrom && chance(W.eliteChance(w))
      });
    }
    // 打乱顺序，避免老是同一种一起冲
    queue.sort(function (a, b) { return a.t - b.t; });
    // 精英怪登场提示（让玩家知道"这只更硬"）
    var eliteCount = 0;
    for (i = 0; i < queue.length; i++) if (queue[i].elite) eliteCount++;
    this.spawnQueue = queue;
    this.spawnTimer = 0;
    this.waveTotal = queue.length;
    this.waveLost = 0;
    this.lastEntrance = 0;
    G.Riffs.emit(this,'wave',w);
    this.waveKilled = 0;
    this.phase = 'wave';
    this.phaseT = 0;
    this.toastMsg('第 ' + w + ' 波' + (isBoss ? ' —— ' + G.BossCatalog.definition(bossId, bossLook).name + ' 来了！' : ''), isBoss ? C.bad : C.pink);
    if (isBoss) { fx.addFlash(0.55, '#ff5050'); G.Sfx.boss(); this.say('boss'); }
    else G.Sfx.wave();
  };

  Run.prototype.waveUpdate = function (dt) {
    if(this.tutorial)return;
    if (this.encore) {
      G.Encore.advance(this, dt);
      return;
    }
    if (this.relay && !this.bossAlive) {
      this.clearRelayRound();
      return;
    }
    // 刷怪
    this.spawnTimer += dt;
    while (this.spawnQueue.length && this.spawnQueue[0].t <= this.spawnTimer) {
      var item = this.spawnQueue.shift();
      this.lastEntrance = this.spawnTimer;
      var def = item.def || (item.boss ? G.BossCatalog.definition(item.id, item.look) : G.ENEMIES[item.id]);
      // 出场距离比视野略大：一进场就在屏幕里（数值表可调）
      var W2 = G.WAVES;
      var sp = World.findSpawn(Player.x, Player.y,
        item.boss ? W2.spawnNearBoss : W2.spawnNear,
        item.boss ? W2.spawnFarBoss : W2.spawnFar, def.r * (item.elite ? W2.eliteMul.size : 1));
      var z = Zombies.spawn(def, sp.x, sp.y, this.wave, { elite: item.elite });
      if (item.boss) { this.bossAlive = z; this.bossIntroT = 2.2; }
      if (item.elite) {
        this.toastMsg(this.tower ? '精英异兽出现！' : '精英保镖出现！', C.gold);
        G.Sfx.boss();
        fx.addFlash(0.18, '#f0c33c');
      }
      Fx2.burst(sp.x, sp.y, '#6b8a4a', item.elite ? 18 : 8, item.elite ? 150 : 90);
    }

    // 清空 → 进入休整/商店
    if (!this.spawnQueue.length && Zombies.list.length === 0) {
      if (this.practice) this.finishPractice(true);
      else this.endWave();
    }
  };

  Run.prototype.startPractice = function (slot, look, kit, waveOverride) {
    this.musicScene = null;
    G.Acts.reset(this);
    this.cardPool = null;
    var W = G.WAVES;
    var id = G.BossCatalog.kit(slot, kit === undefined ? this.bossKits[slot] : kit);
    look = G.BossCatalog.lookup(look);
    var def = G.BossCatalog.definition(id, look && look.id);
    this.practice = { slot: slot, look: look && look.id, kit: id, waveOverride: waveOverride,
      charId: this.charId, name: def.name, style: G.ENEMIES[id].name };
    this.wave = this.relay ? W.bossEvery + slot * 2 : (waveOverride || (slot + 1) * W.bossEvery);
    this.phase = 'wave';
    this.phaseT = 0;
    this.captionT = 0;
    if (!this.relay) this.revivesLeft = 0;
    Player.reset(CFG.ARENA_W / 2, CFG.ARENA_H / 2);
    this.cam.x = Player.x - this.vw / 2;
    this.cam.y = Player.y - this.vh / 2;
    this.view.ready = false;
    var x = Player.x + 122, y = Player.y - 22;
    var spawn = World.blocked(x, y, def.r) ? World.findSpawn(Player.x, Player.y, 120, 148, def.r) : { x: x, y: y };
    this.bossAlive = Zombies.spawn(def, spawn.x, spawn.y, this.wave);
    this.bossIntroT = 1.1;
    this.toastMsg((this.relay ? '连战 ' + (slot + 1) + ' · ' : '试打 · ') + def.name, C.blue);
  };

  Run.prototype.beginRelay = function () {
    // 连战从固定属性起步。缩短单场时间，后续靠三次卡片选择成长。
    this.stats.dmgMul = 1.55;
    this.stats.cdMul = 0.92;
    this.startPractice(0, this.relay.looks[0]);
  };

  Run.prototype.clearRelayRound = function () {
    this.relay.cleared++;
    if (this.riffs) {
      this.riffs.jobs.length = 0;
      this.riffs.buffs = {};
    }
    this.stageCast = null;
    this.finale = null;
    Zombies.list.length = 0;
    Bullets.reset();
    if (this.relay.cleared === this.relay.looks.length) {
      this.finishPractice(true);
      return;
    }
    this.hp = Math.min(this.stats.hpMax, this.hp + this.stats.hpMax * 0.38);
    this.skillCd = 0;
    this.stageSkillCd = 0;
    this.swapCd = 0;
    this.pendingLevels++;
    this.level++;
    this.phase = 'rest';
    this.openLevelUp();
    this.phaseT = 1.25;
  };

  Run.prototype.finishPractice = function (won) {
    this.stageCast = null;
    this.finale = null;
    this.endKasumiHold();
    this.phase = 'dead';
    this.phaseT = 0;
    this.ended = true;
    this.practiceWon = won;
    G.Sfx.stopMusic();
    if (!won) G.Sfx.gameover();
  };

  Run.prototype.endWave = function () {
    if (this.finale) G.Finale.finish(this);
    G.Riffs.emit(this,'clear',this.wave);
    if(this.tower?.floor.i===2)G.FactoryStory.finish(this);
    var W = G.WAVES;
    // 波次奖励
    var bonus = 8 + this.wave * 3;
    this.gainCoin(bonus);
    if (this.wave % 3 === 0) {
      this.hp = Math.min(this.stats.hpMax, this.hp + this.stats.hpMax * 0.08);
    }
    G.Sfx.pick();
    if (this.tower && this.wave === 25) return G.Tower.complete(this);
    if (this.wave % G.WAVES.bossEvery === 0) {
      this.openShop();
    } else {
      this.phase = 'rest';
      this.phaseT = W.rest;
      this.toastMsg('第 ' + this.wave + ' 波清空！+ ' + bonus + ' 金币', C.gold);
      G.Save.data.bestWave = Math.max(G.Save.data.bestWave || 1, this.wave);
    }
    // 先完成结算，再把商店或休息计时冻结在幕间，跳过时不会重发奖励。
    if([2,3].includes(this.tower?.floor.i)&&!this.tower.training&&!G.freePractice){
      const ids=G.RingStory.waves['F'+(this.tower.floor.i+1)+'/clear'+this.wave];
      if(ids)G.RingStory.play(ids);
    }
  };

  /* ------------------------------------------------------------ 中场商店 -- */

  Run.prototype.openShop = function () {
    G.SHOP.restock(this);
    G.Riffs.emit(this,'shop',this.shopOffer);
    this.phase = 'shop';
    this.shopCursor = 0;
    this.shopT = 0;
    this.toastMsg('中场休息 · 用金币换补给', C.gold);
    /* 「舞台馈赠」：开商店时白送几层**已有**的强化卡。
       为什么强调"已有"：它本质是一张"放大器"卡 —— 你流派叠得越集中，它送得越值。 */
    if (this.stats.stageGift) {
      var gifts = 0;
      for (var gi = 0; gi < this.stats.stageGift; gi++) if (this.giftRandomUpgrade()) gifts++;
      if (gifts) this.toastMsg('舞台馈赠：白送 ' + gifts + ' 层强化', C.gold);
    }
  };

  /** 「舞台馈赠」用：随机挑一张"已叠过且没满"的卡再叠一层，成功返回 true */
  Run.prototype.giftRandomUpgrade = function () {
    var pool = [];
    var cards = this.tower ? G.Tower.cards(this) : G.UPGRADES;
    for (var i = 0; i < cards.length; i++) {
      var u = cards[i];
      var st = this.upgradeStacks[u.id] || 0;
      if (st <= 0) continue;                     // 只送已有的
      if (u.max && st >= u.max) continue;        // 叠满的不送
      pool.push(u);
    }
    if (!pool.length) return false;
    var pu = pool[Math.floor(Math.random() * pool.length)];
    pu.apply(this);
    const gifts=this.cardSources.gift;
    gifts[pu.id]=(gifts[pu.id]||0)+1;
    this.upgradeStacks[pu.id] = (this.upgradeStacks[pu.id] || 0) + 1;
    this.hp = Math.min(this.hp, this.stats.hpMax);
    Fx2.float(Player.x, Player.y - 30, pu.name + ' +1', C.gold, 1.1, true);
    return true;
  };

  Run.prototype.buyShopItem = function (idx) {
    var it = this.shopOffer && this.shopOffer[idx];
    if (!it || it.sold) { G.Sfx.deny(); return; }
    if (this.coins < it.price) { G.Sfx.deny(); G.el.ui.toast('金币不够'); return; }
    this.coins -= it.price;
    it.apply(this);
    it.sold = true;
    const bought=this.cardSources.shop;
    bought[it.id]=(bought[it.id]||0)+1;
    G.Sfx.pick();
    Fx2.float(Player.x, Player.y - 34, it.name, C.gold, 1.2, true);
  };

  Run.prototype.closeShop = function () {
    this.phase = 'rest';
    this.phaseT = 2.4;
    if (this.pendingLevels > 0) this.openLevelUp();
    G.Sfx.ui();
  };

  /* ------------------------------------------------------------ 死亡结算 -- */

  Run.prototype.tryRevive = function () {
    if (this.revivesLeft <= 0) return false;
    this.revivesLeft--;
    this.hp = this.stats.hpMax * 0.5;
    this.shield = 80;
    fx.addFlash(0.9, '#ffffff');
    fx.addShake(8);
    Fx2.burst(Player.x, Player.y - 12, C.gold, 46, 260);
    // 清掉身边的保镖，给一次喘息
    for (var i = 0; i < Zombies.list.length; i++) {
      var z = Zombies.list[i];
      if (dist(Player.x, Player.y, z.x, z.y) < 190) {
        if (z.isBoss) Zombies.damage(z, 260, this);
        else Zombies.kill(z, this);
      }
    }
    this.toastMsg('再演一次！', C.gold);
    G.Sfx.levelup();
    return true;
  };

  Run.prototype.onDeath = function () {
    if (this.ended) return;
    if (this.practice) {
      this.finishPractice(false);
      return;
    }
    this.settleRun(false);
  };

  Run.prototype.settleRun = function (voluntary) {
    if (this.ended || this.practice) return;
    if (this.tutorial) {G.game.toMenu();return;}
    if (this.encore) {
      G.Encore.finish(this, voluntary);
      return;
    }
    this.stageCast = null;
    this.finale = null;
    this.endKasumiHold();
    this.phase = 'dead';
    this.phaseT = 0;
    this.ended = true;
    var d = G.Save.data;
    d.coins += this.coins;
    d.totalCoins = (d.totalCoins || 0) + this.coinsEarned;
    d.totalKills = (d.totalKills || 0) + this.kills;
    d.bestWave = Math.max(d.bestWave || 1, this.wave);
    d.bestTime = Math.max(d.bestTime || 0, this.time);
    d.runs = (d.runs || 0) + 1;
    G.Save.save();
    G.Sfx.stopMusic();
    if (!voluntary) {
      G.Sfx.gameover();
      fx.addFlash(0.7, '#ff5050');
      fx.addShake(8);
      this.say('dead');
    }
    this.endStats = {
      wave: this.wave, time: this.time, kills: this.kills,
      coins: this.coinsEarned, bankedCoins: this.coins, level: this.level, char: this.charId,
      newWaveRecord: this.wave > this.bestWaveAtStart, voluntary: voluntary
    };
  };

  /* ---------------------------------------------------------------- 更新 -- */

  Run.prototype.beginKasumiHold = function (owner) {
    if (this.finale?.blink || this.kasumiHold || Player.dead) return false;
    var def = owner.def;
    G.Finale.hurt(this);
    this.kasumiHold = { owner: owner, ticks: def.grabTicks, timer: def.grabInterval,
      damage: this.hp * 0.5 / def.grabTicks, offset: Player.x >= owner.x ? 15 : -15 };
    Player.vx = Player.vy = 0;
    Player.walking = false;
    Player.gait = Player.atkT = 0;
    G.Acts.reset(this);
    this.toastMsg('被香澄抱起！', '#ff91ba');
    return true;
  };

  Run.prototype.endKasumiHold = function () {
    var hold = this.kasumiHold;
    if (!hold) return;
    this.kasumiHold = null;
    hold.owner.state = 'walk';
    Player.hurtCd = Math.max(Player.hurtCd, 0.65);
  };

  Run.prototype.updateKasumiHold = function (dt) {
    var hold = this.kasumiHold;
    if (!hold) return;
    var owner = hold.owner;
    if (owner.dead || Player.dead) { this.endKasumiHold(); return; }
    var follow = 1 - Math.exp(-dt * 22);
    World.moveCircle(Player, (owner.x + hold.offset - Player.x) * follow,
      (owner.y + 4 - Player.y) * follow, Player.r);
    Player.face(owner.x - Player.x, owner.y - Player.y);
    hold.timer -= dt;
    while (hold.timer <= 0 && hold.ticks > 0) {
      if (!Player.god && this.hp > 1) {
        var previous = Math.ceil(this.hp);
        var beforeHold = this.hp;
        this.hp = Math.max(1, this.hp - hold.damage);
        this.waveLost += beforeHold - this.hp;
        if (beforeHold > this.hp) G.Music.breakCombo(this);
        var damage = previous - Math.ceil(this.hp);
        Player.flash = Math.max(Player.flash, 0.08);
        if (damage > 0) Fx2.float(Player.x, Player.y - 45, '−' + damage, '#ffadc9', 0.5);
      }
      hold.ticks--;
      hold.timer += owner.def.grabInterval;
    }
    if (!hold.ticks) this.endKasumiHold();
  };

  Run.prototype.update = function (dt) {
    fx.update(dt);
    Fx2.update(dt);

    if (this.phase === 'dead') { this.phaseT += dt; return; }

    this.time += dt;
    if(this.tower&&this.phase==='wave')this.tower.report.time+=dt;
    G.Riffs.tick(this);
    if (this.ended) return;

    // 换人冷却
    if (this.swapCd > 0) this.swapCd -= dt;

    // 玩家移动与攻击
    this.updateKasumiHold(dt);
    Player.holdLift = G.lerp(Player.holdLift, this.kasumiHold ? 16 : 0, 1 - Math.exp(-dt * 17));
    if (!this.finale?.blink && !this.kasumiHold && (this.phase === 'wave' || this.phase === 'rest' || this.phase === 'intro')) {
      Player.move(this, dt);
    }

    // 攻击（按住鼠标即自动攻击，打不打得着由射程决定）
    if (this.weaponCd > 0) this.weaponCd -= dt;
    if (Player.atkT > 0) Player.atkT -= dt;
    if (Player.hurtCd > 0) Player.hurtCd -= dt;
    if (Player.flash > 0) Player.flash -= dt;

    var canAct = (this.phase === 'wave' || this.phase === 'rest' || this.phase === 'intro') && !Player.dead;
    if (canAct && (!this.tutorial || this.tutorial.step==='combat') && G.Input.pointer.down) this.playerAttack();
    if (canAct && this.tower) {G.TowerCombat.tick(this,dt);G.Support.tick(this,dt);if(this.tower.frontRow)G.FactoryStory.tick(this,dt);if(!this.tutorial)G.Field.tick(this,dt);if(Player.dead||this.ended)return;}
    if(canAct&&[0,1,2,3].includes(this.tower?.floor.i)&&this.wave===25&&!this.tower.training&&!this.tower.interlude&&
        this.bossAlive?.hp<=this.bossAlive?.hpMax*.5){
      this.tower.interlude=true;
      if(!G.freePractice&&document.getElementById('ringChapters')){
        if(this.tower.floor.i===3){
          const d=this.tower.field;
          d.vents.length=0;d.next=d.time+.85;
          this.toastMsg('初华　「能帮我挡两次吗？」','#ffce8e');
        }
        G.RingStory.play([G.RingStory.half[this.tower.floor.i]]);return;
      }
    }
    if (canAct) this.updateStageSkill(dt);
    if (canAct && this.finale) G.Finale.update(this, dt);

    // 技能状态
    if (this.skillCd > 0) {
      this.skillCd -= dt;
      if (this.skillCd <= 0) { this.skillCd = 0; this.toastMsg('技能就绪 · ' + this.char().skill.name, this.char().color); }
    }
    if (Player.skillT > 0) Player.skillT -= dt;
    Player.updateFacing(this, dt);

    // 回血
    if (this.stats.regen > 0 && this.hp < this.stats.hpMax && !Player.dead) {
      this.hp = Math.min(this.stats.hpMax, this.hp + this.stats.regen * dt);
    }

    // 光环类强化（聚光灯）
    if (this.aura) {
      this.auraT -= dt;
      if (this.auraT <= 0) {
        this.auraT = 2;
        for (var ai = 0; ai < Zombies.list.length; ai++) {
          var az = Zombies.list[ai];
          if (!az.dead && dist(Player.x, Player.y, az.x, az.y) < 92) Zombies.damage(az, this.aura, this, false);
        }
        Fx2.arc(Player.x, Player.y - 8, 0, 92, Math.PI * 2, C.gold, 0.3, 1);
      }
    }

    // 「音波脉冲」：隔一阵子朝四周撒一圈音符（两个角色都能用）
    if (this.stats.pulse) {
      this.pulseT -= dt;
      if (this.pulseT <= 0) {
        this.pulseT = 3.5;
        var pch = this.char();
        var resoP = 1 + 0.15 * (this.stats.resonance || 0);   // 「共鸣」：定时/持续效果强度
        var pn = Math.round((6 + (this.stats.pulse - 1) * 4) * resoP);
        var psp = (pch.bulletSpeed || 520) * 0.72;
        var pdmg = pch.dmg * this.stats.dmgMul * 0.55 * (this.stats.skillDmgMul || 1) * resoP;
        for (var pi = 0; pi < pn; pi++) {
          var pa2 = (pi / pn) * Math.PI * 2 + this.time * 0.7;
          Bullets.spawn(Player.x + Math.cos(pa2) * 10, Player.y - 10 + Math.sin(pa2) * 10,
            Math.cos(pa2) * psp, Math.sin(pa2) * psp, pdmg,
            { sprite: '__noteSakiko', pierce: this.stats.pierce, r: 4, life: 1.2, kind: 'note',
              homing: 120, turn: 5 });
        }
        Fx2.arc(Player.x, Player.y - 8, 0, 44, Math.PI * 2, C.sakiko, 0.3, 1);
        G.Sfx.shootSakiko();
      }
    }

    // 「舞台护盾」：定期回盾（护盾修复之后才真的有用了）
    if (this.stats.shieldGen) {
      this.shieldT -= dt;
      if (this.shieldT <= 0) {
        this.shieldT = 12;
        var resoS = 1 + 0.15 * (this.stats.resonance || 0);
        var gain = Math.round(25 * this.stats.shieldGen * resoS);
        this.shield = Math.min(this.shield + gain, 240);
        Fx2.float(Player.x, Player.y - 34, '护盾 +' + gain, '#9ed4f6', 0.9);
      }
    }

    // 「余韵」计时（攻速加成在 playerAttack 里生效）
    if (this.encoreT > 0) this.encoreT -= dt;

    // 「狂暴之刃（羊刀）」：10 秒没有命中就清零（层数在 Zombies.damage 里涨）
    if (this.rageStacks > 0) {
      this.rageT -= dt;
      if (this.rageT <= 0) {
        this.rageStacks = 0;
        Fx2.float(Player.x, Player.y - 46, '狂暴结束', C.dim, 0.8);
      }
    }

    // 「支援乐手」：每 2.6 秒自动朝最近的敌人射一发追踪音符（每层一发）
    if (this.stats.drone) {
      this.droneT -= dt;
      if (this.droneT <= 0) {
        this.droneT = 2.6;
        var dch = this.char();
        var dspd = (dch.bulletSpeed || 520) * 0.8;
        var resoD = 1 + 0.15 * (this.stats.resonance || 0);
        var ddmg = dch.dmg * this.stats.dmgMul * 0.7 * resoD;
        var fired = 0;
        for (var di = 0; di < this.stats.drone; di++) {
          var tz = nearestZombie(Player.x, Player.y, 480);
          if (!tz) break;
          var dda = G.angleTo(Player.x, Player.y, tz.x, tz.y - tz.size * 0.3) + rnd(-0.05, 0.05);
          Bullets.spawn(Player.x + Math.cos(dda) * 12, Player.y - 12 + Math.sin(dda) * 12,
            Math.cos(dda) * dspd, Math.sin(dda) * dspd, ddmg,
            { sprite: '__noteSakiko', pierce: this.stats.pierce, r: 4, life: 1.6, kind: 'note',
              homing: 220, turn: 8 });
          fired++;
        }
        if (fired) {
          Fx2.arc(Player.x, Player.y - 8, 0, 30, Math.PI * 2, C.sakiko, 0.22, 1);
          G.Sfx.shootSakiko();
        } else {
          this.droneT = 0.5;      // 场上没敌人就先别空放，半秒后再看
        }
      }
    }

    // 保镖
    G.Flow.update(Player.x, Player.y, dt);      // 流向场：保镖绕障寻路用
    for (var i = 0; i < Zombies.list.length; i++) {
      var z = Zombies.list[i];
      if (!z.dead) Zombies.update(z, this, dt);
    }
    // 弹体
    for (i = 0; i < Bullets.list.length; i++) {
      var b = Bullets.list[i];
      if (b.life > 0) Bullets.update(b, this, dt);
    }
    var liveBullets = 0;
    for (i = 0; i < Bullets.list.length; i++) {
      if (Bullets.list[i].life > 0) Bullets.list[liveBullets++] = Bullets.list[i];
    }
    Bullets.list.length = liveBullets;

    // 处理完近战和弹体后再压缩活跃列表，倒地演出走独立队列。
    var liveGuards = 0;
    for (i = 0; i < Zombies.list.length; i++) {
      if (!Zombies.list[i].dead) Zombies.list[liveGuards++] = Zombies.list[i];
    }
    Zombies.list.length = liveGuards;

    if (this.ended) return;
    Pickups.update(this, dt);
    G.Residence.collect(this,dt);

    // 阶段推进
    if (this.phase === 'intro') {
      this.phaseT -= dt;
      if (this.phaseT <= 0) { this.phase = 'rest'; this.phaseT = 1.4; }
    } else if (this.phase === 'rest') {
      this.phaseT -= dt;
      if (this.phaseT <= 0) {
        if (this.relay) this.startPractice(this.relay.cleared, this.relay.looks[this.relay.cleared]);
        else this.startWave();
      }
    } else if (this.phase === 'wave') {
      this.waveUpdate(dt);
    } else if (this.phase === 'shop') {
      this.shopT += dt;
    } else if (this.phase === 'levelup') {
      this.phaseT += dt;
    }

    // 受伤台词冷却
    if (this.hurtStreakT > 0) {
      this.hurtStreakT -= dt;
      if (this.hurtStreakT <= 0) { this.hurtStreak = 0; this.lineFlags.hurt = false; }
    } else if (this.hurtStreak > 0) {
      this.hurtStreakT = 0.2;
    }

    G.Tutorial.listen(this);
    // 对白气泡倒计时
    if (this.captionT > 0) this.captionT -= dt;
    if (this.toastT > 0) this.toastT -= dt;
    if (this.bossIntroT > 0) this.bossIntroT -= dt;

    // 镜头跟随（带一点前瞻）。鼠标是屏幕坐标，先 ÷ ZOOM 换回世界像素
    var lookX = (clamp(G.Input.pointer.x, 0, CFG.VIEW_W) - CFG.VIEW_W / 2) / this.zoom;
    var lookY = (clamp(G.Input.pointer.y, 0, CFG.VIEW_H) - CFG.VIEW_H / 2) / this.zoom;
    var tx = Player.x + lookX * CFG.CAMERA_LOOK + Player.vx * 0.075 - this.vw / 2;
    var ty = Player.y + lookY * CFG.CAMERA_LOOK + Player.vy * 0.075 - this.vh / 2;
    // 远景时让守层者的起手动作进入画面，保留准星前瞻。连斩时镜头跟随玩家。
    if(this.tower && this.zoom===3 && this.bossAlive && !this.bossAlive.dead && !this.finale?.blink){
      var boss=this.bossAlive;
      tx=Player.x-this.vw/2+clamp((boss.x-Player.x)*.34+lookX*.1,-this.vw*.19,this.vw*.19);
      ty=Player.y-this.vh/2+clamp((boss.y-Player.y-13)*.43+lookY*.08,-this.vh*.25,this.vh*.19);
    }
    tx = clamp(tx, 0, CFG.ARENA_W - this.vw);
    ty = clamp(ty, 0, CFG.ARENA_H - this.vh);
    var follow = this.finale?.blink ? 1 : clamp(dt * 7, 0, 1);
    this.cam.x = G.lerp(this.cam.x, tx, follow);
    this.cam.y = G.lerp(this.cam.y, ty, follow);
  };

  Run.prototype.toastMsg = function (msg, color) {
    this.toast = msg;
    this.toastT = 2.2;
    this.toastColor = color || C.text;
  };

  /* ---------------------------------------------------------------- 绘制 -- */

  var GROUND_TILES = 8;
  var groundBlocks = {};
  var coverTiles = [];
  var drumRiser;

  function compareActorY(a, b) { return a.y - b.y; }

  Run.prototype.draw = function (ctx) {
    var shx = 0, shy = 0;
    if (G.Save.data.pref.shake && fx.shake > 0.05 && !G.game.paused) {
      shx = Math.sin(this.time * 53 + 0.4) * fx.shake;
      shy = Math.sin(this.time * 71 + 0.9) * fx.shake;
    }
    var camX = G.snapPixel(clamp(this.cam.x + shx, 0, CFG.ARENA_W - this.vw));
    var camY = G.snapPixel(clamp(this.cam.y + shy, 0, CFG.ARENA_H - this.vh));
    var view = this.view;
    view.ready = true;
    view.left = camX; view.top = camY;
    view.right = camX + this.vw; view.bottom = camY + this.vh;

    ctx.clearRect(0, 0, CFG.VIEW_W, CFG.VIEW_H);
    ctx.save();
    // 缩放整个世界。主角可在同一镜头里使用半单位像素绘制细节。
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-camX, -camY);

    if (this.tower) {G.TowerArt.ground(ctx,this,camX,camY);G.Field.ground(ctx,this);}
    else this.drawGround(ctx, camX, camY);
    if (this.encore) G.Encore.drawSpot(ctx, this);
    this.drawStageSkill(ctx);
    if (this.finale) G.Finale.ground(ctx, this.finale);
    Fx2.drawDecals(ctx, view);
    if (this.tower) {G.Support.draw(ctx,this);G.Armory.draw(ctx,this);G.Signature.draw(ctx,this);G.Instruments.draw(ctx,this);G.TowerCombat.warnings(ctx,this);}
    Zombies.drawWarnings(ctx);
    Zombies.drawKnockdowns(ctx, view);
    Pickups.draw(ctx, this, view);
    G.Residence.draw(ctx,this);

    // 按 y 排序做遮挡层次
    var drawables = this.drawActors;
    for (var i = 0; i < Zombies.list.length; i++) {
      var z = Zombies.list[i];
      if (!z.dead && view.contains(z.x, z.y, z.size * 0.75 + 4)) drawables.push(z);
    }
    if(this.tower)G.Rail.queue(this,drawables);
    drawables.push(Player);
    drawables.sort(compareActorY);
    for (i = 0; i < drawables.length; i++) {
      if (drawables[i] === Player) Player.draw(ctx, this);
      else if(drawables[i].train)G.Rail.body(ctx,this,drawables[i]);
      else Zombies.draw(ctx, drawables[i], this);
    }
    drawables.length = 0;
    if(this.tower)G.Instruments.marks(ctx,this);

    for (i = 0; i < Bullets.list.length; i++) {
      var bullet = Bullets.list[i];
      var margin = bullet.kind === 'guard-pulse' ? bullet.r + 2 : 10 + Math.max(Math.abs(bullet.vx), Math.abs(bullet.vy)) * 0.02;
      if (view.contains(bullet.x, bullet.y, margin)) Bullets.draw(ctx, bullet, this);
    }
    Fx2.drawArcs(ctx, view);
    if (this.finale && !this.finale.blink) G.Finale.draw(ctx, this);
    Fx2.drawParts(ctx, view);
    Fx2.drawFloats(ctx, view);
    if (this.tower) G.TowerArt.walls(ctx,this,camX,camY);
    else this.drawWalls(ctx, camX, camY);
    if(this.tower)G.Field.night(ctx,this);
    if (this.finale?.blink) G.Finale.draw(ctx, this);

    ctx.restore();

    // 屏幕覆盖效果
    if (fx.flash > 0.01) {
      ctx.save();
      // 压到 0.45：原先 0.75 时 BOSS 登场/受伤会把整屏糊成一片红，看不见敌人
      ctx.globalAlpha = Math.min(0.45, fx.flash);
      ctx.fillStyle = fx.flashColor;
      ctx.fillRect(0, 0, CFG.VIEW_W, CFG.VIEW_H);
      ctx.restore();
    }

    // 低血量红边
    var hpRatio = this.hp / this.stats.hpMax;
    if (hpRatio < 0.35 && this.phase !== 'dead') {
      ctx.save();
      var pulse = 0.22 + Math.sin(this.time * 5) * 0.08;
      var grad = ctx.createRadialGradient(CFG.VIEW_W / 2, CFG.VIEW_H / 2, CFG.VIEW_H * 0.34,
        CFG.VIEW_W / 2, CFG.VIEW_H / 2, CFG.VIEW_H * 0.72);
      grad.addColorStop(0, 'rgba(255,0,40,0)');
      grad.addColorStop(1, 'rgba(255,0,40,' + pulse.toFixed(3) + ')');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, CFG.VIEW_W, CFG.VIEW_H);
      ctx.restore();
    }
  };

  Run.prototype.drawStageSkill = function (ctx) {
    var cast = this.stageCast;
    if (!cast) return;
    if (G.CHARS[cast.performer].look) return G.TowerCombat.stagePreview(ctx,cast);
    ctx.save();
    ctx.beginPath();
    if (cast.direction) ctx.moveTo(cast.x, cast.y);
    ctx.arc(cast.x, cast.y, cast.range, cast.angle - cast.arc / 2, cast.angle + cast.arc / 2);
    ctx.closePath();
    ctx.fillStyle = G.rgba(cast.color, 0.13);
    ctx.fill();
    ctx.strokeStyle = G.rgba(cast.color, 0.8);
    ctx.lineWidth = 1.2;
    ctx.setLineDash([2, 4]);
    ctx.stroke();
    ctx.fillStyle = cast.color;
    for (var i = 0; i < cast.remaining; i++) ctx.fillRect(cast.x - cast.remaining * 4 + i * 8, cast.y + 8, 4, 2);
    ctx.restore();
  };

  function insideZone(zone, x, y) {
    return x >= zone.left && x <= zone.right && y >= zone.top && y <= zone.bottom;
  }

  function paintGroundTile(ctx, x, y, px, py, size) {
    var venue = World.venue;
    var lighting = ((x * 73856093) ^ (y * 19349663)) >>> 0;
    var alt = lighting % 100 < 50;
    var surface = 'hall';
    if (insideZone(venue.stage, x, y)) surface = 'stage';
    else if (insideZone(venue.mix, x, y)) surface = 'mix';
    else if (insideZone(venue.crowd, x, y)) surface = 'crowd';
    else if (insideZone(venue.backstage, x, y)) surface = 'backstage';
    else if (insideZone(venue.lobby, x, y)) surface = 'lobby';
    var boards = venueFloor[surface];
    ctx.fillStyle = alt ? boards[0] : boards[1];
    ctx.fillRect(px, py, size, size);
    ctx.fillStyle = boards[2];
    if (surface === 'stage') {
      for (var plank = 0; plank < size; plank += 8) {
        ctx.fillRect(px, py + plank, size, 1);
        ctx.fillRect(px + (lighting + plank * 3) % 30, py + plank, 1, 7);
      }
    } else {
      ctx.fillRect(px + 4 + lighting % 20, py + 5 + (lighting >>> 5) % 20, 2, 1);
      ctx.fillRect(px, py, size, 1);
      if (x % 2 === y % 2) ctx.fillRect(px, py, 1, size);
    }
  }

  var venueFloor = {
    hall: ['#232431', '#262735', '#303041'],
    stage: ['#302b40', '#332e43', '#40374d'],
    crowd: ['#2e2530', '#2b2430', '#382b37'],
    mix: ['#28333f', '#26313c', '#36434e'],
    backstage: ['#252831', '#222630', '#303543'],
    lobby: ['#2c2935', '#302c37', '#3b3440']
  };

  var signLetters = {
    L: [16, 16, 16, 16, 16, 16, 31], I: [31, 4, 4, 4, 4, 4, 31],
    V: [17, 17, 17, 17, 10, 10, 4], E: [31, 16, 16, 30, 16, 16, 31],
    H: [17, 17, 17, 31, 17, 17, 17], O: [14, 17, 17, 17, 17, 17, 14],
    U: [17, 17, 17, 17, 17, 17, 14], S: [15, 16, 16, 14, 1, 1, 30]
  };

  function paintStageSign(ctx, center, y) {
    var label = 'LIVE HOUSE';
    var left = center - (label.length * 6 - 1) / 2;
    for (var i = 0; i < label.length; i++) {
      var glyph = signLetters[label[i]];
      if (!glyph) continue;
      for (var row = 0; row < glyph.length; row++) {
        for (var col = 0; col < 5; col++) {
          if (glyph[row] & (16 >> col)) ctx.fillRect(Math.floor(left) + i * 6 + col, y + row, 1, 1);
        }
      }
    }
  }

  function paintVenueDetails(ctx, originX, originY) {
    var t = CFG.TILE, venue = World.venue, stage = venue.stage;

    ctx.save();
    ctx.translate(-originX, -originY);
    var x0 = stage.left * t, x1 = (stage.right + 1) * t, lip = (stage.bottom + 1) * t;
    ctx.fillStyle = '#1b1927';
    ctx.fillRect(x0, lip - 12, x1 - x0, 12);
    ctx.fillStyle = '#73546e';
    ctx.fillRect(x0, lip - 12, x1 - x0, 2);
    ctx.fillStyle = '#554756';
    ctx.fillRect(x0, lip - 2, x1 - x0, 2);
    for (var lx = x0 + 12; lx < x1 - 10; lx += 32) {
      ctx.fillStyle = lx < (x0 + x1) / 2 ? '#ed9ccf' : '#93c9e6';
      ctx.fillRect(lx, lip - 9, 8, 2);
      ctx.globalAlpha = 0.18;
      ctx.fillRect(lx - 2, lip - 7, 12, 4);
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = '#665374';
    ctx.fillRect(x0, stage.top * t, 2, lip - stage.top * t);
    ctx.fillRect(x1 - 2, stage.top * t, 2, lip - stage.top * t);
    ctx.fillStyle = '#544353';
    for (var ay = 25 * t; ay < 36 * t; ay += 26) {
      ctx.fillRect(26 * t, ay, 2, 12);
      ctx.fillRect(49 * t - 2, ay, 2, 12);
    }
    ctx.fillStyle = '#705d83';
    ctx.fillRect(36.5 * t, 22 * t + 12, 64, 1);
    ctx.fillStyle = '#baa4ca';
    paintStageSign(ctx, 37.5 * t, 22 * t + 1);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#95819f';
    ctx.font = 'bold 9px Consolas, monospace';
    ctx.fillText('STANDING FLOOR', 37.5 * t, 29 * t + 16);
    ctx.fillText('BACKSTAGE', 37.5 * t, 13 * t);
    ctx.fillText('FOH / MIX', 37.5 * t, 36 * t + 17);
    ctx.fillText('TICKETS / MERCH', 37.5 * t, 42.7 * t);
    ctx.restore();
  }
  // 地面完全静态，按 8×8 格生成像素画布并在镜头移动时重复使用。
  function makeGroundBlock(blockX, blockY) {
    var T = CFG.TILE;
    var tileX = blockX * GROUND_TILES, tileY = blockY * GROUND_TILES;
    var cols = Math.min(GROUND_TILES, World.cols - tileX);
    var rows = Math.min(GROUND_TILES, World.rows - tileY);
    var canvas = document.createElement('canvas');
    canvas.width = cols * T;
    canvas.height = rows * T;
    var ctx = canvas.getContext('2d', { alpha: false });

    for (var row = 0; row < rows; row++) {
      for (var col = 0; col < cols; col++) {
        paintGroundTile(ctx, tileX + col, tileY + row, col * T, row * T, T);
      }
    }
    paintVenueDetails(ctx, tileX * T, tileY * T);
    return canvas;
  }

  Run.prototype.drawGround = function (ctx, camX, camY) {
    var size = GROUND_TILES * CFG.TILE;
    var x0 = Math.floor(camX / size), x1 = Math.ceil((camX + CFG.VW) / size);
    var y0 = Math.floor(camY / size), y1 = Math.ceil((camY + CFG.VH) / size);
    for (var y = y0; y < y1; y++) {
      for (var x = x0; x < x1; x++) {
        var key = x + ',' + y;
        if (!groundBlocks[key]) groundBlocks[key] = makeGroundBlock(x, y);
        ctx.drawImage(groundBlocks[key], x * size, y * size);
      }
    }
  };

  var coverPaint = {
    1: { top: '#3e4755', side: '#242b37', edge: '#596270', details: [
      ['#4c5563', 0, 10, 32, 2], ['#333c49', 0, 19, 32, 2], ['#656d78', 3, 3, 2, 2], ['#656d78', 26, 3, 2, 2]
    ] },
    2: { top: '#424654', side: '#232632', edge: '#707581', details: [
      ['#252936', 4, 6, 24, 14], ['#373c49', 6, 8, 20, 9], ['#78818c', 3, 3, 4, 3],
      ['#78818c', 25, 3, 4, 3], ['#707580', 12, 22, 8, 4], ['#ba9561', 13, 23, 6, 1]
    ] },
    3: { top: '#333e46', side: '#1c252c', edge: '#657178', details: [
      ['#182028', 5, 4, 22, 19], ['#4a545c', 9, 6, 14, 15], ['#2a3440', 11, 8, 10, 11],
      ['#50596a', 14, 11, 4, 5], ['#6b9994', 23, 24, 3, 1]
    ] },
    4: { top: '#3e394b', side: '#252333', edge: '#756780', details: [
      ['#2d2638', 4, 6, 24, 15], ['#58516a', 5, 7, 22, 4], ['#7193a4', 8, 13, 8, 4],
      ['#9ab4c1', 9, 14, 6, 1], ['#867087', 20, 13, 4, 2], ['#575068', 5, 21, 22, 2]
    ] },
    5: { top: '#4e4943', side: '#2f2b28', edge: '#786b55', details: [
      ['#302e2e', 4, 8, 24, 11], ['#776753', 6, 10, 20, 2], ['#665c4b', 6, 15, 20, 2],
      ['#7f7058', 5, 20, 3, 5], ['#7f7058', 24, 20, 3, 5]
    ] },
    6: { top: '#523249', side: '#2e2234', edge: '#785569', details: [
      ['#673b53', 3, 2, 5, 23], ['#6e405b', 14, 2, 4, 23], ['#673b53', 23, 2, 5, 23],
      ['#b38798', 0, 25, 32, 1]
    ] },
    7: { top: '#5d4251', side: '#332a37', edge: '#846071', details: [
      ['#312a3b', 2, 6, 28, 17], ['#bc87aa', 5, 8, 5, 10], ['#8aabd1', 13, 8, 5, 10],
      ['#c0a783', 21, 8, 6, 10], ['#d9a8b3', 5, 21, 22, 1]
    ] },
    8: { top: '#393441', side: '#23212f', edge: '#62556d', details: [
      ['#222330', 5, 6, 22, 14], ['#4d455a', 7, 8, 18, 10], ['#7e7091', 10, 9, 12, 1],
      ['#ba77a3', 6, 22, 4, 2], ['#84b9ce', 22, 22, 4, 2]
    ] }
  };

  function makeCoverTile(type) {
    var canvas = document.createElement('canvas');
    canvas.width = canvas.height = CFG.TILE;
    var ctx = canvas.getContext('2d', { alpha: false });
    var art = coverPaint[type] || coverPaint[1];
    ctx.fillStyle = art.side;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = art.edge;
    ctx.fillRect(0, 0, canvas.width, 2);
    ctx.fillStyle = art.top;
    ctx.fillRect(0, 2, canvas.width, canvas.height - 7);
    art.details.forEach(function (rect) {
      ctx.fillStyle = rect[0];
      ctx.fillRect(rect[1], rect[2], rect[3], rect[4]);
    });
    return canvas;
  }

  function makeDrumRiser(size) {
    var canvas = document.createElement('canvas');
    canvas.width = size.w * CFG.TILE;
    canvas.height = size.h * CFG.TILE;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#211e2a';
    ctx.fillRect(0, 5, canvas.width, canvas.height - 5);
    ctx.fillStyle = '#403748';
    ctx.fillRect(0, 2, canvas.width, canvas.height - 10);
    ctx.fillStyle = '#79677e';
    ctx.fillRect(1, 2, canvas.width - 2, 2);
    ctx.fillStyle = '#31263a';
    ctx.fillRect(10, 10, 76, 38);
    [[26, 19, 11, '#b89564'], [69, 19, 11, '#b89564'],
      [39, 26, 8, '#98688b'], [57, 26, 8, '#98688b'],
      [70, 38, 8, '#9b6c89'], [47, 42, 14, '#8b708b']].forEach(function (drum) {
      ctx.fillStyle = '#1d1a26';
      ctx.beginPath();
      ctx.arc(drum[0], drum[1] + 3, drum[2] + 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = drum[3];
      ctx.beginPath();
      ctx.arc(drum[0], drum[1], drum[2], 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#473746';
      ctx.beginPath();
      ctx.arc(drum[0], drum[1], drum[2] - 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c4a7af';
      ctx.fillRect(drum[0] - 3, drum[1] - 1, 6, 2);
    });
    return canvas;
  }

  /** 墙与掩体按瓦片复用像素素材，碰撞仍由现有地图处理。 */
  Run.prototype.drawWalls = function (ctx, camX, camY) {
    var T = CFG.TILE;
    var x0 = Math.floor(camX / T) - 1, x1 = Math.ceil((camX + CFG.VW) / T) + 1;
    var y0 = Math.floor(camY / T) - 1, y1 = Math.ceil((camY + CFG.VH) / T) + 1;
    for (var y = y0; y <= y1; y++) {
      for (var x = x0; x <= x1; x++) {
        if (x < 0 || y < 0 || x >= World.cols || y >= World.rows) continue;
        var type = World.tiles[y * World.cols + x];
        if (!type || type === 9) continue;
        if (!coverTiles[type]) coverTiles[type] = makeCoverTile(type);
        ctx.drawImage(coverTiles[type], x * T, y * T);
      }
    }
    var drums = World.venue.stage.drums;
    if (drums.x <= x1 && drums.x + drums.w >= x0 && drums.y <= y1 && drums.y + drums.h >= y0) {
      if (!drumRiser) drumRiser = makeDrumRiser(drums);
      ctx.drawImage(drumRiser, drums.x * T, drums.y * T);
    }
  };

  G.Run = Run;
})();
