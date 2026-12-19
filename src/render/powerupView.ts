// Visuel du bonus posé sur la glace : jeton qui tourne et flotte, avec un halo au sol.
import * as THREE from 'three';
import { POWERUP_INFO, type PowerupKind } from '../core/powerups';
import type { World } from '../physics/world';

const ICONS: Record<PowerupKind, string> = { superShot: '🔥', turbo: '⚡', giantGoalie: '🧤', freeze: '❄️' };

function iconTexture(kind: PowerupKind) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const col = '#' + POWERUP_INFO[kind].color.toString(16).padStart(6, '0');
  const grad = g.createRadialGradient(128, 110, 20, 128, 128, 128);
  grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.35, col); grad.addColorStop(1, '#1a1f3a');
  g.fillStyle = grad; g.beginPath(); g.arc(128, 128, 122, 0, Math.PI * 2); g.fill();
  g.lineWidth = 12; g.strokeStyle = '#ffffff'; g.stroke();
  g.font = '130px system-ui, "Apple Color Emoji", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(ICONS[kind], 128, 138);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class PowerupView {
  group = new THREE.Group();
  private token: THREE.Mesh;
  private halo: THREE.Mesh;
  private light: THREE.PointLight;
  private textures = new Map<PowerupKind, THREE.CanvasTexture>();
  private current: PowerupKind | null = null;
  private t = 0;
  private appear = 0;

  constructor(private world: World) {
    const faceMat = new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.1, emissive: 0xffffff, emissiveIntensity: 0.25 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, metalness: 0.6 });
    // cylindre : faces avec l'icône, tranche métallique
    this.token = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.1, 40), [rimMat, faceMat, faceMat]);
    this.token.rotation.x = Math.PI / 2;
    this.token.castShadow = true;
    this.halo = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.95, 40), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.halo.rotation.x = -Math.PI / 2; this.halo.position.y = 0.02;
    this.light = new THREE.PointLight(0xffffff, 3, 4, 2);
    this.light.position.y = 1;
    const spinner = new THREE.Group(); spinner.add(this.token);
    this.group.add(spinner, this.halo, this.light);
    this.group.visible = false;
  }

  private tex(kind: PowerupKind) {
    let t = this.textures.get(kind);
    if (!t) { t = iconTexture(kind); this.textures.set(kind, t); }
    return t;
  }

  update(dt: number) {
    const item = this.world.item;
    this.t += dt;
    if (!item) { this.group.visible = false; this.current = null; return; }
    const kind = item.kind as PowerupKind;
    if (kind !== this.current) {
      this.current = kind;
      this.appear = 0;
      const mats = this.token.material as THREE.MeshStandardMaterial[];
      const tex = this.tex(kind);
      for (const m of [mats[1], mats[2]]) { m.map = tex; m.emissiveMap = tex; m.needsUpdate = true; }
      const col = POWERUP_INFO[kind].color;
      (this.halo.material as THREE.MeshBasicMaterial).color.setHex(col);
      this.light.color.setHex(col);
    }
    this.appear = Math.min(1, this.appear + dt * 3);
    const pop = this.appear < 1 ? 1 + Math.sin(this.appear * Math.PI) * 0.4 : 1;
    this.group.visible = true;
    this.group.position.set(item.x, 0, item.y);
    const spinner = this.token.parent!;
    spinner.position.y = 0.75 + Math.sin(this.t * 3) * 0.12;
    spinner.rotation.y = this.t * 2.2;
    spinner.scale.setScalar(this.appear * pop);
    const pulse = 1 + Math.sin(this.t * 5) * 0.08;
    this.halo.scale.setScalar(pulse * this.appear);
  }
}
