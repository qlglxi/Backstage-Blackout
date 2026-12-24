/* =============================================================================
 * dev/harness.js —— 无头跑游戏用的公共脚手架
 *   给 smoke.js（带断言的自检）和 balance.js（只出数据的平衡实测）共用，
 *   避免两份"电脑玩家"代码各自漂移。
 *
 *   提供：
 *     - buildSandbox()  浏览器替身（canvas / localStorage / rAF / AudioContext）
 *     - loadGame(env)   按 index.html 的顺序把 src/*.js 跑起来
 *     - autopilot()     一个会绕障、会瞄准、按 60% 命中率开火的假玩家
 *     - makeDriver()    驱动主循环的帧循环（虚拟时钟单调递增）
 * ========================================================================== */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');

const FILES = [
  '00-core.js', '05-player-pixels.js', '06-guard-pixels.js', '07-boss-catalog.js', '10-sprites.js', '20-data.js',
  '30-entities.js', '31-performance.js', '32-character-bosses.js', '35-live-cards.js', '40-run.js', '42-encore.js', '43-chart.js', '43-music.js', '44-finale.js', '50-ui.js', '55-boss-studio.js', '56-upgrades.js', '57-decks.js', '58-pools.js', '59-deck-ui.js', '60-music-room.js', '75-voices.js', '75-speech.js', '61-story.js', '61-signatures.js', '60-album.js', '62-tower.js', '63-tower-combat.js', '64-tower-art.js', '66-tower-motion.js', '67-instruments.js', '68-armory.js', '69-field.js', '70-support.js', '71-rail.js', '72-director.js', '65-tower-ui.js', '73-tutorial.js', '74-basement.js', '75-backgrounds.js', '75-sakiko.js', '76-maple-stage.js', '77-script.js', '77-residence.js', '77-later.js', '80-locations.js', '81-factory.js', '78-edition.js', '78-chapters.js', '79-tide.js', '84-run-info.js', '85-touch.js', '90-main.js', '91-reader.js'
];

/** 平衡口径：主人定的「玩家命中率 60%」 */
const AIM_HIT_RATE = 0.6;

/* ------------------------------------------------------------ 浏览器替身 --- */

function makeCtxStub() {
  const target = {};
  return new Proxy(target, {
    get(t, k) {
      if (typeof k !== 'string') return t[k];
      if (k in t) return t[k];
      if (k === 'getImageData') {
        return (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h * 4)) });
      }
      if (k === 'measureText') return (s) => ({ width: String(s).length * 7 });
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop() {} });
      if (k === 'canvas') return { width: 64, height: 64 };
      /* 严格校验（2026-10-13 加）：真 canvas 对**负半径**会抛 IndexSizeError，
         而原来的 stub 是个 no-op —— 于是"某个界面/特效算出负半径就崩"这类 bug
         在 smoke 里永远是绿的。实际发生过：爱音的回旋斩光环在"减技能冷却"卡叠到
         3 层左右时半径算成 -3.19，真机整个游戏停帧，而 smoke 全过。
         这里只校验"真 canvas 确实会抛错"的那一类参数（半径必须非负且有限），
         保持"比真环境严一点、但不会误报"的原则。 */
      if (k === 'arc') {
        return function (x, y, r) {
          if (!(r >= 0) || !isFinite(r)) throw new Error('假 canvas 校验：arc 半径非法（' + r + '）');
        };
      }
      if (k === 'ellipse') {
        return function (x, y, rx, ry) {
          if (!(rx >= 0) || !(ry >= 0) || !isFinite(rx) || !isFinite(ry)) {
            throw new Error('假 canvas 校验：ellipse 半径非法（' + rx + ',' + ry + '）');
          }
        };
      }
      return () => {};
    },
    set(t, k, v) { t[k] = v; return true; }
  });
}

function makeCanvasStub(w, h) {
  const listeners = {};
  return {
    width: w || 300, height: h || 150, style: {},
    getContext: () => makeCtxStub(),
    getBoundingClientRect() {
      return {
        left: 0, top: 0,
        width: parseFloat(this.style.width) || this.width,
        height: parseFloat(this.style.height) || this.height
      };
    },
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    removeEventListener() {},
    /** 测试用：手动触发注册在 canvas 上的事件 */
    _fire(type, ev) { (listeners[type] || []).forEach((f) => f(ev || {})); }
  };
}

function buildSandbox() {
  const store = new Map();
  let rafCb = null;
  const listeners = {};
  const elements = {
    // 要和 index.html 的 canvas 尺寸一致：菜单点击回归测试用的是
    // 屏幕坐标 → 画布坐标的换算（toLocal 里除以 rect.width），对不上就会点空。
    game: makeCanvasStub(1664, 936),
    err: { hidden: true, textContent: '' },
    'boot-hint': { textContent: '', classList: { add() {}, remove() {} } }
  };

  const documentStub = {
    head: {append() {}}, body: {append() {}},
    readyState: 'complete',
    getElementById: (id) => elements[id] || null,
    createElement: (tag) => (tag === 'canvas' ? makeCanvasStub(8, 8) : { style: {} }),
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    dispatch(type, ev) { (listeners[type] || []).forEach((f) => f(ev || {})); }
  };

  // 定时器：立即执行（游戏里只用来延迟念台词，不影响主流程）
  const fakeTimeout = (fn) => { try { fn(); } catch (e) { /* 忽略 */ } return 0; };

  const windowStub = {
    innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1,
    document: documentStub,
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { store.set(k, String(v)); },
      removeItem: (k) => { store.delete(k); }
    },
    console,
    setTimeout: fakeTimeout, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    requestAnimationFrame(cb) { rafCb = cb; return 1; },
    cancelAnimationFrame() {},
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    removeEventListener() {},
    AudioContext: undefined, webkitAudioContext: undefined
  };
  windowStub.window = windowStub;

  const sandbox = {
    window: windowStub, document: documentStub, console,
    setTimeout: fakeTimeout, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    Math, Date, JSON, parseInt, parseFloat, String, Number, Object, Array, Boolean, Error,
    Uint8Array, Uint8ClampedArray, Uint32Array, Float32Array, Map, Set,
    Proxy, Reflect, isNaN, isFinite, Infinity, NaN
  };
  sandbox.globalThis = sandbox;
  sandbox.self = windowStub;
  vm.createContext(sandbox);

  return {
    sandbox, store, elements,
    get raf() { return rafCb; }
  };
}

function loadGame(env) {
  for (const f of FILES) {
    vm.runInContext(fs.readFileSync(path.join(SRC, f), 'utf8'), env.sandbox, { filename: 'src/' + f });
  }
  return env.sandbox.window.G;
}

/* ------------------------------------------------------------- 假玩家 --- */

let clockMs = 0;
let airCd = 4;
const stub = { x: -9999, y: -9999, t: 0 };   // 卡住检测用

/** 驱动主循环若干帧。opts: { auto, hook, stopWhenEnded } */
function makeDriver(env, G) {
  return function drive(frames, run, opts) {
    opts = opts || {};
    for (let i = 0; i < frames; i++) {
      if (typeof env.raf !== 'function') throw new Error('requestAnimationFrame 没被注册，主循环没起来');
      if (opts.auto !== false) autopilot(G, run);
      // 60% 命中率口径：偶尔放一发空枪（约每 6~12 秒一次），
      // 不按帧丢枪，免得把"目标还很远"也当成打空。
      airCd -= 1 / 144;
      if (airCd <= 0) {
        airCd = 6 + Math.random() * 6;
        if (run.weaponCd <= 0) run.weaponCd = 0.05;
      }
      clockMs += 1000 / 144;
      env.raf(clockMs);
      if (opts.hook) opts.hook(i);
      if (run.ended && opts.stopWhenEnded !== false) return true;
    }
    return false;
  };
}

/**
 * 假玩家：会绕障（用游戏自己的流向场）、会瞄准、会捡回掉落。
 * 注意两个踩过的坑：
 *   1) 必须用 World.moveCircle 移动，直接改 x/y 会卡在墙角；
 *   2) p.dir 要对着目标，否则爱音的扇形近战会砍空气。
 */
function autopilot(G, run) {
  const p = G.Player, I = G.Input;
  I.pointer.down = true;
  let nearest = null, bd = 1e9;
  for (const z of G.Zombies.list) {
    const d = G.dist(p.x, p.y, z.x, z.y);
    if (d < bd) { bd = d; nearest = z; }
  }

  if (!nearest) {
    // 没怪：朝场地中心走
    const cx = G.CFG.ARENA_W / 2 - p.x, cy = G.CFG.ARENA_H / 2 - p.y;
    const cd = Math.sqrt(cx * cx + cy * cy) || 1;
    I.pointer.x = G.CFG.VIEW_W / 2 + Math.cos(run.time) * 100;
    I.pointer.y = G.CFG.VIEW_H / 2 + Math.sin(run.time) * 100;
    if (cd > 40) G.World.moveCircle(p, (cx / cd) * 2.6, (cy / cd) * 2.6, p.r);
    return;
  }

  // 和 Run.aimWorld 使用同一套镜头偏移与缩放，瞄准实际命中盒。
  const aim = run.screenPoint(nearest.x, nearest.y - nearest.size * 0.3);
  I.pointer.x = aim.x;
  I.pointer.y = aim.y;

  const isMelee = run.charId === 'anon';
  const want = isMelee ? 24 : 120;

  // 导航目标永远是最近的僵尸；掉落只在很近且顺路时才绕一步
  let goalX = nearest.x, goalY = nearest.y, goalWant = want;
  let loot = null, lootD = 1e9;
  for (const o of G.Pickups.orbs) { const d = G.dist(p.x, p.y, o.x, o.y); if (d < lootD) { lootD = d; loot = o; } }
  for (const o of G.Pickups.coins) { const d = G.dist(p.x, p.y, o.x, o.y); if (d < lootD) { lootD = d; loot = o; } }
  if (loot && lootD < 90 && bd < 220) { goalX = loot.x; goalY = loot.y; goalWant = 6; }

  const dx = goalX - p.x, dy = goalY - p.y;
  const dd = Math.sqrt(dx * dx + dy * dy) || 1;
  const sp = isMelee ? 3.6 : 3.0;

  // 卡住抖动：流向场是指向"玩家"的，追"躲在墙后、且不在玩家方向上"的怪时
  // 会贴着墙僵住。检测到没位移就随机抖一下（真玩家也会这么扭）。
  stub.t += 1 / 144;
  if (stub.t > 0.5) {
    if (G.dist(stub.x, stub.y, p.x, p.y) < 6) {
      const ra = Math.random() * Math.PI * 2;
      G.World.moveCircle(p, Math.cos(ra) * 14, Math.sin(ra) * 14, p.r);
    }
    stub.x = p.x; stub.y = p.y; stub.t = 0;
  }

  if (dd > goalWant + 20) {
    let flow = dd > 70 ? G.Flow.dirAt(p.x, p.y) : null;
    if (!flow || (flow.x === 0 && flow.y === 0)) flow = { x: dx / dd, y: dy / dd };
    const bx = p.x, by = p.y;
    G.World.moveCircle(p, flow.x * sp, flow.y * sp, p.r);
    if (p.x === bx && p.y === by) G.World.moveCircle(p, flow.x * sp * 1.6, flow.y * sp * 1.6, p.r);
  } else if (dd < goalWant - 16) {
    // 太近了：后退（远程走位）。优先朝"远离目标且远离墙"的方向退，
    // 免得被顶到墙角里被围死。
    let rx = -(dx / dd), ry = -(dy / dd);
    const probe = 40;
    if (G.World.solidAt(p.x + rx * probe, p.y + ry * probe)) {
      // 后方是墙：改朝场地中心跑
      const cx = G.CFG.ARENA_W / 2 - p.x, cy = G.CFG.ARENA_H / 2 - p.y;
      const cl = Math.sqrt(cx * cx + cy * cy) || 1;
      rx = cx / cl; ry = cy / cl;
    }
    const flow = G.Flow.dirAt(p.x, p.y);
    if (flow && (flow.x !== 0 || flow.y !== 0)) { rx = rx * 0.5 + flow.x * 0.5; ry = ry * 0.5 + flow.y * 0.5; }
    const rl = Math.sqrt(rx * rx + ry * ry) || 1;
    G.World.moveCircle(p, (rx / rl) * sp * 0.85, (ry / rl) * sp * 0.85, p.r);
  }
  p.dir = nearest.x >= p.x ? 1 : -1;
}

module.exports = {
  ROOT, SRC, FILES, AIM_HIT_RATE,
  buildSandbox, loadGame, makeDriver, autopilot,
  resetClock() { clockMs = 0; airCd = 4; }
};
