'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const harness = require('./harness');
const env = harness.buildSandbox();
const G = harness.loadGame(env);
const step = G.CFG.SIM_STEP;

function start() {
  G.game.startEncore('anon');
  return G.game.run;
}

test('主菜单可进入返场，独立属性且重试不污染正式出战角色', () => {
  G.game.startRun('sakiko');
  G.Save.data.unlocked.m_lv = 2;
  const run = start();
  assert.equal(run.level, 1);
  assert.equal(run.phase, 'wave');
  assert.equal(run.encore.score, 0);
  run.swapChar();
  G.game.restartCurrent();
  assert.equal(G.game.run.charId, 'anon');
  assert.equal(G.game.lastChar, 'sakiko');
  assert.equal(G.game.run.time, 0);
});

test('追光可走达，停留才累计进度，每圈只计分一次，下一圈会换位', () => {
  const run = start();
  const e = run.encore;
  const spot = e.spot;
  assert.equal(G.World.blocked(spot.x, spot.y, G.Player.r), false);
  assert.ok(G.World.lineClear(G.Player.x, G.Player.y, spot.x, spot.y));
  for (let i = 0; i < 80; i++) run.update(step);
  assert.equal(e.spots, 0);
  G.Player.x = spot.x;
  G.Player.y = spot.y;
  for (let i = 0; i < 180; i++) run.update(step);
  assert.equal(e.spots, 1);
  assert.ok(e.score >= 300 && run.shield > 0);
  const scored = e.score;
  for (let i = 0; i < 60; i++) run.update(step);
  assert.equal(e.score, scored);
  run.time = 12;
  run.update(step);
  assert.notEqual(e.spot, spot);
});

test('击倒延续连击，超时重置，敌人奖金和追光分开累计', () => {
  const run = start();
  const enemy = () => G.Zombies.spawn(G.ENEMIES.walker, 1130, 800, 1);
  G.Zombies.kill(enemy(), run);
  const first = run.encore.score;
  G.Zombies.kill(enemy(), run);
  assert.ok(first > 0 && run.encore.score > 2 * first);
  assert.equal(run.encore.bestCombo, 2);
  run.time += 7;
  G.Zombies.kill(enemy(), run);
  assert.equal(run.encore.combo, 1);
  assert.equal(G.Pickups.coins.length, 0);
});

test('三段实跑到 180 秒，升级时冻结，终场收尾只记一次独立成绩', () => {
  const run = start();
  const saved = G.Save.data;
  const before = [saved.coins, saved.totalKills, saved.runs, saved.bestWave];
  const tracks = new Set();
  let bossSeen = false;
  G.Player.god = true;
  for (let n = 0; n < 22000 && !run.ended; n++) {
    if (run.phase === 'levelup') run.pickCard(0);
    run.update(step);
    tracks.add(run.encore.track);
    if (run.bossAlive) bossSeen = true;
    if (n % 90 === 0 && G.Zombies.list.length) G.Zombies.kill(G.Zombies.list[0], run);
  }
  assert.equal(tracks.size, 3);
  assert.ok(bossSeen);
  assert.equal(run.phase, 'dead');
  assert.equal(run.time, 180);
  assert.equal(run.encore.result.cleared, true);
  const record = saved.encoreBest;
  assert.equal(record, run.encore.score);
  assert.ok(record > 0);
  run.settleRun(true);
  assert.deepEqual([saved.coins, saved.totalKills, saved.runs, saved.bestWave], before);
  assert.equal(G.Save.parseBackup(G.Save.backup()).encoreBest, record);
  assert.equal(G.Save.parseBackup('{"v":1,"coins":5}').encoreBest, 0);
});

test('提前收场和失败保留原纪录，退出后恢复正式波次', () => {
  const run = start();
  const record = G.Save.data.encoreBest;
  run.settleRun(true);
  assert.equal(run.encore.result.voluntary, true);
  G.game.restartCurrent();
  G.Player.hurt(run, 9999);
  assert.equal(run.encore.result.cleared, false);
  assert.equal(G.Save.data.encoreBest, record);
  G.game.startRun('anon');
  assert.equal(run.encore, null);
  assert.equal(run.phase, 'intro');
});
