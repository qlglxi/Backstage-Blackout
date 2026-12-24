// 每组前两张可叠 3 级，第三张沿用旧终演卡编号。存档只保存 star_角色序号_卡序号。
(function(){
  'use strict';
  const G=window.G,P=G.Player,Z=G.Zombies,B=G.Bullets,W=G.World,F=G.Fx2;
  const {cos,sin}=Math;
  const data=[
    ['落日试映',1,0,
      ['星轨延伸','星标上限每级 +2，留给 Q 一起引爆。'],
      ['借步换拍','普攻短滑完成时，每级返还 0.12 秒 Shift 冷却。'],
      ['星火留痕','Q 引爆后为存活的目标保留 1 颗星。'],
      ['双星交汇','第三拍普攻额外附加 1 颗星。']],
    ['潮汐和声',2,9,
      ['深水回廊','漩涡牵引、减速和普攻溅射的触发半径每级增加 12。'],
      ['延长潮汐','每级使漩涡多维持 1 秒。'],
      ['逆流开场','没有漩涡时按 E，也会在落点生成一个漩涡。'],
      ['沉没音符','漩涡会持续吞掉进入中心区域的敌弹。']],
    ['疾风追弦',1,2,
      ['猫步留白','Q 命中后，每级多留 1 秒进行第二次突进。'],
      ['飞叶折返','E 每拍首次命中时，每级多返还 0.3 秒 Q 冷却。'],
      ['双爪连奏','每次突进后的强化普攻可以连续使用两次。'],
      ['落地无声','突进命中时重置 Shift 冷却。']],
    ['过载重拍',3,6,
      ['加挂嗵鼓','鼓点容量每级 +1，多蓄的鼓点也能延长音墙。'],
      ['环形舞台','音墙挡弹半径每级扩大 8。'],
      ['反拍回敬','音墙拦住的敌弹会反射，追击附近敌人。'],
      ['余震回充','音墙每挡住 3 枚敌弹，回收 1 个鼓点。']],
    ['冰晶共振',6,8,
      ['长冬','霜印留在敌人身上的时间每级延长 2 秒。'],
      ['冰湖裂纹','碎冰的范围每级扩大 10。'],
      ['霜花传唱','碎冰传给周围敌人 1 层霜印，最多留到 2 层。每名敌人每 0.18 秒最多接收一次。'],
      ['冰棱折光','Q 的环射音弹会穿过整排敌人。']],
    ['彩幕巡游',0,8,
      ['多站巡游','普攻彩球每级多弹跳 1 次，不重复命中。'],
      ['远行气球','彩球寻找下个目标的距离每级增加 30。'],
      ['谢幕礼花','彩球弹跳结束时炸开礼花。每名敌人每 0.12 秒最多受到一次礼花伤害。'],
      ['返场邀请','狂欢中释放 E，每拍首次弹跳延长狂欢 0.5 秒。']],
    ['月下蔷薇',9,2,
      ['扩建花圃','花种上限每级 +2。'],
      ['枝蔓蔓延','花种引爆的缠绕半径每级增加 8。'],
      ['春回','E 引爆花种后，在每个原位重新种一朵。'],
      ['带刺花径','花种尚未绽放时，持续减速经过的敌人。']],
    ['群星引力',2,6,
      ['加长谱页','音符储存上限每级 +2，增加的音符也会跟随普攻。'],
      ['远方来信','每级扩大 25 的收音范围和追敌范围。'],
      ['藏在尾声','一次普攻放出至少 4 枚音符后，留下 2 枚供下次使用。'],
      ['星图序曲','释放 R 收音后立即追奏，不必等下一次普攻。']],
    ['绯弦破阵',1,0,
      ['扇形扫拨','每级多射出一道弦刃，呈扇形展开。'],
      ['回旋上弦','Q 命中时每级补 1 枚拨片，每次施放只算一次。'],
      ['切断杂音','弦刃飞过时会消除路径上的敌弹。'],
      ['滑奏起手','Shift 滑步结束后获得 1 枚拨片。']],
    ['星键合奏',2,4,
      ['加长键盘','可留在场上的琴键每级多 1 枚。'],
      ['延音连线','每枚琴键的追奏音弹每级多穿透 1 个目标。'],
      ['驻场乐团','E 唤醒琴键后，它们留在原位，还能再次演奏。'],
      ['黑白轮奏','第三拍普攻一次放下两枚琴键。']]
  ];
  const level=(r,i,k)=>r.upgradeStacks['star_'+i+'_'+k]||0;
  function init(floors){
    const ids=[...floors.map(f=>f.id),'anon','sakiko'];
    const groups=data.map(([name,main,sub,...cards],i)=>{
      const id=ids[i],h=G.CHARS[id];
      const picks=cards.map(([title,desc],k)=>({
        id:'star_'+i+'_'+k,star:id,name:title,desc,icon:['note','haste','heart','blade'][k],
        rarity:k<2?'rare':'epic',weight:55,max:k<2?3:1,apply(){} // 由武器事件按当前叠层结算。
      }));
      const support=new Set(picks.map(c=>c.id));
      const styles=[main,sub].map(n=>G.Pools.styles[n]);
      for(const style of styles)for(const key of style.core)support.add(key);
      const events=new Set(styles.flatMap(s=>s.events));
      const base=G.UPGRADES.filter(u=>!u.charOnly);
      for(const u of base)if(!u.event||events.has(u.event))support.add(u.id);
      const rest=base.filter(u=>!support.has(u.id));
      for(let k=0;k<rest.length&&support.size<120;k++)support.add(rest[(i*17+k)%rest.length].id);
      return {name,hero:id,ids:[...support],tip:h.short+'专属优先 · '+styles.map(s=>s.name).join(' / '),picks};
    });
    return groups;
  }
  // 主题卡组隔一次升级保留一格。默认卡池每三次保留一格，优先轮到当前角色。
  function reserve(r,pool){
    const focus=r.tower.focus;
    if(r.picks%(focus?2:3))return -1;
    const eligible=pool.filter(u=>u.star);
    const matching=eligible.filter(u=>u.star===(focus||G.Tower.cardHero(r.charId)));
    const list=matching.length?matching:eligible;
    if(!list.length)return -1;
    const turn=Math.floor(r.picks/(focus?2:3));
    return pool.indexOf(list[turn%list.length]);
  }
  const leads=[
    {name:'绯弦电吉他',tip:'普攻命中攒拨片，攒满 3 枚后下一次普攻发射穿透弦刃。'},
    {name:'星轨键盘',tip:'普攻留琴键，最多 3 枚。按 Q 或 E 时琴键从原位自动追奏。'}
  ];
  function status(r){
    const g=r.tower.gear;
    if(r.charId==='anon')return g.picks===3?'弦刃就绪 · 普攻发射':'拨片 '+g.picks+' / 3　·　命中蓄弦';
    return '琴键 '+g.keys.length+' / '+(3+level(r,9,0))+'　·　Q / E 合奏';
  }
  function pick(r,n){
    const g=r.tower.gear,before=g.picks;
    g.picks=Math.min(3,before+n);
    if(before<3&&g.picks===3)F.float(P.x,P.y-35,'弦刃就绪','#ffc4d9',.58);
  }
  function attack(r,a,hit,accent){
    const g=r.tower.gear;
    if(r.charId==='anon'){
      if(g.picks===3){
        g.picks=0;
        const extra=level(r,8,0);
        for(let i=0;i<=extra;i++){
          const u=a+(i-extra*.5)*.24;
          const b=B.spawn(P.x,P.y-10,cos(u)*395,sin(u)*395,G.CHARS.anon.dmg*r.stats.dmgMul*1.35,
            {kind:'chord-blade',life:.68,r:10,pierce:99});
          b.erase=!!level(r,8,2);
        }
        F.burst(P.x,P.y-12,'#ff94b6',10,90);
      }
      if(hit)pick(r,1);
      return;
    }
    const count=1+(accent?level(r,9,3):0);
    for(let j=0;j<count;j++){
      const slot=g.keyIndex++%6,side=slot%2?1:-1;
      const u=a+side*(1.62+Math.floor(slot/2)*.56);
      const x=P.x+cos(u)*22,y=P.y+sin(u)*22;
      const place=W.blocked(x,y,3)||!W.lineClear(P.x,P.y,x,y)?{x:P.x,y:P.y}:{x,y};
      g.keys.push(place);
      if(g.keys.length>3+level(r,9,0))g.keys.shift();
    }
  }
  function play(r,slot,hit){
    const g=r.tower.gear;
    if(r.charId==='anon'){
      if(slot===1&&hit)pick(r,level(r,8,1));
      return;
    }
    if(r.charId!=='sakiko')return;
    let fired=0;
    const keep=slot===2&&level(r,9,2);
    g.keys=g.keys.filter(o=>{
      const targets=Z.list.filter(z=>!z.dead&&G.dist2(o.x,o.y,z.x,z.y)<310**2&&W.lineClear(o.x,o.y,z.x,z.y))
        .sort((a,b)=>G.dist2(o.x,o.y,a.x,a.y)-G.dist2(o.x,o.y,b.x,b.y));
      if(!targets.length)return true;
      const z=targets[fired++%targets.length];
      const b=B.spawn(o.x,o.y-6,0,0,G.CHARS.sakiko.dmg*r.stats.dmgMul*1.2,
        {kind:'key-echo',r:5,pierce:level(r,9,1),life:1.12});
      G.Instruments.pinpoint(b,z);
      F.burst(o.x,o.y-5,'#a3dfff',6,66);
      return !!keep;
    });
    if(fired)G.Sfx.blip({type:'triangle',f0:440,f1:880,dur:.21,gain:.11});
  }
  function draw(c,r){
    const g=r.tower.gear;
    c.save();
    if(r.charId==='anon'&&!r.finale){
      for(let k=0;k<3;k++){
        const x=P.x+(k-1)*8,y=P.y+12;
        c.fillStyle=k<g.picks?(g.picks===3?'#ffe69a':'#ff85af'):'#625368';
        c.strokeStyle='#1f162e';c.lineWidth=1;
        c.beginPath();c.moveTo(x-3,y-2);c.lineTo(x+3,y-2);c.lineTo(x,y+3);c.closePath();c.fill();c.stroke();
      }
    }
    for(let i=0;i<g.keys.length;i++){
      const o=g.keys[i],y=o.y-5+sin(r.time*4+i);
      c.fillStyle='#192653';c.fillRect(o.x-6,y-2,12,12);
      for(let k=-1;k<=1;k++){
        c.fillStyle=k?'#effaff':'#7bdfff';c.fillRect(o.x+k*3.5-1.5,y,3,8);
        if(k<1){c.fillStyle='#4565b8';c.fillRect(o.x+k*3.5+1,y,2,4);}
      }
    }
    c.restore();
  }
  function projectile(c,b){
    c.save();c.translate(b.x,b.y);c.rotate(Math.atan2(b.vy,b.vx));
    const blade=b.kind==='chord-blade';
    c.lineWidth=blade?3:2;c.strokeStyle=blade?'#ff789f':'#86ceff';
    if(blade){
      c.beginPath();c.arc(-9,0,14,-1.1,1.1);c.stroke();
      c.strokeStyle='#fff1d7';c.lineWidth=1;c.stroke();
    }else{
      c.fillStyle='#91dcff88';c.fillRect(-18,-2,18,4);
      c.fillStyle='#fff';c.fillRect(-5,-3,10,6);c.fillStyle='#4983c9';c.fillRect(-4,-2,4,2);
    }
    c.restore();
  }
  G.Signature={init,level,reserve,leads,status,pick,attack,play,draw,projectile};
})();
