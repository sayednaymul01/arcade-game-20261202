'use strict';
/* SWARMFALL — everything drawn that is not an entity: the nebula backdrop and
   grid, the HUD (score across the top, lives in the corner, wave number,
   combo chain, boss health), and the full-screen states — title, wave
   banner, pause and game over with the final score. */
window.SF = window.SF || {};

SF.render = (function buildRender() {
  const C = SF.config;

  function background(ctx, stars) {
    const grad = ctx.createLinearGradient(0, 0, 0, C.height);
    grad.addColorStop(0, C.colors.bgTop);
    grad.addColorStop(1, C.colors.bgBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, C.width, C.height);
    // two soft nebula glows
    let glow = ctx.createRadialGradient(240, 180, 10, 240, 180, 330);
    glow.addColorStop(0, 'rgba(90, 60, 200, 0.20)');
    glow.addColorStop(1, 'rgba(90, 60, 200, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, C.width, C.height);
    glow = ctx.createRadialGradient(1060, 620, 10, 1060, 620, 380);
    glow.addColorStop(0, 'rgba(200, 50, 110, 0.14)');
    glow.addColorStop(1, 'rgba(200, 50, 110, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, C.width, C.height);
    stars.draw(ctx);
    // perspective floor grid
    ctx.strokeStyle = C.colors.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= C.width; x += 80) { ctx.moveTo(x, C.hudHeight); ctx.lineTo(x, C.height); }
    for (let y = C.hudHeight + 40; y <= C.height; y += 60) { ctx.moveTo(0, y); ctx.lineTo(C.width, y); }
    ctx.stroke();
    // arena frame
    ctx.strokeStyle = 'rgba(120, 160, 255, 0.5)';
    ctx.lineWidth = 2;
    ctx.strokeRect(4, C.hudHeight + 4, C.width - 8, C.height - C.hudHeight - 8);
  }

  function lifeIcon(ctx, x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = C.colors.player;
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-7, -7);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-7, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function hud(ctx, game) {
    ctx.fillStyle = 'rgba(4, 6, 18, 0.72)';
    ctx.fillRect(0, 0, C.width, C.hudHeight);
    ctx.fillStyle = 'rgba(120, 160, 255, 0.35)';
    ctx.fillRect(0, C.hudHeight - 2, C.width, 2);

    // lives, top-left corner: ship icons on the top row, nova bombs beneath
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < game.lives; i += 1) lifeIcon(ctx, 34 + i * 30, 22);
    ctx.fillStyle = C.colors.bombPickup;
    for (let i = 0; i < game.bombs; i += 1) {
      ctx.beginPath();
      ctx.arc(28 + i * 20, 48, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = C.colors.dim;
    ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('NOVA ×' + game.bombs, 28 + game.bombs * 20 + 10, 48);

    // score, top centre
    ctx.textAlign = 'center';
    ctx.fillStyle = C.colors.text;
    ctx.font = '700 34px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(String(game.score).padStart(7, '0'), C.width / 2, 26);
    if (game.combo.multiplier > 1) {
      const left = game.combo.timer / C.combo.windowSeconds;
      ctx.fillStyle = C.colors.rapid;
      ctx.font = '700 17px "Segoe UI", system-ui, sans-serif';
      ctx.fillText('COMBO ×' + game.combo.multiplier, C.width / 2, 52);
      ctx.fillRect(C.width / 2 - 52, 60, 104 * Math.max(0, left), 3);
    } else {
      ctx.fillStyle = C.colors.dim;
      ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
      ctx.fillText('BEST ' + String(game.best).padStart(7, '0'), C.width / 2, 52);
    }

    // wave, top-right corner
    ctx.textAlign = 'right';
    ctx.fillStyle = C.colors.text;
    ctx.font = '700 26px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('WAVE ' + Math.max(1, game.director.wave), C.width - 24, 24);
    ctx.fillStyle = C.colors.dim;
    ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
    const left = game.director.queue.length + game.shards.length + (game.boss ? 1 : 0);
    ctx.fillText(game.state === 'playing' ? 'HOSTILES ' + left : '', C.width - 24, 50);

    // boss health bar, under the HUD
    if (game.boss) {
      const w = 520;
      const x = (C.width - w) / 2;
      const y = C.hudHeight + 12;
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(x, y, w, 10);
      ctx.fillStyle = C.colors.boss;
      ctx.fillRect(x, y, w * Math.max(0, game.boss.health / game.boss.maxHealth), 10);
      ctx.fillStyle = C.colors.text;
      ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('WARDEN CORE', C.width / 2, y + 22);
    }
  }

  function bigText(ctx, text, y, size, color) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${size}px "Segoe UI", system-ui, sans-serif`;
    ctx.fillStyle = color;
    ctx.fillText(text, C.width / 2, y);
  }

  function title(ctx, game, t) {
    ctx.fillStyle = 'rgba(3, 4, 14, 0.45)';
    ctx.fillRect(0, 0, C.width, C.height);
    const pulse = 1 + Math.sin(t * 2.4) * 0.02;
    ctx.save();
    ctx.translate(C.width / 2, 218);
    ctx.scale(pulse, pulse);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 96px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#57f7ff';
    ctx.fillText('SWARMFALL', 0, -8);
    ctx.font = '700 25px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#ffb84d';
    ctx.fillText('N E O N   A R E N A   D E F E N S E', 0, 52);
    ctx.restore();

    ctx.fillStyle = C.colors.text;
    ctx.font = '600 21px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    if (Math.floor(t * 1.6) % 2 === 0) {
      ctx.fillText('PRESS ENTER OR CLICK TO LAUNCH', C.width / 2, 372);
    }
    ctx.fillStyle = C.colors.dim;
    ctx.font = '500 18px "Segoe UI", system-ui, sans-serif';
    const lines = [
      'WASD / ARROWS — fly        MOUSE — aim        CLICK / SPACE — fire',
      'E — nova bomb        Survive the waves. Chain kills for combo ×9.',
      'Grab S shield · R rapid · B bomb · + life.  Boss core every 5th wave.',
    ];
    lines.forEach((line, i) => ctx.fillText(line, C.width / 2, 448 + i * 30));
    ctx.fillStyle = C.colors.rapid;
    ctx.font = '700 19px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('BEST ' + String(game.best).padStart(7, '0'), C.width / 2, 566);
    ctx.fillStyle = C.colors.dim;
    ctx.font = '500 15px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('CREDIT 01 · INSERT COIN', C.width / 2, 742);
  }

  function waveBanner(ctx, game) {
    if (game.bannerSeconds <= 0) return;
    const a = Math.min(1, game.bannerSeconds / 0.5);
    ctx.globalAlpha = a;
    const label = game.director.isBossWave ? 'WARNING — WARDEN CORE INBOUND' : 'WAVE ' + game.director.wave;
    bigText(ctx, label, 300, game.director.isBossWave ? 44 : 58, game.director.isBossWave ? C.colors.danger : C.colors.text);
    ctx.globalAlpha = 1;
  }

  function gameOver(ctx, game) {
    ctx.fillStyle = 'rgba(3, 4, 14, 0.66)';
    ctx.fillRect(0, 0, C.width, C.height);
    bigText(ctx, 'GAME OVER', 268, 84, C.colors.danger);
    ctx.textAlign = 'center';
    ctx.fillStyle = C.colors.text;
    ctx.font = '700 30px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('FINAL SCORE  ' + String(game.score).padStart(7, '0'), C.width / 2, 372);
    ctx.font = '600 21px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = C.colors.dim;
    ctx.fillText('WAVES SURVIVED  ' + game.director.wave, C.width / 2, 416);
    ctx.fillText('BEST  ' + String(game.best).padStart(7, '0'), C.width / 2, 450);
    if (game.score >= game.best && game.score > 0) {
      ctx.fillStyle = C.colors.rapid;
      ctx.font = '800 22px "Segoe UI", system-ui, sans-serif';
      ctx.fillText('★ NEW RECORD ★', C.width / 2, 492);
    }
    ctx.fillStyle = C.colors.text;
    ctx.font = '600 19px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('PRESS R TO RETRY · ENTER FOR TITLE', C.width / 2, 552);
  }

  function paused(ctx) {
    ctx.fillStyle = 'rgba(3, 4, 14, 0.55)';
    ctx.fillRect(0, 0, C.width, C.height);
    bigText(ctx, 'PAUSED', 380, 64, C.colors.text);
  }

  return { background, hud, title, waveBanner, gameOver, paused };
})();
