// Audio preferences are device settings and live outside both game saves.
type Channel = 'music' | 'effects';
export type Cue =
  | 'page'
  | 'seal'
  | 'spring'
  | 'summer'
  | 'autumn'
  | 'winter'
  | 'war'
  | 'battle'
  | 'upgrade'
  | 'treaty'
  | 'alert'
  | 'error'
  | 'undo';
export type HapticKind = 'light' | 'medium' | 'heavy';
interface Preferences {
  music: boolean;
  effects: boolean;
  musicVolume: number;
  effectsVolume: number;
  haptics: boolean;
}
declare global {
  interface Window {
    AtlasNative?: {
      haptic?: (kind: string) => void;
      exportSave?: (filename: string, content: string) => void;
      importSave?: () => void;
    };
  }
}
const key = 'atlas.audio.preferences.v1';
const defaults: Preferences = { music: true, effects: true, musicVolume: 38, effectsVolume: 50, haptics: true };
function read(): Preferences {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null');
    if (!saved || typeof saved !== 'object') return { ...defaults };
    const level = (n: unknown, fallback: number) =>
      typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : fallback;
    return {
      music: typeof saved.music === 'boolean' ? saved.music : defaults.music,
      effects: typeof saved.effects === 'boolean' ? saved.effects : defaults.effects,
      musicVolume: level(saved.musicVolume, defaults.musicVolume),
      effectsVolume: level(saved.effectsVolume, defaults.effectsVolume),
      haptics: typeof saved.haptics === 'boolean' ? saved.haptics : defaults.haptics,
    };
  } catch {
    return { ...defaults };
  }
}
const prefs = read();
const music = document.createElement('audio');
music.id = 'atlas-score';
music.preload = 'metadata';
music.loop = true;
document.body.appendChild(music);
const effects = new Map<string, HTMLAudioElement>();
const oggCues = new Set(['page', 'seal', 'spring', 'summer', 'autumn', 'winter']);
const seasons: Cue[] = ['spring', 'summer', 'autumn', 'winter'];
let unlocked = false,
  nativePaused = false,
  pageAway = false,
  scoreFailed = false,
  warMood = false;
let synthCtx: AudioContext | null = null;
// A WebView asset response may not implement byte ranges. A local blob is seekable,
// so looping can reliably seek to time zero even on those Android versions.
void fetch('./media/audio/mountains-on-paper.ogg')
  .then(async (response) => {
    if (!response.ok) throw Error('配乐读取失败');
    music.src = URL.createObjectURL(new Blob([await response.arrayBuffer()], { type: 'audio/ogg' }));
    sync();
  })
  .catch(() => {
    scoreFailed = true;
    const status = document.getElementById('audio-status');
    if (status) status.textContent = '本地配乐读取失败。';
  });
function active() {
  return unlocked && !nativePaused && !pageAway && !document.hidden;
}
function store() {
  try {
    localStorage.setItem(key, JSON.stringify(prefs));
  } catch {
    const e = document.getElementById('audio-status');
    if (e) e.textContent = '设备存储不可用，声音设置仅在本次运行保留。';
  }
}
function stopEffects() {
  for (const audio of effects.values()) {
    audio.pause();
    if (audio.readyState !== 0) audio.currentTime = 0;
  }
}
function sync() {
  const baseVol = prefs.musicVolume / 100;
  music.volume = warMood ? Math.min(1, baseVol * 1.15) : baseVol;
  if (!active() || !prefs.music || !prefs.musicVolume) music.pause();
  else if (music.src && music.paused)
    void music.play().catch((error: DOMException) => {
      if (error.name === 'NotSupportedError') {
        const e = document.getElementById('audio-status');
        if (e) e.textContent = '当前系统媒体组件无法播放配乐。';
      }
    });
  for (const effect of effects.values()) effect.volume = prefs.effectsVolume / 100;
  if (!active() || !prefs.effects || !prefs.effectsVolume) stopEffects();
}
function unlock(e: Event) {
  if (!e.isTrusted) return;
  unlocked = true;
  if (synthCtx && synthCtx.state === 'suspended') void synthCtx.resume().catch(() => {});
  sync();
}
function playSynthCue(cue: Cue) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!synthCtx) synthCtx = new AudioCtx();
    if (synthCtx.state === 'suspended') void synthCtx.resume().catch(() => {});
    const ctx = synthCtx,
      now = ctx.currentTime;
    const vol = Math.max(0.03, (prefs.effectsVolume / 100) * 0.22);
    const tone = (freq: number, start: number, dur: number, type: OscillatorType, gain = 1, slideTo?: number) => {
      const osc = ctx.createOscillator(),
        g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + start);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + start + dur);
      g.gain.setValueAtTime(0.0001, now + start);
      g.gain.linearRampToValueAtTime(vol * gain, now + start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.02);
    };
    if (cue === 'war') {
      tone(110, 0, 0.28, 'sawtooth', 0.9, 82);
      tone(220, 0.06, 0.34, 'triangle', 0.85);
      tone(330, 0.14, 0.32, 'triangle', 0.7);
    } else if (cue === 'battle') {
      tone(145, 0, 0.16, 'square', 0.65, 72);
      tone(520, 0.03, 0.12, 'sawtooth', 0.38, 280);
    } else if (cue === 'upgrade') {
      tone(392, 0, 0.16, 'triangle', 0.75);
      tone(523.25, 0.08, 0.18, 'triangle', 0.85);
      tone(659.25, 0.16, 0.28, 'sine', 0.9);
    } else if (cue === 'treaty') {
      tone(528, 0, 0.26, 'sine', 0.75);
      tone(660, 0.07, 0.3, 'sine', 0.65);
    } else if (cue === 'alert') {
      tone(740, 0, 0.12, 'triangle', 0.7);
      tone(587.33, 0.14, 0.18, 'triangle', 0.75);
    } else if (cue === 'error') {
      tone(210, 0, 0.13, 'triangle', 0.6, 150);
    } else if (cue === 'undo') {
      tone(440, 0, 0.09, 'sine', 0.55, 310);
    }
  } catch {
    /* Ignore audio context limits in restricted environments. */
  }
}
export function setWarMood(inWar: boolean) {
  if (warMood === inWar) return;
  warMood = inWar;
  sync();
}
export function haptic(kind: HapticKind = 'light') {
  if (!prefs.haptics || nativePaused || pageAway) return;
  try {
    if (window.AtlasNative?.haptic) {
      window.AtlasNative.haptic(kind);
      return;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(kind === 'heavy' ? [22, 18, 28] : kind === 'medium' ? 20 : 10);
    }
  } catch {}
}
export function playCue(cue: Cue) {
  if (!active() || !prefs.effects || !prefs.effectsVolume) return;
  if (!oggCues.has(cue)) {
    playSynthCue(cue);
    return;
  }
  let sound = effects.get(cue);
  if (!sound) {
    sound = document.createElement('audio');
    sound.src = './media/audio/' + cue + '.ogg';
    sound.dataset.cue = cue;
    effects.set(cue, sound);
    document.body.appendChild(sound);
  }
  // A rapid sequence of menu actions should produce one clear gesture at a time.
  stopEffects();
  sound.volume = prefs.effectsVolume / 100;
  void sound.play().catch(() => {
    /* Canceled by a subsequent gesture or by backgrounding. */
  });
}
export function soundSeason(turn: number) {
  playCue(seasons[(turn - 1) % 4]);
}
export function soundControls() {
  const row = (kind: Channel, label: string) => {
    const volume = prefs[kind === 'music' ? 'musicVolume' : 'effectsVolume'];
    return (
      '<div class="card"><label class="check"><input type="checkbox" data-audio-switch="' +
      kind +
      '" ' +
      (prefs[kind] ? 'checked' : '') +
      '>' +
      label +
      '</label>' +
      '<label>' +
      label +
      '音量 <output data-audio-level="' +
      kind +
      '">' +
      volume +
      '%</output><input type="range" min="0" max="100" step="1" value="' +
      volume +
      '" data-audio-volume="' +
      kind +
      '"></label></div>'
    );
  };
  const hapticRow =
    '<div class="card"><label class="check"><input type="checkbox" data-haptic-switch ' +
    (prefs.haptics ? 'checked' : '') +
    '>关键军政与警报触发触觉震动</label></div>';
  return (
    row('music', '配乐') +
    row('effects', '音效') +
    hapticRow +
    '<p class="hint" id="audio-status" role="status">' +
    (scoreFailed ? '本地配乐读取失败。' : '原创配乐《山河入卷》与动态战政音效') +
    '</p>'
  );
}
document.addEventListener('pointerup', unlock, true);
document.addEventListener('keydown', unlock, true);
document.addEventListener(
  'click',
  (e) => {
    unlock(e);
    const id = (e.target as Element).closest<HTMLElement>('[data-do]')?.dataset.do;
    if (!id) return;
    if (id === 'save' || id === 'start-game') playCue('seal');
    else if (
      id === 'home-story' ||
      id === 'home-preset' ||
      id === 'home-random' ||
      id === 'pause' ||
      id === 'continue' ||
      id.startsWith('tab-') ||
      id.startsWith('story-') ||
      id.startsWith('section-')
    )
      playCue('page');
  },
  true,
);
document.addEventListener('change', (e) => {
  const el = e.target as HTMLInputElement;
  if (el.hasAttribute('data-haptic-switch')) {
    prefs.haptics = el.checked;
    store();
    if (prefs.haptics) haptic('light');
    return;
  }
  const kind = el.dataset.audioSwitch;
  if (kind !== 'music' && kind !== 'effects') return;
  prefs[kind] = el.checked;
  sync();
  store();
  if (kind === 'effects' && el.checked) playCue('seal');
});
document.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement,
    kind = el.dataset.audioVolume;
  if (kind !== 'music' && kind !== 'effects') return;
  const value = Math.round(el.valueAsNumber);
  if (!Number.isFinite(value)) return;
  prefs[kind === 'music' ? 'musicVolume' : 'effectsVolume'] = Math.max(0, Math.min(100, value));
  sync();
  store();
  const out = document.querySelector('[data-audio-level="' + kind + '"]');
  if (out) out.textContent = value + '%';
});
document.addEventListener('visibilitychange', sync);
window.addEventListener('pagehide', () => {
  pageAway = true;
  sync();
});
window.addEventListener('pageshow', () => {
  pageAway = false;
  sync();
});
window.addEventListener('atlas-audio-pause', () => {
  nativePaused = true;
  sync();
});
window.addEventListener('atlas-audio-resume', () => {
  nativePaused = false;
  sync();
});
