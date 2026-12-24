// 把网页版开在本机，让同一个 WiFi 下的手机打开试玩。用法：npm run phone（会先打包）；按 Ctrl+C 停止
import { createServer } from 'node:http'; import { readFileSync, existsSync, statSync } from 'node:fs'; import { extname, join, normalize } from 'node:path'; import { networkInterfaces } from 'node:os'; import { gzipSync } from 'node:zlib';
const R = join(import.meta.dirname, '../dist-pages'), PORT = +(process.env.PORT || 5190), T = { '.js': 'text/javascript', '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.bin': 'application/octet-stream' };
createServer((q, r) => {
  const f = join(R, normalize(decodeURIComponent(q.url.split('?')[0])).replace(/\/$/, '/index.html')); if (!f.startsWith(R + '/') || !existsSync(f) || !statSync(f).isFile()) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', T[extname(f)] || 'text/plain'); r.setHeader('cache-control', 'no-cache'); const b = readFileSync(f); if (/\.(js|html|css)$/.test(f)) { r.setHeader('content-encoding', 'gzip'); r.end(gzipSync(b)); } else r.end(b);
}).listen(PORT, () => { const ip = Object.values(networkInterfaces()).flat().filter((i) => i.family === 'IPv4' && !i.internal).map((i) => i.address); console.log('手机连上同一个 WiFi，在浏览器里打开：'); for (const a of ip) console.log(`  http://${a}:${PORT}`); console.log('按 Ctrl+C 停止'); });
