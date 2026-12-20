const fs=require('fs');
const file=process.argv[2],dest=process.argv[3];
let html=fs.readFileSync(file,'utf8');
function swap(from,to){
  if(!html.includes(from))throw Error(from);
  html=html.replace(from,()=>to);
}
swap('<title>', '<title>自由试打 · ');
swap('var storageOK = true;', 'var storageOK = false;');
swap("window.localStorage.setItem('__bdz_probe', '1');", '/* 试打页只使用内存存档。 */');
swap("window.localStorage.removeItem('__bdz_probe');",'');
swap('window.__BDZ_READY__ = true;',`
    G.freePractice=true;
    G.Save.data.tower=G.Tower.validate({cleared:8,team:['sakiko','anon'],reserve:null});
    window.__BDZ_READY__ = true;`);
swap('opening(drawOnce);','opening(()=>G.TowerUI.open());');
swap('let floor=0,team=[]','let wave=0,trial=1,floor=0,team=[]');
swap("frame('星石之塔','<main>", "frame('自由试打 · 不存档','<main>");
swap("    const p=T.progress(),f=T.floors[floor],locked=floor>p.cleared;",`    const p=T.progress(),f=T.floors[floor],locked=floor>p.cleared;
    const hasTrap=!!G.Field.rules[floor][2];
    if(!hasTrap&&wave===27)wave=0;`);
swap('<button class="primary" data-start ',`<label>波次 <select id="twWave">'+[0,...(hasTrap?[27]:[]),...Array.from({length:26},(_,j)=>j+1)].map(w=>'<option value="'+w+'" '+(w===wave?'selected':'')+'>'+(w===27?'机关试炼':w===26?'25 波半血':w||'群怪试招')+'</option>').join('')+'</select></label><button class="primary" data-start `);
swap('    panorama(f);',`    panorama(f);
    find('#twWave').onchange=e=>{wave=Number(e.target.value);};`);
swap("    r.caption=null;r.captionT=0;",`    r.caption=null;r.captionT=0;
    if(!lesson&&!keepParty){
    const startWave=Number(document.getElementById('twWave')?.value||25);
    r.tower.halfTrial=startWave===26;r.tower.trapTrial=startWave===27;r.wave=r.tower.trapTrial?-1:Math.min(25,startWave)-1;
    const trialLevel=Number(document.getElementById('twTrial')?.value||0);
    if(trialLevel)for(const u of G.Tower.extras)if(team.includes(u.star))r.upgradeStacks[u.id]=Math.min(u.max,trialLevel);
    r.tower.freeTrial=true;r.tower.training=r.wave<0;
    if(r.tower.training)r.wave=0;
    r.phaseT=.65;r.musicScene.energy=100;
    r.stats.dmgMul*=1+r.wave*.115;
    }`);
swap('if (item.boss) { this.bossAlive = z;', 'if (item.boss) { if(this.tower?.halfTrial&&z.def.guardian)z.hp=z.hpMax*.5;this.bossAlive = z;');
swap('每层 25 波 · 逢 5 迎战<br>击败守层者后可编入队伍','V 换武器 · 开场满能量<br>伤害随起始波次提升');
swap('    const f=r.tower.floor,w=++r.wave,boss=w%5===0;',`
    if(r.tower.trapTrial){
      if(r.wave>0)return restart(r);
      const p=G.Player,f=r.tower.floor,d=r.tower.field,i=f.i;
      const spawn=(def,x,y)=>{
        const z=G.Zombies.spawn({...def,xp:0,coin:0},x,y,1,{});
        z.stunT=2.1;return z;
      };
      r.wave=1;r.phase='wave';r.waveTotal=3;r.spawnQueue=[];
      p.x=1200;p.y=i===0?757:816;
      let x=1136,y=816;
      if(i===0){
        x=1200;y=696;d.time=1.9+x/615-1.65;
      }else if(i===3){
        d.next=4.8;d.vents.push({x,y,rad:33,end:1.5,lit:false});
      }else{
        const n=d.nodes.reduce((a,b)=>G.dist2(a.x,a.y,1136,816)<G.dist2(b.x,b.y,1136,816)?a:b);
        x=n.x;y=n.y;
        if(i===7){d.time=5-n.phase;p.x=1232;}
      }
      r.bossAlive=spawn(G.TowerCombat.boss(f,5),x,y);
      for(const sign of [-1,1])spawn({...G.TowerCombat.mob(f,0,1),hp:210},x+sign*(i?25:59),y);
      r.cam.x=p.x-r.vw/2;r.cam.y=p.y-r.vh/2;
      r.toastMsg(G.Field.rules[i][0]+' · N 重练　P 看战报',f.color);
      return;
    }
    if(r.tower.training){
      const p=G.Player,f=r.tower.floor;
      r.wave=1;r.phase='wave';r.waveTotal=8;r.waveKilled=0;r.spawnQueue=[];
      r.skillCd=r.stageSkillCd=r.swapCd=0;
      if(r.tower.support)r.tower.support=G.Support.create(r.tower.support.id);
      for(let k=0;k<8;k++){
        const a=k*Math.PI/4;
        let d=97;
        while(d>28&&(G.World.blocked(p.x+d*Math.cos(a),p.y+d*Math.sin(a),8)||
          !G.World.lineClear(p.x,p.y,p.x+d*Math.cos(a),p.y+d*Math.sin(a))))d-=5;
        const mob={...G.TowerCombat.mob(f,k%2,2),hp:235,speed:k%2?16:18,xp:0,coin:0,dmg:2,shotDmg:2};
        const z=G.Zombies.spawn(mob,p.x+d*Math.cos(a),p.y+d*Math.sin(a),1,{});
        z.stunT=1.3;
      }
      r.toastMsg('V 换武器 · 清场重置技能冷却',f.color);
      return;
    }
    const f=r.tower.floor,w=++r.wave,boss=w%5===0;`);
swap('  Run.prototype.endWave = function () {',`  Run.prototype.endWave = function () {
    if(this.tower?.training){
      if(this.finale)G.Finale.finish(this);
      this.phase='rest';this.phaseT=1.3;this.hp=this.stats.hpMax;
      this.stageCast=this.tower.ultimate=null;this.tower.gear=G.Instruments.create();
      G.Bullets.reset();return;
    }`);

swap("      if (run.tower) waveLabel =", "      if(run.tower?.training)waveLabel=run.tower.trapTrial?'机关试炼 · N 重练':'群怪试招';else if (run.tower) waveLabel =");
swap("    find('#twWave').onchange=e=>{wave=Number(e.target.value);};",`
    const hint=find('.inherit'),orig=hint.textContent;
    function explain(){
      hint.textContent=wave===27?'机关试炼　·　观察机关命中小首领和两只小怪，尝试再次引怪。N 重练，P 查看本轮战报。':wave===0?'V 切换当前角色武器　·　8 只小怪围场，清场后回复体力并重置 Q、E、T 和换人冷却。':wave===26?'第 25 波 · 守层者半血登场，直接体验第二把武器。':orig;
    }
    find('#twWave').onchange=e=>{wave=Number(e.target.value);explain();};explain();`);
swap('if (!run.practice && !run.tutorial) {\n        var orbs = z.isBoss', 'if (!run.practice && !run.tutorial && !run.tower?.training) {\n        var orbs = z.isBoss');
swap('<p class="inherit">',`<div style="margin-top:10px"><label>试用专属强化　<select id="twTrial">'+[0,1,3].map((n,i)=>'<option value="'+n+'" '+(trial===n?'selected':'')+'>'+['无强化','两人各 4 张 · 1 级','两人各 4 张 · 满级'][i]+'</option>').join('')+'</select></label></div><p class="inherit">`);
swap("    startPreview(f.id,null);","    find('#twTrial').onchange=e=>{trial=Number(e.target.value);};startPreview(f.id,null);");
swap("    if (!halted && run && action('v'))", "    if (!halted && run?.tower?.trapTrial && G.Input.wasPressed('n')) { G.Input.clear();game.restartCurrent();acc=0;return; }\n    if (!halted && run && action('v'))");
fs.writeFileSync(dest,html);
