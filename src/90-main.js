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
    var area = G.Touch?.bounds();
    var ratio = CFG.VIEW_W / CFG.VIEW_H;
    // Use the usable viewport at normal zoom, preserving browser magnification for accessibility.
    var view = window.visualViewport;
    var width = area?.w || (view?.scale === 1 && view.width) || window.innerWidth;
    var height = area?.h || (view?.scale === 1 && view.height) || window.innerHeight;
    var cw = Math.max(1, Math.floor(Math.min(width, height * ratio)));
    var ch = Math.max(1, Math.round(cw / ratio));
    if(area) G.Touch.place(canvas,cw,ch,area);
    canvas.style.width = cw + 'px';
    canvas.style.height = ch + 'px';
    // 合成画布直接对齐显示设备的像素，避免浏览器又做一次缩放。
    var density = Math.min(window.devicePixelRatio || 1, (area ? CFG.VIEW_W : 2560) / cw);
    var pw = Math.max(1, Math.round(cw * density));
    var ph = Math.max(1, Math.round(ch * density));
    if (canvas.width !== pw) canvas.width = pw;
    if (canvas.height !== ph) canvas.height = ph;
    ctx.setTransform(pw / CFG.VIEW_W, 0, 0, ph / CFG.VIEW_H, 0, 0);
    ctx.imageSmoothingEnabled = false;
  }
  window.addEventListener('resize', fit);
  window.visualViewport?.addEventListener('resize', fit);
  document.addEventListener('fullscreenchange', fit);
  window.addEventListener('orientationchange', fit);

  /* ------------------------------------------------------------ 游戏对象 --- */

  var game = {
    screen: 'menu',      // menu | play
    paused: false,
    run: null,
    lastChar: 'sakiko',
    t: 0,

    startRun: function (charId, relay, encore, tower) {
      G.Sfx.stopMusic();
      if (!this.run) this.run = new G.Run();
      if (!tower) charId = charId === 'anon' ? 'anon' : 'sakiko';
      if (!relay && !encore && !tower) this.lastChar = charId;
      this.run.reset(charId, relay, encore, tower);
      this.run.ended = false;
      this.screen = 'play';
      G.UI.screen = 'playing';
      this.paused = false;          // 每次开新局都从"未暂停"开始
      G.Player.god = false;
      if (G.Sfx.enabled&&!G.Director?.isOpen()&&!G.RingStory?.isOpen()) G.Sfx.startMusic();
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
      if (G.Sfx.enabled&&!G.Director?.isOpen()&&!G.RingStory?.isOpen()) G.Sfx.startMusic();
    },

    startRelay: function (charId, looks, kits) {
      G.BossStudio.close();
      var relay = { charId: charId, looks: G.BossCatalog.slots(looks),
        kits: G.BossCatalog.kits(kits === undefined ? G.Save.data.bossKits : kits), cleared: 0 };
      this.startRun(charId, relay);
      this.run.beginRelay();
    },

    restartCurrent: function () {
      if (this.run.tutorial) return G.Tutorial.start();
      if (this.run.tower) return G.Tower.restart(this.run);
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
    G.Touch?.sync(game);
    if(game.screen==='menu')G.Residence.tick(dt);
    if(comic?.open||document.getElementById('chapter-one')?.open){acc=0;G.Input.endFrame();return;}
    if (document.getElementById('game-settings')?.open || G.TowerUI.isOpen() || G.BossStudio.isOpen() || G.RunInfo.isOpen() || G.Guide.isOpen() || G.Decks.isOpen() || G.MusicRoom.isOpen()) {
      if(G.TowerUI.isOpen())G.TowerUI.animate(dt);
      G.Music.frame(game.run,0,true);
      acc = 0;
      G.Input.endFrame();
      return;
    }
    acc += dt;

    if(game.screen==='play' && game.run?.phase!=='dead' && (G.Input.wasPressed('i')||G.Input.wasPressed('k'))){
      G.RunInfo.open(G.Input.wasPressed('k')?'cards':'stats');
      acc=0;
      return;
    }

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

    if(!game.paused && run?.tutorial && G.Tutorial.input(run,dt)){
      G.Music.frame(run,0,true);
      acc=0;
      G.UI.tick(dt);
      drawOnce();
      G.Input.endFrame();
      return;
    }
    var halted = game.paused || (run && (run.phase === 'levelup' || run.phase === 'shop' || run.phase === 'dead'));
    G.Music.frame(run,dt,halted || document.hidden);
    const action=key=>G.Input.wasPressed(key) && G.Tutorial.allowed(run,key);
    if (!halted && !document.hidden && action('space')) G.Music.tap(run);

    // 换人（暂停与选卡时不响应）
    if (!halted && run && action('tab')) run.swapChar();
    if (!halted && run?.tower && !document.hidden && action('t')) G.Support.cast(run);
    if (!halted && run?.tower && action('c')) G.Field.camera(run);
    if (!halted && run && action('v')) G.Armory.switchTrial(run);
    if (!halted && run && action('e')) run.castStageSkill();
    if (!halted && run && !document.hidden && action('r')) G.Finale.cast(run);
    if(run)G.Player.slideInput(run,!halted&&!document.hidden&&!G.TowerUI.isOpen(),action('shift'));
    if (!halted && run && (action('q') || action('j'))) run.castSkill();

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
          halted = G.TowerUI.isOpen() || run.phase === 'levelup' || run.phase === 'shop' || run.phase === 'dead';
        }
      }
    }
    if (steps >= 12) acc = 0;
    if(!halted && run?.tutorial) G.Tutorial.check(run);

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

  // 只在冷启动时展示。剧情编排直达链接和调试开局不经过漫画。
  const comic=document.getElementById('prologue');
  function opening(next){
    if(!comic||typeof comic.showModal!=='function')return next();
    const [first,second]=comic.querySelectorAll('img');
    const turn=comic.querySelector('#turnComic'),portal=comic.querySelector('#starPortal');
    const prev=comic.querySelector('#comicBack'),forward=comic.querySelector('#comicForward');
    const counter=comic.querySelector('#comicPage');
    function page(two){
      first.hidden=turn.hidden=two;
      second.hidden=portal.hidden=!two;
      prev.disabled=!two;
      forward.textContent=two?'进入游戏 ✦':'下一页 ›';
      counter.textContent=two?'02 / 02':'01 / 02';
      if(comic.open)(two?portal:forward).focus({preventScroll:true});
    }
    function finish(){
      if(!comic.open)return;
      comic.close();G.Input.clear();next();
    }
    function advance(){if(first.hidden)finish();else page(true);}
    turn.onclick=forward.onclick=advance;
    portal.onclick=comic.querySelector('#comicSkip').onclick=finish;
    prev.onclick=()=>page(false);
    comic.oncancel=e=>{e.preventDefault();finish();};
    comic.onkeydown=e=>{
      if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
        e.preventDefault();
        if(!e.repeat)page(e.key==='ArrowRight');
      }else if(e.repeat&&(e.code==='Space'||e.key==='Enter'))e.preventDefault();
    };
    G.Input.clear();page(false);comic.showModal();forward.focus({preventScroll:true});
  }

  function boot() {
    // 1) 从内置点阵建立精灵，网页打开即可离线绘制主角。
    var n = G.Sprites.build();

    // 2) 读存档
    const sample=/^#trial([234])$/.exec(window.location?.hash||'');
    if(window.location?.hash==='#twin')G.CFG.SAVE_KEY+='.preview4';
    else if(window.location?.hash==='#frontrow')G.CFG.SAVE_KEY+='.preview3';
    if(sample){
      G.sampleFloor=Number(sample[1])-1;
      G.CFG.SAVE_KEY+='.trial'+sample[1];
    }
    var save = G.Save.load();
    if(sample&&!save.tower?.cleared){
      save.tower=G.Tower.validate({storyVersion:2,cleared:G.sampleFloor,maplePhoto:true,learned:true,legacyKasumi:false});
      save.tower.base.done=true;save.seen.chapter1=true;G.Save.save();
    }

    // 菜单保持静音，在玩家操作时解锁浏览器音频。
    G.Touch?.bind(fit);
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
    function openDirector(){
      if(window.location?.hash!=='#story'||game.screen!=='menu'||G.Director.isOpen())return;
      if(comic?.open)comic.close();
      if(G.freePractice&&!G.TowerUI.isOpen())G.TowerUI.open();
      G.Director.edit(0);
    }
    if(/^#theatre(?:-[1-9])?$/.test(window.location?.hash||'')||document.documentElement?.hasAttribute?.('data-theatre'))G.Director.gallery();
    else if(window.location?.hash==='#story')openDirector();
    else if(game.screen==='menu'&&!G.freePractice&&(save.tower?.returnPhoto||save.tower?.homecoming!=null||[0,2,3].includes(save.tower?.pending?.floor)))G.TowerUI.open();
    else if(window.location?.hash==='#floorplan'&&G.Residence.available())G.Residence.open();
    else if(window.location?.hash==='#strips')G.RingStory.strips();
    else if(sample)G.TowerUI.open({floor:G.Tower.floors[G.sampleFloor]});
    else if(['#frontrow','#twin'].includes(window.location?.hash))G.RingStory.frontRow(window.location.hash==='#twin');
    else if(window.location?.hash==='#factory')G.RingStory.play(G.RingStory.sequence(3).map(s=>s.n),G.RingStory.library);
    else if(window.location?.hash==='#shore')G.RingStory.play(G.RingStory.sequence(4).map(s=>s.n),G.RingStory.library);
    else if(window.location?.hash==='#stories')G.RingStory.library();
    else if(/^#ring-\d{1,2}(?:\.\d+)?$/.test(window.location?.hash||''))G.RingStory.play([+window.location.hash.slice(6)]);
    else if(game.screen==='menu'&&(!window.location?.hash||/^#floor[1-4]$/.test(window.location.hash))&&G.openEdition)
      G.openEdition(()=>opening(drawOnce),Number(window.location.hash.slice(6))||0);
    window.addEventListener('hashchange',openDirector);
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
