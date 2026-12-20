'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),H=require('./harness');
const env=H.buildSandbox(),G=H.loadGame(env);
const {Tower:T,game,Save,Player:P,Zombies:Z,Bullets:B,Instruments:I}=G;
const id=i=>T.kitIds[i];
function enter(i,second='anon'){
  G.Sfx.setEnabled(false);Save.data=Save.defaults();Save.data.tower=T.validate({cleared:8});
  assert.ok(T.start(0,[id(i),second]));
  const r=game.run;
  r.phase='wave';r.wave=2;r.stats.crit=0;r.time=1;
  r.aimWorld=()=>({x:P.x+46,y:P.y});
  return r;
}
function spawn(x=46,y=0,boss=false){
  const def=boss?G.TowerCombat.boss(T.floors[0],25):G.TowerCombat.mob(T.floors[0],0,2);
  const z=Z.spawn(def,P.x+x,P.y+y,2,{});z.hp=z.hpMax=50000;
  return z;
}
function shoot(r){r.weaponCd=0;r.playerAttack();}
function advance(r,n){
  for(let j=0;j<n;j++){
    r.time+=1/120;G.TowerCombat.tick(r,1/120);
    for(const b of B.list.slice())if(b.life>0)B.update(b,r,1/120);
  }
}
test('香澄 · 站桩、补方向、滑步碰撞、Shift 独立、星标叠层和引爆',()=>{
  const r=enter(0),x=P.x,y=P.y,z=spawn();
  const axis=G.Input.axis;
  try{
    shoot(r);advance(r,32);assert.equal(P.x,x);assert.equal(z.stars,1);
    shoot(r);advance(r,5);G.Input.axis=()=>({x:1,y:0,len:1});advance(r,20);
    assert.equal(Math.round(P.x-x),20);assert.equal(P.y,y);assert.equal(z.stars,2);
    assert.equal(P.slideCd,0);assert.equal(P.slideT,0);assert.equal(P.hurtCd,0);
    const hp=z.hp;r.castSkill();assert.ok(z.hp<hp);assert.equal(z.stars,0);
    const tile=G.CFG.TILE;P.x=41*tile-11;P.y=23.5*tile; // 站台上排掩体已向内移一格，给列车让出通道。
    assert.ok(G.World.solidTile(41,23));
    shoot(r);advance(r,20);assert.ok(P.x<=41*tile-P.r);assert.ok(!G.World.blocked(P.x,P.y,P.r));
    assert.equal(P.startSlide(r),true);
  }finally{G.Input.axis=axis;}
});
test('灯 · 群怪施法攒音符，E 多拍只算一次，换人保留，普攻放出并且中途转向',()=>{
  const r=enter(7),g=r.tower.gear;
  r.castSkill();assert.equal(g.notes,0);
  const a=spawn(107,0),b=spawn(-103,0),c=spawn(0,80);
  spawn(320,0);
  r.castStageSkill();assert.equal(g.notes,3);r.updateStageSkill(1.1);assert.equal(g.notes,3);
  r.swapChar();shoot(r);assert.equal(g.notes,3);r.swapCd=0;r.swapChar();
  shoot(r);assert.equal(g.salvo,3);assert.equal(g.notes,0);advance(r,20);
  const notes=B.list.filter(b=>b.kind==='star-note');
  assert.equal(notes.length,3);assert.equal(new Set(notes.map(b=>b.lock)).size,3);
  const n=notes[0],old=n.lock;old.dead=true;advance(r,1);assert.notEqual(n.lock,old);
  advance(r,70);assert.ok([a,b,c].some(z=>z.hp<z.hpMax));
});
test('灯 · 首领给 3 枚，上限 8 枚，无可锁定目标不消耗，重新进场清零',()=>{
  const r=enter(7),g=r.tower.gear,z=spawn(50,0,true);
  r.castSkill();assert.equal(g.notes,3);r.castStageSkill();assert.equal(g.notes,6);
  r.musicScene.energy=100;G.Finale.cast(r);assert.equal(g.notes,8);
  z.dead=true;shoot(r);assert.equal(g.notes,8);assert.equal(g.salvo,0);
  game.restartCurrent();assert.equal(game.run.tower.gear.notes,0);
});
test('爽世 · 漩涡持续牵引，E 锁定漩涡中心，双音命中溅射',()=>{
  const r=enter(1),g=r.tower.gear,z=spawn(49),other=spawn(65,14);
  r.castSkill();const before=other.hp;
  r.aimWorld=()=>({x:P.x-90,y:P.y});
  r.castStageSkill();assert.equal(r.stageCast.x,g.well.x);
  r.aimWorld=()=>({x:z.x,y:z.y});shoot(r);advance(r,25);assert.ok(other.hp<before);
  advance(r,20);assert.ok(z.slow>0);
  advance(r,470);assert.equal(g.well,null);
});
test('乐奈 · 命中返还一次 Q，消耗强化普攻，二次突进恢复原冷却',()=>{
  const r=enter(2),g=r.tower.gear;spawn();
  r.castSkill();assert.ok(g.recast>r.time);assert.ok(g.cut>0);
  shoot(r);assert.equal(g.cut,0);r.time+=.3;r.skillCd=0;
  r.castSkill();assert.equal(g.recast,0);assert.ok(r.skillCd>6);
});
test('乐奈 · 首段连杀立即刷新，多杀只刷新一次，空突仍进冷却',()=>{
  const r=enter(2),g=r.tower.gear;
  const a=spawn(),b=spawn(92);a.hp=b.hp=1;
  r.castSkill();assert.ok(a.dead&&b.dead);assert.equal(r.skillCd,0);
  assert.equal(g.recast,0);assert.ok(g.cut>r.time);
  const c=spawn();c.hp=1;r.castSkill();assert.ok(c.dead);assert.equal(r.skillCd,0);
  r.castSkill();assert.ok(r.skillCd>6);
});
test('乐奈 · 二段击杀清除旧冷却，下一次命中仍可接二段，普攻补刀不刷新',()=>{
  const r=enter(2),g=r.tower.gear;spawn();
  r.castSkill();assert.ok(g.savedCd>r.time);
  r.time+=.25;r.skillCd=Math.max(0,r.skillCd-.25);
  const z=spawn();z.hp=1;r.castSkill();
  assert.ok(z.dead);assert.equal(r.skillCd,0);assert.equal(g.savedCd,0);assert.equal(g.recast,0);
  r.time+=5;I.tick(r,.01);assert.equal(r.skillCd,0);
  spawn();r.castSkill();assert.ok(g.recast>r.time);
  const other=spawn(22);other.hp=1;shoot(r);assert.ok(other.dead);assert.ok(g.recast>r.time);assert.ok(r.skillCd>0);
});
test('立希 · 三拍积满四点，音墙只挡敌弹',()=>{
  const r=enter(3),g=r.tower.gear;spawn();
  for(let i=0;i<3;i++)shoot(r);
  assert.equal(g.drums,4);r.castSkill();assert.equal(g.drums,0);assert.ok(g.wall>r.time);
  const x=P.x,y=P.y-10,enemy=B.spawnEnemy(x,y,1,0,3,null),own=B.spawn(x,y,1,0,3,{});
  I.tick(r,.01);assert.equal(enemy.life,0);assert.ok(own.life>0);
});
test('友希那 · 三层霜印碎冰，范围冻结小怪，首领不定身',()=>{
  const r=enter(4),z=spawn(),other=spawn(51,22),boss=spawn(50,-25,true);
  for(let i=0;i<3;i++){shoot(r);advance(r,18);}
  assert.equal(z.ice,0);assert.ok(z.stunT>0);assert.ok(other.stunT>0);assert.equal(boss.stunT,0);
});
test('心 · 彩球弹跳不回头，狂欢能延长连跳',()=>{
  const r=enter(5),z=spawn(),next=spawn(48,51);
  r.castSkill();shoot(r);advance(r,17);
  const b=B.list.find(b=>b.kind==='carnival');assert.ok(b);assert.equal(b.bounces,2);assert.ok(b.hitList.includes(z));
  assert.equal(b.lock,next);advance(r,20);assert.ok(next.hp<next.hpMax);
});
test('睦 · 花杖种花，Q 铺阵，E 首拍引爆并缠绕',()=>{
  const r=enter(6),g=r.tower.gear,z=spawn();
  shoot(r);assert.equal(g.flowers.length,1);r.castSkill();assert.equal(g.flowers.length,5);
  r.castStageSkill();r.updateStageSkill(.15);
  assert.equal(g.flowers.length,0);assert.ok(z.stunT>0);
});
test('灯 · 飞行期间敌人距离排序变化，仍优先锁定不同目标',()=>{
  const r=enter(7),a=spawn(93,0),b=spawn(0,112),c=spawn(-120,0);
  r.aimWorld=()=>({x:P.x+147,y:P.y});
  r.castSkill();shoot(r);
  I.tick(r,.045);
  a.x=P.x+123;c.x=P.x-84;
  I.tick(r,.06);b.y=P.y+80;I.tick(r,.06);
  const notes=B.list.filter(b=>b.kind==='star-note');
  assert.equal(notes.length,3);
  assert.equal(new Set(notes.map(b=>b.lockId)).size,3);
});
