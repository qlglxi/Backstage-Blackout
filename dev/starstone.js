'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),H=require('./harness');
const env=H.buildSandbox(),G=H.loadGame(env),R=G.RingStory,book=G.StarBook;
for(const file of fs.readdirSync(path.join(H.ROOT,'assets/tower-050'))){
  if(file.endsWith('.js'))vm.runInContext(fs.readFileSync(path.join(H.ROOT,'assets/tower-050',file),'utf8'),env.sandbox);
}
test('F1 第九波遇见灯，第 25 波不再触发旧的初见',()=>{
  assert.deepEqual(Array.from(R.waves['F1/9']),[7,7.05]);
  assert.equal(G.Director.configured('F1/25'),false);
  let resumed=0;
  G.Director.play('F1/25',()=>resumed++);
  assert.equal(resumed,1);
});
for (let f=1;f<=4;f++){
  const scenes=R.sequence(f);
  test('F'+f+' 幕次、四格与实战触发顺序',()=>{
    assert.equal(scenes.length,[27,22,18,20][f-1]);
    const n=scenes.map(s=>s.n);
    const ids=f===1?[1,5]:[];
    for(let wave=1;wave<=25;wave++)ids.push(...(R.waves['F'+f+'/'+wave]||[]));
    ids.push(R.half[f-1],...R.waves['F'+f+'/after']);
    if(f===1)ids.push(10,11,12,13,14,15,16,17,18,18.1,19);
    assert.deepEqual(ids,Array.from(n));
    assert.equal(scenes.filter(s=>s.mid).length,1);
    const art=scenes.filter(s=>!s.theatre);
    assert.equal(art.length,[3,3,2,3][f-1]);
    for(const s of art){
      assert.equal(s.pages.length,4);
      assert.ok(fs.readFileSync(path.join(H.ROOT,R.covers[s.n])).subarray(1,4).toString()==='PNG');
    }
  });
  test('F'+f+' 配音、字幕、舞台导出和无声行',()=>{
    let count=0;
    for(const s of scenes.filter(s=>s.theatre)){
      const project=G.Sakiko.project([s],G.StageBackgrounds,false,true,false);
      const scene=project.chapters[0].scenes[0];
      assert.equal(scene.lines.length,s.pages.length);
      const cues=scene.layers.flatMap(layer=>layer.clips).filter(c=>c.audio?.id.startsWith('jp_'));
      assert.equal(cues.length,s.pages.filter(p=>p.timed).length);
      for(const [i,p] of s.pages.entries()){
        assert.equal(scene.lines[i].text,p.text);
        const clip=G.mapleVoice(p);
        if(!p.timed){assert.ok(!clip);continue}
        assert.ok(clip,p.cue);
        assert.equal(clip.jp,p.jp);
        assert.equal(clip.actor,p.id);
        assert.equal(clip.zh,p.text);
        assert.ok(clip.src.startsWith('data:audio/mpeg;base64,'));
        assert.equal(Buffer.from(clip.src.split(',')[1],'base64').length,clip.size);
        const event=cues.find(c=>c.audio.id==='jp_'+p.cue.replace('-','_'));
        const line=scene.lines[i];
        assert.ok(event&&event.start>=line.start-.001&&event.start+event.dur<=line.start+line.dur+.01,p.cue);
        count++;
      }
    }
    assert.equal(count,[451,396,399,358][f-1]);
  });
}
test('15 段地下室日常有完整语音',()=>{
  assert.equal(book.rooms.length,15);
  for(const scene of book.rooms)for(const p of scene.pages)if(p.timed)assert.ok(G.mapleVoice(p)?.src,p.cue);
});
