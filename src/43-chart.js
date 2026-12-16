// 四分音符为一拍，每格半拍。轨道、判定和音乐室预览共享同一份循环谱面。
(function(){
  'use strict';
  const G=window.G;
  const tap={type:'tap'};
  const cache=new WeakMap();
  // 内置曲每行 16 小节。数字表示连点组起拍，H/h 代表强拍长音，L 代表后半小节延音。
  const arrangements=[
    '.H2.L.1HhHL.20L2', '.2h1.0L2H.1h2021',
    '.L0.h1.2HH.L0212', '.1L2h.01LH.h2120',
    '.h1.2H.LH.hL1202', '.0h2.L21hHH.0212',
    '.2L.H.01LhH.2102', '.2H1h02.LhH.2012'
  ];
  function barNotes(code,bpm){
    const row=[tap,null,tap,null,tap,null,tap,null];
    if(code==='-')return row.fill(null);
    if(code==='H'||code==='h'||code==='L'){
      const at=code==='L'?4:0;
      const len=code==='H'?2:1;
      row[at]={type:'hold',len};
      for(let i=1;i<=len*2;i++)row[at+i]=null;
    }else if('012'.includes(code)){
      // 超过 200 BPM 时用正拍连点，避免要求单键在 150 ms 内重复按下。
      const step=bpm>200?2:1;
      const first=Math.min(Number(code)*2,6-2*step);
      for(let i=0;i<3;i++)row[first+i*step]={type:'run',part:i,step};
    }
    return row;
  }
  function make(pattern,bpm){
    const slots=[];
    for(const code of pattern)slots.push(...barNotes(code,bpm));
    return {slots,pattern,beats:slots.length/2};
  }
  function bars(audio,bpm,start){
    return Math.floor((audio.duration-start)*bpm/240+1e-8);
  }
  // 在校准后的网格上检测瞬态和持续能量。音频只在导入、恢复或重设拍点时扫描。
  function analyze(audio,bpm,start){
    const count=bars(audio,bpm,start);
    const data=audio.getChannelData(0),rate=audio.sampleRate;
    const size=Math.max(1,Math.round(rate*.01)),half=rate*30/bpm;
    const onset=new Float32Array(count*8),power=new Float32Array(count*8);
    let prior=0,high=0,peak=0;
    for(let i=Math.max(0,Math.floor(start*rate-size*6));i<data.length;i+=size){
      const u=(i+size/2-start*rate)/half,j=Math.round(u);
      if(j>=onset.length&&u>=onset.length)break;
      let sum=0,diff=0;
      const end=Math.min(data.length,i+size);
      for(let k=i;k<end;k++){
        const v=data[k];
        sum+=v*v;
        diff+=Math.abs(v-(data[k-1]||0));
      }
      const level=Math.sqrt(sum/size),treble=diff/size;
      const attack=Math.max(0,level-prior)+1.6*Math.max(0,treble-high);
      if(j>=0&&j<onset.length&&Math.abs(j-u)*half<rate*.065){
        onset[j]=Math.max(onset[j],attack*(1-Math.abs(j-u)));
      }
      if(u>=0&&u<power.length)power[Math.floor(u)]+=level*size/half;
      peak=Math.max(peak,level);
      prior=level;high=treble;
    }
    const phrases=[];
    for(let i=0;i<power.length;i+=8){
      const energy=power.slice(i,i+8),hits=onset.slice(i,i+8);
      const mean=energy.reduce((x,y)=>x+y,0)/8;
      if(Math.max(...energy)<Math.max(1e-5,peak*.018)){phrases.push({silent:true});continue;}
      let run=0,strongest=-1,hold=0,sustain=-1;
      for(let k=0;k<=4;k+=2){
        // 连点优先选反拍起音清晰的三连组。长条落在相对平稳、能量持续的位置。
        const score=hits[k+1]+.35*(hits[k]+hits[k+2]);
        if(score>strongest){strongest=score;run=k/2;}
        if(k===2)continue;
        const smooth=Math.min(energy[k],energy[k+1],energy[k+2])-hits[k+1]-.5*hits[k+2];
        if(smooth>sustain){sustain=smooth;hold=k;}
      }
      // 同时考虑段落响度和起音的相对强度，避免把每一个小节都编成连点。
      const motion=hits.reduce((sum,v)=>sum+v,0)/8;
      const drive=(strongest+motion)*Math.sqrt(mean);
      phrases.push({drive,smooth:sustain/mean,run:String(run),
        hold:hold?'L':energy[3]>mean*.8?'H':'h'});
    }
    const levels=phrases.filter(p=>!p.silent).map(p=>p.drive).sort((a,b)=>a-b);
    const threshold=levels[Math.floor(levels.length*.62)]||0;
    let pattern='';
    for(const phrase of phrases){
      const last=pattern.slice(-1);
      if(phrase.silent)pattern+='-';
      else if(!last)pattern+='.';
      else if(phrase.drive>0&&phrase.drive>=threshold&&!'012'.includes(last))pattern+=phrase.run;
      else if(phrase.smooth>.14&&(phrase.drive<threshold||!threshold)&&!'HhL'.includes(last))pattern+=phrase.hold;
      else pattern+='.';
    }
    return make(pattern,bpm);
  }
  function forTrack(card){
    const {audio,bpm,id}=card,start=card.start||0;
    if(!audio?.getChannelData)return card.chart||make(arrangements[id],bpm);
    const prior=cache.get(audio);
    if(prior&&prior.bpm===bpm&&prior.start===start)return prior.chart;
    const chart=analyze(audio,bpm,start);
    cache.set(audio,{bpm,start,chart});
    return chart;
  }
  G.Charts={arrangements,make,forTrack,bars};
})();
