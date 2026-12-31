import http from 'node:http';
const feed = process.argv[2] === 'feed';
const {default: worker} = await import(feed ? './morning-display-feed/dist/server/index.js' : './morning-departures/dist/server/index.js');
const port = Number(process.env.PORT || (feed ? 3001 : 3000));
http.createServer(async (req,res) => {
  try {
    if (req.method !== 'GET') return res.writeHead(405).end();
    const request = new Request('http://localhost'+req.url, {headers:req.headers});
    const response = await worker.fetch(request, {TFL_APP_KEY:process.env.TFL_APP_KEY}, {waitUntil:p=>Promise.resolve(p).catch(()=>{})});
    const bytes = Buffer.from(await response.arrayBuffer());
    res.writeHead(response.status,Object.fromEntries(response.headers)).end(bytes);
  } catch { res.writeHead(502).end('Dashboard request failed'); }
}).listen(port,process.env.HOST || '127.0.0.1',()=>console.log('Listening on port '+port));
