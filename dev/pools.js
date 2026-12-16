'use strict';
const H=require('./harness');
const test=require('node:test');
const assert=require('node:assert/strict');
const G=H.loadGame(H.buildSandbox());
const {Pools:P,game,Save,Player,Input}=G;
function fresh(){game.toMenu();Save.reset();Input.clear();}

test('100 套预设均不同，每套 120 张不同卡、4 张传说，主副流派核心在组内',()=>{
  assert.equal(P.presets.length,100);
  assert.equal(new Set(P.presets.map(d=>[...d.ids].sort().join(','))).size,100);
  P.presets.forEach((d,i)=>{
    assert.ok(P.validate(d.ids));
    assert.equal(d.ids.length,120);
    assert.equal(d.ids.filter(id=>P.byId.get(id).rarity==='legendary').length,4);
    for(const style of [P.styles[Math.floor(i/10)],P.styles[i%10]]){
      assert.ok(style.core.every(id=>d.ids.includes(id)));
    }
  });
});

test('最少 100 张、随机补足保留已有卡、多存位、坏数据和旧存档',()=>{
  fresh();
  const ids=[...P.fill(['dr','dmg','live_nova'])];
  assert.equal(ids.length,100);
  assert.ok(['dr','dmg','live_nova'].every(k=>ids.includes(k)));
  for(const invalid of [null,ids.slice(1),[...ids,'dr'],[...ids,'unknown']])
    assert.equal(P.saveCustom(0,'坏清单',invalid),false);
  for(let i=0;i<P.slots;i++)assert.ok(P.saveCustom(i,'测试'+i,ids));
  assert.ok(!P.saveCustom(P.slots,'越界',ids));
  assert.ok(P.select('mine2'));
  const copy=Save.parseBackup(Save.backup());
  assert.equal(copy.activePool,'mine2');
  assert.equal(copy.cardPools.length,5);
  assert.equal(copy.cardPools[2].name,'测试2');
  copy.cardPools[2].ids.pop();
  const clean=Save.parseBackup(JSON.stringify(copy));
  assert.equal(clean.activePool,'all');
  assert.equal(clean.cardPools[2],null);
  assert.equal(clean.cardPools[1].ids.length,100);
  assert.equal(Save.parseBackup('{"v":1,"coins":12}').activePool,'all');
  assert.equal(G.Decks.cost(),0);
});

test('逐套实抽，两位角色均不越界、无重复、第五选保底留在卡组内',()=>{
  fresh();
  for(const d of P.presets){
    assert.ok(P.select(d.key));
    for(const id of G.CHAR_ORDER){
      game.startRun(id);
      const r=game.run;
      for(let i=1;i<=10;i++){
        r.pendingLevels=1;
        r.openLevelUp();
        assert.equal(new Set(r.cards).size,3+r.stats.extraCard);
        for(const u of r.cards){
          assert.ok(d.ids.includes(u.id));
          assert.ok(!u.charOnly||u.char===id);
          assert.ok(!u.max||(r.upgradeStacks[u.id]||0)<u.max);
        }
        const pick=i%5===0?r.cards.findIndex(u=>u.rarity==='legendary'):0;
        assert.ok(pick>=0);
        r.pickCard(pick);
      }
    }
  }
});

test('无传说卡组不塞传说，抽空不卡死，练习、连战和计时不继承卡组',()=>{
  fresh();
  const ids=G.UPGRADES.filter(u=>u.max&&u.rarity!=='legendary').slice(0,100).map(u=>u.id);
  assert.ok(P.saveCustom(0,'限量',ids));
  assert.ok(P.select('mine0'));
  assert.ok(G.Decks.rent(0,'anon'));
  const r=game.run;
  r.picks=4;r.pendingLevels=1;r.openLevelUp();
  assert.ok(r.cards.every(u=>ids.includes(u.id)&&u.rarity!=='legendary'));
  for(const id of ids)r.upgradeStacks[id]=P.byId.get(id).max;
  r.openLevelUp();
  assert.equal(r.pendingLevels,0);
  assert.notEqual(r.phase,'levelup');
  game.startPractice(0,null,'anon');assert.equal(r.cardPool,null);
  game.startRelay('anon');assert.equal(r.cardPool,null);
  game.startEncore('anon');assert.equal(r.cardPool,null);
  game.startRun('anon');assert.equal(r.cardPool.ids.size,100);
  assert.ok(P.select('all'));game.restartCurrent();assert.equal(r.cardPool,null);
});

test('两名角色斜下行走不拉伸头脸，松键相差两帧时不闪向正面或侧面',()=>{
  fresh();
  for(const id of G.CHAR_ORDER)for(const side of ['a','d']){
    const views=G.PlayerPixels[id].views;
    const facing=side==='a'?'downLeft':'downRight';
    const mirror=(id==='anon')===(side==='d');
    for(let y=0;y<37;y++){
      const source=mirror?[...views.down[y]].reverse().join(''):views.down[y];
      const strip=row=>row.replace(/^\.+|\.+$/g,'');
      assert.equal(strip(views[facing][y]),strip(source));
    }
    for(const first of [side,'s']){
      game.startRun(id);
      Input.clear();
      Input.keys.s=Input.keys[side]=true;
      const step=()=>{Player.move(game.run,1/60);Player.updateFacing(game.run,1/60);};
      for(let i=0;i<60;i++){
        step();
        if(i<8)continue;
        const pose=Player.pose(game.run);
        assert.equal(pose.facing,facing);
        assert.equal(pose.bodyX,0);
        assert.ok(Math.abs(pose.bodyY)<=0.5);
      }
      Input.keys[first]=false;
      step();step();Input.clear();
      for(let i=0;i<10;i++)step();
      assert.equal(Player.renderFacing,facing);
    }
  }
});
