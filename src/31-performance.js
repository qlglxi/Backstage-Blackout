// 两名演奏者共用三拍计时。命中沿用即时判定，人物从接触姿态开始随拍收势。
(function () {
  'use strict';
  const G=window.G, P=G.Player, tau=Math.PI*2;
  const {sin,cos,abs,round}=Math;
  const snap=G.snapPixel;
  const mix=(a,b,t)=>a+(b-a)*t;
  function ease(x){
    x=G.clamp(x,0,1);
    return x*x*(3-2*x);
  }
  function reset(run){
    run.phrase={beat:0,until:0,primed:false};
    P.beat=0;
    P.stageBeat=false;
  }
  function prime(run){
    run.phrase={beat:2,until:run.time+1,primed:true};
  }
  function animate(angle,beat,seconds,stage){
    P.atkT=P.atkDuration=seconds;
    P.atkAng=angle;
    P.beat=beat;
    P.stageBeat=stage;
  }
  function attack(run,angle){
    const phrase=run.phrase;
    const beat=run.time<phrase.until ? phrase.beat%3+1 : 1;
    phrase.beat=beat;
    phrase.primed=false;
    phrase.until=run.time+1;
    const guitar=run.charId==='anon';
    const seconds=Math.min(guitar?0.43:0.29,Math.max(0.075,run.weaponCd));
    animate(angle,beat,seconds,false);
    if(run.char().look){G.TowerMotion.sound(run.char(),beat);return beat;}
    if(guitar){
      G.Sfx.noise({dur:beat===3?0.16:0.09,freq:[0,1400,2000,850][beat],gain:0.16});
      G.Sfx.blip({type:'sawtooth',f0:[0,294,392,220][beat],f1:beat===3?82:147,dur:0.12,gain:0.085});
      if(beat===3)G.Sfx.blip({type:'sine',f0:148,f1:58,dur:0.23,gain:0.18});
    }else{
      const tones=beat===3?[587,740,880]:[beat===1?440:554];
      for(const f of tones)G.Sfx.blip({type:'triangle',f0:f,dur:beat===3?0.24:0.15,gain:beat===3?0.08:0.14});
    }
    return beat;
  }

  function pose(run,p){
    const guitar=run.charId==='anon';
    const attacking=p.state==='attack', casting=p.state==='skill';
    const beat=p.beat=attacking?P.beat||1:0;
    const heavy=beat===3;
    const t=p.progress;
    const dx=cos(P.atkAng),dy=sin(P.atkAng);
    const hand=dx<0?-1:1;
    p.side=sin(p.angle);
    const facing=p.side< -0.04?-1:1;
    const rest=-Math.PI/2-facing*0.72;
    p.swing=rest;
    p.chord=casting||heavy;
    p.stage=attacking&&P.stageBeat;
    if(casting){
      p.swing=Math.PI/2-p.angle;
      p.plant=sin(p.angle)*3*p.gesture;
      p.depth=0;
      return;
    }
    if(!attacking){
      if(P.slideT>0&&p.state!=='hurt'){
        const low=sin(Math.PI*P.slideT/0.2);
        p.bodyY+=low*2.4;
        p.lean+=P.slideX*low*2;
      }
      return;
    }
    // 先送肩、踏步，重拍多停留一瞬。后半段重心回到支撑脚。
    const recoil=ease(t/0.18);
    const release=ease((t-(heavy?0.35:0.22))/(heavy?0.61:0.72));
    const reach=(0.8+0.2*recoil)*(1-release);
    p.gesture=reach;
    const lean=guitar?(heavy?6:3.4):-(heavy?2.4:1.35);
    p.x=dx*lean*reach;
    p.y=(dy*lean+(guitar?(beat===2?-2:heavy?1.3:0):-1.2))*reach;
    p.lean+=dx*(guitar?2:-1.2)*reach;
    p.plant=(guitar?hand:facing)*(heavy?4.5:2.6)*reach;
    p.depth=dy*(heavy?2:1)*reach;
    p.gait*=1-(heavy?0.72:0.48)*reach;
    p.bodyY+=(heavy?1.25:0.5)*reach;
    if(!guitar)return;
    const dir=(beat===2?-1:1)*hand;
    const sweep=heavy?mix(-0.52,0.36,ease(t/0.26)):mix(-0.48,1.15,ease(t/0.42));
    const strike=P.atkAng+dir*sweep;
    // 长按时从上一次收势接回下一次起手。松手时才把琴背回肩后。
    const chain=G.Input.pointer.down&&!p.stage&&beat!==3;
    const ready=beat===1?P.atkAng+hand*1.15:P.atkAng-hand*1.28;
    const end=chain?ready:rest;
    const delta=Math.atan2(sin(end-strike),cos(end-strike));
    p.swing=strike+delta*ease((t-0.45)/0.55);
    if(chain)p.gesture=Math.max(p.gesture,0.6*release);
  }

  // 在独立的像素网格上合成乐器、袖口和手指，脸部始终使用角色原帧。
  const layer=document.createElement('canvas');
  const unit=G.CFG.PIXEL_DETAIL, radius=56;
  layer.width=layer.height=2*radius*unit;
  const brush=layer.getContext('2d');
  brush.imageSmoothingEnabled=false;
  function block(c,color,x,y,w,h){
    c.fillStyle=color;
    c.fillRect(x,y,w,h);
  }
  function spark(c,x,y,r,color){
    block(c,color,x-r,y-0.5,r*2,1);
    block(c,color,x-0.5,y-r,1,r*2);
    block(c,'#fffdf6',x-1,y-1,2,2);
  }
  function arm(c,x,y,tx,ty,light){
    const midX=(x+tx)*0.5, midY=Math.max(y,ty)+1.6;
    c.lineCap='round';
    c.lineJoin='round';
    c.beginPath();c.moveTo(x,y);c.lineTo(midX,midY);c.lineTo(tx,ty);
    c.strokeStyle=light?'#665b6b':'#11192e';c.lineWidth=4.4;c.stroke();
    c.strokeStyle=light?'#c7bac6':'#344059';c.lineWidth=3.2;c.stroke();
    block(c,light?'#f7e7ea':'#8492b1',tx-1.8,ty-1.3,3.6,2.8);
  }
  function hand(c,x,y){
    x=snap(x);y=snap(y);
    block(c,'#714f5b',x-1.8,y-1.7,3.6,3.5);
    block(c,'#edbfae',x-1.5,y-1.4,3,2.8);
    block(c,'#fff2dd',x-1.5,y-1.4,3,2);
    block(c,'#ffe5cd',x-2,y-0.5,1,1.5);
  }

  // 玫红双缺角琴身，分层绘制轮廓、反光、护板、琴颈和弦钮。
  function guitar(c,p){
    const a=p.swing, u=cos(a),v=sin(a);
    const power=p.gesture, side=p.side< -0.04?-1:1;
    const active=p.state==='attack'||p.state==='skill';
    const gx=mix(-side*6,u*8,power);
    const gy=mix(-4,-6+v*6,power);
    if(active){
      arm(c,-side*3,-11,gx-u*3,gy-v*3,true);
      arm(c,side*4,-11,gx+u*3,gy+v*3,true);
    }
    c.save();
    c.translate(snap(gx),snap(gy));c.rotate(a);
    const size=0.82+power*(p.chord?0.31:0.2);
    c.scale(size,size);
    const dark='#391b38', red='#de365f', shine='#ff7999';
    block(c,dark,-10,-2,28,4);
    block(c,'#9c5f57',-9,-1.5,26,3);
    block(c,dark,-14,-2,6,4.5);
    block(c,red,-13,-1.5,5,3);
    for(let i=-13;i<-7;i+=2)block(c,'#ffe193',i,-2.5,1,1.5);
    for(let i=-6;i<=13;i+=2.5)block(c,'#fbc6b1',i,-1,0.5,2);
    const bands=[[10,16],[10,17],[11,18],[13,22],[12,23],[11,24],[10,24],[10,24],[11,24],[12,23],[13,23],[13,22],[12,21],[10,18],[9,16],[10,14]];
    for(let i=0;i<bands.length;i++){
      const [x,end]=bands[i];
      block(c,dark,x,i-8,end-x,1);
      if(i&&i<bands.length-1)block(c,i<4?shine:i>10?'#aa214c':red,x+1,i-8,end-x-2,1);
    }
    block(c,'#fff1d9',13,-3,5,7);
    block(c,'#fff1d9',16,-4,4,6);
    block(c,dark,14,-2.5,1.5,5);
    block(c,dark,18,-2.5,1,5);
    block(c,'#ffdf99',20,-2,1,4);
    block(c,'#fff3e7',-12,-0.5,32,0.5);
    block(c,'#ffd887',19,4,1.5,1.5);
    block(c,'#ffacc7',21,-4,1,3);
    if(active){
      hand(c,-3,0);hand(c,3,0);
      if(p.chord&&power>0.6)spark(c,23,-4,3.5,'#fff3a1');
    }
    c.restore();
  }
  function keys(c,p){
    const power=p.gesture, two=p.chord;
    const angle=-p.side*0.24+(!p.beat||two?0:p.beat===1?-1:1)*power*0.085;
    const x=snap(p.side*(3.5+power*2.3)), y=snap(-2.5-power*(two?2.5:1.5));
    const left=p.beat===1||two, right=p.beat===2||two;
    const lift=p.state==='skill'?2.4*sin(p.progress*tau):0;
    const ax=-6-(left?power*2:0),ay=-3+(left?power*3:0)+lift;
    const bx=6+(right?power*2:0),by=-3+(right?power*3:0)-lift;
    c.save();c.translate(x,y);c.rotate(angle);
    arm(c,-4-x,-10-y,ax,ay,false);arm(c,4-x,-10-y,bx,by,false);
    block(c,'#0e152c',-14,-4,28,9);
    block(c,'#455780',-13.5,-3.5,27,7);
    block(c,'#a6dfff',-12,-3.5,10,0.5);
    block(c,'#152040',-13,-2.5,26,6.5);
    for(let i=0;i<12;i++){
      const on=(i===2&&left)||(i===9&&right)||(i===5&&two);
      const k=i*2-12;
      const pressed=on&&power>0.35;
      block(c,pressed?'#55d7ff':'#e5efff',k,-2+(pressed?0.5:0),1.8,5);
      if(![2,6,9,11].includes(i))block(c,'#182545',k+1.25,-2,1.2,3);
      if(pressed){
        block(c,'#8cdeff',k,4,2,0.5+power*(two?3:1.5));
        block(c,'#fafcff',k,-0.5,1.7,2);
      }
    }
    block(c,'#e3a8ff',10,-3.5,1,0.5);
    block(c,'#6bf0ff',11.5,-3.5,1,0.5);
    hand(c,ax,ay);hand(c,bx,by);
    if(power>0.6&&two)spark(c,1,-1,3,'#a9ebff');
    c.restore();
  }

  function draw(c,run,p){
    const guitarMode=run.charId==='anon';
    const x=P.x+p.x+p.bodyX,y=P.y+p.y+p.bodyY;
    const back=cos(p.angle)<-0.38||(guitarMode&&p.state!=='attack'&&p.state!=='skill');
    const top=back?radius*2:radius-11;
    function slice(from,to){
      if(to>from&&!run.kasumiHold)c.drawImage(layer,0,from*unit,layer.width,(to-from)*unit,
        snap(x)-radius,snap(y)-radius+from,radius*2,to-from);
    }
    if(!run.kasumiHold){
      brush.clearRect(0,0,layer.width,layer.height);
      brush.save();
      brush.scale(unit,unit);brush.translate(radius,radius);
      if(G.Armory.active(run)){
        const a=guitarMode?(p.state==='attack'&&!p.stage?P.atkAng:p.swing):-p.side*.15;
        const x=guitarMode?cos(a)*9*p.gesture:p.side*4,y=-4+(guitarMode?sin(a)*7:-2)*p.gesture;
        for(const s of [-1,1])arm(brush,4*s,-11,x+s*cos(a)*5,y+s*sin(a)*5,guitarMode);
        brush.save();brush.translate(x,y);brush.rotate(a);
        G.Armory.paint(brush,guitarMode?8:9,run.char().color,p.gesture);
        hand(brush,-5,0);hand(brush,5,0);brush.restore();
      }else if(guitarMode)guitar(brush,p);else keys(brush,p);
      brush.restore();
      slice(0,top);
    }
    G.Sprites.drawPlayer(c,run.charId,P.x,P.y+8-P.holdLift,40,p,P.flash);
    slice(top,radius*2);
    if(p.state==='skill'&&!guitarMode){
      c.save();c.translate(x,y-3);
      for(let i=0;i<12;i++){
        const a=i*tau/12+p.progress*1.4, r=21+19*p.progress;
        const X=cos(a)*r,Y=sin(a)*r*0.55;
        if(Y<0&&abs(X)<18)continue;
        c.globalAlpha=1-p.progress;
        spark(c,X,Y,2+i%3,'#89e5ff');
      }
      c.restore();
    }
  }
  function sweep(angle,range,arc,beat){
    const duration=beat===3?0.27:0.19;
    G.Fx2.arcs.push({x:P.x,y:P.y,ang:angle,range,arc:Math.min(tau,arc),beat,
      dirMul:(beat===2?-1:1)*(cos(angle)<0?-1:1),life:duration,max:duration});
  }
  function drawSweep(c,a,t){
    c.save();c.translate(a.x,a.y);c.rotate(a.ang);c.scale(1,a.dirMul);
    const accent=a.beat===3, color=accent?'#ffd18c':a.beat===1?'#ff719b':'#fc98eb';
    const end=a.arc*(ease((t+0.24)/0.71)-0.5),start=a.arc*(ease((t-0.19)/0.81)-0.5);
    const r=a.range*(0.9+0.1*ease(t/0.4));
    c.globalAlpha=(1-t)*0.3;c.strokeStyle=color;c.lineWidth=1;
    c.beginPath();c.arc(0,0,a.range,-a.arc/2,a.arc/2);c.stroke();
    // 两条有厚度变化的弧尾。判定区外不绘制长尾。
    function ribbon(radius,width,ink,opacity){
      c.globalAlpha=(1-t*t)*opacity;c.fillStyle=ink;
      c.beginPath();c.arc(0,0,radius,start,end);
      for(let i=28;i>=0;i--){
        const u=i/28,b=mix(start,end,u),d=radius-width*sin(Math.PI*u)*u;
        c.lineTo(d*cos(b),d*sin(b));
      }
      c.closePath();c.fill();
    }
    ribbon(r,accent?27:16,color,0.72);
    ribbon(r,5,'#fff8ef',1);
    ribbon(r*0.79,6,'#ffbbd9',0.66);
    if(accent)ribbon(r*0.61,11,'#ff7ab5',0.68);
    for(let i=0;i<7;i++){
      const b=mix(start,end,(i+1)/8),d=r*(0.96-0.08*(i%3));
      c.globalAlpha=(1-t)*(i%2?0.64:1);
      spark(c,d*cos(b),d*sin(b),i%3+1,color);
    }
    c.restore();
  }
  function note(c,b){
    const color=b.voice?'#c197ff':b.phrase===3?'#ffe099':'#77dfff';
    const a=Math.atan2(b.vy,b.vx);
    c.save();c.translate(snap(b.x),snap(b.y));
    c.save();c.rotate(a);
    for(let i=0;i<3;i++){
      c.globalAlpha=0.76-0.17*i;
      block(c,color,-14-i*4,-3+i*3,12+i*3,0.75);
    }
    c.restore();
    c.scale(b.voice?0.83:1, b.voice?0.83:1);
    block(c,'#21315c',-4,0,7,5);block(c,'#21315c',0,-6,3,9);
    block(c,'#21315c',1,-6,5,4);
    block(c,color,-3,1,5,3);block(c,color,1,-5,1.5,7);block(c,color,2,-5,3,2);
    block(c,'#fffef5',-2,1,3,1);
    if(b.phrase===3)spark(c,-4,-3,2,color);
    c.restore();
  }
  G.Acts={reset,prime,animate,attack,pose,draw,sweep,drawSweep,note};
})();
