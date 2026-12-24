// 开一个后台线程。打包成单文件时换成 tools/mini/build.mjs 里的写法：用同一份代码开线程，不必另存一份
export const spawn = () => new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
