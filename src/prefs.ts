export type MotionMode = 'full' | 'fast' | 'major' | 'off';

const motionKey = 'atlas.motion.v1';

function readMotion(): MotionMode {
  try {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(motionKey) : null;
    if (saved === 'full' || saved === 'fast' || saved === 'major' || saved === 'off') return saved;
  } catch {}
  try {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return 'off';
    }
  } catch {}
  return 'full';
}

let currentMotion: MotionMode = readMotion();

function applyMotionAttr(mode: MotionMode) {
  try {
    if (typeof document !== 'undefined') document.documentElement.dataset.motion = mode;
  } catch {}
}
applyMotionAttr(currentMotion);

export function getMotionMode(): MotionMode {
  return currentMotion;
}

export function setMotionMode(mode: MotionMode) {
  const changed = currentMotion !== mode;
  currentMotion = mode;
  applyMotionAttr(mode);
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(motionKey, mode);
  } catch {}
  if (changed && typeof document !== 'undefined') document.dispatchEvent(new Event('atlas-motion-change'));
}
