import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker,{parseRail,loadFeed,parseDenmark,parseCountdown,parseStationPredictions,parseStatusPage} from '../worker/api.mjs';
const service=(crs,status='OnTime')=>({rid:crs,serviceType:{mode:'Train'},destination:[{crs,locationName:crs==='SUO'?'Sutton (London)':'St Albans',via:'via Wimbledon'}],departureInfo:{scheduled:'2026-12-30T16:00:00Z',estimated:'2026-12-30T16:03:00Z'},status:{status},platform:'2'});
const page={generatedAt:'2026-12-30T15:50:00Z',departureStation:{crs:'LGJ'},services:[service('SUO'),service('SAC','Cancelled')]};
const html='<script id="__NEXT_DATA__" type="application/json">'+JSON.stringify({props:{pageProps:{liveTrainsState:{queries:[{state:{data:{pages:[page]}}}]}}}})+'</script>';
test('National Rail separates Sutton destinations and preserves cancellations, estimates and platform',()=>{const d=parseRail(html);assert.equal(d.services[0].south,true);assert.equal(d.services[1].south,false);assert.equal(d.services[1].cancelled,true);assert.equal(d.services[0].estimated,'2026-12-30T16:03:00Z');assert.equal(d.services[0].platform,'2');assert.equal(d.generatedAt,page.generatedAt);});
test('Changed National Rail markup fails visibly instead of returning an empty board',()=>{assert.throws(()=>parseRail('<html>Unavailable</html>'));});
test('TfL normalisation retains destination IDs for excluding terminal arrivals',async()=>{const d=await loadFeed('brixton',async()=>Response.json([{id:'123',destinationNaptanId:'940GZZLUBXN',destinationName:'Brixton Underground Station',timestamp:'2026-12-30T15:50:00Z',expectedArrival:'2026-12-30T15:55:00Z',lineId:'victoria'}]));assert.equal(d.services[0].destinationId,'940GZZLUBXN');assert.equal(d.services[0].expected,'2026-12-30T15:55:00Z');});
test('Unknown feeds cannot turn the endpoint into an arbitrary proxy',async()=>assert.equal(await loadFeed('https://example.com',()=>{throw Error('must not fetch');}),null));
test('Source errors remain errors rather than empty live departures',async()=>assert.rejects(loadFeed('denmark',async()=>new Response('',{status:503}))));
test('Production endpoint works when the host Cache API throws',async()=>{
 const previousFetch=globalThis.fetch, previousCaches=Object.getOwnPropertyDescriptor(globalThis,'caches');let calls=0;
 Object.defineProperty(globalThis,'caches',{configurable:true,get(){throw Error('Cache API unavailable in this runtime');}});
 globalThis.fetch=async()=>{calls++;return new Response(JSON.stringify([4,'1.0',Date.now()])+'\n'+JSON.stringify([1,'Pomfret Road','71803','345','Peckham',Date.now()+60000]));};
 try{
  const response=await worker.fetch(new Request('https://example.com/api/pomfret'),{},{});assert.equal(response.status,200);assert.equal((await response.json()).services[0].destination,'Peckham');
  assert.equal((await worker.fetch(new Request('https://example.com/api/pomfret'),{},{})).status,200);assert.equal(calls,1);
 }finally{globalThis.fetch=previousFetch;if(previousCaches)Object.defineProperty(globalThis,'caches',previousCaches);else delete globalThis.caches;}
});
test('Countdown separates stop F and station stop B using their verified SMS codes',()=>{
 const ms=Date.now(),text=[[4,'1.0',ms],[1,'Pomfret Road','71803','35','Shoreditch',ms+60000],[1,'Loughborough Junction Station','48133','345','Sth Kensington',ms+120000]].map(JSON.stringify).join('\n');
 const f=parseCountdown(text,'71803'),b=parseCountdown(text,'48133');assert.equal(f.services.length,1);assert.equal(f.services[0].destination,'Shoreditch');assert.equal(f.services[0].platform,'Stop F');assert.equal(b.services[0].destination,'South Kensington');assert.equal(b.services[0].platform,'Stop B');assert.equal(f.generatedAt,new Date(ms).toISOString());
});
test('Denmark Hill rail fallback excludes westbound Overground and other operators',()=>{
 const train=(destination,operator)=>({...service(destination),destination:[{crs:destination,locationName:{DLJ:'Dalston Junction',CLJ:'Clapham Junction',SEV:'Sevenoaks'}[destination]}],operator:{code:operator}});
 const d={...page,departureStation:{crs:'DMK'},services:[train('DLJ','LO'),train('CLJ','LO'),train('SEV','TL')]};
 const document='<script id="__NEXT_DATA__">'+JSON.stringify({props:{pageProps:{liveTrainsState:{queries:[{state:{data:{pages:[d]}}}]}}}})+'</script>';
 const result=parseDenmark(document);assert.equal(result.services.length,1);assert.equal(result.services[0].destination,'Dalston Junction');assert.equal(result.services[0].line,'windrush');assert.equal(result.services[0].direction,'inbound');
});
test('Station-page fallback decodes the published JSON and retains terminal destination IDs',()=>{
 const rows=[{naptanId:'940GZZLUBXN',destinationNaptanId:'940GZZLUBXN',destinationName:'Brixton Underground Station',lineId:'victoria',expectedArrival:'2026-12-30T19:00:00Z',timestamp:'2026-12-30T18:55:00Z'}];
 const escaped=JSON.stringify(rows).replace(/&/g,'&amp;').replace(/"/g,'&quot;');const parsed=parseStationPredictions('<input id="json-response" type="hidden" value="'+escaped+'">','940GZZLUBXN');assert.equal(parsed.services[0].destinationId,'940GZZLUBXN');assert.equal(parsed.services[0].expected,rows[0].expectedArrival);assert.throws(()=>parseStationPredictions('<html>Format changed</html>','940GZZLUBXN'));
});
test('Public status fallback reads JSON without executing scripts and excludes future closures',()=>{
 const now=Date.parse('2026-12-30T18:00:00Z');const lines=[{id:'victoria',name:'Victoria',lineStatuses:[{statusSeverity:10,statusSeverityDescription:'Good Service'}]},{id:'windrush',name:'Windrush',lineStatuses:[{statusSeverity:5,statusSeverityDescription:'Part Closure',validityPeriods:[{isNow:false,fromDate:'2027-01-01T02:00:00Z',toDate:'2027-01-01T09:00:00Z'}]}]}];
 const payload='3:'+JSON.stringify({data:JSON.stringify(lines)})+'\n';const document='<div>Good service on all other lines</div><script>self.__next_f.push('+JSON.stringify([1,payload])+')</script>';
 const result=parseStatusPage(document,now);assert.equal(result.lines.find(l=>l.id==='victoria').statuses[0].severity,10);assert.equal(result.lines.find(l=>l.id==='windrush').statuses[0].severity,10);
});
