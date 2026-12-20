// 守层者与唤醒后的队友共用动作。以 96 × 80 原图标定肩、腰、裙摆和发色。
// 战斗坐标保持在碰撞体上，动作只驱动绘制。局部坐标原点为双脚之间。
(function(){
  'use strict';
  const G=window.G,P=G.Player,{sin,cos,abs,round,PI}=Math,tau=PI*2;
  const rigs=[
    // 中心、肩线、裙摆、腰宽的一半、腿间距的一半、袜口、袖、袜、发底色、发高光、发长、乐器
    [49,44,66,10,7,8,'#aa272c','#442b32','#592e30','#a96a59',47,'star'],
    [48,36,63,10,5,5,'#444d55','#272631','#785043','#d6b090',48,'bass'],
    [48,39,64,9,4,11,'#21476a','#252535','#84889f','#e2e4f5',38,'cat'],
    [48,35,62,9,5,9,'#23385c','#172038','#16132b','#41395b',51,'drums'],
    [46,33,59,10,6,6,'#221f38','#242237','#655ca3','#c5b9fc',46,'ice'],
    [46,40,62,10,7,9,'#9b3339','#493334','#b87a29','#fff19e',52,'circus'],
    [49,36,63,9,4,0,'#332235','#442139','#49ab91','#bbf6c8',40,'rose'],
    [48,35,65,9,4,0,'#30446c','#483846','#50475b','#9e9099',36,'orbit']
  ].map(([cx,neck,hem,waist,hip,sock,sleeve,hose,hair,light,length,tool],i)=>
    ({cx,neck,hem,waist,hip,sock,sleeve,hose,hair,light,length,tool,i}));
  const ink='#171529',skin='#ffe1cb',white='#fff9ec',gold='#ffe498';
  const clamp=x=>Math.max(0,Math.min(1,x)),ease=x=>(x=clamp(x),x*x*(3-2*x));
  const sheet=document.createElement('canvas'),brush=sheet.getContext('2d');
  sheet.width=176;sheet.height=144;brush.imageSmoothingEnabled=false;
  function box(c,x,y,w,h,color){c.fillStyle=color;c.fillRect(round(x),round(y),w,h);}
  function path(c,color,w,...xy){
    c.beginPath();c.moveTo(round(xy[0]),round(xy[1]));
    for(let i=2;i<xy.length;i+=2)c.lineTo(round(xy[i]),round(xy[i+1]));
    c.strokeStyle=color;c.lineWidth=w;c.lineCap='round';c.lineJoin='round';c.stroke();
  }
  function oval(c,x,y,w,h,color){
    c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,0,0,tau);c.fill();
  }
  function star(c,x,y,r,color,n=4,angle=0){
    c.beginPath();
    for(let k=0;k<2*n;k++){
      const a=k*PI/n-PI/2+angle,d=k%2?r*.44:r;
      c.lineTo(x+cos(a)*d,y+sin(a)*d);
    }
    c.closePath();c.fillStyle=color;c.fill();
  }
  // 每位的同一枚标记出现在技能格、音弹和施法动作中。
  function emblem(c,i,x,y,r,color,t=0){
    c.save();c.translate(x,y);c.rotate(t);c.scale(r/10,r/10);
    if(i===0){star(c,0,0,10,gold,5);star(c,0,0,6,color,5);}
    if(i===1){
      for(const s of [-1,1]){c.beginPath();c.arc(0,0,7,s<0?PI:0,s<0?tau:PI);c.strokeStyle=s<0?white:color;c.lineWidth=2;c.stroke();oval(c,5*s,0,3,3,color);}
    }
    if(i===2){
      oval(c,0,4,6,4,color);for(let k=-1;k<=1;k++)oval(c,k*6,-4+abs(k)*2,2.4,3,white);
    }
    if(i===3){
      star(c,0,0,10,color,8);path(c,white,2,-5,-6,5,6);path(c,white,2,5,-6,-5,6);
    }
    if(i===4)for(let k=0;k<6;k++){
      c.rotate(PI/3);path(c,color,1.6,0,0,0,10);path(c,white,1.2,-3,6,0,4,3,6);
    }
    if(i===5){
      for(let k=0;k<6;k++){c.rotate(PI/3);oval(c,0,6,3,4,[color,'#ff799e','#71efff'][k%3]);}
    }
    if(i===6){
      for(let k=0;k<5;k++){c.rotate(tau/5);oval(c,0,5,4,5,k%2?color:'#d15383');}
      star(c,0,0,5,gold);
    }
    if(i===7){
      c.rotate(-.55);c.strokeStyle=color;c.lineWidth=1.6;c.beginPath();c.ellipse(0,0,10,4,0,0,tau);c.stroke();star(c,0,0,8,color);oval(c,9,0,2,2,white);
    }
    oval(c,0,0,2,2,white);c.restore();
  }
  function leg(c,g,hx,hy,fx,fy,lift,near){
    const kneeX=(hx+fx)*.5+lift*.6+1,kneeY=(hy+fy)*.5-lift*.24;
    path(c,ink,6,hx,hy,kneeX,kneeY,fx,fy-2);
    path(c,near?skin:'#d6acaa',4,hx,hy,kneeX,kneeY,fx,fy-2);
    const start=clamp(g.sock/(80-g.hem+4));
    const sx=hx+(fx-hx)*start,sy=hy+(fy-hy)*start;
    if(start<.5)path(c,g.hose,4,sx,sy,kneeX,kneeY,fx,fy-2);
    else path(c,g.hose,4,sx,sy,fx,fy-2);
    if(g.sock===0)path(c,'#ffffff25',1,hx+1,hy,fx+1,fy-3);
    box(c,fx-3,fy-5,6,4,ink);box(c,fx-3,fy-3,8,3,ink);
    box(c,fx-2,fy-4,4,2,g.i===6?'#861842':g.hose);box(c,fx,fy-3,4,1,g.i===5?gold:'#84778a');
    if(!near)box(c,fx-2,fy-2,6,1,'#191726');
  }
  function arm(c,g,s,x,y,tx,ty){
    const ex=(x+tx)*.5+s*2,ey=(y+ty)*.5+Math.max(1,5-abs(tx-x)*.18);
    path(c,ink,7,x,y,ex,ey,tx,ty);
    path(c,g.sleeve,5,x,y,ex,ey,tx,ty);
    path(c,'#ffffff40',1,x+1,y-2,ex+1,ey-2);
    if(g.i===0||g.i===6)path(c,skin,4,ex,ey,tx,ty);
    else box(c,tx-2,ty-3,5,3,g.i===5?gold:'#b8b5bf');
    box(c,tx-2,ty-2,5,5,'#c58680');box(c,tx-2,ty-2,5,4,skin);
  }
  // 远端手握住琴颈，另一只手每拍扫过弦桥。重拍加大幅度。
  function strings(c,g,v){
    const {kick,lift,accent,wind,beat,dy,color,neck}=v;
    const bass=g.i===1,cat=g.i===2,len=bass?39:cat?30:33;
    const x=-5+kick*4,y=neck+13+kick*2-lift*3;
    const a=-.31+dy*.29+(beat===2?-.46:.39)*kick*(accent?1.5:1)-wind*.8-lift*.45;
    const grip=18+(bass?3:0);
    arm(c,g,1,8,neck+3,x+cos(a)*grip,y+sin(a)*grip);
    c.save();c.translate(round(x),round(y));c.rotate(a);
    const enamel=bass?'#62cbb8':cat?'#eaf5ff':'#e72f4e';
    box(c,0,-3,len,7,ink);box(c,1,-2,len-1,5,bass?'#674942':'#915833');
    for(let j=7;j<len-3;j+=4)box(c,j,-2,1,5,'#edc992');
    box(c,len-2,-4,10,7,ink);box(c,len-1,-3,8,5,enamel);
    for(let j=0;j<3;j++)box(c,len+j*3,-5,2,2,gold);
    if(g.i===0){star(c,0,0,15,ink,5,-.2);star(c,0,0,12,enamel,5,-.2);}
    else{
      for(const side of [-1,1]){
        oval(c,-3,side*4,10,6,ink);oval(c,-3,side*4,8,4,enamel);
        oval(c,5,side*4,6,4,ink);oval(c,5,side*4,5,3,enamel);
      }
      box(c,-9,-5,15,10,enamel);
    }
    box(c,-6,-3,10,7,cat?'#446ea1':white);box(c,-6,-3,2,7,ink);box(c,-4,0,len+3,1,white);
    if(bass){
      path(c,'#134253',3,-9,-7,-13,-4,-9,5,-3,9,6,6);
      path(c,'#a6fff0',1.5,-9,-7,-13,-4,-9,5,-3,9,6,6);
      box(c,7,1,len-7,1,'#8ff7da');emblem(c,1,len+5,-1,5,color,v.time);
    }else if(cat){
      for(const u of [-10,-3])path(c,'#dce9ff',3,u,-6,u+2,-11,u+5,-6);
      for(let n=0;n<3;n++)path(c,color,1.5,len+n*3,1,len+n*3+4,-6-kick*6);
    }else{
      path(c,gold,1,-7,3,-4,-4,6,-3);
      star(c,len+4,-1,5,gold,5);
    }
    box(c,grip-2,-3,5,3,skin);
    if(kick>.2)star(c,len+7,0,3+kick*4,white);
    c.restore();
    arm(c,g,-1,-8,neck+3,x+2+kick*3,y-4+(beat===2?1-kick:kick)*9+wind*2);
  }
  function drums(c,g,v){
    for(const s of [-1,1]){
      const {kick,wind,lift,neck,beat,accent,color}=v;
      const strike=accent||s===(beat===2?-1:1)?kick:0;
      const x=s*(13+5*strike),y=neck+7+strike*6-8*(wind+lift)-4*(kick-strike);
      const end=x+s*(9+5*strike),bottom=y-15+19*strike;
      if(strike>.12||wind>.2){
        oval(c,s*27,neck+21,10,4,'#ff7432a6');oval(c,s*27,neck+19,10,3,color);
        oval(c,s*27,neck+18,8,2,white);
      }
      path(c,ink,3,x-s*2,y+2,end,bottom);path(c,gold,1.5,x-s*2,y+2,end,bottom);
      box(c,end-1,bottom-2,3,4,white);
      arm(c,g,s,s*8,neck+2,x,y);
      if(strike>.6)star(c,end,bottom,7,color,6);
    }
  }
  function vocal(c,g,v){
    const {neck,kick,lift,wind,color,dy,accent,time}=v;
    const micX=-9+kick*5,micY=neck+9-7*kick-3*lift;
    arm(c,g,-1,-8,neck+2,micX,micY);
    path(c,ink,4,micX-3,micY+5,micX+3,micY-4);
    path(c,color,1.5,micX-3,micY+4,micX+3,micY-4);
    oval(c,micX+4,micY-5,4,4,ink);oval(c,micX+4,micY-5,3,3,color);
    box(c,micX+3,micY-7,3,1,white);box(c,micX-2,micY,4,3,skin);
    if(g.i===4){
      for(let j=-1;j<=1;j++)star(c,micX+2+j*4,micY-10+abs(j)*2,4,color);
      path(c,color,2,micX-2,micY+3,micX-6,micY+10);
    }else if(g.i===5){
      for(let j=0;j<3;j++)path(c,[gold,'#fc669d','#58f4ff'][j],2,micX-2,micY+4,micX-8-j*3,micY+6+sin(time*5+j)*3,micX-9-j*4,micY+12+j);
      star(c,micX+4,micY-6,5,gold,5);
    }else{
      c.strokeStyle='#a7eaff';c.lineWidth=1.2;c.beginPath();c.ellipse(micX+4,micY-5,7,3,-.6,0,tau);c.stroke();
      star(c,micX-4,micY+6,4,gold);
    }
    const tx=12+13*kick+6*lift,ty=neck+15-12*kick+dy*11*kick-16*lift-10*wind;
    arm(c,g,1,8,neck+3,tx,ty);
    emblem(c,g.i,tx+6,ty-3+sin(time*4),4+3*wind+kick*(accent?6:3),color,time*1.3);
  }
  function staff(c,g,v){
    const {neck,kick,wind,lift,dy,color,beat,time}=v;
    const a=-.85+kick*(.76+.4*dy)-(beat===2?.36*kick:0)-wind*.52-lift*.3;
    const x=6+3*kick,y=neck+13;
    const ux=cos(a),uy=sin(a);
    arm(c,g,1,8,neck+3,x+5*ux,y+5*uy);
    c.save();c.translate(x,y);c.rotate(a);
    path(c,'#542339',4,-20,0,33,0,41,-6,47,0,41,6,34,0);
    path(c,gold,2,-20,0,33,0,41,-6,47,0,41,6,34,0);
    box(c,25,-3,5,3,'#58c194');box(c,21,0,4,4,'#93dd88');
    emblem(c,6,41,0,5+kick*3,color,time);c.restore();
    arm(c,g,-1,-8,neck+2,x-8*ux,y-8*uy);
  }
  function hair(c,g,x,y,sway){
    // 发束从头顶向两侧散开，后发始终挡住原图的脸。
    const w=g.i===0?15:16, crown=g.i===0?13:g.i===5?9:5;
    const center=y+crown+12;
    oval(c,x,center,w+1,13,g.hair);
    for(let j=-w;j<=w;j++){
      const t=j/w,top=round(crown+11-11*Math.sqrt(1-t*t));
      const tip=g.length-round(t*t*(g.length-g.neck+6)*.68)+round(1.6*sin(j*1.2));
      const xx=x+j,tail=xx+round(sway*.6+t*1.6);
      const shade=abs(t)>.83?'#17112855':j%4===1?'#21163833':'#ffffff08';
      path(c,g.hair,2,xx,y+top,xx,y+g.neck-8,tail,y+tip);
      path(c,shade,1,xx,y+top+4,xx,y+g.neck-9,tail,y+tip);
      const band=round(crown+8+2*t*t+sin(t*3)),l=round(2+sin(j*1.5));
      if(abs(j)<w-2){box(c,xx,y+band,1,l,g.light);box(c,xx,y+band+l,1,4,'#ffffff25');}
    }
    if([0,4,5,6].includes(g.i))emblem(c,g.i,x-12,y+crown+9,5,g.light);
  }
  function outfit(c,img,g,v){
    const {neck,back,lean,sway}=v;
    const h=g.hem-g.neck;
    c.save();c.translate(0,neck+h);
    const tilt=round(lean);
    // 保留原来的领口与裙摆，去掉立绘中固定的手和杖。
    if(g.i===6){
      box(c,-9,-h,18,18,'#321e35');
      for(let i=0;i<14;i++)box(c,-9-Math.floor(i*.4),i-14,18+2*Math.floor(i*.4),1,i>10?'#146156':'#6d122e');
      box(c,-2,-h,5,8,'#9fdfcc');
    }else{
      const hw=g.waist;
      c.drawImage(img,g.cx-hw,g.neck,2*hw,h,-hw,-h,2*hw,h);
      const skirt=[59,58,60,58,55,57,55,58][g.i];
      const edge=[15,13,10,11,15,13,14,11][g.i];
      c.drawImage(img,g.cx-edge,skirt,edge*2,g.hem-skirt,-edge,skirt-g.hem,edge*2,g.hem-skirt);
    }
    if(back)box(c,-8,-h,16,Math.max(7,h-10),g.sleeve);
    c.translate(0,-g.hem);
    const headY=round(-v.nod),left=tilt-g.cx;
    const width=g.i===6?65:96;
    c.drawImage(img,0,0,width,g.neck+1,left,headY,width,g.neck+1);
    if(back)hair(c,g,tilt,headY,sway);
    c.restore();
  }
  function render(ctx,ch,x,y,size,v,look=ch.look){
    const g=rigs[ch.rank],key=G.Sprites.enemySprite({bossLook:look});
    if(!key){emblem(ctx,g.i,x,y-size*.5,size*.2,ch.color,v.time);return;}
    const img=G.Sprites.get(key).base,c=brush;
    const {time,phase,gait,dx,dy,side,kick,lift,wind,accent,beat,slide,hurt}=v;
    const stride=sin(phase*tau)*gait,weight=abs(stride),pace=sin(time*3.35+g.i);
    const close=[2,3,6].includes(g.i),energetic=g.i===0||g.i===5;
    const drive=(close?5:-2)*kick-3*wind-4*hurt;
    const bend=2*pace*(1-gait)*.4-weight*2.5+7*slide+3*wind+2*hurt-lift*(energetic?12:7);
    const center=round(drive+slide*4+stride*side*.9);
    const base=round(bend);
    const lean=drive*.55+5*slide+v.turn*side+stride*.6;
    const info={...v,lean,neck:g.neck-80,sway:-lean-2*stride,color:ch.color,
      nod:pace*.7+kick*(accent?2:1)-wind};
    c.clearRect(0,0,176,144);c.save();c.translate(88,112);
    if(v.slot===3){
      c.save();c.globalAlpha=.5*lift+.18;
      for(let n=0;n<7;n++){
        const a=n*tau/7+time*2;
        star(c,cos(a)*32,-48+sin(a)*33,3+lift*2,n%2?ch.color:gold);
      }
      c.restore();
    }
    c.save();c.translate(center,base);
    if(v.back&&!look.maple)instrument(c,g,info);
    c.restore();
    if(look.maple){
      // 新披肩和长裙是完整立绘，不能沿用旧制服的分件坐标。
      c.translate(center,base);
      c.rotate(lean*.015+stride*.024);
      c.drawImage(img,-48,-80);
      // 手臂已经画在披肩下，星石与武器单独悬浮在手边。
      const mx=21+10*kick,my=-29+pace*2-12*wind-7*lift+dy*kick*9;
      if(v.alt){
        c.save();c.translate(mx,my);c.rotate(-.24+.45*kick);
        c.scale(1.25,1.25);G.Armory.paint(c,g.i,ch.color,kick);c.restore();
      }else emblem(c,g.i,mx,my,4+3*wind+kick*(accent?6:3),ch.color,time*1.3);
    }else{
      for(let n=0;n<2;n++){
        const s=(stride*v.walkY<0?-1:1)*(n===0?-1:1);
        const step=stride*s,raise=Math.max(0,sin(tau*phase+PI/2)*s)*gait;
        const fx=s*(g.hip+.5)+step*dx*side*9+s*(slide*9+kick*(accent?6:3)+wind*2);
        const fy=step*v.walkY*3-raise*5-lift*((energetic?12:7)+(s<0?3:0))-slide*(s<0?2:0);
        leg(c,g,center+g.hip*s,base+g.hem-84,fx,fy,raise*4+slide*4,n===1);
      }
      c.translate(center,base);
      outfit(c,img,g,info);
    }
    if(!v.back&&!look.maple)instrument(c,g,info);
    c.restore();
    if(hurt>0){
      c.save();c.globalCompositeOperation='source-atop';c.globalAlpha=.72*hurt;
      box(c,0,0,176,144,white);c.restore();
    }
    const scale=size/80;
    ctx.save();ctx.translate(G.snapPixel(x),G.snapPixel(y));ctx.scale(side,1);
    ctx.imageSmoothingEnabled=false;
    if(slide>.1){
      ctx.save();ctx.globalAlpha*=slide*.24;
      ctx.drawImage(sheet,-scale*88-v.slideX*side*12,-scale*112-v.slideY*12,176*scale,144*scale);
      ctx.restore();
    }
    ctx.drawImage(sheet,-scale*88,-scale*112,176*scale,144*scale);
    ctx.restore();
  }
  function instrument(c,g,v){
    if(v.alt){
      const x=(7+10*v.kick),y=v.neck+14-6*v.lift+v.dy*v.kick*9;
      for(const s of [-1,1])arm(c,g,s,8*s,v.neck+3,x+s*7,y);
      c.save();c.translate(x,y);c.scale(1.55,1.55);
      c.rotate((g.i===0||g.i===6?v.dy*.88:-.2)+v.kick*(g.i===2?.75:.15));
      G.Armory.paint(c,g.i,v.color,v.kick);c.restore();return;
    }
    if(g.i<3)strings(c,g,v);
    else if(g.i===3)drums(c,g,v);
    else if(g.i===6)staff(c,g,v);
    else vocal(c,g,v);
  }
  // 同一三拍计时，使用各自的音区和起音。
  function sound(ch,beat,slot=0){
    const i=ch.rank,heavy=beat===3||slot>0;
    const hz=[330,110,392,144,494,523,247,440][i]*[1,1,1.26,1.5][beat];
    if(i===3||i===2)G.Sfx.noise({dur:i===3?.09:.055,freq:i===3?930:1880,gain:.11});
    const type=['triangle','sine','sawtooth','sine','sine','triangle','triangle','sine'][i];
    G.Sfx.blip({type,f0:hz,f1:hz*(i===3?.32:i===1?.78:1.03),dur:heavy?.19:.12,gain:i===2?.045:.12});
    if(heavy)G.Sfx.blip({type:'triangle',f0:hz*1.5,f1:hz*2,dur:.16,gain:.055});
  }
  function action(owner,time,slot,a,beat,duration){
    const old=owner.motion;
    if(old&&time<old.start+old.duration*.72&&old.slot>slot)return;
    owner.motion={start:time,slot,a,beat,duration};
  }
  function pose(time,a,phase,gait,dx,walkY,move,cue,flash=0){
    const t=move?clamp((time-move.start)/move.duration):1;
    const active=t<1,slot=active?move.slot:-1,beat=active?move.beat:0;
    const accent=beat===3||slot>0;
    const wind=cue?ease(1-cue.time/cue.duration):0;
    if(active)a=move.a;else if(cue)a=cue.a;
    const dy=sin(a),side=cos(a)<-.08?-1:1;
    const kick=active?(.8+.2*ease(t/.14))*(1-ease((t-(accent?.31:.18))/.61)):0;
    const lift=(slot===3?.96:slot===1?.67:slot===2?.38:0)*sin(PI*t);
    const hurt=clamp(flash/.22);
    return {time,a,phase,gait:gait*(1-.45*kick),dx,walkY,dy,side,kick,lift,wind,accent,
      slot,beat,slide:0,slideX:0,slideY:0,turn:0,hurt,back:dy<-.54};
  }
  function player(ctx,r,p){
    const a=PI/2-p.angle,t=r.tower;
    const v=pose(r.time,a,p.phase,p.gait,p.walkDX,p.walkDY,t.motion,null,P.flash);
    v.alt=G.Armory.active(r);v.turn=P.turnLean*2;
    const hop=t.gear.step;
    if(hop?.axis){
      v.slide=Math.max(0,sin(PI*hop.life/.13));v.slideX=hop.axis.x;v.slideY=hop.axis.y;
      v.gait*=1-v.slide;
    }
    if(P.slideT>0){
      v.slide=Math.max(0,sin(PI*P.slideT/.2));v.slideX=P.slideX;v.slideY=P.slideY;
      v.side=P.slideX<-.04?-1:1;v.back=P.slideY<-.54;
      v.lift*=1-v.slide;v.gait*=1-v.slide;
    }
    render(ctx,r.char(),P.x,P.y+8-P.holdLift,40,v);
  }
  function boss(ctx,z,r,alpha){
    const v=pose(r.time,G.angleTo(z.x,z.y,P.x,P.y),z.walkT,z.walking?1:0,
      z.stepDX||0,z.stepDY||0,z.motion,z.cue,z.flash);
    v.alt=z.armed;
    ctx.save();ctx.globalAlpha=alpha;
    if(z.cue){
      const q=z.cue,charge=clamp(1-q.time/q.duration);
      for(let k=0;k<3+q.slot;k++){
        const a=k*tau/(3+q.slot)+charge*1.6;
        const rad=(.88-.34*charge)*z.size;
        star(ctx,z.x+rad*cos(a),z.y-12+rad*sin(a)*.7,1.5+2*charge,'#ffbd99');
      }
    }
    render(ctx,G.CHARS[z.def.id],z.x,z.y+z.size*.34,z.size,v,z.def.bossLook||undefined);ctx.restore();
  }
  function sweep(c,v){
    const t=clamp(1-v.time/v.life),arc=v.rank===3?tau:v.rank===6?3.8:2.6;
    const a=v.a-arc/2+arc*ease(t/.85),dir=v.beat===2?-1:1;
    const r=v.reach*(v.rank===3?.24+.76*ease(t):.82+.18*t);
    c.save();c.translate(v.x,v.y);c.globalAlpha=1-t*t;
    if(dir<0){c.rotate(2*v.a);c.scale(1,-1);}
    if(v.rank===3){
      c.beginPath();c.strokeStyle=v.ink;c.lineWidth=1+3*(1-t);c.arc(0,0,r,0,tau);c.stroke();
      for(let k=0;k<8;k++)star(c,cos(k*PI/4)*r,sin(k*PI/4)*r,3,white);
    }else{
      for(let k=0;k<9;k++){
        const start=Math.max(v.a-arc/2,a-k*.105);
        c.beginPath();c.arc(0,0,r-k*.35,start,start+.125);
        c.strokeStyle=k? v.ink:white;c.lineWidth=(v.beat===3?5:3)*(1-k/10);c.stroke();
      }
      emblem(c,v.rank,cos(a)*r,sin(a)*r,v.beat===3?6:4,v.ink,t*dir);
    }
    c.restore();
  }
  function bloom(c,v){
    const t=1-v.time/v.life,ink=v.ink;
    c.save();c.globalAlpha*=1-t*t;
    // 雷击、冲刺与光束沿实际判定线发光，花阵与星图连接落点。
    if(v.areas.length>2&&!v.areas[0].len){
      const [center,...petals]=v.areas;
      petals.forEach((p,i)=>{
        const next=petals[(i+(v.rank===7?2:1))%petals.length];
        path(c,ink+'bd',1,p.x,p.y,next.x,next.y);
        if(i%2===0)path(c,ink+'aa',1,p.x,p.y,center.x,center.y);
        emblem(c,v.rank,p.x,p.y,5+3*t,ink,t);
      });
    }else for(const area of v.areas){
      if(area.len){
        c.save();c.translate(area.x,area.y);c.rotate(area.a);
        box(c,0,-area.r,area.len,2*area.r,ink+'33');
        box(c,0,-1,area.len,2,white);
        emblem(c,v.rank,area.len*ease(t*1.6),0,8,ink,t*3);
        c.restore();
      }else if(!area.arc){
        c.strokeStyle=ink;c.lineWidth=2*(1-t)+.4;c.beginPath();
        c.arc(area.x,area.y,area.r*(.42+.58*ease(t)),0,tau);c.stroke();
        for(let j=0;j<6;j++){
          const a=t+j*tau/6;
          star(c,area.x+area.r*cos(a),area.y+area.r*sin(a),3,white);
        }
      }
    }
    if(v.slot===3||!v.areas.length){
      const n=v.slot===3?6:3;
      for(let k=0;k<n;k++){
        const a=t*1.5+v.turn*.5+tau*k/n,d=21+t*21;
        emblem(c,v.rank,v.x+d*cos(a),v.y+d*sin(a)*.55,3+2*(1-t),ink,a);
      }
    }
    c.restore();
  }
  function preview(ctx,ch,time,slot,armed=false){
    const t=time%1.65,hit={start:time-t+.4,slot,a:.1,beat:slot?3:1+Math.floor(time/1.65)%3,duration:.56};
    const move=t>=.4?hit:null,cue=t<.4?{a:.1,duration:.4,time:.4-t}:null;
    const v=pose(time,0,time*1.7%1,t>1.08?.68:0,1,0,move,cue);
    v.side=-1;v.alt=armed;
    if(armed){
      const count=G.TowerCombat.second[ch.rank][1],k=Math.min(count-1,Math.floor(t/1.65*count));
      const areas=G.TowerCombat.armedAreas(ch.rank,{x:0,y:0},{x:102,y:0},0,k);
      ctx.save();ctx.translate(108,78);ctx.scale(-.54,.54);ctx.globalAlpha=.65;
      for(const z of areas){
        ctx.save();ctx.translate(z.x,z.y);ctx.rotate(z.a||0);
        ctx.lineWidth=2;ctx.strokeStyle=ch.color;ctx.fillStyle=ch.color+'46';ctx.beginPath();
        if(z.len)ctx.rect(0,-z.r,z.len,2*z.r);else ctx.arc(0,0,z.r,0,tau);
        ctx.fill();ctx.stroke();ctx.restore();
      }
      ctx.restore();
    }else if(t>.4&&t<1.05){
      const progress=(t-.4)/.65,color=ch.color;
      ctx.save();ctx.globalAlpha=1-progress*progress;
      const type=ch.types[slot];
      const rays=G.TowerCombat.directions(type,Math.PI,0,false);
      if(['beam','rush','cross'].includes(type)){
        path(ctx,color,7,4,81,88,81);path(ctx,white,2,4,81,88,81);
      }else if(['slash','hammer','blade','storm','bloom','meteor','nova','choir','garden','galaxy','frost','pull'].includes(type)){
        ctx.strokeStyle=color;ctx.lineWidth=3;
        ctx.beginPath();ctx.arc(58,83,12+progress*39,1.5,5.1);ctx.stroke();
        for(let i=0;i<4;i++)emblem(ctx,ch.rank,58+cos(1.5+i*1.2)*40,83+sin(1.5+i*1.2)*33,6,color,t);
      }else for(const a of rays){
        const d=23+progress*64;
        emblem(ctx,ch.rank,88+d*cos(a),78+d*sin(a),7,color,t);
      }
      ctx.restore();
    }
    let cx=armed?108:88;
    if(!armed&&ch.rank===0&&slot===0&&t>.4&&t<1.2){
      const p=Math.min(1,(t-.4)/.25);
      cx-=23*(1-(1-p)**2);v.slide=sin(PI*p);v.slideX=-1;
      for(let k=0;k<3;k++)star(ctx,cx+19+8*k,102+4*sin(t*7+k),2+2*p,gold,5);
    }
    if(ch.rank===7){
      for(let k=0;k<5;k++){
        const a=t*2+k*tau/5;
        const p=slot===0?Math.min(1,Math.max(0,(t-.4-.035*k)*1.9)):0;
        const x=88+42*cos(a),y=74+36*sin(a);
        ctx.save();ctx.globalAlpha=1-p;
        ctx.fillStyle='#bdfaff';ctx.font='bold 15px sans-serif';
        ctx.fillText('♪',x*(1-p)+9*p,y*(1-p)+(35+16*k)*p);ctx.restore();
      }
    }
    render(ctx,ch,cx,112,80,v);
  }
  G.TowerMotion={sweep,sound,bloom,emblem,action,pose,player,boss,preview};
})();
