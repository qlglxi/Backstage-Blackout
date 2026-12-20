// 常规演出独占的音乐场景，不参与普通强化、租借、重抽或传说保底。
(function(){
  'use strict';
  const G=window.G, S=G.Sfx, C=G.C, tau=Math.PI*2;
  const local=new Map();
  const PERFECT_MS=60, GOOD_MS=120;
  const ENERGY_PER_HIT=5, MAX_ENERGY=100;
  const ranks=[
    {letter:'F',min:0,mul:1,color:'#acacc6'},
    {letter:'D',min:1,mul:1.05,color:'#98dcff'},
    {letter:'C',min:4,mul:1.12,color:'#7ef5ce'},
    {letter:'B',min:8,mul:1.2,color:'#b9a3ff'},
    {letter:'A',min:12,mul:1.32,color:'#ff89b7'},
    {letter:'S',min:16,mul:1.5,color:'#ffda73',attackSpeed:1.30,moveSpeed:1.20}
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
  for(const card of scenes)card.chart=G.Charts.forTrack(card);
  function settings(opts){
    const integer=(key,min,max,fallback)=>Number.isInteger(opts?.[key])?G.clamp(opts[key],min,max):fallback;
    return {first:integer('first',0,3,0),volume:integer('volume',0,100,72),offset:integer('offset',-200,200,0),manual:opts?.manual===true};
  }
  function track(id){
    const scene=scenes[id], entry=local.get(id);
    return entry ? {...scene,title:entry.title,bpm:entry.bpm,audio:entry.audio,start:entry.start,chart:G.Charts.forTrack({...entry,id})} : scene;
  }
  function index(wave,first){
    const wave0=Math.max(0,wave-1);
    return 2*((first+Math.floor(wave0/5))%4)+(wave0%5===4?1:0);
  }
  function create(opts){
    const config=settings(opts);
    return {config,card:track(index(1,config.first)),time:0,change:null,chain:0,last:-1,actionLast:-1,hold:null,holds:0,rapid:0,
      combo:0,best:0,perfect:0,grade:ranks[0],verdict:'',feedback:0,hitPulse:0,total:0,rewards:0,
      // total 仅统计空格命中，energy 是本次可以使用的终演能量。
      energy:0,chargePulse:0,
      get charged(){return this.energy===MAX_ENERGY;}
    };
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
      for(const {id,bpm,roots,melody,boss,chart} of scenes)worker.postMessage({id,bpm,roots,melody,boss,chart});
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
    const beat=60/card.bpm, rate=24000, size=Math.round(beat*card.chart.beats*rate);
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
    for(let bar=0;bar<card.chart.beats/4;bar++){
      const bridge=bar>=8&&bar<12;
      const root=card.roots[bridge?(bar+2)%4:bar%4],start=bar*4;
      const boss=card.boss;
      for(let i=0;i<8;i++){
        const at=start+i/2;
        const cue=card.chart.slots[bar*8+i];
        if(cue?.type==='hold')voice(at,cue.len,root+12,0.14,'pad');
        if(cue?.type==='run')voice(at,0.16,root+12+cue.part*3,0.17,'lead');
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
    const length=card.audio?card.chart.beats*bar/4:source.buffer.duration;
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
  // last 是结算过的最后一个半拍格。空格位、长条的中段和尾端都不接受第二次输入。
  function noteAt(card,tick){
    if(tick<0)return null;
    const slots=card.chart.slots;
    return slots[tick%slots.length];
  }
  // 战斗合拍和空格各有独立游标。同一颗音符可以各触发一次。
  function breakCombo(r){
    const s=r.musicScene;
    // 节奏积累卡的层数和未满一层的命中进度也随掉血重置。
    if(r.stats.groove){
      if(r.grooveStacks)G.Fx2.float(G.Player.x,G.Player.y-46,'节奏断了',C.bad,.8);
      r.grooveStacks=r.grooveHits=0;
    }
    if(!s||!s.combo)return;
    s.combo=s.chain=s.hitPulse=0;
    s.grade=ranks[0];
  }
  function finishHold(r,s,dt){
    const h=s.hold;
    if(!h)return;
    const left=(h.end-position(s))*60000/s.card.bpm;
    const down=G.Input.keys.space;
    if(down)h.grace=0;
    if(!down&&h.grace>0){
      h.grace-=dt;
      if(left<=0)s.hold=null; // 暂停中松手且已到尾端，中性取消。
      return;
    }
    if(down&&left>1e-6)return;
    s.hold=null;
    if(left<=GOOD_MS+1e-7){
      s.holds++;
      award(r,s,'长按完成');
    }else{
      s.feedback=.32;s.verdict='提前松开';
    }
  }
  function frame(r,dt,halted){
    const s=r?.musicScene;
    if(!s||halted||r.ended){
      if(s?.hold)s.hold.grace=.25;
      stop();return;
    }
    const enabled=S.enabled&&S.ctx?.state==='running';
    if(!enabled)stop();
    // 使用音频时钟，命中顿帧不会拖慢音乐。静音下保持同样的视觉节奏。
    s.time=playing?Math.max(0,S.ctx.currentTime-playing.origin):s.time+dt;
    s.feedback=Math.max(0,s.feedback-dt);
    s.hitPulse=Math.max(0,s.hitPulse-dt*4.5);
    s.chargePulse=Math.max(0,s.chargePulse-dt*4.5);
    finishHold(r,s,dt);
    const next=index(r.wave,s.config.first);
    if(!s.lesson && (next!==s.card.id||local.get(next)?.audio!==s.card.audio)){
      const bar=240/s.card.bpm;
      if(s.change===null){
        s.change=Math.ceil((s.time-0.00001)/bar)*bar;
        s.nextCard=track(next);
      }
      if(s.time>=s.change){
        stop();
        const ticks=Math.round(s.change*s.card.bpm/30);
        // 不把上一首首拍之后的谱面带入新曲，也不重复结算已提前命中的首拍。
        s.last=s.last>=ticks?0:-1;
        s.actionLast=s.actionLast>=ticks?0:-1;
        s.hold=null;
        s.card=track(next);
        s.time=Math.max(0,s.time-s.change);
        s.change=null;
      }
    }else s.change=null;
    if(s.change===null)s.nextCard=null;
    if(!playing&&enabled)playing=start(s.card,s.time,s.config.volume);
    const expired=Math.ceil(2*(position(s)-GOOD_MS*s.card.bpm/60000)-1e-9)-1;
    s.last=Math.max(s.last,expired);
    s.actionLast=Math.max(s.actionLast,expired);
  }
  function position(s){
    return (s.time-s.config.offset/1000)*s.card.bpm/60;
  }
  // 仅在战斗动作真正起手时检查，不改出手时间，也不按弹丸、命中人数或技能段数重复结算。
  function action(r){
    const s=r?.musicScene;
    if(!s||r.phase!=='wave'||r.ended||r.kasumiHold||G.Player.dead||G.game.paused)return;
    const at=position(s)*2,cut=s.change===null?Infinity:Math.round(s.change*s.card.bpm/30);
    let tick=-1,error=Infinity;
    // 同时靠近两个半拍时选最近的音符。先选再去重，避免同帧多个动作吃掉下一拍。
    for(let t=Math.max(0,Math.floor(at));t<=Math.min(cut,Math.ceil(at));t++){
      if(!(t===cut?noteAt(s.nextCard,0):noteAt(s.card,t)))continue;
      const delta=Math.abs(at-t)*30000/s.card.bpm;
      if(delta<error){tick=t;error=delta;}
    }
    if(tick<=s.actionLast||error>GOOD_MS+1e-7)return;
    s.actionLast=tick;
    if(error<=PERFECT_MS+1e-7)s.perfect++;
    s.combo++;
    s.grade=rank(s.combo);
    s.best=Math.max(s.best,s.combo);
    s.chain=(s.chain+1)%4;
    s.hitPulse=1;
    if(!s.chain){
      s.rewards++;
      s.card.reward(r);
      G.Fx2.arc(G.Player.x,G.Player.y,0,24,tau,s.card.color,.28,1);
      S.blip({type:'sine',f0:988,dur:.09,gain:.08});
    }
  }
  function tap(r){
    if(r?.finale)return G.Finale.tap(r);
    const s=r?.musicScene;
    if(!s||G.Player.dead||s.charged||s.hold||r.ended||r.kasumiHold||G.game.paused||!['wave','rest','intro'].includes(r.phase))return;
    const at=position(s)*2,nearest=Math.round(at);
    let tick=nearest;
    if(!noteAt(s.card,tick))tick=at<nearest?nearest-1:nearest+1;
    // 高速三连的判定区可能相接，前一颗已命中时允许提前接下一颗。
    if(tick===s.last&&noteAt(s.card,tick+1)?.type==='run'&&
        Math.abs(at-tick-1)*30000/s.card.bpm<=GOOD_MS)tick++;
    const cut=s.change===null?Infinity:Math.round(s.change*s.card.bpm/30);
    if(tick>cut)return;
    const note=tick===cut?noteAt(s.nextCard,0):noteAt(s.card,tick);
    if(!note||tick<=s.last||Math.abs(tick-at)>1)return;
    const delta=(at-tick)*30000/s.card.bpm;
    // 练习时抢拍不吃掉即将到来的音符。
    if(s.lesson && delta>GOOD_MS){s.feedback=.2;s.verdict='再等一下';return;}
    s.last=tick;
    s.feedback=0.28;
    if(Math.abs(delta)>GOOD_MS+1e-7){
      s.verdict=delta<0?'EARLY':'LATE';
      return;
    }
    if(s.config.manual&&note.type==='hold'){
      s.hold={tick,end:tick/2+note.len,grace:0};
      s.verdict='长按中';
      S.blip({type:'sine',f0:494,dur:.08,gain:.055});
      return s.verdict;
    }
    if(note.type==='run')s.rapid++;
    return award(r,s,Math.abs(delta)<=PERFECT_MS+1e-7?'PERFECT':'GOOD');
  }
  function award(r,s,verdict){
    s.feedback=.28;
    s.chargePulse=1;
    s.total++;
    s.energy=Math.min(MAX_ENERGY,s.energy+ENERGY_PER_HIT);
    s.verdict=verdict;
    if(s.charged){
      r.toastMsg('终演就绪 · 按 R 释放',C.gold);
      G.Fx2.arc(G.Player.x,G.Player.y,0,40,tau,C.gold,.45,1);
      S.blip({type:'triangle',f0:523,f1:1568,dur:.32,gain:.12});
    }else S.blip({type:'sine',f0:660,dur:.09,gain:.08});
    return verdict;
  }

  // 判定和绘制都按同一个半拍索引取音符。换曲预告只画到下一首的首音。
  function drawNotes(c,card,pos,span,stride,state,past=span){
    const edge='#0e0c1b',gold='#ffd36a',aqua='#5ff3dc';
    const reach=GOOD_MS*card.bpm/60000;
    const from=Math.max(0,Math.floor((pos-past/stride-2)*2));
    const cut=state?.change==null?Infinity:Math.round(state.change*card.bpm/30);
    const to=Math.min(cut,Math.ceil((pos+span/stride)*2));
    function rect(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h);}
    function disc(x,r,fill){
      c.beginPath();c.arc(x,0,r,0,tau);c.fillStyle=fill;c.fill();
      c.lineWidth=3;c.strokeStyle=edge;c.stroke();
    }
    c.save();c.beginPath();c.rect(-past,-31,past+span,62);c.clip();
    for(let t=from;t<=to;t++){
      const n=t===cut?noteAt(state.nextCard,0):noteAt(card,t);
      if(!n)continue;
      const d=t/2-pos,x=d*stride;
      // 试听时模拟按住长音，让剩余时长和战斗中一样可见。
      const active=state ? state.hold?.tick===t : n.type==='hold'&&d<=0&&d>-n.len;
      const faded=!active&&(d < -reach||t<=state?.last);
      const hot=Math.abs(d)<=reach&&!faded;
      c.save();
      c.globalAlpha*=faded ? .28 : 1;
      if(n.type==='hold'){
        const tail=x+n.len*stride;
        const head=active?Math.max(x,0):x;
        if(tail>=head){
          rect(head,-11,tail-head,22,edge);
          rect(head,-8,tail-head,16,gold);
          rect(head,-3,tail-head,6,active?'#fff':'#ad631b');
          disc(tail,11,gold);
          rect(tail-2,-6,4,12,edge);
          disc(head,17,active||hot?'#fff':gold);
          rect(head-6,-7,4,14,edge);rect(head+2,-7,4,14,edge);
        }
      }else if(n.type==='run'){
        if(n.part<2){
          for(let u=24;u<stride*n.step/2-14;u+=14)rect(x+u,-3,7,6,aqua);
        }
        disc(x,17,hot?'#fff':aqua);
        c.fillStyle=edge;c.font='900 22px Arial';c.textAlign='center';
        c.fillText(String(n.part+1),x,8);
      }else{
        const side=t%8===0?26:21;
        c.translate(x,0);c.rotate(Math.PI/4);
        rect(-side/2-2,-side/2-2,side+4,side+4,edge);
        rect(-side/2,-side/2,side,side,hot?'#fff':card.color);
        if(!faded)rect(-4,-4,8,8,hot?'#252038':'#fff');
      }
      c.restore();
    }
    c.restore();
  }
  // 和空格判定共用音频时钟、校准偏移、半拍索引和换曲边界。
  // 保持原来的收缩速度，多留 0.3 拍给玩家看清下一颗音符。
  const leadBeats=1.3, pixelsPerBeat=88;
  function nextCue(s,pos,after=null){
    if(s.hold&&after===null){
      const h=s.hold,len=h.end-h.tick/2;
      return {type:'hold',tick:h.tick,distance:0,remaining:G.clamp((h.end-pos)/len,0,1),
        hint:h.grace>0?'继续按住':'按住'};
    }
    const cut=s.change===null?Infinity:Math.round(s.change*s.card.bpm/30);
    const late=GOOD_MS*s.card.bpm/60000;
    const first=Math.max(0,(after??s.last)+1,Math.ceil((pos-late)*2-1e-9));
    const last=Math.min(cut,2*(pos+leadBeats)+1e-9);
    for(let t=first;t<=last;t++){
      const note=t===cut?noteAt(s.nextCard,0):noteAt(s.card,t);
      if(!note)continue;
      if(!s.config.manual)return {type:'tap',tick:t,distance:t/2-pos,hint:''};
      const hint=note.type==='hold'?'长按':note.type==='run'?(note.part+1)+' / 3':'';
      return {type:note.type,tick:t,distance:t/2-pos,hint};
    }
    return null;
  }

  // 以躯干为圆心，在人物和武器之前绘制整圈。命中线的大小不随呼吸和出招改变。
  const beatRadius=106,beatCenterY=-12;
  function cueColor(n){
    return n?.type==='hold'?'#ffcf54':n?.type==='run'?'#5ff3dc':'#80dfff';
  }
  function drawBeatRing(c,s,zoom=G.CFG.ZOOM){
    if(s.charged)return;
    const pos=position(s),n=nextCue(s,pos),radius=beatRadius;
    const preview=n&&nextCue(s,pos,n.tick);
    const ink=cueColor(n);
    const edge='#110e20',flash=s.chargePulse;
    const ms=n?n.distance*60000/s.card.bpm:Infinity;
    const onBeat=!s.hold&&Math.abs(ms)<=PERFECT_MS;
    c.save();
    c.translate(G.Player.x,G.Player.y+beatCenterY-G.Player.holdLift);
    c.scale(1/zoom,1/zoom);
    c.lineCap='round';c.lineJoin='round';
    function ring(r,width,color,alpha,fraction=1){
      if(fraction<=0)return;
      c.globalAlpha=alpha*(.85+.15*flash);
      // 最后一段长按弧线收在脚尖下方，始终可见。
      const half=Math.PI*fraction;
      c.beginPath();c.arc(0,0,r,tau/4-half,tau/4+half);
      c.strokeStyle=edge;c.lineWidth=width+3;c.stroke();
      c.strokeStyle=color;c.lineWidth=width;c.stroke();
    }
    if(n&&!s.hold){
      // 错过正拍后继续收进圈内直至判定窗结束。
      const distance=n.distance;
      const outer=radius+distance*pixelsPerBeat;
      const alpha=ms<0?1+.7*ms/GOOD_MS:1-.40*distance/leadBeats;
      ring(outer,5.5,ink,alpha);
    }
    ring(radius,3+flash*2,C.white,onBeat?1:.75+flash*.25);
    if(s.hold)ring(radius,7,ink,1,n.remaining);
    // 当前拍未结算时，用细圈预告下一拍。交接只改变线宽与亮度，不重置半径。
    if(preview)ring(radius+preview.distance*pixelsPerBeat,3.5,cueColor(preview),.44);
    c.globalAlpha=1;
    for(let i=0;!s.hold&&i<4;i++){
      c.save();c.rotate(i*tau/4);
      c.beginPath();c.arc(0,0,radius,-.14,.14);
      c.lineWidth=7;c.strokeStyle=flash>.45?'#fff':onBeat?ink:s.grade.letter==='S'?'#ffda73':C.white;c.stroke();
      c.restore();
    }
    c.restore();
  }

  // S 级保留金色星光和移动拖尾，避免额外的光环干扰节拍。
  function drawAura(c,s){
    const p=G.Player,t=s.time,ink=s.grade.color;
    c.save();
    c.translate(p.x,p.y+7);
    if(p.walking||p.slideT>0){
      c.save();
      c.rotate(p.slideT>0?Math.atan2(p.slideY,p.slideX):Math.atan2(p.walkDY,p.walkDX));
      for(let i=-1;i<=1;i++){
        const u=(t*3+(i+1)/3)%1;
        c.globalAlpha=.8*(1-u);
        c.fillStyle=i?ink:'#fffbe3';
        c.fillRect(-12-u*25,i*6-3,10+u*10,1.2);
      }
      c.restore();
    }
    for(let i=0;i<8;i++){
      const u=(t*1.05+i/8)%1;
      const x=Math.round((i%2?1:-1)*(13+5*Math.sin(i*8+t*5))),y=Math.round(-u*36);
      c.globalAlpha=Math.sin(Math.PI*u);
      c.fillStyle=ink;
      c.fillRect(x-1.5,y,4,1);c.fillRect(x,y-2,1,5);
      c.fillStyle=C.white;c.fillRect(x,y,1,1);
    }
    c.restore();
  }

  function drawRank(c,s,text,box){
    const tier=s.grade,level=ranks.indexOf(tier),ink=tier.color;
    const peak=tier.letter==='S',pop=s.hitPulse*s.hitPulse;
    c.save();
    c.translate(G.CFG.VIEW_W-486,51);
    // 每拍重触发一次放大。给最高档单独保留一行双速提示。
    const size=(36+level*7)*(1+pop*.18);
    c.font='italic 900 '+size+'px "Arial Black",Arial,sans-serif';
    c.textAlign='center';c.textBaseline='middle';
    c.strokeStyle='#120d25';c.lineWidth=7;
    c.strokeText(tier.letter,0,0);
    c.shadowBlur=level*2+pop*8;c.shadowColor=ink;
    c.fillStyle=ink;c.fillText(tier.letter,0,0);
    c.shadowBlur=0;
    c.textBaseline='alphabetic';
    text('合拍 ×'+s.combo,50,-7,21,C.white,'left',175);
    text('伤害 ×'+tier.mul.toFixed(2),50,16,16,ink,'left',160);
    for(let i=0;i<ranks.length;i++){
      const x=50+i*26;
      box(x-1,-35,24,6,'#161127');
      box(x,-34,22,4,i<=level?ranks[i].color:'#514963');
    }
    if(peak){
      text('攻速 +30%   移速 +20%',50,37,15,ink,'left',182);
      for(let i=0;i<4;i++){
        const a=s.time*1.6+i*tau/4;
        const x=39*Math.cos(a),y=33*Math.sin(a),d=3+pop*3;
        box(x-d,y-1,2*d,2,ink);box(x-1,y-d,2,2*d,C.white);
      }
    }
    c.restore();
  }

  function hud(c,r){
    const s=r.musicScene,b=r.phrase;
    c.save();
    const box=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
    const step=r.time<b.until?b.beat:0;
    const color=step>=2?C.gold:r.char().color;
    box(596,13,95,40,'rgba(11,10,22,.88)');
    c.font='bold 15px "Microsoft YaHei",sans-serif';
    c.fillStyle=color;c.textAlign='left';
    c.fillText(step===2?'重拍就绪':step===3?(r.charId==='anon'?'重奏':'和弦'):'三拍连击',608,33);
    for(let i=0;i<3;i++)box(608+i*25,41,21,5,step>i?color:'#524b68');
    if(!s){c.restore();return;}
    const card=s.card;
    const accent=card.color,outline='rgba(10,8,21,.9)';
    c.lineJoin='round';
    function text(value,x,y,size,color,align,max){
      c.font='bold '+size+'px "Microsoft YaHei",sans-serif';
      c.textAlign=align;
      c.lineWidth=4;c.strokeStyle=outline;c.strokeText(value,x,y,max);
      c.fillStyle=color;c.fillText(value,x,y,max);
    }
    drawRank(c,s,text,box);

    const player=r.screenPoint(G.Player.x,G.Player.y);
    const n=nextCue(s,position(s));
    if(r.finale)G.Finale.cue(c,r);
    const hint=s.charged||r.finale?'':n?.hint||(s.feedback?s.verdict:s.total===0?'空格充能':'');
    if(hint && (!r.tutorial || r.tutorial.rhythm)){
      // 文字贴着判定圈外侧。靠近下边缘时改到头顶，避开身体。
      const cy=player.y+(beatCenterY-G.Player.holdLift)*r.zoom;
      const y=cy+beatRadius+36<G.CFG.VIEW_H?cy+beatRadius+29:cy-beatRadius-12;
      text(hint,G.clamp(player.x,62,G.CFG.VIEW_W-62),y,21,n?.hint?cueColor(n):s.chargePulse?'#fff4ae':C.white,'center',116);
    }

    // 左上仅保留不必逐拍盯看的状态信息。
    if(player.x<500&&player.y<305)c.globalAlpha=.38;
    const gold='#ffda73',fill=s.charged?gold:accent;
    text('R  '+G.Finale.name(r.charId),20,119,16,fill,'left',111);
    if(r.finale){
      const f=r.finale;
      text(f.count+(f.blink?" 斩":" 奏")+"    ·    "+f.interval.toFixed(2)+" 秒 / 拍",140,119,17,f.ink,"left",278);
    }else{
      const units=MAX_ENERGY/ENERGY_PER_HIT,cell=220/units;
      for(let i=0;i<units;i++){
        const x=140+i*cell;
        box(x-1,107,cell,12,'rgba(10,8,21,.65)');
        box(x,108,cell-2,10,i*ENERGY_PER_HIT<s.energy?fill:'rgba(125,117,148,.56)');
      }
      text(s.charged?'就绪':s.energy+'%',424,119,17,fill,'right',62);
    }
    const reward=s.hitPulse&&s.combo&&!s.chain;
    for(let i=0;i<4;i++){
      const x=20+i*24;
      box(x-1,137,22,8,outline);
      box(x,138,20,6,reward?gold:s.chain>i?accent:'#797486');
    }
    text('战斗合拍 ×4  '+card.effect,124,147,15,accent,'left',292);
    const title=s.change!==null?'下小节换曲':card.audio?card.title:card.name;
    if(r.tower&&!r.tutorial)text(G.Field.status(r),20,223,15,r.tower.field.fuel>0?'#ffdb7b':r.tower.floor.color,'left',415);
    if(r.tower)text((G.Armory.active(r)?G.Armory.alt(r.char()):G.Armory.primary(r.char())).name+'　'+(r.char().look?G.Instruments.status(r):G.Signature.status(r)),20,199,15,r.char().color,'left',415);
    text(title+'  ·  '+(S.enabled?Math.round(card.bpm)+' BPM':'M 开声音'),20,175,15,C.white,'left',394);
    c.restore();
  }
  G.Music={breakCombo,action,drawBeatRing,drawAura,drawNotes,noteAt,scenes,settings,create,index,frame,tap,stop,hud,local,track,start,fade,compose,prepare,ranks,rank};
})();
