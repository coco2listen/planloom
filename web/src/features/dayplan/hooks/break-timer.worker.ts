// 每个浏览器会话的同源标签页共用一个 Worker，开始、取消和归零按消息到达次序生效。
export interface BreakRound {
  key: string;
  endsAt: number;
}

export type BreakCommand =
  | { type: 'join'; previous: BreakRound | null }
  | { type: 'start'; round: BreakRound }
  | { type: 'finish' | 'expire'; key: string };

let current: BreakRound | null | undefined;
const changes = new BroadcastChannel('planloom.break-timer');

self.addEventListener('connect', event => {
  const port = (event as MessageEvent).ports[0];
  port.onmessage = ({ data }: MessageEvent<BreakCommand>) => {
    switch (data.type) {
      case 'join':
        if (current === undefined) current = data.previous;
        break;
      case 'start':
        current ??= data.round;
        break;
      case 'expire':
        if (current?.key !== data.key) return;
        // 只分派一次提示音。页面刷新或丢响应时不会重新播放同一轮。
        current = null;
        port.postMessage(data.key);
        break;
      case 'finish':
        if (current?.key !== data.key) return;
        current = null;
        break;
    }
    changes.postMessage(current);
  };
});
