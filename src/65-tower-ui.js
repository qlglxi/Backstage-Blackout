(function(){
  'use strict';
  const G=window.G,T=G.Tower,root=document.getElementById('tower');
  let floor=0,team=[],reserve=null,slot=0,deck=0,selected={};
  const pad=n=>String(n).padStart(2,'0');
  const esc=v=>String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const find=s=>root.querySelector(s);
  const num=h=>(h/2).toString();
  const chosen=id=>T.progress().weapons?.includes(id);
  const equip=id=>chosen(id)?G.Armory.alt(G.CHARS[id]):G.Armory.primary(G.CHARS[id]);
  function weapons(id){
    const ch=G.CHARS[id];
    return '<div class="armory" style="--tone:'+ch.color+'"><strong>'+ch.short+'的武器</strong>'+
      [G.Armory.primary(ch),G.Armory.alt(ch)].map((item,n)=>
        '<button data-weapon="'+n+'" title="'+esc(item.tip)+'" aria-pressed="'+(!!n===!!chosen(id))+'">'+
        (n?'<canvas id="twIcon" width="84" height="54"></canvas>':'<b>♫</b>')+item.name+'</button>').join('')+'</div>';
  }
  const info=id=>{
    const ch=G.CHARS[id];
    const names=ch.moves||[ch.weaponName,ch.skill.name,ch.stageSkill.name,G.Finale.name(id)];
    const style=equip(id);
    const skills=names.map((v,i)=>{
      if(!i&&style.move)return ch.look?'<button data-move="4" data-hero="'+id+'"><b>攻</b> '+style.move+'</button>':'<span title="'+style.tip+'"><b>攻</b> '+style.move+'</span>';
      if(!ch.instrument)return '<span><b>'+['攻','Q','E','R'][i]+'</b> '+v+'</span>';
      return '<button data-move="'+i+'" data-hero="'+id+'" title="'+ch.instrument.moves[i]+'"><b>'+['攻','Q','E','R'][i]+'</b> '+v+'</button>';
    }).join('');

    return '<div class="skillNames">'+skills+'</div><div class="weaponTip"><strong style="color:'+ch.color+'">'+style.name+'</strong>'+esc(style.tip)+'</div>';
  };
  function portrait(id){
    const ch=G.CHARS[id];
    return ch.look?'<img class="pixel" alt="" src="'+ch.look.file+'">':'<canvas class="pixel" data-portrait="'+id+'" width="96" height="96"></canvas>';
  }
  let demo=null,preview=null;
  function showMoves(id,index,guardian=false){
    const ch=G.CHARS[id],box=find('.stageTitle');
    if(!ch?.moves||!box)return;
    demo={id,index,guardian};
    const alt=index===4,weapon=G.Armory.alt(ch);
    box.innerHTML='<small>'+(alt?weapon.name:ch.instrument.name)+'　/　'+ch.name+'</small><h3>'+(alt?weapon.move:ch.moves[index])+
      '　<span>'+(alt?'半血换武器':G.TowerCombat.labels[ch.types[index]])+'</span></h3><p class="moveTip">'+(alt?G.TowerCombat.second[ch.rank][0]:ch.instrument.moves[index])+'</p><div class="samples">'+
      ['普攻','Q','E','R','半血'].map((k,i)=>'<button data-sample="'+i+'" aria-pressed="'+(i===index)+'">'+k+'</button>').join('')+
      '<button data-exit>返回地图</button></div>';
    box.style.setProperty('--ink',ch.color);
    startPreview(id,index,guardian);
  }
  function startPreview(id,index,guardian=false){
    const canvas=find('#twActor'),ch=guardian?{...G.CHARS[id],look:T.floors[floor].look}:G.CHARS[id];
    G.Sprites.preloadBoss(ch.look);
    preview={canvas,ctx:canvas.getContext('2d'),ch,index,t:0,last:-1};
  }
  function animate(dt){
    if(!preview||!root.open)return;
    const p=preview;p.t+=dt;
    if(p.t-p.last<1/30)return;
    p.last=p.t;
    p.ctx.clearRect(0,0,176,128);
    const i=p.index??Math.floor(p.t/1.65)%4;
    G.TowerMotion.preview(p.ctx,p.ch,p.t,i===4?0:i,i===4);
  }
  const settling=()=>!G.freePractice&&[0,2,3].includes(T.progress().pending?.floor);
  function returnToRing(){
    G.MapleAlbum.camera(()=>{G.game.toMenu();G.UI.toast('合影已收进相册。灯也回到了 RiNG！');G.RingStory.arrival()});
  }
  const closeButton='<button data-close class="back">返回主菜单　×</button>';
  function frame(title,body,f){
    demo=preview=null;
    G.Input.clear();
    root.style.setProperty('--ink',f.color);
    root.style.setProperty('--deep',f.base);
    const director=body.startsWith('<main>')?'<button data-director>✦ 剧情编排 <span>· sakiko.app</span></button>':'';
    root.innerHTML='<div class="shell"><header><h1><i>✦</i> '+title+'</h1><small>BACKSTAGE BLACKOUT　/　STAR GEM</small>'+director+(settling()?'':closeButton)+'</header>'+body+'</div>';
    root.querySelectorAll('[data-portrait]').forEach(cv=>G.Sprites.draw(cv.getContext('2d'),cv.dataset.portrait,48,88,1,0,{size:80}));
    if(!root.open)root.showModal();
  }
  function open(previous){
    if(!root)return;
    const p=T.progress();
    if(p.pending){reward();return;}
    if(p.homecoming!=null&&!G.freePractice)return G.RingStory.homecoming();
    if(p.returnPhoto&&!G.freePractice){returnToRing();return;}
    floor=previous?.floor?.i??(p.cleared%T.floors.length);team=p.team.slice();reserve=p.reserve??null;slot=0;deck=previous?.deck||0;
    lobby();
  }
  function book(id){
    const all=T.decks(),index=all.findIndex(d=>d.hero===T.cardHero(id)),d=all[index],ch=G.CHARS[id];
    const list=T.roster.map(k=>'<button data-book="'+k+'" aria-pressed="'+(id===k)+'">'+portrait(k)+'<small>'+G.CHARS[k].short+'</small></button>').join('');
    const cards=d.picks.map((u,i)=>'<div class="sCard"><small>0'+(i+1)+'　'+(u.max===1?'单次解锁':'可叠 3 级')+'</small><h3>'+u.name+'</h3><p>'+u.desc+'</p></div>').join('');
    frame('专属强化','<div class="book"><div class="bench">'+list+'</div>'+
      '<div class="row"><h2>'+ch.short+' · '+d.name+'</h2><small>'+d.tip+'</small></div>'+
      '<p>'+equip(id).name+'　'+equip(id).tip+'</p><div class="sGrid">'+cards+'</div>'+
      '<div class="row"><button data-exit>返回编队</button><button data-equip="'+index+'" class="primary" '+(!team.includes(id)?'disabled':'')+'>'+
      (team.includes(id)?deck===index?'已装备 · 返回':'装备这组卡':'编入主控位后可装备')+'</button></div>'+
      '<p>装备后，从首次升级起每隔一次优先出现一张本角色专属卡。其余位置仍可出现队友的专属卡和通用强化。</p></div>',
      {color:ch.color,base:'#1d2239'});
  }
  function backSlot(){
    const id=reserve,ch=G.CHARS[id];
    const label=id?G.Support.kit(id).name:'选择支援';
    return '<button class="member backSlot" data-slot="2" aria-pressed="'+(slot===2)+'">'+
      (ch?portrait(id):'<span class="vacant">＋</span>')+'<span><small>T　后排 · '+label+'</small><strong>'+
      (ch?ch.name:T.roster.some(k=>T.available(k)&&!team.includes(k))?'点此编入':'待招募')+'</strong></span></button>';
  }
  function backInfo(id){
    if(!id)return '<div class="emptyBack">后排不上场，提供一项被动和一个 T 技能。<br>'+
      (T.roster.some(k=>T.available(k)&&!team.includes(k))?'点选空闲角色加入后排，悬停头像可预览支援效果。':'唤醒第一位守层者后即可安排后排。现在可悬停头像预览。')+'</div>';
    const k=G.Support.kit(id),ch=G.CHARS[id];
    return '<div class="backInfo" style="--tone:'+ch.color+'"><div><strong>'+ch.short+' · '+k.passive+'</strong><small>常驻被动</small><p>'+k.tip+'</p></div>'+
      '<div><strong>T　'+k.name+'</strong><small>冷却 '+k.cd+' 秒</small><p>'+k.desc+'</p></div></div>';
  }
  function choose(id){
    if(slot===2){
      if(team.includes(id)){
        if(!reserve){find('#twMoves').innerHTML='<div class="emptyBack">该角色正在主控位。请先把空闲角色编入后排，再点主控头像对调位置。</div>';return;}
        team[team.indexOf(id)]=reserve;
      }
      reserve=id;
    }else if(id===reserve){
      reserve=team[slot];team[slot]=id;
    }else if(team.includes(id))slot=team.indexOf(id);
    else team[slot]=id;
    lobby();
  }
  function lobby(){
    const p=T.progress(),f=T.floors[floor],locked=floor>p.cleared;
    const route=T.floors.map((m,i)=>'<button data-floor="'+i+'" class="step" aria-pressed="'+(i===floor)+'" style="--tone:'+m.color+'"><strong>'+pad(i+1)+'</strong><span>'+m.title+'</span><em>'+(i<p.cleared?'✓':i===p.cleared?'◆':'◇')+'</em></button>').join('');
    const group=team.map((id,i)=>'<button class="member" data-slot="'+i+'" aria-pressed="'+(slot===i)+'">'+portrait(id)+'<span><small>'+(i?'02 主控':'01 首发')+'　·　'+equip(id).name+'</small><strong>'+G.CHARS[id].name+'</strong></span></button>').join('');
    const roster=T.members().map((id,i)=>'<button data-id="'+id+'" aria-pressed="'+(team.includes(id)||reserve===id)+'" class="face '+(T.available(id)?'':'locked')+'">'+portrait(id)+'<small>'+G.CHARS[id].short+'</small><b>'+(id===reserve?'T':team.includes(id)?team.indexOf(id)+1:T.available(id)?'':(i-1)+'F')+'</b></button>').join('');
    const decks=T.decks();
    const assigned=hero=>team.find(id=>T.cardHero(id)===hero);
    if(deck&&!assigned(decks[deck].hero))deck=0;
    const opts=decks.map((d,i)=>d.hero&&!assigned(d.hero)?'':'<option value="'+i+'" '+(deck===i?' selected':'')+'>'+d.name+(d.hero?' · '+G.CHARS[assigned(d.hero)].short:'')+'</option>').join('');
    const kept=Object.entries(T.inheritance(floor)).map(([id,n])=>T.byId.get(id).name+' ×'+n);
    frame(G.sampleFloor?'星石之塔 · 独立试玩':'星石之塔','<main><aside><div class="row"><small>空间路线</small><b>'+p.cleared+' / 8</b></div>'+route+
      '<p>每层 25 波 · 逢 5 迎战<br>击败守层者后可编入队伍</p></aside><section>'+
      '<div class="scene"><canvas width="480" height="128" id="twScene"></canvas><div class="scape"></div><div class="stageTitle"><small>FLOOR　'+pad(floor+1)+'　/　08</small><h2>'+f.title+'</h2><span>25 波守层者　<b>'+f.look.name+'</b>　<button data-demo>招式预览</button></span></div><canvas id="twActor" class="pixel" width="176" height="128"></canvas></div>'+
      '<div class="floorRule"><b>'+G.Field.rules[f.i][0]+'</b><span>'+G.Field.rules[f.i][1]+'</span><small>C 切换视角</small></div>'+
      '<div class="row heads"><h3>出战编队</h3><small>'+(G.Touch?.enabled?'战斗中点换人或支援':'Tab 切换两名主控　·　T 后排支援')+'</small></div><div class="team">'+group+backSlot()+'<button data-swap aria-label="交换首发">⇄</button></div>'+
      '<div class="bench">'+roster+'</div>'+
      (slot===2?'<div class="backHint"><small>仅提供被动和 T 技能 · '+(reserve?'点主控头像可与后排对调':'点空闲角色头像加入后排')+'</small>'+(reserve?'<button data-clear>移出后排</button>':'')+'</div>':weapons(team[slot]))+
      '<div class="moves" id="twMoves">'+(slot===2?backInfo(reserve):info(team[slot]))+'</div>'+
      '<div class="row controls"><div><label>强化卡组　<select id="twDeck">'+opts+'</select></label><button data-book="'+(decks[deck].hero||team[slot]||team[0])+'">专属卡一览</button><p>'+esc(deck?decks[deck].tip:decks[deck].tip+' · 双人专属混抽')+'</p></div>'+
      '<button class="primary" data-start '+(locked?'disabled':'')+'>'+(locked?'通关 '+floor+'F 后开启':'进入 '+pad(floor+1)+'F　→')+'</button></div>'+
      '<p class="inherit">'+(G.Residence.dishes[p.base?.meal]?'餐食 · '+G.Residence.dishes[p.base.meal][0]+'　':'')+(kept.length?'已继承　'+kept.join('　'):'本层通关可分配 '+T.budget(floor)+' 个保留点　·　同卡首级 1 点，之后每级 0.5 点')+'</p>'+
      '</section></main>',f);
    if(slot!==2){
      const icon=find('#twIcon').getContext('2d'),who=G.CHARS[team[slot]];
      icon.translate(38,27);icon.scale(1.52,1.52);icon.rotate(-.25);
      G.Armory.paint(icon,G.Armory.rank(who),who.color);
    }
    panorama(f);
    startPreview(f.id,null,true);
    find('#twDeck').onchange=e=>{deck=Number(e.target.value);lobby();};
    root.querySelectorAll('[data-id]').forEach(b=>{
      b.onmouseenter=b.onfocus=()=>detail(b.dataset.id);
      b.onmouseleave=b.onblur=()=>detail(slot===2?reserve:team[slot]);
    });
  }
  function detail(id){
    if(!find('#twMoves'))return;
    find('#twMoves').innerHTML=slot===2?backInfo(id):info(id);
  }
  // 低分辨率全景，使用与关卡一致的地标和色盘。
  function panorama(f){
    const c=find('#twScene').getContext('2d'),col=f.color;
    const box=(x,y,w,h,k)=>{c.fillStyle=k;c.fillRect(Math.floor(x),Math.floor(y),w,h);};
    if(f.i===2||f.i===3)return G.Locations.scene(c,f.i===2?'factory':'shore',480,128);
    if(f.i===0&&G.TowerArt.grove){
      const bg=G.TowerArt.grove,paint=()=>{c.drawImage(bg,0,0,480,128);box(0,0,480,128,'#10102344');};
      if(bg.naturalWidth)paint();else bg.addEventListener('load',paint,{once:true});
      return;
    }
    const g=c.createLinearGradient(0,0,0,128);
    g.addColorStop(0,'#0b112a');g.addColorStop(.74,f.trim);g.addColorStop(1,col);
    box(0,0,480,128,g);
    for(let i=0;i<160;i++)box((i*127)%480,(i*i*13+i*4)%90,i%5?1:2,1,i%4?col:'#fff');
    for(let y=-30;y<=30;y++){
      const width=Math.floor(Math.sqrt(900-y*y));
      box(317-width,55+y,width*2,1,y>9&&y%4===1?f.trim:'#ffedc5');
    }
    for(let j=0;j<2;j++){
      const k=j?f.base:f.trim;
      for(let x=0;x<480;x+=10){
        const h=12+(x*83+j*31)%37+Math.round(7*Math.sin(x*.3));
        if([0,3].includes(f.i)){
          box(x,114-h,11,h,k);
          for(let n=0;n<h-5;n+=6)box(x+3,117-h+n,4,2,n%4?col+'a0':'#15172c');
          if(f.i===3&&x%40===0)box(x,80-h,6,h+20,k);
        }else if([2,4,6].includes(f.i)){
          for(let m=0;m<h;m+=2)box(x-m/5,108-h+m,1+Math.floor(m*.4),3,k);
          if(f.i===6)box(x-4,100-h,10,9,'#cf6593');
        }else box(x,108-h*.31,11,28,k);
      }
    }
    if(f.i===1){box(0,88,480,40,f.base);for(let n=0;n<65;n++)box(n*113%480,88+(n*43)%38,9+n%15,1,col+'84');}
    if([5,7].includes(f.i)){
      c.save();c.translate(263,67);
      for(let i=0;i<16;i++){
        c.rotate(Math.PI/8);box(0,0,52,1,col);box(46,-3,7,7,'#ffd689');
      }
      c.strokeStyle=col;c.beginPath();c.arc(0,0,47,0,Math.PI*2);c.stroke();c.restore();
    }
    box(0,110,480,18,'#111529');box(0,111,480,1,col);
    for(let i=0;i<80;i++)box(i*6,114,3,1,col+'92');
  }
  function reward(r){
    const pend=T.progress().pending;
    if(!pend||!root)return;
    floor=pend.floor;team=T.progress().team.slice();reserve=T.progress().reserve??null;selected={};deck=slot=0;
    const f=T.floors[floor],rows=Object.entries(pend.stacks).map(([id,n])=>{
      const u=T.byId.get(id);
      return '<article data-card="'+id+'"><div><strong>'+esc(u.name)+'</strong> <small>已获得 '+n+' 级</small><p>'+esc(u.desc)+'</p></div><span class="value"></span><button data-delta="-1" aria-label="减少一级">−</button><b class="lev"></b><button data-delta="1" aria-label="保留一级">＋</button></article>';
    }).join('');
    const stats=r?.tower?.report;
    const summary=stats?'<div class="twSummary">战斗 '+G.fmtTime(stats.time)+'　·　击倒 '+r.kills+'　·　有效伤害 '+Math.round(stats.total)+'　·　机关击杀 '+stats.trapKills+'　·　机关命中首领 '+stats.bossHits+'　·　精准滑步 '+G.Player.perfectSlides+'</div>':'';
    frame(pend.floor===7?'星石之塔 · 通关':'第 '+(floor+1)+' 层 · 通关',
      '<div class="result"><div class="member">'+portrait(f.id)+'<div><small>星之力 · 已唤醒</small><h3>'+f.look.name+'　加入可选阵容</h3><p>解锁 '+f.deck+' 卡组及 4 张专属强化　·　后排 T「'+G.Support.kit(f.id).name+'」</p></div></div>'+
      summary+'<div class="row"><h3>' + (floor===T.floors.length-1?'将强化带回第 1 层':'选择要带走的强化') + '</h3><strong id="twPoints"></strong></div><p>每种强化首级 1 点，后续每级 0.5 点。未保留的等级和剩余点数会在确认后清空。</p>'+
      '<div class="list">'+(rows||'<p>本层没有获得可保留的强化。</p>')+'</div>'+
      '<div class="row"><button data-reset>重新分配</button><span id="twNote"></span><button data-keep class="primary">确认保留 →</button></div></div>',f);
    reflect();
  }
  function reflect(){
    const total=T.budget(floor),left=2*total-T.points(selected),stacks=T.progress().pending.stacks;
    find('#twPoints').textContent='剩余 '+num(left)+' / '+total+' 点';
    find('#twNote').textContent='已选 '+Object.keys(selected).length+' 种';
    root.querySelectorAll('[data-card]').forEach(row=>{
      const id=row.dataset.card,n=selected[id]||0;
      row.classList.toggle('selected',n>0);
      row.querySelector('.lev').textContent=n+' 级';
      row.querySelector('.value').textContent=num(T.cost(n))+' 点';
      row.querySelector('[data-delta="-1"]').disabled=n===0;
      row.querySelector('[data-delta="1"]').disabled=n===stacks[id]||left<(n?1:2);
    });
  }
  function launch(){
    root.close();G.Input.clear();
    T.start(floor,team,deck,reserve);
  }
  if(root){
    root.addEventListener('cancel',e=>{if(settling())e.preventDefault()});
    root.addEventListener('close',()=>G.Input.clear());
    root.onclick=e=>{
      const b=e.target.closest('button');if(!b||b.disabled)return;
      const d=b.dataset;
      if('close' in d){if(!settling())root.close();return;}
      if('clear' in d){reserve=null;lobby();return;}
      if('weapon' in d){
        const id=team[slot],p=T.progress(),list=new Set(p.weapons);
        if(+d.weapon)list.add(id);else list.delete(id);
        p.weapons=[...list];G.Save.save();lobby();return;
      }
      if('book' in d){book(d.book);return;}
      if('equip' in d){deck=Number(d.equip);lobby();return;}
      if('move' in d){showMoves(d.hero,+d.move);return;}
      if('demo' in d){showMoves(T.floors[floor].id,0,true);return;}
      if('sample' in d){showMoves(demo.id,+d.sample,demo.guardian);return;}
      if('exit' in d){lobby();return;}
      if('director' in d){G.Director.edit(floor);return;}
      if('floor' in d)floor=+d.floor;
      if('slot' in d)slot=+d.slot;
      if('swap' in d)team.reverse();
      if(d.id){
        if(!T.available(d.id)){detail(d.id);if(slot!==2)showMoves(d.id,0);return;}
        choose(d.id);return;
      }
      if('start' in d){
        if(!G.UI.unlocked()){root.close();G.UI.chapter();return;}
        if(floor===0&&(!G.freePractice||find('#twWave')?.value==='1'))G.Director.play('opening',launch);else launch();
        return;
      }
      if('delta' in d){
        const id=b.closest('[data-card]').dataset.card;
        const n=(selected[id]||0)+Number(d.delta);
        if(n)selected[id]=n;else delete selected[id];
        reflect();return;
      }
      if('reset' in d){selected={};reflect();return;}
      if('keep' in d){
        if(!T.keep(selected))return;
        const completed=floor;
        if(completed===0&&!G.freePractice){
          root.close();
          G.Director.play(G.Director.key(completed,26),returnToRing);return;
        }
        if((completed===2||completed===3)&&!G.freePractice){
          root.close();G.RingStory.homecoming();return;
        }
        if(completed===1&&!G.freePractice){
          root.close();G.Director.play('F2/after',()=>{G.game.toMenu();G.UI.toast('已带回折叠椅　× 1')});return;
        }
        G.Director.play(G.Director.key(completed,26),()=>{floor=(completed+1)%T.floors.length;lobby();});return;
      }
      lobby();
    };
  }
  G.TowerUI={open,reward,animate,isOpen:()=>!!root?.open||G.Director.isOpen()||G.MapleAlbum.isOpen()||G.Residence.isOpen()||G.RingStory.isOpen()};
})();
