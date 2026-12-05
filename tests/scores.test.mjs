import {test} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
test('score service requires an external session and persists each result once',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'tuek-scores-'));
 const auth=http.createServer((req,res)=>{res.setHeader('Content-Type','application/json');if(req.headers.cookie!=='session=test'){res.statusCode=401;res.end('{}');}else res.end(JSON.stringify({id:'builder-1',name:'Builder'}));}).listen(4411,'127.0.0.1');
 const child=spawn(process.execPath,['services/scores.mjs'],{env:{...process.env,DATA_DIR:dir,SCORE_PORT:'4412',AUTH_URL:'http://127.0.0.1:4411'},stdio:'ignore'});
 const request=async(path,body,cookie='session=test')=>{const r=await fetch('http://127.0.0.1:4412'+path,{headers:{cookie,'Content-Type':'application/json'},...(body?{method:'POST',body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()};};
 try{for(let i=0;i<50;i++){try{await request('/api/leaderboard');break;}catch{await new Promise(r=>setTimeout(r,100));}}
 const run={id:crypto.randomUUID(),score:250,floors:2,perfectDrops:1,durationMs:3000};
 assert.equal((await request('/api/runs',run,'')).status,401);
 assert.equal((await request('/api/runs',{...run,score:999})).status,400);
 assert.equal((await request('/api/runs',run)).status,200);
 assert.equal((await request('/api/runs',run)).status,200);
 assert.equal((await request('/api/runs')).data.games,1);
 assert.equal((await request('/api/leaderboard')).data[0].score,250);
 assert.equal((await request('/api/leaderboard?period=week')).data[0].name,'Builder');
 }finally{const exited=new Promise(r=>child.once('exit',r));child.kill();await exited;await new Promise(r=>auth.close(r));await rm(dir,{recursive:true,force:true});}
});
