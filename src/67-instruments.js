// 星石之塔 · 唤醒后的武器。所有触发都来自真实出手和命中，额外伤害不会递归触发武器。
(function(){
  'use strict';
  const G=window.G,P=G.Player,Z=G.Zombies,B=G.Bullets,W=G.World,F=G.Fx2;
  const {cos,sin,PI}=Math,tau=PI*2;
  const kits=[
    ['逐星电吉他','普攻时按方向键短滑。普攻和 E 叠星，Q 引爆。',
      '按住方向键普攻可短滑，松开可站桩。命中叠星，最多 5 层。','扇射前引爆所有星标，每颗星额外造成一次 80% 普攻伤害。','光束每拍命中叠一颗星，可接 Q 集中引爆。','落星追击星标最多的敌人，目标倒下后重新锁定。'],
    ['回潮贝斯','Q 留下漩涡，双音在漩涡中溅射，E 跟随漩涡。',
      '双音击中漩涡里的目标，会向周围溅射。','在落点留下 4 秒漩涡，持续拉拽并减速。','有漩涡时在漩涡中心震荡，最后一拍再把敌人拉回中心。','每轮螺旋齐射都会延长现有漩涡 1 秒。'],
    ['踏风短琴','Q 击杀立即刷新，命中可再突进一次。突进强化普攻，E 减冷却。',
      '突进后的下一次扫弦伤害 +65%，范围 +25%，持续 3 秒。','首段命中后 3 秒内可再突进一次。任一段击杀立即刷新 Q，可连续追击。','飞叶每拍首次命中，使突进剩余冷却缩短 0.6 秒。','旋风每段都为下一次普攻蓄力，最后一段重置突进。'],
    ['返工双槌','普攻和 E 蓄鼓点，Q 消耗鼓点展开挡弹音墙。',
      '每次击中蓄 1 点，第三拍蓄 2 点，最多 4 点。','消耗全部鼓点，每点展开 0.45 秒音墙，摧毁靠近的敌弹。','落槌每拍命中蓄 1 点，同拍多目标只计算一次。','十字震波每段蓄 1 点，开出音墙后也能快速回满。'],
    ['霜晶话筒','叠满 3 层霜印，冰晶碎裂并冻结附近小怪。',
      '贯穿叠霜印，满 3 层爆裂。首领受到伤害和减速。','环射为命中的敌人叠一层霜印。','每拍叠霜印并减速，连续命中能直接触发碎冰。','每段冰环叠两层霜印，可连续引发碎冰。'],
    ['巡游彩麦','彩球在不同敌人间弹跳，Q 开启狂欢，E 也能弹射。',
      '三向彩球命中后向附近另一名敌人弹跳一次。','十字礼炮开启 4 秒狂欢，普攻彩球可弹跳 3 次。','狂欢期间旋转音弹命中也会弹跳一次。','烟火弹每次命中可再弹跳一次，优先寻找新目标。'],
    ['棘月花杖','挥杖种花，Q 布阵，E 或 R 令花种一同绽放。',
      '斩中敌人会在其脚下种花，最多 6 朵，持续 8 秒。','花阵中心和四周各种一朵花。','首拍引爆所有花种，伤害附近敌人并缠住小怪。','每段先引爆旧花，再种下新花，末段全部绽放。'],
    ['拾星话筒','施法时按附近敌人数攒音符，普攻自动发射并追敌。',
      '普攻放出储存的音符，分散追敌。无目标时保留。','落星前收音，每名附近敌人提供 1 枚，首领提供 3 枚。','开场收音一次，聚怪后接 Q 更容易攒满 8 枚。','释放时收音一次，随后连爆星图。音符留给下次普攻。']
  ];
  const hero=i=>G.CHARS[G.Tower.kitIds[i]];
  kits.forEach(([name,tip,...moves],i)=>{
    const h=hero(i);
    h.instrument={name,tip,moves};if(!i)G.CHARS["kasumi-toyama"].instrument=h.instrument;h.weaponName=name;h.desc=tip;
    h.skill.tip=moves[1];h.stageSkill.tip=moves[2];
  });
  const lv=G.Signature.level;
  const cap=r=>8+2*lv(r,7,0),reach=r=>25*lv(r,7,1),wellRadius=r=>78+12*lv(r,1,0);
  const drumCap=r=>4+lv(r,3,0),wallRadius=r=>44+8*lv(r,3,1),flowerCap=r=>6+2*lv(r,6,0);
  function create(){
    return {keys:[],keyIndex:0,picks:0,blocked:0,notes:0,salvo:0,covered:new Set(),step:null,well:null,drums:0,wall:0,encore:0,
      cut:0,recast:0,savedCd:0,flowers:[],links:[]};
  }
  const d2=(a,b)=>G.dist2(a.x,a.y,b.x,b.y);
  function near(o,range,visible=false){
    return Z.list.filter(z=>!z.dead&&d2(o,z)<=range*range&&(!visible||W.lineClear(o.x,o.y,z.x,z.y)));
  }
  function nearest(o,range,exclude=[]){
    return near(o,range,true).filter(z=>!exclude.includes(z)).sort((a,b)=>d2(o,a)-d2(o,b));
  }
  function bonus(r,i){return hero(i).dmg*r.stats.dmgMul;}
  function flair(o,i,label){
    F.burst(o.x,o.y-8,hero(i).color,7,85);
    if(label)F.float(o.x,o.y-(o.size||30)-8,label,hero(i).color,.68);
  }
  function splash(r,o,i,range,power,hold=0){
    F.arc(o.x,o.y,0,range,tau,hero(i).color,.22,1);
    for(const z of near(o,range,true)){
      if(hold&&!z.isBoss)z.stunT=Math.max(z.stunT,hold);
      // 单次齐射的重叠溅射保留控制，短时间内避免成倍放大伤害。
      if(i===5&&z.fireworkEnd>r.time)continue;
      if(i===5)z.fireworkEnd=r.time+.12;
      const scale=i===4&&z.frostBurstEnd>r.time ? .18 : 1;
      if(i===4&&scale===1)z.frostBurstEnd=r.time+.18;
      Z.damage(z,power*scale,r,false,'instrument');
    }
  }
  function focus(r,o,range=wellRadius(r)){
    for(const z of near(o,range,true)){
      const k=z.isBoss?.035:.19;
      W.moveCircle(z,(o.x-z.x)*k,(o.y-z.y)*k,z.r);
      z.slow=Math.max(z.slow,.42);z.slowT=Math.max(z.slowT,.45);
    }
  }
  function seed(r,o){
    const flowers=r.tower.gear.flowers;
    const plant=flowers.find(v=>d2(v,o)<18*18);
    if(plant){plant.end=r.time+8;return;}
    if(flowers.length>=flowerCap(r))flowers.shift();
    flowers.push({x:o.x,y:o.y,end:r.time+8});
  }
  function blossom(r,replant){
    const flowers=r.tower.gear.flowers;
    for(const o of flowers){flair(o,6);splash(r,o,6,49+8*lv(r,6,1),bonus(r,6)*1.1,.85);}
    if(replant)for(const o of flowers)o.end=r.time+8;
    else flowers.length=0;
  }
  function gather(r){
    const g=r.tower.gear,before=g.notes;
    for(const z of near(P,175+reach(r),true))g.notes=Math.min(cap(r),g.notes+(z.isBoss?3:1));
    if(g.notes>before)flair(P,7,'♪ +'+(g.notes-before));
  }
  function pinpoint(b,z){
    b.lock=z;b.lockId=z.spawnId;
    const a=G.angleTo(b.x,b.y,z.x,z.y-z.size*.3);
    b.vx=cos(a)*425;b.vy=sin(a)*425;
  }
  // 音符锁定时不吸到同一只近怪。目标阵亡、被回收或被墙遮住时重新选择。
  function steer(b){
    let z=b.lock;
    if(!z||z.dead||z.spawnId!==b.lockId||!W.lineClear(b.x,b.y,z.x,z.y)){
      z=nearest(b,265,b.hitList)[0];
      if(!z){b.lock=null;return;}
    }
    pinpoint(b,z);
  }
  function notePos(t,j){
    const sign=j%2?1:-1,k=Math.floor(j/2);
    if(k>3)return {x:P.x+sign*(44+cos(t*2+j)),y:P.y-18+(k-4)*9+sin(t+j)};
    return {x:P.x+sign*(34+sin(t*2+k*.8)*1.3),y:P.y-24+k*9+cos(t*2+j)*1.6};
  }
  function note(r){
    const g=r.tower.gear,targets=nearest(P,245+reach(r));
    if(!targets.length){
      g.notes=Math.min(cap(r),g.notes+g.salvo);g.salvo=0;return;
    }
    let target=targets.find(z=>!g.covered.has(z.spawnId));
    if(!target){g.covered.clear();target=targets[0];}
    g.covered.add(target.spawnId);
    let {x,y}=notePos(r.time,Math.min(cap(r)-1,g.salvo-1));
    if(W.blocked(x,y,4)||!W.lineClear(P.x,P.y,x,y)||!W.lineClear(x,y,target.x,target.y)){
      x=P.x;y=P.y-10;
    }
    const b=B.spawn(x,y,0,0,bonus(r,7)*.72,{r:4,life:1.15,kind:'star-note'});
    b.towerRank=7;b.towerInk=hero(7).color;
    pinpoint(b,target);g.salvo--;g.delay=.055;
    F.spark(x,y,b.towerInk,3);
  }
  function onCast(r,ch,slot,t){
    const g=r.tower.gear,i=ch.rank;
    if(i===7){gather(r);if(slot===3&&lv(r,7,3))release(r,false);}
    if(i===1&&slot===2&&!g.well&&lv(r,1,2))g.well={x:t.x,y:t.y,end:r.time+4+lv(r,1,1),next:r.time+.24};
    if(slot===2&&i===1&&g.well){t.x=g.well.x;t.y=g.well.y;}
    if(slot!==1)return;
    if(i===0){
      for(const z of Z.list){
        if(z.dead||!(z.stars>0)||z.starEnd<=r.time)continue;
        const n=z.stars;z.stars=lv(r,0,2);
        flair(z,0,'引爆 ×'+n);Z.damage(z,n*bonus(r,0)*.8,r,false,'instrument');
      }
    }
    if(i===1){
      while((W.blocked(t.x,t.y,3)||!W.lineClear(P.x,P.y,t.x,t.y))&&d2(t,P)>36){
        t.x-=6*cos(t.a);t.y-=6*sin(t.a);
      }
      g.well={x:t.x,y:t.y,end:r.time+4+lv(r,1,1),next:r.time+.25};
    }
    if(i===2){
      g.cut=r.time+3;g.charges=1+lv(r,2,2);
      if(g.recast>r.time){
        g.recast=0;r.skillCd=Math.max(.3,g.savedCd-r.time);g.second=true;
      }else g.second=false;
    }
    if(i===3&&g.drums){
      g.wall=r.time+g.drums*.45;flair(P,3,'音墙 ×'+g.drums);g.drums=0;
    }
    if(i===5)g.encore=r.time+4;
  }
  function drum(r,n){
    const g=r.tower.gear;
    if(g.drums<drumCap(r)){g.drums=Math.min(drumCap(r),g.drums+n);if(g.drums===drumCap(r))flair(P,3,'鼓点满');}
  }
  function charge(r,ch){
    const g=r.tower.gear;
    if(ch.rank!==2||g.cut<=r.time)return false;
    if(--g.charges<=0)g.cut=0;return true;
  }
  function attack(r,ch,hit,accent){
    const g=r.tower.gear;
    if(ch.rank===0&&!P.slideT){
      const axis=G.Input.axis();
      // 允许在拨弦后短暂补方向；不更改 Shift 的免伤、冷却和精准闪避。
      g.step={axis:axis.len?axis:null,wait:.1,life:.13,range:accent?28:20};
    }
    if(ch.rank===3&&hit)drum(r,accent?2:1);
    if(ch.rank===7)release(r,true);
  }
  function release(r,attack){
    const g=r.tower.gear;
    if(g.notes&&nearest(P,245+reach(r)).length){
      g.salvo+=g.notes;g.notes=attack&&g.notes>=4&&lv(r,7,2)?2:0;g.delay=.04;g.covered.clear();
    }
  }
  function beforePulse(r,ch,slot,target,turn){
    const i=ch.rank,g=r.tower.gear;
    if(i===6&&((slot===2&&turn===1)||slot===3))blossom(r,slot===2&&lv(r,6,2));
    if(slot!==3)return;
    if(i===0){
      const z=Z.list.filter(z=>!z.dead&&z.stars&&z.starEnd>r.time).sort((a,b)=>b.stars-a.stars||d2(P,a)-d2(P,b))[0];
      if(z){target.x=z.x;target.y=z.y;}
    }
    if(i===1&&g.well)g.well.end++;
    if(i===2){g.cut=r.time+3;g.charges=1+lv(r,2,2);if(g.lastPulse&&r.charId===ch.id){r.skillCd=0;g.recast=0;}}
    if(i===3)drum(r,1);
  }
  function afterPulse(r,seq,hit,killed){
    const g=r.tower.gear,{rank:i,slot,areas}=seq;
    if(i===2&&slot===1&&hit){
      if(lv(r,2,3))P.slideCd=0;
      if(killed){
        // 任一段收尾都从首段重新开始，旧的二段计时不能再恢复冷却。
        g.recast=g.savedCd=r.skillCd=0;g.second=false;
        flair(P,2,'击杀 · Q 刷新');
      }else if(!g.second){
        g.savedCd=r.time+r.skillCd;g.recast=r.time+3+lv(r,2,0);r.skillCd=.22;
        flair(P,2,'再突进');
      }
    }
    if(i===3&&slot===2&&hit)drum(r,1);
    if(i===6&&(slot===1||slot===3&&!g.lastPulse))for(const a of areas)seed(r,a);
    if(i===1&&slot===2&&seq.last&&g.well)focus(r,g.well,105);
  }
  function impact(r,z,rank,slot,third=false){
    const g=r.tower.gear;
    if(!z.dead&&rank===0&&(slot===0||slot===2)){
      z.stars=Math.min(5+lv(r,0,0)*2,(z.starEnd>r.time?z.stars:0)+1+(third?lv(r,0,3):0));z.starEnd=r.time+6;
    }
    if(rank===1&&slot===0&&g.well&&d2(z,g.well)<wellRadius(r)**2&&!(z.echoEnd>r.time)){
      z.echoEnd=r.time+.28;splash(r,z,1,43,bonus(r,1)*.55);
    }
    if(rank===4){
      z.ice=(z.iceEnd>r.time?z.ice:0)+(slot===3?2:1);z.iceEnd=r.time+4+2*lv(r,4,0);
      if(z.ice>=3){
        z.ice-=3;z.slow=Math.max(z.slow,.6);z.slowT=Math.max(z.slowT,1.2);
        const radius=48+10*lv(r,4,1);
        flair(z,4,'碎冰');splash(r,z,4,radius,bonus(r,4)*1.15,.8);
        if(lv(r,4,2))for(const other of near(z,radius,true))if(other!==z&&!(other.iceGiftEnd>r.time)){
          other.iceGiftEnd=r.time+.18;
          other.ice=Math.min(2,(other.iceEnd>r.time?other.ice:0)+1);other.iceEnd=r.time+4+2*lv(r,4,0);
        }
      }
    }
    if(rank===6&&slot===0)seed(r,z);
  }
  function tag(r,b,seq){
    b.slot=seq.slot;b.third=seq.slot===0&&P.beat===3;
    if(seq.rank===4&&seq.slot===1&&lv(r,4,3))b.pierce=99;
    if(seq.rank===2&&seq.slot===2)b.leaf=seq;
    if(seq.rank===5){
      const party=r.tower.gear.encore>r.time;
      if(party&&seq.slot===2)b.invite=seq;
      b.bounces=seq.slot===0?(party?3:1)+lv(r,5,0):seq.slot===3||seq.slot===2&&party?1:0;
    }
  }
  function bulletHit(r,b,z){
    impact(r,z,b.towerRank,b.slot,b.third);
    if(b.leaf&&!b.leaf.refunded){
      b.leaf.refunded=true;
      const g=r.tower.gear;
      const refund=.6+.3*lv(r,2,1);
      if(g.recast>r.time)g.savedCd-=refund;
      else if(r.charId===hero(2).id)r.skillCd=Math.max(0,r.skillCd-refund);
    }
    if(b.bounces>0){
      const next=nearest(z,135+30*lv(r,5,1),b.hitList)[0];
      if(next){
        if(b.invite&&!b.invite.used&&lv(r,5,3)){b.invite.used=true;r.tower.gear.encore+=.5;}
        const t=B.spawn(z.x,z.y-z.size*.3,0,0,b.dmg*.68,{life:.7,kind:'carnival',r:4});
        t.bounces=b.bounces-1;t.hitList=b.hitList.slice();t.slot=b.slot;
        t.towerRank=5;t.towerInk=hero(5).color;pinpoint(t,next);
        bounceTrail(r,z,next);return;
      }
    }
    if(b.towerRank===5&&lv(r,5,2))splash(r,z,5,36,bonus(r,5)*.65);
  }
  function bounceTrail(r,z,n){
    const links=r.tower.gear.links;
    if(links.length<32)links.push({x:z.x,y:z.y-8,X:n.x,Y:n.y-8,end:r.time+.14});
  }
  function cancelRecast(r){
    const g=r.tower.gear;
    if(g.recast)r.skillCd=Math.max(0,g.savedCd-r.time);
    g.recast=0;g.step=null;
  }
  function tick(r,dt){
    const g=r.tower.gear,t=r.time;
    if(g.recast&&t>=g.recast)cancelRecast(r);
    if(g.step){
      const s=g.step;
      if(P.slideT>0||r.char().rank!==0)g.step=null;
      else if(!s.axis){
        const dir=G.Input.axis();
        if(dir.len)s.axis=dir;
        else if((s.wait-=dt)<=0)g.step=null;
      }
      if(g.step&&s.axis){
        const a=s.life/.13;s.life=Math.max(0,s.life-dt);
        const d=s.range*(a*a-(s.life/.13)**2),n=Math.ceil(d/4);
        for(let k=0;k<n;k++)W.moveCircle(P,s.axis.x*d/n,s.axis.y*d/n,P.r);
        if(s.life<=0){g.step=null;P.slideCd=Math.max(0,P.slideCd-.12*lv(r,0,1));}
      }
    }
    if(g.salvo&&(g.delay-=dt)<=0)note(r);
    if(g.well){
      if(g.well.end<=t)g.well=null;
      else if(t>=g.well.next){focus(r,g.well);g.well.next=t+.24;}
    }
    if(g.wall>t)for(const b of B.list){
      if(!b.friendly&&b.life>0&&G.dist2(P.x,P.y-10,b.x,b.y)<wallRadius(r)**2){
        b.life=0;F.spark(b.x,b.y,hero(3).color,6);
        if(lv(r,3,3)&&++g.blocked%3===0)drum(r,1);
        if(lv(r,3,2)){
          const z=nearest(b,240)[0];
          if(z){const shot=B.spawn(b.x,b.y,0,0,bonus(r,3),{kind:'return',life:1});shot.towerRank=3;shot.towerInk=hero(3).color;pinpoint(shot,z);}
        }
      }
    }
    if(g.well&&lv(r,1,3))for(const b of B.list)if(!b.friendly&&b.life>0&&d2(b,g.well)<34**2){b.life=0;F.spark(b.x,b.y,hero(1).color,4);}
    if(lv(r,6,3)&&g.flowers.length&&!(g.thorn>t)){
      g.thorn=t+.2;
      for(const o of g.flowers)for(const z of near(o,32,true)){z.slow=Math.max(z.slow,.5);z.slowT=Math.max(z.slowT,.4);}
    }
    if(g.flowers.length)g.flowers=g.flowers.filter(o=>o.end>t);
    if(g.links.length)g.links=g.links.filter(o=>o.end>t);
  }
  function ring(c,x,y,r,color,from=0,to=tau,width=1){
    c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.arc(x,y,r,from,to);c.stroke();
  }
  function draw(c,r){
    const g=r.tower.gear,t=r.time,i=r.char().rank,icon=G.TowerMotion.emblem;
    c.save();
    if(g.well){
      const {x,y}=g.well;
      c.fillStyle='#54e7d91c';ring(c,x,y,wellRadius(r),'#77fff4aa');c.fill();
      for(let j=0;j<4;j++){
        const a=-t*3+j*PI/2;
        ring(c,x,y,66,'#71faee99',a,a+1.1,2);
        ring(c,x,y,43,'#acfff69a',a+1,a+2.1);
        icon(c,1,x+57*cos(a),y+57*sin(a),4,hero(1).color,a);
      }
    }
    for(const o of g.flowers){
      c.globalAlpha=Math.min(1,o.end-t);
      ring(c,o.x,o.y,11,'#ed8eb3ac');
      icon(c,6,o.x,o.y,7+sin(t*4),hero(6).color,t*.3);
    }
    c.globalAlpha=1;
    for(const l of g.links){
      c.strokeStyle='#fff295b0';c.lineWidth=1.6;c.beginPath();c.moveTo(l.x,l.y);
      c.quadraticCurveTo((l.x+l.X)*.5,Math.min(l.y,l.Y)-16,l.X,l.Y);c.stroke();
    }
    if(g.wall>t){
      ring(c,P.x,P.y-10,wallRadius(r),'#ff9e4c80',0,tau,2);
      ring(c,P.x,P.y-10,wallRadius(r),'#ffeca1',-PI/2,-PI/2+tau*Math.min(1,(g.wall-t)/(.45*drumCap(r))),1.3);
      for(let j=0;j<6;j++)icon(c,3,P.x+wallRadius(r)*cos(t*3+j*PI/3),P.y-10+wallRadius(r)*sin(t*3+j*PI/3),4,hero(3).color,t);
    }
    if(i===7&&(g.notes||g.salvo)){
      for(let j=0;j<Math.min(cap(r),g.notes+g.salvo);j++){
        const {x,y}=notePos(t,j),k=Math.floor(j/2);
        c.strokeStyle='#171634';c.lineWidth=2.5;c.fillStyle=k===3?'#ffde91':'#b3fbff';c.font='bold 9px sans-serif';
        c.strokeText('♪',x-3,y+3);c.fillText('♪',x-3,y+3);
      }
    }
    if(i===3)for(let j=0;j<drumCap(r);j++){
      const x=P.x-drumCap(r)*2.5+j*5;
      c.fillStyle='#2a202b';c.fillRect(x,P.y+10,5,4);
      c.fillStyle=j<g.drums?'#ffbc57':'#77505a';c.fillRect(x+1,P.y+11,3,2);
    }
    if((i===2&&g.recast>t)||(i===5&&g.encore>t)){
      const end=i===2?g.recast:g.encore;
      ring(c,P.x,P.y-9,21,hero(i).color,-PI/2,-PI/2+tau*(end-t)/(i===2?3+lv(r,2,0):4+lv(r,5,3)*3),1.6);
      if(i===2)icon(c,2,P.x+19,P.y-24,5,hero(i).color);
      else for(let k=0;k<3;k++)icon(c,5,P.x+21*cos(t*3+k*tau/3),P.y-9+21*sin(t*3+k*tau/3),4,hero(5).color,t);
    }
    c.restore();
  }
  function marks(c,r){
    c.save();
    for(const z of Z.list){
      if(z.dead)continue;
      let y=z.y-z.size*.72-8;
      for(const i of [0,4]){
        const n=i===0?(z.starEnd>r.time?z.stars:0):(z.iceEnd>r.time?z.ice:0);
        if(!n)continue;
        for(let k=0;k<n;k++)G.TowerMotion.emblem(c,i,z.x+(k-(n-1)*.5)*6,y,3.3,hero(i).color);
        y-=7;
      }
    }
    c.restore();
  }
  function status(r){
    const g=r.tower.gear,i=r.char().rank,t=r.time;
    const seconds=end=>(end-t).toFixed(1)+'s';
    switch(i){
      case 0:return '方向键 + 普攻短滑　·　Q 引爆星标';
      case 1:return g.well?'漩涡 '+seconds(g.well.end)+'　·　E 潮汐共振':'Q 留下漩涡　·　普攻触发溅射';
      case 2:return g.recast>t?'Q 可再突进　'+seconds(g.recast):g.cut>t?'强化普攻　'+seconds(g.cut):'Q 击杀刷新 · 命中可再突进';
      case 3:return '鼓点 '+g.drums+' / '+drumCap(r)+'　·　'+(g.wall>t?'音墙 '+seconds(g.wall):'Q 消耗鼓点挡弹');
      case 4:return '霜印叠满 3 层　·　碎冰冻结小怪';
      case 5:return g.encore>t?'狂欢 '+seconds(g.encore)+'　·　普攻弹跳 '+(3+lv(r,5,0))+' 次':'彩球弹跳　·　Q 开启狂欢';
      case 6:return '花种 '+g.flowers.length+' / '+flowerCap(r)+'　·　E 或 R 引爆';
      case 7:return '音符 '+g.notes+' / '+cap(r)+'　·　'+(g.salvo?'追奏中':g.notes?'普攻自动追敌':'敌人靠近时施法收音');
      default:return '';
    }
  }
  G.Instruments={pinpoint,status,create,onCast,charge,attack,beforePulse,afterPulse,impact,tag,bulletHit,steer,tick,draw,marks,cancelRecast};
})();
