// 第二、三幕。长场次复用人偶舞台工程，四格独立排版，预览不会发放奖励。
(function(){
'use strict';
const G=window.G,root=document.getElementById('ringChapters');
const names={A:'千早爱音',S:'丰川祥子',T:'高松灯',Y:'长崎爽世',N:'',M:'陌生人',P:'手机'};
const covers={12:'assets/strips/12.webp',14:'assets/strips/14.webp',17:'assets/strips/17.webp',22:'assets/strips/22.webp',23:'assets/strips/23.webp',24:'assets/strips/24.webp'};
const parts={};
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
// 纯平面舞台，局内绘制与导出工程使用同一底图。
function backdrop(k){
 if(G.StageBackgrounds[k])return G.StageBackgrounds[k];
 const can=document.createElement('canvas');can.width=1672;can.height=941;const c=can.getContext('2d');
 if(!can.toDataURL)return G.StageBackgrounds.ring;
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
 if(root){root.classList.remove("rReader","zoom","read");root.replaceChildren();root.onclick=null;root.oncancel=null}
 G.Input.clear();
}
function modal(html,doAction,exit){
 root.innerHTML=html;root.onclick=e=>{const b=e.target.closest('[data-page]');if(b)doAction(b.dataset.page)};
 root.oncancel=e=>{e.preventDefault();exit()};G.Input.clear();if(!root.open)root.showModal();
}
const btn=(v,t,cl='')=>'<button type="button" data-page="'+v+'" class="'+cl+'">'+t+'</button>';
function comic(s,next,stop){
 const lines=s.pages.map(({text,who},i)=>{
   const extra=({14:{2:'丰川祥子',3:'收据'},17:{3:'千早爱音'},23:{3:'画面'},24:{3:'千早爱音'}})[s.n]?.[i];
   const [first,last]=text.split('　／　');
   return '<li><b>0'+(i+1)+'　'+who+'</b>'+first+(last?(extra?'<b>'+extra+'</b>':'<br>')+last:'')+'</li>';
 }).join('');
 const exit=()=>{hide();stop()};
 root.classList.add('rReader');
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

function play(ids,done=()=>{}){
 if(!root||G.freePractice)return done();
 const list=ids.slice();
 function next(){
   const s=parts[list.shift()];if(!s)return done();
   if(!s.theatre)return comic(s,next,done);
   backdrop(s.place);
   G.Director.chapter(s,next,done,list.length?'下一场':'继续游戏');
 }
 next();
}
function library(back=()=>{}){
 if(!root)return;
 const close=()=>{hide();back()};
 const rows=Object.values(parts).map(s=>btn(s.n,(s.theatre?'':'<img alt="" src="'+covers[s.n]+'">')+'<small>'+(s.theatre?'Live2D　/　离线逐句':'幕间四格')+'</small>'+s.title)).join('');
 modal('<header><h1>日常与水庭</h1>'+btn('exit','返回　×')+'</header><section class="rLibrary">'+rows+'</section><footer>'+btn('strips','六篇四格')+btn('10-19','连看地下室篇')+btn('20-28','连看水庭篇','solid')+'</footer>',v=>{
   if(v==='exit')return close();hide();
   if(v==='strips')return play(Object.keys(covers),()=>library(back));
   const [a,b]=v.split('-').map(Number);play(Array.from({length:(b||a)-a+1},(_,i)=>i+a),()=>library(back));
 },close);
}
const waves={'F2/1':[20,21],'F2/5':[22],'F2/10':[23],'F2/15':[24],'F2/20':[25],'F2/25':[26],'F2/after':[27,28]};
function arrival(){
 const b=G.Residence.data();if(b.done||!root)return;
 play([10,11,12,13,14,15,16,17,18,19],()=>{
   b.done=true;b.minutes=Math.max(22*60,b.minutes);G.Save.save();G.Residence.open('food');
 });
}
G.RingStory={parts,play,waves,library,strips:()=>play(Object.keys(covers),library),arrival,backdrop,isOpen:()=>!!root?.open};
})();
