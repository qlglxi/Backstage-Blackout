// 单局租用：开局时发卡，局外只保存首租状态和自选清单。
(function () {
  'use strict';
  const G = window.G;
  const root = document.getElementById('decks');
  const price = 60;
  const byId = new Map(G.UPGRADES.map(u => [u.id,u]));
  const levels = { common:'普通', rare:'稀有', epic:'史诗', legendary:'传说' };
  const presets = [
    ['星轨速弹','普攻','持续开火，每五次普攻触发群星连线。','live_constellation','atkspd','live_same'],
    ['流星舞步','滑步','朝敌群滑步，贴着攻击时机触发第二轮星火。','live_meteor','slideTempo','slideWard'],
    ['双城巡演','演出技','让准星和脚下的回声重叠，再用换人缩短下一次演出。','live_poly','clickTrack','handoff'],
    ['不落舞台','护盾','护盾同时用于增伤和反击，被击中后能重建护盾。','live_aegis','harmony','shieldForte'],
    ['双人接力','换人','沿交接点来回移动。第二次切换起，使用Q 技能接续。','live_relayStar','swapTempo','duet'],
    ['极夜星火','燃烧','集中打击同一目标，点燃和扩散火焰，连锁清场。','live_nova','burn','spread']
  ].map(([name,theme,tip,...ids])=>({name,theme,tip,ids}));
  const custom = presets.length;
  const eligible = u => u && u.id !== 'heal';
  const legend = u => u.rarity === 'legendary';
  function validate(ids) {
    return Array.isArray(ids) && ids.length===3 && new Set(ids).size===3 &&
      ids.every(id=>eligible(byId.get(id))) && ids.filter(id=>legend(byId.get(id))).length===1;
  }
  function cost() { return G.Save.data.seen.deckTrial ? price : 0; }
  function rent(index,hero,draft) {
    if(G.game.screen!=='menu'||G.UI.screen!=='menu'||!G.CHAR_ORDER.includes(hero))return false;
    const deck=index===custom?{name:'自选卡组',ids:draft}:presets[index];
    const save=G.Save.data, fee=cost();
    if(!deck||!validate(deck.ids)||save.coins<fee)return false;
    G.Input.clear();
    G.game.startRun(hero);
    const run=G.game.run;
    for(const id of deck.ids){
      byId.get(id).apply(run);
      run.upgradeStacks[id]=1;
    }
    run.rental={name:deck.name,ids:deck.ids.slice(),fee};
    if(index===custom)save.customDeck=deck.ids.slice();
    save.coins-=fee;
    save.seen.deckTrial=true;
    G.Save.save();
    run.toastMsg('已装备 · '+deck.name+'　按 U 查看本局已选', '#ffbd86');
    return true;
  }

  let index=0,hero,draft;
  const $=id=>root.querySelector('#deck-'+id);
  const chosen=()=>index===custom?draft:presets[index].ids;
  function builder(){
    const list=$('pool'), grade=$('grade').value;
    const search=$('search').value.trim().toLowerCase();
    list.replaceChildren();
    const hasLegend=draft.some(id=>legend(byId.get(id)));
    const supports=draft.filter(id=>!legend(byId.get(id))).length;
    const items=G.UPGRADES.filter(u=>eligible(u)&&(!grade||u.rarity===grade)&&
      (u.name+u.desc+(u.theme||'')+levels[u.rarity]).toLowerCase().includes(search));
    items.sort((a,b)=>Number(legend(b))-Number(legend(a)));
    for(const u of items){
      const btn=document.createElement('button');
      const selected=draft.includes(u.id);
      btn.type='button';
      btn.dataset.card=u.id;
      btn.className='dk-'+u.rarity;
      btn.setAttribute('aria-pressed',String(selected));
      btn.disabled=!selected&&(legend(u)?hasLegend:supports>=2);
      btn.innerHTML='<b>'+(selected?'✓ ':'')+u.name+'</b><small>'+levels[u.rarity]+'</small><span>'+u.desc+'</span>';
      btn.onclick=()=>{
        const y=list.scrollTop;
        if(selected)draft=draft.filter(id=>id!==u.id);else draft.push(u.id);
        render();
        list.scrollTop=y;
        list.querySelector('[data-card="'+u.id+'"]')?.focus({preventScroll:true});
      };
      list.append(btn);
    }
    if(!items.length)list.textContent='没有找到相符的卡牌。';
  }
  function render(){
    const editing=index===custom;
    const ids=chosen();
    const fee=cost(), balance=G.Save.data.coins;
    $('balance').textContent='余额　'+balance+' 金币';
    $('hero').value=hero;
    $('builder').hidden=!editing;
    $('title').textContent=editing?'自选卡组':presets[index].name;
    $('tip').textContent=editing?'选择 1 张传说卡和 2 张不同的非传说卡。点已选卡移除，角色专属卡可换人使用。':presets[index].tip;
    $('nav').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
    const slots=$('slots');
    slots.replaceChildren();
    const cards=ids.map(id=>byId.get(id));
    const ordered=[cards.find(legend),...cards.filter(u=>!legend(u))];
    for(let i=0;i<3;i++){
      const u=ordered[i],el=document.createElement(editing&&u?'button':'article');
      el.className='dk-'+(u?u.rarity:'vacant');
      if(u){
        el.innerHTML='<small>'+levels[u.rarity]+'　'+(u.theme||'基础强化')+'</small><b>'+u.name+'</b><span>'+u.desc+'</span>';
        if(editing){
          el.type='button';el.dataset.remove=u.id;
          el.setAttribute('aria-label','移除'+u.name);
          el.innerHTML+='<em>移除 ×</em>';
          el.onclick=()=>{draft=draft.filter(id=>id!==u.id);render();};
        }
      }else el.textContent=i?'＋ 选择辅助卡':'✦ 选择传说卡';
      slots.append(el);
    }
    $('save').hidden=!editing;
    $('save').disabled=!validate(ids);
    $('launch').disabled=!validate(ids)||balance<fee;
    $('launch').textContent=balance<fee?'还差 '+(fee-balance)+' 金币':fee?'租用并开局 · '+fee+' 金币':'首次免费 · 租用并开局';
    $('status').textContent=editing&&!validate(ids)?'已选 '+ids.length+' / 3':'限本局常规模式，重开或结算后归还，不自动续租。';
    if(editing)builder();
  }
  function open(){
    if(!root||G.game.screen!=='menu'||G.UI.screen!=='menu')return;
    G.Input.clear();
    const save=G.Save.data;
    draft=validate(save.customDeck)?save.customDeck.slice():[];
    hero=G.game.lastChar;
    const nav=$('nav');nav.replaceChildren();
    [...presets,{name:'自选卡组',theme:'自由搭配'}].forEach((d,i)=>{
      const b=document.createElement('button');
      b.type='button';b.innerHTML='<b>'+d.name+'</b><small>'+d.theme+'</small>';
      b.onclick=()=>{index=i;render();};nav.append(b);
    });
    $('search').value=$('grade').value='';
    $('hero').onchange=()=>{hero=$('hero').value;};
    $('close').onclick=()=>root.close();
    $('search').oninput=$('grade').onchange=()=>{builder();$('pool').scrollTop=0;};
    $('save').onclick=()=>{
      if(!validate(draft))return;
      save.customDeck=draft.slice();G.Save.save();
      $('status').textContent=G.Save.storageOK?'自选卡组已保存，未扣费。':'当前浏览器仅在本次打开期间保留卡组。';
    };
    $('launch').onclick=()=>{if(rent(index,hero,draft))root.close();else render();};
    // 打开时已经清空按键。异步 close 事件可能晚于下一次按键，此处不再清空。
    render();
    G.PoolUI.open();
    root.showModal();root.scrollTop=0;
  }
  G.Decks={open,isOpen:()=>!!(root&&root.open),rent,validate,cost,presets};
})();
