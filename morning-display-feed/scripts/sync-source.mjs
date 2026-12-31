// Credentials enter through hidden stdin and stay in process memory.
import {spawnSync} from 'node:child_process';
import {createInterface} from 'node:readline';
const rl=createInterface({input:process.stdin,terminal:false});
console.log('Ready for Site credential JSON on stdin (input is hidden).');
for await(const line of rl){
  const credential=JSON.parse(line);
  const env={...process.env,GIT_TERMINAL_PROMPT:'0'};
  if(credential.token){env.GIT_CONFIG_COUNT='1';env.GIT_CONFIG_KEY_0='http.extraHeader';env.GIT_CONFIG_VALUE_0='Authorization: Bearer '+credential.token;}
  const run=(cmd,args)=>{const r=spawnSync(cmd,args,{env,encoding:'utf8'});if(r.status!==0){console.error(r.stderr);process.exit(r.status||1);}return r.stdout.trim();};
  const remotes=run('git',['remote']);
  if(!remotes.split('\n').includes('origin'))run('git',['remote','add','origin',credential.remote_url]);
  else run('git',['remote','set-url','origin',credential.remote_url]);
  run('git',['push','-u','origin','HEAD:'+credential.branch]);
  const sha=run('git',['rev-parse','HEAD']);
  const remote=run('git',['ls-remote','origin','refs/heads/'+credential.branch]).split(/\s/)[0];
  if(sha!==remote)throw Error('Remote commit mismatch');
  console.log(JSON.stringify({project_id:'appgprj_6b3524d61cac8191b58322cda0c51360',commit_sha:sha}));
  process.exit(0);
}
