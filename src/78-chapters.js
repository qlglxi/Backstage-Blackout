// 第一至四层。长场次复用人偶舞台工程，四格独立排版，预览不会发放奖励。
(function(){
'use strict';
const G=window.G,root=document.getElementById('ringChapters');
const names={A:'千早爱音',S:'丰川祥子',T:'高松灯',Y:'长崎爽世',N:'',M:'陌生人',P:'手机'};
const covers=G.StarBook.covers;
const parts={...G.Later,38.8:G.FactoryStory.bonusScene()};
for(const block of G.RingScript.trim().split(/\n\s*\n/)){
 const [header,...lines]=block.split('\n'),[number,heading,place,cast]=header.split('|'),n=+number;
 const pages=lines.map((str,i)=>{
   const id=str[0],mood=str[1]===' '?'n':str[1],text=str.slice(str.indexOf(' ')+1);
   const face=place==='comic'?+mood:mood==='h'?3:mood==='!'?2:mood==='s'||mood==='c'||mood==='w'&&id!=='T'?1:0;
   const fx=id==='P'||id==='M'?'chat':mood==='!'?'eyes':'';
   return {id,n,who:names[id],mood,face,text,heading,line:i+1,fx,lead:0,pause:id==='N'?.55:.2,dur:Math.max(2,.81+text.length*.166)};
 });
 parts[n]={key:'ring-'+n,n,title:n+'　'+heading,place,pages,cast,theatre:place!=='comic'};
}
for(const s of Object.values(parts))if(s.theatre)s.pages.forEach(G.cueRingVoice);
// 纯平面舞台，局内绘制与导出工程使用同一底图。
function backdrop(k){
 if(G.StageBackgrounds[k])return G.StageBackgrounds[k];
 const can=document.createElement('canvas');can.width=1672;can.height=941;const c=can.getContext('2d');
 if(!can.toDataURL)return G.StageBackgrounds.ring;
 if(k.startsWith('f3')||k.startsWith('f4')){
   if(k.startsWith('f4'))G.Locations.hotel(c,k);else G.Locations.auditorium(c,k);
   return G.StageBackgrounds[k]=can.toDataURL('image/jpeg',.83);
 }
 if(['factory','shore','sunset'].includes(k)){
   G.Locations.scene(c,k,1672,941);
   return G.StageBackgrounds[k]=can.toDataURL('image/jpeg',.81);
 }
 const [bg,light,accent,title]={
  food:['#4e2735','#b16a53','#ffd995','星 屑 食 堂'],
  sleep:['#1c203e','#4f507c','#ffe3ac','宿 舍　 /　 夜 间'],
  tide:['#14364e','#347484','#b9f8ec','潮 汐 水 庭'],
  living:['#292339','#673a52','#f8c8a1','RiNG　 /　 B1']
 }[k]||['#292339','#673a52','#f8c8a1','RiNG'];
 c.fillStyle=bg;c.fillRect(0,0,1672,941);c.fillStyle=light;c.fillRect(0,138,1672,601);
 c.strokeStyle=accent;c.lineWidth=2;
 for(let i=0;i<28;i++){
   c.beginPath();c.globalAlpha=.21;
   if(k==='tide')c.ellipse(836,554,132+i*42,33+i*13,0,0,Math.PI*2);
   else c.arc(1360,318,34+31*i,0,Math.PI*2);
   c.stroke();
 }
 c.globalAlpha=.9;c.fillStyle=accent;c.textAlign='left';c.font='bold 34px sans-serif';c.fillText(title,78,88);
 c.font='22px monospace';c.textAlign='right';c.fillText(k==='tide'?'02   /   TEA GARDEN':'B1   /   RiNG',1590,87);
 c.lineWidth=3;c.strokeRect(31,31,1610,879);
 for(let j=0;j<64;j++){const x=(j*713)%1592+36,y=(j*479)%535+158;c.globalAlpha=.55;c.font=(j%3?13:27)+'px serif';c.fillText('✦',x,y)}
 c.globalAlpha=1;G.StageBackgrounds[k]=can.toDataURL('image/jpeg',.86);return G.StageBackgrounds[k];
}
function hide(){
 if(root?.open)root.close();
 if(root){root.classList.remove('ticketStrip',"rReader","zoom","read","captioned");root.replaceChildren();root.onclick=null;root.oncancel=null}
 G.Input.clear();
}
function modal(html,doAction,exit){
 root.innerHTML=html;root.onclick=e=>{const b=e.target.closest('[data-page]');if(b)doAction(b.dataset.page)};
 root.oncancel=e=>{e.preventDefault();exit()};G.Input.clear();if(!root.open)root.showModal();
}
const btn=(v,t,cl='')=>'<button type="button" data-page="'+v+'" class="'+cl+'">'+t+'</button>';
function comic(s,next,stop){
 const lines=s.pages.map(({text,who,action,dialogue},i)=>{
   if(action){
     const speech=dialogue.map(d=>'<b>'+d.who+'</b>'+d.text).join('<br>');
     return '<li><b>0'+(i+1)+'</b><span class="panelNote">'+action+'</span>'+speech+'</li>';
   }
   const extra=({14:{2:'丰川祥子',3:'收据'},17:{3:'千早爱音'},23:{3:'画面'},24:{3:'千早爱音'}})[s.n]?.[i];
   const [first,last]=text.split('　／　');
   return '<li><b>0'+(i+1)+'　'+who+'</b>'+first+(last?(extra?'<b>'+extra+'</b>':'<br>')+last:'')+'</li>';
 }).join('');
 const exit=()=>{hide();stop()};
 root.classList.add('rReader');root.classList.toggle('ticketStrip',!!s.pages[0].action);root.classList.toggle('captioned',s.n>28);
 modal('<header><h1><small>幕间四格　/　'+s.n+'</small>'+s.title.slice(3)+'</h1>'+btn('exit','跳过本段')+'</header>'+
 '<section class="stripArt"><button data-page="zoom" aria-label="放大或缩小漫画"><img src="'+covers[s.n]+'" alt="'+s.title+'"></button></section>'+
 '<ol class="lines">'+lines+'</ol><footer>'+btn('text','文字版')+btn('bigger','放大')+btn('next','继续　→','solid')+'</footer>',a=>{
   const by=k=>root.querySelector('[data-page="'+k+'"]');
   if(a==='text'){
    const read=root.classList.toggle('read');by('text').textContent=read?'漫画版':'文字版';by('bigger').hidden=read;return;
   }
   if(a==='bigger'||a==='zoom'){
    const zoom=root.classList.toggle('zoom');by('bigger').textContent=zoom?'适应窗口':'放大';root.querySelector('.stripArt').scrollTo(0,0);return;
   }
   if(a==='next'){hide();next()}else exit();
 },exit);
 root.querySelector('img').onerror=()=>{root.classList.add('read');root.querySelector('[data-page="text"]').hidden=true;root.querySelector('[data-page="bigger"]').hidden=true};
}

const sequence=f=>G.StarBook.floors[f-1]||[];
const main=G.StarBook.floors.flat();
const entries=main.concat(G.StarBook.rooms);
const catalog=Object.fromEntries(entries.map(s=>[s.n,s]));
for (const n of [38.8,40.1,40.2,40.3,50.8,52])if(parts[n])catalog[n]=parts[n];
Object.assign(parts,catalog);
const archive=Object.fromEntries(Object.entries(catalog).filter(([n])=>+n<100));

// Keep combat paused via the same modal used for comics until the scene is ready.
function present(scene,next,stop,lastLabel){
 const launch=()=>G.Director.chapter(scene,next,stop,lastLabel);
 if(!G.StarBook.missing(scene).length)return launch();
 let current=true;
 const end=()=>{current=false;hide()};
 const cancel=()=>{end();stop()};
 const open=()=>{
   modal('<header><h1>'+scene.title+'</h1></header><section class="packStatus">正在载入日语配音…</section><footer>'+btn('exit','跳过本段')+'</footer>',cancel,cancel);
   G.StarBook.load(scene).then(()=>{
     if(!current)return;
     end();launch();
   },()=>{
     if(!current)return;
     modal('<header><h1>'+scene.title+'</h1></header><section class="packStatus">配音载入失败，可重试或仅看字幕。</section><footer>'+btn('exit','跳过')+btn('silent','仅看字幕')+btn('retry','重试','solid')+'</footer>',action=>{
       if(action==='retry')return open();
       if(action==='silent'){end();G.Director.chapter({...scene,pages:scene.pages.map(p=>({...p,cue:null}))},next,stop,lastLabel)}
       else cancel();
     },cancel);
   });
 };
 open();
}
function play(ids,done=()=>{},pool=catalog){
 if(!root||G.freePractice)return done();
 const list=ids.slice();
 function next(){
   const s=pool[list.shift()];if(!s)return done();
   if(!s.theatre)return comic(s,next,done);
   backdrop(s.place);
   present(s,next,done,list.length?'下一场':done.backToIndex?'返回目录':'继续游戏');
 }
 next();
}
function library(back=()=>{}){
 if(!root)return;
 const close=()=>{hide();back()};
 const sorted=main.concat([38.8,40.1,40.2,40.3,50.8,52].map(n=>archive[n]).filter(Boolean));
 const cleared=G.Tower.progress().cleared;
 const team='AS'+'TYRU'.slice(0,cleared);
 const rooms=G.StarBook.rooms.filter(s=>[...s.cast].every(id=>team.includes(id)));
 const rows=sorted.concat(rooms).map((s,i)=>btn(s.n,(s.theatre?'':'<img alt="" src="'+covers[s.n]+'">')+'<small>'+(i>=sorted.length?'地下室日常':i>=main.length?'番外':s.theatre?'剧场':'幕间四格')+'</small>'+s.title.split('　').at(-1))).join('');
 modal('<header><h1>剧情回顾</h1>'+btn('exit','返回　×')+'</header><section class="rLibrary">'+rows+'</section><footer>'+btn('strips','全部四格')+btn('rooms','日常 '+rooms.length+'/15')+['灯','爽世','立希','初华'].map((name,i)=>btn('f'+(i+1),name)).join('')+'</footer>',v=>{
   if(v==='exit')return close();
   hide();
   const again=()=>library(back);again.backToIndex=true;
   const ids=v==='strips'?Object.keys(covers):v==='rooms'?rooms.map(s=>s.n):v[0]==='f'?sequence(+v[1]).map(s=>s.n):[+v];
   play(ids,again);
 },close);
}
// Keep sequence order even when old numeric scene IDs are no longer chronological.
// Remove the old wave-25 fallback: the meeting now happens at wave 9.
G.TowerStory.templates={...G.TowerStory.builtins};
for (const key of ['F1/5','F1/11','F1/16','F1/21','F1/25'])delete G.TowerStory.builtins[key];
for(const [key,n] of [['chapter1',1],['opening',5],['F1/20',6],['F1/after',9]]){
  G.TowerStory.builtins[key]=catalog[n];
}
G.TowerStory.opening=catalog[5].pages;
G.TowerStory.after[0]=catalog[9].pages;
const waves={chapter1:[1],opening:[5]},half=[];
G.StarBook.floors.forEach((scenes,i)=>{
 for(const s of scenes){
   if(s.mid){half[i]=s.n;continue}
   if(i===0&&(s.n===1||s.n===5||s.n>=10))continue;
   const key='F'+(i+1)+'/'+(s.wave===26?'after':s.wave);
   (waves[key]??=[]).push(s.n);
 }
});


function arrival(){
 const b=G.Residence.data();if(b.done||!root)return;
 play([10,11,12,13,14,15,16,17,18,18.1,19],()=>{
   b.done=true;b.minutes=Math.max(22*60,b.minutes);G.Save.save();G.Residence.open('food');
 });
}
// 确认继承之后进入拍摄。刷新时从拍摄继续，回放不写入进度。
function homecoming(){
 const p=G.Tower.progress(),i=p.homecoming;
 if(i!==2&&i!==3)return;
 G.MapleAlbum.later(i,true,()=>{
   p.homecoming=null;G.Save.save();
   play([],()=>{G.game.toMenu();G.UI.toast((i===2?'立希':'初华')+'回到了 RiNG　·　合影已收录')});
 });
}
// 第一至四层回放入口。观看回放不修改通关和合影状态，战斗使用原有独立试玩档。
function frontRow(four=false){
 if(!root)return;
 const second=four===2,level=second?2:four?4:3;
 const list=sequence(level);
 const scenes=list.map((s,i)=>'<button data-page="'+s.n+'"><small>'+String(i+1).padStart(2,'0')+'　'+(s.n===38.8?'隐藏幕间 · 鼓手席':s.n===50.8?'隐藏幕间 · 挡光两次':s.theatre?(s.location||({food:'星屑食堂',ring:'RiNG 地下室',sleep:'宿舍',tide:'水庭'})[s.place]||'幕间').split(' · ')[0]:'幕间四格')+'</small><strong>'+s.title.slice(s.title.indexOf('　')+1)+'</strong></button>').join('');
 const back=()=>{hide();root.classList.remove('frontRow')};
 root.classList.add('frontRow');
 modal('<div class="frontScroll"><section class="frontHero">'+(second?
 '<img src="'+covers[23]+'" alt="爽世递来的红茶"><article>'+
 '<small>星 石 之 塔　 /　 第 二 层　 ·　 长 崎 爽 世 篇</small><h1>第六把椅子</h1>'+
 '<p>「爽世世。要是你们都留在这里，<br>　我该去哪里呀？」</p>':four?
 '<img src="'+G.MapleAlbum.uikaPhoto+'" alt="初华与爱音、祥子在海边的长凳上合影"><article>'+
 '<small>星 石 之 塔　 /　 第 四 层　 ·　 三 角 初 华 篇</small><h1>一间双人房</h1>'+
 '<p>「小祥，明天早上，<br>　几点叫你？」</p>':
 '<img src="'+G.MapleAlbum.takiPhoto+'" alt="立希举着灯的速写，与爱音、灯和祥子一起合影"><article>'+
 '<small>星 石 之 塔　 /　 第 三 层　 ·　 椎 名 立 希 篇</small><h1>第一排正中间</h1>'+
 '<p>「她说，要是真有那么一天，<br>　给她自己留一张就好。」</p>')+
 '<div>'+btn('all','▶　从头看','solid')+btn('trial','进入第 '+level+' 层　→')+'</div></article></section>'+
 '<section class="frontNav"><div><h2>场次选择</h2><p>'+list.filter(s=>s.theatre).length+' 场剧场　 /　 '+list.filter(s=>!s.theatre).length+' 篇幕间四格</p></div><div>'+(second?btn('other','立希篇')+btn('four','初华篇'):btn('second','爽世篇')+btn('other',four?'立希篇':'初华篇'))+btn('strips','只看四格')+btn('menu','回到 RiNG')+'</div></section>'+
 '<section class="frontScenes">'+scenes+'</section><p class="frontInfo">日语合成配音　·　中文字幕　｜　Live2D 需联网。离线逐句支持重听、自动播放和方向键翻页。试玩使用独立存档。<br>VOICEVOX　春日部つむぎ、四国めたん、中国うさぎ、波音リツ、雨晴はう、ずんだもん</p></div>',v=>{
  back();
  if(v==='other')return frontRow(!four);
  if(v==='second'||v==='four')return frontRow(v==='second'?2:true);
  if(v==='trial'){window.location.hash='trial'+level;window.location.reload();return}
  if(v==='menu')return;
  const seq=v==='all'?list.map(s=>s.n):v==='strips'?list.filter(s=>!s.theatre).map(s=>s.n):[+v];
  const again=()=>frontRow(four);again.backToIndex=true;
  play(seq,again);
 },back);
 root.querySelector('.frontScroll').scrollTop=0;
}

G.RingStory={half,catalog,archive,covers,sequence,frontRow,homecoming,parts,play,waves,library,strips:()=>play(Object.keys(covers),library),arrival,backdrop,isOpen:()=>!!root?.open};
})();
