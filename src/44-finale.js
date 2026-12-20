// 终演有自己的加速节拍。倒数、飞行和判定使用同一个战斗时钟，暂停与选卡都会冻结。
(function(){
  'use strict';
  const G=window.G,P=G.Player,tau=2*Math.PI;
  const radius=160, slow=.25, first=3, fastest=.4, windowSec=.16;
  const name=id=>G.CHARS[id]?.moves?.[3]||(id==='anon'?'绯弦瞬闪':'星穹返奏');
  const clamp=t=>Math.max(0,Math.min(1,t));
  const within=(f,p)=>(p.x-f.x)**2+(p.y-f.y)**2<=radius*radius;
  function timeScale(r,p){
    const f=r.finale;
    return f&&!f.blink&&within(f,p)?slow:1;
  }
  function chord(root){
    for(const k of [1,1.5,2])G.Sfx.blip({type:'triangle',f0:root*k,dur:.24,gain:.05});
  }
  // 优先追击另一名敌人。最后一名目标也可以无限次锁定。
  function nextTarget(previous){
    let nearest=null,best=Infinity;
    for(const z of G.Zombies.list){
      if(z.dead||z===previous)continue;
      const d=(z.x-P.x)**2+(z.y-P.y)**2;
      if(d<best){nearest=z;best=d;}
    }
    return nearest||(!previous?.dead?previous:null);
  }
  function finish(r,reason){
    const f=r.finale;
    if(!f)return;
    r.finale=null;
    if(f.blink){
      // 飞行可穿越掩体，收招落在最近一次可站立的位置。
      if(G.World.blocked(P.x,P.y,P.r)){P.x=f.safeX;P.y=f.safeY;}
      P.hurtCd=Math.max(P.hurtCd,.38);
    }
    G.Fx2.arc(f.blink?P.x:f.x,f.blink?P.y:f.y,0,f.blink?32:radius,tau,f.ink,.32,1);
    if(reason){
      G.Fx2.float(P.x,P.y-36,reason+' · '+f.count+(f.blink?' 斩':' 奏'),f.ink,.75);
      G.Sfx.blip({type:'triangle',f0:370,f1:165,dur:.16,gain:.08});
    }
  }
  function hurt(r){
    if(r.finale&&!r.finale.blink)finish(r,'受击');
  }
  function cast(r){
    const s=r.musicScene;
    if(!s||r.ended||r.phase!=='wave'||P.dead||r.kasumiHold||r.finale||G.game.paused)return false;
    if(!s.charged){r.toastMsg('双圈重合按空格 · 终演 '+s.energy+'%',G.C.gold);return false;}
    if(r.tower?.ultimate)return false;
    if(r.char().look)return G.TowerCombat.ultimate(r);
    const blink=r.charId==='anon',z=blink&&nextTarget(null);
    if(blink&&!z){r.toastMsg('暂无目标 · 能量保留',G.C.gold);return false;}
    const f={x:P.x,y:P.y,safeX:P.x,safeY:P.y,t:0,base:r.char().dmg*r.stats.dmgMul,blink,
      interval:first,elapsed:0,count:0,turn:0,pulse:0,ink:blink?'#ff92c7':'#88ebff',trail:[],echo:[]};
    r.finale=f;
    s.energy=0;s.feedback=s.chargePulse=0;
    if(blink){
      P.slideT=P.vx=P.vy=0;P.walking=false;
      slash(r,f,z);
      // 首击可以跨越整个场地，直接切到爱音所在的位置。
      r.cam.x=G.clamp(P.x-r.vw/2,0,G.CFG.ARENA_W-r.vw);
      r.cam.y=G.clamp(P.y-r.vh/2,0,G.CFG.ARENA_H-r.vh);
      r.view.ready=false;
    }else G.Acts.animate(-Math.PI/2,3,.46,true);
    chord(blink?330:196);
    return true;
  }
  function hit(r,z,damage,color){
    const amount=G.Zombies.damage(z,damage,r,false,'finale');
    if(amount>0)G.Fx2.float(z.x,z.y-z.size*.95,String(Math.round(amount)),color,.48);
  }
  function flyTo(f,z){
    f.target=z;
    f.fromX=P.x;f.fromY=P.y;f.depart=f.elapsed;
    f.echo.length=0;
  }
  function slash(r,f,z){
    const back=!!(f.count%2),x=z.x+(back?-9:9),y=z.y;
    const a=Math.atan2(y-P.y,x-P.x);
    f.trail.push({x,y,fromX:P.x,fromY:P.y,t:f.t,back});
    P.x=x;P.y=y;
    P.face(Math.cos(a),Math.sin(a));
    G.Acts.animate(a,back?3:2,.22,true);
    f.count++;f.last=z;
    hit(r,z,5*f.base,back?'#ffe7a1':f.ink);
    if(r.finale!==f)return;
    if(!G.World.blocked(P.x,P.y,P.r)){f.safeX=P.x;f.safeY=P.y;}
    flyTo(f,nextTarget(z));
    if(!f.target&&!r.spawnQueue.length)finish(r);
  }
  function pulse(r,f){
    f.count++;f.pulse=1;
    const ink=f.count%2?'#9dfaff':'#ffd294';
    G.Acts.animate(-Math.PI/2,3,.25,true);
    // 每次按下只结算当时圈内的敌人，死亡触发的新召唤物等下一拍。
    for(const z of G.Zombies.list.slice()){
      if(z.dead||!within(f,z))continue;
      hit(r,z,3.6*f.base,ink);
      if(r.finale!==f)return;
    }
    G.fx.addShake(1.4);
    if(!r.spawnQueue.length&&!G.Zombies.list.some(z=>!z.dead))finish(r);
  }
  function onBeat(f){return Math.abs(f.elapsed-f.interval)<=windowSec+1e-7;}
  function tap(r){
    const f=r.finale;
    if(!f||r.phase!=='wave'||G.game.paused||r.ended||P.dead||r.kasumiHold)return false;
    if(f.blink){
      if(f.target?.dead)flyTo(f,nextTarget(f.last));
      if(!f.target)return false;
    }
    if(!onBeat(f)){finish(r,'断拍');return false;}
    f.turn++;
    f.elapsed=0;
    f.interval=Math.max(fastest,f.interval*.78);
    if(f.blink)slash(r,f,f.target);else pulse(r,f);
    chord((f.blink?330:220)*[1,1.125,1.25,1.5,1.875,2][f.turn%6]);
    return true;
  }
  function flight(f){
    const z=f.target;
    // 弧线跟踪移动中的目标，单体时沿交替的左右弧回到同一个敌人。
    const u=clamp((f.elapsed-f.depart)/Math.max(.001,f.interval-f.depart));
    const t=u*u*(3-2*u),side=f.count%2?1:-1,arc=Math.sin(Math.PI*u);
    P.x=G.clamp(f.fromX+(z.x+side*10-f.fromX)*t+side*arc*29,P.r,G.CFG.ARENA_W-P.r);
    P.y=G.clamp(f.fromY+(z.y-f.fromY)*t-arc*32,P.r,G.CFG.ARENA_H-P.r);
    if(!G.World.blocked(P.x,P.y,P.r)){f.safeX=P.x;f.safeY=P.y;}
    if(!f.echo.length||f.t-f.echo[f.echo.length-1].t>=.035){
      f.echo.push({x:P.x,y:P.y,t:f.t});
      if(f.echo.length>9)f.echo.shift();
    }
  }
  function update(r,dt){
    const f=r.finale;
    if(!f||G.game.paused||r.phase==='levelup')return;
    if(r.ended||P.dead||r.phase!=='wave'){finish(r);return;}
    f.t+=dt;f.pulse=Math.max(0,f.pulse-dt*2.9);
    if(f.blink){
      while(f.trail.length&&f.t-f.trail[0].t>.39)f.trail.shift();
      if(!f.target||f.target.dead){
        flyTo(f,nextTarget(f.last));
        if(!f.target){
          if(!r.spawnQueue.length)finish(r);
          else f.elapsed=0;
          return;
        }
      }
    }
    const before=f.interval-f.elapsed;
    f.elapsed+=dt;
    const left=f.interval-f.elapsed;
    if(left < -windowSec-1e-7){finish(r,'断拍');return;}
    if(f.blink)flight(f);
    // 三秒起拍和后续加速拍的提示音与环同步。
    if(left<=0&&before>0)G.Sfx.blip({type:'sine',f0:1046,dur:.075,gain:.1});
    else if((f.turn===0&&Math.ceil(before)>Math.ceil(left))||
      (f.turn>0&&before>f.interval/2&&left<=f.interval/2))
      G.Sfx.blip({type:'sine',f0:523,dur:.07,gain:.065});
  }

  function ring(c,r,ink,width){
    c.strokeStyle=ink;c.lineWidth=width;
    c.beginPath();c.arc(0,0,r,0,tau);c.stroke();
  }
  function glow(c,x,y,r,ink){
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,ink);g.addColorStop(1,ink.slice(0,7)+'00');
    c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
  }
  function star(c,x,y,r,ink){
    c.fillStyle=ink;c.beginPath();
    c.moveTo(x,y-r);c.lineTo(x+.12*r,y-.16*r);c.lineTo(x+.75*r,y);
    c.lineTo(x+.12*r,y+.16*r);c.lineTo(x,y+r);c.lineTo(x-.12*r,y+.16*r);
    c.lineTo(x-.75*r,y);c.lineTo(x-.12*r,y-.16*r);c.fill();
  }
  function keys(c,r,t){
    c.save();c.rotate(t*.29);
    for(let i=0;i<70;i++){
      c.rotate(tau/70);
      c.fillStyle=i%7===0?'#ffeeb8':'#b7dfff99';
      c.fillRect(-r*.04,r*.87,r*.08,r*.105);
      if(i%7!==2&&i%7!==6){
        c.fillStyle='#171330';c.fillRect(r*.025,r*.904,r*.036,r*.075);
      }
    }
    c.restore();
  }
  function ground(c,f){
    if(f.blink)return;
    c.save();c.translate(f.x,f.y);
    const r=radius;
    c.fillStyle='#22144585';c.beginPath();c.arc(0,0,r,0,tau);c.fill();
    keys(c,r,f.t);
    c.globalCompositeOperation='lighter';
    glow(c,0,0,r,'#6144e152');
    for(const m of [.33,.57,.86,.98,1])ring(c,r*m,'#a577ff9f',.42);
    c.rotate(-.24*f.t);
    c.strokeStyle='#94c8ff73';c.lineWidth=.42;
    c.beginPath();
    for(let i=0;i<=12;i++){
      const a=tau*i*5/12;
      c.lineTo(r*.84*Math.cos(a),r*.84*Math.sin(a));
    }
    c.stroke();
    for(let i=0;i<12;i++){
      c.rotate(tau/12);star(c,r*.84,0,5,'#ffdb87');
      glow(c,r*.84,0,12,'#79bcff90');
    }
    c.restore();
  }
  function blade(c,x,y,a,len,w,ink){
    c.save();c.translate(x,y);c.rotate(a);
    c.fillStyle=ink;c.beginPath();c.moveTo(-len,0);c.lineTo(0,-w);
    c.lineTo(len,0);c.lineTo(0,w);c.fill();c.restore();
  }
  function drawBlink(c,r,f){
    c.save();c.globalCompositeOperation='lighter';
    for(const v of f.trail){
      const p=clamp((f.t-v.t)/.39),x=v.x,y=v.y-10;
      const ink=v.back?'#ffad51':'#ff3994',a=v.back?.72:-.72;
      c.globalAlpha=(1-p)*.88;
      c.beginPath();c.moveTo(v.fromX,v.fromY-10);c.lineTo(x,y);
      c.lineWidth=4;c.strokeStyle=ink+'50';c.stroke();
      c.lineWidth=.75;c.strokeStyle='#ffdccf';c.stroke();
      // 六根琴弦连接两次瞬移，收招时回到原点。
      const mx=(v.fromX+x)/2,my=(v.fromY-10+y)/2;
      for(let k=0;k<6;k++){
        const bend=(k-2.5)*(3+4*Math.sin(p*6+k*.42));
        c.beginPath();c.moveTo(v.fromX,v.fromY-10);
        c.quadraticCurveTo(mx+bend*.45,my+bend,x,y);
        c.strokeStyle=k%2?ink:'#ffdc8b';c.lineWidth=.38;c.stroke();
        const t=(p*2+k/6)%1;
        star(c,v.fromX+(x-v.fromX)*t,v.fromY-10+(y+10-v.fromY)*t+2*t*(1-t)*bend,2.4,'#fffacf');
      }
      const cx=x+(v.back?8:-8);
      glow(c,cx,y,27,ink+'9f');
      const l=36+26*p;
      blade(c,cx,y,a,l,4*(1-p),ink);
      blade(c,cx,y,a,l,.98*(1-p),'#fff4d4');
      blade(c,cx,y,-a,l*.52,1.5,ink);
      for(let k=0;k<7;k++){
        const b=k*2.4+v.t;
        star(c,cx+Math.cos(b)*(12+p*28),y+Math.sin(b)*(7+p*18),2+k%4,'#ffdd95');
      }
    }
    c.restore();
    const z=f.target;
    if(z){
      c.save();c.translate(z.x,z.y-10);
      c.strokeStyle='#ffafca';c.lineWidth=1.1;
      for(let i=0;i<4;i++){
        c.rotate(tau/4);
        c.beginPath();c.moveTo(10,-14);c.lineTo(14,-14);c.lineTo(14,-10);c.stroke();
      }
      star(c,0,-21,5+Math.cos(f.t*8),'#ffe6ac');
      c.restore();
    }
    const pose=P.pose(r);
    c.save();c.globalCompositeOperation='lighter';
    for(let j=0;j<3;j++){
      c.beginPath();
      for(const pt of f.echo)c.lineTo(pt.x,pt.y-10+(j-1)*3*Math.sin((f.t-pt.t)*7));
      c.lineTo(P.x,P.y-10);c.strokeStyle=j===1?'#ffd1ab':'#ff5386aa';
      c.lineWidth=.64;c.stroke();
    }
    c.restore();
    for(let i=0;i<f.echo.length;i+=3){
      const pt=f.echo[i];
      c.save();c.translate(pt.x-P.x,pt.y-P.y);
      c.globalAlpha=.23*clamp(1-(f.t-pt.t)/.32);
      G.Acts.draw(c,r,pose);c.restore();
    }
    G.Acts.draw(c,r,pose);
  }
  function draw(c,r){
    const f=r.finale;
    if(f.blink){drawBlink(c,r,f);return;}
    c.save();c.translate(f.x,f.y);c.globalCompositeOperation='lighter';
    const back=f.count%2===0;
    const edge=radius*(back?f.pulse:1-f.pulse);
    if(f.pulse>0){
      const w={ink:back?'#ffce88':'#8aefff',back};
      c.globalAlpha=Math.min(1,f.pulse*3);
      c.save();c.rotate(f.t*(w.back?-1:.55));
      ring(c,edge,w.ink+'35',8);ring(c,edge,w.ink,1.15);
      for(let j=1;j<=4;j++)ring(c,Math.abs(edge+(w.back?1:-1)*j*2.35),w.ink+'98',.36);
      for(let i=0;i<32;i++){
        c.rotate(tau/32);
        const h=6+16*Math.pow(Math.sin(i*3.72+4*f.t),2);
        blade(c,edge,0,0,w.back?h*1.7:h,.9,w.ink+'99');
        if(i%4===0)glow(c,edge,0,16,w.ink+'88');
        star(c,edge,0,h*.38,'#fffcd9');
      }
      c.restore();
    }
    c.globalAlpha=1;
    for(let i=0;i<80;i++){
      const a=i*2.4+f.t*.28;
      const d=(.13+.87*((.613*i+f.t*.09)%1))*radius;
      if(d>20)star(c,Math.cos(a)*d,Math.sin(a)*d,1.8+1.4*Math.sin(i+6*f.t),back?'#ffdd88':'#c8eaff');
    }
    c.restore();
  }

  // 在屏幕坐标绘制，文字保持大小，不跟随世界缩放。
  function cue(c,r){
    const f=r.finale,point=r.screenPoint(P.x,P.y-12),waiting=f.blink&&!f.target;
    const left=f.interval-f.elapsed,ready=!waiting&&onBeat(f);
    const ink=ready?'#ffe48d':f.ink;
    c.save();c.translate(point.x,point.y);
    if(!waiting){
      const outer=99+77*clamp(left/f.interval);
      ring(c,99,'#120d22bb',8);
      ring(c,99,ready?'#fff3ad':'#fff9f1bb',3);
      ring(c,outer,'#160e24ac',8);
      ring(c,outer,ink,ready?7:4);
      c.save();
      for(let i=0;i<4;i++){
        c.fillStyle=ink;c.rotate(tau/4);
        c.fillRect(91,-2,16,4);
        star(c,outer,0,ready?13:7,'#fff6bd');
      }
      c.restore();
    }
    const line=waiting?'等待下一位':ready?'空格！':f.turn===0?Math.ceil(left)+'   ·   合圈按空格':left.toFixed(2)+' s   ·   空格';
    const below=f.blink&&f.target&&f.target.y>P.y+12&&Math.abs(f.target.x-P.x)<32;
    const dy=point.y>G.CFG.VIEW_H-156||(below&&point.y>220)?-135:137;
    c.translate(G.clamp(point.x,111,G.CFG.VIEW_W-111)-point.x,dy);
    c.fillStyle='#120d24ce';c.fillRect(-94,-21,188,41);
    c.fillStyle=ink;c.fillRect(-94,18,188*(waiting?0:clamp(f.elapsed/f.interval)),3);
    c.textAlign='center';c.textBaseline='middle';
    c.font='bold '+(ready?28:21)+'px "Microsoft YaHei",sans-serif';
    c.fillText(line,0,0);
    c.restore();
  }
  G.Finale={name,cast,update,ground,draw,tap,cue,timeScale,hurt,finish};
})();

