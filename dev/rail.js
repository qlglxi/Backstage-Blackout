'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),H=require('./harness');
const env=H.buildSandbox(),G=H.loadGame(env);
const {Tower:T,Save,Player:P,Zombies:Z,Bullets:B,Field:A,game}=G;
const id=i=>T.kitIds[i];
function start(who='anon',reserve=null){
  Save.data=Save.defaults();Save.data.tower=T.validate({cleared:8,weapons:[who]});
  G.Sfx.setEnabled(false);assert.ok(T.start(0,[who,'sakiko'],0,reserve));
  const r=game.run;r.wave=1;r.phase='wave';r.stats.crit=r.stats.dodge=0;r.shield=0;P.god=false;
  r.aimWorld=()=>({x:P.x+54,y:P.y});
  A.tick(r,0);return r;
}
function track(dir,dy=0,reserve=null){
  const r=start('anon',reserve);
  P.y=(dir===1?696:904)+dy;
  r.tower.field.time=1.9+1200/615+(dir===1?0:2)-.055;
  return r;
}
function step(r,n=75){
  for(let j=0;j<n;j++){
    P.hurtCd=Math.max(0,P.hurtCd-1/120);P.slideT=Math.max(0,P.slideT-1/120);
    G.Support.tick(r,1/120);A.tick(r,1/120);
  }
}
test('两方向 98 个横截面点，接触车边扣生命上限的 30%，越过警戒线不扣，长车不多次结算',()=>{
  for(const dir of [1,-1])for(let offset=-24;offset<=24;offset++){
    const r=track(dir,offset),before=r.hp;
    step(r);assert.equal(r.hp,Math.abs(offset)<=23?before-before*.3:before,[dir,offset].join('/'));
  }
});
test('受击保护结束后车身仍重叠则命中；完全离开不补伤',()=>{
  const r=track(1),hp=r.hp;P.hurtCd=.13;step(r,12);assert.equal(r.hp,hp);
  step(r);assert.equal(r.hp,hp-hp*.3);
  const b=track(-1);P.hurtCd=.55;step(b);assert.equal(b.hp,hp);
});
test('护盾与破盾扣血，滑步、格挡和地图免伤不额外扣血',()=>{
  let r=track(-1);const hp=r.hp,damage=hp*.3;r.shield=damage+8;step(r);assert.equal(r.hp,hp);assert.equal(r.shield,8);
  r=track(1);r.shield=4;step(r);assert.equal(r.hp,hp-(damage-4));assert.equal(r.shield,0);
  r=track(-1);P.slideT=.2;step(r);assert.equal(r.hp,hp);
  for(const i of [3,6]){
    r=track(1,0,id(i));G.Support.cast(r);step(r);assert.equal(r.hp,hp);
    if(i===3)assert.equal(r.tower.support.charges,1);
  }
});
test('全线无障碍物压轨；休整时无车，下一波先预警',()=>{
  const r=track(1),d=r.tower.field;
  for(const q of d.trains)for(let x=80;x<=2320;x+=8)assert.ok(!G.World.blocked(x,q.rail,15));
  r.phase='rest';step(r);assert.equal(d.time,0);assert.ok(d.trains.every(q=>!q.active));
  r.phase='wave';step(r,360);assert.equal(r.hp,r.stats.hpMax);
  step(r,128);assert.equal(r.hp,r.stats.hpMax-r.stats.hpMax*.3);
});
test('车次判定独立，下一趟可再次命中；首领不受撞晕',()=>{
  const r=track(1),z=Z.spawn(G.TowerCombat.boss(T.floors[0],25),P.x,P.y,25,{});
  step(r,120*9);assert.ok(Math.abs(r.hp-r.stats.hpMax*.4)<1e-8);assert.equal(z.stunT,0);assert.ok(Math.abs(z.hp/z.hpMax-.4)<1e-8);
});
test('同一趟车可撞死多只普通怪和精英，护甲和玩家免伤不影响判定',()=>{
  for(const dir of [-1,1]){
    const r=track(dir),f=T.floors[0];P.slideT=.2;
    const mobs=[0,1,2].map(i=>Z.spawn(G.TowerCombat.mob(f,i%2,1),P.x,P.y,1,{elite:i===2}));
    const safe=Z.spawn(G.TowerCombat.mob(f,0,1),P.x,P.y+24,1,{});
    for(const z of mobs){z.hpMax=z.hp=1e6;z.armor=.95;}
    step(r);
    assert.equal(r.hp,r.stats.hpMax);assert.equal(r.kills,3);
    assert.ok(mobs.every(z=>z.dead&&z.hp===0));assert.equal(safe.hp,safe.hpMax);
  }
});
test('小首领与守层者每趟各扣 30%，离轨再进入不重复，下一趟重新判定',()=>{
  const r=track(-1),f=T.floors[0],y=P.y;P.y=816;
  const bosses=[5,10,15,20,25].map(w=>Z.spawn(G.TowerCombat.boss(f,w),P.x,y,w,{}));
  r.stats.crit=1;r.stats.bossDmg=4;r.stats.execute=5;
  step(r,12);
  for(const z of bosses){assert.ok(Math.abs(z.hp/z.hpMax-.7)<1e-8);z.y=816;}
  step(r,5);for(const z of bosses)z.y=y;
  step(r,55);
  for(const z of bosses){assert.ok(Math.abs(z.hp/z.hpMax-.7)<1e-8);assert.equal(z.stunT,0);}
  step(r,960);
  for(const z of bosses)assert.ok(Math.abs(z.hp/z.hpMax-.4)<1e-8);
});
test('列车收掉第 25 波守层者后正常唤醒、结算并进入保留界面',()=>{
  const r=track(1),f=T.floors[0];Save.data.tower=T.validate();
  r.wave=25;r.waveTotal=1;r.spawnQueue=[];
  const z=Z.spawn(G.TowerCombat.boss(f,25),P.x,P.y,25,{});
  z.hp=z.hpMax*.3;r.bossAlive=z;P.y=816;
  step(r);assert.ok(z.dead);assert.equal(r.bossAlive,null);assert.equal(r.kills,1);
  assert.ok(r.tower.victory&&T.available(f.id));
  r.update(1/120);while(r.phase==='levelup')r.pickCard(0);
  if(r.phase==='wave')r.update(1/120);
  assert.equal(T.progress().cleared,1);assert.equal(T.progress().pending.floor,0);
});
function target(x,y=0,boss=true){
  const f=T.floors[0],z=Z.spawn(boss?G.TowerCombat.boss(f,25):G.TowerCombat.mob(f,0,1),P.x+x,P.y+y,1,{});
  z.hp=z.hpMax=1e5;return z;
}
test('每盒至多两枚初始彩球命中同一首领，下一盒独立计算',()=>{
  const r=start(id(5)),z=target(54);
  for(let k=0;k<2;k++){
    B.reset();r.weaponCd=0;r.playerAttack();G.Armory.tick(r,.2);
    for(let j=0;j<25;j++)for(const b of B.list)if(b.life>0)B.update(b,r,1/120);
    assert.equal(B.list.filter(b=>b.hitList.includes(z)).length,2);
  }
});
test('同一拍碎冰多次扩散只传一层霜，窗口后恢复',()=>{
  const r=start(id(4)),z=target(40),a=target(43),b=target(50);
  r.upgradeStacks.star_4_2=1;
  function burst(p){p.ice=2;p.iceEnd=r.time+3;G.Instruments.impact(r,p,4,0);}
  burst(a);const first=z.hpMax-z.hp;burst(b);
  assert.ok(z.hpMax-z.hp<first*1.19);assert.equal(z.ice,1);
  r.time+=.21;burst(a);assert.equal(z.ice,2);assert.ok(z.hpMax-z.hp>first*2);
});
test('灯的追踪普攻对准首领实际受击点',()=>{
  const r=start(id(7));r.tower.weapons=[];const z=target(54);
  r.playerAttack();const b=B.list[0];
  for(let j=0;j<32&&b.life>0;j++)B.update(b,r,1/120);
  assert.ok(z.hp<z.hpMax);
});
