// Small sounds, made on the spot. Nothing is loaded, and nothing plays until
// someone turns the sound on.
"use strict";

const Sound = (() => {
  let audio = null;
  let on = false;

  function turn(value) {
    on = value;
    if (!on) return;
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

  const SOUNDS = {
    bump: () => note(150, { long: 0.07, loud: 0.05, to: 90 }),
    tile: (step = 0) => note(440 * 2 ** (((step * 2) % 24) / 12), { long: 0.08, loud: 0.05 }),
    gate: () => [523, 659, 784].forEach((pitch, i) => note(pitch, { at: i * 0.07, long: 0.16 })),
    right: () => [659, 880].forEach((pitch, i) => note(pitch, { at: i * 0.09, long: 0.2 })),
    wrong: () => note(220, { long: 0.32, loud: 0.09, to: 110, shape: "square" }),
    fee: () => note(330, { long: 0.14, loud: 0.07, to: 160, shape: "square" }),
    cent: () => note(988, { long: 0.1, loud: 0.06, to: 1319 }),
    tick: () => note(240, { long: 0.05, loud: 0.03 }),
    done: () => [523, 659, 784, 1047].forEach((pitch, i) => note(pitch, { at: i * 0.1, long: 0.28 })),
  };

  function play(name, detail) {
    if (on && audio && audio.state === "running") SOUNDS[name](detail);
  }

  return { turn, play };
})();
