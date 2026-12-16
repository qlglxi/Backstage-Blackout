/* 角色名册来自 assets/boss-candidates-20261207-v2/manifest.json。 */
(function () {
  'use strict';
  var G = window.G;
  var entries = [
    ["kasumi-toyama", "户山香澄", "Poppin’Party", "01-poppin-party/kasumi-toyama.png"],
    ["tae-hanazono", "花园多惠", "Poppin’Party", "01-poppin-party/tae-hanazono.png"],
    ["rimi-ushigome", "牛込里美", "Poppin’Party", "01-poppin-party/rimi-ushigome.png"],
    ["saya-yamabuki", "山吹沙绫", "Poppin’Party", "01-poppin-party/saya-yamabuki.png"],
    ["arisa-ichigaya", "市谷有咲", "Poppin’Party", "01-poppin-party/arisa-ichigaya.png"],
    ["ran-mitake", "美竹兰", "Afterglow", "02-afterglow/ran-mitake.png"],
    ["moca-aoba", "青叶摩卡", "Afterglow", "02-afterglow/moca-aoba.png"],
    ["himari-uehara", "上原绯玛丽", "Afterglow", "02-afterglow/himari-uehara.png"],
    ["tomoe-udagawa", "宇田川巴", "Afterglow", "02-afterglow/tomoe-udagawa.png"],
    ["tsugumi-hazawa", "羽泽鸫", "Afterglow", "02-afterglow/tsugumi-hazawa.png"],
    ["aya-maruyama", "丸山彩", "Pastel＊Palettes", "03-pastel-palettes/aya-maruyama.png"],
    ["hina-hikawa", "冰川日菜", "Pastel＊Palettes", "03-pastel-palettes/hina-hikawa.png"],
    ["chisato-shirasagi", "白鹭千圣", "Pastel＊Palettes", "03-pastel-palettes/chisato-shirasagi.png"],
    ["maya-yamato", "大和麻弥", "Pastel＊Palettes", "03-pastel-palettes/maya-yamato.png"],
    ["eve-wakamiya", "若宫伊芙", "Pastel＊Palettes", "03-pastel-palettes/eve-wakamiya.png"],
    ["yukina-minato", "凑友希那", "Roselia", "04-roselia/yukina-minato.png"],
    ["sayo-hikawa", "冰川纱夜", "Roselia", "04-roselia/sayo-hikawa.png"],
    ["lisa-imai", "今井莉莎", "Roselia", "04-roselia/lisa-imai.png"],
    ["ako-udagawa", "宇田川亚子", "Roselia", "04-roselia/ako-udagawa.png"],
    ["rinko-shirokane", "白金燐子", "Roselia", "04-roselia/rinko-shirokane.png"],
    ["kokoro-tsurumaki", "弦卷心", "Hello, Happy World!", "05-hello-happy-world/kokoro-tsurumaki.png"],
    ["kaoru-seta", "濑田薰", "Hello, Happy World!", "05-hello-happy-world/kaoru-seta.png"],
    ["hagumi-kitazawa", "北泽育美", "Hello, Happy World!", "05-hello-happy-world/hagumi-kitazawa.png"],
    ["kanon-matsubara", "松原花音", "Hello, Happy World!", "05-hello-happy-world/kanon-matsubara.png"],
    ["michelle", "奥泽美咲（米歇尔）", "Hello, Happy World!", "05-hello-happy-world/michelle.png"],
    ["mashiro-kurata", "仓田真白", "Morfonica", "06-morfonica/mashiro-kurata.png"],
    ["toko-kirigaya", "桐谷透子", "Morfonica", "06-morfonica/toko-kirigaya.png"],
    ["nanami-hiromachi", "广町七深", "Morfonica", "06-morfonica/nanami-hiromachi.png"],
    ["tsukushi-futaba", "二叶筑紫", "Morfonica", "06-morfonica/tsukushi-futaba.png"],
    ["rui-yashio", "八潮瑠唯", "Morfonica", "06-morfonica/rui-yashio.png"],
    ["rei-wakana", "和奏瑞依（LAYER）", "RAISE A SUILEN", "07-raise-a-suilen/rei-wakana.png"],
    ["rokka-asahi", "朝日六花（LOCK）", "RAISE A SUILEN", "07-raise-a-suilen/rokka-asahi.png"],
    ["masuki-sato", "佐藤益木（MASKING）", "RAISE A SUILEN", "07-raise-a-suilen/masuki-sato.png"],
    ["reona-nyubara", "鳰原令王那（PAREO）", "RAISE A SUILEN", "07-raise-a-suilen/reona-nyubara.png"],
    ["chiyu-tamade", "珠手知由（CHU²）", "RAISE A SUILEN", "07-raise-a-suilen/chiyu-tamade.png"],
    ["takamatsu-tomori", "高松灯", "MyGO!!!!!", "08-mygo/takamatsu-tomori.png"],
    ["chihaya-anon", "千早爱音", "MyGO!!!!!", "08-mygo/chihaya-anon.png"],
    ["kaname-rana", "要乐奈", "MyGO!!!!!", "08-mygo/kaname-rana.png"],
    ["nagasaki-soyo", "长崎爽世", "MyGO!!!!!", "08-mygo/nagasaki-soyo.png"],
    ["shiina-taki", "椎名立希", "MyGO!!!!!", "08-mygo/shiina-taki.png"],
    ["misumi-uika", "三角初华", "Ave Mujica", "09-ave-mujica/misumi-uika.png"],
    ["wakaba-mutsumi", "若叶睦", "Ave Mujica", "09-ave-mujica/wakaba-mutsumi.png"],
    ["yahata-umiri", "八幡海铃", "Ave Mujica", "09-ave-mujica/yahata-umiri.png"],
    ["yuutenji-nyamu", "祐天寺若麦", "Ave Mujica", "09-ave-mujica/yuutenji-nyamu.png"],
    ["togawa-sakiko", "丰川祥子", "Ave Mujica", "09-ave-mujica/togawa-sakiko.png"],
    ["nakamachi-arale", "仲町あられ", "夢限大みゅーたいぷ", "10-yumemita/nakamachi-arale.png"],
    ["miyanaga-nonoka", "宮永ののか", "夢限大みゅーたいぷ", "10-yumemita/miyanaga-nonoka.png"],
    ["minetsuki-ritsu", "峰月律", "夢限大みゅーたいぷ", "10-yumemita/minetsuki-ritsu.png"],
    ["fuji-miyako", "藤都子", "夢限大みゅーたいぷ", "10-yumemita/fuji-miyako.png"],
    ["sengoku-yuno", "千石ユノ", "夢限大みゅーたいぷ", "10-yumemita/sengoku-yuno.png"],
    ["shiomi-hotaru", "汐見蛍", "millsage", "11-millsage/shiomi-hotaru.png"],
    ["izawa-natsume", "伊沢なつめ", "millsage", "11-millsage/izawa-natsume.png"],
    ["kotohira-nagi", "琴平凪", "millsage", "11-millsage/kotohira-nagi.png"],
    ["hamasaki-mahoro", "浜崎まほろ", "millsage", "11-millsage/hamasaki-mahoro.png"],
    ["izumi-houka", "和泉朋花", "millsage", "11-millsage/izumi-houka.png"],
    ["suga-raika", "須賀蕾叶", "一家Dumb Rock!", "12-ikka-dumb-rock/suga-raika.png"],
    ["mahashi-miku", "馬橋心玖", "一家Dumb Rock!", "12-ikka-dumb-rock/mahashi-miku.png"],
    ["yakura-yomogi", "矢倉蓬咲", "一家Dumb Rock!", "12-ikka-dumb-rock/yakura-yomogi.png"],
    ["umezato-chieri", "梅里ちえり", "一家Dumb Rock!", "12-ikka-dumb-rock/umezato-chieri.png"],
    ["shinomiya-shizuku", "四宮寧月", "一家Dumb Rock!", "12-ikka-dumb-rock/shinomiya-shizuku.png"],
    ["sumita-mana", "纯田真奈", "sumimi", "extras-sumimi/sumita-mana.png"]
  ];
  var directory = 'assets/boss-candidates-20261207-v2/';
  var tactics = {
    boss: '看到红色冲刺路线后横移，随后留意环形弹幕。',
    abom: '紫色预警亮起时会呼叫重装保镖，可以先绕开增援。',
    wailer: '蓝圈提示声波蓄力，注意走位穿过环形弹幕的间隙。',
    tyrant: '冲刺结束后会震地，避开预测落点的金色圆环。',
    lighting: '追光会连续锁定三次，每次都在地上留下固定的金色落点。',
    kasumi: '看金色预警躲开星形光波。蓝圈是瞬移落点，粉圈出现时及时拉开距离。',
    tomori: '按数字躲开亮起的石子，回响过后可走回去。半血后加演第四拍。',
    rana: '第二、四跳会预判走位。猫爪亮起后变向，最后一跳避开金色琴弦。',
    yukina: '跟着金色缺拍穿过扩散的音环。各道音环的缺口方向不同。'
  };
  var byId = Object.create(null);
  var characters = entries.map(function (r) {
    var character = { id: r[0], name: r[1], band: r[2], file: directory + r[3] };
    byId[character.id] = character;
    return character;
  });
  function defaultLook(kit) {
    var encounters = G.WAVES.bossEncounters;
    var wave = Object.keys(encounters).find(function (key) { return encounters[key].kit === kit; });
    return wave ? byId[encounters[wave].look] : null;
  }
  G.BossCatalog = {
    characters: characters,
    tactic: function (id) { return tactics[id] || ''; },
    lookup: function (id) { return typeof id === 'string' ? byId[id] || null : null; },
    defaultLook: defaultLook,
    slots: function (raw) {
      var ids = Array.isArray(raw) ? raw : [];
      return G.WAVES.bossPool.map(function (_, index) {
        return G.BossCatalog.lookup(ids[index]) ? ids[index] : null;
      });
    },
    kits: function (raw) {
      var ids = Array.isArray(raw) ? raw : [];
      var pool = G.WAVES.bossPool;
      return pool.map(function (base, index) {
        return G.WAVES.bossKits.indexOf(ids[index]) >= 0 && ids[index] !== base ? ids[index] : null;
      });
    },
    kit: function (slot, id) {
      return G.WAVES.bossKits.indexOf(id) >= 0 ? id : G.WAVES.bossPool[slot];
    },
    definition: function (baseId, id) {
      var base = G.ENEMIES[baseId];
      var candidate = G.BossCatalog.lookup(id) || defaultLook(baseId);
      return candidate ? Object.assign({}, base, {
        name: candidate.name, bossLook: candidate
      }) : base;
    }
  };
})();
