// 所有彩蛋按单次入塔记录，回看、训练和其他楼层不会带入状态。
(function(){
 'use strict';
 const G=window.G;
 const A='anon',S='sakiko',T='takamatsu-tomori',Y='nagasaki-soyo',R='shiina-taki';
 function state(r){
   const t=r.tower;
   if(t?.floor?.i!==2||t.training||G.freePractice)return null;
   return t.frontRow||(t.frontRow={clean:0,hit:false,quick:false,missed:false,rolls:new Set(),encore:false});
 }
 function start(r){
   const f=state(r);if(!f)return;
   f.hit=false;f.quick=r.wave>=11&&r.wave<=19&&f.clean>=2;
   if(r.wave===20&&[T,A,S].includes(r.tower.support?.id)){
     f.silent=3;f.missed=false;
     r.toastMsg('耳机里没有声音。支援暂时中断。','#ffbea6');
   }else f.silent=0;
   if(f.quick)r.toastMsg('试音机　「上一遍合格。再快一点。」','#f6c06c');
 }
 function hurt(r){
   const f=state(r);if(!f||r.phase!=='wave')return;
   f.hit=true;f.clean=0;f.quick=false;
 }
 function finish(r){
   const f=state(r);if(!f)return;
   f.clean=f.hit?0:f.clean+1;
   f.quick=false;f.silent=0;
 }
 function tick(r,dt){
   const f=r.tower?.frontRow;
   if(!f?.silent||r.phase!=='wave'||r.wave!==20)return;
   f.silent=Math.max(0,f.silent-dt);
   if(!f.silent){
     const who=r.tower.support?.id;
     r.toastMsg(({[T]:'灯　「……还在生气。手给我。」',[A]:'爱音　「……线接好了。听得到吧？」',[S]:'祥子　「……请再叫我一次。」'})[who]||'通讯恢复','#99eeff');
   }
 }
 function wait(r){
   const f=r.tower?.frontRow;
   if(!f?.silent||r.wave!==20)return false;
   f.missed=true;
   r.toastMsg('……只有纸带转动的声音。','#ffc7b8');
   return true;
 }
 function hit(r,z,who){
   if(who!==A||r.wave!==10||z.def.id!=='sentinel-2-1')return 1;
   const f=state(r);if(!f)return 1;
   if(!f.anon){
     f.anon=true;
     G.Fx2.float(G.Player.x,G.Player.y-42,'不许快进！  ×1.25','#ffb3ca',1.4);
   }
   return 1.25;
 }
 function strike(r,roll){
   const f=state(r);
   if(!f||r.wave!==25||!r.bossAlive?.def.guardian)return false;
   if(roll.name==='左送纸辊'||roll.name==='右送纸辊'){
     f.rolls.add(roll.name);
     if(f.rolls.size===2)r.toastMsg('送纸停了。还有一排针在动。','#fcd482');
   }
   if(roll.name!=='主轴玻璃'||f.rolls.size!==2||!r.tower.interlude||f.encore)return false;
   f.encore=true;
   // 只让镜中鼓手退场。保留标准唤醒、通关与掉落入口，不额外发第二份奖励。
   const z=r.bossAlive;
   z.hp=0;G.Zombies.kill(z,r);
   return true;
 }
 function dialogue(r,id){
   const f=state(r);if(!f||r.phase!=='wave')return;
   const w=r.wave,front=r.charId;
   let key,text;
   if(w===20){
     key='alone';text=({[A]:'……胶带在我这里。',[S]:'……左边那块，我来。',[T]:'我还没说完。',[Y]:'……袖子，卡住了。',[R]:'喂，后面那卷别放！'})[id];
   }else if(w===10&&front===A&&id===S){
     key='tape';text='千早同学，这次我会听到最后。';
   }else if(w>=6&&w<=9&&id===T){
     key='sketch';text='检票员的左手……有六个关节。';
   }else if(w>=11&&w<=14&&front===T&&id===A){
     key='guitar';text='灯灯，换气那儿我再弹一遍哦。';
   }else if(w===16&&front===A&&id===Y){
     key='cone';text='小爱音，你还拿着那个蛋筒啊。';
   }else if(w>=21&&w<=24&&id===R){
     key='return';text='……上次坐这儿，真看不见鼓。';
   }else if(w===25&&front===A&&id===S){
     key='duo';text='你去左边吧。右边的线我来拔。';
   }else if(w===25&&id===T){
     key='song';text='……这次，想让立希听我唱完。';
   }
   if(!text||f[key])return;
   f[key]=true;return text;
 }
 function bonusScene(){
   const lines=[
    ['N','最后一排针落下去，扎穿了空白的纸。鼓声停了。'],
    ['R','……你们打歪了吧？我还在这儿呢。'],
    ['A','对呀。你再往左挪一点，我要看后面。'],
    ['N','玻璃背后，那张一直没卖出去的票掉了下来。座位那一栏印着「鼓手席」。'],
    ['T','立希。要撕吗？'],
    ['R','……嗯。副券给我。'],
    ['N','灯沿着小孔撕了两次，还是撕偏了。立希把毛边压平，塞进了手机壳里。']
   ];
   const names={N:'',A:'千早爱音',T:'高松灯',R:'椎名立希'},title='鼓手席';
   const pages=lines.map(([id,text],j)=>({id,n:38.8,line:j+1,who:names[id],text,heading:title,castOn:'ATR',mood:j===5?'h':'n',face:j===5?3:0,fx:j===3?'click':'',lead:0,pause:.35,dur:Math.max(2,text.length*.16+.9)}));
   return {n:38.8,key:'ring-38.8',title:'幕间　'+title,place:'f3empty',location:'守层者战后',pages,cast:'ATR',theatre:true};
 }
 function coda(r,next){
   if(!r.tower.frontRow?.encore)return next();
   const scene=G.RingStory.parts[38.8];
   G.RingStory.backdrop(scene.place);
   G.RingStory.play([38.8],next);
 }
 G.FactoryStory={start,finish,hurt,tick,wait,hit,strike,dialogue,coda,bonusScene};
})();
