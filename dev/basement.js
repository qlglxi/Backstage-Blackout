'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),H=require('./harness');
function room(){
  const env=H.buildSandbox(),G=H.loadGame(env),canvas=env.elements.game;
  const draw=()=>{G.UI.draw(canvas.getContext('2d'),G.game,G.game.run);G.Input.endFrame();};
  function click(x,y){
    const b=canvas.getBoundingClientRect();
    const p={clientX:b.left+x*b.width/1664,clientY:b.top+y*b.height/936,button:0,preventDefault(){}};
    canvas._fire('mousemove',p);canvas._fire('mousedown',p);
    draw();G.Input.clear();
  }
  function press(code){
    env.sandbox.document.dispatch('keydown',{code});draw();
    env.sandbox.document.dispatch('keyup',{code});
  }
  draw();return {G,click,press,canvas};
}
test('地下室的传送门与商店分别命中，门锁和地板不触发',()=>{
  const {G,click,press}=room();
  let visits=0;G.TowerUI.open=()=>visits++;
  G.Save.data.seen.chapter1=true;
  for(const xy of [[398,380],[405,470],[339,589]])click(...xy);
  assert.equal(visits,3);
  for(const xy of [[175,163],[830,464],[720,825],[1325,823]])click(...xy);
  assert.equal(visits,3);assert.equal(G.UI.screen,'menu');
  for(const xy of [[1360,166],[1195,261],[1393,457],[1578,540]]){
    click(...xy);assert.equal(G.UI.screen,'shop');press('Escape');
  }
});
test('初次点击传送门不会跳过剧情一，逛店不消耗金币或解锁剧情',()=>{
  const {G,click,press}=room();
  G.TowerUI.open=()=>assert.fail('未完成剧情一就进了编队');
  const before=G.Save.backup();
  click(388,372);click(1290,488);press('Escape');
  assert.equal(G.Save.backup(),before);
  assert.equal(G.UI.unlocked(),false);
  click(628,246);assert.equal(G.game.run.tutorial.step,'lost');
});
test('方向键能在场景中选中商店和教程',()=>{
  const {G,press}=room();
  press('ArrowRight');press('Enter');assert.equal(G.UI.screen,'shop');
  press('Escape');press('ArrowLeft');press('ArrowDown');press('Enter');
  assert.equal(G.game.run.tutorial.step,'lost');
});
test('两人轮流说话，走动不穿模，不走到入口和角落按钮上',()=>{
  const {G}=room(),spoken=new Set(),steps=[0,0];
  for(let i=0;i<6120;i++){
    const [a,b]=G.Basement.scene(i/60);
    assert.ok(b.x-a.x>200);
    assert.ok(!a.say||!b.say);
    for(const p of [a,b]){
      assert.ok(p.y>660&&p.y<875&&p.x>300&&p.x<1380);
      if(p.walk)steps[p.who]++;
      if(p.say){spoken.add(p.say);assert.ok(!p.walk);assert.ok(!a.walk&&!b.walk);}
    }
  }
  assert.equal(spoken.size,12);
  assert.ok(steps.every(n=>n>500));
});

test('教程便签只在新存档出现，收起后没有隐形命中区',()=>{
  const {G,click,press}=room();
  for(const flag of ['learned','story','cleared','practice']){
    G.Save.data=G.Save.defaults();
    G.Save.data.tower=G.Tower.validate({learned:flag==='learned',cleared:flag==='cleared'?1:0});
    G.Save.data.seen.chapter1=flag==='story';G.freePractice=flag==='practice';
    G.UI.menuCursor=3;
    click(628,246);assert.equal(G.game.screen,'menu');assert.equal(G.UI.lastHit.length,flag==='cleared'?6:4);
    assert.deepEqual(Array.from(G.Basement.spots,s=>s.id),['begin','shop','settings','album',...(flag==='cleared'?['food','plan']:[])]);
    press('ArrowRight');press('Enter');assert.equal(G.UI.screen,'shop');press('Escape');
  }
  G.freePractice=false;G.Save.reset();click(628,246);assert.equal(G.game.run.tutorial.step,'lost');
});
test('调音台、海报和旧按钮位置不会误触商店或开局',()=>{
  const {G,click,canvas}=room();
  for(const p of [[146,862],[1550,853],[872,361]]){click(...p);assert.equal(canvas.style.cursor,'default');}
  click(1040,356);assert.equal(canvas.style.cursor,'pointer');assert.equal(G.UI.screen,'menu');
  assert.equal(G.Basement.spots[G.UI.menuCursor].id,'settings');
});

test('画布点击三人分别回应，点墙上相册才打开相册',()=>{
  const {G,click}=room(),roomTime=G.UI.roomTime||0;
  G.Save.data.tower=G.Tower.validate({cleared:1,maplePhoto:true});
  let opens=0;G.MapleAlbum.open=()=>opens++;
  G.TowerUI.open=()=>assert.fail('误触了传送门');
  for(const p of G.Basement.scene(roomTime)){
    click(p.x,p.y-110);
    const actor=G.Basement.scene(roomTime)[p.who];
    assert.ok(actor.clicked&&actor.say);assert.equal(G.UI.screen,'menu');
  }
  assert.equal(opens,0);click(829,318);assert.equal(opens,1);
});
