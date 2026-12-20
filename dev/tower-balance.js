// node dev/tower-balance.js [result.json]   固定步长、固定随机数，仅在测试沙盒中锁定训练目标。
'use strict';
const H=require('./harness'),env=H.buildSandbox();
let seed=42;
env.sandbox.Math=Object.create(Math);
env.sandbox.Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const G=H.loadGame(env),{Tower:T,Player:P,Save,Zombies:Z,Bullets:B,Support:S}=G;
const hz=120,dt=1/hz;
const names=T.roster,point={x:1200,y:816};
function run(id,alt,support=null){
  seed=42;G.Sfx.setEnabled(false);Save.data=Save.defaults();
  Save.data.tower=T.validate({cleared:8,weapons:alt?[id]:[]});
  const mate=names.find(k=>k!==id&&k!==support);
  if(!T.start(0,[id,mate],0,support))throw Error(id);
  const r=G.game.run;r.phase='wave';r.wave=1;r.stats.crit=0;r.stats.dodge=0;r.musicScene=null;
  r.aimWorld=()=>({x:point.x+54,y:point.y});
  G.World.tiles.fill(0);
  return r;
}
function fire(id,alt,group,skills,stars){
  const r=run(id,alt);
  if(stars)for(const u of T.extras)if(u.star===id)r.upgradeStacks[u.id]=1;
  const target=group?[[54,0],[49,25],[49,-25],[73,15],[73,-15]]:[[54,0]];
  const units=target.map(([x,y])=>{
    const def=group?G.TowerCombat.mob(T.floors[0],0,1):G.TowerCombat.boss(T.floors[0],25);
    const z=Z.spawn(def,P.x+x,P.y+y,1,{});z.hp=z.hpMax=1e7;z.stunT=999;return z;
  });
  G.Input.pointer.down=true;
  for(let j=0;j<hz*18;j++){
    P.x=point.x;P.y=point.y;
    for(let k=0;k<units.length;k++){units[k].x=P.x+target[k][0];units[k].y=P.y+target[k][1];}
    if(skills&&j>=hz&&j%12===0){
      if(r.skillCd<=0)r.castSkill();
      if(r.stageSkillCd<=0&&!r.stageCast)r.castStageSkill();
    }
    r.update(dt);
  }
  G.Input.pointer.down=false;
  const result=units.reduce((sum,z)=>sum+z.hpMax-z.hp,0)/18;
  if(!Number.isFinite(result)||result<=0)throw Error(id+' '+result);
  return Math.round(result);
}
// 持续压测：24 秒内每 2 秒一发 9 伤敌弹，3 个近身目标，三个掉落物，每 6 秒触发后排换人事件，排除主控自带的回血和护盾，T 在第 4 秒使用一次。
function defense(support){
  const id=names.find(k=>k!==support),r=run(id,false,support);
  const targets=Array.from({length:3},(_,j)=>Z.spawn(G.TowerCombat.mob(T.floors[0],0,1),P.x+48,P.y+j*12,1,{}));
  r.skillCd=9;r.stageSkillCd=12;r.stats.hpMax=200;r.hp=200;r.aimWorld=()=>point;
  const pick=G.Pickups;
  let shots=0;
  for(let j=0;j<hz*24;j++){
    r.time+=dt;P.hurtCd-=dt;r.skillCd=Math.max(0,r.skillCd-dt);r.stageSkillCd=Math.max(0,r.stageSkillCd-dt);
    if(j===hz*4)S.cast(r);
    if(j&&j%(6*hz)===0)S.event(r,'swap');
    if(j%(2*hz)===0){B.spawnEnemy(P.x-62,P.y-10,130,0,9,null);shots++;}
    if(j%(8*hz)===0)pick.spawnCoin(P.x-200,P.y,1);
    if(j%(3*hz)===0)S.event(r,'kill');
    S.tick(r,dt);pick.update(r,dt);
    for(const b of B.list)if(b.life>0)B.update(b,r,dt);
  }
  return {name:support?G.CHARS[support].short:'空位',lead:G.CHARS[id].short,mate:G.CHARS[r.tower.team[1]].short,hp:Math.round(r.hp),shield:Math.round(r.shield),lost:Math.round(r.waveLost),shots};
}
// 移动守层者：第 1 层第 25 波，沿用自由试打的基础倍率，按固定规则追击。计时从放置首领开始。
function duel(id,alt,side){
  const r=run(id,alt),f=T.floors[0];G.TowerArt.layout(f);
  r.wave=25;r.waveTotal=1;r.stats.dmgMul*=1+24*.115;
  for(const u of T.extras)if(u.star===id)r.upgradeStacks[u.id]=1;
  const z=Z.spawn(G.TowerCombat.boss(f,25),P.x+side*134,P.y+(side?0:-115),25,{});
  r.bossAlive=z;r.aimWorld=()=>({x:z.x,y:z.y-z.size*.12});
  const keys=G.Input.keys;
  const clear=()=>{keys.a=keys.d=keys.w=keys.s=false;};
  G.Input.pointer.down=true;
  let i=0;
  for(;i<hz*45&&!P.dead&&!z.dead&&!r.ended;i++){
    const dx=z.x-P.x,dy=z.y-P.y,dist=Math.hypot(dx,dy);
    clear();
    if(dist>52){
      keys.d=dx>14;keys.a=dx< -14;keys.w=dy< -14;keys.s=dy>14;
    }
    if(z.cue&&z.cue.time<.105&&P.slideCd<=0){
      clear();if(Math.abs(dx)>Math.abs(dy))keys.s=dy<0,keys.w=dy>=0;
      else keys.a=dx>=0,keys.d=dx<0;
      P.startSlide(r);
    }
    if(dist<=85&&i%12===0){
      if(r.skillCd<=0)r.castSkill();
      if(!r.stageCast&&r.stageSkillCd<=0)r.castStageSkill();
    }
    r.update(dt);
  }
  G.Input.pointer.down=false;clear();
  return {side,win:!!z.dead,seconds:+(i/hz).toFixed(2),hp:Math.round(r.hp),remaining:Math.round(z.hp)};
}
const weapons=[];
for(const id of names)for(const alt of [false,true]){
  const ch=G.CHARS[id];
  weapons.push({hero:ch.short,name:(alt?G.Armory.alt:G.Armory.primary)(ch).name,
    solo:fire(id,alt,false,false,false),pack:fire(id,alt,true,false,false),
    soloQE:fire(id,alt,false,true,false),packQE:fire(id,alt,true,true,false),
    soloCards:fire(id,alt,false,true,true),packCards:fire(id,alt,true,true,true),duels:[-1,0,1].map(side=>duel(id,alt,side))});
}
const support=[null,...names].map(defense);
console.table(weapons.map(({duels,...row})=>({...row,wins:duels.filter(x=>x.win).length})));console.table(support);
if(process.argv[2])require('fs').writeFileSync(process.argv[2],JSON.stringify({weapons,support},null,2));
