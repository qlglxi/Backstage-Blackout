// 星石之塔 · 机关使用世界坐标和战斗时钟。切换镜头只改变可见范围和投影。
(function(){
  'use strict';
  const G=window.G,P=G.Player,Z=G.Zombies,W=G.World,F=G.Fx2,C=G.CFG;
  const {sin,cos,PI,abs,hypot}=Math,tau=2*PI;
  const hazard=(name,percent,tip)=>[name,tip+'损失生命上限的 '+percent+'%。',percent];
  const rules=[
    hazard('滚石阵',30,'滑步避开滚石。小怪和精英即死，玩家和首领每次'),
    ['往复潮汐','水流每 5 秒换向。涨潮时登上浮台躲避漩涡和放电，小心薄玻璃。'],
    hazard('返工冲床',12,'传送带每 8 秒换向。移到青色空拍格获得护盾，红圈落槌时敌我各'),
    hazard('片场追光',15,'把敌人引到追光下。站进青色暗场可熄灯回盾。守层者战后半段挡光两次，追光永久熄灭。红圈曝光时敌我各'),
    ['镜面薄冰','冰面难以刹停。滑步离开冰面，落地后恢复抓地力。'],
    ['跳跃舞台','踩中跳板会沿箭头弹出。弹起后可用滑步取消。'],
    hazard('夜蔷薇',10,'取火可烧掉花苞。敌我均可触发荆棘，被刺中时'),
    hazard('引力潮',20,'坍缩前离开引力中心。红圈内敌我各')
  ];
  function trapDamage(r,maxHp=r.stats.hpMax){
    return maxHp*(rules[r.tower.field.i][2]||0)/100;
  }
  const dark=i=>i===6;
  const near=(a,b,r)=>G.dist2(a.x,a.y,b.x,b.y)<=r*r;
  function camera(r){
    if(!r.tower)return;
    const z=r.zoom===C.ZOOM?3:C.ZOOM;
    const w=C.VIEW_W/z,h=C.VIEW_H/z;
    r.cam.x=G.clamp(r.cam.x+(r.vw-w)/2,0,C.ARENA_W-w);
    r.cam.y=G.clamp(r.cam.y+(r.vh-h)/2,0,C.ARENA_H-h);
    r.view.ready=false;r.zoom=z;r.vw=w;r.vh=h;
    r.toastMsg(z===3?'远景 · C 切换近景':'近景 · C 切换远景',r.tower.floor.color);
  }
  // 沿掩体边缘寻找可站立的位置，不在墙里放道具。
  function place(x,y){
    for(const [dx,dy] of [[0,0],[32,0],[-32,0],[0,32],[0,-32],[32,32],[-32,-32],[32,-32],[-32,32],[64,0],[-64,0]]){
      const X=x+dx,Y=y+dy;
      if(X>80&&X<C.ARENA_W-80&&Y>80&&Y<C.ARENA_H-80&&!W.blocked(X,Y,12))return {x:X,y:Y};
    }
  }
  function create(i){
    const d={i,time:0,fuel:0,lights:[],nodes:[],vents:[],next:.85,boost:0,ice:false,hit:-1};
    if(i===0)d.trains=G.Rail.create();
    if(i===1)G.Tide.init(d);
    if(dark(i)){
      for(let row=-3;row<=3;row++)for(let col=-4;col<=4;col++){
        const p=place(1264+col*288+row%2*128,816+row*224);
        if(p)d.lights.push(p);
      }
    }
    if(i>=4){
      const step=i===6?128:192;
      for(let j=-6;j<=6;j++)for(let k=-9;k<=9;k++){
        const p=place(1136+k*step+j%2*64,816+j*(i===6?128:160));
        if(!p||near(p,P,36)||d.lights.some(l=>near(l,p,52))||d.nodes.some(n=>near(n,p,88)))continue;
        d.nodes.push({...p,dir:((k+2*j+40)%4)*PI/2,phase:((j+2*k+60)%3)*1.6,until:0,trigger:0});
      }
    }
    return d;
  }
  function current(y,t){
    const j=Math.round((y-816)/144);
    return abs(y-816-j*144)>24?0:(j+Math.floor(t/5))%2?1:-1;
  }
  function hit(r,d){
    if(G.Support.active(r,6)||d.hit>d.time||r.ended||P.dead||r.finale?.blink)return;
    d.hit=d.time+.62;
    const lost=P.hurt(r,trapDamage(r),true);
    if(lost>0)F.float(P.x,P.y-39,rules[d.i][0]+' −'+(Math.round(lost*10)/10),'#ff917c',.85);
  }
  // 机关按目标生命上限独立结算，忽略玩家增伤、暴击与敌人护甲。
  function hitEnemy(r,z){
    if(z.dead||r.ended||P.dead)return;
    const i=r.tower.field.i,crush=i===0&&!z.isBoss;
    const damage=crush?z.hp:trapDamage(r,z.hpMax);
    if(damage<=0)return;
    // 多次百分比扣血避免浮点残差让目标剩下一丝血。
    Z.loseHp(z,z.hp<=damage+1e-7?z.hp:damage,r,true);
    const ink=i===0?'#ffca73':r.tower.floor.color;
    if(!crush)F.float(z.x,z.y-Math.min(32,z.size*.75),'−'+rules[i][2]+'%',ink,.75);
    F.burst(z.x,z.y-z.size*.4,ink,crush?8:4,85);
    if(z.hp<=0)Z.kill(z,r);
    else if(!z.isBoss)z.stunT=Math.max(z.stunT,1.25);
  }
  function blast(r,d,p,rad){
    if(near(p,P,rad+3))hit(r,d);
    for(const z of Z.list)if(!z.dead&&near(p,z,rad+z.r))hitEnemy(r,z);
    const col=r.tower.floor.color;
    F.burst(p.x,p.y,col,18,98);F.arc(p.x,p.y,0,rad,tau,col,.3,1);
    d.vents.push({x:p.x,y:p.y,rad,end:d.time+.38,lit:true});
  }
  function pull(p,n,s){
    const x=n.x-p.x,y=n.y-p.y,k=s/Math.max(24,hypot(x,y));
    W.moveCircle(p,x*k,y*k,p.r);
  }
  function tick(r,dt){
    const d=r.tower.field;
    if(!d||P.dead||r.ended)return;
    const i=d.i;
    const wave=r.phase==='wave',free=P.slideT<=0&&!r.finale?.blink&&!r.kasumiHold;
    if(dark(i)){
      if(wave)d.fuel=Math.max(0,d.fuel-dt);
      for(const l of d.lights)if(near(P,l,21)&&W.lineClear(P.x,P.y,l.x,l.y)){
        if(d.fuel<32){
          F.burst(l.x,l.y-12,'#ffdc70',12,70);
          r.toastMsg(d.fuel?'火把已续燃 · 35 秒':'拾取火把 · 35 秒','#ffce68');
          G.Sfx.blip({type:'sine',f0:400,f1:740,dur:.17,gain:.1});
        }
        d.fuel=35;break;
      }
    }
    if(!wave){
      if(d.live){
        if(i===0){d.time=0;d.trains=G.Rail.create();}
        if(i===2||i===3)d.next=d.time+.85;
        if(i===1){d.wells.length=0;d.flood=false;d.previous=null;}
        d.live=false;d.ice=false;d.boost=0;d.vents.length=0;
        for(const n of d.nodes)n.trigger=0;
      }
      return;
    }
    if(!d.live){d.live=true;d.hit=d.time+.8;}
    const t=d.time+=dt;
    if(i===0){
      G.Rail.tick(r,d);
    }else if(i===1){
      G.Tide.tick(r,d,dt,free);
      if(free)W.moveCircle(P,current(P.y,t)*49*dt,0,P.r);
      for(const z of Z.list)if(!z.dead&&!z.isBoss)W.moveCircle(z,current(z.y,t)*26*dt,0,z.r);
    }else if(i===2||i===3)G.Locations.tick(r,d,dt,free,place);
    if(i===2&&r.wave>=11&&r.wave<=14){
      const safe=d.vents.find(v=>v.safe&&!v.protected);
      if(safe&&near(P,safe,safe.rad)){
        safe.protected=true;
        for(const v of d.vents)if(!v.safe&&!v.lit)v.cancel=true;
        F.float(safe.x,safe.y-42,'旧谱 · 停针','#fff0b0',.8);
      }
    }
    if(i===3){
      const spot=d.vents.find(v=>v.safe);
      if(spot&&!spot.protected&&near(P,spot,spot.rad)){
        spot.protected=true;
        // 每轮只算一次。玩家也可以直接击败守层者。
        if(r.wave===25&&r.tower.interlude&&r.bossAlive?.def.guardian&&!r.tower.training&&!G.freePractice){
          d.cover=(d.cover||0)+1;
          F.float(P.x,P.y-58,d.cover===1?'四〇八 · 还差一盏':'请勿打扰 · 追光已关闭','#ffecad',1.6);
          if(d.cover===2)r.toastMsg('初华　「现在看得清了。手往左一点，好吗？」','#ffce8e');
        }
        for(const v of d.vents)if(!v.safe&&!v.lit)v.cancel=true;
      }
    }
    for(let k=d.vents.length-1;k>=0;k--){
      const v=d.vents[k];if(v.end>t)continue;
      d.vents.splice(k,1);
      if(v.safe){
        if(v.protected||near(P,v,v.rad)){
          const gain=i===2?5:8;
          r.shield=Math.max(r.shield,Math.min(60,r.shield+gain));
          F.float(P.x,P.y-32,i===2?'空拍 · 护盾':'熄灯 · 护盾','#a2fff4',.7);
        }
      }else if(!v.lit&&!v.cancel){
        if(i===2&&d.pressWave===r.wave&&r.bossAlive){
          for(const roll of d.rolls||[]){
            if(!r.bossAlive||roll.broken||!near(v,roll,v.rad+14))continue;
            roll.broken=true;
            F.burst(roll.x,roll.y,'#ffe4a8',18,84);
            F.float(roll.x,roll.y-30,roll.name+'碎裂','#fed692',1);
            if(!G.FactoryStory.strike(r,roll))hitEnemy(r,r.bossAlive);
          }
        }
        blast(r,d,v,v.rad);
      }
    }
    if(i===4)d.ice=free&&d.nodes.some(n=>near(P,n,58));
    if(i===5){
      if(!free)d.boost=0;
      if(d.boost>0){
        const step=Math.min(d.boost,dt)*338;
        W.moveCircle(P,step*cos(d.a),step*sin(d.a),P.r);d.boost-=dt;
      }else if(free)for(const n of d.nodes)if(n.until<=t&&near(P,n,20)){
        n.until=t+3;d.boost=.24;d.a=n.dir;F.burst(n.x,n.y,'#ffda76',14,84);break;
      }
    }
    if(i===6||i===7)for(const n of d.nodes){
      if(n.until>t)continue;
      if(i===6){
        if(d.fuel&&near(n,P,46)&&W.lineClear(P.x,P.y,n.x,n.y)){
          n.until=t+16;n.trigger=0;F.burst(n.x,n.y,'#ffb54c',12,75);
        }else if(!n.trigger&&(near(n,P,29)||Z.list.some(z=>!z.dead&&near(n,z,29))))n.trigger=t+1.15;
        else if(n.trigger&&t>=n.trigger){
          n.trigger=0;n.until=t+6;blast(r,d,n,39);
        }
      }else{
        const a=(t+n.phase)%7;
        if(a<3.6||a-dt>=6.6)continue;
        if(free&&near(P,n,92))pull(P,n,48*dt);
        for(const z of Z.list)if(!z.dead&&!z.isBoss&&near(z,n,92))pull(z,n,55*dt);
        if(a>=6.6&&(near(P,n,420)||Z.list.some(z=>!z.dead&&near(n,z,30+z.r)))){blast(r,d,n,30);n.until=t+.4;}
      }
    }
  }
  function ring(c,x,y,rad,col,w=1,part=1){
    c.beginPath();c.arc(x,y,rad,-PI/2,part*tau-PI/2);c.strokeStyle=col;c.lineWidth=w;c.stroke();
  }
  function box(c,x,y,w,h,col){c.fillStyle=col;c.fillRect(Math.round(x),Math.round(y),w,h);}
  function arrow(c,x,y,a,col){
    c.save();c.translate(x,y);c.rotate(a);c.beginPath();c.moveTo(-3,-4);c.lineTo(2,0);c.lineTo(-3,4);
    c.lineWidth=2;c.strokeStyle=col;c.stroke();c.restore();
  }
  function disc(c,x,y,rad,color){c.fillStyle=color;c.beginPath();c.arc(x,y,rad,0,tau);c.fill();}
  // 玩家脚底进入判定圈才显示。只预判会持续到爆发时的保护，不能让即将失效的滑步掩盖危险。
  function threat(r){
    const d=r.tower.field,t=d.time,i=d.i;
    if(!d.live||r.phase!=='wave'||r.ended||P.dead||P.god||r.finale?.blink||r.kasumiHold)return null;
    if(i!==2&&i!==3&&i!==6&&i!==7)return null;
    const shield=G.Support.active(r,6)||G.Support.active(r,3)?r.tower.support.left:0;
    const safe=Math.max(P.slideT,P.hurtCd,shield,d.hit-t);
    let first=null;
    function check(p,rad,left){
      const radius=rad+3;
      if(left<=0||left>1.5||left<safe||(first&&left>=first.left)||!near(P,p,radius))return;
      first={p,radius,left};
    }
    if(i===2||i===3){
      for(const v of d.vents)if(!v.lit&&!v.safe&&!v.cancel)check(v,v.rad,v.end-t);
    }else for(const n of d.nodes){
      if(n.until>t)continue;
      if(i===6&&n.trigger)check(n,39,n.trigger-t);
      if(i===7)check(n,30,6.6-(t+n.phase)%7);
    }
    return first;
  }
  // 八向探路，优先推荐最短可走的出口。贴墙、夹角或相邻喷口堵住出口时不强行指路。
  function exitAngle(d,h){
    let best=Infinity,angle=null;
    for(let j=0;j<8;j++){
      const a=(j+2)*PI/4,dx=cos(a),dy=sin(a);
      for(let n=4;n<best&&n<=2*h.radius+8;n+=4){
        const x=P.x+dx*n,y=P.y+dy*n;
        if(W.blocked(x,y,P.r))break;
        if(G.dist2(x,y,h.p.x,h.p.y)<(h.radius+4)**2)continue;
        if(d.vents.some(p=>!p.lit&&p!==h.p&&G.dist2(x,y,p.x,p.y)<(p.rad+5)**2))break;
        angle=a;best=n;break;
      }
    }
    return angle;
  }
  function alertPlayer(c,r){
    const h=threat(r);if(!h)return;
    const angle=exitAngle(r.tower.field,h),z=r.zoom;
    const sign=(r.view.right-P.x)*z<290?-1:1;
    const hot=h.left<=.5,ink=hot?'#ff9079':'#ffe797';
    c.save();c.translate(P.x,P.y-12);c.scale(1/z,1/z);
    c.translate(216*sign,(r.view.bottom-P.y)*z<88?-56:60);
    box(c,-70,-21,140,42,'#160f20ed');box(c,-70,-21,5,42,ink);
    box(c,-65,17,135*(h.left/1.5),4,ink);
    if(angle!==null){
      c.save();c.translate(-44,-2);c.rotate(angle);c.lineJoin='round';
      c.strokeStyle=ink;c.lineWidth=4;c.beginPath();c.moveTo(-11,0);c.lineTo(10,0);c.stroke();
      c.scale(2.4,2.4);arrow(c,1,0,0,ink);c.restore();
    }
    c.textAlign='center';c.textBaseline='middle';c.fillStyle='#fff';
    c.font='bold 19px sans-serif';c.fillText(angle===null?'危险':'撤离',-9,-1);
    c.fillStyle=ink;c.font='bold 21px monospace';c.fillText((Math.ceil(h.left*10)/10).toFixed(1)+'s',40,-1);
    c.restore();
  }
  function warning(c,p,rad,k,col,left){
    // 外沿与脚底判定一致。倒计时弧线和向内收拢的尖角在夜间和弱辨色下仍可读。
    rad+=3;
    const hot=left<=.5;
    ring(c,p.x,p.y,rad,'#211126',3.2);
    disc(c,p.x,p.y,rad,hot?'#ff422a80':'#be1e385a');ring(c,p.x,p.y,rad,hot?'#fff7dc':'#ff7759',hot?2:1.3);
    ring(c,p.x,p.y,rad-3,col,2,G.clamp(k,0,1));ring(c,p.x,p.y,4,'#ffb281',1);
    for(let j=0;j<4;j++){
      const a=j*PI/2,off=rad+4+6*(1-k);arrow(c,p.x+off*cos(a),p.y+off*sin(a),a+PI,hot?'#fff':col);
    }
  }
  function ground(c,r){
    const d=r.tower.field,{i,time:t}=d,v=r.view;
    c.save();
    if(i===0)G.Rail.warning(c,r,d);
    if(i===1)G.Tide.paint(c,d,r);
    if(i===2||i===3)G.Locations.paint(c,d,r);
    if(i===1)for(let y=96;y<1600;y+=144){
      if(y<v.top-24||y>v.bottom+24)continue;
      const dir=current(y,t),turn=t%5>4;
      box(c,v.left,y-24,r.vw,48,'#28d4ee20');
      for(let x=Math.floor(v.left/48)*48-48;x<v.right+48;x+=48){
        const a=x+dir*((t*39)%48);
        arrow(c,a,y,dir<0?PI:0,turn?'#ffe69e':'#81f9e6a8');
        for(const k of [-1,1])box(c,a,y+16*k+sin(x+t*5)*2,18,1,'#84dff294');
      }
    }
    for(const n of d.nodes){
      const {x,y}=n;if(!v.contains(x,y,98))continue;
      if(i===4){
        disc(c,x,y,58,'#6dcfff35');ring(c,x,y,58,'#abf9ff91');
        c.save();c.translate(x,y);c.rotate(-.63);
        for(let k=-3;k<=3;k++){
          const u=sin(t*.9+k)*12;
          box(c,-20+u,k*11,30,1,'#b4fbff74');box(c,16+u,k*11,7,1,'#f2ffffa3');
        }
        c.restore();
      }else if(i===5){
        c.save();c.translate(x,y);c.rotate(n.dir);
        if(n.until>t)c.globalAlpha=.35;
        disc(c,0,0,21,'#2c124c');ring(c,0,0,20,'#ff7793',2);ring(c,0,0,16,'#ffbd67');
        for(let j=-1;j<=1;j++)arrow(c,j*7+sin(t*7)*2,0,0,'#fff5a9');c.restore();
      }else if(i===6&&n.until<=t){
        if(n.trigger)warning(c,n,39,1-(n.trigger-t)/1.15,'#ffd0aa',n.trigger-t);
        else ring(c,x,y,28,'#ef649b80');
        for(let j=0;j<8;j++){
          const a=j*tau/8+t*.3;
          disc(c,x+8*cos(a),y+8*sin(a),5,j%2?'#c3316c':'#812d60');
          arrow(c,x+17*cos(a),y+17*sin(a),a,'#ff99b6');
        }
        disc(c,x,y,5,'#ffdf9d');
      }else if(i===7){
        const a=(t+n.phase)%7;
        disc(c,x,y,14,'#0d0d2a');ring(c,x,y,15,'#87cffa');ring(c,x,y,10,'#beadff',1.5);
        if(d.live&&n.until<=t&&a>=3.6&&a<6.6){
          disc(c,x,y,92,'#4c49eb20');ring(c,x,y,92,'#907aff91');
          for(let j=0;j<20;j++){
            const u=j*2.4+t,b=32+((j*23+700-t*24%60)%60);
            box(c,x+b*cos(u),y+b*sin(u),2,2,'#b5ecff');
          }
          warning(c,n,30,(a-3.6)/3,'#ffd1ba',6.6-a);
        }
      }
    }
    for(const p of d.vents){
      if(p.safe||p.cancel)continue;
      if(p.lit){
        c.save();c.globalAlpha=G.clamp((p.end-t)/.38,0,1);
        disc(c,p.x,p.y,p.rad,'#ff6a337b');ring(c,p.x,p.y,p.rad,'#fff5a9',2);
        for(let j=-3;j<=3;j++){
          const h=7+20*abs(sin(t*11+j));
          box(c,p.x+j*7,p.y-h,4,h,'#ff8534');box(c,p.x+j*7,p.y-h*.6,3,h*.6,'#fff082');
        }c.restore();
      }else warning(c,p,p.rad,1-(p.end-t)/(p.rad===33?1.5:1.82),'#ffdf7c',p.end-t);
    }
    c.restore();
  }
  function flame(c,x,y,t){
    const h=sin(t*11)*1.4;
    box(c,x-3,y-7,7,6,'#ef5626');box(c,x-2,y-10-h,4,8,'#ff9730');
    box(c,x+1,y-13-h,2,8,'#ffd344');box(c,x-1,y-6,3,5,'#fff4ab');
    for(let j=0;j<3;j++)box(c,x+sin(t*3+j)*4,y-7-(t*11+j*4)%13,1,1,'#ffe7a2');
  }
  let mask;
  function night(c,r){
    if(dark(r.tower.field.i))shade(c,r);
    alertPlayer(c,r);
  }
  function shade(c,r){
    const d=r.tower.field;
    const v=r.view,t=r.time,lit=d.fuel>0;
    if(!mask)mask=document.createElement('canvas');
    const w=Math.ceil(r.vw)+2,h=Math.ceil(r.vh)+2;
    if(mask.width!==w||mask.height!==h){mask.width=w;mask.height=h;}
    const m=mask.getContext('2d'),x0=Math.floor(v.left),y0=Math.floor(v.top);
    m.clearRect(0,0,w,h);box(m,0,0,w,h,'#04061afe');m.save();
    m.translate(-x0,-y0);m.globalCompositeOperation='destination-out';
    function light(x,y,rad,alpha){
      const grad=m.createRadialGradient(x,y,0,x,y,rad);
      grad.addColorStop(0,'#fff');grad.addColorStop(.49,'#fffc');grad.addColorStop(1,'#fff0');
      m.globalAlpha=alpha;m.fillStyle=grad;m.fillRect(x-rad,y-rad,2*rad,2*rad);
    }
    light(P.x,P.y-9,(lit?180:83)+sin(t*6)*1.5,1);
    for(const l of d.lights)if(v.contains(l.x,l.y,66))light(l.x,l.y-12,59,.78);
    const z=r.bossAlive;
    if(z?.cue){
      light(z.x,z.y-12,62,.83);
      for(const a of z.cue.areas)if(!a.len)light(a.x,a.y,a.r+26,.55);
    }
    for(const n of d.nodes)if(n.trigger)light(n.x,n.y,68,.8);
    for(const b of G.Bullets.list)if(!b.friendly&&v.contains(b.x,b.y,16))light(b.x,b.y,16,.86);
    m.restore();c.save();c.drawImage(mask,x0,y0);
    for(const l of d.lights){
      if(!v.contains(l.x,l.y,35))continue;
      const {x,y}=l;
      const grad=c.createRadialGradient(x,y-15,2,x,y-15,35);
      grad.addColorStop(0,'#ffa3336a');grad.addColorStop(1,'#ffb32600');
      c.fillStyle=grad;c.fillRect(x-36,y-51,72,72);
      ring(c,x,y,17,'#ffc3529a',.8);box(c,x-6,y-3,12,4,'#693728');box(c,x-3,y-12,6,11,'#d48745');
      box(c,x-7,y-14,14,5,'#62323b');box(c,x-7,y-14,14,2,'#ffcc6a');flame(c,x,y-14,t);
      if(!lit||d.fuel<8)arrow(c,x,y-35+sin(t*5)*2,PI/2,'#ffdd86');
    }
    if(lit){
      const x=P.x-11,y=P.y-9;
      box(c,x-1,y-7,3,10,'#7c4d28');box(c,x-2,y-8,5,3,'#ffc472');flame(c,x,y-7,t);
    }
    if(!lit||d.fuel<8){
      const nearest=d.lights.reduce((l,b)=>G.dist2(P.x,P.y,b.x,b.y)<G.dist2(P.x,P.y,l.x,l.y)?b:l);
      if(!v.contains(nearest.x,nearest.y,-18)){
        const a=Math.atan2(nearest.y-P.y,nearest.x-P.x);
        arrow(c,P.x+48*cos(a),P.y+48*sin(a),a,'#ffdb76');
      }
    }
    c.restore();
  }
  function status(r){
    const d=r.tower.field,i=d.i;
    let desc=rules[i][0];
    if(dark(i))desc+=d.fuel?' · 火把 '+Math.ceil(d.fuel)+' 秒':' · 靠近金色火盆取火';
    if(i===2){
      const roll=d.pressWave===r.wave&&d.rolls?.find(a=>!a.broken);
      if(r.tower.frontRow?.silent)desc+=' · 支援中断 '+r.tower.frontRow.silent.toFixed(1)+'秒';
      else if(r.tower.frontRow?.quick)desc+=' · 再快一点';
      else desc+=roll&&r.bossAlive?' · 引红圈砸'+roll.name:r.wave>=11&&r.wave<=14?' · 青格停针':d.time%8>7?' · 即将换向':' · 青格回盾';
    }
    if(i===3){
      if(r.wave===25&&r.tower.interlude&&!r.tower.training&&!G.freePractice)
        desc+=d.cover>=2?' · 四〇八 请勿打扰':' · 踏进青圈挡光 '+(d.cover||0)+'/2';
      else desc+=d.vents.some(v=>v.cancel)?' · 已熄灯':' · 进入青圈熄灯';
    }
    if(i===4&&d.ice)desc+=' · 滑行中';
    if(i===1)desc+=(d.flood?' · 涨潮，寻找浮台':d.time%5>4?' · 即将换向':' · 顺流加速');
    return desc+'　 C '+(r.zoom===3?'切近景':'拉远镜头');
  }
  G.Field={rules,threat,trapDamage,hitEnemy,create,camera,tick,ground,night,status};
})();
