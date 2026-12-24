// 每层使用独立碰撞布局、地表、掩体和像素生物。只缓存当前楼层的静态地表。
(function(){
  'use strict';
  const G=window.G,T=G.CFG.TILE,W=G.World,pi=Math.PI,tau=pi*2;
  function canvas(w,h){const a=document.createElement('canvas');a.width=w;a.height=h;return a;}
  function rect(c,x,y,w,h,fill){c.fillStyle=fill;c.fillRect(Math.round(x),Math.round(y),w,h);}
  function line(c,x,y,X,Y,color,width=1){
    c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.strokeStyle=color;c.lineWidth=width;c.stroke();
  }
  function ring(c,x,y,r,col,w=1){
    c.beginPath();c.arc(x,y,r,0,tau);c.strokeStyle=col;c.lineWidth=w;c.stroke();
  }
  function gem(c,x,y,s,col){
    c.fillStyle=col;c.beginPath();c.moveTo(x,y-s);c.lineTo(x+s*.7,y);c.lineTo(x,y+s);c.lineTo(x-s*.7,y);c.fill();
    line(c,x,y-s*.6,x-s*.38,y,'#ffffffac');
  }
  function rng(seed){return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);}
  // 相对场景中心的掩体块。不同层采用平行、斜列、环阵、花瓣等路径。
  const blocks=[
    [[-9,-2,5,1],[4,-2,5,1],[-6,1,3,1],[3,1,3,1]],
    [[-6,-3,2,2],[4,1,2,2],[-3,3,3,1],[1,-4,3,1]],
    [[-7,-3,3,1],[4,-3,2,1],[-6,3,3,1],[3,3,4,1],[-2,-1,1,2]],
    [[-6,-4,2,2],[5,-3,2,1],[-5,2,1,2],[4,2,2,2],[1,4,1,2]],
    [[-7,0,2,1],[-4,-3,2,1],[0,-4,1,1],[3,-3,2,1],[5,0,2,1],[-3,3,1,1],[2,3,1,1]],
    [[-7,-2,2,2],[4,-2,2,2],[0,3,2,1],[-2,-4,2,1]],
    [[-6,-3,1,4],[4,0,1,3],[-5,2,3,1],[2,-3,3,1]],
    [[-6,0,2,1],[4,0,2,1],[-2,-4,4,1],[-2,3,4,1]]
  ];
  let terrain;
  const grove=typeof Image!=='undefined'?new Image():null;
  if(grove){grove.onload=()=>{terrain=null;};grove.src='assets/maple-grove.png';}
  function leaf(c,x,y,s,angle,tint){
    c.save();c.translate(x,y);c.rotate(angle);c.scale(s,s);
    rect(c,0,0,1,5,'#603335');rect(c,-3,-2,7,4,tint);
    rect(c,-1,-5,3,6,tint);rect(c,-5,-3,2,2,tint);rect(c,4,-3,2,2,tint);
    rect(c,-4,1,2,2,tint);rect(c,3,1,2,2,tint);rect(c,0,-2,1,4,'#ffd36a');
    c.restore();
  }
  function stone(c,x,y,tone){
    const fill=tone?'#8b8687':'#728388';
    rect(c,x-15,y-6,31,19,'#242635');rect(c,x-12,y-11,25,27,'#252433');
    rect(c,x-9,y-14,17,6,'#272536');rect(c,x-13,y-5,27,17,'#484758');
    rect(c,x-11,y-9,22,15,fill);rect(c,x-8,y-12,15,9,fill);
    rect(c,x-13,y-4,22,7,fill);rect(c,x-10,y-8,8,3,'#c9bea3');
    rect(c,x-7,y-11,11,2,'#e7d4a7');rect(c,x+3,y+4,8,3,'#5b5f69');
    rect(c,x-8,y+11,16,2,'#39434b');
  }
  function woodland(c,w,h,rnd){
    if(grove?.naturalWidth)c.drawImage(grove,0,0,w,h);
    rect(c,0,0,w,h,'#14203144');
    // 在每片可步行的林地里铺出弯曲的落叶带，避免中心区域只剩空地。
    for(let y=0;y<h+100;y+=352)for(let x=0;x<w+300;x+=672){
      for(let j=0;j<156;j++){
        const a=rnd()*tau,rad=1+.16*rnd();
        const u=x-142+196*rad*Math.cos(a),v=y+83+115*rad*Math.sin(a);
        leaf(c,u,v,.35+.7*rnd(),a*4,['#ab4c29','#cb552a','#e98a32','#ab6331','#dbac4d'][j%5]);
      }
    }
    for(let j=0;j<w*h/4500;j++){
      const x=rnd()*w,y=rnd()*h;
      if(j%5===0){
        c.save();c.translate(x,y);c.scale(.32,.27);stone(c,0,0,j%2);c.restore();
      }else leaf(c,x,y,.42+rnd()*.53,rnd()*tau,['#bc4529','#f08b30','#eab44d'][j%3]);
    }
  }
  function layout(f){
    const tiles=W.tiles;
    for(let y=0;y<W.rows;y++)for(let x=0;x<W.cols;x++)
      tiles[y*W.cols+x]=x<2||x>=W.cols-2||y<2||y>=W.rows-2?1:0;
    for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){
      const cx=37+i*21+(j%2)*3,cy=25+j*11;
      for(const [dx,dy,w,h] of blocks[f.i]){
        for(let u=0;u<w;u++)for(let v=0;v<h;v++){
          const x=cx+dx+u,y=cy+dy+v;
          if(x>=4&&x<W.cols-4&&y>=4&&y<W.rows-4)tiles[y*W.cols+x]=2;
        }
      }
    }
    G.Flow.ok=false;terrain=null;
  }
  function surface(c,f,w,h){
    const rnd=rng(f.i*93+163),ink=f.color,dark='#090f22';
    rect(c,0,0,w,h,f.base);
    if(f.i===2||f.i===3)return G.Locations.surface(c,f,w,h);
    if(f.i===0)return woodland(c,w,h,rnd);
    for(let y=0;y<h;y+=32)for(let x=0;x<w;x+=32){
      const ox=x+(y%64?0:-16);
      rect(c,ox,y,31,31,rnd()>.54?'#ffffff05':'#0000000b');
      rect(c,ox+2,y+1,26,1,'#ffffff08');
      for(let k=0;k<4;k++)rect(c,x+rnd()*30,y+rnd()*30,2,1,ink+'20');
    }
    for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){
      c.save();c.translate(w/2+i*21*T+(j%2)*3*T,h/2+j*11*T);
      switch(f.i){
        case 1:
          for(let n=0;n<48;n++){
            const x=rnd()*670-335,y=rnd()*350-175;
            c.beginPath();c.ellipse(x,y,9+rnd()*28,2+rnd()*7,0,0,tau);
            c.strokeStyle=ink+'34';c.stroke();rect(c,x-10,y,8,1,'#a7fcff57');
            if(n%4===0){c.fillStyle='#357871';c.beginPath();c.arc(x,y,7,.6,6);c.lineTo(x,y);c.fill();gem(c,x-3,y-3,3,'#ffc2dc');}
          }
          break;
        case 2:
          for(let k=0;k<105;k++){
            const x=rnd()*670-335,y=rnd()*350-175;
            line(c,x,y,x+5,y-3,ink+'38',2);line(c,x+4,y-3,x+8,y-3,'#a9b67247',1);
            if(k%8===0)line(c,x-6,y,x+10,y-28,'#0d211e68',4);
          }
          break;
        case 3:
          for(let k=-320;k<=320;k+=128){
            rect(c,k,-176,6,352,'#0b1022');
            for(let v=-176;v<176;v+=20){rect(c,k+1,v,4,17,'#f575439c');rect(c,k+2,v,2,12,'#ffcc7b');}
          }
          for(let k=-336;k<336;k+=32)for(const y of [-67,67]){
            rect(c,k,y,31,6,dark);line(c,k+2,y+5,k+10,y+1,'#e5a44c88',3);
          }
          break;
        case 4:
          for(let n=0;n<12;n++){
            const x=rnd()*620-310,y=rnd()*318-159;
            c.save();c.translate(x,y);c.rotate(rnd()*pi);
            for(let k=0;k<6;k++){
              c.rotate(pi/3);line(c,0,0,33,0,ink+'42');
              line(c,14,0,22,-7,ink+'42');line(c,14,0,22,7,ink+'42');
            }c.restore();
          }
          break;
        case 5:
          for(let n=0;n<24;n++){
            c.beginPath();c.moveTo(0,0);c.arc(0,0,168,n*pi/12,(n+1)*pi/12);c.fillStyle=n%2?'#ff737b1c':'#a55aff1f';c.fill();
          }
          for(const r of [56,59,112,152,155])ring(c,0,0,r,'#efb86758');
          for(let n=0;n<24;n++)gem(c,132*Math.sin(n*pi/12),132*Math.cos(n*pi/12),7,n%2?'#ff746e77':'#ffe88d80');
          break;
        case 6:
          for(let y=-144;y<176;y+=82){
            for(let x=-336;x<336;x+=6){
              const v=y+Math.cos(x*.027)*16;
              line(c,x,v,x+6,y+Math.cos((x+6)*.027)*16,'#764664a9',2);
              if(!(x%18))line(c,x,v,x+5,v-6,'#427061',3);
              if(!(x%96)){ring(c,x,v,5,'#ad548aa9',3);gem(c,x,v,3,'#ff99bc');}
            }
          }
          break;
        case 7:
          for(const r of [38,70,73,114,152,158])ring(c,0,0,r,'#8ba9f24f');
          for(let k=0;k<60;k++){c.rotate(tau/60);rect(c,147,0,k%5?4:10,1,ink+'7c');}
          for(let k=0;k<13;k++){
            const x=rnd()*580-290,y=rnd()*260-130;
            line(c,x,y,x+23,y-19,ink+'6e');line(c,x+23,y-19,x+65,y-10,ink+'6e');
            for(const [dx,dy] of [[0,0],[23,-19],[65,-10]])gem(c,x+dx,y+dy,3,'#c6d3ee');
          }
      }
      c.restore();
    }
  }
  function ground(c,r,x,y){
    const f=r.tower.floor;
    if(!terrain){
      terrain=canvas(G.CFG.ARENA_W,G.CFG.ARENA_H);
      surface(terrain.getContext('2d'),f,terrain.width,terrain.height);
    }
    c.drawImage(terrain,0,0);
    for(let i=0;i<48;i++){
      const u=(i*89+Math.sin(i+r.time*.7)*6+r.vw+40)%(r.vw+34);
      const v=((i*131-r.time*(5+i%14))%(r.vh+26)+r.vh+26)%(r.vh+26);
      if(!f.i&&i%4===0)leaf(c,x+u,y+r.vh-v,.7,r.time+i,i%8?'#faab42':'#cd562b');
      else rect(c,x+u,y+v,1+i%2,1,f.color+'89');
    }
  }
  function walls(c,r,x,y){
    const f=r.tower.floor;
    for(let v=Math.floor(y/T);v<=(y+r.vh)/T+1;v++)
    for(let u=Math.floor(x/T);u<=(x+r.vw)/T+1;u++){
      const tile=W.tiles[v*W.cols+u];if(!tile)continue;
      c.save();c.translate(u*T,v*T);
      if(f.i===0){
        // 岩块下的枫叶丛仅作装饰，碰撞仍对应完整的石块。
        rect(c,0,20,32,13,'#192528b0');
        if(tile===2){
          for(let a=0;a<10;a++){
            const lx=(u*17+v*13+a*19)%31,ly=(u*3+v*11+a*7)%14;
            leaf(c,lx,ly-6,.82+(a%3)*.36,a*2+v,['#a63927','#e36916','#f1a534','#d34a24'][a%4]);
          }
        }
        stone(c,16,14,(u+v)%2);
        const seed=(u*31+v*17)%13;
        if(seed<7){
          rect(c,1,6,16,4,'#485836');rect(c,4,3,13,4,'#828937');
          rect(c,8,1,12,4,'#a5aa4e');rect(c,5,8,4,6,'#6c842d');
        }
        if(seed%3)leaf(c,19,4,1.24,u+v,seed%2?'#eb4921':'#f8932a');
        if(seed===10){rect(c,10,14,2,3,'#222331');rect(c,19,14,2,3,'#222331');rect(c,14,18,4,1,'#222331');}
        c.restore();continue;
      }
      rect(c,0,0,T,T,'#090d1b');rect(c,1,-5,30,31,f.trim);rect(c,2,-4,28,23,f.base);
      rect(c,2,-5,28,1,f.color+'a0');rect(c,4,24,24,2,'#00000077');
      if(tile===2){
        if(f.i===2||f.i===3)G.Locations.crate(c,f.i);
        else switch(f.i){
          case 1:for(let n=0;n<3;n++)gem(c,8+8*n,10,8+n%2*4,f.color);ring(c,16,18,9,'#a5eaf477');break;
          case 2:for(let n=0;n<3;n++){rect(c,4+n*9,-13+n*3,6,35,'#578955');rect(c,4+n*9,-4,7,2,'#b3bd67');}rect(c,14,1,10,13,'#ffa04d');rect(c,16,3,5,9,'#ffe58a');break;
          case 3:for(let n=0;n<4;n++){rect(c,5,1+5*n,22,3,'#b74320');rect(c,7,1+5*n,16,1,'#ffb25d');}break;
          case 4:gem(c,16,2,18,'#95aaff');gem(c,8,10,10,'#637cf5');gem(c,23,11,12,'#d4faff');break;
          case 5:for(let n=0;n<5;n++)rect(c,1+6*n,-4,6,24,n%2?'#f48b8e':'#f6ce80');gem(c,16,8,9,'#823f72');break;
          case 6:for(let n=0;n<5;n++){ring(c,16+6*Math.cos(n*1.26),9+6*Math.sin(n*1.26),4,'#bd5388',4);}gem(c,16,9,5,'#ffe3b0');break;
          case 7:ring(c,16,8,11,'#9083d9',2);ring(c,16,8,8,'#ffce8b');gem(c,16,8,7,f.color);break;
        }
      }c.restore();
    }
  }

  // 32×32 像素精灵。按空间分配轮廓，再叠加各守卫的装备。
  function sprite(f,kind){
    const a=canvas(32,32),c=a.getContext('2d');
    const edge='#100f23',light='#fff4c0',ink=f.color,shade=f.trim,body=kind%2?'#c6cde5':ink;
    const box=(x,y,w,h,color)=>rect(c,x,y,w,h,color);
    const pair=(x,y,w,h,color)=>{box(x,y,w,h,color);box(32-x-w,y,w,h,color);};
    const frame=(x,y,w,h,color)=>{box(x-1,y-1,w+2,h+2,edge);box(x,y,w,h,color);};
    if(f.i===2||f.i===3){G.Locations.sprite(c,f.i,kind);return a;}
    if(f.i===1){G.Tide.sprite(kind,c);return a;}
    if(f.i===0){
      if(kind===5){
        // 独角仙：琥珀鞘翅、六足和分叉的角。
        for(let j=0;j<3;j++){
          pair(3,9+j*7,7,3,edge);pair(2,7+j*8,3,5,edge);
          pair(2,7+j*8,2,2,'#f9c76a');
        }
        pair(0,12,9,8,'#ffdb9599');pair(2,13,7,4,'#ffe996');
        frame(7,13,18,14,'#602e37');frame(10,25,12,4,'#572638');
        pair(8,16,6,10,'#bf6533');pair(9,16,3,7,'#f3a34a');
        frame(8,9,16,8,'#482633');pair(9,11,4,4,light);pair(10,12,2,3,edge);
        frame(14,4,4,8,'#794030');pair(10,3,5,4,edge);pair(10,0,3,5,edge);
        pair(11,1,1,4,'#ffc15b');box(15,5,1,6,'#ffa347');return a;
      }
      pair(7,24,6,5,edge);pair(8,25,4,2,'#e0b698');
      if(kind===4){pair(0,14,7,11,edge);pair(1,15,5,7,'#99b4ad');}
      c.save();c.translate(16,15);c.scale(kind>=2?.85:.74,.72);stone(c,0,0,kind%2);c.restore();
      if(kind===2){frame(7,7,18,15,'#293846');box(10,15,12,8,'#fff2c9');box(14,15,4,3,'#ffa32e');}
      pair(10,12,3,4,edge);pair(10,12,1,2,light);pair(8,17,3,2,'#ff9980');
      if(kind!==2)box(14,17,4,2,edge);
      if(kind===1||kind===3)leaf(c,16,6,kind===1?1:1.45,.26,'#ee5425');
      if(kind===3){leaf(c,6,15,.8,-.7,'#ffb33c');leaf(c,26,15,.8,.7,'#ffb33c');}
      if(kind===4)gem(c,16,6,5,'#aaffd7');
      return a;
    }
    const armor=kind>=2;
    if(kind%2){
      for(let k=0;k<5;k++){pair(1+k*2,7+k,3,11-k,edge);pair(2+k*2,8+k,2,8-k,ink);}
    }else{
      pair(6,22,7,6,edge);pair(7,22,5,4,shade);pair(6,26,5,1,body);
    }
    frame(8,12,16,11,shade);frame(6,9,20,10,body);frame(9,6,14,5,body);
    box(8,10,16,3,body);
    switch(f.i){
      case 1:
        for(let k=0;k<4;k++){pair(4+k,12-k*2,7,4,ink);pair(7+k*2,20,1,6+k%3,body);}
        pair(10,7,3,2,light);break;
      case 2:
        pair(5,2,4,9,edge);pair(6,4,2,4,ink);pair(8,5,3,4,shade);
        for(let k=0;k<4;k++)pair(2+k,15+k*2,5,2,body);break;
      case 3:
        pair(2,10,5,11,edge);pair(3,9,3,8,ink);pair(5,8,2,5,light);pair(4,20,4,3,light);box(10,7,12,2,shade);break;
      case 4:
        for(let k=0;k<4;k++)gem(c,6+k*6,8,4+k%2*3,ink);
        gem(c,16,22,6,'#7efaff');break;
      case 5:
        pair(8,0,5,10,edge);pair(9,1,3,8,body);pair(10,3,1,6,'#ff7b92');
        pair(8,19,7,5,'#ef5586');box(14,20,4,3,ink);break;
      case 6:
        for(let n=0;n<8;n++){const t=n*tau/8;box(13+10*Math.cos(t),11+9*Math.sin(t),6,6,n%2?ink:'#b65289');}
        pair(3,20,4,3,'#6fb59c');break;
      case 7:
        pair(2,14,6,2,light);pair(4,16,6,2,ink);gem(c,16,6,6,light);box(11,23,10,1,light);break;
    }
    if(armor){
      frame(7,19,18,6,shade);box(8,19,16,1,ink);gem(c,16,22,3,light);
      if(kind===2){pair(2,12,5,12,edge);pair(3,13,3,9,ink);pair(3,14,3,2,light);}
      if(kind===3){pair(1,6,3,20,edge);pair(2,8,1,16,light);pair(0,4,6,9,ink);pair(1,5,3,5,light);}
      if(kind===4){pair(0,13,7,3,ink);pair(2,3,2,24,light);gem(c,3,5,5,ink);gem(c,29,5,5,ink);}
      if(kind===5){pair(4,2,4,12,light);pair(8,6,4,6,ink);gem(c,16,4,4,light);pair(1,17,6,10,shade);pair(1,17,6,2,ink);}
    }
    frame(8,12,16,5,edge);pair(10,13,3,3,armor?'#ff688d':ink);pair(10,13,2,1,light);
    if(armor)pair(9,11,5,1,light);
    return a;
  }
  function install(f){
    for(let i=0;i<(f.i===1?10:f.i===2||f.i===3?8:6);i++)G.Sprites.register('rift-'+f.i+'-'+i,sprite(f,i));
  }
  function shot(c,b){
    c.save();c.translate(b.x,b.y);c.rotate(Math.atan2(b.vy,b.vx));
    rect(c,-13,-1,12,2,b.towerInk+'88');
    if(b.kind==='star-note'){
      c.rotate(-Math.atan2(b.vy,b.vx));
      c.font='bold 12px sans-serif';c.strokeStyle='#244e91';c.lineWidth=2;c.strokeText('♪',-4,4);
      c.fillStyle='#e0ffff';c.fillText('♪',-4,4);c.restore();return;
    }
    if(b.friendly&&b.towerRank!=null)G.TowerMotion.emblem(c,b.towerRank,0,0,b.r+2,b.towerInk,b.life*3);
    else {gem(c,0,0,b.r+2,'#ff5877');ring(c,0,0,b.r,'#ffb5ac',.7);}
    rect(c,-1,-1,3,3,b.friendly?'#fff':b.towerInk);c.restore();
  }
  G.TowerArt={grove,layout(f){layout(f);install(f);},ground,walls,shot,surface,sprite};
})();
