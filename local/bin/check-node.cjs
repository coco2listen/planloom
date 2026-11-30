const { engines } = require('../package.json');

const range = /^>=(\d+)\.(\d+)\.(\d+) <(\d+)$/u.exec(engines.node);
const version = /^v(\d+)\.(\d+)\.(\d+)$/u.exec(process.version);
if (!range) throw new Error('无法识别 Planloom 的 Node 版本范围：' + engines.node);
if (version) {
  const [major, minor, patch] = version.slice(1).map(Number);
  const [floorMajor, floorMinor, floorPatch, ceilingMajor] = range.slice(1).map(Number);
  if (major < ceilingMajor && (major > floorMajor
    || major === floorMajor && (minor > floorMinor || minor === floorMinor && patch >= floorPatch))) {
    console.log(process.version);
    process.exit(0);
  }
}
console.error('需要 Node ' + engines.node + '，当前为 ' + process.version + '。');
process.exitCode = 1;
