'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const H = require('./harness');
const G = H.loadGame(H.buildSandbox());

test('图鉴有 312 张升级卡、8 项永久强化和 10 件补给，编号、升级卡名和描述无重复', () => {
  const all = [...G.UPGRADES, ...G.META, ...G.SHOP.items];
  assert.deepEqual([G.UPGRADES.length,G.META.length,G.SHOP.items.length], [312,8,10]);
  for (const k of ['name','desc']) assert.equal(new Set(G.UPGRADES.map(u => u[k])).size, 312);
  assert.equal(new Set(all.map(item => item.id)).size, all.length);
  assert.ok(all.every(item => item.name && item.desc && item.apply));
  for (const [key, count] of Object.entries({common:100, rare:151, epic:49, legendary:12})) {
    assert.equal(G.UPGRADES.filter(item => item.rarity === key).length, count);
  }
});

test('购买补给只改当次商店，图鉴和下次商店保持原始数据', () => {
  G.game.startRun('anon');
  const run = G.game.run;
  G.SHOP.restock(run);
  run.coins = 500;
  run.buyShopItem(0);
  assert.ok(run.shopOffer[0].sold);
  assert.ok(G.SHOP.items.every(x => !x.sold));
  G.SHOP.restock(run);
  assert.ok(run.shopOffer.every(x => !x.sold));
});

test('协奏计入舞台护盾，多个来源叠加后最多缩短 30% 普攻间隔', () => {
  G.game.startRun('anon');
  const run = G.game.run;
  const give = id => { run.pendingLevels = 1; run.applyUpgrade(G.UPGRADES.find(u => u.id === id)); };
  const check = factor => {
    run.weaponCd = 0;
    run.playerAttack();
    assert.ok(Math.abs(run.weaponCd / run.char().cd - factor) < 1e-8);
  };
  give('ensemble');
  check(1);
  give('harmony');
  check(0.94);
  give('harmony');
  check(0.88);
  give('aura');
  give('ensemble');
  check(0.7);
});
