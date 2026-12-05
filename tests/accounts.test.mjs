import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { io as client } from 'socket.io-client';
import { createDatabase, databaseSettings } from '../services/database.mjs';
import { setupDatabase } from '../services/setup.mjs';
import { createApplication } from '../services/app.mjs';
import { createAuthApplication } from '../services/auth-service.mjs';
test('real account sessions integrate with scores and community', async () => {
  const settings={...databaseSettings(),database:'tuek_auth_test_'+randomUUID().replaceAll('-','')};
  await setupDatabase(settings);
  const db=createDatabase(settings);
  const auth=createServer(createAuthApplication(db).app);
  await new Promise(r=>auth.listen(0,'127.0.0.1',r));
  process.env.AUTH_URL='http://127.0.0.1:'+auth.address().port;
  const application=createApplication(db);
  await new Promise(r=>application.server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+application.server.address().port;
  let cookie='';let socket;
  async function api(path,method='GET',body,headers={}){
   const res=await fetch(base+path,{method,headers:{cookie,...(body?{'content-type':'application/json'}:{}),...headers},body:body?JSON.stringify(body):undefined,redirect:'manual'});
   if(res.headers.has('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0];
   return {status:res.status,data:await res.json()};
  }
  try{
   const reg=await api('/api/auth/register','POST',{nickname:'Real User',email:'real@example.com',password:'Testing123!'});
   assert.equal(reg.status,201);const id=reg.data.user.id;
   assert.equal((await api('/api/auth/me')).data.id,id);
   const run={id:randomUUID(),score:250,floors:2,perfectDrops:1,durationMs:3000};
   assert.equal((await api('/api/runs','POST',run)).status,201);
   assert.equal((await api('/api/leaderboard/'+id+'/like','PUT')).status,200);
   assert.equal((await api('/api/leaderboard/'+id+'/comments','POST',{text:'Real comment'})).status,201);
   socket=client(base,{extraHeaders:{cookie},autoConnect:false});
   const connected=new Promise(r=>socket.once('connect',r));socket.connect();await connected;
   const sent=await new Promise(r=>socket.emit('chat:send',{id:randomUUID(),text:'Real chat'},r));assert.equal(sent.message.name,'Real User');
   assert.equal((await api('/api/auth/profile','PATCH',{nickname:'Renamed User'})).status,200);
   assert.equal((await api('/api/leaderboard')).data[0].name,'Renamed User');
   assert.equal((await api('/api/messages')).data[0].name,'Renamed User');
   assert.equal((await api('/api/leaderboard/'+id+'/comments')).data.comments[0].name,'Renamed User');
   assert.equal((await api('/api/auth/logout','POST')).status,200);
   assert.equal((await api('/api/auth/me')).status,401);
   const logged=await api('/api/auth/login','POST',{identity:'real@example.com',password:'Testing123!',remember:true});assert.equal(logged.status,200);
   const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6gVQAAAAASUVORK5CYII=','base64');
   const upload=await fetch(base+'/api/auth/avatar',{method:'PUT',headers:{cookie,'content-type':'application/octet-stream'},body:png});assert.equal(upload.status,200);
   const avatar=await fetch(base+'/api/auth/avatar/'+id,{headers:{cookie},redirect:'manual'});assert.equal(avatar.status,200);assert.equal(avatar.headers.get('content-type'),'image/png');
 
  }finally{
   socket?.disconnect();await new Promise(r=>application.io.close(r));await new Promise(r=>auth.close(r));await db.query('DROP DATABASE `'+settings.database+'`');await db.end();
  }
});
