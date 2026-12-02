'use strict';
/* SWARMFALL — all sound is synthesized with WebAudio: short blips for shots,
   noise bursts for explosions, and a quiet two-oscillator bass pulse as the
   music bed. No audio files, nothing fetched. The context is created lazily
   on the first user gesture, as browsers require. */
window.SF = window.SF || {};

SF.audio = (function buildAudio() {
  let ctx = null;
  let master = null;
  let musicTimer = null;
  let musicStep = 0;
  let enabled = true;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { enabled = false; return false; }
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    return true;
  }

  function tone(freqFrom, freqTo, seconds, type, volume, when) {
    if (!enabled || !ensure()) return;
    const t0 = ctx.currentTime + (when || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'square';
    osc.frequency.setValueAtTime(freqFrom, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqTo), t0 + seconds);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(gain).connect(master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  function noise(seconds, volume, cutoff) {
    if (!enabled || !ensure()) return;
    const t0 = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff || 900;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    src.connect(filter).connect(gain).connect(master);
    src.start(t0);
  }

  /* A slow minor-key pulse: root, fifth, octave, fifth — one note per beat. */
  const bassLine = [110, 110, 164.8, 110, 98, 98, 146.8, 196];
  function scheduleMusic() {
    if (!enabled || !ctx) return;
    const note = bassLine[musicStep % bassLine.length];
    tone(note, note, 0.34, 'triangle', 0.055, 0);
    if (musicStep % 2 === 0) tone(note * 2, note * 2, 0.18, 'sine', 0.02, 0);
    musicStep += 1;
  }

  return {
    unlock() { ensure(); },
    startMusic() {
      if (!ensure() || musicTimer) return;
      musicStep = 0;
      scheduleMusic();
      musicTimer = window.setInterval(scheduleMusic, 340);
    },
    stopMusic() {
      if (musicTimer) window.clearInterval(musicTimer);
      musicTimer = null;
    },
    shoot() { tone(880, 320, 0.09, 'square', 0.05); },
    enemyHit() { tone(300, 140, 0.06, 'sawtooth', 0.06); },
    explode(big) {
      noise(big ? 0.5 : 0.22, big ? 0.5 : 0.28, big ? 500 : 900);
      tone(big ? 160 : 220, 40, big ? 0.5 : 0.25, 'sine', 0.3);
    },
    playerDown() { noise(0.7, 0.5, 700); tone(420, 30, 0.8, 'sawtooth', 0.3); },
    pickup() { tone(620, 1240, 0.14, 'sine', 0.16); },
    nova() { tone(90, 1400, 0.4, 'sawtooth', 0.22); noise(0.4, 0.3, 1600); },
    waveClear() { tone(523, 523, 0.1, 'square', 0.12); tone(784, 784, 0.16, 'square', 0.12, 0.1); },
    bossWarn() { tone(196, 196, 0.22, 'sawtooth', 0.2); tone(196, 185, 0.3, 'sawtooth', 0.2, 0.26); },
  };
})();
