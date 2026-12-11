// Every sound is synthesized here with WebAudio; the game ships no audio files.
const Sfx = (() => {
  const VOLUME = 0.5;
  let context = null;
  let master = null;
  let muted = false;

  // Browsers only allow sound after an input, so this runs on the first tap, click or key press.
  function unlock() {
    const AudioContext = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContext) return;
    if (!context) {
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = VOLUME;
      master.connect(context.destination);
    }
    if (context.state === "suspended") context.resume();
  }

  function envelope(start, length, peak) {
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    gain.connect(master);
    return gain;
  }

  function tone(frequency, start, length, peak = 0.2, type = "sine", slideTo = frequency) {
    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    oscillator.frequency.exponentialRampToValueAtTime(slideTo, start + length);
    oscillator.connect(envelope(start, length, peak));
    oscillator.start(start);
    oscillator.stop(start + length + 0.02);
  }

  function noise(start, length, frequency, peak = 0.2) {
    const samples = Math.ceil(context.sampleRate * length);
    const buffer = context.createBuffer(1, samples, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < samples; i++) data[i] = Math.random() * 2 - 1;
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = frequency;
    filter.Q.value = 0.9;
    source.connect(filter).connect(envelope(start, length, peak));
    source.start(start);
  }

  const sounds = {
    card: (t) => noise(t, 0.07, 3400, 0.22),
    chip: (t) => { tone(2500, t, 0.05, 0.1, "triangle"); tone(3300, t + 0.045, 0.06, 0.08, "triangle"); },
    check: (t) => { tone(170, t, 0.07, 0.3, "sine", 110); tone(170, t + 0.11, 0.07, 0.24, "sine", 110); },
    fold: (t) => noise(t, 0.2, 900, 0.16),
    allin: (t) => { tone(90, t, 0.35, 0.4, "sine", 45); noise(t, 0.16, 2600, 0.12); },
    win: (t) => [523, 659, 784, 1047].forEach((note, i) => tone(note, t + i * 0.09, 0.3, 0.14, "triangle")),
    lose: (t) => [392, 330, 262].forEach((note, i) => tone(note, t + i * 0.14, 0.34, 0.12)),
    split: (t) => [440, 440].forEach((note, i) => tone(note, t + i * 0.14, 0.2, 0.12, "triangle")),
    level: (t) => [1320, 1980, 2640].forEach((note, i) => tone(note, t, 1.5 - i * 0.4, 0.09 / (i + 1))),
    fanfare: (t) => [523, 659, 784, 1047, 1319, 1568].forEach((note, i) => tone(note, t + i * 0.11, 0.6, 0.13, "triangle")),
    curtain: (t) => [330, 262, 220, 165].forEach((note, i) => tone(note, t + i * 0.2, 0.6, 0.13)),
  };

  return {
    unlock,
    play(name) {
      if (!context || muted || context.state !== "running") return;
      sounds[name](context.currentTime + 0.01);
    },
    get muted() { return muted; },
    set muted(value) { muted = Boolean(value); },
  };
})();
