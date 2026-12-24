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
  for(const k of ['q','e','tab','r','shift','c','i','p']){
    emit('pointerdown',5,k);emit('pointerup',5);assert.ok(G.Input.wasPressed(k));
    G.Input.endFrame();assert.ok(!G.Input.wasPressed(k));
  }
  emit('pointerdown',1,'fire');sync();assert.ok(G.Input.pointer.down);
  r.gainXp(60);sync();assert.equal(r.phase,'levelup');
  assert.equal(G.Input.pointer.down,false);
  const panel=nodes['.mtPanel'].children;
  assert.deepEqual(panel.slice(1,-1).map(b=>b.textContent),Array.from(r.cards,u=>u.name));
  assert.equal(panel.at(-1).textContent,'查看本局强化');
});
test('桌面不启用虚拟按键，触屏教学提示改用节拍',()=>{
  const G=H.loadGame(H.buildSandbox());
  assert.equal(G.Touch.enabled,false);assert.equal(G.Tutorial.mobilePage('beat'),undefined);
  assert.match(G.Tutorial.mobilePage('music').lines[1],/点节拍/);
});

test('触屏笔记本小窗优先键鼠，触屏后可用鼠标或按键无缝返回',()=>{
  const env=H.buildSandbox(),win=env.sandbox.window,d=win.document;
  win.innerWidth=840;win.innerHeight=510;win.navigator={maxTouchPoints:10};
  win.matchMedia=q=>({matches:q==='(pointer: fine)'});
  const G=H.loadGame(env);assert.equal(G.Touch.enabled,false);
  win.innerWidth=580;d.dispatch('resize');assert.equal(G.Touch.enabled,false);
  function el(){
    return {style:{setProperty(){}},classList:{add(){},remove(){}},dataset:{},
      append(){},querySelector(){return el();},addEventListener(){},
      getBoundingClientRect(){return {left:0,top:0,width:580,height:510};}};
  }
  d.body=el();d.documentElement=el();d.createElement=el;
  d.dispatch('pointerdown',{pointerType:'touch'});assert.equal(G.Touch.enabled,true);
  G.Input.pointer.down=true;G.Touch.axis={x:1,y:0,len:1};
  d.dispatch('pointermove',{pointerType:'mouse',movementX:5});
  assert.equal(G.Touch.enabled,false);assert.equal(G.Input.pointer.down,false);
  assert.equal(G.Input.axis().len,0);assert.equal(env.elements.game.style.left,'');
  d.dispatch('pointerdown',{pointerType:'touch'});assert.equal(G.Touch.enabled,true);
  d.dispatch('keydown',{code:'KeyW'});assert.equal(G.Touch.enabled,false);
  assert.equal(G.Input.axis().y,-1);
});
test('电脑分屏、全屏、宽屏及高像素密度都等比适配且鼠标坐标准确',()=>{
  const env=H.buildSandbox(),win=env.sandbox.window,G=H.loadGame(env),cv=env.elements.game;
  for(const [w,h,scale] of [[720,780,2],[1366,768,1.25],[3440,1440,1],[3840,2160,2],[960,450,1]]){
    Object.assign(win,{innerWidth:w,innerHeight:h,devicePixelRatio:scale});
    win.document.dispatch('fullscreenchange');
    const rect=cv.getBoundingClientRect();
    assert.ok(rect.width<=w&&rect.height<=h);
    assert.ok(Math.abs(rect.height-rect.width*9/16)<1);
    assert.ok(rect.width===w||Math.abs(h-rect.height)<1);
    assert.ok(cv.width<=2560);
    cv._fire('mousemove',{clientX:rect.width*.25,clientY:rect.height*.75});
    assert.ok(Math.abs(G.Input.pointer.x-416)<.01&&Math.abs(G.Input.pointer.y-702)<.01);
    assert.equal(G.Touch.enabled,false);
  }
});
