import * as THREE from 'three';

/**
 * Traînée lumineuse derrière le palet : un ruban posé à plat sur la glace,
 * qui s'affine et s'efface vers la queue. Mélange additif, donc noir = invisible.
 * Plus le palet va vite, plus la traînée est longue et chaude (blanc → jaune → orange).
 */
export class PuckTrail {
  readonly mesh: THREE.Mesh;
  private n: number;
  private pts: THREE.Vector3[] = [];
  private positions: Float32Array;
  private colors: Float32Array;
  private geo: THREE.BufferGeometry;
  private intensity = 0;
  private sampleTimer = 0;
  private cold = new THREE.Color('#8fe3ff');
  private warm = new THREE.Color('#ffd23f');
  private hot = new THREE.Color('#ff5a1f');
  private tmp = new THREE.Color();
  /** Mode « super tir » (bonus) : traînée de feu. */
  fire = false;

  constructor(segments = 28, private width = 0.22) {
    this.n = segments;
    this.positions = new Float32Array(segments * 2 * 3);
    this.colors = new Float32Array(segments * 2 * 3);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3).setUsage(THREE.DynamicDrawUsage));
    const idx: number[] = [];
    for (let i = 0; i < segments - 1; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, b, c, b, d, c);
    }
    this.geo.setIndex(idx);
    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
  }

  reset(x = 0, y = 0.03, z = 0) {
    this.pts = Array.from({ length: this.n }, () => new THREE.Vector3(x, y, z));
    this.intensity = 0;
  }

  /** x, z : position sur la glace ; h : hauteur du palet ; speed en m/s. */
  update(dt: number, x: number, h: number, z: number, speed: number) {
    if (this.pts.length === 0) this.reset(x, h, z);
    else if ((x - this.pts[0].x) ** 2 + (z - this.pts[0].z) ** 2 > 9) this.reset(x, h, z); // palet replacé
    // Visible au-dessus de ~9 m/s (passes rapides, tirs).
    const target = this.fire ? 1 : Math.max(0, Math.min(1, (speed - 9) / 18));
    this.intensity += (target - this.intensity) * Math.min(1, dt * (target > this.intensity ? 20 : 5));

    // Échantillonne la position à 90 Hz pour une traînée régulière.
    this.sampleTimer += dt;
    const head = new THREE.Vector3(x, h + 0.03, z);
    if (this.sampleTimer >= 1 / 90) {
      this.sampleTimer = 0;
      this.pts.pop();
      this.pts.unshift(head);
    } else this.pts[0].copy(head);

    const heat = this.fire ? 1 : Math.max(0, Math.min(1, (speed - 18) / 18));
    const base = heat < 0.5 ? this.tmp.copy(this.cold).lerp(this.warm, heat * 2) : this.tmp.copy(this.warm).lerp(this.hot, (heat - 0.5) * 2);
    const r0 = base.r, g0 = base.g, b0 = base.b;

    for (let i = 0; i < this.n; i++) {
      const p = this.pts[i];
      const q = this.pts[Math.min(this.n - 1, i + 1)];
      const pr = this.pts[Math.max(0, i - 1)];
      // Direction locale, et perpendiculaire dans le plan de la glace.
      let dx = pr.x - q.x, dz = pr.z - q.z;
      const len = Math.hypot(dx, dz) || 1;
      dx /= len;
      dz /= len;
      const t = i / (this.n - 1);
      const w = this.width * (1 - t) * (0.6 + 0.6 * this.intensity) * (this.fire ? 1.6 : 1);
      const k = i * 6;
      this.positions[k] = p.x - dz * w;
      this.positions[k + 1] = p.y;
      this.positions[k + 2] = p.z + dx * w;
      this.positions[k + 3] = p.x + dz * w;
      this.positions[k + 4] = p.y;
      this.positions[k + 5] = p.z - dx * w;
      const a = this.intensity * Math.pow(1 - t, 1.6);
      for (const o of [0, 3]) {
        this.colors[k + o] = r0 * a;
        this.colors[k + o + 1] = g0 * a;
        this.colors[k + o + 2] = b0 * a;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
    this.mesh.visible = this.intensity > 0.01;
  }
}

/**
 * Petite traînée permanente derrière le palet, pour mieux le suivre des yeux.
 * Mélange normal (et pas additif) pour rester visible sur la glace blanche du stade et du lac ;
 * sur la glace sombre du néon elle passe en additif, plus lumineuse.
 * Sa longueur suit naturellement la vitesse : palet arrêté = traînée invisible.
 */
export class GlowTrail {
  readonly mesh: THREE.Mesh;
  private pts: THREE.Vector3[] = [];
  private positions: Float32Array;
  private colors: Float32Array;
  private geo: THREE.BufferGeometry;
  private mat: THREE.MeshBasicMaterial;
  private sampleTimer = 0;
  private color = new THREE.Color('#38c8ff');
  private alpha = 0.8;

  constructor(private n = 22, private width = 0.12) {
    this.positions = new Float32Array(n * 2 * 3);
    this.colors = new Float32Array(n * 2 * 4);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 4).setUsage(THREE.DynamicDrawUsage));
    const idx: number[] = [];
    for (let i = 0; i < n - 1; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, b, c, b, d, c);
    }
    this.geo.setIndex(idx);
    this.mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }

  /** Couleur et mode selon l'arène : cyan du palet ; mélange normal sur glace claire, additif sur glace sombre. */
  setArena(arena: string) {
    const dark = arena === 'neon';
    // assortie au liseré et au halo cyan du palet (0x38c8ff / 0x7fe4ff, voir render)
    this.color.set(dark ? '#7fe4ff' : '#38c8ff');
    this.alpha = dark ? 0.9 : 0.8;
    this.mat.blending = dark ? THREE.AdditiveBlending : THREE.NormalBlending;
    this.mat.needsUpdate = true;
  }

  reset(x = 0, y = 0.02, z = 0) {
    this.pts = Array.from({ length: this.n }, () => new THREE.Vector3(x, y, z));
  }

  update(dt: number, x: number, h: number, z: number) {
    if (this.pts.length === 0) this.reset(x, h, z);
    const head = new THREE.Vector3(x, h + 0.02, z);
    // Un saut énorme (remise en jeu, téléportation) : on repart de zéro pour ne pas tracer un trait à travers la patinoire.
    if (head.distanceToSquared(this.pts[0]) > 9) this.reset(head.x, head.y, head.z);
    this.sampleTimer += dt;
    if (this.sampleTimer >= 1 / 60) {
      this.sampleTimer = 0;
      this.pts.pop();
      this.pts.unshift(head);
    } else this.pts[0].copy(head);

    const { r, g, b } = this.color;
    for (let i = 0; i < this.n; i++) {
      const p = this.pts[i];
      const q = this.pts[Math.min(this.n - 1, i + 1)];
      const pr = this.pts[Math.max(0, i - 1)];
      let dx = pr.x - q.x, dz = pr.z - q.z;
      const len = Math.hypot(dx, dz) || 1;
      dx /= len;
      dz /= len;
      const t = i / (this.n - 1);
      const w = this.width * (1 - 0.7 * t);
      const k = i * 6;
      this.positions[k] = p.x - dz * w;
      this.positions[k + 1] = p.y;
      this.positions[k + 2] = p.z + dx * w;
      this.positions[k + 3] = p.x + dz * w;
      this.positions[k + 4] = p.y;
      this.positions[k + 5] = p.z - dx * w;
      const a = this.alpha * Math.pow(1 - t, 1.4);
      const c = i * 8;
      for (const o of [0, 4]) {
        this.colors[c + o] = r;
        this.colors[c + o + 1] = g;
        this.colors[c + o + 2] = b;
        this.colors[c + o + 3] = a;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
    this.mesh.visible = true;
  }
}
