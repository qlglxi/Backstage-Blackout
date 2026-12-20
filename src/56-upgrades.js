// 图鉴只读取数值表。游戏内和单文件版共用筛选、排版与说明。
(function () {
  'use strict';
  const G = window.G;
  const root = document.getElementById('upgrades');
  const rarity = { common: '普通', rare: '稀有', epic: '史诗', legendary: '传说', meta: '永久', shop: '中场' };
  const grades = ['common','rare','epic','legendary'];
  const characters = { anon: '爱音', sakiko: '祥子' };
  const sections = [
    ['升级卡', G.UPGRADES, '每第 5 次升级选卡，若当前卡池仍有可选的未持有传说卡，必出现一张。租借卡计入本局持有。'],
    ['永久强化', G.META, '在主菜单商店购买，下一局常规模式生效。标价为首级价格和每级涨价。'],
    ['中场补给', G.SHOP.items, '每次中场随机上架 4 种，每种当次限购 1 次，效果仅限本局。']
  ];
  const themes = [
    ['演出技', 'clickTrack stageMix extraBar handoff soundCheck guitarEdge keysHold closingChord slideEncore'],
    ['换人', 'duet swapTempo swapWard encorePlus handoff spareShield'],
    ['滑步', 'slideTempo slideWard slideEncore'],
    ['伤害', 'dmg crit critdmg berserk execute laststand groove critblast chain deathblast armourBeat headline shieldForte m_dmg amp headliner'],
    ['普攻', 'atkspd range arc knock multi pierce overtone resonanceBox rageblade tempo echo'],
    ['技能', 'cdr spinmaster stormplus encore echoCast soundDamp m_cd'],
    ['护盾', 'harmony shieldBurst shieldForte wall swapWard slideWard soundCheck shield spareShield'],
    ['生存', 'hp regen lifesteal dr heal revive dodge clap speed m_hp m_revive m_speed patch pizza band'],
    ['定时', 'aura pulse drone harmony ensemble resonance echoCast'],
    ['异常状态', 'rest burn slowamp stun thermal ignite spread detonate soundDamp keysHold'],
    ['成长', 'magnet coin doublexp setlist stageGift m_xp m_coin m_lv ep']
  ];
  const rows = sections.flatMap(([section, items], type) => items.map((item, index) => {
    const grade = item.rarity || (type === 1 ? 'meta' : 'shop');
    const owner = characters[item.char] || '通用';
    const tags = themes.filter(t => t[1].split(' ').includes(item.id)).map(t => t[0]);
    if (item.event) {
      tags.push(item.theme);
      if (item.mode === 'normal') tags.push('常规限定');
      else if (item.mode === 'crowd' || item.event === 'kill' || item.event === 'orb') tags.push('连战除外');
    }
    const code = ['C','P','S'][type] + String(index + 1).padStart(2,'0');
    const search = [section, code, rarity[grade], item.name, item.desc, owner, ...tags].join(' ').toLowerCase();
    return { item, type, grade, owner, tags, search, index };
  }));
  const standalone = !!root && root.tagName === 'MAIN';
  let ready = false;
  function mount() {
    ready = true;
    // 爬塔脚本在图鉴之后加载，首次打开时加入单独页签。经典卡池仍使用原始升级表。
    if(G.Tower){
      sections.push(["爬塔专属",G.Tower.extras,"仅在星石之塔出现。两位出战队员的专属卡都可抽取。"]);
      G.Tower.extras.forEach((item,index)=>{
        const ch=G.CHARS[item.star],owner=ch.short,tags=["爬塔"];
        rows.push({item,index,grade:item.rarity,owner,tags,type:3,search:[ch.name,owner,item.name,item.desc,"爬塔","T"+String(index+1).padStart(2,"0")].join(" ").toLowerCase()});
      });
    }
    root.innerHTML = `
      <header>
        <div class="ug-title"><div><small>BACKSTAGE BLACKOUT</small><h1 id="guide-title">强化图鉴</h1></div>
        <div class="ug-eq" aria-hidden="true"></div>
        <button type="button" class="ug-close">${standalone ? '打印图鉴' : '返回游戏　Esc'}</button></div>
        <nav aria-label="强化来源"></nav>
        <div class="ug-tools">
          <input type="search" placeholder="搜索名称、效果，如 护盾、暴击" aria-label="搜索强化" autocomplete="off">
          <select aria-label="效果分类"><option value="">所有效果</option></select>
          <select aria-label="稀有度"><option value="">所有稀有度</option></select>
          <select aria-label="角色"><option value="">所有角色</option><option>通用</option><option>爱音专属</option><option>祥子专属</option></select>
          <button type="button" class="ug-reset">重置</button>
        </div>
        <div class="ug-count" role="status"></div>
      </header>
      <div class="ug-body"></div>`;
    const $ = selector => root.querySelector(selector);
    const nav = $('nav'), input = $('input'), body = $('.ug-body');
    const [theme, grade, owner] = root.querySelectorAll('select');
    if(G.Tower)for(const f of G.Tower.floors)owner.add(new Option(G.CHARS[f.id].short+"专属"));
    const bars = [16,26,36,20,42,58,24,15,34,46,26,12,23,39,58,70,43,22,33,48,29,13,25,44,27,14,21,35,23,10];
    $('.ug-eq').innerHTML = bars.map(h => '<i style="height:' + h + 'px"></i>').join('');
    const categories = new Set(themes.map(t => t[0]));
    for (const item of G.UPGRADES) if (item.theme) categories.add(item.theme);
    theme.add(new Option('新机制 · ' + G.UPGRADES.filter(u => u.event).length,'new'));
    theme.add(new Option('基础卡 · ' + G.UPGRADES.filter(u => !u.event).length,'base'));
    if (!standalone) theme.add(new Option('本局已选','owned'));
    categories.forEach(t => theme.add(new Option(t, t)));
    grades.forEach(key => {
      grade.add(new Option(rarity[key] + ' · ' + rows.filter(r => r.grade === key).length, key));
    });
    let tab = -1;
    const tabs = [['全部', rows], ...sections];
    tabs.forEach(([title, items], i) => {
      const button = document.createElement('button');
      button.innerHTML = title + ' <b>' + items.length + '</b>';
      button.onclick = () => {
        tab = i - 1;
        if (tab > 0) grade.value = owner.value = theme.value = '';
        render();
      };
      nav.append(button);
    });
    function render() {
      Array.from(nav.children).forEach((b, i) => b.setAttribute('aria-pressed', String(i === tab + 1)));
      owner.disabled = grade.disabled = tab === 1 || tab === 2;
      const words = input.value.toLowerCase().trim().split(/\s+/);
      const matches = row => {
        const t = theme.value;
        if (t === 'new') return !!row.item.event;
        if (t === 'base') return row.type === 0 && !row.item.event;
        if (t === 'owned') return G.game.screen === 'play' && (row.type === 0 || row.type === 3) && G.game.run.upgradeStacks[row.item.id];
        if (t === '滑步' && row.item.theme === '精准滑步') return true;
        if (t === '定时' && row.item.theme === '节拍') return true;
        return !t || row.tags.includes(t) || row.item.desc.includes(t);
      };
      const list = rows.filter(r => (tab < 0 || tab === r.type) &&
        matches(r) && (!grade.value || grade.value === r.grade) &&
        (!owner.value || ((r.type === 0 || r.type === 3) && owner.value.startsWith(r.owner))) && words.every(w => r.search.includes(w)));
      const counts = grades.map(g => rarity[g] + ' ' + list.filter(r => r.grade === g).length);
      $('.ug-count').textContent = '显示 ' + list.length + ' / ' + tabs[tab + 1][1].length + ' 项' +
        (tab <= 0 || tab===3 ? '　·　卡片　' + counts.join('　') : '');
      body.replaceChildren();
      if (!list.length) body.innerHTML = '<p class="ug-empty">没有符合条件的强化。换个关键词或点击重置。</p>';
      sections.forEach(([title, , tip], type) => {
        const entries = list.filter(r => r.type === type);
        if (!entries.length) return;
        const section = document.createElement('section');
        section.innerHTML = '<h2>' + title + ' <b>' + entries.length + '</b></h2><p>' + tip + '</p><div class="ug-grid"></div>';
        const grid = section.lastElementChild;
        for (const { item: u, index, owner: who, grade: key, tags } of entries) {
          const card = document.createElement('article');
          card.className = 'ug-' + key;
          const prefix = ['C','P','S','T'][type] + String(index + 1).padStart(2,'0');
          const cost = type === 1 ? u.cost + ' 金币起 · 每级涨 ' + u.costStep : type === 2 ? u.price + ' 金币' : '';
          const cap = type === 2 ? '限购 1 次' : type === 1 ? '上限 ' + u.max + ' 级' :
            u.event ? '单次解锁' : u.id === 'heal' ? '即时生效' : u.max ? '上限 ' + u.max + ' 层' : '不限层数';
          const rank = type === 1 && G.Save ? G.Save.levelOf(u.id) :
            (type === 0 || type === 3) && G.game && G.game.screen === 'play' ? G.game.run.upgradeStacks[u.id] : 0;
          const badges = [who === '通用' ? '' : who + '专属', ...tags, cost].filter(Boolean);
          card.innerHTML = `<div class="ug-head"><code>${prefix}</code><h3>${u.name}</h3><strong>${rarity[key]}</strong></div>
            <p>${u.desc.replace(/^【(爱音|祥子)】/, '')}</p>
            <footer><span>${badges.join(' · ')}</span><span>${rank && u.id !== 'heal' ? '已持有 ' + rank + ' / ' : ''}${cap}</span></footer>`;
          grid.append(card);
        }
        body.append(section);
      });
      root.scrollTop = 0;
    }
    input.oninput = render;
    theme.onchange = grade.onchange = owner.onchange = render;
    $('.ug-reset').onclick = () => { input.value = theme.value = grade.value = owner.value = ''; tab = -1; render(); };
    $('.ug-close').onclick = () => standalone ? window.print() : root.close();
    if (!standalone) root.addEventListener('close', () => G.Input.clear());
    G.Guide.refresh = render;
  }

  G.Guide = {
    upgrades: rows.filter(row=>row.type===0),
    isOpen: () => !!(root && root.open),
    open: function () {
      if (!root) return;
      if (!ready) mount();
      if (!standalone) {
        G.Input.clear();
        root.showModal();
      }
      G.Guide.refresh();
    }
  };
  if (standalone) G.Guide.open();
})();

