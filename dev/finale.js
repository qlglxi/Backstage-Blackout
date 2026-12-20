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
function beat(r,offset=0){
  const f=r.finale;
  F.update(r,f.interval-f.elapsed+offset);
  return G.Music.tap(r);
}
test('爱音起手只斩一次，三秒后实按空格跨场追击，同一目标可反复命中',()=>{
  const r=ready('anon');
  assert.equal(F.cast(r),false);assert.equal(r.musicScene.energy,100);
  const a=target(40),b=target(810);
  assert.ok(F.cast(r));
  assert.equal(a.hp,4830);assert.equal(b.hp,5000);
  const x=P.x;
  F.update(r,1.5);
  assert.ok(P.x>x&&P.x<b.x);
  assert.equal(b.hp,5000);
  const hp=r.hp;
  P.hurt(r,20);r.swapChar();
  assert.equal(P.startSlide(r),false);assert.equal(r.hp,hp);assert.equal(r.charId,'anon');
  F.update(r,1.5);key('Space',r);
  assert.equal(b.hp,4830);assert.equal(r.finale.count,2);
  assert.equal(r.musicScene.energy,0);assert.equal(r.musicScene.total,0);
  assert.ok(beat(r));assert.equal(a.hp,4660);
  assert.equal(r.finale.count,3);
});
test('单体追斩不设次数上限，速度加快，超时安全落地',()=>{
  const r=ready('anon'),a=target(500);
  a.hp=a.hpMax=100000;
  F.cast(r);
  for(let i=0;i<45;i++){
    const prev=r.finale.interval;
    assert.ok(beat(r));
    assert.ok(r.finale.interval<prev||prev===.4);
  }
  assert.equal(a.hp,100000-170*46);
  assert.equal(r.finale.interval,.4);
  F.update(r,.57);
  assert.equal(r.finale,null);assert.ok(!G.World.blocked(P.x,P.y,P.r));
  assert.equal(r.musicScene.energy,0);
});
test('目标提前死亡自动转向，下一批入场前等待，清场结束',()=>{
  const r=ready('anon'),a=target(15),b=target(100),c=target(280);
  r.spawnQueue.push({t:100});F.cast(r);
  assert.equal(r.finale.target,b);
  b.dead=true;F.update(r,.1);assert.equal(r.finale.target,c);
  a.dead=c.dead=true;F.update(r,4);assert.equal(r.finale.target,null);
  const d=target(100);d.hp=1;r.spawnQueue.length=0;F.update(r,.1);
  assert.equal(r.finale.target,d);assert.ok(beat(r));assert.ok(d.dead);assert.equal(r.finale,null);
});
test('祥子只在合拍时结算一次范围伤害，定点领域允许反复奏击',()=>{
  const r=ready('sakiko'),a=target(0),b=target(160),out=target(161);
  F.cast(r);P.x+=48;
  F.update(r,2.9);
  assert.equal(a.hp,5000);assert.equal(b.hp,5000);
  assert.ok(G.Music.tap(r));
  for(let i=0;i<9;i++)assert.ok(beat(r));
  for(const z of [a,b])assert.ok(Math.abs(z.hp-5000+10*3.6*24)<1e-6);
  assert.equal(out.hp,5000);assert.equal(r.musicScene.energy,0);assert.equal(r.finale.count,10);
  assert.equal(G.Music.tap(r),false);assert.equal(r.finale,null);
});
test('领域仅减速圈内敌人和双方飞行物，出圈或受击后立即恢复',()=>{
  const r=ready('sakiko'),a=target(70),b=target(190);
  const bullet=(dx,friendly)=>G.Bullets.spawn(P.x+dx,P.y+20,100,0,1,{friendly,life:10});
  const mine=bullet(25,true),theirs=bullet(30,false),out=bullet(181,false);
  F.cast(r);
  for(const z of [a,b]){z.stunT=1;Z.update(z,r,.08);}
  assert.equal(a.stunT,.98);assert.equal(b.stunT,.92);
  for(const p of [mine,theirs,out]){
    const x=p.x;G.Bullets.update(p,r,.04);assert.equal(p.x-x,p===out?4:1);
  }
  theirs.x=P.x+175;assert.equal(F.timeScale(r,theirs),1);
  P.hurt(r,9);assert.equal(r.finale,null);
  for(const p of [a,mine])assert.equal(F.timeScale(r,p),1);
});
test('闪避不打断，护盾挡伤时只结束领域，抓取打断领域',()=>{
  const r=ready('sakiko'),z=target(25);
  r.musicScene.combo=4;r.musicScene.grade=G.Music.rank(4);
  r.shield=50;F.cast(r);P.hurtCd=.2;P.hurt(r,10);assert.ok(r.finale);
  P.hurtCd=0;P.hurt(r,10);assert.equal(r.finale,null);assert.equal(r.musicScene.combo,4);
  r.musicScene.energy=100;F.cast(r);r.beginKasumiHold(z);assert.equal(r.finale,null);
});
test('两人暂停和选卡冻结，过早、漏拍、波次结束会打断，普通充能随即恢复',()=>{
  for(const hero of ['anon','sakiko']){
    for(const end of ['early','late','wave']){
      const r=ready(hero);target(50);F.cast(r);
      game.paused=true;F.update(r,5);G.Music.tap(r);game.paused=false;
      r.phase='levelup';F.update(r,4);G.Music.tap(r);r.phase='wave';
      assert.equal(r.finale.elapsed,0);
      if(end==='early')assert.equal(beat(r,-.17),false);
      if(end==='late')F.update(r,3.17);
      if(end==='wave')r.endWave();
      assert.equal(r.finale,null);assert.equal(r.musicScene.energy,0);
      G.Music.tap(r);assert.equal(r.musicScene.energy,5);
    }
  }
});
test('判定边界前后 160 毫秒均可接拍，未满能不能施放',()=>{
  for(const hero of ['anon','sakiko']){
    const r=ready(hero);target(40);
    r.musicScene.energy=95;assert.equal(F.cast(r),false);
    r.musicScene.energy=100;assert.ok(F.cast(r));
    assert.ok(beat(r,-.16));assert.ok(beat(r,.16));
  }
});
