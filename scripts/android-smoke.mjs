// Runs on a disposable emulator. Leave physical-device data and connectivity alone.
import { execFileSync } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { probeWebView, tapWebView, tutorialCheckpoint } from './webview-probe.mjs';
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
async function checkTutorialRoutes() {
  const touch = action => tapWebView(pkg, action);
  async function checkpoint(message, predicate) {
    const deadline = Date.now() + 6000;
    let state;
    do {
      state = await tutorialCheckpoint(pkg);
      if (state && predicate(state)) return state;
      await sleep(120);
    } while (Date.now() < deadline);
    assert.fail(message + '：' + JSON.stringify(state));
  }
  async function finishRoute(ordered) {
    let state = ordered;
    while (!state.ending && state.turn <= 8) {
      const turn = state.turn;
      // The pending-orders banner also offers next-turn; choose the permanent HUD button.
      await touch('下一季 ›');
      state = await checkpoint('推进后应写入新的季度', s => s.turn === turn + 1);
    }
    assert.ok(state.delivered > 0, '京畿应实际收到赈粮');
    assert.ok(state.ending, '第八季结束前应产生石门结局');
    assert.ok((await probeWebView(pkg)).bodyText.includes(state.ending), '结局须呈现在屏幕上');
    return state;
  }
  await touch('pause');
  await touch('to-title');
  await touch('tutorial-menu');
  await touch('tutorial');
  await touch('start-game');
  const opening = await checkpoint('进入石门初始局', s => s.turn === 1 && !s.ending);
  await touch('tutorial-passage');
  await touch('tutorial-sign-passage');
  const peaceful = await finishRoute(await checkpoint('玩家签发通行条约', s => s.passage));
  assert.match(peaceful.ending, /缔约通粮/);
  assert.notEqual(peaceful.gateOwner, peaceful.player);
  const firstRows = (await probeWebView(pkg)).tutorialRows;
  assert.ok(firstRows && firstRows.length === 4 && firstRows[0][2] === '重试观察项', '首次结局应列出三项实绩和重试观察项');
  assert.match(firstRows[2][1], /运抵 [1-9]\d* 粮/);
  await touch('retry-story');
  const retry = await checkpoint('同图重新开始第一季', s => s.turn === 1 && !s.ending);
  assert.deepEqual(retry, opening, '重试应恢复相同种子、疆界、驻军、粮仓和初始外交状态');
  await touch('tutorial-march');
  await touch('confirm-dispatch');
  const military = await finishRoute(await checkpoint('军令应指向石门关', s => s.marching));
  assert.match(military.ending, /据关转运/);
  assert.equal(military.gateOwner, military.player);
  const secondRows = (await probeWebView(pkg)).tutorialRows;
  assert.ok(secondRows && secondRows[0][2] === '外交借道实绩', '夺关结局应显示此前借道路线的实绩');
  assert.deepEqual(secondRows.slice(1).map(r => [r[0], r[2]]), firstRows.slice(1).map(r => [r[0], r[1]]),
    '重试后的对照列应逐项等于首次结案显示的真实结果');
  assert.match(secondRows[1][1], /强攻夺关，战损 [1-9]\d* 人/);
  console.log('API 35 石门双路线：同种子签约借道和派军夺关均已实送赈粮并显示各自结局');
}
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
  await checkTutorialRoutes();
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
