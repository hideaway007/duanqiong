// 用本机 Chrome 打开页面、执行脚本并截图。用法：node tools/shot.mjs <页面> <输出前缀> <脚本文件>；FILE=成品.html 时改为打开那个单文件
import { launch } from './browser.mjs';
import { readFileSync, mkdirSync } from 'node:fs'; import { resolve } from 'node:path'; import { pathToFileURL } from 'node:url';
const [page, out, script] = process.argv.slice(2);
mkdirSync('shots', { recursive: true });
const b = await launch();
const p = await b.newPage({ viewport: { width: +(process.env.W || 1280), height: +(process.env.H || 720) } });
let errs = 0;
p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && errs++ < 12) console.log(`[${m.type()}]`, m.text().slice(0, 1800)); });
p.on('pageerror', (e) => { if (errs++ < 12) console.log('[pageerror]', e.stack?.slice(0, 1500)); });
await p.goto(process.env.FILE ? pathToFileURL(resolve(process.env.FILE)).href : `http://localhost:5188/${page}`);
try { await p.waitForFunction('window.ready === true', null, { timeout: 30000 }); } catch { console.log('页面没有就绪'); }
const snap = async (n) => { await p.screenshot({ path: `shots/${out}-${n}.png` }); };
await new (Object.getPrototypeOf(async () => {}).constructor)('p', 'snap', readFileSync(script, 'utf8'))(p, snap);
await b.close();
