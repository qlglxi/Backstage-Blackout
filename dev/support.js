'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),H=require('./harness');
const env=H.buildSandbox(),G=H.loadGame(env);
const {Tower:T,game,Save,Player:P,Zombies:Z,Bullets:B,Support:S}=G;
const id=i=>i===8?'anon':i===9?'sakiko':T.kitIds[i];
function reset(n=8){Save.data=Save.defaults();Save.data.tower=T.validate({cleared:n});G.Sfx.setEnabled(false);}
function start(i,floor=0){
  reset();
  const pair=i===8?['sakiko',id(0)]:i===9?['anon',id(0)]:['anon','sakiko'];
  assert.ok(T.start(floor,pair,0,id(i)));
  const r=game.run;r.wave=1;r.phase='wave';r.shield=0;P.god=false;P.slideT=P.hurtCd=0;
  r.aimWorld=()=>({x:P.x+40,y:P.y});
  return r;
}
function mob(x=40,boss=false){
  const f=T.floors[0];return Z.spawn(boss?G.TowerCombat.boss(f,25):G.TowerCombat.mob(f,0,1),P.x+x,P.y,1,{});
}
function combo(r){for(let j=0;j<3;j++){r.weaponCd=0;r.playerAttack();}}
test('旧档、空位和未招募角色，主控不能重复当后排，存档与重试保留选择',()=>{
  reset(0);const pair=['anon','sakiko'];
  assert.equal(T.validate({reserve:id(0)}).reserve,null);
  assert.equal(T.validate({cleared:8,reserve:'anon'}).reserve,null);
  assert.equal(T.validate({cleared:8,reserve:'unknown'}).reserve,null);
  assert.ok(!T.start(0,pair,0,id(0)));assert.ok(T.start(0,pair));
  assert.equal(game.run.tower.support,null);assert.ok(!S.cast(game.run));
  reset(1);assert.ok(!T.start(1,pair,0,'anon'));assert.ok(!T.start(1,pair,1,id(0)));
  assert.ok(T.start(1,pair,0,id(0)));
  Save.data=Save.parseBackup(Save.backup());assert.equal(T.progress().reserve,id(0));
  const r=game.run;r.phase='wave';assert.ok(S.cast(r));assert.ok(T.restart(r));
  assert.equal(game.run.tower.support.id,id(0));assert.equal(game.run.tower.support.cd,0);
  game.startRun('anon');assert.equal(game.run.tower,null);assert.ok(!S.cast(game.run));
});
test('720 种有序三人组合只在双主控间切换，专属卡不含后排',()=>{
  reset();let count=0;
  for(const a of T.roster)for(const b of T.roster)for(const c of T.roster){
    if(new Set([a,b,c]).size!==3)continue;
    assert.ok(T.start(0,[a,b],0,c));const r=game.run;
    assert.equal(r.tower.support.id,c);assert.equal(r.charId,a);r.swapChar();assert.equal(r.charId,b);
    r.swapCd=0;r.swapChar();assert.equal(r.charId,a);
    const cards=T.cards(r).filter(u=>u.star);
    assert.equal(cards.length,8);assert.ok(cards.every(u=>u.star!==c));count++;
  }
  assert.equal(count,720);
});
test('十种支援独立计时，暂停、选卡、死亡、连斩时不能施放，不耗 R，不创建额外角色',()=>{
  const names=new Set(),passives=new Set(),ctx=env.sandbox.document.createElement('canvas').getContext('2d');
  for(let i=0;i<10;i++){
    const r=start(i),s=r.tower.support;names.add(s.kit.name);passives.add(s.kit.passive);
    r.hp-=35;r.skillCd=4;r.musicScene.energy=75;mob();const a=r.charId;
    game.paused=true;assert.ok(!S.cast(r));game.paused=false;
    for(const phase of ['intro','rest','levelup','shop','dead']){r.phase=phase;assert.ok(!S.cast(r));}
    r.phase='wave';r.finale={blink:true};assert.ok(!S.cast(r));r.finale=null;
    assert.ok(S.cast(r));assert.ok(!S.cast(r));assert.equal(r.musicScene.energy,75);
    assert.equal(r.charId,a);assert.equal(Z.list.length,1);assert.equal(B.list.length,0);r.draw(ctx);
    r.swapChar();assert.equal(s.cd,s.kit.cd);S.tick(r,s.kit.cd);assert.equal(s.cd,0);assert.equal(s.left,0);
  }
  assert.equal(names.size,10);assert.equal(passives.size,10);
});
test('爱音换人刷新滑步，绯弦护奏只清除范围内的敌弹并跟随主控',()=>{
  const r=start(8);P.slideCd=2;r.swapChar();assert.equal(P.slideCd,0);
  const e=B.spawnEnemy(P.x+44,P.y,0,0,1,null),far=B.spawnEnemy(P.x-90,P.y,0,0,1,null),own=B.spawn(P.x,P.y,0,0,1,{});
  S.cast(r);assert.equal(e.life,0);assert.ok(far.life>0&&own.life>0);P.x-=40;S.tick(r,.1);assert.equal(far.life,0);
});
test('祥子 Q、E 交替减冷却，返场不打断当前演奏',()=>{
  const r=start(9);r.stageSkillCd=5;r.castSkill();assert.equal(r.stageSkillCd,4);
  const before=r.skillCd;r.stageSkillCd=0;r.castStageSkill();assert.equal(r.skillCd,before-1);
  const cast=r.stageCast;S.cast(r);assert.equal(r.stageSkillCd+r.skillCd,0);assert.equal(r.stageCast,cast);
});
test('香澄第三拍返还滑步冷却，T 刷新换人并加快出手',()=>{
  const r=start(0);P.slideCd=2;combo(r);assert.equal(P.slideCd,1.5);const cd=r.weaponCd;
  r.swapCd=4;S.cast(r);assert.equal(r.swapCd,0);r.weaponCd=0;r.playerAttack();assert.ok(Math.abs(r.weaponCd-cd*.75)<1e-5);
});
test('爽世击倒回复、水庭牵引与五次治疗',()=>{
  const r=start(1);r.hp=30;for(let i=0;i<3;i++)Z.kill(mob(),r);
  assert.equal(r.hp,33);const z=mob(74),x=z.x;S.cast(r);for(let k=0;k<610;k++)S.tick(r,1/120);
  assert.equal(r.hp,58);assert.ok(z.x<x);
});
test('乐奈风步仅加速两次滑步冷却，保留滑步加速',()=>{
  const r=start(2);P.slideCd=1;S.cast(r);
  for(let j=0;j<3;j++){
    assert.ok(P.startSlide(r));assert.ok(r.tower.support.haste>0);
    assert.equal(P.slideCd,j<2?.35:2.2);P.slideT=P.slideCd=0;
  }
});
test('立希换人护盾与两次真正格挡，第三击正常扣盾',()=>{
  const r=start(3);r.swapChar();assert.equal(r.shield,30);S.cast(r);
  const hp=r.hp;
  for(let k=0;k<2;k++){P.hurtCd=0;P.hurt(r,40);assert.equal(r.hp,hp);assert.equal(r.shield,30);}
  P.hurtCd=0;P.hurt(r,40);assert.equal(r.shield,0);assert.ok(r.hp<hp);
});
test('友希那第三拍减速，冻结小怪和敌弹，首领不定身',()=>{
  const r=start(4);const z=mob(-42),boss=mob(-63,true);combo(r);assert.ok(z.slow>=.35);
  const b=B.spawnEnemy(P.x+29,P.y,30,0,1,null),x=b.x;S.cast(r);
  assert.ok(z.stunT>=3);assert.equal(boss.stunT,0);assert.ok(boss.slow>=.6);
  B.update(b,r,.1);assert.equal(b.x,x);S.tick(r,3.01);B.update(b,r,.1);assert.notEqual(b.x,x);
});
test('心扩大拾取距离，主动收集金币和经验并转为盾',()=>{
  const r=start(5);G.Pickups.spawnOrb(P.x+105,P.y,1);const o=G.Pickups.orbs[0];o.t=1;
  const x=o.x;G.Pickups.update(r,.02);assert.ok(o.x<x);G.Pickups.spawnCoin(P.x+370,P.y,3);
  const old=r.coins;S.cast(r);G.Pickups.update(r,.01);assert.equal(r.coins,old+3);
  assert.equal(G.Pickups.orbs.length+G.Pickups.coins.length,0);assert.equal(r.shield,14);
});
test('睦留下减速花丛，免疫熔岩并缠住小怪，不免疫普通攻击',()=>{
  const r=start(6,3);const z=mob(26);P.startSlide(r);P.slideT=0;S.tick(r,.02);assert.ok(z.slow>=.55);
  S.cast(r);S.tick(r,.02);assert.ok(z.stunT>0);const hp=r.hp;
  for(let k=0;k<330;k++)G.Field.tick(r,1/120);assert.equal(r.hp,hp);
  P.hurt(r,5);assert.ok(r.hp<hp);
});
test('灯的群星护盾只在包围或首领靠近时触发，主动点亮夜图并治疗',()=>{
  const r=start(7,2);mob();mob();S.tick(r,.1);assert.equal(r.shield,0);
  mob();S.tick(r,.1);assert.equal(r.shield,8);S.tick(r,1);assert.equal(r.shield,8);
  r.hp=30;S.cast(r);assert.equal(r.hp,51);assert.equal(r.tower.field.fuel,35);
  const b=start(7);mob(55,true);S.tick(b,.1);assert.equal(b.shield,8);
});

test('不需要治疗或刷新技能时，不浪费支援冷却',()=>{
  for(const i of [7,9]){
    const r=start(i);assert.equal(S.cast(r),false);assert.equal(r.tower.support.cd,0);
  }
  const r=start(7,2);assert.ok(S.cast(r));assert.equal(r.tower.field.fuel,35);
});
