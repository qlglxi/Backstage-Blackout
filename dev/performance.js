'use strict';
const H=require('./harness');
const test=require('node:test');
const assert=require('node:assert/strict');
const G=H.loadGame(H.buildSandbox());
const {Music:M,game,Player:P,Bullets:B,Zombies:Z}=G;
function fresh(hero='anon'){
  G.Input.clear();G.Save.data.setlist=M.settings();game.startRun(hero);
  const r=game.run;
  r.stats.crit=0;
  r.aimWorld=()=>({x:P.x+100,y:P.y});
  return r;
}
function dummy(distance){
  const z=Z.spawn(G.ENEMIES.walker,P.x+distance,P.y+7,1,{});
  z.hpMax=z.hp=100000;
  return z;
}
function fire(r){r.weaponCd=0;r.playerAttack();}
function tap(r,beat,late=0){
  const s=r.musicScene;
  s.time=beat*60/s.card.bpm+late;
  return M.tap(r);
}
test('三拍回扫、第三击范围和倍率，停手与换人重置，滑步直连重拍',()=>{
  const r=fresh(),z=dummy(100);
  fire(r);assert.equal(P.beat,1);
  fire(r);assert.equal(P.beat,2);
  assert.equal(z.hp,z.hpMax);
  fire(r);assert.equal(P.beat,3);
  assert.ok(Math.abs(z.hpMax-z.hp-34*1.35)<0.001);
  fire(r);fire(r);r.time+=1.1;fire(r);
  assert.equal(P.beat,1);
  assert.ok(P.startSlide(r));fire(r);assert.equal(P.beat,3);
  r.swapChar();assert.equal(r.phrase.beat,0);
});
test('祥子和弦固定多两枚，伤害正确，复用弹体时样式归零',()=>{
  const r=fresh('sakiko');r.stats.multi=3;
  fire(r);fire(r);fire(r);
  assert.equal(B.list.length,14);
  assert.equal(B.list.filter(b=>b.voice).length,2);
  const note=B.list.at(-1);
  assert.equal(note.dmg,24*0.35);
  B.pool.push(B.list.pop());
  assert.equal(B.spawn(1,1,1,1,1,{}).phrase,0);
  assert.equal(note.voice,0);
});
test('逐级加伤，16 连达到 S，四拍场景效果不打断连击，间接伤害不二次加成',()=>{
  const r=withChart(),s=r.musicScene,z=dummy(45);
  r.hp=70;
  for(let i=0;i<=17;i++){
    if(i)tap(r,i);
    const expected=i>=16?1.5:i>=12?1.32:i>=8?1.2:i>=4?1.12:i?1.05:1;
    const hp=z.hp;
    Z.damage(z,100,r);
    assert.ok(Math.abs(hp-z.hp-100*expected)<1e-8);
    assert.equal(s.combo,i);
  }
  assert.equal(s.grade.letter,'S');assert.equal(s.rewards,4);assert.equal(r.hp,94);
  const hp=z.hp;Z.damage(z,100,r,false,'burn');assert.equal(hp-z.hp,100);
  tap(r,18,0.13);assert.equal(s.grade.letter,'A');assert.equal(s.best,17);
  const afterMiss=z.hp;
  Z.damage(z,100,r);
  assert.ok(Math.abs(afterMiss-z.hp-132)<1e-8);
});
test('同一拍只扣一次，漏拍逐档下降，按错后重新累计四拍',()=>{
  const r=withChart(),s=r.musicScene;
  for(let i=0;i<21;i++)tap(r,i);
  assert.equal(s.grade.letter,'S');
  tap(r,21,-0.14);
  assert.equal(s.verdict,'EARLY');
  tap(r,21);
  M.frame(r,0.13,false);
  assert.equal(s.grade.letter,'A');
  assert.equal(s.combo,12);
  assert.equal(s.chain,0);
  for(const grade of ['B','C','D']){
    M.frame(r,0.5,false);
    assert.equal(s.grade.letter,grade);
    M.frame(r,0,false);
    assert.equal(s.grade.letter,grade);
  }
  const rewards=s.rewards;
  for(let i=25;i<28;i++)tap(r,i);
  assert.equal(s.grade.letter,'C');
  assert.equal(s.rewards,rewards);
  assert.equal(tap(r,28),'LIVE ×4');
  assert.equal(s.rewards,rewards+1);
  M.frame(r,2,false);
  assert.equal(s.grade.letter,'F');
  assert.equal(s.best,21);
});
test('普通曲与高速曲都按毫秒判定，边界包含在内',()=>{
  for(const bpm of [97,120,200,240]){
    const r=withChart(),s=r.musicScene;
    s.card={...s.card,bpm};
    assert.equal(tap(r,1,-0.060),'PERFECT');
    assert.equal(tap(r,2,0.060),'PERFECT');
    assert.equal(tap(r,3,-0.120),'GOOD');
    s.time=4*60/bpm+0.120;
    M.frame(r,0,false);
    assert.equal(M.tap(r),'LIVE ×4');
    assert.equal(tap(r,5,0.120),'GOOD');
    tap(r,6,0.121);
    assert.equal(s.grade.letter,'D');
  }
});
test('震动幅度与叠加上限减半',()=>{
  fresh();
  G.fx.addShake(1.2);assert.equal(G.fx.shake,0.6);
  G.fx.addShake(8);assert.equal(G.fx.shake,4);
});
test('实按空格只踩拍，Q 只放技能，按住空格不连发也不跳过商店',()=>{
  const env=H.buildSandbox(),g=H.loadGame(env),drive=H.makeDriver(env,g);
  const key=(type,code)=>env.sandbox.document.dispatch(type,{code,preventDefault(){}});
  const press=code=>{key('keydown',code);key('keyup',code);};
  g.Sfx.setEnabled(false);
  for(const hero of ['anon','sakiko']){
    g.game.startRun(hero);
    const r=g.game.run,s=r.musicScene;
    const frames=n=>drive(n,r,{auto:false});
    frames(3);
    press('KeyF');frames(1);
    assert.equal(s.total,0);
    key('keydown','Space');frames(1);
    assert.equal(s.total,1);
    assert.equal(r.skillCd,0);
    frames(70);key('keydown','Space');frames(1);
    assert.equal(s.total,1);
    key('keyup','Space');
    press('KeyQ');frames(1);
    assert.ok(r.skillCd>0);
    assert.equal(s.total,1);
    r.openShop();press('Space');frames(1);
    assert.equal(r.phase,'shop');
    press('Enter');frames(1);
    assert.notEqual(r.phase,'shop');
  }
});
test('节拍判定窗、偏移、重复输入、暂停、漏拍和跨小节换曲',()=>{
  const r=withChart(),s=r.musicScene;
  assert.equal(tap(r,0,0.03),'PERFECT');tap(r,0);assert.equal(s.combo,1);
  assert.equal(tap(r,1,0.08),'GOOD');
  const t=s.time;M.frame(r,1,true);assert.equal(s.time,t);
  M.frame(r,0.6,false);assert.equal(s.combo,0);
  s.config.offset=140;assert.equal(tap(r,4,0.14),'PERFECT');
  s.config.offset=0;tap(r,5);tap(r,6);tap(r,7);
  r.wave=5;M.frame(r,0.1,false);assert.equal(s.card.id,0);
  M.frame(r,0.4,false);assert.equal(s.card.id,1);
  M.tap(r);assert.equal(s.combo,5);
  r.wave=6;M.frame(r,0.1,false);M.frame(r,1.4,false);assert.equal(s.card.id,2);
});
test('开局后本机音频才载入时等到小节边界接入，接入后不反复重播',()=>{
  const r=fresh(),s=r.musicScene;
  const audio={duration:256};
  try{
    M.frame(r,0.1,false);
    M.local.set(0,{title:'sample',bpm:97,start:0.72,audio});
    M.frame(r,1.8,false);
    assert.equal(s.card.audio,undefined);
    M.frame(r,0.15,false);
    assert.equal(s.card.audio,audio);
    assert.equal(s.card.bpm,97);
    assert.ok(Math.abs(s.time-0.05)<1e-7);
    M.frame(r,3,false);
    assert.equal(s.change,null);
    assert.ok(s.time>3);
  }finally{M.local.delete(0);}
});
test('8 张音乐卡在 40 波轮播，Boss 加速，独立于普通卡和特殊模式',()=>{
  for(let first=0;first<4;first++)for(let w=1;w<=40;w++){
    const id=M.index(w,first);
    assert.equal(M.scenes[id].boss,w%5===0);
    if(w%5===0)assert.ok(M.scenes[id].bpm>M.scenes[id-1].bpm);
  }
  for(const card of M.scenes){
    const r=fresh();r.musicScene.card=card;
    for(let i=0;i<4;i++)tap(r,i);
    assert.equal(r.musicScene.rewards,1);assert.equal(r.picks,0);
  }
  game.startEncore('anon');assert.equal(game.run.musicScene,null);
  game.startRelay('anon');assert.equal(game.run.musicScene,null);
  game.startPractice(0,null,'anon');assert.equal(game.run.musicScene,null);
});
test('存档保留首组、音量和延迟，旧存档仍可载入',()=>{
  G.Save.data.setlist={first:3,volume:28,offset:-125};
  const save=G.Save.parseBackup(G.Save.backup());
  assert.equal(save.setlist.first,3);assert.equal(save.setlist.offset,-125);assert.equal(save.setlist.volume,28);
  assert.equal(G.Save.parseBackup('{"v":1,"coins":0}').setlist.first,0);
  assert.equal(M.settings({volume:Infinity,offset:600,first:-1}).offset,200);
});

// 固定谱面用于隔离判定与倍率测试，实际八条曲谱在下方逐颗跑完。
function withChart(pattern='.',bpm=120){
  const r=fresh(),s=r.musicScene;
  s.card={...s.card,bpm,chart:G.Charts.make(pattern,bpm)};
  return r;
}
test('金色长条到尾端才计一次，暂停不扣分，提前松开只降一档',()=>{
  const r=withChart('.Hh'),s=r.musicScene;
  for(let i=0;i<4;i++)tap(r,i);
  G.Input.keys.space=true;
  assert.equal(tap(r,4),'长按中');
  assert.equal(s.combo,4);
  M.frame(r,.32,false);
  G.Input.keys.space=false;
  M.frame(r,9,true);
  M.frame(r,.12,false);
  assert.equal(s.holds,0);
  assert.equal(s.combo,4);
  G.Input.keys.space=true;
  M.frame(r,.57,false);
  assert.equal(s.holds,1);
  assert.equal(s.combo,5);
  M.frame(r,.09,false);
  assert.equal(s.total,5);
  G.Input.keys.space=false;
  tap(r,7);tap(r,8);
  M.frame(r,.12,false);
  assert.equal(s.grade.letter,'D');
  assert.equal(s.hold,null);
  M.frame(r,.44,false);
  assert.equal(s.grade.letter,'D');
  assert.equal(s.holds,1);
});
test('连点的三个数字需要独立按下，跳过中间音符会中断四连',()=>{
  const r=withChart('0',200),s=r.musicScene;
  tap(r,0);tap(r,0);
  assert.equal(s.rapid,1);
  tap(r,.5);tap(r,1);
  assert.equal(s.rapid,3);
  assert.equal(tap(r,2),'LIVE ×4');
  tap(r,3);tap(r,4);tap(r,5);
  assert.equal(s.rapid,5);
  assert.equal(s.chain,1);
  assert.equal(s.rewards,1);
});
test('八首内置曲各自的长按与连点都可完整演奏，两轮无漏判',()=>{
  const charts=new Set();
  for(const scene of M.scenes){
    const r=fresh(),s=r.musicScene;
    s.card=scene;
    s.config.first=Math.floor(scene.id/2);
    r.wave=scene.boss?5:1;
    const {slots,pattern}=scene.chart;
    charts.add(pattern);
    assert.equal(slots.length,128);
    let notes=0;
    for(let t=0;t<slots.length*2;t++){
      const n=M.noteAt(scene,t);
      if(!n)continue;
      notes++;
      const target=t*30/scene.bpm;
      M.frame(r,target-s.time,false);
      G.Input.keys.space=true;
      M.tap(r);
      if(n.type==='hold'){
        for(let k=1;k<=n.len*2;k++)assert.equal(M.noteAt(scene,t+k),null);
        M.frame(r,n.len*60/scene.bpm+.001,false);
      }
      G.Input.keys.space=false;
      assert.equal(s.combo,notes,scene.title+' tick '+t);
    }
    assert.ok(s.holds>0&&s.rapid>=3);
    assert.equal(s.rewards,Math.floor(notes/4));
  }
  assert.equal(charts.size,8);
});
test('同速录音按实际能量区分长音、连点与静音，校准后重新排谱',()=>{
  const rate=24000,data=new Float32Array(rate*10);
  for(let i=0;i<rate*10;i++){
    const t=i/rate;
    const amp=t<4 ? .2 : t<6 ? .8*Math.exp(-40*(t%.25)):t<8?0:.12;
    data[i]=amp*Math.sin(2*Math.PI*220*t);
  }
  const audio={sampleRate:rate,duration:10,getChannelData:()=>data};
  const spec={audio,bpm:120,start:0};
  const chart=G.Charts.forTrack(spec);
  assert.equal(G.Charts.forTrack(spec),chart);
  assert.match(chart.pattern,/^\.[hHL][012]-/);
  const shifted=G.Charts.forTrack({...spec,start:2});
  assert.equal(shifted.beats,16);
  assert.notEqual(shifted.pattern,chart.pattern);
  assert.equal(G.Charts.forTrack({...spec,bpm:96}).beats,16);
});
test('切歌前完成长条，提前踩到的换曲首拍不会重复计分',()=>{
  const r=withChart('L'),s=r.musicScene;
  tap(r,0);tap(r,1);G.Input.keys.space=true;tap(r,2);
  r.wave=5;
  M.frame(r,.55,false);G.Input.keys.space=false;
  assert.equal(s.holds,1);
  tap(r,4,-.08);assert.equal(s.combo,4);
  M.frame(r,.1,false);
  assert.equal(s.card.id,1);
  M.tap(r);assert.equal(s.combo,4);
  assert.equal(s.rewards,1);
});
