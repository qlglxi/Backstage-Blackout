// 拾遗之森的回程相机和 RiNG 相册。存档只记录拍摄状态和封面，原画随游戏分发。
(function(){
  'use strict';
  const G=window.G,root=document.getElementById('mapleAlbum');
  const art={
    portrait:'assets/maple-album/tomori.png',
    pixel:'assets/maple-album/tomori-pixel.png',
    shots:['assets/maple-album/01.png','assets/maple-album/02.png','assets/maple-album/03.png']
  };
  const captions=[
    ['枫树下，三个人','千早爱音','灯灯，再靠近一点！祥子同学也看这边。好，三、二、一！'],
    ['有一片落在了头上','丰川祥子','小灯，别动。……这片叶子，也要夹进本子里吗？'],
    ['等萤火亮起来','高松灯','这次醒过来，照片还在。爱音和小祥……也都在。']
  ];
  const number=i=>String(i+1).padStart(2,'0');
  const progress=()=>G.Tower.progress();
  function unlocked(p=G.Save.data?.tower){return !G.freePractice&&!!p?.cleared&&p.maplePhoto===true}
  function home(p=G.Save.data?.tower){return !G.freePractice&&!!p?.cleared&&!p.returnPhoto&&p.pending?.floor!==0}
  function commit(index){
    const p=progress();
    if(G.freePractice||!p.cleared||p.pending?.floor===0||!Number.isInteger(index)||!captions[index])return false;
    p.maplePhoto=true;p.mapleCover=index;p.returnPhoto=false;G.Save.save();return true;
  }
  let mode='',index=0,back,required=false;
  const btn=(action,text,style='')=>'<button type="button" class="'+style+'" data-photo="'+action+'">'+text+'</button>';
  function close(){
    const next=back;back=null;required=false;mode='';
    root.close();root.replaceChildren();G.Input.clear();next?.();
  }
  function show(page,html,focus){
    mode=page;root.dataset.page=page;
    root.innerHTML=html;
    if(!root.open){G.Input.clear();root.showModal()}
    root.querySelector('[data-photo="'+focus+'"]')?.focus({preventScroll:true});
  }
  function guardian(next){
    if(!root||G.freePractice)return next();
    back=next;required=false;
    show('guardian','<div class="maGuard"><img src="'+art.portrait+'" alt="身穿枫叶披肩、手握石头的高松灯"><div>'+
      '<small>拾遗之森　 /　 第一层守层者</small><h2>高松灯</h2><h3>还不愿醒来的梦</h3>'+
      '<p>她紧紧攥着那块石头。深绿的披肩上，一片片绣着的枫叶，和脚边落下的叶子一模一样。</p>'+
      btn('exit','迎战高松灯　→','maPrimary')+'</div></div>','exit');
  }
  function camera(next){
    if(!root||G.freePractice)return next?.();
    back=next;required=!!progress().returnPhoto;index=progress().mapleCover||0;
    const intro='<small>拾遗之森　 /　 回程前</small><h2>还差一张合影</h2>'+
      '<p><b>爱音</b>　咦，连拍照的人也得入镜？那就用定时拍照！灯灯，你看，我们的衣服也变了！</p>'+
      '<p><b>祥子</b>　是星石……看来每一层，它都会把那里的景色缝进我们三个人的衣服里。你看，下面还有一行字。</p>'+
      '<blockquote>让同行的三个人和星石一起入镜。<br>留下这一刻，归途就会开启。</blockquote>'+
      '<p><b>灯</b>　那……我可以站在你们中间吗？</p>';
    show('camera','<div class="maCamera"><div class="maPreview"><img src="'+art.shots[0]+'" alt="爱音、灯、祥子与蓝色星石"><i></i><span>三人入镜　✦　星石已对焦</span></div>'+
      '<div class="maIntro">'+intro+'<div class="maActions">'+(required?'':btn('exit','返回'))+btn('shoot','◎　拍下合影','maPrimary')+'</div></div></div>','shoot');
  }
  function shelf(){
    const p=G.Save.data.tower,own=unlocked(p);index=p.mapleCover||0;
    const head='<header><div><small>RiNG　 /　 归途</small><h2>星石相册</h2></div><div class="maActions"><span>'+String((own?3:0)+(p.photos?.length||0)).padStart(2,'0')+' / 05</span>'+btn('exit','合上相册　×')+'</div></header>';
    const prints=captions.map(([title],i)=>'<button class="maPrint" data-photo="'+i+'" '+(own?'':'disabled')+'>'+
      (own?'<img src="'+art.shots[i]+'" alt="">':'<span class="maEmpty">✧</span>')+'<strong><em>'+number(i)+'</em>　'+(own?title:'尚未收录')+'</strong>'+
      (own&&i===p.mapleCover?'<span class="maBadge">封面</span>':'')+'</button>').join('');
    const can=home(p)&&!own;
    const info=own?'爱音的绯红斗篷，灯的墨绿披肩，祥子的星图长外套。星石把森林的颜色留在了合影里。':
      can?'你已经唤醒了灯。星石还记得当时的森林，可以回到枫树下补拍合影。':'唤醒第一层的高松灯，和她一起拍下回程合影。';
    show('shelf','<div class="maBook">'+head+'<div class="maPrints">'+prints+'</div><footer><p>'+info+'</p>'+
      (p.photos||[]).map(i=>btn('later-'+i,extras[i][0]+' · '+extras[i][1])).join('')+
      (can?btn('again','回到枫树下补拍','maPrimary'):own?btn('again','再拍一次'):'')+'</footer></div>',own?String(index):can?'again':'exit');
  }
  function open(){
    if(!root||root.open)return;
    if(G.Save.data.tower?.returnPhoto)return camera();
    back=null;required=false;index=G.Save.data.tower?.mapleCover||0;shelf();
  }
  function view(proof,flash=false){
    const [title,name,note]=captions[index];
    const toolbar='<header><small>拾遗之森　 /　 '+number(index)+'　／　03</small>'+btn('full','查看原画　↗')+'</header>';
    const body='<div class="maViewer">'+btn('prev','‹','maArrow')+'<img class="maPhoto" src="'+art.shots[index]+'" alt="'+title+'" data-photo="full">'+btn('next','›','maArrow')+'</div>';
    const buttons=proof?btn('retake','重拍')+btn('save',required?'收进相册，回到 RiNG　→':'收进相册　→','maPrimary'):
      btn('cover',index===progress().mapleCover?'✦　当前封面':'设为封面')+btn('shelf','返回相册','maPrimary');
    show(proof?'proof':'view','<div class="maLight'+(flash?' maFlash':'')+'">'+toolbar+body+
      '<footer><div><h3>'+title+'</h3><p>'+(proof?'左右翻看，选一张作封面。三张都会收进相册。':name+'　「'+note+'」')+'</p></div>'+
      '<div class="maActions">'+buttons+'</div></footer></div>',proof?'save':'shelf');
  }
  let proofZoom=false;
  const extras={2:['节拍工厂','第一排正中间','assets/strips/f3-snapshot.png'],3:['落日片场','一间双人房','assets/strips/4.webp']};
  function later(i,take=false,done){
    if(!root)return done?.();
    const [place,title,src]=extras[i];
    required=take;back=done;index=i;
    const caption=i===2?'灯把星石别在画纸上。立希坚持要把检票员也拍进去。祥子赶在快门响起前挤进了镜头。':'初华要了两张照片。海边的这一张，还有文化祭那天，祥子站在琴凳旁边的那张。';
    show('later','<div class="maLight"><header><small>'+place+'　/　'+title+'</small>'+btn('enlarge','查看原画　↗')+'</header>'+
      '<div class="maViewer"><span></span><img class="maPhoto" data-photo="enlarge" src="'+src+'" alt="'+title+'"><span></span></div>'+
      '<footer><div><h3>'+title+'</h3><p>'+caption+'</p></div>'+btn(take?'capture':'shelf',take?'◎　拍下合影':'返回相册','maPrimary')+'</footer></div>',take?'capture':'shelf');
  }
  function act(a){
    if(!root.open)return;
    if(a==='enlarge'&&mode==='later'){
      show('laterZoom','<button class="maFull" data-photo="reduce"><img alt="'+extras[index][1]+'" src="'+extras[index][2]+'"></button>','reduce');return;
    }
    if(a==='reduce'&&mode==='laterZoom'){later(index,required,back);return;}
    if(a==='capture'&&mode==='later'&&required){
      const p=progress();if(p.homecoming!==index)return;
      if(!p.photos.includes(index))p.photos.push(index);
      G.Save.save();root.querySelector('.maLight').classList.add('maFlash');
      const b=root.querySelector('[data-photo="capture"]');b.textContent='收进相册，回到 RiNG　→';b.dataset.photo='leave';return;
    }
    if(a==='leave'&&mode==='later'&&required&&progress().photos.includes(index)){close();return;}
    if(a.startsWith('later-')&&mode==='shelf'&&progress().photos.includes(+a.slice(6))){later(+a.slice(6));return;}
    if(a==='full'){
      proofZoom=mode==='proof';
      show('full','<button class="maFull" data-photo="unzoom" aria-label="返回照片"><img src="'+art.shots[index]+'" alt="'+captions[index][0]+'"></button>','unzoom');
    }else if(a==='unzoom')view(proofZoom);
    else if(a==='shoot')view(true,true);
    else if(a==='again'||a==='retake')camera(back);
    else if(a==='save'&&mode==='proof'){
      if(commit(index)){if(required)close();else shelf()}
    }else if(a==='cover'&&mode==='view'){commit(index);view(false)}
    else if(a==='shelf'&&!required)shelf();
    else if(a==='exit'&&!required)close();
    else if(a==='prev'||a==='next'){
      index=(index+(a==='next'?1:2))%3;
      if(mode==='full'){root.querySelector('img').src=art.shots[index];root.querySelector('img').alt=captions[index][0]}
      else view(mode==='proof');
    }else if(/^[012]$/.test(a)&&unlocked()){index=Number(a);view(false)}
  }
  if(root){
    root.onclick=e=>{const b=e.target.closest('[data-photo]');if(b&&!b.disabled)act(b.dataset.photo)};
    root.oncancel=e=>{
      e.preventDefault();
      if(mode==='laterZoom')act('reduce');else if(mode==='later'&&!required)shelf();else if(mode==='full')act('unzoom');else if(mode==='view')shelf();else if(!required&&mode!=='guardian')close();
    };
    root.onkeydown=e=>{
      if(['proof','view','full'].includes(mode)&&['ArrowLeft','ArrowRight'].includes(e.key)){
        e.preventDefault();act(e.key==='ArrowRight'?'next':'prev');
      }
      if(e.repeat&&['Enter',' '].includes(e.key))e.preventDefault();
    };
  }
  G.MapleAlbum={takiPhoto:extras[2][2],uikaPhoto:extras[3][2],later,art,open,camera,guardian,home,unlocked,commit,isOpen:()=>!!root?.open};
})();
