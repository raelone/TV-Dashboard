import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {execFile} from 'node:child_process';import {promisify} from 'node:util';
import {loadFeed} from '../worker/data.mjs';import {loadFont,renderBoard} from '../worker/raster.mjs';
const exec=promisify(execFile);const transport=async url=>{const {stdout}=await exec('curl',['-fsS','--max-time','20',url],{maxBuffer:5*1024*1024});return new Response(stdout);};
const state={},errors={};await Promise.allSettled(['rail','brixton','denmark','farringdon','elephant','pomfret','junction','status'].map(async key=>{try{state[key]=await loadFeed(key,transport);}catch{errors[key]=true;}}));
loadFont(await readFile('assets/DejaVuSans.ttf'));const start=Date.now(),bytes=renderBoard(state,errors);await mkdir('research',{recursive:true});await writeFile('research/1.png',bytes);console.log(JSON.stringify({bytes:bytes.length,renderMs:Date.now()-start,feeds:Object.keys(state),failed:Object.keys(errors)}));
