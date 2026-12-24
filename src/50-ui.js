/* =============================================================================
 * 50-ui.js —— 界面层（全部画在 canvas 上，保持统一像素风）
 *   主菜单 / 永久商店 / 选人 / HUD / 升级三选一 / 中场商店 / 暂停 / 结算
 * ========================================================================== */
(function () {
  var G = window.G;
  if (!G) throw new Error('50-ui.js 必须在 00-core.js 之后加载');

  var C = G.C, CFG = G.CFG;
  var clamp = G.clamp, rnd = G.rnd, fmtTime = G.fmtTime;

  var FONT = '"Noto Sans SC","M PLUS Rounded 1c","Microsoft YaHei",sans-serif';
  var MONO = '"JetBrains Mono","Consolas",monospace';

  var ui = {
    screen: 'menu',          // menu | playing | paused | shop(局外) | chars | help
    menuCursor: 0,
    pauseCursor: 0,
    sel: 0,
    shopCursor: 0,
    shopScroll: 0,
    toastText: '',
    toastT: 0,
    t: 0,
    hitRects: [],
    lastHit: [],
    flashCursor: 0
  };


  /* ------------------------------------------------------------ 绘制工具 --- */

  function txt(ctx, str, x, y, opt) {
    opt = opt || {};
    ctx.font = (opt.weight ? String(opt.weight).trim() + ' ' : '') + (opt.size || 14) + 'px ' + (opt.mono ? MONO : FONT);
    ctx.textAlign = opt.align || 'left';
    ctx.textBaseline = opt.baseline || 'alphabetic';
    var color = opt.color || C.text;
    if (opt.shadow !== false) {
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillText(str, Math.round(x) + (opt.shadowOff || 1), Math.round(y) + (opt.shadowOff || 1));
    }
    ctx.fillStyle = color;
    ctx.fillText(str, Math.round(x), Math.round(y));
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }

  function panel(ctx, x, y, w, h, opt) {
    opt = opt || {};
    var r = opt.r === undefined ? 6 : opt.r;
    ctx.save();
    ctx.globalAlpha = opt.alpha === undefined ? 1 : opt.alpha;
    ctx.fillStyle = opt.fill || C.panel;
    roundRect(ctx, x, y, w, h, r);
    ctx.fill();
    ctx.lineWidth = opt.lw || 1;
    ctx.strokeStyle = opt.border || C.line;
    roundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, r);
    ctx.stroke();
    if (opt.glow) {
      ctx.globalAlpha = 0.35;
      ctx.strokeStyle = opt.glow;
      roundRect(ctx, x - 1.5, y - 1.5, w + 3, h + 3, r + 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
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

  function bar(ctx, x, y, w, h, ratio, fill, back, opt) {
    opt = opt || {};
    ctx.fillStyle = back || 'rgba(0,0,0,0.62)';
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, Math.max(0, Math.round(w * clamp(ratio, 0, 1))), h);
    if (opt.gloss) {
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(x, y, Math.max(0, Math.round(w * clamp(ratio, 0, 1))), 1);
    }
    if (opt.border) {
      ctx.strokeStyle = opt.border;
      ctx.lineWidth = 1;
      ctx.strokeRect(x - 0.5, y - 0.5, w + 1, h + 1);
    }
  }

  /* --------------------------------------------------------------- 渐变字 --- */

  function gradientTitle(ctx, text, cx, y, size, c1, c2) {
    ctx.save();
    ctx.font = '800 ' + size + 'px ' + FONT;
    ctx.textAlign = 'center';
    var w = ctx.measureText(text).width;
    var g = ctx.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
    g.addColorStop(0, c1);
    g.addColorStop(1, c2);
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    ctx.strokeText(text, cx, y);
    ctx.fillStyle = g;
    ctx.fillText(text, cx, y);
    ctx.restore();
  }

  /* ----------------------------------------------------------- 悬停/点击 --- */

  function beginHit() { ui.hitRects.length = 0; }
  function contains(rect,p){
    return p.x>=rect.x && p.x<=rect.x+rect.w && p.y>=rect.y && p.y<=rect.y+rect.h && (!rect.test || rect.test(p));
  }
  function addHit(x,y,w,h,cb,test) { ui.hitRects.push({x,y,w,h,cb,test}); }
  function flushHit() {
    ui.lastHit = ui.hitRects.slice();
    var p = G.Input.pointer;
    ui.hoverId = -1;
    for (var i = 0; i < ui.hitRects.length; i++) {
      var r = ui.hitRects[i];
      if (contains(r,p)) ui.hoverId = i;
    }
    if (G.Input.wasPressed('click')) {
      for (i = 0; i < ui.hitRects.length; i++) {
        var rr = ui.hitRects[i];
        if (contains(rr,p)) {
          G.Sfx.ui();
          rr.cb();
          break;
        }
      }
    }
  }
  function hovering(i) { return ui.hoverId === i; }

  /* --------------------------------------------------------------- 提示条 --- */

  ui.toast = function (msg) {
    ui.toastText = msg;
    ui.toastT = 1.8;
  };

  /* --------------------------------------------------------------- 主菜单 --- */

  const canvas = document.getElementById('game');
  function drawMenu(ctx, game) {
    const room=G.Basement,spots=room.spots,p=G.Input.pointer,key=G.Input.wasPressed;
    const step=Number(key('down')||key('s'))-Number(key('up')||key('w'));
    const sideways=Number(key('right')||key('d'))-Number(key('left')||key('a'));
    const who=p.inside||key('click')?room.hit(p,ui.roomTime||0):-1;
    if(who>=0&&key('click'))room.talk(who,ui.roomTime||0);
    const hover=who>=0?-1:p.inside||key('click') ? spots.findIndex(b=>contains(b,p)) : -1;
    if(ui.menuCursor>=spots.length)ui.menuCursor=0;
    if(step || sideways){
      ui.menuKeys=true;
      if(step)ui.menuCursor=(ui.menuCursor+step+spots.length)%spots.length;
      else {
        const target=sideways>0?'shop':'begin';
        ui.menuCursor=spots.findIndex(b=>b.id===target);
      }
    }else if(p.x!==ui.menuMouseX||p.y!==ui.menuMouseY||key('click')){
      ui.menuKeys=false;
      if(hover>=0)ui.menuCursor=hover;
    }
    ui.menuMouseX=p.x;ui.menuMouseY=p.y;
    canvas.style.cursor=hover>=0||who>=0?'pointer':'default';
    const confirm=key('enter')&&!key('click');
    room.draw(ctx,ui.roomTime||0,spots[ui.menuKeys?ui.menuCursor:hover]?.id,unlocked(),who);
    if(!G.Save.storageOK && !G.freePractice)txt(ctx,'本地存储已禁用，进度无法保存',832,913,{size:18,color:C.bad,align:'center'});
    beginHit();
    spots.forEach((b,i)=>addHit(b.x,b.y,b.w,b.h,()=>{
      ui.menuCursor=i;
      if(who<0)menuAction(game,b.id);
    },b.test));
    flushHit();
    if (key('escape') && ui.screen==='menu')openSettings();
    else if (key('n') && ui.screen === 'menu') G.MusicRoom.open();
    else if (key('b') && ui.screen === 'menu') G.Decks.open();
    else if (key('k') && ui.screen === 'menu') openMetaShop();
    else if (confirm) menuAction(game,spots[ui.menuCursor].id);
  }

  function menuAction(game, id) {
    if(id==='chapter1'||(!unlocked()&&['begin','tower','start','startSakiko','encore'].includes(id)))chapter();
    else if (id === 'plan') G.Residence.open();
    else if (id === 'food') G.Residence.open('food');
    else if (id === 'album') G.MapleAlbum.open();
    else if (id === 'begin') G.TowerUI.open();
    else if (id === 'tutorial') G.Tutorial.start();
    else if (id === 'tower') G.TowerUI.open();
    else if (id === 'guide') G.Guide.open();
    else if (id === 'music') G.MusicRoom.open();
    else if (id === 'decks') G.Decks.open();
    else if (id === 'save') openSaveTools();
    else if (id === 'theatre') G.Director.gallery();
    else if (id === 'director') G.Director.edit(0);
    else if (id === 'start') game.startRun('anon');
    else if (id === 'startSakiko') game.startRun('sakiko');
    else if (id === 'encore') game.startEncore();
    else if (id === 'bossStudio') G.BossStudio.open();
    else if (id === 'chars') { ui.screen = 'chars'; ui.back = 'menu'; }
    else if (id === 'shop') openMetaShop();
    else if (id === 'help') { ui.screen = 'help'; ui.back = 'menu'; }
    else if (id === 'settings') openSettings();
  }

  function savePreference(key, value) {
    G.Save.data.pref[key] = value;
    G.Save.save();
    if (key === 'sound' && G.Sfx.setEnabled(value) && G.game.screen === 'play' && !G.game.run.ended) {
      G.Sfx.startMusic();
    }
  }

  ui.toggleSound = function () {
    var on = !G.Sfx.enabled;
    savePreference('sound', on);
    ui.toast(on ? '音效已打开' : '音效已关闭');
  };

  function openSettings() {
    var dialog = document.getElementById('game-settings');
    if (!dialog || dialog.open) return;
    var extras = document.getElementById('menu-extras'), save = G.Save.data;
    extras.hidden = G.game.screen !== 'menu';
    extras.querySelector('[data-action="tutorial"]').textContent=save.tower?.learned?'重玩教程':'新手教程';
    extras.querySelector('[data-action="chapter1"]').textContent=unlocked()?'重看剧情一':'看剧情一';
    for(const b of extras.querySelectorAll('[data-action]')){
      const locked=!unlocked()&&['tower','start','startSakiko','encore'].includes(b.dataset.action);
      b.disabled=locked;b.title=locked?'先看剧情一，了解强化商店':'';
    }
    document.getElementById('menu-records').textContent = '最高波次 '+(save.bestWave||1)+'　击败 '+(save.totalKills||0)+'　最长存活 '+fmtTime(save.bestTime||0)+'　金币 '+(save.coins||0);
    extras.onclick = function(e) {
      var id = e.target.closest('button')?.dataset.action;
      if(!id || extras.hidden)return;
      dialog.close();
      G.Input.clear();
      menuAction(G.game,id);
    };
    ['sound', 'shake', 'scanline'].forEach(function (key) {
      var input = document.getElementById('setting-' + key);
      input.checked = G.Save.data.pref[key];
      input.onchange = function () { savePreference(key, input.checked); };
    });
    G.Input.clear();
    dialog.showModal();
  }

  /* ----------------------------------------------------------- 角色介绍页 --- */

  function drawChars(ctx, game) {
    var W = CFG.VIEW_W, H = CFG.VIEW_H;
    ctx.fillStyle = 'rgba(8,7,14,0.94)';
    ctx.fillRect(0, 0, W, H);
    txt(ctx, '角色', 40, 52, { size: 26, weight: 'bold', color: C.text });

    // 宽画布上两张卡要居中，别贴着左边
    var cardW = 430, cardGap = 20;
    var cardX0 = Math.round((W - (cardW * G.CHAR_ORDER.length + cardGap * (G.CHAR_ORDER.length - 1))) / 2);
    for (var i = 0; i < G.CHAR_ORDER.length; i++) {
      var id = G.CHAR_ORDER[i], ch = G.CHARS[id];
      var x = cardX0 + i * (cardW + cardGap);
      panel(ctx, x, 74, cardW, 372, { border: ch.color, glow: ch.color });
      // 立绘
      G.Sprites.draw(ctx, id, x + 84, 210, 1, 0, { size: 108, bob: Math.sin(ui.t * 2.4) > 0 ? 0 : -1 });
      // 左边贴角色配色的小色块，直观展示配色
      ctx.fillStyle = ch.color;
      ctx.fillRect(x + 12, 90, 4, 340);
      txt(ctx, ch.name, x + 156, 118, { size: 20, weight: 'bold', color: ch.color });
      txt(ctx, ch.title, x + 156, 140, { size: 13, color: C.dim });
      txt(ctx, '武器：' + ch.weaponName, x + 156, 172, { size: 13, color: C.text });
      txt(ctx, '技能：' + ch.skill.name + '（' + ch.skill.key + '）', x + 156, 194, { size: 13, color: C.gold });
      wrapText(ctx, ch.skill.tip, x + 156, 216, 250, 16, { size: 12, color: C.dim });
      wrapText(ctx, ch.desc, x + 156, 258, 250, 16, { size: 12, color: C.dim });
      txt(ctx, '生命 ' + ch.hpMax + ' · 伤害 ' + ch.dmg + ' · 攻速 ' + (1 / ch.cd).toFixed(1) + '/s',
        156 + x, 328, { size: 12, color: C.text, mono: true });
      txt(ctx, '移速 ' + ch.speed + ' · 射程 ' + ch.range + ' · 暴击 ' + Math.round(ch.crit * 100) + '%',
        156 + x, 348, { size: 12, color: C.text, mono: true });
      txt(ctx, 'E  ' + ch.stageSkill.name + '    R  ' + G.Finale.name(ch.id), x + 156, 378, { size: 13, color: ch.color });
      wrapText(ctx, ch.stageSkill.tip, x + 156, 397, 250, 15, { size: 12, color: C.dim });
    }

    beginHit();
    var bw = 160, bh = 34, bx = W / 2 - bw / 2, by = H - 56;
    var hot = hovering(0);
    panel(ctx, bx, by, bw, bh, { fill: hot ? 'rgba(46,40,68,0.95)' : C.panel, border: hot ? C.pink : C.line });
    txt(ctx, '返回（Esc）', W / 2, by + 23, { size: 14, align: 'center', color: C.text });
    addHit(bx, by, bw, bh, function () { ui.screen = ui.back || 'menu'; });
    flushHit();

    if (G.Input.wasPressed('escape')) ui.screen = ui.back || 'menu';
  }

  /* --------------------------------------------------------------- 帮助页 --- */

  function drawHelp(ctx) {
    var W = CFG.VIEW_W, H = CFG.VIEW_H;
    ctx.fillStyle = 'rgba(8,7,14,0.94)';
    ctx.fillRect(0, 0, W, H);
    var left = W / 2 - 622, right = left + 632;
    txt(ctx, '操作与玩法', left, 154, { size: 30, weight: 'bold', color: C.text });
    panel(ctx, left, 186, 610, 520, { border: C.line });

    var rows = [
      ['W A S D / 方向键', '移动'],
      ['鼠标', '瞄准'],
      ['鼠标左键（可长按）', '三拍连击，滑步后 1 秒内可直接接第三拍'],
      ['Shift', '朝移动方向滑步，原地时朝准星滑步。'],
      ['空格', '合圈充能 5%，终演中合圈续拍，节奏逐渐加快'],
      ['Q', '技能（爱音回旋斩 / 祥子音符风暴）'],
      ['E  /  R', 'E 演出技  ·  R 终演技（绯弦瞬闪 / 星穹返奏）'],
      ['Tab', '换人（冷却 6 秒，换人时回复少量生命或获得护盾）'],
      ['P / Esc', '暂停'],
      ['M', '切换音效与音乐']
    ];
    for (var i = 0; i < rows.length; i++) {
      var y = 230 + i * 49;
      var keyColor = rows[i][0] === 'Shift' ? '#b8f3e1' : C.pink;
      panel(ctx, left + 24, y - 23, 148, 34, { fill: 'rgba(8,7,14,0.6)', border: C.line, r: 4 });
      txt(ctx, rows[i][0], left + 98, y, { size: 14, align: 'center', color: keyColor, mono: true });
      txt(ctx, rows[i][1], left + 194, y, { size: 15, color: C.text });
    }

    function section(top, title, color, lines) {
      panel(ctx, right, top, 612, 82 + lines.length * 26, { border: C.line });
      ctx.fillStyle = color;
      ctx.fillRect(right + 24, top + 20, 4, 20);
      txt(ctx, title, right + 40, top + 37, { size: 18, weight: 'bold', color: color });
      for (var n = 0; n < lines.length; n++) {
        txt(ctx, lines[n], right + 24, top + 72 + n * 26, { size: 15, color: C.text });
      }
    }
    section(186, '精准滑步', '#b8f3e1', [
      '滑步免伤 0.2 秒，基础冷却 2.2 秒。等攻击将要命中时按 Shift。',
      '在起步的前 0.12 秒内避开攻击，Q 技能的剩余冷却缩短 1 秒。'
    ]);
    section(340, '三分钟返场', C.gold, [
      '连续演出三首曲目，击倒保镖积累连击。右上角显示得分与连击。',
      '跟着箭头找到追光圈，在圈内停留 1.2 秒，获得额外得分与护盾。',
      '留意上方倒计时，在终场前尽量多点亮几次追光。'
    ]);
    section(520, '常规演出', C.blue, [
      '丰川家的保镖分批封锁出口。每波后休整 2.5 秒，每 5 波迎战 Boss。',
      '自动吸收经验球，走近拾取金币。升级时从三张强化卡中选一张。',
      '中场用金币买补给，星星金币留到主菜单的永久强化商店。',
      '普攻、滑步、Q 和 E 合拍 4 次触发场景奖励，掉血重置评级。',
      '战斗合拍 16 次升至 S，攻速 +30%、移速 +20%。',
      '空格踩中 20 次，按 R 消耗全部能量。掉血和换人保留能量。',
      'R 后倒数 3 秒，合圈按空格续拍。爱音追斩，祥子减速群攻。'
    ]);

    beginHit();
    var bw = 160, bh = 34, bx = W / 2 - bw / 2, by = H - 56;
    var hot = hovering(0);
    panel(ctx, bx, by, bw, bh, { fill: hot ? 'rgba(46,40,68,0.95)' : C.panel, border: hot ? C.pink : C.line });
    txt(ctx, '返回（Esc）', W / 2, by + 23, { size: 14, align: 'center', color: C.text });
    addHit(bx, by, bw, bh, function () { ui.screen = ui.back || 'menu'; });
    flushHit();

    if (G.Input.wasPressed('escape')) ui.screen = ui.back || 'menu';
  }

  function wrapText(ctx, str, x, y, maxW, lh, opt) {
    ctx.font = (opt.size || 12) + 'px ' + FONT;
    var line = '', lines = [];
    for (var i = 0; i < str.length; i++) {
      var test = line + str.charAt(i);
      if (ctx.measureText(test).width > maxW && line && !/[，。！？、）】；：]/.test(str.charAt(i))) { lines.push(line); line = str.charAt(i); }
      else line = test;
    }
    if (line) lines.push(line);
    for (i = 0; i < lines.length; i++) {
      txt(ctx, lines[i], x, y + i * lh, { size: opt.size, color: opt.color });
    }
    return lines.length;
  }

  /* ----------------------------------------------------------- 永久商店页 --- */

  // 剧情一的观看进度跟随游戏存档，演出素材单独保存在剧情编排中。
  const unlocked=()=>G.freePractice || G.Save.data.seen.chapter1===true;
  let guidedShop=false;
  function chapter(){
    const page=document.getElementById('chapter-one');
    if(!page || page.open)return;
    G.Input.clear();G.game.toMenu();
    ui.menuCursor=0;
    const leave=()=>{G.Input.clear();page.close();};
    const visit=()=>{leave();openMetaShop(true);};
    document.getElementById('chapter-back').onclick=leave;
    document.getElementById('store-door').onclick=visit;
    document.getElementById('chapter-next').onclick=visit;
    page.oncancel=ev=>{ev.preventDefault();leave();};
    page.showModal();
    document.getElementById('store-door').focus({preventScroll:true});
  }
  ui.chapter=chapter;
  ui.unlocked=unlocked;
  function leaveShop(){
    guidedShop=false;ui.screen='menu';ui.menuCursor=0;G.Input.clear();
    G.Director.play('chapter1',()=>{
      const first=!unlocked();
      G.Save.data.seen.chapter1=true;G.Save.save();G.Input.clear();
      if(first)ui.toast('已解锁「开始」');
    });
  }

  function openMetaShop(guided=false) {
    guidedShop=guided===true;
    G.game.toMenu();
    ui.screen = 'shop';
  }

  function describeSave(data) {
    var stages = G.BossCatalog.slots(data.bossLooks).filter(Boolean).length;
    return data.coins + ' 金币 · 第 ' + data.bestWave + ' 波 · ' + stages + ' 个自选 Boss';
  }

  function openSaveTools() {
    var dialog = document.getElementById('save-tools');
    if (!dialog || dialog.open) return;
    var current = document.getElementById('save-current');
    var feedback = document.getElementById('save-feedback');
    var file = document.getElementById('save-file');
    var apply = document.getElementById('save-import');
    var pending = null;
    var readVersion = 0;

    function refresh() {
      current.textContent = '本地进度　' + describeSave(G.Save.data);
    }

    document.getElementById('save-export').onclick = function () {
      var blob = new Blob([G.Save.backup()], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href = url;
      link.download = 'backstage-blackout-save-' + new Date().toISOString().slice(0, 10) + '.json';
      dialog.appendChild(link);
      link.click();
      link.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
      feedback.textContent = '已生成备份文件。';
    };

    file.onchange = async function () {
      var version = ++readVersion;
      var selected = file.files[0];
      pending = null;
      apply.disabled = true;
      if (!selected) { feedback.textContent = ''; return; }
      if (selected.size > 65536) { feedback.textContent = '备份文件过大。'; return; }
      feedback.textContent = '正在读取备份…';
      try {
        var raw = await selected.text();
        if (version !== readVersion || !dialog.open) return;
        pending = G.Save.parseBackup(raw);
        feedback.textContent = '待导入　' + describeSave(pending) + '。确认后覆盖当前存档。';
        apply.disabled = false;
      } catch (e) {
        if (version === readVersion && dialog.open) feedback.textContent = '无法读取此备份。请选择游戏导出的 JSON 文件。';
      }
    };

    apply.onclick = function () {
      if (!pending) return;
      G.Save.data = pending;
      G.Save.save();
      G.Sfx.setEnabled(G.Save.data.pref.sound);
      pending = null;
      apply.disabled = true;
      file.value = '';
      refresh();
      feedback.textContent = G.Save.storageOK ? '已导入并保存。' : '已导入当前页面。此浏览器无法持续保存，请保留备份。';
    };

    document.getElementById('save-reset').onclick = function () {
      if (!window.confirm('清空金币、战绩、永久强化和 Boss 编排？此操作无法撤销。')) return;
      G.Save.reset();
      G.Sfx.setEnabled(G.Save.data.pref.sound);
      readVersion++;
      pending = null;
      apply.disabled = true;
      file.value = '';
      refresh();
      feedback.textContent = '已清空本地进度。';
    };

    G.Input.clear();
    file.value = '';
    apply.disabled = true;
    feedback.textContent = '';
    refresh();
    dialog.showModal();
  }

  const shopRoom=typeof Image==='undefined'?null:new Image();
  if(shopRoom)shopRoom.src='assets/ring-shop.png';

  function drawMetaShop(ctx) {
    const W=CFG.VIEW_W,H=CFG.VIEW_H;
    const silver='#f4f0f1',soft='#d1c6c9',rose='#f3a3b2';
    const left=614,top=guidedShop?30:95,width=986,pad=30;
    const x0=left+pad,y0=top+136,cw=456,chh=guidedShop?84:111,gap=14;
    const rows=Math.ceil(G.META.length/2),bottom=y0+rows*(chh+gap);
    ctx.save();
    ctx.fillStyle='#191419';ctx.fillRect(0,0,W,H);
    if(shopRoom?.naturalWidth){
      ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
      ctx.drawImage(shopRoom,0,0,W,H);
    }
    panel(ctx,left,top,width,bottom-top+(guidedShop?7:96),{fill:'#131114f2',border:'#746069',r:10});
    ctx.fillStyle='#9f3349';ctx.fillRect(left,top+29,5,43);
    txt(ctx,'永久强化商店',x0,top+61,{size:35,color:silver,weight:'bold'});
    txt(ctx,'RiNG  /  B1',x0+248,top+58,{size:16,color:'#c99aa6',mono:true});
    txt(ctx,'点击项目购买强化，下一局生效。',x0,top+101,{size:19,color:soft});
    const right=left+width-pad;
    txt(ctx,'持有金币',right,top+44,{size:17,color:soft,align:'right'});
    txt(ctx,String(G.Save.data.coins),right,top+90,{size:34,color:silver,weight:'bold',mono:true,align:'right'});
    ctx.fillStyle='#50343e';ctx.fillRect(x0,top+117,width-pad*2,1);
    beginHit();
    G.META.forEach((m,i)=>{
      const lv=G.Save.levelOf(m.id),maxed=lv>=m.max;
      const cost=m.cost+(m.costStep||0)*lv,afford=G.Save.data.coins>=cost;
      const x=x0+i%2*(cw+gap),y=y0+Math.floor(i/2)*(chh+gap),hot=hovering(i);
      const dy=guidedShop?0:9;
      panel(ctx,x,y,cw,chh,{fill:hot?'#511d2c':'#252126',border:hot?'#d5a6b1':'#494047',r:5});
      ctx.fillStyle=hot?'#eda5b5':'#852e43';ctx.fillRect(x,y+14,4,chh-28);
      txt(ctx,m.name,x+20,y+30+dy,{size:23,color:silver,weight:'bold'});
      txt(ctx,maxed?'已满级':cost+' 金币',x+cw-18,y+30+dy,
        {size:19,color:maxed?soft:afford?silver:rose,weight:'bold',align:'right'});
      txt(ctx,m.desc,x+20,y+56+dy,{size:17,color:soft});
      const step=(cw-88)/m.max;
      for(let k=0;k<m.max;k++){
        ctx.fillStyle=k<lv?'#ecafbd':'#51464d';
        ctx.fillRect(x+20+k*step,y+chh-16,step-5,4);
      }
      txt(ctx,lv+'/'+m.max,x+cw-18,y+chh-9,{size:15,mono:true,color:soft,align:'right'});
      addHit(x,y,cw,chh,()=>{
        const r=G.Save.buy(m);ui.toast(r.msg);
        if(r.ok)G.Sfx.pick();else G.Sfx.deny();
      });
    });
    function action(i,label,x,y,w,h,fn){
      const hot=hovering(G.META.length+i);
      panel(ctx,x,y,w,h,{fill:hot?'#93364e':i?'#5d1e30':'#29242a',border:hot?'#f6dee3':'#876672',r:6});
      txt(ctx,label,x+w/2,y+h/2+7,{size:21,color:silver,align:'center',weight:'bold',shadow:false});
      addHit(x,y,w,h,fn);
    }
    if(guidedShop){
      G.Tutorial.shop(ctx,ui.t);
      action(0,G.Director.configured('chapter1')?'继续剧情  ›':unlocked()?'返回主菜单  ›':'知道了，解锁「开始」  ›',W/2-172,816,344,69,leaveShop);
    } else {
      action(0,'存档管理（B）',x0,bottom+12,228,55,openSaveTools);
      action(1,'返回地下室（Esc）',right-248,bottom+12,248,55,()=>{ui.screen='menu';});
    }
    ctx.restore();
    flushHit();
    if(guidedShop){
      if(G.Input.wasPressed('enter')||G.Input.wasPressed('space'))leaveShop();
      else if(G.Input.wasPressed('escape')){guidedShop=false;chapter();}
    }else if(G.Input.wasPressed('escape'))ui.screen='menu';
    else if(G.Input.wasPressed('b'))openSaveTools();
  }

  /* ------------------------------------------------------------------ HUD --- */

  function drawHUD(ctx, run) {
    var W = CFG.VIEW_W, H = CFG.VIEW_H;
    var ch = run.char();
    var encore = run.encore;

    /* --- 左上：双角色血条 --- */
    var bx = 14, by = 14;
    panel(ctx, bx, by, 268, 74, { fill: 'rgba(12,10,20,0.75)' });

    var order = run.tower ? run.tower.team : ['anon', 'sakiko'];
    for (var i = 0; i < order.length; i++) {
      var id = order[i], c = G.CHARS[id];
      var active = run.charId === id;
      var y = by + 12 + i * 30;
      // 头像小像
      ctx.save();
      if (!active) ctx.globalAlpha = 0.42;
      G.Sprites.draw(ctx, c.look ? G.Sprites.enemySprite({bossLook:c.look,sprite:'sakiko'}) : id, bx + 26, y + 22, 1, 0, { size: 30 });
      ctx.restore();
      if (active) {
        ctx.strokeStyle = c.color;
        ctx.lineWidth = 2;
        ctx.strokeRect(bx + 10.5, y - 2.5, 32, 28);
      }
      var barX = bx + 50, barW = 196;
      var ratio = run.hp / run.stats.hpMax;
      bar(ctx, barX, y, barW, 12, ratio, ratio < 0.3 ? C.bad : c.color, 'rgba(0,0,0,0.7)', { gloss: true, border: 'rgba(255,255,255,0.12)' });
      if (run.shield > 0) {
        var sr = clamp(run.shield / 80, 0, 1);
        ctx.fillStyle = 'rgba(160,220,255,0.85)';
        ctx.fillRect(barX, y + 12, Math.round(barW * sr * 0.5), 3);
      }
      txt(ctx, c.short + (active ? '（操控中）' : ''), barX, y - 3, {
        size: 10, color: active ? C.white : C.dim
      });
      txt(ctx, Math.ceil(run.hp) + ' / ' + Math.round(run.stats.hpMax), barX + barW, y + 9, {
        size: 10, color: C.white, align: 'right', mono: true
      });
    }

    /* 「狂暴之刃（羊刀）」层数：叠起来才显示（爱音专属） */
    if (run.stats.rageblade && run.rageStacks > 0) {
      txt(ctx, '狂暴 ×' + run.rageStacks + '（攻速 +' + Math.round(run.rageStacks * 4) + '%）',
        bx + 50, by + 56, { size: 10, color: C.pink, mono: true });
    }

    /* 「节奏积累」层数：叠起来才有意义，所以只在 > 0 时显示（否则 HUD 白占一行） */
    if (run.stats.groove && run.grooveStacks > 0) {
      txt(ctx, '节奏 ×' + run.grooveStacks + '（伤害 +' + Math.round(run.grooveStacks * 4) + '%）',
        bx + 50, by + 68, { size: 10, color: C.gold, mono: true });
    }

    /* --- 技能槽 --- */
    var sk = ch.skill;
    var sx = 300, sy = 18, sw = 54, sh = 54;
    var ready = run.skillCd <= 0;
    panel(ctx, sx, sy, sw, sh, {
      fill: ready ? 'rgba(40,34,60,0.9)' : 'rgba(18,16,28,0.85)',
      border: ready ? ch.color : C.line,
      glow: ready ? ch.color : null
    });
    // 技能图标：用一个小音符/吉他示意
    if (ch.look) {
      G.TowerMotion.emblem(ctx,ch.rank,sx+sw/2,sy+sh/2-1,15,ready?ch.color:C.dim);
    } else if (sk.id === 'spin') {
      ctx.strokeStyle = ready ? C.pink : C.dim2;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(sx + sw / 2, sy + sh / 2, 15, 0.5, 4.9);
      ctx.stroke();
      ctx.fillStyle = ready ? C.pink : C.dim2;
      ctx.fillRect(sx + sw / 2 - 2, sy + 6, 4, 10);
    } else {
      G.Sprites.drawSmall(ctx, '__noteSakiko', sx + sw / 2, sy + sh / 2, ready ? 3.4 : 2.6);
      if (!ready) {
        ctx.save();
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = '#000';
        ctx.fillRect(sx + 1, sy + 1, sw - 2, sh - 2);
        ctx.restore();
      }
    }
    if (!ready) {
      var cr = run.skillCd / (sk.cd * run.stats.cdSkillMul);
      ctx.save();
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = '#000';
      ctx.fillRect(sx, sy + sh * (1 - cr), sw, sh * cr);
      ctx.restore();
      txt(ctx, run.skillCd.toFixed(1), sx + sw / 2, sy + sh / 2 + 5, {
        size: 15, align: 'center', color: C.white, mono: true, weight: 'bold'
      });
    } else {
      txt(ctx, '就绪', sx + sw / 2, sy + sh - 5, { size: 10, align: 'center', color: C.white });
    }
    txt(ctx, sk.key, sx + 6, sy + 14, { size: 13, weight: 'bold', color: C.white, mono: true });
    txt(ctx, sk.name, sx + sw / 2, sy + sh + 13, { size: 10, align: 'center', color: ready ? ch.color : C.dim2 });

    /* --- 换人冷却 --- */
    var tx0 = sx + sw + 10, tw = 46, th = 54;
    var swReady = run.swapCd <= 0;
    panel(ctx, tx0, sy, tw, th, {
      fill: 'rgba(18,16,28,0.8)', border: swReady ? C.purple : C.line
    });
    txt(ctx, 'Tab', tx0 + tw / 2, sy + 20, { size: 13, align: 'center', color: swReady ? C.white : C.dim2, mono: true, weight: 'bold' });
    txt(ctx, swReady ? '换人' : run.swapCd.toFixed(1) + 's', tx0 + tw / 2, sy + 40, {
      size: 11, align: 'center', color: swReady ? C.xp : C.dim2, mono: true
    });

    var stageX = tx0 + tw + 10, stageW = 88;
    var stageReady = run.stageSkillCd <= 0 && !run.stageCast;
    var stageColor = ch.color;
    panel(ctx, stageX, sy, stageW, sh, {
      fill: stageReady ? 'rgba(40,34,60,0.9)' : 'rgba(18,16,28,0.85)',
      border: stageReady ? stageColor : C.line
    });
    txt(ctx, 'E', stageX + stageW / 2, sy + 19, { size: 14, align: 'center', weight: 'bold', color: C.white, mono: true });
    var stageName = run.tower && run.stageCast ? G.CHARS[run.stageCast.performer].stageSkill.name : ch.stageSkill.name;
    txt(ctx, stageName, stageX + stageW / 2, sy + 34, {
      size: 11, align: 'center', color: stageReady ? stageColor : C.dim
    });
    txt(ctx, run.stageCast ? '剩余 ' + run.stageCast.remaining + ' 拍' : (stageReady ? '就绪' : run.stageSkillCd.toFixed(1) + 's'),
      stageX + stageW / 2, sy + 48, { size: 10, align: 'center', color: stageReady ? C.white : C.dim });

    /* --- 滑步：冷却向上取整，避免还不能发动时显示 0.0s --- */
    var slideX = stageX + stageW + 10, slideW = 68;
    var sliding = G.Player.slideT > 0;
    var slideReady = G.Player.slideCd <= 0 && !run.kasumiHold;
    var slideColor = sliding ? C.gold : '#b8f3e1';
    var slideText = sliding ? (G.Player.slideRewarded ? '精准' : '免伤')
      : (run.kasumiHold ? '受限' : (slideReady ? '就绪' : (Math.ceil(G.Player.slideCd * 10) / 10).toFixed(1) + 's'));
    panel(ctx, slideX, sy, slideW, sh, {
      fill: sliding ? 'rgba(64,49,24,0.92)' : 'rgba(18,16,28,0.85)',
      border: sliding || slideReady ? slideColor : C.line
    });
    txt(ctx, 'Shift', slideX + slideW / 2, sy + 18, { size: 13, mono: true, align: 'center', color: C.white });
    txt(ctx, '滑步', slideX + slideW / 2, sy + 32, { size: 11, align: 'center', color: slideColor });
    txt(ctx, slideText, slideX + slideW / 2, sy + 45, { size: 11, align: 'center', color: slideReady || sliding ? C.white : C.dim });
    bar(ctx, slideX + 6, sy + 49, slideW - 12, 2,
      sliding ? G.Player.slideT / 0.2 : 1 - G.Player.slideCd / (2.2 * (run.stats.slideCdMul || 1)), slideColor);

    G.Music.hud(ctx,run);
    /* --- 顶部中间：波次/剩余 --- */
    var cx = W / 2;
    if (encore) {
      var secondsLeft = Math.ceil(180 - run.time);
      var clockColor = secondsLeft <= 10 ? '#ff8797' : C.gold;
      panel(ctx, cx - 132, 12, 264, 40, { fill: 'rgba(12,10,20,0.88)', border: clockColor });
      txt(ctx, '返场 · 曲目 ' + (encore.track + 1) + '/3', cx - 116, 38, { size: 16, color: C.text });
      txt(ctx, G.fmtTime(secondsLeft), cx + 116, 39, { size: 22, mono: true, align: 'right', color: clockColor });
    } else {
      var waveLabel = run.phase === 'rest' ? '下一波 ' + Math.ceil(Math.max(0, run.phaseT)) + 's'
        : (run.phase === 'intro' ? '准备…' : '第 ' + run.wave + ' 波');
      if (run.tower) waveLabel = (run.tower.floor.i+1)+'F · '+run.tower.floor.title+' '+run.wave+'/25';
      if (run.relay) waveLabel = 'Boss 连战 ' + Math.min(run.relay.cleared + 1, run.relay.looks.length) + ' / ' + run.relay.looks.length;
      else if (run.practice) waveLabel = run.practice.waveOverride ? '第 ' + run.wave + ' 波 · Boss 试打' : 'Boss 试打';
      panel(ctx, cx - 96, 12, 192, 40, { fill: 'rgba(12,10,20,0.75)' });
      if(run.tutorial) waveLabel = '1F · 新手教程';
      txt(ctx, waveLabel, cx, 34, { size: 17, align: 'center', color: C.text, weight: 'bold' });
      var remain = run.spawnQueue.length + G.Zombies.list.length;
      txt(ctx, '剩余 ' + remain + ' · ' + fmtTime(run.time), cx, 47, {
        size: 10, align: 'center', color: C.dim, mono: true
      });
    }

    /* --- BOSS 血条 --- */
    if (run.bossAlive && !run.bossAlive.dead) {
      var bz = run.bossAlive;
      var bw2 = 420, bx2 = cx - bw2 / 2, by2 = 62;
      panel(ctx, bx2 - 6, by2 - 4, bw2 + 12, 26, { fill: 'rgba(30,8,14,0.85)', border: '#F2243C' });
      bar(ctx, bx2, by2 + 4, bw2, 10, bz.hp / bz.hpMax, '#F2243C', 'rgba(0,0,0,0.75)', { gloss: true });
      txt(ctx, 'BOSS · ' + bz.def.name, bx2, by2 + 2, { size: 11, color: C.gold, weight: 'bold' });
      txt(ctx, Math.max(0, Math.ceil(bz.hp)) + ' / ' + bz.hpMax, bx2 + bw2, by2 + 2, {
        size: 11, align: 'right', color: C.white, mono: true
      });
    }

    /* --- 右上：等级 / 击倒 / 经验条 / 金币 / 护盾 --- */
    var rx = W - 14;
    var statW = encore ? 300 : 226, statX = rx - statW + 16;
    panel(ctx, rx - statW, 14, statW, 74, { fill: 'rgba(12,10,20,0.75)' });
    txt(ctx, 'Lv.' + run.level, statX, 40, { size: 20, weight: 'bold', color: C.xp, mono: true });
    if (encore) {
      txt(ctx, '得分 ' + encore.score, statX + 84, 38, { size: 15, color: C.gold });
      txt(ctx, '连击 ' + encore.combo, rx - 14, 38, { size: 14, align: 'right', color: encore.combo ? C.pink : C.dim });
    } else {
      txt(ctx, '击倒 ' + run.kills, rx - 14, 38, { size: 13, align: 'right', color: C.text, mono: true });
    }
    if (run.practice) {
      txt(ctx, run.practice.style + ' · Esc 暂停', rx - 210, 68, { size: 12, color: C.dim });
    } else {
      var need = G.xpToNext(run.level);
      bar(ctx, statX, 50, statW - 30, 10, run.xp / need, C.xp, 'rgba(0,0,0,0.7)', { gloss: true, border: 'rgba(255,255,255,0.12)' });
      txt(ctx, 'EXP ' + Math.floor(run.xp) + ' / ' + need, statX, 74, {
        size: 10, color: C.dim, mono: true
      });
      if (!encore) txt(ctx, '金币 ' + run.coins, run.shield > 0 ? rx - 126 : rx - 90, 74, { size: 12, color: C.gold, mono: true, weight: 'bold' });
    }
    if (run.shield > 0) {
      txt(ctx, '护盾 ' + Math.ceil(run.shield), rx - 14, 74, { size: 11, align: 'right', color: '#9ed4f6', mono: true });
    }

    // 支援位没有血条，显示 T 技能状态和独立冷却。
    if(run.tower?.support){
      const s=run.tower.support,h=G.CHARS[s.id],x=rx-statW,y=99;
      const ready=s.cd<=0,show=run.phase==='wave'&&!run.finale?.blink;
      const label=s.left>0?'生效 '+(Math.ceil(s.left*10)/10).toFixed(1)+'s':!ready?Math.ceil(s.cd)+'s':show?'就绪':'待命';
      panel(ctx,x,y,statW,65,{fill:'rgba(12,10,20,.85)',border:ready||s.left>0?h.color:C.line});
      G.Sprites.draw(ctx,h.look?G.Sprites.enemySprite({bossLook:h.look,sprite:'sakiko'}):s.id,x+27,y+53,1,0,{size:43});
      txt(ctx,'T  '+s.kit.name,x+54,y+23,{size:15,weight:'bold',color:h.color});
      txt(ctx,label,rx-10,y+22,{size:12,align:'right',color:ready?C.xp:C.white});
      const detail=s.left>0&&[2,3].includes(s.i)?'剩余 '+s.charges+' 次':s.kit.passive+(s.i===1?' '+s.count+'/3':'');
      txt(ctx,h.short+' · '+detail,x+54,y+45,{size:13,color:C.text});
      bar(ctx,x+54,y+53,statW-66,4,1-s.cd/s.kit.cd,h.color);
    }
    if(!G.Touch?.enabled && !run.tutorial){
      const y=run.tower?.support?171:95;
      panel(ctx,rx-statW,y,statW,30,{fill:'rgba(12,10,20,.78)'});
      txt(ctx,'I  角色属性      K  本局强化',rx-statW/2,y+20,{size:15,color:C.text,align:'center'});
    }
    /* --- 屏幕中上的临时提示 --- */
    var starWindup = run.bossAlive && run.bossAlive.state === 'kasumi-stars';
    var performance = run.bossAlive?.cue || (run.bossAlive && G.CharacterBosses.status(run.bossAlive));
    if (run.kasumiHold || starWindup || performance) {
      var castColor = run.kasumiHold ? '#ffadc9' : (starWindup ? '#ffe08c' : performance.color);
      panel(ctx, cx - 104, 96, 208, 29, { fill: 'rgba(30,8,22,0.88)', border: castColor });
      txt(ctx, run.kasumiHold ? '被香澄抱起' : (starWindup ? '星之鼓动' : performance.label), cx, 116,
        { size: 14, align: 'center', weight: 'bold', color: castColor });
    } else if (run.bossIntroT > 0 && run.bossAlive) {
      ctx.save();
      ctx.globalAlpha = clamp(run.bossIntroT / 0.5, 0, 1);
      panel(ctx, cx - 150, 96, 300, 34, { fill: 'rgba(30,8,14,0.86)', border: '#b85a6d' });
      txt(ctx, run.bossAlive.def.name + ' 登场', cx, 119, {
        size: 15, align: 'center', weight: 'bold', color: C.gold
      });
      ctx.restore();
    } else if (run.toastT > 0 && run.phase !== 'levelup') {
      ctx.save();
      ctx.globalAlpha = clamp(run.toastT / 0.5, 0, 1);
      txt(ctx, run.toast, W / 2, 108, {
        size: 20, align: 'center', color: run.toastColor || C.text, weight: 'bold'
      });
      ctx.restore();
    }

    /* --- 新手提示（前 12 秒，放在画面偏上，别撞对白气泡） --- */
    if (encore) {
      panel(ctx, 14, H - 78, 306, 36, { fill: 'rgba(12,10,20,0.86)', border: C.gold });
      txt(ctx, '追光圈内停留 1.2 秒 · 已点亮 ' + encore.spots + ' 次', 167, H - 55,
        { size: 14, align: 'center', color: C.gold });
    } else if (!run.tower && run.time < 12 && run.wave <= 1) {
      var beatTip = run.musicScene?.config.manual ? '空格充能 · 金圈长按 · 满能按 R' : '空格充能 · 满能按 R · 合圈按空格续拍';
      var tips = ['WASD / 方向键 移动', '按住左键三连击 · 滑步后接重拍', 'Q 技能 · E 演出技 · Tab 换人 · Shift 滑步', run.musicScene?beatTip:'捡经验和金币，升级选强化卡'];
      for (var ti = 0; ti < tips.length; ti++) {
        txt(ctx, tips[ti], run.musicScene ? 210 : W / 2, H - (run.musicScene ? 116 : 195) + ti * 18, {
          size: 12, align: 'center', color: C.dim, shadow: true
        });
      }
    }
  }

  /* --------------------------------------------------------- 升级三选一 --- */

  /* ------------------------------------------- 屏幕外敌人边缘指示 --- */
  /* 保镖从镜头外接近时，
     玩家完全没有预警（主人反馈"看不见怪物都"）。这里在画面内边缘画小三角，
     指向屏幕外的保镖：BOSS 红、精英金、普通绿，只标最近的 8 只，避免满屏三角。 */

  function drawOffscreenMarkers(ctx, run) {
    var W = CFG.VIEW_W, H = CFG.VIEW_H;
    var list = G.Zombies.list;
    if (!list.length) return;

    var pad = 20, cxS = W / 2, cyS = H / 2;
    var marks = [];
    for (var i = 0; i < list.length; i++) {
      var z = list[i];
      if (z.dead) continue;
      // 世界坐标 → 屏幕坐标（和 Run.draw 的 ctx.scale(ZOOM) 一致）
      var sx = (z.x - run.view.left) * run.zoom;
      var sy = (z.y - run.view.top) * run.zoom;
      if (sx > 10 && sx < W - 10 && sy > 10 && sy < H - 10) continue;   // 已经在画面里
      var dx = sx - cxS, dy = sy - cyS;
      marks.push({ z: z, dx: dx, dy: dy, d2: dx * dx + dy * dy });
    }
    if (!marks.length) return;

    marks.sort(function (a, b) {
      return Number(b.z.isBoss) - Number(a.z.isBoss) ||
        Number(b.z.elite) - Number(a.z.elite) || a.d2 - b.d2;
    });
    var n = Math.min(marks.length, 8);
    for (var k = 0; k < n; k++) {
      var m = marks[k], mz = m.z;
      var boss = !!mz.isBoss, elite = !!mz.elite;
      // 从画面中心朝目标打一条射线，取它和"内缩一圈的矩形"的交点
      var t = Math.min((W / 2 - pad) / Math.max(1e-6, Math.abs(m.dx)),
                       (H / 2 - pad) / Math.max(1e-6, Math.abs(m.dy)));
      var px = cxS + m.dx * t, py = cyS + m.dy * t;
      var size = boss ? 14 : (elite ? 12 : 10);
      ctx.save();
      ctx.globalAlpha = boss ? 0.95 : (elite ? 0.85 : 0.62);
      ctx.fillStyle = boss ? '#F2243C' : (elite ? C.gold : C.zombie);
      ctx.translate(px, py);
      ctx.rotate(Math.atan2(m.dy, m.dx));
      ctx.beginPath();
      ctx.moveTo(size, 0);
      ctx.lineTo(-size * 0.7, -size * 0.75);
      ctx.lineTo(-size * 0.7, size * 0.75);
      ctx.closePath();
      ctx.fill();
      // 描一圈深色，压在草地上才看得清
      ctx.globalAlpha = Math.min(1, ctx.globalAlpha + 0.2);
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.lineWidth = 2;
      ctx.stroke();
      // BOSS 再套一圈，远远就能看见
      if (boss) {
        ctx.globalAlpha = 0.5;
        ctx.strokeStyle = '#ffd0d8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, size * 1.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawLevelUp(ctx, run) {
    var W = CFG.VIEW_W, H = CFG.VIEW_H;
    ctx.fillStyle = 'rgba(6,5,12,0.72)';
    ctx.fillRect(0, 0, W, H);

    gradientTitle(ctx, run.relay ? '选择下一场的强化' : '选择强化', W / 2, 172, 46, C.xp, '#ffffff');
    var tip = run.relay ? '已恢复部分体力，选一张强化进入下一场。'
      : '等级 ' + run.level + '   ·   剩余 ' + run.pendingLevels + ' 次选择';
    if (run.cardPool) tip += '   ·   ' + run.cardPool.name + ' / ' + run.cardPool.ids.size + ' 张';
    txt(ctx, tip, W / 2, 217, {
      size: 21, align: 'center', color: C.text
    });

    // 卡数不再固定（「精选歌单」会给到 4 张），按数量自动排版。
    // 2026-10-13 加兜底：万一 phase 已经是 levelup 而 cards 是 null/空（异常状态），
    // 这里以前直接 "Cannot read properties of null (reading 'length')" 崩掉 ——
    // 在 file:// 下玩家只会看到没用的 "Script error."。现在降级成一行提示，不再崩。
    var n = run.cards ? run.cards.length : 0;
    if (!n) {
      txt(ctx, '没有可选的强化卡（都叠满了？）', W / 2, 320, { size: 20, align: 'center', color: C.dim });
      return;
    }
    if (G.Input.wasPressed('left') || G.Input.wasPressed('a')) run.cardHover = (run.cardHover + n - 1) % n;
    if (G.Input.wasPressed('right') || G.Input.wasPressed('d')) run.cardHover = (run.cardHover + 1) % n;
    var chh = 368, gap = n > 3 ? 20 : 28;
    var cw = Math.min(406, Math.floor((W - 112 - gap * (n - 1)) / n));
    var total = cw * n + gap * (n - 1);
    var x0 = (W - total) / 2;
    var y0 = 275;

    beginHit();
    for (var i = 0; i < n; i++) {
      var u = run.cards[i];
      var x = x0 + i * (cw + gap);
      var hot = hovering(i) || run.cardHover === i;
      var legend = u.rarity === 'legendary';
      var rc = legend ? '#ff9563' : u.rarity === 'epic' ? C.gold : (u.rarity === 'rare' ? C.blue : C.purple);
      var rise = hot ? -6 : 0;
      panel(ctx, x, y0 + rise, cw, chh, {
        fill: hot ? 'rgba(38,34,58,0.97)' : C.panel2,
        border: rc,
        glow: hot ? rc : null,
        lw: hot ? 2 : 1
      });
      // 图标区
      ctx.save();
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = rc;
      ctx.fillRect(x + 1, y0 + rise + 1, cw - 2, 103);
      ctx.restore();
      ctx.save();
      ctx.translate(x + cw / 2, y0 + rise + 52);
      ctx.scale(1.38,1.38);
      drawCardIcon(ctx, u, 0, 0, rc);
      ctx.restore();
      txt(ctx, u.name, x + cw / 2, y0 + rise + 151, {
        size: 29, align: 'center', weight: 'bold', color: C.white
      });
      if (legend) {
        txt(ctx, '✦', x+cw-33, y0+rise+39, {size:28, align:'center', color:'#ffe0a3'});
        ctx.fillStyle = rc;
        ctx.fillRect(x+12,y0+rise+chh-8,cw-24,2);
      }
      var rarity = legend ? '传说' : u.rarity === 'epic' ? '史诗' : (u.rarity === 'rare' ? '稀有' : '普通');
      var hint = u.star ? G.CHARS[u.star].short+'专属 · '+(u.max>1?'最多 '+u.max+' 级':'单次解锁') : u.event ? u.theme + ' · 单次解锁' : u.charOnly ? G.CHARS[u.char].name + '专属' :
        u.id === 'heal' ? '即时生效' : u.max ? '上限 ' + u.max + ' 层' : '不限层数';
      txt(ctx, rarity + ' · ' + hint, x + cw / 2, y0 + rise + 186, {
        size: 17, align: 'center', color: rc
      });
      wrapTextCentered(ctx, u.desc, x + cw / 2, y0 + rise + 233, cw - 48, 29, { size: 20, color: C.text });
      var stack = run.upgradeStacks[u.id] || 0;
      if (stack > 0) {
        txt(ctx, '已叠 ' + stack + (u.max ? ' / ' + u.max : '') + ' 层', x + cw - 18, y0 + rise + 31, {
          size: 16, align: 'right', color: C.text, mono: true
        });
      }
      var key = String(i + 1);
      txt(ctx, '[' + key + ']', x + 18, y0 + rise + 33, { size: 21, color: rc, mono: true, weight: 'bold' });
      (function (idx) {
        addHit(x, y0 + rise, cw, chh, function () { run.pickCard(idx); });
      })(i);
    }
    if(!G.Touch?.enabled){
      const ax=W/2+240,ay=142;
      panel(ctx,ax,ay,194,46,{fill:C.panel,border:hovering(n)?C.pink:C.line});
      txt(ctx,'K　查看本局强化',ax+97,ay+30,{size:18,align:'center',color:C.text});
      addHit(ax,ay,194,46,()=>G.RunInfo.open('cards'));
    }
    flushHit();
    if(G.RunInfo.isOpen())return;

    if (run.relay) drawNextBoss(ctx, run, y0 + chh + 24);
    txt(ctx, '← →  切换      Enter  确认      1–' + n + '  直接选择      U  强化图鉴',
      W / 2, y0 + chh + (run.relay ? 166 : 70), {size: 19, align: 'center', color: C.text});

    // 键盘选择（卡数可变，数字键与左右循环都按实际张数算）
    if (G.Input.wasPressed('click')) return;
    for (var ki = 0; ki < n && ki < 9; ki++) {
      if (G.Input.wasPressed(String(ki + 1))) {
        run.pickCard(ki);
        return;
      }
    }
    if (G.Input.wasPressed('enter')) run.pickCard(run.cardHover);
  }

  function drawNextBoss(ctx, run, y) {
    var slot = run.relay.cleared;
    var type = G.BossCatalog.kit(slot, run.relay.kits[slot]);
    if (!type) return;
    var boss = G.BossCatalog.definition(type, run.relay.looks[slot]);
    var width = 590, x = (CFG.VIEW_W - width) / 2;
    panel(ctx, x, y, width, 92, { fill: 'rgba(14,12,22,0.96)', border: C.line });
    G.Sprites.draw(ctx, G.Sprites.enemySprite(boss), x + 48, y + 80, 1, 0, { size: 70 });
    txt(ctx, '下一场 · ' + boss.name, x + 104, y + 35, { size: 17, weight: 'bold', color: C.gold });
    txt(ctx, G.BossCatalog.tactic(type), x + 104, y + 61, { size: 13, color: C.dim });
  }

  function drawCardIcon(ctx, u, cx, cy, color) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 3;
    var s = 22;
    if(u.star){
      const hero=G.CHARS[u.star];
      const key=hero.look?G.Sprites.enemySprite({bossLook:hero.look,sprite:"sakiko"}):hero.id;
      G.Sprites.draw(ctx,key,cx,cy+30,1,0,{size:60});
      ctx.restore();return;
    }
    switch (u.icon) {
      case 'note':
        G.Sprites.drawSmall(ctx, '__noteSakiko', cx, cy, 5);
        break;
      case 'regen':
        // 回血：一个加号（「喘口气」原来没有图标，走 default 画了个经验球，顺手补上）
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(cx - s * 0.6, cy); ctx.lineTo(cx + s * 0.6, cy);
        ctx.moveTo(cx, cy - s * 0.6); ctx.lineTo(cx, cy + s * 0.6);
        ctx.stroke();
        break;
      case 'heart':
        ctx.beginPath();
        ctx.moveTo(cx, cy + s * 0.6);
        ctx.bezierCurveTo(cx - s * 1.2, cy - s * 0.4, cx - s * 0.4, cy - s * 1.1, cx, cy - s * 0.3);
        ctx.bezierCurveTo(cx + s * 0.4, cy - s * 1.1, cx + s * 1.2, cy - s * 0.4, cx, cy + s * 0.6);
        ctx.fill();
        break;
      case 'haste':
        for (var i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.moveTo(cx - s + i * 12, cy - s * 0.7);
          ctx.lineTo(cx - s + i * 12 + 18, cy);
          ctx.lineTo(cx - s + i * 12, cy + s * 0.7);
          ctx.closePath();
          ctx.fill();
        }
        break;
      case 'boot':
        ctx.fillRect(cx - s * 0.7, cy - s * 0.9, s * 0.5, s * 1.1);
        ctx.fillRect(cx - s * 0.7, cy + s * 0.1, s * 1.2, s * 0.5);
        break;
      case 'range':
        ctx.beginPath();
        ctx.arc(cx - s * 0.4, cy, s * 0.7, -1.1, 1.1);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx - s * 0.4, cy, s * 1.2, -0.9, 0.9);
        ctx.strokeStyle = G.rgba(color, 0.5);
        ctx.stroke();
        break;
      case 'crit':
        ctx.font = 'bold 40px ' + MONO;
        ctx.textAlign = 'center';
        ctx.fillText('%', cx, cy + 14);
        break;
      case 'magnet':
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(cx, cy + 4, s * 0.8, Math.PI, 0);
        ctx.stroke();
        ctx.fillRect(cx - s * 0.8 - 3, cy + 2, 6, s * 0.5);
        ctx.fillRect(cx + s * 0.8 - 3, cy + 2, 6, s * 0.5);
        break;
      case 'coin':
        G.Sprites.drawSmall(ctx, '__coin', cx, cy, 8);
        break;
      case 'knock':
        ctx.beginPath();
        ctx.moveTo(cx, cy - s);
        ctx.lineTo(cx + s * 0.9, cy + s * 0.4);
        ctx.lineTo(cx + s * 0.3, cy + s * 0.4);
        ctx.lineTo(cx + s * 0.3, cy + s);
        ctx.lineTo(cx - s * 0.3, cy + s);
        ctx.lineTo(cx - s * 0.3, cy + s * 0.4);
        ctx.lineTo(cx - s * 0.9, cy + s * 0.4);
        ctx.closePath();
        ctx.fill();
        break;
      case 'multi':
        for (var k = 0; k < 3; k++) {
          G.Sprites.drawSmall(ctx, '__noteSakiko', cx - 16 + k * 16, cy - 6 + (k % 2) * 10, 3);
        }
        break;
      case 'pierce':
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx - s, cy);
        ctx.lineTo(cx + s, cy);
        ctx.moveTo(cx + s * 0.3, cy - 8);
        ctx.lineTo(cx + s, cy);
        ctx.lineTo(cx + s * 0.3, cy + 8);
        ctx.stroke();
        break;
      case 'shield':
        ctx.beginPath();
        ctx.moveTo(cx, cy - s);
        ctx.lineTo(cx + s * 0.8, cy - s * 0.5);
        ctx.lineTo(cx + s * 0.6, cy + s * 0.7);
        ctx.lineTo(cx, cy + s);
        ctx.lineTo(cx - s * 0.6, cy + s * 0.7);
        ctx.lineTo(cx - s * 0.8, cy - s * 0.5);
        ctx.closePath();
        ctx.fill();
        break;
      case 'arc':
        // 扇形横扫
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(cx - 6, cy + 6, s * 1.1, -1.35, 0.35);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx - 6, cy + 6);
        ctx.lineTo(cx + s * 1.05, cy - s * 0.85);
        ctx.stroke();
        break;
      case 'pulse':
        // 一圈圈扩散的音波
        ctx.lineWidth = 3;
        for (var pi = 0; pi < 3; pi++) {
          ctx.globalAlpha = 1 - pi * 0.28;
          ctx.beginPath();
          ctx.arc(cx, cy, s * (0.35 + pi * 0.42), 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        break;
      case 'slow':
        // 休止符（减速）：三条冻结线
        ctx.lineWidth = 4;
        for (var si = 0; si < 3; si++) {
          var sa = -Math.PI / 2 + si * (Math.PI * 2 / 3);
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + Math.cos(sa) * s * 1.1, cy + Math.sin(sa) * s * 1.1);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'star':
        // 五角星：精选歌单
        ctx.beginPath();
        for (var st = 0; st < 10; st++) {
          var rr2 = st % 2 === 0 ? s * 1.2 : s * 0.5;
          var aa = -Math.PI / 2 + st * Math.PI / 5;
          var xx = cx + Math.cos(aa) * rr2, yy = cy + Math.sin(aa) * rr2;
          if (st === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
        }
        ctx.closePath();
        ctx.fill();
        break;
      case 'swap':
        // 双向箭头：双人协奏
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(cx - s, cy - 7); ctx.lineTo(cx + s, cy - 7);
        ctx.moveTo(cx + s - 8, cy - 13); ctx.lineTo(cx + s, cy - 7); ctx.lineTo(cx + s - 8, cy - 1);
        ctx.moveTo(cx + s, cy + 7); ctx.lineTo(cx - s, cy + 7);
        ctx.moveTo(cx - s + 8, cy + 1); ctx.lineTo(cx - s, cy + 7); ctx.lineTo(cx - s + 8, cy + 13);
        ctx.stroke();
        break;
      case 'fire':
        // 火焰（爆音）：外焰 + 一点内焰
        ctx.beginPath();
        ctx.moveTo(cx, cy - s * 1.1);
        ctx.bezierCurveTo(cx + s * 0.95, cy - s * 0.1, cx + s * 0.55, cy + s, cx, cy + s);
        ctx.bezierCurveTo(cx - s * 0.55, cy + s, cx - s * 0.95, cy - s * 0.1, cx, cy - s * 1.1);
        ctx.fill();
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.moveTo(cx, cy - s * 0.1);
        ctx.bezierCurveTo(cx + s * 0.4, cy + s * 0.25, cx + s * 0.22, cy + s * 0.85, cx, cy + s * 0.85);
        ctx.bezierCurveTo(cx - s * 0.22, cy + s * 0.85, cx - s * 0.4, cy + s * 0.25, cx, cy - s * 0.1);
        ctx.fill();
        ctx.globalAlpha = 1;
        break;
      case 'revive':
        // 循环箭头（再演一首）
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(cx, cy + 2, s * 0.8, -Math.PI * 0.5, Math.PI * 0.75);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx - 9, cy - s * 0.8 + 5);
        ctx.lineTo(cx + 9, cy - s * 0.8 + 5);
        ctx.lineTo(cx, cy - s * 0.8 - 8);
        ctx.closePath();
        ctx.fill();
        break;
      case 'blast':
        // 爆炸尖刺（爆裂和弦）
        ctx.beginPath();
        for (var bz2 = 0; bz2 < 12; bz2++) {
          var ba = bz2 * Math.PI / 6 - Math.PI / 2;
          var br = bz2 % 2 === 0 ? s * 1.15 : s * 0.48;
          var bx2 = cx + Math.cos(ba) * br, by2 = cy + Math.sin(ba) * br;
          if (bz2 === 0) ctx.moveTo(bx2, by2); else ctx.lineTo(bx2, by2);
        }
        ctx.closePath();
        ctx.fill();
        break;
      case 'stun':
        // 转圈的小星星（定音鼓）
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(cx, cy + s * 0.5, s * 1.05, s * 0.34, 0, 0, Math.PI * 2);
        ctx.stroke();
        for (var su = 0; su < 3; su++) {
          var sa2 = -Math.PI / 2 + su * (Math.PI * 2 / 3);
          ctx.beginPath();
          ctx.arc(cx + Math.cos(sa2) * s * 1.05, cy + s * 0.5 + Math.sin(sa2) * s * 0.34, 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      case 'blade':
        // 羊刀（狂暴之刃）：一把斜放的短刃 + 护手
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx - s * 0.55, cy + s * 0.75);
        ctx.lineTo(cx + s * 0.5, cy - s * 0.6);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx + s * 0.35, cy - s * 0.95);
        ctx.lineTo(cx + s * 1.0, cy - s * 0.95);
        ctx.lineTo(cx + s * 0.75, cy - s * 0.3);
        ctx.closePath();
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(cx - s * 0.15, cy + s * 0.15);
        ctx.lineTo(cx + s * 0.25, cy + s * 0.5);
        ctx.stroke();
        break;
      case 'xp':
      default:
        G.Sprites.drawSmall(ctx, '__xp', cx, cy, 9);
        break;
    }
    ctx.restore();
  }

  function wrapTextCentered(ctx, str, cx, y, maxW, lh, opt) {
    ctx.font = (opt.size || 13) + 'px ' + FONT;
    var line = '', lines = [];
    for (var i = 0; i < str.length; i++) {
      var test = line + str.charAt(i);
      if (ctx.measureText(test).width > maxW && line && !/[，。！？、]/.test(str.charAt(i))) { lines.push(line); line = str.charAt(i); }
      else line = test;
    }
    if (line) lines.push(line);
    for (i = 0; i < lines.length; i++) {
      txt(ctx, lines[i], cx, y + i * lh, { size: opt.size, align: 'center', color: opt.color });
    }
  }

  /* ----------------------------------------------------------- 中场商店 --- */

  function drawShopOverlay(ctx, run) {
    var W = CFG.VIEW_W, H = CFG.VIEW_H;
    ctx.fillStyle = 'rgba(6,5,12,0.7)';
    ctx.fillRect(0, 0, W, H);

    var pw = 720, ph = 400;
    var px = (W - pw) / 2, py = (H - ph) / 2;
    panel(ctx, px, py, pw, ph, { fill: 'rgba(14,12,22,0.97)', border: C.gold, glow: C.gold });

    txt(ctx, '中场休息', px + 28, py + 46, { size: 26, weight: 'bold', color: C.gold });
    txt(ctx, '第 ' + run.wave + ' 波结束 · 之后会更难', px + 28, py + 70, { size: 13, color: C.dim });
    txt(ctx, '金币 ' + run.coins, px + pw - 28, py + 46, {
      size: 22, align: 'right', color: C.gold, mono: true, weight: 'bold'
    });

    beginHit();
    var items = run.shopOffer || [];
    var iw = pw - 56, ih = 54;
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var x = px + 28, y = py + 96 + i * (ih + 10);
      var afford = run.coins >= it.price && !it.sold;
      var hot = hovering(i);
      panel(ctx, x, y, iw, ih, {
        fill: it.sold ? 'rgba(20,18,30,0.6)' : (hot ? 'rgba(44,38,64,0.95)' : 'rgba(26,23,40,0.85)'),
        border: it.sold ? C.line : (hot ? C.gold : (afford ? C.xpD : C.line))
      });
      txt(ctx, (i + 1) + '. ' + it.name, x + 18, y + 24, {
        size: 16, weight: 'bold', color: it.sold ? C.dim2 : C.white
      });
      txt(ctx, it.desc, x + 18, y + 43, { size: 12, color: it.sold ? C.dim2 : C.dim });
      txt(ctx, it.sold ? '已购买' : it.price + ' 金币', x + iw - 18, y + 34, {
        size: 16, align: 'right', mono: true, weight: 'bold',
        color: it.sold ? C.dim2 : (afford ? C.gold : C.bad)
      });
      (function (idx) { addHit(x, y, iw, ih, function () { run.buyShopItem(idx); }); })(i);
    }
    flushHit();

    var bw = 220, bh = 38, bx = px + pw / 2 - bw / 2, by = py + ph - 56;
    var hot2 = ui.hoverId === items.length;
    panel(ctx, bx, by, bw, bh, { fill: hot2 ? 'rgba(50,44,72,0.95)' : C.panel, border: hot2 ? C.pink : C.line });
    txt(ctx, '继续（回车）', px + pw / 2, by + 25, { size: 14, align: 'center', color: C.text });
    beginHitAdd(items.length, bx, by, bw, bh, function () { run.closeShop(); });
    flushHit();

    if (G.Input.wasPressed('1')) run.buyShopItem(0);
    if (G.Input.wasPressed('2')) run.buyShopItem(1);
    if (G.Input.wasPressed('3')) run.buyShopItem(2);
    if (G.Input.wasPressed('4')) run.buyShopItem(3);
    if (G.Input.wasPressed('enter')) run.closeShop();
  }
  function beginHitAdd(idx, x, y, w, h, cb) {
    // 保持 hoverId 索引与点击区一致：直接补一条命中区
    ui.hitRects.push({ x: x, y: y, w: w, h: h, cb: cb });
  }

  /* -------------------------------------------------------------- 暂停页 --- */

  // 有效伤害仅统计真正扣除的敌方血量，机关伤害单列。
  function towerReport(c,r,x,y){
    const t=r.tower,a=t.report,w=496,accent=t.floor.color,gold='#ffcf7e',dim='#bdbdd8';
    const num=v=>Math.round(v).toLocaleString('en-US');
    const label=(s,dx,dy,size,color=C.text,align='left',weight='')=>txt(c,s,x+dx,y+dy,{size,color,align,weight,shadow:false});
    const share=a.total?a.trap/a.total:0;
    panel(c,x,y,w,354,{fill:'rgba(17,17,34,.98)',border:accent,r:9});
    label('本层战报',24,38,21,accent,'left','bold');
    label((t.floor.i+1)+'F  /  '+t.floor.title+'   ·   战斗 '+fmtTime(a.time),w-24,37,15,dim,'right');
    c.fillStyle='#41415d';c.fillRect(x+24,y+55,w-48,1);
    const cols=[['有效伤害',num(a.total)],['每秒伤害',a.time>=1?num(a.total/a.time):'—'],['击倒',r.kills]];
    cols.forEach(([title,value],i)=>{
      label(title,25+i*161,84,15,dim);label(value,24+i*161,119,26,C.text,'left','bold');
    });
    const bw=w-48;
    c.fillStyle='#35354c';c.fillRect(x+24,y+137,bw,8);
    if(a.total){
      c.fillStyle=accent;c.fillRect(x+24,y+137,bw,8);
      c.fillStyle=gold;c.fillRect(x+24,y+137,bw*share,8);
    }
    label('机关伤害  '+num(a.trap)+'  /  '+Math.round(share*100)+'%',24,171,15,gold);
    label('其他伤害  '+num(a.total-a.trap),w-24,171,15,accent,'right');
    const rows=[
      ['机关击杀',a.trapKills,'机关命中首领',a.bossHits],
      ['损失生命',num(a.lost),'其中机关造成',num(a.trapLost)],
      ['护盾吸收',num(a.shield),'精准滑步',G.Player.perfectSlides],
      ['最高合拍',r.musicScene?G.Music.rank(r.musicScene.best).letter+'  ×'+r.musicScene.best:'—','空格踩拍',r.musicScene?.total??'—']
    ];
    rows.forEach(([l,v,r,n],i)=>{
      const dy=213+i*37;
      c.fillStyle='#35354a';c.fillRect(x+24,y+dy-25,w-48,1);
      label(l,24,dy,15,dim);label(String(v),219,dy,17,C.text,'right','bold');
      label(r,262,dy,15,dim);label(String(n),w-24,dy,17,C.text,'right','bold');
    });
  }
  function backToParty(){
    const r=G.game.run;
    if(!r.tower||!r.ended&&!r.tower.freeTrial)return;
    G.game.toMenu();G.TowerUI.open(r.tower);
  }
  function drawPause(ctx, run) {
    var W = CFG.VIEW_W, H = CFG.VIEW_H;
    ctx.fillStyle = 'rgba(6,5,12,0.66)';
    ctx.fillRect(0, 0, W, H);
    var pw = 380, ph = run.tower?.freeTrial ? 464 : 412, px = (W - pw) / 2, py = (H - ph) / 2;
    if(run.tower){
      px=W/2-448;
      if(run.tower.support)py-=50;
      towerReport(ctx,run,px+400,py);
    }
    panel(ctx, px, py, pw, ph, { fill: 'rgba(14,12,22,0.97)', border: C.pink, glow: C.pink });
    if(run.tower?.picked){
      const [wood,stone,metal]=run.tower.picked;
      txt(ctx,'本局已入库　木料 '+wood+'　石材 '+stone+'　金属件 '+metal,px+pw/2,py+64,{size:13,align:'center',color:C.gold});
    }
    txt(ctx, '暂停', px + pw / 2, py + (run.tower?.picked?36:50), { size: 24, align: 'center', weight: 'bold', color: C.text });

    var opts = [
      ['resume', '继续游戏'],
      ['stats', '角色属性　 I'],
      ['cards', '本局强化　 K'],
      ['settings', '画面与声音'],
      ['restart', run.rental ? '重新开始（归还卡组）' : '重新开始'],
      ['menu', run.tutorial ? '退出教程，返回主菜单' : run.practice ? '返回 Boss 编排' : '结束本局并结算']
    ];
    if(run.tower?.freeTrial)opts.push(['party','返回编队（B）']);
    var direction = Number(G.Input.wasPressed('down') || G.Input.wasPressed('s')) -
      Number(G.Input.wasPressed('up') || G.Input.wasPressed('w'));
    if (direction) ui.pauseCursor = (ui.pauseCursor + direction + opts.length) % opts.length;
    beginHit();
    var bw = 300, bh = 40;
    for (var i = 0; i < opts.length; i++) {
      var x = px + pw / 2 - bw / 2, y = py + 80 + i * (bh + 10);
      var hot = hovering(i) || ui.pauseCursor === i;
      panel(ctx, x, y, bw, bh, { fill: hot ? 'rgba(46,40,68,0.95)' : C.panel, border: hot ? C.pink : C.line });
      txt(ctx, opts[i][1], px + pw / 2, y + 26, { size: 15, align: 'center', color: C.text });
      (function (id) {
        addHit(x, y, bw, bh, function () { pauseAction(id); });
      })(opts[i][0]);
    }
    flushHit();
    if (G.Input.wasPressed('enter') && !G.Input.wasPressed('click')) pauseAction(opts[ui.pauseCursor][0]);
    if(run.tower?.freeTrial&&G.Input.wasPressed('b'))backToParty();

    if(run.tower?.support){
      const s=run.tower.support,k=s.kit;
      panel(ctx,W/2-340,py+ph+14,680,100,{fill:'rgba(14,12,22,.96)',border:s.color});
      txt(ctx,'后排支援 · '+G.CHARS[s.id].name+'　 /　T  '+k.name+'　'+k.cd+' 秒',W/2-322,py+ph+40,{size:16,weight:'bold',color:s.color});
      txt(ctx,'被动 · '+k.passive+'　'+k.tip,W/2-322,py+ph+69,{size:14,color:C.text});
      txt(ctx,'主动 · '+k.desc,W/2-322,py+ph+94,{size:14,color:C.text});
    }
    txt(ctx, '方向键选择 · 回车确认 · U 强化图鉴', px + pw / 2, py + ph - 16, {
      size: 11, align: 'center', color: C.dim2
    });
  }

  function pauseAction(id) {
    var game = G.game;
    if(id==='party')backToParty();
    else if (id === 'stats'||id === 'cards') G.RunInfo.open(id);
    else if (id === 'resume') game.paused = false;
    else if (id === 'settings') openSettings();
    else if (id === 'restart') game.restartCurrent();
    else if (id === 'menu') {
      if (game.run.practice) game.backToBossStudio();
      else {
        game.paused = false;
        game.run.settleRun(true);
      }
    }
  }

  /* -------------------------------------------------------------- 结算页 --- */

  function drawPracticeEnd(ctx, run) {
    var game = G.game;
    var W = CFG.VIEW_W, H = CFG.VIEW_H;
    var x = W / 2 - 250, y = H / 2 - 114;
    ctx.fillStyle = 'rgba(6,5,12,0.76)';
    ctx.fillRect(0, 0, W, H);
    panel(ctx, x, y, 500, 228, { fill: 'rgba(14,12,22,0.96)', border: run.practiceWon ? C.blue : C.pink });
    var title = run.relay ? (run.practiceWon ? '连战通关' : '连战结束') : (run.practiceWon ? '试打完成' : '试打结束');
    var results = run.relay ? '完成 ' + run.relay.cleared + ' / ' + run.relay.looks.length + ' 场' : run.practice.name;
    txt(ctx, title, W / 2, y + 52, {
      size: 28, align: 'center', weight: 'bold', color: C.text
    });
    txt(ctx, results + ' · ' + fmtTime(run.time), W / 2, y + 92, {
      size: 15, align: 'center', color: C.blue
    });
    txt(ctx, '挑战结果独立于正式战绩', W / 2, y + 121, { size: 12, align: 'center', color: C.dim });

    beginHit();
    [['再试一次（R）', function () { game.restartCurrent(); }],
      ['返回编排（Esc）', function () { game.backToBossStudio(); }]].forEach(function (item, index) {
      var bx = x + 42 + index * 215;
      panel(ctx, bx, y + 157, 200, 43, { fill: C.panel, border: hovering(index) ? C.pink : C.line });
      txt(ctx, item[0], bx + 100, y + 184, { size: 14, align: 'center', color: C.text });
      addHit(bx, y + 157, 200, 43, item[1]);
    });
    flushHit();
    if (G.Input.wasPressed('r') || G.Input.wasPressed('enter')) game.restartCurrent();
    else if (G.Input.wasPressed('escape')) game.backToBossStudio();
  }

  function drawEncoreEnd(ctx, run) {
    var game = G.game, encore = run.encore, result = encore.result;
    var W = CFG.VIEW_W, H = CFG.VIEW_H;
    var x = W / 2 - 330, y = H / 2 - 218;
    var title = result.cleared ? '返场完成' : (result.voluntary ? '提前收场' : '返场中断');
    var accent = result.cleared ? C.gold : C.pink;
    ctx.fillStyle = 'rgba(6,5,12,0.82)';
    ctx.fillRect(0, 0, W, H);
    panel(ctx, x, y, 660, 436, { fill: 'rgba(17,14,29,0.98)', border: accent, r: 8 });
    ctx.fillStyle = accent;
    ctx.fillRect(x + 33, y + 34, 5, 29);
    txt(ctx, title, x + 52, y + 60, { size: 28, weight: 'bold', color: C.text });
    txt(ctx, 'ENCORE  /  ' + fmtTime(run.time), x + 626, y + 56,
      { size: 17, align: 'right', mono: true, color: accent });

    panel(ctx, x + 34, y + 90, 592, 119, { fill: '#292237', border: C.line });
    txt(ctx, result.newRecord ? '本场得分  ·  新纪录！' : '本场得分', x + 58, y + 124,
      { size: 16, color: result.newRecord ? C.gold : C.dim });
    txt(ctx, String(encore.score), x + 56, y + 184, { size: 50, weight: 'bold', mono: true, color: C.gold });
    txt(ctx, '评价', x + 598, y + 124, { size: 16, color: C.dim, align: 'right' });
    txt(ctx, result.grade || '—', x + 600, y + 184,
      { size: 50, weight: 'bold', mono: true, align: 'right', color: accent });

    var stats = [['最高连击', encore.bestCombo], ['点亮追光', encore.spots], ['返场最高分', G.Save.data.encoreBest || 0]];
    for (var i = 0; i < stats.length; i++) {
      var sx = x + 130 + 200 * i;
      txt(ctx, stats[i][0], sx, y + 245, { size: 15, align: 'center', color: C.dim });
      txt(ctx, String(stats[i][1]), sx, y + 280, { size: 25, align: 'center', mono: true, color: C.text });
    }
    var note = !result.cleared ? '完成三首曲目后才会更新返场最高分。'
      : (G.Save.storageOK ? '返场独立计分，不影响常规演出战绩。' : '本地存储已禁用，记录仅在本次打开期间有效。');
    txt(ctx, note, W / 2, y + 322, { size: 14, align: 'center', color: C.dim });

    beginHit();
    var actions = [
      ['再次返场（R）', function () { game.restartCurrent(); }],
      ['主菜单（Esc）', function () { game.toMenu(); }]
    ];
    for (i = 0; i < actions.length; i++) {
      var bx = x + 34 + 304 * i, hot = hovering(i);
      var color = i ? C.blue : accent;
      panel(ctx, bx, y + 352, 288, 50, { fill: hot ? color : C.panel, border: color });
      txt(ctx, actions[i][0], bx + 144, y + 383, {
        size: 17, align: 'center', weight: 'bold', color: hot ? '#170f23' : color, shadow: !hot
      });
      addHit(bx, y + 352, 288, 50, actions[i][1]);
    }
    flushHit();
    if (G.Input.wasPressed('click')) return;
    if (G.Input.wasPressed('r') || G.Input.wasPressed('enter')) game.restartCurrent();
    else if (G.Input.wasPressed('escape')) game.toMenu();
  }

  function drawGameOver(ctx, run) {
    if (run.encore) {
      drawEncoreEnd(ctx, run);
      return;
    }
    if (run.practice) {
      drawPracticeEnd(ctx, run);
      return;
    }
    var W = CFG.VIEW_W, H = CFG.VIEW_H;
    ctx.fillStyle = 'rgba(8,4,8,0.82)';
    ctx.fillRect(0, 0, W, H);

    var voluntary = run.endStats && run.endStats.voluntary;
    gradientTitle(ctx, voluntary ? '本局结束' : 'GAME OVER', W / 2, 110, 52, '#ff6a7a', '#8c2f4a');
    txt(ctx, !voluntary && run.endStats ? (G.CHARS[run.endStats.char].name + ' 倒下了……') : '', W / 2, 140, {
      size: 14, align: 'center', color: C.dim
    });

    var st = run.endStats || { wave: run.wave, time: run.time, kills: run.kills,
      coins: run.coinsEarned, bankedCoins: run.coins, level: run.level };
    var rows = [
      ['坚持波次', '第 ' + st.wave + ' 波'],
      ['存活时间', fmtTime(st.time)],
      ['击倒人数', st.kills + ' 人'],
      ['到达等级', 'Lv.' + st.level],
      ['本局获得金币', st.coins],
      [G.Save.storageOK ? '存入存档金币' : '本次打开新增金币', '+' + (st.bankedCoins || 0)]
    ];
    if (run.musicScene) {
      var music = run.musicScene;
      rows.push(['最高战斗合拍',music.best+' 次   '+G.Music.rank(music.best).letter]);
      rows.push(['空格踩拍',music.total+' 次']);
      rows.push(['场景卡触发',music.rewards+' 次']);
    }
    var pw = 460, px = W / 2 - pw / 2, py = 170;
    if(run.tower){px=W/2-490;py=216;towerReport(ctx,run,px+482,py);}
    panel(ctx, px, py, pw, rows.length * 32 + 24, { fill: 'rgba(14,12,22,0.92)', border: C.line });
    for (var i = 0; i < rows.length; i++) {
      var y = py + 34 + i * 32;
      txt(ctx, rows[i][0], px + 24, y, { size: 14, color: C.dim });
      txt(ctx, rows[i][1], px + pw - 24, y, {
        size: 15, align: 'right', color: i >= 4 ? C.gold : C.text, mono: true, weight: 'bold'
      });
    }

    if (run.rental) txt(ctx, '已归还 · ' + run.rental.name + '　再来一局不续租', W/2, 538,
      {size:16,align:'center',color:'#ffbe8b'});
    var best = G.Save.data.bestWave || 1;
    txt(ctx, '历史最高波次：第 ' + best + ' 波' + (st.newWaveRecord ? '   ★ 新纪录！' : ''), W / 2, py + rows.length * 32 + 48, {
      size: 13, align: 'center', color: st.newWaveRecord ? C.gold : C.dim
    });

    beginHit();
    var bw = 200, bh = 42, gap = 20;
    var specs = [
      ['retry', '再来一局（R）', C.pink],
      ['meta', '强化商店（K）', C.gold],
      ['menu', '主菜单（Esc）', C.blue]
    ];
    if(run.tower)specs.splice(1,0,['party','返回编队（B）',run.tower.floor.color]);
    var total = bw*specs.length+gap*(specs.length-1);
    for (i = 0; i < specs.length; i++) {
      var x = W / 2 - total / 2 + i * (bw + gap), y = H - 96;
      var hot = hovering(i);
      panel(ctx, x, y, bw, bh, { fill: hot ? 'rgba(46,40,68,0.95)' : C.panel, border: hot ? specs[i][2] : C.line, glow: hot ? specs[i][2] : null });
      txt(ctx, specs[i][1], x + bw / 2, y + 27, { size: 15, align: 'center', color: C.text, weight: hot ? 'bold' : '' });
      (function (id) {
        addHit(x, y, bw, bh, function () {
          var game = G.game;
          if (id === 'retry') game.restartCurrent();
          else if (id === 'party') backToParty();
          else if (id === 'meta') openMetaShop();
          else game.toMenu();
        });
      })(specs[i][0]);
    }
    flushHit();

    if (G.Input.wasPressed('r') || G.Input.wasPressed('enter')) G.game.restartCurrent();
    if (G.Input.wasPressed('k')) openMetaShop();
    if(run.tower&&G.Input.wasPressed('b'))backToParty();
    if (G.Input.wasPressed('escape')) G.game.toMenu();
  }

  /* ------------------------------------------------------------ 顶层绘制 --- */

  function draw(ctx, game, run) {
    ctx.save();
    if(ui.screen!=='menu' && canvas.style.cursor)canvas.style.cursor='';
    if (ui.screen === 'menu') {
      drawMenu(ctx, game);
    } else if (ui.screen === 'chars') {
      drawChars(ctx, game);
    } else if (ui.screen === 'help') {
      drawHelp(ctx);
    } else if (ui.screen === 'shop') {
      drawMetaShop(ctx);
    } else {
      // 游戏中
      if (run) {
        run.draw(ctx);
        if(!run.tutorial || (run.tutorial.reveal && run.tutorial.step!=='finish')) drawHUD(ctx, run);
        drawOffscreenMarkers(ctx, run);
        if(!game.paused) G.Tutorial.draw(ctx,run,ui.t);
        if (game.paused && run.phase !== 'dead') drawPause(ctx, run);
        else if (run.phase === 'levelup') drawLevelUp(ctx, run);
        else if (run.phase === 'shop') drawShopOverlay(ctx, run);
        else if (run.phase === 'dead') drawGameOver(ctx, run);
      }
    }
    // 扫描线（可关）
    if (G.Save.data && G.Save.data.pref.scanline) scanlines(ctx);
    if (ui.toastT > 0) {
      ui.toastT -= 1 / 60;
      ctx.save();
      ctx.globalAlpha = clamp(ui.toastT / 0.4, 0, 1);
      var tw = 240, toastY = guidedShop?535:CFG.VIEW_H - 198;
      panel(ctx, CFG.VIEW_W / 2 - tw / 2, toastY, tw, 30, { fill: 'rgba(10,8,18,0.9)', border: C.purple });
      txt(ctx, ui.toastText, CFG.VIEW_W / 2, toastY + 20, { size: 13, align: 'center', color: C.text });
      ctx.restore();
    }
    ctx.restore();
  }

  function scanlines(ctx) {
    ctx.save();
    ctx.globalAlpha = 0.055;
    ctx.fillStyle = '#000';
    for (var y = 0; y < CFG.VIEW_H; y += 3) ctx.fillRect(0, y, CFG.VIEW_W, 1);
    ctx.restore();
  }

  ui.touch = {
    menu: id => menuAction(G.game,id), pause: pauseAction, party: backToParty,
    get guided(){return guidedShop;},
    leave(){if(guidedShop)leaveShop();else ui.screen='menu';}
  };
  ui.draw = draw;
  ui.tick = function (dt) { ui.t += dt; if(ui.screen==='menu')ui.roomTime=(ui.roomTime||0)+dt; };
  ui.drawCardIcon = drawCardIcon;
  G.UI = ui;
  G.ui = ui;
  G.el = { ui: ui };
})();
