/* =============================================================================
 * 00-core.js —— 基础设施层
 *   工具 / 全局配置 / 调色板 / 输入 / 存档 / 音效 / 特效状态 / 世界瓦片
 * 这个文件不依赖任何其他文件，必须最先加载。
 * 所有模块挂在全局 window.G 上（刻意不用 ES module：本地双击 index.html 时
 * file:// 协议下 import 会被 CORS 拦死，普通 script 标签才跑得起来）。
 * ========================================================================== */
(function () {
  var G = (window.G = window.G || {});

  /* ---------------------------------------------------------------- 基础工具 */

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rnd(a, b) { if (b === undefined) { b = a; a = 0; } return a + Math.random() * (b - a); }
  function rndInt(a, b) { return Math.floor(rnd(a, b + 1)); }
  function chance(p) { return Math.random() < p; }
  function dist2(x1, y1, x2, y2) { var dx = x2 - x1, dy = y2 - y1; return dx * dx + dy * dy; }
  function dist(x1, y1, x2, y2) { return Math.sqrt(dist2(x1, y1, x2, y2)); }
  function angleTo(x1, y1, x2, y2) { return Math.atan2(y2 - y1, x2 - x1); }
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function floorI(v) { return v < 0 ? Math.ceil(v) : Math.floor(v); }
  function pad(n, len) { var s = String(n); while (s.length < len) s = '0' + s; return s; }
  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec));
    return pad(Math.floor(sec / 60), 2) + ':' + pad(sec % 60, 2);
  }

  /* ------------------------------------------------------------------ 调色板 */
  /* 统一色板：UI、粒子、精灵都从这里取色，避免满屏魔数 */
  var C = {
    bg:      '#0a0910',
    panel:   'rgba(17,15,26,0.86)',
    panel2:  'rgba(26,23,40,0.92)',
    line:    '#2e2a45',
    text:    '#eceaf6',
    dim:     '#9c9ab4',
    dim2:    '#6a6880',
    pink:    '#FF8899',
    pinkD:   '#b5525f',
    blue:    '#77BBDD',
    blueD:   '#3f7c99',
    purple:  '#7799CC',
    gold:    '#f0c33c',
    goldD:   '#8a6a12',
    hp:      '#ff5566',
    hpD:     '#5c1f27',
    xp:      '#7ee0a0',
    xpD:     '#1d4a30',
    white:   '#ffffff',
    black:   '#000000',
    good:    '#8ce08c',
    bad:     '#ff7070',
    anon:    '#FF8899',
    sakiko:  '#77BBDD',
    zombie:  '#9fbf6a'
  };

  function rgba(hex, a) {
    var h = hex.charAt(0) === '#' ? hex.slice(1) : hex;
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  /* --------------------------------------------------------------- 全局配置 */

  G.C = C;

  G.CFG = {
    // 逻辑画布、镜头倍率与每单位世界坐标可容纳的精细像素数。
    VIEW_W: 1664,
    VIEW_H: 936,
    ZOOM: 4,
    PIXEL_DETAIL: 2,
    SIM_STEP: 1 / 120,
    CAMERA_LOOK: 0.23,
    TILE: 32,
    // 地图同样放大：75 × 50 格（原来是 48 × 32 格），镜头拉近后仍有足够的活动空间
    ARENA_W: 2400,
    ARENA_H: 1600,
    PLAYER_R: 8,
    SHAKE_SCALE: 0.5,
    SHAKE_MAX: 4,
    // 局外永久强化键名（存档 localStorage 的 key）
    SAVE_KEY: 'bdz.save.v1'
  };
  // 镜头在世界坐标下能看到多大范围（放大 ZOOM 倍之后）
  G.CFG.VW = G.CFG.VIEW_W / G.CFG.ZOOM;
  G.CFG.VH = G.CFG.VIEW_H / G.CFG.ZOOM;

  G.snapPixel = function (value) {
    return Math.round(value * G.CFG.PIXEL_DETAIL) / G.CFG.PIXEL_DETAIL;
  };

  /* --------------------------------------------------------------- 输入管理 */

  var keys = Object.create(null);
  var pressed = Object.create(null);
  var pointer = { x: G.CFG.VIEW_W / 2, y: G.CFG.VIEW_H / 2, down: false, inside: true };

  function keyName(e) {
    var c = e.code;
    if (c === 'Space') return 'space';
    if (c === 'Escape') return 'escape';
    if (c === 'Tab') return 'tab';
    if (c && c.indexOf('Key') === 0) return c.slice(3).toLowerCase();
    if (c && c.indexOf('Arrow') === 0) return c.slice(5).toLowerCase();
    if (c && c.indexOf('Digit') === 0) return c.slice(5);
    if (c === 'ShiftLeft' || c === 'ShiftRight') return 'shift';
    if (c === 'Enter' || c === 'NumpadEnter') return 'enter';
    return (e.key || '').toLowerCase();
  }

  G.Input = {
    keys: keys,
    pointer: pointer,

    bind: function (canvas) {
      var dialogs = ['save-tools', 'game-settings', 'run-info', 'upgrades', 'decks', 'music-room'].map(function (id) { return document.getElementById(id); });
      window.addEventListener('keydown', function (e) {
        if (G.TowerUI?.isOpen()||document.getElementById('prologue')?.open||document.getElementById('chapter-one')?.open) return;
        var k = keyName(e);
        var dialog = dialogs.find(function (element) { return element && element.open; });
        if (dialog) {
          if (k === 'escape') {
            e.preventDefault();
            dialog.close();
          }
          return;
        }
        if (e.target && e.target.closest && e.target.closest('#boss-studio')) return;
        if (k === 'tab' || k === 'space' || k === 'escape' || k.indexOf('arrow') === 0) {
          if (e.preventDefault) e.preventDefault();
        }
        if (!keys[k] && !e.repeat) pressed[k] = true;
        keys[k] = true;
      });
      window.addEventListener('keyup', function (e) {
        var k = keyName(e);
        keys[k] = false;
      });
      window.addEventListener('blur', function () {
        G.Input.clear();
      });

      function toLocal(e) {
        var r = canvas.getBoundingClientRect();
        var sx = G.CFG.VIEW_W / (r.width || 1);
        var sy = G.CFG.VIEW_H / (r.height || 1);
        return { x: (e.clientX - r.left) * sx, y: (e.clientY - r.top) * sy };
      }

      canvas.addEventListener('pointerdown', function(e) {
        if (e.pointerType === 'mouse' || !G.Touch?.enabled) return;
        e.preventDefault();
        var p = toLocal(e);
        pointer.x = p.x; pointer.y = p.y; pointer.inside = true;
        pressed.click = true;
      });
      canvas.addEventListener('mousemove', function (e) {
        var p = toLocal(e);
        pointer.x = p.x; pointer.y = p.y; pointer.inside = true;
      });
      canvas.addEventListener('mousedown', function (e) {
        if (e.button !== undefined && e.button !== 0) return;
        var p = toLocal(e);
        pointer.x = p.x; pointer.y = p.y;
        pointer.down = true;
        pressed.click = true;
        if (e.preventDefault) e.preventDefault();
      });
      window.addEventListener('mouseup', function (e) {
        if (e.button === undefined || e.button === 0) pointer.down = false;
      });
      canvas.addEventListener('mouseleave', function () { pointer.inside = false; });
      canvas.addEventListener('contextmenu', function (e) { if (e.preventDefault) e.preventDefault(); });
    },

    /** 某键这一帧是否刚按下（边沿触发） */
    press: function (k) { pressed[k] = true; },
    wasPressed: function (k) { return !!pressed[k]; },

    clear: function () {
      for (var k in keys) keys[k] = false;
      pointer.down = false;
      if(G.Player)G.Player.queuedSlide=null;
      G.Touch?.reset();
      G.Input.endFrame();
    },
    /** 每帧末调用：清掉边沿标记 */
    endFrame: function () {
      for (var k in pressed) pressed[k] = false;
      pressed.click = false;
    },
    /** 方向输入，已归一化（斜着走不会更快） */
    axis: function () {
      var x = 0, y = 0;
      if (keys.a || keys.left) x -= 1;
      if (keys.d || keys.right) x += 1;
      if (keys.w || keys.up) y -= 1;
      if (keys.s || keys.down) y += 1;
      var len = Math.sqrt(x * x + y * y);
      if (!len && G.Touch?.axis) return G.Touch.axis;
      if (len > 0) { x /= len; y /= len; }
      return { x: x, y: y, len: Math.min(1, len) };
    }
  };

  G.clamp = clamp; G.lerp = lerp; G.rnd = rnd; G.rndInt = rndInt; G.chance = chance;
  G.dist = dist; G.dist2 = dist2; G.angleTo = angleTo; G.shuffle = shuffle; G.pick = pick;
  G.rgba = rgba; G.floorI = floorI; G.fmtTime = fmtTime;

  /* ------------------------------------------------------------------- 存档 */

  var memoryStore = {};
  var storageOK = true;
  try {
    window.localStorage.setItem('__bdz_probe', '1');
    window.localStorage.removeItem('__bdz_probe');
  } catch (e) {
    storageOK = false; // file:// 下某些浏览器会禁用 localStorage，退化成内存存档
  }

  function readRaw(key) {
    try { return storageOK ? window.localStorage.getItem(key) : (memoryStore[key] || null); }
    catch (e) { return memoryStore[key] || null; }
  }
  function writeRaw(key, val) {
    memoryStore[key] = val;
    try { if (storageOK) window.localStorage.setItem(key, val); }
    catch (e) { storageOK = false; Save.storageOK = false; }
  }

  var Save = {
    storageOK: storageOK,
    data: null,

    defaults: function () {
      return {
        v: 1,
        coins: 0,               // 当前可用金币
        totalCoins: 0,          // 累计获得（只增，展示用）
        totalKills: 0,
        tower: null,
        bestWave: 1,
        bestTime: 0,
        encoreBest: 0,
        runs: 0,
        wins: 0,
        unlocked: {},           // 永久商店：id -> 已买等级
        seen: {},               // 已解锁技能/提示标记
        bossLooks: [],          // 四个出场位的角色 ID，由读取处校验
        bossKits: [],           // 四个出场位的招式，空位用默认招式
        customDeck: [],
        activePool: 'all',
        cardPools: [],
        setlist: { first:0, volume:72, offset:0, manual:false },
        pref: { sound: true, shake: true, scanline: false }
      };
    },

    parseBackup: function (raw) {
      var data = JSON.parse(raw);
      if (data && data.format === 'bdz-save') data = data.progress;
      if (!data || data.v !== 1 || !Number.isSafeInteger(data.coins) || data.coins < 0) {
        throw new Error('文件不是可用的 BACKSTAGE BLACKOUT 存档。');
      }

      var clean = Save.defaults();
      ['coins', 'totalCoins', 'totalKills', 'bestWave', 'runs', 'wins', 'encoreBest'].forEach(function (key) {
        if (Number.isSafeInteger(data[key]) && data[key] >= clean[key]) clean[key] = data[key];
      });
      if (Number.isFinite(data.bestTime) && data.bestTime >= 0) clean.bestTime = data.bestTime;
      G.META.forEach(function (item) {
        var level = data.unlocked && data.unlocked[item.id];
        if (Number.isSafeInteger(level) && level > 0) clean.unlocked[item.id] = Math.min(item.max, level);
      });
      if (data.seen && typeof data.seen === 'object') {
        Object.keys(data.seen).forEach(function (key) {
          if (typeof data.seen[key] === 'boolean' && !Object.prototype.hasOwnProperty.call(Object.prototype, key)) {
            clean.seen[key] = data.seen[key];
          }
        });
      }
      Object.keys(clean.pref).forEach(function (key) {
        var value = data.pref && data.pref[key];
        if (typeof value === 'boolean') clean.pref[key] = value;
      });
      clean.bossLooks = G.BossCatalog.slots(data.bossLooks);
      clean.bossKits = G.BossCatalog.kits(data.bossKits);
      if (G.Decks && G.Decks.validate(data.customDeck)) clean.customDeck = data.customDeck.slice();
      if (G.Pools) G.Pools.restore(data,clean);
      if (G.Tower && data.tower) clean.tower = G.Tower.validate(data.tower);
      if (G.Music) clean.setlist = G.Music.settings(data.setlist);
      return clean;
    },

    backup: function () {
      return JSON.stringify({ format: 'bdz-save', progress: Save.data }, null, 2);
    },

    load: function () {
      var base = Save.defaults();
      var raw = readRaw(G.CFG.SAVE_KEY);
      if (raw) {
        try {
          var d = Save.parseBackup(raw);
          Save.data = d;
          return d;
        } catch (e) { /* 存档坏了就当新的 */ }
      }
      Save.data = base;
      return base;
    },

    save: function () {
      if (!Save.data) return;
      writeRaw(G.CFG.SAVE_KEY, JSON.stringify(Save.data));
    },

    levelOf: function (id) { return (Save.data && Save.data.unlocked[id]) || 0; },

    buy: function (item) {
      var d = Save.data, lvl = Save.levelOf(item.id);
      if (lvl >= item.max) return { ok: false, msg: '已经买满了' };
      var cost = item.cost + (item.costStep || 0) * lvl;
      if (d.coins < cost) return { ok: false, msg: '金币不够（还差 ' + (cost - d.coins) + '）' };
      d.coins -= cost;
      d.unlocked[item.id] = lvl + 1;
      Save.save();
      return { ok: true, msg: item.name + ' → Lv.' + (lvl + 1) };
    },

    reset: function () {
      Save.data = Save.defaults();
      Save.save();
    }
  };

  G.Save = Save;

  /* ------------------------------------------------------------------- 音效 */
  /* 内置音乐用 WebAudio 合成。常规模式由 43-music.js 接管节拍与用户导入的音频。 */

  var soundtrack = {
    rehearsal: { interval: 0.31, bass: [45, 41, 48, 43], lead: [
      69, 0, 72, 76, 74, 72, 0, 69, 65, 69, 72, 0, 71, 69, 0, 65,
      67, 0, 72, 76, 79, 76, 0, 72, 71, 74, 0, 76, 72, 71, 0, 67
    ] },
    boss: { interval: 0.205, bass: [45, 41, 43, 40], lead: [
      69, 0, 69, 72, 76, 0, 72, 69, 65, 0, 72, 77, 76, 0, 72, 69,
      67, 0, 71, 74, 79, 0, 74, 71, 64, 0, 68, 71, 74, 71, 68, 0
    ] }
  };

  function noteFrequency(note) { return 440 * Math.pow(2, (note - 69) / 12); }

  var Sfx = {
    ctx: null,
    master: null,
    music: null,
    enabled: false,

    init: function () {
      if (Sfx.ctx) return Sfx.ctx;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        Sfx.ctx = new AC();
        Sfx.master = Sfx.ctx.createGain();
        Sfx.master.gain.value = 0.3;
        Sfx.master.connect(Sfx.ctx.destination);
        Sfx.music = Sfx.ctx.createGain();
        Sfx.music.gain.value = 0.16;
        Sfx.music.connect(Sfx.master);
      } catch (e) { Sfx.ctx = null; }
      return Sfx.ctx;
    },

    setEnabled: function (on) {
      Sfx.enabled = !!on;
      if (on) Sfx.init();
      if (Sfx.ctx) {
        Sfx.master.gain.setTargetAtTime(on ? 0.3 : 0, Sfx.ctx.currentTime, 0.02);
        if (on && Sfx.ctx.state === 'suspended') Sfx.ctx.resume().catch(function () {});
      }
      if (!on) Sfx.stopMusic();
      return Sfx.enabled;
    },

    // 简版：osc 扫频 + 指数衰减包络
    blip: function (o) {
      if (!Sfx.enabled) return;
      var ctx = Sfx.init();
      if (!ctx) return;
      var t = Math.max(ctx.currentTime, o.time || 0);
      var dur = o.dur || 0.1;
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = o.type || 'square';
      osc.frequency.setValueAtTime(o.f0 || 440, t);
      if (o.f1) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t + dur);
      var vol = (o.gain === undefined ? 0.25 : o.gain);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(o.bus || Sfx.master);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    },

    noise: function (o) {
      if (!Sfx.enabled) return;
      var ctx = Sfx.init();
      if (!ctx) return;
      var t = ctx.currentTime;
      var dur = o.dur || 0.12;
      if (!Sfx.noiseSample) {
        var buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        var samples = buffer.getChannelData(0);
        var seed = 0x24a591;
        for (var i = 0; i < samples.length; i++) {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          samples[i] = seed / 2147483648 - 1;
        }
        Sfx.noiseSample = buffer;
        Sfx.noiseOffset = 0;
      }
      var src = ctx.createBufferSource();
      src.buffer = Sfx.noiseSample;
      var flt = ctx.createBiquadFilter();
      flt.type = o.filter || 'bandpass';
      flt.frequency.value = o.freq || 900;
      flt.Q.value = o.q || 1;
      var gain = ctx.createGain();
      gain.gain.setValueAtTime(o.gain === undefined ? 0.3 : o.gain, t);
      gain.gain.linearRampToValueAtTime(0, t + dur);
      src.connect(flt); flt.connect(gain); gain.connect(Sfx.master);
      Sfx.noiseOffset = (Sfx.noiseOffset + 0.137) % 1;
      src.start(t, Sfx.noiseOffset * Math.max(0, src.buffer.duration - dur), dur);
    },

    /* --- 具体音效 --- */
    shootSakiko: function () { Sfx.blip({ type: 'triangle', f0: 780, f1: 1250, dur: 0.08, gain: 0.16 }); },
    slashAnon: function () { Sfx.noise({ dur: 0.1, freq: 1500, q: 0.8, gain: 0.2 }); Sfx.blip({ type: 'sawtooth', f0: 300, f1: 130, dur: 0.1, gain: 0.1 }); },
    hit: function () { Sfx.blip({ type: 'square', f0: 200, f1: 90, dur: 0.06, gain: 0.14 }); },
    crit: function () { Sfx.blip({ type: 'square', f0: 900, f1: 300, dur: 0.1, gain: 0.18 }); },
    knockdown: function () { Sfx.blip({ type: 'triangle', f0: 145, f1: 76, dur: 0.10, gain: 0.11 }); },
    coin: function () { Sfx.blip({ type: 'square', f0: 1050, dur: 0.05, gain: 0.12 }); Sfx.blip({ type: 'square', f0: 1560, dur: 0.08, gain: 0.1 }); },
    orb: function () { Sfx.blip({ type: 'sine', f0: 700, f1: 1100, dur: 0.05, gain: 0.07 }); },
    hurt: function () { Sfx.noise({ dur: 0.2, freq: 320, q: 0.6, gain: 0.3 }); Sfx.blip({ type: 'sawtooth', f0: 240, f1: 70, dur: 0.22, gain: 0.16 }); },
    levelup: function () {
      var n = [660, 880, 1100, 1320];
      for (var i = 0; i < n.length; i++) {
        (function (f, d) { setTimeout(function () { Sfx.blip({ type: 'triangle', f0: f, dur: 0.14, gain: 0.16 }); }, d); })(n[i], i * 70);
      }
    },
    wave: function () { Sfx.blip({ type: 'sawtooth', f0: 160, f1: 420, dur: 0.5, gain: 0.14 }); },
    boss: function () { Sfx.blip({ type: 'sawtooth', f0: 110, f1: 60, dur: 1.1, gain: 0.22 }); },
    pick: function () { Sfx.blip({ type: 'square', f0: 520, f1: 780, dur: 0.07, gain: 0.14 }); },
    ui: function () { Sfx.blip({ type: 'square', f0: 620, dur: 0.04, gain: 0.1 }); },
    deny: function () { Sfx.blip({ type: 'square', f0: 200, f1: 140, dur: 0.16, gain: 0.16 }); },
    swap: function () { Sfx.blip({ type: 'triangle', f0: 300, f1: 900, dur: 0.2, gain: 0.14 }); },
    gameover: function () { Sfx.blip({ type: 'sawtooth', f0: 420, f1: 60, dur: 1.4, gain: 0.2 }); },

    /* --- 排练与 Boss 战的原创循环 --- */
    _musicTimer: null,
    _musicStep: 0,
    _musicClock: 0,
    _musicSection: '',

    startMusic: function () {
      if (G.game && G.game.run && G.game.run.musicScene) return;
      if (!Sfx.enabled || Sfx._musicTimer) return;
      var ctx = Sfx.init();
      if (!ctx) return;
      Sfx._musicStep = 0;
      Sfx._musicSection = '';
      Sfx._musicClock = 0;
      Sfx._musicTimer = setInterval(function () {
        var game = G.game;
        if (!Sfx.enabled || ctx.state !== 'running' || !game || game.screen !== 'play' || game.paused || document.hidden) {
          Sfx._musicClock = 0;
          return;
        }
        var now = ctx.currentTime;
        var section = game.run.bossAlive ? 'boss' : 'rehearsal';
        if (Sfx._musicSection !== section) {
          Sfx._musicSection = section;
          Sfx._musicStep = 0;
          Sfx._musicClock = now + 0.10;
        } else if (Sfx._musicClock <= now) Sfx._musicClock = now + 0.02;

        var track = soundtrack[section];
        while (Sfx._musicClock <= now + 0.13) {
          var step = Sfx._musicStep++ % track.lead.length;
          var lead = track.lead[step], bass = track.bass[Math.floor(step / 8)];
          var time = Sfx._musicClock;
          if (lead) Sfx.blip({ time: time, type: 'triangle', f0: noteFrequency(lead), dur: track.interval * 0.72, gain: 0.18, bus: Sfx.music });
          if (step % (section === 'boss' ? 2 : 4) === 0) {
            Sfx.blip({ time: time, type: section === 'boss' ? 'triangle' : 'sine',
              f0: noteFrequency(bass), dur: track.interval * 1.4, gain: 0.24, bus: Sfx.music });
          }
          Sfx._musicClock += track.interval;
        }
      }, 40);
    },

    stopMusic: function () {
      if (G.Music) G.Music.stop();
      if (Sfx._musicTimer) { clearInterval(Sfx._musicTimer); Sfx._musicTimer = null; }
    }
  };

  G.Sfx = Sfx;

  /* --------------------------------------------------------------- 特效状态 */
  /* 屏幕震动、闪白、扫描线等"全局观感"参数集中放这里 */
  var fx = {
    shake: 0,
    shakeOn: true,
    flash: 0,
    flashColor: '#ffffff',
    scanline: true,
    hitStop: 0      // 命中顿帧（秒），造成打击感
  };

  fx.addShake = function (v) {
    if (!fx.shakeOn) return;
    fx.shake = Math.min(G.CFG.SHAKE_MAX, fx.shake + v * G.CFG.SHAKE_SCALE);
  };
  fx.addFlash = function (v, color) {
    fx.flash = Math.max(fx.flash, v);
    fx.flashColor = color || '#ffffff';
  };
  fx.update = function (dt) {
    fx.shake *= (dt <= 0 ? 1 : Math.max(0, 1 - dt * 7));
    if (fx.shake < 0.05) fx.shake = 0;
    fx.flash = Math.max(0, fx.flash - dt * 3.4);
    fx.hitStop = Math.max(0, fx.hitStop - dt);
  };

  G.fx = fx;

  /* ------------------------------------------------------- 世界：地图与碰撞 */
  /* 地图用瓦片网格，0 = 空地；1..8 = 障碍物，数字只影响贴图样式。
     版面 = 一个"校园体育馆"：四面围墙 + 几堆掩体 + 散落课桌。 */

  var venue = {
    stage: { left: 25, right: 49, top: 16, bottom: 23, drums: { x: 36, y: 17, w: 3, h: 2 } },
    crowd: { left: 23, right: 51, top: 24, bottom: 36 },
    backstage: { left: 24, right: 50, top: 7, bottom: 15 },
    lobby: { left: 18, right: 56, top: 39, bottom: 47 },
    mix: { left: 34, right: 40, top: 33, bottom: 36 }
  };

  function buildLayout() {
    var T = G.CFG.TILE;
    var cols = Math.floor(G.CFG.ARENA_W / T);
    var rows = Math.floor(G.CFG.ARENA_H / T);
    var tiles = new Uint8Array(cols * rows);
    var i, x, y;

    // 四面围墙（2 格厚）
    for (y = 0; y < rows; y++) {
      for (x = 0; x < cols; x++) {
        var edge = (x < 2 || y < 2 || x >= cols - 2 || y >= rows - 2);
        if (edge) tiles[y * cols + x] = 1;
      }
    }

    // 舞台和站席可通行，两侧通道绕过后台隔墙与调音台。
    var drums = venue.stage.drums;
    var blocks = [
      [7, 8, 4, 2, 2], [64, 8, 4, 2, 2], [12, 18, 2, 5, 5], [61, 18, 2, 5, 5],
      [8, 31, 4, 2, 2], [63, 31, 4, 2, 2], [17, 10, 3, 2, 4], [55, 10, 3, 2, 4],
      [25, 14, 8, 1, 6], [42, 14, 8, 1, 6], [27, 10, 3, 2, 2], [45, 10, 3, 2, 2],
      [28, 21, 2, 2, 3], [45, 21, 2, 2, 3], [34, 22, 1, 1, 8], [41, 22, 1, 1, 8],
      [drums.x, drums.y, drums.w, drums.h, 9], [23, 27, 1, 5, 5], [51, 27, 1, 5, 5],
      [34, 33, 7, 1, 4], [34, 34, 1, 2, 6], [40, 34, 1, 2, 6],
      [24, 42, 6, 2, 7], [45, 42, 6, 2, 7], [15, 40, 2, 3, 2], [58, 40, 2, 3, 2]
    ];
    for (i = 0; i < blocks.length; i++) {
      var b = blocks[i];
      for (y = 0; y < b[3]; y++) {
        for (x = 0; x < b[2]; x++) {
          var tx = b[0] + x, ty = b[1] + y;
          if (tx >= 0 && ty >= 0 && tx < cols && ty < rows) tiles[ty * cols + tx] = b[4];
        }
      }
    }
    return { cols: cols, rows: rows, tiles: tiles };
  }

  function tileAt(t) {
    var T = G.CFG.TILE;
    var cx = Math.floor(t.x / T), cy = Math.floor(t.y / T);
    if (cx < 0 || cy < 0 || cx >= World.cols || cy >= World.rows) return 1;
    return World.tiles[cy * World.cols + cx];
  }

  var World = {
    venue: venue,
    cols: 0,
    rows: 0,
    tiles: null,
    layout: null,

    rebuild: function () { World.layout = buildLayout(); },

    reset: function () {
      if (!World.layout) World.rebuild();
      World.cols = World.layout.cols;
      World.rows = World.layout.rows;
      World.tiles = World.layout.tiles.slice();
      World.decals = [];
      World.decalCanvas = null;
      World.decalDirty = true;
    },

    tileAt: tileAt,
    solidTile: function (cx, cy) {
      if (cx < 0 || cy < 0 || cx >= World.cols || cy >= World.rows) return true;
      return World.tiles[cy * World.cols + cx] !== 0;
    },
    solidAt: function (x, y) {
      var T = G.CFG.TILE;
      return World.solidTile(Math.floor(x / T), Math.floor(y / T));
    },

    /** 检查一个圆是否压进墙体。出生与落地时需要同时检查周围的墙。 */
    blocked: function (x, y, r) {
      if (World.solidAt(x, y)) return true;
      var T = G.CFG.TILE;
      for (var row = Math.floor((y - r) / T); row <= Math.floor((y + r) / T); row++) {
        for (var col = Math.floor((x - r) / T); col <= Math.floor((x + r) / T); col++) {
          if (!World.solidTile(col, row)) continue;
          var dx = x - clamp(x, col * T, (col + 1) * T);
          var dy = y - clamp(y, row * T, (row + 1) * T);
          if (dx * dx + dy * dy < r * r) return true;
        }
      }
      return false;
    },

    /** 圆形与瓦片的碰撞推出：先 X 后 Y 分轴，这样能自然贴墙滑行 */
    moveCircle: function (pos, dx, dy, r) {
      var T = G.CFG.TILE;
      if (dx !== 0) {
        var nx = pos.x + dx;
        var cy = Math.floor(pos.y / T);
        var edge = dx > 0 ? nx + r : nx - r;
        var cxEdge = Math.floor(edge / T);
        if (!World.solidTile(cxEdge, cy) &&
            !World.solidTile(cxEdge, Math.floor((pos.y - r + 2) / T)) &&
            !World.solidTile(cxEdge, Math.floor((pos.y + r - 2) / T))) {
          pos.x = nx;
        } else {
          pos.x = dx > 0 ? (cxEdge * T - r - 0.01) : ((cxEdge + 1) * T + r + 0.01);
        }
      }
      if (dy !== 0) {
        var ny = pos.y + dy;
        var cx = Math.floor(pos.x / T);
        var edgeY = dy > 0 ? ny + r : ny - r;
        var cyEdge = Math.floor(edgeY / T);
        if (!World.solidTile(cx, cyEdge) &&
            !World.solidTile(Math.floor((pos.x - r + 2) / T), cyEdge) &&
            !World.solidTile(Math.floor((pos.x + r - 2) / T), cyEdge)) {
          pos.y = ny;
        } else {
          pos.y = dy > 0 ? (cyEdge * T - r - 0.01) : ((cyEdge + 1) * T + r + 0.01);
        }
      }
      pos.x = clamp(pos.x, r, G.CFG.ARENA_W - r);
      pos.y = clamp(pos.y, r, G.CFG.ARENA_H - r);
      return pos;
    },

    /** 两点之间有没有墙（按 6px 步长采样，够用且便宜） */
    lineClear: function (x1, y1, x2, y2) {
      var d = dist(x1, y1, x2, y2);
      var steps = Math.ceil(d / 6);
      if (steps <= 1) return true;
      for (var i = 1; i < steps; i++) {
        var t = i / steps;
        if (World.solidAt(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t)) return false;
      }
      return true;
    },

    /** 找一个空地出生点（离玩家足够远的环上随机取） */
    findSpawn: function (px, py, minDist, maxDist, radius) {
      radius = radius || G.CFG.PLAYER_R;
      for (var i = 0; i < 60; i++) {
        var a = rnd(0, Math.PI * 2);
        var r = rnd(minDist, maxDist);
        var x = clamp(px + Math.cos(a) * r, 48, G.CFG.ARENA_W - 48);
        var y = clamp(py + Math.sin(a) * r, 48, G.CFG.ARENA_H - 48);
        if (!World.blocked(x, y, radius)) {
          return { x: x, y: y };
        }
      }
      // 兜底：从场地中心往四个方向找一个空瓦片
      for (var cy = 2; cy < World.rows - 2; cy++) {
        for (var cx = 2; cx < World.cols - 2; cx++) {
          var tileX = (cx + 0.5) * G.CFG.TILE, tileY = (cy + 0.5) * G.CFG.TILE;
          if (!World.blocked(tileX, tileY, radius)) {
            return { x: tileX, y: tileY };
          }
        }
      }
      return { x: G.CFG.ARENA_W / 2, y: G.CFG.ARENA_H / 2 };
    }
  };

  G.World = World;

  /* ------------------------------------------------------- 寻路：流向场 --- */
  /* 为什么需要：早期版本让僵尸"撞墙就朝切线拐"，实测会绕着掩体无限打转，
     整波清不掉。这里改成标准的 BFS 距离场（流向场）：
     从玩家所在瓦片做一次广度优先，得到每个可走瓦片到玩家的步数，
     僵尸只要朝"步数更小的邻居"走，就一定能绕开障碍走到玩家身边。
     玩家每移动 32px 或每 0.3 秒重算一次，复用队列避免频繁分配。 */

  var Flow = {
    gen: 0,
    dist: null,
    queue: null,
    sample: 0,
    ok: false,
    targetCx: -1,
    targetCy: -1,
    _px: -9999,
    _py: -9999,
    _t: 0,
    // 编码：cell = 世代号 << 12 | 步数。
    // 为什么这么写：早期版本用一个单独的"世代标记"数组，结果被距离值覆盖，
    // BFS 会把走过的格子误判成"本世代已访问"而提前收工（僵尸于是不会绕障）。
    // 把世代号塞进同一条记录里，就不需要额外的标记数组，也不会有这个坑。
    SHIFT: 12,
    MASK: (1 << 12) - 1,

    init: function () {
      Flow.dist = new Uint32Array(World.cols * World.rows);
      Flow.queue = new Int32Array(Flow.dist.length);
      Flow.gen = 0;
      Flow.ok = false;
    },

    /** 取某格的步数；不是本世代则返回 -1（=走不到） */
    stepsAt: function (idx) {
      var cell = Flow.dist[idx];
      return (cell >>> Flow.SHIFT) === Flow.gen ? (cell & Flow.MASK) : -1;
    },

    recompute: function (px, py) {
      if (!Flow.dist || Flow.dist.length !== World.cols * World.rows) Flow.init();
      var cols = World.cols, rows = World.rows;
      var tiles = World.tiles, dist = Flow.dist;
      var cx = clamp(Math.floor(px / G.CFG.TILE), 0, cols - 1);
      var cy = clamp(Math.floor(py / G.CFG.TILE), 0, rows - 1);
      var gen = ++Flow.gen;
      if (gen >= (1 << (32 - Flow.SHIFT))) { dist.fill(0); Flow.gen = gen = 1; }

      // 起点被墙占了：就近找一格可走的
      if (tiles[cy * cols + cx] !== 0) {
        var best = null, bd = 1e9;
        for (var r = 1; r <= 6 && !best; r++) {
          for (var oy = -r; oy <= r; oy++) {
            for (var ox = -r; ox <= r; ox++) {
              var nx = cx + ox, ny = cy + oy;
              if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
              if (tiles[ny * cols + nx] !== 0) continue;
              var d2 = ox * ox + oy * oy;
              if (d2 < bd) { bd = d2; best = { x: nx, y: ny }; }
            }
          }
        }
        if (!best) { Flow.ok = false; return; }
        cx = best.x; cy = best.y;
      }

      var queue = Flow.queue;
      var qh = 0, qt = 0;
      var start = cy * cols + cx;
      var tag = gen << Flow.SHIFT;
      dist[start] = tag;                    // 步数 0
      queue[qt++] = start;
      while (qh < qt) {
        var idx = queue[qh++];
        var tx = idx % cols, ty = (idx / cols) | 0;
        var nd = (dist[idx] & Flow.MASK) + 1;
        for (var k = 0; k < 8; k++) {
          var ox2 = NEI8[k][0], oy2 = NEI8[k][1];
          var ax = tx + ox2, ay = ty + oy2;
          if (ax < 0 || ay < 0 || ax >= cols || ay >= rows) continue;
          var ai = ay * cols + ax;
          if (tiles[ai] !== 0) continue;
          if ((dist[ai] >>> Flow.SHIFT) === gen) continue;   // 本世代已访问
          // 斜着穿过墙角的路线无法容纳有半径的角色。建场和读场必须用同一规则。
          if (ox2 && oy2 && (tiles[idx + ox2] || tiles[idx + oy2 * cols])) continue;
          dist[ai] = tag | nd;
          queue[qt++] = ai;
        }
      }
      Flow.ok = true;
      Flow.sample = qt;
      Flow.targetCx = cx; Flow.targetCy = cy;
    },

    /** 每帧调用：玩家动得多或过了一段时间就重算 */
    update: function (px, py, dt) {
      Flow._t += dt;
      var moved = (Math.abs(px - Flow._px) + Math.abs(py - Flow._py)) > 32;   // 跨过一格就重算
      if (Flow._t > 0.3 || moved || !Flow.ok) {
        Flow._t = 0;
        Flow._px = px; Flow._py = py;
        Flow.recompute(px, py);
      }
    },

    /** 取 (x,y) 处的"下一步该往哪走"（归一化向量），走不到则返回 null */
    dirAt: function (x, y, radius) {
      if (!Flow.ok) return null;
      var T = G.CFG.TILE, cols = World.cols, rows = World.rows;
      var cx = Math.floor(x / T), cy = Math.floor(y / T);
      if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) return null;
      var idx = cy * cols + cx;
      if (World.tiles[idx] !== 0) return null;
      var cur = Flow.stepsAt(idx);
      if (cur < 0) return null;                 // 到不了（被围死的角落）
      if (cur === 0) return { x: 0, y: 0 };     // 已经站在玩家格里
      var target = -1, best = Infinity;
      for (var k = 0; k < 8; k++) {
        var ox = NEI8[k][0], oy = NEI8[k][1];
        var ax = cx + ox, ay = cy + oy;
        if (ax < 0 || ay < 0 || ax >= cols || ay >= rows) continue;
        var ai = ay * cols + ax;
        if (World.tiles[ai] !== 0) continue;
        if (Flow.stepsAt(ai) !== cur - 1) continue;
        if (ox && oy && (World.tiles[idx + ox] || World.tiles[idx + oy * cols])) continue;
        var remaining = dist2(ax, ay, Flow.targetCx, Flow.targetCy);
        if (remaining < best) {
          best = remaining;
          target = ai;
        }
      }
      if (target < 0) return null;
      var bx = (target % cols + 0.5) * T - x;
      var by = (Math.floor(target / cols) + 0.5) * T - y;
      // 大体型经过墙边时，格心到墙的半格距离不够，向空地多让出一点。
      if (radius > T / 2) {
        var clearance = radius - T / 2 + 1;
        if (World.tiles[target - 1]) bx += clearance;
        if (World.tiles[target + 1]) bx -= clearance;
        if (World.tiles[target - cols]) by += clearance;
        if (World.tiles[target + cols]) by -= clearance;
      }
      var len = Math.sqrt(bx * bx + by * by);
      return { x: bx / len, y: by / len };
    },

    drawDebug: function (ctx) {
      // 调试用：把流向画成小箭头（默认不调用）
      if (!Flow.ok) return;
      var T = G.CFG.TILE;
      ctx.save();
      ctx.globalAlpha = 0.25;
      ctx.strokeStyle = '#7ee0a0';
      for (var cy = 0; cy < World.rows; cy++) {
        for (var cx = 0; cx < World.cols; cx++) {
          var d = Flow.dirAt(cx * T + 16, cy * T + 16);
          if (!d) continue;
          ctx.beginPath();
          ctx.moveTo(cx * T + 16, cy * T + 16);
          ctx.lineTo(cx * T + 16 + d.x * 10, cy * T + 16 + d.y * 10);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  };

  var NEI8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

  G.Flow = Flow;

  /* --------------------------------------------------------------- 定点数字 */
  /* 小工具：把一个数按伤害/金币的样式画出来，UI 层会用到 */
  G.roundTo = function (v, step) { return Math.round(v / step) * step; };

  G.log = function () {
    if (window.console && console.log) console.log.apply(console, arguments);
  };
})();
