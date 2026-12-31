import {londonWeather} from './weather.mjs';
import {loadFeed} from './data.mjs';
import {loadFont,renderBoard} from './raster.mjs';
const keys=['rail','brixton','denmark','farringdon','elephant','pomfret','junction','status'];
const state={},errors={};let fontLoaded=false,cachedImage=null,generating=null;
function initialise(){if(fontLoaded)return;loadFont(Uint8Array.from(atob(FONT_BASE64),c=>c.charCodeAt(0)));fontLoaded=true;}
let loading,snapshot;
async function readFeed(key,env){
 try{return await loadFeed(key,fetch,env.TFL_APP_KEY)}
 catch(error){
  if(!['brixton','elephant','farringdon'].includes(key))throw error;
  const response=await fetch('https://morning-departures-london.raelone.chatgpt.site/api/'+key,{signal:AbortSignal.timeout(5000)});
  if(!response.ok)throw error;
  const board=await response.json();
  if(!Array.isArray(board.services)||!Number.isFinite(Date.parse(board.generatedAt)))throw error;
  return board;
 }
}
function refreshFeeds(env){
 if(!loading)loading=(async()=>{
  let cursor=0;async function refreshNext(){while(cursor<keys.length){const key=keys[cursor++];try{state[key]=await readFeed(key,env);delete errors[key];}catch(error){errors[key]=true;console.error('Display source unavailable',key,error?.status||'Source unavailable');}}}await Promise.all([londonWeather().then(w=>{state.weather=w}),refreshNext(),refreshNext(),refreshNext()]);
 })().finally(()=>{loading=null});
 return loading;
}
async function image(env){
 if(generating)return generating;
 generating=(async()=>{
  await refreshFeeds(env);
  const dataRefreshedAt=new Date().toISOString();initialise();const stamp=Date.now(),bytes=renderBoard(state,errors,stamp);cachedImage={time:stamp,dataRefreshedAt,generatedAt:new Date(stamp).toISOString(),bytes};return bytes;
 })();try{return await generating;}finally{generating=null;}
}
async function appData(env){
 if(snapshot&&Date.now()-snapshot.time<50000)return snapshot.body;
 await refreshFeeds(env);
 const time=Date.now();
 const feeds={weather:state.weather};
 for(const key of keys){
  const d=state[key];
  if(!d)continue;
  const {source,generatedAt}=d;
  if(key==='status'){
   feeds[key]={generatedAt,lines:d.lines.map(({id,statuses})=>({id,statuses:statuses.map(({severity,description})=>({severity,description}))}))};
  }else{
   const services=d.services.map(({destination,destinationId,platform,direction,expected,estimated,scheduled,line,lineName,status,cancelled,south,via})=>
    ({destination,destinationId,platform,direction,expected,estimated,scheduled,line,lineName,status,cancelled,south,via}));
   feeds[key]={source,generatedAt,services};
  }
 }
 const body=JSON.stringify({version:1,generatedAt:new Date(time).toISOString(),timezone:'Europe/London',refreshSeconds:55,background:BACKGROUND_PATH,feeds,errors});
 snapshot={time,body};
 return body;
}
export default {
 async fetch(request,env){
  if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
  const url=new URL(request.url);
  const path=url.pathname;
  if(path==='/app'||path==='/app/')return new Response(APP_HTML,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'}});
  if(path.startsWith('/app/')&&(path===BACKGROUND_PATH||path==='/app/background.png')){
   return new Response(request.method==='HEAD'?null:Uint8Array.from(atob(BACKGROUND_BYTES),ch=>ch.charCodeAt(0)),{headers:{'Content-Type':'image/png','Cache-Control':path===BACKGROUND_PATH?'public,max-age=31536000,immutable':'public,max-age=300'}});
  }
  if(path==='/app/data.json')return new Response(request.method==='HEAD'?null:await appData(env),{headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
  if(['/dr-display/1.png','/1.png'].includes(url.pathname)){
   if(request.method==='HEAD')return new Response(null,{headers:{'content-type':'image/png','cache-control':'no-store'}});
   try{const bytes=await image(env);return new Response(request.method==='HEAD'?null:bytes,{headers:{'content-type':'image/png','cache-control':'no-store, max-age=0','x-content-type-options':'nosniff','x-data-refreshed-at':cachedImage.dataRefreshedAt,'x-image-generated-at':cachedImage.generatedAt,'x-feed-status':keys.map(k=>k+'='+(errors[k]||!state[k]?'unavailable':Date.now()-Date.parse(state[k].generatedAt)>120000?'stale':'ok')).join(',')}});}catch(error){console.error('Image renderer failed',error?.message);return new Response('Image generation temporarily unavailable',{status:503,headers:{'cache-control':'no-store'}});}
  }
  if(url.pathname==='/health')return Response.json({generatedAt:cachedImage?new Date(cachedImage.time).toISOString():null,feeds:Object.fromEntries(keys.map(k=>[k,{available:!!state[k],error:!!errors[k],generatedAt:state[k]?.generatedAt||null}]))},{headers:{'cache-control':'no-store'}});
  if(['/','/dr-display','/dr-display/'].includes(url.pathname))return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DR.Display · Morning Dashboard</title><style>body{margin:30px;background:#091722;color:#f3f8fc;font:18px Arial}img{width:100%;height:auto}p{line-height:1.6}</style><h1>Morning Dashboard · DR.Display</h1><p>Image format: PNG. Base directory: <strong>/dr-display/</strong>. Image sequence: <strong>1.png</strong> only. DR.Display reloads the server every 60 seconds. Each image request updates the data before rendering. This browser preview requests a fresh frame every 55 seconds. Leave username and password blank in Apple TV Settings → Apps → DR.Display.</p><img id="board" alt="Live morning transport dashboard" src="/dr-display/1.png"><script>setInterval(function(){document.getElementById("board").src="/dr-display/1.png?t="+Date.now();},55000);</script></html>',{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store'}});
  return new Response('Not found',{status:404,headers:{'cache-control':'no-store'}});
 }
};
