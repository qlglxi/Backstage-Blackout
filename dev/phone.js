// Run manually on a trusted LAN. Only public game routes are served.
'use strict';
const os=require('node:os'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {randomBytes}=require('node:crypto');
const dir=path.resolve(__dirname,'..');
const privateIP=ip=>/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.webp':'image/webp','.json':'application/json'};
const resources=new Map([['index.html','index.html'],['styles.css','styles.css']]);
function collect(folder){
  for(const f of fs.readdirSync(path.join(dir,folder),{withFileTypes:true})){
    const name=folder+'/'+f.name;
    if(f.isDirectory()){
      if(folder!=='assets'||['boss-candidates-20261207-v2','story','strips','tower-050','maple-album'].includes(f.name))collect(name);
    }
    else if(f.isFile()&&Object.hasOwn(types,path.extname(name)))resources.set(name,name);
  }
}
collect('src');collect('assets');
function serve(ip,port,code){
  const prefix='/'+code+'/';
  return http.createServer((req,res)=>{
    const route=req.url.split('?')[0],p=route.slice(prefix.length)||'index.html';
    if(req.headers.host!==ip+':'+port||!(privateIP(req.socket.remoteAddress)||req.socket.remoteAddress==='127.0.0.1')||
       !['HEAD','GET'].includes(req.method)||!route.startsWith(prefix)||!resources.has(p)){
      res.writeHead(404);res.end();return;
    }
    res.setHeader('Content-Type',types[path.extname(p)]);
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Cache-Control','no-cache');
    if(p==='assets/local-set.js'||req.method==='HEAD'){res.end();return;}
    fs.createReadStream(path.join(dir,resources.get(p))).on('error',()=>res.destroy()).pipe(res);
  }).listen(port,ip);
}
if(require.main===module){
  const ips=Object.values(os.networkInterfaces()).flat().filter(a=>!a.internal&&a.family==='IPv4'&&privateIP(a.address));
  if(!ips.length){console.error('未找到局域网地址，请检查 Wi-Fi 连接。');process.exitCode=1;}
  const code=randomBytes(12).toString('hex');
  const addr=process.argv[2];
  if(addr&&!ips.some(i=>i.address===addr))throw Error('请选择本机的局域网 IPv4。');
  if(!addr&&ips.length>1){
    console.log('检测到多个网卡，请选连接手机所在 Wi-Fi 的地址，运行下列对应命令。');
    for(const i of ips)console.log('node dev/phone.js '+i.address);
  }else if(ips.length){
    const ip=addr||ips[0].address,port=49748;
    serve(ip,port,code).on('listening',()=>{
      console.log('同一 Wi-Fi 下用手机浏览器打开以下链接，按 Ctrl+C 停止。请勿公开转发。');
      console.log('http://'+ip+':'+port+'/'+code+'/');
    }).on('error',err=>{console.error('无法启动手机试玩服务',err.code);process.exitCode=1;});
  }
}
module.exports={serve};
