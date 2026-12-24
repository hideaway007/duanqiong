// 压缩线程：压完马上解开核对一遍
import { parentPort, workerData as b } from 'node:worker_threads'; import { cm } from '../../src/pack/cm.js';
const z = cm(b, b.length, true); if (Buffer.compare(Buffer.from(cm(z, b.length, false)), Buffer.from(b))) throw new Error('解压后和原文不一致'); parentPort.postMessage(z);
