import { spawn } from 'node:child_process';

// 持锁进程从管道等待读取，调用方退出时管道自动关闭。
export async function lockLocalFile(path: string) {
  const process = spawn('/usr/bin/lockf', ['-k', '-s', '-t', '1', path, '/bin/sh', '-c',
    'printf 1; exec /bin/cat >/dev/null'], { stdio: ['pipe', 'pipe', 'ignore'] });
  process.stdin.on('error', () => {});
  const closed = new Promise<number | null>(resolve => process.once('close', resolve));
  const acquired = await new Promise<boolean>((resolve, reject) => {
    process.once('error', reject);
    process.stdout.once('data', (data: Buffer) => resolve(data.toString() === '1'));
    void closed.then(() => resolve(false));
  });
  if (!acquired) {
    process.stdin.end();
    const code = await closed;
    if (code === 75) return null;
    throw new Error('无法获取本机操作锁。');
  }
  return async () => {
    process.stdin.end();
    await closed;
  };
}
