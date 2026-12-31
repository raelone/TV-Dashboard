import {build} from 'esbuild';
import {readFile,mkdir,copyFile} from 'node:fs/promises';
await mkdir('dist/server',{recursive:true});await mkdir('dist/.openai',{recursive:true});
const font=(await readFile('assets/DejaVuSans.ttf')).toString('base64');
const {loadFont,renderBoard}=await import('../worker/raster.mjs');
const {createHash}=await import('node:crypto');
loadFont(Buffer.from(font,'base64'));
const png=Buffer.from(renderBoard({}, {},0,'background'));
const asset='/app/board-'+createHash('sha256').update(png).digest('hex').slice(0,16)+'.png';
const client=await build({entryPoints:['worker/viewer.mjs'],bundle:true,write:false,minify:true,target:'es2020'});
const html=`<!doctype html><html lang="en"><meta charset="utf-8"><title>Morning Dashboard</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{margin:0;background:#050e16;display:grid;place-items:center;height:100vh}
main{position:relative;width:min(100vw,177.77778vh);aspect-ratio:16/9;background:#091722 center/cover}
canvas{width:100%;height:100%;display:block}button{position:absolute;inset:0;background:#091722ec;color:white;font:600 3vw sans-serif;border:none;cursor:pointer}button:focus{outline:3px solid #67b3ef;outline-offset:-8px}</style>
<main><canvas width="1920" height="1080" aria-label="Morning Dashboard — London departures and weather"></canvas><button hidden>Paused · Resume for 30 minutes</button></main>
<script>${client.outputFiles[0].text}</script></html>`;
await build({entryPoints:['worker/index.mjs'],outfile:'dist/server/index.js',bundle:true,format:'esm',platform:'browser',target:'es2022',define:{BACKGROUND_PATH:JSON.stringify(asset),BACKGROUND_BYTES:JSON.stringify(png.toString('base64')),APP_HTML:JSON.stringify(html),FONT_BASE64:JSON.stringify(font)},minify:true,legalComments:'inline'});
await copyFile('.openai/hosting.json','dist/.openai/hosting.json');
console.log('Built DR.Display PNG feed Worker.');
