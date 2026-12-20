'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),H=require('./harness');
const env=H.buildSandbox(),G=H.loadGame(env);
const {Tower:T,game,Save,Player:P,Zombies:Z,Bullets:B,Instruments:I,Signature:S}=G;
const id=i=>i===8?'anon':i===9?'sakiko':T.kitIds[i];
function start(i,levels=[1,1,1,1]){
  Save.data=Save.defaults();Save.data.tower=T.validate({cleared:8});G.Sfx.setEnabled(false);
  assert.ok(T.start(0,[id(i),i===8?'sakiko':'anon'],i+1));
  const r=game.run;
  r.time=1;r.wave=3;r.phase='wave';r.stats.crit=0;
  r.aimWorld=()=>({x:P.x+40,y:P.y});
  levels.forEach((n,k)=>{if(n)r.upgradeStacks['star_'+i+'_'+k]=n;});
  return r;
}
function spawn(x=42,y=0){
  const z=Z.spawn(G.TowerCombat.mob(T.floors[0],0,3),P.x+x,P.y+y,3,{});
  z.hp=z.hpMax=50000;return z;
}
function shoot(r){r.weaponCd=0;r.playerAttack();}
test('十组四十张专属卡，独立编号、队伍过滤、专属轮换、满级跳过、旧档继承',()=>{
  assert.equal(T.extras.length,40);assert.equal(new Set(T.extras.map(c=>c.name)).size,40);
  for(let i=0;i<10;i++){
    const r=start(i,[]),deck=T.decks()[i+1];
    assert.equal(deck.hero,id(i));assert.equal(deck.picks.length,4);
    assert.ok(deck.ids.every(k=>T.byId.has(k)));
    const names=new Set();
    for(let p=0;p<8;p+=2){
      r.picks=p;r.openLevelUp();assert.equal(r.cards[0].star,id(i));
      assert.ok(r.cards.every(c=>!c.star||r.tower.team.includes(c.star)));
      names.add(r.cards[0].name);
    }
    assert.equal(names.size,4);
    for(const u of deck.picks)r.upgradeStacks[u.id]=u.max;
    r.openLevelUp();assert.ok(r.cards.every(c=>c.star!==id(i)));
  }
  const save=T.validate({cleared:1,kept:[{},{star_0_0:3,star_0_1:2,star_0_2:1}]});
  Save.data.tower=save;Save.data=Save.parseBackup(Save.backup());
  assert.equal(T.inheritance(1).star_0_0,3);assert.equal(T.inheritance(1).star_0_2,1);
  game.startRun('anon');const r=game.run;spawn();for(let j=0;j<4;j++)shoot(r);
  assert.equal(r.tower,null);assert.ok(!B.list.some(b=>b.kind==='chord-blade'));
});
test('爱音 · 每次挥弦只攒一枚，下一次攻击消耗，扇形弹道扫弹，Q 和滑步补片',()=>{
  const r=start(8),g=r.tower.gear;
  for(const z of [spawn(),spawn(52,11)])z.def.knockResist=1;
  for(let j=0;j<3;j++)shoot(r);
  assert.equal(g.picks,3);assert.equal(B.list.length,0);
  shoot(r);assert.equal(g.picks,1);assert.equal(B.list.length,2);
  const e=B.spawnEnemy(P.x+7,P.y-10,0,0,1,null);B.update(B.list[0],r,.005);
  assert.equal(e.life,0);r.castSkill();assert.equal(g.picks,2);
  assert.ok(P.startSlide(r));P.move(r,.21);assert.equal(g.picks,3);
  r.swapChar();assert.equal(g.picks,3);
});
test('祥子 · 双键、额外容量、无目标保留、E 驻场，Q 消耗，每发带穿透',()=>{
  const r=start(9),g=r.tower.gear;
  for(let j=0;j<3;j++)shoot(r);
  assert.equal(g.keys.length,4);shoot(r);assert.equal(g.keys.length,4);
  r.castSkill();assert.equal(g.keys.length,4);spawn();B.reset();
  r.castStageSkill();assert.equal(g.keys.length,4);
  assert.equal(B.list.length,4);assert.ok(B.list.every(b=>b.pierce===1&&b.kind==='key-echo'));
  r.skillCd=0;r.castSkill();assert.equal(g.keys.length,0);
  const normal=start(9,[]);spawn();shoot(normal);normal.castStageSkill();assert.equal(normal.tower.gear.keys.length,0);
});
test('香澄 · 双星、星标上限、引爆留星、滑步返还',()=>{
  const r=start(0),z=spawn();
  I.impact(r,z,0,0,true);assert.equal(z.stars,2);
  for(let j=0;j<8;j++)I.impact(r,z,0,2);assert.equal(z.stars,7);
  r.castSkill();assert.equal(z.stars,1);P.slideCd=1;
  r.tower.gear.step={axis:{x:1,y:0},life:.13,range:20};I.tick(r,.14);
  assert.equal(P.slideCd,.88);
});
test('爽世 · E 独立开井、半径、持续时间及吞弹',()=>{
  const r=start(1);r.castStageSkill();const g=r.tower.gear;
  assert.equal(g.well.end,6);const z=spawn(-44),b=B.spawnEnemy(g.well.x,g.well.y,1,0,2,null);
  r.time+=.3;I.tick(r,.3);assert.equal(b.life,0);assert.ok(z.slow>0);
});
test('乐奈 · 二次突进窗口、滑步重置、两次强化扫弦、叶片返还',()=>{
  const r=start(2);spawn();P.slideCd=1;r.castSkill();const g=r.tower.gear;
  assert.equal(g.recast,5);assert.equal(P.slideCd,0);assert.ok(I.charge(r,r.char()));assert.ok(I.charge(r,r.char()));assert.ok(!I.charge(r,r.char()));
  r.castStageSkill();r.updateStageSkill(.2);const saved=g.savedCd;
  for(const b of B.list)I.bulletHit(r,b,spawn());
  assert.ok(Math.abs(saved-g.savedCd-.9)<1e-6);
});
test('立希 · 五鼓点、外圈拦截、反射和每三发回充',()=>{
  const r=start(3),g=r.tower.gear;spawn();
  for(let k=0;k<5;k++)shoot(r);assert.equal(g.drums,5);
  r.castSkill();for(let k=0;k<3;k++)B.spawnEnemy(P.x+50,P.y-10,0,0,5,null);
  I.tick(r,.01);assert.equal(g.drums,1);assert.equal(B.list.filter(b=>b.kind==='return').length,3);
});
test('友希那 · 冰晶穿透、霜印延长、碎冰扩散与传霜',()=>{
  const r=start(4),z=spawn(20),other=spawn(75);
  r.castSkill();assert.ok(B.list.every(b=>b.pierce===99));
  for(let j=0;j<3;j++)I.impact(r,z,4,0);
  assert.equal(z.iceEnd,7);assert.equal(other.ice,1);assert.ok(other.stunT>0);
});
test('心 · 多跳、扩距、落地礼花、每拍首次弹跳续时',()=>{
  const r=start(5),g=r.tower.gear,z=spawn(-69),next=spawn(84),near=spawn(84,15);
  shoot(r);assert.equal(B.list[0].bounces,2);B.reset();r.castSkill();r.castStageSkill();r.updateStageSkill(.2);
  const [b,c]=B.list,end=g.encore;
  for(const shot of [b,c]){shot.hitList=[z];I.bulletHit(r,shot,z);}
  assert.equal(g.encore,end+.5);
  const last=B.list.at(-1);assert.equal(last.lock,next);assert.equal(last.bounces,0);
  I.bulletHit(r,last,next);assert.ok(near.hp<near.hpMax);
});
test('睦 · 八枚花种、荆棘减速、扩大范围、首拍复种',()=>{
  const r=start(6),g=r.tower.gear;
  for(let i=0;i<8;i++)I.impact(r,spawn(-84+i*24),6,0);
  const z=spawn(0,54);assert.equal(g.flowers.length,8);I.tick(r,.01);assert.ok(Z.list[0].slow>0);
  r.castStageSkill();r.updateStageSkill(.2);assert.equal(g.flowers.length,8);assert.ok(z.stunT>0);
});
test('灯 · 扩容、远处收音、保留尾声与终演立即发射',()=>{
  const r=start(7),g=r.tower.gear;
  spawn(188,0);r.castSkill();assert.equal(g.notes,1);
  for(let k=0;k<10;k++)spawn(42,k*2);
  r.castStageSkill();assert.equal(g.notes,10);
  shoot(r);assert.equal(g.notes,2);assert.equal(g.salvo,10);
  g.salvo=0;r.musicScene.energy=100;G.Finale.cast(r);
  assert.equal(g.notes,0);assert.ok(g.salvo>0);
});
