import {drawBoard,palette} from './layout.mjs';

const ctx=document.querySelector('canvas').getContext('2d');
const message=document.querySelector('button');
const font={
 getAdvanceWidth(value,size){
  ctx.font=size+'px "DejaVu Sans",Arial,sans-serif';
  return ctx.measureText(value).width;
 }
};
const overlay={
 rect(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(Math.round(x),Math.round(y),w,h)},
 text(value,x,y,size=22,color=palette.text,max=1000){
  let label=String(value||'');
  if(font.getAdvanceWidth(label,size)>max){
   while(label&&font.getAdvanceWidth(label+'…',size)>max)label=label.slice(0,-1);
   label+='…';
  }
  ctx.fillStyle=color;ctx.fillText(label,x,y);
 }
};
let frame,offset=0,next=0,end=0,loading,failed=false,background;
function render(){
 ctx.clearRect(0,0,1920,1080);
 if(frame)drawBoard(overlay,font,frame.feeds,frame.errors,Date.now()+offset,'overlay');
 if(failed){
  ctx.fillStyle='#ffce7f';ctx.font='20px sans-serif';
  ctx.fillText(frame?'Update failed · showing last data':'Waiting for connection',48,1045);
 }
}
async function update(){
 const request=new AbortController();
 loading=request;
 const timeout=setTimeout(()=>request.abort(),25000);
 try{
  const res=await fetch('/app/data.json',{signal:request.signal});
  if(!res.ok)throw Error();
  const data=await res.json();
  if(data.version!==1||!data.feeds||!data.background.startsWith('/app/'))throw Error();
  if(data.background!==background){
   const img=new Image();img.src=data.background;
   await img.decode();
   if(loading!==request)return;
   document.querySelector('main').style.backgroundImage='url('+img.src+')';
   background=data.background;
  }
  if(loading!==request||Date.now()>=end)return;
  offset=Date.parse(res.headers.get('date'))-Date.now()||0;
  frame=data;failed=false;
 }catch{if(loading===request){failed=true;next=Date.now()+15000}}
 finally{
  clearTimeout(timeout);
  if(loading===request){loading=null;render()}
 }
}
function stop(){
 loading?.abort();loading=null;
}
function tick(){
 if(document.hidden)return;
 if(Date.now()>=end){
  stop();message.hidden=false;
  if(document.activeElement!==message)message.focus();
  return;
 }
 if(!loading&&Date.now()>=next){next=Date.now()+15000;update()}
 render();
}
function resume(){
 end=Date.now()+1800000;next=0;message.hidden=true;tick();
}
message.onclick=resume;
document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();next=0}else tick()});
window.addEventListener('pagehide',stop);
resume();setInterval(tick,1000);
