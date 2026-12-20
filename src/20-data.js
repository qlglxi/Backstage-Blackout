/* =============================================================================
 * 20-data.js —— 数值表（想改手感就改这里，不用碰逻辑）
 *   角色 / 敌人 / 波次曲线 / 升级卡 / 局内商店 / 局外永久强化
 * ========================================================================== */
(function () {
  var G = window.G;
  if (!G) throw new Error('20-data.js 必须在 00-core.js 之后加载');

  var C = G.C;

  /* ------------------------------------------------------------------ 角色 */

  var CHARS = {
    anon: {
      id: 'anon',
      name: '千早爱音',
      short: '爱音',
      title: '吉他手 · 近战',
      color: C.anon,
      weaponName: '吉他三连奏',
      desc: '横扫、回扫、重奏。第三击伤害提高 35%，范围扩大 20%，击退增强 25%。',
      // 基础属性（2026-10-09 加强：主人反馈"爱音有点太弱"。
      //   单目标 DPS 26/0.5=52 → 34/0.40=85；血量 130→158；扇形 150°→170°；
      //   击退与暴击同步上调。她依然是"必须贴脸"的角色，只是贴脸真的值了。
      //   2026-10-13 再加强：主人说爱音还是弱、而且血条根本不掉。
      //   血条那条是真 bug（病根写在 30-entities.js 末尾）：扣血与血条读的是两份变量，
      //   她名义 158 血、实际一直按 100 血在算 —— 修好后才是真的 158。
      //   在"真拿到 158"的基础上，主人要的"再强一点"落在这里：158 → 172；
      //   近战半径 74 → 80，贴脸更容易够到怪。伤害与攻速曲线不动。）
      hpMax: 172,
      speed: 162,
      r: 8,
      dmg: 34,
      cd: 0.40,
      range: 80,          // 弧线攻击半径
      arc: 170 * Math.PI / 180,
      knock: 320,
      crit: 0.09,
      pierce: 0,
      // 技能
      skill: {
        id: 'spin',
        name: '吉他回旋斩',
        key: 'Q',
        cd: 8,
        dur: 0.66,
        dmgMul: 2.2,
        rangeMul: 1.85,
        knock: 500,
        radius: 96,       // 吸附半径：回旋时把保镖拉进来（2026-10-09 起真的生效了）
        tip: '先把身边的保镖拽过来，再原地转两圈全抡飞'
      },
      stageSkill: { name: '吉他三连切', cd: 12, range: 124, damage: 0.72, interval: 0.26, arc: Math.PI * 0.66,
        tip: '朝鼠标方向锁定扇区，打出三次切分重音。' },
      idle: '贴脸才是吉他手的浪漫！',
      lv3: '就让你听听，什么叫做「全力」！'
    },

    sakiko: {
      id: 'sakiko',
      name: '丰川祥子',
      short: '祥子',
      title: '键盘手 · 远程',
      color: C.sakiko,
      weaponName: '钢琴和弦',
      desc: '左右手交替弹奏，第三拍在两侧各补一枚 35% 伤害的泛音。音符可穿透。',
      // 血量和爱音基本拉平：近战有击退能推开，远程没有，
      // 实测 118 血会被一小群保镖围死，走位再好也没窗口。
      hpMax: 132,
      speed: 172,
      r: 8,
      dmg: 24,
      cd: 0.26,
      range: 430,         // 自动索敌与弹道射程
      arc: 0,
      knock: 0,
      crit: 0.08,
      pierce: 1,          // 可穿透 1 只
      bulletSpeed: 560,
      // 技能
      skill: {
        id: 'storm',
        name: '钢琴音符风暴',
        key: 'Q',
        cd: 12,
        dur: 0.48,
        dmgMul: 1.35,
        rangeMul: 1,
        radius: 8,
        tip: '朝四面八方同时弹出 12 个音符'
      },
      stageSkill: { name: '键盘回声阵', cd: 14, range: 79, placement: 166, damage: 0.93, interval: 0.38,
        tip: '在鼠标方向布置回声阵，在原处连响三次。' },
      idle: '别挡在我和舞台之间。',
      lv3: '这首曲子，请你们安静地听完。'
    }
  };

  var CHAR_ORDER = ['anon', 'sakiko'];

  /* ------------------------------------------------------------------ 敌人 */
  /* ai: 'chase' 直线追 | 'dash' 蓄力冲刺 | 'ranged' 远程发射脉冲 */

  var ENEMIES = {
    walker: {
      id: 'walker', name: '巡逻保镖', sprite: 'guard-patrol', size: 30,
      hp: 26, speed: 47, r: 8, dmg: 9, xp: 4, coin: 1,
      ai: 'chase', touch: 0.7, knockResist: 0, color: '#9fb5c7'
    },
    runner: {
      id: 'runner', name: '快步保镖', sprite: 'guard-runner', size: 30,
      hp: 22, speed: 88, r: 7, dmg: 7, xp: 5, coin: 1,
      ai: 'chase', touch: 0.6, knockResist: 0, color: '#7FC0D8'
    },
    brute: {
      id: 'brute', name: '重装保镖', sprite: 'guard-heavy', size: 42,
      hp: 120, speed: 38, r: 12, dmg: 18, xp: 13, coin: 4,
      ai: 'chase', touch: 0.9, knockResist: 0.55, color: '#B4AC93'
    },
    spitter: {
      id: 'spitter', name: '远程保镖', sprite: 'guard-ranged', size: 30,
      hp: 42, speed: 42, r: 8, dmg: 4, xp: 9, coin: 3,
      ai: 'ranged', touch: 0.5, knockResist: 0, color: '#FFB66C',
      shotCd: 2.4, shotRange: 300, shotSpeed: 220, shotDmg: 10
    },
    boss: {
      id: 'boss', name: '冲锋队长', sprite: 'guard-captain', size: 74,
      hp: 900, speed: 46, r: 22, dmg: 30, xp: 150, coin: 90,
      ai: 'dash', touch: 1.2, knockResist: 0.92, color: '#F2243C',
      dashCd: 4.2, dashSpeed: 330, dashDur: 0.55, dashRange: 250,
      ringCd: 3.6, ringCount: 10, ringSpeed: 150, ringDmg: 9,
      isBoss: true
    },

    /* ---- 2026-10-13 新增：主人反馈"后期有点乏味" ----
       这批怪**每一只都带不同机制**（不是换数值）：震荡装置、护甲、增援、跨障、呼援、治疗；
       四位安保负责人**每 5 波轮换出场**（见 WAVES.bossPool）。 */
    bomber: {
      id: 'bomber', name: '震荡保镖', sprite: 'guard-charger', size: 32,
      hp: 34, speed: 58, r: 9, dmg: 6, xp: 8, coin: 2,
      ai: 'chase', touch: 0.8, knockResist: 0, color: '#FDA470',
      bombArmAt: 34,        // 靠近或被击败时触发震荡装置
      bombR: 78, bombDmg: 26
    },
    armored: {
      id: 'armored', name: '盾卫保镖', sprite: 'guard-shield', size: 42,
      hp: 150, speed: 34, r: 12, dmg: 16, xp: 16, coin: 5,
      ai: 'chase', touch: 0.95, knockResist: 0.6, color: '#8b98a6',
      armor: 0.65,          // 减伤 65%
      armorBreakAt: 0.5     // 血量掉到一半时破甲
    },
    splitter: {
      id: 'splitter', name: '调度保镖', sprite: 'guard-dispatch', size: 34,
      hp: 60, speed: 44, r: 10, dmg: 8, xp: 10, coin: 3,
      ai: 'chase', touch: 0.7, knockResist: 0.15, color: '#E7BF89',
      splitInto: 'slimelet', splitCount: 2
    },
    slimelet: {
      id: 'slimelet', name: '增援保镖', sprite: 'guard-backup', size: 20,
      hp: 16, speed: 66, r: 6, dmg: 5, xp: 3, coin: 1,
      ai: 'chase', touch: 0.5, knockResist: 0, color: '#AECCE0'
    },
    leaper: {
      id: 'leaper', name: '跨障保镖', sprite: 'guard-vault', size: 30,
      hp: 48, speed: 46, r: 8, dmg: 12, xp: 11, coin: 3,
      ai: 'leap', touch: 0.7, knockResist: 0.1, color: '#a97fd8',
      leapCd: 2.6, leapRange: 300, leapSpeed: 430, leapDur: 0.5, leapDmg: 20
    },
    summoner: {
      id: 'summoner', name: '通讯保镖', sprite: 'guard-radio', size: 34,
      hp: 90, speed: 40, r: 10, dmg: 8, xp: 18, coin: 6,
      ai: 'summon', touch: 0.9, knockResist: 0.3, color: '#7a5fa0',
      summonCd: 4.5, summonId: 'walker', keepDist: 260
    },
    healer: {
      id: 'healer', name: '医疗保镖', sprite: 'guard-medic', size: 32,
      hp: 70, speed: 44, r: 9, dmg: 6, xp: 15, coin: 5,
      ai: 'healer', touch: 0.8, knockResist: 0.2, color: '#efeade',
      healCd: 2.2, healR: 150, healPct: 0.12, keepDist: 220
    },

    spotter: {
      id: 'spotter', name: '追光保镖', sprite: 'guard-spotlight', size: 34,
      hp: 58, speed: 44, r: 9, dmg: 7, xp: 10, coin: 3,
      ai: 'spotlight', touch: 0.75, knockResist: 0.12, color: '#ffca86',
      spotCd: 3.8, spotRange: 260, spotRadius: 53, spotWindup: 0.78, spotDmg: 13
    },
    screen: {
      id: 'screen', name: '掩护保镖', sprite: 'guard-cover', size: 37,
      hp: 82, speed: 43, r: 10, dmg: 9, xp: 14, coin: 4,
      ai: 'chase', touch: 0.8, knockResist: 0.25, color: '#78d6bf',
      coverRadius: 115, coverReduction: 0.35
    },

    /* ---- 安保负责人 ---- */
    abom: {
      id: 'abom', name: '护卫总管', sprite: 'guard-chief', size: 86,
      hp: 1500, speed: 34, r: 26, dmg: 34, xp: 210, coin: 120,
      ai: 'summon', touch: 1.3, knockResist: 0.95, color: '#DEAA71',
      summonCd: 6, summonId: 'brute', keepDist: 120,   // 一次呼来 2 名重装保镖
      ringCd: 4.2, ringCount: 12, ringSpeed: 130, ringDmg: 10,
      isBoss: true
    },
    wailer: {
      id: 'wailer', name: '声波指挥官', sprite: 'guard-sonic', size: 78,
      hp: 1250, speed: 42, r: 23, dmg: 28, xp: 200, coin: 115,
      ai: 'wail', touch: 1.1, knockResist: 0.9, color: '#7de0ff',
      wailCd: 3.4, wailCount: 14, wailSpeed: 160, wailDmg: 9,
      pullR: 300, pullPow: 46,     // 把玩家往自己这边拽，逼你走位
      isBoss: true
    },
    tyrant: {
      id: 'tyrant', name: '安保主管', sprite: 'guard-commander', size: 80,
      hp: 1350, speed: 52, r: 24, dmg: 32, xp: 205, coin: 118,
      ai: 'dash', touch: 1.2, knockResist: 0.93, color: '#c05060',
      dashCd: 2.6, dashSpeed: 420, dashDur: 0.5, dashRange: 320,
      ringCd: 2.6, ringCount: 14, ringSpeed: 175, ringDmg: 11,
      quakeR: 130, quakeDmg: 22,   // 冲刺落地砸地震
      isBoss: true
    },
    lighting: {
      id: 'lighting', name: '灯光统领', sprite: 'guard-lighting', size: 80,
      hp: 1150, speed: 48, r: 24, dmg: 27, xp: 195, coin: 112,
      ai: 'spotlight', touch: 1.1, knockResist: 0.9, color: '#ffc38d', isBoss: true,
      spotCd: 2.65, spotRange: 335, spotRadius: 72, spotWindup: 0.86, spotDmg: 19,
      spotCount: 3, spotInterval: 0.54
    },
    kasumi: {
      id: 'kasumi', name: '户山香澄', sprite: 'guard-kasumi', size: 78,
      hp: 1280, speed: 66, r: 22, dmg: 17, xp: 240, coin: 136,
      ai: 'kasumi', touch: 1.25, knockResist: 0.93, color: '#ff91ba', isBoss: true,
      starCd: 2.8, starWindup: 0.66, starRange: 315, starSpread: 0.68, starCount: 7, starSpeed: 215, starDmg: 10,
      dodgeCd: 3.2, dodgeDur: 0.22, blinkCd: 5.2, blinkWindup: 0.48,
      grabCd: 5.6, grabWindup: 0.55, grabRange: 50, grabInterval: 0.4, grabTicks: 4
    },
    tomori: {
      id: 'tomori', name: '高松灯', sprite: 'guard-tomori', size: 74,
      hp: 1200, speed: 57, r: 20, dmg: 14, xp: 257, coin: 145,
      ai: 'performance', touch: 1.25, knockResist: 0.92, color: '#a6e6fb', isBoss: true,
      performance: { kind: 'pebbles', label: '未说出口的歌', open: 1.1, cooldown: 2.7,
        range: 284, windup: 0.9, interval: 0.52, radius: 45, damage: 10, spacing: 77 }
    },
    rana: {
      id: 'rana', name: '要乐奈', sprite: 'guard-rana', size: 74,
      hp: 1170, speed: 80, r: 20, dmg: 15, xp: 274, coin: 154,
      ai: 'performance', touch: 1.1, knockResist: 0.94, color: '#cde69a', isBoss: true,
      performance: { kind: 'improv', label: '即兴独奏', open: 1.05, cooldown: 1.95,
        range: 290, windups: [0.55, 0.40, 0.65], flight: 0.30, radius: 42, damage: 11,
        leadTime: 0.62, leadLimit: 110, stringRadius: 15 }
    },
    yukina: {
      id: 'yukina', name: '凑友希那', sprite: 'guard-yukina', size: 79,
      hp: 1260, speed: 59, r: 22, dmg: 17, xp: 292, coin: 164,
      ai: 'performance', touch: 1.2, knockResist: 0.95, color: '#dcb3fa', isBoss: true,
      performance: { kind: 'tempo', label: '绝对节拍', open: 1.25, cooldown: 2.2, range: 315,
        windup: 0.8, interval: 0.56, ringRange: 305, waveSpeed: 178, gapWidth: 0.48,
        gaps: [0.26, -0.66, 0.66, -0.28], damage: 11 }
    }
  };

  /* -------------------------------------------------------------- 波次曲线 */

  var WAVES = {
    // 每波出场数：base + wave * grow
    countBase: 4,
    countGrow: 2.3,
    // 每波怪的血量/伤害倍率
    hpMul: function (w) { return 1 + (w - 1) * 0.14 + Math.pow(w / 10, 1.6); },
    dmgMul: function (w) { return 1 + (w - 1) * 0.055; },
    speedMul: function (w) { return Math.min(1.5, 1 + (w - 1) * 0.013); },
    // 出场节奏（秒）
    spawnGap: function (w) { return Math.max(0.12, 0.6 - w * 0.022); },
    // 保镖从镜头外接近，边缘三角提供预警。距离仍按世界坐标计算。
    spawnNear: 300,
    spawnFar: 520,
    spawnNearBoss: 280,
    spawnFarBoss: 400,
    // 波间休整
    rest: 2.5,
    bossEvery: 5,
    // BOSS 轮换池：第 5 波出第 1 只、第 10 波第 2 只…… 循环（见 40-run.js 的 startWave）
    bossPool: ['boss', 'abom', 'wailer', 'tyrant'],
    bossKits: ['boss', 'abom', 'wailer', 'tyrant', 'lighting', 'kasumi', 'tomori', 'rana', 'yukina'],
    bossEncounters: {
      25: { kit: 'kasumi', look: 'kasumi-toyama' },
      30: { kit: 'tomori', look: 'takamatsu-tomori' },
      35: { kit: 'rana', look: 'kaname-rana' },
      40: { kit: 'yukina', look: 'yukina-minato' }
    },
    // 小怪配比表：[波次下限, 权重]
    pool: [
      { id: 'walker', from: 1, weight: 100 },
      { id: 'runner', from: 3, weight: 42 },
      { id: 'spitter', from: 4, weight: 26 },
      { id: 'brute', from: 5, weight: 30 },
      // 2026-10-13 新增怪：从第 3 波起陆续进场，越到后期场上越"杂"
      { id: 'bomber', from: 3, weight: 30 },
      { id: 'leaper', from: 6, weight: 26 },
      { id: 'spotter', from: 6, weight: 28, debut: true },
      { id: 'splitter', from: 7, weight: 28 },
      { id: 'armored', from: 8, weight: 24 },
      { id: 'screen', from: 9, weight: 22, debut: true },
      { id: 'summoner', from: 11, weight: 20 },
      { id: 'healer', from: 13, weight: 18 }
    ],
    // 精英怪（血更多、掉更多钱）
    // 实测踩坑：原来写 from=6 + 概率 2.5%/波，而每波只有 5~6 只小怪，
    // 结果精英几乎永远不出现（期望 <0.15 只/波）。改成第 4 波起、概率更高。
    eliteFrom: 4,
    eliteChance: function (w) { return Math.min(0.3, (w - 3) * 0.045); },
    eliteMul: { hp: 2.6, dmg: 1.35, xp: 2.4, coin: 3, size: 1.22 }
  };

  /* -------------------------------------------------------------- 经验曲线 */

  function xpToNext(level) {
    // 1→2 级只要 9 点（开局就能尝到升级甜头），之后每级约 +52%
    return Math.floor(5 + 4 * Math.pow(level, 1.52));
  }

  /* ------------------------------------------------------------ 升级强化卡 */
  /* apply(run) 直接改 run.stats / run 上的字段。max 为可叠层数（0 = 无限） */

  var UPGRADES = [
    {
      id: 'dmg', name: '乐句强化', icon: 'note', rarity: 'common', max: 0, weight: 100,
      desc: '伤害 +18%',
      apply: function (r) { r.stats.dmgMul *= 1.18; }
    },
    {
      id: 'atkspd', name: '速弹', icon: 'haste', rarity: 'common', max: 0, weight: 100,
      desc: '攻速 +14%',
      apply: function (r) { r.stats.cdMul *= 0.877; }
    },
    {
      id: 'speed', name: '轻盈步伐', icon: 'boot', rarity: 'common', max: 5, weight: 80,
      desc: '移动速度 +9%',
      apply: function (r) { r.stats.speedMul *= 1.09; }
    },
    {
      id: 'hp', name: '体力训练', icon: 'heart', rarity: 'common', max: 0, weight: 80,
      desc: '生命上限 +18%（并立刻回满这部分）',
      apply: function (r) {
        var before = r.stats.hpMax;
        r.stats.hpMax = Math.round(r.stats.hpMax * 1.18);
        r.hp += (r.stats.hpMax - before);
      }
    },
    {
      id: 'regen', name: '喘口气', icon: 'regen', rarity: 'common', max: 4, weight: 64,
      desc: '每秒回复 +0.8 点生命',
      apply: function (r) { r.stats.regen += 0.8; }
    },
    {
      id: 'range', name: '延长音', icon: 'range', rarity: 'common', max: 5, weight: 70,
      desc: '攻击距离 +12%',
      apply: function (r) { r.stats.rangeMul *= 1.12; }
    },
    {
      id: 'crit', name: '精准节拍', icon: 'crit', rarity: 'common', max: 0, weight: 62,
      desc: '暴击率 +5%',
      apply: function (r) { r.stats.crit += 0.05; }
    },
    {
      id: 'critdmg', name: '强音', icon: 'crit', rarity: 'rare', max: 5, weight: 48,
      desc: '暴击伤害 +35%',
      apply: function (r) { r.stats.critMul += 0.35; }
    },
    {
      id: 'magnet', name: '观众缘', icon: 'magnet', rarity: 'common', max: 4, weight: 56,
      desc: '拾取半径 +35%',
      apply: function (r) { r.stats.pickMul *= 1.35; }
    },
    {
      id: 'coin', name: '周边大卖', icon: 'coin', rarity: 'common', max: 5, weight: 52,
      desc: '金币获取 +20%',
      apply: function (r) { r.stats.coinMul *= 1.2; }
    },
    {
      id: 'knock', name: '重低音', icon: 'knock', rarity: 'common', max: 4, weight: 44,
      char: 'anon', charOnly: true,
      desc: '【爱音】击退力 +35%',
      apply: function (r) { r.stats.knockMul *= 1.35; }
    },
    {
      id: 'multi', name: '和弦', icon: 'multi', rarity: 'rare', max: 4, weight: 50,
      char: 'sakiko', charOnly: true,
      desc: '【祥子】每次多弹 1 个音符（扇形更宽）',
      apply: function (r) { r.stats.multi += 1; }
    },
    {
      id: 'pierce', name: '穿云音', icon: 'pierce', rarity: 'rare', max: 3, weight: 42,
      char: 'sakiko', charOnly: true,
      desc: '【祥子】音符额外穿透 +1 只',
      apply: function (r) { r.stats.pierce += 1; }
    },
    {
      id: 'lifesteal', name: '安可曲', icon: 'heart', rarity: 'rare', max: 3, weight: 34,
      desc: '击倒保镖时回复 1.5 点生命',
      apply: function (r) { r.stats.lifesteal += 1.5; }
    },
    {
      id: 'dr', name: '舞台经验', icon: 'shield', rarity: 'rare', max: 4, weight: 40,
      desc: '受到的伤害 -12%',
      apply: function (r) { r.stats.dmgTakenMul *= 0.88; }
    },
    {
      id: 'doublexp', name: '粉丝增长', icon: 'xp', rarity: 'rare', max: 3, weight: 38,
      desc: '经验获取 +25%',
      apply: function (r) { r.stats.xpMul *= 1.25; }
    },
    {
      id: 'cdr', name: '默契配合', icon: 'haste', rarity: 'rare', max: 4, weight: 40,
      desc: '技能冷却 -12%',
      apply: function (r) { r.stats.cdSkillMul *= 0.88; }
    },
    {
      id: 'heal', name: '中场补给', icon: 'heart', rarity: 'common', max: 0, weight: 30,
      desc: '立刻回复 40% 生命',
      apply: function (r) { r.hp = Math.min(r.stats.hpMax, r.hp + r.stats.hpMax * 0.4); }
    },
    {
      id: 'berserk', name: '全力以赴', icon: 'crit', rarity: 'epic', max: 3, weight: 22,
      desc: '伤害 +30%，但受到伤害 +8%',
      apply: function (r) { r.stats.dmgMul *= 1.3; r.stats.dmgTakenMul *= 1.08; }
    },
    {
      id: 'aura', name: '聚光灯', icon: 'xp', rarity: 'epic', max: 3, weight: 18,
      desc: '每 2 秒对周围敌人造成 12 点伤害',
      apply: function (r) { r.aura = (r.aura || 0) + 12; }
    },

    /* ---- 2026-10-09 追加的一批：主人要"技能 / 升级多样性多一点" ---- */
    {
      id: 'arc', name: '弧光扩张', icon: 'arc', rarity: 'common', max: 3, weight: 46,
      char: 'anon', charOnly: true,
      desc: '【爱音】横扫弧线 +22%',
      apply: function (r) { r.stats.arcMul *= 1.22; }
    },
    {
      id: 'spinmaster', name: '回旋大师', icon: 'haste', rarity: 'rare', max: 3, weight: 34,
      char: 'anon', charOnly: true,
      desc: '【爱音】技能伤害 +30%、技能冷却 -12%',
      apply: function (r) { r.stats.skillDmgMul *= 1.3; r.stats.cdSkillMul *= 0.88; }
    },
    {
      id: 'stormplus', name: '音符风暴改', icon: 'multi', rarity: 'rare', max: 3, weight: 34,
      char: 'sakiko', charOnly: true,
      desc: '【祥子】技能多弹 4 个音符',
      apply: function (r) { r.stats.skillCount += 4; }
    },
    {
      id: 'execute', name: '终曲', icon: 'crit', rarity: 'rare', max: 2, weight: 30,
      desc: '对生命低于 30% 的敌人，伤害 +60%',
      apply: function (r) { r.stats.execute += 0.6; }
    },
    {
      id: 'deathblast', name: '余音绕梁', icon: 'note', rarity: 'rare', max: 3, weight: 30,
      desc: '击倒保镖时触发音波，对周围敌人造成 14 点伤害',
      apply: function (r) { r.stats.deathBlast += 14; }
    },
    {
      id: 'pulse', name: '音波脉冲', icon: 'pulse', rarity: 'epic', max: 2, weight: 22,
      desc: '每 3.5 秒朝四周射出 6 个音符（每层 +4 个）',
      apply: function (r) { r.stats.pulse += 1; }
    },
    {
      id: 'rest', name: '休止符', icon: 'slow', rarity: 'rare', max: 2, weight: 36,
      desc: '每层增加 40% 减速，最多减速 78%。近战持续 0.9 秒，音符每层延长 0.35 秒。',
      apply: function (r) { r.stats.slow += 0.4; r.stats.slowT += 0.35; }
    },
    {
      id: 'setlist', name: '精选歌单', icon: 'star', rarity: 'epic', max: 1, weight: 18,
      desc: '升级时多 1 张候选强化卡',
      apply: function (r) { r.stats.extraCard += 1; }
    },
    {
      id: 'duet', name: '双人协奏', icon: 'swap', rarity: 'rare', max: 2, weight: 26,
      desc: '换人时每层造成 70 点范围伤害，并回复 12% 生命。回血比例固定。',
      apply: function (r) { r.stats.swapBlast += 1; }
    },
    {
      id: 'harmony', name: '舞台护盾', icon: 'shield', rarity: 'rare', max: 3, weight: 28,
      desc: '每 12 秒生成 25 点护盾（先扣护盾再扣血）',
      apply: function (r) { r.stats.shieldGen += 1; }
    },

    /* ---- 2026-10-13 追加：主人要"再多加一些新技能组"（30 → 43 张）----
       规矩：这里只管"改 run.stats 上的字段"，**真正干活的钩子**在别处：
         · 命中/点燃/溅射/暴击爆炸/定身 → 30-entities.js 的 Zombies.damage
         · 受伤闪避                    → 30-entities.js 的 Player.hurt
         · 拾取经验回血                → 30-entities.js 的 Pickups.update
         · 攻速/护盾/音符伤害/每帧定时 → 40-run.js 的 playerAttack / castSkill / update
       加卡时务必两边一起看：写了字段没人读 = 假卡（2026-10-09「吸附半径」就踩过）。 */
    {
      id: 'burn', name: '爆音', icon: 'fire', rarity: 'rare', max: 3, weight: 40,
      desc: '命中点燃敌人持续掉血，每层更疼也更久',
      apply: function (r) { r.stats.burn += 1; }
    },
    {
      id: 'chain', name: '音爆回响', icon: 'pulse', rarity: 'epic', max: 3, weight: 20,
      desc: '命中时音爆溅射：附近敌人吃 45% 伤害（每层 +1 个目标）',
      apply: function (r) { r.stats.chain += 1; }
    },
    {
      id: 'dodge', name: '滑步闪避', icon: 'boot', rarity: 'rare', max: 3, weight: 30,
      desc: '受击时有 12% 概率完全闪避（每层 +12%）',
      apply: function (r) { r.stats.dodge += 0.12; }
    },
    {
      id: 'revive', name: '再演一首', icon: 'revive', rarity: 'epic', max: 2, weight: 16,
      desc: '本局立刻多 1 次复活（半血 + 护盾 + 清场再战）',
      apply: function (r) { r.revivesLeft += 1; }
    },
    {
      id: 'critblast', name: '爆裂和弦', icon: 'blast', rarity: 'epic', max: 2, weight: 20,
      desc: '暴击时炸开一圈，周围敌人每层受 18 点伤害',
      apply: function (r) { r.stats.critBlast += 18; }
    },
    {
      id: 'slowamp', name: '安魂曲', icon: 'slow', rarity: 'rare', max: 3, weight: 26,
      desc: '被减速的敌人受到伤害 +25%（每层 +25%，配合「休止符」）',
      apply: function (r) { r.stats.slowAmp += 0.25; }
    },
    {
      id: 'encore', name: '余韵', icon: 'haste', rarity: 'rare', max: 2, weight: 26,
      desc: '释放技能后 3.5 秒内，每层缩短 20% 普攻间隔',
      apply: function (r) { r.stats.encore += 1; }
    },
    {
      id: 'drone', name: '支援乐手', icon: 'note', rarity: 'epic', max: 2, weight: 18,
      desc: '每 2.6 秒自动朝最近的敌人射 1 发音符（每层 +1 发）',
      apply: function (r) { r.stats.drone += 1; }
    },
    {
      id: 'laststand', name: '背水一战', icon: 'heart', rarity: 'rare', max: 2, weight: 28,
      desc: '生命低于 40% 时伤害 +45%（每层 +45%）',
      apply: function (r) { r.stats.laststand += 0.45; }
    },
    {
      id: 'clap', name: '掌声回血', icon: 'regen', rarity: 'common', max: 4, weight: 50,
      desc: '每拾取 1 个经验球回复 1.5 点生命（每层 +1.5）',
      apply: function (r) { r.stats.clap += 1; }
    },
    {
      id: 'stun', name: '定音鼓', icon: 'stun', rarity: 'rare', max: 2, weight: 26,
      desc: '命中有 22% 概率把敌人定住 0.6 秒（每层更久，BOSS 免疫）',
      apply: function (r) { r.stats.stun += 1; }
    },
    {
      id: 'wall', name: '音墙', icon: 'shield', rarity: 'rare', max: 2, weight: 26,
      char: 'anon', charOnly: true,
      desc: '【爱音】横扫每命中 1 人，每层获得 3 点护盾，最多补至 240 点。',
      apply: function (r) { r.stats.wall += 1; }
    },
    {
      id: 'overtone', name: '泛音列', icon: 'pierce', rarity: 'rare', max: 2, weight: 26,
      char: 'sakiko', charOnly: true,
      desc: '【祥子】音符伤害 +18% 且穿透 +1（每层再叠）',
      apply: function (r) { r.stats.overtone += 1; r.stats.pierce += 1; }
    },

    /* ---- 2026-10-13 第二批：主人要"技能卡联动起来"（43 → 55 张）----
       这一批刻意**不做纯数值卡**，每张都依赖别的卡或机制才发挥威力：
       火 × 冰、护盾 × 爆发、定时效果 × 技能、穿透 × 增伤、连击 × 走位。
       钩子同样散在 30-entities.js（命中/死亡/受伤）与 40-run.js（攻击/技能/每帧/商店），
       加卡时两边一起看，并在 dev/smoke.js 的「联动卡」那节留一条真跑断言。 */
    {
      id: 'resonance', name: '共鸣', icon: 'pulse', rarity: 'rare', max: 3, weight: 30,
      desc: '所有「定时 / 持续」效果强度 +15%：脉冲、乐手、回盾、燃烧（每层再 +15%）',
      apply: function (r) { r.stats.resonance += 1; }
    },
    {
      id: 'ensemble', name: '协奏', icon: 'haste', rarity: 'rare', max: 3, weight: 30,
      desc: '每层协奏使音波脉冲、支援乐手、舞台护盾、聚光灯每层缩短 6% 普攻间隔，合计最多 30%。',
      apply: function (r) { r.stats.ensemble += 1; }
    },
    {
      id: 'thermal', name: '冰火两重天', icon: 'fire', rarity: 'epic', max: 2, weight: 20,
      desc: '对「既被减速又被点燃」的敌人伤害 +70%（每层 +70%）',
      apply: function (r) { r.stats.thermal += 0.7; }
    },
    {
      id: 'ignite', name: '引燃', icon: 'fire', rarity: 'rare', max: 2, weight: 28,
      desc: '命中被减速的敌人时必定点燃（每层再延长 50% 燃烧）',
      apply: function (r) { r.stats.ignite += 1; }
    },
    {
      id: 'spread', name: '连锁反应', icon: 'pulse', rarity: 'rare', max: 2, weight: 26,
      desc: '被点燃的保镖倒地时把火传给附近 2 人（每层 +2 人）',
      apply: function (r) { r.stats.spread += 1; }
    },
    {
      id: 'detonate', name: '爆音回响', icon: 'blast', rarity: 'epic', max: 3, weight: 22,
      desc: '被点燃的保镖倒地时，每层造成 20 点范围伤害',
      apply: function (r) { r.stats.detonate += 20; }
    },
    {
      id: 'echoCast', name: '回响', icon: 'star', rarity: 'epic', max: 1, weight: 18,
      desc: '放技能时立刻刷新所有定时效果（脉冲 / 乐手 / 护盾）',
      apply: function (r) { r.stats.echoCast += 1; }
    },
    {
      id: 'shieldBurst', name: '护盾爆发', icon: 'shield', rarity: 'rare', max: 2, weight: 24,
      desc: '护盾挡下伤害时，对周围敌人回敬其中的 60%（每层 +60%）',
      apply: function (r) { r.stats.shieldBurst += 0.6; }
    },
    {
      id: 'groove', name: '节奏积累', icon: 'crit', rarity: 'rare', max: 2, weight: 26,
      desc: '每命中 6 次叠 1 层「节奏」：每层伤害 +4%（上限 6 层 × 每层卡，受伤清零）',
      apply: function (r) { r.stats.groove += 1; }
    },
    {
      id: 'encorePlus', name: '安可加演', icon: 'swap', rarity: 'epic', max: 1, weight: 16,
      desc: '换人时技能冷却直接清零，且下一次攻击伤害 ×2.5',
      apply: function (r) { r.stats.encorePlus += 1; }
    },
    {
      id: 'resonanceBox', name: '共鸣箱', icon: 'pierce', rarity: 'rare', max: 3, weight: 26,
      desc: '音符每穿透一个目标，下一段伤害 +15%（每层 +15%）',
      apply: function (r) { r.stats.resonanceBox += 1; }
    },
    {
      id: 'stageGift', name: '舞台馈赠', icon: 'star', rarity: 'epic', max: 2, weight: 18,
      desc: '每次进入中场商店，随机给一张已有强化卡再叠 1 层（每层多送一张）',
      apply: function (r) { r.stats.stageGift += 1; }
    },
    {
      /* 主人点名要的"羊刀"（鬼索的狂暴之刃那套手感）：越打越快，停手就凉。
         设计上刻意给它"高风险"的一面：10 秒不命中直接清零，所以爱音必须一直贴脸打，
         跟她"必须贴脸"的定位正好咬合；换到祥子手里不保留（那是爱音的武器特性）。 */
      id: 'rageblade', name: '狂暴之刃', icon: 'blade', rarity: 'epic', max: 3, weight: 20,
      char: 'anon', charOnly: true,
      desc: '【爱音】每次命中叠 4% 攻速，上限依次为 8、12、16 层。换人或 10 秒未命中时清零。',
      apply: function (r) { r.stats.rageblade += 1; }
    },
    {
      id: 'swapTempo', name: '快轮换', icon: 'swap', rarity: 'common', max: 3, weight: 45,
      desc: '换人冷却缩短 16%，可叠加。',
      apply: function (r) { r.stats.swapCdMul *= 0.84; }
    },
    {
      id: 'swapWard', name: '交接护幕', icon: 'shield', rarity: 'rare', max: 3, weight: 35,
      desc: '每次换人补充 12 点额外护盾。护盾达到 84 点时不再补充。',
      apply: function (r) { r.stats.swapWard += 12; }
    },
    {
      id: 'armourBeat', name: '强拍破甲', icon: 'pierce', rarity: 'rare', max: 3, weight: 32,
      desc: '直接命中时忽略敌方 20% 的护甲和掩护减伤。每层再忽略 20%。',
      apply: function (r) { r.stats.armourBeat += 0.2; }
    },
    {
      id: 'headline', name: '压轴对策', icon: 'crit', rarity: 'rare', max: 3, weight: 29,
      desc: '对 Boss 的伤害每层 +15%。',
      apply: function (r) { r.stats.bossDmg += 0.15; }
    },
    {
      id: 'soundDamp', name: '低音封场', icon: 'slow', rarity: 'rare', max: 3, weight: 34,
      desc: '释放技能后，身边的敌人减速 30%。每层延长 0.8 秒。',
      apply: function (r) { r.stats.skillSlow += 0.8; }
    },
    {
      id: 'shieldForte', name: '护盾强音', icon: 'shield', rarity: 'rare', max: 3, weight: 32,
      desc: '拥有护盾时，直接命中的伤害每层 +12%。',
      apply: function (r) { r.stats.shieldDmg += 0.12; }
    },
    {
      id: 'clickTrack', name: '返听节拍', icon: 'haste', rarity: 'common', max: 3, weight: 50,
      desc: '演出技（E）冷却每层缩短 12%。',
      apply: function (r) { r.stats.stageCdMul *= 0.88; }
    },
    {
      id: 'stageMix', name: '主扩增益', icon: 'note', rarity: 'common', max: 3, weight: 48,
      desc: '演出技（E）的伤害每层 +18%。',
      apply: function (r) { r.stats.stageDamage += 0.18; }
    },
    {
      id: 'extraBar', name: '多一小节', icon: 'multi', rarity: 'epic', max: 2, weight: 18,
      desc: '演出技（E）每层多响一拍。',
      apply: function (r) { r.stats.extraStageBeats++; }
    },
    {
      id: 'handoff', name: '交棒接奏', icon: 'swap', rarity: 'rare', max: 3, weight: 36,
      desc: '成功换人时，演出技（E）的剩余冷却每层减少 1.4 秒。',
      apply: function (r) { r.stats.stageSwapRefund += 1.4; }
    },
    {
      id: 'soundCheck', name: '开场试音', icon: 'shield', rarity: 'rare', max: 3, weight: 35,
      desc: '释放演出技（E）时每层补 10 点护盾，最多补至 100 点。',
      apply: function (r) { r.stats.stageShield += 10; }
    },
    {
      id: 'guitarEdge', name: '切分扩音', icon: 'range', rarity: 'rare', max: 3, weight: 34,
      char: 'anon', charOnly: true,
      desc: '【爱音】吉他三连切的距离每层 +15%。',
      apply: function (r) { r.stats.guitarStageRange += 0.15; }
    },
    {
      id: 'keysHold', name: '延音踏板', icon: 'slow', rarity: 'rare', max: 3, weight: 34,
      char: 'sakiko', charOnly: true,
      desc: '【祥子】回声阵命中后减速 25%，每层延长 0.45 秒。',
      apply: function (r) { r.stats.keysStageSlow += 0.45; }
    },
    {
      id: 'closingChord', name: '收拍合声', icon: 'heart', rarity: 'rare', max: 2, weight: 28,
      desc: '演出技（E）最后一拍命中敌人时，每层回复 4 点体力。',
      apply: function (r) { r.stats.stageFinalHeal += 4; }
    },
    {
      id: 'slideTempo', name: '切分踏步', icon: 'boot', rarity: 'common', max: 3, weight: 46,
      desc: '滑步（Shift）的冷却时间每层缩短 12%。',
      apply: function (r) { r.stats.slideCdMul = (r.stats.slideCdMul || 1) * 0.88; }
    },
    {
      id: 'slideWard', name: '返场护幕', icon: 'shield', rarity: 'rare', max: 3, weight: 31,
      desc: '精准滑步时每层补 8 点护盾，最多补至 100 点。',
      apply: function (r) { r.stats.slideWard = (r.stats.slideWard || 0) + 8; }
    },
    {
      id: 'slideEncore', name: '踩拍回奏', icon: 'haste', rarity: 'rare', max: 2, weight: 28,
      desc: '精准滑步时，演出技（E）的剩余冷却每层减少 1.5 秒。',
      apply: function (r) { r.stats.slideEncore = (r.stats.slideEncore || 0) + 1.5; }
    }
  ];

  /* ------------------------------------------------- 局内商店（每 5 波中场） */

  var SHOP = {
    items: [
        {
          id: 'patch', name: '创可贴', price: 22, desc: '回复 50% 生命', max: 3,
          apply: function (r) { r.hp = Math.min(r.stats.hpMax, r.hp + r.stats.hpMax * 0.5); }
        },
        {
          id: 'ep', name: '新歌小样', price: 55, desc: '立刻获得 60 点经验', max: 3,
          apply: function (r) { r.gainXp(60); }
        },
        {
          id: 'pizza', name: '演出后的披萨', price: 65, desc: '本局最大生命 +25', max: 4,
          apply: function (r) { r.stats.hpMax += 25; r.hp += 25; }
        },
        {
          id: 'shield', name: '和声护盾', price: 80, desc: '获得 60 点护盾（先扣护盾）', max: 2,
          apply: function (r) { r.shield += 60; }
        },
        {
          id: 'tempo', name: '节拍器', price: 110, desc: '本局普攻间隔缩短 12%', max: 3,
          apply: function (r) { r.stats.cdMul *= 0.88; }
        },
        {
          id: 'amp', name: '大音箱', price: 130, desc: '本局伤害 +15%', max: 3,
          apply: function (r) { r.stats.dmgMul *= 1.15; }
        },
        {
          id: 'echo', name: '回声麦克风', price: 150, desc: '本局攻击距离 +15%', max: 3,
          apply: function (r) { r.stats.rangeMul *= 1.15; }
        },
        {
          id: 'band', name: '伴奏带', price: 95, desc: '本局每次击倒保镖回 1 点生命', max: 3,
          apply: function (r) { r.stats.lifesteal += 1; }
        },
        {
          id: 'headliner', name: '压轴彩排', price: 100, desc: '本局对 Boss 伤害 +18%', max: 2,
          apply: function (r) { r.stats.bossDmg += 0.18; }
        },
        {
          id: 'spareShield', name: '替补护幕', price: 70, desc: '本局每次换人额外补充 12 点护盾，补至 84 点为止', max: 2,
          apply: function (r) { r.stats.swapWard += 12; }
        }
      ],
    restock: function (run) {
      run.shopOffer = G.shuffle(SHOP.items.slice()).slice(0, 4).map(function (it) {
        return Object.assign({}, it, { bought: 0 });
      });
    }
  };

  /* ------------------------------------------------ 局外永久强化（花金币） */

  var META = [
    {
      id: 'm_dmg', name: '练习曲', max: 8, cost: 120, costStep: 90,
      desc: '永久伤害 +6% / 级',
      apply: function (s, lv) { s.dmgMul *= Math.pow(1.06, lv); }
    },
    {
      id: 'm_hp', name: '体能', max: 8, cost: 100, costStep: 80,
      desc: '永久生命上限 +10 / 级',
      apply: function (s, lv) { s.hpMax += 10 * lv; }
    },
    {
      id: 'm_speed', name: '步伐', max: 5, cost: 110, costStep: 90,
      desc: '永久移速 +3% / 级',
      apply: function (s, lv) { s.speedMul *= Math.pow(1.03, lv); }
    },
    {
      id: 'm_xp', name: '人气', max: 6, cost: 140, costStep: 120,
      desc: '永久经验 +7% / 级',
      apply: function (s, lv) { s.xpMul *= Math.pow(1.07, lv); }
    },
    {
      id: 'm_coin', name: '周边', max: 6, cost: 130, costStep: 110,
      desc: '永久金币 +10% / 级',
      apply: function (s, lv) { s.coinMul *= Math.pow(1.1, lv); }
    },
    {
      id: 'm_cd', name: '默契', max: 5, cost: 160, costStep: 140,
      desc: '永久技能冷却 -5% / 级',
      apply: function (s, lv) { s.cdSkillMul *= Math.pow(0.95, lv); }
    },
    {
      id: 'm_lv', name: '出道曲', max: 4, cost: 220, costStep: 200,
      desc: '开局多 1 级 / 级',
      apply: function (s, lv) { s.startLevel += lv; }
    },
    {
      id: 'm_revive', name: '再演一次', max: 2, cost: 600, costStep: 700,
      desc: '每局复活 1 次 / 级（半血复活）',
      apply: function (s, lv) { s.revive += lv; }
    }
  ];

  /* --------------------------------------------------------- 主线对白（彩蛋） */
  /* 纯气氛用：开场、升到 3 级、BOSS 登场、受伤、结算 */

  var LINES = {
    start: [
      { who: 'anon', text: '祥子，门口一排黑西装，都是来接你的？' },
      { who: 'sakiko', text: '是丰川家的保镖。她们把出口封住了。' },
      { who: 'anon', text: '那你跟我走！我们去开侧门。' },
      { who: 'sakiko', text: '别离我太远。近处拜托你，远处交给我。' }
    ],
    skillUnlock: [
      { who: 'anon', text: '来啊！让你们听听什么叫做全力演奏！' },
      { who: 'sakiko', text: '这首曲子，请你们安静地听完。' }
    ],
    boss: [
      { who: 'anon', text: '连安保队的负责人都亲自来了？！' },
      { who: 'sakiko', text: '别站在正面。等她出招，我们从侧面过去。' }
    ],
    hurt: [
      { who: 'anon', text: '疼疼疼！牌面这么大，怎么连招呼都不打！' },
      { who: 'sakiko', text: '小心。她们在往这边合围。' }
    ],
    levelup: [
      { who: 'anon', text: '手感来了！再弹一首！' },
      { who: 'sakiko', text: '还凑合。' }
    ],
    swapToSakiko: [
      { who: 'anon', text: '换你了祥子！我手酸了……' },
      { who: 'sakiko', text: '真是拿你没办法。' }
    ],
    swapToAnon: [
      { who: 'sakiko', text: '近身就交给你了。' },
      { who: 'anon', text: '交给我吧！' }
    ],
    dead: [
      { who: 'sakiko', text: '……今天的舞台，就到这里吧。' },
      { who: 'anon', text: '下次、下次一定！' }
    ]
  };

  G.CHARS = CHARS;
  G.CHAR_ORDER = CHAR_ORDER;
  G.ENEMIES = ENEMIES;
  G.WAVES = WAVES;
  G.UPGRADES = UPGRADES;
  G.SHOP = SHOP;
  G.META = META;
  G.LINES = LINES;
  G.xpToNext = xpToNext;
})();
