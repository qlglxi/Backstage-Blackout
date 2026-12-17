(function(){
  'use strict';
  const G=window.G,M=G.Music,root=document.getElementById('music-room');
  const $=id=>document.getElementById('music-'+id);
  let slot=0,db,preview,animation,ready=false;
  const files=new Map(),busy=new Set();
  const personal=G.localSet||{};
  function preset(id){
    const spec=personal[id];
    if(!spec)return null;
    const {bpm,start,title,encoded,type}=spec;
    const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(encoded):
      Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
    return {bpm,start,title,file:new Blob([bytes],{type})};
  }
  function status(text){$('status').textContent=text;}
  function openDB(){
    if(!db)db=new Promise((resolve,reject)=>{
      const req=window.indexedDB.open('backstage-songs',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('tracks');
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
    return db;
  }
  async function store(id,value){
    const conn=await openDB();
    await new Promise((resolve,reject)=>{
      const tx=conn.transaction('tracks','readwrite');
      const data=tx.objectStore('tracks');
      if(value)data.put(value,id);else data.delete(id);
      tx.oncomplete=resolve;
      tx.onabort=()=>reject(tx.error);
    });
  }
  async function read(id){
    const conn=await openDB();
    return new Promise((resolve,reject)=>{
      const req=conn.transaction('tracks').objectStore('tracks').get(id);
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
  }
  async function decode(blob){
    const decoder=new OfflineAudioContext(1,1,24000);
    const raw=await decoder.decodeAudioData(await blob.arrayBuffer());
    if(raw.duration<5)throw Error('歌曲不足 5 秒，请选择较长片段。');
    const buffer=decoder.createBuffer(1,raw.length,raw.sampleRate);
    const data=buffer.getChannelData(0);
    for(let i=0;i<raw.numberOfChannels;i++){
      const samples=raw.getChannelData(i);
      for(let j=0;j<data.length;j++)data[j]+=samples[j]/raw.numberOfChannels;
    }
    return buffer;
  }
  // 取前 60 秒的能量变化估计拍长，按 5 ms 步进查找第一拍。允许手动校准。
  function detect(buffer,boss){
    const rate=200,size=Math.round(buffer.sampleRate/rate);
    const src=buffer.getChannelData(0);
    const bins=new Float32Array(Math.min(60*rate,Math.floor(src.length/size)));
    let prev=0,peak=0;
    for(let i=0;i<bins.length;i++){
      let sum=0;
      for(let j=0;j<size;j++)sum+=src[i*size+j]**2;
      const level=Math.sqrt(sum/size);
      bins[i]=Math.max(0,level-prev);
      prev=level;peak=Math.max(level,peak);
    }
    if(peak<0.0005)throw Error('未检测到可听音频。');
    let bpm=120,best=-1;
    for(let b=boss?120:75;b<=(boss?220:180);b+=0.5){
      const period=rate*60/b;
      let score=0;
      for(let k=1;k<=4;k++){
        const gap=Math.round(k*period);
        for(let i=gap;i<bins.length;i++)score+=bins[i]*(bins[i-gap]+0.45*((bins[i-gap+1]||0)+(bins[i-gap-1]||0)))/k;
      }
      if(score>best){best=score;bpm=b;}
    }
    const period=60*rate/bpm;
    let start=0;best=-1;
    for(let i=0;i<period;i++){
      let score=0;
      for(let j=i;j<bins.length;j+=period){
        for(let d=-2;d<=2;d++)score+=(bins[Math.round(j)+d]||0)*(3-Math.abs(d));
      }
      if(score>best){best=score;start=i/rate;}
    }
    return {bpm,start};
  }
  function valid(audio,bpm,start){
    return Number.isFinite(bpm)&&bpm>=55&&bpm<=240&&Number.isFinite(start)&&start>=0&&audio.duration-start>=240/bpm;
  }
  async function restore(){
    if(!root)return;
    for(const {id} of M.scenes){
      if(M.local.has(id)||busy.has(id))continue;
      busy.add(id);
      try{
        const saved=window.indexedDB?await read(id).catch(()=>null):null;
        if(saved?.builtin)continue;
        const entry=saved||preset(id);
        if(!entry)continue;
        const audio=await decode(entry.file);
        if(!valid(audio,entry.bpm,entry.start))continue;
        files.set(id,entry.file);
        const song={audio,title:entry.title,bpm:entry.bpm,start:entry.start};
        G.Charts.forTrack(song);
        M.local.set(id,song);
      }catch(e){console.warn('无法载入音乐位 '+id,e);}
      finally{
        busy.delete(id);
        if(root.open){renderList();if(slot===id)details();}
      }
    }
  }
  async function save(id,entry){
    busy.add(id);
    if(entry){G.Charts.forTrack(entry);M.local.set(id,entry);}
    else {M.local.delete(id);files.delete(id);}
    try{
      const reset=personal[id]?{builtin:true}:null;
      await store(id,entry?{title:entry.title,bpm:entry.bpm,start:entry.start,file:files.get(id)}:reset);
      if(id===slot)status(entry?'谱面已生成并保存。试听时可查看音符，校准后会重新排谱。':'已恢复内置曲。');
    }catch(e){
      if(id===slot)status('浏览器存储不可用，修改仅本次有效。');
    }finally{
      busy.delete(id);renderList();if(id===slot)details();
    }
  }
  function stopPreview(){
    if(!preview)return;
    M.fade(preview);preview=null;
    cancelAnimationFrame(animation);
    $('preview').textContent='▶ 试听';
    drawChart(M.track(slot),4);
  }
  function enable(on){
    G.Save.data.pref.sound=on;G.Save.save();
    G.Sfx.setEnabled(on);
    $('enabled').checked=on;
    if(!on)stopPreview();
  }
  function drawChart(card,beat){
    const canvas=$('viz'),ctx=canvas.getContext('2d');
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.save();ctx.translate(canvas.width/2,canvas.height/2);
    ctx.fillStyle='#78728c';ctx.fillRect(-canvas.width/2,-2,canvas.width,4);
    ctx.strokeStyle=card.color;ctx.lineWidth=4;
    ctx.beginPath();ctx.arc(0,0,29,0,Math.PI*2);ctx.stroke();
    M.drawNotes(ctx,card,beat,canvas.width/2,128);
    ctx.restore();
  }
  function play(){
    if(preview){stopPreview();return;}
    enable(true);
    const card=M.track(slot);
    preview=M.start(card,0,G.Save.data.setlist.volume);
    if(!preview){status('浏览器未能开启音频。');return;}
    $('preview').textContent='■ 停止试听';
    function pulse(){
      if(!preview)return;
      const beat=(G.Sfx.ctx.currentTime-preview.origin)*card.bpm/60;
      drawChart(card,beat-G.Save.data.setlist.offset*card.bpm/60000);
      animation=requestAnimationFrame(pulse);
    }
    pulse();
  }
  function renderList(){
    const list=$('pairs');
    list.replaceChildren();
    for(let i=0;i<4;i++){
      const group=document.createElement('div');
      const tag=document.createElement('small');
      const n=(i-G.Save.data.setlist.first+4)%4;
      tag.textContent='SET 0'+(i+1)+'　 / 　第 '+(n*5+1)+'–'+(n*5+5)+' 波'+(n?'':'　·　首组');
      group.append(tag);
      for(const id of [i*2,i*2+1]){
        const card=M.track(id);
        const button=document.createElement('button');
        button.style.setProperty('--ink',card.color);
        button.dataset.scene=id;
        button.setAttribute('aria-pressed',String(id===slot));
        const code=document.createElement('small'),title=document.createElement('b'),desc=document.createElement('span');
        code.textContent=(card.boss?'BOSS':'LIVE')+'   /   '+card.bpm+' BPM';
        title.textContent=card.name;
        desc.textContent=(card.audio?'本地 · ':'')+card.title;
        button.append(code,title,desc);
        button.onclick=()=>{stopPreview();slot=id;status('');renderList();details();
          list.querySelector('[data-scene="'+slot+'"]').focus({preventScroll:true});};
        group.append(button);
      }
      list.append(group);
    }
  }
  function details(){
    const c=M.track(slot);
    $('side').style.setProperty('--ink',c.color);
    $('title').textContent=c.name;
    $('kind').textContent=(c.boss?'BOSS':'LIVE')+'  /  '+c.bpm+' BPM';
    $('effect').textContent='战斗合拍 4 次　'+c.effect;
    $('source').textContent=(c.audio?'本地曲目　':'内置原创曲　')+c.title;
    const source=personal[slot];
    $('recommend').textContent=source?(c.title===source.title?
      (source.note||'本机预设仅在此设备播放。'):'本机预设　'+source.title):
      '建议导入　'+(c.boss?'Ave Mujica':'MyGO!!!!!')+' · '+c.song;
    $('personal').hidden=!personal[slot];
    $('personal').disabled=busy.has(slot);
    $('preview').disabled=busy.has(slot);
    $('first').disabled=G.Save.data.setlist.first===Math.floor(slot/2);
    $('load').disabled=busy.has(slot);
    for(const id of ['bpm','start','save','default'])$(id).disabled=!c.audio||busy.has(slot);
    $('bpm').value=c.bpm;$('start').value=c.start||0;
    if(!preview)drawChart(c,4);
  }
  function sliders(){
    const opts=G.Save.data.setlist;
    $('volume').value=opts.volume;
    $('offset').value=opts.offset;
    $('vol').textContent=opts.volume+'%';
    $('ms').textContent=opts.offset+' ms';
  }
  function showMode(){
    const manual=G.Save.data.setlist.manual===true;
    $('manual').checked=manual;
    $('rule').textContent='普攻、滑步、Q 和 E 合拍提升评级，掉血重置。空格踩满 20 次按 R，倒数 3 秒后合圈按空格续拍，越接越快。'
      +(manual?'金圈需长按，青圈逐次按下。':'长音按起点即可。')+'PERFECT ±60 ms · GOOD ±120 ms。';
  }
  function mount(){
    ready=true;
    for(const grade of M.ranks){
      const row=document.createElement('div');
      row.style.setProperty('--ink',grade.color);
      const badge=document.createElement('b');
      badge.textContent=grade.letter;
      row.append(badge,grade.min+' 拍　×'+grade.mul.toFixed(2));
      $('ranks').append(row);
    }
    $('close').onclick=()=>root.close();
    root.addEventListener('close',stopPreview);
    $('preview').onclick=play;
    $('enabled').onchange=()=>enable($('enabled').checked);
    $('manual').onchange=()=>{
      G.Save.data.setlist.manual=$('manual').checked;
      G.Save.save();showMode();
    };
    $('first').onclick=()=>{
      G.Save.data.setlist.first=Math.floor(slot/2);
      G.Save.save();renderList();details();status('已调整首组，后续组按编号轮换。');
    };
    $('load').onclick=()=>{stopPreview();$('file').click();};
    $('personal').onclick=async()=>{
      const id=slot;
      stopPreview();busy.add(id);details();status('正在载入本机预设…');
      try{
        const {file,bpm,start,title}=preset(id);
        const audio=await decode(file);
        if(!valid(audio,bpm,start))throw Error('invalid preset');
        files.set(id,file);
        if(id===slot)stopPreview();
        await save(id,{audio,bpm,start,title});
      }catch(e){
        busy.delete(id);
        if(slot===id){details();status('本机预设无法播放，已保留现有曲目。');}
      }
    };
    $('file').onchange=async()=>{
      const f=$('file').files[0],id=slot;
      if(!f)return;
      $('file').value='';
      if(f.size>128*1024*1024){status('请选择小于 128 MB 的音频。');return;}
      busy.add(id);details();status('正在分析节拍、长音和连点…');
      try{
        const audio=await decode(f);
        const {bpm,start}=detect(audio,M.scenes[id].boss);
        files.set(id,f);
        if(slot===id)stopPreview();
        await save(id,{audio,bpm,start,title:f.name.replace(/\.[^.]+$/,'')});
      }catch(e){
        busy.delete(id);
        if(slot===id){details();status('未能导入。请使用可直接播放的 MP3、WAV、FLAC 或 OGG 文件。');}
      }
    };
    $('save').onclick=()=>{
      const entry=M.local.get(slot);
      const bpm=$('bpm').valueAsNumber,start=$('start').valueAsNumber;
      if(!entry||!valid(entry.audio,bpm,start)){status('BPM 需在 55 至 240 之间，第一拍后要留出至少一个小节。');return;}
      stopPreview();save(slot,{...entry,bpm,start});
    };
    $('default').onclick=()=>{stopPreview();save(slot,null);};
    for(const id of ['volume','offset'])$(id).oninput=()=>{
      G.Save.data.setlist[id]=Number($(id).value);
      sliders();G.Save.save();
      if(preview)preview.gain.gain.setTargetAtTime(G.Save.data.setlist.volume/100,G.Sfx.ctx.currentTime,0.015);
    };
    $('reset').onclick=()=>{G.Save.data.setlist.offset=0;sliders();G.Save.save();};
  }
  function open(){
    if(!root||root.open||G.game.screen!=='menu'||G.UI.screen!=='menu')return;
    if(!ready)mount();
    G.Input.clear();slot=2*G.Save.data.setlist.first;
    $('enabled').checked=G.Sfx.enabled;
    showMode();sliders();renderList();details();status('支持 MP3、WAV、FLAC、OGG。导入的音频仅保存在本机浏览器。');
    root.showModal();root.scrollTop=0;
  }
  G.MusicRoom={restore,open,detect,isOpen:()=>!!root?.open};
})();
