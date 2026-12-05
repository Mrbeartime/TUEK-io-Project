import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
const root=resolve('.');
const allowed=new Set(['index.html','leaderboard.html','sign-in.html','sign-up.html','profile.html','style.css','script.js','demo-data.js','game-leaderboard.js']);
http.createServer(async(req,res)=>{
 try {
  const url=new URL(req.url,'http://localhost');
  if(url.pathname.startsWith('/api/')) {
   const port=url.pathname.startsWith('/api/auth/') ? Number(new URL(process.env.AUTH_URL || 'http://127.0.0.1:3001').port || 80) : Number(process.env.SCORE_PORT || 3002);
   const upstream=http.request({hostname:url.pathname.startsWith('/api/auth/') ? new URL(process.env.AUTH_URL || 'http://127.0.0.1:3001').hostname : '127.0.0.1',port,path:req.url,method:req.method,headers:{...req.headers,'x-forwarded-for':req.socket.remoteAddress}},reply=>{res.writeHead(reply.statusCode,reply.headers);reply.pipe(res);});
   upstream.on('error',()=>{res.writeHead(502,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Service unavailable'}));});req.pipe(upstream);return;
  }
  const name=decodeURIComponent(url.pathname).replace(/^\//,'') || 'index.html';
  const path=resolve(root,name);
  if(!path.startsWith(root+sep) || !(allowed.has(name) || name.startsWith('assets/')) || /(?:^|\/)\./.test(name)) {res.writeHead(404);res.end('Not found');return;}
  const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.woff2':'font/woff2','.png':'image/png'};
  const data=await readFile(path);res.setHeader('Content-Type',types[extname(path)] || 'application/octet-stream');res.setHeader('X-Content-Type-Options','nosniff');res.end(data);
 } catch {res.writeHead(404);res.end('Not found');}
}).listen(Number(process.env.PORT || 3000),'127.0.0.1',()=>console.log(`TUEK.IO http://localhost:${process.env.PORT || 3000}`));
