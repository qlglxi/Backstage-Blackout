// 一次解锁的演奏机制。每局独立注册，只分发玩家已取得的卡。
(function () {
  'use strict';
  const G = window.G, P = G.Player, Z = G.Zombies, B = G.Bullets, W = G.World, F = G.Fx2;
  const tau = Math.PI * 2, mint = '#81f5d3', gold = '#ffe393', rose = '#ff9bc7';
  const point = o => ({ x:o.x, y:o.y });
  const step = (o,a,d) => ({ x:o.x+Math.cos(a)*d, y:o.y+Math.sin(a)*d });
  const gap = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  const angle = (a,b) => Math.atan2(b.y-a.y,b.x-a.x);
  const clear = (a,b) => W.lineClear(a.x,a.y,b.x,b.y);
  const aim = r => angle(P,r.aimWorld());
  const missing = r => Math.max(0,r.stats.hpMax-r.hp);
  const count = (s,n) => ++s.n % n === 0;
  const heal = (r,n) => { if(r.hp>0) r.hp = Math.min(r.stats.hpMax,r.hp+n); };
  const ward = (r,n) => { if(r.shield<240) r.shield = Math.min(240,r.shield+n); };
  const refund = (r,key,n) => { r[key] = Math.max(0,r[key]-n); };
  const armor = (r,t) => { P.hurtCd = Math.max(P.hurtCd,t); };
  const fx = (o,d,color=mint) => F.arc(o.x,o.y,0,d,tau,color,0.29,1);
  const foes = (o,d) => Z.list.filter(z => !z.dead && gap(o,z)<=d && clear(o,z));
  const nearest = (o=P,d=260,except=null) => foes(o,d).filter(z=>z!==except).sort((a,b)=>gap(a,o)-gap(b,o))[0];
  const slow = (z,t,f=0.5) => { z.slow=Math.max(z.slow,f); z.slowT=Math.max(z.slowT,t); };
  const fire = (z,t) => { z.burnT=Math.max(z.burnT,t); };
  const stun = (z,t) => { if(!z.isBoss) z.stunT=Math.max(z.stunT,t); };
  const push = (o,z,d) => {
    if(z.isBoss || z.dead) return;
    const a=angle(o,z), steps=Math.ceil(Math.abs(d)/5);
    for(let i=0;i<steps;i++) W.moveCircle(z,Math.cos(a)*d/steps,Math.sin(a)*d/steps,z.r*0.7);
  };
  function damage(r,z,n) {
    if(z && !z.dead && !r.ended) Z.damage(z,n*r.stats.dmgMul,r,false,'riff');
  }
  function pulse(r,o,d,n,apply) {
    fx(o,d,n?rose:mint);
    for(const z of foes(o,d)) {
      if(apply) apply(z);
      if(n) damage(r,z,n);
    }
  }
  function shot(r,o,a,n,pierce=0,speed=350) {
    if(B.list.length>=320) return;
    return B.spawn(o.x,o.y-10,Math.cos(a)*speed,Math.sin(a)*speed,n*r.stats.dmgMul,
      {kind:'riff',sprite:'__noteSakiko',pierce,life:1.35,r:5});
  }
  function fan(r,o,a,k,spread,n,pierce=0) {
    for(let i=0;i<k;i++) shot(r,o,a+(i-(k-1)/2)*spread,n,pierce);
  }
  function ring(r,o,k,n,a=0) { fan(r,o,a,k,tau/k,n); }
  function snipe(r,o,z,n) {
    if(z) shot(r,o,angle(o,{x:z.x,y:z.y-z.size*0.3+10}),n,1,480);
  }
  function erase(o,d,reflect=false) {
    let n=0;
    for(const b of B.list) if(!b.friendly && b.life>0 && gap(o,b)<=d) {
      n++;
      if(reflect) {
        b.friendly=true; b.kind='riff'; b.sprite='__noteSakiko'; b.vx*=-1; b.vy*=-1; b.life=1;
      } else b.life=0;
    }
    if(n) fx(o,d,gold);
    return n;
  }
  function vacuum(o,d,items=G.Pickups.orbs) {
    for(const b of items) if(gap(o,b)<d) { b.x=P.x; b.y=P.y; }
  }
  function ready(r,s,t) {
    if(s.next>r.time) return false;
    s.next=r.time+t; return true;
  }
  function later(r,t,fn) {
    const jobs=r.riffs.jobs;
    if(jobs.length<128) jobs.push({at:r.time+t,fn});
  }
  function buff(r,key,multiplier,seconds) {
    const b=r.riffs.buffs;
    const id=key+':'+multiplier;
    b[id]={key,multiplier,end:r.time+seconds};
  }
  function factor(r,key,inspect=false) {
    if(!r.riffs) return 1;
    let v=1;
    for(const id in r.riffs.buffs) {
      const b=r.riffs.buffs[id];
      if(b.end<=r.time) { if(!inspect) delete r.riffs.buffs[id]; }
      else if(b.key===key) v*=b.multiplier;
    }
    return G.clamp(v,0.35,2.8);
  }
  function emit(r,type,e) {
    const bank=r.riffs;
    if(!bank || r.ended) return e;
    if(type==='beat' && e.track) {
      const z=nearest(e,240);
      if(z) {
        const target=step(e,angle(e,z),Math.min(gap(e,z),45));
        if(!W.blocked(target.x,target.y,5)) Object.assign(e,target);
      }
    }
    if(!bank.events[type]) return e;
    for(const slot of bank.events[type]) {
      if(r.ended) break;
      slot.act(r,e,slot);
    }
    return e;
  }
  function tick(r) {
    const bank=r.riffs;
    if(!bank) return;
    if(bank.jobs.length) {
      const pending=bank.jobs;
      bank.jobs=[];
      for(const job of pending) {
        if(r.ended) return;
        if(job.at<=r.time) job.fn();
        else bank.jobs.push(job);
      }
    }
    if(r.phase==='wave' && !r.kasumiHold && r.time>=bank.tickAt) {
      bank.tickAt=r.time+0.099;
      emit(r,'tick',P);
    }
  }
  const labels={hit:'命中',kill:'击倒',attack:'普攻',slide:'滑步',perfect:'精准滑步',
    skill:'技能',stage:'演出技',beat:'演出技',swap:'换人',guard:'受击',hurt:'受击',
    orb:'拾取',coin:'金币',wave:'开场',clear:'清场',shop:'商店',tick:'节拍'};
  let event,icon;
  function group(type,symbol) { event=type; icon=symbol; }
  function card(id,name,rank,desc,act,mode='') {
    const type=event;
    const rarity=['common','rare','epic','legendary'][rank];
    const u={ id:'live_'+id, name, rarity, icon, desc, max:1, weight:[46,30,16,7][rank],
      event:type, theme:labels[type], mode, apply(r) {
        const bank=r.riffs || (r.riffs={events:{},jobs:[],buffs:{},tickAt:0});
        const slots=bank.events[type] || (bank.events[type]=[]);
        if(!slots.some(s=>s.id===u.id)) slots.push({id:u.id,act,n:0,next:0});
      }
    };
    G.UPGRADES.push(u);
  }
  G.Riffs={emit,tick,factor};


  // 直接命中。改写本次伤害，追加效果使用独立来源，避免回响互相触发。
  group('hit','crit');
  card('debut','初见强拍',0,'敌人满血时，首次直接命中伤害提高 65%。',(r,e)=>{if(e.z.hp>=e.z.hpMax)e.dmg*=1.65;});
  card('same','单曲循环',1,'连续命中同一目标，每击递增 6% 伤害，最多 36%。换目标重置。',(r,e,s)=>{
    s.n=s.last===e.z?Math.min(6,s.n+1):0; s.last=e.z; e.dmg*=1+s.n*0.06;
  });
  card('switch','跳曲',0,'直接命中目标与上一击不同时，本击额外造成 9 点伤害。',(r,e,s)=>{
    if(s.last&&s.last!==e.z)e.dmg+=9; s.last=e.z;
  },'crowd');
  card('point','贴麦',0,'距离目标越近增伤越多，贴身最高 38%，距离 80 以外无加成。',(r,e)=>{e.dmg*=1+0.38*Math.max(0,1-gap(P,e.z)/80);});
  card('far','远场拾音',0,'距离超过 95 时，每多 10 距离增加 2 点伤害，最多 36 点。',(r,e)=>{e.dmg+=2*G.clamp(Math.floor((gap(P,e.z)-95)/10),0,18);});
  card('solo','独唱席',1,'目标周围 90 内没有同伴时，直接伤害提高 32%。',(r,e)=>{if(foes(e.z,90).length===1)e.dmg*=1.32;});
  card('pack','合唱压力',1,'目标周围 80 内每多一名同伴，本击增加 5 点伤害，最多 30 点。',(r,e)=>{e.dmg+=5*G.clamp(foes(e.z,80).length-1,0,6);},'crowd');
  card('crack','拆解声墙',1,'直接命中永久削去目标 10 个百分点护甲。无甲时额外造成 5 点伤害。',(r,e)=>{if(e.z.armor>0)e.z.armor=Math.max(0,e.z.armor-0.1);else e.dmg+=5;});
  card('fuse','引线收束',1,'直接命中燃烧目标时，消耗剩余燃烧，每秒折算 28 点伤害。',(r,e)=>{if(e.z.burnT>0){e.dmg+=28*e.z.burnT;e.z.burnT=0;}});
  card('tempoLock','降速采样',1,'按目标当前减速比例缩短滑步冷却，每击最多返还 0.25 秒。',(r,e)=>refund(P,'slideCd',0.32*e.z.slow));
  card('critical','暴击存档',1,'把暴击伤害的 35% 存到下一次非暴击，最多存 90 点。',(r,e,s)=>{
    if(e.crit)s.n=Math.min(90,s.n+e.dmg*0.35);else{e.dmg+=s.n;s.n=0;}
  });
  card('miss','迟来的强音',0,'连续 5 次直接命中未暴击，第 6 次非暴击伤害翻倍并重新计数。',(r,e,s)=>{if(e.crit)s.n=0;else if(count(s,6))e.dmg*=2;});
  card('blood','血线对拍',1,'自身生命比例低于目标时，吸取差值的 8 倍生命，冷却 1 秒。',(r,e,s)=>{
    const diff=e.z.hp/e.z.hpMax-r.hp/r.stats.hpMax;if(diff>0&&ready(r,s,1))heal(r,8*diff);
  });
  card('stutter','延时失真',2,'每第 4 次直接命中，0.45 秒后对原目标补奏本击 60% 的基础伤害。',(r,e,s)=>{
    if(count(s,4)){const n=e.dmg*0.6/r.stats.dmgMul;later(r,0.45,()=>damage(r,e.z,n));}
  });
  card('edge','墙面共振',0,'击中紧靠墙壁的敌人时，伤害提高 40%。',(r,e)=>{if(W.blocked(e.z.x,e.z.y,e.z.r+12))e.dmg*=1.4;});
  card('run','跑动切音',0,'以超过 120 的速度移动时，直接命中会让目标减速 35%，持续 0.65 秒。',(r,e)=>{if(Math.hypot(P.vx,P.vy)>120)slow(e.z,0.65,0.35);});
  card('echoMark','错拍标记',1,'每名敌人每受 3 次直接命中，额外损失 3% 最大生命，最多 55 点。',(r,e,s)=>{
    const m=s.map||(s.map=new WeakMap());const n=(m.get(e.z)||0)+1;m.set(e.z,n);
    if(n%3===0)e.dmg+=Math.min(55,e.z.hpMax*0.03);
  });
  card('anchor','定点压制',1,'原地直接命中 4 次，定住目标 1 秒。对 Boss 改为额外 40 点伤害。移动重置计数。',(r,e,s)=>{
    if(P.walking)s.n=0;else if(count(s,4)){if(e.z.isBoss)e.dmg+=40;else stun(e.z,1);}
  });
  card('parry','消音击',1,'暴击时清除目标周围 70 内的敌方弹体。',(r,e)=>{if(e.crit)erase(e.z,70);});
  card('over','溢出分轨',2,'致命一击溢出的伤害转给最近的另一名敌人，最多转移 100 点。',(r,e)=>{
    const overflow=e.dmg-e.z.hp;
    if(overflow>0){const z=nearest(e.z,160,e.z);if(z)later(r,0.05,()=>damage(r,z,Math.min(100,overflow)/r.stats.dmgMul));}
  },'crowd');
  card('tail','尾奏计时',1,'直接命中时，每剩 1 秒演出技冷却，额外造成 1.5 点伤害。',(r,e)=>{e.dmg+=Math.max(0,r.stageSkillCd)*1.5;});
  card('bassDrop','低频回拉',0,'直接命中距离 110 外的普通敌人时，把它拉近 24。',(r,e)=>{if(gap(P,e.z)>110)push(P,e.z,-24);},'crowd');

  group('kill','blast');
  card('chainRing','散场花火',1,'每击倒 4 人，从最后的落点向八方弹出 12 伤害音符。',(r,z,s)=>{if(count(s,4))ring(r,z,8,12);});
  card('pass','接力棒',0,'击倒敌人后，从原地向最近的同伴弹出 15 伤害穿透音符。',(r,z)=>snipe(r,z,nearest(z),15));
  card('remains','余热地板',1,'击倒燃烧中的敌人，原地在 0.6、1.2 秒后各烫伤附近敌人 16 点。',(r,z)=>{
    if(z.burnT>0){const p=point(z);for(const t of [0.6,1.2])later(r,t,()=>pulse(r,p,66,16));}
  });
  card('lock','冻结休止',1,'击倒减速目标时，定住其周围 75 内的普通敌人 0.7 秒。',(r,z)=>{if(z.slow>0)pulse(r,z,75,0,t=>stun(t,0.7));});
  card('rush','谢幕冲刺',0,'短时间连续击倒两人，获得 2 秒 28% 移速。间隔上限 1.5 秒。',(r,z,s)=>{if(r.time-s.last<1.5)buff(r,'speed',1.28,2);s.last=r.time;});
  card('tri','三色应援',0,'击倒奖励依次循环：回复 3 生命、补 4 护盾、减 0.8 秒技能冷却。',(r,z,s)=>{
    const i=s.n++%3;if(i===0)heal(r,3);else if(i===1)ward(r,4);else refund(r,'skillCd',0.8);
  });
  card('foothold','近身回弹',0,'贴身 50 内击倒敌人时，将身边的普通敌人推开 38。',(r,z)=>{if(gap(P,z)<50)pulse(r,P,85,0,t=>push(P,t,38));});
  card('distant','远席返礼',0,'击倒距离 130 外的敌人时，把其落点附近的经验球吸到身边。',(r,z)=>{if(gap(P,z)>130){const p=point(z);later(r,0.05,()=>vacuum(p,85));}});
  card('mentor','领唱交接',2,'击倒精英或 Boss 后，永久增加本局 6 点生命上限并恢复 12 点。',(r,z)=>{if(z.isBoss||z.elite){r.stats.hpMax+=6;heal(r,12);}});
  card('break','破局',1,'击倒敌人时若仍被 4 人以上包围，获得 0.45 秒保护。冷却 4 秒。',(r,z,s)=>{if(foes(P,96).length>=4&&ready(r,s,4))armor(r,0.45);});
  card('mirror','隔拍翻弹',1,'击倒敌人时，反弹它身边 60 内的敌方弹体。',(r,z)=>erase(z,60,true));
  card('prize','压轴赏金',1,'每击倒 10 人，直接获得当前波数加 12 的金币。',(r,z,s)=>{if(count(s,10))r.gainCoin(r.wave+12);},'normal');
  card('fill','满座',0,'满生命时击倒目标，将其经验值的 25% 转成护盾，单次最多 8 点。',(r,z)=>{if(!missing(r))ward(r,Math.min(8,z.xp*0.25));});
  card('combo','五连拍',1,'2 秒内连续击倒 5 人，立即刷新换人并清除身边敌弹。',(r,z,s)=>{
    if(!s.n||r.time-s.start>2){s.start=r.time;s.n=0;}
    if(count(s,5)){s.n=0;r.swapCd=0;erase(P,145);}
  });
  card('upbeat','追拍',0,'在技能动作中击倒敌人，演出技冷却减少 1.2 秒。',(r)=>{if(P.skillT>0)refund(r,'stageSkillCd',1.2);});
  card('pick','拾遗',0,'击倒后每隔 5 秒在落点额外掉落一颗价值 10 的经验球。',(r,z,s)=>{if(ready(r,s,5))G.Pickups.spawnOrb(z.x,z.y,10);});
  card('debt','乐手互助',1,'血量低于一半时，击倒目标回复其最大生命的 4%，上限 12。',(r,z)=>{if(missing(r)>r.hp)heal(r,Math.min(12,z.hpMax*0.04));});
  card('replay','复调采样',1,'连续击倒同种敌人时，下一次普攻伤害提高 60%。',(r,z,s)=>{if(s.idLast===z.def.id)r.nextHitMul=Math.max(r.nextHitMul,1.6);s.idLast=z.def.id;});
  card('cross','交叉舞台',1,'每隔 3 次击倒，在玩家和落点中间释放十字穿透音符，每枚 24 伤害。',(r,z,s)=>{if(count(s,3))fan(r,{x:(z.x+P.x)/2,y:(z.y+P.y)/2},Math.PI/4,4,Math.PI/2,24,2);});
  card('silence','清台礼',2,'击倒场上最后一个敌人时，按剩余技能冷却每秒回复 2 生命。',(r)=>{if(!Z.list.some(z=>!z.dead))heal(r,Math.max(0,r.skillCd)*2);});


  group('attack','multi');
  card('back','背面音箱',0,'每次普攻向背后补一枚 11 伤害音符。',(r,e)=>shot(r,P,e.a+Math.PI,11));
  card('twin','左右声道',1,'普攻交替从左右两侧平行射出 14 伤害穿透音符。',(r,e,s)=>{
    const from=step(P,e.a+(++s.n%2?1:-1)*Math.PI/2,22);
    if(clear(P,from))shot(r,from,e.a,14,1);
  });
  card('crescendo','渐强练习',1,'普攻按四拍循环，伤害依次为 90%、100%、120%、160%。',(r,e,s)=>{e.mul*=[0.9,1,1.2,1.6][s.n++%4];});
  card('hold','休拍蓄力',0,'停止普攻 1.6 秒后，下一次普攻伤害提高 90%。',(r,e,s)=>{if(r.time-s.last>=1.6)e.mul*=1.9;s.last=r.time;});
  card('roulette','转盘唱片',0,'每次普攻向顺时针旋转 45° 的方向弹出一枚 22 伤害音符。',(r,e,s)=>shot(r,P,++s.n*tau/8,22));
  card('triplet','三连拨',1,'每次普攻后在 0.12 秒和 0.24 秒沿原方向各补一枚 7 伤害音符。',(r,e)=>{
    for(const t of [0.12,0.24])later(r,t,()=>shot(r,P,e.a,7));
  });
  card('recoil','后撤奏法',0,'普攻时若正面 50 内有敌人，自动向后退 14。冷却 0.8 秒。',(r,e,s)=>{
    if(foes(P,50).some(z=>Math.cos(angle(P,z)-e.a)>0)&&ready(r,s,0.8))
      for(let i=0;i<3;i++)W.moveCircle(P,-Math.cos(e.a)*14/3,-Math.sin(e.a)*14/3,P.r);
  });
  card('fork','分叉调音',1,'第 3 次普攻发出扇形五音，每枚 16 伤害。',(r,e,s)=>{if(count(s,3))fan(r,P,e.a,5,0.23,16);});
  card('target','准星爆点',2,'每第 5 次普攻在准星处标记半径 52 的区域，0.4 秒后造成 52 伤害。',(r,e,s)=>{
    if(count(s,5)){const p=r.aimWorld();fx(p,52,gold);later(r,0.4,()=>pulse(r,p,52,52));}
  });
  card('spend','带电拨片',1,'普攻时若护盾达到 25，消耗 3 点护盾令本击增伤 55%。',(r,e)=>{if(r.shield>=25){r.shield-=3;e.mul*=1.55;}});
  card('offbeat','反拍',0,'每第 4 次普攻后，可立刻衔接一次快速普攻，间隔仅为平时的 30%。',(r,e,s)=>{if(count(s,4))r.weaponCd*=0.3;});
  card('soloist','一心二用',1,'技能和演出技同时冷却时，普攻间隔缩短 22%。',r=>{if(r.skillCd>0&&r.stageSkillCd>0)r.weaponCd*=0.78;});
  card('reverse','反向切分',1,'相邻两次普攻转向超过 120°，对身边敌人造成 18 伤害。',(r,e,s)=>{
    if(Math.cos(e.a-s.last)<-0.5)pulse(r,P,95,18);s.last=e.a;
  });
  card('bass','重拍停顿',0,'每第 6 次普攻造成三倍伤害，但这次攻击后的间隔延长 50%。',(r,e,s)=>{if(count(s,6)){e.mul*=3;r.weaponCd*=1.5;}});
  card('air','留白',0,'普攻时周围 100 内没有敌人，就缩短 0.25 秒换人冷却。',r=>{if(!foes(P,100).length)refund(r,'swapCd',0.25);});
  card('greed','票根加码',1,'每第 5 次普攻最多花费 6 金币，每枚提高本击 25% 伤害。',(r,e,s)=>{
    if(count(s,5)){const n=Math.min(6,r.coins);r.coins-=n;e.mul*=1+0.25*n;}
  },'normal');
  card('support','补位',0,'普攻朝向与最近敌人相反时，自动朝它补一枚 16 伤害音符。',(r,e)=>{
    const z=nearest();if(z&&Math.cos(angle(P,z)-e.a)<0)snipe(r,P,z,16);
  });
  card('pinch','夹奏',1,'每第 3 次普攻从前方 100 距离向自己反向弹回一枚 32 伤害穿透音符。',(r,e,s)=>{
    const p=step(P,e.a,100);if(count(s,3)&&clear(P,p))shot(r,p,e.a+Math.PI,32,4);
  });
  card('choke','截音',0,'普攻抹去前方 65 内第一枚敌弹，每抹去一枚，本击增伤 35%。',(r,e)=>{
    const b=B.list.find(b=>!b.friendly&&b.life>0&&gap(P,b)<65&&Math.cos(angle(P,b)-e.a)>0.5);
    if(b){b.life=0;e.mul*=1.35;}
  });
  card('stamp','定点录制',2,'每 6 次普攻将第一次的方向和位置录下，在第六次从原位发出三枚 30 伤害穿透音符。',(r,e,s)=>{
    if(!s.n){s.from=point(P);s.angle=e.a;}
    if(count(s,6)){fan(r,s.from,s.angle,3,0.15,30,2);s.n=0;}
  });

  group('slide','boot');
  card('trail','滑步火痕',1,'滑步时在起点与途中各点燃半径 36 内的敌人 1.6 秒。',(r,e)=>{
    pulse(r,e,36,0,z=>fire(z,1.6));later(r,0.09,()=>pulse(r,P,36,0,z=>fire(z,1.6)));
  });
  card('after','残像齐奏',1,'滑步起点在 0.5 秒后向你当前的位置发出一枚 50 伤害穿透音符。',(r,e)=>later(r,0.5,()=>shot(r,e,angle(e,P),50,6)));
  card('vault','飞身拨弦',0,'沿滑步方向提前发射 26 伤害的高速音符，穿透 3 人。',(r,e)=>shot(r,e,e.a,26,3,570));
  card('wings','双翼滑音',0,'滑步结束时，向滑行方向两侧各发射三枚 14 伤害音符。',(r,e)=>later(r,0.2,()=>{
    for(const side of [-1,1])fan(r,P,e.a+side*Math.PI/2,3,0.26,14);
  }));
  card('snare','落地闷音',1,'滑步结束时，定住周围 55 内的非 Boss 敌人 0.85 秒。',r=>later(r,0.2,()=>pulse(r,P,55,0,z=>stun(z,0.85))),'crowd');
  card('clutch','贴墙折返',1,'滑步位移不足 36 时，结束后返还 70% 剩余滑步冷却。',(r,e)=>later(r,0.2,()=>{if(gap(P,e)<36)P.slideCd*=0.3;}));
  card('retrieve','掠过舞台',0,'滑步结束时吸取起点和终点周围 85 内的经验球。',(r,e)=>later(r,0.2,()=>{vacuum(e,85);vacuum(P,85);}),'crowd');
  card('push','起步推浪',0,'起步将 65 内的普通敌人推开，推力随距离增大。',(r,e)=>pulse(r,e,65,0,z=>push(e,z,gap(e,z)*0.8)),'crowd');
  card('stepPower','滑步重弹',0,'开始滑步时结束当前普攻间隔，下一击至少造成 1.5 倍伤害。',r=>{r.weaponCd=0;r.nextHitMul=Math.max(1.5,r.nextHitMul);});
  card('unison','滑行协作',0,'换人冷却时滑步，使剩余换人时间减半。',r=>{if(r.swapCd>0)r.swapCd*=0.5;});
  card('slideFail','错位保护',1,'滑步未触发精准时，获得 1 秒 35% 减伤。',r=>later(r,0.21,()=>{if(!P.slideRewarded)buff(r,'guard',0.65,1);}));
  card('slideChain','三步变奏',2,'每第三次滑步可在结束后立即再滑一次。',(r,e,s)=>{if(count(s,3))later(r,0.21,()=>{P.slideCd=0;});});
  card('crossfire','穿人回旋',1,'滑步结束时，对滑行路径宽 36 内的敌人造成 32 伤害。',(r,e)=>later(r,0.2,()=>{
    const len=gap(e,P);if(!len)return;
    for(const z of foes(e,len+18)){
      const t=G.clamp(((z.x-e.x)*(P.x-e.x)+(z.y-e.y)*(P.y-e.y))/(len*len),0,1);
      if(gap(z,step(e,angle(e,P),t*len))<=18)damage(r,z,32);
    }
  }));
  card('wind','顺风尾音',0,'滑步结束后，若前方 70 内没有敌人，获得 1.5 秒 24% 移速。',(r,e)=>later(r,0.2,()=>{
    if(!foes(P,70).some(z=>Math.cos(angle(P,z)-e.a)>0))buff(r,'speed',1.24,1.5);
  }));
  card('drift','反向漂移',1,'与上次滑步方向相反时，反弹终点 90 内的敌弹。',(r,e,s)=>{
    if(Math.cos(e.a-s.last)<-0.6)later(r,0.2,()=>erase(P,90,true));s.last=e.a;
  });
  card('carry','护幕折现',1,'滑步时若生命不足一半，消耗最多 12 点护盾，等量回复生命。',r=>{
    if(missing(r)>r.hp){const n=Math.min(12,r.shield);r.shield-=n;heal(r,n);}
  });
  card('chase','追光突入',1,'滑步终点比起点更接近 Boss 时，获得 2 秒 35% 直接增伤。',(r,e)=>later(r,0.2,()=>{
    const z=r.bossAlive;if(z&&gap(P,z)<gap(e,z))buff(r,'power',1.35,2);
  }));
  card('safety','紧急换挡',2,'生命低于 25% 时滑步，获得 1 秒保护并补 20 护盾，冷却 15 秒。',(r,e,s)=>{
    if(r.hp<r.stats.hpMax*0.25&&ready(r,s,15)){armor(r,1);ward(r,20);}
  });

  group('perfect','star');
  card('counter','精准回敬',1,'精准滑步后，向最近目标齐射 3 枚 35 伤害音符。',r=>{const z=nearest();if(z)fan(r,P,angle(P,z),3,0.12,35);});
  card('riposte','反客为主',2,'精准滑步时将 165 范围内的全部敌弹原路反弹。',()=>erase(P,165,true));
  card('freeze','一拍静止',1,'精准滑步使 125 内的非 Boss 敌人停下 1.4 秒，并减速 Boss 65%。',r=>pulse(r,P,125,0,z=>z.isBoss?slow(z,1.4,0.65):stun(z,1.4)));
  card('clapback','返还掌声',0,'精准滑步时回复已损失生命的 18%。',r=>heal(r,missing(r)*0.18));
  card('duo','无缝接棒',0,'精准滑步后可立即换人。若换人已就绪，改为补 14 护盾。',r=>{if(r.swapCd>0)r.swapCd=0;else ward(r,14);});
  card('volley','紧密连奏',1,'精准滑步后 2 秒内普攻间隔缩短 40%。',r=>buff(r,'tempo',0.6,2));
  card('vaultRing','双环回声',1,'精准滑步在原地和 0.6 秒后的新位置分别发出一圈错开的 8 枚音符，每枚 18 伤害。',r=>{ring(r,P,8,18);later(r,0.6,()=>ring(r,P,8,18,tau/16));});
  card('perfectMax','闪耀里程',2,'每累计 3 次精准滑步，本局提升 10 点最大生命并回满新增部分。',(r,e,s)=>{if(count(s,3)){r.stats.hpMax+=10;heal(r,10);}});
  card('focus','独奏打断',1,'精准滑步时，若 Boss 在 220 内，对其造成 120 基础伤害。',r=>{
    const z=r.bossAlive;if(z&&gap(P,z)<220&&clear(P,z))damage(r,z,120);
  });
  card('pluck','碎拍回收',1,'精准滑步时，每个 95 内的敌人返还 0.35 秒滑步冷却，最多 1.4 秒。',()=>refund(P,'slideCd',Math.min(4,foes(P,95).length)*0.35));
  card('restock','彩排奖励',0,'精准滑步额外掉落 3 个经验球，每个 5 点。',()=>{for(let i=0;i<3;i++)G.Pickups.spawnOrb(P.x,P.y,5);},'crowd');
  card('twice','双重保险',2,'两次精准滑步后获得 1 次复活，每局仅限一次。',(r,e,s)=>{if(++s.n===2)r.revivesLeft++;});


  // Q 技能。延迟演奏记录施放时的位置，角色移动不会把地面效果带走。
  group('skill','pulse');
  card('tunnel','过门长音',0,'施放技能后沿准星发出一枚 75 伤害的长音，最多穿透 8 人。',r=>shot(r,P,aim(r),75,8,560));
  card('splitMix','双轨混音',1,'技能在准星两侧各架设一个声源，交叉射出三枚 22 伤害音符。',r=>{
    const a=aim(r), focus=step(P,a,110);
    for(const side of [-1,1]){
      const o=step(P,a+side*tau/4,48);
      if(clear(P,o))fan(r,o,angle(o,focus),3,0.18,22,2);
    }
  });
  card('reverseHall','回廊反响',1,'技能施放 1 秒后，若已离开起点 65 距离，在起点炸响 85 伤害音波。',r=>{
    const o=point(P);fx(o,65,gold);later(r,1,()=>{if(gap(P,o)>=65)pulse(r,o,100,85);});
  });
  card('gainStage','拾音增益',0,'技能每清除一枚身边 120 内的敌弹，返还 0.6 秒技能冷却，最多 3 秒。',r=>refund(r,'skillCd',Math.min(5,erase(P,120))*0.6));
  card('equalize','双轨均衡',1,'释放技能时，若演出技冷却更长，将两者的剩余冷却拉平为平均值。',r=>{
    if(r.stageSkillCd>r.skillCd)r.skillCd=r.stageSkillCd=(r.stageSkillCd+r.skillCd)/2;
  });
  card('fourCorner','四角监听',1,'施放技能时，在身边四角各留下一个小爆点，0.55 秒后造成 50 点范围伤害。',r=>{
    for(let i=0;i<4;i++){
      const o=step(P,tau*(i+0.5)/4,82);
      if(clear(P,o)){fx(o,48,gold);later(r,0.55,()=>pulse(r,o,48,50));}
    }
  });
  card('thaw','冰面点火',1,'施放技能时，点燃 180 内已减速的敌人 2.4 秒，其他目标减速 40% 持续 2 秒。',r=>pulse(r,P,180,0,z=>z.slow?fire(z,2.4):slow(z,2,0.4)));
  card('bridge','桥段抢拍',0,'滑步过程中施放技能，立刻结束滑步冷却并将本次技能冷却缩短 20%。',r=>{
    if(P.slideT>0){P.slideCd=0;r.skillCd*=0.8;}
  });
  card('room','空场试唱',0,'施放技能后若 150 内没有敌人，返还一半技能冷却。',r=>{if(!foes(P,150).length)r.skillCd*=0.5;});
  card('spreadLead','分声领唱',1,'施放技能后依次点名生命最高的三名敌人，各受 36 点伤害，间隔 0.2 秒。',r=>{
    foes(P,240).sort((a,b)=>b.hp-a.hp).slice(0,3).forEach((z,i)=>later(r,0.2*(i+1),()=>damage(r,z,36)));
  });
  card('coda','终止式',2,'技能收尾时，斩退 125 内生命不足 20% 的普通敌人，Boss 改受 95 伤害。',r=>later(r,P.skillT,()=>{
    for(const z of foes(P,125))if(z.hp<z.hpMax*0.2){if(z.isBoss)damage(r,z,95);else Z.kill(z,r);}
  }));
  card('patchBay','应急接线',1,'施放技能时护盾为零，则按已损失生命的 25% 补盾，至少补 6 点。',r=>{if(r.shield<=0)ward(r,Math.max(6,missing(r)*0.25));});
  card('bodyDouble','双人分镜',2,'爱音放技能时追加祥子的十向音符，祥子放技能时追加爱音的近身击退波。',r=>{
    if(r.charId==='anon')ring(r,P,10,24);else pulse(r,P,95,42,z=>push(P,z,35));
  });
  card('giftWrap','隔空收票',0,'技能吸回全场金币，每枚同时回复 1 点生命，最多回复 18 点。',r=>{
    heal(r,Math.min(18,G.Pickups.coins.length));vacuum(P,Infinity,G.Pickups.coins);
  },'normal');
  card('holdNote','长音保护',1,'技能期间若站着不动，动作结束时补 18 护盾，移动超过 12 距离则改为缩短 1 秒换人冷却。',r=>{
    const o=point(P);later(r,P.skillT,()=>gap(P,o)<=12?ward(r,18):refund(r,'swapCd',1));
  });
  card('redline','红线独奏',2,'技能施放后 2 秒内若生命未减少，下一次普攻至少造成三倍伤害。',r=>{
    const hp=r.hp;later(r,2,()=>{if(r.hp>=hp)r.nextHitMul=Math.max(r.nextHitMul,3);});
  });
  card('gate','噪声门',0,'技能让附近 160 内准备远程攻击的敌人延迟 1.5 秒开火。',()=>{
    for(const z of foes(P,160))if(z.def.ai==='ranged')z.shotCd=Math.max(z.shotCd,1.5);
  },'crowd');
  card('trio','三段渐进',1,'每次技能依次切换三种效果：推开身边敌人、射出一圈音符、获得 24 护盾。',(r,e,s)=>{
    const i=s.n++%3;
    if(i===0)pulse(r,P,130,20,z=>push(P,z,42));else if(i===1)ring(r,P,12,18);else ward(r,24);
  });
  card('breakdown','间奏拆拍',1,'施放技能时，若演出技仍在演奏，使剩余每拍伤害提高 45% 并立即奏出下一拍。',r=>{
    if(r.stageCast){r.stageCast.damage*=1.45;r.stageCast.after=0;}
  });
  card('night','夜场独奏',2,'奇数次技能追加三枚音符，偶数次反向复制场上普通友方音符，最多 16 枚。',(r,e,s)=>{
    if(count(s,2))for(const b of B.list.filter(b=>b.friendly&&b.life>0&&b.kind==='note').slice(0,16))
      shot(r,b,Math.atan2(-b.vy,-b.vx),b.dmg/r.stats.dmgMul,2);
    else fan(r,P,aim(r),3,0.18,20);
  });

  group('stage','star');
  card('speedMix','倍速排练',0,'E 演出技首拍立即生效，后续拍间隔缩短 30%。',(r,c)=>{c.after=0;c.interval*=0.7;});
  card('adlib','自由延拍',1,'若换人已就绪，E 演出技额外两拍，代价是换人进入 3 秒冷却。',(r,c)=>{if(r.swapCd<=0){c.remaining+=2;r.swapCd=3;}});
  card('soloStage','独奏聚焦',0,'发动 E 时若演奏范围内只有一个敌人，本次演出伤害提高 65%。',(r,c)=>{if(foes(c,c.range).length===1)c.damage*=1.65;});
  card('spot','追光移台',2,'施放 E 后，每拍的中心都会追随最近敌人移动，单拍最多移动 45。',(r,c)=>{c.track=true;});
  card('opening','清障开场',0,'E 开场时清除演奏范围内的敌弹，每枚让本次演奏范围增加 5，最多增加 40。',(r,c)=>{c.range+=5*Math.min(8,erase(c,c.range));});
  card('doubleRing','环场扩音',1,'爱音的 E 改为全圆，祥子的 E 范围扩大 50%，每拍伤害降低 12%。',(r,c)=>{
    if(c.direction){c.direction=false;c.arc=tau;}else c.range*=1.5;c.damage*=0.88;
  });
  card('overdrive','过载主扩',2,'E 消耗最多 25 点护盾，每点给每拍增加 1.5 基础伤害。',(r,c)=>{
    const n=Math.min(25,r.shield);r.shield-=n;c.damage+=1.5*n;
  });
  card('warmup','热场支援',0,'E 开场时给范围内每个敌人附加 1.5 秒燃烧，生命最低者额外受 40 点伤害。',(r,c)=>{
    const list=foes(c,c.range).sort((a,b)=>a.hp-b.hp);list.forEach(z=>fire(z,1.5));damage(r,list[0],40);
  });
  group('beat','note');
  card('ramp','层层递进',1,'E 从第二拍开始，每一拍比前一拍多 20% 伤害。',(r,c)=>{if(c.beat>1)c.damage*=1.2;});
  card('expand','舞台延伸',0,'E 每拍结束前扩大 14 距离，直到本次演奏结束。',(r,c)=>{c.range+=14;});
  card('spinStage','环绕声场',1,'E 每拍转向最近敌人并朝它发出一枚 30 伤害的穿透音符。',(r,c)=>{
    const z=nearest(c,c.range+75);if(z){c.angle=angle(c,z);snipe(r,c,z,30);}
  });
  card('clash','强弱对答',1,'E 的奇数拍牵引附近普通敌人，偶数拍推开并减速 1.2 秒。',(r,c)=>{
    for(const z of foes(c,c.range+20)){
      if(c.beat%2)push(c,z,-Math.min(28,gap(c,z)));else{push(c,z,20);slow(z,1.2);}
    }
  },'crowd');
  card('lastBar','终拍拆分',2,'E 最后一拍向八方发出穿透音符，伤害为当前每拍伤害的 80%。',(r,c)=>{
    if(!c.remaining)fan(r,c,c.angle,8,tau/8,c.damage*0.8/r.stats.dmgMul,2);
  });
  card('downBeat','第一拍重音',1,'E 首拍额外对范围内所有敌人造成其当前生命 8% 的伤害，单体上限 90。',(r,c)=>{
    if(c.beat===1)for(const z of foes(c,c.range))damage(r,z,Math.min(90,z.hp*0.08));
  });
  card('stay','驻场回馈',0,'每次 E 响起时，玩家在演出中心 45 内就补 4 护盾；在圈外则回复 2 生命。',(r,c)=>gap(P,c)<=45?ward(r,4):heal(r,2));
  card('bounce','空拍回收',0,'E 任一拍范围内没有敌人，返还 1.2 秒演出技冷却。',(r,c)=>{if(!foes(c,c.range).length)refund(r,'stageSkillCd',1.2);});
  card('transition','换手尾奏',2,'E 演奏期间换人，剩余每拍均以新角色为中心额外释放 35 伤害音波。',(r,c)=>{if(r.charId!==c.performer)pulse(r,P,80,35);});
  card('trailMix','残响延伸',1,'E 终拍后留下半径 70 的残响，接下来 2 秒内每半秒造成 12 点伤害。',(r,c)=>{
    if(!c.remaining){const o=point(c);for(let i=1;i<=4;i++)later(r,i*0.5,()=>pulse(r,o,70,12));}
  });

  group('swap','swap');
  card('reunion','双人握手',0,'换回爱音时将当前护盾的 20% 复制为治疗；换到祥子则按已损生命的 15% 补盾。',(r,id)=>{
    if(id==='anon')heal(r,r.shield*0.2);else ward(r,missing(r)*0.15);
  });
  card('rotate','轮唱对位',1,'换人时交换技能与演出技的剩余冷却，交换后技能冷却最多 6 秒。',r=>{
    const t=r.skillCd;r.skillCd=G.clamp(r.stageSkillCd,0,6);r.stageSkillCd=Math.max(0,t);
  });
  card('swapStrike','接棒首击',0,'换人后立即可以普攻；前方 90 内有敌人时，第一击至少造成 1.8 倍伤害。',r=>{
    r.weaponCd=0;if(foes(P,90).some(z=>Math.cos(aim(r)-angle(P,z))>0))r.nextHitMul=Math.max(r.nextHitMul,1.8);
  });
  card('chordGate','节拍传递',1,'换人时每有一枚友方音符在场，缩短 0.25 秒换人冷却，最多缩短 3 秒。',r=>{
    refund(r,'swapCd',Math.min(12,B.list.filter(b=>b.friendly&&b.life>0).length)*0.25);
  });
  card('magnetSwap','双向磁场',0,'换到爱音吸来全部经验球，换到祥子吸来全部金币。',(r,id)=>vacuum(P,Infinity,id==='anon'?G.Pickups.orbs:G.Pickups.coins),'normal');
  card('colormix','双色聚光',1,'换到爱音让 135 内的敌人燃烧 2 秒，换到祥子则让燃烧目标定身 1 秒，其余减速。',(r,id)=>{
    pulse(r,P,135,0,z=>id==='anon'?fire(z,2):z.burnT&&!z.isBoss?stun(z,1):slow(z,2));
  });
  card('fade','淡入淡出',0,'换人时若没有护盾则短暂无敌 0.65 秒，否则获得 2 秒 25% 减伤。',r=>{if(!r.shield)armor(r,0.65);else buff(r,'guard',0.75,2);});
  card('battery','踏板充电',1,'换人时若滑步处于冷却，立即刷新；否则下一次换人提前 2 秒。',r=>{if(P.slideCd>0)P.slideCd=0;else refund(r,'swapCd',2);});
  card('partner','场外伴奏',2,'每次换人让退场角色从交接点向最近敌人补奏 4 次，每次 26 点，间隔 0.4 秒。',r=>{
    const o=point(P);for(let i=1;i<=4;i++)later(r,i*0.4,()=>snipe(r,o,nearest(o),26));
  });
  card('handover','沿途回放',1,'换人时从上一次交接点射出面向自己的五枚穿透音符，首轮从身边射出。',(r,id,s)=>{
    const p=s.from||P;fan(r,p,s.from?angle(p,P):aim(r),5,0.12,24,3);s.from=point(P);
  });
  card('sync','交替八拍',1,'每次换人开启 2 秒狂热，爱音加速普攻 30%，祥子直接伤害提高 35%。',(r,id)=>{
    if(id==='anon')buff(r,'tempo',0.7,2);else buff(r,'power',1.35,2);
  });
  card('bassReturn','低音返场',0,'换人时按附近 100 内最重目标的半径获得等量护盾。',r=>ward(r,Math.max(0,...foes(P,100).map(z=>z.r))));
  card('deflect','切场截流',2,'换人时截获身边 130 内敌弹，将每一枚转成射向最近敌人的 26 伤害音符。',r=>{
    const n=erase(P,130);for(let i=0;i<n;i++)snipe(r,P,nearest(),26);
  });
  card('click','节拍指挥',1,'切换角色时，若技能已就绪，下一秒内按四个正交方向依次发出三音和弦。',r=>{
    if(r.skillCd<=0){const a=aim(r);for(let i=0;i<4;i++)later(r,0.25*i,()=>fan(r,P,a+tau*i/4,3,0.15,18));}
  });
  card('pit','替补席',2,'换人时记录生命，下次换人若低于记录，返还差额的一半。',(r,id,s)=>{
    if(r.hp<s.last)heal(r,(s.last-r.hp)/2);s.last=r.hp;
  });
  card('tag','交换标记',1,'换人锁定最近敌人，下次换人时若它仍在场，追加 160 点伤害。',(r,id,s)=>{
    if(s.last&&Z.list.includes(s.last))damage(r,s.last,160);s.last=nearest();
  });
  card('fastLane','加急登场',0,'生命不足 35% 时换人，移速提高 45% 持续 3 秒，并清除贴身敌弹。',r=>{
    if(r.hp<r.stats.hpMax*0.35){buff(r,'speed',1.45,3);erase(P,55);}
  });
  card('swapCrescendo','接力终章',2,'每第四次换人，向外释放三次渐扩音波，半径从 90 增至 270，每次 32 伤害。',(r,id,s)=>{
    if(count(s,4)){const o=point(P);for(let i=1;i<=3;i++)later(r,0.25*i,()=>pulse(r,o,i*90,32));}
  });


  // 护盾结算前可以改变本次伤害；结算后只读取实际扣血和挡伤。
  group('guard','shield');
  card('limit','峰值限幅',2,'单次伤害超过最大生命 18% 的部分只承受四分之一。',(r,e)=>{
    const limit=r.stats.hpMax*0.18;e.dmg-=Math.max(0,e.dmg-limit)*0.75;
  });
  card('earplug','隔音耳塞',0,'小于 15 点的伤害固定减少 4，最低降到 1。',(r,e)=>{if(e.dmg>1&&e.dmg<15)e.dmg=Math.max(1,e.dmg-4);});
  card('interval','留白保护',1,'上次受击后超过 6 秒，下一击减伤 55%。首次受击也生效。',(r,e,s)=>{
    if(s.last===undefined||r.time-s.last>6)e.dmg*=0.45;s.last=r.time;
  });
  card('strongBeat','强拍护身',0,'每第 4 次受到攻击时完全挡住本次伤害。',(r,e,s)=>{if(count(s,4))e.dmg=0;});
  card('rescue','最后一格',2,'本局第一次致命伤改为保留 1 点生命，并获得 1.5 秒保护。',(r,e,s)=>{
    if(!s.n&&e.dmg>=r.hp+r.shield){s.n++;e.dmg=Math.max(0,r.hp+r.shield-1);armor(r,1.5);}
  });
  card('cash','押金抵扣',1,'生命低于 40% 时，每次受击最多花 8 金币抵消等量伤害。',(r,e)=>{
    if(r.hp<r.stats.hpMax*0.4){const n=Math.min(8,r.coins,Math.floor(e.dmg));r.coins-=n;e.dmg-=n;}
  },'normal');
  card('bodyguard','人墙掩护',1,'身边 90 内每有一名敌人，减伤 6%，最多 36%。',(r,e)=>{e.dmg*=1-Math.min(6,foes(P,90).length)*0.06;});
  card('mute','静音排练',1,'未在普攻或施放技能时，受击减伤 28%。',(r,e)=>{if(P.atkT<=0&&P.skillT<=0&&!r.stageCast)e.dmg*=0.72;});
  card('syncGuard','同拍防御',0,'E 演奏期间，受到的伤害按剩余拍数每拍减少 3 点。',(r,e)=>{if(r.stageCast)e.dmg=Math.max(0,e.dmg-r.stageCast.remaining*3);});
  card('soft','柔性护层',1,'护盾能完全挡下本击时，只扣一半护盾。',(r,e)=>{if(r.shield>=e.dmg)e.dmg*=0.5;});
  card('intercept','替补拦截',2,'无护盾且换人就绪时，用 4 秒换人冷却抵消本次伤害的 75%。',(r,e)=>{
    if(!r.shield&&r.swapCd<=0){r.swapCd=4;e.dmg*=0.25;}
  });
  group('hurt','heart');
  card('fracture','碎盾再生',1,'护盾被打空后，1.5 秒内没再掉血则重建 22 点护盾。',(r,e,s)=>{
    if(e.lost>0)s.n++;
    if(e.blocked>0&&!r.shield){const n=s.n;later(r,1.5,()=>{if(n===s.n)ward(r,22);});}
  });
  card('redEcho','痛感回录',1,'掉血 2 秒后回复该次损失的 30%。',(r,e)=>{if(e.lost>0)later(r,2,()=>heal(r,e.lost*0.3));});
  card('relayHit','伤势交接',0,'每损失 1 点生命，缩短 0.08 秒换人冷却。',(r,e)=>refund(r,'swapCd',e.lost*0.08));
  card('shell','护盾转调',1,'累计用护盾吸收 30 点伤害时，立刻刷新滑步并回复 6 生命。',(r,e,s)=>{
    s.n+=e.blocked;while(s.n>=30){s.n-=30;P.slideCd=0;heal(r,6);}
  });
  card('tremolo','颤音还击',1,'受伤后每损失 5 生命发出 1 枚 18 伤害音符，最多 12 枚，自动朝向最近目标。',(r,e)=>{
    const z=nearest();if(z)fan(r,P,angle(P,z),Math.min(12,Math.floor(e.lost/5)),0.16,18);
  });
  card('fireAlarm','紧急灯光',1,'单次损失 18 点以上生命，原地释放闪光，定住附近普通敌人并清除敌弹。',(r,e)=>{
    if(e.lost>=18){erase(P,120);pulse(r,P,120,0,z=>stun(z,1.1));}
  });
  card('meter','伤害节拍器',0,'损失生命时，若比上次掉血更多则下次普攻至少翻倍，否则补 6 护盾。',(r,e,s)=>{
    if(e.lost>0){if(e.lost>s.n)r.nextHitMul=Math.max(2,r.nextHitMul);else ward(r,6);s.n=e.lost;}
  });
  card('softLanding','落地缓冲',0,'受击后若护盾完全吸收伤害，将保护时间延长至 0.85 秒。',(r,e)=>{if(e.blocked&&!e.lost)armor(r,0.85);});
  card('chill','冷静反制',1,'掉血时，最近的两名敌人被减速 65% 和点燃 1.5 秒。',(r,e)=>{
    if(e.lost)for(const z of foes(P,180).sort((a,b)=>gap(P,a)-gap(P,b)).slice(0,2)){slow(z,1.5,0.65);fire(z,1.5);}
  });
  card('understudy','候场援助',2,'掉血后首次跌至 30% 生命以下时，立刻刷新两种技能并获得 2 秒减伤 50%。回到半血以上再受击可重置。',(r,e,s)=>{
    if(r.hp+e.lost>=r.stats.hpMax*0.5)s.n=0;
    if(e.lost&&r.hp>0&&r.hp<r.stats.hpMax*0.3&&!s.n){s.n=1;r.skillCd=r.stageSkillCd=0;buff(r,'guard',0.5,2);}
  });
  card('chorus','回声止损',1,'受击损失生命时，每有一枚友方音符在场，返还 0.2 秒技能冷却，最多 2 秒。',(r,e)=>{
    if(e.lost)refund(r,'skillCd',Math.min(10,B.list.filter(b=>b.friendly&&b.life>0).length)*0.2);
  });

  group('orb','xp');
  card('early','抢先入场',0,'拾取落地不到 1 秒的经验球，额外获得 3 点基础经验。',(r,o)=>{if(o.t<1)o.v+=3;});
  card('aged','陈年录音',0,'经验球每在场上停留 3 秒，价值增加 15%，最多增加 90%。',(r,o)=>{o.v*=1+0.15*Math.min(6,Math.floor(o.t/3));});
  card('small','小票合订',1,'每拾取 5 颗价值不超过 8 的经验球，额外获得 25 点经验并补 8 护盾。',(r,o,s)=>{
    if(o.v<=8&&count(s,5)){o.v+=25;ward(r,8);}
  });
  card('ledger','经验结转',1,'即将升级的那颗经验球额外提供下一级所需经验的 6%。',(r,o)=>{
    if(r.xp+o.v*r.stats.xpMul>=G.xpToNext(r.level))o.v+=G.xpToNext(r.level+1)*0.06/r.stats.xpMul;
  });
  card('pair','拍点连线',0,'在 0.6 秒内连续拾取经验球，第二颗开始每颗减少 0.18 秒滑步冷却。',(r,o,s)=>{
    if(r.time-s.last<0.6)refund(P,'slideCd',0.18);s.last=r.time;
  });
  card('fanClub','粉丝接力',0,'经验球价值越高，吸来的金币越远，每点价值扩大 12 距离，上限 300。',(r,o)=>vacuum(P,Math.min(300,12*o.v),G.Pickups.coins),'normal');
  card('sustain','能量留存',1,'每获得 60 点基础经验，抵消当前剩余时间更长的技能冷却 2 秒。',(r,o,s)=>{
    s.n+=o.v;while(s.n>=60){s.n-=60;refund(r,r.skillCd>r.stageSkillCd?'skillCd':'stageSkillCd',2);}
  });
  card('encircle','簇拥入场',1,'每拾取 6 个经验球，自动锁定附近最多 4 个不同目标，各发一枚 24 伤害音符。',(r,o,s)=>{
    if(count(s,6))for(const z of foes(P,195).slice(0,4))snipe(r,P,z,24);
  });
  card('exchange','急救兑换',1,'生命低于 25% 时，将经验球一半价值转为等量治疗，每颗最多 10 点。',(r,o)=>{
    if(r.hp<r.stats.hpMax*0.25){const n=Math.min(o.v/2,10);o.v-=n;heal(r,n);}
  });
  card('lucky','幸运编号',1,'每第 7 个经验球价值翻倍，额外吸引 150 内的其他经验球。',(r,o,s)=>{
    if(count(s,7)){o.v*=2;vacuum(P,150);}
  });
  group('coin','coin');
  card('coupon','尾数补贴',0,'拾取金币时，若当前余额个位为 0，本次额外获得 6 基础金币。',(r,o)=>{if(r.coins%10===0)o.v+=6;},'normal');
  card('donate','周边赠品',0,'每捡 3 次金币，在脚下掉落一颗价值 8 的经验球。',(r,o,s)=>{if(count(s,3))G.Pickups.spawnOrb(P.x,P.y,8);},'normal');
  card('recycle','零钱回响',1,'捡到单枚价值至少 5 的金币时，对最近目标造成金币价值四倍的基础伤害，上限 80。',(r,o)=>{if(o.v>=5)damage(r,nearest(),Math.min(80,o.v*4));},'normal');
  card('transfer','盾牌账户',1,'每累计拾取 30 基础金币，补充当前已损生命 15% 的护盾，至少补 8。',(r,o,s)=>{
    s.n+=o.v;while(s.n>=30){s.n-=30;ward(r,Math.max(8,missing(r)*0.15));}
  },'normal');
  card('rushHour','售罄冲刺',0,'一秒内捡到第 3 枚金币，获得 2.5 秒 35% 加速。',(r,o,s)=>{
    if(!s.n||r.time-s.start>1){s.start=r.time;s.n=0;}if(++s.n===3)buff(r,'speed',1.35,2.5);
  },'normal');
  card('till','票箱鸣响',1,'拾取金币时若附近 65 内有敌弹，将其清除，每枚额外获得 2 金币。',(r,o)=>{o.v+=2*erase(P,65);},'normal');
  card('charity','爱心义演',2,'拾取金币时若生命不足一半，保留金币并按面值回复生命，单次最多回复 9 点。',(r,o)=>{if(missing(r)>r.hp)heal(r,Math.min(o.v,9));},'normal');


  // 常规波次独有的队列、结算和商店。只调整当次货架副本。
  group('wave','star');
  card('soundTest','开场倒数',0,'每波开始前 6 秒移速提高 25%，第一下普攻至少造成双倍伤害。',r=>{
    buff(r,'speed',1.25,6);r.nextHitMul=Math.max(2,r.nextHitMul);
  },'normal');
  card('buffer','错峰入场',1,'每波前 4 人照常登场，其余非 Boss 敌人延迟 3 秒出现。',r=>{
    r.spawnQueue.forEach((item,i)=>{if(i>=4&&!item.boss)item.t+=3;});
    r.spawnQueue.sort((a,b)=>a.t-b.t);
  },'normal');
  card('guest','特邀嘉宾',2,'每波将第一名普通敌人升级为精英，立即获得 25 金币和 18 护盾。',r=>{
    const guest=r.spawnQueue.find(item=>!item.boss&&!item.elite);
    if(guest){guest.elite=true;r.gainCoin(25);ward(r,18);}
  },'normal');
  card('splitStage','单双轮演',0,'奇数波开场前 8 秒普攻间隔缩短 22%，偶数波前 8 秒减伤 30%。',(r,w)=>{
    if(w%2)buff(r,'tempo',0.78,8);else buff(r,'guard',0.7,8);
  },'normal');
  card('headlinePass','压轴通行证',1,'Boss 波开场刷新滑步、换人和两种技能，补充相当于波数的护盾。',(r,w)=>{
    if(r.spawnQueue.some(it=>it.boss)){P.slideCd=r.swapCd=r.stageSkillCd=r.skillCd=0;ward(r,w);}
  },'normal');
  card('lineup','阵容观察',0,'每波开场按敌人种类补充护盾，每种补 4 点，最多 36 点。',r=>ward(r,4*Math.min(9,new Set(r.spawnQueue.map(it=>it.id)).size)),'normal');

  group('clear','regen');
  card('saving','票房分红',1,'清场时按未花费金币的 6% 结息，每波上限 40 金币。',r=>{
    const n=Math.min(40,Math.floor(r.coins*0.06));if(n)r.gainCoin(n);
  },'normal');
  card('harvest','谢幕收集',0,'清场时把场上遗留的经验球和金币移到脚下。',()=>{
    vacuum(P,Infinity);vacuum(P,Infinity,G.Pickups.coins);
  },'normal');
  card('clock','速通徽章',1,'从最后一组敌人登场到清场不超过 8 秒，奖励本局 4 点生命上限并回复 10 点。',r=>{
    if(r.spawnTimer-r.lastEntrance<=8){r.stats.hpMax+=4;heal(r,10);}
  },'normal');
  card('perfectWave','全场无失误',2,'整波未掉血，清场时额外强化一张尚未叠满的已有卡。',r=>{if(!r.waveLost)r.giftRandomUpgrade();},'normal');
  card('ballad','舒缓慢歌',0,'清场时将技能和演出技的剩余冷却总秒数转为双倍治疗，冷却照常计时。',r=>heal(r,2*(Math.max(0,r.skillCd)+Math.max(0,r.stageSkillCd))),'normal');

  group('shop','coin');
  card('sponsor','赞助席位',2,'每次中场商店最便宜的一件补给免费。',(r,items)=>{
    items.reduce((a,b)=>a.price<b.price?a:b).price=0;
  },'normal');
  card('couponBook','贵宾折扣',1,'中场商店最贵的一件补给打五折，价格向上取整。',(r,items)=>{
    const item=items.reduce((a,b)=>a.price>b.price?a:b);item.price=Math.ceil(item.price/2);
  },'normal');
  card('firstAid','巡演医务室',0,'进入商店时，生命低于一半则恢复至一半；否则补充 35 护盾。',r=>{
    if(r.hp<r.stats.hpMax/2)heal(r,r.stats.hpMax/2-r.hp);else ward(r,35);
  },'normal');
  card('change','差额补助',0,'中场商店若连最低的非零标价都买不起，补足差额，最多补 80 金币。',(r,items)=>{
    const prices=items.filter(it=>it.price>0).map(it=>it.price);
    const gapToBuy=Math.min(...prices)-r.coins;
    if(prices.length&&gapToBuy>0){const n=Math.min(80,gapToBuy);r.coins+=n;r.coinsEarned+=n;}
  },'normal');
  card('doubleBuy','加赠小样',1,'中场商店的第二件补给加赠 35 经验，买下时生效。',(r,items)=>{
    const original=items[1].apply;
    items[1].desc+='，另赠 35 经验';
    items[1].apply=run=>{original(run);run.gainXp(35);};
  },'normal');

  // 节拍卡按战斗时间轮询。每张卡独立计时，暂停、商店和选卡不推进。
  group('tick','haste');
  card('pendulum','钟摆节拍',0,'每 2 秒在当前朝向左右交替扫过一个 90° 扇区，对 120 内的目标造成 30 伤害。',(r,p,s)=>{
    if(!ready(r,s,2))return;
    const a=aim(r)+(++s.n%2?1:-1)*tau/8;
    F.arc(p.x,p.y,a,120,tau/4,mint,0.3,1);
    for(const z of foes(p,120))if(Math.cos(angle(p,z)-a)>=Math.SQRT1_2)damage(r,z,30);
  });
  card('orbit','巡回灯球',1,'一颗灯球每 3 秒绕身一周，触碰敌人造成 20 伤害，同一目标间隔 0.7 秒。',(r,p,s)=>{
    const o=step(p,r.time*tau/3,64),last=s.map||(s.map=new WeakMap());
    if(!clear(p,o))return;
    F.burst(o.x,o.y,gold,3,18);fx(o,13,gold);
    for(const z of foes(o,23))if(!(last.get(z)>r.time)){damage(r,z,20);last.set(z,r.time+0.7);}
  });
  card('metronome','静候强音',0,'原地静止 1.5 秒后，每秒向最近目标发出一枚 38 伤害音符，移动重新计时。',(r,p,s)=>{
    if(p.walking||p.slideT||!s.next)s.next=r.time+1.5;
    else if(ready(r,s,1))snipe(r,p,nearest(),38);
  });
  card('stride','里程回馈',0,'每移动 350 距离，在经过的最后位置留下减速音波，并回复 4 生命。',(r,p,s)=>{
    if(s.last)s.n+=Math.min(48,gap(s.last,p));s.last=point(p);
    if(s.n>=350){s.n-=350;pulse(r,p,110,0,z=>slow(z,1.8));heal(r,4);}
  });
  card('shoal','破围信号',1,'被 5 人同时逼近至 85 以内时，获得 1 秒保护并向外推开人群。冷却 8 秒。',(r,p,s)=>{
    if(foes(p,85).length>=5&&ready(r,s,8)){armor(r,1);pulse(r,p,95,15,z=>push(p,z,45));}
  },'crowd');
  card('lastSolo','尾场独奏',1,'场上只剩一名敌人时，每 2 秒对其造成最大生命 4% 的伤害，上限 75。',(r,p,s)=>{
    if(Z.list.length===1&&ready(r,s,2)){const z=Z.list[0];if(clear(p,z))damage(r,z,Math.min(75,z.hpMax*0.04));}
  });
  card('sniper','后排点名',0,'每 3 秒优先点名 270 内最远的敌人，朝它发出两枚间隔 0.3 秒的 28 伤害穿透音符。',(r,p,s)=>{
    if(!ready(r,s,3))return;
    const z=foes(p,270).sort((a,b)=>gap(b,p)-gap(a,p))[0];
    if(z){snipe(r,p,z,28);later(r,0.3,()=>{if(!z.dead)snipe(r,P,z,28);});}
  });
  card('hunter','精英追踪',1,'精英或 Boss 进入 160 内时，每隔 4 秒以其为中心打出 48 伤害冲击波。',(r,p,s)=>{
    if(s.next>r.time)return;
    const z=foes(p,160).find(z=>z.elite||z.isBoss);if(z&&ready(r,s,4))pulse(r,z,80,48);
  });
  card('static','电流干扰',1,'每隔 2 秒消除最近的一枚敌弹，按它的伤害补盾，最多 10 点。',(r,p,s)=>{
    if(!ready(r,s,2))return;
    const b=B.list.filter(b=>!b.friendly&&b.life>0&&gap(p,b)<130).sort((a,b)=>gap(p,a)-gap(p,b))[0];
    if(b){b.life=0;ward(r,Math.min(10,b.dmg));fx(b,18);}
  });
  card('overheat','过热卸载',0,'护盾超过 80 时，每 3 秒消耗 8 点，向周围打出 60 伤害音波。',(r,p,s)=>{
    if(r.shield>80&&foes(p,110).length&&ready(r,s,3)){r.shield-=8;pulse(r,p,110,60);}
  });
  card('reset','空档抢修',0,'当 140 内没有敌人时，每 2 秒修复 6 点护盾，最多补至 48。',(r,p,s)=>{
    if(r.shield<48&&ready(r,s,2)&&!foes(p,140).length)ward(r,Math.min(6,48-r.shield));
  });
  card('lullaby','低潮缓奏',1,'生命低于 35% 时，每 4 秒偷取附近最多三名敌人各 5 生命。',(r,p,s)=>{
    if(r.hp<0.35*r.stats.hpMax&&ready(r,s,4))for(const z of foes(p,140).slice(0,3)){
      const hp=z.hp;damage(r,z,5);heal(r,Math.min(5,hp));
    }
  });
  card('signal','三角监听',1,'每 4 秒在身边布置三个固定监听点，1 秒后各自反弹附近敌弹并造成 28 点范围伤害。',(r,p,s)=>{
    if(!ready(r,s,4))return;
    for(let i=0;i<3;i++){const o=step(p,aim(r)+i*tau/3,68);if(!clear(p,o))continue;
      fx(o,42,gold);later(r,1,()=>{erase(o,42,true);pulse(r,o,42,28);});}
  });
  card('reverb','回声房间',1,'每 5 秒记录当前位置，两秒后若仍在 45 内回复 10 生命，否则在原地射出十向音符。',(r,p,s)=>{
    if(!ready(r,s,5))return;
    const o=point(p);fx(o,45);later(r,2,()=>gap(o,P)<45?heal(r,10):ring(r,o,10,16));
  });
  card('comboClock','双冷却加速',0,'当换人与滑步都在冷却时，每秒额外减少两者各 0.6 秒剩余时间。',(r,p,s)=>{
    if(r.swapCd>0&&p.slideCd>0&&ready(r,s,1)){refund(r,'swapCd',0.6);refund(p,'slideCd',0.6);}
  });
  card('shatter','碎拍连锁',1,'每 3 秒让 190 内最慢的减速目标发生碎裂，对周围造成 42 伤害并移除该目标减速。',(r,p,s)=>{
    if(!ready(r,s,3))return;
    const z=foes(p,190).filter(z=>z.slow>0).sort((a,b)=>b.slow-a.slow)[0];
    if(z){z.slow=z.slowT=0;pulse(r,z,85,42);}
  });
  card('spark','借火',0,'每 1.5 秒让附近燃烧目标点燃一名未燃烧的邻居，持续 1.5 秒。',(r,p,s)=>{
    if(!ready(r,s,1.5))return;
    const src=foes(p,160).find(z=>z.burnT>0);
    if(src){const t=foes(src,100).find(z=>!z.burnT||z.burnT<0);if(t){fire(t,1.5);fx(t,15,rose);}}
  },'crowd');
  card('vortex','低音涡流',2,'每 6 秒在准星处形成涡流，连续四次将 100 内的普通敌人拉向中心，每次造成 12 伤害。',(r,p,s)=>{
    if(!ready(r,s,6))return;
    const o=r.aimWorld();
    for(let i=0;i<4;i++)later(r,0.25*i,()=>pulse(r,o,100-i*8,12,z=>push(o,z,-Math.min(18,gap(o,z)))));
  });
  card('route','巡演路标',1,'每 5 秒在当前位置留下路标，3 秒后若相距超过 160，刷新滑步并返还 2 秒演出技冷却。',(r,p,s)=>{
    if(!ready(r,s,5))return;
    const o=point(p);fx(o,22,gold);later(r,3,()=>{if(gap(o,P)>160){P.slideCd=0;refund(r,'stageSkillCd',2);}});
  });
  card('luckyStar','星芒扫场',2,'每 7 秒以自身为中心，依次朝五角星的五个方向发出三枚 24 伤害的穿透音符。',(r,p,s)=>{
    if(!ready(r,s,7))return;
    const o=point(p),a=aim(r);for(let i=0;i<5;i++)later(r,i*0.16,()=>fan(r,o,a+i*2*tau/5,3,0.11,24,2));
  });
  card('net','拾音网',0,'每 4 秒吸来 260 内价值最高的经验球，并令其价值增加 4。',(r,p,s)=>{
    if(!ready(r,s,4))return;
    const o=G.Pickups.orbs.filter(o=>gap(o,p)<260).sort((a,b)=>b.v-a.v)[0];
    if(o){o.v+=4;Object.assign(o,point(p));}
  },'crowd');
  card('pendant','明暗切换',1,'每 5 秒在强光和暗场之间切换。强光直接增伤 22%，暗场减伤 25%。',(r,p,s)=>{
    if(ready(r,s,5)){if(++s.n%2){buff(r,'power',1.22,5);fx(p,42,gold);}else{buff(r,'guard',0.75,5);fx(p,42);}}
  });
  card('gatekeeper','后台门禁',1,'每 3 秒将靠近墙体的敌人定住 0.8 秒，Boss 改受 60 点伤害。作用距离 180。',(r,p,s)=>{
    if(ready(r,s,3))for(const z of foes(p,180))if(W.blocked(z.x,z.y,z.r+10)){
      if(z.isBoss)damage(r,z,60);else stun(z,0.8);
    }
  });
  card('lastTrain','末班电车',2,'生命不足 20% 且没有护盾时，立即获得 35 点护盾并刷新两种技能，冷却 35 秒。',(r,p,s)=>{
    if(r.hp<r.stats.hpMax*0.2&&!r.shield&&ready(r,s,35)){ward(r,35);r.skillCd=r.stageSkillCd=0;fx(p,65,gold);}
  });

  // 传说卡：使用本局独立的计数器与延时队列，追击不会递归触发直接命中。
  group('attack','star');
  card('constellation','群星连线',3,'每 5 次普攻从身边依次锁定最多 5 人，连线各造成 70 伤害。只有一个目标时，追加两次 40 伤害。',(r,e,s)=>{
    if(!count(s,5))return;
    const list=foes(P,245).sort((a,b)=>gap(a,P)-gap(b,P)).slice(0,5);
    let origin=point(P);
    list.forEach((z,i)=>{
      const from=origin;origin=point(z);
      later(r,0.1*i,()=>{
        if(z.dead)return;
        for(let j=0;j<=10;j++)F.burst(G.lerp(from.x,z.x,j/10),G.lerp(from.y,z.y,j/10),gold,2,20);
        damage(r,z,70);
      });
    });
    if(list.length===1)for(const t of [0.22,0.44])later(r,t,()=>{fx(list[0],26,gold);damage(r,list[0],40);});
  });
  card('prism','棱镜巡演',3,'记录连续三次普攻方向。第三击沿这三个方向各发射三枚穿透音符，每枚 22 伤害。',(r,e,s)=>{
    (s.angles||(s.angles=[])).push(e.a);
    if(s.angles.length===3){for(const a of s.angles)fan(r,P,a,3,0.14,22,3);s.angles=[];}
  });
  group('perfect','boot');
  card('timeStop','世界休止符',3,'精准滑步时反弹 230 内的敌弹，定住普通敌人 2 秒。Boss 改为受到 150 伤害并减速。',r=>{
    erase(P,230,true);fx(P,230,gold);
    for(const z of foes(P,230)){
      if(z.isBoss){slow(z,2,0.75);damage(r,z,150);}else stun(z,2);
    }
  });
  group('slide','boot');
  card('meteor','流星轨迹',3,'滑步留下三道标记，半秒后依次炸开，每道造成 45 伤害。若精准闪避，原路再响一次。',(r,e)=>{
    const points=[point(e)], token=P.perfectSlides;
    for(const t of [0.065,0.19])later(r,t,()=>{points.push(point(P));fx(P,45,gold);});
    later(r,0.5,()=>points.forEach((o,i)=>{
      later(r,i*0.09,()=>pulse(r,o,56,45));
      if(P.perfectSlides>token)later(r,0.4-i*0.09,()=>pulse(r,o,56,45));
    }));
    fx(e,45,gold);
  });
  group('stage','note');
  card('poly','双城合奏',3,'E 同时在脚下与准星处奏响三轮独立回声，每圈 36 伤害。两圈重叠时可命中两次。',r=>{
    const o=point(P),p=r.aimWorld();
    for(let i=0;i<3;i++)later(r,0.22*i,()=>{pulse(r,o,82,36);pulse(r,p,82,36);});
  });
  group('beat','pulse');
  card('crescendoMax','无限渐强',3,'E 每拍吸收范围内敌弹，累积增加每拍伤害。终拍按总吸收数释放 6 至 18 枚音符。',(r,c)=>{
    c.collected=(c.collected||0)+erase(c,c.range);
    c.damage+=Math.min(35,8+c.collected*3);
    if(!c.remaining)ring(r,c,Math.min(18,6+c.collected),28);
  });
  group('guard','heart');
  card('rewind','倒带重来',3,'遭遇致命伤或生命不高于三成时受击，抵消本击，回复至至少半血并刷新滑步。冷却 40 秒。',(r,e,s)=>{
    if((r.hp<=0.3*r.stats.hpMax||e.dmg>=r.hp+r.shield)&&ready(r,s,40)){
      e.dmg=0;r.hp=Math.max(r.hp,Math.ceil(r.stats.hpMax/2));P.slideCd=0;armor(r,1);fx(P,105,gold);
    }
  });
  group('hurt','shield');
  card('aegis','不落幕墙',3,'累计挡下 30 伤害后，重建 35 护盾并释放 100 伤害的反击波。冷却 6 秒。',(r,e,s)=>{
    if(e.blocked<=0)return;
    s.n+=e.blocked;
    if(s.n>=30&&ready(r,s,6)){s.n=0;ward(r,35);pulse(r,P,145,100);}
  });
  group('skill','multi');
  card('stereo','左右双声道',3,'Q 技能召出两名场外乐手，持续 3 秒，从左右两侧向附近目标各弹奏六次。每次 22 伤害。',r=>{
    for(let i=0;i<6;i++)later(r,0.5*i,()=>{
      for(const side of [-1,1]){
        const o=step(P,aim(r)+side*tau/4,54),from=clear(P,o)?o:point(P);
        fx(from,12,side<0?rose:mint);snipe(r,from,nearest(from),22);
      }
    });
  });
  group('swap','swap');
  card('relayStar','交织的星轨',3,'换人时记录交接点，释放 85 伤害音波。上一个交接点也会同步释放，并刷新技能。',(r,id,s)=>{
    pulse(r,P,115,85);
    if(s.from){pulse(r,s.from,115,85);r.skillCd=0;}
    s.from=point(P);
  });
  group('hit','fire');
  card('nova','超新星残响',3,'直接命中同一目标四次，爆发半径 100 的星火，造成 95 伤害并引燃。每名目标独立计数。',(r,e,s)=>{
    const m=s.hits||(s.hits=new WeakMap()),n=(m.get(e.z)||0)+1;m.set(e.z,n);
    if(n%4===0){const o=point(e.z);later(r,0.08,()=>pulse(r,o,100,95,z=>fire(z,2)));}
  });
  group('tick','star');
  card('satellites','双子卫星',3,'两颗卫星反向环绕，穿过敌人时造成 38 伤害，并吞噬附近敌弹。每颗每目标冷却 0.55 秒。',(r,p,s)=>{
    if(!s.orbits)s.orbits=[new WeakMap(),new WeakMap()];
    s.orbits.forEach((m,i)=>{
      const o=step(p,(i?-1:1)*r.time*2.6+i*Math.PI,52+i*30);
      if(!clear(p,o))return;
      F.burst(o.x,o.y,i?rose:gold,5,26);fx(o,14,i?rose:gold);erase(o,20);
      for(const z of foes(o,25))if(!(m.get(z)>r.time)){m.set(z,r.time+0.55);damage(r,z,38);}
    });
  });
})();
