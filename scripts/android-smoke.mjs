// Runs on a disposable emulator. Leave physical-device data and connectivity alone.
import { execFileSync } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { probeWebView, tapWebView } from './webview-probe.mjs';
const pkg = process.env.ATLAS_TEST_PACKAGE || 'code.yslab.atlas';
const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8', timeout: 60000 }).trim();
assert.equal(adb('shell', 'getprop', 'ro.kernel.qemu'), '1', '请指定测试模拟器');
const xmlPath = '/data/local/tmp/atlas-window.xml';
const legacyTree = pkg.endsWith('.debug') && adb('shell', 'getprop', 'ro.build.version.sdk') === '33';
function nodes() {
  adb('shell', 'uiautomator', 'dump', xmlPath);
  return [...adb('shell', 'cat', xmlPath).matchAll(/<node\b[^>]+>/g)].map(([tag]) =>
    Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value])));
}
async function find(pattern, textOnly = false) {
  let last = [];
  let dumpError;
  for (let attempt = 0; attempt < 10; attempt++) {
    try {
      last = nodes();
      dumpError = undefined;
    } catch (error) {
      dumpError = error;
      await sleep(400);
      continue;
    }
    // Android 17 can still display its first-use immersive prompt after the setting is written.
    if (last.some(n => n.text === 'Viewing full screen' && n.package !== pkg)) {
      const confirm = last.find(n => n.text === 'Got it' && n.package !== pkg);
      if (confirm) {
        tapBounds(confirm.bounds);
        await sleep(400);
        continue;
      }
    }
    // Some fresh AOSP images show a launcher/System UI ANR over the running game.
    // Dismiss only those system dialogs (never our own package), so a game ANR still fails the test.
    if (last.some(n => /(Quickstep|System UI) isn.t responding/i.test(n.text) && n.package !== pkg)) {
      const dismissSystem = last.find(n =>
        n['resource-id'] === 'android:id/aerr_wait' || n.text === 'Wait' ||
        n['resource-id'] === 'android:id/aerr_close' || n.text === 'Close app');
      if (dismissSystem) {
        tapBounds(dismissSystem.bounds);
        await sleep(500);
        continue;
      }
    }
    const found = last.find(n => pattern.test(n.text) || pattern.test(n['content-desc']));
    if (found) return found;
    // Some API 33 WebView builds return only the document root after a DOM replacement.
    // Read visible geometry from that same WebView and still tap through Android input.
    if (legacyTree && attempt >= 1) {
      const view = last.find(n => n.class === 'android.webkit.WebView');
      if (view) {
        const page = await probeWebView(pkg);
        const button = page.buttons.find(b => b.hit && !b.disabled && pattern.test(b.name));
        if (button) {
          return {text:button.name, webControl:button.action || button.name};
        }
        if (textOnly && pattern.test(page.bodyText)) {
          return {text:page.bodyText};
        }
        if (attempt === 9) console.log('WebView',page.location,page.bodyText.slice(0,600));
      }
    }
    await sleep(400);
  }
  throw dumpError ?? Error('缺少 ' + pattern + '，可见控件 ' + last.map(n => n.text || n['content-desc']).filter(Boolean).join(' / '));
}
async function tap(pattern) {
  const n = await find(pattern);
  if (n.webControl) { await tapWebView(pkg,n.webControl); return; }
  tapBounds(n.bounds);
}
function tapBounds(bounds) {
  const [left, top, right, bottom] = bounds.match(/\d+/g).map(Number);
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
const debugApi35 = pkg.endsWith('.debug') && adb('shell','getprop','ro.build.version.sdk') === '35';
adb('install', '-r', apk);
assert.match(adb('shell', 'pm', 'clear', pkg), /Success/);
adb('shell', 'svc', 'wifi', 'disable');
adb('shell', 'svc', 'data', 'disable');
// A fresh emulator otherwise covers the first fullscreen Activity with a system tutorial.
adb('shell', 'settings', 'put', 'secure', 'immersive_mode_confirmations', 'confirmed');
start();
await tap(/生成随机世界/);
const webView = nodes().find(n => n.class === 'android.webkit.WebView');
assert.ok(webView, '应显示本地游戏 WebView');
const [x1, y1, x2, y2] = webView.bounds.match(/\d+/g).map(Number);
assert.ok(x2 - x1 > y2 - y1, '游戏应以横屏显示');
await tap(/开始推演/);
await tap(/^暂停$/);
await find(/立即保存/);
adb('shell', 'input', 'keyevent', '4');
await tap(/下一季/);
if (debugApi35) {
  let before = (await probeWebView(pkg)).music;
  let advancing = false;
  for (let sample = 0; sample < 6 && !advancing; sample++) {
    await sleep(500);
    const after = (await probeWebView(pkg)).music;
    assert.ok(after && !after.error, '随包配乐未载入 ' + JSON.stringify(after));
    advancing = Boolean(before && after.source && !after.paused && after.position > before.position);
    before = after;
  }
  assert.ok(advancing, '断网互动后 WebView 应实际播放随包的乐曲 ' + JSON.stringify(before));
}
const expectedQuarter = /第\s*1\s*年\s*[·・]?\s*夏\s*[·・]?\s*2\s*季/;
await find(expectedQuarter, true);
adb('shell', 'am', 'force-stop', pkg);
await resume();
await find(expectedQuarter, true);
if (debugApi35 && !upgrade) {
  await tapWebView(pkg, 'pause');
  await tapWebView(pkg, 'save-manager');
  await tapWebView(pkg, 'slot-save-slot1');
  // Close the save manager just as a player returning to the map would.
  adb('shell', 'input', 'keyevent', '4');
  await tap(/^下一季/);
  await find(/第\s*1\s*年\s*[·・]?\s*秋\s*[·・]?\s*3\s*季/, true);
  adb('shell', 'am', 'force-stop', pkg);
  start();
  await find(/继续.*[·・]/);
  await tapWebView(pkg, 'save-manager');
  await tapWebView(pkg, 'slot-load-slot1');
  await find(expectedQuarter, true);
  adb('shell', 'am', 'force-stop', pkg);
  await resume();
  await find(expectedQuarter, true);
  console.log('API 35 断网存档槽：第二季手动存档与第三季自动档独立，重启读取后第二季可再次续玩');
}
if (upgrade) {
  adb('shell', 'am', 'force-stop', pkg);
  adb('install', '-r', upgrade);
  await resume();
  await find(expectedQuarter, true);
  // Exercise the previous release’s save with the new rules, then reopen the newly written save.
  await tap(/下一季/);
  const autumn = /第\s*1\s*年\s*[·・]?\s*秋\s*[·・]?\s*3\s*季/;
  await find(autumn, true);
  adb('shell', 'am', 'force-stop', pkg);
  await resume();
  await find(autumn, true);
  adb('uninstall', pkg);
  adb('install', upgrade);
  start();
  await tap(/生成随机世界/);
  await tap(/开始推演/);
  await tap(/下一季/);
  await find(expectedQuarter, true);
  adb('shell', 'am', 'force-stop', pkg);
  await resume();
  await find(expectedQuarter, true);
  await tap(/^图例$/);
  await find(/舆图图例/);
  adb('shell','input','keyevent','4');
  await tap(/^军务$/);
  await tap(/^地图选点行军$/);
  await find(/请点击地图省区/);
  await tap(/^取消选点$/);
  await tap(/^政务$/);
  await tap(/^赈济$/);
  await find(/省际调粮/);
  await tap(/^查找$/);
  await tap(/^港口$/);
  await find(/地名或国家名/);
}
console.log('模拟器验证通过：断网开局、推进一季、杀进程续档' + (upgrade ? '、同签名覆盖升级' : ''));
