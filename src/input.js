// Billentyűzet + érintőgombok (egérrel is kattinthatók).
export function createInput(h) {
  const keys = new Set();
  const btn = { gas: false, brake: false };

  addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    keys.add(e.code);
    if (e.repeat) return;
    switch (e.code) {
      case 'ArrowLeft': case 'KeyA': h.switch('left'); break;
      case 'ArrowRight': case 'KeyD': h.switch('right'); break;
      case 'KeyH': case 'Space': h.hornDown(); break;
      case 'KeyC': h.camera(); break;
      case 'KeyE': case 'Enter': h.rock?.(); break;
    }
  });
  addEventListener('keyup', (e) => {
    keys.delete(e.code);
    if (e.code === 'KeyH' || e.code === 'Space') h.hornUp();
  });
  addEventListener('blur', () => { keys.clear(); btn.gas = btn.brake = false; h.hornUp(); });

  function press(id, down, up) {
    const b = document.getElementById(id);
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      b.classList.add('pressed');
      try { b.setPointerCapture(e.pointerId); } catch { /* nem minden böngésző */ }
      down();
    });
    const off = () => { if (b.classList.contains('pressed')) { b.classList.remove('pressed'); up?.(); } };
    b.addEventListener('pointerup', off);
    b.addEventListener('pointercancel', off);
    b.addEventListener('lostpointercapture', off);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  press('gasBtn', () => { btn.gas = true; }, () => { btn.gas = false; });
  press('brakeBtn', () => { btn.brake = true; }, () => { btn.brake = false; });
  press('hornBtn', h.hornDown, h.hornUp);
  press('leftBtn', () => h.switch('left'));
  press('rightBtn', () => h.switch('right'));
  press('camBtn', h.camera);
  press('rockBtn', () => h.rock?.());

  return {
    get gas() { return btn.gas || keys.has('ArrowUp') || keys.has('KeyW'); },
    get brake() { return btn.brake || keys.has('ArrowDown') || keys.has('KeyS'); },
  };
}
