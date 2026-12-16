'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const H = require('./harness');

const G = H.loadGame(H.buildSandbox());
const STEP = G.CFG.SIM_STEP;

function practice(wave, x = 1096, y = 806) {
  const { look, kit } = G.WAVES.bossEncounters[wave];
  G.game.startPractice(0, look, 'anon', kit, wave);
  const run = G.game.run;
  const boss = run.bossAlive;
  G.Player.reset(1200, 806);
  G.Player.god = false;
  Object.assign(boss, { x, y, performanceCd: 0, touchCd: 10 });
  run.stats.dodge = 0;
  return { run, boss };
}

function tick(boss, run, seconds) {
  for (let t = 0; t < seconds; t += STEP) {
    G.Player.hurtCd = Math.max(0, G.Player.hurtCd - STEP);
    G.Zombies.update(boss, run, STEP);
  }
}

test('25–40 波固定角色；45 波读取可编辑的第一出场位', () => {
  const lineup = [[25, 'kasumi', 'kasumi-toyama'], [30, 'tomori', 'takamatsu-tomori'],
    [35, 'rana', 'kaname-rana'], [40, 'yukina', 'yukina-minato'], [45, 'lighting', 'arisa-ichigaya']];
  for (const [wave, kit, look] of lineup) {
    G.game.startRun('sakiko');
    const run = G.game.run;
    run.bossLooks.fill('arisa-ichigaya');
    run.bossKits.fill('lighting');
    run.wave = wave - 1;
    run.startWave();
    assert.equal(run.spawnQueue.find((item) => item.boss).id, kit);
    run.waveUpdate(1.21);
    assert.equal(run.bossAlive.def.bossLook.id, look);
  }
});

test('高松灯固定三枚石子的落点，按顺序触发且能躲开', () => {
  const { run, boss } = practice(30);
  tick(boss, run, STEP);
  const play = boss.performance;
  assert.equal(play.points.length, 3);
  assert.deepEqual({ ...play.points[0] }, { x: 1200, y: 806 });
  const first = run.hp;
  tick(boss, run, 0.38);
  assert.equal(run.hp, first);
  G.Player.x = 1280;
  tick(boss, run, 0.59);
  assert.equal(run.hp, first);
  assert.equal(play.beat, 1);
  Object.assign(G.Player, play.points[1]);
  tick(boss, run, 0.55);
  assert.ok(run.hp < first);
  assert.equal(play.beat, 2);
});

test('要乐奈每段先固定落点，再腾空跃进，三段后结束', () => {
  const { run, boss } = practice(35);
  tick(boss, run, STEP);
  const play = boss.performance;
  const target = play.target;
  assert.ok(!G.World.blocked(target.x, target.y, boss.r));
  const startHP = run.hp;
  const startX = boss.x;
  tick(boss, run, 0.25);
  assert.equal(boss.x, startX);
  G.Player.x += 48;
  tick(boss, run, 0.41);
  assert.ok(boss.bossLift > 0);
  assert.equal(play.target, target);
  Object.assign(G.Player, target);
  tick(boss, run, 0.22);
  assert.ok(run.hp < startHP);
  assert.equal(play.beat, 1);
  assert.notEqual(play.target, target);
  tick(boss, run, 2.05);
  assert.equal(boss.performance, null);
  assert.equal(boss.bossLift, 0);
});

test('凑友希那的首道声环可从缺拍穿过，第二道按新方向扩开', () => {
  const { run, boss } = practice(40);
  const startHP = run.hp;
  tick(boss, run, STEP);
  const play = boss.performance;
  const gap = play.aim + boss.def.performance.gaps[0];
  G.Player.x = play.x + Math.cos(gap) * 92;
  G.Player.y = play.y + Math.sin(gap) * 92;
  tick(boss, run, 1.30);
  assert.equal(run.hp, startHP);
  assert.equal(play.rings.length, 1);
  tick(boss, run, 0.60);
  assert.equal(play.rings.length, 2);
  assert.notEqual(play.rings[0].gap, play.rings[1].gap);
  assert.ok(run.hp < startHP);
  tick(boss, run, 2.90);
  assert.equal(boss.performance, null);
});

test('试打重试保持角色、波次和 Boss，击败后仍独立结算', () => {
  const { run } = practice(35);
  const formalChar = G.game.lastChar;
  G.game.restartCurrent();
  assert.equal(run.wave, 35);
  assert.equal(run.bossAlive.def.id, 'rana');
  assert.equal(G.game.lastChar, formalChar);
  G.Zombies.kill(run.bossAlive, run);
  run.update(STEP);
  assert.ok(run.practiceWon);
});

test('从自定义出场位只选角色招式时匹配默认立绘，也可以换外观', () => {
  assert.equal(G.BossCatalog.definition('tomori', null).bossLook.id, 'takamatsu-tomori');
  assert.equal(G.BossCatalog.definition('rana', 'arisa-ichigaya').bossLook.id, 'arisa-ichigaya');
  assert.equal(G.BossCatalog.definition('lighting', null).bossLook, undefined);
});

test('乐奈猫爪锁定时能击中站桩目标，预警后反向跑出可躲开', () => {
  for (const dodge of [false, true]) {
    const { run, boss } = practice(35);
    const hp = run.hp, move = boss.def.performance;
    tick(boss, run, STEP);
    const target = boss.performance.target;
    assert.ok(G.dist(target.x, target.y, G.Player.x, G.Player.y) <= move.radius);
    tick(boss, run, move.windups[0] - 0.02);
    assert.equal(run.hp, hp);
    if (dodge) {
      const angle = G.angleTo(target.x, target.y, G.Player.x, G.Player.y);
      G.Player.x += 48 * Math.cos(angle);
      G.Player.y += 48 * Math.sin(angle);
    }
    tick(boss, run, move.flight + 0.04);
    assert.equal(run.hp < hp, !dodge);
    assert.ok(G.dist(target.x, target.y, boss.x, boss.y) < 0.01);
  }
});

test('乐奈第二跳能截住直线跑动，亮爪后改变方向可避开', () => {
  for (const reverse of [false, true]) {
    const { run, boss } = practice(35);
    const p = G.Player;
    tick(boss, run, 0.80);
    p.x += 56;
    p.vx = 162;
    tick(boss, run, 0.07);
    const play = boss.performance;
    assert.equal(play.beat, 1);
    assert.ok(play.lead && play.target.x > p.x + 85);
    const x = play.target.x, hp = run.hp;
    assert.match(G.CharacterBosses.status(boss).label, /预判/);
    if (reverse) p.vx *= -1;
    for (let i = 0; i < 80; i++) {
      p.x += p.vx * STEP;
      tick(boss, run, STEP);
      assert.equal(play.target.x, x);
    }
    assert.equal(run.hp, hp);
    tick(boss, run, 0.04);
    assert.equal(run.hp < hp, !reverse);
  }
});

test('乐奈终拍沿前两次落点扫弦，弦外安全，重叠处只判一次', () => {
  for (const where of ['string', 'side', 'overlap', 'slide']) {
    const { run, boss } = practice(35);
    G.Player.god = true;
    tick(boss, run, 0.8);
    G.Player.x += 48;
    G.Player.vx = 162;
    tick(boss, run, 0.15);
    G.Player.x += 160;
    G.Player.vx = 0;
    tick(boss, run, 0.68);
    const play = boss.performance;
    assert.equal(play.strings.length, 2);
    assert.match(G.CharacterBosses.status(boss).label, /终拍扫弦/);
    const { a, b } = play.strings[0];
    const p = G.Player;
    p.reset((a.x + b.x) / 2, (a.y + b.y) / 2);
    p.god = false;
    if (where === 'side') p.y += 55;
    if (where === 'overlap') Object.assign(p, play.target);
    else assert.ok(G.dist(p.x, p.y, play.target.x, play.target.y) > boss.def.performance.radius);
    const hp = run.hp;
    tick(boss, run, 0.82);
    assert.equal(run.hp, hp);
    if (where === 'slide') p.slideT = 0.19;
    const hurt = p.hurt;
    let calls = 0;
    p.hurt = function (...args) { calls++; return hurt.apply(this, args); };
    try { tick(boss, run, 0.09); } finally { p.hurt = hurt; }
    assert.equal(calls, where === 'side' ? 0 : 1);
    assert.equal(run.hp < hp, where === 'string' || where === 'overlap');
    assert.equal(p.perfectSlides, where === 'slide' ? 1 : 0);
    assert.equal(boss.performance, null);
  }
});

test('乐奈在场馆角落找得到可站立的落点', () => {
  const { run, boss } = practice(35, 144, 96);
  G.Player.reset(74, 74);
  assert.equal(G.World.blocked(G.Player.x, G.Player.y, G.Player.r), false);
  tick(boss, run, STEP);
  const point = boss.performance.target;
  assert.equal(G.World.blocked(point.x, point.y, boss.r), false);
  assert.ok(G.dist(point.x, point.y, G.Player.x, G.Player.y) <= boss.def.performance.radius);
});

test('场馆掩体旁能放齐灯的四颗石子，首拍编号避开玩家且圆心不变', () => {
  const { run, boss } = practice(30, 996, 404);
  G.Player.reset(896, 404);
  boss.hp = boss.hpMax / 2;
  tick(boss, run, STEP);
  const { points } = boss.performance;
  assert.equal(points.length, 4);
  for (const point of points) {
    assert.equal(G.World.blocked(point.x, point.y, 10), false);
    assert.ok(G.World.lineClear(G.Player.x, G.Player.y, point.x, point.y));
  }
  const ctx = H.buildSandbox().elements.game.getContext('2d');
  let x = 0, badgeX, circle;
  ctx.translate = (dx) => { x += dx; };
  ctx.fillText = (text, dx) => { if (text === '1') badgeX = x + dx; };
  G.CharacterBosses.drawWarnings(ctx, boss, (_, cx, cy, radius) => {
    circle = [cx, cy, radius];
  });
  assert.deepEqual(circle, [G.Player.x, G.Player.y, boss.def.performance.radius]);
  assert.ok(Math.abs(badgeX - G.Player.x) > G.Player.r + 8);
});

test('乐奈的预警计时包含腾空，落地前不触发接触伤害', () => {
  const { run, boss } = practice(35, 1200, 806);
  boss.touchCd = 0;
  const hp = run.hp;
  tick(boss, run, 0.65);
  assert.ok(boss.bossLift > 0);
  assert.equal(run.hp, hp);
  const ctx = H.buildSandbox().elements.game.getContext('2d');
  let amount;
  G.CharacterBosses.drawWarnings(ctx, boss, (_, x, y, radius, progress) => {
    assert.equal(radius, boss.def.performance.radius);
    amount = progress;
  });
  assert.ok(amount > 0.7 && amount < 0.8);
  tick(boss, run, 0.25);
  assert.ok(run.hp < hp);
});

test('友希那的声环贴身也有判定，每拍只命中一次；拍号按发射时刻更新', () => {
  const { run, boss } = practice(40), hp = run.hp;
  tick(boss, run, STEP);
  const play = boss.performance;
  G.Player.reset(play.x - 6, play.y);
  tick(boss, run, 0.74);
  assert.equal(run.hp, hp);
  tick(boss, run, 0.13);
  assert.equal(play.rings.length, 1);
  assert.match(G.CharacterBosses.status(boss).label, /1\/4/);
  assert.ok(run.hp < hp);
  const afterHit = run.hp;
  G.Player.hurtCd = 0;
  G.Player.x = play.x - 39;
  tick(boss, run, 0.24);
  assert.equal(run.hp, afterHit);
});

test('友希那加演首拍的缺口镜像翻转，沿金色方向可以安全穿过', () => {
  const { run, boss } = practice(40);
  boss.hp = boss.hpMax * 0.4;
  const hp = run.hp;
  tick(boss, run, STEP);
  const play = boss.performance;
  const gap = play.aim - boss.def.performance.gaps[0];
  G.Player.x = play.x + Math.cos(gap) * 48;
  G.Player.y = play.y + Math.sin(gap) * 48;
  tick(boss, run, 1.18);
  assert.equal(play.rings[0].gap, gap);
  assert.equal(run.hp, hp);
  tick(boss, run, 0.2);
  assert.match(G.CharacterBosses.status(boss).label, /2\/5/);
});

test('三场半血加演在下次起手生效，原始拍数不会被污染', () => {
  const ctx = H.buildSandbox().elements.game.getContext('2d');
  for (const [wave, normal, encore] of [[30, 3, 4], [35, 3, 4], [40, 4, 5]]) {
    const { run, boss } = practice(wave);
    tick(boss, run, STEP);
    boss.hp = boss.hpMax / 2;
    assert.ok(G.CharacterBosses.status(boss).label.endsWith('/' + normal));
    G.Player.god = true;
    const play = boss.performance;
    for (let i = 0; i < 900 && boss.performance; i++) {
      G.Zombies.drawWarnings(ctx);
      tick(boss, run, STEP);
    }
    assert.equal(play.beat, normal);
    assert.equal(boss.performance, null);
    G.Player.reset(1200, 806);
    Object.assign(boss, { x: 1096, y: 806, performanceCd: 0 });
    tick(boss, run, STEP);
    const repeat = boss.performance;
    assert.match(G.CharacterBosses.status(boss).label, /加演/);
    assert.ok(G.CharacterBosses.status(boss).label.endsWith('/' + encore));
    for (let i = 0; i < 900 && boss.performance; i++) {
      G.Zombies.drawWarnings(ctx);
      tick(boss, run, STEP);
    }
    assert.equal(repeat.beat, encore);
    assert.equal(boss.performance, null);
    const fresh = practice(wave);
    tick(fresh.boss, fresh.run, STEP);
    assert.ok(G.CharacterBosses.status(fresh.boss).label.endsWith('/' + normal));
  }
});
