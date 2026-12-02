'use strict';
/* SWARMFALL — the game itself: state machine (title → playing → game over),
   the fixed-step loop, collisions, combo scoring, pickups, the nova bomb,
   and a small demo-staging surface (window.__SF) that the attract mode and
   screenshot captures use to set scenes up through the game's own code. */
window.SF = window.SF || {};

(function runGame() {
  const C = SF.config;
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');

  const game = {
    state: 'title',
    time: 0,
    score: 0,
    best: 0,
    lives: C.player.startLives,
    bombs: C.player.startBombs,
    combo: { count: 0, multiplier: 1, timer: 0 },
    player: SF.makePlayer(),
    bullets: [],
    orbs: [],
    shards: [],
    particles: [],
    pickups: [],
    boss: null,
    director: SF.makeWaveDirector(),
    rng: SF.makeRng(4242),
    stars: SF.makeStarfield(130),
    bannerSeconds: 0,
    shake: 0,
    muted: false,
    attract: null,
  };

  try {
    game.best = parseInt(window.localStorage.getItem('swarmfall-best') || '0', 10) || 0;
  } catch (err) { game.best = 0; }

  function saveBest() {
    if (game.score > game.best) {
      game.best = game.score;
      try { window.localStorage.setItem('swarmfall-best', String(game.best)); } catch (err) { /* private mode */ }
    }
  }

  /* ------------------------------------------------------------ scoring */
  function award(kind, x, y) {
    const base = SF.scoreValues[kind] || 10;
    game.combo.count += 1;
    game.combo.timer = C.combo.windowSeconds;
    game.combo.multiplier = Math.min(C.combo.maxMultiplier, 1 + Math.floor(game.combo.count / 6));
    game.score += base * game.combo.multiplier;
  }

  function dropPickup(x, y, rng) {
    if (!rng.chance(C.pickup.dropChance)) return;
    const kind = rng.chance(C.pickup.lifeChance / C.pickup.dropChance)
      ? 'life'
      : rng.pick(['shield', 'rapid', 'bomb']);
    game.pickups.push(SF.makePickup(kind, x, y));
  }

  /* ------------------------------------------------------------- combat */
  function killShard(shard, index) {
    game.shards.splice(index, 1);
    SF.makeExplosion(game.particles, shard.x, shard.y, SF.config.colors[shard.kind] || '#fff', shard.kind === 'splitter' ? 22 : 12, 300);
    SF.audio.explode(false);
    award(shard.kind, shard.x, shard.y);
    if (shard.kind === 'splitter') {
      for (let i = 0; i < 3; i += 1) {
        const child = SF.makeShard('shardling', shard.x, shard.y, game.rng, 1);
        const a = (i / 3) * Math.PI * 2 + game.rng.next();
        child.x += Math.cos(a) * 18;
        child.y += Math.sin(a) * 18;
        game.shards.push(child);
      }
    }
    dropPickup(shard.x, shard.y, game.rng);
  }

  function hurtPlayer() {
    const p = game.player;
    if (!p.alive || p.invulnerableSeconds > 0) return;
    if (p.shieldSeconds > 0) {
      p.shieldSeconds = 0;
      p.invulnerableSeconds = 1.2;
      SF.makeExplosion(game.particles, p.x, p.y, C.colors.shield, 16, 260);
      SF.audio.pickup();
      return;
    }
    game.lives -= 1;
    game.shake = 0.55;
    SF.makeExplosion(game.particles, p.x, p.y, C.colors.player, 34, 420);
    SF.audio.playerDown();
    game.combo.count = 0;
    game.combo.multiplier = 1;
    game.combo.timer = 0;
    if (game.lives <= 0) {
      p.alive = false;
      endRun();
    } else {
      p.reset();
    }
  }

  function fireNova() {
    if (game.bombs <= 0 || !game.player.alive) return;
    if (game.time - (game.lastNovaAt || -9) < 0.35) return;
    game.lastNovaAt = game.time;
    game.bombs -= 1;
    game.shake = Math.max(game.shake, 0.4);
    SF.audio.nova();
    const p = game.player;
    SF.makeExplosion(game.particles, p.x, p.y, '#ffffff', 46, 620);
    const R = 300;
    for (let i = game.shards.length - 1; i >= 0; i -= 1) {
      const s = game.shards[i];
      if (Math.hypot(s.x - p.x, s.y - p.y) < R) killShard(s, i);
    }
    game.orbs.length = 0;
    if (game.boss && Math.hypot(game.boss.x - p.x, game.boss.y - p.y) < R + game.boss.radius) {
      damageBoss(25);
    }
  }

  function damageBoss(amount) {
    const boss = game.boss;
    if (!boss) return;
    boss.health -= amount;
    boss.flash = 1;
    SF.makeExplosion(game.particles, boss.x, boss.y, C.colors.boss, 4, 200);
    if (boss.health <= 0) {
      SF.makeExplosion(game.particles, boss.x, boss.y, C.colors.boss, 70, 560);
      SF.makeExplosion(game.particles, boss.x, boss.y, '#ffffff', 30, 420);
      SF.audio.explode(true);
      game.shake = 0.8;
      award('boss', boss.x, boss.y);
      game.pickups.push(SF.makePickup('shield', boss.x - 40, boss.y + 60));
      game.pickups.push(SF.makePickup('bomb', boss.x + 40, boss.y + 60));
      game.boss = null;
      game.director.bossActive = false;
      game.onWaveCleared(game.director.wave);
      game.director.intermission = 2.6;
    }
  }

  /* --------------------------------------------------------- run control */
  function startRun() {
    game.score = 0;
    game.lives = C.player.startLives;
    game.bombs = C.player.startBombs;
    game.combo = { count: 0, multiplier: 1, timer: 0 };
    game.bullets.length = 0;
    game.orbs.length = 0;
    game.shards.length = 0;
    game.pickups.length = 0;
    game.particles.length = 0;
    game.boss = null;
    game.player.reset();
    game.player.invulnerableSeconds = 1.2;
    game.director = SF.makeWaveDirector();
    game.rng = SF.makeRng(1000 + 7919);
    game.director.startWave(1, game.rng);
    game.bannerSeconds = 2;
    game.state = 'playing';
    SF.audio.startMusic();
  }

  function endRun() {
    saveBest();
    game.state = 'gameover';
    SF.audio.stopMusic();
  }

  game.onWaveCleared = function onWaveCleared(n) {
    game.score += 100 * n;
    SF.audio.waveClear();
    game.bannerSeconds = 0;
  };

  /* -------------------------------------------------------------- update */
  function overlaps(a, b, pad) {
    const r = a.radius + b.radius + (pad || 0);
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return dx * dx + dy * dy < r * r;
  }

  function updatePlaying(dt) {
    const p = game.player;
    p.update(dt, SF.input);
    if (SF.input.firing() && p.tryFire(game.bullets)) SF.audio.shoot();
    if (SF.input.bombPressed()) fireNova();

    game.director.update(dt, game);
    if (game.director.announced && game.bannerSeconds === 0 && game.director.intermission <= 0) {
      // banner shows briefly at each wave start
    }
    if (game.boss) game.boss.update(dt, p, game.orbs, game.shards, game.rng);

    for (const b of game.bullets) b.update(dt);
    for (const o of game.orbs) o.update(dt);
    for (const s of game.shards) s.update(dt, p, game.orbs);
    for (const pk of game.pickups) pk.update(dt, p);
    for (const pt of game.particles) pt.update(dt);

    // bullets vs shards and boss
    for (let bi = game.bullets.length - 1; bi >= 0; bi -= 1) {
      const b = game.bullets[bi];
      let consumed = false;
      if (game.boss && overlaps(b, game.boss, 0)) {
        damageBoss(1);
        consumed = true;
      } else {
        for (let si = game.shards.length - 1; si >= 0; si -= 1) {
          const s = game.shards[si];
          if (overlaps(b, s, 0)) {
            s.health -= 1;
            SF.audio.enemyHit();
            if (s.health <= 0) killShard(s, si);
            consumed = true;
            break;
          }
        }
      }
      if (consumed) game.bullets.splice(bi, 1);
    }
    game.bullets = game.bullets.filter((b) => !b.dead);
    game.orbs = game.orbs.filter((o) => !o.dead);
    game.pickups = game.pickups.filter((pk) => !pk.dead);
    game.particles = game.particles.filter((pt) => !pt.dead);

    // hostiles vs player
    if (p.alive) {
      for (let si = game.shards.length - 1; si >= 0; si -= 1) {
        if (overlaps(p, game.shards[si], -2)) {
          killShard(game.shards[si], si);
          hurtPlayer();
          break;
        }
      }
      if (game.boss && overlaps(p, game.boss, -6)) hurtPlayer();
      for (const o of game.orbs) {
        if (overlaps(p, o, -2)) { o.life = 0; hurtPlayer(); break; }
      }
      for (let i = game.pickups.length - 1; i >= 0; i -= 1) {
        const pk = game.pickups[i];
        if (overlaps(p, pk, 4)) {
          applyPickup(pk.pickupKind);
          game.pickups.splice(i, 1);
        }
      }
    }

    if (game.combo.timer > 0) {
      game.combo.timer -= dt;
      if (game.combo.timer <= 0) {
        game.combo.count = 0;
        game.combo.multiplier = 1;
      }
    }
    game.bannerSeconds = Math.max(0, game.bannerSeconds - dt);
    if (game.director.intermission > 0 && game.bannerSeconds === 0) {
      // next wave banner is armed when the wave starts (see director watcher below)
    }
    watchWaveStart();
  }

  let lastWaveSeen = 0;
  function watchWaveStart() {
    if (game.director.wave !== lastWaveSeen) {
      lastWaveSeen = game.director.wave;
      if (game.state === 'playing') game.bannerSeconds = 1.8;
    }
  }

  function applyPickup(kind) {
    SF.audio.pickup();
    if (kind === 'shield') game.player.shieldSeconds = 9;
    else if (kind === 'rapid') game.player.rapidSeconds = 9;
    else if (kind === 'bomb') game.bombs = Math.min(5, game.bombs + 1);
    else if (kind === 'life') game.lives = Math.min(6, game.lives + 1);
    game.score += 25;
  }

  /* -------------------------------------------------------- attract mode */
  /* The title screen runs a hands-off demo: the skiff drifts and fires at a
     slow trickle of shards, so the cabinet never sits still. */
  function updateAttract(dt) {
    const p = game.player;
    if (!game.attract) {
      game.attract = { t: 0 };
      game.shards.length = 0;
      for (let i = 0; i < 6; i += 1) {
        const s = SF.makeShard('drifter', SF.fxRng.range(80, C.width - 80), SF.fxRng.range(120, 420), SF.fxRng, 0.55);
        game.shards.push(s);
      }
    }
    game.attract.t += dt;
    const t = game.attract.t;
    p.x = C.width / 2 + Math.sin(t * 0.5) * 300;
    p.y = C.height * 0.72 + Math.cos(t * 0.8) * 46;
    p.angle = -Math.PI / 2 + Math.sin(t * 0.7) * 0.5;
    if (Math.floor(t * 6) !== Math.floor((t - dt) * 6)) {
      game.bullets.push(SF.makeBullet(p.x, p.y - 18, Math.sin(t * 0.7) * 120, -C.player.bulletSpeed));
    }
    for (const b of game.bullets) b.update(dt);
    for (const s of game.shards) s.update(dt, { x: p.x, y: p.y + 400, alive: false }, game.orbs);
    for (const pt of game.particles) pt.update(dt);
    for (let bi = game.bullets.length - 1; bi >= 0; bi -= 1) {
      const b = game.bullets[bi];
      for (let si = game.shards.length - 1; si >= 0; si -= 1) {
        if (overlaps(b, game.shards[si], 0)) {
          SF.makeExplosion(game.particles, game.shards[si].x, game.shards[si].y, C.colors.drifter, 10, 260);
          game.shards.splice(si, 1);
          game.bullets.splice(bi, 1);
          const s = SF.makeShard('drifter', SF.fxRng.range(80, C.width - 80), 110, SF.fxRng, 0.55);
          game.shards.push(s);
          break;
        }
      }
    }
    game.bullets = game.bullets.filter((b) => !b.dead);
    game.particles = game.particles.filter((pt) => !pt.dead);
  }

  /* -------------------------------------------------------------- render */
  function draw() {
    ctx.save();
    if (game.shake > 0) {
      const m = game.shake * 14;
      ctx.translate(SF.fxRng.range(-m, m), SF.fxRng.range(-m, m));
    }
    SF.render.background(ctx, game.stars);
    for (const pk of game.pickups) pk.draw(ctx);
    for (const s of game.shards) s.draw(ctx);
    if (game.boss) game.boss.draw(ctx);
    for (const o of game.orbs) o.draw(ctx);
    for (const b of game.bullets) b.draw(ctx);
    game.player.draw(ctx);
    for (const pt of game.particles) pt.draw(ctx);
    ctx.restore();

    if (game.state !== 'title') SF.render.hud(ctx, game);
    if (game.state === 'title') SF.render.title(ctx, game, game.time);
    if (game.state === 'playing') SF.render.waveBanner(ctx, game);
    if (game.state === 'paused') SF.render.paused(ctx);
    if (game.state === 'gameover') SF.render.gameOver(ctx, game);
  }

  /* ---------------------------------------------------------------- loop */
  let last = performance.now();
  let accumulator = 0;
  const STEP = 1 / 120;
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.25) dt = 0.25;
    accumulator += dt;
    while (accumulator >= STEP) {
      accumulator -= STEP;
      game.time += STEP;
      game.stars.update(STEP);
      game.shake = Math.max(0, game.shake - STEP * 1.4);
      if (game.state === 'playing') updatePlaying(STEP);
      else if (game.state === 'title') updateAttract(STEP);
    }
    // once-per-frame key handling
    if (game.state === 'title' && (SF.input.wasPressed('Enter') || SF.input.mouse.down)) {
      game.attract = null;
      game.shards.length = 0;
      game.bullets.length = 0;
      startRun();
    } else if (game.state === 'gameover') {
      if (SF.input.wasPressed('KeyR')) startRun();
      else if (SF.input.wasPressed('Enter')) { game.state = 'title'; game.player.reset(); }
    } else if (game.state === 'playing' && SF.input.wasPressed('KeyP', 'Escape')) {
      game.state = 'paused';
      SF.audio.stopMusic();
    } else if (game.state === 'paused' && SF.input.wasPressed('KeyP', 'Escape', 'Enter')) {
      game.state = 'playing';
      SF.audio.startMusic();
    }
    if (SF.input.wasPressed('KeyM')) {
      game.muted = !game.muted;
      // the synth module has no mute toggle; stopping music is the audible part
      if (game.muted) SF.audio.stopMusic();
      else if (game.state === 'playing') SF.audio.startMusic();
    }
    draw();
    SF.input.endFrame();
  }

  SF.input.attach(canvas);
  game.player.reset();
  requestAnimationFrame(frame);

  /* ---------------------------------------------------- demo staging API */
  /* Used by the attract mode tooling and screenshot captures to pose scenes
     through the game's real systems — no drawing is faked here. */
  window.__SF = {
    game,
    start: startRun,
    setScore(v) { game.score = v; },
    stageAction() {
      startRun();
      game.director.startWave(3, game.rng);
      lastWaveSeen = 3;
      game.score = 42150;
      game.combo.count = 34;
      game.combo.multiplier = 6;
      game.combo.timer = 2.2;
      const spots = [[300, 240], [520, 180], [760, 300], [980, 210], [620, 420], [420, 480], [880, 470], [1080, 380]];
      const kinds = ['drifter', 'darter', 'weaver', 'splitter', 'drifter', 'darter', 'drifter', 'weaver'];
      spots.forEach(([x, y], i) => game.shards.push(SF.makeShard(kinds[i], x, y, game.rng, 1.1)));
      game.player.x = 620;
      game.player.y = 560;
      game.player.shieldSeconds = 0;
      game.bannerSeconds = 0;
      SF.input.mouse.x = 700;
      SF.input.mouse.y = 260;
      game.pickups.push(SF.makePickup('rapid', 500, 380));
    },
    stageBoss() {
      startRun();
      game.director.startWave(5, game.rng);
      game.boss = SF.makeBoss(5, game.rng);
      game.director.bossSpawned = true;
      lastWaveSeen = 5;
      game.score = 98400;
      game.lives = 2;
      game.boss.health = Math.floor(game.boss.maxHealth * 0.55);
      game.player.x = 640;
      game.player.y = 590;
      game.player.shieldSeconds = 6;
      SF.input.mouse.x = 640;
      SF.input.mouse.y = 200;
      for (let i = 0; i < 10; i += 1) {
        const a = (i / 10) * Math.PI * 2;
        game.orbs.push(SF.makeOrb(game.boss.x, game.boss.y, Math.cos(a) * 165, Math.sin(a) * 165));
      }
      game.shards.push(SF.makeShard('drifter', game.boss.x - 120, game.boss.y + 60, game.rng, 1));
      game.shards.push(SF.makeShard('drifter', game.boss.x + 130, game.boss.y + 40, game.rng, 1));
    },
    stageGameOver() {
      startRun();
      game.score = 128450;
      game.director.wave = 8;
      game.lives = 0;
      game.player.alive = false;
      endRun();
    },
    step(seconds) {
      const steps = Math.floor(seconds / STEP);
      for (let i = 0; i < steps; i += 1) {
        game.time += STEP;
        game.stars.update(STEP);
        if (game.state === 'playing') updatePlaying(STEP);
        else if (game.state === 'title') updateAttract(STEP);
      }
      draw();
    },
  };
})();
