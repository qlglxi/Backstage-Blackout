// 角色与守层者共用招式的几何判定。敌方先预警，玩家版缩小范围并减少弹量与持续段数。
(function(){
  'use strict';
  const G=window.G,P=G.Player,Z=G.Zombies,B=G.Bullets,F=G.Fx2,tau=2*Math.PI;
  const melee=['slash','hammer','blade'];
  const labels={
    bolt:'快速单发',duet:'双弹齐射',slash:'近身扇斩',hammer:'近身震击',lance:'贯穿长音',scatter:'三向散射',blade:'远弧斩击',seek:'追踪音符',
    fan:'扇形齐射',pull:'引力聚怪',rush:'突进斩击',nova:'震荡圆阵',radial:'环形弹幕',cross:'十字光束',bloom:'四瓣花阵',
    meteor:'连环落星',spiral:'旋转音弹',beam:'直线贯穿',frost:'冰冻圆阵',storm:'旋风连斩',choir:'冰环连唱',burst:'烟花齐放',garden:'荆棘绽放',galaxy:'群星引爆'
  };
  function mob(f,type,w){
    const base=type?G.ENEMIES.spitter:G.ENEMIES.walker;
    const variant=f.i%4;
    const unit={...base,id:'drift-'+f.i+'-'+type,name:f.mobs[type],sprite:'rift-'+f.i+'-'+type,
      color:f.color,hp:Math.round((type?28:20)*(1+.075*f.i)),speed:type?43:48+variant*5,
      dmg:6+variant,shotCd:2.6-variant*.23,shotRange:185+15*variant,shotSpeed:118+f.i*9,
      shotDmg:5+variant,armor:!type&&variant===3?.22:0,xp:type?10:7,coin:2,size:type?26:24,
      r:7,rift:true,floorIndex:f.i};
    if(f.i===2||f.i===3){
      const k=type>1?type+4:type;
      Object.assign(unit,{sprite:'rift-'+f.i+'-'+k,ai:type===1||type===3?'ranged':'walk',
        hp:[31,28,51,23][type]+(f.i-2)*5,speed:[59,40,34,66][type],armor:type===2?.36:0,
        shotCd:type===3?1.8:2.4,shotRange:type===3?142:201,color:[f.color,'#93eee0','#f49791','#ddc0ff'][type]});
    }
    return f.i===1?G.Tide.tune(unit,type):unit;
  }
  // 每层远程小怪使用不同弹道。角度相同的弹体用速度差拉开间隔。
  const volleys=[
    [0], [0,0], [-.23,0,.23], [0,Math.PI/2,Math.PI,-Math.PI/2],
    Array.from({length:6},(_,i)=>i*tau/6), [-.45,-.15,.15,.45], [-.15,.15], [0]
  ];
  function volley(r,z,a){
    const d=z.def,i=d.floorIndex;
    for(const [j,offset] of volleys[i].entries()){
      const speed=d.shotSpeed*(i===1&&j===0?.64:i===4?.75:1);
      const shot=B.spawnEnemy(z.x,z.y-10,Math.cos(a+offset)*speed,Math.sin(a+offset)*speed,
        d.shotDmg*G.WAVES.dmgMul(r.wave),z);
      shot.towerInk=d.color;
      if(i===7)shot.track=.54;
    }
  }
  function boss(f,w){
    const main=w===25,k=w/5-1,hero=G.CHARS[f.id];
    const patterns=['fan','rush','pull','cross','spiral','nova','beam','bloom'];
    const types=f.i===0&&w===20?['rush','fan','rush','cross']:main?hero.types:[['bolt','scatter','duet','lance'][k],patterns[(f.i+k*2)%8],
      ['radial','meteor','frost','rush'][k],hero.types[3]];
    if(f.i===1&&!main)types.splice(0,4,...[['bolt','rush','fan','rush'],['duet','garden','bloom','nova'],['duet','beam','cross','spiral'],['bolt','meteor','rush','nova']][k]);
    if(!main&&f.i===2)types.splice(0,4,...[['hammer','fan','rush','cross'],['duet','beam','duet','spiral'],['slash','pull','rush','storm'],['hammer','meteor','cross','nova']][k]);
    if(!main&&f.i===3)types.splice(0,4,...[['rush','fan','scatter','rush'],['beam','radial','lance','cross'],['pull','spiral','nova','fan'],['bolt','duet','beam','meteor']][k]);
    return {...G.ENEMIES.boss,tideBoss:f.i===1&&!main?k:-1,ai:'rift',id:main?f.id:'sentinel-'+f.i+'-'+k,
      sprite:main?'guard-captain':'rift-'+f.i+'-'+(k+2),bossLook:main?f.look:null,
      name:main?hero.name:f.mini[k],color:f.color,rift:true,guardian:main,types,
      moves:main&&f.i===1?['潮汐和弦','不要离开','下午茶时间','再来一次吧']:main?hero.moves:types.map(t=>labels[t]),
      insect:f.i===0&&w===20,size:main?63:49+k*3,r:main?14:13,hp:Math.round((main?498:205+24*k)*(1+f.i*.09)),
      speed:main?58:46+k*4,xp:main?220:75,coin:40,touch:1.1,dmg:10+f.i*.6,
      armor:0,knockResist:.86};
  }
  function directions(kind,a,turn,enemy){
    const circle=['spiral','radial','burst'].includes(kind);
    const counts={duet:2,scatter:3,fan:5,radial:10,spiral:9,burst:14};
    const n=(counts[kind]||1)+(enemy&&circle?6:enemy&&kind==='fan'?3:0);
    const offset=circle?turn*(kind==='spiral'?.29:.16):0;
    return Array.from({length:n},(_,i)=>a+offset+(circle?i*tau/n:(i-(n-1)/2)*(kind==='duet'?.07:.18)));
  }
  function fire(r,o,a,kind,power,ink,enemy,turn,rank,closing,seq){
    const circle=['spiral','radial','burst'].includes(kind);
    const speed=enemy?(circle?107:155):kind==='lance'?535:365;
    for(const b of directions(kind,a,turn,enemy)){
      const vx=Math.cos(b),vy=Math.sin(b);
      const x=o.x+vx*9,y=o.y-10+vy*9;
      const bullet=enemy?B.spawnEnemy(x,y,vx*speed,vy*speed,power,o):
        B.spawn(x,y,vx*speed,vy*speed,power*(kind==='duet'?.64:kind==='scatter'?.68:1),
          {r:kind==='lance'?6:4,pierce:r.stats.pierce+(kind==='lance'?3:0),life:1.3,
            homing:kind==='seek'?260:0,turn:7});
      if(!enemy&&rank!=null)bullet.attacker=G.Tower.kitIds[rank];
      bullet.towerInk=ink;bullet.towerRank=rank;bullet.closing=closing;
      if(!enemy)G.Instruments.tag(r,bullet,seq);
      if(enemy&&kind==='seek')bullet.track=.72;
    }
  }
  // 所有地面招式都用同一组形状绘制预警和结算伤害。
  function shapes(kind,o,t,a,enemy,turn,size){
    const x=o.x,y=o.y,scale=enemy?1:.8;
    const disk=(x,y,r)=>({x,y,r:r*scale});
    const line=(a,len,width)=>({x,y,a,len:len*scale,r:width*scale});
    if(kind==='cross')return Array.from({length:4},(_,i)=>line(a+i*tau/4+turn*.24,185,11));
    if(kind==='beam'||kind==='rush')return [line(a,kind==='rush'?156:265,kind==='rush'?16:12)];
    if(kind==='blade'||kind==='slash'||kind==='storm')return [{x,y,a,r:size||98*scale,arc:kind==='storm'?tau:kind==='blade'?3.8:2.6}];
    if(kind==='hammer')return [disk(x,y,size||82)];
    if(kind==='bloom'||kind==='garden'||kind==='galaxy'){
      const count=kind==='bloom'?4:6;
      return [disk(t.x,t.y,35),...Array.from({length:count},(_,i)=>{
        const u=i*tau/count+turn*.48;
        return disk(t.x+Math.cos(u)*62,t.y+Math.sin(u)*62,kind==='galaxy'?39:28);
      })];
    }
    if(kind==='meteor')return [disk(t.x,t.y,40),disk(t.x+54*Math.cos(a+turn),t.y+54*Math.sin(a+turn),29)];
    if(kind==='choir')return [disk(x,y,85+turn*20)];
    if(['nova','pull','frost'].includes(kind))return [disk(t.x,t.y,kind==='pull'?98:79)];
    return [];
  }
  function contains(s,p){
    const dx=p.x-s.x,dy=p.y-s.y;
    if(s.len){
      const l=dx*Math.cos(s.a)+dy*Math.sin(s.a);
      return l>=0&&l<=s.len&&Math.abs(dy*Math.cos(s.a)-dx*Math.sin(s.a))<=s.r+p.r*.5;
    }
    return Math.hypot(dx,dy)<=s.r+p.r*.5&&(!s.arc||Math.cos(Math.atan2(dy,dx)-s.a)>=Math.cos(s.arc/2));
  }
  function effect(r,seq){
    const {o,kind,ink,enemy,power,a,areas,turn}=seq;
    let hit=false,killed=false;
    if(!areas.length)fire(r,o,a,kind,power,ink,enemy,turn,seq.rank,seq.closing,seq);
    for(const s of areas){
      if(s.len){
        for(let k=0;k<s.len;k+=9)F.spark(s.x+k*Math.cos(s.a),s.y+k*Math.sin(s.a),ink,3);
      }else F.arc(s.x,s.y,s.a||0,s.r,s.arc||tau,ink,.25,1);
      F.burst(s.x,s.y,ink,6,65);
    }
    if(areas.length){
      for(const p of (enemy?[P]:Z.list.slice())){
        const s=areas.find(s=>contains(s,p));
        if(!s||p.dead)continue;
        if(enemy)P.hurt(r,power);
        else{
          if(Z.damage(p,power,r,true,G.Tower.kitIds[seq.rank])<=0)continue;
          hit=true;
          if(p.dead)killed=true;
          G.Instruments.impact(r,p,seq.rank,seq.slot);
          if(seq.slot===0&&r.stats.slow){p.slow=Math.max(p.slow,Math.min(.78,r.stats.slow));p.slowT=Math.max(p.slowT,.9);}
          if(['frost','choir','garden'].includes(kind)){p.slow=.64;p.slowT=1.4;}
          if(kind==='nova'||kind==='hammer')p.stunT=p.isBoss?0:.38;
        }
        if(kind==='pull'&&(!enemy||(!r.finale?.blink&&P.slideT<=0))){
          if(!enemy&&seq.rank===1&&!G.World.lineClear(s.x,s.y,p.x,p.y))continue;
          for(let i=0;i<6;i++)G.World.moveCircle(p,(s.x-p.x)*.15,(s.y-p.y)*.15,p.r);
        }
      }
    }
    if(kind==='rush'){
      for(let i=0;i<16;i++)G.World.moveCircle(o,Math.cos(a)*areas[0].len/16,Math.sin(a)*areas[0].len/16,o.r);
      F.burst(o.x,o.y,ink,10,70);
    }
    if(seq.skill){
      const life=seq.slot===3?.37:.24;
      r.tower.casts.push({areas,ink,time:life,life,rank:seq.rank,slot:seq.slot,x:o.x,y:o.y,turn});
      if(enemy)G.Sfx.blip({type:'triangle',f0:196,f1:96,dur:.16,gain:.09});
      else G.TowerMotion.sound(G.CHARS[G.Tower.kitIds[seq.rank]],1+turn%3,seq.slot);
    }
    if(!enemy)G.Instruments.afterPulse(r,seq,hit,killed);
    return hit;
  }
  // 血量首次降至一半时，收完当前招再换武器。锁定时拍下坐标，红区和判定共用。
  const second=[
    ['两道斜线在锁定点交叉，离开交点后躲到线外。',1],
    ['潮汐连续传导三次。沿垂直于传导的方向走出圆圈。',3],
    ['原地两次环斩，第二圈更大。等第二斩结束再近身。',2],
    ['三次落槌从近到远，向两侧滑步。',3],
    ['三束极光同时扫向前方，站进光束之间的空隙。',1],
    ['礼盒落在脚下，短暂蓄力后向四周发射彩球。',1],
    ['前方一排花种同时绽放，随后两侧长出第二排。',2],
    ['第一响向内牵引，第二响引爆内圈。滑步脱离。',2]
  ];
  function armedAreas(i,o,t,a,k){
    const x=Math.cos(a),y=Math.sin(a);
    const disk=(p,d,s,r)=>({x:p.x+x*d-y*s,y:p.y+y*d+x*s,r});
    const beam=(s,u,r)=>({x:o.x-y*s,y:o.y+x*s,a:a+u,len:246,r});
    switch(i){
      case 0:return [-1,1].map(b=>beam(27*b,-b*Math.atan2(27,Math.max(32,Math.hypot(t.x-o.x,t.y-o.y))),6));
      case 1:return [disk(t,0,[0,48,-48][k],32)];
      case 2:return [disk(o,0,0,62+26*k)];
      case 3:return [disk(o,42+49*k,0,37)];
      case 4:return [-.4,0,.4].map(u=>beam(0,u,7));
      case 5:return [disk(t,0,0,23)];
      case 6:return [42,94,146].flatMap(d=>k?[-45,45].map(s=>disk(o,d,s,21)):[disk(o,d,0,24)]);
      case 7:return [disk(o,0,0,k?65:128)];
    }
  }
  function armedCue(z,target,a){
    const ch=G.CHARS[z.def.id],i=ch.rank,weapon=G.Armory.alt(ch);
    return {kind:i===7?'pull':'armed',slot:0,weapon:i,target,a,time:.94,duration:.94,left:second[i][1],turn:0,
      areas:armedAreas(i,z,target,a,0),label:weapon.name+' · '+weapon.move,color:'#ffbf86'};
  }
  function queue(r,z,slot){
    const main=z.def.guardian,kind=z.def.types[slot],a=G.angleTo(z.x,z.y,P.x,P.y);
    const burst=slot===3?(main?5:3):slot===2&&main?2:1;
    const duration=slot===0?.39:slot===3?1.03:.78;
    const target={x:P.x,y:P.y};
    if(z.armed&&slot===0){z.cue=armedCue(z,target,a);return;}
    z.cue={kind,slot,target,a,time:duration,duration,left:burst,turn:0,
      areas:shapes(kind,z,target,a,true,0),label:z.def.moves[slot],color:z.def.color};
  }
  function think(z,r,dt,d,canSee){
    z.patternStep ||= 0;
    if(!z.cue){
      if(z.def.guardian&&!z.armed&&z.hp<=z.hpMax*.5){
        z.armed=true;z.patternStep=0;z.stateT=.58;
        F.burst(z.x,z.y-15,z.def.color,16,100);
        r.toastMsg(z.def.name+' · '+G.Armory.alt(G.CHARS[z.def.id]).name,'#ffdc91');
        G.Sfx.blip({type:'triangle',f0:180,f1:590,dur:.38,gain:.12});
      }
      const reach=z.armed?[176,176,74,156,172,170,150,115][G.CHARS[z.def.id].rank]:melee.includes(z.def.types[0])?75:176;
      if(!canSee||d>reach)return false;
      if(z.stateT>0)return d<72;
      const order=z.def.guardian?[0,1,0,2,0,3]:[0,1,0,2,3];
      queue(r,z,order[z.patternStep++%order.length]);
    }
    const q=z.cue;
    q.time-=dt;
    if(q.time>0)return true;
    if(z.def.guardian)G.TowerMotion.action(z,r.time,q.slot,q.a,q.slot?3:1+z.patternStep%3,.32);
    if(q.weapon===5)fire(r,q.target,0,'radial',z.dmg*.4,z.def.color,true,0,5);
    effect(r,{...q,o:z,rank:z.def.guardian?G.CHARS[z.def.id].rank:null,enemy:true,ink:z.def.color,power:z.dmg*(q.slot===0?.53:.8),skill:q.slot>0});
    if(--q.left<=0){
      z.cue=null;z.stateT=z.hp<z.hpMax*.5?.68:1.08;
    }else{
      q.time=q.duration=q.weapon!=null?.58:.44;
      q.turn++;
      if(q.kind==='meteor')q.target={x:P.x,y:P.y};
      if(q.weapon===7)q.kind='armed';
      q.areas=q.weapon==null?shapes(q.kind,z,q.target,q.a,true,q.turn):armedAreas(q.weapon,z,q.target,q.a,q.turn);
    }
    return true;
  }
  function drawShapes(c,areas,ink,opacity){
    c.save();c.globalAlpha=opacity;
    for(const s of areas){
      c.save();c.translate(s.x,s.y);c.rotate(s.a||0);
      c.fillStyle=ink+'44';c.strokeStyle=ink;c.lineWidth=1.1;c.beginPath();
      if(s.len)c.rect(0,-s.r,s.len,s.r*2);
      else if(s.arc&&s.arc<tau){c.moveTo(0,0);c.arc(0,0,s.r,-s.arc/2,s.arc/2);c.closePath();}
      else c.arc(0,0,s.r,0,tau);
      c.fill();c.stroke();c.restore();
    }
    c.restore();
  }
  function rays(c,o,kind,a,turn,enemy,ink,progress){
    const angles=directions(kind,a,turn,enemy);
    const len=angles.length>=9?75:angles.length>3?126:182;
    c.save();c.translate(o.x,o.y-10);
    for(const angle of angles){
      c.save();c.rotate(angle);
      c.fillStyle=ink+'5a';c.fillRect(10,-.65,len-10,1.3);
      const x=10+(len-12)*progress;
      c.fillStyle=ink;c.fillRect(x-6,-.9,6,1.8);
      c.beginPath();c.moveTo(x+3,0);c.lineTo(x-2,-2.5);c.lineTo(x-2,2.5);c.fill();
      c.restore();
    }
    c.restore();
  }
  function stagePreview(c,cast){
    const hero=G.CHARS[cast.performer],kind=hero.types[2];
    const areas=shapes(kind,P,cast,cast.angle,false,cast.beat+1);
    c.save();c.globalAlpha=.55;c.setLineDash([3,4]);
    if(areas.length)drawShapes(c,areas,hero.color,.5);
    else rays(c,P,kind,cast.angle,cast.beat+1,false,hero.color,1-G.clamp(cast.after/cast.interval,0,1));
    c.restore();
  }
  function warnings(c,r){
    for(const v of r.tower.casts){
      if(v.sweep){G.TowerMotion.sweep(c,v);continue;}
      if(v.areas.length)drawShapes(c,v.areas,v.ink,v.time/v.life*.8);
      if(v.rank!=null)G.TowerMotion.bloom(c,v);
    }
    const z=r.bossAlive,q=z?.cue;
    if(!q)return;
    const progress=1-G.clamp(q.time/q.duration,0,1);
    if(q.weapon===5)rays(c,q.target,'radial',0,0,true,'#ff7294',progress);
    if(q.areas.length)drawShapes(c,q.areas,'#ff627c',.67+.33*progress);
    else rays(c,z,q.kind,q.a,q.turn,true,'#ff7294',progress);
    c.save();c.translate(z.x,z.y+z.size*.31);c.scale(1,.46);
    c.strokeStyle='#290e22';c.lineWidth=4;c.beginPath();c.arc(0,0,z.r+7,0,tau);c.stroke();
    c.strokeStyle=progress>.78?'#fff4c1':'#ff826f';c.lineWidth=2.7;
    c.beginPath();c.arc(0,0,z.r+7,-Math.PI/2,-Math.PI/2+tau*progress);c.stroke();c.restore();
  }
  function perform(r,ch,slot,a,power,target,turn=0,range=0){
    const kind=ch.types[slot];
    if(r.charId===ch.id){
      const duration=[P.atkDuration||.25,ch.skill.dur,.30,.36][slot];
      G.TowerMotion.action(r.tower,r.time,slot,a,slot===0?P.beat:slot===2?1+(turn-1)%3:3,duration);
    }
    G.Instruments.beforePulse(r,ch,slot,target,turn);
    const areas=shapes(kind,P,target,a,false,turn,range);
    const closing=slot===2&&target.remaining===0&&target.heal>0?{heal:target.heal}:null;
    return effect(r,{kind,closing,last:target.remaining===0,rank:ch.rank,slot,o:P,ink:ch.color,power,areas,a,turn,skill:slot>0});
  }
  function attack(r,ch,a,mul,accent){
    const charged=G.Instruments.charge(r,ch),reach=ch.range*r.stats.rangeMul*(charged?1.25:1);
    const struck=perform(r,ch,0,a,(charged?1.65:1)*ch.dmg*r.stats.dmgMul*mul*(accent?1.42:1),P,0,reach);
    G.Instruments.attack(r,ch,struck,accent);
    if(melee.includes(ch.types[0])){
      const life=Math.min(.24,P.atkDuration||.24);
      r.tower.casts.push({sweep:true,areas:[],a,life,time:life,rank:ch.rank,ink:ch.color,x:P.x,y:P.y,
        reach:reach*(ch.rank===3?.8:1),beat:P.beat||1});
      if(struck){
        G.fx.addShake(accent?2:1);
        G.fx.hitStop=Math.max(G.fx.hitStop,Math.min(r.weaponCd*.12,accent?.042:.016));
      }
    }else if(accent)F.burst(P.x,P.y-10,ch.color,7,62);
  }
  function aim(r){
    const v=r.aimWorld(),a=G.angleTo(P.x,P.y,v.x,v.y),d=Math.min(154,Math.hypot(v.x-P.x,v.y-P.y));
    return {x:P.x+Math.cos(a)*d,y:P.y+Math.sin(a)*d,a};
  }
  function skill(r,power){
    const ch=r.char(),t=aim(r);
    P.face(t.x-P.x,t.y-P.y);
    G.Instruments.onCast(r,ch,1,t);
    perform(r,ch,1,t.a,power*2.35,t);
  }
  function stage(r,c){
    const ch=G.CHARS[c.performer];
    return perform(r,ch,2,c.angle,c.damage,c,c.beat);
  }
  function ultimate(r){
    if(r.tower.ultimate)return false;
    const ch=r.char(),t=aim(r);
    G.Instruments.onCast(r,ch,3,t);
    r.musicScene.energy=0;
    r.tower.ultimate={ch,t,timer:0,k:0,left:3,power:ch.dmg*r.stats.dmgMul*4.8};
    r.toastMsg(ch.moves[3],ch.color);G.Acts.animate(t.a,3,.45,true);
    tick(r,0);return true;
  }
  function tick(r,dt){
    const t=r.tower;
    G.Instruments.tick(r,dt);G.Armory.tick(r,dt);
    if(t.casts.length)t.casts=t.casts.filter(v=>(v.time-=dt)>0);
    const u=t.ultimate;
    if(!u||(u.timer-=dt)>0)return;
    t.gear.lastPulse=u.left===1;
    perform(r,u.ch,3,u.t.a,u.power,u.t,u.k++);
    F.burst(P.x,P.y-12,u.ch.color,18,144);G.fx.addShake(1.8);
    u.timer=.32;
    if(--u.left<=0)t.ultimate=null;
  }
  G.TowerCombat={armedAreas,second,mob,volley,boss,think,warnings,directions,stagePreview,attack,skill,stage,ultimate,tick,labels};
})();
