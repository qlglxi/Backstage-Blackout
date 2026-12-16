'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const H = require('./harness');
const G = H.loadGame(H.buildSandbox());
const player = G.Player;
const dt = G.CFG.SIM_STEP;

function start() {
  G.Input.clear();
  G.game.startRun('anon');
  player.reset(1200, 800);
  const run = G.game.run;
  run.phase = 'wave';
  run.skillCd = 5;
  run.stageSkillCd = 7;
  run.shield = 4;
  Object.assign(G.Input.pointer, run.screenPoint(1200, 720));
  return run;
}

function move(run, count) {
  for (let i = 0; i < count; i++) player.move(run, dt);
}

test('移动优先于准星，滑步方向固定，换人共用冷却', () => {
  const run = start();
  G.Input.keys.d = true;
  assert.equal(player.startSlide(run), true);
  assert.equal(player.slideCd, 2.2);
  G.Input.keys.d = false;
  move(run, 12);
  assert.ok(player.x > 1233 && player.x < 1266);
  assert.equal(player.y, 800);
  move(run, 12);
  assert.ok(Math.abs(player.x - 1266) < 1e-6);
  assert.equal(player.slideT, 0);
  run.swapChar();
  assert.equal(player.startSlide(run), false);
  move(run, 245);
  assert.equal(player.startSlide(run), true);
  move(run, 24);
  assert.ok(player.y < 755 && player.x < 1250);
});

test('按准星滑步遇墙停下，大步长也不会穿过单格墙', () => {
  const run = start();
  const tile = G.CFG.TILE;
  const column = Math.floor(player.x / tile) + 1;
  const row = Math.floor(player.y / tile);
  G.World.tiles[row * G.World.cols + column] = 1;
  Object.assign(G.Input.pointer, run.screenPoint(1400, 800));
  player.startSlide(run);
  player.move(run, 0.2);
  assert.ok(player.x <= column * tile - player.r && player.x > 1200);
  assert.equal(player.y, 800);
});

test('精准滑步只奖励一次，并正确套用三张强化', () => {
  const run = start();
  for (const id of ['slideTempo', 'slideWard', 'slideEncore']) {
    G.UPGRADES.find(card => card.id === id).apply(run);
  }
  const hp = run.hp;
  player.startSlide(run);
  assert.ok(player.slideCd < 2.2);
  const enemy = G.Zombies.spawn(G.ENEMIES.walker, 1205, 800, 1);
  enemy.touchCd = 0;
  G.Zombies.update(enemy, run, dt);
  assert.equal(player.x, 1200);
  player.hurt(run, 200);
  assert.equal(run.hp, hp);
  assert.equal(player.perfectSlides, 1);
  assert.equal(run.skillCd, 4);
  assert.equal(run.stageSkillCd, 5.5);
  assert.equal(run.shield, 12);
  move(run, 25);
  player.hurt(run, 20);
  assert.equal(run.hp, hp - 8);
});

test('后段保护可免伤，精准窗口结束后不会加分', () => {
  const run = start();
  player.startSlide(run);
  move(run, 18);
  player.hurt(run, 300);
  assert.equal(run.hp, run.stats.hpMax);
  assert.equal(player.perfectSlides, 0);
  assert.equal(run.skillCd, 5);
});

test('滑步能躲过贴身抱起，暂停、选卡、被抱及退场时禁用', () => {
  const run = start();
  const boss = G.Zombies.spawn(G.ENEMIES.kasumi, 1165, 800, 25);
  boss.state = 'kasumi-grab';
  boss.stateT = dt;
  player.startSlide(run);
  G.Zombies.update(boss, run, dt);
  assert.equal(run.kasumiHold, null);
  assert.equal(player.perfectSlides, 1);
  player.reset(1200, 800);
  assert.equal(player.perfectSlides, 0);
  G.game.paused = true;
  assert.equal(player.startSlide(run), false);
  G.game.paused = false;
  for (const phase of ['levelup', 'shop', 'dead']) {
    run.phase = phase;
    assert.equal(player.startSlide(run), false);
  }
  run.phase = 'wave';
  run.beginKasumiHold(boss);
  assert.equal(player.startSlide(run), false);
});
