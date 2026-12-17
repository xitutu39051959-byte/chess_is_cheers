import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const mime = { '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.json':'application/json; charset=utf-8','.png':'image/png','.woff':'font/woff','.woff2':'font/woff2','.ttf':'font/ttf','.txt':'text/plain; charset=utf-8' };
export function createStaticServer(rootDir, { appName = 'chess-is-cheers', version = '1.0.0' } = {}) {
  const root = path.resolve(rootDir);
  return http.createServer((req, res) => {
    for (const [k,v] of Object.entries({ 'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','Cache-Control':'no-cache' })) res.setHeader(k,v);
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    let url; try { url = new URL(req.url, 'http://127.0.0.1'); } catch { res.writeHead(400); return res.end(); }
    if (url.pathname === '/health') { res.writeHead(200, {'Content-Type':'application/json; charset=utf-8'}); return res.end(JSON.stringify({app:appName,version})); }
    let rawDecoded; try { rawDecoded = decodeURIComponent((req.url || '/').split('?')[0]); } catch { res.writeHead(400); return res.end(); }
    if (rawDecoded.includes('\0')) { res.writeHead(400); return res.end(); }
    if (rawDecoded.split(/[\\/]/).includes('..')) { res.writeHead(403); return res.end(); }
    let decoded; try { decoded = decodeURIComponent(url.pathname); } catch { res.writeHead(400); return res.end(); }
    let target = path.resolve(root, `.${decoded}`);
    if (target !== root && !target.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
    try { if (fs.statSync(target).isDirectory()) target = path.join(target, 'index.html'); } catch {}
    if (!target.startsWith(root + path.sep) || !fs.existsSync(target) || !fs.statSync(target).isFile()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, {'Content-Type': mime[path.extname(target).toLowerCase()] || 'application/octet-stream'});
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(target).pipe(res);
  });
}

const self = fs.realpathSync(fileURLToPath(import.meta.url));
if (process.argv[1] && fs.realpathSync(process.argv[1]) === self) {
  const root = path.resolve(path.dirname(self), '../dist');
  const port = Number(process.env.CHESS_PORT || 4173);
  if (!Number.isInteger(port) || port < 1024 || port > 65535 || !fs.existsSync(path.join(root,'index.html'))) { console.error('Invalid port or dist/index.html is missing.'); process.exit(1); }
  const open = () => spawn(process.platform === 'win32' ? 'explorer.exe' : process.platform === 'darwin' ? 'open' : 'xdg-open', [`http://127.0.0.1:${port}/`], {detached:true,stdio:'ignore'}).unref();
  const server = createStaticServer(root, {appName:'chess-is-cheers',version:JSON.parse(fs.readFileSync(path.resolve(path.dirname(self),'../package.json'),'utf8')).version});
  server.on('error', err => {
    if (err.code !== 'EADDRINUSE') { console.error(err.message); process.exit(1); }
    const req = http.get({host:'127.0.0.1',port,path:'/health',timeout:1500}, res => { let body=''; res.setEncoding('utf8'); res.on('data',c=>body+=c); res.on('end',()=>{ try { if(JSON.parse(body).app==='chess-is-cheers'){console.log('Chess is already running.');if(process.argv.includes('--open'))open();process.exit(0);} } catch {} console.error('Port is occupied by another application.');process.exit(1); }); });
    req.on('timeout',()=>req.destroy()); req.on('error',()=>{console.error('Port is occupied by another application.');process.exit(1);});
  });
  server.listen(port,'127.0.0.1',()=>{console.log(`Listening on http://127.0.0.1:${port}/`);if(process.argv.includes('--open'))open();});
  for (const sig of ['SIGINT','SIGTERM']) process.on(sig,()=>server.close(()=>process.exit(0)));
}
