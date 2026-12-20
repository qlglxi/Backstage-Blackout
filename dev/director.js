'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),H=require('./harness');
const G=H.loadGame(H.buildSandbox()),D=G.Director;
test('分享链接只接受两种官方域名，编辑链接切换到放映模式',()=>{
  const site='https://live2d.sakiko.app/';
  assert.equal(D.shareLink('https://sakiko.app/#story=abcd12'),site+'#s=abcd12');
  assert.equal(D.shareLink(site+'?mode=theatre#story=z.ABc_12-'),site+'#show=z.ABc_12-');
  assert.equal(D.shareLink(site+'#show=u.Mmabc'),site+'#show=u.Mmabc');
  for(const v of ['javascript:alert(1)',site,'https://sakiko.app.evil/#s=abcd12',site+'#s=bad/','https://other.app/#show=abcd'])assert.equal(D.shareLink(v),'');
});
test('商店后、开场、200 个波前和 8 个通层节点不冲突，校验影片路径与节点',()=>{
  const scenes={opening:{text:'test'},chapter1:{video:'intro.webm'}};
  for(let f=0;f<8;f++)for(let w=1;w<=26;w++)scenes[D.key(f,w)]={text:'ok'};
  assert.equal(Object.keys(D.parse({version:1,scenes})).length,210);
  for(const v of [{'F1/26':{text:'x'}},{'F2/1':{video:'../a.mp4'}},{opening:{link:'https://example.org/'}},{opening:{}}])assert.throws(()=>D.parse({version:1,scenes:v}));
});
test('空节点不阻塞开波，文字备用支持对白与旁白',()=>{
  let n=0;D.play('F1/1',()=>n++);assert.equal(n,1);
  const p=D.lines(' A：test\n\nB');assert.equal(p.length,2);assert.equal(p[0].who,'A');assert.equal(p[1].text,'B');
});
