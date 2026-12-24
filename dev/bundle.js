const fs=require('fs');
const read=file=>fs.readFileSync(file,'utf8');
const png=file=>'data:image/png;base64,'+fs.readFileSync(file).toString('base64');
let html=read('index.html').replace(/<link rel="stylesheet" href="([^?]+).*?\/>/g,(_,file)=>'<style>'+read(file)+'</style>');
html=html.replace(/src="(assets\/(?:opening-[123]|ring-basement)\.png)"/g,(_,file)=>'src="'+png(file)+'"');
html=html.replace(/<script src="([^?]+).*?<\/script>/g,(_,file)=>{
  let s=file==='assets/local-set.js'?'':read(file);
  if(file.includes('78-edition')){
    s=s.replace(/"assets\/strips\/comic[0-9]+\.png"/g,p=>JSON.stringify(png(JSON.parse(p))));
    for(const f of fs.readdirSync('assets/tower-050').filter(n=>n.endsWith('.js')))s+='\n'+read('assets/tower-050/'+f);
  }
  if(file.includes('60-album')){
    s=s.replace(/'assets\/strips\/[^']+\.png'/g,p=>"'"+png(p.slice(1,-1))+"'");
    s=s.replace(/'assets\/strips\/[^']+\.webp'/g,p=>"'data:image/webp;base64,"+fs.readFileSync(p.slice(1,-1)).toString('base64')+"'");
  }
  if(file.includes('07-boss')){
    const pics=Object.fromEntries([...s.matchAll(/"([^"]+\.png)"/g)].map(m=>[m[1],png('assets/boss-candidates-20261207-v2/'+m[1])]));
    s=s.replace('var directory =', 'var pics='+JSON.stringify(pics)+';var directory =').replace('file: directory + r[3]','file: pics[r[3]]');
  }

  if(/64-tower-art|72-director/.test(file))s=s.replace(/'assets\/(?:maple-grove|maple-comic|ring-basement|tutorial-faces)\.png'/g,p=>"'"+png(p.slice(1,-1))+"'");
  if(file.includes('72-director')){
    const theatre=fs.readFileSync('assets/story/theatre.html').toString('base64');
    s=s.replace("frame.src='assets/story/theatre.html';","frame.srcdoc=new TextDecoder().decode(Uint8Array.from(atob('"+theatre+"'),c=>c.charCodeAt(0)));");
  }
  if(file.includes('76-maple-stage'))s=s.replace(/'assets\/(?:tutorial-faces|maple-comic)\.png'/g,p=>"'"+png(p.slice(1,-1))+"'");
  if(file.includes('73-tutorial'))s=s.replace("'assets/tutorial-faces.png'","'"+png('assets/tutorial-faces.png')+"'");
  if(file.includes('50-ui'))s=s.replace("'assets/ring-shop.png'","'"+png('assets/ring-shop.png')+"'");
  if(file.includes('74-basement'))s=s.replace(/'assets\/ring-(basement|friends)\.png'/g,path=>"'"+png(path.slice(1,-1))+"'");
  if(file.includes('61-story'))s=s.replace("'assets/ring-tomori.png'","'"+png('assets/ring-tomori.png')+"'");
  if(file.includes('77-residence'))s=s.replace("'assets/tutorial-faces.png'","'"+png('assets/tutorial-faces.png')+"'");
  if(file.includes('78-chapters'))s=s.replace(/'assets\/strips\/\d+\.webp'/g,p=>"'data:image/webp;base64,"+fs.readFileSync(p.slice(1,-1)).toString('base64')+"'");
  if(file.includes('60-album'))s=s.replace(/'assets\/maple-album\/[^']+\.png'/g,p=>"'"+png(p.slice(1,-1))+"'");
  return '<script>\n'+s.replace(/<\/script/gi,'<\\/script')+'\n</script>';
});
fs.writeFileSync(process.argv[2],html);
