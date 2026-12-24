// 离线演出。画面只使用游戏自己的图库和原生 Canvas，不下载模型。
(function(){
  'use strict';
  const G=window.G;
  // 溪边的八小节循环。与战斗共用总音量，换场时销毁整条音轨。
  G.mapleScore=function(){
    const a=G.Sfx.enabled&&G.Sfx.init();
    if(!a)return ()=>{};
    const output=a.createGain(),send=a.createDelay();
    output.gain.value=.42;output.connect(G.Sfx.master);
    send.delayTime.value=.265;
    const echo=a.createGain();echo.gain.value=.18;send.connect(echo);echo.connect(output);
    const bass=[50,45,47,42,43,50,40,45];
    const chords=[[57,62,66,69],[52,61,64,71],[54,62,66,69],[49,57,64,66],[50,59,62,69],[57,62,64,66],[47,55,62,66],[52,59,61,64]];
    const song=[[78,81,0,76],[76,73,0,69],[71,74,78,0],[76,0,73,0],[74,71,69,71],[69,66,0,64],[67,71,74,0],[73,71,0,0]];
    const sec=.43;
    let beat=0,at=a.currentTime+.08;
    function note(n,t,d,v,guitar){
      if(!n)return;
      const f=440*Math.pow(2,(n-69)/12);
      const env=a.createGain();env.connect(output);env.connect(send);
      env.gain.setValueAtTime(.00001,t);env.gain.exponentialRampToValueAtTime(v,t+.014);
      env.gain.exponentialRampToValueAtTime(.00001,t+d);
      for(const [ratio,level] of [[1,1],[2.002,guitar?.36:.18],[3.006,guitar?.18:.065]]){
        const osc=a.createOscillator(),mix=a.createGain();
        osc.frequency.value=f*ratio;mix.gain.value=level;
        osc.connect(mix);mix.connect(env);osc.start(t);osc.stop(t+d+.05);
      }
    }
    function schedule(){
      if(document.hidden||a.state!=='running')return;
      if(at<a.currentTime)at=a.currentTime+.08;
      while(at<a.currentTime+.45){
        const bar=(beat>>3)%8,i=beat%8;
        if(!i)note(bass[bar],at,3.9,.34,true);
        if(i!==0&&i!==7)note(chords[bar][[0,0,1,2,3,1,2,0][i]],at,1.95,.135,true);
        if(i%2===0)note(song[bar][i>>1],at+.018,3.1,.22,false);
        at+=sec;beat++;
      }
    }
    schedule();const loop=setInterval(schedule,120);
    return ()=>{clearInterval(loop);output.gain.setTargetAtTime(0,a.currentTime,.05);setTimeout(()=>{output.disconnect();send.disconnect()},300)};
  };
  G.MapleStage=function(screen,scene,next){
    const host=document.createElement('div');
    host.className='tdPages ms';host.onclick=next;
    const el=document.createElement('canvas');el.width=1440;el.height=810;
    host.append(el);screen.append(host);
    const c=el.getContext('2d'),forest=scene.place!=='basement';
    const img=src=>{const i=new Image();i.src=src;return i};
    const guests={};
    for(const [k,id] of Object.entries({Y:'nagasaki-soyo',R:'shiina-taki',U:'misumi-uika'})){
      if(scene.cast?.includes(k))guests[k]=img(G.CHARS[id].look.file);
    }
    const bg=img(scene.cast?G.RingStory.backdrop(scene.place):scene.key==='opening'?G.StageBackgrounds.creek:forest?G.StageBackgrounds.grove:G.StageBackgrounds.ring);
    const faces=img('assets/tutorial-faces.png'),tomori=img(G.TowerStory.schoolTomori);
    const comic=scene.place==='comic'?img('assets/maple-comic.png'):null;
    const colors={R:'#d8b9ff',Y:'#f8cd94',U:'#ffe591',S:'#b7ccff',T:'#9cdfff',A:'#ffb4cc',P:'#b5efd6',M:'#d8c8e5'};
    const ready=i=>i&&i.complete&&i.naturalWidth;
    const tau=Math.PI*2;
    const box=(x,y,w,h,r,color)=>{c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()};
    function text(str,x,y,size,color='#fff',weight=500,align='left',max=1320){
      c.fillStyle=color;c.textAlign=align;c.font=weight+' '+size+'px "Microsoft YaHei",sans-serif';
      c.fillText(str,x,y,max);
    }
    function wrap(str,x,y,w,size,ink){
      let line='';
      for(const ch of str){
        if(ch==='\n'||line.length>=Math.floor(w/size)){text(line,x,y,size,ink);line='';y+=size*1.47}
        if(ch!=='\n')line+=ch;
      }
      text(line,x,y,size,ink);
    }
    function glow(x,y,r,a){
      const g=c.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,'rgba(174,239,255,'+a+')');g.addColorStop(1,'#6d9fff00');
      c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
    }
    function stone(x,y,r,awake=false){
      c.save();c.translate(x,y);c.scale(r/55,r/55);
      box(-53,-46,106,92,40,'#454553');box(-48,-47,96,85,39,'#77788a');box(-35,-31,70,68,31,'#f1e7dc');
      for(const side of [-1,1])box(17*side-4,-11,8,awake?15:3,3,'#241f2d');
      box(-7,0,14,7,3,'#d4884e');c.restore();
    }
    let p,idx,start,raf,prev=0;
    function phone(t){
      const x=478,y=97+40*Math.max(0,1-t*4),w=484;
      const messenger=p.n===3;
      box(0,0,1440,810,0,'#0e081663');box(x-8,y-8,w+16,466,38,'#171620');box(x,y,w,450,32,'#edf0f6');
      const title=messenger?'陌生人':p.fx==='line'?'LINE':p.fx==='search'?'搜索':['redial','call'].includes(p.fx)?'电话':'动态';
      text('18:06',x+29,y+35,18,'#42435a',700);text('▮▮▮   82%',x+w-30,y+35,18,'#42435a',700,'right');
      text(title,x+w/2,y+82,30,'#202238',700,'center');box(x+18,y+104,w-36,2,0,'#d6d7df');
      if(p.fx==='line'){
        text('好友（0）      群组（0）',720,y+168,29,'#278856',600,'center');
        text('暂无聊天记录',720,y+286,27,'#737586',500,'center');
      }else if(p.fx==='search'){
        const [word,result]=p.text.split('　');box(x+30,y+134,w-60,68,24,'#dfe5ee');
        text(word,x+55,y+178,29,'#1f253f');text(result,720,y+320,29,'#737586',500,'center');
      }else{
        if(messenger){
          box(x+24,y+134,58,58,29,'#a9adc0');text('?',x+53,y+175,31,'#fff',700,'center');
          if(p.fx==='offline')text('已离线',720,y+411,21,'#9396a2',400,'center');
        }
        const err=['blocked','fail','redial'].includes(p.fx);
        wrap(p.text,x+(messenger?100:40),y+173,messenger?345:412,27,err?'#b33644':'#273041');
      }
    }
    function actor(id,x,y,size,t){
      const item=lastFace[id];
      const reaction=item?.react?.[id],reactFace=({'!':2,h:3,q:1,s:1,w:1,c:1})[reaction];
      const active=p.id===id;
      c.save();c.globalAlpha=active?1:.82;
      if(active)y-=Math.sin(Math.min(1,t*3.5)*Math.PI)*17;
      const pan=p.n===6&&p.line>6&&id==='A'?Math.sin(t*53)*6:0;
      c.translate(x+pan,y+Math.sin(t*2+x)*3);
      c.shadowColor='#170e1db0';c.shadowBlur=18;c.shadowOffsetY=10;
      if(guests[id]){const soyo=guests[id];
        if(ready(soyo)){c.imageSmoothingEnabled=false;c.drawImage(soyo,-size*.58,-size*.58,size*1.16,size*1.16)}
        c.restore();return;
      }
      const sheet=id==='T'?tomori:faces;
      if(ready(sheet)){
        const sw=sheet.width/4,sh=sheet.height/2;
        c.drawImage(sheet,sw*(reactFace??item?.face??0),id==='S'?sh:0,sw,sh,-size/2,-size/2,size,size);
      }
      c.restore();
    }
    function frame(now){
      raf=requestAnimationFrame(frame);
      if(!p||now-prev<30||document.hidden)return;prev=now;
      const t=(now-start)/1000,{fx,n,line}=p,force=fx==='pull'||fx==='flash';
      const special=p.id==='B'||p.id==='F',three=n>=8||n===7&&line>=4;
      const mobile=p.id==='P'||p.id==='M'||fx==='line';
      const still=n===8&&line>=20;
      c.save();c.fillStyle='#16121b';c.fillRect(0,0,1440,810);
      if(force&&t>=0&&t<.23&&G.Save.data.pref.shake)c.translate(Math.sin(t*43)*6,Math.sin(t*56)*4);
      if(ready(bg))c.drawImage(bg,-12,-7,1464,824);
      const shade=c.createLinearGradient(0,0,0,810);
      shade.addColorStop(0,'#100914a8');shade.addColorStop(.44,'#10091414');shade.addColorStop(1,'#130b19c9');
      c.fillStyle=shade;c.fillRect(0,0,1440,810);
      if(forest&&!scene.cast)for(let i=0;i<25;i++){
        const time=still?0:now/1000;
        c.save();c.translate((i*257+time*18)%1440,(i*109+time*(29+i%8))%830);
        c.rotate(i+time);c.fillStyle=i%2?'#f8ba55d9':'#c64422db';
        c.beginPath();for(let j=0;j<10;j++){c.lineTo(0,j%2?4:12);c.rotate(tau/10)}c.fill();c.restore();
      }
      if(still)box(0,0,1440,810,0,'#0a0b2ba8');
      if(scene.cast){
        const row=p.castOn||scene.cast,count=row.length;
        for(const [i,id] of [...row].entries())actor(id,720+(i-(count-1)/2)*(count===4?340:432)-(p.drift&&id==="A"?42:0),405+(p.drift&&id==="A"?18:0),count===4?319:360,t);
        if(n===39.5&&line>=2&&line<=23){
          box(488,96,465,8,4,'#ece0db38');
          const progress=line>=23?.59:Math.min(1,(line-2)/15);
          box(488,96,465*progress,8,4,'#ffe7b7');
          box(964,82,109,34,5,'#201522ce');text(line>=17?'电量 3%':'▶   播放',1019,107,20,line>=17?'#fe9477':'#ffe7b7',600,'center');
        }
        if(mobile){
          box(455,145,530,342,22,'#fffaf5f7');
          text(p.id==='M'?'陌生人':n===27?'排练预约':'手机',494,199,28,'#574063');
          text('18:27',885,199,22,'#574063');
          wrap(p.text,493,272,437,28,'#2f2638');
        }
      }else if(n===6&&line>=6&&ready(comic)){
        box(0,0,1440,810,0,'#110b19dc');c.drawImage(comic,251,42,938,528);
      }else if(!special){
        const near=three?274:407;
        actor('A',n===9&&line>=12?402:near,411+(fx==='down'?67:0),three?366:418,t);
        actor('S',1440-near-(fx==='walk'?98:0),411,three?366:418,t);
        if(three){
          actor('T',720,411,366,t);
          glow(720,539,88,.68);
          c.save();c.translate(720,539);c.rotate(.7854);box(-17,-17,34,34,4,'#60caff');box(-15,-15,15,15,2,'#ddffff');c.restore();
        }
        if(n===5&&line>=12)stone(670,491,73,line>=25);
        if(still||fx==='fall')for(let i=0;i<11;i++){
          const a=t*.53+i*tau/11;stone(720+Math.sin(a)*344,367+Math.cos(a)*207+(fx==='fall'?580*t*t:0),22+i%4*4);
        }
        if(force||['gem','pulse','warm','reveal'].includes(fx))glow(force?275:720,440,force?1120:251,.68+.19*Math.sin(t*5));
        if(mobile)phone(t);
      }
      if(fx==='flash'){box(0,0,1440,810,0,'rgba(255,255,255,'+Math.max(0,1-t*1.5)+')');if(!scene.cast&&t>p.dur)box(0,0,1440,810,0,'#000')}
      if(special){
        box(0,0,1440,810,0,fx==='end'?'#fff9e9e8':'#08061ac9');
        const ink=fx==='end'?'#412732':'#fff3d5';
        text(p.who,720,326,40,ink,500,'center');
        box(625,373,190,2,0,'#c99561');text(p.text,720,479,49,ink,700,'center');
      }else if(scene.cast||!(fx==='flash'&&t>p.dur)){
        text(String(n).padStart(2,'0')+'   /   '+p.heading,48,57,26,'#fff4e2',600);
        const ink=colors[p.id]||'#ffdfae';
        box(70,590,1300,181,22,'#15111ff0');box(104,623,5,32,2,ink);
        text(p.who||'◇',128,651,32,ink,700);
        wrap(p.text.replaceAll('\n','　'),112,707,1190,Math.min(32,Math.floor(2378/Math.max(1,p.text.length))),'#fff7ef');
        text('▼',1317,743+3*Math.sin(t*3),19,ink);
      }
      c.restore();
    }
    const lastFace={};
    let fxBus=null;
    function resetFx(){
      if(!fxBus)return;
      const bus=fxBus;fxBus=null;
      bus.gain.setTargetAtTime(0,G.Sfx.ctx.currentTime,.006);
      setTimeout(()=>bus.disconnect(),48);
    }
    function draw(page,index){
      resetFx();
      for(const id of scene.cast||'AST'){
        lastFace[id]=null;
        for(let i=index;i>=0;i--){
          const q=scene.pages[i];
          if(q.id===id||q.react?.[id]){lastFace[id]=q;break}
        }
      }
      p=page;idx=index;start=performance.now();
      el.setAttribute('aria-label',p.who+'　'+p.text);
      const notes={door:[135,91,118],call:[480,610],redial:[480],fail:[330,235],blocked:[300,193],
        ding:[880,1175,988],gem:[659,988,1318],warm:[523,659,784],click:[160],buzz:[83,89,95],
        wing:[109,103],charge:[92],pull:[73],pulse:[880,987],hum:[392,440,493],eyes:[550,710],leaf:[1568,1760]};
      if(G.Sfx.enabled&&G.Sfx.ctx&&notes[p.fx]){
        fxBus=G.Sfx.ctx.createGain();fxBus.connect(G.Sfx.master);
        fxBus.gain.value=G.mapleVoice(p) ? .42 : .85;
        notes[p.fx].forEach((f,i)=>G.Sfx.blip({bus:fxBus,type:f<125?'sawtooth':'sine',f0:f,dur:f<125?.63:.39,time:G.Sfx.ctx.currentTime+i*.14,gain:.13}));
      }
    }
    raf=requestAnimationFrame(frame);
    return {draw,destroy(){resetFx();cancelAnimationFrame(raf);host.remove()}};
  };
})();
