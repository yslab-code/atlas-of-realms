// Audio preferences & dynamic Web Audio accompaniment + SFX engine.
// Preferences live outside game saves; all synthesis is offline with zero external resources.
import { getMotionMode, setMotionMode, type MotionMode } from './prefs.js';

type Channel = 'music' | 'ambient' | 'effects';
export type MusicMood = 'peace' | 'tension' | 'war' | 'crisis' | 'victory';
export type Cue =
  | 'page'
  | 'scroll'
  | 'panel'
  | 'seal'
  | 'spring'
  | 'summer'
  | 'autumn'
  | 'winter'
  | 'war'
  | 'battle'
  | 'siege'
  | 'retreat'
  | 'cavalry'
  | 'upgrade'
  | 'stage_up'
  | 'treaty'
  | 'peace'
  | 'envoy'
  | 'coin'
  | 'port'
  | 'alert'
  | 'error'
  | 'undo'
  | 'select'
  | 'march'
  | 'victory'
  | 'ending'
  | 'defeat'
  | 'capture'
  | 'build'
  | 'tech'
  | 'alliance'
  | 'disaster'
  | 'harvest'
  | 'ambition'
  | 'mandate';

export const SOUND_CUES: readonly Cue[] = [
  'page',
  'scroll',
  'panel',
  'seal',
  'spring',
  'summer',
  'autumn',
  'winter',
  'war',
  'battle',
  'siege',
  'retreat',
  'cavalry',
  'upgrade',
  'stage_up',
  'treaty',
  'peace',
  'envoy',
  'coin',
  'port',
  'alert',
  'error',
  'undo',
  'select',
  'march',
  'victory',
  'ending',
  'defeat',
  'capture',
  'build',
  'tech',
  'alliance',
  'disaster',
  'harvest',
  'ambition',
  'mandate',
];

export type HapticKind = 'light' | 'medium' | 'heavy';
interface Preferences {
  music: boolean;
  ambient: boolean;
  effects: boolean;
  musicVolume: number;
  ambientVolume: number;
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
const defaults: Preferences = {
  music: true,
  ambient: true,
  effects: true,
  musicVolume: 38,
  ambientVolume: 22,
  effectsVolume: 50,
  haptics: true,
};

function read(): Preferences {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null');
    if (!saved || typeof saved !== 'object') return { ...defaults };
    const level = (n: unknown, fallback: number) =>
      typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : fallback;
    return {
      music: typeof saved.music === 'boolean' ? saved.music : defaults.music,
      ambient: typeof saved.ambient === 'boolean' ? saved.ambient : defaults.ambient,
      effects: typeof saved.effects === 'boolean' ? saved.effects : defaults.effects,
      musicVolume: level(saved.musicVolume, defaults.musicVolume),
      ambientVolume: level(saved.ambientVolume, defaults.ambientVolume),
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
const moodLabels: Record<MusicMood, string> = {
  peace: '太平清音',
  tension: '风云渐起',
  war: '金戈战鼓',
  crisis: '危局忧弦',
  victory: '山河一统',
};

let unlocked = false,
  nativePaused = false,
  pageAway = false,
  scoreFailed = false,
  currentMood: MusicMood = 'peace',
  targetMood: MusicMood = 'peace',
  lastMoodSwitchAt = 0,
  seasonIndex = 0,
  stemStep = 0;

let synthCtx: AudioContext | null = null;
let ambientGain: GainNode | null = null;
let ambientFilter: BiquadFilterNode | null = null;
let ambientSource: AudioBufferSourceNode | null = null;
let ambientBuffer: AudioBuffer | null = null;
let stemTimer = 0;
const musicVoices = new Set<OscillatorNode>();
const effectVoices = new Set<OscillatorNode>();
const lastCueTime = new Map<Cue, number>();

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
    if (status) status.textContent = '本地配乐读取失败，已启用纯合成音景。';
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

function ensureAudioContext(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!synthCtx) synthCtx = new AudioCtx();
    if (synthCtx.state === 'suspended') void synthCtx.resume().catch(() => {});
    return synthCtx;
  } catch {
    return null;
  }
}

function ensureAmbientGraph() {
  if (ambientSource) return;
  const ctx = ensureAudioContext();
  if (!ctx) return;
  try {
    if (!ambientBuffer) {
      ambientBuffer = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
      const data = ambientBuffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < data.length; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.03 * white) / 1.03;
        data[i] = last * 1.8;
      }
    }
    const src = ctx.createBufferSource();
    src.buffer = ambientBuffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 480;
    filter.Q.value = 0.7;

    const gain = ctx.createGain();
    gain.gain.value = 0.0001;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
    ambientFilter = filter;
    ambientGain = gain;
    ambientSource = src;
  } catch {}
}

function syncAmbient() {
  if (!active() || !prefs.ambient || prefs.ambientVolume <= 0) {
    if (ambientSource) {
      ambientSource.stop();
      ambientSource.disconnect();
      ambientFilter?.disconnect();
      ambientGain?.disconnect();
      ambientSource = ambientFilter = ambientGain = null;
    }
    return;
  }
  ensureAmbientGraph();
  if (!synthCtx || !ambientGain || !ambientFilter) return;
  const now = synthCtx.currentTime;
  const cutoffBySeason = [520, 620, 440, 340];
  ambientFilter.frequency.setTargetAtTime(cutoffBySeason[seasonIndex % 4] ?? 480, now, 0.8);
  const target = (prefs.ambientVolume / 100) * 0.09;
  ambientGain.gain.setTargetAtTime(target, now, 0.5);
}

function playStemPhrase() {
  if (!active() || !prefs.music || prefs.musicVolume <= 0) return;
  const ctx = ensureAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const master = (prefs.musicVolume / 100) * 0.085;
  if (master <= 0.002) return;

  const note = (freq: number, start: number, dur: number, type: OscillatorType, level: number) => {
    if (musicVoices.size + effectVoices.size >= 12) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + start);
    g.gain.setValueAtTime(0.0001, now + start);
    g.gain.linearRampToValueAtTime(master * level, now + start + Math.min(0.18, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now + start);
    osc.stop(now + start + dur + 0.04);
    trackVoice(osc, musicVoices);
  };

  // D pentatonic frequencies: D3=146.83, A3=220, D4=293.66, E4=329.63, F#4=369.99, A4=440, B4=493.88, D5=587.33
  const step = stemStep++ % 8;
  if (currentMood === 'war') {
    // Taiko war drum pulse + tense low fifth ostinato
    const drum = ctx.createOscillator();
    const dg = ctx.createGain();
    drum.type = 'sine';
    drum.frequency.setValueAtTime(step % 2 === 0 ? 105 : 88, now);
    drum.frequency.exponentialRampToValueAtTime(48, now + 0.22);
    dg.gain.setValueAtTime(0.0001, now);
    dg.gain.linearRampToValueAtTime(master * 1.4, now + 0.012);
    dg.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
    drum.connect(dg);
    dg.connect(ctx.destination);
    drum.start(now);
    drum.stop(now + 0.36);
    trackVoice(drum, musicVoices);
    if (step % 2 === 0) note(146.83, 0.02, 0.7, 'triangle', 0.65);
    if (step % 4 === 2) note(220, 0.4, 0.55, 'triangle', 0.5);
  } else if (currentMood === 'tension') {
    if (step % 2 === 0) note(146.83, 0, 1.45, 'sine', 0.55);
    if (step === 1 || step === 5) note(440, 0.2, 0.9, 'sine', 0.35);
    if (step === 3) note(369.99, 0.15, 0.85, 'triangle', 0.32);
  } else if (currentMood === 'crisis') {
    note(step % 2 === 0 ? 146.83 : 164.81, 0, 1.5, 'sine', 0.52);
    if (step % 3 === 0) note(293.66, 0.3, 1.1, 'sine', 0.34);
  } else if (currentMood === 'victory') {
    const chord = [293.66, 440, 587.33, 739.99];
    note(chord[step % chord.length], 0, 1.2, 'triangle', 0.45);
    if (step % 2 === 0) note(146.83, 0, 1.5, 'sine', 0.5);
  } else if (step % 4 === 0) {
    // Gentle peaceful sparkle
    const notes = [587.33, 440, 369.99, 493.88];
    note(notes[(step >> 2) % notes.length], 0.1, 1.0, 'sine', 0.26);
  }
}

function trackVoice(osc: OscillatorNode, voices: Set<OscillatorNode>) {
  voices.add(osc);
  osc.onended = () => voices.delete(osc);
}

function stopVoices(voices: Set<OscillatorNode>) {
  for (const osc of voices) {
    osc.disconnect();
    osc.stop();
  }
  voices.clear();
}

function stopEffects() {
  for (const audio of effects.values()) {
    audio.pause();
    if (audio.readyState !== 0) audio.currentTime = 0;
  }
}

function sync() {
  const baseVol = prefs.musicVolume / 100;
  const moodMult =
    currentMood === 'war'
      ? 1.12
      : currentMood === 'victory'
        ? 1.08
        : currentMood === 'crisis'
          ? 0.82
          : currentMood === 'tension'
            ? 0.95
            : 1;
  music.volume = Math.max(0, Math.min(1, baseVol * moodMult));
  if (!active() || !prefs.music || !prefs.musicVolume) {
    music.pause();
    stopVoices(musicVoices);
    if (stemTimer) {
      clearInterval(stemTimer);
      stemTimer = 0;
    }
  } else {
    if (music.src && music.paused) {
      void music.play().catch((error: DOMException) => {
        if (error.name === 'NotSupportedError') {
          const e = document.getElementById('audio-status');
          if (e) e.textContent = '当前系统媒体组件无法播放配乐。';
        }
      });
    }
    if (!stemTimer) {
      stemTimer = window.setInterval(() => {
        if (currentMood !== targetMood && Date.now() - lastMoodSwitchAt >= 1800) {
          currentMood = targetMood;
          lastMoodSwitchAt = Date.now();
          updateAudioStatus();
          sync();
        }
        playStemPhrase();
      }, 1500);
    }
  }
  syncAmbient();
  for (const effect of effects.values()) effect.volume = prefs.effectsVolume / 100;
  if (!active() || !prefs.effects || !prefs.effectsVolume) {
    stopEffects();
    stopVoices(effectVoices);
  }
  updateAudioStatus();
}

function updateAudioStatus() {
  const status = document.getElementById('audio-status');
  if (!status) return;
  status.textContent =
    (scoreFailed ? '合成音景运行中（主曲文件未载入）' : '原创配乐《山河入卷》与动态战政音景') +
    ` · 当前心境：${moodLabels[currentMood]}`;
}

function unlock(e: Event) {
  if (!e.isTrusted) return;
  unlocked = true;
  ensureAudioContext();
  sync();
}

function playSynthCue(cue: Cue) {
  try {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const vol = Math.max(0.03, (prefs.effectsVolume / 100) * 0.22);
    const tone = (freq: number, start: number, dur: number, type: OscillatorType, gain = 1, slideTo?: number) => {
      if (musicVoices.size + effectVoices.size >= 14) return;
      const osc = ctx.createOscillator(),
        g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + start);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + start + dur);
      g.gain.setValueAtTime(0.0001, now + start);
      g.gain.linearRampToValueAtTime(vol * gain, now + start + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.02);
      trackVoice(osc, effectVoices);
    };

    switch (cue) {
      case 'page':
        tone(340, 0, 0.06, 'sine', 0.38, 440);
        break;
      case 'scroll':
        tone(280, 0, 0.08, 'triangle', 0.34, 360);
        tone(420, 0.04, 0.06, 'sine', 0.25, 500);
        break;
      case 'panel':
        tone(460, 0, 0.045, 'triangle', 0.35, 380);
        break;
      case 'seal':
        tone(330, 0, 0.08, 'triangle', 0.52, 260);
        tone(495, 0.04, 0.11, 'sine', 0.42);
        break;
      case 'spring':
        tone(440, 0, 0.14, 'sine', 0.45);
        tone(587.33, 0.08, 0.18, 'sine', 0.42);
        break;
      case 'summer':
        tone(523.25, 0, 0.14, 'triangle', 0.46);
        tone(659.25, 0.08, 0.18, 'sine', 0.45);
        break;
      case 'autumn':
        tone(392, 0, 0.16, 'sine', 0.44);
        tone(440, 0.09, 0.2, 'sine', 0.4);
        break;
      case 'winter':
        tone(293.66, 0, 0.18, 'sine', 0.42);
        tone(329.63, 0.1, 0.22, 'sine', 0.36);
        break;
      case 'select':
        tone(520, 0, 0.055, 'triangle', 0.45, 420);
        break;
      case 'march':
        tone(140, 0, 0.09, 'triangle', 0.55, 95);
        tone(132, 0.11, 0.09, 'triangle', 0.48, 88);
        break;
      case 'cavalry':
        tone(165, 0, 0.065, 'triangle', 0.58, 115);
        tone(175, 0.08, 0.065, 'triangle', 0.56, 120);
        tone(190, 0.16, 0.08, 'triangle', 0.6, 125);
        break;
      case 'siege':
        tone(105, 0, 0.2, 'sawtooth', 0.7, 68);
        tone(140, 0.09, 0.16, 'square', 0.42, 85);
        break;
      case 'retreat':
        tone(392, 0, 0.14, 'triangle', 0.58, 293.66);
        tone(293.66, 0.12, 0.2, 'sine', 0.5, 220);
        break;
      case 'war':
        tone(110, 0, 0.28, 'sawtooth', 0.9, 82);
        tone(220, 0.06, 0.34, 'triangle', 0.85);
        tone(330, 0.14, 0.32, 'triangle', 0.7);
        break;
      case 'battle':
        tone(145, 0, 0.16, 'square', 0.6, 72);
        tone(520, 0.03, 0.12, 'sawtooth', 0.36, 280);
        break;
      case 'capture':
        tone(293.66, 0, 0.14, 'triangle', 0.8);
        tone(440, 0.08, 0.18, 'triangle', 0.85);
        tone(587.33, 0.16, 0.28, 'sine', 0.9);
        break;
      case 'victory':
      case 'ambition':
        tone(293.66, 0, 0.16, 'triangle', 0.8);
        tone(369.99, 0.09, 0.16, 'triangle', 0.8);
        tone(440, 0.18, 0.2, 'triangle', 0.85);
        tone(587.33, 0.28, 0.42, 'sine', 0.95);
        break;
      case 'ending':
        tone(196, 0, 0.35, 'triangle', 0.82);
        tone(293.66, 0.1, 0.4, 'sine', 0.75);
        tone(440, 0.22, 0.48, 'sine', 0.8);
        break;
      case 'stage_up':
        tone(329.63, 0, 0.14, 'triangle', 0.75);
        tone(440, 0.09, 0.18, 'triangle', 0.8);
        tone(659.25, 0.18, 0.32, 'sine', 0.88);
        break;
      case 'defeat':
      case 'disaster':
        tone(196, 0, 0.28, 'triangle', 0.8, 130);
        tone(146.83, 0.18, 0.42, 'sine', 0.75, 110);
        break;
      case 'upgrade':
        tone(392, 0, 0.16, 'triangle', 0.75);
        tone(523.25, 0.08, 0.18, 'triangle', 0.85);
        tone(659.25, 0.16, 0.28, 'sine', 0.9);
        break;
      case 'build':
        tone(240, 0, 0.08, 'triangle', 0.65, 180);
        tone(360, 0.06, 0.1, 'triangle', 0.55);
        break;
      case 'coin':
        tone(987.77, 0, 0.07, 'sine', 0.5);
        tone(1318.51, 0.05, 0.11, 'sine', 0.55);
        break;
      case 'port':
        tone(523.25, 0, 0.16, 'sine', 0.48);
        tone(783.99, 0.08, 0.22, 'sine', 0.42);
        break;
      case 'tech':
        tone(587.33, 0, 0.14, 'sine', 0.65);
        tone(880, 0.09, 0.26, 'sine', 0.7);
        break;
      case 'envoy':
        tone(659.25, 0, 0.14, 'sine', 0.6);
        tone(783.99, 0.08, 0.18, 'sine', 0.55);
        break;
      case 'peace':
        tone(392, 0, 0.18, 'sine', 0.65);
        tone(493.88, 0.08, 0.22, 'sine', 0.62);
        tone(587.33, 0.16, 0.28, 'sine', 0.65);
        break;
      case 'treaty':
      case 'alliance':
      case 'mandate':
        tone(528, 0, 0.24, 'sine', 0.75);
        tone(660, 0.07, 0.28, 'sine', 0.65);
        break;
      case 'harvest':
        tone(440, 0, 0.12, 'sine', 0.55);
        tone(554.37, 0.07, 0.16, 'sine', 0.55);
        break;
      case 'alert':
        tone(740, 0, 0.12, 'triangle', 0.7);
        tone(587.33, 0.14, 0.18, 'triangle', 0.75);
        break;
      case 'error':
        tone(210, 0, 0.13, 'triangle', 0.6, 150);
        break;
      case 'undo':
        tone(440, 0, 0.09, 'sine', 0.55, 310);
        break;
    }
  } catch {
    /* Ignore audio context limits in restricted environments. */
  }
}

export function setMusicMood(mood: MusicMood) {
  targetMood = mood;
  const now = Date.now();
  // Immediate transition for victory/war/crisis entry or after hysteresis cooldown
  if (mood === 'victory' || mood === 'war' || now - lastMoodSwitchAt >= 2200) {
    if (currentMood !== mood) {
      currentMood = mood;
      lastMoodSwitchAt = now;
      sync();
    }
  }
}

export function setWarMood(inWar: boolean) {
  setMusicMood(inWar ? 'war' : 'peace');
}

export function setSeasonContext(turn: number) {
  seasonIndex = Math.max(0, (turn - 1) % 4);
  syncAmbient();
}

export function haptic(kind: HapticKind = 'light') {
  if (!prefs.haptics || nativePaused || pageAway || document.hidden) return;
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
  const now = Date.now();
  const prev = lastCueTime.get(cue) ?? 0;
  if (now - prev < 80) return;
  lastCueTime.set(cue, now);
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
  stopEffects();
  sound.volume = prefs.effectsVolume / 100;
  void sound.play().catch(() => {
    /* Canceled by a subsequent gesture or by backgrounding. */
  });
}

export function soundSeason(turn: number) {
  setSeasonContext(turn);
  playCue(seasons[(turn - 1) % 4]);
}

export function soundControls() {
  const row = (kind: Channel, label: string) => {
    const volume =
      prefs[kind === 'music' ? 'musicVolume' : kind === 'ambient' ? 'ambientVolume' : 'effectsVolume'];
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
  const motion = getMotionMode();
  const motionRow =
    '<div class="card"><label>地图演出与动效强度<select data-motion-mode>' +
    (
      [
        ['full', '完整演出（行军路径、交锋与镜头缓动）'],
        ['fast', '快速演出（缩短时长、保留反馈）'],
        ['major', '仅重要事件（略过常规行军）'],
        ['off', '关闭动效（即时落定、无闪烁）'],
      ] as const
    )
      .map(([v, t]) => `<option value="${v}"${motion === v ? ' selected' : ''}>${t}</option>`)
      .join('') +
    '</select></label></div>';
  return (
    row('music', '配乐') +
    row('ambient', '环境声') +
    row('effects', '音效') +
    hapticRow +
    motionRow +
    '<p class="hint" id="audio-status" role="status">' +
    (scoreFailed ? '合成音景运行中（主曲文件未载入）' : '原创配乐《山河入卷》与动态战政音景') +
    ' · 当前心境：' +
    moodLabels[currentMood] +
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
  const el = e.target as HTMLInputElement | HTMLSelectElement;
  if (el.hasAttribute('data-motion-mode')) {
    const v = el.value as MotionMode;
    if (v === 'full' || v === 'fast' || v === 'major' || v === 'off') {
      setMotionMode(v);
    }
    return;
  }
  if (el instanceof HTMLInputElement && el.hasAttribute('data-haptic-switch')) {
    prefs.haptics = el.checked;
    store();
    if (prefs.haptics) haptic('light');
    return;
  }
  const kind = el.dataset.audioSwitch;
  if (kind !== 'music' && kind !== 'ambient' && kind !== 'effects') return;
  if (el instanceof HTMLInputElement) {
    prefs[kind] = el.checked;
    sync();
    store();
    if (kind === 'effects' && el.checked) playCue('seal');
  }
});
document.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement,
    kind = el.dataset.audioVolume;
  if (kind !== 'music' && kind !== 'ambient' && kind !== 'effects') return;
  const value = Math.round(el.valueAsNumber);
  if (!Number.isFinite(value)) return;
  const volKey =
    kind === 'music' ? 'musicVolume' : kind === 'ambient' ? 'ambientVolume' : 'effectsVolume';
  prefs[volKey] = Math.max(0, Math.min(100, value));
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
