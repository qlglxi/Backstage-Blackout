// 拾遗之森。保留已有机关计时与碰撞。
(function(){
  'use strict';
  const G=window.G,P=G.Player,F=G.Fx2,C=G.CFG;
  const speed=615,period=8,half=15,length=234,head=4;
  const ys=[];
  for(let base=C.ARENA_H/2-704;base<C.ARENA_H;base+=352)
    for(const dir of [1,-1]){
      const y=base-104*dir;
      if(y>=64&&y<=C.ARENA_H-64)ys.push({y,dir});
    }
  function create(){
    return ys.map(({y,dir})=>({train:true,y:y+half,rail:y,dir,x:0,cycle:-1,hits:new Set(),resolved:false,alerted:false,active:false}));
  }
  function locate(q,t){
    const clock=t-(q.dir<0?2:0),cycle=Math.floor(clock/period);
    if(q.cycle!==cycle){q.cycle=cycle;q.hits.clear();q.resolved=q.alerted=false;}
    q.x=(q.dir>0?0:C.ARENA_W)+q.dir*(clock-cycle*period-1.9)*speed;
    q.active=clock>=0&&q.x>=-length&&q.x<=C.ARENA_W+length;
  }
  // 角色圆与滚石阵落地矩形最近点；车头和车尾同时计入角色半径。
  function touches(p,q){
    const dx=(q.x-p.x)*q.dir;
    const u=Math.max(-head-dx,dx-length,0),v=Math.max(0,Math.abs(p.y-q.rail)-half);
    return u*u+v*v<=p.r*p.r;
  }
  function collide(r,q){
    if(q.resolved||!touches(P,q)||P.dead||r.ended||P.god)return;
    const show=(s,color)=>F.float(P.x,P.y-39,s,color,.85);
    if(G.Support.active(r,6)||r.finale?.blink||P.slideT>0){
      q.resolved=true;
      if(P.slideT>0)P.avoidHit(r);
      show(P.slideT>0?'闪过滚石':'滚石免伤','#8dffd8');return;
    }
    // 刚受击的保护时间尚未结束，下一帧仍在车内时继续检测。
    if(P.hurtCd>0||r.kasumiHold)return;
    const shield=r.shield,hp=r.hp,guard=G.Support.active(r,3);
    q.resolved=true;
    const lost=P.hurt(r,G.Field.trapDamage(r),true);
    const blocked=Math.max(0,Math.round((shield-r.shield)*10)/10);
    if(guard)return;
    if(lost>0||hp>r.hp){
      show('滚石 −'+(Math.round(lost*10)/10)+(blocked?' · 盾 −'+blocked:''),'#ff917c');
      F.burst(P.x,P.y,'#ffcc6b',14,100);
    }else if(blocked)show('滚石 · 盾 −'+blocked,'#99eaff');
  }
  function tick(r,d){
    for(const q of d.trains){
      locate(q,d.time);
      if(q.cycle<0)continue;
      const gap=(P.x-q.x)*q.dir;
      if(!q.alerted&&gap>=0&&gap<=speed*1.25&&Math.abs(P.y-q.rail)<54){
        G.Sfx.blip({type:'triangle',f0:420,f1:297,dur:.26,gain:.10});q.alerted=true;
      }
      if(!q.active)continue;
      collide(r,q);
      // 每趟滚石按出生编号判定，石块重叠和中途离轨再进入都只算一次。
      for(const z of G.Zombies.list){
        if(z.dead||q.hits.has(z.spawnId)||!touches(z,q))continue;
        q.hits.add(z.spawnId);
        G.Field.hitEnemy(r,z);
      }
    }
  }
  const box=(c,x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h);};
  function poly(c,col,...p){
    c.fillStyle=col;c.beginPath();c.moveTo(p[0],p[1]);
    for(let j=2;j<p.length;j+=2)c.lineTo(p[j],p[j+1]);
    c.closePath();c.fill();
  }
  function glow(c,x,y,r,col){
    const g=c.createRadialGradient(x,y,1,x,y,r);
    g.addColorStop(0,col);g.addColorStop(1,'#ffae4400');box(c,x-r,y-r,r*2,r*2,g);
  }
  function inView(q,v){
    return q.rail>=v.top-24&&q.rail<=v.bottom+42&&q.x>v.left-(q.dir<0?length:5)&&q.x<v.right+(q.dir>0?length:5);
  }
  function warning(c,r,d){
    if(!d.live)return;
    const {left,right,top,bottom}=r.view;
    for(const q of d.trains){
      const h=q.rail,dir=q.dir,front=q.x;
      if(q.cycle<0||h<top-34||h>bottom+42)continue;
      const far=(front-(dir>0?right:left))*dir;
      if(far>length+5||far<-r.vw-speed*1.85)continue;
      const flash=Math.sin(d.time*13)>0,ink=flash?'#ffd688':'#ff6858';
      const radius=half+P.r;
      box(c,left,h-radius,r.vw,2*radius,flash?'#ff542e3b':'#cf1c3624');
      for(let x=Math.floor(left/32)*32;x<right+32;x+=32){
        const i=x+dir*Math.floor((d.time*55)%32);
        for(const a of [-1,1])box(c,x,h+a*radius-1,27,2,ink);
        for(const a of [0,6])poly(c,ink,i+a,-5+h,i+a+dir*5,h,i+a,5+h,i+a-dir*3,h+5,i+a+dir*2,h,i+a-dir*3,h-5);
      }
      const gap=(P.x-front)*dir;
      if(gap>0&&gap<speed*1.85&&Math.abs(P.y-h)<60){
        const x=G.clamp(P.x-dir*65,left+28,right-28);
        box(c,x-22,h-7,44,14,'#28172bf5');box(c,x-21,h+5,42*gap/(speed*1.85),1.4,ink);
        c.fillStyle='#ffebac';c.font='bold 8px monospace';c.textAlign='center';c.fillText('! '+(Math.ceil(gap/speed*10)/10).toFixed(1)+'s',x,h+2);
      }
      if(!inView(q,r.view))continue;
      c.save();c.translate(q.x,h);c.scale(dir,1);
      box(c,-length-4,-9,length+12,30,'#080d21a6');
      box(c,-length,10,length+3,8,'#0a0c1ace');
      const light=c.createLinearGradient(1,0,76,0);
      light.addColorStop(0,'#ffe3a78c');light.addColorStop(1,'#ffffa100');
      poly(c,light,1,-13,76,-25,76,17,1,10);
      c.restore();
    }
  }
  // 六枚相接的滚石覆盖同一条碰撞带。方向、预警与伤害复用原规则。
  function body(c,r,q){
    c.save();c.translate(Math.round(q.x),q.rail);c.scale(q.dir,1);
    if(touches(P,q)||G.Zombies.list.some(z=>z.isBoss&&!z.dead&&touches(z,q)))c.globalAlpha=.58;
    for(let k=0;k<6;k++){
      c.save();c.translate(-16-39*k,0);
      box(c,-19,11,38,6,'#13202d88');
      c.rotate(q.x*q.dir/16+k);
      for(const [radius,col] of [[20,'#252131'],[18,'#736771'],[15,'#a1938b']]){
        c.fillStyle=col;c.beginPath();c.arc(0,0,radius,0,Math.PI*2);c.fill();
      }
      poly(c,'#dec19e',-14,0,-9,-12,6,-14,1,-8,-8,-6);
      poly(c,'#554952',5,-13,2,0,-8,5,5,2,8,12);
      box(c,-10,-3,5,3,'#e65d32');box(c,-6,-6,4,5,'#ffbb47');
      c.restore();
    }
    c.restore();
  }
  function queue(r,actors){
    const d=r.tower.field;
    if(d.live&&d.trains)for(const q of d.trains)if(q.active&&inView(q,r.view))actors.push(q);
  }
  G.Rail={create,tick,queue,body,warning};
})();
