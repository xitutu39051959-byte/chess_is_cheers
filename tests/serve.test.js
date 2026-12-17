import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { createStaticServer } from '../scripts/serve.mjs';

test('static server routes and security', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'serve-'));
  fs.mkdirSync(path.join(root,'assets'));
  fs.writeFileSync(path.join(root,'index.html'),'<h1>ok</h1>');
  fs.writeFileSync(path.join(root,'app.js'),'export {};');
  fs.writeFileSync(path.join(root,'assets/favicon.svg'),'<svg/>');
  const server=createStaticServer(root,{appName:'chess-is-cheers',version:'1'});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>{server.close();fs.rmSync(root,{recursive:true,force:true});});
  const request=(method,url)=>new Promise((resolve,reject)=>{const req=http.request({host:'127.0.0.1',port:server.address().port,path:url,method},res=>{let body='';res.on('data',c=>body+=c);res.on('end',()=>resolve({status:res.statusCode,body,type:res.headers['content-type']}));});req.on('error',reject);req.end();});
  assert.deepEqual(JSON.parse((await request('GET','/health')).body),{app:'chess-is-cheers',version:'1'});
  assert.match((await request('GET','/')).body,/<h1>ok/);
  assert.match((await request('GET','/app.js')).type,/text\/javascript/);
  assert.match((await request('GET','/assets/favicon.svg')).type,/image\/svg\+xml/);
  const head=await request('HEAD','/');assert.equal(head.status,200);assert.equal(head.body,'');
  assert.equal((await request('POST','/')).status,405);
  assert.equal((await request('GET','/%2e%2e/package.json')).status,403);
  assert.equal((await request('GET','/missing')).status,404);
});
