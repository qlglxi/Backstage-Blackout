'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const H = require('./harness');
const G = H.loadGame(H.buildSandbox());
const P = G.Player, Z = G.Zombies, B = G.Bullets;
const cards = G.UPGRADES.filter(u=>u.event);
const get = id=>cards.find(u=>u.id==='live_'+id);
const start = () => {
  G.game.startRun('anon');
  const r = G.game.run;
  r.startWave();
  P.reset(1200,806);
  return r;
};

// 每张新卡单独接入。快照排除内部计数器、待执行队列和特效，
// 只在出现可观察的战斗变化后通过。事件分发点另外使用实战测试。
function snapshot(r,e) {
  const result = [r.hp,r.stats.hpMax,r.shield,r.revivesLeft,r.skillCd,r.swapCd,r.stageSkillCd,
    r.weaponCd,r.nextHitMul,r.coins,P.hurtCd,P.slideCd,P.x,P.y,e.dmg,e.mul,e.v,
    ...['power','tempo','speed','guard'].map(k=>G.Riffs.factor(r,k)),
    ...B.list.flatMap(b=>[b.friendly,b.life,b.x,b.y,b.dmg,b.vx,b.vy]),
    ...Z.list.flatMap(z=>[z.x,z.y,z.hp,z.armor,z.slow,z.slowT,z.shotCd,z.stunT,z.burnT]),
    ...G.Pickups.orbs.concat(G.Pickups.coins).flatMap(o=>[o.x,o.y,o.v]),
    ...r.spawnQueue.flatMap(item=>[item.t,item.elite]),
    ...r.shopOffer.flatMap(o=>[o.price,o.desc]),r.stats.dmgMul,r.stageCast?.damage,r.stageCast?.after];
  if (e.performer) result.push(e.track,e.x,e.y,e.angle,e.damage,e.after,e.remaining,e.interval,e.range,e.arc);
  for(const key of result) if(typeof key==='number') assert.ok(Number.isFinite(key),'非有限数值');
  return JSON.stringify(result);
}

function demonstrate(u) {
  const r=start();
  r.wave=5;r.waveLost=0;r.spawnTimer=6;r.lastEntrance=2;
  r.spawnQueue=[{boss:true,t:1.2},...Array.from({length:8},(_,i)=>({id:'walker',t:i+1}))];
  r.upgradeStacks.dmg=1;
  r.shopOffer=G.SHOP.items.slice(0,4).map(x=>({...x}));
  r.aimWorld=()=>({x:P.x+52,y:P.y});
  G.Pickups.spawnOrb(1250,820,8); G.Pickups.spawnCoin(1250,824,5);
  u.apply(r);u.apply(r);
  assert.equal(r.riffs.events[u.event].length,1);
  for(let i=0;i<36;i++){
    const low=i%3===1;
    r.time=6+i*0.28;
    P.reset(1200,806);
    P.slideCd=i%3?1.9:0;P.slideT=i%4===0?0.1:0;P.vx=165;
    r.hp=low?18:i%3===2?r.stats.hpMax:88;r.shield=i%3===0?110:0;
    r.skillCd=i%4===0?0:5;r.swapCd=i%4===0?0:4;r.stageSkillCd=9;
    r.weaponCd=0.32;r.nextHitMul=1;r.coins=i%2?0:100;r.xp=6;r.level=1;
    r.charId=i%2?'anon':'sakiko';
    const c={x:1200,y:806,performer:'anon',beat:i%3+1,remaining:2-i%3,
      interval:0.35,after:0.14,angle:0,damage:32,range:120,arc:2,direction:true};
    r.stageCast=i%3?c:null;
    if(i===0||i===2||i===3||i===6||i===7){
      Z.list.length=0;
      if(i!==2)for(let j=0;j<(i===6?1:7);j++){
        const z=Z.spawn(G.ENEMIES.spitter,1232+j*5,806,2,{elite:true});
        z.hpMax=120;z.shotCd=0.4;
      }
    }
    if(!Z.list.length&&u.event==='hit')continue;
    const z=Z.list[0]||{x:1245,y:806,def:G.ENEMIES.walker,xp:16,hpMax:120};
    r.bossAlive=z;
    z.hp=low?12:120;z.slow=0.6;z.burnT=1.5;z.x=i===5?1360:1232;
    if(u.id==='live_edge'||u.id==='live_gatekeeper'){
      const wall=G.World.blocked;
      if(!wall(z.x,z.y,z.r+12)){
        for(let y=806;y>1;y-=2)if(wall(1200,y,z.r+10)&&!wall(1200,y,z.r)){
          z.x=1200;z.y=y;P.y=y+30;break;
        }
      }
    }
    if(u.id==='live_tag')z.hp=120;
    if(u.id==='live_spark'&&Z.list[1])Z.list[1].burnT=0;
    B.list.length=0;
    B.spawnEnemy(P.x+20,P.y,40,0,7,z);
    B.spawn(P.x-12,P.y,80,0,9);
    const hit={z,dmg:low?100:10,crit:i===0,mul:1,a:i%2?Math.PI:0,v:i%2?6:35,t:i,
      lost:low?22:0,blocked:16};
    if(u.id==='live_critical')hit.crit=i===0;
    if(u.id==='live_shell')hit.blocked=32;
    if(u.id==='live_redEcho')hit.lost=20;
    if(u.id==='live_chase')z.x=P.x+120;
    if(u.id==='live_fill')z.xp=25;
    if(u.id==='live_distant')G.Pickups.orbs[0].x=1350;
    if(u.id==='live_upbeat')P.skillT=0.3;
    if(u.id==='live_silence')r.hp=40;
    if(u.id==='live_hold'||u.id==='live_reset')r.time+=2*i;
    if(u.id==='live_carry')r.shield=30;
    if(u.id==='live_fourCorner'){z.x=P.x+58;z.y=P.y+58;}
    if(u.id==='live_metronome')r.time+=1.3*i;
    const e=({skill:P,slide:{...hit,x:P.x,y:P.y},perfect:P,beat:c,stage:c,tick:P,kill:z,
      wave:r.wave,clear:r.wave,shop:r.shopOffer,swap:r.charId})[u.event]||hit;
    if(u.id==='live_stride')P.x+=i*12;
    const before=snapshot(r,e);
    G.Riffs.emit(r,u.event,e);
    if(snapshot(r,e)!==before)return true;
    if(r.riffs.jobs.length){
      if(['live_chase','live_reverseHall','live_route','live_crossfire'].includes(u.id))P.x+=u.id==='live_route'?180:70;
      const pending=snapshot(r,e);
      for(const job of r.riffs.jobs.splice(0))job.fn();
      if(snapshot(r,e)!==pending)return true;
    }
  }
  return false;
}

test('239 张机制卡逐张注册、触发并产生战斗变化',()=>{
  assert.equal(cards.length,239);
  const failed=cards.filter(u=>!demonstrate(u)).map(u=>u.id);
  assert.deepEqual([...failed],[]);
});

test('各模式都能抽到两种卡，满层、专属、模式限制和重试状态正确',()=>{
  for(const mode of ['normal','relay','encore']){
    start();
    if(mode==='relay')G.game.startRelay('anon',[]);
    if(mode==='encore')G.game.startEncore('anon');
    const r=G.game.run;
    r.pendingLevels=1;
    r.openLevelUp();
    const first=r.cards[1];
    assert.ok(first.event);
    r.pickCard(1);
    assert.ok(r.riffs.events[first.event]);
    for(let i=0;i<400;i++){
      r.openLevelUp();
      assert.equal(new Set(r.cards.map(u=>u.id)).size,3);
      assert.ok(!r.cards[0].event&&r.cards[1].event);
      for(const u of r.cards){
        assert.notEqual(u.id,first.id);
        assert.ok(!u.charOnly||u.char==='anon');
        if(mode!=='normal')assert.ok(!['coin','wave','shop','clear'].includes(u.event)&&u.mode!=='normal');
        if(mode==='relay')assert.ok(!['orb','kill'].includes(u.event)&&u.mode!=='crowd');
      }
    }
    G.game.restartCurrent();
    assert.equal(G.game.run.riffs,null);
  }
});

test('实战路径包括普通攻击、命中和击倒，追加音符不触发额外直接命中',()=>{
  const r=start();
  for(const id of ['back','debut','tri'])get(id).apply(r);
  r.stats.crit=0;r.hp=30;
  r.musicScene.time=.25; // 在两拍之间出手，单独验证卡牌倍率。
  r.playerAttack();
  assert.equal(r.musicScene.total,0);
  assert.ok(B.list.some(b=>b.kind==='riff'));
  const z=Z.spawn(G.ENEMIES.walker,P.x+30,P.y,1);
  z.hp=z.hpMax=26;
  assert.equal(Z.damage(z,10,r,true),16.5);
  assert.equal(Z.damage(z,10,r,false,'riff'),10);
  assert.ok(z.dead);
  assert.equal(r.hp,33);
});

test('技能、换人、滑步、精准滑步和延迟效果通过实际动作触发',()=>{
  const r=start();
  for(const id of ['tunnel','battery','vault','clapback','after'])get(id).apply(r);
  r.castSkill();
  assert.ok(B.list.some(b=>b.kind==='riff'&&b.pierce===8));
  r.hp=40;
  P.startSlide(r);
  assert.ok(B.list.some(b=>b.kind==='riff'&&b.pierce===3));
  assert.ok(r.riffs.jobs.length);
  const hp=r.hp;
  P.hurt(r,10);
  assert.ok(r.hp>hp);
  r.swapChar();
  assert.equal(P.slideCd,0);
  G.game.startRun('anon');
  for(let i=0;i<90;i++)r.update(G.CFG.SIM_STEP);
  assert.equal(B.list.length,0);
});

test('演出技实际首拍移台，逐拍扩大，结束后不改原始技能表',()=>{
  const r=start();
  for(const id of ['spot','expand','speedMix'])get(id).apply(r);
  Z.spawn(G.ENEMIES.brute,P.x+100,P.y,1);
  const range=r.char().stageSkill.range;
  r.castStageSkill();
  r.updateStageSkill(G.CFG.SIM_STEP);
  assert.equal(r.stageCast.x,P.x+45);
  assert.equal(r.stageCast.range,range+14);
  r.updateStageSkill(2);
  assert.equal(r.stageCast,null);
  assert.equal(r.char().stageSkill.range,range);
});

test('挡伤、扣血统计与一次保命生效，无伤奖励不会误发',()=>{
  const r=start();
  for(const id of ['rescue','relayHit','perfectWave'])get(id).apply(r);
  r.upgradeStacks.dmg=1;r.swapCd=4;r.hp=60;
  P.hurt(r,1000);
  assert.equal(r.hp,1);
  assert.equal(r.waveLost,59);
  assert.equal(r.swapCd,0);
  r.endWave();
  assert.equal(r.upgradeStacks.dmg,1);
  r.startWave();
  assert.equal(r.waveLost,0);
  r.endWave();
  assert.equal(r.upgradeStacks.dmg,2);
  P.hurtCd=0;P.hurt(r,1000);
  assert.ok(r.ended);
});

test('经验球和金币拾取、开场、商店价格与赠品选卡按实战流程生效',()=>{
  const r=start();
  for(const id of ['early','coupon','soundTest','sponsor','doubleBuy'])get(id).apply(r);
  G.Pickups.spawnOrb(P.x,P.y,3);
  G.Pickups.spawnCoin(P.x,P.y,2);
  G.Pickups.update(r,G.CFG.SIM_STEP);
  assert.equal(r.xp,6);
  assert.equal(r.coins,8);
  r.startWave();
  assert.equal(r.nextHitMul,2);
  r.openShop();
  assert.equal(Math.min(...r.shopOffer.map(o=>o.price)),0);
  assert.ok(G.SHOP.items.every(o=>o.price>0));
  r.coins=500;
  r.buyShopItem(1);
  assert.ok(r.pendingLevels>0);
  r.closeShop();
  assert.equal(r.phase,'levelup');
  while(r.pendingLevels)r.pickCard(0);
  assert.equal(r.phase,'rest');
});

