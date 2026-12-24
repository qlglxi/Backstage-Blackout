// 两个页签共用只读快照，关闭时沿用原来的战斗、暂停或选卡状态。
(function(){
  'use strict';
  const G=window.G,root=document.getElementById('run-info');
  const grades={common:['普通',G.C.purple],rare:['稀有',G.C.blue],epic:['史诗',G.C.gold],legendary:['传说','#ff9563']};
  const fmt=(n,d=1)=>Number(n.toFixed(d)).toString();
  const pct=n=>fmt(n*100)+'%';
  const sec=n=>fmt(n,2)+' 秒';
  const boost=n=>(n>=0?'+':'')+pct(n);
  const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  let current,tab,member,filter;
  function mealText(r){
    const meal=r.tower?.meal;
    if(!meal)return '';
    const dish=G.Residence.dishes.find(([name])=>name===meal);
    return dish?meal+' · '+dish[1]:meal;
  }
  function inventory(r){
    const list=[], {inherited,gift,shop}=r.cardSources;
    for(const [id,n] of Object.entries(r.upgradeStacks)){
      const u=G.Tower.byId.get(id);
      if(!u||!n)continue;
      const rent=r.rental?.ids.includes(id)?1:0,keep=inherited[id]||0,extra=gift[id]||0;
      const source=[['自选',n-rent-keep-extra],['继承',keep],['租借',rent],['赠送',extra]]
        .filter(([,count])=>count>0).map(([label,count])=>label+(count===n?'':' ×'+count)).join(' · ');
      list.push({u,n,source,owner:u.star||u.char,instant:id==='heal'});
    }
    const supplies=G.SHOP.items.filter(u=>shop[u.id]).map(u=>({u,n:shop[u.id]}));
    return {list,supplies,meal:mealText(r)};
  }
  function attributes(r,ch){
    const s=r.stats;
    const speed=ch.speed*s.speedMul*G.Riffs.factor(r,'speed',true)*(r.musicScene?.grade.moveSpeed||1);
    const crit=s.crit+ch.crit-r.char().crit;
    const interval=r.attackInterval(ch,true);
    return [
      ['攻击力',fmt(ch.dmg*s.dmgMul),s.dmgMul>1],
      ['普攻间隔',sec(interval),interval<ch.cd],
      ['暴击率',pct(Math.min(1,crit)),crit>ch.crit+1e-6],
      ['暴击伤害',pct(s.critMul),s.critMul>1.8],
      ['技能伤害',boost(s.skillDmgMul-1),s.skillDmgMul>1],
      ['首领增伤',boost(s.bossDmg),s.bossDmg>0],
      ['移动速度',fmt(speed),speed>ch.speed],
      ['伤害减免',pct(1-s.dmgTakenMul),s.dmgTakenMul<1],
      ['闪避率',pct(s.dodge),s.dodge>0],
      ['每秒回血',fmt(s.regen),s.regen>0],
      ['滑步冷却',sec(2.2*(s.slideCdMul||1)),s.slideCdMul<1],
      ['换人冷却',sec(6*s.swapCdMul),s.swapCdMul<1]
    ];
  }
  function roster(r){
    const party=r.tower?.team||[r.charId,r.other().id];
    return party.map(id=>`<button data-member="${id}" aria-pressed="${member===id}">${G.CHARS[id].short}<small>${id===r.charId?'在场':'替补'}</small></button>`).join('');
  }
  function stats(r){
    const c=G.CHARS[member],s=r.stats,t=r.tower,sup=t?.support;
    const alt=t?.weapons?.includes(member),weapon=t?(alt?G.Armory.alt(c):G.Armory.primary(c)):null;
    const skill=(key,name,value)=>`<div><kbd>${key}</kbd><b>${name}</b><span>${value}</span></div>`;
    const hp=Math.ceil(r.hp),max=Math.ceil(s.hpMax);
    const metrics=attributes(r,c).map(([name,value,up])=>`<div><dt>${name}</dt><dd class="${up?'ri-up':''}">${value}</dd></div>`).join('');
    return `<div class="ri-stats">
      <aside>
        <nav aria-label="查看队员">${roster(r)}</nav>
        <div class="ri-stage">
          <div class="ri-orbit"></div><span aria-hidden="true">✦</span>
          ${c.look?`<img alt="" src="${esc(c.look.file)}">`:'<canvas width="192" height="192"></canvas>'}
        </div>
        <h2>${c.name}</h2><p>${weapon?.name||c.weaponName}</p>
        <div class="ri-vitals">
          <div><b>队伍生命</b><strong>${hp} / ${max}</strong></div>
          <div class="ri-bar"><i style="width:${G.clamp(r.hp/s.hpMax*100,0,100)}%"></i></div>
          <div><span>护盾　<b>${fmt(r.shield)}</b></span><span>复活　<b>${r.revivesLeft} 次</b></span></div>
        </div>
      </aside>
      <section>
        <h3>战斗属性<small><i></i>已提升</small></h3>
        <dl>${metrics}</dl>
        <p class="ri-note">攻击力含常驻加成。连击、暴击与命中效果另算。</p>
        <h3>演出技能<small>冷却时长</small></h3>
        <div class="ri-skills">
          ${skill('Q',c.skill.name,sec(c.skill.cd*s.cdSkillMul))}
          ${skill('E',c.stageSkill.name,sec(c.stageSkill.cd*s.stageCdMul))}
          ${r.musicScene?skill('R',G.Finale.name(c.id),'能量 '+Math.floor(r.musicScene.energy||0)+'%'):''}
          ${sup?skill('T',G.CHARS[sup.id].short+' · '+sup.kit.name,sec(sup.kit.cd)):''}
        </div>
        ${t?.meal?`<p class="ri-meal">餐食加成　${esc(mealText(r))}</p>`:''}
      </section>
    </div>`;
  }
  function cards(inv){
    const {list,supplies,meal}=inv;
    const active=list.filter(row=>!row.instant);
    const filters=[['all','全部'],['shared','通用'],['special','角色专属'],['max','已满层']];
    const visible=list.filter(({u,n,owner})=>filter==='all'||(filter==='shared'&&!owner)||(filter==='special'&&owner)||(filter==='max'&&u.max>0&&n>=u.max));
    const each=({u,n,owner,source,instant})=>{
      const [grade,color]=grades[u.rarity]||grades.common;
      const full=u.max>0&&n>=u.max;
      const cap=instant?'已使用 ×'+n:full?'满层 '+n+'/'+u.max:u.max?n+' / '+u.max+' 层':n+' 层';
      return `<article style="--grade:${color}">
        <canvas aria-hidden="true" data-icon="${esc(u.id)}" width="80" height="80"></canvas>
        <div><h4>${esc(u.name)}<strong>${cap}</strong></h4>
        <small>${grade} · ${owner?G.CHARS[owner].short+'专属':'通用'}　/　${source}</small></div>
        <p>${esc(u.desc.replace(/^【(爱音|祥子)】/,''))}</p>
      </article>`;
    };
    return `<div class="ri-cards">
      <div class="ri-overview"><strong>${active.length} 种　${active.reduce((sum,o)=>sum+o.n,0)} 层</strong><small>按单层展示效果，已使用的补给不计层数</small></div>
      <nav aria-label="筛选本局强化">${filters.map(([id,name])=>`<button aria-pressed="${filter===id}" data-filter="${id}">${name}</button>`).join('')}</nav>
      ${visible.length?`<div class="ri-grid">${visible.map(each).join('')}</div>`:
        `<p class="ri-empty">✦<br>${list.length?'没有符合条件的强化':'本局还没选过强化。升级选卡后，效果会记在这里。'}</p>`}
      ${(supplies.length||meal)&&filter==='all'?`<h3>本局补给</h3>${meal?`<p class="ri-meal">餐食加成　${esc(meal)}</p>`:''}
        ${supplies.map(({u,n})=>`<p class="ri-supply"><b>${u.name} ×${n}</b>　${u.desc}</p>`).join('')}`:''}
    </div>`;
  }
  function render(focus){
    const r=current,t=r.tower,inv=inventory(r);
    const place=t?(t.floor.i+1)+'F　'+t.floor.title:r.practice?'首领练习':r.relay?'首领连战':r.encore?'返场演出':'常规演出';
    root.style.setProperty('--tone',G.CHARS[tab==='stats'?member:r.charId].color);
    root.innerHTML=`<header><div><small>${place}　/　${r.wave?'第 '+r.wave+' 波':'准备中'}　·　Lv.${r.level}</small>
      <h1 id="ri-title">本局记录</h1></div>
      <nav aria-label="本局记录"><button data-tab="stats" aria-pressed="${tab==='stats'}">角色属性 <kbd>I</kbd></button><button data-tab="cards" aria-pressed="${tab==='cards'}">本局强化 <kbd>K</kbd></button></nav>
      <button data-close aria-label="关闭本局记录">×</button></header>
      <main>${tab==='stats'?stats(r):cards(inv)}</main>`;
    const cv=root.querySelector('.ri-stage canvas');
    if(cv)G.Sprites.draw(cv.getContext('2d'),member,96,184,1,0,{size:176});
    root.querySelectorAll('[data-icon]').forEach(el=>{
      const u=G.Tower.byId.get(el.dataset.icon),color=grades[u.rarity]?.[1]||G.C.purple;
      G.UI.drawCardIcon(el.getContext('2d'),u,40,40,color);
    });
    if(focus)root.querySelector(focus)?.focus({preventScroll:true});
  }
  function open(page='stats'){
    const game=G.game;
    if(!root||game.screen!=='play'||!game.run||game.run.phase==='dead'||root.open)return;
    current=game.run;tab=page;member=current.charId;filter='all';
    G.Input.clear();
    G.Music.frame(current,0,true);
    render();
    root.showModal();
    root.querySelector('[data-tab][aria-pressed=true]').focus({preventScroll:true});
  }
  if(root){
    root.onclick=e=>{
      const b=e.target.closest('button');
      if(!b)return;
      if(b.hasAttribute('data-close'))return root.close();
      const d=b.dataset;
      if(d.tab)tab=d.tab;
      if(d.member)member=d.member;
      if(d.filter)filter=d.filter;
      render(d.tab?'[data-tab][aria-pressed=true]':d.member?'[data-member][aria-pressed=true]':'[data-filter][aria-pressed=true]');
    };
    root.onkeydown=e=>{
      if(e.altKey||e.ctrlKey||e.metaKey||!['KeyI','KeyK'].includes(e.code))return;
      e.preventDefault();e.stopPropagation();
      if(e.repeat)return;
      const next=e.code==='KeyI'?'stats':'cards';
      if(next===tab)return root.close();
      tab=next;render('[data-tab][aria-pressed=true]');
    };
    root.onclose=()=>{if(!root.open){G.Input.clear();current=null;}};
  }
  G.RunInfo={open,isOpen:()=>!!root?.open,attributes,inventory};
})();
