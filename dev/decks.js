'use strict';
const H=require('./harness');
const test=require('node:test');
const assert=require('node:assert/strict');
const G=H.loadGame(H.buildSandbox());
const {Decks,game,Save}=G;
const custom=['live_stereo','dmg','swapTempo'];
function fresh(){game.toMenu();Save.reset();}

test('六套预设均含一张传说和两张辅助，首租免费，重开不续租',()=>{
  assert.equal(Decks.presets.length,6);
  Decks.presets.forEach((d,index)=>{
    fresh();
    assert.ok(Decks.validate(d.ids));
    assert.ok(Decks.rent(index,'anon'));
    const r=game.run;
    assert.equal(r.picks,0);
    assert.equal(r.level,1);
    assert.equal(r.pendingLevels,0);
    assert.equal(r.rental.fee,0);
    assert.equal(Save.data.coins,0);
    for(const id of d.ids)assert.equal(r.upgradeStacks[id],1);
    assert.ok(!Decks.rent(index,'anon'));
    game.restartCurrent();
    assert.equal(r.rental,null);
    assert.equal(Object.keys(r.upgradeStacks).length,0);
    assert.equal(Decks.cost(),60);
  });
});

test('不合法的选择、余额不足和重复点击均不扣款，租金只扣一次',()=>{
  fresh();
  for(const draft of [[],null,['dmg','dr','burn'],['live_stereo','live_nova','speed'],
    ['live_stereo','heal','speed'],['live_stereo','dmg','dmg'],['live_stereo','unknown','dmg']]){
    assert.equal(Decks.rent(6,'anon',draft),false);
    assert.equal(Decks.cost(),0);
  }
  assert.ok(Decks.rent(6,'sakiko',custom));
  assert.equal(game.run.charId,'sakiko');
  game.toMenu();Save.data.coins=59;
  assert.ok(!Decks.rent(0,'anon'));assert.equal(Save.data.coins,59);
  Save.data.coins=180;
  assert.ok(Decks.rent(0,'anon'));assert.ok(!Decks.rent(0,'anon'));
  assert.equal(Save.data.coins,120);
  game.toMenu();game.startEncore('anon');
  assert.equal(game.run.rental,null);
  assert.equal(Save.data.coins,120);
});

test('卡组备份能保留首租记录，兼容旧版并剔除坏清单',()=>{
  fresh();Decks.rent(6,'sakiko',custom);
  const saved=Save.parseBackup(Save.backup());
  assert.equal(saved.seen.deckTrial,true);
  assert.deepEqual([...saved.customDeck],custom);
  const old=Save.parseBackup('{"v":1,"coins":30}');
  assert.equal(old.customDeck.length,0);assert.equal(old.coins,30);
  saved.customDeck[1]='not-in-game';
  assert.equal(Save.parseBackup(JSON.stringify(saved)).customDeck.length,0);
});

test('第五次保底排除已租或已选传说，全部集齐后仍可抽满所有候选位',()=>{
  fresh();Decks.rent(0,'anon');
  const r=game.run;
  const legends=G.UPGRADES.filter(u=>u.rarity==='legendary');
  assert.equal(legends.length,12);
  for(let n=1;n<=55;n++){
    r.pendingLevels=1;r.openLevelUp();
    for(const u of r.cards)if(u.rarity==='legendary')assert.ok(!r.upgradeStacks[u.id]);
    const pick=n%5===0?r.cards.findIndex(u=>u.rarity==='legendary'):0;
    assert.ok(pick>=0);r.pickCard(pick);
  }
  assert.ok(legends.every(u=>r.upgradeStacks[u.id]===1));
  r.picks=59;r.openLevelUp();
  assert.equal(r.cards.length,3+r.stats.extraCard);
  assert.ok(!r.cards.some(u=>u.rarity==='legendary'));
});

test('持续攻击时逆向走位不在两次普攻间翻脸，松开后恢复移动朝向',()=>{
  fresh();
  for(const id of G.CHAR_ORDER){
    game.startRun(id);
    const r=game.run;
    const aim=r.aimWorld;
    r.aimWorld=()=>({x:G.Player.x+90,y:G.Player.y});
    G.Input.pointer.down=true;G.Input.keys.a=true;
    for(let i=0;i<100;i++){
      G.Player.move(r,G.CFG.SIM_STEP);G.Player.updateFacing(r,G.CFG.SIM_STEP);
      if(i>10)assert.equal(G.Player.renderFacing,'right');
    }
    G.Input.pointer.down=false;
    for(let i=0;i<30;i++){
      G.Player.move(r,G.CFG.SIM_STEP);G.Player.updateFacing(r,G.CFG.SIM_STEP);
    }
    assert.equal(G.Player.renderFacing,'left');
    r.aimWorld=aim;G.Input.clear();
  }
});
