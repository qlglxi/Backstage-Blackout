// 星石之塔：每次只创建一层的战斗。存档只保存可验证的角色、卡片 ID 和层间检查点。
(function(){
  'use strict';
  const G=window.G;
  const floors=[
    ['拾遗之森','misumi-uika','初华','#ffcc89','#1c223a','#43456a','星轨','落日试映','逆光拨弦 群鸥回旋 灯塔扫光 海上星雨','bolt fan beam meteor','鹅卵石精怪 枫叶石精怪','企鹅石将军 落叶收藏家 巨型石头人 巨型独角仙',0,24,.32],
    ['潮汐水庭','nagasaki-soyo','爽世','#68e8e1','#0e2b3a','#21667a','潮歌','潮汐和声','涟漪双音 潮汐牵引 深海低鸣 满潮回旋','duet pull nova spiral','透明水母 泡泡金鱼 茶杯寄居蟹 绣球花精灵 失落的音符 镜面人偶','巨型茶杯蟹 绣球花女王 双生水母 深海鲸影',3,31,.41],
    ['萤火竹林','kaname-rana','乐奈','#c6ee89','#132f2c','#38644b','猫步','疾风追弦','猫爪扫弦 竹影突袭 飞叶三奏 野猫夜行','slash rush fan storm','竹叶狸 纸羽鸮','藏风狸 折竹斧 响叶鸮 月下山君',1,35,.39],
    ['熔岩铸厂','shiina-taki','立希','#ff9958','#311b2a','#794032','鼓火','过载重拍','鼓槌重击 倒带震荡 质检落槌 小样重放','hammer nova meteor cross','炉心蟹 齿轮蝠','熔铁钳 轧钢轮 气锤王 炉心巨像',5,44,.49],
    ['极光冰殿','yukina-minato','友希那','#afb8ff','#192942','#375981','霜华','冰晶共振','冰晶穿音 雪花六芒 冻结咏叹 极夜圣歌','lance radial frost choir','雪晶灵 霜翼','碎冰爪 霜卫 结晶师 白夜王',6,33,.41],
    ['倒悬游园','kokoro-tsurumaki','心','#ffdd67','#301e43','#714371','彩球','彩幕巡游','彩球散音 惊喜礼炮 花车巡回 笑颜烟火','scatter cross spiral burst','兔气球 小丑盒','发条兔 狂欢车 魔术箱 幕后人',7,19,.34],
    ['月蚀花房','wakaba-mutsumi','睦','#f6a5e7','#271d35','#684862','荆棘','月下蔷薇','蔷薇弦刃 月蚀荆棘 花瓣切线 暗月绽放','blade bloom beam garden','绒刺球 薄翼蛾','花萼兽 蔓刃 荆棘后 夜蛾王',9,36,.42],
    ['星图天文台','takamatsu-tomori','灯','#86d9ff','#141931','#343f72','星石','群星引力','寻星石 星尘落点 行星引力 万有星图','seek meteor pull galaxy','浮星核 星环灵','双子星 环行者 星盘守卫 食星者',8,28,.38]
  ].map(([title,id,short,color,base,trim,prefix,deck,names,patterns,mobs,mini,style,dmg,cd],i)=>{
    const look=G.BossCatalog.lookup(id),moves=names.split(' '),types=patterns.split(' ');
    G.CHARS[id]={...G.CHARS.sakiko,id,name:look.name,short,color,look,moves,types,rank:i,
      hpMax:types[0]==='hammer'?178:types[0]==='slash'?161:144,speed:148+i%3*7,dmg,cd,
      crit:.06,pierce:0,range:['slash','hammer','blade'].includes(types[0])?78:340,
      weaponName:moves[0],skill:{id:'awaken',key:'Q',name:moves[1],cd:6+i%3,dur:.33},
      stageSkill:{name:moves[2],cd:12+i%3,range:76+i%3*6,placement:152,damage:.78,interval:.34}};
    return {i,title,id,look,color,base,trim,prefix,deck,style,mobs:mobs.split(' '),mini:mini.split(' ')};
  });
  // 武器、卡牌和支援以原始角色序号索引，不随楼层顺序改变。
  const kitIds=floors.map(f=>f.id),first=kitIds[7];
  // 枫叶装只挂在拾遗之森守层者上，编队、可操作角色沿用自己的外观。
  const mapleBoss={...G.CHARS[first].look,id:first+'-maple',maple:true,file:G.MapleAlbum.art.pixel};
  const kasumi='kasumi-toyama',rana=kitIds[2],taki=kitIds[3],uika=kitIds[0];
  const roster=['anon','sakiko',first,kitIds[1],taki,uika,...kitIds.slice(4,7),rana];
  // Old saves can still equip Kasumi. She uses the original star kit.
  const oldLook=G.BossCatalog.lookup(kasumi);
  G.CHARS[kasumi]={...G.CHARS[uika],id:kasumi,short:'香澄',name:oldLook.name,look:oldLook,color:'#ff889e'};
  function members(){return progress().legacyKasumi?[...roster,kasumi]:roster;}
  const cardHero=id=>id===kasumi?uika:id;
  const themes=G.Signature.init(floors),extras=themes.flatMap(d=>d.picks);
  Object.assign(floors[0],{id:first,look:mapleBoss,deck:floors[7].deck,
    color:'#ffb56b',base:'#263c36',trim:'#59766b',prefix:'枫叶'});
  const hero=id=>({id,look:G.CHARS[id].look,deck:themes.find(t=>t.hero===id).name});
  Object.assign(floors[2],hero(taki),{title:'节拍工厂',color:'#ffad68',base:'#202734',trim:'#52596a',prefix:'返工',
    mobs:['发条节拍器','飞轮音盒','铆钉工蜂','废谱纸团'],mini:['领班节拍器','试听机','胶带卷王','返工大印章']});
  Object.assign(floors[3],hero(uika),{title:'落日片场',color:'#ffce8e',base:'#202b48',trim:'#566b83',prefix:'逆光',
    mobs:['抢镜海鸥','追光水母','场记板蟹','空镜胶卷'],mini:['面包大盗','白昼反光板','失控风机','满房接驳船']});
  Object.assign(floors[7],hero(rana));
  const general=G.UPGRADES.filter(u=>!u.charOnly);
  const byId=new Map([...G.UPGRADES,...extras].map(u=>[u.id,u]));
  function cards(r){return general.concat(extras.filter(u=>r.tower.team.some(k=>cardHero(k)===u.star)));}
  function cleanCards(raw,max){
    const out={};
    for(const [id,n] of Object.entries(raw||{})){
      const u=byId.get(id);
      if(!u||id==="heal"||!Number.isSafeInteger(n)||n<=0)continue;
      if(Object.keys(out).length>=max)break;
      out[id]=Math.min(n,u.max||999);
    }
    return out;
  }
  function validate(v={}){
    const n=Number.isInteger(v?.cleared)?G.clamp(v.cleared,0,floors.length):0;
    const legacyRana=v?.legacyRana===true||(v?.storyVersion!==2&&(n>=3||v?.awakened===rana));
    const legacyKasumi=v?.legacyKasumi===true||(v?.storyVersion!==2&&(n>=8||v?.awakened===kasumi))||(v?.legacyKasumi==null&&(n>=1||v?.awakened===kasumi));
    const awakened=floors[n]&&floors[n].id===v?.awakened?v.awakened:null;
    const heroes=roster.filter((id,i)=>i<2+n||id===awakened||(legacyRana&&id===rana));
    if(legacyKasumi)heroes.push(kasumi);
    const team=Array.isArray(v?.team)?[...new Set(v.team.filter(id=>heroes.includes(id)))].slice(0,2):[];
    const kept=Array.from({length:n+1},(_,i)=>cleanCards(v?.kept?.[i],i?i+4:0));
    for(let i=1;i<kept.length;i++){
      if(points(kept[i])>2*budget(i-1))kept[i]={};
    }
    const p=v?.pending;
    const pending=p&&Number.isInteger(p.floor)&&p.floor>=0&&p.floor<n?{floor:p.floor,stacks:cleanCards(p.stacks,byId.size)}:null;
    const weapons=heroes.filter(id=>Array.isArray(v?.weapons)&&v.weapons.includes(id));
    const pair=team.length===2?team:['sakiko','anon'];
    const reserve=heroes.includes(v?.reserve)&&!pair.includes(v.reserve)?v.reserve:null;
    const maplePhoto=n>0&&v?.maplePhoto===true;
    const mapleCover=maplePhoto&&[0,1,2].includes(v?.mapleCover)?v.mapleCover:0;
    const returnPhoto=n>0&&!pending&&v?.returnPhoto===true;
    const photos=[2,3].filter(i=>i<n&&v?.photos?.includes(i));
    const homecoming=[2,3].includes(v?.homecoming)&&v.homecoming<n&&!pending?v.homecoming:null;
    const base=v?.base?{...v.base}:null;
    if(v?.storyVersion!==2&&base&&n>=3){
      for(const k of ['mood','staff'])if(base[k]){
        const old={...base[k]};base[k]={...old,4:old[5],5:undefined,9:old[4]};
      }
    }
    return {storyVersion:2,photos,homecoming,legacyRana,base:G.Residence.validate(base,n),maplePhoto,mapleCover,returnPhoto,learned:v?.learned===true,weapons,cleared:n,legacyKasumi,awakened,team:pair,reserve,kept,pending};
  }
  function progress(){return G.Save.data.tower ||= validate();}
  function inheritance(i){
    const p=progress();
    return p.kept[i===0&&p.cleared===floors.length?floors.length:i]||{};
  }
  function available(id){
    const p=progress(),i=roster.indexOf(id);
    if(id===kasumi)return !!p.legacyKasumi;
    return i>=0&&(i<p.cleared+2||id===p.awakened||id===rana&&p.legacyRana);
  }
  function decks(){
    return [{name:'当前卡池',ids:null,tip:G.Pools.active().name},...themes];
  }
  function start(i,team,deck=0,reserve=null,{lesson=false,keepParty=false}={}){
    const p=progress(),floor=floors[i],pool=decks()[deck];
    if(((p.returnPhoto||p.homecoming!=null)&&!G.freePractice)||!floor||!pool||i>p.cleared||(!lesson&&p.pending)||!Array.isArray(team)||team.length!==2||
       team[0]===team[1]||team.some(id=>!available(id))||pool.hero&&!available(pool.hero)&&!team.some(k=>cardHero(k)===pool.hero))return false;
    if(reserve!==null&&(!available(reserve)||team.includes(reserve)||pool.hero===reserve))return false;
    if(!lesson&&!keepParty){p.team=team.slice();p.reserve=reserve;G.Save.save();}
    if(reserve)G.Sprites.preloadBoss(G.CHARS[reserve].look);
    for(const id of team)G.Sprites.preloadBoss(G.CHARS[id].look);
    G.Sprites.preloadBoss(floor.look);
    G.game.startRun(team[0],null,false,{floor,team:team.slice(),support:G.Support.create(reserve),deck,focus:team.some(k=>cardHero(k)===pool.hero)?pool.hero:null,weapons:[...(p.weapons||[])],traces:[],pulses:[],casts:[],gear:G.Instruments.create()});
    const r=G.game.run;
    const ids=pool.ids?new Set(pool.ids.filter(k=>!byId.get(k)?.star)):r.cardPool?.ids;
    if(ids)r.cardPool={name:pool.ids?pool.name:r.cardPool.name,ids:new Set([...ids,...extras.filter(u=>team.some(k=>cardHero(k)===u.star)).map(u=>u.id)])};
    r.caption=null;r.captionT=0;
    for(const [id,n] of Object.entries(lesson?{}:inheritance(i))){
      const u=byId.get(id);
      if(!u)continue;
      r.cardSources.inherited[id]=n;
      for(let k=0;k<n;k++){u.apply(r);r.upgradeStacks[id]=k+1;}
    }
    if(!lesson&&!keepParty)G.Residence.apply(r);
    r.hp=r.stats.hpMax;
    r.toastMsg('第 '+(i+1)+' 层 · '+floor.title+(r.tower.meal?'　'+r.tower.meal:''),floor.color);
    return true;
  }
  function restart(r){const t=r.tower;return start(t.floor.i,t.team,t.deck,t.support?.id??null);}
  function wave(r){
    const f=r.tower.floor,w=++r.wave,boss=w%5===0;
    const queue=[];
    const n=w===25?0:Math.ceil((4+w*.72)*(boss?.5:1));
    for(let j=0;j<n;j++){
      const type=f.i===1?G.Tide.type(j,w):f.i===2||f.i===3?(j+w)%Math.min(4,1+Math.ceil(w/5)):j%4===0&&w>1?1:0;
      const def=G.TowerCombat.mob(f,type,w);
      queue.push({def,t:.15+j*Math.max(.18,.48-w*.012),elite:w>7&&j%10===5});
    }
    let name='';
    if(boss){
      const def=G.TowerCombat.boss(f,w);
      queue.push({def,t:.6,boss:true});name=' · '+def.name;
    }
    r.spawnQueue=queue.sort((a,b)=>a.t-b.t);r.waveTotal=queue.length;
    r.waveKilled=r.waveLost=r.lastEntrance=r.spawnTimer=r.phaseT=0;r.phase='wave';
    G.Riffs.emit(r,'wave',w);
    r.toastMsg(f.title+'  '+w+' / 25'+name,f.color);
    if(f.i===2)G.FactoryStory.start(r);
    if(boss)G.Sfx.boss();else G.Sfx.wave();
  }
  function awaken(r){
    const p=progress(),id=r.tower.floor.id;
    if(!available(id)){p.awakened=id;G.Save.save();}
    r.tower.victory=true;
    r.toastMsg('星之力唤醒了'+G.CHARS[id].name,G.C.gold);
  }
  function complete(r){
    if(!r.tower.victory||r.ended)return;
    const i=r.tower.floor.i,p=progress();
    if(i>=p.cleared){p.cleared=i+1;p.awakened=null;}
    p.base=G.Residence.validate(p.base,p.cleared);
    p.pending={floor:i,stacks:cleanCards(r.upgradeStacks,byId.size)};
    r.settleRun(true);
    G.game.toMenu();
    if((i===2||i===3)&&!G.freePractice&&document.getElementById('ringChapters')){
      const curtain=()=>G.Director.play(G.Director.key(i,26),()=>G.TowerUI.reward(r));
      // 高伤害直接越过半血线的情况，补齐后半场，再进入安可。
      if(!r.tower.interlude){r.tower.interlude=true;G.RingStory.play([G.RingStory.half[i]],curtain)}
      else if(i===2)G.FactoryStory.coda(r,curtain);
      else if(r.tower.field?.cover>=2)G.RingStory.play([50.8],curtain);
      else curtain();
    }else if(i<2&&!r.tower.interlude&&!G.freePractice&&document.getElementById('ringChapters')){
      r.tower.interlude=true;
      G.RingStory.play([G.RingStory.half[i]],()=>G.TowerUI.reward(r));
    }else G.TowerUI.reward(r);
  }
  // 半点作为最小单位，按所选等级重新计费。
  const budget=floor=>5+floor;
  function cost(level){return level>0?level+1:0;}
  function points(chosen){return Object.values(chosen).reduce((n,level)=>n+cost(level),0);}
  function keep(chosen){
    const p=progress(),pending=p.pending;
    if(!pending||!chosen||typeof chosen!=='object'||Array.isArray(chosen))return false;
    const {floor,stacks}=pending;
    for(const [id,n] of Object.entries(chosen)){
      if(!Object.hasOwn(stacks,id)||!Number.isInteger(n)||n<=0||n>stacks[id])return false;
    }
    if(points(chosen)>2*budget(floor))return false;
    p.kept[floor+1]={...chosen};
    if(floor===0&&!G.freePractice)p.returnPhoto=true;
    if((floor===2||floor===3)&&!G.freePractice&&typeof document!=='undefined'&&document.getElementById('ringChapters'))p.homecoming=floor;
    p.pending=null;G.Save.save();return true;
  }
  G.Tower={members,cardHero,kitIds,inheritance,budget,points,cost,floors,roster,cards,byId,extras,validate,progress,available,decks,start,restart,wave,awaken,complete,keep};
})();
