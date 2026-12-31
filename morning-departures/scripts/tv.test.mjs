import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import vm from 'node:vm';
const html=readFileSync(new URL('../tv.html',import.meta.url),'utf8'),script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
function launch({width=1920,height=1080,path='/tv',fail=false,abortOnce='',hangOnce=''}={}){
 const nodes=new Map(),requests=[],intervals=[],timers=[];const node=id=>{if(!nodes.has(id))nodes.set(id,{innerHTML:'',textContent:'',className:'',style:{},addEventListener(){}});return nodes.get(id);};
 const future=new Date(Date.now()+600000).toISOString(),stamp=new Date().toISOString();
 const raw=(name,id,direction='inbound')=>({destinationName:name,destinationNaptanId:id,direction,lineId:'windrush',lineName:'Windrush',expectedArrival:future,timestamp:stamp,platformName:'Platform 2'});
 const datasets={brixton:[
  {...raw('Brixton Underground Station','940GZZLUBXN'),lineId:'victoria',platformName:'Northbound - Platform 1'},
  {...raw('Walthamstow Central Underground Station','940GZZLUWWL'),lineId:'victoria',platformName:'Northbound - Platform 2'},
  {...raw('Southbound test','southbound','northbound'),lineId:'victoria',platformName:'Southbound - Platform 3'}
 ],denmark:[raw('Dalston Junction Rail Station','910GDALS'),raw('Clapham Junction Rail Station','910GCLPHMJ1','outbound')]};
 class XHR{
  open(method,url){this.url=url;}
  send(){requests.push(this.url);if(this.url===abortOnce){abortOnce='';this.onabort();return;}if(this.url===hangOnce){hangOnce='';return;}this.readyState=4;this.status=fail?502:200;const server=this.url.startsWith('/api/'),key=server?this.url.slice(5):this.url.includes('910GDENMRKH')?'denmark':'brixton';let value=[];
   if(server){if(key==='rail')value={generatedAt:stamp,services:[{south:true,destination:'Sutton',scheduled:future,estimated:future},{south:false,destination:'Luton',scheduled:future,estimated:future}]};else if(key==='status')value={generatedAt:stamp,lines:['victoria','windrush','circle','hammersmith-city','metropolitan','northern','bakerloo'].map(id=>({id,statuses:[{severity:10,description:'Good service'}]}))};else value={generatedAt:stamp,services:(datasets[key]||[]).map(r=>({destination:r.destinationName,destinationId:r.destinationNaptanId,direction:r.direction,line:r.lineId,platform:r.platformName,expected:r.expectedArrival}))};}
   else value=datasets[key]||[];this.responseText=JSON.stringify(value);this.onreadystatechange();
  }
  abort(){if(this.onabort)this.onabort();}
  getResponseHeader(){return null;}
 }
 const context=vm.createContext({document:{getElementById:node,documentElement:{clientWidth:width,clientHeight:height},addEventListener(){},hidden:false},window:{innerWidth:width,innerHeight:height,location:{pathname:path,search:''},addEventListener(){}},XMLHttpRequest:XHR,setTimeout(fn,delay){const t={fn,delay,active:true};timers.push(t);return t;},clearTimeout(t){if(t)t.active=false;},setInterval(fn,delay){intervals.push({fn,delay});}});vm.runInContext(script,context);return {node,requests,intervals,timers};
}
test('All eight boards fit 720p, 1080p and 4K without changing the 16:9 canvas',()=>{
 assert.equal((html.match(/<section class="card /g)||[]).length,8);for(const [width,height,scale] of [[1280,720,2/3],[1920,1080,1],[3840,2160,2],[1920,1200,1]]){const {node}=launch({width,height});assert.equal(node('screen').style.transform,'scale('+scale+')');assert.equal(node('screen').style.top,((height-1080*scale)/2)+'px');}assert.equal(36+88+14+870+12+24+36,1080);assert.equal(48+3*461+441+48,1920);
});
test('TV mode keeps directions and refreshes every 55 seconds',()=>{
 const {node,requests,intervals}=launch();assert.match(node('south-body').innerHTML,/Sutton/);assert.doesNotMatch(node('south-body').innerHTML,/Luton/);assert.match(node('north-body').innerHTML,/Luton/);assert.match(node('denmark-body').innerHTML,/Dalston/);assert.doesNotMatch(node('denmark-body').innerHTML,/Clapham/);assert.match(node('brixton-body').innerHTML,/Brixton/);assert.match(node('brixton-body').innerHTML,/Walthamstow Central/);assert.doesNotMatch(node('brixton-body').innerHTML,/Southbound test/);assert.equal((node('brixton-body').innerHTML.match(/class="departure"/g)||[]).length,2);assert.equal(requests.length,8);assert.ok(intervals.some(i=>i.delay===55000));
});
test('Aborted TV requests recover and do not permanently lock a feed as pending',()=>{
 const {node,requests,intervals}=launch({abortOnce:'/api/denmark'});assert.match(node('denmark-body').innerHTML,/Dalston/);intervals.find(i=>i.delay===55000).fn();assert.equal(requests.filter(u=>u==='/api/denmark').length,2);
});
test('A missing TV network callback is released by the watchdog before the next refresh',()=>{
 const {node,requests,intervals,timers}=launch({hangOnce:'/api/denmark'});const watchdog=timers.find(t=>t.active&&t.delay===20000);assert.ok(watchdog);watchdog.fn();assert.match(node('denmark-body').innerHTML,/Dalston/);intervals.find(i=>i.delay===55000).fn();assert.equal(requests.filter(u=>u==='/api/denmark').length,2);
});
test('Display mode hides controls and source failures stay visible',()=>{
 const {node}=launch({path:'/display',fail:true});assert.equal(node('screen').className,'no-controls');assert.match(node('south-body').innerHTML,/unavailable/);assert.match(node('connection').innerHTML,/attention/);
});
