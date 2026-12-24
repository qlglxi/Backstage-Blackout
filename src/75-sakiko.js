// 人偶舞台 v6 工程。演员只引用站内编号，游戏包不含站内模型。
(function(){
  'use strict';
  const G=window.G;
  const roles={
    A:['002_adv-anon_002_school_winter_hs_1st','#ff8899'],
    S:['010_adv-sakiko_010_school_winter_hs_1st','#7799cc'],
    Y:['004_adv-soyo_004_school_winter_hs','#e8c394'],
    R:['005_adv-taki_005_school_winter_hs','#bb99dd'],
    U:['006_adv-uika_006_school_winter_hs','#ffcc88'],
    T:['001_adv-tomori_001_school_winter_hs_1st','#77bbdd']
  };
  const poses={n:['normal01','nod01'],q:['think01','question'],h:['smile01','nod01'],
    d:['serious01','serious'],s:['sad01','sad'],w:['think01','negative01'],
    '!':['surprised01','surprised01'],c:['cry01','negative01']};
  const round=x=>Math.round(x*100)/100;
  function timeline(pages,name,mediaId,addVoice,album,cast){
    let count=0,time=45;
    const uid=k=>k+'_'+pages[0].n+'_'+(++count);
    const say={id:uid('tr'),actor:null,hidden:false,tier:'say',clips:[],subtitleStyle:{
      mode:'box',skin:'ournotes',typeSpeed:'official',spotlight:false,speakerZoom:false,lipSync:true,fontScale:1,boxOpacity:.72}};
    const cues=pages.map(p=>{
      // 字幕和音轨都以百分之一秒定位，跨场时不累加小数误差。
      const tick=time,span=Math.round(p.dur*100+1e-8);
      time+=span+14+Math.round(p.pause*100);
      return {...p,tick,start:tick/100,dur:span/100};
    });
    const end=time/100+.3;
    const bg={tier:'over',id:uid('tr'),hidden:false,actor:null,clips:[{
      id:uid('ly'),kind:'image',start:0,dur:end,fadeIn:0,fadeOut:0,opacity:1,
      image:{id:mediaId,w:1672,h:941,place:{x:.5,y:.5,zoom:1.88735},depth:16,scale:.60932}
    }]};
    const s={id:uid('sc'),name,ratio:'16:9',cast:[],tracks:{},lines:[],layers:[bg],light:[{at:0,id:'none',fade:0}]};
    const actors={},trio=pages.some(p=>p.id==='T');
    for(const id of cast||(trio?'AST':'AS')){
      const actor=actors[id]=uid('act'),[modelId,color]=roles[id];
      s.cast.push({id:actor,modelId,customName:'',color});
      s.layers.push({id:uid('tr'),actor,actors:[actor],hidden:false,clips:[]});
      let x=(id==='A'?-1:id==='S'?1:0)*(trio?.293:.193),y=.49,scale=trio?2.23:2.32;
      if(cast){x=(cast.indexOf(id)-(cast.length-1)/2)*(cast.length===4?.235:.295);scale=cast.length===4?1.88:2.23}
      const entry=id==='T'&&pages[0].n===7?(cues.find(p=>p.fx==='reveal')?.start||0):0;
      const left=cast?x>0:id==='S';
      const track=s.tracks[actor]={facing:left?'L':'R',props:{x,y,scale},motions:[],faces:[],keys:[],lights:[],blurs:[],eyes:[]};
      const mark=(t,hidden=false)=>track.keys.push({id:uid('key'),t:round(t),x,y,scale,flip:left,hidden});
      const staged=!!pages[0].castOn;
      let visible=!staged||pages[0].castOn.includes(id);
      mark(entry,!visible);
      const reactions=[];
      for(const p of cues){
        if(p.start<entry)continue;
        if(staged){
          const present=(p.castOn||cast).includes(id);
          if(present!==visible){
            // 离场前转身，入场者从画面边缘向站位走半步。
            const base=x,drift=x<0?-.055:.055;
            if(present){x+=drift;mark(p.start);x=base;mark(p.start+.48)}
            else{mark(p.start-.42);x+=drift;mark(p.start,true);x=base}
            visible=present;
          }
          if(!visible)continue;
          if((p.n===37.2&&p.line===33&&id==='A')||(p.n===40.3&&p.line===7&&id==='A')||(p.n===39.5&&p.line===19&&id==='R')){
            mark(p.start);y+=.035;mark(p.start+.4);y-=.035;mark(p.start+Math.min(1.6,p.dur-.1));
          }
        }
        const move=(dx,dy)=>{mark(p.start);x+=dx;y+=dy;mark(p.start+.48)};
        if(p.fx==='walk'&&id==='S'&&p.id==='S')move(-.065,0);
        if(!staged&&p.fx==='pull')move(-.018,-.025);
        if(p.fx==='near'&&id==='A')move(.055,0);
        if(p.fx==='rise'&&id==='S')move(-.05,0);
        if(p.fx==='hand'&&id==='A')move(.07,0);
        if(p.fx==='warm'&&id==='T')move(-.06,0);
        if(p.fx==='down'&&id==='A')move(0,p.id==='S'?.07:-.07);
        if(p.n===6&&p.line===7&&id==='A')move(.505,.04);
        if(p.n===6&&p.line===11&&id==='A')move(-.41,-.04);
        if(p.id===id)reactions.push(p);
        else if(p.react?.[id])reactions.push({...p,mood:p.react[id]});
        else if(['ding','pull','eyes','buzz','pulse'].includes(p.fx)||p.n===8&&p.line===12&&id==='S')reactions.push({...p,mood:'!'});
        else if(p.fx==='gem'||p.fx==='warm')reactions.push({...p,mood:p.fx==='gem'?'q':'h'});
      }
      if(staged)mark(end-.02,!visible);
      mark(end,true);
      reactions.forEach((p,i)=>{
        const [expr,motion]=poses[p.mood],start=p.start;
        const dur=round((reactions[i+1]?.start??end)-start);
        const motionBase=['door','phone','reveal','gem','walk'].includes(p.fx)?'look01':motion;
        track.faces.push({id:uid('fc'),start,dur,expr,face:null,pose:null});
        if(!i||reactions[i-1].mood!==p.mood||p.fx||start-reactions[i-1].start>5)
          track.motions.push({id:uid('mo'),start,dur:Math.min(2,dur),offset:0,motionBase,facing:'C',customMotion:null});
      });
    }
    const layer=(audio=false)=>{
      const l={id:uid('tr'),hidden:false,actor:null,clips:[],...(audio?{audio:true}:{tier:'over'})};
      s.layers.push(l);
      return (kind,start,dur,data)=>{const c={id:uid('ly'),start:round(start),dur:round(dur),kind,fadeIn:0,fadeOut:0,opacity:1,...data};l.clips.push(c);return c};
    };
    const props=layer(),audio=layer(true),cam=layer(),flash=layer(),phone=layer(),lights=layer();
    const speech=layer(true);
    const mixed=new Set();
    const place=(voice,at)=>speech('audio',at,voice.dur,{fadeIn:.005,fadeOut:.012,
      audio:{id:voice.id,dur:voice.dur,offset:0,volume:.98}});
    if(album){
      for(const n of new Set(cues.map(p=>p.n))){
        const seq=cues.filter(p=>p.n===n),offset=seq[0].tick,track=G.MapleSpeech?.[n];
        if(!track||seq[0].line!==1)continue;
        // 只在整场对白和起点完全一致时使用合并轨。剪掉或重排台词后仍可逐句导出。
        const marks=seq.filter(p=>G.mapleVoice(p)).map(p=>[p.cue,p.id,p.tick-offset+Math.round(p.lead*100)]);
        if(n>=10&&track.keys?.some(([cue,rev])=>G.RingVoices?.[cue]?.rev!==rev))continue;
        if(JSON.stringify(marks)!==JSON.stringify(track.cues))continue;
        const tail=seq.at(-1);
        if(Math.abs((tail.tick-offset)/100+tail.dur-track.dur)>.002)continue;
        const item=album(track,n);
        place(item,offset/100);
        mixed.add(n);
      }
    }
    const sounds={
      door:['door_knock',2],phone:['smartphone_pick',.5],call:['smartphone_outbound',2.5],
      redial:['smartphone_outbound',1.1],fail:['electronic_sound_beep',.65],blocked:['electronic_sound_beep',.65],
      ding:['smartphone_message_vibration',1],click:['creak',.45],gem:['gleam',1.8],warm:['gleam',1.8],
      pull:['wind_loop',2],leaf:['birdsong_morning',4],pulse:['gleam',1.8],reveal:['gleam',1.8]
    };
    let chat,clip,prop;
    for(const p of cues){
      const {start,dur,fx}=p;
      const voice=!mixed.has(p.n)&&addVoice(p);
      if(voice)place(voice,round(start+p.lead));
      const key=p.n===5&&p.line>=12?(p.line>=25?'penguin':'pebble'):
        p.n===6&&p.line>=6?(p.line>=12?'fly':'beetle'):
        p.n===8&&p.line>=20&&p.line<26?'stones':
        fx==='gem'||p.n===7&&p.line>=4||p.n===8&&p.line<20||p.n===9&&p.line<17?'jewel':'';
      if(key){
        if(prop?.image.id!==key)prop=props('image',start,dur,{fadeIn:.16,fadeOut:.12,image:{...bg.clips[0].image,id:key}});
        prop.dur=round(start+dur+.13-prop.start);
      }else prop=null;
      if(sounds[fx]){
        const [name,len]=sounds[fx];
        audio('audio',start,len,{audio:{id:'official-audio:se/'+name,dur:len,offset:0,volume:G.mapleVoice(p) ? .14 : .26}});
      }
      if(['rise','pull','buzz','charge','reveal','near','jump','warm','eyes','pulse'].includes(fx)){
        const jolt=['buzz','jump','charge','pull','pulse'].includes(fx);
        cam('camera',start,dur,{camera:{x:0,y:0,zoom:fx==='reveal'?1.22:1.08,pan:0,move:jolt?.2:1.2,ease:'out',aim:null,shake:0,jolt:jolt?.22:0,rel:false,hold:false,sharp:false}});
      }
      if(['pulse','warm','flash','end'].includes(fx)){
        flash('color',start,.7,{color:fx==='flash'||fx==='end'?'#ffffff':'#9bdeff',flash:true,fadeOut:.68,opacity:fx==='flash'?.94:.44});
      }
      if(fx==='flash'&&!cast)flash('color',start+dur,1.94,{color:'#000000',fadeIn:.18});
      if(fx==='rise')lights('filter',start,round(end-start),{filter:null,stageLight:[{at:0,id:'ournotesNight',fade:.7}]});
      if(p.id==='M'||p.id==='P'&&!['call','redial'].includes(fx)){
        const title=p.id==='M'||p.n===3?'陌生人':p.n===27?'排练预约':p.n>9?'手机　18:27':fx==='search'?'搜索':fx==='line'?'LINE':'动态';
        if(!chat||chat.title!==title){
          chat={title,skin:'anon_01',mode:'chat',group:false,battery:82,showPercent:true,sfx:true,sfxVolume:.34,
            slideInOut:true,framing:'official',events:[]};
          clip=phone('phone',start,dur,{phone:chat});
        }

        clip.dur=round(start+dur-clip.start);
        chat.events.push({id:uid('pe'),at:round(start-clip.start+.25),kind:'msg',side:['post','reply'].includes(fx)?'self':'other',
          name:title,icon:'',text:p.text,read:0});
      }else chat=null;
    }
    s.layers=s.layers.filter(l=>l.actor||l.clips.length);
    s.layers.push(say);
    s.lines=cues.map(p=>({id:uid('line'),track:say.id,speakerId:actors[p.id]||'',speakerName:p.who,text:p.text,start:p.start,dur:p.dur}));
    return s;
  }
  function project(scenes,backgrounds,split=false,voiced=true,continuous=false){
    const images=[],media=[],list=[],chapter='ch_maple';
    const audios=[];
    function addVoice(p){
      const key=p.cue,source=voiced&&G.mapleVoice(p);
      if(!source)return null;
      const id='jp_'+key.replace('-','_'),name=String(p.n).padStart(2,'0')+' · '+p.line+'　'+p.who+'　'+source.jp.slice(0,18);
      return addAudio(id,name,source);
    }
    const album=voiced&&continuous?((track,n)=>addAudio('mix_'+n+'_'+track.rev,'0'+n+'　'+track.name+' · 日语对白',track)):null;
    function addAudio(id,name,source){
      const {dur,peaks,size}=source;
      const item={id,name:name+'.mp3',dur,peaks,size,addedAt:Date.now(),dataUrl:source.src};
      audios.push(item);media.push({id,kind:'audio',name,folder:chapter,dur});
      return item;
    }
    for(const s of scenes){
      const id=s.cast?s.place:s.place==='basement'?'ring':s.key==='opening'?'creek':'grove',name=s.cast?s.title:id==='ring'?'RiNG 地下室':id==='creek'?'拾遗之森 · 溪边':'拾遗之森 · 红枫';
      if(!images.some(i=>i.id===id)){
        images.push({id,name:name+'.jpg',w:1672,h:941,addedAt:Date.now(),dataUrl:backgrounds[id]});
        media.push({id,kind:'image',w:1672,h:941,name,folder:chapter});
      }
      if(split){
        for(const n of new Set(s.pages.map(p=>p.n))){
          const part=s.pages.filter(p=>p.n===n);
          list.push(timeline(part,String(n).padStart(2,'0')+'　'+part[0].heading,id,addVoice,album,s.cast));
        }
      }else list.push(timeline(s.pages,s.title,id,addVoice,album,s.cast));
    }
    const props={pebble:'沉睡的企鹅石',penguin:'企鹅石',beetle:'独角仙',fly:'展翅',jewel:'星石',stones:'梦境中的石头'};
    for(const [id,name] of Object.entries(props)){
      if(!list.some(s=>s.layers.some(l=>l.clips.some(c=>c.image?.id===id))))continue;
      images.push({id,name:name+'.png',w:1672,h:941,addedAt:Date.now(),dataUrl:backgrounds[id]});
      media.push({id,kind:'image',w:1672,h:941,name,folder:chapter});
    }
    return {v:6,id:'story_dub3_'+list[0].id+'_'+list.length+'_'+(voiced?continuous?'mix':'edit':'mute'),name:split?'星石之塔 · 消失的名字':scenes[0].title,
      savedAt:Date.now(),picture:{ratio:'16:9',ground:0,groundColor:'#000000'},
      chapters:[{id:chapter,name:scenes[0].cast?'星石之塔 · 剧情回顾':'拾遗之森',scenes:list}],media,bundle:{images,audios}};
  }
  function link(story){
    const bytes=new TextEncoder().encode(JSON.stringify(story));
    let s='';
    for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));
    return 'https://live2d.sakiko.app/#show=u.'+btoa(s).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  }
  G.Sakiko={project,link};
})();
