'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),H=require('./harness');
const env=H.buildSandbox(),G=H.loadGame(env),{game,Tower:T,Save,Zombies:Z,Field:F,Player:P}=G;
function start(i){
  G.Sfx.setEnabled(false);Save.data=Save.defaults();Save.data.tower=T.validate({cleared:8});
  assert.ok(T.start(i,['anon','sakiko']));
  const r=game.run;r.stats.crit=0;r.stats.dodge=0;r.shield=0;r.wave=1;r.phase='wave';
  F.tick(r,0);return r;
}
test('战报排除溢出伤害，区分陷阱和攻击，换人保留，重开清零',()=>{
  const r=start(0),f=T.floors[0],a=r.tower.report;
  const z=Z.spawn(G.TowerCombat.mob(f,0,1),P.x,696,1,{}),b=Z.spawn(G.TowerCombat.boss(f,5),P.x,696,5,{});
  Z.damage(z,5,r);F.tick(r,3.95);assert.equal(a.trapKills,1);assert.equal(a.bossHits,1);
  assert.equal(a.total,z.hpMax+b.hpMax*.3);assert.equal(a.trap,a.total-5);
  Z.damage(b,1e6,r);assert.equal(a.total,z.hpMax+b.hpMax);
  r.swapChar();assert.equal(a,r.tower.report);T.restart(r);assert.equal(game.run.tower.report.total,0);
});
test('机关受击区分护盾，残血只统计实际损失',()=>{
  const r=start(0),a=r.tower.report;r.hp=9;r.shield=6;
  P.y=696;F.tick(r,3.95);assert.equal(a.shield,6);assert.equal(a.trapLost,9);assert.equal(a.lost,9);
});
test('喷口重叠提示最早危险，考虑保护剩余时长、镜头及安全边界',()=>{
  const r=start(3),d=r.tower.field;d.hit=0;
  d.vents=[.72,.16].map(end=>({x:P.x,y:P.y,end,rad:33}));
  assert.equal(F.threat(r).left,.16);F.camera(r);assert.equal(F.threat(r).left,.16);
  P.slideT=.2;assert.equal(F.threat(r).left,.72);
  P.x+=37;assert.equal(F.threat(r),null);
});
test('荆棘和坍缩提示在原地触发，跨过坍缩时刻只结算一次',()=>{
  for(const i of [6,7]){
    const r=start(i),d=r.tower.field,n=d.nodes[0];d.nodes=[n];d.hit=0;
    P.x=n.x;P.y=n.y;
    if(i===6)n.trigger=.4;else d.time=6.59-n.phase;
    assert.ok(F.threat(r));F.tick(r,i===6?.41:.02);assert.equal(F.threat(r),null);
    const loss=r.tower.report.trapLost;assert.ok(loss>0);F.tick(r,.02);assert.equal(r.tower.report.trapLost,loss);
  }
});
