// Caméra qui suit le palet (patinoire horizontale), avec zoom dynamique et secousses.
import * as THREE from 'three';
import { RINK } from '../core/constants';

const PITCH = THREE.MathUtils.degToRad(58);

export class CameraRig {
  camera: THREE.PerspectiveCamera;
  private focus = new THREE.Vector3();
  private zoom = 1;
  private trauma = 0;
  private time = 0;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(38, aspect, 0.5, 800);
    this.place(0, 0, 1, 0);
  }

  shake(amount: number) { this.trauma = Math.min(1, this.trauma + amount); }

  resize(aspect: number) { this.camera.aspect = aspect; this.camera.updateProjectionMatrix(); }

  /** Distance pour voir environ `halfExtent` mètres de part et d'autre horizontalement. */
  private distanceFor(halfExtent: number) {
    const vfov = THREE.MathUtils.degToRad(this.camera.fov);
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * this.camera.aspect);
    const byWidth = halfExtent / Math.tan(hfov / 2);
    // garder aussi toute la largeur de la patinoire visible verticalement
    const byHeight = (RINK.halfWidth + 1) / Math.tan(vfov / 2) * 0.85;
    return Math.max(byWidth, byHeight);
  }

  /**
   * px, py : position du palet. speed : sa vitesse. dt : temps réel.
   * zoomBoost : > 0 pour zoomer (célébration), < 0 pour dézoomer.
   */
  update(px: number, py: number, speed: number, dt: number, zoomBoost = 0) {
    this.time += dt;
    const nearGoal = THREE.MathUtils.clamp((Math.abs(px) - 8) / 8, 0, 1);
    const targetZoom = THREE.MathUtils.clamp(1 + speed / 120 - nearGoal * 0.1 - zoomBoost, 0.6, 1.25);
    this.zoom += (targetZoom - this.zoom) * (1 - Math.exp(-2 * dt));
    const fx = THREE.MathUtils.clamp(px, -RINK.halfLength + 9, RINK.halfLength - 9);
    const fy = THREE.MathUtils.clamp(py * 0.5, -3.5, 3.5);
    const k = 1 - Math.exp(-4 * dt);
    this.focus.x += (fx - this.focus.x) * k;
    this.focus.z += (fy - this.focus.z) * k;
    this.place(this.focus.x, this.focus.z, this.zoom, dt);
  }

  snap(px: number, py: number) {
    this.focus.set(THREE.MathUtils.clamp(px, -RINK.halfLength + 9, RINK.halfLength - 9), 0, py * 0.35);
  }

  private place(fx: number, fz: number, zoom: number, dt: number) {
    const d = this.distanceFor(13) * zoom;
    const cam = this.camera;
    cam.position.set(fx, Math.sin(PITCH) * d, fz + Math.cos(PITCH) * d);
    cam.lookAt(fx, 0, fz - 0.6);
    if (this.trauma > 0) {
      const s = this.trauma * this.trauma;
      const t = this.time * 40;
      cam.position.x += (Math.sin(t * 1.3) + Math.sin(t * 2.1)) * 0.25 * s;
      cam.position.y += Math.sin(t * 1.7 + 1) * 0.3 * s;
      cam.position.z += Math.sin(t * 1.1 + 2) * 0.2 * s;
      cam.rotateZ(Math.sin(t * 0.9) * 0.012 * s);
      this.trauma = Math.max(0, this.trauma - dt * 1.6);
    }
  }
}
