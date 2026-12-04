// 每个浏览器会话的同源标签页共用一个 Worker，开始、取消和归零按消息到达次序生效。
export interface BreakRound {
  key: string;
  endsAt: number;
}

export type BreakState = { round: BreakRound | null; storageError?: true };

export type BreakCommand =
  | { type: 'join'; previous: BreakRound | null }
  | { type: 'start'; round: BreakRound }
  | { type: 'finish' | 'expire'; key: string };

let current: BreakRound | null = null;
let pending = Promise.resolve();
const changes = new BroadcastChannel('planloom.break-timer');
let database: Promise<IDBDatabase> | undefined;

function openDatabase() {
  return database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const opening = indexedDB.open('planloom.break-timer', 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore('chime');
    opening.onsuccess = () => resolve(opening.result);
    opening.onerror = () => {
      database = undefined;
      reject(opening.error);
    };
  });
}

// 开始时先持久化领取资格，再广播。重建 Worker 时以持久化资格核对页面保存的轮次。
async function chimeEligibility(key: string, action: 'save' | 'check' | 'take'): Promise<boolean> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('chime', action === 'check' ? 'readonly' : 'readwrite');
    const store = tx.objectStore('chime');
    let eligible = false;
    tx.oncomplete = () => resolve(eligible);
    tx.onabort = () => reject(tx.error);
    if (action === 'save') {
      store.put(key, 'round');
      return;
    }
    const saved = store.get('round');
    saved.onsuccess = () => {
      eligible = saved.result === key;
      if (eligible && action === 'take') store.delete('round');
    };
  });
}

async function apply(command: BreakCommand, port: MessagePort) {
  switch (command.type) {
    case 'join':
      if (!current && command.previous && await chimeEligibility(command.previous.key, 'check')) {
        current = command.previous;
      }
      break;
    case 'start':
      if (!current) {
        await chimeEligibility(command.round.key, 'save');
        current = command.round;
      }
      break;
    case 'expire':
    case 'finish': {
      if (current?.key !== command.key) return;
      // 手动结束也撤销资格。自然归零先提交领取，再向页面分派一次提示音。
      const eligible = await chimeEligibility(command.key, 'take');
      current = null;
      if (eligible && command.type === 'expire') port.postMessage(command.key);
      break;
    }
  }
  changes.postMessage({ round: current } satisfies BreakState);
}

self.addEventListener('connect', event => {
  const port = (event as MessageEvent).ports[0];
  port.onmessage = ({ data }: MessageEvent<BreakCommand>) => {
    pending = pending.then(() => apply(data, port)).catch(() => {
      changes.postMessage({ round: current, storageError: true } satisfies BreakState);
    });
  };
});
