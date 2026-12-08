// Tiny WebAudio sound effects, synthesised, no audio files. Everything is guarded: if the
// browser has no AudioContext (or the user never interacted), the game stays silent.

export function createAudio() {
  let ctx = null;
  let cheerNoise = null;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      return ctx;
    } catch {
      return null;
    }
  }

  function tone(freq, dur, type, gain, slideTo) {
    const c = ensure();
    if (!c) return;
    try {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, c.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
      g.gain.setValueAtTime(gain, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
      osc.connect(g);
      g.connect(c.destination);
      osc.start();
      osc.stop(c.currentTime + dur);
    } catch {
      // Sound is garnish: never let it break the game.
    }
  }

  function noise(dur, gain, filterFreq) {
    const c = ensure();
    if (!c) return;
    try {
      if (!cheerNoise) {
        const len = c.sampleRate * 1.5;
        cheerNoise = c.createBuffer(1, len, c.sampleRate);
        const data = cheerNoise.getChannelData(0);
        for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      }
      const src = c.createBufferSource();
      src.buffer = cheerNoise;
      src.loop = true;
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = filterFreq;
      filter.Q.value = 0.8;
      const g = c.createGain();
      g.gain.setValueAtTime(gain, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
      src.connect(filter);
      filter.connect(g);
      g.connect(c.destination);
      src.start();
      src.stop(c.currentTime + dur);
    } catch {
      // See above.
    }
  }

  return {
    /** Call on the first user gesture so later sounds are allowed. */
    unlock() {
      const c = ensure();
      if (c && c.state === 'suspended') {
        c.resume().catch(() => {});
      }
    },
    kick() {
      tone(140, 0.09, 'sine', 0.35, 55);
      noise(0.05, 0.12, 900);
    },
    pass() {
      tone(220, 0.06, 'sine', 0.18, 130);
    },
    shoot() {
      tone(180, 0.14, 'sine', 0.3, 70);
      noise(0.12, 0.2, 1400);
    },
    tackle() {
      noise(0.08, 0.16, 500);
    },
    save() {
      tone(110, 0.12, 'sine', 0.4, 60);
      noise(0.1, 0.22, 700);
    },
    crossbar() {
      tone(1180, 0.35, 'triangle', 0.3, 900);
      tone(1560, 0.25, 'triangle', 0.18, 1200);
    },
    goal() {
      noise(1.6, 0.5, 1200);
      tone(523, 0.5, 'triangle', 0.2, 784);
      tone(659, 0.5, 'triangle', 0.16, 988);
    },
    whistle(long) {
      tone(2350, 0.16, 'square', 0.09);
      setTimeout(() => tone(2350, long ? 0.7 : 0.16, 'square', 0.09), 220);
      if (long) setTimeout(() => tone(2350, 0.7, 'square', 0.09), 1100);
    },
    click() {
      tone(660, 0.05, 'sine', 0.12);
    },
  };
}
