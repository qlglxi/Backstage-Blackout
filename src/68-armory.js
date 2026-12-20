// 备用武器沿用本人的技能与专属卡。延迟落点按出手时的角色结算，换人不会转移被动。
(function(){
  'use strict';
  const G=window.G,P=G.Player,Z=G.Zombies,B=G.Bullets,I=G.Instruments,W=G.World,F=G.Fx2;
  const {cos,sin,PI}=Math;
  const variants=[
    ['双星手弩','双轨星矢','双箭交叉穿透叠星，第三拍改为三箭。出手时按方向短滑，Q 引爆。'],
    ['潮音竖琴','连锁和弦','自动在邻近的 3 名敌人间传导，第三拍连 5 人。漩涡内每一跳都能溅射。'],
    ['猫影双刀','回身斩','环斩 0.24 秒后原地再斩。突进扩大两斩，Q 击杀立即刷新。'],
    ['震地战鼓','三重震波','向前依次震出三圈，重叠处能连中。每次出手仅蓄一组鼓点，Q 开墙。'],
    ['极光棱镜','折光索敌','光束自动锁定最近的 3 个不同目标叠霜，第三拍锁定 5 个。'],
    ['惊喜礼盒','开箱礼炮','向准星投盒，散射弹跳彩球，第三拍发射 8 枚。每盒对同一目标至多直击两次。'],
    ['荆棘长弓','穿林花箭','贯穿整排敌人，沿路命中种花。第三拍扇射三箭，E 或 R 引爆。'],
    ['引力风铃','引星鸣响','铃声将身边的小怪拉近，同时放出积攒的追踪音符。第三拍扩大牵引圈。'],
    ['绯弦长枪','穿弦突刺','沿直线刺穿整排敌人，第三拍加宽。命中攒拨片，集满 3 枚后下次出手放弦刃。'],
    ['星轨管风琴','交叉齐奏','左右声部在前方交汇后散开，第三拍再加一对。沿路留键，Q 或 E 唤醒。']
  ].map(([name,move,tip])=>({name,move,tip}));
  const rank=ch=>ch.rank??(ch.id==='anon'?8:9);
  const alt=ch=>variants[rank(ch)];
  const active=r=>!!r.tower?.weapons?.includes(r.charId);
  const primary=ch=>ch.instrument||G.Signature.leads[rank(ch)-8];
  const dist=(p,q)=>G.dist2(p.x,p.y,q.x,q.y);
  const visible=(p,q)=>W.lineClear(p.x,p.y,q.x,q.y);
  function next(o,range,seen){
    let best=null,d=range*range;
    for(const z of Z.list){
      const v=dist(z,o);
      if(!z.dead&&v<d&&!seen.has(z)&&visible(o,z)){best=z;d=v;}
    }
    return best;
  }
  function beam(r,o,x,y,ink,w=2){
    r.tower.traces.push({x:o.x,y:o.y-9,X:x,Y:y-9,ink,w,life:.16});
  }
  function volley(r,ch,o,a,dmg,pierce=0,side=0){
    const x=o.x-sin(a)*side,y=o.y-9+cos(a)*side;
    const u=a-Math.atan2(side,92),v=ch.rank===5?285:440;
    const b=B.spawn(x,y,v*cos(u),v*sin(u),dmg,{life:1.1,r:4,pierce:r.stats.pierce+pierce});
    b.towerInk=ch.color;b.towerRank=ch.rank;
    I.tag(r,b,{slot:0,rank:ch.rank});return b;
  }
  function pulse(r,q){
    const {ch,x,y,rad,dmg,accent}=q,i=ch.rank;
    F.arc(x,y,0,rad,2*PI,ch.color,.24,1);
    F.burst(x,y-7,ch.color,8,80);
    if(i===5){
      const n=accent?8:6,hits=new Map();
      for(let k=0;k<n;k++)volley(r,ch,q,q.a+k*2*PI/n,dmg*.82).giftHits=hits;
      return;
    }
    for(const z of Z.list){
      if(z.dead||dist(z,q)>(rad+z.r)**2||!visible(q,z)||Z.damage(z,dmg,r)<=0)continue;
      if(i===3&&!q.group.hit){q.group.hit=true;I.attack(r,ch,true,accent);}
      if(i===7&&!z.isBoss){
        const d=Math.sqrt(dist(z,q)),k=Math.min(.35,Math.max(0,(d-37)/Math.max(d,1)));
        W.moveCircle(z,(x-z.x)*k,(y-z.y)*k,z.r*.6);
      }
    }
  }
  function attack(r,ch,a,mul,accent,aim){
    const i=ch.rank,charged=I.charge(r,ch),scale=r.stats.rangeMul*(charged?1.25:1);
    const dmg=ch.dmg*r.stats.dmgMul*mul*(accent?1.3:1)*(charged?1.65:1);
    G.TowerMotion.action(r.tower,r.time,0,a,P.beat,P.atkDuration||.25);
    const group={hit:false};
    function ring(d,rad,factor,t){
      let x=P.x+d*cos(a),y=P.y+d*sin(a);
      while(d>0&&(!W.lineClear(P.x,P.y,x,y)||W.blocked(x,y,2))){
        if(i===3)return;
        d=Math.max(0,d-6);x=P.x+d*cos(a);y=P.y+d*sin(a);
      }
      const q={x,y,a,ch,rad:rad*scale,dmg:dmg*factor,t,accent,group};
      if(t)r.tower.pulses.push(q);else pulse(r,q);
    }
    if(i===0){
      for(const side of [-10,10])volley(r,ch,P,a,dmg*.61,1,side);
      if(accent)volley(r,ch,P,a,dmg*.5,1);
    }else if(i===1||i===4){
      let o=P;
      const seen=new Set();
      for(let k=0;k<(accent?5:3);k++){
        const z=next(o,(i===4?206:k?99:228)*scale,seen);
        if(!z)break;
        seen.add(z);beam(r,o,z.x,z.y,ch.color);
        if(Z.damage(z,dmg*(i===4?.83:k?.64:1),r)>0)I.impact(r,z,i,0,accent);
        if(i===1)o=z;
      }
      if(!seen.size)beam(r,P,P.x+cos(a)*58,P.y+sin(a)*58,ch.color,1);
    }else if(i===2){
      ring(0,57,.77,0);ring(0,62,.54,.24);
    }else if(i===3){
      for(let k=0;k<3;k++)ring((24+47*k)*scale,34,.72,k*.105);
    }else if(i===5){
      ring(Math.min(Math.sqrt(dist(P,aim)),160*scale),22,1,.18);
    }else if(i===6){
      volley(r,ch,P,a,dmg*.93,99);
      if(accent)for(const s of [-1,1])volley(r,ch,P,a+s*.27,dmg*.56,99);
    }else if(i===7)ring(0,accent?128:92,.83,0);
    I.attack(r,ch,false,accent);
  }
  function keys(r,ch,a,mul,accent){
    const n=2+r.stats.multi+(accent?2:0);
    for(let k=0;k<n;k++){
      const side=(k-(n-1)/2)*17,u=a-Math.atan2(side,108);
      let x=P.x-sin(a)*side,y=P.y+cos(a)*side;
      if(!W.lineClear(P.x,P.y,x,y)||W.blocked(x,y,4)){x=P.x;y=P.y;}
      B.spawn(x,y-10,cos(u)*ch.bulletSpeed,sin(u)*ch.bulletSpeed,
        ch.dmg*r.stats.dmgMul*mul*(1+(r.stats.overtone||0)*.18)*(accent&&(k===0||k===n-1)?.32:.64),
        {sprite:'__noteSakiko',pierce:r.stats.pierce+1,r:4,life:1.35,kind:'note',phrase:P.beat,voice:Math.sign(side)});
    }
  }
  function tick(r,dt){
    const {pulses,traces}=r.tower;
    for(let k=pulses.length-1;k>=0;k--)if((pulses[k].t-=dt)<=0){
      const q=pulses.splice(k,1)[0];
      if(r.phase==='wave')pulse(r,q);
    }
    for(let k=traces.length-1;k>=0;k--)if((traces[k].life-=dt)<=0)traces.splice(k,1);
  }
  function draw(c,r){
    c.save();
    for(const q of r.tower.pulses){
      c.strokeStyle=q.ch.color;c.globalAlpha=.68;c.lineWidth=1.3;
      c.beginPath();c.arc(q.x,q.y,q.rad,0,PI*2);c.stroke();
      G.TowerMotion.emblem(c,q.ch.rank,q.x,q.y-50*q.t,7,q.ch.color,q.t*5);
    }
    for(const t of r.tower.traces){
      c.globalAlpha=t.life*4;c.lineWidth=t.w;c.strokeStyle=t.ink;
      c.beginPath();c.moveTo(t.x,t.y);c.lineTo(t.X,t.Y);c.stroke();
      c.globalAlpha=t.life*6;c.lineWidth=1.2;c.strokeStyle='#fff';c.stroke();
    }
    c.restore();
  }
  // 同一套轮廓用于编队图标和战斗手持层，原点为握柄。
  function paint(c,i,color,k=0){
    c.save();c.lineJoin='round';c.lineCap='round';
    const edge='#17162e',gold='#ffe2a3',white='#fff8ef';
    function path(t,w,...xy){
      c.strokeStyle=t;c.lineWidth=w;c.beginPath();c.moveTo(xy[0],xy[1]);
      for(let j=2;j<xy.length;j+=2)c.lineTo(xy[j],xy[j+1]);c.stroke();
    }
    function rod(w,...xy){path(edge,w+1.8,...xy);path(color,w,...xy);}
    function jewel(x,y,r){
      path(edge,r*1.65,x,y-r*.35,x,y+r*.35);
      path(color,r*1.25,x,y-r*.35,x,y+r*.35);path(white,1,x-1,y,x,y-1);
    }
    if(i===0||i===6){
      const h=i===0?11:15;
      path(gold,1,-6,-h,-11-k*2,0,-6,h);
      rod(2,-6,-h,3,-6,4,0,3,6,-6,h);
      if(i===0)rod(3,-13,0,7,0);
      path(white,1,-11,0,13,0);path(color,2,10,-2,14,0,10,2);jewel(3,0,3);
    }else if(i===1){
      rod(2,-10,7,-6,-10,7,-5,10,-8,9,7,-10,7);
      for(let j=-5;j<=6;j+=3)path(gold,.9,j,-7+j*.3,j,6);
      jewel(9,6,3);
    }else if(i===2){
      for(const s of [-1,1]){
        rod(2,-s*8,3,s*10,-6,s*14,-11);path(white,1,-s*2,1,s*11,-6);jewel(-s*6,2,2);
      }
    }else if(i===3||i===5){
      rod(13,-5,0,5,0);path(white,1,-10,-6,10,-6);path(gold,1.5,-9,6,9,6);
      if(i===5){path(gold,3,0,-7,0,6);rod(2,-1,-7,-6,-11,-7,-7,0,-6,7,-11,6,-7,0,-6);}
      else path(edge,1.5,-9,-4,-4,4,0,-4,4,4,9,-4);
      jewel(0,0,3);
    }else if(i===4||i===7){
      rod(2,-11,7,5,-3);
      if(i===4){rod(2,-4,-6,7,-13,14,-2,3,4,-4,-6);jewel(5,-5,5);}
      else{rod(2,0,-8,13,-8);for(let j=1;j<=13;j+=4){path(gold,1,j,-7,j,1);jewel(j,2+sin(j+k)*2,2);}}
    }else if(i===8){
      rod(2,-16,0,21,0);rod(3,11,-3,25,0,11,3,15,0);
      path(white,1,9,0,24,0);path(gold,2,7,-4,11,0,7,4);jewel(10,0,3);
    }else{
      for(let j=-3;j<=3;j++){
        const h=8-Math.abs(j)*1.6+k*2;
        rod(2,j*3,0,j*3,-h);path(gold,1,j*3-1,-h,j*3+1,-h);
      }
      rod(5,-10,3,10,3);for(let j=-9;j<=9;j+=2)path(white,1.4,j,2,j,5);
    }
    c.restore();
  }
  function switchTrial(r){
    if(!r.tower?.freeTrial||r.finale||r.kasumiHold||r.tower.ultimate)return;
    const ids=new Set(r.tower.weapons),ch=r.char();
    if(active(r))ids.delete(ch.id);else ids.add(ch.id);
    r.tower.weapons=[...ids];G.Tower.progress().weapons=[...ids];
    const item=active(r)?alt(ch):primary(ch);
    r.toastMsg(ch.short+' · '+item.name,ch.color);
    F.burst(P.x,P.y-9,ch.color,8,65);
  }
  G.Armory={switchTrial,alt,primary,rank,active,paint,attack,keys,tick,draw,beam};
})();
