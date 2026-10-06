/**
 * Security alarm — Web Audio API, generated locally (no external/copyrighted audio).
 *
 * Severity-aware patterns (mandatory requirement):
 *   LOW      → no alarm (silent)
 *   MEDIUM   → a single short warning beep
 *   HIGH     → a distinct repeated warning pattern (3 rising pairs)
 *   CRITICAL → a strong repeated alarm pattern (5 urgent siren-like bursts)
 *
 * Autoplay rules: an AudioContext may start suspended. We resume it if possible
 * (allowed after any prior user gesture in the tab) and the caller can arm the
 * context on the first user interaction so later events can sound immediately.
 * `getAudioPrimeState()` reports honestly whether audio can currently play —
 * callers must NEVER claim the alarm sounded when the browser blocked it.
 *
 * Deduplication is the caller's responsibility: pass the notification/event id
 * you have already alerted for; this module also guards against double-play of
 * the same key within this page session.
 */

export type AlarmSeverity = 'low' | 'medium' | 'high' | 'critical';

export type AudioPrimeState = 'primed' | 'requires-interaction' | 'unsupported';

let ctx: AudioContext | null = null;
let lastAlertedKey: string | null = null;
let userGestureSeen = false;

const PLAYED_ALARMS_KEY = 'sentrixai-played-security-alarms';

function hasPlayedAlarm(key: string): boolean {
  try {
    const stored = JSON.parse(localStorage.getItem(PLAYED_ALARMS_KEY) ?? '[]') as string[];
    return stored.includes(key);
  } catch {
    return false;
  }
}

function recordPlayedAlarm(key: string): void {
  try {
    const stored = JSON.parse(localStorage.getItem(PLAYED_ALARMS_KEY) ?? '[]') as string[];
    if (!stored.includes(key)) localStorage.setItem(PLAYED_ALARMS_KEY, JSON.stringify([...stored, key]));
  } catch {
    // The in-memory alarm key still prevents duplicate playback this session.
  }
}

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
    }
    return ctx;
  } catch {
    return null;
  }
}

/** Honest report of whether audio playback can currently work. */
export function getAudioPrimeState(): AudioPrimeState {
  if (typeof window === 'undefined') return 'unsupported';
  const c = getCtx();
  if (!c) return 'unsupported';
  if (c.state === 'running') return 'primed';
  // A prior gesture makes resume possible on the next play attempt.
  return userGestureSeen ? 'primed' : 'requires-interaction';
}

/** Call once from any real user gesture (click/keydown) to unlock audio on Safari. */
export function primeSecurityAlarm(): void {
  userGestureSeen = true;
  const c = getCtx();
  if (c && c.state === 'suspended') void c.resume();
}

interface ToneSpec {
  freq: number;
  start: number;
  end: number;
  type?: OscillatorType;
  gain?: number;
}

function scheduleTones(c: AudioContext, tones: ToneSpec[], masterLevel: number, totalDuration: number): boolean {
  const t0 = c.currentTime;
  const master = c.createGain();
  master.connect(c.destination);
  master.gain.setValueAtTime(0.0001, t0);
  master.gain.exponentialRampToValueAtTime(masterLevel, t0 + 0.02);
  master.gain.exponentialRampToValueAtTime(0.0001, t0 + totalDuration);

  for (const { freq, start, end, type = 'sine', gain = 1 } of tones) {
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0 + start);
    g.gain.setValueAtTime(gain, t0 + start);
    g.gain.setValueAtTime(gain, t0 + end - 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + end);
    osc.connect(g);
    g.connect(master);
    osc.start(t0 + start);
    osc.stop(t0 + end);
  }
  return true;
}

/**
 * Plays the severity-appropriate alarm unless this exact key (e.g. "notif-42")
 * was already alerted in this page session. Returns true when a sound was
 * actually played, false when it was skipped, silenced, or blocked.
 */
export function playSecurityAlarm(dedupeKey?: string, severity: AlarmSeverity = 'medium'): boolean {
  if (severity === 'low') return false; // LOW events never sound an alarm
  if (dedupeKey && dedupeKey === lastAlertedKey) return false;

  const c = getCtx();
  if (!c) return false;
  if (c.state === 'suspended') void c.resume();
  if (c.state !== 'running' && !userGestureSeen) return false; // honest: blocked

  try {
    if (severity === 'medium') {
      // Single short warning beep (~0.35s)
      const played = scheduleTones(
        c,
        [{ freq: 880, start: 0, end: 0.3 }],
        0.45,
        0.4,
      );
      if (played && dedupeKey) lastAlertedKey = dedupeKey;
      return played;
    }

    if (severity === 'high') {
      // Distinct repeated warning: 3 rising two-tone pairs (~1.8s), then silence.
      const tones: ToneSpec[] = [];
      for (let i = 0; i < 3; i += 1) {
        const base = i * 0.55;
        tones.push({ freq: 740, start: base, end: base + 0.18, type: 'square', gain: 0.5 });
        tones.push({ freq: 988, start: base + 0.22, end: base + 0.42, type: 'square', gain: 0.5 });
      }
      const played = scheduleTones(c, tones, 0.5, 2.0);
      if (played && dedupeKey) lastAlertedKey = dedupeKey;
      return played;
    }

    // CRITICAL: strong repeated alarm — 5 urgent bursts (~2.8s), then silence.
    const tones: ToneSpec[] = [];
    for (let i = 0; i < 5; i += 1) {
      const base = i * 0.5;
      tones.push({ freq: 660, start: base, end: base + 0.16, type: 'sawtooth', gain: 0.6 });
      tones.push({ freq: 990, start: base + 0.18, end: base + 0.34, type: 'sawtooth', gain: 0.6 });
    }
    const played = scheduleTones(c, tones, 0.55, 3.0);
    if (played && dedupeKey) lastAlertedKey = dedupeKey;
    return played;
  } catch {
    return false;
  }
}

/** Maps a notification severity to the alarm pattern severity. */
export function severityToAlarm(severity: string | undefined | null): AlarmSeverity {
  switch ((severity ?? '').toLowerCase()) {
    case 'critical':
      return 'critical';
    case 'warning':
      return 'medium';
    case 'high':
      return 'high';
    default:
      return 'low';
  }
}

/** Plays a persisted notification's alarm at most once across page reloads. */
export function playNotificationAlarmOnce(notificationId: number, severity: AlarmSeverity): boolean {
  const key = `notification-${notificationId}`;
  if (hasPlayedAlarm(key)) return false;
  const played = playSecurityAlarm(key, severity);
  if (played) recordPlayedAlarm(key);
  return played;
}

/** True only when this notification already produced audible playback. */
export function hasNotificationAlarmPlayed(notificationId: number): boolean {
  return hasPlayedAlarm(`notification-${notificationId}`);
}
