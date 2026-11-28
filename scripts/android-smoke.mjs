// Runs on a disposable emulator. Leave physical-device data and connectivity alone.
import { execFileSync } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import assert from 'node:assert/strict';
const pkg = process.env.ATLAS_TEST_PACKAGE || 'code.yslab.atlas';
const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8', timeout: 60000 }).trim();
assert.equal(adb('shell', 'getprop', 'ro.kernel.qemu'), '1', '请指定测试模拟器');
const xmlPath = '/data/local/tmp/atlas-window.xml';
function nodes() {
  adb('shell', 'uiautomator', 'dump', xmlPath);
  return [...adb('shell', 'cat', xmlPath).matchAll(/<node\b[^>]+>/g)].map(([tag]) =>
    Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value])));
}
async function find(pattern) {
  let last = [];
  for (let attempt = 0; attempt < 10; attempt++) {
    last = nodes();
    const found = last.find(n => pattern.test(n.text) || pattern.test(n['content-desc']));
    if (found) return found;
    await sleep(400);
  }
  throw Error('缺少 ' + pattern + '，可见控件 ' + last.map(n => n.text || n['content-desc']).filter(Boolean).join(' / '));
}
async function tap(pattern) {
  const n = await find(pattern);
  const [left, top, right, bottom] = n.bounds.match(/\d+/g).map(Number);
  adb('shell', 'input', 'tap', String(Math.floor((left + right) / 2)), String(Math.floor((top + bottom) / 2)));
}
const start = () => adb('shell', 'am', 'start', '-W', '-n', pkg + '/code.yslab.atlas.AtlasActivity');
const resume = async () => {
  start();
  await tap(/继续.*[·・]/);
  await find(/下一季/);
};
const [apk, upgrade] = process.argv.slice(2);
assert.ok(apk, '需要待测 APK');
adb('install', '-r', apk);
assert.match(adb('shell', 'pm', 'clear', pkg), /Success/);
adb('shell', 'svc', 'wifi', 'disable');
adb('shell', 'svc', 'data', 'disable');
start();
await tap(/生成随机世界/);
await tap(/开始推演/);
await tap(/下一季/);
const quarter = await find(/第.*夏|夏.*季/);
const expected = quarter.text || quarter['content-desc'];
adb('shell', 'am', 'force-stop', pkg);
await resume();
assert.ok(nodes().some(n => n.text === expected || n['content-desc'] === expected), '杀进程后季节未恢复');
if (upgrade) {
  adb('shell', 'am', 'force-stop', pkg);
  adb('install', '-r', upgrade);
  await resume();
  assert.ok(nodes().some(n => n.text === expected || n['content-desc'] === expected), '覆盖安装后季节未恢复');
}
console.log('模拟器验证通过：断网开局、推进一季、杀进程续档' + (upgrade ? '、同签名覆盖升级' : ''));
