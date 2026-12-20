'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),H=require('./harness');

function mobile(){
  const env=H.buildSandbox(),win=env.sandbox.window,d=win.document;
  const nodes={},events={},button={},G=H.loadGame(env);
  G.Sfx.setEnabled(false);
  function elem(){
    return {style:{setProperty(){}},classList:{add(){},remove(){},toggle(){}},dataset:{},
      children:[],setPointerCapture(){},setAttribute(n,v){this[n]=v;},getAttribute(n){return this[n];},
      getBoundingClientRect(){return {left:0,top:0,width:100,height:100};},
      addEventListener(k,h){events[k]=h;},
      append(child){this.lastChild=child;if(child.dataset.key)button[child.dataset.key]=child;this.children.push(child);},
      querySelector(q){return nodes[q]??=elem();},
      replaceChildren(){this.children=[];},closest(){return this;}
    };
  }
  const create=d.createElement;
  d.createElement=tag=>tag==='canvas'?create(tag):elem();
  d.documentElement=elem();d.body=elem();d.querySelector=()=>null;
  win.navigator={maxTouchPoints:5};win.innerWidth=390;win.innerHeight=844;
  env.sandbox.performance={now:()=>500};
  G.Touch.bind(()=>{});
  G.Save.data.tower=G.Tower.validate({learned:true,cleared:1,maplePhoto:true});
  G.Tower.start(1,['sakiko','anon']);
  const r=G.game.run;
  nodes['.mtStick'].dataset.key='walk';button.walk=nodes['.mtStick'];
  nodes['.mtDetail'].children=Array.from({length:4},elem);
  const sync=()=>G.Touch.sync(G.game);
  sync();
  function emit(type,id,k,x=50,y=50){
    events[type]({type,pointerId:id,target:button[k],clientX:x,clientY:y,preventDefault(){}});
  }
  return {emit,G,sync,r,nodes,button,env};
}

test('移动、手动瞄准、长按节拍三指互不抢占，丢失触点后松开',()=>{
  const {emit,G,sync,r}=mobile();
  emit('pointerdown',1,'walk',76,76);
  emit('pointerdown',2,'fire');emit('pointermove',2,'fire',50,10);
  emit('pointerdown',3,'space');sync();
  const I=G.Input;
  assert.ok(Math.abs(I.axis().x-Math.SQRT1_2)<.001);
  assert.ok(I.pointer.down&&I.pointer.y<r.screenPoint(G.Player.x,G.Player.y).y);
  assert.ok(I.keys.space&&I.wasPressed('space'));
  I.endFrame();assert.ok(I.keys.space&&!I.wasPressed('space'));
  emit('pointercancel',2);sync();assert.equal(I.pointer.down,false);
  emit('lostpointercapture',3);assert.equal(I.keys.space,false);assert.equal(I.axis().len,1);
  emit('pointerup',1);assert.equal(I.axis().len,0);
});
test('自动攻击最近的视野内目标，暂停和旋转屏幕时清空移动',()=>{
  const {G,sync,emit,r,env}=mobile(),p=G.Player;
  G.World.lineClear=(x,y,u,v)=>u!==p.x+12;
  G.Zombies.list=[12,38,22].map(n=>({x:p.x+n,y:p.y,size:10}));
  sync();assert.ok(G.Input.pointer.down);
  assert.equal(G.Input.pointer.x,r.screenPoint(p.x+22,p.y).x);
  emit('pointerdown',8,'auto');sync();assert.ok(!G.Input.pointer.down);
  emit('pointerdown',1,'walk',10);env.sandbox.document.dispatch('orientationchange',{});
  assert.equal(G.Input.axis().len,0);
  emit('pointerdown',2,'walk',90);emit('pointerdown',3,'space');
  G.game.paused=true;sync();assert.equal(G.Input.axis().len,0);assert.equal(G.Input.keys.space,false);
});
test('触屏技能和换人触发单帧按键，选卡时不残留普攻',()=>{
  const {G,sync,emit,r,nodes}=mobile();
  for(const k of ['q','e','tab','r','shift','c','p']){
    emit('pointerdown',5,k);emit('pointerup',5);assert.ok(G.Input.wasPressed(k));
    G.Input.endFrame();assert.ok(!G.Input.wasPressed(k));
  }
  emit('pointerdown',1,'fire');sync();assert.ok(G.Input.pointer.down);
  r.gainXp(60);sync();assert.equal(r.phase,'levelup');
  assert.equal(G.Input.pointer.down,false);assert.equal(nodes['.mtPanel'].children.length,1+r.cards.length);
});
test('桌面不启用虚拟按键，触屏教学提示改用节拍',()=>{
  const G=H.loadGame(H.buildSandbox());
  assert.equal(G.Touch.enabled,false);assert.equal(G.Tutorial.mobilePage('beat'),undefined);
  assert.match(G.Tutorial.mobilePage('music').lines[1],/点节拍/);
});
