import * as THREE from 'three';

/**
 * Système de particules simple sur InstancedMesh (un seul draw call).
 * Chaque particule : position, vitesse, rotation, durée de vie, taille, couleur.
 */
export interface ParticleOptions {
  max: number;
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  gravity: number;
  /** Rebond sur la glace (y = 0) : 0 = colle, 1 = rebond parfait. */
  bounce: number;
  /** Freinage de l'air (par seconde). */
  drag: number;
  /** Les confettis flottent : la vitesse de chute est plafonnée. */
  terminalFall?: number;
  /** Petit balancement horizontal (confettis). */
  flutter?: number;
}

export interface Spawn {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  size: number;
  color: THREE.ColorRepresentation;
  spin?: number;
}

export class Particles {
  readonly mesh: THREE.InstancedMesh;
  private pos: Float32Array;
  private vel: Float32Array;
  private rot: Float32Array;
  private spin: Float32Array;
  private life: Float32Array;
  private maxLife: Float32Array;
  private size: Float32Array;
  private phase: Float32Array;
  private next = 0;
  private alive = 0;
  private dummy = new THREE.Object3D();
  private color = new THREE.Color();

  constructor(private o: ParticleOptions) {
    const n = o.max;
    this.mesh = new THREE.InstancedMesh(o.geometry, o.material, n);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.pos = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.rot = new Float32Array(n * 3);
    this.spin = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.maxLife = new Float32Array(n);
    this.size = new Float32Array(n);
    this.phase = new Float32Array(n);
    // Toutes les instances commencent invisibles.
    this.dummy.scale.setScalar(0);
    this.dummy.updateMatrix();
    for (let i = 0; i < n; i++) this.mesh.setMatrixAt(i, this.dummy.matrix);
    this.mesh.count = n;
  }

  spawn(s: Spawn) {
    const i = this.next;
    this.next = (this.next + 1) % this.o.max;
    const k = i * 3;
    this.pos[k] = s.x;
    this.pos[k + 1] = s.y;
    this.pos[k + 2] = s.z;
    this.vel[k] = s.vx;
    this.vel[k + 1] = s.vy;
    this.vel[k + 2] = s.vz;
    this.rot[k] = Math.random() * Math.PI * 2;
    this.rot[k + 1] = Math.random() * Math.PI * 2;
    this.rot[k + 2] = Math.random() * Math.PI * 2;
    const sp = s.spin ?? 8;
    this.spin[k] = (Math.random() - 0.5) * sp;
    this.spin[k + 1] = (Math.random() - 0.5) * sp;
    this.spin[k + 2] = (Math.random() - 0.5) * sp;
    this.life[i] = s.life;
    this.maxLife[i] = s.life;
    this.size[i] = s.size;
    this.phase[i] = Math.random() * Math.PI * 2;
    this.mesh.setColorAt(i, this.color.set(s.color));
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.alive = this.o.max; // on met tout à jour tant qu'il y a de l'activité
  }

  update(dt: number) {
    if (this.alive === 0) return;
    const { gravity, bounce, drag, terminalFall, flutter } = this.o;
    const damp = Math.exp(-drag * dt);
    let any = 0;
    for (let i = 0; i < this.o.max; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const k = i * 3;
      if (this.life[i] <= 0) {
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      any++;
      this.vel[k + 1] -= gravity * dt;
      if (terminalFall !== undefined && this.vel[k + 1] < -terminalFall) this.vel[k + 1] = -terminalFall;
      this.vel[k] *= damp;
      this.vel[k + 2] *= damp;
      let fx = 0, fz = 0;
      if (flutter) {
        this.phase[i] += dt * 6;
        fx = Math.sin(this.phase[i]) * flutter;
        fz = Math.cos(this.phase[i] * 0.7) * flutter;
      }
      this.pos[k] += (this.vel[k] + fx) * dt;
      this.pos[k + 1] += this.vel[k + 1] * dt;
      this.pos[k + 2] += (this.vel[k + 2] + fz) * dt;
      if (this.pos[k + 1] < 0.01) {
        this.pos[k + 1] = 0.01;
        if (this.vel[k + 1] < 0) this.vel[k + 1] *= -bounce;
        this.vel[k] *= 0.6;
        this.vel[k + 2] *= 0.6;
        this.spin[k] *= 0.5;
        this.spin[k + 2] *= 0.5;
      }
      this.rot[k] += this.spin[k] * dt;
      this.rot[k + 1] += this.spin[k + 1] * dt;
      this.rot[k + 2] += this.spin[k + 2] * dt;

      const t = this.life[i] / this.maxLife[i];
      // Pousse vite, puis rétrécit à la fin de sa vie.
      const scale = this.size[i] * Math.min(1, t * 4) * Math.min(1, (1 - t) * 12 + 0.3);
      this.dummy.position.set(this.pos[k], this.pos[k + 1], this.pos[k + 2]);
      this.dummy.rotation.set(this.rot[k], this.rot[k + 1], this.rot[k + 2]);
      this.dummy.scale.setScalar(scale);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (any === 0) this.alive = 0;
  }

  clear() {
    this.life.fill(0);
    this.dummy.scale.setScalar(0);
    this.dummy.updateMatrix();
    for (let i = 0; i < this.o.max; i++) this.mesh.setMatrixAt(i, this.dummy.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.alive = 0;
  }
}
