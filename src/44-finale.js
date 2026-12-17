// 终演技。战斗和绘制共用一个时间轴，停顿时波前和判定一起停。
(function(){
  'use strict';
  const G=window.G, P=G.Player, tau=2*Math.PI;
  const reach=50*4, radius=160;
  const name=id=>id==='anon'?'绯弦瞬闪':'星穹返奏';
  const waves=[
    {start:0, duration:1.18, power:2.6, ink:'#65faff'},
    {start:.58, duration:1.18, power:3.6, ink:'#b794ff'},
    {start:1.96, duration:.9, power:8, ink:'#ffda8c', back:true}
  ];
  const clamp=t=>Math.max(0,Math.min(1,t));
  const phase=(f,w)=>clamp((f.t-w.start)/w.duration);
  const front=(f,w)=>radius*(w.back?1-phase(f,w):phase(f,w));
  function chord(root){
    for(const k of [1,1.5,2])G.Sfx.blip({type:'triangle',f0:root*k,dur:.32,gain:.055});
  }
  function cast(r){
    const s=r.musicScene;
    if(!s||r.ended||r.phase!=='wave'||P.dead||r.kasumiHold||r.finale||G.game.paused)return false;
    if(!s.charged){r.toastMsg('双圈重合按空格 · 终演 '+s.energy+'%',G.C.gold);return false;}
    const f={x:P.x,y:P.y,t:0,base:r.char().dmg*r.stats.dmgMul,blink:r.charId==='anon'};
    if(f.blink){
      f.targets=G.Zombies.list.filter(z=>!z.dead&&Math.hypot(z.x-f.x,z.y-f.y)<=reach);
      if(!f.targets.length){r.toastMsg('50 米内没有目标 · 能量保留',G.C.gold);return false;}
      const angle=z=>Math.atan2(z.y-f.y,z.x-f.x);
      f.targets.sort((a,b)=>angle(a)-angle(b));
      f.pass=Math.min(.88,.34+.038*f.targets.length);
      f.step=0;f.trail=[];f.tip={x:f.x,y:f.y};
      P.vx=P.vy=0;P.walking=false;
      P.slideT=0;
    }else{
      f.hits=waves.map(()=>new Set());
      G.Acts.animate(-Math.PI/2,3,.46,true);
    }
    r.finale=f;
    s.energy=0;
    s.feedback=s.chargePulse=0;
    r.toastMsg('终演 · '+name(r.charId),f.blink?'#ff91c7':'#98ecff');
    chord(f.blink?330:196);
    return true;
  }
  function hit(r,z,damage,color,big){
    const amount=G.Zombies.damage(z,damage,r,false,'finale');
    if(amount>0)G.Fx2.float(z.x+(r.finale?.blink?(big?9:-9):0),z.y-z.size*.98,String(Math.round(amount)),color,.46,big);
  }
  function dash(f,x,y,back,home){
    const from=f.tip, a=Math.atan2(y-from.y,x-from.x);
    f.tip={x,y,fromX:from.x,fromY:from.y,t:f.t,back,home};
    f.trail.push(f.tip);
    P.face(Math.cos(a),Math.sin(a));
    G.Acts.animate(a,back?3:2,.16,true);
  }
  function blink(r,f){
    const n=f.targets.length;
    // 按目标数分配两轮时间，低帧率下仍补齐这一帧经过的所有目标。
    while(f.step<2*n&&f.t>=.1+f.pass*f.step/n){
      const i=f.step++,back=i>=n,z=f.targets[back?2*n-i-1:i];
      if(i===n)chord(494);
      if(z.dead)continue;
      dash(f,z.x+(back?-8:8),z.y,back,false);
      hit(r,z,f.base*(back?5.5:4),back?'#ffe7a1':'#ff90ca',back);
      if(r.ended)return;
    }
    while(f.trail.length&&f.t-f.trail[0].t>.39)f.trail.shift();
    // 首轮清场后提前收招，避免停在已经消失的目标上。
    if(f.step>=n&&!f.homeAt&&f.targets.every(z=>z.dead))f.homeAt=f.t+.12;
    const end=Math.min(f.homeAt||Infinity,.1+2*f.pass);
    if(f.t>=end&&!f.tip.home){
      dash(f,f.x,f.y,true,true);
      G.fx.addShake(2);
      chord(659);
    }
    if(f.t>=end+.2){
      P.hurtCd=Math.max(.25,P.hurtCd);
      r.finale=null;
    }
  }
  function concert(r,f,previous){
    for(let i=0;i<waves.length;i++){
      const w=waves[i];
      if(f.t<w.start||previous>=w.start+w.duration)continue;
      if(previous<w.start)chord(w.back?392:294);
      const edge=front(f,w),seen=f.hits[i];
      for(const z of G.Zombies.list){
        if(z.dead||seen.has(z))continue;
        const d=Math.hypot(z.x-f.x,z.y-f.y);
        if(w.back?d>radius||d<edge:d>edge)continue;
        seen.add(z);
        hit(r,z,w.power*f.base,w.ink,w.back);
        if(r.ended)return;
      }
    }
    const end=waves[2].start+waves[2].duration;
    if(f.t>=end&&previous<end){
      G.fx.addShake(3);chord(523);
      G.Fx2.burst(f.x,f.y,'#fff2ab',24,120);
    }
    if(f.t>=end+.32)r.finale=null;
  }
  function update(r,dt){
    if(!r.finale||G.game.paused||r.ended)return;
    const f=r.finale,previous=f.t;
    f.t+=dt;
    if(f.blink)blink(r,f);else concert(r,f,previous);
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
    c.save();
    c.translate(f.x,f.y);
    if(f.blink){
      glow(c,0,0,230,'#1e001a92');
      c.globalCompositeOperation='lighter';
      ring(c,18+3*Math.sin(9*f.t),'#ff86bd88',.7);
      for(const z of f.targets){
        if(!z.dead)star(c,z.x-f.x,z.y-f.y-z.size*.84,4,'#ff9fce');
      }
    }else{
      const r=front(f,waves[0])*front(f,waves[2])/radius;
      if(r>0){
        c.fillStyle='#22144585';c.beginPath();c.arc(0,0,r,0,tau);c.fill();
        keys(c,r,f.t);
        c.globalCompositeOperation='lighter';
        glow(c,0,0,r,'#6144e152');
        for(const m of [.45,.61,.86,.98,1])ring(c,r*m,'#a577ff9f',.42);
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
      }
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
      if(v.home){
        glow(c,x,y,50,'#ff5976a0');
        for(let i=0;i<6;i++)blade(c,x,y,i*tau/12+.4,60+p*90,1.8-3*p,i%2?ink:'#ff91bf');
        continue;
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
    const pose=P.pose(r);
    for(const v of f.trail.length?f.trail.slice(-4):[f.tip]){
      c.save();
      c.translate(v.x-P.x,v.y-P.y);
      c.globalAlpha=v===f.tip?1:.34*clamp(1-(f.t-v.t)/.39);
      G.Acts.draw(c,r,pose);
      c.restore();
    }
  }
  function draw(c,r){
    const f=r.finale;
    if(f.blink){drawBlink(c,r,f);return;}
    c.save();c.translate(f.x,f.y);c.globalCompositeOperation='lighter';
    for(const w of waves){
      if(f.t<w.start||phase(f,w)>=1)continue;
      const edge=front(f,w);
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
    const back=phase(f,waves[2]);
    for(let i=0;i<80;i++){
      const a=i*2.4+f.t*.3;
      const d=(.13+.87*((.613*i+f.t*.14)%1))*front(f,waves[0])*(1-back);
      if(d>20)star(c,Math.cos(a)*d,Math.sin(a)*d,1.8+1.4*Math.sin(i+6*f.t),back?'#ffdd88':'#c8eaff');
    }
    if(back===1){
      c.globalAlpha=clamp(1-(f.t-waves[2].start-waves[2].duration)/.32);
      glow(c,0,0,68,'#ffbb74d9');
      for(let i=0;i<6;i++)blade(c,0,0,i*tau/12+f.t,95,1.5,'#fff8bd');
    }
    c.restore();
  }
  G.Finale={name,cast,update,ground,draw};
})();
