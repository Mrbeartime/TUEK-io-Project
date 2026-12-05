import { database, serve, identity, fail } from './common.mjs';
const db=database('scores');
db.exec('CREATE TABLE IF NOT EXISTS runs(id TEXT PRIMARY KEY,user_id TEXT,name TEXT,score INTEGER,floors INTEGER,perfect INTEGER,duration INTEGER,created INTEGER);');
serve(Number(process.env.SCORE_PORT || 3002), async (req,res,url,body) => {
  if(url.pathname==='/api/leaderboard' && req.method==='GET') {
    const since=url.searchParams.get('period')==='week' ? (()=>{const d=new Date(); d.setUTCHours(0,0,0,0); d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.getTime();})() : 0;
    return db.prepare('SELECT user_id AS id,name,MAX(score) AS score FROM runs WHERE created>=? GROUP BY user_id ORDER BY score DESC,MIN(created) ASC LIMIT 100').all(since);
  }
  const user=await identity(req);
  if(url.pathname==='/api/runs' && req.method==='GET') return db.prepare('SELECT MAX(score) AS best,COUNT(*) AS games,COALESCE(SUM(floors),0) AS floors FROM runs WHERE user_id=?').get(user.id);
  if(url.pathname!=='/api/runs' || req.method!=='POST') fail(404,'Not found');
  const {id,score,floors,perfectDrops,durationMs}=body;
  if(typeof id!=='string' || !/^[a-f0-9-]{36}$/.test(id) || ![score,floors,perfectDrops,durationMs].every(Number.isSafeInteger) || floors<0 || floors>10000 || perfectDrops<0 || perfectDrops>floors || score!==floors*100+perfectDrops*50 || durationMs<0 || durationMs>86400000 || floors>durationMs/100+1) fail(400,'Invalid game result');
  const existing=db.prepare('SELECT user_id,score,floors,perfect,duration FROM runs WHERE id=?').get(id);
  if(existing) { if(existing.user_id!==user.id || existing.score!==score || existing.floors!==floors || existing.perfect!==perfectDrops || existing.duration!==durationMs) fail(409,'Result ID already used'); return {saved:true}; }
  db.prepare('INSERT INTO runs VALUES(?,?,?,?,?,?,?,?)').run(id,user.id,user.name,score,floors,perfectDrops,durationMs,Date.now());
  return {saved:true};
});
