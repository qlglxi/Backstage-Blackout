// 常规演出独占的音乐场景，不参与普通强化、租借、重抽或传说保底。
(function(){
  'use strict';
  const G=window.G, S=G.Sfx, C=G.C, tau=Math.PI*2;
  const local=new Map();
  const PERFECT_MS=60, GOOD_MS=120;
  const ranks=[
    {letter:'F',min:0,mul:1,color:'#acacc6'},
    {letter:'D',min:1,mul:1.05,color:'#98dcff'},
    {letter:'C',min:4,mul:1.12,color:'#7ef5ce'},
    {letter:'B',min:8,mul:1.2,color:'#b9a3ff'},
    {letter:'A',min:12,mul:1.32,color:'#ff89b7'},
    {letter:'S',min:16,mul:1.5,color:'#ffda73'}
  ];
  function rank(combo){
    for(let i=ranks.length-1;i>0;i--)if(combo>=ranks[i].min)return ranks[i];
    return ranks[0];
  }
  const scenes=[
    ['雨后站台','After Rain',120,'#91e1ff','回复 6 体力','春日影',[45,41,48,43],[12,19,24,0,22,19,15,19],r=>{r.hp=Math.min(r.stats.hpMax,r.hp+6);}],
    ['绯色剧场','Scarlet Cue',168,'#ff91ac','下一击至少 ×1.6','KiLLKiSS',[40,41,45,43],[12,0,19,12,24,22,19,15],r=>{r.nextHitMul=Math.max(1.6,r.nextHitMul);}],
    ['晴空倒数','Blue Hour',128,'#81e8d1','滑步冷却 −0.7 秒','碧天伴走',[43,48,45,41],[19,22,24,19,0,15,17,19],r=>{G.Player.slideCd=Math.max(0,G.Player.slideCd-0.7);}],
    ['玻璃迷宫','Glass Maze',180,'#cfa8ff','获得 9 护盾，最高 100','Crucifix X',[42,38,40,37],[24,19,15,19,22,12,0,19],r=>{if(r.shield<100)r.shield=Math.min(100,r.shield+9);}],
    ['夜行列车','Night Line',132,'#ffcb8c','技能冷却 −1 秒','迷星叫',[38,45,41,43],[12,15,19,22,0,19,17,15],r=>{r.skillCd=Math.max(0,r.skillCd-1);}],
    ['无声假面','Masquerade',174,'#ff8cdf','演出技冷却 −1.5 秒','Ave Mujica',[41,37,40,42],[19,0,12,15,19,24,22,19],r=>{r.stageSkillCd=Math.max(0,r.stageSkillCd-1.5);}],
    ['落日天台','Last Light',138,'#ffe785','换人冷却 −1.5 秒','壱雫空',[45,43,41,40],[15,19,0,24,19,15,22,17],r=>{r.swapCd=Math.max(0,r.swapCd-1.5);}],
    ['终幕灯火','Curtain Call',186,'#afa6ff','普攻立刻就绪，下一击至少 ×1.4','神さま、バカ',[39,40,42,35],[24,12,19,0,15,22,19,12],r=>{r.weaponCd=0;r.nextHitMul=Math.max(1.4,r.nextHitMul);}]
  ].map(([name,title,bpm,color,effect,song,roots,melody,reward],id)=>({name,title,bpm,color,effect,song,roots,melody,reward,id,boss:id%2===1}));
  function settings(opts){
    const integer=(key,min,max,fallback)=>Number.isInteger(opts?.[key])?G.clamp(opts[key],min,max):fallback;
    return {first:integer('first',0,3,0),volume:integer('volume',0,100,72),offset:integer('offset',-200,200,0)};
  }
  function track(id){
    const scene=scenes[id], entry=local.get(id);
    return entry ? {...scene,title:entry.title,bpm:entry.bpm,audio:entry.audio,start:entry.start} : scene;
  }
  function index(wave,first){
    const wave0=Math.max(0,wave-1);
    return 2*((first+Math.floor(wave0/5))%4)+(wave0%5===4?1:0);
  }
  function create(opts){
    const config=settings(opts);
    return {config,card:track(index(1,config.first)),time:0,change:null,chain:0,last:-1,
      combo:0,best:0,grade:ranks[0],verdict:'',feedback:0,total:0,rewards:0};
  }

  // 16 小节原创循环。鼓、贝斯、分解和弦和主旋律一次渲染，按拍长无缝循环。
  const built=new Map();
  // 首屏就把八首配乐交给后台线程生成，避免 Boss 换曲时阻塞战斗。
  function prepare(){
    if(!window.Worker||!window.AudioContext)return;
    const source=synthesize.toString()+
      ';onmessage=({data})=>{const samples=synthesize(data);postMessage({id:data.id,samples},[samples.buffer])}';
    const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
    try{
      const worker=new Worker(url);
      worker.onmessage=({data})=>{
        if(!built.has(data.id)){
          const buffer=new AudioBuffer({numberOfChannels:1,length:data.samples.length,sampleRate:24000});
          buffer.copyToChannel(data.samples,0);
          built.set(data.id,buffer);
        }
        if(data.id===scenes.length-1)worker.terminate();
      };
      for(const {id,bpm,roots,melody,boss} of scenes)worker.postMessage({id,bpm,roots,melody,boss});
    }catch(e){console.warn("后台合成不可用，将在播放时生成音乐。");}
    finally{URL.revokeObjectURL(url);}
  }
  function compose(ctx,card){
    if(built.has(card.id))return built.get(card.id);
    const data=synthesize(card);
    const buffer=ctx.createBuffer(1,data.length,24000);
    buffer.copyToChannel(data,0);
    built.set(card.id,buffer);
    return buffer;
  }
  function synthesize(card){
    const beat=60/card.bpm, rate=24000, size=Math.round(beat*64*rate);
    const data=new Float32Array(size);
    const tau=2*Math.PI, {sin,exp}=Math;
    let seed=817+card.id;
    function voice(at,duration,key,volume,type){
      const start= Math.round(at*beat*rate), len=Math.round(duration*beat*rate);
      const speed=tau*440*Math.pow(2,(key-69)/12);
      for(let i=0;i<len;i++){
        const t=i/rate,q=i/len,a=speed*t;
        let v;
        if(type==='kick')v=sin(318*t+8*(1-exp(-45*t)))*exp(-17*t);
        else if(type==='hat'||type==='snare'){
          seed=(Math.imul(seed,1664525)+1013904223)>>>0;
          v=(seed/2147483648-1+(type==='snare'?0.42*sin(1120*t):0))*exp(-q*6);
        }else if(type==='bass')v=(sin(a)+0.25*sin(a*2))*exp(-q*2);
        else v=(sin(a+0.6*sin(2*a)*exp(-q*8))+0.19*sin(a*3))*exp(-q*(type==='pad'?2:4));
        data[(start+i)%size]+=volume*v*Math.min(1,i/32,(len-i)/90);
      }
    }
    for(let bar=0;bar<16;bar++){
      const bridge=bar>=8&&bar<12;
      const root=card.roots[bridge?(bar+2)%4:bar%4],start=bar*4;
      const boss=card.boss;
      for(let i=0;i<8;i++){
        const at=start+i/2;
        if(i%2===0||boss&&i===5)voice(at,0.46,0,i%8===0?0.69:0.5,'kick');
        if(i%4===2||bar%8===7&&i===7)voice(at,0.37,0,0.34,'snare');
        voice(at,0.16,0,i%2?0.11:0.057,'hat');
        if(i%2===0||boss)voice(at,boss?0.48:0.88,root-12+(i===6?7:0),0.29,'bass');
        const note=card.melody[(i+(bar%2)*2+(bridge?3:0))%8];
        if(note&&(!bridge||i%2===0))voice(at,bridge?1.65:0.89,root+note+(bar>=4&&i===4?12:0),0.16,'lead');
        if(bar>=12&&i%2===1)voice(at,0.8,root+[7,12,15,19][i>>1],0.11,'pad');
      }
      for(const n of [0,7,15])voice(start,3.9,root+n,0.073,'pad');
    }
    return data;
  }
  let playing=null;
  function start(card,time,volume){
    const ctx=S.init();
    if(!ctx)return null;
    const source=ctx.createBufferSource(), gain=ctx.createGain();
    source.buffer=card.audio||compose(ctx,card);
    const from=card.start||0,bar=240/card.bpm;
    const length=card.audio?Math.floor((source.buffer.duration-from)/bar)*bar:source.buffer.duration;
    source.loop=true;source.loopStart=from;source.loopEnd=from+length;
    source.connect(gain);gain.connect(S.master);
    const at=ctx.currentTime;
    gain.gain.value=0;
    gain.gain.linearRampToValueAtTime(volume/100,at+0.03);
    source.start(at,from+(time%length));
    return {source,gain,origin:at-time};
  }
  function fade(player){
    if(!player)return;
    const t=S.ctx.currentTime;
    player.gain.gain.cancelScheduledValues(t);
    player.gain.gain.setTargetAtTime(0,t,0.006);
    player.source.stop(t+0.03);
  }
  function stop(){fade(playing);playing=null;}
  // last 记录已经结算的最后一拍，漏拍和按错都只降一次。场景奖励仍要求连续命中。
  function missThrough(s,beat){
    if(beat<=s.last)return;
    const missed=beat-s.last;
    s.last=beat;
    s.chain=0;
    if(!s.combo)return;
    const old=s.grade.letter;
    s.grade=ranks[Math.max(0,ranks.indexOf(s.grade)-missed)];
    s.combo=s.grade.min;
    s.verdict=old+' → '+s.grade.letter;
    s.feedback=0.3;
  }
  function frame(r,dt,halted){
    const s=r?.musicScene;
    if(!s||halted||r.ended){stop();return;}
    const enabled=S.enabled&&S.ctx?.state==='running';
    if(!enabled)stop();
    // 使用音频时钟，命中顿帧不会拖慢音乐。静音下保持同样的视觉节奏。
    s.time=playing?Math.max(0,S.ctx.currentTime-playing.origin):s.time+dt;
    s.feedback=Math.max(0,s.feedback-dt);
    const next=index(r.wave,s.config.first);
    // 首次进入时，若本地音频比开局更晚解码完成，也在小节边界接入。
    if(next!==s.card.id||local.get(next)?.audio!==s.card.audio){
      const bar=240/s.card.bpm;
      if(s.change===null)s.change=Math.ceil((s.time-0.00001)/bar)*bar;
      if(s.time>=s.change){
        stop();
        const beats=Math.round(s.change*s.card.bpm/60);
        // 换曲首拍允许提前输入，跨曲不断连，也不能重复记同一个拍点。
        missThrough(s,beats-1);
        s.last-=beats;
        s.card=track(next);
        s.time-=s.change;
        s.change=null;
      }
    }else s.change=null;
    if(!playing&&enabled)playing=start(s.card,s.time,s.config.volume);
    // 精确踩在判定边界仍然有效。同一帧跨过多拍时一次结清。
    const expired=Math.ceil(position(s)-GOOD_MS*s.card.bpm/60000-1e-9)-1;
    missThrough(s,expired);
  }
  function position(s){
    return (s.time-s.config.offset/1000)*s.card.bpm/60;
  }
  function tap(r){
    const s=r?.musicScene;
    if(!s||r.ended||r.kasumiHold||G.game.paused||!['wave','rest','intro'].includes(r.phase))return;
    const pos=position(s), beat=Math.round(pos), delta=(pos-beat)*60000/s.card.bpm;
    if(beat<=s.last||beat<0)return;
    missThrough(s,beat-1);
    s.feedback=0.28;
    if(Math.abs(delta)>GOOD_MS+1e-7){
      missThrough(s,beat);
      s.verdict=delta<0?'EARLY':'LATE';
      return;
    }
    s.last=beat;
    s.combo++;
    const grade=rank(s.combo);
    const promoted=grade!==s.grade&&grade.min>=4;
    s.grade=grade;
    s.best=Math.max(s.best,s.combo);
    s.chain=(s.chain+1)%4;
    s.total++;
    s.verdict=Math.abs(delta)<=PERFECT_MS+1e-7?'PERFECT':'GOOD';
    if(!s.chain){
      s.rewards++;
      s.card.reward(r);
      s.verdict='LIVE ×4';
      G.Fx2.arc(G.Player.x,G.Player.y,0,24,tau,s.card.color,0.28,1);
      const message=promoted?grade.letter+'  ×'+grade.mul.toFixed(2):s.card.name;
      G.Fx2.float(G.Player.x,G.Player.y-36,message,promoted?grade.color:s.card.color,0.65,promoted);
    }
    S.blip({type:'sine',f0:s.chain?660:988,dur:0.09,gain:0.08});
    return s.verdict;
  }

  function hud(c,r){
    const s=r.musicScene,b=r.phrase;
    c.save();
    const box=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
    function label(text,x,y,size,color,max=340){
      c.font='bold '+size+'px "Microsoft YaHei",sans-serif';
      c.fillStyle=color;c.textAlign='left';c.fillText(text,x,y,max);
    }
    const step=r.time<b.until?b.beat:0;
    const color=step>=2?C.gold:r.char().color;
    box(596,13,95,40,'rgba(11,10,22,.88)');
    label(step===2?'重拍就绪':step===3?(r.charId==='anon'?'重奏':'和弦'):'三拍连击',608,33,15,color);
    for(let i=0;i<3;i++)box(608+i*25,41,21,5,step>i?color:'#524b68');
    if(!s){c.restore();return;}
    const card=s.card,pos=position(s),p=pos-Math.floor(pos);
    const pulse=Math.max(0,1-Math.min(p,1-p)*5);
    c.translate(18,G.CFG.VIEW_H-137);
    const tier=s.grade,ink=tier.color;
    box(0,-88,344,81,'rgba(13,12,29,0.93)');
    box(0,-88,4,81,ink);
    c.save();
    c.translate(19,-25);c.transform(1,0,-0.14,1,0,0);
    c.font='900 '+(58+(s.feedback&&s.combo?Math.ceil(6*pulse):0))+'px Arial Black,Arial,sans-serif';
    c.textAlign='left';c.fillStyle='#53335c';c.fillText(tier.letter,3,4);
    c.fillStyle=ink;c.shadowColor=ink;c.shadowBlur=s.combo?9:0;c.fillText(tier.letter,0,0);
    c.restore();
    label(s.combo+'  COMBO',88,-57,18,C.white,122);
    label('伤害 ×'+tier.mul.toFixed(2),219,-57,17,ink,114);
    for(let i=0;i<ranks.length;i++){
      const lit=s.combo>=ranks[i].min;
      box(88+i*41,-47,36,3,lit?ranks[i].color:'#413d55');
      label(ranks[i].letter,99+i*41,-23,15,lit?ranks[i].color:'#827c99');
    }
    box(0,0,398,117,'rgba(13,12,29,0.91)');
    box(0,0,4,117,card.color);
    label(card.name,17,26,18,card.color);
    label(!S.enabled?'M 开声音':Math.round(card.bpm)+' BPM',107,25,14,C.white);
    label(s.change!==null?'下小节换曲':card.title,198,25,14,'#d7d0ea',180);
    label('连中 4 拍 · '+card.effect,17,49,14,'#d5cfe8',292);
    for(let j=0;j<4;j++)box(316+j*16,39,12,9,s.chain>j?card.color:'#544b67');
    box(18,81,279,2,'#695d80');
    const reach=92*GOOD_MS*card.bpm/60000;
    box(157-reach,64,2*reach,35,'#373048');
    box(155,62,4,39,C.white);
    for(let j=-1;j<=2;j++){
      const x=157+(j-p)*92;
      if(x<22||x>293)continue;
      const side=(Math.floor(pos)+j)%4===0?13:9;
      c.save();c.translate(x,82);c.rotate(Math.PI/4);
      box(-side/2,-side/2,side,side,Math.abs(x-157)<9?C.white:card.color);
      c.restore();
    }
    c.strokeStyle=card.color;c.lineWidth=1.5+pulse*2;c.beginPath();c.arc(157,82,13+pulse*3,0,tau);c.stroke();
    label(s.feedback?s.verdict:'空格踩拍',306,88,15,s.feedback?C.gold:C.white,86);
    c.restore();
  }
  G.Music={scenes,settings,create,index,frame,tap,stop,hud,local,track,start,fade,compose,prepare,ranks,rank};
})();
