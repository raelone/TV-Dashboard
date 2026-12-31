const forecastURL='https://api.open-meteo.com/v1/forecast?latitude=51.5072&longitude=-0.1276&hourly=temperature_2m,precipitation_probability,weather_code&timezone=Europe%2FLondon&forecast_days=1';
let forecastCache,weatherPending;
const londonDay=now=>new Date(now).toLocaleDateString('sv-SE',{timeZone:'Europe/London'});
async function backupForecast(day,signal){
 const res=await fetch('https://weather-broker-cdn.api.bbci.co.uk/en/forecast/aggregated/2643743',{signal});
 if(!res.ok)throw Error('BBC '+res.status);
 const rows=(await res.json()).forecasts.flatMap(d=>d.detailed.reports);
 const target=rows.find(r=>r.localDate>=day&&r.timeslot<='21:00'&&r.timeslot>='06:00')?.localDate;
 const today=rows.filter(r=>r.localDate===target&&r.timeslot>='06:00'&&r.timeslot<='21:00');
 if(!today.length||today.at(-1).timeslot!=='21:00'||!rows.some(r=>r.localDate===day))throw Error('Incomplete forecast');
 return {day,at:Date.now(),bbc:true,tomorrow:target!==day,current:rows[0].temperatureC,
 values:rows.filter(r=>r.localDate===target).map(r=>r.temperatureC),
 temp:today.map(r=>r.temperatureC),rain:today.map(r=>r.precipitationProbabilityInPercent),
 codes:today.map(r=>/snow/i.test(r.enhancedWeatherDescription)?71:/rain|showers/i.test(r.enhancedWeatherDescription)?61:/sunny|clear/i.test(r.enhancedWeatherDescription)?1:3)};
}
export async function londonWeather(){
 const day=londonDay(Date.now());
 if(forecastCache?.day===day&&Date.now()-forecastCache.at<900000)return forecastCache;
 if(weatherPending)return weatherPending;
 weatherPending=(async()=>{
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),4000);
  try{
   const res=await fetch(forecastURL,{signal:controller.signal});
   if(!res.ok)throw Error('Forecast HTTP '+res.status);
   const {hourly:h}=await res.json();
   if(!h.time[0].startsWith(day))throw Error('Wrong London day');
   const index=Array.from({length:16},(_,i)=>h.time.indexOf(day+'T'+String(i+6).padStart(2,'0')+':00'));
   const get=k=>index.map(i=>h[k][i]);
   const temp=get('temperature_2m'),rain=get('precipitation_probability'),codes=get('weather_code');
   if(![...temp,...rain,...codes,...h.temperature_2m].every(Number.isFinite))throw Error('Missing hours');
   return forecastCache={day,at:Date.now(),temp,rain,codes,hours:h.time,values:h.temperature_2m};
  }catch(e){console.error('Primary weather',e.message);
   try{return forecastCache=await backupForecast(day,AbortSignal.timeout(4000))}catch(err){console.error('Secondary weather',err.message)}
   return forecastCache?.day===day&&Date.now()-forecastCache.at<3600000?forecastCache:null}
  finally{clearTimeout(timer)}
 })();
 try{return await weatherPending}finally{weatherPending=null}
}
export function drawWeather(w,now,{text,dot,line}){
 const white='#f3f8fc',muted='#aac1d1',gold='#efc479',blue='#67b3ef';
 for(const x of [456,1632])line(x,27,x,108,'#2b4252',1);
 if(!w||w.day!==londonDay(now)){text('London forecast unavailable',720,77,23,muted);return}
 const {temp,rain,codes}=w,peak=Math.max(...rain),high=Math.max(...temp),low=Math.min(...temp);
 const hour=new Date(now).toLocaleTimeString('en-GB',{hour:'2-digit',hourCycle:'h23',timeZone:'Europe/London'});
 const current=w.current??w.values[w.hours.indexOf(w.day+'T'+hour+':00')];
 const snow=codes.some(c=>c>=71&&c<=77||c===85||c===86),storm=codes.some(c=>c>=95);
 const wet=peak>=10||codes.some(c=>c>=51),cloud=codes.filter(c=>c>=3).length>8;
 const showSun=!cloud||codes.some(c=>c<=1);
 const label=storm?'Thunderstorms possible':snow?'Snow showers possible':wet?(peak<40?'Chance of showers':rain.indexOf(peak)<6&&codes.slice(7).some(c=>c<=1)?'Morning showers, then sun':rain.indexOf(peak)<6?'Morning rain likely':rain.indexOf(peak)<12?'Afternoon rain likely':'Evening rain likely'):cloud?'Dry and cloudy':'Dry with sunny spells';
 const y=wet?58:69;
 if(showSun)dot(524,y-12,25,gold);
 for(const [dx,dy,r] of [[-21,10,16],[1,2,24],[25,11,15]])dot(537+dx,y+dy,r,'#bfd1df');
 line(516,y+17,562,y+17,'#bfd1df',17);
 if(wet)for(const x of [521,539,557])snow?dot(x,98,3,white):line(x,92,x-6,105,blue,4);
 text(Math.round(current)+'°',599,86,current<0?40:52,white,113);
 text(label,720,58,23,white,400);
 text((w.tomorrow?'London tomorrow':'London')+'  ·  High '+Math.round(Math.max(...w.values))+'°    Low '+Math.round(Math.min(...w.values))+'°',721,95,19,muted);
 const offset=16-temp.length,clock=i=>((i+offset+6)%12||12)+(i+offset+6<12?'am':'pm');
 if(peak>0)text('Rain '+peak+'% at '+clock(rain.indexOf(peak)),1150,29,17,blue);
 text(Math.round(high)+'°C at '+clock(temp.indexOf(high)),1585,29,17,gold,190,'right');
 for(let i=0;i<=15;i+=3){
  const x=1160+i*28;
  line(x,43,x,94,'#25394a',1);text(String(6+i).padStart(2,'0'),x-10,119,16,muted);
 }
 function curve(series,color,pos){
  let prev=pos(series[0]);
  for(let i=0;i<(series.length-1)*28;i++){
   const j=Math.floor(i/28),t=(1-Math.cos(Math.PI*(i%28+1)/28))/2;
   const next=pos(series[j]*(1-t)+series[j+1]*t);
   line(1160+offset*28+i,prev,1161+offset*28+i,next,color,3);prev=next;
  }
  const max=Math.max(...series);dot(1160+28*(offset+series.indexOf(max)),pos(max),4,color);
 }
 if(peak>0)curve(rain,blue,p=>94-p*.52);
 curve(temp,gold,v=>high===low?68:88-44*(v-low)/(high-low));
}
export async function weatherSvg(){
 const w=await londonWeather(),parts=[],paths={};
 drawWeather(w,Date.now(),{
  text:(s,x,y,size,c,max,align)=>parts.push('<text x="'+x+'" y="'+y+'" fill="'+c+'" font-size="'+size+'" text-anchor="'+(align?'end':'start')+'">'+s+'</text>'),
  dot:(x,y,r,c)=>parts.push('<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>'),
  line:(x,y,u,v,c,size)=>{
   if(size===3){paths[c]=(paths[c]||'M'+x+' '+y)+'L'+u+' '+v.toFixed(1);return}
   parts.push('<path d="M'+x+' '+y+'L'+u+' '+v+'" stroke="'+c+'" stroke-width="'+size+'"/>')
  }
 });
 for(const c in paths)parts.push('<path fill="none" stroke="'+c+'" stroke-width="3" d="'+paths[c]+'"/>');
 return new Response('<svg xmlns="http://www.w3.org/2000/svg" viewBox="450 0 1190 138" font-family="Arial,sans-serif">'+parts.join('')+'</svg>',{headers:{'X-Forecast':w?(w.bbc?'BBC':'Open-Meteo'):'offline','Content-Type':'image/svg+xml','Cache-Control':w?'public,max-age=300':'no-store'}});
}
