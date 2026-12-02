'use strict';
/* SWARMFALL — tuning table and palette. Everything the other modules need to
   agree on lives here: arena size, ship handling, shard stats, wave pacing. */
window.SF = window.SF || {};

SF.config = {
  width: 1280,
  height: 800,
  hudHeight: 64,

  player: {
    radius: 13,
    accel: 2600,
    maxSpeed: 430,
    damping: 4.2,
    fireInterval: 0.16,
    bulletSpeed: 780,
    bulletLife: 0.9,
    startLives: 3,
    startBombs: 2,
    respawnShieldSeconds: 2.5,
  },

  combo: {
    windowSeconds: 2.6,   // keep killing inside this window to grow the chain
    maxMultiplier: 9,
  },

  pickup: {
    dropChance: 0.16,
    lifeChance: 0.02,
    magnetRadius: 110,
    driftSpeed: 46,
    ttl: 9,
  },

  boss: {
    everyWaves: 5,
    baseHealth: 260,
    healthPerWave: 55,
    radius: 74,
    score: 2000,
  },

  colors: {
    bgTop: '#0a0d26',
    bgBottom: '#04050e',
    grid: 'rgba(64, 90, 200, 0.16)',
    player: '#57f7ff',
    playerCore: '#eaffff',
    bullet: '#ffe066',
    drifter: '#ff5d8f',
    darter: '#ffb84d',
    splitter: '#c77dff',
    weaver: '#4dff9d',
    boss: '#ff3860',
    shield: '#6ee7ff',
    rapid: '#ffd166',
    bombPickup: '#ff8fa3',
    life: '#7dff6a',
    text: '#eaf6ff',
    dim: '#8fa3c8',
    danger: '#ff5470',
  },
};

/* Score value of each shard kind, keyed by the names entities.js uses. */
SF.scoreValues = {
  drifter: 50,
  darter: 80,
  splitter: 120,
  weaver: 150,
  shardling: 30,
  boss: SF.config.boss.score,
};
