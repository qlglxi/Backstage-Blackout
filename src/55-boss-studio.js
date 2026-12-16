/* 离线 Boss 名单、预览和出场编排。 */
(function () {
  'use strict';
  var G = window.G;
  var catalog = G.BossCatalog;
  var root = document.getElementById('boss-studio');
  var slots = [];
  var kits = [];
  var slot = 0;
  var selected = null;
  var controls;
  var roster = [];
  var cards = [];

  function element(tag, className, label) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (label) node.textContent = label;
    return node;
  }

  function chooseSlot(index) {
    slot = index;
    selected = catalog.lookup(slots[slot]);
    controls.status.textContent = '';
    renderSelection();
  }

  function saveLineup() {
    G.Save.data.bossLooks = slots.slice();
    G.Save.data.bossKits = kits.slice();
    G.Save.save();
    controls.status.textContent = G.Save.storageOK ? '出场位已保存' : '出场位已更新，本次打开有效';
    renderSelection();
  }

  function waveLabel(index) {
    return '第 ' + ((index + 1) * G.WAVES.bossEvery) + ' 波';
  }

  function renderSelection() {
    var base = G.ENEMIES[catalog.kit(slot, kits[slot])];
    var appearance = selected || catalog.defaultLook(base.id);
    roster.forEach(function (entry, index) {
      var look = catalog.lookup(slots[index]);
      var style = G.ENEMIES[catalog.kit(index, kits[index])];
      entry.button.setAttribute('aria-pressed', String(index === slot));
      entry.name.textContent = look ? look.name : style.name;
      entry.style.textContent = look ? style.name + ' · 战斗类型' : (kits[index] ? '招式已自选' : '默认出场');
    });
    cards.forEach(function (entry) {
      entry.button.setAttribute('aria-pressed', String(!!selected && entry.id === selected.id));
    });
    controls.previewName.textContent = selected ? selected.name : base.name;
    controls.previewStyle.textContent = base.name + ' · 战斗类型';
    controls.previewTip.textContent = catalog.tactic(base.id);
    controls.image.hidden = !appearance;
    controls.defaultArt.hidden = !!appearance;
    if (appearance) {
      controls.image.src = appearance.file;
      controls.image.alt = appearance.name + ' 的像素立绘';
      G.Sprites.preloadBoss(appearance);
    } else {
      var ctx = controls.defaultArt.getContext('2d');
      ctx.clearRect(0, 0, 128, 128);
      ctx.imageSmoothingEnabled = false;
      G.Sprites.draw(ctx, base.sprite, 64, 117, 1, 0, { size: 105 });
    }
    controls.assign.textContent = '安排到' + waveLabel(slot);
    controls.assign.disabled = !selected || slots[slot] === selected.id;
    controls.restore.disabled = slots[slot] === null && kits[slot] === null;
    var defaultId = G.WAVES.bossPool[slot];
    controls.defaultKit.textContent = '默认 · ' + G.ENEMIES[defaultId].name;
    Array.from(controls.kit.options).forEach(function (option) { option.hidden = option.value === defaultId; });
    controls.kit.value = kits[slot] || '';
    var mirrored = selected && ((selected.id === 'chihaya-anon' && controls.player.value === 'anon') ||
      (selected.id === 'togawa-sakiko' && controls.player.value === 'sakiko'));
    controls.practice.textContent = mirrored ? '试打（另一位主角出战）' : '试打当前预览';
  }

  function renderCards() {
    var query = controls.search.value.trim().toLowerCase();
    var band = controls.band.value;
    var filtered = catalog.characters.filter(function (entry) {
      return (!band || band === entry.band) &&
        (!query || (entry.name + ' ' + entry.band + ' ' + entry.id).toLowerCase().indexOf(query) >= 0);
    });
    controls.cards.textContent = '';
    controls.count.textContent = filtered.length ? '显示 ' + filtered.length + ' 位候选角色' : '没有匹配的角色';
    cards = filtered.map(function (entry) {
      var button = element('button', 'boss-card');
      button.type = 'button';
      var image = element('img');
      image.src = entry.file;
      image.alt = '';
      image.loading = 'lazy';
      button.appendChild(image);
      button.appendChild(element('span', '', entry.name));
      button.appendChild(element('small', '', entry.band));
      button.setAttribute('aria-pressed', String(!!selected && entry.id === selected.id));
      button.addEventListener('click', function () {
        selected = entry;
        controls.status.textContent = '';
        renderSelection();
      });
      controls.cards.appendChild(button);
      return { button: button, id: entry.id };
    });
  }

  function setup() {
    controls = {};
    ['search', 'band', 'cards', 'count', 'assign', 'restore', 'practice', 'player', 'relay', 'encounters', 'kit'].forEach(function (key) {
      controls[key] = document.getElementById('boss-' + key);
    });
    controls.image = document.getElementById('boss-art-image');
    controls.defaultArt = document.getElementById('boss-art-default');
    controls.previewName = document.getElementById('boss-preview-name');
    controls.previewStyle = document.getElementById('boss-preview-style');
    controls.previewTip = document.getElementById('boss-preview-tip');
    controls.status = document.getElementById('boss-save-state');
    controls.defaultKit = element('option');
    controls.defaultKit.value = '';
    controls.kit.appendChild(controls.defaultKit);
    G.WAVES.bossKits.forEach(function (id) {
      var option = element('option', '', G.ENEMIES[id].name);
      option.value = id;
      controls.kit.appendChild(option);
    });
    controls.kit.addEventListener('change', function () {
      var kit = controls.kit.value;
      kits[slot] = kit && kit !== G.WAVES.bossPool[slot] ? kit : null;
      saveLineup();
    });
    var container = document.getElementById('boss-slots');
    roster = G.WAVES.bossPool.map(function (_, index) {
      var button = element('button', 'boss-slot');
      button.type = 'button';
      button.appendChild(element('span', 'boss-slot-wave', waveLabel(index)));
      var name = element('strong');
      var style = element('small');
      button.appendChild(name);
      button.appendChild(style);
      button.addEventListener('click', function () { chooseSlot(index); });
      container.appendChild(button);
      return { button: button, name: name, style: style };
    });
    var bands = Object.create(null);
    catalog.characters.forEach(function (entry) {
      if (bands[entry.band]) return;
      bands[entry.band] = true;
      controls.band.appendChild(element('option', '', entry.band));
    });
    controls.band.addEventListener('change', renderCards);
    controls.player.value = G.game.lastChar;
    controls.player.addEventListener('change', renderSelection);
    controls.search.addEventListener('input', renderCards);
    controls.assign.addEventListener('click', function () {
      if (selected) { slots[slot] = selected.id; saveLineup(); }
    });
    controls.restore.addEventListener('click', function () {
      selected = null;
      slots[slot] = kits[slot] = null;
      saveLineup();
    });
    controls.practice.addEventListener('click', function () { G.game.startPractice(slot, selected && selected.id, controls.player.value, kits[slot]); });
    controls.relay.addEventListener('click', function () { G.game.startRelay(controls.player.value, slots, kits); });
    Object.keys(G.WAVES.bossEncounters).forEach(function (wave) {
      var encounter = G.WAVES.bossEncounters[wave];
      var candidate = catalog.lookup(encounter.look);
      var waveText = '第 ' + wave + ' 波';
      var button = element('button', 'boss-slot boss-encounter');
      button.type = 'button';
      button.id = 'boss-' + encounter.kit;
      button.setAttribute('aria-label', '试打' + waveText + ' · ' + candidate.name);
      button.appendChild(element('span', 'boss-slot-wave', waveText));
      button.appendChild(element('strong', '', candidate.name));
      button.addEventListener('click', function () {
        G.game.startPractice(0, encounter.look, controls.player.value, encounter.kit, Number(wave));
      });
      controls.encounters.appendChild(button);
    });
    document.getElementById('boss-studio-close').addEventListener('click', close);
    root.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        close();
      }
    });
  }

  function close() {
    if (!root || root.hidden) return;
    root.hidden = true;
    G.Input.clear();
    document.getElementById('game').focus();
  }

  G.BossStudio = {
    isOpen: function () { return !!root && !root.hidden; },
    open: function () {
      if (!root) return;
      if (!controls) setup();
      slots = catalog.slots(G.Save.data.bossLooks);
      kits = catalog.kits(G.Save.data.bossKits);
      root.hidden = false;
      G.Input.clear();
      root.scrollTop = 0;
      chooseSlot(slot);
      renderCards();
      controls.search.focus({ preventScroll: true });
    },
    close: close
  };
})();
