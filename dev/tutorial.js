'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),H=require('./harness');
function session(data={}){
  const env=H.buildSandbox(),G=H.loadGame(env);
  G.Sfx.setEnabled(false);
  G.Save.data.tower=G.Tower.validate(data);
  let now=1000;
  function frame(n=1){
    for(let i=0;i<n;i++)env.raf(now+=1000/60);
    assert.ok(!env.elements.err.textContent,env.elements.err.textContent);
  }
  function press(code='Enter'){
    env.sandbox.document.dispatch('keydown',{code});
    frame();
    env.sandbox.document.dispatch('keyup',{code});
  }
  frame();
  if(data.cleared||data.learned)G.Tutorial.start();
  else {press('ArrowDown');press();}
  const r=G.game.run;
  function next(){frame(11);press();}
  return {env,G,r,frame,next,press};
}
test('独立教程入口、祥子开场、读对白时停怪，移动和攻击缺一不可',()=>{
  const {G,frame,next,r,press}=session();
  assert.equal(G.UI.lastHit.length,5);
  assert.equal(r.charId,'sakiko');
  assert.equal(r.tutorial.step,'lost');
  next();next();next();
  assert.equal(r.tutorial.step,'panic');
  frame(100);assert.equal(r.time,0);
  next();next();assert.equal(r.tutorial.step,'combat');
  press('Tab');assert.equal(r.charId,'sakiko');
  G.Player.hurt(r,50000);assert.ok(r.hp>0);
  for(const z of G.Zombies.list)G.Zombies.kill(z,r);
  frame(6);assert.equal(r.tutorial.step,'combat');
  G.Input.keys.d=true;frame(18);
  assert.equal(r.tutorial.move,true);assert.equal(r.tutorial.step,'combat');
  G.Input.pointer.down=true;frame(3);assert.equal(r.tutorial.step,'blocked');
  assert.equal(r.tutorial.reveal,false);
  next();assert.equal(r.tutorial.reveal,true);
  next();next();assert.equal(r.tutorial.step,'swap');
  press('Tab');assert.equal(r.charId,'anon');assert.equal(r.tutorial.step,'slide');
  next();press('ShiftLeft');frame(35);assert.equal(r.tutorial.step,'guitar');
  next();press('KeyQ');frame(18);assert.equal(r.tutorial.step,'skills');
  press('KeyE');frame(100);assert.equal(r.tutorial.step,'music');
  next();frame(10);press('Space');assert.equal(r.musicScene.energy,95);
  frame(36);press('Space');assert.equal(r.tutorial.step,'ready');
  next();press('KeyR');assert.ok(r.finale?.blink);frame(270);
  assert.equal(r.tutorial.step,'finish');next();
  assert.equal(r.tutorial,null);assert.equal(G.game.screen,'menu');
  assert.ok(!G.UI.unlocked());
  assert.ok(G.Tower.start(0,G.Tower.progress().team));
  assert.equal(r.charId,'sakiko');
  assert.equal(r.hp,r.stats.hpMax);assert.equal(r.kills,0);
  assert.equal(r.musicScene.energy,0);assert.ok(!r.musicScene.lesson);
  assert.equal(G.Save.parseBackup(G.Save.backup()).tower.learned,true);
  frame(190);assert.equal(r.wave,1);assert.ok(G.Zombies.list.length);
  assert.equal(r.portraitId,'anon');
  frame(99);assert.ok(r.banter.until>r.time);
  press('Tab');assert.equal(r.portraitId,'sakiko');
  assert.ok(r.banter.until<=r.time);
});
test('重开或退出教学不结算，不冲掉自选阵容和后排',()=>{
  const {G,r,next}=session({team:['anon','sakiko'],cleared:1});
  const p=G.Tower.progress();p.reserve=G.Tower.floors[0].id;
  next();G.game.restartCurrent();assert.equal(r.tutorial.step,'lost');
  assert.equal(r.charId,'sakiko');assert.equal(p.team[0],'anon');
  const before=G.Save.backup();r.kills=99;r.settleRun(true);
  assert.equal(G.game.screen,'menu');assert.equal(before,G.Save.backup());
  G.Tutorial.start();assert.equal(p.reserve,G.Tower.floors[0].id);
  G.game.startRun();assert.equal(r.tutorial,null);assert.equal(r.charId,'sakiko');
});
test('跳过教程不改玩家已保存的编队',()=>{
  const {G,r,env,frame}=session({team:['anon','sakiko']});
  const canvas=env.elements.game,b=canvas.getBoundingClientRect();
  canvas._fire('mousedown',{clientX:b.left+b.width*.05,clientY:b.top+b.height*.955,preventDefault(){}});
  frame();assert.equal(r.tutorial.step,'finish');frame(30);
  env.sandbox.document.dispatch('keydown',{code:'Enter'});frame();assert.equal(r.tutorial,null);
  assert.equal(G.Tower.progress().learned,true);
  assert.equal(G.Tower.progress().team[0],'anon');assert.equal(r.charId,'sakiko');
});

test('右下角显示另一位主控，后排不插话，暂停时气泡计时停止',()=>{
  const {G,frame,press}=session({cleared:2});
  const [a,b]=G.Tower.floors;
  assert.ok(G.Tower.start(0,['sakiko',a.id],0,b.id));
  const r=G.game.run;
  frame(290);
  assert.equal(r.portraitId,a.id);assert.equal(r.banter.id,a.id);
  const left=r.banter.until-r.time;assert.ok(left>0);
  press('Escape');frame(100);assert.equal(r.banter.until-r.time,left);
  press('Escape');press('Tab');assert.equal(r.portraitId,'sakiko');
  frame(540);assert.equal(r.banter.id,'sakiko');assert.ok(r.banter.until>r.time);
});
test('地图和角色存档不代替剧情一的解锁标记',()=>{
  const {G}=session({cleared:5,learned:true});
  assert.ok(!G.UI.unlocked());G.Save.data.seen.chapter1=true;
  G.Save.data=G.Save.parseBackup(G.Save.backup());assert.ok(G.UI.unlocked());
  G.Save.reset();assert.ok(!G.UI.unlocked());
});
