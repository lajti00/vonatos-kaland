import * as THREE from 'three';

export function createHud(camera) {
  const $ = (id) => document.getElementById(id);
  const el = {
    stars: $('stars'), points: $('points'), seats: $('seats'), puzzles: $('puzzles'),
    toast: $('toast'), warning: $('warning'), hint: $('hint'), station: $('stationLabel'),
    switchPanel: $('switchPanel'), switchDist: $('switchDist'), left: $('leftBtn'), right: $('rightBtn'),
    speedNum: $('speedNum'), speedFill: $('speedFill'), floaters: $('floaters'),
  };

  // Üzenetsor: egymás után jelennek meg; a sürgős azonnal.
  const queue = [];
  let toastT = 0;
  function showToast(m) { el.toast.textContent = m.msg; el.toast.classList.add('show'); toastT = m.dur; }
  function toast(msg, dur = 2.5, urgent = false) {
    const m = { msg, dur };
    if (urgent || toastT <= 0) { queue.length = 0; showToast(m); } else if (queue.length < 3) queue.push(m);
  }

  function setText(node, text) {
    if (node._t === text) return;
    node._t = text;
    if (text) node.textContent = text;
    node.classList.toggle('show', !!text);
  }
  const warn = (msg) => setText(el.warning, msg);
  function hint(h) {
    setText(el.hint, h ? h.text : null);
    if (h) el.hint.style.borderColor = h.color;
  }
  function setStation(st) {
    setText(el.station, st ? `🚉 ${st.name}` : null);
    if (st) el.station.style.borderColor = st.color;
  }

  let lastSeats = '';
  function setStats(state) {
    el.stars.textContent = state.stars;
    el.points.textContent = state.points;
    el.puzzles.textContent = state.puzzles || 0;
    const key = state.onboard.map((s) => s.color).join(',') + '|' + state.cap;
    if (key === lastSeats) return;
    lastSeats = key;
    el.seats.innerHTML = '';
    for (let i = 0; i < state.cap; i++) {
      const d = document.createElement('div');
      d.className = 'seat';
      const st = state.onboard[i];
      if (st) { d.style.background = st.color; d.title = st.name; }
      el.seats.appendChild(d);
    }
  }

  function setSwitch(info, isLeft) {
    el.switchDist.textContent = info ? `${Math.round(info.dist)} m` : '';
    el.left.classList.toggle('active', !!info && isLeft);
    el.right.classList.toggle('active', !!info && !isLeft);
    el.switchPanel.classList.toggle('near', !!info && info.dist < 80);
  }

  function setSpeed(speed, max, reverse = false) {
    el.speedNum.textContent = (reverse ? '↩ ' : '') + Math.round(speed * 3.6);
    el.speedNum.parentElement.parentElement.classList.toggle('reverse', reverse);
    el.speedFill.style.width = `${(speed / max) * 100}%`;
  }

  const floaters = [];
  function floatText(text, pos, color) {
    const d = document.createElement('div');
    d.className = 'floater';
    d.textContent = text;
    if (color) d.style.color = color;
    el.floaters.appendChild(d);
    floaters.push({ d, pos: pos.clone(), t: 0 });
  }

  const v = new THREE.Vector3();
  function update(dt) {
    if (toastT > 0) {
      toastT -= dt;
      if (toastT <= 0) {
        if (queue.length) showToast(queue.shift());
        else el.toast.classList.remove('show');
      }
    }
    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i];
      f.t += dt;
      f.pos.y += dt * 2;
      v.copy(f.pos).project(camera);
      if (f.t > 1.4 || v.z > 1) { f.d.remove(); floaters.splice(i, 1); continue; }
      const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight;
      f.d.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
      f.d.style.opacity = String(1 - Math.max(0, f.t - 0.8) / 0.6);
    }
  }

  return { toast, warn, hint, setStation, setStats, setSwitch, setSpeed, floatText, update };
}
