/* =============================================================================
 * dev/shot.js —— 用系统自带浏览器（Edge/Chrome 无头模式）给游戏截图
 *
 * 为什么需要：逻辑层已经用 dev/smoke.js 全绿了，但"像素画得对不对、HUD 有没有
 * 叠字、角色长得像不像"这些只能看图。无头浏览器 + CDP 就能自动跑一遍真游戏并截图。
 *
 * 用法：
 *   node dev/shot.js                 截"主菜单 + 游戏进行中 + 升级选卡"三张
 *   node dev/shot.js menu            只截主菜单
 * 输出：docs/shots/*.png
 * ========================================================================== */
'use strict';

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const http = require('http');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'docs', 'shots');
const PORT = 9333;

const BROWSERS = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
];

function findBrowser() {
  for (const b of BROWSERS) if (fs.existsSync(b)) return b;
  throw new Error('找不到 Edge/Chrome，无法截图');
}

function httpGet(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => resolve(data));
    }).on('error', reject);
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* --------------------------------------------------------------- CDP 客户端 --- */

class CDP {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', () => resolve());
      this.ws.addEventListener('error', (e) => reject(new Error('WebSocket 连接失败')));
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(JSON.stringify(msg.error)));
        else resolve(msg.result);
      }
    });
  }

  send(method, params) {
    const id = ++this.id;
    const payload = JSON.stringify({ id, method, params: params || {} });
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(payload);
      setTimeout(() => {
        if (this.pending.has(id)) { this.pending.delete(id); reject(new Error(method + ' 超时')); }
      }, 20000);
    });
  }

  close() { try { this.ws.close(); } catch (e) { /* 忽略 */ } }
}

/* ----------------------------------------------------------------- 主流程 --- */

async function main() {
  const only = process.argv[2] || null;
  if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });

  const browser = findBrowser();
  const profile = path.join(require('os').tmpdir(), 'bdz-shot-profile');
  const pagePath = path.join(ROOT, 'index.html').replace(/\\/g, '/');
  const url = 'file:///' + pagePath + (process.argv.includes('--comic') ? '' : '#menu');

  console.log('浏览器：' + browser);
  console.log('页面：' + url);

  const proc = spawn(browser, [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--mute-audio',
    '--no-first-run',
    '--no-default-browser-check',
    '--remote-debugging-port=' + PORT,
    '--user-data-dir=' + profile,
    '--window-size=1400,860',   // 让 1280×720 的画布在截图里 1:1 显示（不改会缩放一点）
    url
  ], { stdio: 'ignore' });

  let wsUrl = null;
  for (let i = 0; i < 40 && !wsUrl; i++) {
    await sleep(400);
    try {
      const list = JSON.parse(await httpGet('http://127.0.0.1:' + PORT + '/json/list'));
      const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) wsUrl = page.webSocketDebuggerUrl;
    } catch (e) { /* 还没起来，继续等 */ }
  }
  if (!wsUrl) { proc.kill(); throw new Error('连不上浏览器调试端口'); }

  const cdp = new CDP(wsUrl);
  await cdp.ready;
  await cdp.send('Runtime.enable');
  await cdp.send('Page.enable');

  async function evaluate(expr) {
    const r = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error('页面报错：' + JSON.stringify(r.exceptionDetails.text || r.exceptionDetails));
    return r.result && r.result.value;
  }

  async function shot(name) {
    const r = await cdp.send('Page.captureScreenshot', { format: 'png' });
    const file = path.join(OUT, name + '.png');
    fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
    console.log('  已保存 ' + path.relative(ROOT, file) + '  (' + Math.round(fs.statSync(file).size / 1024) + ' KB)');
  }

  /* 把"已经被打死的这一局"救回来，好让后面的演示图不是在尸体上拍的。
     2026-10-13 踩到：autoplay 常常在 06-late 之前就阵亡（phase='dead'、run.hp=0），
     而选卡/图鉴的摆拍代码会把 phase 强行改回 'wave' —— 于是暂停图与图鉴图都拍成了
     HUD 写着「0 / 283」的"僵尸局"。看图的人只会以为血条坏了，其实是摆拍摆在了尸体上。
     所以每次摆拍前先调这个：真死了才补血、清 dead、回到 wave。 */
  async function ensureAlive(label) {
    const info = await evaluate(`(function(){
      var G = window.G, run = G.game.run;
      var wasDead = (run.phase === 'dead') || !!G.Player.dead || run.hp <= 0;
      if (wasDead) {
        run.hp = run.stats.hpMax;
        G.Player.dead = false;
        run.phase = 'wave';
        run.phaseT = 0;
        G.game.paused = false;
      }
      return JSON.stringify({ 拍前是否已阵亡: wasDead,
        血量: Math.round(run.hp) + '/' + Math.round(run.stats.hpMax) });
    })()`);
    console.log('  ' + label + ' 前状态：' + info);
  }

  // 等游戏初始化完
  let ready = false;
  for (let i = 0; i < 30 && !ready; i++) {
    await sleep(300);
    try { ready = await evaluate('!!window.__BDZ_READY__'); } catch (e) { /* 忽略 */ }
  }
  console.log('游戏就绪：' + ready);
  const boot = await evaluate('document.getElementById("boot-hint").textContent');
  console.log('状态行：' + boot);

  async function key(code, keyStr) {
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: keyStr, windowsVirtualKeyCode: keyStr === 'Enter' ? 13 : 0 });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: keyStr });
  }

  // 1) 主菜单（先清掉存档，截出来的是"全新玩家"的样子，别带上次测试的战绩）
  try {
    await evaluate('localStorage.clear(); location.reload();');
    await sleep(2500);
  } catch (e) { /* 忽略 */ }
  await shot('01-menu');
  if (only === 'menu') { cdp.close(); proc.kill(); return; }

  // 2~6) 战斗画面：用带调试参数的地址新开一个页面，让 autoplay 自己跑
  //   （另外 01-menu 那张已经验证过"点开始按钮"能进游戏：dev/smoke.js 里有回归断言）
  await cdp.send('Page.navigate', { url: url + '?start=anon&autoplay=1' });
  await sleep(3000);
  await shot('02-start');
  await sleep(4000);
  await shot('03-fighting');
  await sleep(6000);
  await shot('04-wave');

  // 4b) HUD 掉血证据（2026-10-13 加）
  //   老 bug：扣血写的是 Player.hp（写死 100），HUD 血条/数字读的是 run.hp，两份不同步 ——
  //   于是被咬了血条一动不动。这张图的用处就是"肉眼能看见血条不满"，配合 dev/smoke.js
  //   里那节「血条必须真的掉」的逻辑断言，两边互为证据。
  //   注意两个条件：① 要掉到 75% 以下（差一两滴血的血条看着还是满的，不算证据）；
  //   ② 排除 phase==='dead'：autoplay 打得笨，常常撑不到后期，死了再拍就成结算画面了。
  if (await waitFor('window.G.game.run.hp < window.G.game.run.stats.hpMax * 0.75 && window.G.game.run.phase !== "dead"', 60000, '玩家明显掉血')) {
    await sleep(150);
    await shot('04b-hp-drop');
    const hpDiag = await evaluate(`JSON.stringify({
      runHp: Math.round(window.G.game.run.hp),
      runHpMax: Math.round(window.G.game.run.stats.hpMax),
      playerHp: Math.round(window.G.Player.hp)
    })`);
    console.log('  掉血快照（血条数据 / 上限 / Player.hp）：' + hpDiag);
  }

  async function waitFor(expr, timeoutMs, label) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeoutMs) {
      try { if (await evaluate(expr)) return true; } catch (e) { /* 忽略 */ }
      await sleep(250);
    }
    console.log('  （等不到' + label + '，跳过这张）');
    return false;
  }

  // 更晚期：僵尸多起来 + BOSS/精英
  await sleep(20000);
  await shot('06-late');

  // 5) 升级选卡界面 —— 不靠 autoplay 自然升级（它打得笨，常常第 4~6 波就阵亡，等不到升级），
  //    改成先停掉 autoplay、人为指定 4 张 2026-10-13 新卡再弹界面。
  //    这张图是"人为挑卡"的演示图，只为一眼看清新卡的图标与描述排版；逻辑正确性由
  //    dev/smoke.js 的「新技能组」那一节保证。
  try {
    await ensureAlive('升级卡演示');
    await evaluate(`(function(){
      window.G.AutoPlay.enabled = false;
      var r = window.G.game.run;
      var ids = ['burn', 'chain', 'drone', 'revive'];
      r.cards = ids.map(function (id) {
        return window.G.UPGRADES.filter(function (u) { return u.id === id; })[0];
      });
      r.pendingLevels = 1;
      r.phase = 'levelup';
      r.cardHover = 0;
      return r.cards.length;
    })()`);
    await sleep(400);
    await shot('05-levelup');
    // 拍完必须把这一局还回"正常进行中"：否则后面的暂停图会叠在选卡界面上（踩过一次）
    await evaluate('(function(){var r=window.G.game.run; r.pendingLevels=0; r.cards=null; r.phase="wave"; window.G.AutoPlay.enabled=true;})()');
    await sleep(300);
  } catch (e) {
    console.log('  （选卡截图跳过：' + e.message + '）');
  }

  // 暂停界面（先确保这一局还活着：死局按不出暂停面板，只能在结算画面上叠图）
  await ensureAlive('暂停演示');
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyP', key: 'p', windowsVirtualKeyCode: 80 });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyP', key: 'p', windowsVirtualKeyCode: 80 });
  await sleep(600);
  await shot('07-pause');

  // 8) 怪物图鉴：把所有敌人（含 4 只 BOSS）各摆一只，一屏看完新怪长什么样。
  //    两个坑都踩过，所以这次的做法写清楚：
  //      · 用「定身」(stunT) 而不是"暂停"来冻住它们 —— 暂停会画出暂停面板挡住半屏；
  //      · 站位要分层且避开画面正中的玩家（镜头恒以玩家为中心，所以"把玩家挪开"是没用的）：
  //        上面两行放小怪（第二行错开半格），最下面一行放 BOSS，中间空出玩家；
  //      · 摆拍前先 ensureAlive()：否则是在一具尸体上拍图鉴，HUD 写着 0/283；
  //      · 把武器/技能冷却拉满 + 关掉 autoplay：不然玩家会当场把摆好的怪打死几只；
  //      · 名字标签用"包一层 G.UI.draw"的办法画：游戏每帧都重绘 canvas，
  //        只在某一帧画标签会被下一帧冲掉，所以挂钩子让它每帧跟着重画。
  try {
    await ensureAlive('怪物图鉴');
    // 8a) 先给图鉴找一块"干净舞台"：镜头把玩家钉在画面正中，所以要挪的是玩家。
    //     后台的墙块会正好压在队伍上（上一版图里就有一块紫色掩体），所以按"离地图中心最近、
    //     且整个取景框内没有任何墙"来选点，再把玩家瞬移过去、等镜头追稳。
    const stage = await evaluate(`(function(){
      var G = window.G, W = G.CFG.ARENA_W, H = G.CFG.ARENA_H;
      function free(cx, cy) {
        for (var x = cx - 300; x <= cx + 300; x += 32) {
          for (var y = cy - 160; y <= cy + 160; y += 32) {
            if (G.World.blocked(x, y, 10)) return false;
          }
        }
        return true;
      }
      var cands = [], x, y;
      for (x = 320; x <= W - 320; x += 64) for (y = 200; y <= H - 200; y += 64) cands.push({ x: x, y: y });
      cands.sort(function (a, b) {
        return (Math.abs(a.x - W / 2) + Math.abs(a.y - H / 2)) - (Math.abs(b.x - W / 2) + Math.abs(b.y - H / 2));
      });
      for (var i = 0; i < cands.length; i++) {
        if (free(cands[i].x, cands[i].y)) {
          G.Player.x = cands[i].x; G.Player.y = cands[i].y;
          G.Zombies.list.length = 0;
          return JSON.stringify({ 舞台: cands[i], 候选点: cands.length });
        }
      }
      return '没找到干净空地，保持原位';
    })()`);
    console.log('  图鉴舞台：' + stage);
    await sleep(900);        // 等镜头追上瞬移后的玩家（不然标签与精灵会错位）
    const n = await evaluate(`(function(){
      var G = window.G, g = G.game, run = g.run;
      g.paused = false;
      G.Zombies.list.length = 0;
      G.Bullets.list.length = 0;
      G.Pickups.orbs.length = 0;
      G.Pickups.coins.length = 0;
      if (G.Fx2.floats) G.Fx2.floats.length = 0;
      G.AutoPlay.enabled = false;
      run.weaponCd = 9999; run.skillCd = 9999;      // 摆拍期间玩家不许出手
      run.phase = 'wave'; run.spawnQueue = []; run.waveTotal = 0;
      run.bossAlive = null;                        // 清掉上一只 BOSS 的血条（否则它会横在第二行上）

      var defs = [], k;
      for (k in G.ENEMIES) if (Object.prototype.hasOwnProperty.call(G.ENEMIES, k)) defs.push(G.ENEMIES[k]);
      var small = defs.filter(function (d) { return !d.isBoss; });
      var bosses = defs.filter(function (d) { return !!d.isBoss; });

      var px = G.Player.x, py = G.Player.y;
      var spots = [];
      // 站位按"画面正中是玩家"来排：
      //   第一行 6 只（y-112，躲开顶部 HUD 与 BOSS 血条）、第二行 5 只（y-42，错开半格避开玩家）、
      //   最下面一行 4 只 BOSS（y+100，标签不会贴到底部提示条）。
      var i, c;
      for (i = 0; i < 6 && i < small.length; i++) {
        spots.push({ def: small[i], x: px + (i - 2.5) * 62, y: py - 112 });
      }
      for (i = 6; i < small.length; i++) {
        c = i - 6;
        spots.push({ def: small[i], x: px + (c - 2) * 62 + 31, y: py - 42 });
      }
      // BOSS：最下面一行，左右各两只，中间空出玩家
      for (i = 0; i < bosses.length; i++) {
        var half = (bosses.length - 1) / 2;
        spots.push({ def: bosses[i], x: px + (i - half) * 150, y: py + 100 });
      }
      var labels = [];
      for (i = 0; i < spots.length; i++) {
        var s = spots[i];
        var z = G.Zombies.spawn(s.def, s.x, s.y, 3, {});
        z.spawnT = 0; z.walkT = 0; z.stunT = 9999;   // 定身：不动不咬，画面干净
        z.hp = z.hpMax; z.dir = 1;
        labels.push({ x: s.x, y: s.y, size: z.size, name: s.def.name, boss: !!s.def.isBoss });
      }
      window.__bestiary = labels;

      // 每帧补画名字（canvas 每帧被重绘，只在某一帧画会被冲掉）
      var origDraw = G.UI.draw;
      G.UI.draw = function (ctx, game, run2) {
        origDraw.call(G.UI, ctx, game, run2);
        var list = window.__bestiary;
        if (!list || !run2) return;
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = 'bold 12px "Microsoft YaHei", "PingFang SC", sans-serif';
        for (var q = 0; q < list.length; q++) {
          var it = list[q];
          // 世界坐标 → 屏幕坐标（和 Run.draw 的 ctx.scale(ZOOM) 一致，50-ui.js:628 同一套算法）
          var sx = (it.x - run2.cam.x) * G.CFG.ZOOM;
          var sy = (it.y - run2.cam.y) * G.CFG.ZOOM + it.size * G.CFG.ZOOM * 0.5 + 12;
          var w = ctx.measureText(it.name).width + 10;
          ctx.fillStyle = 'rgba(8,6,14,0.72)';
          ctx.fillRect(sx - w / 2, sy - 9, w, 18);
          ctx.strokeStyle = it.boss ? 'rgba(242,36,60,0.9)' : 'rgba(255,255,255,0.22)';
          ctx.lineWidth = 1;
          ctx.strokeRect(sx - w / 2, sy - 9, w, 18);
          ctx.fillStyle = it.boss ? '#ff98a6' : '#eaeaf0';
          ctx.fillText(it.name, sx, sy);
        }
        ctx.restore();
      };
      return small.length + '+' + bosses.length + '=' + spots.length;
    })()`);
    await sleep(800);        // 等镜头把玩家（=画面中心）追稳，标签才对得齐
    await shot('08-bestiary');
    console.log('  怪物图鉴：摆了 ' + n + ' 只（小怪+BOSS），每只带名字标签');
  } catch (e) {
    console.log('  （图鉴截图跳过：' + e.message + '）');
  }

  const diag = await evaluate(`(function(){
    var g = window.G.game, r = g.run;
    return JSON.stringify({
      screen: g.screen, paused: g.paused, wave: r.wave, phase: r.phase,
      hp: Math.round(window.G.Player.hp), lv: r.level, kills: r.kills,
      zombies: window.G.Zombies.list.length, bullets: window.G.Bullets.list.length,
      orbs: window.G.Pickups.orbs.length, coins: window.G.Pickups.coins.length
    });
  })()`);
  console.log('运行状态：' + diag);

  cdp.close();
  proc.kill();
  await sleep(300);
}

main().catch((e) => {
  console.error('截图失败：' + e.message);
  process.exit(1);
});
