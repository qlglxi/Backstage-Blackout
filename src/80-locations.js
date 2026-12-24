// Factory / Sunset set. Maps use world units, stage backgrounds are rendered once per location.
(function(){
'use strict';
const G=window.G,W=G.World,P=G.Player,Z=G.Zombies,pi=Math.PI,tau=2*pi;
const box=(c,x,y,w,h,k)=>{c.fillStyle=k;c.fillRect(Math.round(x),Math.round(y),w,h)};
function disc(c,x,y,r,k){c.fillStyle=k;c.beginPath();c.arc(x,y,r,0,tau);c.fill()}
function line(c,x,y,X,Y,col,w=1){
 c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.strokeStyle=col;c.lineWidth=w;c.stroke();
}
function cog(c,x,y,r,k,inside){
 c.save();c.translate(x,y);for(let i=0;i<12;i++){c.rotate(pi/6);box(c,-r*.11,-r,r*.22,r*.26,k)}
 disc(c,0,0,.84*r,k);disc(c,0,0,.62*r,inside);
 for(let i=0;i<3;i++){c.rotate(pi/3);box(c,-.08*r,-.68*r,.16*r,1.36*r,k)}
 disc(c,0,0,.29*r,k);disc(c,0,0,.115*r,inside);c.restore();
}
function scene(c,k,w,h){
 c.save();c.scale(w/1440,h/810);
 const plant=k==='factory',night=k==='sunset';
 const g=c.createLinearGradient(0,0,0,810);
 const add=(...a)=>a.forEach((v,i)=>g.addColorStop(i/(a.length-1),v));
 if(plant)add('#152131','#2f5759','#c98e58','#282431');else if(night)add('#13193b','#523d76','#ec8975','#213450','#0e172c');else add('#4e76ad','#edabab','#ffe59a','#556793','#1d2c50');
 box(c,0,0,1440,810,g);
 if(plant){
  for(let j=0;j<10;j++){
   const x=j*154-21;
   box(c,x,62,140,380,'#d7cba64a');
   for(let i=0;i<6;i++)box(c,x,i*64+62,140,4,'#151e2bcc');
   box(c,x+67,62,5,380,'#273644');box(c,x+140,0,13,680,'#182637');
   if(j%2){line(c,x,0,x,126,'#19263a',6);disc(c,x,129,40,'#ffd37845');disc(c,x,129,17,'#fff5c4')}
   cog(c,x,465+(j%2)*60,113,'#18283b','#48545a');
   cog(c,x+65,565,43,'#cd8951','#272b37');
  }
  for(const y of [36,505,602]){box(c,0,y,1440,24,'#122130');box(c,0,y,1440,4,'#b87c46');for(let x=0;x<1440;x+=27)disc(c,x,y+12,4,'#916c59')}
  for(let x=0;x<1460;x+=216)box(c,x,508,101,5,'#ffbe6e');
  for(let i=0;i<36;i++)line(c,i*140-1620,810,720,470,'#e9b58442',3);
 }else{
  const y=night?425:322;
  for(let i=4;i>0;i--)disc(c,1060,y,68+30*i,'#ffda9d18');
  disc(c,1060,y,67,'#fff1bd');
  box(c,0,410,1440,400,night?'#233658':'#47668a');
  for(let i=0;i<450;i++){
   const x=i*307%1460,Y=411+i*71%377;
   box(c,x,Y,15+i%81,2+i%4,Math.abs(x-1043)<100+(Y-410)*.48?'#ffd08385':'#abc6ee36');
  }
  for(let i=0;i<60;i++){const x=i*201%1500;box(c,x,395-i%5*4,63,i%5*4+14,'#3c405c')}
  for(let i=0;i<13;i++){
   const y=548+i*21;box(c,0,y,1440,19,i%2?'#422f44':'#513949');box(c,0,y,1440,2,'#ba7762');
  }
  for(let x=-15;x<1550;x+=240){box(c,x,434,24,170,'#25263b');box(c,x,433,24,5,'#ec9e78')}
  for(const y of [450,511])box(c,0,y,1440,10,'#372c42');
  for(let x=0;x<1480;x+=40){
   const a=t=>48+Math.sin(t/1440*pi)*100;
   line(c,x,a(x),x+40,a(x+40),'#221b34',4);
   if(x%120===0){disc(c,x,a(x)+12,23,'#ffd38a45');disc(c,x,a(x)+12,9,'#ffedba')}
  }
  for(let i=0;i<7;i++){const x=160+i*79,y=185+Math.cos(i)*30;line(c,x,y,x+13,y+8,'#413446',3);line(c,x+13,y+8,x+25,y+1,'#413446',3)}
  box(c,112,196,12,360,'#232339');box(c,50,169,143,76,'#232339');box(c,56,175,130,63,'#fceac8');
  c.fillStyle='#472c3d';c.font='bold 27px sans-serif';c.fillText('海景房',77,216);
 }
 c.restore();
}
function surface(c,f,w,h){
 const factory=f.i===2;
 box(c,0,0,w,h,f.base);
 if(factory){
  for(let y=0;y<h;y+=64)for(let x=0;x<w;x+=96){
   box(c,x+1,y+1,94,62,(x+y)%5?'#2b3541':'#303947');
   box(c,x+2,y+1,92,1,'#4d525d');
   for(let dx of [6,90])for(const dy of [6,58])box(c,x+dx,y+dy,2,2,'#18212b');
  }
  for(let x=96;x<w;x+=320)for(let y=155;y<h;y+=288){
   cog(c,x,y,43,'#384653','#26303b');cog(c,x+56,y+25,24,'#435159','#26303b');
   for(let i=0;i<7;i++)box(c,x+i*8-22,y-52,5,2,'#c0815360');
  }
 }else{
  for(let y=0;y<h;y+=18){
   const water=Math.abs(y-816-Math.round((y-816)/280)*280)>100;
   box(c,0,y,w,17,water?'#294565':y%36?'#443b55':'#413a50');
   for(let x=-(y*57%120);x<w;x+=112){
    if(water){box(c,x,y+6,17+x%13,2,'#789bbc73');box(c,x+57,y+3,26,1,'#89abcd55')}
    else{box(c,x,y,1,18,'#25263d');box(c,x+5,y+7,2,2,'#85737a');box(c,x+20,y+4,65,1,'#66505f')}
   }
  }
  for(let x=128;x<w;x+=222)for(let y=90;y<h;y+=234){
   for(const a of [-1,1])for(const b of [-1,1]){
    box(c,x+32*a,y+22*b,-9*a,2,'#ffda9760');box(c,x+32*a,y+22*b,2,-7*b,'#ffda9760');
   }
  }
 }
}
function crate(c,i){
 if(i===2){
  cog(c,16,9,13,'#b68455','#21273a');box(c,1,-4,29,4,'#252638');
  for(let j=0;j<5;j++)box(c,j*6+1,-4,3,4,'#ffc277');
 }else{
  box(c,4,-3,24,22,'#171a2b');box(c,4,1,24,5,'#efdebf');
  for(let j=0;j<4;j++)line(c,7+j*6,1,4+j*6,6,'#211c31',3);
  box(c,7,11,18,1,'#ac99a5');box(c,7,15,11,1,'#ac99a5');
 }
}
function sprite(c,i,k){
 const ink='#141628',cream='#fff1c6',orange='#f48553',mint='#86e2e3',violet='#ba9bf3',boss=k>=2&&k<=5;
 const b=(x,y,w,h,col)=>{box(c,x-1,y-1,w+2,h+2,ink);box(c,x,y,w,h,col)};
 const eyes=(y=16)=>{for(const x of [11,20])box(c,x,y,3,4,ink)};
 const feet=()=>{for(let x of [7,19])b(x,25,6,4,'#9e583c')};
 if(i===2){
  if(k===0||k===2){
   feet();for(let j=0;j<10;j++)b(13-j,6+2*j,6+2*j,3,j%2?'#ad6642':'#c78147');
   line(c,16,19,23,3,cream,2);b(19,6,5,4,'#ffd35b');b(4,23,24,3,'#ffbe73');eyes(17);
  }else if(k===1||k===3){
   cog(c,8,12,9,orange,ink);cog(c,24,11,8,'#edc070',ink);feet();b(5,12,22,13,mint);b(8,15,16,7,ink);
   for(const x of [11,19])box(c,x,16,2,4,'#fff6ac');
  }else if(k===4){cog(c,16,17,15,cream,ink);disc(c,16,17,10,'#5fa1d4');eyes()}
  else if(k===5){b(11,5,10,14,orange);b(5,15,22,9,'#fa5f49');b(2,24,28,4,'#ffcc80');eyes()}
  else if(k===6){for(let x of [1,22])b(x,6,9,10,mint);b(8,11,16,14,'#ffd570');box(c,8,21,16,2,ink);b(13,25,6,4,'#8993b1');eyes(13)}
  else{b(8,6,16,19,cream);b(5,10,22,11,'#ebe5dc');for(let y=8;y<20;y+=4)box(c,9,y,10,1,'#987b90');eyes()}
 }else{
  if(k===0||k===2){
   for(let j=0;j<5;j++){box(c,j*3,6+j*2,5,5,cream);box(c,27-j*3,6+j*2,5,5,cream)}
   b(8,10,16,14,'#fbf5f1');b(13,19,7,3,'#ffb946');eyes(13);if(k===2)b(6,23,21,5,'#d89145');
  }else if(k===1||k===3){
   for(let j=0;j<4;j++)b(j*6+6,18,3,9-j%2*4,violet);
   b(5,9,23,10,cream);b(9,6,15,5,'#ffb899');eyes(12);
   if(k===3){b(1,15,9,12,'#c7f3ff');b(7,21,6,3,cream)}
  }else if(k===4){b(13,15,6,13,orange);disc(c,16,14,13,ink);for(let j=0;j<4;j++){c.save();c.translate(16,14);c.rotate(pi*j/2+.35);box(c,-3,-11,6,9,mint);c.restore()}disc(c,16,14,3,cream)}
  else if(k===5){b(9,9,16,10,cream);b(14,5,5,5,orange);b(3,18,26,7,'#d86872');b(8,25,17,3,mint);eyes(11)}
  else if(k===6){for(let x of [1,24])b(x,10,7,8,orange);b(6,13,20,12,'#ee8176');b(6,8,21,5,ink);for(let j=0;j<4;j++)box(c,7+j*5,8,3,5,cream);eyes()}
  else{b(6,12,20,14,'#7869a6');for(let x of [10,22]){disc(c,x,9,7,ink);disc(c,x,9,5,violet);disc(c,x,9,2,ink)}eyes(17)}
 }
 if(boss){for(const x of [10,15,20])box(c,x,1,3,5,'#ffce65');box(c,10,4,13,3,'#eda542')}
}
const belt=y=>Math.round((y-816)/144);
const onBelt=y=>Math.abs(y-816-belt(y)*144)<21;
function tick(r,d,dt,free,place){
 const t=d.time,factory=d.i===2;
 if(factory){
  // 两边的压力点可额外触发一次机关伤害，普通击败首领也能继续剧情。
  if((r.wave===20||r.wave===25)&&r.bossAlive){
    const last=r.wave===25&&!!r.tower.interlude;
    if(d.pressWave!==r.wave||d.spindle!==last){
      d.pressWave=r.wave;d.spindle=last;
      const name=last?'主轴玻璃':r.wave===20?'压板':'送纸辊';
      d.rolls=(last?[0]:[-1,1]).map(side=>{
        const pos=place(P.x+side*105,P.y-50);
        return pos&&{...pos,name:(side<0?'左':side>0?'右':'')+name,broken:false};
      }).filter(Boolean);
      r.toastMsg('把冲床红圈引到'+name+'上，再滑步避开','#ffe6b0');
    }
  }
  const drive=(p,s)=>{if(onBelt(p.y))W.moveCircle(p,((belt(p.y)+Math.floor(t/8))%2?1:-1)*s*dt,0,p.r)};
  if(free)drive(P,34);
  for(const z of Z.list)if(!z.dead&&!z.isBoss)drive(z,40);
  if(t>=d.next){
    d.next=t+(r.bossAlive?4:5)-(r.tower.frontRow?.quick ? .65 : 0);
    const gap=(d.gap=(d.gap??0)+1)%3-1;
    for(let j=-1;j<=1;j++){
      const p=place(P.x+66*j,P.y);
      if(p)d.vents.push({...p,rad:30,end:t+1.72,lit:false,safe:j===gap});
    }
  }
 }else{
  if(r.wave===25&&d.cover>=2)return;
  if(t>=d.next){
    d.next=t+(r.bossAlive?4.7:5.8);
    const angle=t*.8;
    for(const j of [0,1,-1]){
      const p=place(P.x+j*81*Math.cos(angle),P.y+j*81*Math.sin(angle));
      if(p)d.vents.push({...p,rad:j?28:33,end:t+1.5+Math.abs(j)*.32,lit:false});
    }
    const safe=place(P.x-65*Math.sin(angle),P.y+65*Math.cos(angle));
    if(safe)d.vents.push({...safe,rad:20,end:t+1.5,lit:false,safe:true});
  }
 }
}
function paint(c,d,r){
 const t=d.time;
 if(d.i===2){
  const left=r.view.left;
  for(let y=96;y<1600;y+=144){
   if(y<r.view.top-24||y>r.view.bottom+24)continue;
   const dir=(belt(y)+Math.floor(t/8))%2?1:-1;
   box(c,left,y-21,r.vw,42,'#161d2c');for(const dy of [-22,21])box(c,left,y+dy,r.vw,2,'#966542');
   for(let x=Math.floor(left/32)*32-64;x<r.view.right+48;x+=32){
    const X=x+dir*((t*34)%32);
    box(c,X,y-18,27,36,'#2d3543');
    const col=t%8>7?'#ffb65c':'#938068';for(const b of [-1,1])line(c,X+9*dir+12,y,X+12,y+b*8,col,2);
   }
  }
 }
 if(d.i===2&&d.pressWave===r.wave&&r.bossAlive)for(const roll of d.rolls||[]){
   if(roll.broken)continue;
   const {x,y,name}=roll;
   disc(c,x,y,20,'#171c2f');
   cog(c,x,y,17,d.spindle?'#79e6ff':'#ffb857','#563741');
   c.strokeStyle='#ffe3a3';c.lineWidth=1.4;c.beginPath();c.arc(x,y,21+Math.sin(t*5)*2,0,tau);c.stroke();
   c.fillStyle='#fff3cc';c.textAlign='center';c.font='bold 11px sans-serif';c.fillText(name,x,y+34);
 }
 for(const v of d.vents)if(v.safe){
  disc(c,v.x,v.y,v.rad,'#63fae739');disc(c,v.x,v.y,6,'#8afae7');
  c.strokeStyle='#8afae7';c.lineWidth=1.3;c.beginPath();c.arc(v.x,v.y,v.rad,0,tau);c.stroke();
  c.fillStyle='#b6fff8';c.textAlign='center';c.font='bold 9px sans-serif';c.fillText(d.i===2?'空拍':r.wave===25&&r.tower.interlude&&!r.tower.training&&!G.freePractice?'挡光':'暗场',v.x,v.y-9);
 }
}
// 试音桌、隔墙、观众席和散场后拉起的幕布，导出时与逐句版共享底图。
function nightRoom(c,k){
 c.save();c.scale(1672/1440,941/810);
 const food=k==='f3dinner'||k==='f3breakfast',day=k==='f3breakfast',wash=k==='f3wash';
 const rect=(x,y,w,h,col)=>box(c,x,y,w,h,col);
 function glow(x,y,r,col){
   const g=c.createRadialGradient(x,y,2,x,y,r);g.addColorStop(0,col);g.addColorStop(1,col.slice(0,7)+'00');rect(x-r,y-r,2*r,2*r,g);
 }
 const shade=c.createLinearGradient(0,0,0,810);
 shade.addColorStop(0,day?'#86695e':'#191929');shade.addColorStop(.59,day?'#dcb38c':food?'#976249':'#485669');shade.addColorStop(1,'#161929');rect(0,0,1440,810,shade);
 for(let y=99;y<572;y+=58)for(let x=y%4===1?0:-65;x<1440;x+=130)rect(x,y,128,56,food?'#411d2b33':'#0c122540');
 for(let j=0;j<4;j++){rect(0,27+j*14,1440,9,'#141526');rect(0,29+j*14,1440,2,'#a08778')}
 if(food){
  for(const x of [64,942]){
   rect(x,106,420,379,'#342731');rect(x+12,117,396,354,day?'#ffe1a2':'#282438');
   for(let i=0;i<32;i++){const u=x+18+i*12;rect(u,181+Math.sin(i)*9,7,day?270:38,day?'#fff0cc66':'#74564b')}
   for(let i=0;i<4;i++){rect(x+82+i*82,109,7,365,'#56363a');rect(x+7,132+i*84,407,5,'#56363a')}
  }
  for(let y=195;y<480;y+=100){
    rect(514,y,408,12,'#41232d');
    for(let i=0;i<10;i++){const h=31+i*13%35;rect(534+i*37,y-h,25,h,i%2?'#bd8b72':'#66545a');rect(531+i*37,y-h-4,30,5,'#442d2c')}
  }
  for(const x of [305,725,1135]){
    rect(x,0,5,179,'#201423');disc(c,x,174,54,'#733c33');rect(x-63,178,126,10,'#442637');rect(x-53,188,106,6,'#ffdda1');glow(x,191,210,'#ffbe6c8c')
  }
  rect(0,487,1440,38,'#623a33');rect(0,486,1440,5,'#c28669');
  for(const x of [206,423,816,1113]){rect(x,533,145,211,'#352028');rect(x+13,551,119,56,'#563038')}
 }else if(wash){
  for(const x of [182,623]){
   rect(x-6,130,391,342,'#191e2f');rect(x,136,379,330,'#887c77');
   rect(x+5,141,369,320,'#596271');rect(x+14,156,349,297,'#40475b');
   for(let i=0;i<3;i++){rect(x+32+i*100,189,88,197,'#323d51');rect(x+41+i*100,198,68,175,'#4c5162')}
   for(let i=0;i<2;i++)line(c,x+96+64*i,443,x+261+64*i,168,'#d1ebf311',i?22:53);
   rect(x+40,122,300,9,'#fff3ca');glow(x+183,125,242,'#ffde985c')
  }
  rect(100,483,974,53,'#c3b7ad');rect(100,513,974,24,'#78675f');rect(111,536,946,220,'#463b43');
  for(let i=0;i<6;i++){rect(124+i*154,550,144,187,'#302d39');rect(170+i*154,564,43,3,'#b1916b')}
  for(const x of [361,834]){
    rect(x-7,441,14,50,'#1c2532');rect(x-5,444,41,8,'#d7d1bb');rect(x-127,489,258,17,'#716a6d');rect(x-116,493,233,12,'#282635')
  }
  for(const [i,color] of ['#d5edff','#f194ab','#77adcd'].entries()){rect(970+i*15,422-i*5,5,48,color);rect(969+i*15,417-i*5,7,15,'#ffede4')}
  rect(961,451,56,39,'#d6d5c6');rect(961,457,56,6,'#6d8ca9')
 }else{
  for(const x of [124,504,888]){
    rect(x,181,335,468,'#272533');rect(x+6,187,323,454,'#827a7e');rect(x+12,195,310,440,'#c2b6a6');rect(x+26,211,278,64,'#464454');
    for(let j=0;j<5;j++)disc(c,x+48+j*21,239,5,j===3?'#f9947c':'#85818f');
    disc(c,x+164,443,131,'#696475');disc(c,x+164,443,119,'#322f46');disc(c,x+164,443,94,'#4c5061');
    rect(x+192,230,85,16,'#192533');rect(x+209,236,46,4,'#77c8bc')
  }
 }
 if(!food){
  rect(1142,76,298,734,'#151927');rect(1162,91,278,677,'#282436');rect(1192,158,187,436,'#191625');rect(1202,169,160,417,'#4e3840');rect(1212,178,138,400,'#261e2e');
  rect(1250,132,62,6,'#ffebc8');glow(1280,139,176,'#ffbf7e55');
  rect(0,669,1440,141,'#171826');rect(0,668,1440,3,'#ac8c6f')
 }
 const v=c.createRadialGradient(751,313,193,721,370,838);v.addColorStop(0,'#15131e04');v.addColorStop(1,'#14101c99');rect(0,0,1440,810,v);
 c.restore();
}

function auditorium(c,k){
 if(['f3wash','f3laundry','f3breakfast','f3dinner'].includes(k))return nightRoom(c,k);
 c.save();c.scale(1672/1440,941/810);
 const film=k==='f3film',studio=k==='f3studio',hall=k==='f3hall';
 const rect=(x,y,w,h,col)=>box(c,x,y,w,h,col);
 const bar=(x,y,u,v,col,w)=>line(c,x,y,u,v,col,w);
 const g=c.createLinearGradient(0,0,0,810);
 g.addColorStop(0,'#110f1e');g.addColorStop(.66,studio?'#316265':film?'#856c69':'#4e3456');g.addColorStop(1,'#141323');
 rect(0,0,1440,810,g);
 const label=(s,x,y,col,size=20)=>{c.font='bold '+size+'px "Microsoft YaHei",sans-serif';c.fillStyle=col;c.fillText(s,x,y)};
 if(studio||k==='f3wall'){
   for(let i=0;i<15;i++){
     rect(i*98,0,94,614,i%2?'#202737':'#283544');
     for(let z=0;z<6;z++)disc(c,i*98+10,30+z*105,3,'#788383');
   }
   if(studio){
     rect(95,65,1250,422,'#131a22');rect(108,78,1224,396,'#476a75');
     for(let i=0;i<16;i++){
       rect(113+76*i,90,61,370,i%2?'#284252':'#304854');
       rect(116+76*i,325,55,129,'#182e3d');
       rect(118+76*i,339,50,6,'#f0b874');
     }
     for(let i=0;i<4;i++){
       const x=270+i*300;
       c.beginPath();c.arc(x,205,54,pi,2*pi);c.lineWidth=13;c.strokeStyle='#141e29';c.stroke();
       for(const sign of [-1,1]){rect(x+sign*53-12,201,24,58,'#141e29');rect(x+sign*53-8,206,16,48,'#976f59')}
       bar(x+51,254,x+75,438,'#141e29',4);
     }
     rect(0,484,1440,330,'#563d3b');rect(0,484,1440,8,'#d59767');
     for(const x of [182,1258]){disc(c,x,580,81,'#251f2e');disc(c,x,580,68,'#a78561');disc(c,x,580,42,'#231f26');disc(c,x,580,10,'#ffe4aa')}
     for(let i=0;i<64;i++){const h=5+(i*7919)%60;rect(336+i*12,587-h,8,h,i%9?'#9ae4d3':'#f69776')}
   }else{
     for(let i=0;i<10;i++){rect(0,67*i,1440,4,'#15172a');rect(0,67*i+4,1440,1,'#677581')}
     for(const x of [805,1030]){
       rect(x-24,0,48,810,'#111829');rect(x-20,0,7,810,'#735446');
       for(let j=0;j<18;j++)disc(c,x,j*46,5,'#787277');
     }
     c.beginPath();for(let i=0;i<24;i++){const a=i*pi/12,r=i%2?89:137;c.lineTo(920+r*Math.cos(a),340+r*Math.sin(a))}c.closePath();c.fillStyle='#ffd78d';c.fill();
     for(let i=0;i<3;i++)bar(900+i*18,0,930+i*16,810,'#171e2e',7);
   }
 }else{
   for(let x=0;x<1440;x+=77){
     rect(x,0,76,595,'#331c37');rect(x,0,45,595,'#512641');rect(x+3,0,12,595,'#672d45');
   }
   if(film){
     rect(166,49,1108,528,'#261f2d');rect(178,60,1084,505,'#e7dabe');rect(192,74,1056,477,'#373357');
     rect(218,98,1004,426,'#6c5776');
   }
   for(let j=0;j<7;j++){
     const x=film?296+j*141:117+j*201,y=film?134:86;
     const col=['#ffa689','#aa9afa','#8ae6ec','#ffe6ae'][j%4];
     const g=c.createRadialGradient(x,y,1,x,y,114);g.addColorStop(0,col+'ab');g.addColorStop(1,col+'00');rect(x-114,y-114,228,228,g);
     disc(c,x,y,25,'#21192d');disc(c,x,y+3,16,col);
     c.fillStyle=col+'21';c.beginPath();c.moveTo(x,y);c.lineTo(x-165,y+385);c.lineTo(x+66,y+385);c.fill();
   }
   const y=film?366:408;
   for(const x of [572,868]){bar(x,y-86,x,y+113,'#161932',5);rect(x-61,y-94,122,7,'#e5b680');rect(x-29,y-102,58,7,'#ae775d')}
   disc(c,720,y+45,87,'#a7736f');disc(c,720,y+45,76,'#28243a');
   for(const x of [645,748]){rect(x-32,y-47,91,57,'#1f1a36');rect(x-30,y-46,87,39,'#7e7185');rect(x-32,y-47,91,6,'#ddcfde')}
   if(film){disc(c,243,120,8,'#ff5341');label('REC',263,127,'#fff3e9');label('01:34',1136,127,'#fff3e9')}
   if(hall)for(let j=0;j<38;j++){
    const x=j*40-20,h=362+j*79%120;disc(c,x,h+134,42,'#1c172c');rect(x-35,h+146,70,130,'#1c172c');
    bar(x,h+180,x-41,h+62,'#1c172c',19);bar(x-41,h+62,x-60,h-4,j%2?'#ffc1c3':'#91ece5',7);
   }
 }
 c.restore();
}

// 旅馆里，407 永远停在傍晚，408 只有在战后才会天亮。
function hotel(c,k){
 c.save();c.scale(1672/1440,941/810);
 const b=(...a)=>box(c,...a),l=(...a)=>line(c,...a),d=(...a)=>disc(c,...a);
 const grad=(a,h,...colors)=>{const g=c.createLinearGradient(0,a,0,a+h);colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g};
 const text=(s,x,y,size,col)=>{c.fillStyle=col;c.font='bold '+size+'px Georgia,serif';c.textAlign='center';c.fillText(s,x,y)};
 const light=(x,y,r,t)=>{const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,t);g.addColorStop(1,'#ffd38700');b(x-r,y-r,r*2,r*2,g)};
 const dark='#1a2038',gold='#c28a60',ivory='#fff2cb',warm=k==='f4late'||k==='f4hall',dawn=k==='f4dawn';
 function sea(x,y,w,h){
  b(x,y,w,h,grad(y,h,...(warm?['#834470','#fc9983','#ffda99','#844768']:dawn?['#6d8cbe','#fbceba','#fff2ba','#588aa3']:['#1a203e','#4d5888','#cf96a5','#483a62'])));
  let horizon=y+h*.62;
  if(dawn||warm){d(x+.72*w,horizon-25,43,ivory);light(x+.72*w,horizon,200,'#fffadba0')}
  b(x,horizon,w,h*.38,grad(horizon,h*.38,warm?'#925670':dawn?'#87abbe':'#414e7a','#272e52'));
  for(let i=0;i<60;i++)b(x+i*113%(w-40),horizon+i*23%(h*.36),10+i%29,1+i%2,'#fff6cd66');
  for(let j=1;j<5;j++)b(x+j*w/5,y,7,h,dark);
  b(x,y+h*.24,w,6,dark);b(x-10,y+h,w+20,12,gold);
 }
 const lamp=(x,y)=>{l(x,0,x,y,dark,4);b(x-8,y-15,16,22,gold);d(x,y+12,23,ivory);light(x,y+10,125,'#ffcc6699')};
 b(0,0,1440,810,grad(0,810,dark,warm?'#99506a':'#624761','#1a1c36'));
 for(let x=0;x<1440;x+=42)b(x,0,2,550,'#f8b68715');
 b(0,538,1440,280,grad(538,272,'#15162e','#57374e'));b(0,535,1440,4,gold);
 for(let x=-1500;x<3000;x+=200)l(720+(x-720)*.25,540,x,810,'#ffc87a1a',2);
 if(k==='f4door'){
  for(const [x,n] of [[118,'407'],[908,'408']]){
   b(x,50,410,590,dark);b(x+10,62,390,575,gold);b(x+14,66,382,570,'#291f36');b(x+22,72,366,552,grad(72,552,'#593346','#352139'));
   for(const y of [100,389]){b(x+50,y,308,202,'#895250');b(x+54,y+4,300,194,'#442639')}
   b(x+145,155,120,64,gold);b(x+149,159,112,56,dark);text(n,x+205,199,35,ivory);
   b(x+318,316,15,64,gold);b(x+270,325,70,9,ivory);
   if(n==='408'){b(x+388,80,3,547,ivory);b(x+18,625,373,3,ivory);light(x+387,277,104,'#ffcc7570')}
  }
  lamp(720,149);b(0,647,1440,89,'#742f49');for(const y of [657,722])b(0,y,1440,3,gold);
 }else if(k==='f4desk'){
  b(270,48,900,414,gold);b(277,55,886,400,dark);text('R E C E P T I O N',720,120,34,ivory);
  for(let j=0;j<3;j++)for(let i=0;i<8;i++){
   const x=298+106*i,y=148+94*j;b(x,y,101,90,'#4e3041');b(x+5,y+7,90,50,'#291f32');
   text(''+((4-j)*100+i+1),x+50,y+81,20,ivory);if(!j&&i>=6)continue;
   d(x+50,y+22,6,gold);b(x+48,y+26,5,13,gold);b(x+40,y+38,21,14,'#eca569');
  }
  for(const x of [144,1296])lamp(x,186);
  b(0,503,1440,310,'#34223a');b(0,470,1440,36,'#95605d');b(0,500,1440,6,gold);
  for(let i=0;i<1440;i+=12)b(i,515,4,279,'#6b3c46');
  d(240,456,37,gold);d(240,419,8,ivory);b(180,461,120,16,dark);b(1021,408,188,62,dark);b(997,384,237,28,'#15162b');b(1080,423,75,31,'#6c4d58');
 }else if(k==='f4stair'){
  sea(202,62,1036,444);b(610,18,220,57,'#237468');text('←   E X I T',720,57,29,ivory);
  for(let i=0;i<14;i++){b(i*104,742-i*34,104,370,dark);b(i*104,742-i*34,104,4,'#aa7585');l(i*104,742-i*34,i*104,484-i*34,dark,13)}
  l(0,484,1440,13,dark,20);l(0,478,1440,7,gold,3);
 }else if(k==='f4hall'){
  sea(120,92,1200,400);
  for(const x of [110,720,1330]){lamp(x,155);for(let i=-2;i<=2;i++)d(x+i*30,202-Math.abs(i)*9,12,ivory)}
  for(const x of [0,455,920]){b(x,431,520,280,'#a66876');b(x,430,520,48,ivory);for(let i=0;i<14;i++)d(x+10+i*37,476,19,ivory)}
 }else{
  sea(292,24,856,452);
  for(const side of [0,1]){
   c.save();if(side){c.translate(1440,0);c.scale(-1,1)}
   for(let j=0;j<9;j++){
    c.beginPath();c.moveTo(200+j*34,0);c.quadraticCurveTo(312+j*2,310,232+j*18,534);c.lineTo(276+j*18,536);c.quadraticCurveTo(342+j*2,310,240+j*34,0);c.fillStyle=j%2?'#756182':'#51466d';c.fill();
   }
   b(272,316,100,11,gold);lamp(110,186);c.restore();
  }
  const bed=x=>{b(x,360,534,330,'#231e36');b(x+13,373,508,194,'#623d55');b(x+35,426,374,117,'#dcd3ce');b(x+41,431,360,90,'#fff3de');b(x-61,518,648,259,'#887a9c');b(x-61,518,648,122,'#d0c5d0');b(x-61,551,648,4,'#ffefda')};
  bed(41);if(dawn)bed(868);
  b(591,473,258,230,'#563145');b(586,461,267,16,gold);b(612,391,218,70,dark);
  text(warm?'18 : 27':dawn?'05 : 41':'05 : 34',721,443,42,'#ffe6a4');
  if(!dawn){b(1049,481,193,82,dark);b(1035,465,225,33,'#0c1328');b(1108,516,78,29,'#6f5771');light(1150,482,100,'#ef806055')}
  if(k==='f4glass')for(let i=0;i<14;i++)l(711,248,711+1000*Math.cos(i*.45),248+1000*Math.sin(i*.45),'#fff8e0aa',2);
 }
 b(0,570,1440,240,grad(570,240,'#14172c00','#14172cb3'));c.restore();
}


G.Locations={hotel,sprite,surface,crate,scene,tick,paint,auditorium};
})();
