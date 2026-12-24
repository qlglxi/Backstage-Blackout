'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),H=require('./harness');
const G=H.loadGame(H.buildSandbox()),T=G.Tower,Z=G.Zombies,P=G.Player;
const forest=T.floors[0],tomori='takamatsu-tomori';
test('拾遗之森 · 关底与角色卡组对应，旧档保留香澄',()=>{
  assert.equal(forest.id,tomori);
  assert.equal(T.decks().find(d=>d.hero===tomori).name,forest.deck);
  assert.equal(G.CHARS[tomori].instrument.name,'拾星话筒');
  const v=T.validate({cleared:1,team:['kasumi-toyama','anon'],weapons:['kasumi-toyama']});
  assert.equal(v.team[0],'kasumi-toyama');
  G.Save.data.tower=T.validate(v);
  assert.equal(T.available('kasumi-toyama'),true);
  assert.equal(T.available(tomori),true);
  G.Save.data.tower=T.validate({cleared:1,legacyKasumi:false});
  assert.equal(T.available('kasumi-toyama'),false);
  assert.equal(T.available(tomori),true);
});
test('拾遗之森 · 开场、四次短对白、独角仙漫画、关底与唤醒',()=>{
  const s=G.TowerStory.templates;
  for(const k of ['chapter1','opening','F1/5','F1/11','F1/16','F1/20','F1/21','F1/25','F1/after']){
    assert.ok(s[k].pages.every(p=>p.text&&p.who!==undefined));assert.equal(G.Director.configured(k),!['F1/16','F1/21','F1/25'].includes(k));
  }
  assert.equal(s['F1/20'].place,'comic');
  assert.equal(G.Director.configured('F1/19'),true);
  assert.equal(G.TowerCombat.boss(forest,20).name,'巨型独角仙');
  assert.equal(G.TowerCombat.boss(forest,25).name,'高松灯');
});
test('离我远一点 · 只对昆虫生效，换人后沿用出手角色，灼烧不重复放大',()=>{
  G.Save.data=G.Save.defaults();G.Save.data.tower=T.validate();
  assert.ok(T.start(0,['anon','sakiko']));
  const r=G.game.run;r.stats.crit=0;r.phase='wave';r.wave=20;
  const make=w=>Z.spawn(G.TowerCombat.boss(forest,w),P.x+22,P.y,20,{});
  const hit=(w,show=true,source)=>{const z=make(w);const hp=z.hp;Z.damage(z,20,r,show,source);return hp-z.hp;};
  assert.equal(hit(20),27);
  for(const w of [5,10,15,25])assert.equal(hit(w),20);
  assert.equal(hit(20,false,'burn'),20);
  assert.equal(hit(20,true,'sakiko'),20);
  r.swapChar();assert.equal(r.charId,'sakiko');
  assert.equal(hit(20),20);assert.equal(hit(20,true,'anon'),27);
});
