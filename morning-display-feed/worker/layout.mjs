import {drawWeather} from './weather.mjs';
export const palette={delayRed:'#c0334d',delayYellow:'#c6cb40',bg:'#091722',panel:'#112635',border:'#2b4252',text:'#f3f8fc',muted:'#b7cbd9',green:'#83e4b4',amber:'#ffce7f',rail:'#a581bd',victoria:'#39b8ed',windrush:'#ff9642',circle:'#ffc80a','hammersmith-city':'#f589a6',metropolitan:'#ea54ac',northern:'#000000',bakerloo:'#edaa66',bus:'#f07887'};
const names={victoria:'Victoria',windrush:'Windrush',circle:'Circle','hammersmith-city':'Hammersmith & City',metropolitan:'Metropolitan',northern:'Northern',bakerloo:'Bakerloo'};
const clean=s=>String(s||'').replace(/ \(H(?:&|&amp;)C Line\)| Underground Station| Rail Station| \(London\)| \(Circle Line\)/g,'');
const time=value=>new Date(value).toLocaleTimeString('en-GB',{timeZone:'Europe/London',hour:'2-digit',minute:'2-digit'});
function serviceShade(r){
 var status=String(r.status||'');
 if(r.cancelled||/cancelled|canceled/i.test(status))return 'cancelledRow';
 var delay=(Date.parse(r.expected||r.estimated)-Date.parse(r.scheduled))/60000;
 if(delay>0)return delay<4?'shortDelay':'longDelay';
 return /^(delayed|late)$/i.test(status)?'longDelay':'';
}
function serviceTime(r){
 var t=Date.parse(r.expected||r.estimated||r.scheduled);
 return isFinite(t)?t:0;
}
function notice(r){
 if(serviceShade(r)==='cancelledRow')return 'Cancelled';
 if(serviceShade(r)==='longDelay'&&!(serviceTime(r)>Date.parse(r.scheduled)))return 'Delayed';
 return '';
}
export function isNorthboundBrixton(r){
 if(r.line!=='victoria')return false;
 var platform=String(r.platform||'').match(/\b(northbound|southbound|eastbound|westbound)\b/i);
 return platform?platform[1].toLowerCase()==='northbound':String(r.direction||'').toLowerCase()==='northbound';
}
export function drawBoard(c,font,state,errors,now,layer){
 const fixed=layer!=='overlay',live=layer!=='background';
 const rows=key=>(state[key]?.services||[]).filter(r=>!!notice(r)||serviceTime(r)>now-30000).sort((a,b)=>serviceTime(a)-serviceTime(b));
 function status(id){const line=state.status?.lines?.find(l=>l.id===id);if(!line||!line.statuses?.length)return {label:'Status unavailable',color:palette.muted};const issues=line.statuses.filter(s=>s.severity!==10),stale=errors.status||now-Date.parse(state.status.generatedAt)>120000;return {label:stale?'Status stale':issues.length?issues.map(s=>s.description).join(' · '):'Good service',color:stale?palette.amber:issues.length?palette.amber:palette.green};}
 function statusLabel(s,x,baseline,size,max,right=false,ink=palette.panel){
  const invert=s.color!==palette.green,full=s.label.split(' · ').some(v=>/^suspended$/i.test(v.trim()));
  const pad=invert?5:0,limit=max-pad*2;
  const width=Math.ceil(Math.min(limit,font.getAdvanceWidth(s.label,size)))+pad*2;
  const left=right?x-width:x;
  if(invert)c.rect(left,baseline-size,width,size+5,full?palette.delayRed:/part suspended/i.test(s.label)?palette.delayYellow:s.color);
  c.text(s.label,left+pad,baseline,size,full?'#ffffff':invert?ink:s.color,limit);
  if(full)c.text(s.label,left+pad+1,baseline,size,'#ffffff',limit);
 }
 function lineHeading(x,top,height,line,label,s){
   const barWidth=line==='northern'?6:4; c.rect(x+14-barWidth,top,barWidth,height,palette[line]);
   const heading=label||names[line];
   const width=Math.ceil(font.getAdvanceWidth(heading,18))+14;
   for(let i=0;i<23;i++){
    const dy=Math.max(0,Math.abs(i-11)-5.5);
    const inset=Math.round(6-Math.sqrt(36-dy*dy));
    c.rect(x+20+inset,top+1+i,width-2*inset,1,palette[line]);
   }
   c.text(heading,x+27,top+19,18,line==='northern'?'#ffffff':palette.panel,225);
   statusLabel(s,x+421,top+20,16,165,true);
 }
 function departure(r,x,y,{rail=false,bus=false,compact=false}={}){
  const shade=serviceShade(r),urgent=shade==='longDelay'||shade==='cancelledRow',ink=urgent?'#ffffff':shade?'#172838':null;
  function drawText(value,left,...args){
   c.text(value,left,...args);
   if(urgent)c.text(value,left+1,...args);
  }
  const label=notice(r);
  if(shade)c.rect(x-6,y,413,compact?30:65,{shortDelay:palette.delayYellow,longDelay:palette.delayRed,cancelledRow:palette.delayRed}[shade]);
  const expected=r.expected||r.estimated||r.scheduled,mins=Math.max(0,Math.ceil((Date.parse(expected)-now)/60000)),right=x+401;
  if(bus){
   const route=String(r.lineName||r.line||'').toUpperCase();
   const size=Math.min(25,52/font.getAdvanceWidth(route,1));
   const left=x+Math.round((60-font.getAdvanceWidth(route,size))/2);
   c.rect(x,y+14,60,34,route==='45'?'#0055b8':route==='345'?'#007a43':'#cc3333');
   drawText(route,left,y+31+Math.round(size*.36),size,'#ffffff',54);
  }
  const showSchedule=rail||(r.line==='windrush'&&r.scheduled),left=x+(bus?70:0),size=compact?20:bus?21:23;
  drawText(clean(r.destination),left,y+(compact?23:showSchedule?30:39),size,ink||palette.text,compact?305:bus?232:305);
  const baseline=y+(compact?24:r.line==='victoria'?39:33),digitWidth=font.getAdvanceWidth("0",compact?24:32),countX=right-(compact?52:65);
  if(label){const width=font.getAdvanceWidth(label,16);drawText(label,right-width,baseline,16,ink||palette.amber,110);}
  else if(mins===0){const size=compact?24:32;drawText('Due',countX,baseline,size,ink||palette.green,110);}
  else{const size=compact?24:32,unitSize=compact?15:17,numberWidth=font.getAdvanceWidth(String(mins),size);drawText(String(mins),countX+digitWidth-numberWidth,baseline,size,ink||palette.text,100);drawText('min',countX+digitWidth+5,baseline,unitSize,ink||palette.muted,50);}
  if(!compact){let meta=showSchedule?time(r.scheduled)+(r.via?' · '+r.via:'')+(/Delay$/.test(shade)?' · Delayed':''):'';drawText(meta,left,y+51,16,ink||palette.muted,bus?255:320);if(r.line!=='victoria')drawText((expected?time(expected):''),right-45,y+54,15,ink||palette.muted,60);}
  c.rect(x,y+(compact?30:65),401,1,palette.border);
 }
 function empty(x,y,title,detail=''){c.text(title,x,y+32,21,palette.text,400);if(detail)c.text(detail,x,y+65,17,palette.muted,400);}
 const bands={rail:['#e9418b'],circle:['#ffc80a','#f589a6','#9b0058'],victoria:['#039be5'],bus:['#dc241f'],northern:['#b26300','#000000'],windrush:['#ee7c0e']};
 function drawBand(x,y,accent){
  const colors=bands[accent];
  colors.forEach((color,i)=>{
   const start=Math.round(i*441/colors.length);
   c.rect(x+start,y,Math.round((i+1)*441/colors.length)-start,8,color);
  });
 }
 const configs=[
  ['south','rail',0,1,'THAMESLINK','Loughborough Junction','Southbound','rail'],['north','rail',0,0,'THAMESLINK','Loughborough Junction','Northbound','rail'],
  ['brixton','brixton',2,0,'VICTORIA','Brixton','Northbound','victoria'],['denmark','denmark',2,1,'WINDRUSH','Denmark Hill','Eastbound','windrush'],
  ['farringdon','farringdon',1,0,'CIRCLE - HAMMERSMITH & CITY - METROPOLITAN','Farringdon','Westbound','circle'],['elephant','elephant',1,1,'BAKERLOO - NORTHERN','Elephant & Castle','Tube','northern'],
  ['pomfret','pomfret',3,1,'BUS','Bus to Camberwell','Stop F','bus'],['junction','junction',3,0,'BUS','Bus to Brixton','Stop B','bus']
 ];
 function dot(x,y,r,color){
  for(let dy=Math.ceil(-r);dy<=r;dy++){
   const dx=Math.floor(Math.sqrt(r*r-dy*dy));
   c.rect(Math.round(x)-dx,Math.round(y)+dy,2*dx+1,1,color);
  }
 }
 function line(x,y,u,v,color,size){
  const n=Math.ceil(Math.max(Math.abs(u-x),Math.abs(v-y)));
  for(let i=0;i<=n;i++)dot(x+(u-x)*i/n,y+(v-y)*i/n,(size-1)/2,color);
 }
 function rightText(label,right,y,size,color){
  const width=font.getAdvanceWidth(label,size);
  c.text(label,right-width,y,size,color);return width;
 }
 if(fixed){c.text('Morning Dashboard',48,78,34);c.text('Morning Dashboard',49,78,34);}
 if(live){
 drawWeather(state.weather,now,{dot,line,text:(s,x,y,size,color,max,align)=>align?rightText(s,x,y,size,color):c.text(s,x,y,size,color,max)});
 const clockWidth=rightText(time(now),1872,69,55,palette.text);
 dot(1872-clockWidth+clockWidth*new Date(now).getSeconds()/60,82,4,palette.text);
 rightText(new Date(now).toLocaleDateString('en-GB',{timeZone:'Europe/London',weekday:'long',day:'numeric',month:'long'}),1872,113,18,palette.muted);
 }
 for(const [id,key,col,row,mode,title,subtitle,accent] of configs){const x=48+col*461,y=138+(row?433:0),h=row?437:413;if(fixed){c.rect(x,y,441,h,palette.panel);drawBand(x,y,accent);c.text(mode.toUpperCase(),x+20,y+28,14,palette.muted,401);c.text(title,x+20,y+62,27,palette.text,401);c.text(subtitle,x+20,y+87,17,palette.muted,401);c.rect(x,y+94,441,1,palette.border);c.rect(x,y+h-33,441,33,'#0e2130');}
  if(!live)continue;let list=rows(key),by=y+102;
  if(id==='south'||id==='north'){list=list.filter(r=>r.south===(id==='south'));if(list.length)list.slice(0,4).forEach((r,i)=>departure(r,x+20,by+i*68,{rail:true}));else empty(x+20,by,state.rail?'No departures listed':'Live feed unavailable','National Rail · Will retry automatically');}
  else if(id==='brixton'||id==='denmark'){const line=id==='brixton'?'victoria':'windrush';if(id==='brixton')list=list.filter(isNorthboundBrixton);else list=list.filter(r=>r.line==='windrush'&&(r.direction==='inbound'||(!r.direction&&!/Clapham Junction/i.test(r.destination)&&/Dalston|Highbury|New Cross|Shadwell|Whitechapel/i.test(r.destination))));lineHeading(x,by,32+Math.max(1,Math.min(list.length,3))*68,line,names[line],status(line));by+=32;if(list.length)list.slice(0,3).forEach((r,i)=>departure(r,x+20,by+i*68));else empty(x+20,by,id==='brixton'?'Awaiting northbound times':'No eastbound trains predicted',id==='brixton'?'TfL northbound platform predictions':'Will retry automatically');}
  else if(id==='farringdon'||id==='elephant'){if(id==='farringdon')list=list.filter(r=>/^Westbound/i.test(r.platform));if(id==='elephant')list=list.filter(r=>r.destinationId!=='940GZZLUEAC'&&!/^(Elephant (&|and) Castle)( Underground Station)?$/i.test(r.destination));const lines=id==='farringdon'?['circle','hammersmith-city','metropolitan']:[['northern','Northbound',/^Northbound/i],['bakerloo'],['northern','Southbound',/^Southbound/i]];for(const entry of lines){const [line,label,platform]=Array.isArray(entry)?entry:[entry];const s=status(line);const top=by,height=row?95:88;
   lineHeading(x,top,height,line,label,s);by+=23;const services=list.filter(r=>r.line===line&&(!platform||platform.test(r.platform))).slice(0,2);if(!services.length){c.text('No departures predicted',x+20,by+28,18,palette.muted,401);by+=40;}else for(const r of services){departure(r,x+20,by,{compact:true});by+=31;}by=top+height+5;}}
  else if(list.length)list.slice(0,4).forEach((r,i)=>departure(r,x+20,by+i*68,{bus:true}));else empty(x+20,by,state[key]?'No buses predicted':'Live feed unavailable','Will retry automatically');
  const d=state[key],stale=d&&now-Date.parse(d.generatedAt)>120000,label=errors[key]?(d?'Update failed · last '+time(d.generatedAt):'Feed unavailable · retrying'):d?(stale?'Stale data · ':'Updated ')+time(d.generatedAt):'Connecting…';if(stale||errors[key])statusLabel({label,color:palette.amber},x+20,y+h-11,15,295,false,"#0e2130");else c.text(label,x+20,y+h-11,15,palette.muted,295);c.text(state[key]?.source==='National Rail'?'National Rail':'TfL',x+321,y+h-11,15,palette.muted,100);
 }
 if(fixed)rightText('Open-Meteo / BBC Weather',1872,1043,14,palette.muted);

}
