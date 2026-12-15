'use strict';

// Standalone, loopback-only publisher. No GitHub secrets are exposed to the UI.
const http = require('node:http');
const {readFile} = require('node:fs/promises');
const {execFile} = require('node:child_process');
const path = require('node:path');
const Content = require('../content-model');
const origin = 'http://127.0.0.1:48765';
const endpoint = 'repos/deschainere2/beerloft-moscow/contents/content.json';
const types = {'.html':'text/html; charset=utf-8','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg',
  '.svg':'image/svg+xml','.js':'text/javascript; charset=utf-8','.woff2':'font/woff2','.css':'text/css; charset=utf-8'};
const json = 'application/json; charset=utf-8';

function github(args, input) {
  return new Promise((resolve,reject)=>{
    const client=execFile('gh',['api','--hostname','github.com',...args],{
      windowsHide:true, encoding:'utf8', maxBuffer:5*1024*1024, timeout:45000,
      env:{...process.env,GH_PROMPT_DISABLED:'1',GH_NO_UPDATE_NOTIFIER:'1',GH_PAGER:''}
    },(err,out,stderr)=>{
      if(err) reject(new Error(/HTTP (409|422)/.test(stderr) ?
        'Меню изменилось. Скачайте свою копию и обновите редактор.' :
        'Проверьте интернет и права текущей учётной записи GitHub CLI на запись в beerloft-moscow.'));
      else resolve(out);
    });
    client.stdin.on('error',()=>{});
    client.stdin.end(input);
  });
}
async function liveContent() {
  const raw=await github([endpoint+'?ref=main','-H','Accept: application/vnd.github.raw+json']);
  Content.validate(JSON.parse(raw));
  return raw;
}
async function update(base, data) {
  const body={
    message:'Обновить материалы Beer Loft через редактор',
    branch:'main', sha:base,
    content:Buffer.from(Content.serialize(data)).toString('base64')
  };
  const sha=(await github([endpoint,'--method','PUT','--input','-','--jq','.content.sha'],JSON.stringify(body))).trim();
  if(!/^[a-f0-9]{40}$/.test(sha)) throw Error('Проверьте результат публикации на GitHub.');
  return sha;
}

function server({load=liveContent, save=update}={}) {
  return http.createServer(async(req,res)=>{
    const reply=(status,content='',type=json)=>{
      res.writeHead(status,{'Content-Type':type, 'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
        'X-Frame-Options':'DENY','Cross-Origin-Resource-Policy':'same-origin','Referrer-Policy':'no-referrer'});
      res.end(content);
    };
    if(`http://${req.headers.host}`!==origin) return reply(403);
    const url=req.url.split('?')[0];
    try{
      if(req.method==='POST' && url==='/admin/publish'){
        if(req.headers.origin!==origin || req.headers['x-beerloft-editor']!=='1' ||
           req.headers['content-type']!=='application/json') return reply(403);
        const chunks=[];
        let size=0;
        for await(const chunk of req){
          size+=chunk.length;
          if(size>4*1024*1024) return reply(413);
          chunks.push(chunk);
        }
        let base, data;
        try{
          ({base,data}=JSON.parse(Buffer.concat(chunks).toString('utf8')));
          if(typeof base!=='string' || !/^[a-f0-9]{40}$/.test(base)) throw Error();
          Content.validate(data);
        }catch{return reply(400, JSON.stringify({error:'Проверьте данные в редакторе.'}))}
        const sha=await save(base,data);
        return reply(200,JSON.stringify({sha}));
      }
      if(req.method!=='GET') return reply(405);
      if(url==='/content.json'){
        const body=await load();
        res.setHeader('X-BeerLoft-Local','1');
        return reply(200,body);
      }
      const file=url.endsWith('/')?url+'index.html':url;
      if(!/^\/(?:(?:index\.html|app\.js|content-model\.js|style\.css)|admin\/(?:index\.html|editor\.(?:css|js))|assets\/(?:menu\/|tables\/)?[A-Za-z0-9_-]+\.(?:webp|png|jpg|svg|woff2))$/.test(file))
        return reply(404);
      const content=await readFile(path.join(__dirname,'..',file));
      reply(200,content,types[path.extname(file)]);
    }catch(error){
      if(error.code==='ENOENT') return reply(404);
      reply(502,JSON.stringify({error:error.message}));
    }
  });
}
module.exports={server,liveContent};
if(require.main===module){
  const app=server();
  app.on('error',()=>{console.error('Не удалось запустить редактор. Проверьте, не открыт ли он в другом окне.');process.exitCode=1});
  app.listen(48765,'127.0.0.1',()=>{
    const link=origin+'/admin/';
    console.log(`Редактор Beer Loft — ${link}\nДля остановки закройте окно или нажмите Ctrl+C.`);
    if(process.argv.includes('--open') && process.platform==='win32')
      execFile('explorer.exe',[link],{windowsHide:true},()=>{});
  });
}
