import {palette,drawBoard} from './layout.mjs';
export {isNorthboundBrixton} from './layout.mjs';
import opentype from 'opentype.js';
import {zlibSync} from 'fflate';
const W=1920,H=1080;
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
let font,glyphCache=new Map();
export function loadFont(bytes){font=opentype.parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));glyphCache.clear();}
function glyphBitmap(glyph,size){
 const key=glyph.index+':'+size;if(glyphCache.has(key))return glyphCache.get(key);
 const path=glyph.getPath(0,0,size),box=path.getBoundingBox();
 if(!path.commands.length)return null;
 const ox=Math.floor(box.x1)-1,oy=Math.floor(box.y1)-1,w=Math.ceil(box.x2)-ox+1,h=Math.ceil(box.y2)-oy+1;
 const segments=[];let x=0,y=0,sx=0,sy=0;
 function line(nx,ny){if(nx!==x||ny!==y)segments.push([x,y,nx,ny]);x=nx;y=ny;}
 for(const c of path.commands){
  if(c.type==='M'){x=c.x;y=c.y;sx=x;sy=y;}
  else if(c.type==='L')line(c.x,c.y);
  else if(c.type==='Z')line(sx,sy);
  else if(c.type==='Q'){const ax=x,ay=y;const steps=Math.max(4,Math.ceil((Math.hypot(c.x1-x,c.y1-y)+Math.hypot(c.x-c.x1,c.y-c.y1))/2));for(let j=1;j<=steps;j++){const t=j/steps,u=1-t;line(u*u*ax+2*u*t*c.x1+t*t*c.x,u*u*ay+2*u*t*c.y1+t*t*c.y);}}
  else if(c.type==='C'){const ax=x,ay=y;const steps=Math.max(5,Math.ceil((Math.hypot(c.x1-x,c.y1-y)+Math.hypot(c.x2-c.x1,c.y2-c.y1)+Math.hypot(c.x-c.x2,c.y-c.y2))/2));for(let j=1;j<=steps;j++){const t=j/steps,u=1-t;line(u*u*u*ax+3*u*u*t*c.x1+3*u*t*t*c.x2+t*t*t*c.x,u*u*u*ay+3*u*u*t*c.y1+3*u*t*t*c.y2+t*t*t*c.y);}}
 }
 const values=new Float32Array(w*h);
 for(let py=0;py<h;py++)for(const sub of [.25,.75]){
  const scanY=oy+py+sub,intersections=[];
  for(const [x1,y1,x2,y2] of segments)if((y1<=scanY&&y2>scanY)||(y2<=scanY&&y1>scanY))intersections.push(x1+(scanY-y1)*(x2-x1)/(y2-y1));
  intersections.sort((a,b)=>a-b);
  for(let i=0;i+1<intersections.length;i+=2){const a=intersections[i]-ox,b=intersections[i+1]-ox;for(let px=Math.max(0,Math.floor(a));px<Math.min(w,Math.ceil(b));px++)values[py*w+px]+=.5*Math.max(0,Math.min(px+1,b)-Math.max(px,a));}
 }
 const bitmap={ox,oy,w,h,mask:Uint8Array.from(values,v=>Math.min(255,Math.round(v*255)))};glyphCache.set(key,bitmap);return bitmap;
}
class Canvas{
 constructor(){this.pixels=new Uint8Array(W*H*3);this.rect(0,0,W,H,palette.bg);}
 rect(x,y,w,h,color){const c=rgb(color);for(let yy=Math.max(0,y|0);yy<Math.min(H,Math.ceil(y+h));yy++){let i=(yy*W+Math.max(0,x|0))*3;for(let xx=Math.max(0,x|0);xx<Math.min(W,Math.ceil(x+w));xx++){this.pixels[i++]=c[0];this.pixels[i++]=c[1];this.pixels[i++]=c[2];}}}
 text(value,x,baseline,size=22,color=palette.text,maxWidth=1000){
  let label=String(value||'');if(font.getAdvanceWidth(label,size)>maxWidth){while(label.length&&font.getAdvanceWidth(label+'…',size)>maxWidth)label=label.slice(0,-1);label+='…';}
  const glyphs=font.stringToGlyphs(label),c=rgb(color);let cursor=x;
  for(let gi=0;gi<glyphs.length;gi++){
   const g=glyphs[gi],bmp=glyphBitmap(g,size);
   if(bmp)for(let yy=0;yy<bmp.h;yy++)for(let xx=0;xx<bmp.w;xx++){const a=bmp.mask[yy*bmp.w+xx];if(!a)continue;const px=Math.round(cursor)+bmp.ox+xx,py=Math.round(baseline)+bmp.oy+yy;if(px<0||px>=W||py<0||py>=H)continue;const pos=(py*W+px)*3;for(let ch=0;ch<3;ch++)this.pixels[pos+ch]=Math.round((this.pixels[pos+ch]*(255-a)+c[ch]*a)/255);}
   cursor+=(g.advanceWidth||0)*size/font.unitsPerEm;if(gi+1<glyphs.length)cursor+=font.getKerningValue(g,glyphs[gi+1])*size/font.unitsPerEm;
  }
 }
}
const crcTable=Uint32Array.from({length:256},(_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
function chunk(type,data){const bytes=new Uint8Array(12+data.length),view=new DataView(bytes.buffer);view.setUint32(0,data.length);for(let i=0;i<4;i++)bytes[4+i]=type.charCodeAt(i);bytes.set(data,8);let crc=0xffffffff;for(let i=4;i<8+data.length;i++)crc=crcTable[(crc^bytes[i])&255]^(crc>>>8);view.setUint32(8+data.length,(crc^0xffffffff)>>>0);return bytes;}
function png(pixels){const raw=new Uint8Array((W*3+1)*H);for(let y=0;y<H;y++)raw.set(pixels.subarray(y*W*3,(y+1)*W*3),y*(W*3+1)+1);const header=new Uint8Array(13),v=new DataView(header.buffer);v.setUint32(0,W);v.setUint32(4,H);header[8]=8;header[9]=2;const parts=[new Uint8Array([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',zlibSync(raw,{level:4})),chunk('IEND',new Uint8Array())];const result=new Uint8Array(parts.reduce((s,p)=>s+p.length,0));let offset=0;for(const p of parts){result.set(p,offset);offset+=p.length;}return result;}
export function renderBoard(state,errors={},now=Date.now(),layer='all'){
 if(!font)throw Error('Font not loaded');
 const c=new Canvas();
 drawBoard(c,font,state,errors,now,layer);
 return png(c.pixels);
}
