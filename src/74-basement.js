// RiNG 地下室。绘制、鼠标命中和键盘选择共用 1664 × 936 的画布坐标。
(function(){
  'use strict';
  const G=window.G,{VIEW_W:W,VIEW_H:H}=G.CFG;
  const tau=2*Math.PI,ink='#171419',white='#f3eff0';
  const spots=[
    {id:'begin',x:164,y:155,w:475,h:459,test:p=>Math.hypot((p.x-392)/226,(p.y-382)/228)<=1 || (p.y>=573&&p.y<=613&&Math.abs(p.x-392)<156)},
    {id:'tutorial',x:582,y:194,w:103,h:125},
    {id:'shop',x:1090,y:125,w:552,h:478,test:p=>p.y>305||p.y>188&&p.x>1124&&p.x<1617||Math.abs(p.x-1360)<64},
    {id:'settings',x:955,y:321,w:131,h:84},
    {id:'album',x:752,y:208,w:154,h:143}
  ];
  const regular=spots.filter(s=>s.id!=='tutorial');
  const homeSpots=regular.concat([{id:'food',x:545,y:60,w:224,h:78},{id:'plan',x:894,y:60,w:224,h:78}]);
  function entrances(){
    if(G.Residence.available())return homeSpots;
    const d=G.Save.data;
    return G.freePractice || d.tower?.learned || d.tower?.cleared>0 || d.seen.chapter1 ? regular : spots;
  }
  function load(path,ready){
    if(typeof Image==='undefined')return null;
    const img=new Image();
    if(ready)img.onload=()=>ready(img);
    img.src=path;
    return img;
  }
  const room=load('assets/ring-basement.png');
  const tomori=load(G.TowerStory.schoolTomori);
  let print=null,cover=-1;
  function album(c,hot){
    if(G.MapleAlbum.unlocked()&&cover!==G.Save.data.tower.mapleCover){
      cover=G.Save.data.tower.mapleCover;print=load(G.MapleAlbum.art.shots[cover]);
    }
    c.save();c.translate(829,269);
    if(hot)glow(c,0,0,123,'255,175,101',.42);
    c.rotate(hot?0:-.065);
    c.shadowColor='#120f13b0';c.shadowOffsetY=6;c.shadowBlur=6;
    panel(c,-52,-48,104,89,4,'#eedcc2','#3b2425',2);
    c.shadowBlur=c.shadowOffsetY=0;
    panel(c,-45,-41,90,59,1,'#602535','#c69e75',2);
    if(G.MapleAlbum.unlocked()&&print?.naturalWidth)c.drawImage(print,-45,-41,90,59);
    else{
      star(c,0,-12,19,'#ffe8ad');star(c,-27,-22,4,'#eed3ad');star(c,26,-5,6,'#eed3ad');
    }
    panel(c,-20,-55,40,13,2,'#c19e7dcc');
    c.restore();
    plate(c,829,318,'相册',hot,138,'#e9ca95');
  }
  let cast=null;
  load('assets/ring-friends.png',img=>{
    // 在离屏画布做一次 alpha 合成，走动时不把图集边缘的浅色雾带进场景。
    cast=document.createElement('canvas');cast.width=img.width;cast.height=img.height;
    const c=cast.getContext('2d');
    c.drawImage(img,0,0);
    c.globalCompositeOperation='destination-in';c.drawImage(img,0,0);
    c.globalCompositeOperation='source-over';c.drawImage(cast,0,0);
  });
  const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  function panel(c,x,y,w,h,r,fill,color,thickness=2){
    c.beginPath();
    if(c.roundRect)c.roundRect(x,y,w,h,r);else c.rect(x,y,w,h);
    c.fillStyle=fill;c.fill();
    if(color){c.strokeStyle=color;c.lineWidth=thickness;c.stroke();}
  }
  function words(c,value,x,y,size,color,max=500){
    c.font='bold '+size+'px "Microsoft YaHei","PingFang SC",sans-serif';
    c.textBaseline='middle';c.textAlign='center';c.fillStyle=color;c.fillText(value,x,y,max);
  }
  function glow(c,x,y,r,rgb,alpha){
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,'rgba('+rgb+','+alpha+')');g.addColorStop(1,'rgba('+rgb+',0)');
    c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
  }
  function star(c,x,y,size,color){
    c.fillStyle=color;c.beginPath();
    for(let i=0;i<8;i++){
      const a=tau*i/8,r=i%2?size*.21:size;
      c.lineTo(x+Math.cos(a)*r,y+Math.sin(a)*r*1.13);
    }
    c.closePath();c.fill();
  }
  function magic(c,t,focus){
    const gate=focus==='begin',shop=focus==='shop';
    c.save();c.globalCompositeOperation='lighter';
    glow(c,396,388,gate?192:88,'165,31,59',(gate?.22:.06)+.025*Math.sin(2*t));
    if(shop)glow(c,1364,410,225,'179,37,71',.17+.04*Math.sin(t*2));
    c.lineCap='round';
    for(let i=0;i<3;i++){
      const a=t*(.22+i*.06)+i*2.1,r=178+i*6;
      c.beginPath();c.arc(396,388,r,a,a+.47);c.lineWidth=gate?2:1;
      c.strokeStyle=i%2?'#d29fa960':'#bb415766';c.stroke();
      star(c,396+Math.cos(a)*r,388+Math.sin(a)*r,gate?5:3,'#f4e7ecaa');
    }
    for(let i=0;i<16;i++){
      const f=(i*.618+t*.065)%1,a=i*2.4+t*.24,rad=38+136*f;
      star(c,396+Math.cos(a)*rad,388+Math.sin(a)*rad,3.5*Math.sin(Math.PI*f),'#f9dee6aa');
    }
    star(c,396,388,(gate?21:10)+4*Math.sin(t*2.2),'#f5edf2');
    c.restore();
  }
  function plate(c,x,y,label,on,w,color){
    c.save();
    c.shadowColor=on?color:'#0a080cb5';c.shadowBlur=on?9:4;c.shadowOffsetY=on?0:4;
    panel(c,x-w/2,y-28,w,56,7,on?white:'#1b1519f2',color,1.5);
    c.shadowBlur=0;c.shadowOffsetY=0;
    const tint=on?ink:white;
    words(c,label,x-10,y+1,26,tint,w-64);
    c.beginPath();c.moveTo(x+w/2-29,y-7);c.lineTo(x+w/2-22,y);c.lineTo(x+w/2-29,y+7);
    c.lineWidth=4;c.lineCap='round';c.lineJoin='round';c.strokeStyle=on?ink:color;c.stroke();
    c.restore();
  }
  // 调音台接在舞台右侧的机箱上。旋钮兼作设置标志，靠近时亮起。
  function mixer(c,hot,t){
    c.save();c.translate(1019,384);
    c.lineJoin='round';c.lineCap='round';
    c.strokeStyle='#160f15';c.lineWidth=5;
    c.beginPath();c.moveTo(30,-51);c.bezierCurveTo(65,-105,57,33,78,3);c.stroke();
    c.strokeStyle='#928589';c.lineWidth=1.3;c.stroke();
    panel(c,-53,-52,105,58,7,'#171417','#100c0e',3);
    const metal=c.createLinearGradient(0,-54,0,1);
    metal.addColorStop(0,'#c8c5c7');metal.addColorStop(.11,'#69656a');metal.addColorStop(.6,'#46434a');metal.addColorStop(1,'#292529');
    panel(c,-53,-55,104,56,6,metal,hot?'#f1dee2':'#160f15',2.5);
    panel(c,-49,-50,96,46,4,'#262429','#aaa3a7',1.5);
    // 跳动的电平表和三个推子。
    panel(c,-44,-46,43,15,2,'#171418','#575257',1);
    for(let j=0;j<2;j++){
      const n=hot?8:4+Math.round(2*Math.sin(t*3+j*1.8));
      for(let i=0;i<8;i++){
        c.fillStyle=i>=n?'#44383f':i>6?'#ff98a2':i>4?'#d65268':'#eee3e5';
        c.fillRect(-42+i*5,-44+j*6,3.5,4);
      }
    }
    for(let i=0;i<3;i++){
      const x=-37+i*14;
      panel(c,x-2,-28,4,21,2,'#140f14');
      panel(c,x-5,[-24,-17,-21][i],10,7,2,'#dbd4d7','#18151a',1);
    }
    c.translate(23,-27);
    glow(c,0,0,hot?52:28,'198,61,83',hot?.68:.18);
    c.rotate(hot?.35:0);
    c.beginPath();c.arc(0,0,20,0,tau);c.fillStyle='#211d22';c.fill();
    c.strokeStyle='#a2999e';c.lineWidth=1.6;c.stroke();
    c.beginPath();
    for(let i=0;i<32;i++){
      const a=i*tau/32,r=i%4<2?16:12;
      c.lineTo(Math.cos(a)*r,Math.sin(a)*r);
    }
    c.closePath();c.fillStyle=hot?'#fff8fa':'#d4c9cd';c.fill();
    c.beginPath();c.arc(0,0,6.6,0,tau);c.fillStyle='#443138';c.fill();
    c.restore();
    if(hot){
      panel(c,955,273,128,42,9,'#26181ff7','#b47785',2);
      words(c,'设置 · Esc',1019,295,20,'#f8f1f4');
    }
  }
  // 初次到访时把练习提示贴在舞台左边的海报上。
  function lessonNote(c,on){
    c.save();c.translate(634,259);c.rotate(on?-.02:-.086);
    c.shadowColor='#120f13ac';c.shadowOffsetY=5;c.shadowBlur=4;
    panel(c,-44,-53,88,106,3,on?'#fff5f7':'#d8ced0','#451f2b',2);
    c.shadowBlur=c.shadowOffsetY=0;
    for(let y=-19;y<45;y+=14){
      c.fillStyle='#bb818d4d';c.fillRect(-37,y,74,1.4);
    }
    panel(c,-24,-62,48,19,1,'#82243acf','#62203275',1);
    star(c,-30,-34,6,'#8e243a');star(c,30,-34,6,'#8e243a');
    words(c,'新手',0,-13,25,'#491623');words(c,'教程',0,17,25,'#491623');
    c.strokeStyle='#882639';c.lineWidth=3;
    c.beginPath();c.moveTo(-27,35);c.quadraticCurveTo(0,31,28,35);c.stroke();
    c.restore();
  }
  // 在地板上散步、会合。每次对话都等两人停稳才开始。
  const routes=[
    [[0,686,795],[7,686,795],[9.8,396,829],[12.5,396,829],[16.8,840,815],[24.5,840,815],[28,541,745],[30,541,745],[32,631,799],[40,631,799],[43,414,820],[46.5,414,820],[49,686,795],[51,686,795]],
    [[0,958,778],[8,958,778],[11.4,1297,781],[14,1297,781],[16.5,1102,790],[24,1102,790],[27,1170,842],[29,1170,842],[32.3,881,781],[40.5,881,781],[43,1099,731],[46,1099,731],[48.5,958,778],[51,958,778]]
  ];
  const exchanges=[
    ['祥子同学，你先？','刚才是谁说要打头阵的？'],
    ['这里居然还能买东西！','先看看你口袋里有几枚金币吧。'],
    ['那把锁，真的打不开吗？','嗯。你已经试过三次了。'],
    ['这光像不像舞台上的追光？','……颜色倒是挺漂亮的。'],
    ['要不要给灯灯带点什么？','先想想怎么回去吧。'],
    ['啊！它刚才是不是闪了一下？','千早同学，别又把手伸进去。']
  ];
  function pose(path,t,who){
    let i=1;
    while(i<path.length-1&&t>path[i][0])i++;
    const [at,x,y]=path[i-1],[to,u,v]=path[i];
    const f=(t-at)/(to-at),d=Math.hypot(u-x,v-y);
    const walk=!reduced && d>0 && f>.008 && f<.992;
    const dir=walk?Math.sign(u-x):who?-1:1;
    const k=reduced?0:f<.1?f*f/.18:f>.9?1-(1-f)**2/.18:(f-.05)/.9;
    const stride=d*k/38;
    return {who,x:reduced?path[0][1]:x+(u-x)*k,y:reduced?path[0][2]:y+(v-y)*k,dir,walk,stride};
  }
  const trio=[
    [[0,561,811],[7,561,811],[10,372,820],[13,372,820],[17,616,780],[24,616,780],[29,440,759],[32,540,795],[40,540,795],[44,360,843],[47,360,843],[51,561,811]],
    [[0,1080,789],[7,1080,789],[12,1321,832],[14,1321,832],[17,1125,813],[24,1125,813],[28,1290,783],[32,1047,811],[40,1047,811],[44,1237,766],[48,1237,766],[51,1080,789]],
    [[0,817,770],[7,817,770],[11,679,796],[13,679,796],[17,871,840],[24,871,840],[28,937,766],[32,787,756],[40,787,756],[44,648,795],[48,648,795],[51,817,770]]
  ];
  const after=[
    ['灯灯，你在找什么？','照片背面……有一片枫叶。'],
    ['这张也要留着吗？','要！祥子同学明明笑得很开心！'],
    ['下次……还能一起拍吗？','嗯。下次也一起。']
  ];
  const replies=[
    ['我叫千早爱音！叫我爱音就好。','嘘……我在听门那边的声音。','说好了，虫子归祥子同学！','要不，先来张出发前的自拍？'],
    ['丰川祥子。请多指教。','你也听见那段旋律了吗？','……请不要一直戳我的头发。','带上星石。我们走吧。'],
    ['嗯……我叫高松灯。','这颗石头，像不像一颗星星？','照片里，我们靠得好近。','可以……再陪我站一会儿吗？']
  ];
  const reunion=[
    ['灯灯的发夹和枫叶一模一样！','这张我要设成手机壁纸。','等等，谁拍到了我闭眼的那张？'],
    ['那件绣着星图的外套，倒很合身。','合影……也请发给我一份。','小灯在这里。我就放心了。'],
    replies[2]
  ];
  const beforePhoto=[
    ['灯灯，我们还差一张合影呢！','点一下墙上的相册，来补拍吧。'],
    ['星石还记得那片森林。','小灯，去相册里看看吧。'],
    ['可以……一起拍张照吗？','我想站在你们中间。']
  ];
  const names=['千早爱音','丰川祥子','高松灯'];
  let chat=null,delay=0;
  const counts=[0,0,0];
  function hit(point,time){
    const found=scene(time).find(p=>Math.abs(point.x-p.x)<(p.who===2?64:74)&&point.y<=p.y&&point.y>=p.y-(222+(p.y-768)*.3)*.96);
    return found?.who??-1;
  }
  function talk(who,time){
    const party=G.MapleAlbum.home();
    if(!Number.isInteger(who)||who<0||who>(party?2:1))return;
    if(chat)delay+=Math.min(2.68,Math.max(0,time-chat.start));
    const list=(party?(G.MapleAlbum.unlocked()?reunion:beforePhoto):replies)[who];
    chat={start:time,who,party,line:list[counts[who]++%list.length]};
  }
  function scene(time){
    const party=G.MapleAlbum.home();
    if(chat&&(time<chat.start||chat.party!==party)){chat=null;delay=0;}
    const age=chat?time-chat.start:Infinity;
    time-=Math.min(time,delay+(chat?Math.min(2.68,age):0));
    if(party||age<2.68){
      const t=time%51,group=(party?trio:routes).map((path,i)=>pose(path,t,i));
      if(age<2.68){
        group.forEach(p=>p.walk=false);
        Object.assign(group[chat.who],{say:chat.line,age:age+.09,clicked:true});
      }else{
        [1,17.35,32.95].forEach((start,i)=>{
          const elapsed=t-start,k=elapsed<2.85?0:1,a=elapsed-k*2.85;
          if(!G.MapleAlbum.unlocked()){
            if(k===0&&a>=0&&a<2.68)Object.assign(group[i],{say:beforePhoto[i][1],age:a});
            return;
          }
          if(a>=0&&a<2.68)Object.assign(group[[[0,2],[1,0],[2,1]][i][k]],{say:after[i][k],age:a});
        });
      }
      return group;
    }
    const t=time%51,loop=Math.floor(time/51);
    const pair=routes.map((path,i)=>pose(path,t,i));
    for(const [i,start] of [1,17.35,32.95].entries()){
      const elapsed=t-start;
      if(elapsed<0||elapsed>=5.6)continue;
      const speaker=elapsed<2.68?0:1,age=elapsed-speaker*2.85;
      if(age>=0&&age<2.68){
        pair[speaker].say=exchanges[(loop*3+i)%exchanges.length][speaker];
        pair[speaker].age=age;
      }
    }
    return pair;
  }
  function actor(c,p,t){
    const {x,y,who,dir,stride,walk,say}=p;
    const size=222+(y-768)*.3;
    const gait=Math.abs(Math.sin(stride*Math.PI));
    const frame=say?3:walk&&gait>.52?(Math.floor(stride)%2?1:2):0;
    const bob=reduced?0:walk?5*gait:say?4*Math.abs(Math.sin(p.age*6)):1.4+1.4*Math.sin(t*2.9+who);
    c.save();
    c.fillStyle='rgba(36,13,61,.44)';
    c.beginPath();c.ellipse(x,y-1,size*.29,12,0,0,tau);c.fill();
    if(p.hot||p.clicked)glow(c,x,y-size*.5,size*.66,'255,205,152',.35);
    // 灯的校服图集上排为剧情表情，下排与爱音和祥子共用四帧步态。
    const sheet=who===2?tomori:cast;
    if(!sheet?.width){
      if(who===2)star(c,x,y-size*.5,26,'#fff2be');
      else G.Sprites.draw(c,who?'sakiko':'anon',x,y,dir,0,{size,bob:-bob});
    }else{
      const w=sheet.width/4,h=sheet.height/2;
      c.translate(x,y-bob);c.scale(dir,1);
      c.shadowColor='rgba(26,10,45,.42)';c.shadowOffsetY=4;c.shadowBlur=6;
      const anchor=(who===2?[.558,.525,.493,.501]:[.547,.535,.535,.525])[frame];
      c.drawImage(sheet,w*frame+2,h*(who===0?0:1)+2,w-4,h-4,-size*anchor,-size*.97,size,size);
    }
    c.restore();
    p.head=y-size-14;
    if(p.hot&&!say){
      panel(c,x-82,p.head-34,164,40,18,'#241521ee','#e5c496',2);
      words(c,names[who]+' · 交谈',x,p.head-14,19,'#ffedd1',146);
    }
    if(p.clicked&&!reduced)star(c,x+76,p.head+36+6*Math.sin(p.age*5),10,'#fff1be');
  }
  function dialogue(c,p){
    const color=['#af5b6e','#678aaa','#488073'][p.who];
    const alpha=Math.min(1,p.age*6,(2.68-p.age)*5);
    c.save();c.globalAlpha=G.clamp(alpha,0,1);
    c.font='bold 25px "Microsoft YaHei","PingFang SC",sans-serif';
    const w=Math.min(445,c.measureText(p.say).width+56);
    const x=G.clamp(p.x,30+w/2,W-30-w/2),y=p.head-59+(1-alpha)*9;
    const tail=G.clamp(p.x,x-w/2+27,x+w/2-27);
    c.shadowColor='#18131a90';c.shadowBlur=10;c.shadowOffsetY=5;
    panel(c,x-w/2,y,w,68,25,white,ink,4);
    c.shadowBlur=0;c.shadowOffsetY=0;
    panel(c,x-w/2+6,y+6,w-12,56,20,white,color,3);
    c.beginPath();c.moveTo(tail-15,y+66);c.lineTo(tail,y+83);c.lineTo(tail+12,y+66);
    c.fillStyle=white;c.fill();c.lineWidth=4;c.strokeStyle=ink;c.stroke();
    words(c,p.say,x,y+35,25,ink,w-38);
    c.restore();
  }
  function draw(c,t,focus,unlocked,who=-1){
    c.save();
    c.imageSmoothingEnabled=true;
    c.imageSmoothingQuality='high';
    if(room?.naturalWidth)c.drawImage(room,0,0,W,H);
    else {c.fillStyle='#18161a';c.fillRect(0,0,W,H);}
    const clock=reduced?0:t;
    magic(c,clock,focus);
    plate(c,395,474+Math.sin(clock*2)*3,unlocked?'开始游戏':'看剧情一',focus==='begin',200,'#e3c8cf');
    if(focus==='shop' || !room?.naturalWidth)plate(c,1360,546,'进入商店',true,192,'#f3edef');
    mixer(c,focus==='settings',clock);
    if(entrances()===spots)lessonNote(c,focus==='tutorial');
    album(c,focus==='album');
    if(G.Residence.available()){
      plate(c,657,99,'星屑食堂',focus==='food',220,'#ffce96');
      plate(c,1006,99,'地下室基建',focus==='plan',220,'#a2dacf');
      panel(c,771,71,120,56,5,'#201d24ef','#d3ae8e',2);
      words(c,G.Residence.time(G.Residence.data().minutes),831,99,26,'#f1ddb2',108);
    }
    const pair=scene(t);
    if(pair[who])pair[who].hot=true;
    pair.slice().sort((a,b)=>a.y-b.y).forEach(p=>actor(c,p,clock));
    for(const p of pair)if(p.say)dialogue(c,p);
    c.restore();
  }
  G.Basement={draw,hit,talk,get spots(){return entrances();},scene};
})();
