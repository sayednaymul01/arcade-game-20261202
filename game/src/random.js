'use strict';
/* SWARMFALL — a small seeded random source (mulberry32) plus helpers.
   The wave director reseeds per wave so a run's spawns feel designed
   rather than purely chaotic, while pickups use the same stream. */
window.SF = window.SF || {};

SF.makeRng = function makeRng(seed) {
  let state = seed >>> 0;
  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return {
    next,
    range(min, max) { return min + next() * (max - min); },
    int(min, max) { return Math.floor(next() * (max - min + 1)) + min; },
    pick(list) { return list[Math.floor(next() * list.length)]; },
    chance(p) { return next() < p; },
    angle() { return next() * Math.PI * 2; },
  };
};

/* Shared stream for cosmetic effects (starfield twinkle, particles). */
SF.fxRng = SF.makeRng(0x5eed);
