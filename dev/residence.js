'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),H=require('./harness');
function game(cleared=1){
 const e=H.buildSandbox();Object.assign(e.sandbox,{TextEncoder,btoa});
 const G=H.loadGame(e);G.Save.data=G.Save.defaults();
 G.Save.data.tower=G.Tower.validate({cleared,maplePhoto:!!cleared});G.Sfx.setEnabled(false);
 return G;
}
const team=['sakiko','anon'];
function reload(G){G.Save.data=G.Save.parseBackup(G.Save.backup())}
test('新档先捡材料，通关前不可提前扩建。未拾取、已入库、重复拾取、读档',()=>{
 const G=game(0),B=G.Residence;
 assert.equal(B.available(),false);assert.ok(G.Tower.start(0,team));
 const r=G.game.run,p=G.Player;r.kills=1;
 B.drop(r,{x:p.x+160,y:p.y});B.collect(r,.1);
 assert.deepEqual([...B.data().stock],[0,0,0]);assert.equal(r.tower.materials.length,1);
 p.x+=160;B.collect(r,.1);B.collect(r,.1);
 assert.deepEqual([...B.data().stock],[1,0,0]);assert.deepEqual([...r.tower.picked],[1,0,0]);
 B.drop(r,{x:p.x,y:p.y,elite:true});B.drop(r,{x:p.x,y:p.y,isBoss:true});B.collect(r,.1);
 assert.deepEqual([...B.data().stock],[1,2,3]);
 reload(G);assert.deepEqual([...B.data().stock],[1,2,3]);assert.equal(B.build('wing'),false);
});
test('扩建分区、宿舍分期、库存不足、重复建造和存档校验',()=>{
 const G=game(),B=G.Residence,b=B.data();
 assert.equal(B.available(),true);assert.equal(Object.keys(b.staff).length,3);
 b.stock=[6,4,1];assert.equal(B.build('wing'),false);assert.deepEqual([...b.stock],[6,4,1]);
 b.stock=[30,19,10];assert.equal(B.build('sleep'),false);assert.ok(B.build('wing'));assert.ok(B.build('sleep'));
 assert.equal(B.build('sleep'),false);assert.equal(B.build('archive'),false);
 assert.ok(B.build('wing'));assert.ok(B.build('sleep'));assert.deepEqual([...b.stock],[0,0,0]);
 reload(G);assert.equal(B.data().sleep,2);assert.equal(B.data().wing,2);
 assert.equal(B.build('sleep'),false);assert.equal(B.build('wing'),false);
 const clean=B.validate({sleep:2,archive:1,stock:[-6,2.2,9999999]},2);
 assert.deepEqual([...clean.stock],[0,0,99999]);assert.equal(clean.sleep,0);assert.equal(clean.archive,0);assert.equal(clean.chair,true);
});
test('进驻名额、重复扣款保护和一次性套餐',()=>{
 const G=game(2),B=G.Residence,b=B.data();
 b.stock=[35,23,12];G.Save.data.coins=50;
 assert.ok(B.build('wing'));assert.ok(B.build('rest'));assert.ok(B.assign(0,'rest'));assert.ok(B.assign(1,'rest'));
 assert.equal(B.assign(2,'rest'),false);assert.ok(B.eat(2));assert.equal(G.Save.data.coins,50);
 assert.equal(B.eat(2),false);reload(G);assert.equal(B.data().meal,2);
 assert.equal(G.Tower.start(1,['anon','anon']),false);assert.equal(B.data().meal,2);
 assert.ok(G.Tower.start(1,team));const r=G.game.run;
 assert.equal(r.stats.dmgMul,1.15);assert.equal(B.data().meal,-1);assert.equal(r.hp,r.stats.hpMax);
 assert.ok(G.Tower.start(1,team));assert.equal(G.game.run.stats.dmgMul,1);
 const before=r.hp;assert.ok(B.assign(1,'sleep'));assert.ok(G.Tower.start(1,team));assert.equal(G.game.run.hp,before-5);
 assert.ok(B.eat(2));assert.equal(G.Save.data.coins,21);assert.equal(B.eat(0),false);
});
test('教学和练习不扣套餐、不给建材，室内时钟正常跨日',()=>{
 const G=game(),B=G.Residence;assert.ok(B.eat(0));
 assert.ok(G.Tower.start(0,team,0,null,{lesson:true}));const r=G.game.run;r.tutorial={};r.kills=1;
 B.drop(r,G.Player);assert.equal(r.tower.materials,undefined);r.tutorial=null;G.freePractice=true;
 B.drop(r,G.Player);B.apply(r);assert.equal(r.tower.materials,undefined);assert.equal(B.data().meal,0);
 G.freePractice=false;B.data().minutes=1439;B.tick(3);assert.equal(B.time(B.data().minutes),'00:00');
});
test('地下室与水庭主线剧场和六篇四格、冬服演员、五人名单和结尾',()=>{
 const G=game(),s=G.RingStory.parts,all=G.StarBook.floors.flat().filter(x=>x.n>=10&&x.n<29);
 assert.equal(all.length,33);assert.equal(all.filter(x=>x.theatre).length,27);
 for(const item of all){
  if(!item.theatre){assert.equal(item.pages.length,4);continue}
  const out=G.Sakiko.project([item],{[item.place]:'mock'},false,false).chapters[0].scenes[0];
  assert.equal(out.lines.length,item.pages.length);assert.equal(out.cast.length,item.cast.length);
  if(item.cast.includes('Y'))assert.ok(out.cast.some(a=>a.modelId==='004_adv-soyo_004_school_winter_hs'));
  for(const [i,line] of out.lines.entries()){
   if('ASTY'.includes(item.pages[i].id))assert.ok(out.tracks[line.speakerId]?.motions.length);
   assert.equal(line.text,item.pages[i].text);
   if(i)assert.ok(line.start>=out.lines[i-1].start+out.lines[i-1].dur);
  }
 }
 const text=n=>s[n].pages.map(x=>x.text).join(' ');
 assert.match(text(27),/MyGO!!!!!.*高松灯、千早爱音、要乐奈、椎名立希.*长崎爽世/);
 assert.doesNotMatch(text(28),/乐奈/);assert.match(text(28),/至少多了件家具，不是吗？$/);
});


test('战斗实际击杀、建材吸附、水母放电与休息阶段清场',()=>{
 const G=game(),B=G.Residence;assert.ok(G.Tower.start(1,team));
 const r=G.game.run,p=G.Player,f=r.tower.floor,d=r.tower.field;
 r.phase='wave';r.wave=2;G.Field.tick(r,.01);
 const z=G.Zombies.spawn(G.TowerCombat.mob(f,0,2),p.x+93,p.y,2,{});
 G.Zombies.kill(z,r);assert.equal(r.tower.materials.length,1);
 assert.ok(d.wells.some(w=>w.kind==='electric'));assert.equal(B.data().stock[0],0);
 const pos=r.tower.materials[0].x;B.collect(r,.1);assert.equal(r.tower.materials[0].x,pos);
 r.stats.pickMul=1.35;
 for(let i=0;i<7;i++)B.collect(r,.1);
 assert.equal(r.tower.materials.length,0);assert.equal(B.data().stock[0],1);
 r.phase='rest';G.Field.tick(r,.1);assert.equal(d.wells.length,0);
});
test('水庭九个地点、六种怪物、四名小首领、爽世半血后满潮',()=>{
 const G=game();assert.ok(G.Tower.start(1,team));
 const r=G.game.run,f=r.tower.floor,d=r.tower.field;
 assert.equal(d.pool.length,9);assert.ok(d.rafts.some(a=>a.glass));
 const mobs=new Set(),boss=[];
 for(let wave=1;wave<=25;wave++){
   G.Tower.wave(r);
   for(const entry of r.spawnQueue){
    if(entry.boss)boss.push(entry.def);
    else mobs.add(entry.def.tide);
   }
 }
 assert.equal(mobs.size,6);assert.equal(boss.length,5);assert.deepEqual(boss.slice(0,4).map(z=>z.tideBoss),[0,1,2,3]);
 assert.equal(boss[4].id,'nagasaki-soyo');
 r.bossAlive={def:boss[4],armed:true};G.Field.tick(r,.02);assert.equal(d.flood,true);
});

test('旧存档保留岗位，疲劳换班不取消本次收益，扩建提高回复，心情随读档保留',()=>{
 const G=game(2),B=G.Residence;
 G.Save.data.tower.base=B.validate({stock:[48,36,17],wing:2,band:1,archive:1,staff:{0:'band',1:'archive'}},2);
 const b=B.data();assert.equal(b.mood[0],24);assert.equal(b.staff[0],'band');
 for(let j=0;j<4;j++)assert.ok(G.Tower.start(1,team));
 assert.equal(G.game.run.tower.collectors,1);
 assert.equal(b.mood[0],0);assert.equal(b.staff[0],'sleep');assert.equal(b.staff[1],'sleep');
 assert.equal(B.assign(0,'band'),false);
 reload(G);assert.equal(B.data().mood[0],0);
 assert.ok(B.build('sleep'));assert.ok(G.Tower.start(1,team));
 assert.equal(G.game.run.tower.collectors,0);assert.equal(B.data().mood[0],9);
 assert.ok(B.assign(0,'band'));assert.ok(G.Tower.start(1,team));
 assert.equal(B.data().mood[0],3);assert.equal(B.data().staff[0],'sleep');
 assert.ok(B.build('sleep'));assert.ok(G.Tower.start(1,team));
 assert.equal(B.data().mood[0],15);assert.ok(G.Tower.start(1,team));assert.equal(B.data().mood[0],24);
});
test('六篇幕间分镜使用独立横版四格，打包保留所有页面',()=>{
 const fs=require('node:fs'),path=require('node:path'),G=game(2);
 const comics=Object.values(G.RingStory.parts).filter(s=>s.n<=28&&!s.theatre);
 assert.deepEqual(comics.map(s=>s.n),[12,14,17,22,23,24]);
 const pages=new Set();
 for(const s of comics){
  const raw=fs.readFileSync(path.join(__dirname,'..',G.RingStory.covers[s.n]));
  assert.equal(raw.toString('ascii',1,4),'PNG');
  assert.ok(raw.length>150000);pages.add(require('node:crypto').createHash('sha256').update(raw).digest('hex'));
 }
 assert.equal(pages.size,6);
});
