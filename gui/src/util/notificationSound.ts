let audioContext: AudioContext | null = null;
let unlockListenersInstalled = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") {
    return null;
  }
  const AudioContextClass =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioContextClass) {
    return null;
  }
  if (!audioContext || audioContext.state === "closed") {
    audioContext = new AudioContextClass();
  }
  return audioContext;
}

function resumeAudioContext(context: AudioContext): Promise<void> {
  if (context.state === "running") {
    return Promise.resolve();
  }
  try {
    return context
      .resume()
      .then(() => undefined)
      .catch(() => undefined);
  } catch {
    return Promise.resolve();
  }
}

function installUnlockListeners() {
  if (
    unlockListenersInstalled ||
    typeof window === "undefined" ||
    typeof window.addEventListener !== "function"
  ) {
    return;
  }
  unlockListenersInstalled = true;

  const unlock = () => {
    const context = getAudioContext();
    if (context && context.state !== "running") {
      void resumeAudioContext(context);
    }
  };

  // Browsers and webviews only allow audio after a user gesture. Creating or
  // resuming the context inside the first gesture makes later sounds reliable.
  window.addEventListener("pointerdown", unlock, {
    capture: true,
    passive: true,
  });
  window.addEventListener("keydown", unlock, { capture: true });
}

installUnlockListeners();

interface SoundNote {
  frequency: number;
  start: number;
  duration: number;
  volume?: number;
}

function scheduleNotes(context: AudioContext, notes: SoundNote[]) {
  // Small lookahead gives the audio output time to start after idle or resume.
  const now = context.currentTime + 0.02;
  for (const note of notes) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = note.frequency;
    gain.gain.setValueAtTime(0.0001, now + note.start);
    gain.gain.exponentialRampToValueAtTime(
      note.volume ?? 0.15,
      now + note.start + 0.01,
    );
    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      now + note.start + note.duration,
    );
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(now + note.start);
    oscillator.stop(now + note.start + note.duration + 0.02);
  }
}

function playNotes(enabled: boolean, notes: SoundNote[]) {
  if (!enabled) {
    return;
  }
  try {
    const context = getAudioContext();
    if (!context) {
      return;
    }
    if (context.state !== "running") {
      // Ask the context to resume, but do not wait for it. In a webview
      // resume() can stay pending outside a user gesture, and waiting would
      // drop the sound. Notes scheduled while suspended play on resume.
      void resumeAudioContext(context);
    }
    scheduleNotes(context, notes);
  } catch {
    // Sound is optional; ignore playback failures
  }
}

/**
 * Play a soft short tick when a tool call runs without asking for permission.
 */
export function playToolCallSound(enabled: boolean = true) {
  playNotes(enabled, [
    { frequency: 740, start: 0, duration: 0.1, volume: 0.15 },
    { frequency: 990, start: 0.08, duration: 0.12, volume: 0.15 },
  ]);
}

/**
 * Play a short descending chime when a tool call starts or needs user approval.
 * Does nothing when audio is not available.
 */
export function playApprovalSound(enabled: boolean = true) {
  playNotes(enabled, [
    { frequency: 880, start: 0, duration: 0.12 },
    { frequency: 660, start: 0.14, duration: 0.16 },
  ]);
}

/**
 * Play a short ascending chime when a chat turn finishes.
 */
export function playCompletionSound(enabled: boolean = true) {
  playNotes(enabled, [
    { frequency: 660, start: 0, duration: 0.1 },
    { frequency: 880, start: 0.12, duration: 0.1 },
    { frequency: 1174.66, start: 0.24, duration: 0.2 },
  ]);
}

/**
 * Play a short low tone when a tool call request is cancelled by the user.
 */
export function playCancelSound(enabled: boolean = true) {
  playNotes(enabled, [
    { frequency: 330, start: 0, duration: 0.14 },
    { frequency: 220, start: 0.16, duration: 0.24 },
  ]);
}
