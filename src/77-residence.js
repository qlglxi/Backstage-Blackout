// RiNG 平面图。手机跟随外界，壁钟只累计游戏中的活动时间。
(function(){
'use strict';
const G=window.G,el=document.getElementById('ringPlan');
const names=['木料','石材','金属件'],people=['爱音','祥子','灯','爽世','乐奈','立希','友希那','心','睦','香澄'];
const rooms=[
 ['hall','大厅','M4 19h16M6 19V9l6-5 6 5v10M10 19v-6h4v6','星门、相册和往来的人都在这里。'],
 ['food','星屑食堂','M6 3v6m-3-6v6q3 5 6 0V3M6 11v10M19 21V3q-6 4-4 10h4','全队共用一份菜单，仅对下一局正式探索生效。'],
 ['sleep','宿舍','M3 6v14M21 20v-7Q21 10 18 10H11v5M3 15h18M5 10h3v3H5z','榻榻米大通铺。白天收起铺盖，晚上按人数铺开。'],
 ['band','排练室','M9 17V5l11-2v12M9 8l11-2M9 17a3 2 0 1 1-6 0a3 2 0 1 1 6 0M20 15a3 2 0 1 1-6 0a3 2 0 1 1 6 0','建成后每位排练成员为全队提供 2% 攻速。'],
 ['rest','休息室','M3 6h14v8q-7 9-14 0zM17 8h3q4 5-3 5M3 21h16','建成后每位值班成员为全队增加 5 点生命上限。'],
 ['archive','收藏室','M4 5h16v15H4zM2 3h20v4H2zM9 11h6','建成后每位整理员提高 10% 建材拾取距离。']
];
const costs={wing:[[6,4,2],[12,8,4]],sleep:[[4,2,1],[8,5,3]],band:[[4,4,1]],rest:[[3,2,1]],archive:[[2,3,2]]};
const dishes=[
 ['星空蛋包饭','生命上限 +20%',30,'hpMax',.2],['蜂蜜松饼','攻击速度 +12%',24,'cdMul',.12],
 ['热腾腾的咖喱饭','伤害 +15%',32,'dmgMul',.15],['草莓芭菲','暴击率 +10 个百分点',30,'crit',.10],
 ['蔬菜三明治','移动速度 +12%',22,'speedMul',.12],['今日特餐','随机两种不同的半效加成',26,'special',0]
];
const int=(v,max)=>Number.isSafeInteger(v)?G.clamp(v,0,max):0;
function validate(o,cleared){
 const d=o||{},wing=int(d.wing,2),sleep=Math.min(wing,int(d.sleep,2));
 const state={stock:names.map((_,i)=>int(d.stock?.[i],99999)),minutes:Number.isSafeInteger(d.minutes)?int(d.minutes,99999999):1223,
   wing,sleep,band:wing>=1&&d.band===1?1:0,rest:wing>=1&&d.rest===1?1:0,archive:wing>=2&&d.archive===1?1:0,
   chair:cleared>=2,meal:cleared&&Number.isInteger(d.meal)&&d.meal>=0&&d.meal<6?d.meal:-1,
   ate:!!cleared&&d.ate===true,done:!!cleared&&d.done===true,staff:{},mood:{}};
 let beds=0;
 for(let i=0;i<Math.min(people.length,cleared+2);i++){
   state.mood[i]=Number.isInteger(d.mood?.[i])?int(d.mood[i],24):24;
   const v=d.staff?.[i]??'sleep';
   if(['band','rest','archive'].includes(v)&&state[v]&&state.mood[i]>=6&&Object.values(state.staff).filter(k=>k===v).length<2)state.staff[i]=v;
   else if(v!=='hall'&&beds<8*(sleep+1)){state.staff[i]='sleep';beds++}
   else state.staff[i]='hall';
 }
 return state;
}
const progress=()=>G.Tower.progress(),data=()=>progress().base;
const available=()=>G.MapleAlbum.home(),count=(k,b=data())=>Object.values(b.staff).filter(x=>x===k).length;
function formal(r){return r?.tower&&!G.freePractice&&!r.practice&&!r.tutorial&&!r.tower.training&&!r.tower.freeTrial}
function drop(r,z){
 if(!formal(r))return;
 const t=r.tower;t.materials||=[];
 if(!z.isBoss&&!z.elite&&r.kills%4!==1)return;
 const k=z.isBoss?2:((t.dropIndex||0)%5===4?2:(t.dropIndex||0)%2);
 t.dropIndex=(t.dropIndex||0)+1;
 t.materials.push({x:z.x,y:z.y,k,v:z.isBoss?3:z.elite?2:1});
}
function collect(r,dt){
 const t=r.tower;if(!t?.materials?.length||!formal(r)||G.Player.dead)return;
 const b=data(),p=G.Player,range=78*(r.stats.pickMul||1)*(t.support?.i===5?1.6:1)*(1+.1*(t.collectors??count('archive',b)));
 let saved=false;
 t.materials=t.materials.filter(o=>{
  const x=p.x-o.x,y=p.y-o.y,d=Math.hypot(x,y);
  if(d<15){
    const amount=Math.min(99999-b.stock[o.k],o.v);
    if(!amount)return false;
    t.picked||=[0,0,0];t.picked[o.k]+=amount;
    b.stock[o.k]+=amount;saved=true;
    G.Fx2.float(o.x,o.y-20,names[o.k]+' +'+amount,['#ffc990','#a9f5f8','#fcdf80'][o.k],1);return false}
  if(d<range){const q=Math.min(1,dt*240/d);o.x+=x*q;o.y+=y*q}
  return true;
 });
 if(saved)G.Save.save();
}
function draw(c,r){
 if(!r.tower?.materials?.length)return;
 c.save();
 for(const {x,y,k} of r.tower.materials){
   c.save();c.translate(Math.round(x),Math.round(y+Math.sin(r.time*4+x)*1.5));c.fillStyle='#191829';c.fillRect(-6,-7,12,10);
   c.fillStyle=['#eb9c55','#97d6db','#e9c872'][k];
   if(k===0){c.fillRect(-5,-6,10,3);c.fillRect(-5,-2,10,3)}
   if(k===1){c.fillRect(-5,-4,10,5);c.fillRect(-3,-6,6,3)}
   if(k===2){c.fillRect(-4,-6,8,8);c.fillStyle='#564931';c.fillRect(-2,-4,4,4)}
   c.fillStyle='#fff6ce';c.fillRect(-4,-6,5,1);c.restore();
 }
 c.restore();
}
function price(i){return data().ate?Math.round(dishes[i][2]*(progress().cleared>=2?.9:1)):0}
function eat(i){
 if(!available()||!Number.isInteger(i)||!dishes[i]||data().meal===i)return false;
 const cost=price(i);if(G.Save.data.coins<cost)return false;
 G.Save.data.coins-=cost;data().ate=true;data().meal=i;G.Save.save();return true;
}
function apply(r){
 if(!formal(r)||!available())return;
 const b=data(),s=r.stats;
 s.cdMul/=1+count('band',b)*.02;s.hpMax+=count('rest',b)*5;
 r.tower.collectors=count('archive',b);
 // 一次正式出发算一班。先结算本局增益，再换班，存档不会重复结算。
 shift(b);
 if(b.meal<0){G.Save.save();return;}
 const idx=b.meal,first=Math.floor(Math.random()*5);
 const buffs=idx===5?[first,(first+1+Math.floor(Math.random()*4))%5]:[idx];
 for(const id of buffs){
   const [,,,key,a]=dishes[id],val=idx===5?a/2:a;
   if(key==='crit')s.crit+=val;else if(key==='cdMul')s.cdMul/=1+val;else s[key]*=1+val;
 }
 s.hpMax=Math.round(s.hpMax);r.tower.meal=dishes[idx][0]+(idx===5?' · '+buffs.map(i=>dishes[i][1].split(' ')[0]||'').join('、')+' 半效':'');
 b.meal=-1;G.Save.save();
}
function need(k,b=data()){
 if(!Object.hasOwn(costs,k))return null;
 if(k==='sleep'&&b.sleep>=b.wing||['rest','band'].includes(k)&&b.wing<1||k==='archive'&&b.wing<2)return null;
 return costs[k][b[k]]||null;
}
function build(k){
 if(!available())return false;
 const c=need(k),b=data();if(!c||c.some((n,i)=>n>b.stock[i]))return false;
 b.stock=b.stock.map((n,i)=>n-c[i]);b[k]++;G.Save.save();return true;
}
const jobs=['band','rest','archive'];
function shift(b){
 const beds=Object.keys(b.staff).filter(i=>b.staff[i]==='sleep');
 for(const i of beds)b.mood[i]=Math.min(24,b.mood[i]+6+3*b.sleep);
 for(const i of Object.keys(b.staff)){
   if(!jobs.includes(b.staff[i]))continue;
   b.mood[i]=Math.max(0,b.mood[i]-6);
   if(b.mood[i]<6)b.staff[i]=count('sleep',b)<8*(1+b.sleep)?'sleep':'hall';
 }
}
function assign(i,k){
 const b=data();
 if(!available()||!Object.hasOwn(b.staff,i)||!['sleep','hall','band','rest','archive'].includes(k))return false;
 if(jobs.includes(k)&&b.mood[i]<6)return false;
 if(k!=='hall'&&(k==='sleep'?count(k)>=8*(b.sleep+1):!b[k]||count(k)>=2))return false;
 b.staff[i]=k;G.Save.save();return true;
}
const fmt=n=>String(n).padStart(2,'0');
const time=m=>fmt(Math.floor(m/60)%24)+':'+fmt(m%60);
let seconds=0,room='hall',note='',meal=-1,focus=0;
const night=m=>m%1440<420||m%1440>=1200;
const art='assets/tutorial-faces.png';
const namesOf=Object.fromEntries(rooms.map(([k,label])=>[k,label]));
const lvl=['主区','东区','北区'],tones={hall:'#82d8ff',food:'#ffc279',sleep:'#bda9ff',rest:'#8ee6bb',band:'#ff949d',archive:'#5edadd',crew:'#86d9ff',wing:'#ffd575'};
const glyphs=Object.fromEntries(rooms.map(([k,_,p])=>[k,p]));
Object.assign(glyphs,{crew:'M8 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M1 21a7 7 0 1 1 14 0M15 4a4 4 0 0 1 0 8m2 3q5 1 5 6',wing:'M4 21V4H20V21M9 6V18M15 6V18M3 21H21M12 10V14',lock:'M5 11h14v10H5zM8 11V7a4 4 0 1 1 8 0v4M12 15v2',plus:'M4 12h16M12 4v16',wood:'M4 10l10-6 6 3v7l-10 6-6-3zM4 10l6 3 10-6M10 13v7m-3-7v3',stone:'M2 17l4-9 7-5 6 3 3 10-6 4H9zM6 8l8 3 5-5M14 11l2 9m-7 0 5-9',metal:'M7 3h10l5 9-5 9H7l-5-9zM16 12a4 4 0 1 0-8 0 4 4 0 0 0 8 0',gold:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 6l4 6-4 6-4-6z',chair:'M5 3h14v9H5zM5 21l13-9M19 21L6 12M3 13h18'});
const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+glyphs[k]+'"/></svg>';
const btn=(key,label,cls='',disabled=false)=>'<button type="button" data-r="'+key+'" class="'+cls+'" '+(disabled?'disabled':'')+'>'+label+'</button>';
const ids=()=>Object.keys(data().staff);
const assigned=k=>ids().filter(i=>data().staff[i]===k);
const stockIcons=['wood','stone','metal','gold'];
const action=(k,l,disabled=false)=>btn(k,l,'go',disabled);
const canAfford=c=>!!c&&c.every((x,i)=>data().stock[i]>=x);
function portrait(i){
 const j=+i,src=j===2?G.TowerStory.schoolTomori:j<2?art:G.CHARS[G.Tower.roster[j]].look.file;
 return '<i aria-hidden="true" class="face f'+j+'"><img alt="" src="'+src+'"></i>';
}
function tick(dt){
 if(!available()||document.hidden)return;
 seconds+=dt;if(seconds<3)return;
 const b=data(),before=night(b.minutes);b.minutes+=Math.floor(seconds/3);seconds%=3;
 if(el?.open&&room==='sleep'&&before!==night(b.minutes))render();
 if(b.minutes%5===0)G.Save.save();
 if(el?.open)for(const a of el.querySelectorAll('[data-clock]'))a.textContent=time(b.minutes);
}
function card(k,label){
 const c=need(k);
 if(!c)return '';
 return '<div class="cost"><h4>建造材料 <small>持有 / 需要</small></h4><div>'+c.map((n,i)=>'<span class="'+(data().stock[i]<n?'low':'')+'">'+icon(stockIcons[i])+names[i]+'<b>'+data().stock[i]+' / '+n+'</b></span>').join('')+'</div>'+action('build-'+k,canAfford(c)?label:'建材不足',!canAfford(c))+'</div>';
}
function unit(k,f,n){
 const b=data(),dorm=k==='sleep',lock=b.wing<f,built=!lock&&(dorm?b.sleep>=f:k==='food'||k==='hall'||b[k]);
 const target=lock?'wing':k;
 const workers=assigned(k),cap=8*(b.sleep+1);
 const title=dorm&&f?'宿舍'+['','二期','三期'][f]:namesOf[k];
 let state=lock?'未连通':built?'运作中':dorm&&b.sleep<f-1?'需先扩建二期':canAfford(need(k))?'可建造':'待建造';
 let body='';
 if(built){
  if(dorm){state=(f===0?'入住 '+workers.length+' / '+cap:'铺位 +8');body=workers.slice(f*8,f*8+4).map(portrait).join('')}
  else if(k==='food'){state=b.meal<0?'营业中':'已备餐';body=b.meal>=0?dishes[b.meal][0]:b.ate?'选择套餐':'首餐免费'}
  else if(k==='hall'){state='管理中';body='已开放 '+(1+b.wing)+' / 3 区'}
  else{state='进驻 '+workers.length+' / 2';body=workers.map(portrait).join('')+'<i class="slot">＋</i>'.repeat(2-workers.length)}
 }
 const sel=room===target&&(room==='wing'?f===b.wing+1:!dorm||f===0);
 return '<div class="bay '+k+(built?' active':lock?' sealed':' blueprint')+(sel?' sel':'')+'" style="--h:'+tones[k]+'">'+
 btn('room-'+target,'<small>B'+(f+1)+' – 0'+n+'</small><strong>'+title+'</strong><span>'+state+'</span><div class="mark">'+icon(built?k:lock?'lock':'plus')+'</div><div class="occupants">'+body+'</div>','facility')+'</div>';
}
function floor(f,items){
 const b=data(),lock=b.wing<f;
 return '<div class="deck '+(lock?'closed':'')+'">'+btn(f?'room-'+(lock?'wing':items[0]):'room-hall','<b>B'+(f+1)+'</b>'+lvl[f],'lift')+items.map((k,i)=>unit(k,f,i+1)).join('')+'</div>';
}
function roster(k){
 const b=data(),all=k==='crew';
 return '<div class="rRoster">'+ids().map(i=>{
   const job=b.staff[i],on=all?focus===+i:job===k,v=b.mood[i];
   return btn((all?'focus-':'staff-')+i,portrait(i)+'<span><b>'+people[i]+'</b><small>'+(on&&!all?'移出':namesOf[job])+'</small><meter min="0" max="24" low="7" high="15" optimum="24" value="'+v+'"></meter><em>'+v+'/24</em></span>',on?'checked':'');
 }).join('')+'</div>';
}
function panel(){
 const b=data(),k=room,cap=8*(1+b.sleep),guests=assigned('sleep');
 const heading=k==='crew'?'人员调度':k==='wing'?'区域扩建':namesOf[k];
 let html='<h2>'+icon(k)+heading+'</h2>';
 if(note)html+='<div role="status">'+note+'</div>';
 if(k==='crew'){
  const current=b.staff[focus];
  return html+'<p>选中成员后安排去处。出发时值班消耗 6 点心情，低于 6 点会自动换下。</p>'+roster(k)+'<h4>'+people[focus]+'　/　调往</h4><div class="jobs">'+['hall','sleep',...jobs.filter(j=>b[j])].map(j=>btn('place-'+j,namesOf[j],current===j?'checked':'',current===j)).join('')+'</div>';
 }
 if(k==='food'){
   return html+'<p>全队共享一份套餐，仅在下一局探索生效。</p><div class="rMenu">'+dishes.map(([title,buff],i)=>btn('dish-'+i,'<b>'+title+'</b><small>'+buff+'</small><em>'+(i===b.meal?'已点':price(i)?price(i)+' 金':'免费')+'</em>',meal===i?'checked':'')).join('')+'</div>'+
    (b.meal>=0?'<p>已备好「'+dishes[b.meal][0]+'」。换餐不退还原费用。</p>':'')+
    action('eat',meal===b.meal?'已备好':price(meal)>G.Save.data.coins?'金币不足':(b.meal>=0?'确认换餐':'确认点餐')+'　'+(price(meal)?price(meal)+' 金':'首餐免费'),meal===b.meal||price(meal)>G.Save.data.coins);
 }
 if(k==='hall'||k==='wing'){
    const total=jobs.reduce((n,j)=>n+(b[j]?1:0),3);
    html+='<div class="summary"><span>已建成<b>'+total+'<small> / 6 间</small></b></span><span>在岗<b>'+jobs.reduce((n,j)=>n+count(j),0)+'<small> / '+ids().length+' 人</small></b></span><span>总铺位<b>'+cap+'<small> 位</small></b></span></div>';
    if(b.chair)html+='<div class="chair">'+icon('chair')+' 带回的折叠椅　× 1</div>';
    if(b.wing<2){
     html+='<h3>B'+(b.wing+2)+'　'+lvl[b.wing+1]+'扩建</h3><p>'+(b.wing?'开放收藏室与宿舍三期。':'开放排练室、休息室与宿舍二期。')+'靠近怪物掉落的建材即可拾取，撤退也能带回。</p>'+card('wing','开通'+lvl[b.wing+1]+'　→');
    }else html+='<h3>三区已连通</h3><p>选择左侧房间施工或调班。已进驻的成员会在出发时提供加成。</p>';
    return html;
 }
 if(k==='sleep'){
   const dark=night(b.minutes);
   html+='<h4>通铺　'+guests.length+' / '+cap+'<small>'+(dark?'已铺好':'铺盖已收起')+'</small></h4><div class="mats">'+Array.from({length:cap},(_,i)=>'<i class="'+(i<guests.length?(dark?'laid':'folded'):'')+'">'+(people[guests[i]]||'')+'</i>').join('')+'</div>';
   html+='<p>每次出发或休息，留宿成员恢复 '+(6+3*b.sleep)+' 点心情。</p>'+btn('resttime',dark?'睡到早上 07:00':'休息到晚上 20:00','outline');
   if(b.sleep<2)html+=b.wing<=b.sleep?btn('room-wing','先开通'+lvl[b.wing+1]+'　›','outline'):card('sleep','加铺 8 位　→　'+(cap+8)+' 位');
 }else{
    html+='<p>'+rooms.find(a=>a[0]===k)[3]+'</p>';
    if(!b[k])return html+card(k,'建造'+heading);
    html+='<h4>进驻　'+count(k)+' / 2 <small>'+({rest:'生命上限 +'+5*count(k),band:'攻速 +'+2*count(k)+'%',archive:'建材拾取距离 +'+10*count(k)+'%'})[k]+'</small></h4>';
 }
 return html+'<h4>成员安排 <small>点击调入或移出</small></h4>'+roster(k);
}
function render(){
 const b=data(),prev=el.querySelector('.rSide')?.scrollTop||0;
 const resources=[...b.stock,G.Save.data.coins].map((v,i)=>'<span>'+icon(stockIcons[i])+'<small>'+(names[i]||'金币')+'</small><b>'+v+'</b></span>').join('');
 const gains=['攻速 +'+count('band')*2+'%','生命 +'+count('rest')*5,'拾取 +'+count('archive')*10+'%'];
 el.innerHTML='<section class="rShell"><header>'+btn('close','‹　返回','back')+'<h1>地下室基建</h1><small>RiNG　/　BASE</small><div class="stocks">'+resources+'</div></header>'+
 '<main><section class="rMap"><div class="mapsig"><b>设施总览</b><span>地下室　<b data-clock>'+time(b.minutes)+'</b>　　手机　18:27</span></div>'+
 '<section class="floors">'+floor(0,['hall','food','sleep'])+floor(1,['band','rest','sleep'])+floor(2,['archive','sleep'])+'</section>'+
 '<div class="gains"><b>进驻加成</b>'+gains.map((v,i)=>'<span>'+icon(jobs[i])+v+'</span>').join('')+'</div></section>'+
 '<section class="rSide" style="--h:'+tones[room]+'">'+panel()+'</section></main>'+
 '<footer>'+btn('room-crew',icon('crew')+'人员调度',room==='crew'?'checked':'')+btn('album','星石相册')+btn('story','日常与水庭')+btn('tower','前往星门　↗','depart')+'</footer></section>';
 if(prev&&room==='sleep')el.querySelector('.rSide').scrollTop=prev;
}
function close(){if(el?.open){el.close();el.replaceChildren();G.Input.clear()}}
function open(k='hall'){
 if(!available()||!el)return;
 room=k;meal=Math.max(0,data().meal);note='';focus=0;render();G.Input.clear();if(!el.open)el.showModal();
}
if(el){
 el.oncancel=e=>{e.preventDefault();close()};
 el.onclick=e=>{
  const target=e.target.closest('[data-r]');if(!target||target.disabled)return;
  const [a,k]=target.dataset.r.split('-');note='';
  if(a==='close')return close();
  if(['album','story','tower'].includes(a)){
    close();if(a==='album')G.MapleAlbum.open();else if(a==='story')G.RingStory.library(()=>open());else G.TowerUI.open();return;
  }
  const b=data();
  if(a==='room'){room=k;el.querySelector('.rSide').scrollTop=0}
  if(a==='focus')focus=+k;
  if(a==='resttime'&&room==='sleep'){
    const target=night(b.minutes)?420:1200;
    b.minutes+=(target-b.minutes%1440+1440)%1440;seconds=0;
    for(const i of assigned('sleep'))b.mood[i]=Math.min(24,b.mood[i]+6+3*b.sleep);
    G.Save.save();note='留宿成员已休息。手机仍是 18:27。';
  }
  if(a==='dish')meal=+k;
  if(a==='eat')note=eat(meal)?'已备好，下一局生效。':'没有完成点餐。';
  if(a==='staff'||a==='place'){
    const i=a==='staff'?+k:focus,dest=a==='place'?k:b.staff[i]===room?'hall':room;
    note=assign(i,dest)?people[i]+'已调到'+namesOf[dest]+'。':jobs.includes(dest)&&b.mood[i]<6?'心情不足 6 点，请先回宿舍休息。':'位置已满，请先移出成员。';
  }
  if(a==='build'){
    const cost=need(k);
    if(build(k)){
     room=k==='wing'?'hall':k;
     note=(k==='wing'?lvl[b.wing]+'已开通':namesOf[k]+'施工完成')+'　'+cost.map((n,i)=>names[i]+' −'+n).join(' ');
    }else note='建材不足。';
  }
  render();
  if(a==='room'&&window.matchMedia?.('(max-width:800px)').matches)el.querySelector('.rSide').scrollIntoView({block:'nearest'});
 };
}
G.Residence={validate,available,drop,collect,draw,eat,apply,assign,build,need,tick,time,open,data,dishes,isOpen:()=>!!el?.open};
})();
