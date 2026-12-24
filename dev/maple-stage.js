'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),H=require('./harness');
const env=H.buildSandbox();
Object.assign(env.sandbox,{TextEncoder,btoa});
const G=H.loadGame(env),nodes=Object.values(G.TowerStory.templates).filter(x=>x.theatre);
const doc=G.Sakiko.project(nodes,G.StageBackgrounds,true);
test('九场剧场 · 分布在五个节点，工程保留全部对白与手机事件',()=>{
  assert.equal(nodes.map(s=>s.key).join(','),'chapter1,opening,F1/20,F1/25,F1/after');
  const parts=doc.chapters[0].scenes;
  assert.equal(parts.length,9);
  assert.equal(parts.map(s=>s.lines.length).join(','),'16,33,22,20,27,14,16,27,17');
  assert.equal(parts.flatMap(s=>s.lines.map(l=>l.text)).join('|'),nodes.flatMap(s=>s.pages.map(p=>p.text)).join('|'));
  assert.ok(parts[2].layers.some(l=>l.clips.some(c=>c.phone?.events.some(e=>e.text==='进入星石之塔。'))));
});
test('人偶舞台 · 校服演员、动作、发言和图层引用有效',()=>{
  for(const s of doc.chapters[0].scenes){
    const ids=new Set(s.cast.map(a=>a.id));
    assert.ok(s.cast.every(a=>a.modelId.endsWith('_school_winter_hs_1st')));
    assert.ok(s.cast.some(a=>a.modelId.includes('sakiko')));
    for(const id of ids){
      assert.ok(s.tracks[id].motions.length>0);
      assert.ok(s.tracks[id].faces.every(f=>f.dur>0));
    }
    for(const l of s.lines)if(['丰川祥子','高松灯','千早爱音'].includes(l.speakerName))assert.ok(ids.has(l.speakerId));
    for(const c of s.layers.flatMap(l=>l.clips))if(c.image)assert.ok(doc.bundle.images.some(i=>i.id===c.image.id&&i.dataUrl.startsWith('data:image/')));
  }
});
test('内置在线演出 · 每个场次均可单独开始，后半段不会回放前半段',()=>{
  for(const part of nodes){
    for(const n of new Set(part.pages.map(p=>p.n))){
      const pages=part.pages.filter(p=>p.n>=n);
      const pack=G.Sakiko.project([{...part,pages}],G.StageBackgrounds);
      assert.equal(pack.chapters[0].scenes[0].lines[0].text,pages[0].text);
      assert.ok(G.Sakiko.link(pack).length<2000000);
    }
  }
});

test('日语配音 · 每句人声都在中文字幕时段内，并能找到唯一的音频素材',()=>{
  const clips=doc.bundle.audios,ids=new Set(clips.map(x=>x.id));
  assert.equal(ids.size,clips.length);
  const pages=nodes.flatMap(x=>x.pages);
  let count=0;
  for(const page of pages){
    const key=page.n+'-'+page.line,id='jp_'+page.n+'_'+page.line;
    const shouldSpeak=(['A','S','T'].includes(page.id)&&!/^[…！]+$/.test(page.text));
    assert.equal(ids.has(id),shouldSpeak,key);
    if(!shouldSpeak)continue;
    count++;
    const scene=doc.chapters[0].scenes[page.n-1],line=scene.lines[page.line-1];
    const voice=scene.layers.flatMap(l=>l.clips).filter(c=>c.audio?.id===id);
    assert.equal(voice.length,1);
    const c=voice[0],a=clips.find(x=>x.id===id);
    assert.ok(c.start>=line.start&&c.start+c.dur<=line.start+line.dur,key);
    assert.ok(a.dur>.11&&a.peaks.some(p=>p>.1)&&a.dataUrl.startsWith('data:audio/mpeg;base64,'));
    assert.equal(Buffer.from(a.dataUrl.split(',')[1],'base64').length,a.size);
  }
  assert.equal(count,clips.length);
});
test('关闭配音保留原字幕和音效',()=>{
  const silent=G.Sakiko.project(nodes,G.StageBackgrounds,true,false);
  assert.equal(silent.bundle.audios.length,0);
  assert.equal(JSON.stringify(silent.chapters[0].scenes.map(s=>s.lines.map(({id,...line})=>line))),JSON.stringify(doc.chapters[0].scenes.map(s=>s.lines.map(({id,...line})=>line))));
  const sfx=silent.chapters[0].scenes.flatMap(s=>s.layers.flatMap(l=>l.clips)).filter(c=>c.audio);
  assert.ok(sfx.length&&sfx.every(c=>c.audio.id.startsWith('official-audio:')));
});

test('语音归属 · 角色、中文、录音一一对应，守层者标题不说话',()=>{
  const keys=new Set();
  for(const p of nodes.flatMap(s=>s.pages)){
    if(!p.cue)continue;
    assert.ok(!keys.has(p.cue));
    keys.add(p.cue);
    assert.equal(G.mapleVoice(p).actor,p.id);
    assert.equal(G.mapleVoice(p).zh,p.text);
    assert.equal(G.mapleVoice({...p,text:'替换台词'}),null);
    assert.equal(G.mapleVoice({...p,id:'wrong'}),null);
  }
  assert.equal(keys.size,Object.keys(G.MapleVoices).length);
  const act=doc.chapters[0].scenes[7];
  assert.equal(act.lines.at(-2).speakerId,'');
  assert.equal(act.lines.at(-1).speakerName,'高松灯');
  assert.ok(act.cast.find(c=>c.id===act.lines.at(-1).speakerId).modelId.includes('tomori'));
});
test('连播 · 各起点只有一条对应场次的日语轨，检查每个句首和结尾',()=>{
  for(const part of nodes)for(const n of new Set(part.pages.map(p=>p.n))){
    const pages=part.pages.filter(p=>p.n>=n),acts=new Set(pages.map(p=>p.n));
    const pack=G.Sakiko.project([{...part,pages}],G.StageBackgrounds,false,true,true);
    assert.ok(G.Sakiko.link(pack).length<2000000);
    const scene=pack.chapters[0].scenes[0],mixes=scene.layers.flatMap(l=>l.clips).filter(c=>c.audio?.id.startsWith('mix_'));
    assert.equal(mixes.length,acts.size);
    assert.equal(pack.bundle.audios.length,acts.size);
    let last=-1;
    for(const m of acts){
      const sheet=G.MapleSpeech[m],clip=mixes.find(c=>c.audio.id==='mix_'+m+'_'+sheet.rev);
      assert.ok(clip.start>last);
      last=clip.start+clip.dur;
      assert.equal(pack.bundle.audios.find(a=>a.id===clip.audio.id).dataUrl,sheet.src);
      for(const [cue,actor,t] of sheet.cues){
        const i=pages.findIndex(p=>p.cue===cue),p=pages[i],line=scene.lines[i];
        assert.equal(p.id,actor);
        assert.equal(line.speakerName,p.who);
        const at=clip.start+t/100;
        assert.ok(Math.abs(at-line.start-p.lead)<.002,cue);
        assert.ok(at+G.mapleVoice(p).dur+.20<line.start+line.dur,cue);
      }
    }
  }
});
test('连播 · 换台词后不会继续播旧声，关闭配音不会留下合并轨',()=>{
  const part=nodes[3],pages=part.pages.map(p=>p.cue==='8-27'?{...p,text:'新对白'}:p);
  const packed=G.Sakiko.project([{...part,pages}],G.StageBackgrounds,false,true,true);
  assert.ok(!packed.bundle.audios.some(a=>a.id.startsWith('mix_8_')||a.id==='jp_8_27'));
  assert.equal(G.Sakiko.project([part],G.StageBackgrounds,false,false,true).bundle.audios.length,0);
});
