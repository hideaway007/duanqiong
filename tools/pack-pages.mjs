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

// 仅正式站触屏版使用公共镜像。两条线路的脚本和模型都必须匹配同一份发布清单。
function boot(files, worker, main, revision) {
  const mobile = document.documentElement.hasAttribute('data-mobile') || matchMedia('(pointer: coarse)').matches;
  const mirror = mobile && location.hostname === 'hideaway007.github.io' && location.pathname.startsWith('/duanqiong/');
  const preferCDN = mirror && new URLSearchParams(location.search).get('cdn') === '1';
  const url = (file, cdn) => cdn ? 'https://cdn.jsdelivr.net/gh/hideaway007/duanqiong@gh-pages/' + file.path.slice(2) : file.path;
  if (mobile) files.worker = worker;
  const text = document.querySelector('#load p');
  const bar = document.querySelector('#load i');
  const total = Object.values(files).reduce((sum, file) => sum + file.size, 0);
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
  async function download(file) {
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
      return data;
    }
    if (!mirror) return read(false);
    let release;
    const backup = new Promise(resolve => { release = resolve; timer = setTimeout(resolve, 1200); });
    const primary = read(preferCDN).catch(error => { release(); throw error; });
    try { return await Promise.any([primary, backup.then(() => read(!preferCDN))]); }
    finally { clearTimeout(timer); controller.abort(); }
  }
  window.dqBoot = {
    revision,
    async take(key) {
      const response = await tasks[key];
      delete tasks[key];
      if (!response) throw new Error('资源下载失败，请刷新重试');
      return new Response(response);
    },
    step(k) { stage = k; update(); }
  };
  for (const [name, file] of Object.entries(files)) {
    const task = download(file).catch(error => { console.error(error); fail(); return null; });
    if (name === 'worker') window.dqBoot.worker = task.then(bytes =>
      bytes ? URL.createObjectURL(new Blob([bytes], { type: 'text/javascript' })) : file.path);
    else tasks[name] = task;
  }
  function start(cdn, fallback) {
    const script = document.createElement('script');
    script.type = 'module';
    script.crossOrigin = 'anonymous';
    if (mirror) script.integrity = main.integrity;
    script.onerror = () => fallback ? start(!cdn, false) : fail();
    script.src = url(main, cdn);
    document.head.append(script);
  }
  start(preferCDN, mirror);
  update();
}

let html = readFileSync(dir + 'index.html', 'utf8');
const moduleTag = html.match(/<script type="module"[^>]*src="(\.\/assets\/[^"]+\.js)"[^>]*><\/script>/);
if (!moduleTag) throw new Error('缺少游戏主脚本');
const main = asset(moduleTag[1]);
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
