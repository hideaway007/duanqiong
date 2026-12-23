// 下载东京核心区的公开矢量瓦片（z16）：PLATEAU 建筑（国土交通省）与地图基础信息（国土地理院）。已下载的会跳过。
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
const X0 = 58197, X1 = 58222, Y0 = 25798, Y1 = 25820, SRC = { b: 'https://indigo-lab.github.io/plateau-tokyo23ku-building-mvt-2020/16', g: 'https://cyberjapandata.gsi.go.jp/xyz/experimental_bvmap/16' };
mkdirSync('mapdata/raw', { recursive: true }); const jobs = [];
for (const k in SRC) for (let x = X0; x <= X1; x++) for (let y = Y0; y <= Y1; y++) jobs.push([k, x, y]);
let ok = 0, none = 0, fail = 0, bytes = 0;
const work = async () => { for (let j; (j = jobs.pop());) { const [k, x, y] = j, f = `mapdata/raw/${k}-${x}-${y}.pbf`; if (existsSync(f)) { ok++; continue; } for (let t = 0; t < 4; t++) { try { const r = await fetch(`${SRC[k]}/${x}/${y}.pbf`, { signal: AbortSignal.timeout(20000) }); if (r.status === 404) { writeFileSync(f, ''); none++; break; } if (!r.ok) throw new Error(r.status); const b = Buffer.from(await r.arrayBuffer()); writeFileSync(f, b); bytes += b.length; ok++; break; } catch (e) { if (t === 3) { fail++; console.log(k, x, y, String(e)); } else await new Promise((q) => setTimeout(q, 500 * (t + 1))); } } } };
await Promise.all(Array.from({ length: 10 }, work)); console.log({ ok, none, fail, MB: (bytes / 1e6).toFixed(1) });
