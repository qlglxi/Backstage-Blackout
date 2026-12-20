'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),H=require('./harness');
const env=H.buildSandbox(),G=H.loadGame(env);
const {Tower:T,game,Save,World:W,Player:P,Zombies:Z,Bullets:B,Field:A}=G;
const ctx=env.sandbox.document.createElement('canvas').getContext('2d');
function enter(i){
  G.Sfx.setEnabled(false);Save.data=Save.defaults();Save.data.tower=T.validate({cleared:8});
  assert.ok(T.start(i,['anon','sakiko']));
  const r=game.run;r.wave=1;r.phase='wave';r.shield=0;r.stats.dodge=0;P.god=false;P.hurtCd=0;
  A.tick(r,0);return r;
}
function step(r,t){for(let k=0;k<Math.round(t*120);k++)A.tick(r,1/120);}
function go(p){P.x=p.x;P.y=p.y;}
function closest(list){return list.slice().sort((a,b)=>G.dist2(a.x,a.y,P.x,P.y)-G.dist2(b.x,b.y,P.x,P.y))[0];}
test('四种伤害机关按当前生命上限计算，半血不降低基数，承伤倍率与护盾生效',()=>{
  for(const [i,pct] of [[0,30],[3,15],[6,10],[7,20]])for(const max of [173,300]){
    const r=enter(i),d=r.tower.field;
    r.stats.hpMax=max;r.hp=max/2;r.shield=4;r.stats.dmgTakenMul=.8;
    assert.ok(A.rules[i][1].includes(pct+'%'));
    if(i===0){P.y=696;step(r,4);}
    if(i===3)step(r,2.5);
    if(i===6){go(closest(d.nodes));step(r,1.4);}
    if(i===7){const n=closest(d.nodes);go(n);d.time=4-n.phase+7;step(r,2.7);}
    assert.equal(r.shield,0);
    assert.ok(Math.abs(r.hp-(max/2-max*pct/100*.8+4))<1e-6,[i,max,r.hp].join('/'));
  }
});
test('远近景世界坐标和准星互逆，八层切换不改碰撞，经典模式复原',()=>{
  for(let i=0;i<8;i++){
    const r=enter(i),x=P.x,y=P.y;
    for(const zoom of [3,4]){
      A.camera(r);r.draw(ctx);assert.equal(r.zoom,zoom);
      const p=r.screenPoint(x+36,y-41);G.Input.pointer.x=p.x;G.Input.pointer.y=p.y;
      assert.equal(r.aimWorld().x,x+36);assert.equal(r.aimWorld().y,y-41);
      assert.equal(P.x,x);assert.equal(P.y,y);
    }
    A.camera(r);game.startRun('anon');assert.equal(game.run.zoom,4);assert.ok(!game.run.tower);
  }
});
test('站台列车预警后驶过，轨道外不受伤，小怪会被撞死',()=>{
  const r=enter(0),hp=r.hp;
  P.y=696;const z=Z.spawn(G.TowerCombat.mob(T.floors[0],0,1),P.x+12,P.y,1,{});
  step(r,3.5);assert.equal(r.hp,hp);r.draw(ctx);step(r,.5);assert.ok(r.hp<hp);assert.ok(z.dead);
  const after=r.hp;P.y=816;P.hurtCd=0;step(r,9);assert.equal(r.hp,after);
});
test('喷口、花苞、星核按各自上限伤害普通怪、精英、小首领及守层者，只有小怪被晕',()=>{
  for(const [i,pct] of [[3,15],[6,10],[7,20]]){
    const r=enter(i),d=r.tower.field,f=T.floors[i];
    const n=i===3?{x:P.x,y:P.y}:closest(d.nodes);
    if(i===7){d.time=4-n.phase+7;P.x=1232;} // 站在相邻星核的牵引范围之间。
    const units=[1,2,5,25].map(w=>{
      const z=Z.spawn(w<5?G.TowerCombat.mob(f,0,1):G.TowerCombat.boss(f,w),n.x,n.y,w,{elite:w===2});
      z.hp=z.hpMax*.6;z.armor=.8;return z;
    });
    r.stats.crit=1;r.stats.bossDmg=2;r.stats.burn=2;r.stats.chain=1;
    const hp=r.hp;
    if(i===3){step(r,1);P.y-=110;}
    if(i===6){step(r,.1);assert.ok(n.trigger>0);}
    step(r,i===7?2.7:1.5);
    assert.equal(r.hp,hp);
    for(const z of units){
      assert.ok(Math.abs(z.hp/z.hpMax-(.6-pct/100))<1e-8,[i,z.def.name,z.hp,z.hpMax].join('/'));
      assert.equal(z.burnT,0);assert.equal(z.stunT>0,!z.isBoss);assert.equal(z.armor,0);
    }
  }
});
test('敌人踩响荆棘后可以逃离，火把也能中途解除',()=>{
  const r=enter(6),d=r.tower.field,n=closest(d.nodes);
  const z=Z.spawn(G.TowerCombat.mob(T.floors[6],1,1),n.x,n.y,1,{});
  step(r,.2);assert.ok(n.trigger);z.x+=65;step(r,1.3);assert.equal(z.hp,z.hpMax);
  n.until=0;z.x=n.x;step(r,.2);assert.ok(n.trigger);
  go(n);d.fuel=4;step(r,1.5);assert.equal(n.trigger,0);assert.equal(z.hp,z.hpMax);
});
test('水流换向，滑步和休整期间免推',()=>{
  const r=enter(1),x=P.x,d=r.tower.field;step(r,.4);assert.ok(P.x<x);
  d.time=5.1;step(r,.6);assert.ok(P.x>x);P.slideT=.1;const a=P.x;step(r,.1);assert.equal(P.x,a);
  r.phase='rest';P.slideT=0;step(r,1);assert.equal(P.x,a);
});
test('两张夜图有可达的首个火盆，换人保留，休整暂停，灭火再续，重试清空',()=>{
  for(const i of [2,6]){
    const r=enter(i),d=r.tower.field,origin={x:P.x,y:P.y},l=closest(d.lights);
    assert.ok(W.lineClear(P.x,P.y,l.x,l.y));assert.ok(d.lights.length>30);
    assert.ok(d.lights.every(a=>!W.blocked(a.x,a.y,10)));assert.equal(d.fuel,0);
    go(l);step(r,.1);assert.equal(d.fuel,35);go(origin);r.swapChar();step(r,3);
    assert.ok(Math.abs(d.fuel-32)<.001);r.phase='rest';const s=d.fuel;step(r,6);assert.equal(d.fuel,s);
    r.phase='wave';step(r,33);assert.equal(d.fuel,0);go(l);step(r,.1);assert.equal(d.fuel,35);
    T.restart(r);assert.equal(game.run.tower.field.fuel,0);
  }
});
test('熔岩定点延时喷发，休整清空，能走出预警',()=>{
  const r=enter(3),hp=r.hp;step(r,1);assert.equal(r.tower.field.vents.length,3);assert.equal(r.hp,hp);
  step(r,1.4);assert.ok(r.hp<hp);r.phase='rest';step(r,.01);assert.equal(r.tower.field.vents.length,0);
  const b=enter(3);step(b,1);P.y-=66;step(b,2);assert.equal(b.hp,hp);
});
test('冰面改变减速距离，跳板按箭头弹射并独立冷却',()=>{
  const r=enter(4),d=r.tower.field;go(closest(d.nodes));step(r,.02);assert.ok(d.ice);
  P.vx=120;P.move(r,.04);assert.ok(P.vx>95);
  const b=enter(5),n=closest(b.tower.field.nodes);go(n);step(b,.1);
  assert.ok(n.until>2);assert.ok((P.x-n.x)*Math.cos(n.dir)+(P.y-n.y)*Math.sin(n.dir)>0);
  P.slideT=.1;step(b,.01);assert.equal(b.tower.field.boost,0);
});
test('荆棘踩中后预警，持火可熄灭已触发的花苞',()=>{
  const r=enter(6),d=r.tower.field,n=closest(d.nodes),hp=r.hp;go(n);step(r,.4);assert.ok(n.trigger);
  d.fuel=7;step(r,.1);assert.equal(n.trigger,0);assert.ok(n.until>15);step(r,1.5);assert.equal(r.hp,hp);
  n.until=0;d.fuel=0;step(r,1.4);assert.ok(r.hp<hp);
});
test('引力潮牵引、坍缩与伤害冷却',()=>{
  const r=enter(7),d=r.tower.field,n=closest(d.nodes),hp=r.hp;
  d.time=4-n.phase+7;P.x=n.x+34;P.y=n.y;step(r,.3);assert.ok(P.x<n.x+34);assert.equal(r.hp,hp);
  go(n);step(r,2.36);assert.ok(r.hp<hp);
});
test('八位守层者收完招式再换武器，锁定红区，唤醒前保留三招，小首领不换武器',()=>{
  // 逐一测试全部八套武器，角色编号和所在楼层相互独立。
  const types=new Set();
  for(const [i,id] of T.kitIds.entries()){
    const f={...T.floors[i],id,look:G.CHARS[id].look};
    const r=enter(f.i);P.god=true;
    const z=Z.spawn(G.TowerCombat.boss(f,25),P.x+52,P.y,25,{});r.bossAlive=z;z.stateT=0;
    const think=dt=>G.TowerCombat.think(z,r,dt,52,true);
    think(.01);assert.equal(z.cue.slot,0);z.hp=z.hpMax/2;think(.1);assert.ok(!z.armed);
    think(.35);think(.01);assert.ok(z.armed);z.stateT=0;think(.01);
    assert.equal(z.cue.weapon,f.i);types.add(z.cue.label);assert.ok(z.cue.time>.8);
    const frozen=JSON.stringify(z.cue.areas);P.x-=12;think(.1);assert.equal(JSON.stringify(z.cue.areas),frozen);
    r.draw(ctx);
    const count=G.TowerCombat.second[f.i][1];
    for(let i=0;i<count;i++){assert.equal(z.cue.turn,i);think(1);}
    assert.equal(z.cue,null);z.stateT=0;think(.01);assert.equal(z.cue.slot,1);
    const mid=Z.spawn(G.TowerCombat.boss(f,5),P.x+70,P.y,5,{});mid.hp=1;mid.stateT=0;
    G.TowerCombat.think(mid,r,.01,70,true);assert.ok(!mid.armed);assert.ok(mid.cue);
  }
  assert.equal(types.size,8);
});

test('远景将上方蓄力的守层者纳入画面，近景仍以玩家为中心',()=>{
  const r=enter(3);P.god=true;
  G.Input.pointer.x=G.CFG.VIEW_W/2;G.Input.pointer.y=G.CFG.VIEW_H/2;
  const z=Z.spawn(G.TowerCombat.boss(T.floors[3],25),P.x,P.y-155,25,{});
  r.bossAlive=z;z.hp=z.hpMax/2;z.stunT=3;
  A.camera(r);for(let j=0;j<100;j++)r.update(1/120);
  r.draw(ctx);assert.ok(r.screenPoint(z.x,z.y-40).y>60);assert.ok(r.screenPoint(P.x,P.y).y<780);
  A.camera(r);for(let j=0;j<100;j++)r.update(1/120);
  r.draw(ctx);assert.ok(Math.abs(r.screenPoint(P.x,P.y).y-G.CFG.VIEW_H/2)<6);
});
