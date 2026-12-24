// 网页版只发一份生成器。Worker 不可用时在主线程导入同一文件，避免首包重复包含整套建模代码。
import workerUrl from './worker.js?worker&url';
const source = window.dqBoot?.worker || workerUrl;
export const spawn = async () => new Worker(await source, { type: 'module' });
export async function localWork(q) {
  if (!window.dqLocalWork) await import(/* @vite-ignore */ await source);
  return window.dqLocalWork(q);
}
