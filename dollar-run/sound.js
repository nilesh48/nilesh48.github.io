// Small sounds, made on the spot. Nothing is loaded, and nothing plays until
// someone turns the sound on.
"use strict";

const Sound = (() => {
  let audio = null;
  let on = false;

  function turn(value) {
    on = value;
    if (!on) { if (tune) clearInterval(tune); tune = 0; return; }
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    audio = audio || new Audio();
    if (audio.state === "suspended") audio.resume();
  }

  // One note: how high, when, how long, how loud, and where it slides to.
  function note(pitch, { at = 0, long = 0.12, loud = 0.08, to = pitch, shape = "triangle" } = {}) {
    const start = audio.currentTime + at;
    const wave = audio.createOscillator();
    const gain = audio.createGain();
    wave.type = shape;
    wave.frequency.setValueAtTime(pitch, start);
    wave.frequency.exponentialRampToValueAtTime(to, start + long);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(loud, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + long);
    wave.connect(gain).connect(audio.destination);
    wave.start(start);
    wave.stop(start + long + 0.02);
  }

  // A short breath of noise: wings, wind, an engine.
  let noise = null;
  function hiss({ at = 0, long = 0.2, loud = 0.05, low = 600 } = {}) {
    if (!noise) { noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const start = audio.currentTime + at, source = audio.createBufferSource(), filter = audio.createBiquadFilter(), gain = audio.createGain();
    source.buffer = noise; source.loop = true; filter.type = "lowpass"; filter.frequency.value = low;
    gain.gain.setValueAtTime(loud, start); gain.gain.exponentialRampToValueAtTime(0.0001, start + long);
    source.connect(filter).connect(gain).connect(audio.destination); source.start(start); source.stop(start + long + 0.02);
  }

  // A small guitar tune, played note by note for as long as it is wanted.
  let tune = 0;
  const CHORDS = [[196, 247, 294, 392], [147, 220, 294, 370], [165, 247, 330, 392], [131, 196, 262, 330]];
  function music(want) {
    if (tune) clearInterval(tune); tune = 0; if (!want || !on || !audio) return; let i = 0;
    tune = setInterval(() => { if (!on || document.hidden) return; const c = CHORDS[Math.floor(i / 8) % 4], n = [0, 2, 1, 3, 2, 1, 3, 2][i % 8]; note(c[n] * (i % 16 > 11 ? 2 : 1), { long: 0.55, loud: 0.05 }); if (i % 8 === 0) note(c[0] / 2, { long: 0.9, loud: 0.06 }); i++; }, 168);
  }

  const SOUNDS = {
    bump: () => note(150, { long: 0.07, loud: 0.05, to: 90 }),
    tile: (step = 0) => note(440 * 2 ** (((step * 2) % 24) / 12), { long: 0.08, loud: 0.05 }),
    gate: () => [523, 659, 784].forEach((pitch, i) => note(pitch, { at: i * 0.07, long: 0.16 })),
    right: () => [659, 880].forEach((pitch, i) => note(pitch, { at: i * 0.09, long: 0.2 })),
    wrong: () => note(220, { long: 0.32, loud: 0.09, to: 110, shape: "square" }),
    fee: () => note(330, { long: 0.14, loud: 0.07, to: 160, shape: "square" }),
    cent: () => note(988, { long: 0.1, loud: 0.06, to: 1319 }),
    tick: () => note(240, { long: 0.05, loud: 0.03 }),
    bark: () => [0, 0.16].forEach((at) => note(420, { at, long: 0.09, loud: 0.09, to: 210, shape: "sawtooth" })),
    purr: () => { for (let i = 0; i < 14; i++) note(62, { at: i * 0.045, long: 0.04, loud: 0.07, to: 48, shape: "square" }); },
    wings: () => { for (let i = 0; i < 9; i++) hiss({ at: i * 0.07, long: 0.05, loud: 0.05, low: 900 }); },
    boom: () => { hiss({ long: 0.9, loud: 0.12, low: 300 }); note(90, { long: 0.4, loud: 0.12, to: 40, shape: "sine" }); },
    rumble: () => hiss({ long: 0.12, loud: 0.05, low: 220 }),
    wave: () => note(180, { long: 1.1, loud: 0.09, to: 60, shape: "sine" }),
    done: () => [523, 659, 784, 1047].forEach((pitch, i) => note(pitch, { at: i * 0.1, long: 0.28 })),
  };

  function play(name, detail) {
    if (on && audio && audio.state === "running") SOUNDS[name](detail);
  }

  // A sentence read aloud with a voice of the visitor's own device. who: [pitch, speed, "f" or "m"], pick: which of the fitting voices
  const MEN = /daniel|alex|fred|aaron|arthur|gordon|rishi|thomas|oliver|david|mark|guy|tom|reed|eddy|rocko|grandpa/i, WOMEN = /samantha|karen|moira|tessa|fiona|victoria|allison|ava|susan|zira|kate|serena|nicky|catherine|martha|sandy|shelley|flo|grandma/i;
  function speak(text, who = [1, 1, "f"], pick = 0) {
    if (!("speechSynthesis" in window)) return;
    speechSynthesis.cancel(); if (!text) return;
    const u = new SpeechSynthesisUtterance(text), fit = speechSynthesis.getVoices().filter((v) => v.lang.startsWith("en") && v.localService && (who[2] === "m" ? MEN : WOMEN).test(v.name));
    if (fit.length) u.voice = fit[pick % fit.length];
    u.pitch = who[0]; u.rate = who[1]; speechSynthesis.speak(u);
  }

  return { turn, play, music, speak };
})();
