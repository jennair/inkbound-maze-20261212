// Synthesized sound only: every cue is a short WebAudio tone, so the game
// ships no audio files and makes no network request.

export function createSoundKit() {
  let context = null;
  let enabled = true;

  function ensureContext() {
    if (!context) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return null;
      context = new AudioCtor();
    }
    if (context.state === "suspended") context.resume();
    return context;
  }

  function tone(freq, seconds, type = "sine", delay = 0, volume = 0.12) {
    if (!enabled) return;
    const ctx = ensureContext();
    if (!ctx) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  }

  return {
    get enabled() {
      return enabled;
    },
    toggle() {
      enabled = !enabled;
      if (enabled) tone(660, 0.09, "triangle");
      return enabled;
    },
    step() {
      tone(220, 0.05, "triangle", 0, 0.035);
    },
    bump() {
      tone(110, 0.09, "square", 0, 0.05);
    },
    key() {
      tone(880, 0.12, "triangle");
      tone(1318, 0.18, "triangle", 0.09);
    },
    portal() {
      tone(392, 0.16, "sine");
      tone(587, 0.16, "sine", 0.08);
      tone(880, 0.22, "sine", 0.16);
    },
    chisel() {
      tone(180, 0.08, "square", 0, 0.08);
      tone(90, 0.16, "square", 0.07, 0.08);
    },
    hurt() {
      tone(330, 0.14, "sawtooth", 0, 0.07);
      tone(196, 0.22, "sawtooth", 0.1, 0.07);
    },
    unlock() {
      tone(523, 0.14, "triangle");
      tone(659, 0.14, "triangle", 0.11);
      tone(784, 0.24, "triangle", 0.22);
    },
    win() {
      [523, 659, 784, 1046].forEach((freq, i) => tone(freq, 0.26, "triangle", i * 0.13, 0.13));
    },
    lose() {
      [392, 330, 262].forEach((freq, i) => tone(freq, 0.26, "triangle", i * 0.16, 0.11));
    },
  };
}
