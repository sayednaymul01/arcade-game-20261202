'use strict';
/* SWARMFALL — the things that move: the player's skiff, its bolts, the four
   shard kinds that hunt it, enemy orbs, drifting pickups, explosion sparks
   and the Warden Core boss. Each entity updates and draws itself; main.js
   owns the lists and the collisions between them. */
window.SF = window.SF || {};

const C = SF.config;

/* ------------------------------------------------------------------ stars */
SF.makeStarfield = function makeStarfield(count) {
  const stars = [];
  for (let i = 0; i < count; i += 1) {
    stars.push({
      x: SF.fxRng.range(0, C.width),
      y: SF.fxRng.range(0, C.height),
      z: SF.fxRng.range(0.25, 1),
      tw: SF.fxRng.range(0, Math.PI * 2),
    });
  }
  return {
    update(dt) {
      for (const s of stars) {
        s.y += dt * 14 * s.z;
        s.tw += dt * 2;
        if (s.y > C.height) { s.y = -2; s.x = SF.fxRng.range(0, C.width); }
      }
    },
    draw(ctx) {
      for (const s of stars) {
        const a = 0.25 + 0.55 * s.z * (0.7 + 0.3 * Math.sin(s.tw));
        ctx.fillStyle = `rgba(190, 215, 255, ${a.toFixed(3)})`;
        const r = s.z * 1.8;
        ctx.fillRect(s.x - r / 2, s.y - r / 2, r, r);
      }
    },
  };
};

/* ----------------------------------------------------------------- player */
SF.makePlayer = function makePlayer() {
  const P = C.player;
  return {
    kind: 'player',
    x: C.width / 2,
    y: C.height * 0.68,
    vx: 0,
    vy: 0,
    radius: P.radius,
    angle: -Math.PI / 2,
    fireCooldown: 0,
    shieldSeconds: 0,
    rapidSeconds: 0,
    invulnerableSeconds: 0,
    alive: true,
    trail: [],

    reset() {
      this.x = C.width / 2;
      this.y = C.height * 0.68;
      this.vx = 0;
      this.vy = 0;
      this.alive = true;
      this.invulnerableSeconds = P.respawnShieldSeconds;
      this.trail.length = 0;
    },

    update(dt, input) {
      if (!this.alive) return;
      const move = input.moveVector();
      this.vx += move.x * P.accel * dt;
      this.vy += move.y * P.accel * dt;
      const damp = Math.exp(-P.damping * dt);
      this.vx *= damp;
      this.vy *= damp;
      const speed = Math.hypot(this.vx, this.vy);
      if (speed > P.maxSpeed) {
        this.vx = (this.vx / speed) * P.maxSpeed;
        this.vy = (this.vy / speed) * P.maxSpeed;
      }
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.x = Math.max(this.radius, Math.min(C.width - this.radius, this.x));
      this.y = Math.max(C.hudHeight + this.radius, Math.min(C.height - this.radius, this.y));
      this.angle = Math.atan2(input.mouse.y - this.y, input.mouse.x - this.x);
      this.fireCooldown = Math.max(0, this.fireCooldown - dt);
      this.shieldSeconds = Math.max(0, this.shieldSeconds - dt);
      this.rapidSeconds = Math.max(0, this.rapidSeconds - dt);
      this.invulnerableSeconds = Math.max(0, this.invulnerableSeconds - dt);
      this.trail.push({ x: this.x, y: this.y, life: 0.28 });
      if (this.trail.length > 22) this.trail.shift();
      for (const t of this.trail) t.life -= dt;
      while (this.trail.length && this.trail[0].life <= 0) this.trail.shift();
    },

    tryFire(bullets) {
      if (!this.alive || this.fireCooldown > 0) return false;
      const interval = this.rapidSeconds > 0 ? C.player.fireInterval * 0.45 : C.player.fireInterval;
      this.fireCooldown = interval;
      const spread = this.rapidSeconds > 0 ? [-0.07, 0.07] : [0];
      for (const off of spread) {
        const a = this.angle + off;
        bullets.push(SF.makeBullet(
          this.x + Math.cos(this.angle) * (this.radius + 6),
          this.y + Math.sin(this.angle) * (this.radius + 6),
          Math.cos(a) * C.player.bulletSpeed + this.vx * 0.25,
          Math.sin(a) * C.player.bulletSpeed + this.vy * 0.25,
        ));
      }
      return true;
    },

    draw(ctx) {
      if (!this.alive) return;
      // engine trail
      for (const t of this.trail) {
        const a = Math.max(0, t.life / 0.28) * 0.35;
        ctx.fillStyle = `rgba(87, 247, 255, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(t.x, t.y, 5 * (t.life / 0.28) + 1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.angle);
      if (this.invulnerableSeconds > 0 && Math.floor(this.invulnerableSeconds * 12) % 2 === 0) {
        ctx.globalAlpha = 0.45;
      }
      ctx.fillStyle = C.colors.player;
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.lineTo(-12, -11);
      ctx.lineTo(-7, 0);
      ctx.lineTo(-12, 11);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = C.colors.playerCore;
      ctx.beginPath();
      ctx.arc(3, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      if (this.shieldSeconds > 0) {
        ctx.strokeStyle = C.colors.shield;
        ctx.globalAlpha = 0.55 + 0.3 * Math.sin(performance.now() / 90);
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius + 11, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    },
  };
};

/* ---------------------------------------------------------------- bullets */
SF.makeBullet = function makeBullet(x, y, vx, vy) {
  return {
    kind: 'bullet',
    x, y, vx, vy,
    radius: 4,
    life: C.player.bulletLife,
    update(dt) {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.life -= dt;
    },
    draw(ctx) {
      ctx.fillStyle = C.colors.bullet;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 224, 102, 0.3)';
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius + 4, 0, Math.PI * 2);
      ctx.fill();
    },
    get dead() {
      return this.life <= 0 || this.x < -20 || this.x > C.width + 20 || this.y < -20 || this.y > C.height + 20;
    },
  };
};

/* Enemy orb: the slow glowing shot weavers and the boss fire at the player. */
SF.makeOrb = function makeOrb(x, y, vx, vy) {
  return {
    kind: 'orb',
    x, y, vx, vy,
    radius: 6,
    life: 6,
    update(dt) { this.x += this.vx * dt; this.y += this.vy * dt; this.life -= dt; },
    draw(ctx) {
      ctx.fillStyle = '#ff5470';
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 84, 112, 0.3)';
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius + 5, 0, Math.PI * 2);
      ctx.fill();
    },
    get dead() {
      return this.life <= 0 || this.x < -30 || this.x > C.width + 30 || this.y < -30 || this.y > C.height + 30;
    },
  };
};

/* ----------------------------------------------------------------- shards */
/* One factory, four behaviours:
   drifter  — steady chaser, the swarm's bread and butter.
   darter   — drifts, locks on, then lunges in a straight line.
   splitter — slow and tough; breaks into three shardlings when destroyed.
   weaver   — sine-path flyer that spits an orb at the player now and then. */
SF.shardStats = {
  drifter: { radius: 15, health: 1, speed: 96 },
  darter: { radius: 13, health: 1, speed: 74 },
  splitter: { radius: 26, health: 4, speed: 44 },
  weaver: { radius: 16, health: 2, speed: 82 },
  shardling: { radius: 9, health: 1, speed: 150 },
};

SF.makeShard = function makeShard(kind, x, y, rng, speedScale) {
  const stats = SF.shardStats[kind];
  const shard = {
    kind,
    x, y,
    vx: 0,
    vy: 0,
    radius: stats.radius,
    health: stats.health,
    maxHealth: stats.health,
    speed: stats.speed * (speedScale || 1),
    spin: rng.range(-1.6, 1.6),
    angle: rng.angle(),
    age: 0,
    state: 'drift',
    stateTime: rng.range(0.4, 1.1),
    lungeAngle: 0,
    shootCooldown: rng.range(1.4, 2.6),
    wobblePhase: rng.range(0, Math.PI * 2),

    update(dt, player, orbs) {
      this.age += dt;
      this.angle += this.spin * dt;
      const dx = player.x - this.x;
      const dy = player.y - this.y;
      const dist = Math.max(1, Math.hypot(dx, dy));
      const ux = dx / dist;
      const uy = dy / dist;

      if (this.kind === 'drifter' || this.kind === 'shardling' || this.kind === 'splitter') {
        this.vx = ux * this.speed;
        this.vy = uy * this.speed;
      } else if (this.kind === 'darter') {
        this.stateTime -= dt;
        if (this.state === 'drift') {
          this.vx = ux * this.speed;
          this.vy = uy * this.speed;
          if (this.stateTime <= 0) { this.state = 'aim'; this.stateTime = 0.45; }
        } else if (this.state === 'aim') {
          this.vx *= 0.86;
          this.vy *= 0.86;
          this.lungeAngle = Math.atan2(dy, dx);
          if (this.stateTime <= 0) { this.state = 'lunge'; this.stateTime = 0.55; }
        } else {
          this.vx = Math.cos(this.lungeAngle) * this.speed * 4.4;
          this.vy = Math.sin(this.lungeAngle) * this.speed * 4.4;
          if (this.stateTime <= 0) { this.state = 'drift'; this.stateTime = rng.range(0.5, 1.2); }
        }
      } else if (this.kind === 'weaver') {
        const px = -uy;
        const py = ux;
        const sway = Math.sin(this.age * 3.1 + this.wobblePhase) * 0.9;
        this.vx = (ux + px * sway) * this.speed;
        this.vy = (uy + py * sway) * this.speed;
        this.shootCooldown -= dt;
        if (this.shootCooldown <= 0 && dist < 520 && player.alive) {
          this.shootCooldown = rng.range(1.8, 3.0);
          orbs.push(SF.makeOrb(this.x, this.y, ux * 215, uy * 215));
        }
      }
      this.x += this.vx * dt;
      this.y += this.vy * dt;
    },

    draw(ctx) {
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.angle);
      ctx.fillStyle = C.colors[this.kind] || '#ffffff';
      const r = this.radius;
      ctx.beginPath();
      if (this.kind === 'drifter' || this.kind === 'shardling') {
        ctx.moveTo(r, 0);
        ctx.lineTo(-r * 0.8, -r * 0.75);
        ctx.lineTo(-r * 0.35, 0);
        ctx.lineTo(-r * 0.8, r * 0.75);
      } else if (this.kind === 'darter') {
        ctx.moveTo(r * 1.25, 0);
        ctx.lineTo(-r, -r * 0.55);
        ctx.lineTo(-r * 0.55, 0);
        ctx.lineTo(-r, r * 0.55);
      } else if (this.kind === 'splitter') {
        for (let i = 0; i < 6; i += 1) {
          const a = (i / 6) * Math.PI * 2;
          const px = Math.cos(a) * r;
          const py = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
      } else if (this.kind === 'weaver') {
        ctx.moveTo(0, -r);
        ctx.lineTo(r * 0.8, r * 0.6);
        ctx.lineTo(0, r * 0.25);
        ctx.lineTo(-r * 0.8, r * 0.6);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(5, 6, 20, 0.55)';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      if (this.kind === 'splitter' && this.health < this.maxHealth) {
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.fillRect(this.x - r, this.y - r - 9, r * 2, 4);
        ctx.fillStyle = C.colors.splitter;
        ctx.fillRect(this.x - r, this.y - r - 9, r * 2 * (this.health / this.maxHealth), 4);
      }
      if (this.kind === 'darter' && this.state === 'aim') {
        ctx.strokeStyle = 'rgba(255, 184, 77, 0.75)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius + 6 + Math.sin(this.age * 30) * 2, 0, Math.PI * 2);
        ctx.stroke();
      }
    },
  };
  return shard;
};

/* -------------------------------------------------------------- particles */
SF.makeExplosion = function makeExplosion(list, x, y, color, count, power) {
  for (let i = 0; i < count; i += 1) {
    const a = SF.fxRng.angle();
    const sp = SF.fxRng.range(40, power || 320);
    list.push({
      kind: 'spark',
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      radius: SF.fxRng.range(1.5, 3.6),
      life: SF.fxRng.range(0.25, 0.7),
      maxLife: 0.7,
      color,
      update(dt) {
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.vx *= Math.exp(-2.4 * dt);
        this.vy *= Math.exp(-2.4 * dt);
        this.life -= dt;
      },
      draw(ctx) {
        const a = Math.max(0, this.life / this.maxLife);
        ctx.globalAlpha = a;
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      },
      get dead() { return this.life <= 0; },
    });
  }
};

/* --------------------------------------------------------------- pickups */
SF.pickupKinds = ['shield', 'rapid', 'bomb', 'life'];
SF.makePickup = function makePickup(kind, x, y) {
  return {
    kind: 'pickup',
    pickupKind: kind,
    x, y,
    vx: 0,
    vy: C.pickup.driftSpeed,
    radius: 13,
    ttl: C.pickup.ttl,
    bobPhase: SF.fxRng.range(0, Math.PI * 2),
    update(dt, player) {
      this.ttl -= dt;
      this.bobPhase += dt * 4;
      const dx = player.x - this.x;
      const dy = player.y - this.y;
      const dist = Math.hypot(dx, dy);
      if (player.alive && dist < C.pickup.magnetRadius && dist > 1) {
        const pull = 260 * (1 - dist / C.pickup.magnetRadius) + 60;
        this.vx = (dx / dist) * pull;
        this.vy = (dy / dist) * pull;
      } else {
        this.vx *= 0.9;
        this.vy = C.pickup.driftSpeed;
      }
      this.x += this.vx * dt;
      this.y += this.vy * dt;
    },
    draw(ctx) {
      const bob = Math.sin(this.bobPhase) * 3;
      const color = {
        shield: C.colors.shield, rapid: C.colors.rapid, bomb: C.colors.bombPickup, life: C.colors.life,
      }[this.pickupKind];
      ctx.save();
      ctx.translate(this.x, this.y + bob);
      if (this.ttl < 2 && Math.floor(this.ttl * 8) % 2 === 0) ctx.globalAlpha = 0.35;
      ctx.strokeStyle = color;
      ctx.fillStyle = 'rgba(8, 10, 30, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.font = 'bold 15px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const glyph = { shield: 'S', rapid: 'R', bomb: 'B', life: '+' }[this.pickupKind];
      ctx.fillText(glyph, 0, 1);
      ctx.restore();
    },
    get dead() { return this.ttl <= 0 || this.y > C.height + 24; },
  };
};

/* ------------------------------------------------------------------- boss */
/* The Warden Core: a rotating armoured ring that drifts across the top of
   the arena, sheds drifter shards, and fires radial orb bursts. Its health
   bar is drawn by render.js so the HUD stays in one place. */
SF.makeBoss = function makeBoss(wave, rng) {
  const B = C.boss;
  const health = B.baseHealth + wave * B.healthPerWave;
  return {
    kind: 'boss',
    x: C.width / 2,
    y: 170,
    vx: 62,
    radius: B.radius,
    health,
    maxHealth: health,
    angle: 0,
    age: 0,
    burstCooldown: 2.2,
    spawnCooldown: 3.2,
    flash: 0,

    update(dt, player, orbs, shards, gameRng) {
      this.age += dt;
      this.angle += dt * 0.7;
      this.flash = Math.max(0, this.flash - dt * 6);
      this.x += this.vx * dt;
      this.y = 170 + Math.sin(this.age * 0.6) * 46;
      if (this.x < this.radius + 30) { this.x = this.radius + 30; this.vx = Math.abs(this.vx); }
      if (this.x > C.width - this.radius - 30) { this.x = C.width - this.radius - 30; this.vx = -Math.abs(this.vx); }

      this.burstCooldown -= dt;
      if (this.burstCooldown <= 0 && player.alive) {
        this.burstCooldown = Math.max(1.1, 2.3 - wave * 0.05);
        const n = 14;
        const base = gameRng.angle();
        for (let i = 0; i < n; i += 1) {
          const a = base + (i / n) * Math.PI * 2;
          orbs.push(SF.makeOrb(this.x, this.y, Math.cos(a) * 165, Math.sin(a) * 165));
        }
        SF.audio.enemyHit();
      }
      this.spawnCooldown -= dt;
      if (this.spawnCooldown <= 0 && shards.length < 14) {
        this.spawnCooldown = 3.4;
        for (const side of [-1, 1]) {
          shards.push(SF.makeShard('drifter', this.x + side * (this.radius + 18), this.y + 20, gameRng, 1));
        }
      }
    },

    draw(ctx) {
      ctx.save();
      ctx.translate(this.x, this.y);
      // outer rotating ring of plates
      ctx.rotate(this.angle);
      for (let i = 0; i < 8; i += 1) {
        ctx.save();
        ctx.rotate((i / 8) * Math.PI * 2);
        ctx.fillStyle = i % 2 ? '#a11838' : C.colors.boss;
        ctx.fillRect(this.radius - 14, -13, 22, 26);
        ctx.restore();
      }
      ctx.rotate(-this.angle * 1.7);
      ctx.fillStyle = '#70122a';
      ctx.beginPath();
      ctx.arc(0, 0, this.radius - 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = this.flash > 0 ? '#ffffff' : '#ffb3c2';
      ctx.beginPath();
      ctx.arc(0, 0, 24 + Math.sin(this.age * 5) * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2b0a16';
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    },
  };
};
