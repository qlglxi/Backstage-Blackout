'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),H=require('./harness');
const env=H.buildSandbox(),G=H.loadGame(env);
const {Tower:T,game,Save,World:W,Player:P,Zombies:Z,Bullets:B}=G;
const base=['anon','sakiko'];
function reset(cleared=0){
  G.Sfx.setEnabled(false);
  Save.data=Save.defaults();Save.data.tower=T.validate({cleared});
}
function enter(i=0,pair=base,deck=0){
  assert.ok(T.start(i,pair,deck));
  P.god=true;
  return game.run;
}
function restore(){Save.data=Save.parseBackup(Save.backup());}
test('旧存档只有初始两人，不能提前用守层角色和专属卡组',()=>{
  reset();
  const old=Save.defaults();delete old.tower;Save.data=Save.parseBackup(JSON.stringify(old));
  assert.equal(T.progress().cleared,0);assert.equal(T.roster.filter(T.available).length,2);
  assert.equal(T.start(1,base),false);assert.equal(T.start(0,base,1),false);
  assert.equal(T.start(0,['anon','anon']),false);
  assert.equal(T.start(0,['anon',T.floors[0].id]),false);
});
test('8 层 200 波、32 场小首领、8 场唤醒、商店和存档接续',()=>{
  reset();const names=new Set(),maps=new Set(),creatures=new Set();
  for(const f of T.floors){
    const deck=f.i?T.decks().findIndex(d=>d.hero===T.floors[f.i-1].id):0;
    const r=enter(f.i,T.progress().team,deck);
    assert.equal(T.progress().cleared,f.i);
    assert.equal(r.wave,0);assert.ok(!W.blocked(P.x,P.y,P.r));
    maps.add(W.tiles.join(''));
    for(let wave=1;wave<=25;wave++){
      r.startWave();
      assert.equal(r.wave,wave);
      const bosses=r.spawnQueue.filter(m=>m.boss);
      assert.equal(bosses.length,wave%5===0?1:0);
      for(const item of r.spawnQueue){
        const d=item.def;
        if(item.boss){assert.equal(!!d.guardian,wave===25);names.add(f.i+"-"+d.name);assert.equal(d.moves.length,4);}
        else creatures.add(d.name);
      }
      r.waveUpdate(120);
      assert.ok(Z.list.length);assert.ok(Z.list.every(z=>z.hp>0&&Number.isFinite(z.speed)&&!W.blocked(z.x,z.y,z.r)));
      for(const z of Z.list)Z.kill(z,r);
      if(wave===25){assert.ok(T.available(f.id));assert.equal(r.tower.victory,true);}
      r.update(1/120);
      while(r.phase==='levelup')r.pickCard(0);
      if(r.phase==='wave')r.update(1/120);
      if(wave%5===0&&wave<25){assert.equal(r.phase,'shop');r.closeShop();}
      if(wave<25)assert.equal(r.phase,'rest');
    }
    restore();assert.equal(T.progress().pending.floor,f.i);assert.equal(T.progress().cleared,f.i+1);
    assert.equal(T.start(f.i,base),false);assert.ok(T.keep({}));restore();
    if(f.i===0){assert.equal(T.start(1,base),false);assert.ok(G.MapleAlbum.commit(0));restore();}
    assert.ok(T.available(f.id));assert.equal(T.roster.filter(T.available).length,3+f.i);
    assert.equal(T.budget(f.i),5+f.i);
  }
  assert.equal(names.size,40);assert.equal(maps.size,8);assert.equal(creatures.size,16);
});
test('第一层 5 点，以后每层加 1 点，首级 1 点后续半点，能只选部分等级',()=>{
  reset(1);
  const p=T.progress();
  p.pending={floor:0,stacks:{dmg:7,atkspd:4,hp:3,live_meteor:1}};
  restore();
  assert.equal(T.points({dmg:3})/2,2);
  assert.equal(T.keep({dmg:8}),false);assert.equal(T.keep({dmg:7,atkspd:2}),false);
  assert.equal(T.keep({dmg:1.5}),false);assert.equal(T.keep({regen:1}),false);
  assert.ok(T.keep({dmg:3,atkspd:3,live_meteor:1}));restore();
  assert.ok(G.MapleAlbum.commit(1));restore();
  const r=enter(1);
  assert.equal(r.upgradeStacks.hp,undefined);assert.equal(r.upgradeStacks.dmg,3);
  assert.ok(Math.abs(r.stats.dmgMul-1.18**3)<1e-6);
  assert.ok(r.riffs);assert.equal(r.picks,0);
  game.restartCurrent();assert.equal(game.run.tower.floor.i,1);assert.equal(game.run.upgradeStacks.dmg,3);
  game.startRun('anon');assert.equal(game.run.tower,null);assert.equal(game.run.stats.dmgMul,1);
});
test('10 人任意双人编队，首发与换人双向正常，不串到经典模式',()=>{
  reset(8);
  let n=0;
  for(const [i,a] of T.roster.entries())for(const b of T.roster.slice(i+1)){
    const r=enter(0,[a,b]);
    assert.equal(r.charId,a);assert.equal(r.other().id,b);
    r.swapChar();assert.equal(r.charId,b);r.swapCd=0;r.swapChar();assert.equal(r.charId,a);n++;
  }
  assert.equal(n,45);
  game.startRun('sakiko');const r=game.run;r.swapChar();assert.equal(r.charId,'anon');
});
test('守层者与队友均可普攻和发动三招，锁定区、绘制和冷却不产生无效值',()=>{
  reset(8);
  for(const f of T.floors){
    const r=enter(f.i,[f.id,'anon'],T.decks().findIndex(d=>d.hero===f.id));
    assert.equal(r.cardPool.name,f.deck);assert.ok(r.cardPool.ids.size>=100);
    assert.equal(T.cards(r).filter(u=>u.star).length,8);
    r.phase='wave';r.wave=25;
    const z=Z.spawn(G.TowerCombat.boss(f,25),P.x+52,P.y,25,{});
    z.hp=z.hpMax=99999;r.bossAlive=z;
    const slots=new Set();
    for(let k=0;k<1800;k++){
      Z.update(z,r,1/120);if(z.cue)slots.add(z.cue.slot);
    }
    assert.equal(slots.size,4,f.id);
    r.aimWorld=()=>({x:z.x,y:z.y});
    r.playerAttack();r.castSkill();r.castStageSkill();r.musicScene.energy=100;
    assert.ok(G.Finale.cast(r));
    assert.ok(r.skillCd>0&&r.weaponCd>0&&r.stageSkillCd>0);
    for(let k=0;k<130;k++)r.update(1/120);
    assert.equal(r.musicScene.energy,0);assert.ok(Number.isFinite(z.hp)&&z.hp<99999,f.id);
    assert.ok(B.list.every(b=>Number.isFinite(b.x+b.y+b.dmg)));
    r.draw(env.sandbox.document.createElement('canvas').getContext('2d'));
  }
});
test('第一层有默认剧情，其他层未挂接，首层结束前死亡不解锁新人物',()=>{
  reset();
  assert.ok(G.TowerStory.opening.length&&G.TowerStory.after[0].length);assert.ok(G.TowerStory.after.slice(1).every(v=>v.length===0));
  const r=enter();r.wave=24;r.startWave();r.waveUpdate(1);r.settleRun(true);restore();
  assert.equal(T.progress().cleared,0);assert.ok(!T.available(T.floors[0].id));
});

test('最终层可将强化带回首层，存档忽略超预算等级和即时回血',()=>{
  reset(8);
  const p=T.progress();
  p.pending={floor:7,stacks:{dmg:5,hp:2,heal:2}};
  p.kept[1]={dmg:7,hp:3};
  restore();
  assert.ok(!T.progress().pending.stacks.heal);
  assert.equal(Object.keys(T.inheritance(1)).length,0);
  assert.ok(T.keep({dmg:5}));restore();
  const r=enter(0,[T.floors[7].id,'sakiko']);
  assert.equal(r.upgradeStacks.dmg,5);assert.equal(r.upgradeStacks.hp,undefined);
});
test('八种远程小怪的弹道不同，专属卡不再统一提高招式伤害',()=>{
  reset(8);const paths=new Set();
  for(const f of T.floors){
    const r=enter(f.i,[f.id,'anon']);
    const z=Z.spawn(G.TowerCombat.mob(f,1,3),P.x+69,P.y,3,{});
    z.shotCd=0;r.wave=3;z.hp=999999;
    Z.update(z,r,1/120);
    assert.ok(B.list.length);
    paths.add(B.list.map(b=>[Math.round(b.vx),Math.round(b.vy),b.track].join(',')).join('/'));
    B.reset();r.aimWorld=()=>({x:z.x,y:z.y});
    const startX=P.x,startY=P.y;r.stats.crit=0;
    function damage(action){
      P.x=startX;P.y=startY;z.x=P.x+53;z.y=P.y;
      B.reset();const start=z.hp;
      action();
      return start-z.hp+B.list.reduce((total,b)=>total+b.dmg,0);
    }
    const atk=()=>G.TowerCombat.attack(r,r.char(),0,1,false);
    const q=()=>G.TowerCombat.skill(r,50);
    const baseAtk=damage(atk);const baseQ=damage(q);
    r.musicScene.energy=100;
    G.TowerCombat.ultimate(r);const u=r.tower.ultimate;r.tower.ultimate=null;
    for(const card of T.cards(r).filter(c=>c.star))r.upgradeStacks[card.id]=1;
    assert.ok(Number.isFinite(damage(atk)+baseAtk),f.title);
    assert.ok(Number.isFinite(damage(q)+baseQ),f.title);
    r.musicScene.energy=100;G.TowerCombat.ultimate(r);
    assert.equal(r.tower.ultimate.left,u.left);assert.equal(r.tower.ultimate.power,u.power);
  }
  assert.equal(paths.size,8);
});

test('守层者蓄力的预告线与实际发射的角度、数量一致',()=>{
  reset(8);
  for(const f of T.floors){
    const r=enter(f.i);r.phase='wave';r.wave=25;
    const z=Z.spawn(G.TowerCombat.boss(f,25),P.x+50,P.y,25,{});
    z.stateT=0;
    for(let k=0;k<6;k++){
      z.stateT=0;z.x=P.x+50;z.y=P.y;
      G.TowerCombat.think(z,r,.001,50,true);
      while(z.cue){
        const q=z.cue;
        const dirs=G.TowerCombat.directions(q.kind,q.a,q.turn,true);
        r.time+=q.time+.01;B.reset();G.TowerCombat.think(z,r,q.time+.01,50,true);
        assert.equal(z.motion.slot,q.slot);
        if(q.areas.length)continue;
        assert.equal(B.list.length,dirs.length);
        for(const [i,b] of B.list.entries()){
          assert.ok(Math.cos(Math.atan2(b.vy,b.vx)-dirs[i])>.999999);
        }
      }
    }
  }
});
test('唤醒角色的三拍、滑步、受击、换人和大招动作不会改写判定位置',()=>{
  reset(8);
  const ctx=env.sandbox.document.createElement('canvas').getContext('2d');
  for(const f of T.floors){
    const r=enter(f.i,[f.id,'anon']);r.phase='wave';
    for(let k=1;k<=3;k++){
      r.weaponCd=0;r.playerAttack();
      assert.equal(r.tower.motion.beat,k);
      assert.equal(r.tower.motion.slot,0);r.time+=.25;
    }
    r.castSkill();assert.equal(r.tower.motion.slot,1);
    r.castStageSkill();r.updateStageSkill(.16);assert.equal(r.tower.motion.slot,2);
    r.musicScene.energy=100;G.Finale.cast(r);assert.equal(r.tower.motion.slot,3);
    const x=P.x,y=P.y;
    for(let j=0;j<8;j++){
      P.renderAngle=j*Math.PI/4;P.flash=j===1?.15:0;P.slideT=j===2?.1:0;
      G.TowerMotion.player(ctx,r,P.pose(r));G.TowerMotion.preview(ctx,r.char(),.6,j%4);
      assert.equal(P.x,x);assert.equal(P.y,y);
    }
    r.swapChar();assert.equal(r.tower.motion,null);
    G.TowerCombat.tick(r,.4);assert.equal(r.tower.motion,null);
  }
});
test('收拍合声只在末拍实际命中时生效，扇射的多枚音弹共用一次回复',()=>{
  reset(8);
  const f=T.floors[2],r=enter(2,[f.id,'anon']);r.wave=2;r.phase='wave';r.hp=40;
  const z=Z.spawn(G.TowerCombat.mob(f,0,2),P.x+11,P.y,2,{});z.hp=5000;
  r.aimWorld=()=>({x:z.x,y:z.y});r.stats.stageFinalHeal=4;r.castStageSkill();
  for(let i=0;i<3;i++){
    B.reset();r.updateStageSkill(i?.34:.16);
    assert.equal(B.list.length,5);
    if(i===2)assert.equal(r.hp,40);
    for(const b of B.list)B.update(b,r,.005);
    assert.equal(r.hp,i===2?44:40);
  }
});
