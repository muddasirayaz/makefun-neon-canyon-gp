// Keyboard (arrows + WASD) and mouse steering. Mouse: hold and point —
// the car steers toward the pointer and accelerates while held.
export function makeInput(canvas) {
  const keys = new Set();
  const state = { up: false, down: false, left: false, right: false, mouseDown: false, mx: 0, my: 0, anyKey: false };
  const sync = () => {
    state.up = keys.has('arrowup') || keys.has('w');
    state.down = keys.has('arrowdown') || keys.has('s');
    state.left = keys.has('arrowleft') || keys.has('a');
    state.right = keys.has('arrowright') || keys.has('d');
  };
  addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    keys.add(k); state.anyKey = true; sync();
  });
  addEventListener('keyup', (e) => { keys.delete(e.key.toLowerCase()); sync(); });
  canvas.addEventListener('pointerdown', (e) => { state.mouseDown = true; state.mx = e.clientX; state.my = e.clientY; state.anyKey = true; });
  addEventListener('pointermove', (e) => { state.mx = e.clientX; state.my = e.clientY; });
  addEventListener('pointerup', () => { state.mouseDown = false; });
  return state;
}
