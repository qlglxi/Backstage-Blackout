'use strict';
const H=require('./harness'),test=require('node:test'),assert=require('node:assert/strict');
const env=H.buildSandbox(),G=H.loadGame(env),drive=H.makeDriver(env,G);
const {Player:P,game,Finale:F,Zombies:Z}=G;
function ready(hero){
  G.Input.clear();G.Sfx.setEnabled(false);game.startRun(hero);
  const r=game.run;r.phase='wave';r.wave=1;
  r.musicScene.energy=100;
  return r;
}
function target(x,y=0){
  const z=Z.spawn(G.ENEMIES.walker,P.x+x,P.y+y,1,{});
  z.hp=z.hpMax=5000;
  return z;
}
function key(code,r){
  for(const type of ['keydown','keyup'])env.sandbox.document.dispatch(type,{code,preventDefault(){}});
  drive(1,r,{auto:false});
}
test('实按 E 施放原演出技，R 只使用独立能量，不影响 E 的段数和冷却',()=>{
  for(const hero of ['anon','sakiko']){
    const r=ready(hero);target(60);
    key('KeyE',r);
    assert.equal(r.stageCast.remaining,3);
    assert.equal(r.musicScene.energy,100);
    const cd=r.stageSkillCd;
    key('KeyR',r);
    assert.ok(r.finale);assert.equal(r.musicScene.energy,0);
    assert.ok(r.stageSkillCd>0&&r.stageSkillCd<=cd);
    assert.equal(r.stageCast.remaining,3);
  }
});
test('爱音无目标、未满能、暂停时不释放，闪斩期间无敌，收招回原位',()=>{
  const r=ready('anon'),s=r.musicScene,x=P.x,y=P.y;
  assert.equal(F.cast(r),false);assert.equal(s.energy,100);
  target(100);s.energy=95;
  assert.equal(F.cast(r),false);assert.equal(s.energy,95);
  game.paused=true;s.energy=100;assert.equal(F.cast(r),false);
  game.paused=false;assert.equal(F.cast(r),true);
  const hp=r.hp;
  F.update(r,.15);P.hurt(r,5);r.swapChar();assert.equal(r.charId,'anon');
  assert.equal(P.startSlide(r),false);assert.equal(r.hp,hp);
  F.update(r,2);assert.equal(r.finale,null);
  assert.equal(P.x,x);assert.equal(P.y,y);
  assert.equal(F.cast(r),false);
});
test('爱音 50 米边界、96 个目标、后入场目标及跨帧双斩上限',()=>{
  const r=ready('anon');
  r.stats.chain=2;r.stats.burn=1;r.stats.crit=1;
  const group=Array.from({length:95},(_,i)=>target(i-45,20));
  group.push(target(120,160));
  const out=target(120,160.01);
  assert.ok(F.cast(r));
  const extra=target(10);
  F.update(r,.975);
  for(const z of group)assert.equal(z.hp,5000-4*r.char().dmg);
  F.update(r,2);
  for(const z of group){
    assert.equal(z.hp,5000-9.5*r.char().dmg);
    assert.ok(!z.burnT);
  }
  assert.equal(out.hp,5000);assert.equal(extra.hp,5000);
});
test('祥子定点扩散两轮，第三段从外向内且最重，每个敌人每轮只命中一次',()=>{
  const r=ready('sakiko'),inner=target(20),outer=target(150),center=target(0),out=target(161);
  assert.ok(F.cast(r));P.x+=64;
  const log=[],last=new Map();
  for(let i=0;i<410;i++){
    for(const z of [inner,outer,center])last.set(z,z.hp);
    F.update(r,1/120);
    for(const z of [inner,outer,center])if(z.hp<last.get(z))log.push([z,last.get(z)-z.hp]);
  }
  assert.equal(r.finale,null);
  assert.deepEqual(log.map(e=>e[0]===inner?'I':e[0]===outer?'O':'C'),['C','I','C','I','O','O','O','I','C']);
  for(const z of [inner,outer,center]){
    const hits=log.filter(e=>e[0]===z).map(e=>e[1]);
    assert.ok(hits[2]>hits[0]+hits[1]);
  }
  assert.equal(out.hp,5000);
});
test('暂停时不推进，跨帧回收不会漏算中心或边界，重开清理状态',()=>{
  const r=ready('sakiko'),z=target(160),c=target(0);
  F.cast(r);game.paused=true;F.update(r,4);assert.equal(z.hp,5000);
  game.paused=false;F.update(r,4);
  for(const v of [z,c])assert.ok(Math.abs(v.hp-5000+14.2*r.char().dmg)<1e-6);
  game.startRun('anon');assert.equal(game.run.finale,null);assert.equal(game.run.musicScene.energy,0);
});
