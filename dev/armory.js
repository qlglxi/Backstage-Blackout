'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),H=require('./harness');
const env=H.buildSandbox(),G=H.loadGame(env);
const {Tower:T,game,Save,Player:P,Zombies:Z,Bullets:B,Instruments:I,Signature:S}=G;
const id=i=>i===8?'anon':i===9?'sakiko':T.kitIds[i];
function start(i,levels=[1,1,1,1]){
  Save.data=Save.defaults();Save.data.tower=T.validate({cleared:8,weapons:[id(i)]});G.Sfx.setEnabled(false);
  assert.ok(T.start(0,[id(i),i===8?'sakiko':'anon'],i+1));
  const r=game.run;
  r.time=1;r.wave=3;r.phase='wave';r.stats.crit=0;
  r.aimWorld=()=>({x:P.x+40,y:P.y});
  levels.forEach((n,k)=>{if(n)r.upgradeStacks['star_'+i+'_'+k]=n;});
  return r;
}
function spawn(x=42,y=0){
  const z=Z.spawn(G.TowerCombat.mob(T.floors[0],0,3),P.x+x,P.y+y,3,{});
  z.hp=z.hpMax=50000;return z;
}
function shoot(r){r.weaponCd=0;r.playerAttack();}
function advance(r,t){
  for(let k=0;k<t*120;k++){
    r.time+=1/120;G.TowerCombat.tick(r,1/120);
    for(const b of B.list.slice())if(b.life>0)B.update(b,r,1/120);
  }
}
test('双武器各十把，旧档默认原武器，过滤未解锁和未知角色，重试保留',()=>{
  const names=T.roster.flatMap(id=>[G.Armory.alt(G.CHARS[id]).name,G.Armory.primary(G.CHARS[id]).name]);
  assert.equal(new Set(names).size,20);
  assert.deepEqual([...T.validate({weapons:['anon','anon','fake',id(2)]}).weapons],['anon']);
  assert.equal(T.validate().weapons.length,0);
  const r=start(8);assert.ok(G.Armory.active(r));r.swapChar();assert.ok(!G.Armory.active(r));
  assert.ok(T.restart(r));assert.ok(G.Armory.active(game.run));
});
test('爱音长枪穿透前排，避开侧面，触发多弦刃',()=>{
  const r=start(8),z=spawn(112),side=spawn(0,55);
  shoot(r);assert.ok(z.hp<z.hpMax);assert.equal(side.hp,side.hpMax);assert.equal(r.tower.gear.picks,1);
  r.tower.gear.picks=3;shoot(r);assert.equal(B.list.filter(b=>b.kind==='chord-blade').length,2);
});
test('祥子管风琴交叉齐射与键盘追奏',()=>{
  const r=start(9);spawn(92);shoot(r);
  assert.equal(B.list.length,2);assert.ok(B.list[0].vy*B.list[1].vy<0);
  shoot(r);shoot(r);assert.equal(B.list.length,8);assert.equal(r.tower.gear.keys.length,4);
  r.castStageSkill();assert.equal(B.list.filter(b=>b.kind==='key-echo').length,4);
});
test('香澄交叉双箭各叠一颗星，保留短滑',()=>{
  const r=start(0),z=spawn(70);shoot(r);assert.ok(r.tower.gear.step);advance(r,.23);assert.equal(z.stars,2);
});
test('爽世逐个传导，普通拍不会重复命中或超出三人',()=>{
  const r=start(1),group=[spawn(34),spawn(59),spawn(83),spawn(112)];shoot(r);
  assert.equal(group.filter(z=>z.hp<z.hpMax).length,3);
});
test('乐奈双刀 · Q 击杀刷新并保留强化普攻和滑步重置',()=>{
  const r=start(2),z=spawn();z.hp=1;P.slideCd=2;
  r.castSkill();assert.ok(z.dead);assert.equal(r.skillCd,0);assert.equal(P.slideCd,0);
  assert.equal(r.tower.gear.charges,2);
});
test('乐奈换人后原地回斩只结算一次',()=>{
  const r=start(2),z=spawn();shoot(r);const n=z.hp;assert.ok(n<z.hpMax);
  r.swapChar();advance(r,.27);assert.ok(z.hp<n);const end=z.hp;advance(r,.3);assert.equal(z.hp,end);
});
test('立希三震同次蓄鼓，延迟命中后依旧记给立希',()=>{
  const r=start(3),z=spawn(100);shoot(r);assert.equal(r.tower.gear.drums,0);
  r.swapChar();advance(r,.13);const n=z.hp;advance(r,.14);assert.ok(z.hp<n);assert.equal(r.tower.gear.drums,1);
});
test('友希那同时锁定三个不同方向，分开叠霜',()=>{
  const r=start(4),all=[spawn(42),spawn(-35),spawn(0,51)];shoot(r);assert.ok(all.every(z=>z.ice===1));
});
test('心礼盒延迟炸开，彩球继承弹跳强化',()=>{
  const r=start(5);shoot(r);assert.equal(B.list.length,0);advance(r,.21);
  assert.equal(B.list.length,6);assert.ok(B.list.every(b=>b.bounces===2));
});
test('睦贯穿箭沿线种花',()=>{
  const r=start(6);spawn(36);spawn(95);shoot(r);advance(r,.28);assert.equal(r.tower.gear.flowers.length,2);
});
test('灯引力铃向内牵引并放出储存音符',()=>{
  const r=start(7),z=spawn(75);r.tower.gear.notes=5;shoot(r);
  assert.ok(z.x<P.x+75);assert.equal(r.tower.gear.salvo,5);assert.equal(r.tower.gear.notes,2);
});

test('V 只在自由试打生效，保留蓄力和冷却，不改变队友武器',()=>{
  const r=start(8);G.Armory.switchTrial(r);assert.ok(G.Armory.active(r));
  r.tower.freeTrial=true;r.tower.gear.picks=2;r.weaponCd=.22;
  G.Armory.switchTrial(r);assert.ok(!G.Armory.active(r));assert.equal(r.weaponCd,.22);
  assert.equal(r.tower.gear.picks,2);assert.equal(r.tower.weapons.length,0);
  r.swapChar();G.Armory.switchTrial(r);assert.equal(r.tower.weapons[0],'sakiko');
  r.finale={};G.Armory.switchTrial(r);assert.ok(G.Armory.active(r));
});
