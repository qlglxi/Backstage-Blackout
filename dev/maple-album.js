'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),H=require('./harness');
function setup(data,modal=false){
  const env=H.buildSandbox();
  const dialog={dataset:{},open:false,showModal(){this.open=true},close(){this.open=false},replaceChildren(){this.innerHTML=''},querySelector(s){return s==='img'?(this.img||={}):null}};
  if(modal)env.elements.mapleAlbum=dialog;
  const G=H.loadGame(env),{Save,Tower:T,MapleAlbum:A}=G;
  Save.data=Save.defaults();Save.data.tower=T.validate(data);
  function restore(){Save.data=Save.parseBackup(Save.backup())}
  function act(photo){dialog.onclick({target:{closest:()=>({dataset:{photo}})}})}
  return {G,Save,T,A,restore,dialog,act};
}
test('新存档没有灯，不能越过通关收录，首次开册显示空相框',()=>{
  const {G,A,dialog,act}=setup({cleared:0,maplePhoto:true,mapleCover:2,returnPhoto:true},true);
  assert.equal(A.home(),false);assert.equal(A.unlocked(),false);assert.equal(A.commit(2),false);
  assert.equal(G.Basement.scene(0).length,2);
  A.open();assert.match(dialog.innerHTML,/00 \/ 03/);assert.doesNotMatch(dialog.innerHTML,/<img/);
  act('exit');assert.equal(A.isOpen(),false);
});
test('确认强化之后禁止绕过合影，重载、重拍、大图、翻页和收录都保留回程状态',()=>{
  const {G,T,A,restore,dialog,act}=setup({cleared:1,pending:{floor:0,stacks:{}}},true);
  assert.equal(A.commit(0),false);assert.equal(A.home(),false);assert.ok(T.keep({}));restore();
  assert.equal(T.progress().returnPhoto,true);assert.equal(A.home(),false);
  let done=0;A.camera(()=>done++);
  const cancel=()=>dialog.oncancel({preventDefault(){}});
  cancel();assert.equal(dialog.dataset.page,'camera');assert.ok(G.TowerUI.isOpen());
  act('shoot');act('retake');cancel();assert.equal(dialog.dataset.page,'camera');
  act('shoot');act('full');act('prev');cancel();assert.equal(dialog.dataset.page,'proof');
  assert.equal(done,0);assert.equal(A.commit(3),false);assert.equal(A.commit(.5),false);
  act('save');restore();assert.equal(done,1);assert.equal(dialog.open,false);
  assert.equal(T.progress().returnPhoto,false);assert.ok(A.unlocked());assert.equal(T.progress().mapleCover,2);
  assert.equal(G.Basement.scene(0).length,3);assert.equal(A.home(),true);
  A.open();assert.match(dialog.innerHTML,/03 \/ 03/);act('1');act('cover');restore();
  assert.equal(T.progress().mapleCover,1);act('shelf');act('exit');
});
test('旧存档可从相册补拍，练习模式不收录，不改变正式进度',()=>{
  const {G,Save,T,A,dialog,act,restore}=setup({cleared:3},true);
  assert.ok(A.home());assert.equal(A.unlocked(),false);A.open();
  assert.match(dialog.innerHTML,/补拍/);act('again');act('shoot');act('save');act('exit');restore();
  assert.ok(A.unlocked());assert.equal(T.progress().cleared,3);
  const snapshot=Save.backup();G.freePractice=true;
  assert.equal(A.home(),false);assert.equal(A.commit(1),false);assert.equal(Save.backup(),snapshot);
});
test('灯的枫叶装仅用于一层守层者，战前立绘只继续一次',()=>{
  const {G,A,T,dialog,act}=setup({cleared:1},true);
  const f=T.floors[0];assert.equal(f.look.file,A.art.pixel);assert.notEqual(G.CHARS[f.id].look.file,f.look.file);
  assert.equal(G.CHARS[f.id].look.file,G.BossCatalog.lookup(f.id).file);
  assert.equal(G.TowerStory.schoolTomori,'assets/ring-tomori.png');
  assert.notEqual(T.floors[7].look.file,A.art.pixel);
  let n=0;A.guardian(()=>n++);assert.ok(dialog.innerHTML.includes(A.art.portrait));act('exit');act('exit');assert.equal(n,1);
});
test('三人散步不重叠，点击时停步、轮换台词，不穿透入口',()=>{
  const {G}=setup({cleared:1,maplePhoto:true}),room=G.Basement;
  for(let i=0;i<3060;i++){
    const [a,b,t]=room.scene(i/60);assert.ok(t.x-a.x>200&&b.x-t.x>200);
    for(const p of [a,b,t])assert.equal(room.hit({x:p.x,y:p.y-114},i/60),p.who);
  }
  for(let j=0;j<3;j++){
    room.talk(j,j*5);const p=room.scene(j*5+.2)[j];
    assert.ok(p.say&&!p.walk);assert.equal(room.scene(j*5+1)[j].x,p.x);
    room.talk(j,j*5+1);assert.notEqual(room.scene(j*5+1.1)[j].say,p.say);
  }
});

test('从第 25 波进入灯的立绘，确认强化后即使跳过尾声也需要拍照',()=>{
  const env=H.buildSandbox();
  function modal(){
    return {dataset:{},style:{setProperty(){}},addEventListener(k,fn){this['on'+k]=fn},
      querySelectorAll(){return []},querySelector(){return {focus(){}}},
      showModal(){this.open=true},open:false,close(){this.open=false},replaceChildren(){}};
  }
  const tower=env.elements.tower=modal(),album=env.elements.mapleAlbum=modal();
  const G=H.loadGame(env);G.Sfx.setEnabled(false);
  G.Save.data=G.Save.defaults();G.Save.data.seen.chapter1=true;
  const events=[];G.Director.play=(key,next)=>{events.push(key);next()};
  const hit=(dialog,dataset)=>dialog.onclick({target:{closest:()=>({dataset})}});
  assert.ok(G.Tower.start(0,['sakiko','anon']));
  const r=G.game.run;r.wave=24;r.startWave();
  assert.equal(album.dataset.page,'guardian');assert.equal(r.wave,24);
  hit(album,{photo:'exit'});assert.equal(r.wave,25);
  assert.equal(r.spawnQueue[0].def.bossLook.file,G.MapleAlbum.art.pixel);
  G.Tower.awaken(r);G.Tower.complete(r);assert.ok(tower.open);
  assert.doesNotMatch(tower.innerHTML,/data-close/);
  let stopped=false;tower.oncancel({preventDefault:()=>stopped=true});assert.ok(stopped);
  hit(tower,{keep:''});assert.equal(tower.open,false);assert.equal(album.dataset.page,'camera');
  assert.equal(events.at(-1),'F1/after');assert.equal(G.MapleAlbum.home(),false);
  hit(album,{photo:'shoot'});hit(album,{photo:'save'});
  assert.equal(G.game.screen,'menu');assert.equal(G.MapleAlbum.home(),true);
  assert.equal(G.Basement.scene(0).length,3);assert.equal(G.TowerUI.isOpen(),false);
});

