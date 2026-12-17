'use strict';
const H=require('./harness');
const test=require('node:test');
const assert=require('node:assert/strict');
const G=H.loadGame(H.buildSandbox());
const {Music:M,game,Player:P,Bullets:B,Zombies:Z}=G;
function fresh(hero='anon'){
  G.Input.clear();G.Save.data.setlist=M.settings({manual:true});game.startRun(hero);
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
  const r=combat(),s=r.musicScene,z=dummy(45);
  r.hp=70;
  for(let i=0;i<=17;i++){
    if(i){s.time=i*.5;M.action(r);}
    const expected=i>=16?1.5:i>=12?1.32:i>=8?1.2:i>=4?1.12:i?1.05:1;
    const hp=z.hp;
    Z.damage(z,100,r);
    assert.ok(Math.abs(hp-z.hp-100*expected)<1e-8);
    assert.equal(s.combo,i);
  }
  assert.equal(s.grade.letter,'S');assert.equal(s.rewards,4);assert.equal(r.hp,94);
  const hp=z.hp;Z.damage(z,100,r,false,'burn');assert.equal(hp-z.hp,100);
  tap(r,18,0.13);assert.equal(s.grade.letter,'S');assert.equal(s.best,17);
  const afterMiss=z.hp;
  Z.damage(z,100,r);
  assert.ok(Math.abs(afterMiss-z.hp-150)<1e-8);
});
test('能量按有效音符累计，重复按、漏拍、受伤、换人和换曲不扣能量',()=>{
  const r=withChart(),s=r.musicScene;
  assert.equal(s.energy,0);
  tap(r,0,.08);tap(r,0);
  assert.equal(s.energy,5);
  tap(r,1,.14);
  M.frame(r,.6,false);
  P.hurt(r,8);
  r.swapChar();
  assert.equal(s.energy,5);
  r.wave=5;M.frame(r,.1,false);M.frame(r,.7,false);
  assert.equal(s.card.id,1);
  assert.equal(s.energy,5);
  assert.equal(fresh().musicScene.energy,0);
});
test('S 级双速仅在该档生效，两名角色受击后回到原速',()=>{
  for(const hero of ['anon','sakiko']){
    const r=fresh(hero),s=r.musicScene;
    s.card={...s.card,chart:G.Charts.make('.',120)};
    G.Input.keys.d=true;
    const measure=()=>{
      P.vx=P.vy=0;P.move(r,1/60);
      fire(r);return [P.vx,r.weaponCd];
    };
    const [speed,cd]=measure();
    assert.ok(speed>0&&cd>0);
    r.phase='wave';
    for(let i=0;i<16;i++){
      tap(r,i);M.action(r);assert.equal(s.hitPulse,1);
      M.frame(r,.06,false);assert.ok(s.hitPulse<1);
    }
    const [fast,short]=measure();
    assert.ok(Math.abs(fast/speed-1.2)<1e-8);
    assert.ok(Math.abs(cd/short-1.3)<1e-8);
    P.hurt(r,1);
    assert.equal(s.grade.letter,'F');
    assert.equal(s.energy,80);
    assert.deepEqual(measure(),[speed,cd]);
  }
});
test('空格踩拍和战斗合拍互不占用，掉血清空战斗评级，保留 R 能量',()=>{
  const r=combat(),s=r.musicScene;
  for(let i=0;i<19;i++){tap(r,i);M.action(r);M.action(r);}
  assert.equal(s.grade.letter,'S');assert.equal(s.chain,3);assert.equal(s.energy,95);
  r.stats.groove=1;r.grooveHits=5;
  r.shield=20;P.hurt(r,10);assert.equal(s.combo,19);assert.equal(r.grooveHits,5);
  P.hurtCd=0;P.hurt(r,20);
  assert.equal(s.grade.letter,'F');assert.equal(s.chain,0);assert.equal(s.combo,0);
  assert.equal(s.energy,95);assert.equal(s.best,19);assert.equal(r.grooveHits,0);
  tap(r,19);assert.equal(s.charged,true);assert.equal(s.combo,0);
  M.action(r);assert.equal(s.combo,1);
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
    assert.equal(M.tap(r),'GOOD');
    assert.equal(tap(r,5,0.120),'GOOD');
    tap(r,6,0.121);
    assert.equal(s.grade.letter,'F');
  }
});
function combat(hero='anon',pattern='.',bpm=120){
  const r=fresh(hero);
  r.phase='wave';
  r.musicScene=M.create();
  r.musicScene.card={...r.musicScene.card,bpm,chart:G.Charts.make(pattern,bpm)};
  return r;
}
test('默认战斗合拍，两名角色的普攻、滑步、Q、E 各计一次，漏拍保留四次进度',()=>{
  assert.equal(M.settings({}).manual,false);
  for(const hero of ['anon','sakiko']){
    const r=combat(hero),s=r.musicScene;
    r.hp=60;
    M.tap(r);assert.equal(s.combo,0);
    fire(r);assert.equal(s.combo,1);
    const z=dummy(40);
    const hp=z.hp;Z.damage(z,100,r);assert.equal(hp-z.hp,105);
    M.frame(r,.5,false);
    assert.ok(P.startSlide(r));assert.equal(s.combo,2);
    M.frame(r,2.58,false);
    assert.equal(s.combo,2);assert.equal(s.chain,2);
    r.castSkill();assert.equal(s.combo,3);
    M.frame(r,.42,false);
    r.castStageSkill();assert.equal(s.combo,4);
    assert.equal(s.rewards,1);assert.equal(s.energy,5);
    assert.equal(s.perfect,3);assert.equal(s.grade.letter,'C');
    assert.equal(r.hp,66);
    M.frame(r,2,false);
    assert.equal(s.grade.letter,'C');
  }
});
test('冷却、偏拍、暂停、休整和同拍多次出手都不额外计分',()=>{
  const r=combat(),s=r.musicScene;
  r.phase='rest';fire(r);
  r.phase='wave';game.paused=true;fire(r);game.paused=false;
  assert.equal(s.combo,0);
  s.time=.23;fire(r);assert.equal(s.combo,0);
  s.time=.5;
  r.skillCd=r.stageSkillCd=P.slideCd=r.weaponCd=1;
  r.castSkill();r.castStageSkill();P.startSlide(r);r.playerAttack();
  assert.equal(s.combo,0);
  r.skillCd=r.stageSkillCd=P.slideCd=0;
  r.castSkill();r.castStageSkill();P.startSlide(r);fire(r);
  assert.equal(s.combo,1);
});
test('自动合拍跳过长按和连点操作，漏拍换曲仍保留 S，E 不会给 R 充能',()=>{
  const r=combat('anon','H0'),s=r.musicScene;
  for(let t=0;s.combo<19&&t<80;t++){
    if(!M.noteAt(s.card,t))continue;
    s.time=t*.25;fire(r);assert.equal(s.hold,null);
  }
  assert.equal(s.grade.letter,'S');assert.equal(s.energy,0);
  r.wave=5;M.frame(r,.1,false);M.frame(r,s.change===null?0:s.change-s.time,false);
  assert.equal(s.card.id,1);assert.equal(s.grade.letter,'S');assert.equal(s.chain,3);
  r.castStageSkill();assert.equal(r.stageCast.remaining,3);
  assert.equal(s.energy,0);assert.equal(s.rewards,5);
});
test('进阶长按开关可存档，旧存档默认自动合拍',()=>{
  G.Save.data.setlist=M.settings({manual:true});
  assert.equal(G.Save.parseBackup(G.Save.backup()).setlist.manual,true);
  assert.equal(G.Save.parseBackup('{"v":1,"coins":0}').setlist.manual,false);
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
  g.Save.data.setlist.manual=true;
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
  assert.equal(tap(r,0,0.03),'PERFECT');tap(r,0);assert.equal(s.total,1);
  assert.equal(tap(r,1,0.08),'GOOD');
  const t=s.time;M.frame(r,1,true);assert.equal(s.time,t);
  M.frame(r,0.6,false);assert.equal(s.total,2);
  s.config.offset=140;assert.equal(tap(r,4,0.14),'PERFECT');
  s.config.offset=0;tap(r,5);tap(r,6);tap(r,7);
  r.wave=5;M.frame(r,0.1,false);assert.equal(s.card.id,0);
  M.frame(r,0.4,false);assert.equal(s.card.id,1);
  M.tap(r);assert.equal(s.total,7);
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
    const r=combat();r.musicScene.card=card;
    for(let i=0;i<4;i++){r.musicScene.time=i*60/card.bpm;M.action(r);}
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
test('身后外圈与偏移后的正拍重合，长按弧线向下收，数字逐颗更新',()=>{
  function draw(s){
    const arcs=[],labels=[],centers=[];
    const ctx=new Proxy({
      translate(x,y){centers.push({x,y});},
      arc(x,y,r,start,end){arcs.push({r,start,end});},
      fillText(label){labels.push(label);}
    },{get:(o,k)=>o[k]||(()=>{})});
    M.drawBeatRing(ctx,s);
    assert.equal(centers[0].x,P.x);
    assert.ok(centers[0].y<P.y);
    const ringArcs=arcs.length;
    M.hud(ctx,game.run);
    arcs.length=ringArcs;
    return {arcs,labels};
  }
  for(const bpm of [97,120,186,240]){
    const r=withChart('.',bpm),s=r.musicScene;
    s.config.offset=80;
    s.time=60/bpm+.08;
    const {arcs}=draw(s);
    assert.ok(Math.abs(arcs[0].r-arcs[1].r)<1e-6);
    s.time-=.09;
    assert.ok(draw(s).arcs[0].r>arcs[1].r);
    s.time+=.18;
    assert.ok(draw(s).arcs[0].r<arcs[1].r);
  }
  // 120 BPM 下，下一拍提前 650 ms 入场。踩中当前拍后预告圈原位转亮。
  const previewRun=withChart('.'),scene=previewRun.musicScene;
  scene.time=.35;
  const before=draw(scene).arcs;
  assert.ok(Math.abs(before[2].r-before[1].r-1.3*88)<1e-6);
  scene.time=.50;
  const previewRadius=draw(scene).arcs[2].r;
  assert.equal(M.tap(previewRun),'PERFECT');
  assert.equal(draw(scene).arcs[0].r,previewRadius);
  assert.equal(scene.total,1);
  const r=withChart('H'),s=r.musicScene;
  assert.ok(draw(s).labels.includes('长按'));
  G.Input.keys.space=true;tap(r,0);M.frame(r,.9,false);
  const {arcs,labels}=draw(s);
  assert.ok(labels.includes('按住'));
  assert.ok(Math.abs(arcs[1].end-arcs[1].start-Math.PI*.2)<1e-6);
  assert.ok(Math.abs(arcs[1].end+arcs[1].start-Math.PI)<1e-6);
  G.Input.keys.space=false;
  const run=withChart('0',180);
  for(let i=0;i<3;i++){
    assert.ok(draw(run.musicScene).labels.includes((i+1)+' / 3'));
    tap(run,i/2);
  }
});
test('金色长条到尾端才计一次，暂停不扣分，提前松开保留能量',()=>{
  const r=withChart('.Hh'),s=r.musicScene;
  for(let i=0;i<4;i++)tap(r,i);
  G.Input.keys.space=true;
  assert.equal(tap(r,4),'长按中');
  assert.equal(s.energy,20);
  assert.equal(s.total,4);
  M.frame(r,.32,false);
  G.Input.keys.space=false;
  M.frame(r,9,true);
  M.frame(r,.12,false);
  assert.equal(s.holds,0);
  assert.equal(s.total,4);
  G.Input.keys.space=true;
  M.frame(r,.57,false);
  assert.equal(s.holds,1);
  assert.equal(s.total,5);
  assert.equal(s.energy,25);
  M.frame(r,.09,false);
  assert.equal(s.total,5);
  G.Input.keys.space=false;
  tap(r,7);tap(r,8);
  M.frame(r,.12,false);
  assert.equal(s.grade.letter,'F');
  assert.equal(s.hold,null);
  M.frame(r,.44,false);
  assert.equal(s.grade.letter,'F');
  assert.equal(s.holds,1);
});
test('连点的三个数字需要独立按下，跳过中间音符不影响评级',()=>{
  const r=withChart('0',200),s=r.musicScene;
  tap(r,0);tap(r,0);
  assert.equal(s.rapid,1);
  tap(r,.5);tap(r,1);
  assert.equal(s.rapid,3);
  assert.equal(tap(r,2),'PERFECT');
  tap(r,3);tap(r,4);tap(r,5);
  assert.equal(s.rapid,5);
  assert.equal(s.chain,0);
  assert.equal(s.rewards,0);
});
test('八首内置曲各自的长按与连点都可完整演奏，两轮无漏判',()=>{
  const charts=new Set();
  for(const scene of M.scenes){
    const r=fresh(),s=r.musicScene;
    r.phase='wave';s.card=scene;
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
      if(s.charged)s.energy=0;
      M.tap(r);M.action(r);
      if(n.type==='hold'){
        for(let k=1;k<=n.len*2;k++)assert.equal(M.noteAt(scene,t+k),null);
        M.frame(r,n.len*60/scene.bpm+.001,false);
      }
      G.Input.keys.space=false;
      assert.equal(s.total,notes);assert.equal(s.combo,notes,scene.title+' tick '+t);
      assert.equal(s.energy,((notes-1)%20+1)*5);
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
  tap(r,4,-.08);assert.equal(s.total,4);
  M.frame(r,.1,false);
  assert.equal(s.card.id,1);
  M.tap(r);assert.equal(s.total,4);
  assert.equal(s.rewards,0);
});
