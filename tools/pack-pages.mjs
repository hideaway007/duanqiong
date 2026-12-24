// 将首屏样式和下载进度放在入口 HTML 中。发布文件由本次 Vite 输出决定。
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, unlinkSync } from 'node:fs';

const dir = 'dist-pages/';
const entries = readdirSync(dir + 'assets');
const files = {};
function asset(path) {
  const bytes = readFileSync(dir + path);
  return { path, size: bytes.length, integrity: 'sha384-' + createHash('sha384').update(bytes).digest('base64') };
}
for (const key of ['tokyo', 'xuan']) {
  const file = entries.find(name => name.startsWith(key + '-') && name.endsWith('.bin'));
  if (!file) throw new Error('缺少网页资源 ' + key);
  const path = './assets/' + file;
  if (!readFileSync(dir + path).equals(readFileSync('src/data/' + key + '.bin'))) {
    throw new Error('发布资源与源文件不同 ' + key);
  }
  files[key] = asset(path);
}

const worker = asset('./assets/' + entries.find(name => /^worker-.*[.]js$/.test(name)));
const revision = createHash('sha256').update(JSON.stringify([files, worker]))
  .update(readFileSync('src/gen/ao.js')).digest('hex').slice(0, 20);

// 正式站的电脑和手机共用选路逻辑。两条线路的脚本和模型必须匹配同一份发布清单。
function boot(files, worker, main, revision) {
  const mirror = location.hostname === 'hideaway007.github.io' && location.pathname.startsWith('/duanqiong/');
  const preferCDN = mirror && new URLSearchParams(location.search).get('cdn') === '1';
  const url = (file, cdn) => cdn ? 'https://cdn.jsdelivr.net/gh/hideaway007/duanqiong@gh-pages/' + file.path.slice(2) : file.path;
  const text = document.querySelector('#load p');
  const bar = document.querySelector('#load i');
  const total = worker.size + main.size + Object.values(files).reduce((sum, file) => sum + file.size, 0);
  const tasks = {};
  let loaded = 0, stage = 0, failed = false, pending = false;
  function update() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      if (failed) return;
      const ratio = loaded / total;
      bar.style.transform = 'scaleX(' + (ratio * 0.65 + stage * 0.35) + ')';
      text.textContent = loaded < total
        ? '游戏资源  ·  ' + (loaded / 1e6).toFixed(2) + ' / ' + (total / 1e6).toFixed(2) + ' MB'
        : stage < 0.03 ? '正在载入游戏' : stage < 0.86 ? '正在构建东京' : stage < 0.93 ? '正在装配机体' : stage < 1 ? '正在准备光影与特效' : '准备出击';
    });
  }
  function fail() {
    if (failed) return;
    failed = true;
    const retry = document.createElement('button');
    retry.textContent = '重新加载';
    retry.onclick = () => location.reload();
    text.textContent = '连接中断，请重试';
    text.after(retry);
  }
  async function download(file, preferred, winner) {
    const controller = new AbortController();
    const { size, integrity } = file;
    let progress = 0, timer;
    async function read(cdn) {
      const response = await fetch(url(file, cdn), {
        cache: 'force-cache', signal: controller.signal, integrity: mirror ? integrity : '',
      });
      if (!response.ok) throw new Error('资源下载失败 ' + response.status);
      const reader = response.body.getReader();
      const data = new Uint8Array(size);
      let offset = 0;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        data.set(value, offset);
        offset += value.length;
        if (offset > progress) { loaded += offset - progress; progress = offset; update(); }
      }
      if (offset !== size) throw new Error('资源下载不完整');
      return { data, cdn };
    }
    if (!mirror) return read(false);
    try {
      if (preferred === undefined) return await Promise.any([read(false), read(true)]);
      // 首选线路超时、失败或测速结果晚到时，立即让另一条线路接力。每个文件只采用一份。
      let release;
      const backup = new Promise(resolve => { release = resolve; timer = setTimeout(resolve, 900); });
      winner?.then(cdn => { if (cdn !== preferred) release(); });
      const primary = read(preferred).catch(error => { release(); throw error; });
      return await Promise.any([primary, backup.then(() => read(!preferred))]);
    }
    finally { clearTimeout(timer); controller.abort(); }
  }
  const scriptURL = data => URL.createObjectURL(new Blob([data], { type: 'text/javascript' }));
  function failedDownload(error) { console.error(error); fail(); return null; }
  // 让两站并行发送最小的必需文件，直接复用先完成校验的那一份。旧 ?cdn=1 链接仍可用。
  const probe = download(worker, preferCDN ? true : undefined).catch(failedDownload);
  const winner = probe.then(result => result?.cdn ?? false);
  // 弱网下不串行等待整个 Worker。其余文件最多等 200 ms，测速结果出来后仍能切换。
  const route = mirror && !preferCDN
    ? Promise.race([winner, new Promise(resolve => setTimeout(() => resolve(false), 200))])
    : Promise.resolve(preferCDN);
  const get = file => route.then(cdn => download(file, cdn, winner)).catch(failedDownload);
  window.dqBoot = {
    revision,
    worker: probe.then(result => result && scriptURL(result.data)),
    async take(key) {
      const response = await tasks[key];
      delete tasks[key];
      if (!response) throw new Error('资源下载失败，请刷新重试');
      return new Response(response.data);
    },
    step(k) { stage = k; update(); }
  };
  for (const [name, file] of Object.entries(files)) tasks[name] = get(file);
  // 主脚本也参与选路。等下载和校验成功再挂载，避免两条线路分别启动一次游戏。
  Promise.all([get(main), probe]).then(([result]) => {
    if (!result || failed) return;
    const script = document.createElement('script');
    script.type = 'module';
    script.src = scriptURL(result.data);
    script.onload = () => URL.revokeObjectURL(script.src);
    script.onerror = () => { URL.revokeObjectURL(script.src); fail(); };
    document.head.append(script);
  }).catch(failedDownload);
  update();
}

let html = readFileSync(dir + 'index.html', 'utf8');
const moduleTag = html.match(/<script type="module"[^>]*src="(\.\/assets\/[^"]+\.js)"[^>]*><\/script>/);
if (!moduleTag) throw new Error('缺少游戏主脚本');
const main = asset(moduleTag[1]);
if (readFileSync(dir + main.path, 'utf8').includes('import.meta.url')) {
  throw new Error('Blob 主模块不能相对 import.meta.url 加载资源，请检查 Pages 构建配置');
}
html = html.replace(moduleTag[0], '');
html = html.replace(/<link\b[^>]*href="(\.\/assets\/[^"]+\.css)"[^>]*>/g, (_, file) => {
  const css = readFileSync(dir + file, 'utf8');
  unlinkSync(dir + file);
  return '<style>' + css + '</style>';
});
const loaderStyle = `<style>
#load{background:radial-gradient(ellipse at 50% 112%,#bb4f1f 0%,#401e20 23%,#10101a 54%,#070910 90%)}
#load h1{color:#fff1d8;text-shadow:0 1px 34px #ef852966}
#load p{font-variant-numeric:tabular-nums;letter-spacing:.05em}
#load button{font-size:16px;padding:12px 20px;margin-bottom:16px}
#load .track{overflow:hidden;position:relative}
#load .track:after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,transparent,#ffedc48c,transparent);animation:scan 1.6s infinite linear}
@keyframes scan{from{transform:translateX(-100%)}to{transform:translateX(100%)}}
@media(prefers-reduced-motion:reduce){#load .track:after{display:none}}
</style>`;
html = html.replace('</head>', loaderStyle + '</head>')
  .replace('</body>', () => '<script>(' + boot.toString() + ')(' + [files, worker, main, revision].map(v => JSON.stringify(v)).join(',') + ')</script>\n</body>');
writeFileSync(dir + 'index.html', html);
// 与自动识别入口共享脚本、地图、机体和后台线程，仅让手机样式在鼠标设备上也生效。
const mobile = html.replace('<html ', '<html data-mobile ')
  .replace('<title>断穹 · 东京</title>', '<title>断穹 · 东京 · 手机版</title>')
  .replace(/@media\s*\(pointer:\s*coarse\)/g, '@media (min-width:0px)');
if (!mobile.includes('data-mobile') || !mobile.includes('@media (min-width:0px)')) {
  throw new Error('未找到手机版的页面标记或触屏样式');
}
writeFileSync(dir + 'mobile.html', mobile);
writeFileSync(dir + '.nojekyll', '');
console.log('Pages 入口', Buffer.byteLength(html), 'bytes', files);
