(function () {
  'use strict';
  const G=window.G, P=G.Pools;
  const root=document.getElementById('decks');
  const $=id=>document.getElementById('mix-'+id);
  const grades={legendary:'传说',epic:'史诗',rare:'稀有',common:'普通'};
  const rank=Object.keys(grades);
  const rows=G.Guide.upgrades.slice().sort((a,b)=>rank.indexOf(a.grade)-rank.indexOf(b.grade));
  const cards=new Map();
  let ready=false, view, preview, save, slot=0, drafts=[], visible=[];
  const editing=()=>view==='edit';
  const draft=()=>drafts[slot];
  const selected=()=>editing()?draft().ids:new Set(preview.ids);
  const status=text=>{$('status').textContent=text;};
  let confirmDelete=false;
  function cancelDelete(){
    confirmDelete=false;
    $('delete').textContent='释放保存位';
  }

  function rowButton(d) {
    const btn=document.createElement('button');
    btn.dataset.key=d.key;
    const code=document.createElement('small'),name=document.createElement('b'),badge=document.createElement('span');
    code.textContent=d.number||(d.key==='all'?'ALL':'0'+(d.slot+1));
    name.textContent=d.name;
    badge.textContent=P.active().key===d.key?'使用中':d.ids.length+' 张';
    btn.append(code,name,badge);
    btn.onclick=()=>choose(d);
    return btn;
  }
  function browseList(){
    $('mine').replaceChildren(...[P.all,...save.cardPools.filter(Boolean)].map(rowButton));
    const decks=P.presets.filter(d=>!$('style').value||d.theme===$('style').value);
    $('list').replaceChildren(...decks.map(rowButton));
    mark();
  }
  function mark(){
    root.querySelectorAll('[data-key]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.key===preview.key)));
  }
  function choose(d) {
    preview=d;
    mark();
    resetFilters();
    display();
    if(root.open)root.querySelector('[data-key="'+d.key+'"]')?.scrollIntoView({block:'nearest'});
  }
  function useSlot(i){
    slot=i;
    const d=save.cardPools[i];
    if(!draft())drafts[i]={name:d?.name||'',ids:new Set(d?.ids||[]),history:[]};
    $('name').value=draft().name;
    $('slot').replaceChildren();
    for(let j=0;j<P.slots;j++){
      const name=save.cardPools[j]?.name||'空位';
      $('slot').add(new Option('0'+(j+1)+'　'+name+(drafts[j]?.dirty?' *':''),j));
    }
    $('slot').value=String(i);
  }
  function blankSlot(){
    for(let i=0;i<P.slots;i++)if(!save.cardPools[i]&&!drafts[i]?.dirty)return i;
    return -1;
  }
  function create(copy){
    const empty=blankSlot();
    if(empty<0){
      status('5 个保存位已占用。请在自定义页选择要编辑的卡组。');
      return;
    }
    drafts[empty]={name:copy?preview.name+' 改':'',ids:new Set(copy?preview.ids:[]),dirty:copy,history:[]};
    slot=empty;
    switchTo('edit');
    $('name').focus();
  }
  function switchTo(next){
    view=next;
    root.scrollTop=0;
    const rent=view==='rent';
    $('panel').hidden=rent;
    document.getElementById('deck-rental').hidden=!rent;
    $('tabs').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===view)));
    if(rent){
      $('rental').textContent='升级仍使用当前卡组「'+P.active().name+'」，租借的三张开局卡单独发放。';
      return;
    }
    for(const id of ['browse','list','copy'])$(id).hidden=editing();
    for(const id of ['edit','mode','include','exclude','save'])$(id).hidden=!editing();
    if(editing())useSlot(slot);
    else {
      if(preview.theme!==$('style').value)$('style').value='';
      browseList();
      if(root.open)root.querySelector('[data-key="'+preview.key+'"]')?.scrollIntoView({block:'nearest'});
    }
    $('apply').textContent=editing()?'保存并启用':'设为当前';
    $('play').textContent=editing()?'保存并开局':'使用并开局';
    resetFilters();
    display();
  }
  function display(){
    cancelDelete();
    const ids=selected(), count=ids.size, missing=P.min-count;
    const counts=Object.fromEntries(rank.map(grade=>[grade,0]));
    for(const id of ids)counts[P.byId.get(id).rarity]++;
    $('counts').replaceChildren(...rank.map(grade=>{
      const block=document.createElement('span');
      block.className='dk-'+grade;
      block.textContent=grades[grade]+'  '+counts[grade];
      return block;
    }));
    if(editing()){
      $('tally').textContent=count+' / '+P.all.ids.length+' 张';
      $('progress').value=count;
      $('hint').textContent=missing>0?'至少 100 张，还差 '+missing+' 张。':'已达 100 张，可继续添加。';
      $('fill').disabled=missing<=0;
      $('clear').disabled=count===0;
      $('undo').disabled=!draft().history.length;
      $('delete').hidden=!save.cardPools[slot]&&!draft().dirty;
      $('title').textContent='编辑卡组';
      $('tip').textContent='点击卡片加入或移除。角色专属卡仅在对应角色出战时出现。';
      status(missing>0?'再选 '+missing+' 张即可保存。':draft().dirty?'修改尚未保存。':'可保存至本地或直接开局。');
    } else {
      $('title').textContent=preview.name+'　/　'+count+' 张';
      $('tip').textContent=preview.tip;
      $('copy').textContent=preview.slot===undefined?'复制到自定义':'编辑此卡组';
      status('当前使用「'+P.active().name+'」 · 仅限常规模式，选择免费。');
    }
    $('save').disabled=$('play').disabled=missing>0;
    $('apply').disabled=missing>0||(!editing()&&preview.key===P.active().key);
    filter();
  }
  function filter(){
    const ids=selected(),grade=$('grade').value,theme=$('theme').value;
    const words=$('search').value.toLowerCase().trim().split(/\s+/);
    const mode=editing()?$('mode').value:'in';
    visible=[];
    let included=0;
    for(const row of rows){
      const u=row.item, picked=ids.has(u.id), el=cards.get(u.id);
      el.hidden=!!((grade&&grade!==u.rarity)||(mode==='in'&&!picked)||(mode==='out'&&picked)||
        (theme&&(theme==='base'?!!u.event:!row.tags.includes(theme)))||!words.every(w=>row.search.includes(w)));
      if(el.hidden)continue;
      visible.push(u.id);
      if(picked)included++;
      el.disabled=!editing();
      if(editing())el.setAttribute('aria-pressed',String(picked));
      else el.removeAttribute('aria-pressed');
    }
    $('result').textContent='显示 '+visible.length+' 张'+(editing()?'　·　其中已选 '+included+' 张':'');
    $('include').disabled=visible.length===included;
    $('exclude').disabled=!included;
    $('empty').hidden=visible.length>0;
  }
  function resetFilters(){
    for(const id of ['grade','search','theme','mode'])$(id).value='';
    $('grid').scrollTop=0;
  }
  function modify(next){
    const d=draft();
    d.history.push(d.ids);
    if(d.history.length>150)d.history.shift();
    d.ids=next;
    d.dirty=true;
    display();
  }
  function persist(action){
    if(editing()){
      const d=draft();
      const saved=P.saveCustom(slot,d.name,[...d.ids]);
      if(!saved)return;
      preview=saved;
      d.dirty=false;
      d.name=saved.name;
      useSlot(slot);
    }
    if(action!=='save'&&!P.select(preview.key))return;
    if(action==='play'){
      root.close();
      G.Input.clear();
      G.game.startRun($('hero').value);
      return;
    }
    if(!editing())browseList();
    display();
    status((action==='save'?'已保存':'已启用')+'「'+preview.name+'」'+(G.Save.storageOK?'':'，仅本次打开有效。'));
  }
  function mount(){
    ready=true;
    P.styles.forEach(s=>$('style').add(new Option(s.name,s.name)));
    rank.forEach(key=>$('grade').add(new Option(grades[key],key)));
    const tags=new Set(rows.flatMap(row=>row.tags));
    for(const tag of tags)$('theme').add(new Option(tag,tag));
    for(const {item:u,owner} of rows){
      const b=document.createElement('button');
      b.dataset.upgrade=u.id;
      b.className='dk-'+u.rarity;
      const title=document.createElement('b'),info=document.createElement('small'),text=document.createElement('span');
      title.textContent=u.name;
      info.textContent=grades[u.rarity]+' · '+(u.theme||'基础')+(u.charOnly?' · '+owner:'');
      text.textContent=u.desc;
      b.append(info,title,text);
      b.onclick=()=>{
        const next=new Set(draft().ids);
        if(!next.delete(u.id))next.add(u.id);
        modify(next);
      };
      cards.set(u.id,b);
      $('grid').append(b);
    }
    const empty=document.createElement('p');
    empty.id='mix-empty';empty.textContent='没有符合条件的卡牌，试试重置筛选。';
    $('grid').append(empty);
    for(const b of $('tabs').children)b.onclick=()=>switchTo(b.dataset.view);
    $('style').onchange=()=>{
      browseList();
      $('list').scrollTop=0;
      if($('style').value)choose(P.presets.find(d=>d.theme===$('style').value));
    };
    $('roll').onclick=()=>{
      const choices=P.presets.filter(d=>d!==preview&&(!$('style').value||d.theme===$('style').value));
      choose(choices[Math.floor(Math.random()*choices.length)]);
    };
    $('new').onclick=()=>create(false);
    $('copy').onclick=()=>{
      if(preview.slot===undefined)create(true);
      else {slot=preview.slot;switchTo('edit');}
    };
    $('slot').onchange=()=>{useSlot(Number($('slot').value));display();};
    $('name').oninput=()=>{
      cancelDelete();
      draft().name=$('name').value;
      draft().dirty=true;
      $('delete').hidden=false;
      status('修改尚未保存。');
    };
    $('delete').onclick=()=>{
      if(!confirmDelete){
        confirmDelete=true;
        $('delete').textContent='再次点击确认删除';
        status('将清除第 '+(slot+1)+' 位的卡组和草稿，点击其他操作取消。');
        return;
      }
      if(save.activePool===save.cardPools[slot]?.key)save.activePool=P.all.key;
      if(preview.slot===slot)preview=P.active();
      save.cardPools[slot]=drafts[slot]=null;
      G.Save.save();
      useSlot(slot);
      display();
      status('已释放第 '+(slot+1)+' 个保存位。');
    };
    root.addEventListener('click',e=>{
      if(confirmDelete&&e.target!==$('delete')){
        cancelDelete();
        status('已取消删除。');
      }
    },true);
    $('fill').onclick=()=>modify(P.fill(draft().ids));
    $('random').onclick=()=>modify(P.fill([]));
    $('clear').onclick=()=>modify(new Set());
    $('undo').onclick=()=>{draft().ids=draft().history.pop();draft().dirty=true;display();};
    $('include').onclick=()=>modify(new Set([...draft().ids,...visible]));
    $('exclude').onclick=()=>{
      const next=new Set(draft().ids);
      for(const id of visible)next.delete(id);
      modify(next);
    };
    $('reset').onclick=()=>{resetFilters();filter();};
    for(const id of ['grade','search','theme','mode'])$(id).oninput=()=>{filter();$('grid').scrollTop=0;};
    for(const action of ['save','apply','play'])$(action).onclick=()=>persist(action);
  }
  function open(){
    if(!ready)mount();
    if(save!==G.Save.data){drafts=[];slot=0;}
    save=G.Save.data;
    preview=P.active();
    if(preview.slot!==undefined)slot=preview.slot;
    $('hero').value=G.game.lastChar;
    $('style').value='';
    switchTo('browse');
    requestAnimationFrame(()=>{
      if(root.open&&view==='browse')root.querySelector('[data-key="'+preview.key+'"]')?.scrollIntoView({block:'nearest'});
    });
  }
  G.PoolUI={open};
})();
