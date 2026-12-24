// 星石之塔 · 剧情编排。挂接关系与战斗存档分开保存，空节点不创建播放器。
(function(){
  'use strict';
  const G=window.G,root=document.getElementById('twDirector');
  const studio='https://live2d.sakiko.app/',storeKey='backstage.story.v1';
  const key=(floor,wave)=>'F'+(floor+1)+'/'+(wave===26?'after':wave);
  const validKey=k=>/^(?:opening|chapter1|F[1-8]\/(?:[1-9]|1\d|2[0-5]|after))$/.test(k);
  const $=q=>root.querySelector(q);
  const videos=new Map();
  let japaneseVoice;
  function shareLink(value){
    // 只接受官方站点生成的剧情片段。编辑链接切换成放映链接，保留长链接的大小写。
    const m=/^https:\/\/(?:live2d\.)?sakiko\.app\/?(?:\?[^#\s]*)?#(s|show|story)=([a-zA-Z0-9]{4,32}|[zu]\.[A-Za-z0-9_-]+)$/.exec(String(value).trim());
    if(!m||m[1]==='s'&&m[2].includes('.'))return '';
    return studio+(m[2].includes('.')?'#show=':'#s=')+m[2];
  }
  function clean(v){
    if(!v||typeof v!=='object'||Array.isArray(v))throw Error('节点内容无效');
    const src=String(v.link||'').trim(),link=shareLink(src);
    if(src&&!link)throw Error('请粘贴人偶舞台的演出分享链接，含 #s=、#show= 或 #story=。');
    const video=String(v.video||'');
    if(video&&!/^[^\\/:*?"<>|\x00-\x1f]+\.(mp4|webm)$/i.test(video))throw Error('请选择 MP4 或 WebM 影片。');
    if(video&&src)throw Error('一个节点只能选择一种播放方式。');
    const text=String(v.text||'').trim();
    if(!link&&!video&&!text)throw Error('请先添加分享链接、影片或对白。');
    const entry={title:String(v.title||'').trim().slice(0,48),text};
    if(link)entry.link=link;
    if(video){entry.video=video;if(typeof v.ref==='string')entry.ref=v.ref;}
    return entry;
  }
  function parse(o){
    if(!o||o.version!==1||!o.scenes||typeof o.scenes!=='object'||Array.isArray(o.scenes))throw Error('请选择从剧情编排导出的 JSON。');
    const out={};
    for(const [k,v] of Object.entries(o.scenes)){
      if(!validKey(k))throw Error('不存在的剧情节点');
      out[k]=clean(v);
    }
    return out;
  }
  let scenes={},storageOK=true;
  try{
    const s=window.localStorage.getItem(storeKey);
    if(s)scenes=parse(JSON.parse(s));
  }catch{storageOK=false;}
  function commit(next){
    scenes=next;
    try{window.localStorage.setItem(storeKey,JSON.stringify({version:1,scenes}));storageOK=true;}
    catch{storageOK=false;}
    return storageOK?'已保存在当前浏览器。':'浏览器存储不可用，本次打开有效。请导出备份。';
  }
  function lines(text){
    return text.split(/\r?\n/).map(l=>l.trim()).filter(Boolean).map(l=>{
      const m=/^([^：:]{1,22})[：:]\s*(.+)$/.exec(l);
      return m?{who:m[1],text:m[2]}:{text:l};
    });
  }
  function legacy(k){
    if(G.TowerStory.builtins?.[k])return G.TowerStory.builtins[k].pages;
    if(k==='opening')return G.TowerStory.opening;
    if(k.endsWith('/after'))return G.TowerStory.after[Number(k[1])-1];
    return null;
  }
  function name(k){
    if(k==='chapter1')return '剧情一 · 离开强化商店后';
    if(k==='opening')return '序幕 · 进入第 1 层前';
    const i=Number(k[1])-1,w=k.split('/')[1];
    const node=w==='after'?'通层后':w==='25'?'守层者登场前':'第 '+w+' 波前';
    return (i+1)+'F　'+G.Tower.floors[i].title+'　/　'+node;
  }
  // 文件只进本地浏览器的媒体库，JSON 不包含媒体数据。
  function media(ref,file){
    return new Promise((resolve,reject)=>{
      const req=window.indexedDB.open(storeKey,1);
      req.onupgradeneeded=()=>req.result.createObjectStore('clips');
      req.onerror=req.onblocked=()=>reject(Error('影片库不可用'));
      req.onsuccess=()=>{
        const db=req.result,tx=db.transaction('clips',file?'readwrite':'readonly');
        const clips=tx.objectStore('clips'),op=file?clips.put(file,ref):clips.get(ref);
        tx.oncomplete=()=>{db.close();resolve(op.result);};
        tx.onabort=()=>{db.close();reject(Error('影片库不可用'));};
      };
    });
  }
  const isOpen=()=>!!root?.open;
  let end=null,leave=null;
  function open(){
    G.Input.clear();G.Sfx.stopMusic();
    if(!root.open)root.showModal();
  }
  function close(){
    G.Input.clear();root.close();root.replaceChildren();leave=null;
    // 连续场次在同一任务中挂接，避免两场之间重启一个节拍。
    Promise.resolve().then(()=>{
      if(!isOpen()&&!G.RingStory?.isOpen()&&G.game.screen==='play'&&!G.game.paused&&!G.game.run.ended)G.Sfx.startMusic();
    });
  }
  function show(entry,caption,next,options={}){
    const preview=!!options.preview,editor=!!options.editor;
    const overlay=document.createElement('div');overlay.className='tdFilm';
    overlay.innerHTML='<header><strong></strong><a target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">新窗口打开 ↗</a><button data-script>看文字版</button><button data-stop></button></header><div class="tdScreen"></div><footer><span role="status"></span><button class="tdGo" data-next></button></footer>';
    root.append(overlay);
    if(preview)$('#tdDesk').hidden=true;
    const get=q=>overlay.querySelector(q),screen=get('.tdScreen'),status=get('footer span');
    const btn=get('[data-next]'),skip=get('[data-stop]'),script=get('[data-script]'),external=get('a');
    const title=entry.title||caption;
    get('strong').textContent=title;
    const link=editor?studio+'?mode=theatre':entry.link;
    external.hidden=!link;if(link)external.href=link;
    const pages=options.pages||lines(entry.text||'');
    let release=null,timer=null,done=false,disposeStage=null;
    function stop(){
      clearTimeout(timer);
      if(disposeStage){disposeStage();disposeStage=null;}
      const v=get('video');
      if(v){v.onplaying=v.onloadedmetadata=v.onended=v.onerror=null;v.pause();v.removeAttribute('src');v.load();}
      screen.replaceChildren();
      if(release){URL.revokeObjectURL(release);release=null;}
    }
    function finish(){
      if(done)return;
      done=true;end=null;stop();overlay.remove();G.Input.clear();
      if(preview){$('#tdDesk').hidden=false;$('#tdPreview').focus();}
      else close();
      next();
    }
    end=finish;
    skip.textContent=preview?'返回编排':'跳过剧情';
    if(options.stop){
      skip.textContent='跳过本段';
      skip.onclick=()=>{next=options.stop;finish()};
    }else skip.onclick=finish;
    btn.onclick=finish;
    const label=preview?'返回编排':'继续游戏';
    btn.textContent=label+' →';
    script.hidden=!pages.length;
    function read(){
      stop();script.hidden=external.hidden=true;
      let index=0;
      screen.innerHTML='<div class="tdPages"><small></small><h2></h2><p></p></div>';
      const step=()=>{
        if(index===pages.length)return finish();
        const item=pages[index++];
        get('small').textContent=caption;
        get('h2').textContent=item?.who||'';
        get('p').textContent=typeof item==='string'?item:item?.text||'';
        status.textContent=index+' / '+pages.length+'　·　空格或回车继续';
        btn.textContent=(index===pages.length?label:'下一句')+' →';
      };
      btn.onclick=step;get('.tdPages').onclick=step;step();btn.focus();
    }
    // 第一幕由父页面控制翻页。每次点击只发送一个命令，子页面负责当前镜头的演出。
    const stage=options.scene && options.scene===G.TowerStory.builtins?.chapter1;
    let page=0,previous=null;
    function showStage(){
      stop();
      overlay.classList.add('tdChapterFilm','tdSteps');
      get('strong').textContent=options.scene.title;
      skip.hidden=false;script.hidden=false;script.textContent='文字版';
      const frame=document.createElement('iframe'),layer=document.createElement('div');
      layer.className='tdPages ringClick';
      frame.title='第一幕 · 互动剧场';frame.tabIndex=-1;frame.allow='autoplay';
      const button=(where,txt)=>{const el=document.createElement('button');el.textContent=txt;where.before(el);return el};
      const back=button(btn,'上一句'),audio=button(script,'开启声音'),project=button(audio,'载入剧场');
      const file=document.createElement('input');file.type='file';file.hidden=true;file.accept='.zip';overlay.append(file);
      back.dataset.back='';project.title='选择幕间工作台导出的本地工程 ZIP';
      project.onclick=()=>file.click();
      let busy=true,total=0;
      const state=v=>{busy=v;btn.disabled=v;back.disabled=v||page===0;project.disabled=audio.disabled=v};
      const send=(op,data={})=>frame.contentWindow?.postMessage({source:'ring-game',op,...data},'*');
      function fallback(){
        if(!screen.contains(frame))return;
        stop();story(options.scene);
      }
      function receive(e){
        if(e.source!==frame.contentWindow||!screen.contains(frame))return;
        const d=e.data;
        if(d?.source==='ring-ready'){send('setup',{pages,index:page});return}
        if(d?.source==='ring-exit'){finish();return}
        if(d?.source==='ring-error'){state(false);status.textContent=d.message;return}
        if(d?.source!=='ring-step'||!Number.isInteger(d.index)||!Number.isInteger(d.total))return;
        clearTimeout(timer);page=d.index;total=d.total;state(false);
        const last=page===total-1;
        audio.textContent=d.quiet?'开启声音':'静音';
        if(document.activeElement===root||!overlay.contains(document.activeElement))btn.focus({preventScroll:true});
        btn.textContent=last?label+' →':d.following==='grove'?'进入拾遗之森 →':d.following==='pull'?'下一幕 →':d.following==='chat'?'查看来信 →':'下一句 →';
        status.textContent=(page+1)+' / '+total+'　·　点击画面或按空格继续';
        layer.setAttribute('aria-label',(d.by?d.by+'　':'')+d.text);
      }
      window.addEventListener('message',receive);
      disposeStage=()=>{
        window.removeEventListener('message',receive);
        [audio,project,file,back].forEach(x=>x.remove());
        overlay.classList.remove('tdSteps');btn.disabled=false;
        page=Math.min(page,pages.length-1);
      };
      script.onclick=fallback;
      file.onchange=()=>{const f=file.files[0];if(!f)return;file.value='';state(true);status.textContent='正在载入本地演出…';send('project',{file:f})};
      audio.onclick=()=>{if(!busy){send('toggle');btn.focus({preventScroll:true})}};
      back.onclick=()=>{if(!busy&&page>0){send('back');btn.focus({preventScroll:true})}};
      layer.onclick=btn.onclick=()=>{if(busy)return;if(page+1>=total)return finish();send('next')};
      btn.textContent='下一句 →';state(true);status.textContent='正在布置舞台…';
      frame.onerror=fallback;
      frame.src='assets/story/theatre.html';
      screen.append(frame,layer);
      timer=setTimeout(fallback,18000);
    }
    function theatre(scene){
      const select=document.createElement('select');
      select.setAttribute('aria-label','跳转场次');
      const all=Object.values(G.TowerStory.builtins).filter(s=>s.theatre);
      const choices=options.gallery?all:[scene];
      for(const part of choices){
        const seen=new Set();
        for(const p of part.pages){
          if(seen.has(p.n))continue;
          seen.add(p.n);select.add(new Option(String(p.n).padStart(2,'0')+'　'+p.heading,p.n));
        }
      }
      overlay.classList.add('tdChapterFilm','tdMaple');
      const head=get('strong');
      head.after(select);
      const transcript=(G.Touch?.enabled||window.matchMedia?.('(max-width:640px)')?.matches)?document.createElement('button'):null;
      if(transcript){
        transcript.className='mtTranscript';transcript.onclick=step;
        screen.after(transcript);
      }
      const control=(target,name)=>{
        const b=document.createElement('button');b.textContent=name;target.before(b);return b;
      };
      const back=control(btn,'上一句'),auto=control(back,'自动'),save=control(script,'导出工程');
      const replay=control(auto,'重听'),dub=control(script,'日语配音');
      let voiced=japaneseVoice??(G.Save.data.pref.sound!==false);
      const hasVoice=s=>s.pages.some(p=>G.mapleVoice(p));
      replay.dataset.replay='';auto.dataset.auto='';dub.dataset.dub='';
      replay.title='从头重听这一句（R）';
      back.title='上一句（←）';
      const mark=document.createElement('div');mark.className='jpPosition';mark.hidden=true;
      const progress=document.createElement('i');mark.append(progress);
      // 每次跳句都废弃上一句的事件，避免在新字幕下响起旧音频。
      let player=null,serial=0,leadTimer,started=0,finished=0,paused=false;
      const caption=()=> (pos+1)+' / '+part.pages.length+(transcript?'　·　点击继续':'　·　← → 翻页');
      function position(v){
        progress.style.transform='scaleX('+Math.min(1,Math.max(0,v))+')';
      }
      function clearLine(){
        serial++;paused=false;mark.hidden=true;position(0);
        clearTimeout(leadTimer);
        clearTimeout(clock);
        if(player){
          player.onended=player.onerror=player.ontimeupdate=player.onplaying=null;
          player.pause();player.removeAttribute('src');player.load();player=null;
        }
      }
      function schedule(){
        clearTimeout(clock);
        if(!autoOn||paused||finished===null)return;
        const p=part.pages[pos],id=serial,now=performance.now();
        const after=Math.max(started+p.dur*1000,finished+(player?170:0));
        const wait=Math.max(100,after+(p.pause+.14)*1000-now);
        clock=setTimeout(()=>{
          if(id!==serial||!autoOn||done)return;
          if(document.hidden)quiet();else step();
        },wait);
      }
      function speak(immediate=false){
        clearLine();
        const p=part.pages[pos],clip=G.mapleVoice(p),id=serial;
        started=performance.now();finished=started;
        replay.disabled=!voiced||!clip;
        overlay.dataset.cue=clip?p.cue:'';
        status.textContent=caption();
        if(!clip||!voiced){schedule();return}
        finished=null;
        const a=player=new Audio();
        a.volume=.93;a.preload='auto';
        a.ontimeupdate=()=>{if(id===serial&&a.duration)position(a.currentTime/a.duration)};
        a.onplaying=()=>{if(id===serial&&!paused){mark.hidden=false;status.textContent=caption()}};

        const fail=()=>{
          if(id!==serial||done||paused)return;
          quiet();mark.hidden=true;finished=performance.now();
          status.textContent='点击「重听」播放这句日语';
        };
        a.onerror=fail;
        a.onended=()=>{
          if(id!==serial||done)return;
          finished=performance.now();position(1);schedule();
        };
        a.src=clip.src;
        const play=()=>{if(id===serial&&!done&&!paused)a.play().catch(err=>{if(!paused&&err?.name!=='AbortError')fail()})};
        if(immediate)play();else leadTimer=setTimeout(play,Math.round(p.lead*1000));
      }
      replay.onclick=()=>{quiet();speak(true);btn.focus({preventScroll:true})};
      back.dataset.back='';
      let live=options.live??(navigator.onLine&&(localStorageMode()||('local'))==='live'),part=scene;
      const initial=options.gallery?Number(location.hash.match(/^#theatre-([1-9])$/)?.[1]):0;
      if(initial){
        part=choices.find(s=>s.pages.some(p=>p.n===initial));
        select.value=initial;
      }
      let from=0,sub=scene.pages,pos=0,view,autoOn=false,clock,stopScore;
      function localStorageMode(value){
        try{if(value)localStorage.setItem('backstage.playback',value);return localStorage.getItem('backstage.playback')}catch{}
      }
      const quiet=()=>{clearTimeout(clock);autoOn=false;auto.textContent='自动'};
      const reset=()=>{
        clearTimeout(timer);quiet();clearLine();stopScore?.();stopScore=null;view?.destroy();view=null;screen.replaceChildren();
        external.removeAttribute('href');external.hidden=true;
      };
      function onVisibility(){
        if(document.hidden&&!live){
          quiet();
          if(finished===null){clearLine();paused=true;status.textContent='已暂停，点击「重听」或「自动」继续'}
        }
      }
      document.addEventListener('visibilitychange',onVisibility);
      disposeStage=()=>{document.removeEventListener('visibilitychange',onVisibility);reset()};
      const pack=(sound=true,stream=false)=>G.Sakiko.project([{...part,pages:sub}],G.StageBackgrounds,false,sound,stream);
      save.onclick=()=>{
        const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(pack())],{type:'application/json'}));
        a.href=url;a.download=part.title+'.story.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
      };
      const doneText=()=>options.lastLabel?options.lastLabel:options.gallery?'返回游戏':preview?label:part.key==='F1/20'?'迎战独角仙':part.key==='F1/25'?'走向高松灯':part.key==='F1/after'&&G.Save.data.tower?.returnPhoto?'一起拍张照':part.key==='opening'?'进入战斗':label;
      function endPart(){
        if(options.gallery&&all.indexOf(part)<all.length-1){
          part=all[all.indexOf(part)+1];mount(part.pages[0].n);
        }else finish();
      }
      const nextText=()=>options.gallery&&part!==all.at(-1)?'下一段':doneText();
      function localDraw(){
        clearTimeout(clock);
        const p=part.pages[pos],last=pos===part.pages.length-1;
        select.value=p.n;back.disabled=pos===0;
        btn.textContent=(last?nextText():'下一句')+' →';
        status.textContent=caption();
        if(transcript){
          const name=document.createElement('b');name.textContent=p.who||'◇';
          transcript.replaceChildren(name,document.createTextNode(p.text));transcript.scrollTop=0;
        }
        view.draw(p,pos);speak();

      }
      function step(){if(pos+1>=part.pages.length)endPart();else{pos++;localDraw()}}
      function mount(n){
        reset();

        from=part.pages.findIndex(p=>p.n===n);
        pos=from;sub=part.pages.slice(from);
        select.value=n;head.textContent=part.title;
        if(part.location)head.title=part.location;
        if(transcript)transcript.hidden=live;
        auto.hidden=back.hidden=replay.hidden=live;
        if(transcript)transcript.disabled=live;
        dub.textContent=voiced?'日语配音 ✓':'配音已关';
        dub.hidden=!hasVoice(part);replay.hidden=live||dub.hidden;
        if(part.cast&&choices.length===1){select.hidden=true;head.classList.add('jpTitle')}
        dub.title=live?'切换配音会重播所选场次':'切换角色配音';
        dub.setAttribute('aria-pressed',String(voiced));
        overlay.classList.toggle('tdSteps',!live);
        overlay.classList.toggle('tdLive',live);
        script.hidden=false;script.textContent=live?'离线逐句':'Live2D 连播';
        script.title='切换播放方式会从本场开头重播';
        if(live){
          const frame=document.createElement('iframe');
          frame.title=part.title+' · 人偶舞台';frame.allow='autoplay; fullscreen';
          frame.referrerPolicy='no-referrer';
          const url=G.Sakiko.link(pack(voiced,true));
          external.hidden=false;external.href=url;
          status.textContent='人偶舞台正在加载　·　播放结束后请点右侧继续';
          btn.textContent=nextText()+' →';btn.onclick=endPart;
          frame.onload=()=>{if(screen.contains(frame))status.textContent=part.location?'Live2D 播完点右侧继续。逐句模式可回退、重听。':'Live2D 连播　·　播完点右侧继续，加载失败可选「离线逐句」'};
          frame.src=url;screen.append(frame);
        }else{
          view=G.MapleStage(screen,part,step);screen.append(mark);
          btn.onclick=step;
          back.onclick=()=>{quiet();if(pos>0){pos--;localDraw()}btn.focus({preventScroll:true})};
          auto.onclick=()=>{G.readerAutomatic=!autoOn;
            if(autoOn){
              quiet();
              if(player&&finished===null){
                paused=true;clearTimeout(leadTimer);player.pause();
                status.textContent='已暂停　·　点自动继续';
              }
            }else{
              autoOn=true;auto.textContent='暂停';
              if(paused){
                paused=false;
                if(player){const onError=player.onerror;player.play().catch(err=>{if(err?.name!=='AbortError')onError()})}
                else speak(true);
              }else if(finished===null||player)schedule();
              else{started=finished=performance.now();schedule()}
            }
            btn.focus({preventScroll:true});
          };
          localDraw();if(G.readerAutomatic&&!autoOn)auto.click();
        }
        if(live)btn.blur();else btn.focus({preventScroll:true});
      }
      select.onchange=()=>{const n=+select.value;part=choices.find(s=>s.pages.some(p=>p.n===n));mount(n)};
      script.onclick=()=>{live=!live;localStorageMode(live?'live':'local');mount(+select.value)};
      if(options.gallery)skip.textContent='返回游戏';
      dub.onclick=()=>{
        japaneseVoice=voiced=!voiced;
        if(live)mount(+select.value);
        else{
          dub.textContent=voiced?'日语配音 ✓':'配音已关';
          dub.setAttribute('aria-pressed',String(voiced));quiet();speak();btn.focus({preventScroll:true});
        }
      };
      if(options.gallery&&!navigator.userActivation?.hasBeenActive){
        head.textContent=part.title;
        back.hidden=auto.hidden=replay.hidden=save.hidden=dub.hidden=external.hidden=true;
        const switchMode=script.onclick;script.hidden=false;script.textContent='离线逐句';script.onclick=()=>start(false);
        screen.classList.add('jpOpening');
        screen.style.backgroundImage='linear-gradient(0deg,#110d1af7,#21142657 78%),url("'+G.StageBackgrounds.grove+'")';
        screen.innerHTML='<div class="jpWelcome"><span>星 石 之 塔　 /　 第 一 幕</span><h1>消失的名字</h1><p>日语配音　·　中文字幕</p><button class="tdGo">▶　开始放映</button></div>';
        const openingTitle=get('.jpWelcome h1');
        function updateHeading(){
          const n=+select.value;
          part=choices.find(s=>s.pages.some(p=>p.n===n));head.textContent=part.title;
          openingTitle.textContent=n===1?'消失的名字':part.pages.find(p=>p.n===n).heading;
        }
        updateHeading();
        status.textContent='Live2D 需联网　·　离线版也有日语配音';
        btn.textContent='Live2D 连播 →';
        btn.onclick=()=>start(true);
        get('.jpWelcome button').onclick=()=>start(live);
        const selectScene=select.onchange;
        function start(mode){
          select.onchange=selectScene;script.onclick=switchMode;
          screen.classList.remove('jpOpening');screen.style.backgroundImage='';
          save.hidden=dub.hidden=false;live=mode;
          const n=+select.value;
          part=choices.find(s=>s.pages.some(p=>p.n===n));mount(n);
        }
        select.onchange=updateHeading;
      }else mount(initial||scene.pages[0].n);
    }

    function story(scene){
      stop();external.hidden=true;
      const comic=scene.place==='comic';
      const aside=scene.place==='aside'&&!preview;
      const assets={grove:'assets/maple-grove.png',basement:'assets/ring-basement.png',comic:'assets/maple-comic.png',faces:'assets/tutorial-faces.png'};
      get('strong').textContent=scene.title;
      if(aside)overlay.classList.add('tdAside');
      if(comic){
        screen.innerHTML='<div class="tdPages mapleComic"><img alt="绝对不要飞过来！石头精怪后面飞出一只巨型独角仙，爱音吓得抡起吉他。"></div>';
        const pic=get('img');pic.onerror=read;pic.src=assets.comic;
        get('.tdPages').onclick=finish;
        status.textContent='第 20 波前　·　点击画面继续';
        btn.textContent=(preview?label:'迎战独角仙')+' →';btn.focus();return;
      }
      script.hidden=true;
      screen.innerHTML='<div class="tdPages maple"><div class="mapleCard"><div class="mapleFace"></div><div class="mapleLine"><h2></h2><p></p></div></div></div>';
      const panel=get('.tdPages'),face=get('.mapleFace'),card=get('.mapleCard');
      if(!aside)panel.style.backgroundImage='url("'+(assets[scene.place]||assets.grove)+'")';
      let index=stage?page:0;
      if(stage){
        skip.hidden=false;
        script.hidden=false;script.textContent='回到剧场';
        script.onclick=()=>{if(previous){previous.remove();previous=null}showStage()};
      }
      const back=document.createElement('button');back.textContent='上一句';btn.before(back);previous=back;
      const draw=()=>{
        const item=pages[index],id=item.id;
        get('h2').textContent=item.who||'◇';
        get('p').textContent=item.text;
        card.dataset.actor=id;
        face.hidden=!['A','S','T'].includes(id);
        if(!face.hidden){
          const sheet=id==='T'?G.TowerStory.schoolTomori:assets.faces;
          face.style.backgroundImage='url("'+sheet+'")';
          face.style.backgroundSize='400% 200%';
          face.style.backgroundPosition=(item.face||0)*100/3+'% '+(id==='S'?100:0)+'%';
        }
        if(stage)page=index;
        back.disabled=index===0;
        status.textContent=(index+1)+' / '+pages.length+'　·　空格或点击继续';
        btn.textContent=(index+1===pages.length?label:'下一句')+' →';
        btn.focus({preventScroll:true});
      };
      back.onclick=()=>{if(index>0){index--;draw();}};
      panel.onclick=btn.onclick=()=>{if(++index>=pages.length)finish();else draw();};
      draw();
    }


    script.onclick=read;
    open();
    if(link){
      const frame=document.createElement('iframe');
      frame.title=editor?'人偶舞台创作页':'人偶舞台演出';
      frame.referrerPolicy='no-referrer';
      frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-downloads allow-modals allow-popups');
      frame.allow=editor?'fullscreen; clipboard-write':'fullscreen; autoplay';
      status.textContent=editor?'在「剧场」中创作并复制演出链接，返回后粘贴。请先保存站内项目。':'若未自动开始，请点「演出」。看完后点右侧继续。';
      timer=setTimeout(()=>{status.textContent='若没有显示，请用上方「新窗口打开」。';},15000);
      frame.onload=()=>clearTimeout(timer);
      frame.src=link;screen.append(frame);
    }else if(entry.video){
      const player=document.createElement('video');player.controls=true;player.playsInline=true;
      screen.append(player);status.textContent='影片播完自动继续。若未开始，请点击播放。';
      player.onended=finish;
      player.onerror=()=>{status.textContent='找不到影片或格式不受支持。请重新选择原文件，或直接继续。';};
      (async()=>{
        let f=options.file||videos.get(entry.ref);
        if(!f&&entry.ref)try{f=await media(entry.ref);}catch{}
        if(done||!screen.contains(player))return;
        player.src=f?(release=URL.createObjectURL(f)):'assets/story/'+encodeURIComponent(entry.video);
        player.play().catch(()=>{
          if(done||!screen.contains(player)||player.error)return;
          status.textContent='浏览器暂停了自动播放，请点影片上的播放键。播完会自动继续。';
        });
      })();
     }else if(options.scene?.theatre&&!options.workbench)theatre(options.scene);
    else if(stage)showStage();
    else if(options.scene)story(options.scene);
    else if(pages.length)read();
    else finish();
  }
  function play(k,next){
    const v=scenes[k],pages=legacy(k);
    if(!v&&G.RingStory?.waves[k])return G.RingStory.play(G.RingStory.waves[k],next);
    if(!root||!v&&!pages?.length)return next();
    show(v||{},name(k),next,v?{}:{pages,scene:G.TowerStory.builtins?.[k]});
  }
  function edit(start){
    if(!root)return;
    let k=start===0?'chapter1':key(start,1),file=null,mode='',dirty=false;
    root.innerHTML=`<div id="tdDesk">
      <header><strong><i>✦</i>　剧情编排</strong><button id="tdExport">导出 JSON</button><button id="tdImport">导入</button><input hidden type="file" accept=".json" id="tdData"><button id="tdExit">返回编队　×</button></header>
      <main><aside><div><b>故事节点</b><small id="tdCount"></small></div><select id="tdFloor" aria-label="楼层"></select><nav aria-label="剧情触发时机"></nav></aside>
      <section><div class="tdHead"><strong id="tdName"></strong><small id="tdSaved"></small></div>
      <label>片段标题<input id="tdTitle" maxlength="48" placeholder="可留空，默认显示节点名称"></label>
      <div class="tdModes"><button data-media="web">人偶舞台</button><button data-media="video">本地影片</button><button data-media="text">文字对白</button></div>
      <div id="tdWeb"><div class="tdHead"><b>演出分享链接</b><button id="tdStudio">打开人偶舞台创作 ↗</button></div>
      <input id="tdLink" aria-label="演出分享链接" type="url" placeholder="https://live2d.sakiko.app/#s=…">
      <p>在 sakiko.app 做好剧情后复制分享链接。联网放映，结束后手动继续。也可在<a href="https://live2d.sakiko.app/?mode=theatre" target="_blank" rel="noreferrer noopener">新窗口创作</a>。</p></div>
      <div id="tdLocal"><label>选择 MP4 或 WebM<input type="file" accept="video/mp4,video/webm" id="tdFile"></label><p id="tdClip"></p><p>影片保存在此浏览器，播放结束自动继续。跨设备时请带上原文件。</p></div>
      <label><span id="tdLegend"></span><textarea id="tdText" placeholder="每行一句，角色名和台词用中文冒号分隔。旁白直接单独写一行。"></textarea></label>
      <p id="tdStatus" role="status"></p><footer><button id="tdRemove">移除片段</button><button id="tdWorkbench">幕间 ZIP</button><button id="tdPreview">▷　预览</button><button id="tdSave" class="tdGo">保存到此节点</button></footer></section></main></div>`;
    if(!document.getElementById('tower')?.open)$('#tdExit').textContent='返回主菜单　×';
    const floor=$('#tdFloor'),nav=$('nav'),title=$('#tdTitle'),url=$('#tdLink'),text=$('#tdText'),input=$('#tdFile');
    const say=s=>{$('#tdStatus').textContent=s;};
    const discard=()=>!dirty||window.confirm('这个片段尚未保存。放弃刚才的修改？');
    const handle=fn=>async()=>{try{await fn();}catch(e){say(e.message);}};
    function tabs(type){
      mode=type;
      $('#tdLocal').hidden=type!=='video';$('#tdWeb').hidden=type!=='web';
      $('#tdLegend').textContent=type==='text'?'对白':'备用对白 · 可选';
      text.rows=type==='text'?10:4;
      for(const b of root.querySelectorAll('[data-media]'))b.setAttribute('aria-pressed',b.dataset.media===mode);
    }
    function drawList(){
      const i=+floor.value;
      $('#tdCount').textContent=Object.keys(scenes).length+' 段';
      nav.replaceChildren();
      for(let j=i?1:-1;j<=26;j++){
        const id=j===-1?'chapter1':j?key(i,j):'opening',b=document.createElement('button');
        const sub=j===-1?'剧情一 · 商店后':j===26?'通层后':!j?'开场':(j===25?'守层者':j%5===0?'小首领':'')+'　第 '+j+' 波前';
        b.dataset.node=id;b.setAttribute('aria-pressed',k===id);
        b.textContent=(scenes[id]||legacy(id)?.length?'◆　':'◇　')+sub.trim();
        b.title=scenes[id]?.title||G.TowerStory.builtins?.[id]?.title||'';
        b.onclick=()=>{if(k!==id&&discard()){k=id;fill();}};
        nav.append(b);
      }
      const active=nav.querySelector('[aria-pressed=true]');
      if(active)nav.scrollTop=active.offsetTop-nav.offsetTop-nav.clientHeight*.42;
    }
    function fill(msg){
      const v=scenes[k]||{};
      dirty=false;file=null;input.value='';
      $('#tdName').textContent=name(k);$('#tdSaved').textContent=scenes[k]?'已配置':legacy(k)?.length?'内置剧情':'未配置';
      const scene=G.TowerStory.builtins?.[k];
      title.value=v.title||'';url.value=v.link||'';text.value=v.text||'';
      if(!scenes[k]&&scene){
        title.value=scene.title;
        text.value=scene.pages.map(p=>(p.who?p.who+'：':'')+p.text).join('\n');
      }
      $('#tdClip').textContent=v.video?'当前影片　'+v.video:'';
      $('#tdWorkbench').hidden=k!=='chapter1';
      $('#tdRemove').disabled=!scenes[k];
      tabs(v.video?'video':v.link||!text.value?'web':'text');
      drawList();
      say(msg||(k==='chapter1'&&!scenes[k]?'内置人偶舞台连播，可切换离线逐句。幕间 ZIP 可加载旧工程。自定义片段优先，移除后恢复内置版本。':'')||(!scenes[k]&&scene?'可直接预览内置剧情。保存自定义片段会覆盖本节点，移除后恢复内置版本。':'')||(k==='chapter1'&&storageOK?'看剧情一 → 强化商店 → 播放本片段。':'')||(!storageOK?'本次打开有效，请导出 JSON 备份。':'留空的节点自动跳过。配置独立保存在此浏览器，请定期导出。'));
    }
    function draft(){
      const v={title:title.value,text:text.value};
      if(mode==='web'){
        if(!url.value.trim())throw Error('请粘贴演出分享链接，或切换到文字对白。');
        v.link=url.value;
      }
      if(mode==='video'){
        v.video=file?.name||scenes[k]?.video;
        if(!v.video)throw Error('请先选择本地影片。');
        v.ref=file?[file.name,file.size,file.lastModified].join('/'):scenes[k].ref;
      }
      return clean(v);
    }
    for(const f of G.Tower.floors)floor.add(new Option((f.i+1)+'F　'+f.title,f.i));
    floor.value=String(start);
    floor.onchange=()=>{if(!discard()){floor.value=k.startsWith('F')?k[1]-1:'0';return;}k=+floor.value?key(+floor.value,1):'chapter1';fill();};
    for(const b of root.querySelectorAll('[data-media]'))b.onclick=()=>{if(mode!==b.dataset.media){tabs(b.dataset.media);if(scenes[k])dirty=true;}};
    for(const el of [title,url,text])el.oninput=()=>{dirty=true;say('尚未保存 · 可以直接预览');};
    input.onchange=()=>{file=input.files[0];if(file){dirty=true;$('#tdClip').textContent=file.name;}};
    $('#tdWorkbench').onclick=()=>{
      const scene=G.TowerStory.builtins.chapter1;
      show({},scene.title,()=>{},{preview:true,workbench:true,scene,pages:scene.pages});
    };
    $('#tdStudio').onclick=()=>show({},'人偶舞台 · 创作',()=>url.focus(),{preview:true,editor:true});
    $('#tdPreview').onclick=handle(()=>{
      const scene=G.TowerStory.builtins?.[k];
      if(scene&&!scenes[k]&&!dirty)return show({},name(k),()=>{},{preview:true,scene,pages:scene.pages});
      show(draft(),name(k),()=>{},{preview:true,file});
    });
    $('#tdSave').onclick=handle(async()=>{
      const id=k,v=draft(),clip=file;
      let warning='';
      if(clip){
        videos.set(v.ref,clip);
        try{await media(v.ref,clip);videos.delete(v.ref);}
        catch{warning='本地影片库不可用，影片仅本次打开有效。';}
      }
      const info=commit({...scenes,[id]:v});
      if(root.open&&k===id&&$('#tdDesk'))fill(warning||info);
    });
    $('#tdRemove').onclick=()=>{
      if(!window.confirm('移除这个节点的片段？原始文件不受影响。'))return;
      const copy={...scenes};delete copy[k];fill(commit(copy));
    };
    $('#tdExport').onclick=()=>{
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([JSON.stringify({version:1,scenes},null,2)],{type:'application/json'}));
      a.download='Backstage-Story.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
      say('已导出保存过的片段配置，不含本地影片和站内工程。');
    };
    $('#tdImport').onclick=()=>$('#tdData').click();
    $('#tdData').onchange=handle(async()=>{
      const el=$('#tdData'),f=el.files[0];el.value='';if(!f||!discard())return;
      if(f.size>10*1024*1024)throw Error('配置文件不能超过 10 MB。');
      const additions=parse(JSON.parse(await f.text()));
      const ids=Object.keys(additions);
      if(!ids.length)throw Error('备份没有已配置的节点。');
      const n=ids.filter(id=>scenes[id]).length;
      if(n&&!window.confirm('导入将替换 '+n+' 个同名节点。继续？'))return;
      const info=commit({...scenes,...additions});
      k=ids[0];floor.value=k.startsWith('F')?k[1]-1:'0';fill('已导入 '+ids.length+' 个节点。'+info);
    });
    leave=()=>{if(discard())close();};$('#tdExit').onclick=leave;
    open();fill();
  }
  if(root){
    root.oncancel=e=>{e.preventDefault();(end||leave||close)();};
    root.addEventListener('keydown',e=>{
      if(e.target.tagName==='SELECT'||e.ctrlKey||e.metaKey||e.altKey)return;
      const steps=root.querySelector('.tdSteps');
      if(steps&&['ArrowRight','KeyR'].includes(e.code)){
        e.preventDefault();if(!e.repeat)steps.querySelector(e.code==='KeyR'?'[data-replay]':'[data-next]')?.click();return;
      }
      if(e.code==='ArrowLeft'&&root.querySelector('.tdSteps')){
        e.preventDefault();if(!e.repeat)root.querySelector('.tdSteps [data-back]')?.click();return;
      }
      if(!root.querySelector('.tdPages')||!['Enter','Space'].includes(e.code)||e.target.closest?.('button:not([data-next])'))return;
      e.preventDefault();if(!e.repeat)root.querySelector('[data-next]').click();
    });
  }
  function gallery(){
    if(!root||root.open)return;
    const jump=Number(location.hash.match(/^#theatre-([1-9])$/)?.[1]||1);
    const list=G.RingStory.sequence(1);
    const first=list.findIndex(s=>s.n===jump||(jump<=4&&s.n===1));
    const sub=list.slice(Math.max(0,first));
    if(jump>1&&jump<=4){
      const scene=sub[0];
      const pool={...G.RingStory.catalog,1:{...scene,pages:scene.pages.slice(scene.pages.findIndex(p=>p.n===jump))}};
      return G.RingStory.play(sub.map(s=>s.n),()=>{},pool);
    }
    G.RingStory.play(sub.map(s=>s.n));
  }
  function chapter(scene,next,stop,lastLabel){
    if(!root)return next();
    show({},scene.title,next,{scene,pages:scene.pages,stop,lastLabel});
  }
  G.Director={edit,chapter,play,gallery,key,isOpen,shareLink,parse,lines,configured:k=>!!scenes[k]||!!legacy(k)?.length||!!G.RingStory?.waves[k]};
})();
