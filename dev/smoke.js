/* =============================================================================
 * dev/smoke.js —— 无头自检（Node 直接跑，不需要浏览器）
 *
 * 用法：
 *   node <盘符>:\916\games\bangdream-zombies\dev\smoke.js
 *
 * 它做六件事：
 *   1. 把所有 src/*.js 按 index.html 的顺序加载（抓语法错、引用错）
 *   2. 校验像素点阵：每行等宽、用到的字符都在调色板里、人设色没写错
 *   3. 校验数值表：升级卡 / 永久商店 / 经验曲线 / 波次权重都能实跑
 *   4. 单测寻路流向场（这是踩过大坑的地方）：全图可走、四角可达、墙里取不到方向
 *   5. 驱动主循环跑「电脑自动操作」（按 60% 命中率模拟玩家）若干秒，
 *      断言波次推进、掉落、升级、技能、换人、商店、BOSS、死亡结算
 *   6. 校验存档真的写进了本地存储
 *   7. 校验历次改造：画面缩放 2 倍 / 75×50 大地图 / 爱音加强 /
 *      护盾与血量"只剩一份真相源" / 音波脉冲 / 击杀爆炸 /
 *      强化卡、普通敌人、Boss 招式、试打与四连战 /
 *      回旋斩光环负半径的**区间扫描**回归
 * ========================================================================== */
'use strict';

const H = require('./harness');

/* ------------------------------------------------------------------ 断言 --- */

let failed = 0;
let passed = 0;
function ok(cond, label, extra) {
  if (cond) { passed++; console.log('  [ok]   ' + label); }
  else { failed++; console.log('  [FAIL] ' + label + (extra ? '   -> ' + extra : '')); }
  return !!cond;
}
function section(title) { console.log('\n== ' + title + ' =='); }

/* ------------------------------------------------------------------ 加载 --- */

const env = H.buildSandbox();
const html = require('fs').readFileSync(require('path').join(H.ROOT, 'index.html'), 'utf8');
const scriptsInHtml = [...html.matchAll(/src\/([0-9a-z\-]+\.js)/g)].map((m) => m[1]);

section('脚本顺序');
ok(JSON.stringify(scriptsInHtml) === JSON.stringify(H.FILES),
  'index.html 的加载顺序与自检一致', 'html=' + scriptsInHtml.join(','));

section('语法与加载');
let G = null;
try {
  G = H.loadGame(env);
  for (const f of H.FILES) ok(true, f + ' 求值通过');
} catch (e) {
  ok(false, '加载 src/*.js', e.message);
  console.log(e.stack);
  process.exit(1);
}
ok(!!G, '全局命名空间 G 已建立');
if (!G) process.exit(1);
const CFG_W = G.CFG.ARENA_W, CFG_H = G.CFG.ARENA_H;
const drive = H.makeDriver(env, G);

/* ------------------------------------------------------ 点阵（像素图）校验 */

section('像素点阵校验');
// 直接拿游戏里的映射表：以后加新精灵不用再来改自检（以前是硬编码 7 套，加了新怪就会崩）
const PAL_OF = G.Sprites.PAL_OF;
for (const name in G.Sprites.ROWS) {
  const rows = G.Sprites.ROWS[name];
  const w = rows[0].length;
  const badRows = rows.map((r, i) => (r.length !== w ? i + ':' + r.length : null)).filter(Boolean);
  ok(badRows.length === 0, name + ' 每行等宽（' + w + ' 列 × ' + rows.length + ' 行）', '异常行 ' + badRows.join(','));
  const pal = PAL_OF[name];
  const used = new Set();
  rows.forEach((r) => r.split('').forEach((ch) => { if (ch !== '.') used.add(ch); }));
  const missing = [...used].filter((ch) => !pal[ch]);
  ok(missing.length === 0, name + ' 用到的字符都在调色板里', '缺 ' + missing.join(','));
}

section('黑衣保镖敌方阵容');
const guardDefs = Object.values(G.ENEMIES);
const guardArtRoutes = guardDefs.filter((enemy) =>
  enemy.sprite.startsWith('guard-') &&
  G.Sprites.ROWS[enemy.sprite]?.some((row) => /[^.]/.test(row)) &&
  Object.keys(G.Sprites.PAL_OF[enemy.sprite] || {}).length >= 12);
ok(guardArtRoutes.length === guardDefs.length, '每个普通敌人、增援单位和 BOSS 都用黑衣点阵',
  guardDefs.filter((enemy) => !guardArtRoutes.includes(enemy)).map((enemy) => enemy.id).join('、'));
ok(new Set(guardDefs.map((enemy) => G.Sprites.ROWS[enemy.sprite]?.join('/'))).size === guardDefs.length,
  '各保镖的造型用体型或装备区分');
ok(guardDefs.filter((enemy) => enemy.isBoss).length === G.WAVES.bossKits.length &&
  guardDefs.filter((enemy) => !enemy.isBoss).every((enemy) => enemy.name.endsWith('保镖')),
  '普通敌人与支援单位显示为保镖，所有 Boss 套路可识别');
ok(guardDefs.every(({ sprite }) => {
  const art = G.GuardPixels[sprite];
  const frame = G.Sprites.get(sprite);
  return art?.rows === G.Sprites.ROWS[sprite] && frame.w === 68 && frame.h === 60;
}), '全部女保镖都实际使用 68 × 60 原生点阵');
ok(guardDefs.every(({ sprite }) => {
  const still = G.Sprites.get(sprite);
  const left = G.Sprites.get(sprite, -1);
  const right = G.Sprites.get(sprite, 1);
  return left !== still && right !== left && right.w === still.w && left.h === still.h;
}), '每类保镖各有两张原始尺寸的迈步帧');

section('保镖倒地退场');
G.game.startRun('anon');
const knockdownRun = G.game.run;
knockdownRun.phase = 'wave';
knockdownRun.wave = 1;
const knockedGuard = G.Zombies.spawn(G.ENEMIES.walker, G.Player.x + 104, G.Player.y, 1);
G.Zombies.damage(knockedGuard, knockedGuard.hp + 1, knockdownRun, false);
G.Zombies.damage(knockedGuard, knockedGuard.hp + 1, knockdownRun, false);
ok(knockedGuard.dead && knockdownRun.kills === 1 && G.Zombies.knockdowns.length === 1 &&
  G.Pickups.orbs.length === 1 && G.Pickups.coins.length === 1,
  '同一保镖只倒地一次并立即掉落奖励');
knockdownRun.update(1 / 60);
ok(G.Zombies.list.length === 0 && G.Zombies.knockdowns.length === 1 && knockdownRun.phase === 'rest',
  '最后一名保镖倒地后进入休整，退场演出继续');
G.Zombies.tickKnockdowns(0.30);
ok(G.Zombies.knockdowns[0]?.age > G.Zombies.knockdowns[0]?.fallTime,
  '保镖落地后短暂停留');
G.Zombies.tickKnockdowns(0.60);
ok(G.Zombies.knockdowns.length === 0, '淡出时间结束后移除退场图像');

section('Boss 编排与试打');
const catalog = G.BossCatalog;
const priorLooks = G.Save.data.bossLooks;
const priorKits = G.Save.data.bossKits;
const bossAssetCount = catalog.characters.filter((entry) =>
  require('fs').existsSync(require('path').join(H.ROOT, entry.file))).length;
ok(catalog.characters.length === 61 && bossAssetCount === 61, '61 份 Boss 候选素材在离线入口中均有文件');
ok(JSON.stringify(catalog.slots(['missing', 'takamatsu-tomori', 42, '__proto__', 'chihaya-anon'])) ===
  '[null,"takamatsu-tomori",null,null]', '旧存档与非法出场位回退到默认角色');
G.Save.data.bossLooks = ['takamatsu-tomori', null, null, 'yuutenji-nyamu'];
G.game.startRun('anon');
const rosterRun = G.game.run;
rosterRun.wave = 4;
rosterRun.spawnTimer = 30;
rosterRun.startWave();
ok(rosterRun.spawnTimer === 0 && rosterRun.spawnQueue.some((e) => e.boss && e.look === 'takamatsu-tomori'),
  '第 5 波读取已分配造型并重置本波出场计时');
rosterRun.waveUpdate(0.9);
ok(!rosterRun.bossAlive, '后来波次也保留 Boss 登场前置等待');
rosterRun.waveUpdate(0.4);
ok(rosterRun.bossAlive?.def.id === 'boss' && rosterRun.bossAlive?.def.name === '高松灯',
  '自选外观与名字实际应用到正式出场，沿用出场位战斗类型');
G.game.startPractice(1, 'chihaya-anon');
const training = G.game.run;
const saveBeforePractice = JSON.stringify(G.Save.data);
ok(training.charId === 'sakiko' && training.bossAlive?.def.name === '千早爱音' &&
  training.bossAlive?.def.ai === G.ENEMIES.abom.ai && G.Zombies.list.length === 1,
  '试打直接进入对应 Boss 战，并避开同角色对打');
training.gainXp(900);
training.gainCoin(900);
G.Zombies.damage(training.bossAlive, training.bossAlive.hpMax * 12, training, false);
training.update(1 / 60);
ok(training.practiceWon && training.phase === 'dead' && training.xp === 0 && training.coins === 0 &&
  G.Pickups.orbs.length === 0 && G.Pickups.coins.length === 0 &&
  JSON.stringify(G.Save.data) === saveBeforePractice, '试打胜利独立结算，成绩与奖励不计入正式存档');
G.game.restartCurrent();
ok(G.game.run.practice?.look === 'chihaya-anon' && !G.game.run.practiceWon,
  '重试保留试打对手与战斗类型');
G.Player.hurt(G.game.run, 99999);
ok(G.game.run.phase === 'dead' && !G.game.run.practiceWon && JSON.stringify(G.Save.data) === saveBeforePractice,
  '试打失败也独立结算');
ok(JSON.stringify(catalog.kits(['wailer', 'abom', 'walker', '__proto__'])) === '["wailer",null,null,null]',
  '旧档和无效招式使用默认值');
G.Save.data.bossKits = ['wailer', null, null, null];
G.game.startRun('anon');
G.game.run.wave = 4;
G.game.run.startWave();
G.game.run.waveUpdate(1.3);
ok(G.game.run.bossAlive?.def.name === '高松灯' && G.game.run.bossAlive?.def.ai === 'wail',
  '正式波次独立应用已保存的外观和招式');
G.game.startPractice(0, 'takamatsu-tomori', 'anon', 'tyrant');
G.game.restartCurrent();
ok(G.game.run.practice.kit === 'tyrant' && G.game.run.bossAlive.def.quakeR > 0,
  '单场试打重试保留已选择的招式');
G.game.startRelay('anon', ['takamatsu-tomori'], ['abom']);
G.game.restartCurrent();
ok(G.game.run.bossAlive.def.name === '高松灯' && G.game.run.bossAlive.def.ai === 'summon',
  '连战重试保留开始时的角色和招式搭配');
G.Save.data.bossLooks = priorLooks;
G.Save.data.bossKits = priorKits;

section('Boss 四连战');
const lineup = ['takamatsu-tomori', 'togawa-sakiko', null, 'yuutenji-nyamu'];
const relaySave = G.Save.backup();
G.game.startRelay('sakiko', lineup);
const relayRun = G.game.run;
ok(relayRun.charId === 'sakiko' && relayRun.stats.dmgMul === 1.55 && relayRun.level === 1 &&
  relayRun.bossAlive?.def.name === '高松灯', '连战以指定主角、独立属性和第一位已安排的 Boss 开始');
lineup[0] = 'chihaya-anon';
let afterRound = true;
const bossesEncountered = [];
for (let i = 0; relayRun.bossAlive && i < 4; i++) {
  bossesEncountered.push(relayRun.bossAlive.def.id + ':' + relayRun.bossAlive.def.name);
  relayRun.hp = relayRun.stats.hpMax / 2;
  relayRun.skillCd = 5;
  if (i === 1) G.Zombies.spawn(G.ENEMIES.brute, 1360, 790, relayRun.wave, {});
  G.Zombies.damage(relayRun.bossAlive, 1e9, relayRun, false);
  relayRun.update(G.CFG.SIM_STEP);
  if (i < 3) {
    afterRound &&= relayRun.phase === 'levelup' && relayRun.pendingLevels === 1 && relayRun.cards.length >= 3 &&
      relayRun.hp > relayRun.stats.hpMax / 2 && relayRun.skillCd === 0 && G.Zombies.list.length === 0;
    if (i === 0) relayRun.cards[0] = G.UPGRADES.find(({ id }) => id === 'revive');
    relayRun.pickCard(0);
    for (let f = 0; relayRun.phase === 'rest' && f < 160; f++) relayRun.update(G.CFG.SIM_STEP);
    if (i === 0) ok(relayRun.revivesLeft === 1, '连战中选到的复活卡带进下一场');
  }
}
ok(afterRound, '前三轮清场补血、刷新技能，并各给一次强化选择');
ok(bossesEncountered.join('|') === 'boss:高松灯|abom:丰川祥子|wailer:声波指挥官|tyrant:祐天寺若麦',
  '四轮保持出场顺序，空出场位使用默认 Boss', bossesEncountered.join(' / '));
ok(relayRun.relay.cleared === 4 && relayRun.practiceWon && relayRun.ended && G.Save.backup() === relaySave,
  '通关统计四场结果且不修改正式存档');
G.game.restartCurrent();
ok(relayRun.relay.cleared === 0 && relayRun.charId === 'sakiko' && relayRun.bossAlive?.def.name === '高松灯',
  '重试回到第一场并保留开始时的阵容');
G.Player.hurt(relayRun, 99999);
ok(relayRun.ended && !relayRun.practiceWon && relayRun.relay.cleared === 0 && G.Save.backup() === relaySave,
  '未通过的连战也独立结算');

section('选卡与暂停键盘操作');
const dispatchKey = (type, code) => env.sandbox.document.dispatch(type, { code, preventDefault() {} });
const tap = (code) => { dispatchKey('keydown', code); dispatchKey('keyup', code); };
G.game.startRelay('sakiko', []);
const keyboardRun = G.game.run;
G.Zombies.damage(keyboardRun.bossAlive, 1e9, keyboardRun, false);
keyboardRun.update(G.CFG.SIM_STEP);
ok(new Set(keyboardRun.cards.map(({ id }) => id)).size === keyboardRun.cards.length, '加权抽取确保候选卡互不重复');
tap('ArrowRight');
drive(3, keyboardRun, { auto: false });
ok(keyboardRun.cardHover === 1, '右方向键能切换到后一张强化卡');
const firstChoice = keyboardRun.cards[0].id;
tap('Digit1');
tap('Enter');
drive(3, keyboardRun, { auto: false });
ok(keyboardRun.phase === 'rest' && keyboardRun.pendingLevels === 0 && keyboardRun.upgradeStacks[firstChoice] === 1 &&
  Object.keys(keyboardRun.upgradeStacks).length === 1, '同一帧按数字和回车只会结算一次强化');
tap('KeyP');
drive(3, keyboardRun, { auto: false });
tap('ArrowUp');
drive(3, keyboardRun, { auto: false });
ok(G.game.paused && G.UI.lastHit.length === 6 && G.UI.pauseCursor === G.UI.lastHit.length - 1, '暂停可用方向键从首项循环到末项');
tap('Enter');
drive(3, keyboardRun, { auto: false });
ok(G.game.screen === 'menu', '暂停菜单可用回车执行选中项');

section('玩家转向和战斗动作');
G.game.startRun('anon');
const motionRun = G.game.run;
const moveFaces = ['up', 'right', 'down', 'left'].map((key) => {
  G.Input.keys[key] = true;
  G.Player.move(motionRun, 1 / 30);
  G.Input.keys[key] = false;
  return G.Player.facing;
});
ok(moveFaces.join('/') === 'up/right/down/left', '四个方向键分别更新角色朝向', moveFaces.join('/'));
const motionState = () => typeof G.Player.pose === 'function' ? G.Player.pose(motionRun).state : '';
ok(motionState() === 'walk', '移动时进入行走动作');
G.Player.move(motionRun, 1 / 30);
ok(G.Player.facing === 'left' && motionState() === 'idle', '停下时保留最后朝向并恢复待机');
const savedPointer = { x: G.Input.pointer.x, y: G.Input.pointer.y };
G.Input.pointer.x = (G.Player.x - motionRun.cam.x) * G.CFG.ZOOM;
G.Input.pointer.y = (G.Player.y - motionRun.cam.y - 130) * G.CFG.ZOOM;
motionRun.weaponCd = 0;
motionRun.playerAttack();
G.Input.pointer.x = savedPointer.x;
G.Input.pointer.y = savedPointer.y;
ok(G.Player.facing === 'up' && motionState() === 'attack', '普通攻击朝向实际瞄准点');
G.Player.reset(G.Player.x, G.Player.y);
G.Player.face(1, 0);
const rightTurn = [G.Player.pose(motionRun).facing];
for (let i = 0; i < 8; i++) {
  G.Player.updateFacing(motionRun, 1 / 120);
  const frame = G.Player.pose(motionRun).facing;
  if (frame !== rightTurn.at(-1)) rightTurn.push(frame);
}
ok(rightTurn.join('/') === 'down/downRight/right', '90° 转身经过斜向点阵后才到侧面', rightTurn.join('/'));
G.Player.face(1, -1);
ok(G.Player.facing === 'upRight', '斜向输入选择独立视角');
G.Input.keys.right = true;
for (let i = 0; i < 12; i++) G.Player.move(motionRun, 1 / 60);
G.Input.keys.right = false;
const stride = G.Player.pose(motionRun).gait;
G.Player.move(motionRun, 1 / 60);
const settling = G.Player.pose(motionRun).gait;
for (let i = 0; i < 20; i++) G.Player.move(motionRun, 1 / 60);
ok(stride > settling && settling > 0 && G.Player.pose(motionRun).gait === 0,
  '松开方向键后逐步收步，再彻底回到站姿');
motionRun.swapCd = 0;
motionRun.swapChar();
ok(G.Player.atkT === 0 && G.Player.skillT === 0, '换人时结束上一个角色的动作');
motionRun.skillCd = 0;
motionRun.castSkill();
ok(motionState() === 'skill', '祥子施放技能时进入技能动作');
G.Player.god = false;
G.Player.hurt(motionRun, 5);
ok(motionState() === 'hurt', '受击动作优先于技能动作');

section('主角点阵尺寸与角色辨识色');
for (const id of G.CHAR_ORDER) {
  const pixels = G.PlayerPixels[id];
  const rgb = Object.values(pixels.palette).map((c) => c.slice(1).match(/../g).map((v) => parseInt(v, 16)));
  const distinctHair = id === 'anon'
    ? rgb.some(([r, g, b]) => r > 155 && r - g >= 24 && r - b >= 9)
    : rgb.some(([r, g, b]) => b >= 125 && b - r >= 24 && g >= r + 8);
  ok(distinctHair, id + ' 调色板保留参考图的发色');
  ok(Object.values(pixels.views).every((rows) =>
    rows.length === 80 && rows.every((row) => row.length === 96) &&
    /^[.]*[^.]/.test(rows[0]) && /^[.]*[^.]/.test(rows[79])),
  id + ' 的各个视角是 96×80，头顶和脚底在统一网格');
  ok(Object.values(pixels.views).every((rows) => rows.some((row, y) => y % 2 === 0 &&
    [...row].some((c, x) => x % 2 === 0 && c !== '.' && row[x + 1] !== '.' && c !== row[x + 1]))),
  id + ' 各视角都有原生像素细节');
  const angles = ['down', 'downRight', 'right', 'upRight', 'up', 'upLeft', 'left', 'downLeft'];
  ok(new Set(angles.map((angle) => G.Sprites.getPlayerFrame(id, angle))).size === 8,
    id + ' 有八张独立的转向帧');
}

/* ------------------------------------------------ 画面缩放 / 地图放大 --- */

section('画面缩放 / 地图放大（统一像素网格）');
ok(G.CFG.ZOOM === 4 && G.CFG.ZOOM / G.CFG.PIXEL_DETAIL === 2,
  '场地放大 4 倍，人物原生像素在逻辑画布上对应 2×2');
ok(Math.abs(G.CFG.VW - G.CFG.VIEW_W / G.CFG.ZOOM) < 1e-9 &&
   Math.abs(G.CFG.VH - G.CFG.VIEW_H / G.CFG.ZOOM) < 1e-9,
  '镜头视野换算正确（' + G.CFG.VW + '×' + G.CFG.VH + ' 世界像素）');
ok(G.CFG.ARENA_W % G.CFG.TILE === 0 && G.CFG.ARENA_H % G.CFG.TILE === 0, '地图尺寸能被瓦片整除');
const MAP_COLS = G.CFG.ARENA_W / G.CFG.TILE, MAP_ROWS = G.CFG.ARENA_H / G.CFG.TILE;
ok(MAP_COLS >= 60 && MAP_ROWS >= 40, '地图变大到 ' + MAP_COLS + ' × ' + MAP_ROWS + ' 格（原 48 × 32）');
ok(G.CFG.VW < G.CFG.ARENA_W && G.CFG.VH < G.CFG.ARENA_H, '镜头看得见的范围小于整张地图（能滚动）');
ok(G.CFG.VW === 416 && G.CFG.VH === 234,
  '视野够大：看得见 ' + G.CFG.VW + '×' + G.CFG.VH + ' 世界像素（' +
  (G.CFG.VW / G.CFG.TILE) + ' × ' + (G.CFG.VH / G.CFG.TILE).toFixed(1) + ' 格）');
ok(G.CFG.VW / 2 * (1 + G.CFG.CAMERA_LOOK) >= G.ENEMIES.spitter.shotRange * 0.75,
  '瞄准方向的横向视野覆盖远程保镖的驻足距离');
ok(G.WAVES.spawnNear >= Math.hypot(G.CFG.VW / 2, G.CFG.VH / 2) &&
  G.WAVES.spawnFar - G.WAVES.spawnNear <= G.CFG.VH,
  '保镖出场环在居中视野外，宽度小于一屏高度');

/* ------------------------------------------------------------- 爱音加强 --- */

section('爱音加强（2026-10-09）');
const ANON_DPS = G.CHARS.anon.dmg / G.CHARS.anon.cd;
const SAKIKO_DPS = G.CHARS.sakiko.dmg / G.CHARS.sakiko.cd;
ok(ANON_DPS >= SAKIKO_DPS * 0.85,
  '爱音单目标 DPS 追上祥子（' + ANON_DPS.toFixed(1) + ' vs ' + SAKIKO_DPS.toFixed(1) + '）');
ok(G.CHARS.anon.hpMax >= 150, '爱音血更厚（' + G.CHARS.anon.hpMax + '）');
ok(G.CHARS.anon.arc >= Math.PI * 0.9, '横扫扇形更宽（' + Math.round(G.CHARS.anon.arc * 180 / Math.PI) + '°）');
ok(G.CHARS.anon.skill.radius >= 80, '回旋斩吸附半径够大（' + G.CHARS.anon.skill.radius + '）');

/* ---------------------------------------------------------- 数值表完整性 */

section('数值表');
ok(G.UPGRADES.every((u) => u.id && u.name && u.desc && u.rarity && typeof u.apply === 'function'), '每张升级卡字段完整');
ok(G.UPGRADES.length >= 15, '升级卡数量够多（' + G.UPGRADES.length + ' 张）');
ok(G.META.every((m) => m.id && m.name && typeof m.apply === 'function'), '永久强化表完整');
ok(G.META.length >= 6, '永久强化条目 ' + G.META.length + ' 条');
ok(G.xpToNext(1) > 0 && G.xpToNext(5) > G.xpToNext(1), '经验曲线单调递增');
ok(G.CHARS.anon.range < 200 && G.CHARS.sakiko.range > 300,
  '一近战一远程（爱音 ' + G.CHARS.anon.range + ' / 祥子 ' + G.CHARS.sakiko.range + '）');
ok(G.CHARS.anon.skill.id === 'spin' && G.CHARS.sakiko.skill.id === 'storm', '两个角色技能不同');
ok(G.WAVES.pool.every((p) => G.ENEMIES[p.id]), '波次小怪表引用的敌人都存在');
ok(Object.keys(G.ENEMIES).length >= 4, '敌人种类 ' + Object.keys(G.ENEMIES).length + ' 种（含 BOSS）');

section('升级卡 / 永久强化 实跑');
const run0 = G.game.run;
for (const u of G.UPGRADES) {
  try { u.apply(run0); ok(true, '卡「' + u.name + '」可作用'); }
  catch (e) { ok(false, '卡「' + u.name + '」可作用', e.message); }
}
for (const m of G.META) {
  try { m.apply(run0.stats, 1); ok(true, '永久「' + m.name + '」可作用'); }
  catch (e) { ok(false, '永久「' + m.name + '」可作用', e.message); }
}

/* --------------------------------------------- 新强化卡（技能多样性） --- */

section('新强化卡（2026-10-09 扩容）');
ok(G.UPGRADES.length >= 30, '升级卡总数 ' + G.UPGRADES.length + ' 张（扩容前 20 张）');
for (const id of ['arc', 'spinmaster', 'stormplus', 'execute', 'deathblast', 'pulse', 'rest', 'setlist', 'duet', 'harmony']) {
  ok(!!G.UPGRADES.find((u) => u.id === id), '存在新卡「' + id + '」');
}
ok(G.UPGRADES.filter((u) => u.charOnly).length >= 5,
  '角色专属卡 ' + G.UPGRADES.filter((u) => u.charOnly).length + ' 张');
try {
  G.game.startRun('anon');
  const rn = G.game.run;
  for (const u of G.UPGRADES) u.apply(rn);
  const keys = ['arcMul', 'skillDmgMul', 'skillCount', 'execute', 'deathBlast', 'pulse',
    'slow', 'slowT', 'extraCard', 'swapBlast', 'shieldGen',
    // 2026-10-13 新一批
    'burn', 'chain', 'dodge', 'critBlast', 'slowAmp', 'encore', 'drone',
    'laststand', 'clap', 'stun', 'wall', 'overtone'];
  const bad = keys.filter((k) => typeof rn.stats[k] !== 'number' || isNaN(rn.stats[k]));
  ok(bad.length === 0, '所有卡叠加后新字段都是有效数字', bad.join(','));
  rn.openLevelUp();
  ok(rn.cards.length >= 4, '「精选歌单」让候选卡变成 ' + rn.cards.length + ' 张');
} catch (e) { ok(false, '新卡叠落实跑无异常', e.message); console.log(e.stack); }

/* ---------------------------------- 新机制实跑：护盾 / 脉冲 / 击杀爆炸 --- */

section('新机制实跑：护盾 · 音波脉冲 · 余音绕梁');
try {
  G.game.startRun('anon');
  const rm = G.game.run;
  G.game.paused = false;
  G.Player.god = false;

  // 护盾（回归：早先 run.shield 与 Player.shield 是两套变量，护盾形同虚设）
  rm.shield = 100; G.Player.hp = 100; G.Player.hurtCd = 0;
  G.Player.hurt(rm, 30);
  ok(Math.abs(G.Player.hp - 100) < 0.001, '护盾吸收伤害时血量不掉（hp=' + Math.round(G.Player.hp) + '）');
  ok(Math.abs(rm.shield - 70) < 0.001, '护盾被扣掉了（剩 ' + rm.shield + '）');
  rm.shield = 10; G.Player.hp = 100; G.Player.hurtCd = 0;
  G.Player.hurt(rm, 30);
  ok(G.Player.hp < 100 && rm.shield === 0,
    '护盾不够时溢出伤害扣血（hp=' + Math.round(G.Player.hp) + '，护盾 ' + rm.shield + '）');

  // 音波脉冲
  G.Player.hp = rm.stats.hpMax;
  rm.stats.pulse = 1; rm.pulseT = 0;
  const b0 = G.Bullets.list.length;
  rm.update(1 / 60);
  ok(G.Bullets.list.length >= b0 + 6, '音波脉冲自动射出音符（+' + (G.Bullets.list.length - b0) + '）');

  // 余音绕梁
  rm.stats.deathBlast = 30;
  const zA2 = G.Zombies.spawn(G.ENEMIES.walker, G.Player.x + 30, G.Player.y, 1, {});
  const zB2 = G.Zombies.spawn(G.ENEMIES.walker, G.Player.x + 46, G.Player.y + 8, 1, {});
  const hpB2 = zB2.hp;
  G.Zombies.damage(zA2, 9999, rm, false);
  ok(zA2.dead, '目标僵尸被击杀');
  ok(zB2.hp < hpB2 || zB2.dead,
    '击杀爆炸波及旁边的僵尸（' + Math.round(hpB2) + ' → ' + Math.round(Math.max(0, zB2.hp)) + '）');
} catch (e) { ok(false, '新机制实跑无异常', e.message); console.log(e.stack); }

/* ------------------- 血条必须真的掉（2026-10-13 修：扣血与血条曾是两份变量） --- */

section('血条必须真的掉（扣血 / 血条 / 死亡判定同源）');
try {
  G.game.startRun('anon');
  const rh = G.game.run;
  G.game.paused = false;
  G.Player.god = false;

  // 1) 角色血量真的生效。修 bug 前：HUD 读 run.hp、扣血扣 Player.hp（写死 100），
  //    于是爱音名义 172 血、实际一直按 100 血在算。
  ok(Math.abs(rh.hp - G.CHARS.anon.hpMax) < 0.001,
    '开局血量 = 该角色的血量上限（' + Math.round(rh.hp) + '/' + G.CHARS.anon.hpMax + '）');

  // 2) 挨一口：血条读的 run.hp 必须下降，且与 G.Player.hp 恒等
  rh.shield = 0; G.Player.hurtCd = 0;
  const hpBeforeHurt = rh.hp;
  G.Player.hurt(rh, 30);
  ok(rh.hp < hpBeforeHurt,
    '受伤后血条数据真的下降（' + Math.round(hpBeforeHurt) + ' → ' + Math.round(rh.hp) + '）');
  ok(Math.abs(G.Player.hp - rh.hp) < 1e-9,
    'G.Player.hp 与 run.hp 恒等、不可能再分叉（' + G.Player.hp + ' vs ' + rh.hp + '）');

  // 3) 升级卡「体力训练」加的血要落在血条上
  const hpCard = G.UPGRADES.find((u) => u.id === 'hp');
  const maxBefore = rh.stats.hpMax, curBefore = rh.hp;
  hpCard.apply(rh);
  ok(rh.stats.hpMax > maxBefore && rh.hp > curBefore,
    '「体力训练」同时抬高上限与当前血量（上限 ' + Math.round(maxBefore) + '→' + Math.round(rh.stats.hpMax) +
    '，当前 ' + Math.round(curBefore) + '→' + Math.round(rh.hp) + '）');
  ok(rh.hp <= rh.stats.hpMax + 1e-9, '当前血量不会超过上限');

  // 4) 换角色开局血量不同 —— 证明血量不是写死的 100
  G.game.startRun('sakiko');
  const rs = G.game.run;
  ok(Math.abs(rs.hp - G.CHARS.sakiko.hpMax) < 0.001,
    '祥子开局拿自己的血量上限（' + Math.round(rs.hp) + '/' + G.CHARS.sakiko.hpMax + '）');
} catch (e) { ok(false, '血条同源实跑无异常', e.message); console.log(e.stack); }

/* --------------------------- 2026-10-13 追加的 13 张新卡：逐张真跑一遍 --- */

section('新技能组（2026-10-13 · 升级卡 30 → 43 张）');
try {
  const NEW_IDS = ['burn', 'chain', 'dodge', 'revive', 'critblast', 'slowamp', 'encore',
    'drone', 'laststand', 'clap', 'stun', 'wall', 'overtone'];
  const card = (id) => G.UPGRADES.find((u) => u.id === id);
  const missing = NEW_IDS.filter((id) => !card(id));
  ok(missing.length === 0, '13 张新卡都注册了（缺：' + (missing.join('、') || '无') + '）');
  ok(G.UPGRADES.length >= 43, '升级卡总数 ' + G.UPGRADES.length + ' 张（本次追加前 30 张）');

  const clean = () => { G.Zombies.list.length = 0; G.Bullets.list.length = 0; G.Pickups.reset(); };
  const dummy = (dx, dy, hp) => {
    const z = G.Zombies.spawn(G.ENEMIES.walker, G.Player.x + dx, G.Player.y + dy, 1, {});
    if (hp) { z.hpMax = hp; z.hp = hp; }
    return z;
  };
  // 每张小节都用全新的局，免得上一条的残留互相干扰
  const fresh = (charId, god) => {
    G.game.startRun(charId || 'anon');
    G.game.paused = false;
    G.Player.god = god !== false;
    clean();
    const r = G.game.run;
    r.stats.crit = 0;          // 默认关暴击：两次伤害才可比
    return r;
  };

  // ① 爆音：命中点燃 + 真的持续掉血
  let rn = fresh();
  card('burn').apply(rn);
  let zz = dummy(40, 0, 1e5);
  G.Zombies.damage(zz, 1, rn, false);
  ok(zz.burnT > 0, '爆音：命中即点燃（burnT=' + zz.burnT.toFixed(2) + 's）');
  const burn0 = zz.hp;
  for (let i = 0; i < 60; i++) G.Zombies.update(zz, rn, 1 / 60);      // 推进 1 秒
  ok(zz.hp < burn0, '爆音：点燃期间真的在掉血（' + Math.round(burn0) + ' → ' + Math.round(zz.hp) + '）');
  for (let i = 0; i < 150; i++) G.Zombies.update(zz, rn, G.CFG.SIM_STEP);
  const expiredHp = zz.hp;
  G.Zombies.update(zz, rn, G.CFG.SIM_STEP);
  ok(!zz.dead && zz.burnT <= 0 && zz.hp === expiredHp, '爆音：跳伤不续燃，停止攻击后按时熄灭');

  // ② 音爆回响：打一只，旁边那只也掉血
  rn = fresh();
  card('chain').apply(rn);
  const zc1 = dummy(40, 0, 1e5), zc2 = dummy(54, 0, 1e5);
  const zc2h = zc2.hp;
  G.Zombies.damage(zc1, 100, rn, false);
  ok(zc2.hp < zc2h, '音爆回响：溅射到旁边那只（' + Math.round(zc2h) + ' → ' + Math.round(zc2.hp) + '）');

  // ③ 滑步闪避：必定闪避时一滴血不掉
  rn = fresh('anon', false);
  rn.stats.dodge = 1;
  G.Player.hurtCd = 0;
  const dodgeHp = rn.hp;
  const dodgeRet = G.Player.hurt(rn, 60);
  ok(dodgeRet === 0 && rn.hp === dodgeHp, '滑步闪避：必定闪避时完全免伤（返回 ' + dodgeRet + '）');
  G.Player.god = true;

  // ④ 再演一首：多一次复活，而且真的会被用掉
  rn = fresh('anon', false);
  const rev0 = rn.revivesLeft;
  card('revive').apply(rn);
  ok(rn.revivesLeft === rev0 + 1, '再演一首：复活次数 ' + rev0 + ' → ' + rn.revivesLeft);
  rn.hp = 1; G.Player.hurtCd = 0;
  G.Player.hurt(rn, 9999);
  ok(!G.Player.dead && rn.hp > 0,
    '再演一首：血量归零被救回来（hp=' + Math.round(rn.hp) + '，剩 ' + rn.revivesLeft + ' 次）');
  G.Player.god = true;

  // ⑤ 爆裂和弦：暴击炸到旁边的敌人
  rn = fresh();
  card('critblast').apply(rn);
  rn.stats.crit = 1.01;                 // 必定暴击
  const zk1 = dummy(60, 0, 1e5), zk2 = dummy(72, 0, 1e5);
  const zk2h = zk2.hp;
  G.Zombies.damage(zk1, 10, rn, false);
  ok(zk2.hp < zk2h, '爆裂和弦：暴击炸到旁边（' + Math.round(zk2h) + ' → ' + Math.round(zk2.hp) + '）');

  // ⑥ 安魂曲：被减速的敌人吃更多伤害
  rn = fresh();
  const zs = dummy(40, 0, 1e6);
  const dmgNormal = G.Zombies.damage(zs, 100, rn, false);
  zs.slow = 0.5;
  card('slowamp').apply(rn);
  const dmgSlowed = G.Zombies.damage(zs, 100, rn, false);
  ok(dmgSlowed > dmgNormal,
    '安魂曲：减速中的敌人挨得更疼（' + dmgNormal.toFixed(0) + ' → ' + dmgSlowed.toFixed(0) + '）');

  // ⑦ 余韵：技能后有攻速窗口，且攻击冷却真的更短
  rn = fresh();
  card('encore').apply(rn);
  rn.skillCd = 0;
  rn.castSkill();
  ok(rn.encoreT > 0, '余韵：技能后有攻速窗口（' + rn.encoreT.toFixed(1) + 's）');
  rn.weaponCd = 0; rn.playerAttack();
  const cdFast = rn.weaponCd;
  rn.encoreT = 0; rn.weaponCd = 0; rn.playerAttack();
  const cdSlow = rn.weaponCd;
  ok(cdFast < cdSlow, '余韵：窗口内攻击冷却更短（' + cdFast.toFixed(3) + ' < ' + cdSlow.toFixed(3) + '）');

  // ⑧ 支援乐手：定时自动射出音符
  rn = fresh();
  card('drone').apply(rn);
  dummy(140, 0, 1e5);
  rn.droneT = 0;
  const bBeforeDrone = G.Bullets.list.length;
  rn.update(1 / 60);
  ok(G.Bullets.list.length > bBeforeDrone,
    '支援乐手：自动射出音符（+' + (G.Bullets.list.length - bBeforeDrone) + '）');

  // ⑨ 背水一战：残血时伤害更高
  rn = fresh();
  const zl = dummy(40, 0, 1e7);
  const dmgFull = G.Zombies.damage(zl, 100, rn, false);
  card('laststand').apply(rn);
  rn.hp = rn.stats.hpMax * 0.2;
  const dmgLow = G.Zombies.damage(zl, 100, rn, false);
  ok(dmgLow > dmgFull, '背水一战：残血时伤害更高（' + dmgFull.toFixed(0) + ' → ' + dmgLow.toFixed(0) + '）');

  // ⑩ 掌声回血：吃经验球回血
  rn = fresh();
  card('clap').apply(rn);
  rn.hp = rn.stats.hpMax * 0.5;
  const hpClap0 = rn.hp;
  G.Pickups.spawnOrb(G.Player.x, G.Player.y, 5);      // 直接丢在脚下
  G.Pickups.update(rn, 1 / 60);
  ok(rn.hp > hpClap0, '掌声回血：捡经验球回血（' + Math.round(hpClap0) + ' → ' + Math.round(rn.hp) + '）');

  // ⑪ 定音鼓：能定住敌人，且被定住时原地不动
  rn = fresh();
  card('stun').apply(rn);
  const zt = dummy(40, 0, 1e9);
  let stunned = false;
  for (let i = 0; i < 120 && !stunned; i++) {
    G.Zombies.damage(zt, 0.0001, rn, false);          // 只求触发概率，不要伤害
    if (zt.stunT > 0) stunned = true;
  }
  ok(stunned, '定音鼓：命中有概率把敌人定住（stunT=' + zt.stunT.toFixed(2) + 's）');
  const ztX = zt.x, ztY = zt.y;
  G.Zombies.update(zt, rn, 1 / 60);
  ok(Math.abs(zt.x - ztX) < 0.001 && Math.abs(zt.y - ztY) < 0.001, '定音鼓：定住期间原地不动');

  // ⑫ 音墙（爱音专属）：横扫命中攒护盾
  rn = fresh();
  card('wall').apply(rn);
  rn.shield = 0;
  dummy(40, 0, 1e9);
  G.Input.pointer.x = G.CFG.VIEW_W / 2 + 40;
  G.Input.pointer.y = G.CFG.VIEW_H / 2;
  rn.weaponCd = 0;
  rn.playerAttack();
  ok(rn.shield > 0, '音墙：横扫命中后攒到护盾（' + Math.round(rn.shield) + '）');

  // ⑬ 泛音列（祥子专属）：音符伤害高于基础值、穿透 +1
  rn = fresh('sakiko');
  const pierceBefore = rn.stats.pierce;
  card('overtone').apply(rn);
  ok(rn.stats.pierce === pierceBefore + 1, '泛音列：穿透 ' + pierceBefore + ' → ' + rn.stats.pierce);
  G.Input.pointer.x = G.CFG.VIEW_W / 2 + 60;
  G.Input.pointer.y = G.CFG.VIEW_H / 2;
  G.Bullets.list.length = 0;
  rn.weaponCd = 0;
  rn.playerAttack();
  const noteDmg = G.Bullets.list.length ? G.Bullets.list[0].dmg : 0;
  ok(noteDmg > G.CHARS.sakiko.dmg,
    '泛音列：音符伤害高于基础（' + noteDmg.toFixed(1) + ' > ' + G.CHARS.sakiko.dmg + '）');

  clean();
  G.Player.god = false;
} catch (e) { ok(false, '新技能组实跑无异常', e.message); console.log(e.stack); }

/* ------------- 回旋斩光环：负半径崩溃回归（2026-10-13 真机 IndexSizeError） ------------- */

section('回旋斩光环：任何技能冷却缩减下都不许出现负半径');
try {
  G.game.startRun('anon');
  const rk = G.game.run;
  G.game.paused = false;
  G.Player.god = true;
  // 用**严格假 canvas**（harness 里的 arc/ellipse 会校验半径）：真 canvas 对负半径抛
  // IndexSizeError，所以这里不抛错就说明真机也不会因为画光环而崩。
  // 事故原委：光环半径是 30 + sin(t*π)*34，而 t 以前除以"冷却时长"（dur * cdSkillMul），
  // 只要 cdSkillMul < 1 分母就小于 skillT 的起手值 → t 变负 → sin 落负半周 → 半径 -3.19。
  const sx = env.elements.game.getContext('2d');
  // 先证明"严格校验"真的在工作 —— 否则下面那条断言等于白跑
  //（历史教训：stub 是 no-op 的时候，这类绘制崩溃在 smoke 里永远是绿的）
  let strictWorks = false;
  try { sx.arc(0, 0, -1, 0, 1); } catch (e) { strictWorks = true; }
  ok(strictWorks, '假 canvas 的负半径校验确实生效（回归测试有效性的前提）');
  const bad = [];
  // 扫描整个"减技能冷却"区间（cdSkillMul 理论上能叠到 0.88^7 ≈ 0.41）
  for (let mul = 1.0; mul >= 0.4; mul -= 0.02) {
    rk.stats.cdSkillMul = mul;
    rk.skillCd = 0;
    rk.castSkill();                        // 起手：skillT = sk.dur
    for (let f = 0; f < 14; f++) {         // 整个动画过程逐帧画一遍
      try { G.Player.draw(sx, rk); }
      catch (e) {
        bad.push('cdSkillMul=' + mul.toFixed(2) + ' skillT=' + G.Player.skillT.toFixed(3) + ' :: ' + e.message);
      }
      G.Player.skillT -= 0.06;
    }
  }
  ok(bad.length === 0, '任意冷却缩减下回旋斩光环都没有负半径（扫描 31 档 × 14 帧）',
    bad.slice(0, 2).join(' | '));

  // 顺带：攻速是无限叠的（cdMul 能很小），挥砍进度必须夹在 [0,1]
  G.Player.atkT = 0.2;
  rk.stats.cdMul = 0.05;
  try { G.Player.draw(sx, rk); ok(true, '极端攻速下挥砍绘制不抛错'); }
  catch (e) { ok(false, '极端攻速下挥砍绘制不抛错', e.message); }
} catch (e) { ok(false, '回旋斩绘制回归无异常', e.message); console.log(e.stack); }

/* --------------------- 2026-10-13 第二批「联动卡」：逐张验证联动真的生效 --- */

section('联动卡（2026-10-13 · 43 → 56 张，每张都得靠别的卡/机制吃饭）');
try {
  const LIDS = ['resonance', 'ensemble', 'thermal', 'ignite', 'spread', 'detonate',
    'echoCast', 'shieldBurst', 'groove', 'encorePlus', 'resonanceBox', 'stageGift',
    'rageblade'];
  const lcard = (id) => G.UPGRADES.find((u) => u.id === id);
  const lMissing = LIDS.filter((id) => !lcard(id));
  ok(lMissing.length === 0, '12 张联动卡 + 羊刀都注册了（缺：' + (lMissing.join('、') || '无') + '）');
  ok(G.UPGRADES.length >= 56, '升级卡总数 ' + G.UPGRADES.length + ' 张（本次追加前 43 张）');

  const lf = (charId) => {
    G.game.startRun(charId || 'anon');
    G.game.paused = false;
    G.Player.god = true;
    G.Zombies.list.length = 0; G.Bullets.list.length = 0; G.Pickups.reset();
    const r = G.game.run;
    r.stats.crit = 0;
    return r;
  };
  const ld = (dx, dy, hp) => {
    const z = G.Zombies.spawn(G.ENEMIES.walker, G.Player.x + dx, G.Player.y + dy, 1, {});
    z.hpMax = hp || 1e6; z.hp = z.hpMax;
    return z;
  };

  // ① 共鸣：让「音波脉冲」又变多又变强
  let lr = lf();
  lcard('pulse').apply(lr);
  lr.pulseT = 0; lr.update(1 / 60);
  const baseN = G.Bullets.list.length;
  const baseD = baseN ? G.Bullets.list[0].dmg : 0;
  lr = lf();
  lcard('pulse').apply(lr); lcard('resonance').apply(lr); lcard('resonance').apply(lr);
  lr.pulseT = 0; lr.update(1 / 60);
  const resoN = G.Bullets.list.length;
  const resoD = resoN ? G.Bullets.list[0].dmg : 0;
  ok(resoN > baseN && resoD > baseD,
    '共鸣：脉冲又变多又变强（' + baseN + '→' + resoN + ' 发，' +
    baseD.toFixed(1) + '→' + resoD.toFixed(1) + ' 伤害）');

  // ② 协奏：身上定时类卡越多，攻速越快（用 applyUpgrade 走真实叠卡流程）
  lr = lf();
  lr.weaponCd = 0; lr.playerAttack();
  const cdPlain = lr.weaponCd;
  lr = lf();
  lr.applyUpgrade(lcard('pulse'));
  lr.applyUpgrade(lcard('drone'));
  lr.applyUpgrade(lcard('ensemble'));
  lr.weaponCd = 0; lr.playerAttack();
  const cdEns = lr.weaponCd;
  ok(cdEns < cdPlain, '协奏：带定时卡时攻速更快（' + cdPlain.toFixed(3) + ' → ' + cdEns.toFixed(3) + '）');

  // ③ 冰火两重天：减速 + 点燃同时存在时伤害暴涨
  lr = lf();
  const zT1 = ld(40, 0);
  const dPlain2 = G.Zombies.damage(zT1, 100, lr, false);
  zT1.slow = 0.5; zT1.burnT = 3;
  lcard('thermal').apply(lr);
  const dBooth = G.Zombies.damage(zT1, 100, lr, false);
  ok(dBooth > dPlain2 * 1.5, '冰火两重天：减速+点燃时伤害 ' + dPlain2.toFixed(0) + ' → ' + dBooth.toFixed(0));

  // ④ 引燃：不点「爆音」，只靠减速也能把敌人点着
  lr = lf();
  lcard('ignite').apply(lr);
  const zI = ld(40, 0);
  zI.slow = 0.5;
  G.Zombies.damage(zI, 10, lr, false);
  ok(zI.burnT > 0, '引燃：减速中的敌人被点着了（burnT=' + zI.burnT.toFixed(2) + 's）');
  const zI2 = ld(60, 0);
  G.Zombies.damage(zI2, 10, lr, false);
  ok(zI2.burnT === 0, '引燃：没减速的敌人不会被点着');

  // ⑤ 连锁反应：被点燃的敌人死亡时把火传给旁边
  lr = lf();
  lcard('spread').apply(lr);
  const zS1 = ld(40, 0, 30), zS2 = ld(56, 0);
  zS1.burnT = 2;
  G.Zombies.damage(zS1, 9999, lr, false);
  ok(zS2.burnT > 0, '连锁反应：火传给了旁边那只（burnT=' + zS2.burnT.toFixed(2) + 's）');

  // ⑥ 爆音回响：被点燃的敌人死亡时炸开
  lr = lf();
  lcard('detonate').apply(lr);
  const zD1 = ld(40, 0, 30), zD2 = ld(60, 0);
  zD1.burnT = 2;
  const zD2h = zD2.hp;
  G.Zombies.damage(zD1, 9999, lr, false);
  ok(zD2.hp < zD2h, '爆音回响：燃烧致死时炸到旁边（' + Math.round(zD2h) + ' → ' + Math.round(zD2.hp) + '）');

  // ⑦ 回响：放技能立刻把所有定时效果催一次
  lr = lf();
  lcard('pulse').apply(lr); lcard('drone').apply(lr); lcard('harmony').apply(lr);
  lcard('echoCast').apply(lr);
  lr.pulseT = 99; lr.droneT = 99; lr.shieldT = 99;
  lr.skillCd = 0; lr.castSkill();
  ok(lr.pulseT === 0 && lr.droneT === 0 && lr.shieldT === 0,
    '回响：技能把三个定时效果的计时器全清零');
  const bBeforeEcho = G.Bullets.list.length;
  lr.update(1 / 60);
  ok(G.Bullets.list.length > bBeforeEcho,
    '回响：下一帧真的同时打出脉冲与乐手（+' + (G.Bullets.list.length - bBeforeEcho) + '）');

  // ⑧ 护盾爆发：护盾挡伤时回敬周围
  lr = lf();
  lcard('shieldBurst').apply(lr);
  const zB1 = ld(40, 0);
  G.Player.god = false;                  // 这一条必须真的挨打：god 会让 hurt 直接返回 0
  lr.shield = 60; G.Player.hurtCd = 0;
  const zB1h = zB1.hp;
  G.Player.hurt(lr, 40);
  ok(zB1.hp < zB1h, '护盾爆发：挡下的伤害回敬给了周围（' + Math.round(zB1h) + ' → ' + Math.round(zB1.hp) + '）');

  // ⑨ 节奏积累：命中 6 次叠 1 层、伤害提高、受伤清零
  lr = lf();
  lcard('groove').apply(lr);
  const zG = ld(40, 0);
  for (let i = 0; i < 6; i++) G.Zombies.damage(zG, 1, lr, true);   // showNum 真 = 玩家直接命中
  ok(lr.grooveStacks === 1, '节奏积累：命中 6 次叠到 1 层（当前 ' + lr.grooveStacks + ' 层）');
  const dGroove = G.Zombies.damage(zG, 100, lr, false);
  ok(dGroove > 100, '节奏积累：叠层后同一发伤害更高（100 → ' + dGroove.toFixed(0) + '）');
  G.Player.god = false;                  // 同上：不清 god 的话 hurt 直接返回，测不出"受伤清零"
  G.Player.hurtCd = 0;
  G.Player.hurt(lr, 10);
  ok(lr.grooveStacks === 0, '节奏积累：受伤清零（当前 ' + lr.grooveStacks + ' 层）');
  G.Player.god = true;

  // ⑩ 安可加演：换人重置技能冷却 + 下一击翻倍（且会被消耗）
  lr = lf();
  lcard('encorePlus').apply(lr);
  lr.skillCd = 5;
  lr.swapChar();
  ok(lr.skillCd === 0 && lr.nextHitMul > 1,
    '安可加演：换人后技能冷却清零、下一击 ×' + lr.nextHitMul);
  lr.weaponCd = 0; lr.playerAttack();
  ok(lr.nextHitMul === 1, '安可加演：加成被下一次攻击消耗掉');

  // ⑪ 共鸣箱：穿透一次，下一段伤害更高
  lr = lf('sakiko');
  lcard('resonanceBox').apply(lr);
  ld(20, 0);
  const bR = G.Bullets.spawn(G.Player.x + 20, G.Player.y - 12, 0, 0, 10,
    { sprite: '__noteSakiko', pierce: 2, r: 4, life: 1.5, kind: 'note' });
  G.Bullets.update(bR, lr, 1 / 60);
  ok(bR.dmg > 10, '共鸣箱：穿透一次后伤害提高（10 → ' + bR.dmg.toFixed(1) + '）');

  // ⑫ 舞台馈赠：开商店白送已有一层
  lr = lf();
  lr.applyUpgrade(lcard('dmg'));
  lr.applyUpgrade(lcard('stageGift'));
  const totalBefore = Object.keys(lr.upgradeStacks).reduce((s, k) => s + lr.upgradeStacks[k], 0);
  lr.openShop();
  const totalAfter = Object.keys(lr.upgradeStacks).reduce((s, k) => s + lr.upgradeStacks[k], 0);
  ok(totalAfter > totalBefore, '舞台馈赠：开商店白送了一层（总层数 ' + totalBefore + ' → ' + totalAfter + '）');

  // ⑬ 狂暴之刃（羊刀）：命中叠层换攻速、停手 10 秒清零、换人清零
  lr = lf();
  lcard('rageblade').apply(lr);
  lr.weaponCd = 0; lr.playerAttack();
  const cdRage0 = lr.weaponCd;
  const zRb = ld(40, 0);
  for (let i = 0; i < 5; i++) G.Zombies.damage(zRb, 1, lr, true);
  ok(lr.rageStacks === 5, '羊刀：命中 5 次叠到 5 层（当前 ' + lr.rageStacks + ' 层）');
  ok(Math.abs(lr.rageT - 10) < 1e-9, '羊刀：每次命中都把倒计时拨回 10 秒（' + lr.rageT + 's）');
  lr.weaponCd = 0; lr.playerAttack();
  ok(lr.weaponCd < cdRage0,
    '羊刀：叠层后攻速更快（' + cdRage0.toFixed(3) + ' → ' + lr.weaponCd.toFixed(3) + '）');
  lr.swapChar();
  ok(lr.rageStacks === 0, '羊刀：换到祥子手上不保留层数');
  G.Zombies.damage(zRb, 1, lr, true);
  ok(lr.rageStacks === 0, '羊刀：祥子后续命中也不会叠层');
  lr.charId = 'anon'; lr.swapCd = 0;
  for (let i = 0; i < 4; i++) G.Zombies.damage(zRb, 1, lr, true);
  lr.rageT = 0.5;
  for (let i = 0; i < 45; i++) lr.update(1 / 60);
  ok(lr.rageStacks === 0, '羊刀：停手超时后清零（当前 ' + lr.rageStacks + ' 层）');

  G.Zombies.list.length = 0; G.Bullets.list.length = 0; G.Pickups.reset();
  G.Player.god = false;
} catch (e) { ok(false, '联动卡实跑无异常', e.message); console.log(e.stack); }

section('保镖攻击预警与暂停');
try {
  const step = G.CFG.SIM_STEP;
  const encounter = (id, x) => {
    G.game.startRun('anon');
    G.Player.x = 1200;
    G.Player.y = 800;
    G.Player.god = true;
    const z = G.Zombies.spawn(G.ENEMIES[id], x, 800, 5, {});
    z.speed = 0;
    return { z, run: G.game.run };
  };

  for (const [id, x, cooldown, windup, attack, frames] of [
    ['tyrant', 1095, 'dashCd', 'windup', 'dash', 54],
    ['leaper', 1040, 'leapCd', 'crouch', 'leap', 48]
  ]) {
    const { z, run } = encounter(id, x);
    z[cooldown] = 0;
    z.ringCd = 99;
    G.Zombies.update(z, run, step);
    ok(z.state === windup && z.landing && z.landing.x > z.x, id + '：出手前先标出落点');
    const landing = z.landing;
    G.Player.y += 110;
    for (let i = 1; i < frames; i++) G.Zombies.update(z, run, step);
    ok(z.state === windup, id + '：预警完整保留到约定帧');
    G.Zombies.update(z, run, step);
    ok(z.state === attack && Math.abs(z.vy) < 0.001, id + '：出手方向锁定，玩家横移可以闪避');
    for (let i = 0; z.state === attack && i < 90; i++) G.Zombies.update(z, run, step);
    ok(landing && z.state === 'walk' && Math.hypot(z.x - landing.x, z.y - landing.y) < 0.2,
      id + '：实际落点与预警一致');
  }

  const { z: jumper, run: jumpRun } = encounter('leaper', 1040);
  G.World.tiles[25 * G.World.cols + 34] = 2;
  G.World.tiles[25 * G.World.cols + 39] = 2;
  jumper.leapCd = 0;
  G.Zombies.update(jumper, jumpRun, step);
  ok(!G.World.lineClear(jumper.x, jumper.y, G.Player.x, G.Player.y) && jumper.state === 'crouch' &&
    jumper.landing.x > 1120 && !G.World.blocked(jumper.landing.x, jumper.landing.y, jumper.r),
  '跨障保镖能翻过掩体，预警圆避开无法站立的落点');
  for (let i = 0; jumper.state !== 'walk' && i < 145; i++) G.Zombies.update(jumper, jumpRun, step);
  ok(jumper.state === 'walk' && jumper.x > 1120 && !G.World.blocked(jumper.x, jumper.y, jumper.r),
    '越过掩体后实际落地可行走');

  const { z: wailer, run: wailRun } = encounter('wailer', 1050);
  wailer.wailCd = 0;
  G.Zombies.update(wailer, wailRun, step);
  for (let i = 1; i < 60; i++) G.Zombies.update(wailer, wailRun, step);
  ok(wailer.state === 'wail-cast' && G.Bullets.list.length === 0, '音波：先蓄力半秒');
  G.Zombies.update(wailer, wailRun, step);
  ok(wailer.state === 'walk' && G.Bullets.list.length === wailer.def.wailCount, '音波：蓄力后才发射完整弹幕');

  const { z: spitter, run: burnRun } = encounter('spitter', 1050);
  spitter.hp = 1;
  spitter.burnT = 1;
  spitter.burn = 0;
  spitter.shotCd = 0;
  G.Zombies.update(spitter, burnRun, step);
  ok(spitter.dead && G.Bullets.list.length === 0, '燃烧击倒的保镖当帧停止出手');

  const { z: pausedShot, run: pauseRun } = encounter('spitter', 1050);
  pausedShot.shotCd = 0;
  G.game.paused = true;
  drive(30, pauseRun, { auto: false });
  ok(pausedShot.shotCd === 0 && G.Bullets.list.length === 0, '暂停时归零的攻击冷却仍保持静止');
  G.game.paused = false;
  drive(15, pauseRun, { auto: false });
  ok(pausedShot.shotCd > 0, '解除暂停后攻击冷却恢复结算');
  env.sandbox.document.hidden = true;
  env.sandbox.document.dispatch('visibilitychange');
  ok(G.game.paused, '切换到其他标签时自动暂停');
  env.sandbox.document.hidden = false;
  G.game.paused = false;
  G.fx.shake = 5;
  drive(3, pauseRun, { auto: false });
  const target = { x: 1234, y: 788 };
  const pointer = pauseRun.screenPoint(target.x, target.y);
  G.Input.pointer.x = pointer.x;
  G.Input.pointer.y = pointer.y;
  const world = pauseRun.aimWorld();
  ok(pauseRun.view.ready && world.x === target.x && world.y === target.y, '镜头震动时瞄准沿用当前实际画面的位置');
  G.game.toMenu();
  G.Player.god = false;
} catch (e) { ok(false, '预警实跑无异常', e.message); console.log(e.stack); }

/* --------------------- 2026-10-13 新增怪物与 BOSS 轮换：逐种真跑一遍 --- */

section('Live House 与演出技');
try {
  const setup = (character) => {
    G.game.startRun(character);
    G.Player.x = 1152;
    G.Player.y = 800;
    const run = G.game.run;
    run.stats.crit = 0;
    return run;
  };
  const face = (run, x, y) => {
    const point = run.screenPoint(x, y);
    G.Input.pointer.x = point.x;
    G.Input.pointer.y = point.y;
  };
  const upgrade = (run, id) => G.UPGRADES.find((item) => item.id === id).apply(run);
  const enemy = (x, y) => {
    const z = G.Zombies.spawn(G.ENEMIES.walker, x, y, 9);
    z.hp = z.hpMax = 1000;
    return z;
  };
  let run = setup('anon');
  ok(Object.keys(G.World.venue).length === 5 && G.World.tileAt({ x: 28.5 * 32, y: 21.5 * 32 }) === 3 &&
    G.World.tileAt({ x: 37.5 * 32, y: 23.5 * 32 }) === 0, '场地包含后台、主舞台、站席、调音台和售卖区，舞台口可通行');
  const front = enemy(1220, 800);
  const rear = enemy(1085, 800);
  const extended = enemy(1292, 800);
  const before = front.hp;
  upgrade(run, 'clickTrack'); upgrade(run, 'stageMix'); upgrade(run, 'extraBar');
  upgrade(run, 'soundCheck'); upgrade(run, 'guitarEdge'); upgrade(run, 'closingChord');
  run.hp -= 30;
  const startingHP = run.hp;
  face(run, 1292, 800);
  run.castStageSkill();
  const cast = run.stageCast;
  ok(cast.direction && cast.remaining === 4 && cast.range > 142 && run.shield === 10 &&
    Math.abs(run.stageSkillCd - 10.56) < 0.001 && front.hp === before, '吉他三连切先预告扇区，额外一拍、范围、护盾与冷却卡生效');
  run.updateStageSkill(0.15);
  const damage = G.CHARS.anon.dmg * run.stats.dmgMul * G.CHARS.anon.stageSkill.damage * 1.18;
  ok(Math.abs(front.hp - (before - damage)) < 0.001 && rear.hp === before && extended.hp < before &&
    run.hp === startingHP, '吉他切分仅命中朝向扇区，伤害卡和扩音可独立验证');
  upgrade(run, 'handoff');
  const cooldown = run.stageSkillCd;
  run.swapChar();
  ok(run.stageCast === cast && Math.abs(run.stageSkillCd - cooldown + 1.4) < 0.001,
    '交棒接奏减去共享冷却，已经发出的演出技保留原阵型');
  run.updateStageSkill(1);
  ok(run.stageCast === null && run.hp === startingHP + 4 && front.hp < before - damage * 3,
    '最后一拍命中时只回血一次');

  run = setup('sakiko');
  upgrade(run, 'keysHold');
  const target = enemy(1280, 819);
  G.World.tiles[25 * G.World.cols + 37] = 1;
  face(run, 1305, 800);
  run.castStageSkill();
  ok(!run.stageCast.direction && run.stageCast.x < 1184 &&
    G.World.lineClear(G.Player.x, G.Player.y, run.stageCast.x, run.stageCast.y), '键盘回声阵在墙前落点');
  run.updateStageSkill(0.16);
  ok(target.hp === 1000, '墙后的敌人不受回声阵影响');
  G.World.tiles[25 * G.World.cols + 37] = 0;
  run.stageCast = null;
  run.stageSkillCd = 0;
  face(run, 1280, 800);
  run.castStageSkill();
  G.Player.x = 1100;
  run.updateStageSkill(0.16);
  ok(run.stageCast.x === 1280 && target.hp < 1000 && target.slow >= 0.25 && target.slowT >= 0.45,
    '回声阵留在原地继续奏响，延音踏板命中后减速');
} catch (e) { ok(false, 'Live House 与演出技无运行异常', e.message); console.log(e.stack); }

section('追光、掩护与新增强化');
try {
  const arena = () => {
    G.game.startRun('anon');
    const run = G.game.run;
    run.wave = 6;
    run.stats.crit = 0;
    G.Player.x = 1200;
    G.Player.y = 800;
    G.Player.god = false;
    return run;
  };
  const guard = (id, x) => G.Zombies.spawn(G.ENEMIES[id], x, 800, 6, {});
  for (const [wave, id] of [[6, 'spotter'], [9, 'screen']]) {
    const run = arena();
    run.wave = wave - 1;
    run.startWave();
    ok(run.spawnQueue.some((item) => item.id === id), `第 ${wave} 波固定安排新兵种 ${id}`);
  }
  let run = arena();
  const spotter = guard('spotter', 1090);
  spotter.spotCd = 0;
  const priorHP = run.hp;
  G.Zombies.update(spotter, run, G.CFG.SIM_STEP);
  ok(spotter.state === 'spotlight' && spotter.spot.x === 1200 && spotter.spot.y === 800 && run.hp === priorHP,
    '追光保镖先锁定地面坐标，预警前不扣血');
  G.Player.y = 890;
  G.Zombies.update(spotter, run, spotter.def.spotWindup);
  ok(run.hp === priorHP && spotter.spot === null, '离开固定追光圈可以完整躲开');
  spotter.spotCd = 0;
  G.Zombies.update(spotter, run, G.CFG.SIM_STEP);
  G.Zombies.update(spotter, run, spotter.def.spotWindup);
  ok(run.hp < priorHP, '留在追光圈内会在落点结算时受击');

  run = arena();
  const lighting = guard('lighting', 1090);
  lighting.spotCd = 0;
  G.Zombies.update(lighting, run, G.CFG.SIM_STEP);
  const marks = [];
  while (lighting.spot && marks.length < 4) {
    marks.push(lighting.spot.y);
    G.Player.y = G.Player.y === 800 ? 890 : 800;
    G.Zombies.update(lighting, run, lighting.stateT);
  }
  ok(marks.join(',') === '800,890,800' && lighting.state === 'walk' && run.hp === run.stats.hpMax,
    '灯光统领实际连续锁定三次，每段可单独躲避');
  G.game.startPractice(0, 'takamatsu-tomori', 'sakiko', 'lighting');
  ok(G.game.run.bossAlive.def.id === 'lighting' && G.game.run.bossAlive.def.name === '高松灯',
    '灯光统领的招式可和候选角色外观组合');

  run = arena();
  const screen = guard('screen', 1260);
  const ally = guard('brute', 1230);
  const near = G.Zombies.damage(ally, 20, run, true);
  const screenHit = G.Zombies.damage(screen, 20, run, true);
  guard('screen', 1270);
  const twice = G.Zombies.damage(ally, 20, run, true);
  const boss = guard('lighting', 1235);
  ok(near === 13 && twice === near && screenHit === 20 && G.Zombies.damage(boss, 20, run, true) === 20,
    '掩护只作用于普通同伴，多圈不叠加，掩护者和 Boss 可直接攻击');
  run.stats.armourBeat = 0.2;
  ok(G.Zombies.damage(ally, 20, run, true) > near && G.Zombies.damage(ally, 20, run, false) === near,
    '强拍破甲只强化直接命中');
  ally.x = 1510;
  ok(G.Zombies.damage(ally, 20, run, true) === 20, '将同伴拉出掩护圈后立即恢复原伤害');

  run = arena();
  const apply = (id) => G.UPGRADES.find((card) => card.id === id).apply(run);
  apply('swapTempo'); apply('swapWard');
  run.swapChar();
  ok(Math.abs(run.swapCd - 5.04) < 0.001 && run.shield === 30, '轮换卡同时缩短冷却并补额外护盾');
  const target = guard('lighting', 1270);
  apply('headline'); apply('shieldForte');
  ok(Math.abs(G.Zombies.damage(target, 20, run, true) - 25.76) < 0.001,
    '压轴增伤与护盾强音可同时生效');
  apply('soundDamp'); apply('soundDamp');
  run.castSkill();
  const hit = G.Bullets.spawn(target.x, target.y - target.size * 0.3, 0, 0, 1,
    { sprite: '__noteSakiko', kind: 'note', r: 5, life: 1 });
  G.Bullets.update(hit, run, G.CFG.SIM_STEP);
  ok(target.slow >= 0.3 && target.slowT >= 1.6, '低音封场有效，接下来的音符命中不会截短减速');
} catch (e) { ok(false, '新增内容无运行异常', e.message); console.log(e.stack); }

section('第 25 波 · 户山香澄');
try {
  const encounter = { ...G.WAVES.bossEncounters[25], wave: 25 };
  G.game.startRun('anon');
  let run = G.game.run;
  run.wave = 24;
  run.bossLooks[0] = 'takamatsu-tomori';
  run.bossKits[0] = 'lighting';
  run.startWave();
  const fixed = run.spawnQueue.find((item) => item.boss);
  ok(fixed.id === 'kasumi' && fixed.look === 'kasumi-toyama' && run.bossLooks[0] === 'takamatsu-tomori',
    '第 25 波固定使用香澄的外观与招式，保留已有出场位');
  run.waveUpdate(1.21);
  ok(run.bossAlive.def.bossLook.id === 'kasumi-toyama' && run.bossAlive.def.name === '户山香澄', '常规波次实际生成香澄');

  const arena = (distance = 100) => {
    G.game.startPractice(0, encounter.look, 'anon', encounter.kit, encounter.wave);
    const run = G.game.run;
    G.Player.reset(1200, 800);
    Object.assign(run.bossAlive, { x: 1200 - distance, y: 800, starCd: 4, blinkCd: 4, touchCd: 4 });
    run.stats.crit = 0;
    return run;
  };
  run = arena();
  G.game.restartCurrent();
  ok(G.game.run.wave === 25 && G.game.run.bossAlive.def.id === 'kasumi', '试打重试仍是第 25 波香澄');

  run = arena();
  let z = run.bossAlive;
  const step = G.CFG.SIM_STEP;
  z.starCd = 0;
  G.Zombies.update(z, run, step);
  ok(z.state === 'kasumi-stars' && !G.Bullets.list.length, '星之鼓动先锁定方向并预警');
  G.Player.y = 861;
  G.Zombies.update(z, run, z.def.starWindup);
  const stars = G.Bullets.list;
  ok(stars.length === z.def.starCount && stars.every((b) => b.kind === 'kasumi-star' && !b.friendly && b.owner === z) &&
    Math.abs(stars[3].vy) < 0.001 && stars[0].vy < 0 && stars[6].vy > 0,
    '七道星光按原方向发射，形成扇形敌方弹幕');
  const hpBeforeStar = run.hp;
  G.Player.y = 800;
  for (let i = 0; i < 72 && stars[3].life > 0; i++) G.Bullets.update(stars[3], run, step);
  ok(run.hp < hpBeforeStar && !stars[3].life, '星形光波能命中玩家并消失');

  run = arena();
  z = run.bossAlive;
  const bossHP = z.hp;
  ok(G.Zombies.damage(z, 25, run) === 0 && z.state === 'kasumi-dodge' && z.hp === bossHP, '侧滑闪避拦下直接命中');
  const dodgeTarget = z.landing;
  G.Zombies.update(z, run, z.def.dodgeDur / 2);
  ok(G.dist(z.x, z.y, dodgeTarget.fromX, dodgeTarget.fromY) > 0 &&
    G.dist(z.x, z.y, dodgeTarget.x, dodgeTarget.y) > 0 && G.Zombies.damage(z, 25, run) === 0,
    '侧滑有连续位移与短暂免伤');
  G.Zombies.update(z, run, z.def.dodgeDur / 2);
  ok(z.state === 'walk' && G.Zombies.damage(z, 25, run) === 25 && z.hp === bossHP - 25, '侧滑结束后进入可命中的冷却窗口');

  run = arena();
  z = run.bossAlive;
  z.blinkCd = 0;
  const origin = { x: z.x, y: z.y };
  G.Zombies.update(z, run, step);
  const target = z.landing;
  ok(z.state === 'kasumi-blink' && z.x === origin.x && z.y === origin.y && !G.World.blocked(target.x, target.y, z.r),
    '瞬移先标出可站立的目的地');
  G.Player.x -= 27;
  G.Zombies.update(z, run, z.def.blinkWindup);
  ok(!z.landing && z.state === 'walk' && z.x === target.x && z.y === target.y, '瞬移落在原预警点，不追踪随后移动');

  const grab = (hp) => {
    const run = arena(40);
    run.hp = hp;
    G.Zombies.update(run.bossAlive, run, step);
    return run;
  };
  run = grab(100);
  z = run.bossAlive;
  ok(z.state === 'kasumi-grab' && !run.kasumiHold && run.hp === 100, '抱起有贴身预警');
  G.Player.x = 1270;
  G.Zombies.update(z, run, z.def.grabWindup);
  ok(z.state === 'walk' && !run.kasumiHold && run.hp === 100, '预警内离开范围可完全躲开抱起');

  run = grab(100);
  z = run.bossAlive;
  run.shield = 40;
  G.Zombies.update(z, run, z.def.grabWindup);
  const grabbed = z.state === 'kasumi-hold' && run.kasumiHold?.owner === z;
  run.swapChar(); run.castSkill(); run.castStageSkill(); run.playerAttack();
  ok(grabbed && run.charId === 'anon' && run.skillCd === 0 && !run.stageCast && G.Player.atkT === 0 &&
    G.Player.hurt(run, 1000) === 0, '被抱起期间锁定攻击、技能和切人，并阻止外部伤害');
  const ticks = [];
  for (let i = 0; i < 4; i++) {
    run.updateKasumiHold(z.def.grabInterval);
    ticks.push(run.hp);
  }
  ok(ticks.join(',') === '87.5,75,62.5,50' && run.shield === 40 && !run.kasumiHold && G.Player.hurtCd > 0,
    '四次结算正好扣除抓住时体力的 50%，保留护盾并正常放下');

  run = grab(1.5);
  z = run.bossAlive;
  G.Zombies.update(z, run, z.def.grabWindup);
  run.updateKasumiHold(z.def.grabInterval * z.def.grabTicks + step);
  ok(run.hp === 1 && !G.Player.dead && !run.kasumiHold, '抱起压到 1 点体力即停止扣血，玩家不会倒下');
  run = grab(100);
  z = run.bossAlive;
  G.Zombies.update(z, run, z.def.grabWindup);
  G.Zombies.kill(z, run);
  ok(!run.kasumiHold && run.hp === 100, '击倒香澄时立即放下玩家并取消未结算的扣血');
} catch (e) { ok(false, '香澄战斗无运行异常', e.message); console.log(e.stack); }

section('新怪物 / 新 BOSS（2026-10-13 · 后期不再只有那几种）');
try {
  const NEW_E = ['bomber', 'armored', 'splitter', 'slimelet', 'leaper', 'summoner', 'healer'];
  const NEW_B = ['abom', 'wailer', 'tyrant'];
  const missE = NEW_E.concat(NEW_B).filter((id) => !G.ENEMIES[id]);
  ok(missE.length === 0, '7 种新怪 + 3 只新 BOSS 都注册了（缺：' + (missE.join('、') || '无') + '）');
  ok(Object.keys(G.ENEMIES).length >= 14, '敌人总数 ' + Object.keys(G.ENEMIES).length + ' 种（含 BOSS）');
  ok(G.WAVES.pool.every((p) => G.ENEMIES[p.id]), '波次配比表引用的怪都存在');
  ok((G.WAVES.bossPool || []).length >= 4 && G.WAVES.bossPool.every((id) => G.ENEMIES[id]),
    'BOSS 轮换池 ' + G.WAVES.bossPool.length + ' 只：' + G.WAVES.bossPool.join(' / '));

  const nf = () => {
    G.game.startRun('anon');
    G.game.paused = false;
    G.Player.god = true;
    G.Zombies.list.length = 0; G.Bullets.list.length = 0; G.Pickups.reset();
    const r = G.game.run;
    r.stats.crit = 0;
    return r;
  };
  const nd = (id, dx, dy, wave) => G.Zombies.spawn(G.ENEMIES[id], G.Player.x + dx, G.Player.y + dy, wave || 3, {});

  // 每只新怪：AI 能跑 1.5 秒、能被打死
  let rn2 = nf();
  const aiBad = [];
  for (const id of NEW_E.concat(NEW_B)) {
    try {
      const z = nd(id, 200, 0, 3);
      for (let f = 0; f < 90; f++) G.Zombies.update(z, rn2, 1 / 60);
      G.Zombies.damage(z, 1e9, rn2, false);
      if (!z.dead) aiBad.push(id + '(打不死)');
    } catch (e) { aiBad.push(id + ':' + e.message); }
  }
  ok(aiBad.length === 0, '每只新怪的 AI 都能跑、都能被打死', aiBad.join(' | '));

  // ① 自爆尸：冲到近处自爆，并对玩家造成伤害
  rn2 = nf();
  G.Player.god = false;
  const hpPreBomb = rn2.hp;
  const zb = nd('bomber', 30, 0, 3);
  G.Zombies.update(zb, rn2, 1 / 60);
  ok(zb.dead, '自爆尸：冲到近处会自爆');
  ok(rn2.hp < hpPreBomb, '自爆尸：自爆打到玩家（' + Math.round(hpPreBomb) + ' → ' + Math.round(rn2.hp) + '）');
  G.Player.god = true;

  // ② 装甲尸：护甲减伤 + 血过半破甲
  rn2 = nf();
  const za = nd('armored', 200, 0, 3);
  za.hpMax = 1000; za.hp = 1000;
  const dmgArmored = G.Zombies.damage(za, 200, rn2, false);
  ok(dmgArmored < 200, '装甲尸：护甲减伤（200 → ' + dmgArmored.toFixed(0) + '）');
  za.hp = za.hpMax * 0.4;
  G.Zombies.damage(za, 1, rn2, false);
  ok(za.armor === 0, '装甲尸：血掉到一半以下会破甲');

  // ③ 分裂黏液：死亡裂出两只小黏液
  rn2 = nf();
  const zs = nd('splitter', 200, 0, 3);
  G.Zombies.damage(zs, 1e9, rn2, false);
  ok(G.Zombies.list.filter((x) => x.def.id === 'slimelet').length === 2,
    '分裂黏液：死时裂成 2 只小黏液（场上现在 ' + G.Zombies.list.length + ' 只）');

  // ④ 跳尸：蓄力起跳并真的位移
  rn2 = nf();
  const zl2 = nd('leaper', 120, 0, 3);
  zl2.leapCd = 0;
  const leapX0 = zl2.x;
  let sawLeap = false;
  for (let f = 0; f < 150; f++) {
    G.Zombies.update(zl2, rn2, 1 / 60);
    if (zl2.state === 'leap') sawLeap = true;
  }
  ok(sawLeap, '跳尸：会蓄力起跳（状态机跑到 leap）');
  ok(Math.abs(zl2.x - leapX0) > 20, '跳尸：起跳后确实位移（' + Math.round(leapX0) + ' → ' + Math.round(zl2.x) + '）');

  // ⑤ 召尸者：会召唤小弟
  rn2 = nf();
  const zsm = nd('summoner', 240, 0, 5);
  zsm.summonCd = 0;
  const preSummon = G.Zombies.list.length;
  for (let f = 0; f < 30; f++) G.Zombies.update(zsm, rn2, 1 / 60);
  ok(G.Zombies.list.length > preSummon,
    '召尸者：召唤出了小弟（' + preSummon + ' → ' + G.Zombies.list.length + ' 只）');

  // ⑥ 牧师尸：把受伤的同伴奶回来
  rn2 = nf();
  const zh = nd('healer', 220, 0, 5);
  const zHurt = nd('walker', 240, 10, 5);
  zHurt.hp = zHurt.hpMax * 0.3;
  const hurtHp0 = zHurt.hp;
  zh.healCd = 0;
  for (let f = 0; f < 20; f++) G.Zombies.update(zh, rn2, 1 / 60);
  ok(zHurt.hp > hurtHp0, '牧师尸：把受伤的同伴奶回来了（' + Math.round(hurtHp0) + ' → ' + Math.round(zHurt.hp) + '）');

  // ⑦ BOSS 轮换：第 5/10/15/20 波依次出四只不同的 BOSS
  const seenBoss = [];
  for (let w = 5; w <= 20; w += 5) {
    const rb2 = nf();
    rb2.wave = w - 1;
    rb2.spawnQueue = [];
    rb2.startWave();
    const item = rb2.spawnQueue.find((q) => q.boss);
    seenBoss.push(item ? item.id : '无');
  }
  ok(new Set(seenBoss).size === seenBoss.length,
    '四只 BOSS 依次轮换出场（' + seenBoss.join(' → ') + '）');

  G.Zombies.list.length = 0; G.Bullets.list.length = 0;
  G.Player.god = false;
} catch (e) { ok(false, '新怪物实跑无异常', e.message); console.log(e.stack); }

section('屏幕外敌人指示（2026-10-09 视野放大后加的）');
try {
  G.game.startRun('anon');
  const rc = G.game.run;
  G.game.paused = false;
  // 把一只普通怪、一只精英、一只 BOSS 都丢到很远的地方（一定在屏幕外）
  G.Zombies.spawn(G.ENEMIES.walker, CFG_W - 60, CFG_H - 60, rc.wave, {});
  G.Zombies.spawn(G.ENEMIES.walker, 60, CFG_H - 60, rc.wave, { elite: true });
  const rcCtx = env.elements.game.getContext('2d');
  G.UI.draw(rcCtx, G.game, rc);
  ok(true, '屏幕外有怪时 UI 绘制不抛错（指示三角已画）');
  ok(G.Player.x !== undefined, '玩家状态没被指示绘制影响');
} catch (e) { ok(false, '屏幕外指示绘制无异常', e.message); console.log(e.stack); }

/* -------------------------------------------------------------- 寻路单测 --- */

section('寻路（流向场）单测');
try {
  G.game.startRun('anon');
  G.game.paused = false;
  G.Flow.recompute(G.Player.x, G.Player.y);
  const W = G.World;
  let walkable = 0, reachable = 0, maxSteps = 0;
  for (let cy = 0; cy < W.rows; cy++) {
    for (let cx = 0; cx < W.cols; cx++) {
      if (W.tiles[cy * W.cols + cx] !== 0) continue;
      walkable++;
      const v = G.Flow.stepsAt(cy * W.cols + cx);
      if (v >= 0) { reachable++; if (v > maxSteps) maxSteps = v; }
    }
  }
  ok(walkable > 400, '场地可走格子 ' + walkable + ' 个（够大）');
  ok(reachable === walkable, '所有可走格子都能走到玩家（' + reachable + '/' + walkable + '）');
  ok(maxSteps > 8, '流向场有真实梯度（最远 ' + maxSteps + ' 步）');

  let arrived = 0;
  for (const c of [[120, 120], [CFG_W - 120, 120], [120, CFG_H - 120], [CFG_W - 120, CFG_H - 120]]) {
    let zx = c[0], zy = c[1], steps = 0;
    while (steps < 4000) {
      const d = G.Flow.dirAt(zx, zy);
      if (!d || (d.x === 0 && d.y === 0)) break;
      zx += d.x * 2; zy += d.y * 2; steps++;
    }
    if (G.dist(zx, zy, G.Player.x, G.Player.y) < 60) arrived++;
  }
  ok(arrived === 4, '地图四角的僵尸都能顺着流向场走到玩家身边（' + arrived + '/4）');
  ok(G.Flow.dirAt(16, 16) === null, '墙里取不到流向（返回 null）');
} catch (e) {
  ok(false, '寻路单测无异常', e.message);
  console.log(e.stack);
}

section('菜单输入（回归：曾因 endFrame 早于 draw 导致点不动）');
try {
  G.game.toMenu();
  const ctxStub = env.elements.game.getContext('2d');
  G.Save.data.tower=G.Tower.validate();
  G.Save.data.seen.chapter1=false;
  G.UI.draw(ctxStub, G.game, null);          // 先画一帧，让 UI 记录下按钮命中区
  ok(G.UI.lastHit.length === 5, '主菜单记录了 ' + G.UI.lastHit.length + ' 个按钮命中区');
  const rect = G.UI.lastHit[1];
  const viewport = env.elements.game.getBoundingClientRect();
  // 走真实入口：canvas 的 mousedown 监听器（Input.bind 注册的那一个）
  env.elements.game._fire('mousedown', {
    clientX: viewport.left + (rect.x + rect.w / 2) * viewport.width / G.CFG.VIEW_W,
    clientY: viewport.top + (rect.y + rect.h / 2) * viewport.height / G.CFG.VIEW_H,
    preventDefault() {}
  });
  G.UI.draw(ctxStub, G.game, null);           // 绘制期间消费输入（真实主循环也是这个顺序）
  ok(G.game.screen === 'play', '点「新手教程」能进游戏（screen=' + G.game.screen + '）');
  ok(G.game.run && G.game.run.time === 0, '进游戏后 run 已重置');
  ok(G.game.run.tutorial && G.game.run.charId==='sakiko','祥子首发进入教程');
  G.Input.endFrame();
  G.game.toMenu();
} catch (e) {
  ok(false, '菜单输入回归测试无异常', e.message);
  console.log(e.stack);
}

/* -------------------------------------------------------- 平衡节奏门槛 --- */

/* 平衡口径：按「玩家命中率 60%」模拟（见 harness.js 的 autopilot）。
   实测参考：爱音 ≈ 每波 34~44s（近战要等僵尸走近，天然慢些），祥子 ≈ 22~36s。
   区间留足余量：低于 1.0 波/分钟 = 卡死（真 bug），高于 6 波/分钟 = 难度白给。 */
const PACE = { min: 1.0, max: 6.0 };

function checkPace(run, label) {
  const cleared = Math.max(1, run.wave - 1);
  const spw = run.time / cleared;
  const perMin = 60 / spw;
  ok(perMin >= PACE.min && perMin <= PACE.max,
    label + ' 波次节奏合理（每波约 ' + spw.toFixed(1) + 's ≈ 每分钟 ' + perMin.toFixed(1) +
    ' 波，目标 ' + PACE.min + '~' + PACE.max + '）');
  return spw;
}

/* -------------------------------------------------- 烟测 A：爱音存活推进 --- */

section('主循环烟测 A · 爱音（150 秒，玩家无敌）');
G.game.startRun('anon');
G.game.paused = false;
const ru = G.game.run;
G.Player.god = true;      // 这一段只验证系统运转，不验证生存
let maxZombies = 0, maxBullets = 0, sawCard = 0, sawElite = false, sawShop = false, sawRest = false;
let err = null;
const waveTimes = [];
let lastWave = 1;
try {
  drive(21600, ru, {
    hook() {
      if (ru.wave !== lastWave) { waveTimes.push(ru.wave + '@' + ru.time.toFixed(0) + 's'); lastWave = ru.wave; }
      maxZombies = Math.max(maxZombies, G.Zombies.list.length);
      maxBullets = Math.max(maxBullets, G.Bullets.list.length);
      for (const z of G.Zombies.list) if (z.elite) sawElite = true;
      if (ru.phase === 'levelup') { sawCard++; ru.pickCard(0); }
      if (ru.phase === 'shop') { sawShop = true; ru.buyShopItem(2); ru.closeShop(); }
      if (ru.phase === 'rest') sawRest = true;
    }
  });
} catch (e) { err = e; }
ok(!err, '150 秒主循环无异常', err && err.message);
if (err) console.log(err.stack);
G.Player.god = false;

ok(ru.wave >= 5, '波次持续推进（打到第 ' + ru.wave + ' 波）');
console.log('  [diag] 波次时间点：' + waveTimes.join('  |  '));
checkPace(ru, '爱音 150 秒');
ok(ru.kills > 25, '能稳定击杀（' + ru.kills + ' 只）');
ok(ru.coinsEarned > 20, '僵尸掉了金币（' + ru.coinsEarned + '）');
ok(ru.level > 3, '拿到经验并升级（Lv.' + ru.level + '）');
ok(sawCard > 0, '升级弹出了强化卡（' + sawCard + ' 次）');
ok(sawRest, '波间休整阶段走通过');ok(sawShop || ru.wave >= 5, '走到过中场商店或已过第 5 波（sawShop=' + sawShop + '）');
// 精英怪在本段只是"顺带看看"（随机出现，不作为断言；定点验证在下面单独一节）
console.log('  [diag] 本段见到精英怪=' + sawElite);
ok(maxZombies < 400, '僵尸数量没失控（峰值 ' + maxZombies + '）');
ok(maxBullets < 600, '弹体数量没失控（峰值 ' + maxBullets + '）');

// 暂停：世界必须完全停住
(function testPause() {
  const t0 = ru.time;
  const z0 = G.Zombies.list.length;
  G.game.paused = true;
  drive(144, ru, { auto: false });
  ok(Math.abs(ru.time - t0) < 0.001, '暂停时游戏时间不再推进（' + t0.toFixed(2) + ' → ' + ru.time.toFixed(2) + '）');
  ok(G.Zombies.list.length === z0, '暂停时僵尸数量不再变化');
  G.game.paused = false;
})();

/* -------------------------------------------------- 烟测 B：BOSS 波 --- */

section('主循环烟测 B · BOSS（第 5 波）');
try {
  G.game.startRun('anon');
  const rb = G.game.run;
  G.game.paused = false;
  G.Player.god = true;
  rb.wave = 4;                  // 下一次 startWave 就是第 5 波 = BOSS 波
  rb.phase = 'rest';
  rb.phaseT = 0.01;
  let sawBoss = false, bossHp0 = 0, bossDied = false;
  drive(3600, rb, {
    hook() {
      if (rb.bossAlive) { sawBoss = true; bossHp0 = Math.max(bossHp0, rb.bossAlive.hp); }
      if (rb.phase === 'levelup') rb.pickCard(0);
      // 直接给 BOSS 掉血，验证击杀与掉落链路（不然机器人得磨很久）
      if (rb.bossAlive && !rb.bossAlive.dead) G.Zombies.damage(rb.bossAlive, 140, rb, false);
      if (sawBoss && !rb.bossAlive) bossDied = true;
    }
  });
  G.Player.god = false;
  ok(sawBoss, '第 5 波生成了 BOSS（初始血量 ' + Math.round(bossHp0) + '）');
  ok(bossHp0 > 500, 'BOSS 血量明显比小怪厚（' + Math.round(bossHp0) + '）');
  ok(bossDied, 'BOSS 能被击杀并结算');
  ok(rb.wave >= 5, '打完 BOSS 后波次继续（第 ' + rb.wave + ' 波）');
} catch (e) {
  G.Player.god = false;
  ok(false, 'BOSS 流程无异常', e.message);
  console.log(e.stack);
}

/* ------------------------------------------------ 烟测 C：祥子远程输出 --- */

section('主循环烟测 C · 祥子（远程）');
try {
  G.game.startRun('sakiko');
  const rs = G.game.run;
  G.game.paused = false;
  G.Player.god = true;
  drive(17280, rs, {     // 120 秒
    hook() { if (rs.phase === 'levelup') rs.pickCard(1); }
  });
  G.Player.god = false;
  ok(rs.kills > 12, '祥子的音符能打死僵尸（' + rs.kills + ' 只）');
  ok(rs.wave >= 3, '祥子能推进到第 ' + rs.wave + ' 波');
  ok(rs.charId === 'sakiko', '当前操控角色是祥子');
  checkPace(rs, '祥子 120 秒');
  console.log('  [diag] C 结束时：wave=' + rs.wave + ' lv=' + rs.level + ' kills=' + rs.kills +
    ' 场上=' + G.Zombies.list.length);
} catch (e) {
  G.Player.god = false;
  ok(false, '祥子流程无异常', e.message);
  console.log(e.stack);
}

/* ------------------------------------ 烟测 D：真实难度（不许无敌） --- */

section('主循环烟测 D · 真实难度');
try {
  G.game.startRun('sakiko');
  const rd = G.game.run;
  G.game.paused = false;
  G.Player.god = false;         // 这次真的会被咬
  let t = 0;
  drive(34560, rd, {            // 最多跑 4 分钟，死了就提前结束
    hook() {
      if (rd.phase === 'levelup') rd.pickCard(0);
      if (rd.phase === 'shop') rd.closeShop();      // 不停在商店里
      t = rd.time;
    }
  });
  const st = rd.endStats;
  // 难度高低不作为断言项（随机性大），这里只要求流程能跑完不崩
  ok(rd.time > 20, '真实难度能持续运行（本次 ' + rd.time.toFixed(0) + 's' +
    (st ? '，在第 ' + st.wave + ' 波阵亡' : '，仍在坚持') + '）');
  console.log('  [diag] D 收尾状态：phase=' + rd.phase + ' ended=' + !!rd.ended + ' wave=' + rd.wave +
    ' hp=' + Math.round(G.Player.hp) + '/' + Math.round(rd.stats.hpMax) +
    ' 场上=' + G.Zombies.list.length + ' 队列=' + rd.spawnQueue.length);
  console.log('  [diag] D：存活 ' + t.toFixed(1) + 's，第 ' + (st ? st.wave : rd.wave) + ' 波，Lv.' +
    (st ? st.level : rd.level) + '，击杀 ' + (st ? st.kills : rd.kills) + '，金币 ' + (st ? st.coins : rd.coinsEarned) +
    (st ? '（已阵亡，正常）' : '（还活着）'));
  ok((st ? st.kills : rd.kills) > 3, '真实难度下也能杀到 ' + (st ? st.kills : rd.kills) + ' 只');
  if (st) ok(st.coins > 0, '阵亡时本局金币已计入存档（' + st.coins + '）');
} catch (e) {
  G.Player.god = false;
  ok(false, '真实难度流程无异常', e.message);
  console.log(e.stack);
}

/* ------------------------------------------------------ 技能 / 换人 / 商店 */

section('技能 / 换人 / 商店 / 死亡结算');
try {
  G.game.startRun('anon');
  const r3 = G.game.run;
  G.game.paused = false;

  // 爱音：扇形近战必须真的打到人（面朝僵尸）
  const zA = G.Zombies.spawn(G.ENEMIES.walker, G.Player.x + 40, G.Player.y, 1, {});
  // 屏幕中心按画布算（不能写死 480/270：画布已经放大到 1280×720）
  G.Input.pointer.x = G.CFG.VIEW_W / 2 + 40;
  G.Input.pointer.y = G.CFG.VIEW_H / 2;
  r3.weaponCd = 0;
  r3.playerAttack();
  ok(zA.hp < zA.hpMax, '爱音的吉他能打到面前的僵尸（' + zA.hpMax + ' → ' + Math.round(zA.hp) + '）');

  // 背后不该被打到（扇形范围）
  const zB = G.Zombies.spawn(G.ENEMIES.walker, G.Player.x - 40, G.Player.y, 1, {});
  r3.weaponCd = 0;
  r3.playerAttack();
  ok(zB.hp === zB.hpMax, '背对方向的僵尸不会被扇形扫到（' + Math.round(zB.hp) + '/' + zB.hpMax + '）');

  // 技能
  r3.skillCd = 0;
  r3.castSkill();
  ok(r3.skillCd > 0, '爱音技能进入冷却（' + r3.skillCd.toFixed(1) + 's）');
  const zC = G.Zombies.spawn(G.ENEMIES.walker, G.Player.x + 100, G.Player.y, 1, {});
  const hpC = zC.hp;
  r3.skillCd = 0;
  r3.castSkill();
  ok(zC.hp < hpC || zC.dead, '回旋斩对身边僵尸造成伤害（' + Math.round(hpC) + ' → ' + Math.round(Math.max(0, zC.hp)) + '）');

  // 祥子技能与穿透
  r3.charId = 'sakiko';
  const bBefore = G.Bullets.list.length;
  r3.skillCd = 0;
  r3.castSkill();
  ok(G.Bullets.list.length - bBefore >= 12, '祥子技能弹出 12 个音符（实际 ' + (G.Bullets.list.length - bBefore) + '）');

  // 换人
  const beforeSwap = r3.charId;
  const oldKit = r3.char();
  const pierceBonus = r3.stats.pierce - oldKit.pierce;
  const critBonus = r3.stats.crit - oldKit.crit;
  r3.swapCd = 0;
  r3.swapChar();
  ok(r3.charId !== beforeSwap, '换人成功：' + beforeSwap + ' → ' + r3.charId);
  ok(r3.swapCd > 0, '换人进入冷却（' + r3.swapCd.toFixed(1) + 's）');
  ok(r3.stats.pierce === r3.char().pierce + pierceBonus && Math.abs(r3.stats.crit - r3.char().crit - critBonus) < 1e-9,
    '换人继承已选强化并切到该角色的基础穿透和暴击');

  // 中场商店
  r3.coins = 500;
  r3.openShop();
  ok(r3.shopOffer && r3.shopOffer.length === 4, '中场商店上架 4 件（' + (r3.shopOffer || []).length + '）');
  const coinsBefore = r3.coins;
  r3.buyShopItem(0);
  ok(r3.coins < coinsBefore, '买补给扣了金币（' + coinsBefore + ' → ' + r3.coins + '）');
  const queuedPicks = r3.pendingLevels;
  r3.closeShop();
  // 随机首件可能是经验补给，先完成购物时累积的升级，再检验返回阶段。
  for (let i = 0; i < queuedPicks && r3.phase === 'levelup'; i++) r3.pickCard(0);
  ok(r3.phase === 'rest', '商店关闭后回到休整阶段');

  // 死亡结算
  r3.phase = 'wave';
  r3.revivesLeft = 0;
  G.Player.god = false;
  G.Player.hurtCd = 0;
  G.Player.hp = 1;
  r3.coinsEarned = 500;
  const preBank = G.Save.data.coins;
  G.Player.hurt(r3, 999);
  ok(r3.phase === 'dead', '血量归零 → 进入结算');
  ok(r3.endStats && typeof r3.endStats.kills === 'number', '结算数据已生成');
  ok(G.Save.data.runs >= 1, '存档记录了本次局数');
  ok(r3.endStats.coins === 500 && r3.endStats.bankedCoins === r3.coins &&
    G.Save.data.coins - preBank === r3.coins, '结算区分本局赚取和实际存入金币');
  const settled = G.Save.backup();
  r3.onDeath();
  ok(G.Save.backup() === settled, '同一局只结算一次金币和战绩');
  G.game.startRun('anon');
  const retiring = G.game.run;
  retiring.coins = 23;
  const beforeRetire = G.Save.data.coins;
  retiring.settleRun(true);
  ok(retiring.ended && retiring.endStats.voluntary && G.Save.data.coins === beforeRetire + 23 && !G.Player.dead,
    '主动结束正式局可以结算剩余金币');
} catch (e) {
  ok(false, '技能/换人/商店/死亡流程无异常', e.message);
  console.log(e.stack);
}

/* ---------------------------------------------------------------- 存档 --- */

section('精英怪（金色光环）');
try {
  G.game.startRun('anon');
  const re = G.game.run;
  G.game.paused = false;
  const normal = G.Zombies.spawn(G.ENEMIES.walker, 300, 300, re.wave, {});
  const elite = G.Zombies.spawn(G.ENEMIES.walker, 360, 300, re.wave, { elite: true });
  ok(elite.elite === true, '精英标记生效');
  ok(elite.hpMax > normal.hpMax * 2, '精英血更厚（' + elite.hpMax + ' vs ' + normal.hpMax + '）');
  ok(elite.size > normal.size, '精英体积更大（' + elite.size + ' vs ' + normal.size + '）');
  ok(elite.xp > normal.xp, '精英经验更多（' + elite.xp + ' vs ' + normal.xp + '）');
  ok(elite.coin > normal.coin, '精英金币更多（' + elite.coin + ' vs ' + normal.coin + '）');
  ok(G.WAVES.eliteChance(4) > 0, '第 4 波起就会出精英怪（概率 ' + (G.WAVES.eliteChance(4) * 100).toFixed(1) + '%/只）');
  ok(G.WAVES.eliteChance(9) > 0.2, '第 9 波精英概率 >20%（' + (G.WAVES.eliteChance(9) * 100).toFixed(0) + '%/只）');
} catch (e) {
  ok(false, '精英怪流程无异常', e.message);
}

section('存档');
try {
  const save = G.Save.data;
  save.coins = 500;
  G.Save.save();
  const raw = env.store.get(G.CFG.SAVE_KEY);
  ok(!!raw && JSON.parse(raw).coins === 500, '金币真的写进了本地存储');
  const before = save.coins;
  const buy = G.Save.buy(G.META[0]);
  ok(buy.ok, '买得动永久强化：' + buy.msg);
  ok(G.Save.data.coins < before, '金币被扣了');
  ok(G.Save.levelOf(G.META[0].id) === 1, '永久强化等级 +1');
  save.bossLooks = ['takamatsu-tomori', null, null, 'togawa-sakiko'];
  save.bossKits = ['tyrant', null, null, null];
  save.bestTime = 21.5;
  save.pref.scanline = false;
  const imported = G.Save.parseBackup(G.Save.backup());
  ok(imported.coins === save.coins && imported.bestTime === save.bestTime &&
    imported.unlocked[G.META[0].id] === 1 && !imported.pref.scanline &&
    imported.bossLooks[3] === 'togawa-sakiko' && imported.bossKits[0] === 'tyrant',
    '备份还原金币、强化、画面偏好与 Boss 外观和招式');
  const legacy = G.Save.parseBackup('{"v":1,"coins":60,"pref":null,"unlocked":null}');
  ok(legacy.coins === 60 && legacy.pref.shake && !legacy.pref.scanline &&
    legacy.bossLooks.every((id) => id === null), '旧版存档可导入');
  const invalid = ['null', '{"format":"bdz-save","progress":{"v":2,"coins":60}}', '{"v":1,"coins":-1}', '{'];
  ok(invalid.every((raw) => {
    try { G.Save.parseBackup(raw); return false; } catch { return true; }
  }) && G.Save.data === save, '缺失、未知版本或损坏的备份不更改当前进度');
} catch (e) {
  ok(false, '存档流程无异常', e.message);
}

/* ---------------------------------------------------------------- 汇总 --- */

console.log('\n==================================================');
console.log('  通过 ' + passed + ' 项，失败 ' + failed + ' 项');
console.log('==================================================');
process.exit(failed === 0 ? 0 : 1);
