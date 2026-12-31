import {weatherSvg} from './weather.mjs';
const SOURCES = {
 brixton:'StopPoint/940GZZLUBXN/Arrivals',denmark:'StopPoint/910GDENMRKH/Arrivals',
 farringdon:'StopPoint/940GZZLUFCN/Arrivals',elephant:'StopPoint/940GZZLUEAC/Arrivals',
 pomfret:'StopPoint/490011090E/Arrivals',junction:'StopPoint/490011090S/Arrivals',
 status:'Line/victoria,circle,hammersmith-city,metropolitan,northern,bakerloo,windrush/Status?detail=true'
};
const STATIONS={brixton:['940GZZLUBXN','brixton-underground-station'],farringdon:['940GZZLUFCN','farringdon-underground-station'],elephant:['940GZZLUEAC','elephant-castle-underground-station']};
const BUS_CODES={pomfret:'71803',junction:'48133'};
const LINE_IDS=['victoria','windrush','circle','hammersmith-city','metropolitan','northern','bakerloo'];
const feedCache=new Map();
const sourceCooldown=new Map();
let countdownCache=null,countdownPending=null;
export const RAIL_URL='https://www.nationalrail.co.uk/live-trains/departures/loughborough-junction/';
function railPage(html,crs){
 const match=html.match(/<script\s+id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
 if(!match)throw Error('National Rail board format unavailable');
 const queries=JSON.parse(match[1])?.props?.pageProps?.liveTrainsState?.queries||[];
 const page=queries.flatMap(q=>q.state?.data?.pages||[]).find(p=>p.departureStation?.crs===crs&&Array.isArray(p.services));
 if(!page?.generatedAt)throw Error('National Rail departure board unavailable');return page;
}
export function parseRail(html){
 const page=railPage(html,'LGJ');
 return {generatedAt:page.generatedAt,messages:page.nrccMessages||[],services:page.services.filter(s=>s.serviceType?.mode==='Train').map(s=>({
  id:s.rid,destination:s.destination?.map(d=>d.locationName).join(' / ')||'Destination unconfirmed',south:s.destination?.some(d=>d.crs==='SUO')||false,
  via:s.destination?.map(d=>d.via).filter(Boolean).join(' / ')||'',platform:s.platform||'',scheduled:s.departureInfo?.scheduled,
  estimated:s.departureInfo?.estimated||s.departureInfo?.scheduled,cancelled:!!s.isCancelled||/cancel/i.test(s.status?.status||''),status:s.status?.status||'Unknown'
 }))};
}
export function parseDenmark(html){
 const page=railPage(html,'DMK');
 const services=page.services.filter(s=>s.serviceType?.mode==='Train'&&s.operator?.code==='LO'&&!s.destination?.some(d=>d.crs==='CLJ')&&s.destination?.some(d=>/Dalston|Highbury|New Cross|Shadwell|Whitechapel/i.test(d.locationName)));
 return {generatedAt:page.generatedAt,services:services.map(s=>({id:s.rid,line:'windrush',lineName:'Windrush',destination:s.destination.map(d=>d.locationName).join(' / '),direction:'inbound',platform:s.platform?'Platform '+s.platform:'Platform unconfirmed',expected:s.departureInfo?.estimated||s.departureInfo?.scheduled,scheduled:s.departureInfo?.scheduled,cancelled:!!s.isCancelled||/cancel/i.test(s.status?.status||''),status:s.status?.status||'Unknown'}))};
}
function decodeHtml(value){return value.replace(/&(#x[0-9a-f]+|#\d+|quot|apos|amp|lt|gt);/gi,(_,entity)=>{if(entity[0]==='#')return String.fromCodePoint(entity[1].toLowerCase()==='x'?parseInt(entity.slice(2),16):parseInt(entity.slice(1),10));return {quot:'"',apos:"'",amp:'&',lt:'<',gt:'>'}[entity.toLowerCase()];});}
export function normalizeTfl(key,rows,now=Date.now()){
 if(!Array.isArray(rows))throw Error('Unexpected source response');
 if(key==='status')return {generatedAt:new Date(now).toISOString(),lines:rows.map(l=>({id:l.id,name:l.name,statuses:(l.lineStatuses||[]).filter(s=>!s.validityPeriods?.length||s.validityPeriods.some(p=>p.isNow===true||(p.isNow===undefined&&Date.parse(p.fromDate)<=now&&Date.parse(p.toDate)>=now))).map(s=>({description:s.statusSeverityDescription,severity:s.statusSeverity,reason:s.reason||''}))}))};
 return {generatedAt:rows.reduce((latest,r)=>r.timestamp&&r.timestamp>latest?r.timestamp:latest,'')||new Date(now).toISOString(),services:rows.map(r=>({id:r.id,vehicleId:r.vehicleId,line:r.lineId,lineName:r.lineName,destination:r.destinationName||r.towards||'Destination unconfirmed',destinationId:r.destinationNaptanId,platform:r.platformName||'',direction:r.direction||'',scheduled:r.scheduledArrival||r.scheduledDeparture,expected:r.expectedArrival||r.scheduledArrival||r.scheduledDeparture,cancelled:r.isCancelled===true||r.cancelled===true,status:r.status&&r.status.status||r.status||'',location:r.currentLocation||'',towards:r.towards||''}))};
}
export function parseStationPredictions(html,stopId){
 const tag=html.match(/<input\b[^>]*\bid=["']json-response["'][^>]*>/i)?.[0];
 const value=tag?.match(/\bvalue="([^"]*)"/i)?.[1];
 if(value===undefined)throw Error('TfL station board format unavailable');
 const rows=JSON.parse(decodeHtml(value));if(!Array.isArray(rows)||rows.some(r=>r.naptanId&&r.naptanId!==stopId))throw Error('Unexpected station departure board');
 return normalizeTfl('arrivals',rows);
}
export function parseCountdown(text,code){
 const records=text.trim().split(/\r?\n/).filter(Boolean).map(line=>JSON.parse(line));
 const header=records.find(r=>Array.isArray(r)&&r[0]===4);
 if(!header||!Number.isFinite(header[2]))throw Error('TfL Countdown response format unavailable');
 const aliases={'Clapham Jn':'Clapham Junction','Sth Kensington':'South Kensington','Camberwell Grn':'Camberwell Green'};
 return {generatedAt:new Date(header[2]).toISOString(),services:records.filter(r=>r[0]===1&&String(r[2])===code&&Number.isFinite(r[5])).map(r=>({id:code+'-'+r[3]+'-'+r[5],line:String(r[3]).toLowerCase(),lineName:String(r[3]),destination:aliases[r[4]]||r[4],platform:code==='71803'?'Stop F':'Stop B',direction:'',expected:new Date(r[5]).toISOString()}))};
}
export function parseStatusPage(html,now=Date.now()){
 const found=new Map();let visits=0;
 function visit(value,depth=0){
  if(depth>35||++visits>100000)return;
  if(Array.isArray(value)){for(const item of value)visit(item,depth+1);}
  else if(value&&typeof value==='object'){
   if(LINE_IDS.includes(value.id)&&Array.isArray(value.lineStatuses)){
    const entry=found.get(value.id)||{id:value.id,name:value.name,lineStatuses:[]};entry.lineStatuses.push(...value.lineStatuses);found.set(value.id,entry);
   }
   for(const item of Object.values(value))visit(item,depth+1);
  }else if(typeof value==='string'&&value.includes('lineStatuses')){try{visit(JSON.parse(value),depth+1);}catch{}}
 }
 for(const match of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)){
  const raw=match[1].match(/self\.__next_f\.push\((\[[\s\S]*\])\)\s*;?$/)?.[1];if(!raw)continue;
  let payload;try{payload=JSON.parse(raw)[1];}catch{continue;}
  if(typeof payload!=='string')continue;
  for(const line of payload.split('\n')){const colon=line.indexOf(':');if(colon<0)continue;try{visit(JSON.parse(line.slice(colon+1)));}catch{}}
 }
 if(!found.has('victoria'))throw Error('TfL line status page format unavailable');
 const normalized=normalizeTfl('status',[...found.values()],now);
 for(const line of normalized.lines){const seen=new Set();line.statuses=line.statuses.filter(s=>{const key=s.severity+':'+s.reason;if(seen.has(key))return false;seen.add(key);return true;});if(line.statuses.some(s=>s.severity!==10))line.statuses=line.statuses.filter(s=>s.severity!==10);if(!line.statuses.length&&/Good service on all other lines/i.test(html))line.statuses=[{severity:10,description:'Good Service',reason:''}];}
 return normalized;
}
async function responseFor(url,fetcher,accept='application/json'){
 const blocked=sourceCooldown.get(url);if(blocked&&blocked.until>Date.now())throw blocked.error;
 const response=await fetcher(url,{headers:{Accept:accept,'Cache-Control':'no-cache'},signal:AbortSignal.timeout(15000)});
 if(!response.ok){const error=Error('Source returned HTTP '+response.status);error.status=response.status;const retry=response.headers?.get('Retry-After');error.retryAfterSeconds=Math.max(55,Number(retry)||Math.ceil((Date.parse(retry)-Date.now())/1000)||60);if(response.status===429||retry)sourceCooldown.set(url,{until:Date.now()+error.retryAfterSeconds*1000,error});throw error;}sourceCooldown.delete(url);return response;
}
async function preferredFeed(key,fetcher){
 if(key==='rail')return {...parseRail(await (await responseFor(RAIL_URL,fetcher,'text/html')).text()),source:'National Rail'};
 if(key==='denmark')return {...parseDenmark(await (await responseFor('https://www.nationalrail.co.uk/live-trains/departures/denmark-hill/',fetcher,'text/html')).text()),source:'National Rail'};
 if(BUS_CODES[key]){
  if(!countdownCache||Date.now()-countdownCache.time>=50000){
   if(!countdownPending)countdownPending=(async()=>{const url='https://countdown.api.tfl.gov.uk/interfaces/ura/instant_V1?StopCode1=71803,48133&ReturnList=StopPointName,StopCode1,LineName,DestinationText,EstimatedTime';const text=await (await responseFor(url,fetcher,'text/plain')).text();parseCountdown(text,BUS_CODES[key]);countdownCache={text,time:Date.now()};})();
   try{await countdownPending;}finally{countdownPending=null;}
  }
  return {...parseCountdown(countdownCache.text,BUS_CODES[key]),source:'TfL Countdown'};
 }
 if(key==='status')return {...parseStatusPage(await (await responseFor('https://tfl.gov.uk/tube-dlr-overground/status/',fetcher,'text/html')).text()),source:'TfL status'};
 if(STATIONS[key]){
  const [id,slug]=STATIONS[key],base='https://tfl.gov.uk/tube/stop/'+id+'/'+slug;
  if(key==='elephant'){
   const boards=await Promise.all(['bakerloo','northern'].map(async line=>parseStationPredictions(await (await responseFor(base+'?lineId='+line,fetcher,'text/html')).text(),id)));
   return {generatedAt:boards.map(b=>b.generatedAt).sort().pop(),services:boards.flatMap(b=>b.services),source:'TfL station board'};
  }
  const stationUrl=key==='farringdon'?base+'?lineId=circle,hammersmith-city,metropolitan':base;
  const html=await (await responseFor(stationUrl,fetcher,'text/html')).text();return {...parseStationPredictions(html,id),source:'TfL station board'};
 }
 throw Error('Unknown feed');
}
export async function loadFeed(key,fetcher=fetch,appKey){
 if(key!=='rail'&&!SOURCES[key])return null;
 let firstError;
 try{return {...await preferredFeed(key,fetcher),fetchedAt:new Date().toISOString()};}catch(error){firstError=error;}
 if(key==='rail')throw firstError;
 let url='https://api.tfl.gov.uk/'+SOURCES[key];if(appKey)url+=(url.includes('?')?'&':'?')+'app_key='+encodeURIComponent(appKey);
 const rows=await (await responseFor(url,fetcher)).json();return {...normalizeTfl(key,rows),source:'TfL',fetchedAt:new Date().toISOString()};
}
export default {
 async fetch(request,env,ctx){
  const url=new URL(request.url);
  if(request.method!=='GET')return new Response('Method not allowed',{status:405});
  if(url.pathname==='/'||url.pathname==='/index.html')return new Response(HTML,{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-cache','x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin'}});
  if(['/tv','/tv/','/display','/display/'].includes(url.pathname))return new Response(TV_HTML,{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-cache','x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin'}});
  if(url.pathname==='/weather.svg')return weatherSvg();
  if(url.pathname==='/favicon.svg')return new Response('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#162e3c"/><circle cx="32" cy="32" r="13" fill="#fabe51"/></svg>',{headers:{'content-type':'image/svg+xml'}});
  if(!url.pathname.startsWith('/api/'))return new Response('Not found',{status:404});
  const key=url.pathname.slice(5);if(key!=='rail'&&!SOURCES[key])return Response.json({error:'Unknown feed'},{status:404});
  try{
   const cached=feedCache.get(key);if(cached&&cached.expires>Date.now())return Response.json(cached.value,{headers:{'cache-control':'public, max-age=0','x-content-type-options':'nosniff'}});
   const result=await loadFeed(key,fetch,env?.TFL_APP_KEY);feedCache.set(key,{value:result,expires:Date.now()+50000});return Response.json(result,{headers:{'cache-control':'public, max-age=50','x-content-type-options':'nosniff'}});
  }catch(error){console.error('Live feed failed',key,error?.status||'Source unavailable');return Response.json({error:'Live feed temporarily unavailable',code:error?.status===429?'rate_limited':'source_unavailable',retryAfterSeconds:error?.retryAfterSeconds||55,source:key==='rail'?'National Rail':'TfL'},{status:503,headers:{'cache-control':'no-store','retry-after':String(error?.retryAfterSeconds||55)}});}
 }
};
