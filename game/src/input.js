// input.js — keyboard state and clickable buttons.

export function makeInput(onAction) {
  const keys = new Set();
  const input = {
    keys,
    read() {
      const up = keys.has('arrowup') || keys.has('w');
      const down = keys.has('arrowdown') || keys.has('s');
      const left = keys.has('arrowleft') || keys.has('a');
      const right = keys.has('arrowright') || keys.has('d');
      return {
        throttle: up ? 1 : (down ? -1 : 0),
        steer: (right ? 1 : 0) - (left ? 1 : 0),
        drift: keys.has('shift') || keys.has(' ')
      };
    }
  };

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    keys.add(k);
    if (k === 'r') onAction('restart');
    else if (k === 'h') onAction('help');
    else if (k === 'm') onAction('mute');
    else if (k === 'enter' || k === ' ') onAction('start');
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  const startBtn = document.getElementById('startBtn');
  const restartBtn = document.getElementById('restartBtn');
  if (startBtn) startBtn.addEventListener('click', () => onAction('start'));
  if (restartBtn) restartBtn.addEventListener('click', () => onAction('restart'));

  return input;
}
