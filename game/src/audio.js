// Procedural WebAudio: no sound files, every effect and the chase music are synthesised
// from oscillators and filtered noise. The audio context is created lazily on the first
// user gesture, so the game stays silent until it is played.

export function createAudio() {
  let context = null;
  let master = null;
  let muted = false;
  let musicTimer = null;
  let nextNoteTime = 0;
  let noteIndex = 0;

  // A tense little chase bassline (A minor), one note per eighth at 132 BPM.
  const BASSLINE = [110, 0, 110, 130.81, 110, 0, 98, 82.41, 110, 0, 110, 130.81, 164.81, 130.81, 98, 87.31];
  const EIGHTH = 60 / 132 / 2;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') void context.resume();
      return true;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(context.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, duration, type, volume, when = 0, slideTo = 0) {
    if (!context || muted) return;
    const start = context.currentTime + when;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo > 0) osc.frequency.exponentialRampToValueAtTime(slideTo, start + duration);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  function noise(duration, volume, filterFreq, when = 0) {
    if (!context || muted) return;
    const start = context.currentTime + when;
    const length = Math.max(1, Math.floor(context.sampleRate * duration));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = context.createGain();
    gain.gain.value = volume;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(start);
  }

  /** The turkey's signature gobble: a run of descending square blips. */
  function gobble() {
    if (!ensure()) return;
    for (let i = 0; i < 5; i += 1) {
      tone(520 - i * 70, 0.09, 'square', 0.12, i * 0.07);
    }
    tone(180, 0.18, 'square', 0.1, 0.36, 120);
  }

  function pickup(combo) {
    if (!ensure()) return;
    const base = 660 + Math.min(combo, 5) * 60;
    tone(base, 0.1, 'sine', 0.16);
    tone(base * 1.5, 0.14, 'sine', 0.14, 0.06);
  }

  function thud() {
    if (!ensure()) return;
    tone(140, 0.2, 'sine', 0.3, 0, 50);
    noise(0.12, 0.25, 500);
  }

  function nearMiss() {
    if (!ensure()) return;
    tone(880, 0.08, 'sine', 0.12, 0, 1320);
  }

  function phaseFanfare() {
    if (!ensure()) return;
    tone(523, 0.12, 'triangle', 0.16);
    tone(659, 0.12, 'triangle', 0.16, 0.1);
    tone(784, 0.2, 'triangle', 0.18, 0.2);
  }

  function bark() {
    if (!ensure()) return;
    tone(220, 0.09, 'square', 0.16, 0, 140);
    tone(220, 0.09, 'square', 0.16, 0.12, 140);
  }

  function win() {
    if (!ensure()) return;
    const notes = [523, 659, 784, 1047, 784, 1047];
    notes.forEach((freq, i) => tone(freq, 0.22, 'triangle', 0.18, i * 0.13));
    gobble();
  }

  function caught() {
    if (!ensure()) return;
    tone(392, 0.3, 'sawtooth', 0.14, 0, 196);
    tone(311, 0.3, 'sawtooth', 0.14, 0.25, 155);
    tone(233, 0.5, 'sawtooth', 0.16, 0.5, 110);
    noise(0.3, 0.2, 400, 0.1);
  }

  function scheduleMusic() {
    if (!context || muted) return;
    while (nextNoteTime < context.currentTime + 0.25) {
      const freq = BASSLINE[noteIndex % BASSLINE.length];
      if (freq > 0) {
        const osc = context.createOscillator();
        const gain = context.createGain();
        osc.type = 'triangle';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0, nextNoteTime);
        gain.gain.linearRampToValueAtTime(0.11, nextNoteTime + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, nextNoteTime + EIGHTH * 0.95);
        osc.connect(gain);
        gain.connect(master);
        osc.start(nextNoteTime);
        osc.stop(nextNoteTime + EIGHTH);
      }
      // A soft kick on the beat.
      if (noteIndex % 2 === 0) {
        const osc = context.createOscillator();
        const gain = context.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(120, nextNoteTime);
        osc.frequency.exponentialRampToValueAtTime(45, nextNoteTime + 0.12);
        gain.gain.setValueAtTime(0.16, nextNoteTime);
        gain.gain.exponentialRampToValueAtTime(0.001, nextNoteTime + 0.14);
        osc.connect(gain);
        gain.connect(master);
        osc.start(nextNoteTime);
        osc.stop(nextNoteTime + 0.16);
      }
      nextNoteTime += EIGHTH;
      noteIndex += 1;
    }
  }

  function startMusic() {
    if (!ensure()) return;
    stopMusic();
    nextNoteTime = context.currentTime + 0.1;
    noteIndex = 0;
    musicTimer = window.setInterval(scheduleMusic, 90);
  }

  function stopMusic() {
    if (musicTimer !== null) {
      window.clearInterval(musicTimer);
      musicTimer = null;
    }
  }

  function setMuted(value) {
    muted = value;
    if (master) master.gain.value = muted ? 0 : 0.5;
    if (muted) stopMusic();
    return muted;
  }

  return {
    ensure, gobble, pickup, thud, nearMiss, phaseFanfare, bark, win, caught,
    startMusic, stopMusic, setMuted,
    isMuted() { return muted; },
  };
}
