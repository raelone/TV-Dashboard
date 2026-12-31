import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import worker from '../worker/index.mjs';import {loadFont,renderBoard,isNorthboundBrixton} from '../worker/raster.mjs';
test('Image board uses northbound fields without excluding arrivals or destination Brixton',()=>{
 assert.equal(isNorthboundBrixton({line:'victoria',platform:'Northbound - Platform 1',destinationId:'940GZZLUBXN',destination:'Brixton Underground Station',direction:'inbound'}),true);
 assert.equal(isNorthboundBrixton({line:'victoria',platform:'Northbound - Platform 2',destination:'Walthamstow Central'}),true);
 assert.equal(isNorthboundBrixton({line:'victoria',platform:'Southbound - Platform 3',direction:'northbound'}),false);
 assert.equal(isNorthboundBrixton({line:'victoria',platform:'Platform unconfirmed',direction:'northbound'}),true);
 assert.equal(isNorthboundBrixton({line:'victoria',platform:'Platform unconfirmed',direction:'outbound'}),false);
 assert.equal(isNorthboundBrixton({line:'windrush',platform:'Northbound - Platform 1'}),false);
});
test('DR.Display setup loads without credentials and tells the player to leave them blank',async()=>{
 const response=await worker.fetch(new Request('https://example.com/dr-display/'),{});assert.equal(response.status,200);assert.equal(response.headers.get('www-authenticate'),null);const html=await response.text();assert.match(html,/Leave username and password blank/);assert.match(html,/15000/);assert.match(html,/data before rendering/);
});
test('Numbered PNG is returned anonymously without any display secrets',async()=>{
 const previousFetch=globalThis.fetch,previousFont=globalThis.FONT_BASE64;
 globalThis.FONT_BASE64=readFileSync('assets/DejaVuSans.ttf').toString('base64');
 const now=new Date().toISOString();
 let fetches=0;
 globalThis.fetch=async url=>{fetches++;return url.includes('nationalrail.co.uk')?new Response('<script id="__NEXT_DATA__">'+JSON.stringify({props:{pageProps:{liveTrainsState:{queries:[{state:{data:{pages:[{generatedAt:now,departureStation:{crs:'LGJ'},services:[]}]}}}]}}}})+'</script>'):Response.json([]);};
 try{const response=await worker.fetch(new Request('https://example.com/dr-display/1.png'),{});assert.equal(response.status,200);assert.equal(response.headers.get('content-type'),'image/png');assert.equal(response.headers.get('www-authenticate'),null);assert.deepEqual([...new Uint8Array(await response.arrayBuffer()).slice(0,8)],[137,80,78,71,13,10,26,10]);assert.ok(Date.parse(response.headers.get('x-image-generated-at'))>=Date.parse(response.headers.get('x-data-refreshed-at')));
 const firstCount=fetches;const second=await worker.fetch(new Request('https://example.com/dr-display/1.png'),{});assert.equal(second.status,200);assert.ok(fetches>firstCount,'Each successive image GET must attempt a data refresh before rendering, even inside 55 seconds');assert.ok(Date.parse(second.headers.get('x-image-generated-at'))>=Date.parse(second.headers.get('x-data-refreshed-at')));
 }
 finally{globalThis.fetch=previousFetch;if(previousFont===undefined)delete globalThis.FONT_BASE64;else globalThis.FONT_BASE64=previousFont;}
});
test('Image probes do not trigger an unnecessary second data refresh',async()=>{
 const previousFetch=globalThis.fetch;globalThis.fetch=()=>{throw Error('HEAD must not fetch sources');};
 try{const response=await worker.fetch(new Request('https://example.com/dr-display/1.png',{method:'HEAD'}),{});assert.equal(response.status,200);assert.equal((await response.arrayBuffer()).byteLength,0);}finally{globalThis.fetch=previousFetch;}
});
test('Only 1.png is offered; the next slide correctly returns 404 without authentication',async()=>assert.equal((await worker.fetch(new Request('https://example.com/dr-display/2.png'),{})).status,404));
test('Renderer produces a real RGB PNG at 1920 by 1080',()=>{
 loadFont(readFileSync('assets/DejaVuSans.ttf'));const bytes=renderBoard({},{});assert.deepEqual([...bytes.slice(0,8)],[137,80,78,71,13,10,26,10]);const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);assert.equal(view.getUint32(16),1920);assert.equal(view.getUint32(20),1080);assert.equal(bytes[25],2);assert.ok(bytes.length>50000&&bytes.length<1000000);
});

test('Viewer fetches one background, redraws countdowns locally and stops after 30 minutes',async()=>{
 const vm=await import('node:vm');
 const {drawBoard,palette}=await import('../worker/layout.mjs');
 const source=readFileSync('worker/viewer.mjs','utf8').replace(/^import .*$/m,'');
 let now=Date.parse('2026-01-05T08:00:00Z'),tick,requests=0,images=0;
 const output=[],button={focus(){}},main={style:{}};
 const ctx={clearRect(){output.length=0},fillRect(){},measureText(s){return {width:s.length*8}},fillText(s){output.push(s)}};
 const expected=new Date(now+61000).toISOString();
 const data={version:1,background:'/app/test.png',feeds:{brixton:{generatedAt:expected,services:[{line:'victoria',platform:'Northbound',destination:'Test train',expected}]}},errors:{}};
 const settle=()=>new Promise(resolve=>setImmediate(resolve));
 vm.runInNewContext(source,{drawBoard,palette,Date:class extends Date{static now(){return now}},
 document:{querySelector:q=>q==='canvas'?{getContext:()=>ctx}:q==='button'?button:main,addEventListener(){}},
 window:{addEventListener(){}},Image:class{async decode(){images++}},AbortController,setTimeout,clearTimeout,
 setInterval(fn){tick=fn},fetch:async url=>{assert.equal(url,'/app/data.json');requests++;return Response.json(data)}});
 await settle();assert(output.includes('Test train'));assert(output.includes('2'));
 now+=2000;tick();assert(output.includes('1'));assert.equal(requests,1);
 now+=53000;tick();await settle();assert.equal(requests,2);assert.equal(images,1);
 now+=1745000;tick();await settle();assert.equal(requests,2);assert.equal(button.hidden,false);
 button.onclick();await settle();assert.equal(requests,3);assert.equal(images,1);
});
