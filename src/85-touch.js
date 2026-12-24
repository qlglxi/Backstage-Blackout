// Touch controls share the game's keyboard edges, player axis and world-space aiming.
(function(){
  'use strict';
  const G=window.G,I=G.Input, W=G.CFG.VIEW_W,H=G.CFG.VIEW_H;
  const held=new Map(),keys={}, actions=[];
  let root,bar,deck,panel,stick,nub,tip,status,detail,mode='',signature='',lastRun,auto=true,burst=0;
  const phone=G.Touch={enabled:false,axis:null,bind,bounds,place,reset,sync};

  function bind(fit){
    const forced=/[?&]mobile=([01])(?:&|$)/.exec(window.location?.search||'');
    const coarse=window.matchMedia?.('(pointer: coarse)');
    const fine=window.matchMedia?.('(pointer: fine)');
    // Window size is not an input device. A touchscreen laptop may have a mouse as primary.
    const preferred=()=>!!(coarse?.matches||(!fine?.matches&&window.navigator?.maxTouchPoints));
    function select(touch){
      if(touch===phone.enabled)return;
      I.clear();
      if(touch){
        if(!root)create();
        document.documentElement.classList.add('mobile');
        root.hidden=false;
      }else{
        root.hidden=true;
        document.documentElement.classList.remove('mobile');
        const style=document.getElementById('game').style;
        style.pointerEvents=style.top=style.left='';
      }
      phone.enabled=touch;
      mode='';lastRun=null;
      fit();
    }
    select(forced?forced[1]==='1':preferred());
    if(forced)return;
    // Use actual input to override the initial media query. Ignore compatibility mouse events.
    window.addEventListener('pointerdown',e=>{
      if(e.pointerType==='touch'||e.pointerType==='pen')select(true);
      else if(e.pointerType==='mouse'&&!held.size&&!e.target?.closest?.('#touchUI'))select(false);
    },true);
    window.addEventListener('pointermove',e=>{
      if(phone.enabled&&e.pointerType==='mouse'&&(e.movementX||e.movementY)&&
         !held.size&&!e.buttons&&!e.target?.closest?.('#touchUI'))select(false);
    },true);
    window.addEventListener('keydown',e=>{
      if(!e.repeat&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&
         /^(Key[WASDQERTCVP]|Arrow(Up|Down|Left|Right)|Space|Shift(Left|Right)|Tab)$/.test(e.code)&&
         !e.target?.closest?.('input,textarea,select,[contenteditable]'))select(false);
    },true);
    coarse?.addEventListener?.('change',()=>select(preferred()));
  }
  function create(){
    root=document.createElement('section');root.id='touchUI';
    root.innerHTML='<div class="mtBar"></div><div class="mtDetail"><b></b><meter min="0" max="100"></meter><span></span><p></p></div><div class="mtTip"></div><div class="mtDeck"><div class="mtStick" data-key="walk" aria-label="移动摇杆"><i></i></div><div class="mtLeft"></div><div class="mtRight"></div></div><div class="mtPanel"></div>';
    document.body.append(root);
    const el=s=>root.querySelector(s);
    bar=el('.mtBar');deck=el('.mtDeck');panel=el('.mtPanel');tip=el('.mtTip');
    detail=el('.mtDetail');stick=el('.mtStick');nub=el('.mtStick i');
    status=document.createElement('strong');bar.append(status);
    function key(k,label,side){
      const b=keys[k]=document.createElement('button');
      b.dataset.key=k;b.textContent=label;b.type='button';
      b.append(document.createElement('small'));
      (side?el('.mt'+side):bar).append(b);
    }
    key('skip','跳过教程');key('v','换武器');key('c','镜头');key('auto','自动');key('full','全屏');key('i','属性');key('p','暂停');
    key('tab','换人','Left');key('t','支援','Left');
    key('r','终演','Right');key('e','舞台','Right');key('q','技能','Right');
    key('space','节拍','Right');key('shift','滑步','Right');key('fire','攻击','Right');
    root.addEventListener('pointerdown',down);
    root.addEventListener('pointermove',move);
    for(const event of ['pointerup','pointercancel','lostpointercapture'])root.addEventListener(event,up);
    root.addEventListener('contextmenu',e=>e.preventDefault());
    root.addEventListener('click',e=>{
      const b=e.target.closest('[data-action]');
      if(b&&panel.contains(b)&&!b.disabled)actions[b.dataset.action]?.();
    });
    window.addEventListener('orientationchange',reset);
    window.addEventListener('resize',reset);
    document.addEventListener('visibilitychange',reset);
  }
  function bounds(){
    if(!phone.enabled)return;
    const box=root.getBoundingClientRect(),port=box.height>box.width;
    const space=port?Math.min(box.height*.52,360):0;
    return {x:box.left,y:box.top,w:box.width,h:box.height-space,port};
  }
  function place(canvas,w,h,a){
    const top=a.port?Math.max(0,Math.min(54,a.h-h)):(a.h-h)/2;
    canvas.style.left=Math.round(a.x+(a.w-w)/2)+'px';
    canvas.style.top=Math.round(a.y+top)+'px';
    root.style.setProperty('--edge',Math.ceil(top+h)+'px');
  }
  function reset(){
    if(!phone.enabled)return;
    for(const id of held.keys())up({pointerId:id});
    phone.axis=null;burst=0;I.pointer.down=false;
  }
  function down(e){
    const b=e.target.closest('[data-key]');
    if(!b||b.disabled||e.button>0)return;
    e.preventDefault();
    const k=b.dataset.key;
    if(k==='full'){
      const promise=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
      promise?.catch(()=>{keys.full.hidden=true;});return;
    }
    if(k==='auto'){auto=!auto;return;}
    if([...held.values()].some(t=>t.k===k))return;
    const rect=b.getBoundingClientRect();
    const s={b,k,x:e.clientX,y:e.clientY,dx:0,dy:0};
    held.set(e.pointerId,s);b.setPointerCapture(e.pointerId);b.classList.add('held');
    if(k==='walk'){
      s.x=rect.left+rect.width/2;s.y=rect.top+rect.height/2;s.radius=rect.width*.32;move(e);
    }else if(k==='fire'){burst=performance.now()+105;}
    else{
      if(k==='space')I.keys.space=true;
      I.press(k);
    }
  }
  function move(e){
    const s=held.get(e.pointerId);if(!s)return;
    const dx=e.clientX-s.x,dy=e.clientY-s.y,d=Math.hypot(dx,dy);
    s.dx=d>7?dx/d:0;s.dy=d>7?dy/d:0;
    if(s.k==='walk'){
      const n=Math.min(s.radius,d);
      nub.style.transform='translate('+s.dx*n+'px,'+s.dy*n+'px)';
      phone.axis=d>7?{x:s.dx,y:s.dy,len:1}:null;
    }
  }
  function up(e){
    const s=held.get(e.pointerId);if(!s)return;
    held.delete(e.pointerId);s.b.classList.remove('held');
    if(s.k==='walk'){phone.axis=null;nub.style.transform='';}
    if(s.k==='space')I.keys.space=false;
    if(s.k==='fire'&&e.type==='pointercancel')burst=0;
  }
  function aim(r){
    const p=G.Player,pt=I.pointer,center=r.screenPoint(p.x,p.y);
    let fire,target,best=Infinity;
    for(const s of held.values())if(s.k==='fire')fire=s;
    if(fire&&(fire.dx||fire.dy)){
      pt.x=center.x+fire.dx*330;pt.y=center.y+fire.dy*330;pt.down=true;return;
    }
    for(const z of G.Zombies.list){
      if(z.dead)continue;
      const d=(z.x-p.x)**2+(z.y-p.y)**2;if(d>=best)continue;
      const pos=r.screenPoint(z.x,z.y-(z.size||0)*.3);
      if(pos.x<0||pos.y<0||pos.x>W||pos.y>H||!G.World.lineClear(p.x,p.y,z.x,z.y))continue;
      target=pos;best=d;
    }
    pt.x=target?.x??center.x+(phone.axis?.x??1)*160;
    pt.y=target?.y??center.y+(phone.axis?.y??0)*160;
    pt.down=!!(fire||performance.now()<burst||(auto&&target));
  }
  const names={begin:'进入星门',tutorial:'新手教学',settings:'设置',album:'相册',shop:'永久强化',food:'饭店',plan:'地下室基建'};
  const prompts={combat:'拖动摇杆移动，自动攻击附近的怪物',swap:'点「换人」让爱音上场',dash:'拖动摇杆，点「滑步」闪避',skills:'依次点「技能」和「舞台」',beat:'双圈重合时点「节拍」',ult:'点「终演」，合圈时点「节拍」续斩'};
  function label(el,str){if(el.textContent!==str)el.textContent=str;}
  function sync(game){
    if(!phone.enabled)return;
    const r=game.run, t=r?.tutorial, page=t&&G.Tutorial.mobilePage(t.step);
    let next='hidden';
    if(!document.querySelector('dialog[open]')&&!G.BossStudio.isOpen()){
      if(game.screen==='menu')next=G.UI.screen==='shop'?'meta':G.UI.screen==='menu'?'home':'back';
      else if(r)next=r.phase==='dead'?'dead':game.paused?'pause':['levelup','shop'].includes(r.phase)?r.phase:
        page||t?.step==='finish'?'talk':'fight';
    }
    const sig=next==='home'?G.Basement.spots.map(s=>s.id).join(','):next==='meta'?G.Save.data.coins+':'+G.UI.touch.guided:
      next==='levelup'?r.cards:next==='shop'?r.coins+':'+r.shopOffer.map(x=>x.sold).join():t?.step;
    if(next!==mode||sig!==signature||r!==lastRun){
      if(next!==mode||r!==lastRun){reset();panel.scrollTop=0;}
      mode=next;signature=sig;lastRun=r;
      // Keep the small canvas buttons behind a native panel from responding to taps.
      document.getElementById('game').style.pointerEvents=['pause','meta','levelup','shop','dead'].includes(mode)?'none':'';
      root.dataset.mode=mode;root.style.visibility=mode==='hidden'?'hidden':'';
      deck.hidden=mode!=='fight';bar.hidden=!['fight','talk','home'].includes(mode);
      keys.full.hidden=!document.fullscreenEnabled||!document.documentElement.requestFullscreen;
      keys.skip.hidden=!t||t.step==='finish'||mode==='home';
      keys.p.hidden=mode==='home';
      keys.i.hidden=mode!=='fight'||!!t;
      for(const k of ['auto','v','c','tab','t','r','shift','q','e','space','fire']){
        const extra=k==='v'&&!r?.tower?.freeTrial||k==='c'&&!r?.tower||k==='t'&&!r?.tower?.support;
        keys[k].hidden=mode!=='fight'||extra;
        keys[k].disabled=!!t&&(k==='fire'?t.step!=='combat':!['auto','c'].includes(k)&&!G.Tutorial.allowed(r,k));
      }
      render(game,r,page);
    }
    if(mode==='hidden'||bar.hidden)return;
    label(keys.full,document.fullscreenElement?'退出':'全屏');
    label(status,mode==='home'?'RiNG  /  地下室':t?'入塔教学':(r.wave?'第 '+r.wave+' 波':'准备')+'　♥ '+Math.ceil(r.hp)+' / '+Math.ceil(r.stats.hpMax));
    if(mode!=='fight')return;
    label(tip,t?(t.step==='combat'&&!auto?'拖动摇杆，按住「攻击」击退怪物':prompts[t.step]||''):'');
    if(!t){
      const b=r.banter,who=r.other(),hero=G.CHARS[r.charId];
      const line=b?.id===who.id&&b.until>r.time?b.text:r.captionT>0&&r.caption?.who===who.id?r.caption.text:'';
      label(tip,line?who.name+'　'+line:'');
      label(detail.children[0],(r.tower?.floor.title||'演出中')+'　 /　'+hero.name);
      const energy=Math.floor(r.musicScene?.energy||0);
      if(detail.children[1].value!==energy)detail.children[1].value=energy;
      label(detail.children[2],'终演 '+energy+'%　·　连击 '+(r.musicScene?.combo||0));
      label(detail.children[3],'技能　'+hero.skill.name+'　　舞台　'+hero.stageSkill.name);
    }
    detail.hidden=!!t;
    if(keys.auto.getAttribute('aria-pressed')!==String(auto))keys.auto.setAttribute('aria-pressed',String(auto));
    label(keys.auto,auto?'自动开':'自动关');
    for(const [k,cd] of Object.entries({tab:r.swapCd,t:r.tower?.support?.cd,q:r.skillCd,e:r.stageSkillCd,shift:G.Player.slideCd})){
      label(keys[k].lastChild,cd>0?String(Math.ceil(cd)):'');
    }
    keys.r.classList.toggle('ready',!!r.musicScene?.charged);
    label(keys.r.lastChild,r.musicScene?.charged?'可用':Math.floor(r.musicScene?.energy||0)+'%');
    if(!G.AutoPlay.enabled)aim(r);
  }
  function render(game,r,page){
    const touch=G.UI.touch,scroll=panel.scrollTop;
    panel.replaceChildren();actions.length=0;tip.textContent='';
    function node(tag,txt,cls){
      const n=document.createElement(tag);n.textContent=txt;if(cls)n.className=cls;panel.append(n);return n;
    }
    function option(title,fn,detail='',cls=''){
      const b=node('button',title,cls);b.type='button';
      b.dataset.action=actions.push(fn)-1;
      if(detail){const d=document.createElement('span');d.textContent=detail;b.append(d);}
      return b;
    }
    const main=(title,fn,detail)=>option(title,fn,detail,'primary');
    const menu=id=>()=>touch.menu(id);
    switch(mode){
      case 'home':
        for(const x of G.Basement.spots)option(names[x.id],menu(x.id),'',x.id==='begin'?'primary':'');
        option('存档管理',menu('save'));
        node('p','横屏视野更大　·　点击小人聊天');break;
      case 'talk':
        main(page?page.name+'　›　点击继续':'进入传送门　›',()=>I.press('enter'),page?.lines.join(''));break;
      case 'meta':
        node('h2','永久强化　·　'+G.Save.data.coins+' 金币');
        if(touch.guided)node('p','用战斗中捡到的金币强化能力。强化会保留到下一局，也可以先继续剧情。');
        main(touch.guided?'继续剧情　›':'返回地下室',touch.leave);
        if(!touch.guided)option('存档管理',menu('save'));
        for(const m of G.META){
          const lv=G.Save.levelOf(m.id),cost=m.cost+(m.costStep||0)*lv;
          option(m.name+'　'+lv+'/'+m.max+'　'+(lv>=m.max?'已满级':cost+' 金币'),()=>{
            const result=G.Save.buy(m);if(result.ok)G.Sfx.pick();else G.Sfx.deny();
            signature=null;
          },m.desc).disabled=lv>=m.max||cost>G.Save.data.coins;
        }
        panel.scrollTop=scroll;break;
      case 'levelup':
        node('h2','升级　/　选择一项强化');
        r.cards.forEach((u,i)=>{
          const rank=({legendary:'传说',epic:'史诗',rare:'稀有'})[u.rarity]||'普通';
          const scope=u.star?G.CHARS[u.star].short+'专属':u.event?u.theme:u.charOnly?G.CHARS[u.char].name+'专属':'';
          option(u.name,()=>r.pickCard(i),[rank,scope,u.desc].filter(Boolean).join(' · '),u.rarity);
        });
        option('查看本局强化',()=>G.RunInfo.open('cards')).style.gridColumn='1/-1';break;
      case 'shop':
        node('h2','中场休息　·　'+r.coins+' 金币');
        main('继续下一波　›',()=>r.closeShop());
        option('本局强化',()=>G.RunInfo.open('cards'));
        r.shopOffer.forEach((x,i)=>option(x.name+'　'+(x.sold?'已购买':x.price+' 金币'),()=>r.buyShopItem(i),x.desc).disabled=x.sold||x.price>r.coins);
        panel.scrollTop=scroll;break;
      case 'pause':
        node('h2','暂停　/　第 '+r.wave+' 波');
        main('继续游戏',()=>touch.pause('resume'));
        option('角色属性',()=>G.RunInfo.open('stats'));
        option('本局强化',()=>G.RunInfo.open('cards'));
        option('画面与声音',()=>touch.pause('settings'));
        if(r.tower?.freeTrial)option('返回编队',touch.party);
        option(r.rental?'重新开始（归还卡组）':'重新开始',()=>touch.pause('restart'));
        option(r.tutorial?'退出教学':r.practice?'返回 Boss 编排':'结束本局并结算',()=>touch.pause('menu'));
        node('p','左手移动，右手拖动攻击键指定方向。点「自动」切换自动攻击，双圈重合时点「节拍」。');break;
      case 'dead':
        main('再来一局',()=>game.restartCurrent());
        if(r.tower)option('返回编队',touch.party);
        option(r.practice?'返回编排':'返回地下室',()=>r.practice?game.backToBossStudio():game.toMenu());break;
      case 'back':option('返回',()=>I.press('escape'));break;
    }
  }
})();
