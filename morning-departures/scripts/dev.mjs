import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {loadFeed} from '../worker/api.mjs';
const exec = promisify(execFile), memo = new Map();
const portFlag = process.argv.indexOf('--port');
const port = Number(portFlag >= 0 ? process.argv[portFlag + 1] : process.env.PORT || 3000);
// Match the Cloud computer's configured HTTP proxy in development.
async function transport(url) {
  const {stdout} = await exec('curl',['-sS','-L','--fail','--max-time','15',url],{maxBuffer:5*1024*1024});
  return new Response(stdout);
}
http.createServer(async(req,res)=>{
  try {
    const path = new URL(req.url,'http://localhost').pathname;
    if (path.startsWith('/api/')) {
      const key=path.slice(5);let item=memo.get(key);
      if (!item || Date.now()-item.time>20000) {const value=await loadFeed(key,transport);if(!value){res.writeHead(404).end();return;} item={value,time:Date.now()};memo.set(key,item);}
      res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify(item.value));return;
    }
    const tv=['/tv','/tv/','/display','/display/'].includes(path);
    if(!tv && path!=='/' && path!=='/index.html'){res.writeHead(404).end();return;}
    res.writeHead(200,{'content-type':'text/html; charset=utf-8'}).end(await readFile(tv?'tv.html':'app.html'));
  } catch(e){res.writeHead(502,{'content-type':'application/json'}).end(JSON.stringify({error:'Live feed temporarily unavailable'}));}
}).listen(port,'0.0.0.0',()=>console.log('Dashboard ready on port ' + port));
