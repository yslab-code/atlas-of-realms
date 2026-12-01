import assert from 'node:assert/strict';
import test from 'node:test';
import { generateWorld } from '../dist/world.js';
import { createGame } from '../dist/rules.js';

function installBrowserGlobals(t, globals) {
  for (const [name, value] of Object.entries(globals)) {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true });
    t.after(() => descriptor ? Object.defineProperty(globalThis, name, descriptor) : Reflect.deleteProperty(globalThis, name));
  }
}

test('关闭演出、切换地图和隐藏页面会清理旧提示，近景装饰在静止后停止请求刷新', async (t) => {
  const noop = () => {};
  const ctx = new Proxy({}, { get: () => noop });
  const canvas = Object.assign(new EventTarget(), { getContext: () => ctx, clientWidth: 640, clientHeight: 360 });
  const doc = Object.assign(new EventTarget(), {
    hidden: false, visibilityState: 'visible', documentElement: { dataset: {} }, createElement: () => canvas,
  });
  let now = 1000;
  let frames = 0;
  let tick = null;
  const globals = {
    document: doc,
    window: { setInterval: (fn) => { tick = fn; return 1; } },
    clearInterval: () => { tick = null; },
    ResizeObserver: class { observe() {} },
    Path2D: class { constructor() { return new Proxy(this, { get: () => noop }); } },
    requestAnimationFrame: () => ++frames,
    cancelAnimationFrame: noop,
  };
  installBrowserGlobals(t, globals);
  t.mock.method(Date, 'now', () => now);
  const { AtlasMap } = await import('../dist/atlas-map.js');
  const { setMotionMode } = await import('../dist/prefs.js');
  const g = createGame(generateWorld({ size: 16, nations: 3, seed: 3081 }), { player: 0, victory: 'sandbox' });
  const map = new AtlasMap(canvas, noop);
  const cue = [{ region: 0, kind: 'capture', major: true }];
  map.setWorld(g.world);
  map.setGame(g);
  map.zoom(1.5);
  assert.equal(typeof tick, 'function');
  now += 4000;
  tick();
  assert.equal(tick, null, '近景静止后应释放全图重绘计时器');

  map.triggerCues(cue);
  assert.equal(map.hasActiveCues(), true);
  setMotionMode('off');
  assert.equal(map.hasActiveCues(), false, '关闭动效应立即撤掉正在播放的提示');
  setMotionMode('full');
  assert.equal(typeof tick, 'function', '重新启用完整动效可在当前视图启动短时近景演出');
  map.triggerCues(cue);
  map.setWorld(g.world);
  assert.equal(map.hasActiveCues(), false, '换图不应重放前一盘的占领标记');
  map.setGame(g);
  map.zoom(1.5);
  map.triggerCues(cue);
  doc.hidden = true;
  doc.visibilityState = 'hidden';
  doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(map.hasActiveCues(), false);
  assert.equal(tick, null);
  const before = frames;
  map.invalidate();
  assert.equal(frames, before, '后台无绘制作业');
  doc.hidden = false;
  doc.visibilityState = 'visible';
  doc.dispatchEvent(new Event('visibilitychange'));
  assert.ok(frames > before);
});

test('后台或页面离开立即终止已排定的合成音，前台按偏好重建环境声', async (t) => {
  const sources = [];
  const listeners = new Map();
  const param = { value: 0, setTargetAtTime() {}, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} };
  const node = () => ({ connect() {}, disconnect() {} });
  function source(kind) {
    const s = { ...node(), kind, frequency: param, start() {}, stop(when) { if (when === undefined) this.stopped = true; } };
    sources.push(s);
    return s;
  }
  class AudioContext {
    sampleRate = 16;
    currentTime = 0;
    createBuffer() { return { getChannelData: () => new Float32Array(48) }; }
    createBufferSource() { return source('ambient'); }
    createOscillator() { return source('effect'); }
    createGain() { return { ...node(), gain: param }; }
    createBiquadFilter() { return { ...node(), frequency: param, Q: param }; }
  }
  const doc = {
    body: { appendChild() {} }, createElement: () => ({ pause() {} }),
    hidden: false, getElementById: () => null, addEventListener: (name, fn) => listeners.set(name, fn),
  };
  const win = Object.assign(new EventTarget(), { AudioContext });
  const globals = {
    document: doc, window: win,
    localStorage: { getItem: () => JSON.stringify({ music: false, effects: true, ambient: true }) },
    fetch: async () => ({ ok: false }),
  };
  installBrowserGlobals(t, globals);
  const { playCue } = await import('../dist/audio.js');
  listeners.get('pointerup')({ isTrusted: true });
  playCue('victory');
  assert.ok(sources.some(s => s.kind === 'ambient'));
  assert.ok(sources.filter(s => s.kind === 'effect').length > 1);
  win.dispatchEvent(new Event('atlas-audio-pause'));
  assert.ok(sources.every(s => s.stopped), '休眠必须终止合成和弦和循环环境声');
  const prior = sources.length;
  playCue('battle');
  assert.equal(sources.length, prior);
  win.dispatchEvent(new Event('pagehide'));
  win.dispatchEvent(new Event('atlas-audio-resume'));
  assert.equal(sources.length, prior, '原生恢复时页面仍在后台');
  win.dispatchEvent(new Event('pageshow'));
  assert.deepEqual(sources.slice(prior).map(s => s.kind), ['ambient']);
});
