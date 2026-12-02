'use strict';
/* SWARMFALL — the wave director. Builds each wave's spawn queue from the
   wave number (more shards, faster shards, new kinds joining as waves climb),
   deals them out from the arena edges on a timer, and runs the boss waves.
   A wave ends when its queue is empty and the arena is clear. */
window.SF = window.SF || {};

SF.makeWaveDirector = function makeWaveDirector() {
  return {
    wave: 0,
    queue: [],
    spawnTimer: 0,
    spawnInterval: 1,
    intermission: 0,
    bossActive: false,
    bossSpawned: false,
    announced: false,

    /* The recipe for wave n: counts per kind, paced by the spawn interval. */
    recipe(n) {
      const kinds = [];
      const add = (kind, count) => { for (let i = 0; i < count; i += 1) kinds.push(kind); };
      add('drifter', 6 + n * 2);
      if (n >= 2) add('darter', 2 + n);
      if (n >= 3) add('weaver', Math.floor(n * 0.8));
      if (n >= 4) add('splitter', Math.floor((n - 2) * 0.7));
      return {
        kinds,
        interval: Math.max(0.34, 1.05 - n * 0.06),
        speedScale: 1 + (n - 1) * 0.055,
      };
    },

    startWave(n, rng) {
      this.wave = n;
      this.announced = true;
      this.bossActive = n % SF.config.boss.everyWaves === 0;
      this.bossSpawned = false;
      if (this.bossActive) {
        this.queue = [];
        this.spawnInterval = 1;
        SF.audio.bossWarn();
        return;
      }
      const plan = this.recipe(n);
      // shuffle the recipe so kinds arrive mixed, not in blocks
      for (let i = plan.kinds.length - 1; i > 0; i -= 1) {
        const j = Math.floor(rng.next() * (i + 1));
        const tmp = plan.kinds[i];
        plan.kinds[i] = plan.kinds[j];
        plan.kinds[j] = tmp;
      }
      this.queue = plan.kinds;
      this.spawnInterval = plan.interval;
      this.spawnTimer = 0.4;
    },

    /* A spawn point on an arena edge, kept away from the player's nose. */
    spawnPoint(rng, player) {
      for (let tries = 0; tries < 8; tries += 1) {
        const edge = rng.int(0, 2); // top, left, right — never the player's floor
        let x;
        let y;
        if (edge === 0) { x = rng.range(40, SF.config.width - 40); y = SF.config.hudHeight + 26; }
        else if (edge === 1) { x = 26; y = rng.range(110, SF.config.height - 120); }
        else { x = SF.config.width - 26; y = rng.range(110, SF.config.height - 120); }
        if (Math.hypot(x - player.x, y - player.y) > 240 || tries === 7) return { x, y };
      }
      return { x: SF.config.width / 2, y: 100 };
    },

    update(dt, game) {
      if (this.intermission > 0) {
        this.intermission -= dt;
        if (this.intermission <= 0) {
          game.rng = SF.makeRng(1000 + this.wave * 7919);
          this.startWave(this.wave + 1, game.rng);
        }
        return;
      }
      if (this.bossActive && !this.bossSpawned) {
        this.bossSpawned = true;
        game.boss = SF.makeBoss(this.wave, game.rng);
        return;
      }
      if (this.queue.length > 0) {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
          this.spawnTimer = this.spawnInterval;
          const kind = this.queue.shift();
          const p = this.spawnPoint(game.rng, game.player);
          const plan = this.recipe(this.wave);
          game.shards.push(SF.makeShard(kind, p.x, p.y, game.rng, plan.speedScale));
        }
        return;
      }
      // queue empty: wave clears when nothing hostile remains
      if (!this.bossActive && game.shards.length === 0) {
        game.onWaveCleared(this.wave);
        this.intermission = 2.4;
      }
    },

    get isBossWave() { return this.bossActive; },
  };
};
