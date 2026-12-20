// 潮汐水庭。所有预警及效果按战斗时钟推进，停在剧情时不会继续伤害。
(function(){
'use strict';
const G=window.G,P=G.Player,Z=G.Zombies,W=G.World,tau=2*Math.PI;
const labels=['白色花园','沉没的音乐厅','镜面回廊','水母栖息地','茶会庭院','玻璃温室','碎裂石桥','潮汐钟楼','水上长廊'];
function type(i,w){
 const range=w<3?2:w<6?3:w<11?4:w<16?5:6;
 return (i+w)%range;
}
function tune(d,type){
 const k=[0,1,6,7,8,9][type];
 return {...d,tide:type,sprite:'rift-1-'+k,ai:[1,3,4].includes(type)?'ranged':'walk',
   speed:[44,43,37,29,51,55][type],armor:type===2?.46:0,shotCd:type===4?1.9:2.6,
   hp:[24,26,41,28,19,29][type],color:['#a2ebff','#ffb399','#f5c99c','#cac4ff','#bc9cf7','#a6fbfc'][type]};
}
function init(d){
 d.pool=[];d.rafts=[];d.wells=[];d.nextWell=8;d.tall=false;
 for(let j=0;j<9;j++){
  const x=400+(j%3)*800,y=300+Math.floor(j/3)*500;
  d.pool.push({x,y,label:labels[j]});
  for(const dx of [-112,112])for(const dy of [-60,76]){
   const a=x+dx,b=y+dy;
   if(!W.blocked(a,b,14))d.rafts.push({x:a,y:b,glass:j===6||j===5,dur:0,until:0});
  }
 }
}
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function hazard(d,o,kind,rad,delay){d.wells.push({x:o.x,y:o.y,kind,rad,at:d.time+delay,hit:false})}
function death(r,z){
 const d=r.tower.field;if(!d?.wells||z.def.tide!==0)return;
 hazard(d,z,'electric',32,1);
}
function tick(r,d,dt,free){
 const t=d.time,boss=r.bossAlive,deep=!!(boss?.def.guardian&&boss.armed);
 if(deep&&!d.tall){d.tall=true;r.toastMsg('再来一次吧　·　水庭淹没，寻找浮台','#aadfee')}
 d.flood=t%16>10||deep;
 const raft=d.rafts.find(q=>q.until<=t&&Math.abs(P.x-q.x)<34&&Math.abs(P.y-q.y)<19);
 if(raft?.glass&&(raft.dur+=dt)>1.8){raft.until=t+6;raft.dur=0;hazard(d,raft,'glass',37,.65)}
 if(d.flood&&free&&!raft&&d.previous){
   const dx=d.previous.x-P.x,dy=d.previous.y-P.y;
   if(Math.hypot(dx,dy)<10)W.moveCircle(P,dx*.19,dy*.19,P.r);
 }
 d.previous={x:P.x,y:P.y};
 if(t>=d.nextWell){
   d.nextWell=t+(deep?4:7);
   hazard(d,P,'pull',deep?69:52,2.3);
 }
 for(const z of Z.list){
  if(z.dead)continue;
  const def=z.def;
  if(def.tide===3||def.tideBoss===1){
    if(t>=(z.bloomAt||0)){
      z.bloomAt=t+3.5;
      for(const other of Z.list)if(!other.dead&&other!==z&&dist(other,z)<90&&!other.isBoss){
        other.hp=Math.min(other.hpMax,other.hp+4);G.Fx2.float(other.x,other.y-18,'+4','#baf8c3',.6);
      }
    }
  }
  if(def.tide===5){
    if(!z.echoAt||t>=z.echoAt){z.echoAt=t+.5;z.echo=[P.x,P.y]}
    const [x,y]=z.echo;
    W.moveCircle(z,G.clamp((x-z.x)*dt,-dt*28,dt*28),G.clamp((y-z.y)*dt,-dt*28,dt*28),z.r);
  }
  if(def.tide===4)W.moveCircle(z,Math.cos(t*4+z.y*.02)*dt*32,Math.sin(t*4)*dt*32,z.r);
  if(!z.isBoss||t<(z.tideAt||2.8))continue;
  z.tideAt=t+(deep?4:5.6);
  if(def.tideBoss===3)hazard(d,P,'whale',76,1.7);
  if(def.tideBoss===2)for(const s of [-1,0,1])hazard(d,{x:P.x+s*55,y:P.y},'electric',31,1.35);
  if(def.guardian){
    z.teacup=(z.teacup||0)+1;
    if(z.teacup%2)for(let i=0;i<5;i++){
      const a=t+i*tau/5;hazard(d,{x:P.x+54*Math.cos(a),y:P.y+54*Math.sin(a)},'tea',24,1.65)
    }else hazard(d,P,'pull',78,2.2);
  }
 }
 for(const q of d.wells.slice()){
  if(q.hit)continue;
  if(q.kind==='pull'){
   const pull=o=>{const a=dist(o,q);if(a>q.rad*1.75||a<1)return;W.moveCircle(o,(q.x-o.x)*dt*53/a,(q.y-o.y)*dt*53/a,o.r)};
   if(free&&!raft&&t>q.at-1.8)pull(P);for(const z of Z.list)if(!z.dead&&!z.isBoss)pull(z);
  }
  if(t<q.at)continue;
  q.hit=true;
  if(free&&(!raft||!['electric','pull'].includes(q.kind))&&dist(q,P)<=q.rad)P.hurt(r,Math.round(r.stats.hpMax*(q.kind==='whale'?.15:.08)),true);
  for(const z of Z.list.slice())if(!z.dead&&dist(q,z)<q.rad+z.r){
    Z.loseHp(z,z.hpMax*(z.isBoss?.025:.35),r,true);if(z.hp<=0)Z.kill(z,r);
  }
  G.Fx2.burst(q.x,q.y,'#b6faff',18,76);
 }
 d.wells=d.wells.filter(q=>!q.hit);
}
function paint(c,d,r){
 const t=d.time;c.save();
 if(d.flood){c.fillStyle='#0d96bf30';c.fillRect(r.view.left,r.view.top,r.vw,r.vh)}
 c.font='bold 10px sans-serif';c.textAlign='center';
 for(const q of d.pool){c.fillStyle='#b0f5ff8c';c.fillText(q.label,q.x,q.y-31)}
 for(const o of d.rafts){
  if(o.until>t)continue;
  c.fillStyle=o.glass?'#96deed70':'#346f75';c.fillRect(o.x-34,o.y-19,68,38);
  c.strokeStyle=o.glass&&o.dur>1?'#ff9d84':'#8cdacc';c.lineWidth=1;c.strokeRect(o.x-34,o.y-19,68,38);
  for(let j=-2;j<=2;j++)c.fillRect(o.x+j*12,o.y-16,2,32);
  c.fillStyle='#e7ffff';c.fillText(o.glass?'薄玻璃':'浮台',o.x,o.y+3);
 }
 for(const o of d.wells){
   const col=o.kind==='electric'?'#ffdc7e':'#ff9da3';
   c.fillStyle=col+'35';c.strokeStyle=col;c.lineWidth=1.5;
   c.beginPath();c.arc(o.x,o.y,o.rad,0,tau);c.fill();c.stroke();
   c.beginPath();c.arc(o.x,o.y,o.rad*Math.min(1,Math.max(0,o.at-t)/2),t,t+tau*.83);c.stroke();
   c.fillStyle='#fff';c.fillText(({pull:'漩涡',tea:'茶盏',whale:'鲸影',glass:'破碎',electric:'放电'})[o.kind],o.x,o.y+2);
 }
 c.restore();
}
function sprite(kind,c){
 const rect=(x,y,w,h,a)=>{c.fillStyle=a;c.fillRect(x,y,w,h)},ink='#141832',white='#e9fbff';
 const box=(x,y,w,h,col)=>{rect(x-1,y-1,w+2,h+2,ink);rect(x,y,w,h,col)};
 if(kind===0||kind===4){
  const bell=(x,y,s)=>{c.save();c.translate(x,y);c.scale(s,s);for(let i=0;i<4;i++){rect(i*5-8,3,3,9-i%2*3,'#8db8fa');rect(i*5-9,10-i%2*3,3,3,'#7659be')}
   box(-11,-5,22,10,'#99e6ff');box(-8,-9,16,5,'#aea5fa');rect(-6,-8,6,2,white);rect(-5,0,2,3,ink);rect(4,0,2,3,ink);c.restore()};
  if(kind===4){bell(9,11,.68);bell(23,17,.68)}else bell(16,15,1);
 }else if(kind===1||kind===5){
  const col=kind===5?'#4989ba':'#ef9369';box(1,10,7,14,col);box(7,9,21,15,col);rect(11,20,16,4,white);rect(21,13,3,4,ink);rect(9,6,10,5,col);
  if(kind===5){rect(16,1,2,9,white);rect(13,1,8,2,'#81e5f8')}
 }else if(kind===6||kind===2){
  rect(3,19,26,5,'#db674f');for(let i=0;i<4;i++)box(4+i*7,22,3,5,'#fa9959');
  box(7,7,18,15,white);box(24,10,5,6,'#c4badb');rect(6,6,20,3,'#d1aa52');rect(7,16,18,3,'#379cca');
  rect(10,10,3,4,ink);rect(19,10,3,4,ink);if(kind===2)box(10,1,12,5,'#ffd47c');
 }else if(kind===3||kind===7){
  box(8,19,16,8,'#76c59b');for(let i=0;i<9;i++)box(5+i%3*7,4+Math.floor(i/3)*6,7,6,i%2?'#c1b3f2':'#8bb0fa');
  rect(10,14,2,3,ink);rect(20,14,2,3,ink);if(kind===3)box(9,1,14,4,'#ffdd86');
 }else if(kind===8){
   box(15,4,3,19,'#d4bbff');box(17,6,8,6,'#8261c3');box(6,19,11,8,'#9f82e4');
 }else{box(9,13,14,15,'#64b3ce');box(6,4,20,14,'#b3e5ec');rect(9,10,14,4,ink);rect(11,11,3,2,white);rect(18,11,3,2,white)}
}
G.Tide={type,tune,init,death,tick,paint,sprite};
})();
