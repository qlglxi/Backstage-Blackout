// 常规模式的升级卡池。租借卡独立结算，不改变选定的升级范围。
(function () {
  'use strict';
  const G = window.G;
  const min = 100, slots = 5;
  const cards = G.UPGRADES;
  const byId = new Map(cards.map(u => [u.id,u]));
  const all = {key:'all',name:'全卡池',ids:[...byId.keys()],tip:'使用所有强化，保留完整的抽卡范围。'};
  const styles = [
    ['速弹','attack hit','atkspd crit critdmg armourBeat','constellation','用连续普攻触发命中特效'],
    ['滑步','slide perfect','slideTempo slideWard slideEncore speed','meteor','贴近攻击时机滑步，借无敌窗口反击'],
    ['巡演','stage skill','stageMix extraBar clickTrack handoff','poly','轮流释放演出技和角色技能'],
    ['守护','guard hurt','shieldBurst shieldForte harmony dr','aegis','用护盾吸收伤害，转守为攻'],
    ['接力','swap skill','swapTempo swapWard duet handoff','relayStar','换人接续技能，缩短演出空档'],
    ['爆音','hit kill','ignite burn spread detonate','nova','点燃目标，用击倒引发连锁爆发'],
    ['节拍','beat attack','groove encore encorePlus resonance','crescendoMax','踩准节拍，用高频攻击累积优势'],
    ['拾音','orb coin shop','doublexp coin magnet stageGift','satellites','收集经验和金币，在中场放大收益'],
    ['清场','wave clear kill','deathblast execute pulse headline','prism','靠开场增益和击倒效果清理敌群'],
    ['回响','tick skill','echoCast drone cdr aura','stereo','用持续效果覆盖技能冷却期']
  ].map(([name,events,base,legend,tip]) => ({
    name,events:events.split(' '),core:[...base.split(' '),'live_'+legend],tip
  }));

  // 用固定种子洗牌，保证同一编号在重启和导入存档后仍对应同一套牌。
  function shuffle(items,random) {
    for(let i=items.length-1;i>0;i--){
      const j=Math.floor(random()*(i+1));
      [items[i],items[j]]=[items[j],items[i]];
    }
    return items;
  }
  function preset(main,sub,n) {
    let seed=n;
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const ids=new Set([...main.core,...sub.core,'dmg','hp','setlist']);
    function take(filter,count) {
      const available=cards.filter(u=>filter(u)&&!ids.has(u.id));
      for(const u of shuffle(available,random).slice(0,count)) ids.add(u.id);
    }
    const legendary=u=>u.rarity==='legendary';
    take(legendary,4-[...ids].filter(id=>legendary(byId.get(id))).length);
    take(u=>!u.event,28-[...ids].filter(id=>!byId.get(id).event).length);
    take(u=>!legendary(u)&&main.events.includes(u.event),32);
    take(u=>!legendary(u)&&sub.events.includes(u.event),18);
    take(u=>u.event&&!legendary(u),120-ids.size);
    return {key:'set'+n,number:String(n).padStart(3,'0'),name:main.name+' · '+(main===sub?'专场':sub.name),
      theme:main.name,tip:main.tip+'。'+(main===sub?'专注同一流派。':'副流派侧重'+sub.name+'。'),ids:[...ids]};
  }
  const presets=styles.flatMap((main,i)=>styles.map((sub,j)=>preset(main,sub,i*styles.length+j+1)));
  const library=new Map([all,...presets].map(d=>[d.key,d]));
  function validate(ids) {
    return Array.isArray(ids)&&ids.length>=min&&ids.length<=cards.length&&
      new Set(ids).size===ids.length&&ids.every(id=>byId.has(id));
  }
  function cleanName(name,slot) {
    const plain=typeof name==='string'?name.replace(/[\u0000-\u001f\u007f-\u009f]/g,'').trim():'';
    return Array.from(plain).slice(0,14).join('')||'自定义 '+(slot+1);
  }
  function custom(slot,name,ids) {
    return {key:'mine'+slot,slot,name:cleanName(name,slot),ids:ids.slice(),tip:'自定义卡组 · 仅从已选强化中抽取。'};
  }
  function find(key,save=G.Save.data) {
    return library.get(key)||save.cardPools.find(d=>d&&d.key===key);
  }
  function restore(raw,save) {
    if(Array.isArray(raw.cardPools)){
      save.cardPools=Array.from({length:slots},(_,slot)=>{
        const d=raw.cardPools[slot];
        return d&&validate(d.ids)?custom(slot,d.name,d.ids):null;
      });
    }
    save.activePool=find(raw.activePool,save)?.key||all.key;
  }
  function saveCustom(slot,name,ids) {
    if(!Number.isInteger(slot)||slot<0||slot>=slots||!validate(ids))return false;
    const deck=custom(slot,name,ids);
    G.Save.data.cardPools[slot]=deck;
    G.Save.save();
    return deck;
  }
  function select(key) {
    const deck=find(key);
    if(!deck)return false;
    G.Save.data.activePool=deck.key;
    G.Save.save();
    return true;
  }
  function fill(ids) {
    const result=new Set(ids);
    for(const id of shuffle(all.ids.filter(k=>!result.has(k)),Math.random)){
      if(result.size>=min)break;
      result.add(id);
    }
    return result;
  }
  const active=()=>find(G.Save.data.activePool)||all;
  G.Pools={min,slots,all,byId,presets,styles,validate,restore,saveCustom,select,active,find,fill};
})();
