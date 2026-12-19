// Le jeu : boucle, état du match, contrôle humain/IA, rendu.
import * as THREE from 'three';
import { AI_LEVELS } from '../ai/difficulty';
import { GoalieAI } from '../ai/goalie';
import { TeamAI } from '../ai/skater';
import { pollInput } from '../input/input';
import type { Skater } from '../physics/entities';
import { World, type GoalScored } from '../physics/world';
import { createArena, type Arena } from '../render/arena';
import { CameraRig } from '../render/camera';
import { loadArenaGLB, type GLBArena } from '../render/arenaGLB';
import { Snow, Bloom, buildNeonTubes } from '../render/ambience';
import { getArena, type ArenaDef, type ArenaId } from './arenas';
import { GoalieView, PuckView, SkaterView } from '../render/players';
import { PowerupView } from '../render/powerupView';
import { FIXED_DT, MATCH } from './constants';
import { events } from './events';
import { Powerups, type PowerupKind } from './powerups';
import { getTeam, TEAMS, type TeamInfo } from './teams';
import { emptyIntent, type Intent, type MatchConfig, type MatchPhase, type TeamSide } from './types';

export interface SkaterState {
  id: number; team: TeamSide; x: number; y: number; vx: number; vy: number; facing: number;
  sprint: number; shotCharge: number; hasPuck: boolean; knockedDown: boolean; human: number;
}

export interface GameState {
  phase: MatchPhase;
  paused: boolean;
  /** true quand la patinoire joue une démo IA contre IA derrière le menu. */
  demo: boolean;
  config: MatchConfig | null;
  score: [number, number];
  timeRemaining: number;
  overtime: boolean;
  teams: [TeamInfo, TeamInfo];
  skaters: SkaterState[];
  goalies: { id: number; team: TeamSide; x: number; y: number }[];
  puck: { x: number; y: number; vx: number; vy: number; height: number; carrierId: number | null; onFire: boolean };
  /** Bonus posé sur la glace, ou null. */
  powerup: { kind: PowerupKind; x: number; y: number } | null;
  /** Arène affichée (voir core/arenas.ts). */
  arena: ArenaId;
  /** Effets en cours. */
  effects: { kind: PowerupKind; team: TeamSide; playerId: number | null; remaining: number }[];
}

export class Game {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly rig: CameraRig;
  get camera() { return this.rig.camera; }

  world = new World();
  readonly powerups = new Powerups(this.world);
  private arena!: Arena & { setTeams?: GLBArena['setTeams'] };
  private skaterViews: SkaterView[] = [];
  private goalieViews: GoalieView[] = [];
  private puckView!: PuckView;
  private powerupView!: PowerupView;
  private teamAI: [TeamAI, TeamAI];
  private goalieAI: [GoalieAI, GoalieAI];
  private teamGroup = new THREE.Group();
  // arène / ambiance
  private arenaId: ArenaId = 'stadium';
  private arenaCache = new Map<ArenaId, Promise<{ arena: GLBArena; fallback: boolean } | null>>();
  private lights!: { hemi: THREE.HemisphereLight; sun: THREE.DirectionalLight; fill: THREE.DirectionalLight };
  private snow: Snow | null = null;
  private neonTubes: THREE.Group | null = null;
  private bloom: Bloom | null = null;

  // état du match
  private phase: MatchPhase = 'idle';
  private paused = false;
  private demo = true;
  private config: MatchConfig | null = null;
  private score: [number, number] = [0, 0];
  private timeRemaining = MATCH.defaultSeconds;
  private overtime = false;
  private teams: [TeamInfo, TeamInfo] = [TEAMS[0], TEAMS[1]];
  private phaseTimer = 0;
  private lastTickSecond = -1;
  /** humain -> équipe (null = ne joue pas) */
  private humanTeams: [TeamSide | null, TeamSide | null] = [null, null];

  // temps
  private accumulator = 0;
  private hitstopTimer = 0;
  private slowScale = 1;
  private slowTimer = 0;
  private excitement = 0.1;
  private celebrateZoom = 0;
  private frameHandlers = new Set<(dt: number) => void>();
  private pendingEdges: [Intent, Intent] = [emptyIntent(), emptyIntent()];
  private lastTime = performance.now();

  constructor(private container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);
    this.rig = new CameraRig(container.clientWidth / container.clientHeight);

    this.teamAI = [new TeamAI(0, AI_LEVELS.normal), new TeamAI(1, AI_LEVELS.normal)];
    this.goalieAI = [new GoalieAI(this.world.goalies[0], AI_LEVELS.normal.goalie), new GoalieAI(this.world.goalies[1], AI_LEVELS.normal.goalie)];
    this.world.onGoal = (g) => this.handleGoal(g);

    this.setupScene();
    this.listen();
    window.addEventListener('resize', () => this.resize());
    this.startDemo();
    requestAnimationFrame(this.frame);
  }

  // ================================================================= API publique
  get state(): GameState {
    const w = this.world;
    return {
      phase: this.phase, paused: this.paused, demo: this.demo, config: this.config,
      score: [...this.score] as [number, number], timeRemaining: this.timeRemaining, overtime: this.overtime,
      teams: this.teams,
      skaters: w.skaters.map((s) => ({
        id: s.id, team: s.team, x: s.x, y: s.y, vx: s.vx, vy: s.vy, facing: s.facing, sprint: s.sprint,
        shotCharge: s.shotCharge, hasPuck: w.puck.carrier === s, knockedDown: s.knockdown > 0, human: s.human,
      })),
      goalies: w.goalies.map((g) => ({ id: g.id, team: g.team, x: g.x, y: g.y })),
      puck: { x: w.puck.x, y: w.puck.y, vx: w.puck.vx, vy: w.puck.vy, height: w.puck.height, carrierId: w.puck.carrier?.id ?? null, onFire: w.puck.onFire > 0 },
      powerup: w.item ? { kind: w.item.kind as PowerupKind, x: w.item.x, y: w.item.y } : null,
      arena: this.arenaId,
      effects: this.powerups.effects.map((e) => ({ ...e })),
    };
  }

  startMatch(config: MatchConfig) {
    this.config = config;
    this.demo = false;
    this.powerups.reset();
    this.powerups.enabled = config.powerups;
    this.paused = false;
    this.score = [0, 0];
    this.overtime = false;
    this.timeRemaining = config.format.type === 'time' ? config.format.seconds : Infinity;
    this.lastTickSecond = -1;
    this.setArena(config.arena ?? 'stadium');
    this.applyTeams([getTeam(config.teams[0]), getTeam(config.teams[1])]);

    const diff = AI_LEVELS[config.difficulty];
    const normal = AI_LEVELS.normal;
    if (config.mode === 'solo') this.humanTeams = [0, null];
    else if (config.mode === 'versus') this.humanTeams = [0, 1];
    else this.humanTeams = [0, 0];
    // l'équipe des humains a des coéquipiers "normal", l'adversaire suit la difficulté
    for (const t of [0, 1] as TeamSide[]) {
      const hasHuman = this.humanTeams.includes(t);
      const params = config.mode === 'versus' ? normal : hasHuman ? normal : diff;
      this.teamAI[t].params = params;
      this.goalieAI[t].params = config.mode === 'versus' ? diff.goalie : hasHuman ? normal.goalie : diff.goalie;
      this.goalieAI[t].apply();
      this.teamAI[t].reset();
    }
    this.assignInitialHumans();
    events.emit('match:start', { config });
    this.beginFaceoff();
  }

  pause() {
    if (this.paused || this.demo || this.phase === 'ended') return;
    this.paused = true; events.emit('match:pause', {});
  }
  resume() { if (!this.paused) return; this.paused = false; this.lastTime = performance.now(); events.emit('match:resume', {}); }
  togglePause() { this.paused ? this.resume() : this.pause(); }

  quitToMenu() {
    const wasMatch = !this.demo;
    this.paused = false;
    this.startDemo();
    if (wasMatch) events.emit('match:quit', {});
  }

  hitstop(seconds: number) { this.hitstopTimer = Math.max(this.hitstopTimer, seconds); }
  slowMotion(scale: number, seconds: number) { this.slowScale = scale; this.slowTimer = seconds; }
  shake(amount: number) { this.rig.shake(amount); }
  onFrame(fn: (dt: number) => void) { this.frameHandlers.add(fn); return () => { this.frameHandlers.delete(fn); }; }

  worldToScreen(x: number, y: number, h = 0) {
    const v = new THREE.Vector3(x, h, y).project(this.camera);
    const r = this.renderer.domElement.getBoundingClientRect();
    return { x: r.left + (v.x * 0.5 + 0.5) * r.width, y: r.top + (-v.y * 0.5 + 0.5) * r.height, visible: v.z < 1 };
  }

  /** Utilisé par le power-up "gardien géant" et "gel" plus tard. */
  setGoalieReach(team: TeamSide, reach: number) { this.world.goalies[team].reach = reach; }
  setTeamSpeed(team: TeamSide, mult: number) { this.world.teamSpeed[team] = mult; }

  // ================================================================= scène
  private setupScene() {
    this.scene.background = new THREE.Color(0x0b1020);
    this.scene.fog = new THREE.Fog(0x0b1020, 60, 140);
    const hemi = new THREE.HemisphereLight(0xdfefff, 0x2a3350, 1.1);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(-8, 30, 14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -24; sc.right = 24; sc.top = 14; sc.bottom = -14; sc.near = 1; sc.far = 80;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);
    const fill = new THREE.DirectionalLight(0x9ec9ff, 0.5);
    fill.position.set(10, 20, -20);
    this.scene.add(fill);
    this.lights = { hemi, sun, fill };

    this.arena = createArena();
    this.scene.add(this.arena.group);
    this.scene.add(this.teamGroup);
    this.puckView = new PuckView(this.world.puck);
    this.scene.add(this.puckView.group);
    this.powerupView = new PowerupView(this.world);
    this.scene.add(this.powerupView.group);
    this.buildPlayerViews();
  }

  private buildPlayerViews() {
    for (const v of this.skaterViews) { this.teamGroup.remove(v.group); this.scene.remove(v.decorations); }
    for (const v of this.goalieViews) this.teamGroup.remove(v.group);
    this.skaterViews = this.world.skaters.map((s) => {
      const v = new SkaterView(s, this.teams[s.team]);
      this.teamGroup.add(v.group); v.attachDecorations(this.scene);
      return v;
    });
    this.goalieViews = this.world.goalies.map((g) => {
      const v = new GoalieView(g, this.teams[g.team]);
      this.teamGroup.add(v.group);
      return v;
    });
  }

  private applyTeams(t: [TeamInfo, TeamInfo]) {
    if (t[0].id === this.teams[0].id && t[1].id === this.teams[1].id && this.skaterViews.length) return;
    this.teams = t;
    this.arena?.setTeams?.(t[0], t[1]);
    this.buildPlayerViews();
  }

  /** Remplace l'arène procédurale par celle du chantier Blender. */
  useArena(a: GLBArena) {
    this.scene.remove(this.arena.group);
    this.arena = a;
    this.scene.add(a.group);
    a.setTeams(this.teams[0], this.teams[1]);
  }

  /**
   * Change d'arène : éclairage, ambiance (neige / néon + bloom), effet de jeu et modèle 3D.
   * Appelé par startMatch avec config.arena ; l'UI peut aussi l'appeler pour un aperçu derrière le menu.
   * Si arena_lake.glb / arena_neon.glb manque, le stade sert de repli (habillé pour l'occasion).
   */
  setArena(id: ArenaId) {
    const def = getArena(id);
    const changed = def.id !== this.arenaId || !this.arenaCache.has(def.id);
    this.arenaId = def.id;
    this.applyArenaLook(def, false);
    Object.assign(this.world.mods, def.gameplay);
    if (!changed) return;
    events.emit('arena:change', { arena: def.id, ready: false });
    this.loadArena(def).then((r) => {
      if (!r || this.arenaId !== def.id) return;
      this.useArena(r.arena);
      this.applyArenaLook(def, r.fallback);
      events.emit('arena:change', { arena: def.id, ready: true });
    }).catch((err) => console.warn('[arena]', def.id, err));
  }

  private loadArena(def: ArenaDef) {
    let p = this.arenaCache.get(def.id);
    if (!p) {
      p = (async () => {
        const real = await loadArenaGLB({ file: def.file, seats: def.seats, crowdHats: def.crowdHats, emissiveScale: def.emissiveScale, emissiveRules: def.emissiveRules });
        if (real) return { arena: real, fallback: false };
        if (def.id === 'stadium') return null;
        // repli tant que le chantier Blender n'a pas livré l'arène
        const lake = def.id === 'lake';
        const fb = await loadArenaGLB({
          file: 'arena.glb',
          seats: lake ? null : 'arena_seats.json',
          tints: lake ? { Ice: 0xc9def2, Floor: 0xeef3f8, BoardOuter: 0x6b4a32, Ads: 0x8a6a50 } : { Ice: 0x14102a, Floor: 0x07040f, BoardWhite: 0x1a1430, BoardOuter: 0x120c22, StandWall: 0x0a0618 },
          hide: lake ? ['Stands', 'Seats', 'StandFront', 'Walkway', 'Banners', 'BoardAds'] : ['Banners'],
        });
        return fb ? { arena: fb, fallback: true } : null;
      })();
      this.arenaCache.set(def.id, p);
    }
    return p;
  }

  private applyArenaLook(def: ArenaDef, fallback: boolean) {
    const L = def.lighting;
    (this.scene.background as THREE.Color).setHex(L.background);
    const fog = this.scene.fog as THREE.Fog;
    fog.color.setHex(L.fog[0]); fog.near = L.fog[1]; fog.far = L.fog[2];
    this.lights.hemi.color.setHex(L.hemiSky); this.lights.hemi.groundColor.setHex(L.hemiGround); this.lights.hemi.intensity = L.hemi;
    this.lights.sun.color.setHex(L.sunColor); this.lights.sun.intensity = L.sun;
    this.lights.fill.color.setHex(L.fillColor); this.lights.fill.intensity = L.fill;
    this.renderer.toneMappingExposure = L.exposure;
    // neige
    if (def.snow && !this.snow) { this.snow = new Snow(); this.scene.add(this.snow.points); }
    if (!def.snow && this.snow) { this.scene.remove(this.snow.points); this.snow.points.geometry.dispose(); this.snow = null; }
    // néons de repli (le vrai arena_neon.glb a les siens)
    const wantTubes = def.bloom && fallback;
    if (wantTubes && !this.neonTubes) { this.neonTubes = buildNeonTubes(); this.scene.add(this.neonTubes); }
    if (!wantTubes && this.neonTubes) { this.scene.remove(this.neonTubes); this.neonTubes = null; }
    // bloom seulement en néon (coûte un peu de GPU)
    if (def.bloom && !this.bloom) this.bloom = new Bloom(this.renderer, this.scene, this.camera);
    if (!def.bloom && this.bloom) { this.bloom.composer.dispose(); this.bloom = null; }
  }

  /** À appeler quand les modèles GLB ont fini de charger. */
  refreshModels() { this.buildPlayerViews(); }

  private resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    this.renderer.setSize(w, h);
    this.bloom?.setSize(w, h);
    this.rig.resize(w / h);
  }

  // ================================================================= déroulé du match
  private startDemo() {
    this.demo = true;
    this.powerups.reset();
    this.powerups.enabled = false;
    this.config = null;
    this.score = [0, 0];
    this.overtime = false;
    this.humanTeams = [null, null];
    for (const s of this.world.skaters) s.human = -1;
    for (const t of [0, 1] as TeamSide[]) { this.teamAI[t].params = AI_LEVELS.normal; this.goalieAI[t].params = AI_LEVELS.normal.goalie; this.goalieAI[t].apply(); }
    const a = Math.floor(Math.random() * TEAMS.length);
    this.applyTeams([TEAMS[a], TEAMS[(a + 1 + Math.floor(Math.random() * (TEAMS.length - 1))) % TEAMS.length]]);
    this.beginFaceoff();
  }

  private beginFaceoff() {
    this.powerups.clearItem();
    this.world.resetFaceoff();
    for (const gl of this.world.goalies) gl.anim = 'idle';
    this.goalieAI.forEach((g) => g.reset());
    this.world.frozen = true;
    this.phase = 'faceoff';
    this.phaseTimer = MATCH.faceoffCountdown;
    this.rig.snap(0, 0);
    events.emit('faceoff', { countdown: MATCH.faceoffCountdown });
  }

  private handleGoal(g: GoalScored) {
    if (this.phase !== 'playing') return;
    this.score[g.team]++;
    const p = this.world.puck;
    const golden = this.overtime;
    this.phase = 'goal';
    this.phaseTimer = MATCH.goalCelebration;
    this.excitement = 1;
    this.celebrateZoom = 0.25;
    this.hitstop(0.08);
    this.slowMotion(0.3, 0.9);
    this.shake(0.6);
    for (const s of this.world.skaters) if (s.team === g.team && s.knockdown <= 0) s.setAnim('celebrate');
    events.emit('goal', {
      team: g.team, scorerId: g.scorer?.id ?? null, assistId: g.assist?.id ?? null, score: [...this.score] as [number, number],
      goldenGoal: golden, x: p.x, y: p.y, speed: g.speed,
    });
  }

  private endMatch() {
    this.phase = 'ended';
    this.world.frozen = true;
    const winner: TeamSide | null = this.score[0] > this.score[1] ? 0 : this.score[1] > this.score[0] ? 1 : null;
    for (const s of this.world.skaters) if (winner !== null && s.team === winner) s.setAnim('celebrate');
    if (winner !== null) { const gl = this.world.goalies[winner]; gl.anim = 'celebrate'; gl.animTime = 0; }
    events.emit('match:end', { score: [...this.score] as [number, number], winner, config: this.config! });
  }

  private matchOverAfterGoal(): boolean {
    if (!this.config || this.demo) return false;
    if (this.overtime) return true;
    if (this.config.format.type === 'goals') return Math.max(...this.score) >= this.config.format.target;
    return false;
  }

  private updatePhase(dt: number) {
    switch (this.phase) {
      case 'faceoff':
        this.phaseTimer -= dt;
        if (this.phaseTimer <= 0) {
          this.phase = 'playing';
          this.world.frozen = false;
          events.emit('faceoff:drop', {});
        }
        break;
      case 'playing':
        if (!this.demo && this.config?.format.type === 'time' && !this.overtime) {
          this.timeRemaining = Math.max(0, this.timeRemaining - dt);
          const sec = Math.ceil(this.timeRemaining);
          if (sec !== this.lastTickSecond) { this.lastTickSecond = sec; events.emit('clock:tick', { remaining: sec }); }
          if (this.timeRemaining <= 0) {
            if (this.score[0] === this.score[1]) { this.overtime = true; events.emit('overtime', {}); this.beginFaceoff(); }
            else this.endMatch();
          }
        }
        break;
      case 'goal':
        this.phaseTimer -= dt;
        if (this.phaseTimer <= 0) {
          if (this.matchOverAfterGoal()) this.endMatch();
          else this.beginFaceoff();
        }
        break;
    }
  }

  // ================================================================= contrôle humain
  private assignInitialHumans() {
    for (const s of this.world.skaters) s.human = -1;
    const [t0, t1] = this.humanTeams;
    if (t0 !== null) this.world.teamSkaters(t0)[0].human = 0;
    if (t1 !== null) {
      const mates = this.world.teamSkaters(t1);
      (t1 === t0 ? mates[1] : mates[0]).human = 1;
    }
  }

  private controlled(h: number): Skater | null { return this.world.skaters.find((s) => s.human === h) ?? null; }

  private switchTo(h: number, s: Skater) {
    const cur = this.controlled(h);
    if (cur === s) return;
    if (s.human >= 0) return; // déjà contrôlé par l'autre humain
    if (cur) { cur.human = -1; cur.intent = emptyIntent(); }
    s.human = h;
    events.emit('player:switch', { human: h, playerId: s.id });
  }

  private onPickup(playerId: number) {
    const s = this.world.byId(playerId);
    if (!s || s.human >= 0) return;
    const humans = ([0, 1] as const).filter((h) => this.humanTeams[h] === s.team);
    if (humans.length === 0) return;
    let h: number = humans[0];
    if (humans.length === 2) {
      // en coop : celui qui a fait la passe prend le receveur, sinon le plus proche
      const passer = this.world.puck.lastPasser;
      if (passer && passer.human >= 0 && passer.team === s.team) h = passer.human;
      else {
        const d = (hh: number) => { const c = this.controlled(hh); return c ? Math.hypot(c.x - s.x, c.y - s.y) : Infinity; };
        h = d(0) <= d(1) ? 0 : 1;
      }
    }
    this.switchTo(h, s);
  }

  private manualSwitch(h: number) {
    const team = this.humanTeams[h];
    if (team === null) return;
    if (this.world.possession() === team) return; // seulement en défense
    const p = this.world.puck;
    const cands = this.world.teamSkaters(team).filter((s) => s.human < 0);
    if (!cands.length) return;
    cands.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
    this.switchTo(h, cands[0]);
  }

  private listen() {
    events.on('pickup', (e) => this.onPickup(e.playerId));
    events.on('check', (e) => {
      this.hitstop(0.04 + e.force * 0.08);
      this.shake(0.25 + e.force * 0.45);
      this.excitement = Math.max(this.excitement, 0.2 + e.force * 0.15);
    });
    events.on('shot', (e) => { if (e.power > 0.8) this.shake(0.15 + (e.power - 0.8)); });
    events.on('puck:post', (e) => { if (e.speed > 15) { this.shake(0.2); this.excitement = Math.max(this.excitement, 0.35); } });
    events.on('save', (e) => { if (e.speed > 20) this.excitement = Math.max(this.excitement, 0.25); });
  }

  // ================================================================= boucle
  private frame = (now: number) => {
    requestAnimationFrame(this.frame);
    const realDt = Math.min(0.1, (now - this.lastTime) / 1000);
    this.lastTime = now;

    const input = pollInput();
    if (input.pause && !this.demo && this.phase !== 'ended') this.togglePause();

    if (!this.paused) {
      // fronts montants gardés jusqu'au prochain pas de simulation
      for (const h of [0, 1] as const) {
        const e = this.pendingEdges[h], i = input.intents[h];
        e.pass ||= i.pass; e.check ||= i.check; e.switchPlayer ||= i.switchPlayer;
      }
      this.simulate(realDt, input.intents);
    }

    this.render(realDt);
    for (const fn of this.frameHandlers) { try { fn(realDt); } catch (err) { console.error(err); } }
  };

  private simulate(realDt: number, intents: [Intent, Intent]) {
    if (this.hitstopTimer > 0) { this.hitstopTimer -= realDt; return; }
    let scale = 1;
    if (this.slowTimer > 0) { this.slowTimer -= realDt; scale = this.slowScale; }
    this.accumulator += realDt * scale;
    let steps = 0;
    while (this.accumulator >= FIXED_DT && steps < 10) {
      this.accumulator -= FIXED_DT;
      steps++;
      this.step(FIXED_DT, intents);
    }
    if (steps >= 10) this.accumulator = 0;
  }

  private step(dt: number, intents: [Intent, Intent]) {
    this.updatePhase(dt);
    if (this.phase === 'ended') { this.world.step(dt); return; }

    // humains
    for (const h of [0, 1] as const) {
      if (this.humanTeams[h] === null) continue;
      const it: Intent = { ...intents[h], pass: this.pendingEdges[h].pass, check: this.pendingEdges[h].check, switchPlayer: this.pendingEdges[h].switchPlayer };
      this.pendingEdges[h] = emptyIntent();
      if (it.switchPlayer && this.phase === 'playing') this.manualSwitch(h);
      const s = this.controlled(h);
      if (s) s.intent = this.phase === 'goal' ? emptyIntent() : it;
    }
    // IA
    if (this.phase === 'playing' || this.phase === 'faceoff') {
      this.teamAI[0].update(this.world, dt);
      this.teamAI[1].update(this.world, dt);
    } else {
      for (const s of this.world.skaters) if (s.human < 0) s.intent = emptyIntent();
    }
    this.goalieAI[0].update(this.world, dt);
    this.goalieAI[1].update(this.world, dt);
    this.world.step(dt);
    this.powerups.update(dt, this.phase === 'playing');
  }

  private render(dt: number) {
    const p = this.world.puck;
    this.excitement += (0.1 - this.excitement) * (1 - Math.exp(-0.35 * dt));
    this.celebrateZoom *= Math.exp(-0.8 * dt);
    this.arena.update(dt, this.excitement);
    const animDt = this.paused ? 0 : dt * (this.slowTimer > 0 ? this.slowScale : 1) * (this.hitstopTimer > 0 ? 0 : 1);
    for (const v of this.skaterViews) { v.grip = this.world.teamGrip[v.skater.team]; v.update(animDt); }
    this.powerupView.update(animDt);
    for (const v of this.goalieViews) v.update(animDt);
    this.puckView.update(animDt);
    this.rig.update(p.x, p.y, p.speed, dt, this.celebrateZoom);
    this.snow?.update(dt);
    if (this.bloom) this.bloom.render(dt);
    else this.renderer.render(this.scene, this.camera);
  }
}
