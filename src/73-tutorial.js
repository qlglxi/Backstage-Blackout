// 第一层的教学战共用正式战斗逻辑。只在对话时暂停，按实际动作推进。
(function(){
  'use strict';
  const G=window.G, I=G.Input, P=G.Player, W=G.CFG.VIEW_W,H=G.CFG.VIEW_H;
  const atlas=typeof Image!=='undefined'?new Image():null;
  if(atlas)atlas.src='assets/tutorial-faces.png';
  const pages={
    lost:    ['anon',1,['咦？！我们怎么变成这样了？'],'keys'],
    keys:    ['sakiko',1,['这里是哪里？','我明明没有带着键盘啊……'],'danger'],
    danger:  ['anon',2,['祥子同学，快动！','那边有怪物抓过来了！'],'panic'],
    panic:   ['sakiko',2,['怎、怎么动啊？！'],'help'],
    help:    ['anon',2,['啊，旁边有个提示！','我点开看看！'],'combat'],
    blocked: ['sakiko',1,['千早同学，你身后……','似乎挡住了什么。'],'reveal'],
    reveal:  ['anon',1,['哇，原来这里能看到血量','和技能呀！'],'request'],
    request: ['sakiko',2,['我快撑不住了……','你下来帮我！'],'swap'],
    slide:   ['anon',3,['交给我吧！','先滑一步，躲开它们！'],'dash'],
    guitar:  ['anon',2,['靠近的时候用吉他回旋斩，','再朝鼠标方向来个三连切！'],'skills'],
    music:   ['sakiko',0,['注意身后的圆环。','两圈重合时按空格，就能蓄能。'],'beat'],
    ready:   ['anon',3,['蓄满啦！看我的终演！','斩完再合圈按空格，能接着斩！'],'ult'],
  };
  const controls={swap:['tab'],dash:['shift'],skills:['q','j','e'],beat:['space'],ult:['r','space']};
  function start(){
    if(!G.Tower.start(0,['sakiko','anon'],0,null,{lesson:true}))return false;
    const r=G.game.run;
    G.fx.flash=0;
    r.wave=1;r.phase='wave';r.spawnQueue=[];r.toastT=0;
    r.tutorial={step:'lost',age:0,reveal:false,rhythm:false,move:false,attack:false,
      walked:0,x:P.x,y:P.y,q:false,e:false,cast:false,settle:0};
    I.clear();return true;
  }
  function exitPortal(r){
    r.tutorial=null;G.game.toMenu();G.UI.menuCursor=0;I.clear();
    if(!G.UI.unlocked())G.UI.chapter();
  }
  function spawn(r,dx,dy,hp,speed){
    const def={...G.TowerCombat.mob(r.tower.floor,0,1),hp,speed,dmg:3,xp:0,coin:0};
    let x=P.x+dx,y=P.y+dy;
    if(G.World.blocked(x,y,def.r)||!G.World.lineClear(P.x,P.y,x,y)){
      const point=G.World.findSpawn(P.x,P.y,45,85,def.r);x=point.x;y=point.y;
    }
    return G.Zombies.spawn(def,x,y,1,{});
  }
  function step(r,name){
    const t=r.tutorial;

    t.step=name;t.age=0;t.settle=0;
    I.clear();r.captionT=0;r.toastT=0;
    if(pages[name]){G.fx.flash=0;G.fx.shake=0;G.fx.hitStop=0;}
    if(name==='danger'){
      spawn(r,91,-5,14,25);spawn(r,148,-21,14,23);
    }
    if(name==='reveal')t.reveal=true;
    if(name==='request'){spawn(r,105,10,28,22);spawn(r,-115,0,28,22);}
    if(name==='skills'){
      spawn(r,49,17,34,24);spawn(r,-51,-10,34,24);
    }
    if(name==='music'){
      G.Zombies.reset();G.Bullets.reset();r.stageCast=null;
      // 独立一小节慢拍，避免自选音乐的空白前奏、长按和连打干扰第一次合圈。
      G.Music.stop();
      const m=r.musicScene=G.Music.create(r.musicScene.config);
      const slots=Array.from({length:8},(_,i)=>i%2?null:{type:'tap'});
      m.card={...G.Music.scenes[0],id:8,bpm:72,name:'练习节拍',chart:{beats:4,slots}};
      m.lesson=true;m.energy=95;m.last=0;t.rhythm=true;
    }
    if(name==='ult'){
      spawn(r,88,-10,18,15);spawn(r,-69,34,18,15);spawn(r,40,59,18,15);
    }
    if(name==='finish'){
      G.Zombies.reset();G.Bullets.reset();G.Music.stop();
      G.fx.flash=0;G.fx.shake=0;
      G.Tower.progress().learned=true;G.Save.save();
    }
  }
  const skip={x:24,y:H-63,w:146,h:44};
  function hover(box){
    const p=I.pointer;
    return p.x>=box.x&&p.x<box.x+box.w&&p.y>=box.y&&p.y<box.y+box.h;
  }
  function input(r,dt){
    const t=r.tutorial;
    t.age+=dt;
    if(t.step==='finish'){
      if(t.age>.25&&((I.wasPressed('click')&&entering())||I.wasPressed('enter')||I.wasPressed('space')))exitPortal(r);
      return true;
    }
    if(I.wasPressed('skip')||(I.wasPressed('click')&&hover(skip))){step(r,'finish');return true;}
    const page=pages[t.step];
    if(!page)return false;
    if(t.age>=.12&&(I.wasPressed('click')||I.wasPressed('enter')||I.wasPressed('space'))){
      step(r,page[3]);G.Sfx.ui();
    }
    return true;
  }
  function allowed(r,key){
    return !r?.tutorial || !!controls[r.tutorial.step]?.includes(key);
  }
  function check(r){
    const t=r.tutorial;
    switch(t.step){
      case 'combat':
        if(I.axis().len)t.walked+=Math.hypot(P.x-t.x,P.y-t.y);
        t.x=P.x;t.y=P.y;t.move=t.walked>=12;
        if(r.weaponCd>0)t.attack=true;
        if(t.move&&t.attack&&!G.Zombies.list.length)step(r,'blocked');
        break;
      case 'swap':
        if(r.charId==='anon')step(r,'slide');
        break;
      case 'dash':
        if(P.slideCd>0&&!P.slideT)step(r,'guitar');
        break;
      case 'skills':
        if(r.skillCd>0)t.q=true;
        if(r.stageSkillCd>0)t.e=true;
        if(t.q&&t.e&&!r.stageCast&&P.skillT<=0)step(r,'music');
        break;
      case 'beat':
        if(r.musicScene.charged)step(r,'ready');
        break;
      case 'ult':
        if(!r.musicScene.charged)t.cast=true;
        if(!t.cast&&!G.Zombies.list.length)spawn(r,84,0,18,16);
        if(t.cast&&!r.finale){
          if(!t.settle)t.settle=t.age;
          if(t.age-t.settle>.4)step(r,'finish');
        }
        break;
    }
  }
  const pink='#ff9ec9',blue='#99d9ff',ink='#29203d', paper='#fffaf4';
  const tone=id=>id==='anon'?pink:id==='sakiko'?blue:G.CHARS[id]?.color||blue;
  function box(c,x,y,w,h,r,fill,stroke,line=3){
    c.beginPath();
    if(c.roundRect)c.roundRect(x,y,w,h,r);else c.rect(x,y,w,h);
    c.fillStyle=fill;c.fill();
    if(stroke){c.lineWidth=line;c.strokeStyle=stroke;c.stroke();}
  }
  function text(c,str,x,y,size,color,align='left',limit=900){
    c.font='bold '+size+'px "Microsoft YaHei","PingFang SC",sans-serif';
    c.fillStyle=color;c.textBaseline='middle';c.textAlign=align;
    c.fillText(str,x,y,limit);
  }
  function portrait(c,id,face,x,y,size,time,talk=false){
    const a=id==='anon',s=id==='sakiko',panic=s&&face===2;
    const breath=Math.sin(time*3+(a?0:1.4)),speak=talk?Math.sin(time*15):0;
    c.save();
    c.translate(x+size*.5+(panic?Math.sin(time*49)*3:0),y+size+breath*size*.013-speak*size*.012);
    c.rotate((a?1:-1)*(.012*breath+(panic?.035*Math.sin(time*24):talk?.033:0)));
    c.scale(1,1+breath*.009+speak*.009);
    if((a||s)&&atlas?.naturalWidth){
      const w=atlas.naturalWidth/4,h=atlas.naturalHeight/2;
      c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
      c.shadowColor='rgba(13,7,28,.55)';c.shadowOffsetY=6;c.shadowBlur=8;
      c.drawImage(atlas,face*w+1,(a?0:h)+1,w-2,h-2,-size/2,-size,size,size);
      c.shadowBlur=0;c.shadowOffsetY=0;
      if(talk&&face===0&&speak>-.15){
        const [mx,my]=a?[-.02,.607]:[.026,.612];
        c.beginPath();c.ellipse(mx*size,(my-1)*size,size*.023,size*(.015+.022*speak),0,0,Math.PI*2);
        c.fillStyle='#e98c8d';c.fill();c.strokeStyle='#743e52';c.lineWidth=size*.005;c.stroke();
      }
    }else{
      const ch=G.CHARS[id];
      G.Sprites.draw(c,ch.look?G.Sprites.enemySprite({bossLook:ch.look,sprite:'sakiko'}):id,0,0,1,0,{size:size*.94});
    }
    c.restore();
  }
  function bubble(c,id,lines,x,y,right,age,small=false,action='点击继续'){
    const color=tone(id),width=small?465:568,height=small?82:178;
    const pulse=Math.sin(age*5);
    c.save();
    c.translate(x,y+Math.max(0,1-age*6)*12);
    c.shadowColor='rgba(9,4,21,.4)';c.shadowBlur=14;c.shadowOffsetY=9;
    box(c,0,0,width,height,small?18:28,paper,ink,5);
    c.shadowBlur=0;c.shadowOffsetY=0;
    box(c,7,7,width-14,height-14,small?13:22,paper,color,3);
    c.save();
    c.translate(right?width:0,height*.51);if(right)c.scale(-1,1);
    c.beginPath();c.moveTo(3,-14);c.lineTo(-20,5);c.lineTo(3,12);
    c.strokeStyle=ink;c.lineWidth=5;c.stroke();c.fillStyle=paper;c.fill();c.restore();
    const name=G.CHARS[id].short;
    const nw=small?97:124,nx=right?width-nw-28:28;
    box(c,nx,small?-17:-24,nw,small?33:46,15,color,ink,4);
    text(c,name,nx+nw/2,0,small?19:25,ink,'center',nw-8);
    if(small){
      text(c,lines[0],width/2,45,22,ink,'center',width-38);
    }else{
      lines.forEach((line,i)=>text(c,line,35,(lines.length===1?80:57)+i*43,31,ink,'left',width-70));
      for(let n=0;n<3;n++)box(c,34+n*12,height-31,7,7,4,n===1?color:'#ddd3df');
      if(action)text(c,action+'  ▾',width-31,height-27+pulse*2,19,'#756581','right');
    }
    c.restore();
  }
  function cue(c,t){
    const combat=t.step==='combat',beat=t.step==='beat';
    const tasks={
      combat:[['W A S D','移动躲避',t.move],['鼠标左键',t.attack?'击退怪物':'按住攻击',t.attack&&!G.Zombies.list.length]],
      swap:[['Tab','换爱音上场']],
      dash:[['Shift','朝移动或瞄准方向滑步']],
      skills:[['Q','吉他回旋斩',t.q],['E','吉他三连切',t.e]],
      beat:[['空格','双圈重合时按下 · 还差一拍']],
      ult:t.cast?[['空格','合圈续斩，断拍结束']]:[['R','释放终演']]
    };
    const items=tasks[t.step];if(!items)return;
    if(G.Touch?.enabled)for(const item of items){
      item[0]=({'W A S D':'摇杆','鼠标左键':'攻击',Tab:'换人',Shift:'滑步',Q:'技能',E:'舞台','空格':'节拍',R:'终演'})[item[0]];
    }
    const y=H-132+Math.max(0,1-t.age*5)*30;
    const w=combat?620:t.step==='skills'?530:beat?466:440;
    const x=(W-w)/2,unit=w/items.length;
    const color=t.step==='combat'||t.step==='swap'?blue:pink;
    box(c,x,y,w,85,23,'rgba(21,16,41,.95)',color);
    items.forEach(([key,desc,done],n)=>{
      const kw=key.length>5?123:key.length>1?96:52;
      const tx=x+unit*n+unit/2-(kw+desc.length*23+20)/2;
      const tint=done?'#98f3c9':color;
      box(c,tx,y+22,kw,46,11,done?'#539782':'#8d7b9e');
      box(c,tx,y+18,kw,46,11,done?tint:paper);
      text(c,done?'✓':key,tx+kw/2,y+42,23,ink,'center',kw-10);
      text(c,desc,tx+kw+17,y+43,23,done?tint:paper);
    });
  }
  // 完成练习后停在场景里，出口由玩家主动触发。
  const exit={x:W/2-195,y:599,w:390,h:76};
  const stars=Array.from({length:110},(_,i)=>({a:i*2.39996,v:.18+(i%13)/70,d:(i*37)%107/107}));
  function entering(){
    return hover(exit)||Math.hypot(I.pointer.x-W/2,I.pointer.y-343)<224;
  }
  function portal(c,time,age){
    const hot=entering(),cx=W/2,cy=343,tau=Math.PI*2;
    c.fillStyle='rgba(8,6,31,.76)';c.fillRect(0,0,W,H);
    c.save();c.translate(cx,cy);
    const scale=1-Math.pow(1-Math.min(1,age*1.6),3);
    c.scale(scale,scale);
    const sky=c.createRadialGradient(0,0,0,0,0,310);
    [[0,'#9aeaff'],[.1,'#4e55ad'],[.31,'#242365'],[.55,'#291855'],[.63,'#6851ce'],[.685,'#adfcff'],[.71,'#6098ef'],[.79,'#7045b575'],[1,'#60389a00']].forEach(([p,color])=>sky.addColorStop(p,color));
    c.fillStyle=sky;c.fillRect(-311,-311,622,622);
    c.globalCompositeOperation='lighter';
    for(let i=0;i<17;i++){
      c.beginPath();
      for(let j=0;j<=80;j++){
        const k=j/80,a=time*(.57+i%3*.14)+i*2.4+k*3.6;
        const radius=211+Math.sin(a*3+i)*6+(k-.5)*(i%4===0?124:31);
        c.lineTo(Math.cos(a)*radius,Math.sin(a)*radius);
      }
      c.lineWidth=i%3+1.5;c.strokeStyle=['#9071ff83','#6ceaff75','#ff71ed62'][i%3];c.stroke();
    }
    for(const star of stars){
      const d=(star.d+time*star.v*.31)%1,angle=star.a+time*star.v+d*2.6;
      const x=Math.cos(angle)*d*285,y=Math.sin(angle)*d*285;
      const b=1.3+1.6*Math.abs(Math.cos(time*2+star.a));
      c.globalAlpha=Math.sin(d*Math.PI);c.fillStyle='#dcfaff';
      c.fillRect(x-b,y-b,b*2,b*2);
      if(star.d<.16){c.fillRect(x-1,y-4*b,2,b*8);c.fillRect(x-4*b,y-1,b*8,2);}
    }
    c.globalAlpha=1;c.fillStyle='#fff';c.shadowColor='#9dfdff';c.shadowBlur=24;
    c.beginPath();
    for(let i=0;i<8;i++){
      const a=i*tau/8,r=i%2?9:55+Math.sin(time*3)*6;
      c.lineTo(Math.cos(a)*r,Math.sin(a)*r);
    }
    c.closePath();c.fill();c.restore();
    text(c,'新手教程完成',cx,59,31,'#fff7dd','center');
    box(c,exit.x,exit.y,exit.w,exit.h,22,hot?'#fff5c5':'#cef2ff','#534579',4);
    text(c,G.UI.unlocked()?'穿过传送门，返回主菜单  ›':'穿过传送门 · 看剧情一  ›',cx,637,26,ink,'center',355);
    portrait(c,'sakiko',1,W-245,H-242,224,time,age<2);
    bubble(c,'sakiko',['传送门……又出现了。','千早同学，别松手！'],W-842,H-212,true,age,false,'');
  }
  function shop(c,time){
    c.save();
    portrait(c,'anon',1,24,563,208,time,true);
    bubble(c,'anon',['打怪攒下来的金币，','可以在这里花呀！'],251,595,false,1,false,'');
    portrait(c,'sakiko',0,W-224,563,208,time,true);
    bubble(c,'sakiko',['买下的强化，每一局都有效。','先看看吧，金币可以留着。'],W-813,595,true,1,false,'');
    c.restore();
  }
  // 对话只走游戏时钟，暂停或选卡不消耗对白时长。说话人始终是另一位主控。
  const chat={
    anon:['祥子同学，身后就交给我吧！','刚刚那一下，好帅！','听见了吗？我们合上拍了！','嘿嘿，下一段换我弹？'],
    sakiko:['爱音，别跑得太远了。','刚才那一拍，倒是很准。','跟上我的节奏，别急。','下一段，要我来接吗？'],
    other:['我在这里，随时可以换我。','干得漂亮！','留意身后，我们一起走。','下一段，换我试试？']
  };
  function listen(r){
    if(r.tutorial||r.ended||!['intro','rest','wave'].includes(r.phase))return;
    const id=r.other().id,now=r.time;
    const b=r.banter ||= {id,next:4.5,until:0,last:0,index:0,warned:false,cheered:false,boss:null};
    if(b.id!==id){b.id=id;b.until=0;b.next=now+8;b.last=now;}
    const hp=r.hp/r.stats.hpMax,charged=r.musicScene?.charged;
    if(hp>.5)b.warned=false;
    if(!charged)b.cheered=false;
    if(now-b.last<4 || r.finale || r.kasumiHold)return;
    const anon=id==='anon',saki=id==='sakiko';
    let line='',face=0;
    const factory=r.tower?.floor.i===2&&G.FactoryStory.dialogue(r,id);
    if(factory){line=factory;face=r.wave===20?1:0}
    else if(r.tower?.floor.i===2&&r.wave===20)return;
    else if(hp<.3&&!b.warned&&r.swapCd<=0){
      b.warned=true;face=saki?2:1;
      line=anon?'别硬撑啦！按 Tab 换我！':saki?'爱音，退后！换我来。':'当心！换我上场吧！';
    }else if(now-b.last>=9&&r.bossAlive&&!r.bossAlive.dead&&b.boss!==r.bossAlive){
      b.boss=r.bossAlive;face=1;line=anon?'哇，好大的阵仗！小心！':'注意对方的起手动作！';
    }else if(now-b.last>=9&&charged&&!b.cheered){
      b.cheered=true;face=3;line=anon?'攒满了！来一段终演吧！':'时机到了，按 R 吧！';
    }else if(now>=b.next){
      const duo=anon&&r.charId==='sakiko'||saki&&r.charId==='anon';
      const lines=duo?chat[id]:chat.other;
      line=lines[b.index++%lines.length];face=b.index%2?0:3;
    }
    if(!line)return;
    if([0,2,3].includes(r.tower?.floor.i)&&saki){
      line=r.charId==='anon'?line.replace('爱音，','千早同学，'):line.replace('爱音，','');
    }
    b.face=face;b.text=line;b.last=now;b.until=now+3.35;b.next=now+17+(b.index*7%9);
  }
  function partner(c,r,time){
    if(r.ended||!['intro','rest','wave'].includes(r.phase))return;
    const id=r.other().id,b=r.banter;
    const talk=b?.id===id&&b.until>r.time;
    const line=talk?b.text:r.captionT>0&&r.caption?.who===id?r.caption.text:'';
    if(r.portraitId!==id){r.portraitId=id;r.portraitAt=time;}
    const age=time-r.portraitAt;
    const point=r.screenPoint(P.x,P.y);
    const pop=talk?Math.min(1,(r.time-b.last)*5,(b.until-r.time)*5):0;
    const size=142+pop*24;
    const x=W-size-17,y=H-size-9+Math.pow(Math.max(0,1-age*4),2)*size;
    c.save();
    const edge=W-(line?680:224);
    if((point.x>edge&&point.y>H-230)||(I.pointer.x>edge&&I.pointer.y>H-195))c.globalAlpha=.34;
    const face=talk?b.face:age<.55?3:0;
    portrait(c,id,face,x,y,size,time,!!line);
    box(c,x+12,y+size-10,size-24,7,4,tone(id));
    if(line){
      if(talk)c.globalAlpha*=pop;
      bubble(c,id,[line],x-483,H-116,true,talk?r.time-b.last:1,true);
    }
    c.restore();
  }
  function draw(c,r,time){
    const t=r.tutorial;
    c.save();
    if(!t){if(!G.Touch?.enabled)partner(c,r,time);c.restore();return;}
    if(t.step==='finish'){portal(c,time,t.age);c.restore();return;}
    const page=pages[t.step],active=page?.[0],right=active==='sakiko';
    if(page){
      c.fillStyle='rgba(13,9,31,.32)';c.fillRect(0,0,W,H);
    }
    if(!t.reveal||t.step==='reveal'||t.step==='request'||t.step==='swap'){
      const shift=t.reveal?(t.step==='reveal'?1-Math.pow(Math.max(0,1-t.age*1.85),3):1):0;
      const y=24+shift*214;
      const leftFace=active==='anon'?page[1]:t.step==='panic'?1:t.step==='combat'||t.step==='swap'?2:0;
      const rightFace=right?page[1]:['danger','help','combat','swap'].includes(t.step)?2:0;
      portrait(c,'anon',leftFace,18,y,266,time,active==='anon'&&t.age<2.1);
      portrait(c,'sakiko',rightFace,W-280,y,266,time,right&&t.age<2.1);
      if(t.step==='help'||(t.step==='combat'&&t.age<.45)){
        const tap=t.step==='combat',k=tap?1-t.age/.45:1;
        c.save();c.globalAlpha=k;
        c.translate(285,219+Math.sin(time*5)*3);
        c.scale(k,k);c.beginPath();c.arc(0,0,25,0,Math.PI*2);
        c.fillStyle='#ffdf80';c.fill();c.lineWidth=5;c.strokeStyle=ink;c.stroke();
        text(c,'?',0,2,32,ink,'center');c.restore();
      }
      if(page)bubble(c,active,G.Touch?.enabled?mobilePage(t.step).lines:page[2],right?W-873:t.step==='help'?345:305,y+44-shift*102,right,t.age,false,t.step==='help'?'打开提示':'点击继续');
      if(t.reveal)box(c,9,8,688,121,13,'rgba(158,222,255,.04)','#ffdf92',3+Math.sin(time*6));
    }else{
      const id=active||r.other().id,size=page?226:152,x=W-size-19,y=H-size-17;
      portrait(c,id,page?page[1]:r.finale?3:0,x,y,size,time,!!page&&t.age<2.1);
      if(page)bubble(c,id,page[2],x-596,y+30,true,t.age,false,'点击继续');
    }
    if(!page)cue(c,t);
    box(c,skip.x,skip.y,skip.w,skip.h,13,hover(skip)?'#625682':'rgba(17,14,31,.82)','#978bab',2);
    text(c,'跳过教程  ›',skip.x+skip.w/2,skip.y+22,20,paper,'center');
    c.restore();
  }
  function mobilePage(step){
    const page=pages[step];if(!page)return;
    const lines=page[2].map(line=>line.replace('鼠标方向','锁定的方向').replace('按空格','点节拍'));
    return {name:page[0]==='anon'?'爱音':'祥子',lines};
  }
  G.Tutorial={mobilePage,start,input,allowed,check,draw,shop,listen};
})();
