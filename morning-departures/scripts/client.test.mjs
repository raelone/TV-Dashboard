import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import vm from 'node:vm';
const script=readFileSync(new URL('../app.html',import.meta.url),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
const expectedArrival=new Date(Date.now()+600000).toISOString(),timestamp=new Date().toISOString();
function board(failServer=[]){
 const nodes=new Map(),requests=[],intervals=[];const node=s=>{if(!nodes.has(s))nodes.set(s,{innerHTML:'',textContent:'',style:{},value:'all',addEventListener(){}});return nodes.get(s);};
 const raw=(destinationName,destinationNaptanId,direction='inbound')=>({destinationName,destinationNaptanId,direction,expectedArrival,timestamp,lineId:'windrush',lineName:'Windrush',platformName:'Platform 2'});
 const predictions={brixton:[
  {...raw('Brixton Underground Station','940GZZLUBXN'),lineId:'victoria',platformName:'Northbound - Platform 1'},
  {...raw('Walthamstow Central Underground Station','940GZZLUWWL'),lineId:'victoria',platformName:'Northbound - Platform 2'},
  {...raw('Southbound test','southbound','northbound'),lineId:'victoria',platformName:'Southbound - Platform 3'},
  {...raw('Unspecified test','unknown'),lineId:'victoria',platformName:'Platform unconfirmed'}
 ],denmark:[raw('Dalston Junction Rail Station','910GDALS'),raw('Clapham Junction Rail Station','910GCLPHMJ1','outbound')]};
 const context=vm.createContext({document:{querySelector:node,querySelectorAll:()=>[],addEventListener(){}},window:{addEventListener(){}},navigator:{onLine:true},setTimeout,clearTimeout,AbortController,setInterval(fn,ms){intervals.push(ms);},fetch:async(url,options)=>{
  requests.push({url,options});let key=url.startsWith('/api/')?url.slice(5):url.includes('910GDENMRKH')?'denmark':'brixton';
  if(url.startsWith('/api/')){
   if(failServer.includes(key))return Response.json({error:'Unavailable'},{status:503});
   if(key==='status')return Response.json({generatedAt:timestamp,lines:[{id:'victoria',name:'Victoria',statuses:[{severity:10,description:'Good Service'}]}]});
   return Response.json({generatedAt:timestamp,services:(predictions[key]||[]).map(r=>({line:r.lineId,destination:r.destinationName,destinationId:r.destinationNaptanId,direction:r.direction,platform:r.platformName,expected:r.expectedArrival}))});
  }
  return Response.json(predictions[key]||[]);
 }});vm.runInContext(script,context);return {context,node,requests,intervals};
}
test('Healthy dashboard feeds load from the same origin without cross-origin dependencies',async()=>{
 const {requests,intervals}=board();await new Promise(r=>setImmediate(r));assert.equal(requests.length,8);assert.ok(requests.every(r=>r.url.startsWith('/api/')));assert.ok(intervals.includes(15000));assert.ok(!intervals.includes(30000));
});
test('A failed same-origin feed can recover through the supported credential-free TfL API',async()=>{
 const {requests,node}=board(['denmark']);await new Promise(r=>setImmediate(r));const direct=requests.filter(r=>r.url.startsWith('https://api.tfl.gov.uk/'));assert.equal(direct.length,1);assert.equal(direct[0].options.mode,'cors');assert.equal(direct[0].options.credentials,'omit');assert.match(node('#denmark [data-body], #denmark [data-content]').innerHTML,/Dalston Junction/);
});
test('Brixton includes northbound terminal records and excludes southbound or unlabelled records',async()=>{
 const {node}=board();await new Promise(r=>setImmediate(r));const brixton=node('#brixton [data-body], #brixton [data-content]').innerHTML;assert.match(brixton,/Brixton/);assert.match(brixton,/Walthamstow Central/);assert.doesNotMatch(brixton,/Southbound test|Unspecified test/);assert.equal((brixton.match(/class="departure"/g)||[]).length,2);const denmark=node('#denmark [data-body], #denmark [data-content]').innerHTML;assert.match(denmark,/Dalston/);assert.doesNotMatch(denmark,/Clapham/);
});
