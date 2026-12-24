// 只存纯数据，不存场景、游戏状态或 GPU 对象。缓存不可用时照常生成。
let connection;
function database() {
  if (!connection) connection = new Promise((resolve) => {
    const req = indexedDB.open('duanqiong-mobile', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('generated');
    req.onerror = req.onblocked = () => resolve(null);
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
  return connection;
}

// Safari 隐私模式、磁盘空间不足和数据库被其它标签占用都不能挡住开局。
async function bounded(operation) {
  let timer;
  try {
    return await Promise.race([operation(), new Promise((resolve) => {
      timer = setTimeout(() => resolve(null), 350);
    })]);
  } catch { return null; }
  finally { clearTimeout(timer); }
}

export async function cached(rev, key, build, valid, hit) {
  if (!rev || typeof indexedDB === 'undefined') return build();
  const db = await bounded(database);
  if (!db) return build();
  const entry = await bounded(() => new Promise((resolve, reject) => {
    const request = db.transaction('generated').objectStore('generated').get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }));
  if (entry?.rev === rev && valid(entry.data)) { hit?.(); return entry.data; }

  const data = await build();
  // 同名条目原子替换，版本升级不会让旧模型无限累积。等待事务结束后再转移缓冲区。
  await bounded(() => new Promise((resolve, reject) => {
    const tx = db.transaction('generated', 'readwrite');
    tx.oncomplete = resolve;
    tx.onabort = tx.onerror = () => reject(tx.error);
    tx.objectStore('generated').put({ rev, data }, key);
  }));
  return data;
}
