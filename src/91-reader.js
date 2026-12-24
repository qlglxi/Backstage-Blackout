(()=>{
const G=window.G;
const skin=document.createElement('style');
skin.textContent=`
#ringChapters .packStatus{padding:9vh 6vw;text-align:center;font:18px 'Microsoft YaHei',sans-serif;color:#ffdfbc}
#edition{width:min(1000px,94vw);padding:0;border:1px solid #eadbc35c;border-radius:21px;background:#171726;color:#fff7ea;box-shadow:0 20px 100px #050612b3;font:16px "Microsoft YaHei",sans-serif;max-height:94vh;overflow:auto; margin:auto}
#edition::backdrop{background:#090918cb;backdrop-filter:blur(11px)}
#edition main{padding:clamp(19px,4vw,50px);background:radial-gradient(ellipse at 85% 0,#473044aa,transparent 63%)}
#edition small{color:#e0bea1;letter-spacing:.14em;font-size:12px}#edition h1{font-size:clamp(25px,4vw,47px);font-weight:500;letter-spacing:.09em;margin:9px 0 5px}#edition p{font-size:14px;color:#cec7d2;line-height:1.65;margin:8px 0 19px}
#edition button,#readEntry{cursor:pointer;background:#ffffff0a;color:#fdf3e6;border:1px solid #ffffff30;border-radius:9px;padding:12px 18px;font:inherit;transition:.2s}#edition button:hover,#readEntry:hover{border-color:#ffdc9f;background-color:#514455;transform:translateY(-2px)}
#edition section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(175px,42%),1fr));gap:12px;margin:19px 0}
#edition .book{text-align:left;background-size:cover;background-position:center;min-height:clamp(116px,27vh,240px);padding:15px;display:flex;flex-direction:column;align-items:start;justify-content:end}
#edition b{font-size:21px;margin:4px 0 10px}#edition em{font:12px monospace;color:#ffe9c6}
#edition nav{display:flex;gap:9px;flex-wrap:wrap;align-items:center}
#edition nav .gold{background:#f1cfa8;color:#291f29;font-weight:700}
#readEntry{position:fixed;z-index:90;top:10px;left:12px;font:14px "Microsoft YaHei";background:#251f36de;padding:8px 14px}
#edition .scenes{display:grid;grid-template-columns:repeat(auto-fit,minmax(195px,1fr));gap:7px;margin-bottom:18px}#edition .scenes button{text-align:left;font-size:14px}
#edition button{height:auto;white-space:normal}
@media(max-width:680px){#edition section{grid-template-columns:1fr 1fr}#edition .book{min-height:140px;padding:10px}#edition main{padding:16px}#edition nav button{padding:10px;font-size:14px}#edition small{letter-spacing:.05em}#edition .scenes{grid-template-columns:1fr 1fr}#edition .scenes button{padding:9px;font-size:13px}}
`;
document.head.append(skin);
const box=document.createElement('dialog'),entry=document.createElement('button');
box.id='edition';entry.id='readEntry';entry.hidden=true;entry.textContent='✦　个人篇';document.body.append(box,entry);
let launch;
const R=G.RingStory,names=['高松灯','长崎爽世','椎名立希','三角初华'],titles=['等明天','第六把椅子','第一排正中间','一间双人房'],bgs=['grove','tide','factory','shore'];
const time=arr=>{let t=Math.round(arr.reduce((v,s)=>v+(s.theatre?s.pages.reduce((x,p)=>x+p.dur+p.pause+.14,0):0),0));return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')};
const button=(id,text,cls='')=>'<button class="'+cls+'" data-i="'+id+'">'+text+'</button>';
G.openEdition=function(start=()=>{},f=0){
 if(!launch)launch=start;
 const show=i=>G.openEdition(start,i);
 const scenes=f&&R.sequence(f);
 const cards=names.map((name,i)=>'<button class="book" data-i="'+(i+1)+'" style="background-image:linear-gradient(0deg,#110f22 1%,#110f22d6 30%,#110f2225 95%),url('+R.backdrop(bgs[i])+')"><small>0'+(i+1)+'　'+titles[i]+'</small><b>'+name+'</b><em>▶ '+time(R.sequence(i+1))+'</em></button>').join('');
 box.innerHTML='<main><small>STARSTONE　 v0.5.0　 /　'+(f?'PERSONAL STORY　0'+f:'STORIES　01 — 04')+'</small><h1>'+(f?names[f-1]+' · '+titles[f-1]:'星石之塔')+'</h1><p>'+(f?'选择起点后连续观看。四格可手动翻阅，跳过可返回本页。':'四篇个人故事　·　1,604 句日语配音　·　11 篇幕间四格<br>点击人物进入剧场。选择「进入游戏」可从头开始登塔。')+'</p>'+(f?'<div class="scenes">'+scenes.map((s,i)=>button('p'+i,String(i+1).padStart(2,'0')+'　'+s.title.split('　').at(-1)+'　'+(s.theatre?time([s]):'四格'))).join('')+'</div>':'<section>'+cards+'</section>')+'<nav>'+(f?button('p0','▶　从头观看','gold')+button(0,'返回篇目'):button('start','进入游戏　→','gold')+button('lib','回顾与日常')+button('menu','游戏主菜单'))+'</nav><p style="margin:15px 0 0;font-size:12px">日语合成配音　·　中文字幕　 /　离线逐句或联网 Live2D　 /　回放不影响通关进度<br>VOICEVOX　春日部つむぎ、四国めたん、中国うさぎ、波音リツ、雨晴はう、ずんだもん</p></main>';
 box.onclick=e=>{const v=e.target.closest('button')?.dataset.i;if(!v)return;box.close();
 if(v==='start')launch();else if(v==='lib')R.library(()=>show(0));else if(v[0]==='p'){const back=()=>show(f);back.backToIndex=true;R.play(scenes.slice(+v.slice(1)).map(s=>s.n),back)}
 else if(v!=='menu')show(+v)};
 if(!box.open)box.showModal();
};
entry.onclick=()=>G.openEdition();
setInterval(()=>entry.hidden=!(G.game?.screen==='menu'&&!G.freePractice&&!document.querySelector('dialog[open]')),350);
})();
