// 后排不生成战斗实体。队伍只保留两个主控，支援效果由这一层的独立状态驱动。
(function(){
  'use strict';
  const G=window.G,P=G.Player,Z=G.Zombies,B=G.Bullets,W=G.World,F=G.Fx2;
  const {cos,sin,PI}=Math,tau=PI*2;
  const kits=[
    ['逐星踏步','每次打出第三拍普攻，滑步冷却缩短 0.5 秒。','星光接力','立即刷新换人，接下来 5 秒普攻间隔缩短 25%。',18,5],
    ['潮音疗愈','每击倒 3 名敌人，回复 3 点体力。','回潮水庭','在准星处展开 5 秒水庭，牵引小怪。站在圈内每秒回复 5 点体力。',22,5],
    ['猫步','每次滑步后获得 1.5 秒加速，移速提高 25%。','踏风三连','立即刷新滑步，接下来 5 秒内前两次滑步冷却降至 0.35 秒。',15,5],
    ['接棒护盾','换人时获得 12 点护盾，最多叠至 80 点。','双重音墙','接下来 6 秒抵挡两次伤害，每次抵挡时清除身边敌弹。',24,6],
    ['霜之和声','第三拍普攻让周围的敌人减速 35%，持续 1 秒。','极夜静止','冻结附近小怪和全场敌弹 3 秒，附近首领移速降低 60%。',22,3],
    ['巡游气球','经验球和金币的拾取距离增加 60%。','惊喜派对','收集全场掉落物，获得 10 点护盾，每个掉落物再加 2 点，至多获得 40 点。',18,0],
    ['蔷薇足迹','滑步起点留下 2 秒花丛，经过的小怪减速 55%。','荆棘庇护','6 秒内免疫地图机关伤害，身边的小怪会持续被缠住。',21,6],
    ['群星守望','附近有首领或至少 3 名敌人时，每 6 秒获得 8 点护盾，上限 80。','星灯祈愿','回复 12 点体力，附近每名敌人再回 3 点，最多回 30 点。夜图点亮火把。',20,0],
    ['换弦起步','换人时立即刷新滑步。','绯弦护奏','3 秒内持续消除身边的敌弹，可跟随主控移动。',16,3],
    ['交替和声','Q 和 E 施放时会让另一项技能的剩余冷却缩短 1 秒。','返场指挥','清空 Q 和 E 冷却。正在演奏的 E 会正常结束，随后就能再放。',26,0]
  ].map(([passive,tip,name,desc,cd,duration])=>({passive,tip,name,desc,cd,duration}));
  const kit=id=>kits[G.Armory.rank(G.CHARS[id])];
  function create(id){
    if(!id)return null;
    const ch=G.CHARS[id],i=G.Armory.rank(ch);
    return {id,i,kit:kits[i],color:ch.color,cd:0,left:0,count:0,charges:0,haste:0,pulse:0,flowers:[],x:0,y:0,flash:0};
  }
  const close=(o,z,rad)=>G.dist2(o.x,o.y,z.x,z.y)<=rad*rad;
  function visible(o,z,rad){return !z.dead&&close(o,z,rad)&&W.lineClear(o.x,o.y,z.x,z.y);}
  function shield(r,n,cap=240){
    if(r.shield>=cap)return;
    const before=r.shield;r.shield=Math.min(cap,before+n);
    F.float(P.x,P.y-32,'盾 +'+Math.ceil(r.shield-before),'#9adfff',.64);
  }
  function heal(r,n){
    if(r.hp>=r.stats.hpMax||P.dead)return;
    const before=r.hp;r.hp=Math.min(r.stats.hpMax,r.hp+n);
    F.float(P.x,P.y-32,'+'+Math.ceil(r.hp-before),'#99ffd3',.64);
  }
  function slow(z,n,t){
    z.slow=Math.max(n,z.slow);z.slowT=Math.max(t,z.slowT);
  }
  function erase(radius,ink){
    for(const b of B.list)if(!b.friendly&&b.life>0&&close(b,P,radius)){
      b.life=0;F.spark(b.x,b.y,ink,4);
    }
  }
  function event(r,kind){
    const s=r.tower?.support;if(!s||r.ended||P.dead)return;
    switch(kind){
      case 'swap':
        if(s.i===8)P.slideCd=0;
        if(s.i===3)shield(r,12,80);
        break;
      case 'kill':
        if(s.i===1&&++s.count>=3){s.count=0;heal(r,3);}
        break;
      case 'third':
        if(s.i===0)P.slideCd=Math.max(0,P.slideCd-.5);
        if(s.i===4){
          for(const z of Z.list)if(visible(P,z,110))slow(z,.35,1);
          F.arc(P.x,P.y,0,110,tau,s.color,.2,1);
        }
        break;
      case 'slide':
        if(s.i===2){
          s.haste=1.5;
          if(s.left>0&&s.charges>0){s.charges--;P.slideCd=Math.min(P.slideCd,.35);}
        }
        if(s.i===6)s.flowers.push({x:P.x,y:P.y,left:2});
        break;
      case 'q':
        if(s.i===9)r.stageSkillCd=Math.max(0,r.stageSkillCd-1);
        break;
      case 'e':
        if(s.i===9)refundQ(r,1);
        break;
    }
  }
  function refundQ(r,n){
    const g=r.tower.gear;
    if(g.recast>r.time)g.savedCd=Math.max(r.time,g.savedCd-n);
    r.skillCd=Math.max(0,r.skillCd-n);
  }
  function active(r,i){
    const s=r.tower?.support;return s?.i===i&&s.left>0;
  }
  function guard(r){
    if(!active(r,3))return false;
    const s=r.tower.support;
    if(--s.charges===0)s.left=0;
    P.hurtCd=.45;erase(88,s.color);
    F.arc(P.x,P.y,0,88,tau,s.color,.28,2);
    F.float(P.x,P.y-36,'音墙格挡',s.color,.68);
    return true;
  }
  function cast(r){
    const s=r.tower?.support;
    if(G.game.paused||r.phase!=='wave'||P.dead||r.ended||r.kasumiHold||r.finale?.blink)return false;
    if(!s){r.toastMsg('未编入后排 · 可在出发前选择支援',G.C.gold);return false;}
    if(s.cd>0||G.FactoryStory.wait(r))return false;
    if(s.i===9&&r.skillCd<=0&&r.stageSkillCd<=0&&!(r.tower.gear.recast>r.time)){
      r.toastMsg('Q 和 E 已就绪 · 保留返场指挥',s.color);return false;
    }
    if(s.i===7&&r.hp>=r.stats.hpMax&&!r.tower.field.lights.length){
      r.toastMsg('体力已满 · 保留星灯祈愿',s.color);return false;
    }
    const {i,kit:k,color}=s;
    s.cd=k.cd;s.left=k.duration;s.flash=.48;s.x=P.x;s.y=P.y;
    switch(i){
      case 0:r.swapCd=0;break;
      case 1:{
        const a=r.aimWorld(),ang=G.angleTo(P.x,P.y,a.x,a.y);
        for(let d=Math.min(155,Math.hypot(a.x-P.x,a.y-P.y));d>0;d-=5){
          const x=P.x+d*cos(ang),y=P.y+d*sin(ang);
          if(!W.blocked(x,y,5)&&W.lineClear(P.x,P.y,x,y)){s.x=x;s.y=y;break;}
        }
        s.pulse=0;break;
      }
      case 2:P.slideCd=0;s.charges=2;break;
      case 3:s.charges=2;break;
      case 4:
        for(const z of Z.list)if(visible(P,z,184)){
          if(z.isBoss)slow(z,.6,3);else z.stunT=Math.max(3,z.stunT);
          F.spark(z.x,z.y-8,color,6);
        }
        F.arc(P.x,P.y,0,184,tau,color,.4,1);break;
      case 5:{
        let count=0;
        for(const list of [G.Pickups.coins,G.Pickups.orbs])for(const o of list){
          o.x=P.x;o.y=P.y;o.vx=o.vy=0;count++;
        }
        shield(r,Math.min(40,10+count*2));break;
      }
      case 6:break;
      case 7:{
        const n=Z.list.filter(z=>visible(P,z,165)).length;
        heal(r,Math.min(30,12+3*n));
        if(r.tower.field.lights.length)r.tower.field.fuel=35;
        break;
      }
      case 8:erase(68,color);break;
      case 9:refundQ(r,Infinity);r.stageSkillCd=0;break;
    }
    F.burst(P.x,P.y-8,color,14,80);
    F.arc(P.x,P.y,0,52,tau,color,.32,1);
    r.toastMsg(G.CHARS[s.id].short+' · '+k.name,color);
    G.Sfx.blip({type:'triangle',f0:330+i*24,f1:660+i*48,dur:.23,gain:.12});
    return true;
  }
  function tick(r,dt){
    const s=r.tower?.support;if(!s)return;
    s.cd=Math.max(0,s.cd-dt);s.flash=Math.max(0,s.flash-dt);s.haste=Math.max(0,s.haste-dt);
    const live=s.left>0;s.left=Math.max(0,s.left-dt);
    if(s.flowers.length)s.flowers=s.flowers.filter(f=>(f.left-=dt)>0);
    if(r.phase!=='wave')return;
    switch(s.i){
      case 1:
        if(!live)break;
        for(const z of Z.list)if(!z.isBoss&&visible(s,z,86)){
          const k=1-Math.exp(-dt*2.4);
          W.moveCircle(z,(s.x-z.x)*k,(s.y-z.y)*k,z.r);
        }
        s.pulse-=dt;
        if(s.pulse<=0&&s.left>.1){s.pulse+=1;if(close(P,s,86))heal(r,5);}
        break;
      case 6:
        for(const z of Z.list)if(!z.dead&&!z.isBoss){
          if(live&&visible(P,z,66))z.stunT=Math.max(z.stunT,.16);
          if(s.flowers.some(f=>visible(f,z,42)))slow(z,.55,.25);
        }
        break;
      case 7:
        s.pulse=Math.max(0,s.pulse-dt);
        if(!s.pulse){
          let n=0;
          for(const z of Z.list)if(visible(P,z,165)&&(z.isBoss||++n>=3)){
            shield(r,8,80);s.pulse=6;break;
          }
        }
        break;
      case 8:if(live)erase(68,s.color);break;
    }
  }
  function draw(c,r){
    const s=r.tower?.support;if(!s)return;
    const {color,i,left,flash}=s,t=r.time;
    if(!left&&!flash&&!s.flowers.length)return;
    c.save();
    function ring(x,y,rad,alpha){
      c.globalAlpha=alpha;c.beginPath();c.arc(x,y,rad,0,tau);c.lineWidth=1.1;
      c.strokeStyle=color;c.stroke();c.fillStyle=color+'15';c.fill();
    }
    for(const f of s.flowers){
      ring(f.x,f.y,42,Math.min(.72,f.left));
      G.TowerMotion.emblem(c,6,f.x,f.y,9,color,t);
    }
    if(left||flash){
      const x=i===1?s.x:P.x,y=i===1?s.y:P.y-5;
      const radius=[26,86,24,32,38,42,66,38,68,40][i];
      if([1,3,6,8].includes(i))ring(x,y,radius,.62);
      c.globalAlpha=Math.min(1,(left||flash)*3);
      const n=i===3?s.charges: i===1?8:5;
      for(let j=0;j<n;j++){
        const a=t*(i===8?3:1.5)+j*tau/n,rad=radius+(left?0:(.48-flash)*64);
        const X=x+cos(a)*rad,Y=y+sin(a)*rad;
        if(i<8)G.TowerMotion.emblem(c,i,X,Y,i===3?7:4,color,a);
        else{c.fillStyle=color;c.fillRect(X-2,Y-1,4,2);c.fillRect(X-1,Y-3,2,6);}
      }
    }
    c.restore();
  }
  G.Support={kit,create,event,active,guard,cast,tick,draw};
})();
