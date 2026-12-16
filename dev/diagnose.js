/* =============================================================================
 * dev/diagnose.js —— 把"页面只显示 Script error."的真话挖出来
 *
 * 为什么需要：用 file:// 双击打开 index.html 时，浏览器把脚本异常一律抹成
 * "Script error."（file:// 被当成跨源，异常详情不给页面），页面上的红框就只剩这一句，
 * 什么都定位不了。这个脚本改用「本地 http 服务器 + Edge(无头) + CDP」打开同一个游戏：
 *   · http:// 下不再是跨源 → 异常详情完整；
 *   · CDP 的 Runtime.exceptionThrown / Log.entryAdded 还额外给出 stack 与 console.error。
 * 所以凡是"浏览器里报错、dev/smoke.js 却是绿的"问题，都先跑它。
 *
 * 用法：
 *   node dev/diagnose.js                 打开主菜单，跑几秒，打印所有异常
 *   node dev/diagnose.js --play          再自动开一局（?start=anon&autoplay=1）跑 60 秒
 *   node dev/diagnose.js --allcards      全部升级卡同时生效，再自动打 60 秒
 *   node dev/diagnose.js --cdr           复现"减技能冷却叠 3 层"（回旋斩负半径那一档）
 *   node dev/diagnose.js --late          跳到第 13 波（召尸者 11+ / 牧师尸 13+）长跑 150 秒
 *   node dev/diagnose.js --late=20       同上，指定起始波次
 *   node dev/diagnose.js --seconds=300   覆盖上面各"跑多久"的默认值（秒）
 *   node dev/diagnose.js --keep          保留浏览器里已有的存档（默认先清掉，模拟全新玩家）
 *   node dev/diagnose.js --save=xxx      先塞一份存档再启动（用来复现"旧存档引起"的报错）
 * 退出码：有异常或页面红框 → 1；干净 → 0
 *
 * 为什么要有 --late（2026-10-13 加）：--play/--allcards 都只跑 60 秒，
 * 而自动演示机器人常常第 4~6 波就阵亡 —— 第 11 波的召尸者、第 13 波的牧师尸
 * 从来没见过真浏览器。--late 直接跳到后期波次、并把血量给到打不死的量级
 * （**不是无敌**：受伤/护盾路径照跑，只是死不掉，够时间把后期 AI 全跑一遍），
 * 同时用页面内挂钩记录"哪些怪真的出场了 / 真的召了 / 真的治疗了"。
 * ========================================================================== */
'use strict';

const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

const ROOT = path.resolve(__dirname, '..');
const PORT = 8899;
const DEBUG_PORT = 9334;
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.json': 'application/json'
};

const argv = process.argv.slice(2);
const PLAY = argv.includes('--play');
const UI = argv.includes('--ui');
const ALLCARDS = argv.includes('--allcards');
const CDR = argv.includes('--cdr');
const KEEP = argv.includes('--keep');
const saveArg = (argv.find((a) => a.startsWith('--save=')) || '').slice(7);
// --seconds=N：统一覆盖下面各模式"跑多久"（默认 60 秒；--late 默认 150 秒）
const secArg = parseInt((argv.find((a) => a.startsWith('--seconds=')) || '').slice(10), 10);
const secOf = (dflt) => (secArg > 0 ? secArg : dflt);
// --late[=波次]：跳到后期波次长跑（默认第 13 波 —— 召尸者 11+ / 牧师尸 13+ 都在池子里）
const lateArg = argv.find((a) => a === '--late' || a.startsWith('--late='));
const LATE = !!lateArg;
const lateWave = (lateArg && parseInt(lateArg.split('=')[1], 10)) || 13;

const BROWSERS = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
];

function findBrowser() {
  for (const b of BROWSERS) if (fs.existsSync(b)) return b;
  throw new Error('找不到 Edge/Chrome');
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
    this.handlers = [];
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', () => resolve());
      this.ws.addEventListener('error', () => reject(new Error('WebSocket 连接失败')));
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method) {
        for (const h of this.handlers) h(msg.method, msg.params);
      }
    });
  }

  on(fn) { this.handlers.push(fn); }

  send(method, params) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params: params || {} }));
    });
  }

  close() { try { this.ws.close(); } catch (e) { /* 忽略 */ } }
}

/* -------------------------------------------------------------------- 主流程 --- */

async function main() {
  // 1) 静态服务器（http 下异常不再被跨源屏蔽）
  const server = http.createServer((req, res) => {
    let urlPath;
    try { urlPath = decodeURIComponent(String(req.url || '/').split('?')[0]); }
    catch { res.writeHead(400); res.end('bad path'); return; }
    const file = path.join(ROOT, urlPath === '/' ? 'index.html' : urlPath.slice(1));
    const relative = path.relative(ROOT, file);
    if (relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) {
      res.writeHead(403); res.end(); return;
    }
    fs.readFile(file, (err, buf) => {
      if (err) { res.writeHead(404); res.end('not found'); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
      res.end(buf);
    });
  });
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + PORT + '/index.html';
  console.log('本地服务：' + base);

  // 2) 无头浏览器（每次用一个干净的诊断 profile，排除平时浏览留下的缓存影响）
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'bdz-diag-profile-'));
  const proc = spawn(findBrowser(), [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--disable-sync', '--disable-background-networking', '--disable-default-apps',
    '--remote-debugging-port=' + DEBUG_PORT, '--user-data-dir=' + profile, 'about:blank'
  ], { stdio: 'ignore' });

  let wsUrl = null;
  for (let i = 0; i < 40 && !wsUrl; i++) {
    await sleep(300);
    try {
      const list = JSON.parse(await httpGet('http://127.0.0.1:' + DEBUG_PORT + '/json/list'));
      const page = list.find((t) => t.type === 'page');
      if (page) wsUrl = page.webSocketDebuggerUrl;
    } catch (e) { /* 还没起来 */ }
  }
  if (!wsUrl) { proc.kill(); server.close(); throw new Error('连不上浏览器调试端口'); }

  const cdp = new CDP(wsUrl);
  await cdp.ready;

  // 3) 收集所有异常 / console.error / 浏览器 error 日志
  const problems = [];
  cdp.on((method, params) => {
    if (method === 'Runtime.exceptionThrown') {
      const d = params.exceptionDetails || {};
      const ex = d.exception || {};
      problems.push({
        kind: '未捕获异常',
        where: (d.url || '?') + ':' + ((d.lineNumber || 0) + 1) + ':' + ((d.columnNumber || 0) + 1),
        text: ex.description || d.text || '(无描述)'
      });
    } else if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
      problems.push({
        kind: 'console.error',
        where: 'console',
        text: (params.args || []).map((a) => a.value || a.description || '').join(' ')
      });
    } else if (method === 'Log.entryAdded') {
      const e = params.entry || {};
      // favicon 的 404 是无意义噪音（index.html 里已经用 data: 图标消掉了，这里再兜一层）
      if (e.level === 'error' && !/favicon\.ico/.test(e.url || '')) {
        problems.push({ kind: '浏览器日志', where: e.url || '', text: e.text });
      }
    }
  });

  await cdp.send('Runtime.enable');
  await cdp.send('Log.enable');
  await cdp.send('Page.enable');

  async function evaluate(expr) {
    const r = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails.text || r.exceptionDetails));
    return r.result && r.result.value;
  }

  // 4) 开页面。默认先清存档（模拟全新玩家）；想看旧存档问题就加 --keep / --save=
  await cdp.send('Page.navigate', { url: base });
  await sleep(2000);
  if (saveArg) {
    await evaluate('localStorage.clear(); localStorage.setItem("bdz_save", ' + JSON.stringify(saveArg) + ')');
    console.log('已塞入存档：' + saveArg);
    await cdp.send('Page.navigate', { url: base });
    await sleep(2500);
  } else if (!KEEP) {
    await evaluate('localStorage.clear()');
    await cdp.send('Page.navigate', { url: base });
    await sleep(2500);
  }

  let ready = false;
  for (let i = 0; i < 20 && !ready; i++) {
    try { ready = await evaluate('!!window.__BDZ_READY__'); } catch (e) { /* 忽略 */ }
    await sleep(200);
  }
  console.log('游戏就绪（window.__BDZ_READY__）：' + ready);

  let panel = '';
  try {
    panel = await evaluate('(function(){var e=document.getElementById("err"); return e && !e.hidden ? e.textContent : "";})()');
  } catch (e) { /* 忽略 */ }
  if (panel) console.log('页面红框内容：\n  ' + String(panel).replace(/\n/g, '\n  '));

  // 5) 可选：真开一局跑一段
  if (PLAY) {
    const playSec = secOf(60);
    await cdp.send('Page.navigate', { url: base + '?start=anon&autoplay=1' });
    await sleep(playSec * 1000);
    let diag = '(读不到)';
    try {
      diag = await evaluate(`(function(){
        var g = window.G;
        if (!g || !g.game || !g.game.run) return '全局 G/game/run 不完整';
        var r = g.game.run;
        return JSON.stringify({ phase: r.phase, wave: r.wave, lv: r.level,
          hp: Math.round(g.Player.hp), zombies: g.Zombies.list.length, bullets: g.Bullets.list.length });
      })()`);
    } catch (e) { diag = '读状态时又报错：' + e.message; }
    console.log('自动打 ' + playSec + ' 秒后的状态：' + diag);
  }

  // 5b) --allcards：把所有升级卡**同时**全部生效，再自动打 60 秒。
  //     目的：一次性把所有新机制的运行时/绘制路径都跑到（燃烧、溅射、暴击爆炸、定身、
  //     支援乐手、音墙、泛音列…同时触发时的组合 bug，只有这样才撞得出来）。
  if (ALLCARDS) {
    const allSec = secOf(60);
    await cdp.send('Page.navigate', { url: base + '?start=anon&autoplay=1' });
    await sleep(2500);
    let applied = 0;
    try {
      applied = await evaluate(`(function(){
        var G = window.G, r = G.game.run;
        for (var i = 0; i < G.UPGRADES.length; i++) G.UPGRADES[i].apply(r);
        return G.UPGRADES.length;
      })()`);
    } catch (e) {
      problems.push({ kind: '全卡叠加', where: 'apply', text: e.message });
    }
    console.log('\n---- 全卡叠加：已生效 ' + applied + ' 张，自动打 ' + allSec + ' 秒 ----');
    await sleep(allSec * 1000);
    let diag2 = '(读不到)';
    try {
      diag2 = await evaluate(`(function(){
        var g = window.G, r = g.game.run;
        return JSON.stringify({ phase: r.phase, wave: r.wave, lv: r.level, kills: r.kills,
          hp: Math.round(g.Player.hp) + '/' + Math.round(r.stats.hpMax),
          shield: Math.round(r.shield), zombies: g.Zombies.list.length, bullets: g.Bullets.list.length,
          floats: g.Fx2.floats.length });
      })()`);
    } catch (e) { diag2 = '读状态时又报错：' + e.message; }
    console.log('全卡叠加 ' + allSec + ' 秒后的状态：' + diag2);
  }

  // 5c) --cdr：复现"减技能冷却卡叠到 3 层"的场景（2026-10-13 真机 IndexSizeError 的那一档）。
  //     教训：这个 bug 只在 cdSkillMul ∈ (0.60, 0.75) 的**中间区间**出现 ——
  //     叠 2 层(0.774)勉强安全、叠 3 层(0.682)崩、叠 7 层(0.409)又安全（sin 绕回正半周），
  //     所以 --allcards 那种"拉满极端值"的测法反而会漏掉它，必须按区间扫。
  if (CDR) {
    const cdrSec = secOf(45);
    await cdp.send('Page.navigate', { url: base + '?start=anon&autoplay=1' });
    await sleep(2500);
    let mul = 0;
    try {
      mul = await evaluate(`(function(){
        var game = window.G.game, r = game.run;
        game.paused = false;
        r.stats.cdSkillMul = 0.88 * 0.88 * 0.88;   // 三层「减技能冷却」的等价倍率
        r.weaponCd = 0; r.skillCd = 0;
        return r.stats.cdSkillMul;
      })()`);
    } catch (e) { problems.push({ kind: '减冷却场景', where: '--cdr', text: e.message }); }
    console.log('\n---- 减技能冷却场景（cdSkillMul=' + Number(mul).toFixed(3) + '，自动打 ' + cdrSec + ' 秒）----');
    await sleep(cdrSec * 1000);
    let d3 = '(读不到)';
    try {
      d3 = await evaluate(`(function(){
        var g = window.G, r = g.game.run;
        return JSON.stringify({ phase: r.phase, wave: r.wave, lv: r.level,
          cdSkillMul: Number(r.stats.cdSkillMul.toFixed(3)),
          skillT: Number((g.Player.skillT || 0).toFixed(3)),
          hp: Math.round(g.Player.hp) });
      })()`);
    } catch (e) { d3 = '读状态时又报错：' + e.message; }
    console.log('减冷却场景 ' + cdrSec + ' 秒后的状态：' + d3);
    let progressed = false;
    try { progressed = JSON.parse(d3).wave >= 1; } catch { /* 无法读取也视为未覆盖 */ }
    if (!progressed) problems.push({ kind: '减冷却场景', where: '--cdr', text: '正式战斗尚未开始' });
  }

  // 5d) --late：后期波次长跑（2026-10-13 补）。
  //     为什么必须单独跑：--play / --allcards 都只跑 60 秒，而自动演示机器人常常第 4~6 波就阵亡，
  //     第 11 波的召尸者、第 13 波的牧师尸**从来没在真浏览器里跑过**。
  //
  //     做法与口径（写在代码里，免得以后误读）：
  //       · 直接把 run.wave 拨到 lateWave-1 再触发 startWave —— 走的是**游戏自己的**开局逻辑
  //         （20-data.js 的 WAVES.pool 权重表），不是手工摆怪；
  //       · 血上限给到 10 万，**不是无敌**：伤害/护盾/闪避/吸血这些路径照常执行，只是死不掉，
  //         好留出足够时间看后期；所以它**不能**用来测难度（难度看 dev/balance.js）；
  //       · 页面内挂钩记录"哪些怪真的出场了"（Zombies.spawn）、"召尸者真的召了"（按位置判定：
  //         召唤物总是出现在召尸者脚边，而波次刷新点离玩家 300~520 像素）、
  //         "牧师真的治疗了 / 装甲真的破了"（数 Fx2.float 的文字）。这样"跑过了"是有证据的。
  if (LATE) {
    const lateSec = secOf(150);
    await cdp.send('Page.navigate', { url: base + '?start=anon&autoplay=1' });
    await sleep(2500);
    let setup = '(装不上挂钩)';
    try {
      setup = await evaluate(`(function(){
        var G = window.G, r = G.game.run;
        window.__seen = {}; window.__summoned = 0; window.__heals = 0; window.__breaks = 0;
        var origSpawn = G.Zombies.spawn;
        G.Zombies.spawn = function (def, x, y, w, opt) {
          if (def && def.id) window.__seen[def.id] = (window.__seen[def.id] || 0) + 1;
          if (def && def.id === 'walker') {
            for (var i = 0; i < G.Zombies.list.length; i++) {
              var z = G.Zombies.list[i];
              if (z.def && z.def.id === 'summoner' && !z.dead &&
                  Math.sqrt((z.x - x) * (z.x - x) + (z.y - y) * (z.y - y)) < 60) { window.__summoned++; break; }
            }
          }
          return origSpawn.call(G.Zombies, def, x, y, w, opt);
        };
        var origFloat = G.Fx2.float;
        G.Fx2.float = function (x, y, text, color, t, big) {
          var s = String(text);
          if (s.indexOf('治疗') === 0) window.__heals++;
          if (s.indexOf('装甲破碎') === 0) window.__breaks++;
          return origFloat.call(G.Fx2, x, y, text, color, t, big);
        };
        r.wave = ${lateWave - 1};          // startWave 里是 this.wave + 1，所以下一波正好是 lateWave
        r.phase = 'rest'; r.phaseT = 0.05;
        r.stats.hpMax = 100000; r.hp = 100000;
        return JSON.stringify({ 已拨到: r.wave, 下一波: r.wave + 1 });
      })()`);
    } catch (e) {
      problems.push({ kind: '后期长跑', where: 'setup', text: e.message });
    }
    console.log('\n---- 后期长跑：跳到第 ' + lateWave + ' 波（' + setup + '），跑 ' + lateSec + ' 秒 ----');

    // 分三次采样，能看到波次在推进（而不是卡死在某一波）
    const chunks = 3;
    for (let k = 1; k <= chunks; k++) {
      await sleep(Math.round((lateSec * 1000) / chunks));
      let s = '(读不到)';
      try {
        s = await evaluate(`(function(){
          var G = window.G, r = G.game.run;
          var ids = {}, n = 0;
          for (var i = 0; i < G.Zombies.list.length; i++) {
            var id = G.Zombies.list[i].def.id;
            if (!ids[id]) { ids[id] = 0; n++; }
            ids[id]++;
          }
          return JSON.stringify({ 已跑秒: ${Math.round((lateSec * k) / chunks)}, phase: r.phase, wave: r.wave, lv: r.level,
            kills: r.kills, 场上: G.Zombies.list.length, 种类数: n, 场上构成: ids,
            已出场种类: Object.keys(window.__seen).length });
        })()`);
      } catch (e) { s = '读状态时报错：' + e.message; }
      console.log('  [' + k + '/' + chunks + '] ' + s);
    }

    let ev = '(读不到)';
    try {
      ev = await evaluate(`JSON.stringify({
        出场次数: window.__seen,
        召尸者召唤次数: window.__summoned,
        牧师治疗次数: window.__heals,
        装甲破碎次数: window.__breaks,
        wave: window.G.game.run.wave,
        总击杀: window.G.game.run.kills
      })`);
    } catch (e) { ev = '读证据时报错：' + e.message; }
    console.log('后期长跑证据：' + ev);

    let seen = {};
    try { seen = JSON.parse(ev).出场次数 || {}; } catch (e) { /* 读不到就当没覆盖 */ }
    // 硬要求：召尸者(11+) / 牧师尸(13+) 必须真的自然出场 —— 这个模式就是为它俩加的
    const need = [['summoner', '召尸者'], ['healer', '牧师尸']];
    const missing = need.filter((p) => !seen[p[0]]);
    if (missing.length) {
      problems.push({
        kind: '后期长跑未覆盖',
        where: '--late',
        text: '跑了 ' + lateSec + ' 秒仍没见到：' + missing.map((p) => p[1]).join('、') +
              '（第 13 波起才进池子；若起始波次设得太低属正常，否则要查 WAVES.pool）'
      });
    }
    // 软提示：2026-10-13 新增的那批（除原始四种之外、出现在 WAVES.pool 里的）有没有露过面。
    // 随机刷怪本来就可能某一种一次都不出（装甲尸 34 只里出 0 只约 9%），所以只报不判。
    let notSeen = [];
    try {
      const poolIds = await evaluate('JSON.stringify(window.G.WAVES.pool.map(function(p){return p.id;}))');
      const ORIGINAL = ['walker', 'runner', 'brute', 'spitter'];   // 最早那四种，不算"新怪"
      notSeen = JSON.parse(poolIds).filter((id) => ORIGINAL.indexOf(id) < 0 && !seen[id]);
    } catch (e) { /* 读不到就算了 */ }
    console.log('后期长跑覆盖判定：' + (missing.length
      ? '缺 ' + missing.map((p) => p[1]).join('、')
      : '召尸者 / 牧师尸都已真实出场（见上面的出场次数）'));
    if (notSeen.length) {
      console.log('  本次没露面的新怪（随机刷怪的正常波动，机制本身由 smoke / balance 覆盖）：' +
        notSeen.join('、'));
    }
  }

  // 6) --ui：把每个界面、每种 phase、全部升级卡都用**真 canvas** 画一遍。
  //    为什么必须单独跑：dev/smoke.js 用的是假 canvas，绘制类错误会被 stub 吞掉，
  //    而"某个界面一画就崩"恰恰是玩家最容易撞上的那类 bug。
  if (UI) {
    await cdp.send('Page.navigate', { url: base + '?start=anon' });
    await sleep(3000);
    let out = '';
    try {
      out = await evaluate(`(function () {
        var G = window.G, g = G.game, r = g.run;
        var ctx = document.getElementById('game').getContext('2d');
        var out = [];
        function probe(label, fn) {
          try { fn(); out.push('OK   ' + label); }
          catch (e) { out.push('FAIL ' + label + ' :: ' + (e && (e.stack || e.message) || e)); }
        }
        probe('两名主角使用同尺寸的内置像素和调色板', function () {
          G.CHAR_ORDER.forEach(function (id) {
            var data = G.PlayerPixels && G.PlayerPixels[id];
            if (!data || Object.keys(data.palette).length < 12 || document.getElementById('sprite-' + id)) {
              throw new Error(id + ' 未加载内置像素数据');
            }
            ['down', 'downLeft', 'downRight', 'side', 'upRight', 'up'].forEach(function (view) {
              var rows = data.views[view];
              if (rows.length !== 80 || rows.some(function (row) {
                return row.length !== 96 || row.split('').some(function (c) { return c !== '.' && !data.palette[c]; });
              })) throw new Error(id + ' 的 ' + view + ' 点阵尺寸或色号不一致');
            });
          });
        });
        probe('八方向主角像素及实战动作', function () {
          G.CHAR_ORDER.forEach(function (id) {
            var views = ['down', 'downRight', 'right', 'upRight', 'up', 'upLeft', 'left', 'downLeft'];
            var frames = views.map(function (view) { return G.Sprites.getPlayerFrame(id, view); });
            if (new Set(frames).size !== 8 || frames.some(function (f) { return f.width !== 96 || f.height !== 80; })) {
              throw new Error(id + ' 的八方向没有独立的 96×80 像素帧');
            }
            views.forEach(function (facing, i) {
              ['walk', 'attack', 'skill', 'hurt', 'idle'].forEach(function (state) {
                var angle = i * Math.PI / 4;
                var pose = { facing: facing, angle: angle, state: state, x: 0, y: -1, lean: 1.3,
                  bodyX: 0, bodyY: -1, gait: state === 'walk' ? 0.9 : 0, phase: 0.72,
                  walkDX: Math.sin(angle), walkDY: Math.cos(angle) };
                G.Sprites.drawPlayer(ctx, id, 620, 340, 40, pose, state === 'hurt' ? 0.18 : 0);
              });
            });
          });
        });
        probe('转身倾斜时头脸点阵只平移', function () {
          var sample = document.createElement('canvas');
          sample.width = 208; sample.height = 144;
          var pixelCtx = sample.getContext('2d');
          pixelCtx.imageSmoothingEnabled = false;
          pixelCtx.scale(2, 2);
          G.CHAR_ORDER.forEach(function (id) {
            ['downLeft', 'down', 'downRight', 'right'].forEach(function (facing) {
              function head(lean, shift) {
                pixelCtx.clearRect(0, 0, 104, 72);
                G.Sprites.drawPlayer(pixelCtx, id, 52, 56, 40, {
                  facing: facing, angle: 0, x: 0, y: 0, lean: lean,
                  bodyX: 0, bodyY: 0, gait: 0, phase: 0, walkDX: 0, walkDY: 1
                }, 0);
                return pixelCtx.getImageData(35 + shift, 32, 130, 34).data;
              }
              var straight = head(0, 0);
              var leaning = head(2, 4);
              if (!straight.some(function (value, i) { return i % 4 === 3 && value > 0; }) ||
                  straight.some(function (value, i) { return value !== leaning[i]; })) {
                throw new Error(id + ' ' + facing + ' 的眼部在倾斜时被拆开');
              }
            });
          });
        });
        probe('不同缩放与镜头偏移下，步行时同朝向头部采样稳定', function () {
          const cv = document.createElement('canvas');
          cv.width = cv.height = 330;
          const c = cv.getContext('2d', {willReadFrequently:true});
          c.imageSmoothingEnabled = false;
          for (const id of G.CHAR_ORDER) {
            for (const facing of ['down','downRight','right','upRight','up','upLeft','left','downLeft']) {
              for (const scale of [2.75,3.62,4.615]) {
                let ref;
                for (let i=0;i<18;i++) {
                  const unit=scale/2, lean=Math.round(Math.sin(i*0.9)*4);
                  const dx=i%3-1, dy=i%4-3, tx=145+0.43*i, ty=223+0.52*i;
                  c.resetTransform();
                  c.clearRect(0,0,330,330);
                  c.setTransform(scale,0,0,scale,tx,ty);
                  G.Sprites.drawPlayer(c,id,0,0,40,{facing,angle:0,x:0,y:0,bodyX:dx/2,bodyY:dy/2,
                    lean:lean/2,gait:1,phase:i/18,walkDX:1,walkDY:0},0);
                  const x=Math.round(tx+(dx+lean)*unit),y=Math.round(ty+(dy-80)*unit);
                  const pixels=c.getImageData(x-Math.round(20*unit),y+Math.round(14*unit),
                    Math.round(40*unit),Math.round(17*unit)).data;
                  if (ref && pixels.some((value,k)=>value!==ref[k])) {
                    throw new Error([id,facing,scale,i].join(' / ')+' 头部像素抖动');
                  }
                  if (!ref) {
                    if (!pixels.some(v=>v)) throw new Error('头部采样区域为空');
                    ref=pixels;
                  }
                }
              }
            }
          }
        });
        probe('左下和右下持续行走时完整角色的脸部稳定（1152 帧）', function () {
          const cv=document.createElement('canvas');cv.width=cv.height=352;
          const c=cv.getContext('2d',{willReadFrequently:true}),P=G.Player,I=G.Input;
          let frames=0,failed=[];
          for(const id of G.CHAR_ORDER)for(const dir of ['a','d'])for(const scale of [2.75,3.62,4,4.615]){
            r.reset(id);I.clear();I.keys[dir]=I.keys.s=true;
            let ref;
            for(let i=0;i<84;i++){
              P.move(r,1/60);P.updateFacing(r,1/60);
              if(i<12)continue;
              const pose=P.pose(r),unit=scale/2;
              const tx=176.03+Math.sin(i*.3)*5-P.x*scale,ty=195.15+Math.cos(i*.35)*4-P.y*scale;
              c.resetTransform();c.clearRect(0,0,352,352);
              c.setTransform(scale,0,0,scale,tx,ty);
              c.imageSmoothingEnabled=false;
              P.draw(c,r);
              const m=c.getTransform();
              const x=Math.round(m.e+(P.x+pose.x+(Math.round(pose.bodyX*2)+Math.round(pose.lean*2))/2)*m.a);
              const y=Math.round(m.f+(P.y+8+pose.y+(Math.round(pose.bodyY*2)-80)/2)*m.d);
              const data=c.getImageData(x-Math.round(16*unit),y+Math.round(14*unit),Math.round(32*unit),Math.round(17*unit)).data;
              if(!ref)ref=data;
              if(!data.some(v=>v)||pose.facing!==(dir==='a'?'downLeft':'downRight')||data.some((v,k)=>ref[k]!==v))failed.push([id,dir,scale,i]);
              frames++;
            }
          }
          I.clear();r.reset('anon');
          if(frames!==1152||failed.length)throw new Error('脸部发生变化 '+JSON.stringify(failed.slice(0,3)));
        });
        probe('保镖点阵、迈步与倒地淡出', function () {
          Object.values(G.ENEMIES).forEach(function (enemy) {
            var f = G.Sprites.get(enemy.sprite);
            if (f.w !== 68 || f.h !== 60) throw new Error(enemy.id + ' 未引用新点阵');
            var steps = [-1, 1].map(function (step) { return G.Sprites.get(enemy.sprite, step).base.getContext('2d'); });
            var face = steps.map(function (px) { return px.getImageData(0, 0, 68, 45).data; });
            var feet = steps.map(function (px) { return px.getImageData(0, 46, 68, 14).data; });
            if (face[0].some(function (value, i) { return value !== face[1][i]; }) ||
                feet[0].every(function (value, i) { return value === feet[1][i]; })) {
              throw new Error(enemy.id + ' 未保存稳定的头部和不同的步态');
            }
          });
          G.Zombies.reset();
          try {
            var sample = document.createElement('canvas');
            sample.width = 160; sample.height = 140;
            var px = sample.getContext('2d');
            px.imageSmoothingEnabled = false;
            var guard = G.Zombies.spawn(G.ENEMIES.walker, 66, 83, 1);
            G.Zombies.damage(guard, guard.hp + 5, r, false);
            function measure() {
              px.clearRect(0, 0, 160, 140);
              G.Zombies.drawKnockdowns(px);
              var data = px.getImageData(0, 0, 160, 140).data;
              var left = 160, right = 0, top = 140, bottom = 0, opacity = 0;
              for (var y = 0; y < 140; y++) {
                for (var x = 0; x < 160; x++) {
                  var i = (y * 160 + x) * 4;
                  if (data[i] < 105 || !data[i + 3]) continue;
                  opacity += data[i + 3];
                  left = Math.min(left, x); right = Math.max(right, x);
                  top = Math.min(top, y); bottom = Math.max(bottom, y);
                }
              }
              return { w: right - left, h: bottom - top, opacity: opacity };
            }
            var upright = measure();
            G.Zombies.tickKnockdowns(0.30);
            var down = measure();
            G.Zombies.tickKnockdowns(0.40);
            var fading = measure();
            G.Zombies.tickKnockdowns(0.15);
            if (!(upright.h > upright.w && down.w > down.h && fading.opacity > 0 &&
                  fading.opacity < down.opacity && measure().opacity === 0)) {
              throw new Error('倒地宽高、淡出透明度或清理时间异常');
            }
          } finally {
            r.reset('anon');
          }
        });
        ['menu', 'chars', 'help', 'shop'].forEach(function (sc) {
          probe('界面 ' + sc, function () { G.UI.screen = sc; G.UI.draw(ctx, g, r); });
        });
        G.UI.screen = 'playing';
        ['intro', 'rest', 'wave', 'levelup', 'shop', 'dead'].forEach(function (ph) {
          probe('游戏中 phase=' + ph, function () { r.phase = ph; G.UI.draw(ctx, g, r); });
        });
        probe('暂停面板', function () {
          r.phase = 'wave'; g.paused = true; G.UI.draw(ctx, g, r); g.paused = false;
        });
        for (var i = 0; i < G.UPGRADES.length; i += 4) {
          (function (start) {
            probe('升级卡 ' + (start + 1) + '-' + Math.min(start + 4, G.UPGRADES.length), function () {
              r.cards = G.UPGRADES.slice(start, start + 4);
              r.pendingLevels = 1;
              r.phase = 'levelup';
              G.UI.draw(ctx, g, r);
            });
          })(i);
        }
        r.phase = 'wave'; r.cards = null;
        return out.join('\\n');
      })()`);
    } catch (e) {
      out = 'FAIL UI 遍历自身 :: ' + e.message;
    }
    const lines = String(out || '').split('\n').filter(Boolean);
    const bad = lines.filter((l) => l.indexOf('FAIL') === 0);
    console.log('\n---- UI 遍历（真 canvas · ' + lines.length + ' 项，失败 ' + bad.length + ' 项）----');
    console.log(lines.join('\n'));
    bad.forEach((l) => problems.push({ kind: 'UI 绘制', where: 'ui-probe', text: l }));
  }

  console.log('\n---- 收集到的错误（' + problems.length + ' 条）----');
  if (!problems.length) {
    console.log('（没有异常，页面干净）');
  } else {
    problems.forEach((p, i) => {
      console.log('[' + (i + 1) + '] ' + p.kind + ' @ ' + p.where);
      console.log('    ' + String(p.text).split('\n').slice(0, 8).join('\n    '));
    });
  }

  cdp.close();
  proc.kill();
  server.close();
  await sleep(200);
  process.exit(problems.length || panel ? 1 : 0);
}

main().catch((e) => {
  console.error('诊断脚本自己出错：' + e.message);
  process.exit(2);
});
