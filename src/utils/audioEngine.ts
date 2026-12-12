import {
  BuiltInRingtoneId,
  BuiltInTextSoundId,
  CustomSound,
  RepeatIntervalMin,
  RingtoneId,
  TextSoundId,
} from '../types/reminder';

export interface SoundOption<T extends string> {
  id: T;
  name: string;
  description: string;
}

export const TEXT_SOUND_OPTIONS: SoundOption<BuiltInTextSoundId>[] = [
  {
    id: 'gentle-chime',
    name: 'Gentle Chime',
    description: 'Warm ascending harmonic bell notes',
  },
  {
    id: 'digital-beep',
    name: 'Digital Beep',
    description: 'Crisp double-pulse electronic alert',
  },
  {
    id: 'crystal-bell',
    name: 'Crystal Bell',
    description: 'Bright high-clarity glassy resonance',
  },
  {
    id: 'urgent-pulse',
    name: 'Urgent Pulse',
    description: 'Energetic three-burst attention signal',
  },
  {
    id: 'soft-marimba',
    name: 'Soft Marimba',
    description: 'Percussive wooden mallet chord',
  },
];

export const RINGTONE_OPTIONS: SoundOption<BuiltInRingtoneId>[] = [
  {
    id: 'modern-marimba',
    name: 'Modern Marimba Ring',
    description: 'Bright rhythmic smartphone melody',
  },
  {
    id: 'classic-phone',
    name: 'Classic Phone',
    description: 'Traditional dual-tone warble ring',
  },
  {
    id: 'digital-ring',
    name: 'Digital Ring',
    description: 'Sharp polyphonic chirp cadence',
  },
  {
    id: 'warm-horizon',
    name: 'Warm Horizon',
    description: 'Smooth melodic harmonic chime ring',
  },
];

export const REPEAT_INTERVAL_OPTIONS: {
  value: RepeatIntervalMin;
  label: string;
  shortLabel: string;
}[] = [
  { value: 0, label: 'Off (alert once)', shortLabel: 'No repeat' },
  { value: 1, label: 'Every 1 min', shortLabel: 'Every 1m' },
  { value: 2, label: 'Every 2 mins', shortLabel: 'Every 2m' },
  { value: 3, label: 'Every 3 mins', shortLabel: 'Every 3m' },
  { value: 5, label: 'Every 5 mins', shortLabel: 'Every 5m' },
  { value: 10, label: 'Every 10 mins', shortLabel: 'Every 10m' },
];

export function getTextSoundName(
  id?: TextSoundId,
  customSounds: CustomSound[] = []
): string {
  if (id && id.startsWith('custom_')) {
    const found = customSounds.find((s) => s.id === id);
    if (found) return found.name;
    return 'Custom Sound';
  }
  return TEXT_SOUND_OPTIONS.find((s) => s.id === id)?.name ?? 'Gentle Chime';
}

export function getRingtoneName(
  id?: RingtoneId,
  customSounds: CustomSound[] = []
): string {
  if (id && id.startsWith('custom_')) {
    const found = customSounds.find((s) => s.id === id);
    if (found) return found.name;
    return 'Custom Ringtone';
  }
  return RINGTONE_OPTIONS.find((r) => r.id === id)?.name ?? 'Modern Marimba Ring';
}

export function getRepeatShortLabel(minutes?: RepeatIntervalMin): string | null {
  if (!minutes || minutes <= 0) return null;
  return `Retry every ${minutes}m if missed`;
}

let sharedCtx: AudioContext | null = null;
let ringtoneTimerId: number | null = null;
let previewTimeoutId: number | null = null;
let activeNodes: AudioNode[] = [];
let activeCustomAudio: HTMLAudioElement | null = null;
let activeCustomAudioUrl: string | null = null;
let activeTextAudio: HTMLAudioElement | null = null;
let activeTextAudioUrl: string | null = null;
let isRinging = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedCtx) {
    sharedCtx = new AudioCtx();
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

export function unlockAudioEngine(): void {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
}

function trackNodes(...nodes: AudioNode[]): void {
  activeNodes.push(...nodes);
}

function clearActiveNodes(): void {
  activeNodes.forEach((node) => {
    try {
      if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
        (node as OscillatorNode).stop();
      }
      node.disconnect();
    } catch {
      // Ignore already stopped nodes
    }
  });
  activeNodes = [];
}

function stopCustomRingtoneAudio(): void {
  if (activeCustomAudio) {
    try {
      activeCustomAudio.pause();
      activeCustomAudio.currentTime = 0;
    } catch {
      // Ignore
    }
    activeCustomAudio = null;
  }
  if (activeCustomAudioUrl) {
    URL.revokeObjectURL(activeCustomAudioUrl);
    activeCustomAudioUrl = null;
  }
}

export function stopTextSoundPreview(): void {
  if (activeTextAudio) {
    try {
      activeTextAudio.pause();
      activeTextAudio.currentTime = 0;
    } catch {
      // Ignore
    }
    activeTextAudio = null;
  }
  if (activeTextAudioUrl) {
    URL.revokeObjectURL(activeTextAudioUrl);
    activeTextAudioUrl = null;
  }
}

/**
 * Plays either a custom IndexedDB audio blob or one of the 5 built-in Web Audio API text sounds.
 */
export function playTextSound(
  soundId: TextSoundId = 'gentle-chime',
  customSounds: CustomSound[] = [],
  onFinish?: () => void
): void {
  stopTextSoundPreview();

  if (soundId.startsWith('custom_')) {
    const custom = customSounds.find((s) => s.id === soundId);
    if (custom?.blob) {
      const url = URL.createObjectURL(custom.blob);
      const audio = new Audio(url);
      activeTextAudio = audio;
      activeTextAudioUrl = url;

      const cleanup = () => {
        if (activeTextAudio === audio) {
          stopTextSoundPreview();
        }
        onFinish?.();
      };

      audio.onended = cleanup;
      audio.onerror = cleanup;
      audio.play().catch(cleanup);
      return;
    }
  }

  const ctx = getAudioContext();
  if (!ctx) {
    onFinish?.();
    return;
  }

  const now = ctx.currentTime;
  const builtInId: BuiltInTextSoundId =
    soundId.startsWith('custom_') ? 'gentle-chime' : (soundId as BuiltInTextSoundId);

  switch (builtInId) {
    case 'gentle-chime': {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const start = now + idx * 0.13;
        const osc = ctx.createOscillator();
        const harmonic = ctx.createOscillator();
        const gain = ctx.createGain();
        const hGain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        harmonic.type = 'triangle';
        harmonic.frequency.setValueAtTime(freq * 2, start);

        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.16, start + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.8);

        hGain.gain.setValueAtTime(0.0001, start);
        hGain.gain.linearRampToValueAtTime(0.035, start + 0.02);
        hGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.4);

        osc.connect(gain);
        harmonic.connect(hGain);
        hGain.connect(gain);
        gain.connect(ctx.destination);

        osc.start(start);
        harmonic.start(start);
        osc.stop(start + 0.85);
        harmonic.stop(start + 0.45);
      });
      break;
    }

    case 'digital-beep': {
      const pulses = [
        { offset: 0.0, freq: 1318.5, dur: 0.09 },
        { offset: 0.12, freq: 1567.98, dur: 0.09 },
        { offset: 0.34, freq: 1318.5, dur: 0.09 },
        { offset: 0.46, freq: 1567.98, dur: 0.14 },
      ];
      pulses.forEach(({ offset, freq, dur }) => {
        const start = now + offset;
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'square';
        osc.frequency.setValueAtTime(freq, start);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(2800, start);

        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.11, start + 0.008);
        gain.gain.setValueAtTime(0.11, start + dur - 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);

        osc.start(start);
        osc.stop(start + dur + 0.02);
      });
      break;
    }

    case 'crystal-bell': {
      const strikes = [
        { offset: 0.0, base: 1174.66 },
        { offset: 0.22, base: 1760.0 },
      ];
      strikes.forEach(({ offset, base }) => {
        const start = now + offset;
        const partials = [
          { mult: 1, amp: 0.14, decay: 1.1 },
          { mult: 2.0, amp: 0.055, decay: 0.7 },
          { mult: 2.756, amp: 0.03, decay: 0.45 },
        ];
        partials.forEach(({ mult, amp, decay }) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(base * mult, start);

          gain.gain.setValueAtTime(0.0001, start);
          gain.gain.linearRampToValueAtTime(amp, start + 0.006);
          gain.gain.exponentialRampToValueAtTime(0.0001, start + decay);

          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(start);
          osc.stop(start + decay + 0.04);
        });
      });
      break;
    }

    case 'urgent-pulse': {
      const bursts = [
        { offset: 0.0, freq: 740, dur: 0.13 },
        { offset: 0.16, freq: 880, dur: 0.13 },
        { offset: 0.32, freq: 1108.73, dur: 0.18 },
        { offset: 0.58, freq: 740, dur: 0.13 },
        { offset: 0.74, freq: 880, dur: 0.13 },
        { offset: 0.9, freq: 1108.73, dur: 0.24 },
      ];
      bursts.forEach(({ offset, freq, dur }) => {
        const start = now + offset;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, start);

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(2200, start);

        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.12, start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + dur + 0.02);
      });
      break;
    }

    case 'soft-marimba': {
      const notes = [349.23, 440.0, 523.25, 698.46, 880.0];
      notes.forEach((freq, idx) => {
        const start = now + idx * 0.085;
        const body = ctx.createOscillator();
        const mallet = ctx.createOscillator();
        const gain = ctx.createGain();
        const mGain = ctx.createGain();

        body.type = 'sine';
        body.frequency.setValueAtTime(freq, start);

        mallet.type = 'triangle';
        mallet.frequency.setValueAtTime(freq * 4, start);

        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.22, start + 0.007);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.34);

        mGain.gain.setValueAtTime(0.0001, start);
        mGain.gain.linearRampToValueAtTime(0.06, start + 0.003);
        mGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.045);

        body.connect(gain);
        mallet.connect(mGain);
        mGain.connect(gain);
        gain.connect(ctx.destination);

        body.start(start);
        mallet.start(start);
        body.stop(start + 0.38);
        mallet.stop(start + 0.06);
      });
      break;
    }
  }

  if (onFinish) {
    window.setTimeout(onFinish, 950);
  }
}

function playBuiltInRingtoneCycle(ctx: AudioContext, ringtoneId: BuiltInRingtoneId): number {
  const now = ctx.currentTime;

  switch (ringtoneId) {
    case 'classic-phone': {
      const dur = 1.6;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const masterGain = ctx.createGain();

      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(440, now);
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(480, now);

      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(20, now);
      lfoGain.gain.setValueAtTime(0.075, now);

      masterGain.gain.setValueAtTime(0.0001, now);
      masterGain.gain.linearRampToValueAtTime(0.14, now + 0.03);
      masterGain.gain.setValueAtTime(0.14, now + dur - 0.05);
      masterGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      lfo.connect(lfoGain);
      lfoGain.connect(masterGain.gain);

      osc1.connect(masterGain);
      osc2.connect(masterGain);
      masterGain.connect(ctx.destination);

      osc1.start(now);
      osc2.start(now);
      lfo.start(now);
      osc1.stop(now + dur + 0.03);
      osc2.stop(now + dur + 0.03);
      lfo.stop(now + dur + 0.03);

      trackNodes(osc1, osc2, lfo, lfoGain, masterGain);
      return 2600;
    }

    case 'digital-ring': {
      const notes = [
        { freq: 1046.5, offset: 0.0, dur: 0.08 },
        { freq: 1318.5, offset: 0.09, dur: 0.08 },
        { freq: 1567.98, offset: 0.18, dur: 0.09 },
        { freq: 1046.5, offset: 0.32, dur: 0.08 },
        { freq: 1318.5, offset: 0.41, dur: 0.08 },
        { freq: 1567.98, offset: 0.5, dur: 0.14 },
        { freq: 1318.5, offset: 0.78, dur: 0.08 },
        { freq: 1567.98, offset: 0.87, dur: 0.18 },
      ];
      notes.forEach(({ freq, offset, dur }) => {
        const start = now + offset;
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'square';
        osc.frequency.setValueAtTime(freq, start);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(3200, start);

        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.11, start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);

        osc.start(start);
        osc.stop(start + dur + 0.02);
        trackNodes(osc, filter, gain);
      });
      return 2100;
    }

    case 'warm-horizon': {
      const pattern = [
        { freq: 587.33, offset: 0.0, dur: 0.22 },
        { freq: 739.99, offset: 0.18, dur: 0.22 },
        { freq: 880.0, offset: 0.36, dur: 0.26 },
        { freq: 1174.66, offset: 0.56, dur: 0.42 },
        { freq: 880.0, offset: 1.04, dur: 0.2 },
        { freq: 1174.66, offset: 1.24, dur: 0.44 },
      ];
      pattern.forEach(({ freq, offset, dur }) => {
        const start = now + offset;
        const osc = ctx.createOscillator();
        const overtone = ctx.createOscillator();
        const gain = ctx.createGain();
        const oGain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        overtone.type = 'sine';
        overtone.frequency.setValueAtTime(freq * 2, start);

        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.18, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

        oGain.gain.setValueAtTime(0.0001, start);
        oGain.gain.linearRampToValueAtTime(0.04, start + 0.015);
        oGain.gain.exponentialRampToValueAtTime(0.0001, start + dur * 0.7);

        osc.connect(gain);
        overtone.connect(oGain);
        oGain.connect(gain);
        gain.connect(ctx.destination);

        osc.start(start);
        overtone.start(start);
        osc.stop(start + dur + 0.04);
        overtone.stop(start + dur + 0.04);
        trackNodes(osc, overtone, gain, oGain);
      });
      return 2500;
    }

    case 'modern-marimba':
    default: {
      const melody = [
        { freq: 659.25, offset: 0.0, dur: 0.22 },
        { freq: 783.99, offset: 0.14, dur: 0.22 },
        { freq: 987.77, offset: 0.28, dur: 0.22 },
        { freq: 1318.51, offset: 0.42, dur: 0.28 },
        { freq: 987.77, offset: 0.6, dur: 0.22 },
        { freq: 1174.66, offset: 0.74, dur: 0.22 },
        { freq: 987.77, offset: 0.96, dur: 0.22 },
        { freq: 783.99, offset: 1.1, dur: 0.28 },
      ];
      melody.forEach(({ freq, offset, dur }) => {
        const start = now + offset;
        const body = ctx.createOscillator();
        const mallet = ctx.createOscillator();
        const gain = ctx.createGain();
        const mGain = ctx.createGain();

        body.type = 'sine';
        body.frequency.setValueAtTime(freq, start);
        mallet.type = 'triangle';
        mallet.frequency.setValueAtTime(freq * 4, start);

        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.22, start + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

        mGain.gain.setValueAtTime(0.0001, start);
        mGain.gain.linearRampToValueAtTime(0.06, start + 0.004);
        mGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.04);

        body.connect(gain);
        mallet.connect(mGain);
        mGain.connect(gain);
        gain.connect(ctx.destination);

        body.start(start);
        mallet.start(start);
        body.stop(start + dur + 0.03);
        mallet.stop(start + 0.05);
        trackNodes(body, mallet, gain, mGain);
      });
      return 2250;
    }
  }
}

export function startRingtone(
  ringtoneId: RingtoneId = 'modern-marimba',
  customSounds: CustomSound[] = []
): void {
  stopRingtone();

  if (ringtoneId.startsWith('custom_')) {
    const custom = customSounds.find((s) => s.id === ringtoneId);
    if (custom?.blob) {
      isRinging = true;
      const url = URL.createObjectURL(custom.blob);
      const audio = new Audio(url);
      audio.loop = true;
      activeCustomAudio = audio;
      activeCustomAudioUrl = url;
      audio.play().catch(() => {
        // Fallback silently if autoplay restricted
      });
      return;
    }
  }

  const ctx = getAudioContext();
  if (!ctx) return;

  const builtInId: BuiltInRingtoneId =
    ringtoneId.startsWith('custom_')
      ? 'modern-marimba'
      : (ringtoneId as BuiltInRingtoneId);

  isRinging = true;
  const intervalMs = playBuiltInRingtoneCycle(ctx, builtInId);

  ringtoneTimerId = window.setInterval(() => {
    if (!isRinging) return;
    const currentCtx = getAudioContext();
    if (currentCtx) {
      activeNodes = [];
      playBuiltInRingtoneCycle(currentCtx, builtInId);
    }
  }, intervalMs);
}

export function previewRingtone(
  ringtoneId: RingtoneId,
  customSounds: CustomSound[] = [],
  onFinish?: () => void
): void {
  stopRingtone();

  if (ringtoneId.startsWith('custom_')) {
    const custom = customSounds.find((s) => s.id === ringtoneId);
    if (custom?.blob) {
      const url = URL.createObjectURL(custom.blob);
      const audio = new Audio(url);
      activeCustomAudio = audio;
      activeCustomAudioUrl = url;

      const finish = () => {
        if (activeCustomAudio === audio) {
          stopRingtone();
        }
        onFinish?.();
      };

      audio.onended = finish;
      audio.onerror = finish;
      audio.play().catch(finish);
      // Cap custom ringtone preview at 6 seconds
      previewTimeoutId = window.setTimeout(finish, 6000);
      return;
    }
  }

  const ctx = getAudioContext();
  if (!ctx) {
    onFinish?.();
    return;
  }

  const builtInId: BuiltInRingtoneId =
    ringtoneId.startsWith('custom_')
      ? 'modern-marimba'
      : (ringtoneId as BuiltInRingtoneId);

  const cycleMs = playBuiltInRingtoneCycle(ctx, builtInId);
  previewTimeoutId = window.setTimeout(() => {
    previewTimeoutId = null;
    onFinish?.();
  }, Math.min(cycleMs - 200, 1900));
}

export function stopRingtone(): void {
  isRinging = false;
  if (ringtoneTimerId !== null) {
    window.clearInterval(ringtoneTimerId);
    ringtoneTimerId = null;
  }
  if (previewTimeoutId !== null) {
    window.clearTimeout(previewTimeoutId);
    previewTimeoutId = null;
  }
  stopCustomRingtoneAudio();
  clearActiveNodes();
}

export type NotificationStatus = 'granted' | 'denied' | 'default' | 'unsupported';

export function getNotificationStatus(): NotificationStatus {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationStatus> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return Notification.permission;
  }
}

export function showBrowserNotification(title: string, body: string): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }
  try {
    new Notification(title, {
      body,
      silent: true,
    });
    return true;
  } catch {
    return false;
  }
}
