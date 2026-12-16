'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const H = require('./harness');
const G = H.loadGame(H.buildSandbox());
const { Flow, Player, World, Zombies } = G;
const tile = G.CFG.TILE;

function chase([sx, sy], [x, y], radius = 8) {
  Player.reset(x, y);
  Player.god = true;
  Flow.recompute(x, y);
  Zombies.reset();
  const z = Zombies.spawn(G.ENEMIES.walker, sx, sy, 1);
  z.r = radius;
  z.touchCd = 1000;
  z.speed = 47;
  const dt = G.CFG.SIM_STEP;
  const budget = (G.dist(sx, sy, x, y) * 1.85 + 535) / z.speed;
  for (let t = 0; t < budget; t += dt) {
    if (G.dist(z.x, z.y, x, y) < z.r + Player.r + 3) return;
    const previousX = z.x, previousY = z.y;
    Zombies.update(z, G.game.run, dt);
    assert.ok(!World.blocked(z.x, z.y, z.r * 0.7), '保镖碰撞圈走进了墙体');
    assert.ok(G.dist(z.x, z.y, previousX, previousY) <= z.speed * dt + 0.001,
      '正常追击不能瞬移或超速绕墙');
  }
  assert.fail(`从 ${sx},${sy} 到 ${x},${y}，卡在 ${Math.round(z.x)},${Math.round(z.y)}`);
}

test('流向场禁止在后台隔墙端点沿对角线切角', () => {
  Flow.recompute(25.5 * tile, 15.5 * tile);
  const index = 14 * World.cols + 24;
  assert.equal(Flow.stepsAt(index), 2);
  const dir = Flow.dirAt(24.5 * tile, 14.5 * tile);
  assert.ok(Math.abs(dir.x) < 0.001 && dir.y > 0.999);
});

test('四角和分散出生点的最后一名保镖能绕过舞台、隔墙和调音台', () => {
  for (const start of [[80, 80], [2320, 80], [80, 1520], [2320, 1520], [880, 400]]) {
    chase(start, [1200, 800]);
  }
  for (const start of [[1040, 80], [1520, 80], [240, 240], [1200, 1024]]) {
    chase(start, [1200, 1104]);
  }
  chase([880, 400], [816, 496]);
  chase([880, 720], [968, 717]);
  chase([1200, 720], [366, 600]);
  chase([1200, 80], [1200, 636]);
});

test('碰撞半径超过半格时也能绕开后台转角、鼓组和调音台', () => {
  chase([720, 240], [1200, 800], 26);
  chase([880, 240], [1200, 800], 26);
  chase([400, 240], [1200, 1104], 26);
  chase([720, 240], [968, 717], 26);
});

test('调音台另一侧的最后一名保镖能接近玩家，倒地后正常进入休整', () => {
  G.game.startRun('anon');
  const run = G.game.run;
  run.startWave();
  run.spawnQueue.length = 0;
  Player.reset(1200, 1104);
  Player.god = true;
  const z = Zombies.spawn(G.ENEMIES.walker, 1200, 1024, 1);
  z.touchCd = 1000;
  z.speed = 47;
  const dt = G.CFG.SIM_STEP;
  const distance = () => G.dist(z.x, z.y, Player.x, Player.y);
  for (let t = 0; t < 18 && distance() > 22; t += dt) run.update(dt);
  assert.ok(distance() <= 22);
  assert.equal(run.phase, 'wave');
  Zombies.damage(z, z.hp + 1, run, false);
  run.update(dt);
  assert.equal(Zombies.list.length, 0);
  assert.equal(run.phase, 'rest');
});
