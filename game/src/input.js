'use strict';
/* SWARMFALL — keyboard and mouse state, polled by the game loop.
   Movement: WASD or arrow keys. Aim: mouse. Fire: mouse button or Space.
   Nova bomb: E, right mouse button, or B. Pause: P or Esc. Mute: M. */
window.SF = window.SF || {};

SF.input = (function buildInput() {
  const keys = new Set();
  const pressed = new Set(); // keys that went down since the last frame poll
  const mouse = { x: SF.config.width / 2, y: SF.config.height / 3, down: false, rightDown: false };
  let canvas = null;

  function code(e) { return e.code || ''; }

  function attach(target) {
    canvas = target;
    window.addEventListener('keydown', (e) => {
      const c = code(e);
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(c)) e.preventDefault();
      if (!keys.has(c)) pressed.add(c);
      keys.add(c);
      SF.audio.unlock();
    });
    window.addEventListener('keyup', (e) => keys.delete(code(e)));
    window.addEventListener('blur', () => { keys.clear(); mouse.down = false; mouse.rightDown = false; });

    function toGameCoords(e) {
      const rect = canvas.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * SF.config.width;
      mouse.y = ((e.clientY - rect.top) / rect.height) * SF.config.height;
    }
    canvas.addEventListener('mousemove', toGameCoords);
    canvas.addEventListener('mousedown', (e) => {
      toGameCoords(e);
      SF.audio.unlock();
      if (e.button === 0) mouse.down = true;
      if (e.button === 2) mouse.rightDown = true;
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) mouse.down = false;
      if (e.button === 2) mouse.rightDown = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  return {
    attach,
    mouse,
    down(...codes) { return codes.some((c) => keys.has(c)); },
    wasPressed(...codes) { return codes.some((c) => pressed.has(c)); },
    endFrame() { pressed.clear(); },
    moveVector() {
      let x = 0;
      let y = 0;
      if (this.down('KeyA', 'ArrowLeft')) x -= 1;
      if (this.down('KeyD', 'ArrowRight')) x += 1;
      if (this.down('KeyW', 'ArrowUp')) y -= 1;
      if (this.down('KeyS', 'ArrowDown')) y += 1;
      if (x !== 0 && y !== 0) { const inv = Math.SQRT1_2; x *= inv; y *= inv; }
      return { x, y };
    },
    firing() { return mouse.down || keys.has('Space'); },
    bombPressed() { return this.wasPressed('KeyE', 'KeyB') || mouse.rightDown; },
  };
})();
