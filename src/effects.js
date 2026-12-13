import * as THREE from 'three';

// Egyszerű részecske-készlet (füst, szikrák).
export class Particles {
  constructor(scene, { count = 60, color = 0xffffff, geo = null, gravity = 0, drag = 1.2 } = {}) {
    const g = geo || new THREE.IcosahedronGeometry(0.6, 0);
    this.gravity = gravity;
    this.drag = drag;
    this.items = [];
    this.i = 0;
    for (let k = 0; k < count; k++) {
      const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color, emissive: new THREE.Color(color).multiplyScalar(0.45), transparent: true, opacity: 0, flatShading: true, depthWrite: false }));
      m.visible = false;
      scene.add(m);
      this.items.push({ m, life: 0, max: 1, vel: new THREE.Vector3(), s0: 1, s1: 1, op: 1 });
    }
  }

  spawn(pos, vel, { life = 2, s0 = 0.6, s1 = 2.4, opacity = 0.9 } = {}) {
    const it = this.items[this.i];
    this.i = (this.i + 1) % this.items.length;
    it.m.position.copy(pos);
    it.vel.copy(vel);
    it.life = 0; it.max = life; it.s0 = s0; it.s1 = s1; it.op = opacity;
    it.m.visible = true;
    it.m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
  }

  burst(pos, n, speed = 6, opts = {}) {
    for (let k = 0; k < n; k++) {
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8 + 0.4, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.5 + Math.random() * 0.5));
      this.spawn(pos, v, opts);
    }
  }

  // camera megadásakor a kamerához közeli részecskék elhalványulnak,
  // így a füst nem takarja el a látóteret.
  update(dt, camera = null, fadeNear = 0, fadeFar = 0) {
    for (const it of this.items) {
      if (!it.m.visible) continue;
      it.life += dt;
      const k = it.life / it.max;
      if (k >= 1) { it.m.visible = false; continue; }
      it.m.position.addScaledVector(it.vel, dt);
      it.vel.multiplyScalar(Math.max(0, 1 - dt * this.drag));
      it.vel.y += this.gravity * dt;
      it.m.scale.setScalar(it.s0 + (it.s1 - it.s0) * k);
      let op = it.op * (1 - k) * Math.min(1, k * 6); // lágy megjelenés és eltűnés
      if (camera) op *= THREE.MathUtils.smoothstep(it.m.position.distanceTo(camera.position), fadeNear, fadeFar);
      it.m.material.opacity = op;
      it.m.visible = op > 0.01 || k < 0.2;
      it.m.rotation.y += dt;
    }
  }
}
