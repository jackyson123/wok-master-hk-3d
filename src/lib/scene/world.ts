import * as THREE from "three";
import {
  GOLDEN_HIGH,
  TOSS_ANIM_TIME,
  WOK_REST_Y,
  WOK_RIM_Y,
} from "@/lib/game/constants";
import { DISHES, DISH_ORDER } from "@/lib/game/dishes";
import { WokPhysics } from "@/lib/game/physics";
import type { GameSim } from "@/lib/game/simulation";
import type { DishId, PieceKind } from "@/lib/game/types";
import { Mats } from "@/lib/scene/materials";
import {
  addNeon,
  buildBucket,
  buildCrate,
  buildFoldingTable,
  buildGasCylinder,
  buildStall,
  buildStoolStack,
  buildStove,
  buildWok,
  createKit,
  type Kit,
  type WokRig,
} from "@/lib/scene/props";

export interface WorldDiagnostics {
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
  programs: number;
  dpr: number;
  width: number;
  height: number;
  contextLost: boolean;
  restores: number;
  camera: { x: number; y: number; z: number; fov: number };
}

export interface WorldOptions {
  quality?: "low" | "high";
}

export interface IngredientAudit {
  id: number;
  kind: PieceKind;
  state: string;
  group: number;
  sim: { x: number; y: number; z: number; rx: number; ry: number; rz: number };
  render: { x: number; y: number; z: number; rx: number; ry: number; rz: number; scale: number };
  /** |dot| of the sim quaternion and the rendered quaternion (1 = identical orientation). */
  rotDot: number;
  lag: number;
}

export interface WokScreen {
  x: number;
  y: number;
  visible: boolean;
}

/* ------------------------------------------------------------------ particles (additive sparks) */

const PARTICLE_CAP = 320;

class Particles {
  readonly points: THREE.Points;
  private readonly pos = new Float32Array(PARTICLE_CAP * 3);
  private readonly col = new Float32Array(PARTICLE_CAP * 3);
  private readonly size = new Float32Array(PARTICLE_CAP);
  private readonly alpha = new Float32Array(PARTICLE_CAP);
  private readonly data = Array.from({ length: PARTICLE_CAP }, () => ({
    active: false,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    grav: 0,
    life: 0,
    maxLife: 1,
    baseSize: 1,
    drag: 0,
  }));
  private cursor = 0;
  private geo: THREE.BufferGeometry;
  private mat: THREE.ShaderMaterial;

  constructor(map: THREE.Texture) {
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("aColor", new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("aSize", new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("aAlpha", new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: map } },
      vertexShader: `
        attribute float aSize;
        attribute float aAlpha;
        attribute vec3 aColor;
        varying float vAlpha;
        varying vec3 vColor;
        void main() {
          vAlpha = aAlpha;
          vColor = aColor;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * (260.0 / max(0.5, -mv.z));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        varying float vAlpha;
        varying vec3 vColor;
        void main() {
          vec4 t = texture2D(uMap, gl_PointCoord);
          gl_FragColor = vec4(vColor * t.rgb * t.a * vAlpha, 1.0);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 20;
  }

  spawn(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    baseSize: number,
    r: number,
    g: number,
    b: number,
    grav = 0,
    drag = 0,
  ): void {
    const p = this.data[this.cursor];
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % PARTICLE_CAP;
    p.active = true;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.grav = grav;
    p.life = life;
    p.maxLife = life;
    p.baseSize = baseSize;
    p.drag = drag;
    this.col[i * 3] = r;
    this.col[i * 3 + 1] = g;
    this.col[i * 3 + 2] = b;
  }

  update(dt: number): void {
    for (let i = 0; i < PARTICLE_CAP; i += 1) {
      const p = this.data[i];
      if (!p.active) {
        this.alpha[i] = 0;
        this.size[i] = 0;
        continue;
      }
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this.alpha[i] = 0;
        this.size[i] = 0;
        continue;
      }
      p.vy -= p.grav * dt;
      if (p.drag > 0) {
        const d = Math.max(0, 1 - p.drag * dt);
        p.vx *= d;
        p.vz *= d;
        p.vy *= d;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const k = p.life / p.maxLife;
      this.pos[i * 3] = p.x;
      this.pos[i * 3 + 1] = p.y;
      this.pos[i * 3 + 2] = p.z;
      this.alpha[i] = k * k;
      this.size[i] = p.baseSize * (0.55 + 0.65 * k);
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aColor.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
  }

  activeCount(): number {
    let c = 0;
    for (const p of this.data) if (p.active) c += 1;
    return c;
  }

  clear(): void {
    for (const p of this.data) p.active = false;
    this.alpha.fill(0);
    this.size.fill(0);
    this.geo.attributes.aSize.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
  }

  dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
  }
}

/* ------------------------------------------------------------------ smoke / steam (normal blend) */

const SMOKE_CAP = 96;

class Smoke {
  readonly points: THREE.Points;
  private readonly pos = new Float32Array(SMOKE_CAP * 3);
  private readonly col = new Float32Array(SMOKE_CAP * 3);
  private readonly size = new Float32Array(SMOKE_CAP);
  private readonly alpha = new Float32Array(SMOKE_CAP);
  private readonly data = Array.from({ length: SMOKE_CAP }, () => ({
    active: false,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    life: 0,
    maxLife: 1,
    baseSize: 1,
    grow: 1,
    peak: 0.5,
  }));
  private cursor = 0;
  private geo: THREE.BufferGeometry;
  private mat: THREE.ShaderMaterial;

  constructor(map: THREE.Texture) {
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("aColor", new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("aSize", new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("aAlpha", new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: map } },
      vertexShader: `
        attribute float aSize;
        attribute float aAlpha;
        attribute vec3 aColor;
        varying float vAlpha;
        varying vec3 vColor;
        void main() {
          vAlpha = aAlpha;
          vColor = aColor;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * (300.0 / max(0.5, -mv.z));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        varying float vAlpha;
        varying vec3 vColor;
        void main() {
          vec4 t = texture2D(uMap, gl_PointCoord);
          gl_FragColor = vec4(vColor, t.a * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      toneMapped: false,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 18;
  }

  spawn(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    baseSize: number,
    r: number,
    g: number,
    b: number,
    grow = 1.8,
    peak = 0.5,
  ): void {
    const p = this.data[this.cursor];
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % SMOKE_CAP;
    p.active = true;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.life = life;
    p.maxLife = life;
    p.baseSize = baseSize;
    p.grow = grow;
    p.peak = peak;
    this.col[i * 3] = r;
    this.col[i * 3 + 1] = g;
    this.col[i * 3 + 2] = b;
  }

  update(dt: number): void {
    for (let i = 0; i < SMOKE_CAP; i += 1) {
      const p = this.data[i];
      if (!p.active) {
        this.alpha[i] = 0;
        this.size[i] = 0;
        continue;
      }
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this.alpha[i] = 0;
        this.size[i] = 0;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const u = 1 - p.life / p.maxLife;
      const fade = Math.min(1, u * 6) * (1 - u) * (1 - u);
      this.pos[i * 3] = p.x;
      this.pos[i * 3 + 1] = p.y;
      this.pos[i * 3 + 2] = p.z;
      this.alpha[i] = fade * p.peak;
      this.size[i] = p.baseSize * (1 + (p.grow - 1) * u);
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aColor.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
  }

  activeCount(): number {
    let c = 0;
    for (const p of this.data) if (p.active) c += 1;
    return c;
  }

  clear(): void {
    for (const p of this.data) p.active = false;
    this.alpha.fill(0);
    this.size.fill(0);
    this.geo.attributes.aSize.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
  }

  dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
  }
}

/* ------------------------------------------------------------------ ingredient views */

interface IngredientView {
  dish: DishId;
  kind: PieceKind;
  mesh: THREE.InstancedMesh;
}

interface KindSpec {
  geo: THREE.BufferGeometry;
  mat: keyof Mats;
  scale: number;
  rot?: [number, number, number];
}

const KIND_SPECS: Record<PieceKind, KindSpec> = {
  rice: { geo: new THREE.CapsuleGeometry(0.055, 0.12, 3, 6), mat: "riceMat", scale: 1.3, rot: [0, 0, 0.5] },
  shrimp: { geo: new THREE.TorusGeometry(0.1, 0.045, 6, 10, Math.PI * 1.3), mat: "shrimpMat", scale: 1.26 },
  charsiu: { geo: new THREE.BoxGeometry(0.19, 0.14, 0.16), mat: "charsiuMat", scale: 1.28 },
  scallion: { geo: new THREE.CylinderGeometry(0.032, 0.032, 0.19, 6), mat: "scallionMat", scale: 1.3 },
  noodle: { geo: new THREE.BoxGeometry(0.4, 0.035, 0.12), mat: "noodleMat", scale: 1.16 },
  beef: { geo: new THREE.BoxGeometry(0.22, 0.045, 0.16), mat: "beefMat", scale: 1.28 },
  onion: { geo: new THREE.BoxGeometry(0.16, 0.04, 0.11), mat: "onionMat", scale: 1.28 },
  crab: { geo: new THREE.DodecahedronGeometry(0.2, 0), mat: "crabMat", scale: 1.32 },
  garlic: { geo: new THREE.BoxGeometry(0.12, 0.07, 0.1), mat: "garlicMat", scale: 1.35 },
  chili: { geo: new THREE.CapsuleGeometry(0.035, 0.13, 3, 6), mat: "chiliMat", scale: 1.3 },
};

/* ------------------------------------------------------------------ GameWorld */

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

export class GameWorld {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly mats: Mats;
  readonly kit: Kit;
  readonly wok: WokRig;

  private canvas: HTMLCanvasElement;
  private quality: "low" | "high";
  private width = 1;
  private height = 1;
  private clock = 0;
  private contextLost = false;
  private restores = 0;

  private particles: Particles;
  private smoke: Smoke;
  private wokGlowMat: THREE.SpriteMaterial;
  private wokGlow: THREE.Sprite;
  private heatDisc: THREE.Mesh;
  private heatDiscMat: THREE.MeshBasicMaterial;
  private burnerLight!: THREE.PointLight;
  private stallLight!: THREE.PointLight;
  private rimLight!: THREE.PointLight;
  private wokShadow: THREE.Mesh;
  private wokShadowMat: THREE.MeshBasicMaterial;
  private city!: THREE.Mesh;
  private sky!: THREE.Mesh;

  private ingredientViews: Map<DishId, Map<PieceKind, IngredientView>> = new Map();
  private allIngredientMeshes: THREE.InstancedMesh[] = [];
  private sharedGeos: THREE.BufferGeometry[] = [];

  private cam = { fx: 0, shake: 0 };
  private emitAcc = 0;
  private steamAcc = 0;
  private emberAcc = 0;
  private wasBurning = false;

  constructor(canvas: HTMLCanvasElement, opts: WorldOptions = {}) {
    this.canvas = canvas;
    this.quality = opts.quality ?? "high";

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: this.quality === "high",
      powerPreference: "high-performance",
      alpha: false,
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = false;
    this.renderer.info.autoReset = false;
    this.renderer.setClearColor(0x0a0a20, 1);

    this.scene.background = new THREE.Color(0x0a0a20);
    this.scene.fog = new THREE.Fog(0x1b1434, 20, 52);

    this.camera = new THREE.PerspectiveCamera(44, 1, 0.3, 220);
    this.camera.position.set(0, 5, 10);

    this.mats = new Mats();
    this.kit = createKit();

    this.buildLights();
    this.buildBackdrop();
    this.buildDiorama();
    this.wok = buildWok(this.mats);
    this.scene.add(this.wok.group);

    /* burner glow under the wok */
    this.wokGlowMat = new THREE.SpriteMaterial({
      map: this.mats.glowTex,
      color: 0x5c9bff,
      transparent: true,
      opacity: 0.6,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.wokGlow = new THREE.Sprite(this.wokGlowMat);
    this.wokGlow.position.set(0, 0.95, 0.1);
    this.wokGlow.scale.set(3.6, 2.6, 1);
    this.scene.add(this.wokGlow);

    this.heatDiscMat = new THREE.MeshBasicMaterial({
      map: this.mats.glowTex,
      color: 0xff6a2a,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.heatDisc = new THREE.Mesh(new THREE.CircleGeometry(0.78, 24), this.heatDiscMat);
    this.heatDisc.rotation.x = -Math.PI / 2;
    this.heatDisc.position.set(0, 0.705, 0);
    this.heatDisc.scale.set(1, 0.72, 1);
    this.scene.add(this.heatDisc);

    this.wokShadowMat = new THREE.MeshBasicMaterial({
      map: this.mats.blobTex,
      color: 0x05060f,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      toneMapped: false,
    });
    this.wokShadow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.3), this.wokShadowMat);
    this.wokShadow.rotation.x = -Math.PI / 2;
    this.wokShadow.position.set(0, 0.012, 0.1);
    this.scene.add(this.wokShadow);

    this.particles = new Particles(this.mats.starTex);
    this.scene.add(this.particles.points);
    this.smoke = new Smoke(this.mats.smokeTex);
    this.scene.add(this.smoke.points);

    this.buildIngredients();

    // start at 0×0 so the first resize() always configures the drawing buffer
    this.width = 0;
    this.height = 0;
    this.resize(Math.max(1, canvas.clientWidth || 1), Math.max(1, canvas.clientHeight || 1));

    canvas.addEventListener("webglcontextlost", this.onContextLost, false);
    canvas.addEventListener("webglcontextrestored", this.onContextRestored, false);
  }

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
  };

  private onContextRestored = (): void => {
    this.contextLost = false;
    this.restores += 1;
    this.mats.glowTex.needsUpdate = true;
    this.mats.starTex.needsUpdate = true;
    this.mats.smokeTex.needsUpdate = true;
    this.mats.blobTex.needsUpdate = true;
  };

  /* ------------------------------------------------------------------ build */

  private buildLights(): void {
    const hemi = new THREE.HemisphereLight(0x7b86cc, 0x2c1a14, 0.95);
    this.scene.add(hemi);

    // cool moonlight from the back-left for cel-shaded silhouettes
    const moon = new THREE.DirectionalLight(0x9fb4ff, 1.25);
    moon.position.set(-6, 10, 6);
    this.scene.add(moon);

    const key = new THREE.DirectionalLight(0xffe2b8, 1.15);
    key.position.set(4.5, 7, 7.5);
    this.scene.add(key);

    // warm wash from the stall's bulb strings
    this.stallLight = new THREE.PointLight(0xffb056, 42, 22, 1.6);
    this.stallLight.position.set(0, 4.2, -2.2);
    this.scene.add(this.stallLight);

    // burner / wok glow (colour follows the heat bar)
    this.burnerLight = new THREE.PointLight(0x5c9bff, 16, 9, 1.8);
    this.burnerLight.position.set(0, 1.25, 0.3);
    this.scene.add(this.burnerLight);

    // neon fill from the two side signs
    this.rimLight = new THREE.PointLight(0xff7a9a, 9, 12, 1.8);
    this.rimLight.position.set(-4.8, 4.4, -2.4);
    this.scene.add(this.rimLight);
  }

  private buildBackdrop(): void {
    const m = this.mats;

    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(95, 32, 16),
      new THREE.MeshBasicMaterial({ map: m.skyTex, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false }),
    );
    this.sky.position.set(0, 0, 0);
    this.scene.add(this.sky);

    this.city = new THREE.Mesh(
      new THREE.PlaneGeometry(86, 15),
      new THREE.MeshBasicMaterial({ map: m.cityTex, transparent: true, fog: false, depthWrite: false, toneMapped: false }),
    );
    this.city.position.set(0, 6.4, -34);
    this.scene.add(this.city);

    // pavement diorama slab
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(30, 0.5, 18),
      new THREE.MeshToonMaterial({ map: m.pavementTex, color: 0xbfc8e0, gradientMap: m.gradient }),
    );
    slab.position.set(0, -0.25, -3);
    this.scene.add(slab);
    // darker kerb edge at the very front (diorama cut edge)
    const kerb = new THREE.Mesh(new THREE.BoxGeometry(30, 0.24, 0.4), m.toon(0x3a3550));
    kerb.position.set(0, -0.36, 6.02);
    this.scene.add(kerb);

    // warm light pools on the wet pavement
    const poolMat = new THREE.MeshBasicMaterial({
      map: m.glowTex,
      color: 0xff9a3c,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(11, 4.6), poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0, 0.008, -2.2);
    this.scene.add(pool);
    const pool2 = new THREE.Mesh(new THREE.PlaneGeometry(5, 3), poolMat);
    pool2.rotation.x = -Math.PI / 2;
    pool2.position.set(-4.4, 0.01, -1.4);
    this.scene.add(pool2);
    const pool3 = new THREE.Mesh(new THREE.PlaneGeometry(5, 3), poolMat);
    pool3.rotation.x = -Math.PI / 2;
    pool3.position.set(4.6, 0.01, -1.5);
    this.scene.add(pool3);
  }

  private buildDiorama(): void {
    const m = this.mats;
    const kit = this.kit;

    /* green tin dai pai dong stall + bulbs + lanterns */
    const stall = buildStall(m, kit);
    this.scene.add(stall);

    /* gas range + flames (slides under the wok) */
    const stove = buildStove(m, kit);
    this.scene.add(stove);

    /* LPG cylinder beside the stove */
    const gas = buildGasCylinder(m);
    gas.position.set(-2.15, 0, 0.35);
    gas.rotation.y = -0.25;
    this.scene.add(gas);

    /* folding-table night supper sets left & right */
    const t1 = buildFoldingTable(m, false, 0);
    t1.position.set(-4.35, 0, -1.9);
    t1.rotation.y = 0.45;
    this.scene.add(t1);

    const t2 = buildFoldingTable(m, false, 1);
    t2.position.set(4.45, 0, -2.1);
    t2.rotation.y = -0.5;
    this.scene.add(t2);

    /* crate stacks, buckets, stacked stools */
    const c1 = buildCrate(m, "blue");
    c1.position.set(-6.0, 0, -2.9);
    c1.rotation.y = 0.2;
    this.scene.add(c1);
    const c2 = buildCrate(m, "red");
    c2.position.set(-6.0, 0.36, -2.9);
    c2.rotation.y = -0.1;
    this.scene.add(c2);
    const c3 = buildCrate(m, "blue");
    c3.position.set(6.05, 0, -3.0);
    c3.rotation.y = -0.25;
    this.scene.add(c3);
    const c4 = buildCrate(m, "red");
    c4.position.set(6.35, 0, -2.6);
    c4.rotation.y = 0.35;
    this.scene.add(c4);

    const bucket = buildBucket(m);
    bucket.position.set(2.35, 0, -2.55);
    this.scene.add(bucket);

    const stoolStack = buildStoolStack(m);
    stoolStack.position.set(-2.55, 0, -2.7);
    this.scene.add(stoolStack);

    /* blob shadows under tables */
    const shadowMat = new THREE.MeshBasicMaterial({
      map: m.blobTex,
      color: 0x05060f,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      toneMapped: false,
    });
    const shadows: [number, number, number][] = [
      [-4.35, -1.9, 2.2],
      [4.45, -2.1, 2.2],
    ];
    for (const [x, z, s] of shadows) {
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(s, s * 0.72), shadowMat);
      sh.rotation.x = -Math.PI / 2;
      sh.position.set(x, 0.006, z);
      this.scene.add(sh);
    }

    /* neon signs */
    addNeon(kit, m, {
      text: "大排檔",
      opts: { color: "#ff4d3a", color2: "#ffc53d", border: "#ff5a3c", bg: "#1b1220", fontSize: 108, pad: 30 },
      pos: [-0.4, 4.48, -3.82],
      width: 4.5,
      height: 1.2,
      glowColor: 0xff6a3c,
      flicker: 0.15,
      parent: this.scene,
    });
    addNeon(kit, m, {
      text: "明記小炒",
      opts: { vertical: true, color: "#4de8ff", color2: "#6ff2c9", border: "#4de8ff", bg: "#0e1a28", fontSize: 78, pad: 22, sub: "WOK HEI" },
      pos: [-5.55, 3.35, -3.62],
      width: 0.86,
      height: 2.7,
      glowColor: 0x3fd8ff,
      flicker: 0.42,
      parent: this.scene,
    });
    addNeon(kit, m, {
      text: "鑊氣",
      opts: { vertical: true, color: "#ffb347", color2: "#ff7a3c", border: "#ffb347", bg: "#23150c", fontSize: 94, pad: 24 },
      pos: [5.55, 3.45, -3.62],
      width: 0.98,
      height: 2.25,
      glowColor: 0xffa02e,
      flicker: 0.08,
      parent: this.scene,
    });
    addNeon(kit, m, {
      text: "宵夜",
      opts: { color: "#57ff9a", border: "#57ff9a", bg: "#0d2118", fontSize: 88, pad: 22, sub: "OPEN LATE" },
      pos: [2.85, 3.45, -3.2],
      width: 1.5,
      height: 0.98,
      glowColor: 0x3dff8a,
      flicker: 0.5,
      parent: this.scene,
    });
    addNeon(kit, m, {
      text: "WOK HEI",
      opts: { color: "#ff5ac8", border: "#ff5ac8", bg: "#22102a", fontSize: 64, pad: 20 },
      pos: [-3.1, 3.25, -3.2],
      width: 1.55,
      height: 0.56,
      glowColor: 0xff4fc0,
      flicker: 0.22,
      parent: this.scene,
    });
  }

  private buildIngredients(): void {
    const m = this.mats;
    for (const dishId of DISH_ORDER) {
      const cfg = DISHES[dishId];
      const counts = new Map<PieceKind, number>();
      for (const k of cfg.pieces) counts.set(k, (counts.get(k) ?? 0) + 1);
      const views = new Map<PieceKind, IngredientView>();
      for (const [kind, cap] of counts) {
        const spec = KIND_SPECS[kind];
        const mat = m[spec.mat] as THREE.Material;
        const mesh = new THREE.InstancedMesh(spec.geo, mat, cap);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.frustumCulled = false;
        mesh.count = 0;
        mesh.visible = false;
        mesh.name = `ing:${dishId}:${kind}`;
        // hide unused instances from the very first frame
        for (let i = 0; i < cap; i += 1) {
          _m.makeScale(0, 0, 0);
          mesh.setMatrixAt(i, _m);
        }
        mesh.instanceMatrix.needsUpdate = true;
        this.scene.add(mesh);
        views.set(kind, { dish: dishId, kind, mesh });
        this.allIngredientMeshes.push(mesh);
        this.sharedGeos.push(spec.geo);
      }
      this.ingredientViews.set(dishId, views);
    }
  }

  /* ------------------------------------------------------------------ public API */

  resize(w: number, h: number): void {
    const width = Math.max(1, Math.round(w));
    const height = Math.max(1, Math.round(h));
    if (width === this.width && height === this.height) return;
    this.width = width;
    this.height = height;
    const dpr = this.quality === "high" ? Math.min(window.devicePixelRatio || 1, 1.75) : 1;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  snapCamera(wokX = 0): void {
    this.cam.fx = wokX * 0.3;
    this.cam.shake = 0;
  }

  shake(amount: number): void {
    this.cam.shake = Math.max(this.cam.shake, amount);
  }

  resetEffects(): void {
    this.particles.clear();
    this.smoke.clear();
    this.cam.shake = 0;
  }

  /* ------------------------------------------------------------------ bursts */

  burst(kind: "catch" | "golden" | "fever" | "burn" | "miss" | "plate" | "start", x: number, y: number, z: number): void {
    const P = this.particles;
    if (kind === "catch") {
      for (let i = 0; i < 7; i += 1) {
        const a = Math.random() * Math.PI * 2;
        const sp = 0.5 + Math.random() * 1.1;
        P.spawn(x, y + 0.05, z, Math.cos(a) * sp, 0.9 + Math.random() * 1.3, Math.sin(a) * sp * 0.6, 0.4 + Math.random() * 0.25, 1.5 + Math.random(), 1.0, 0.82, 0.42, 4.2, 0.8);
      }
      return;
    }
    if (kind === "golden") {
      for (let i = 0; i < 30; i += 1) {
        const a = Math.random() * Math.PI * 2;
        const sp = 1.2 + Math.random() * 2.4;
        P.spawn(x + Math.cos(a) * 0.4, y + 0.1, z + Math.sin(a) * 0.25, Math.cos(a) * sp, 2.2 + Math.random() * 3.0, Math.sin(a) * sp * 0.7, 0.6 + Math.random() * 0.4, 2.0 + Math.random() * 1.4, 1.0, 0.78, 0.3, 7.5, 0.4);
      }
      return;
    }
    if (kind === "fever") {
      for (let i = 0; i < 46; i += 1) {
        const a = (i / 46) * Math.PI * 2;
        const sp = 1.4 + Math.random() * 2.8;
        P.spawn(x + Math.cos(a) * 0.5, y + 0.2, z + Math.sin(a) * 0.3, Math.cos(a) * sp, 1.8 + Math.random() * 3.6, Math.sin(a) * sp * 0.7, 0.7 + Math.random() * 0.5, 2.4 + Math.random() * 1.5, 1.0, 0.66, 0.2, 5.2, 0.5);
      }
      return;
    }
    if (kind === "burn") {
      for (let i = 0; i < 12; i += 1) {
        const a = Math.random() * Math.PI * 2;
        P.spawn(x + Math.cos(a) * 0.4, y + 0.1, z + Math.sin(a) * 0.3, Math.cos(a) * 0.7, 1.2 + Math.random() * 1.2, Math.sin(a) * 0.5, 0.5 + Math.random() * 0.3, 2.0, 1.0, 0.35, 0.15, 3.2, 0.8);
      }
      return;
    }
    if (kind === "miss") {
      for (let i = 0; i < 5; i += 1) {
        P.spawn(x, 0.12, z, (Math.random() - 0.5) * 1.4, 0.8 + Math.random() * 1.2, (Math.random() - 0.5) * 1.0, 0.32 + Math.random() * 0.2, 1.4, 0.7, 0.75, 0.95, 5.2, 1.2);
      }
      return;
    }
    if (kind === "plate") {
      for (let i = 0; i < 26; i += 1) {
        const a = Math.random() * Math.PI * 2;
        P.spawn(x + Math.cos(a) * 0.4, 1.3 + Math.random() * 0.4, z + Math.sin(a) * 0.2, Math.cos(a) * (0.8 + Math.random() * 1.6), 1.8 + Math.random() * 2.6, (Math.random() - 0.5) * 0.8, 0.65 + Math.random() * 0.35, 2.0, 0.55, 1.0, 0.85, 4.5, 0.6);
      }
      return;
    }
    // start
    for (let i = 0; i < 24; i += 1) {
      const a = Math.random() * Math.PI * 2;
      P.spawn(x + Math.cos(a) * 0.4, 1.05, z + Math.sin(a) * 0.25, Math.cos(a) * (0.8 + Math.random() * 1.4), 1.4 + Math.random() * 2.0, Math.sin(a) * 0.6, 0.5 + Math.random() * 0.3, 1.8, 1.0, 0.8, 0.4, 5.0, 0.6);
    }
  }

  /** Continuous golden embers while Wok Hei Fever is burning. */
  feverEmbers(wokX: number, dt: number): void {
    this.emberAcc += dt;
    while (this.emberAcc > 0.03) {
      this.emberAcc -= 0.03;
      const a = Math.random() * Math.PI * 2;
      const r = 0.4 + Math.random() * 1.1;
      this.particles.spawn(
        wokX + Math.cos(a) * r,
        0.95 + Math.random() * 0.3,
        Math.sin(a) * r * 0.6,
        Math.cos(a) * 0.6,
        1.5 + Math.random() * 2.2,
        Math.sin(a) * 0.4,
        0.6 + Math.random() * 0.5,
        2.0 + Math.random() * 1.4,
        1.0,
        0.72,
        0.28,
        2.2,
        0.4,
      );
    }
  }

  /* ------------------------------------------------------------------ frame */

  sync(sim: GameSim, dtRaw: number, elapsed: number, render = true): void {
    if (this.contextLost) return;
    const dt = Math.max(0, Math.min(0.05, dtRaw));
    this.clock += dt;
    const t = elapsed + this.clock * 0.0; // deterministic clock for wobbles

    const heat = sim.phase === "title" ? 0.42 : sim.heat;

    // follow the wok gently with the camera
    const followTarget = sim.wokX * 0.3;
    const k = 1 - Math.exp(-dt * 5.5);
    this.cam.fx += (followTarget - this.cam.fx) * k;
    this.updateCamera(sim, dt, elapsed);

    // wok position, slide lean and toss flip
    this.wok.group.position.x = sim.wokX;
    const flipT = sim.tossAnim > 0 ? 1 - sim.tossAnim / TOSS_ANIM_TIME : 0;
    const flip = sim.tossAnim > 0 ? Math.sin(Math.min(1, flipT) * Math.PI) : 0;
    this.wok.tiltPivot.rotation.x = flip * 0.42;
    this.wok.tiltPivot.rotation.z = THREE.MathUtils.clamp(-sim.wokVx * 0.035, -0.14, 0.14);
    this.wok.tiltPivot.position.y = flip * 0.16;
    this.wok.tiltPivot.position.z = flip * 0.08;

    this.wokGlow.position.x = sim.wokX;
    this.wokShadow.position.x = sim.wokX;
    this.heatDisc.position.x = sim.wokX;

    // burner flame / glow colour follows the heat bar
    const burning = heat >= 0.999;
    const fever = sim.fever;
    const cLow = new THREE.Color(0x4f8cff);
    const cMid = new THREE.Color(0xff8a2e);
    const cHot = new THREE.Color(0xff2f1e);
    const cFever = new THREE.Color(0xffc23c);
    const hotCol = new THREE.Color();
    if (fever) hotCol.copy(cFever);
    else if (heat < 0.6) hotCol.copy(cLow).lerp(cMid, heat / 0.6);
    else hotCol.copy(cMid).lerp(cHot, Math.min(1, (heat - 0.6) / 0.4));
    this.wokGlowMat.color.copy(hotCol);
    this.wokGlowMat.opacity = fever ? 0.72 + 0.12 * Math.sin(t * 12) : 0.34 + heat * 0.42;
    this.wokGlow.scale.set(3.4 + heat * 0.8, 2.4 + heat * 0.5, 1);
    this.burnerLight.color.copy(hotCol);
    this.burnerLight.intensity = (fever ? 26 : 12 + heat * 16) + Math.sin(t * 17) * 1.6;
    this.burnerLight.position.x = sim.wokX;
    this.heatDiscMat.opacity = Math.max(0, (heat - 0.45)) * 0.75;

    // flame tongues dance, taller as the wok gets hotter
    for (const f of this.kit.flames) {
      const flick = 0.72 + 0.26 * Math.sin(t * (8.5 + (f.phase % 3)) + f.phase * 2.7) + 0.1 * Math.sin(t * 23 + f.phase);
      const boost = f.hot ? 0.5 + heat * 1.1 : 0.7 + heat * 0.75;
      f.mesh.scale.y = Math.max(0.3, Math.min(1.9, flick * boost * (fever ? 1.3 : 1)));
      const w = 0.85 + heat * 0.3;
      f.mesh.scale.x = w;
      f.mesh.scale.z = w;
    }
    if (burning !== this.wasBurning) this.wasBurning = burning;

    // bulbs, neons, lanterns ambient motion
    for (const b of this.kit.bulbs) {
      const pulse = 0.86 + 0.14 * Math.sin(t * 2.6 + b.phase);
      b.glow.scale.setScalar(0.95 * pulse + heat * 0.06);
      b.bulb.scale.setScalar(0.94 + 0.08 * pulse);
    }
    for (const n of this.kit.neons) {
      let op = 0.94 + 0.06 * Math.sin(t * 3 + n.phase);
      if (n.flicker > 0) {
        const f = Math.sin(t * (11 + n.flicker * 9) + n.phase) * Math.sin(t * 2.3 + n.phase * 2.1);
        if (f > 1 - n.flicker * 0.35) op = 0.35 + 0.3 * Math.abs(f);
      }
      n.mat.opacity = op;
      n.glow.material.opacity = 0.42 * op;
    }
    for (const s of this.kit.sways) {
      s.obj.rotation[s.axis] = Math.sin(t * 1.15 + s.phase) * s.amp;
    }
    this.stallLight.intensity = 42 + Math.sin(t * 2.1) * 2.5;
    this.rimLight.intensity = 9 * (0.9 + 0.1 * Math.sin(t * 5.2));

    // city & sky drift slightly (parallax on camera x)
    this.city.position.x = this.cam.fx * 0.5;
    this.sky.position.x = this.cam.fx * 0.3;

    // ingredients: copy every piece's physics pose into its instanced mesh this frame
    this.syncIngredients(sim, elapsed);

    // smoke & steam emission
    this.emitSmoke(sim, dt, t, heat);

    this.particles.update(dt);
    this.smoke.update(dt);

    if (render) this.render();
  }

  private updateCamera(sim: GameSim, dt: number, elapsed: number): void {
    const aspect = this.width / Math.max(1, this.height);
    const portrait = aspect < 0.6;
    const narrow = aspect < 0.9;
    const fov = portrait ? 50 : narrow ? 46 : 44;
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    const halfW = portrait ? 3.05 : narrow ? 4.65 : 6.2;
    const tan = Math.tan(THREE.MathUtils.degToRad(fov / 2));
    const dist = THREE.MathUtils.clamp(halfW / (tan * aspect), 5.5, 22);
    const pitch = THREE.MathUtils.degToRad(portrait ? 19 : narrow ? 18 : 18.5);
    const lookX = this.cam.fx;
    const lookY = (portrait ? 2.05 : 1.85) + Math.sin(elapsed * 0.7) * 0.03;
    const lookZ = -0.7;

    const shake = this.cam.shake;
    const sx = (Math.random() - 0.5) * shake * 0.5;
    const sy = (Math.random() - 0.5) * shake * 0.4;
    this.camera.position.set(lookX + sx, lookY + Math.sin(pitch) * dist + sy, lookZ + Math.cos(pitch) * dist);
    this.camera.lookAt(lookX, lookY, lookZ);
    if (sim.phase === "title") this.camera.rotation.z += Math.sin(elapsed * 0.35) * 0.004;
    this.cam.shake = Math.max(0, this.cam.shake - dt * 2.8);
  }

  private syncIngredients(sim: GameSim, elapsed: number): void {
    const activeViews = this.ingredientViews.get(sim.dish);
    for (const mesh of this.allIngredientMeshes) mesh.visible = false;
    if (!activeViews) return;
    const cfg = DISHES[sim.dish];
    // group index counters (pieces are stored in kind order)
    for (const [, view] of activeViews) {
      view.mesh.visible = false;
      view.mesh.count = 0;
    }
    const counts = new Map<PieceKind, number>();
    for (const p of sim.physics.pieces) {
      const view = activeViews.get(p.kind);
      if (!view) continue;
      const spec = KIND_SPECS[p.kind];
      const wp = WokPhysics.worldPos(p, sim.wokX, elapsed);
      // tiny extra jiggle while resting in a moving hot wok
      const y = wp.y;
      let rx = p.state === "ready" ? p.baseRx : p.rx;
      const ry = p.state === "ready" ? p.baseRy : p.ry;
      let rz = p.state === "ready" ? p.baseRz : p.rz;
      if (p.state === "ready") {
        rx += Math.sin(elapsed * 9 + p.id) * 0.05 * (0.4 + sim.heat);
        rz += Math.cos(elapsed * 8 + p.id * 1.3) * 0.05 * (0.4 + sim.heat);
      }
      if (spec.rot) {
        _e.set(rx + spec.rot[0], ry + spec.rot[1], rz + spec.rot[2]);
      } else {
        _e.set(rx, ry, rz);
      }
      _q.setFromEuler(_e);
      _p.set(wp.x, y, wp.z);
      // hide a piece only once it has been respawned-ready far from the wok? keep all visible
      const scale = spec.scale;
      _s.set(scale, scale, scale);
      _m.compose(_p, _q, _s);
      const idx = p.group;
      view.mesh.setMatrixAt(idx, _m);
      counts.set(p.kind, Math.max(counts.get(p.kind) ?? 0, idx + 1));
    }
    for (const [kind, count] of counts) {
      const view = activeViews.get(kind);
      if (!view) continue;
      view.mesh.count = count;
      view.mesh.visible = true;
      view.mesh.instanceMatrix.needsUpdate = true;
    }
    void cfg;
  }

  private emitSmoke(sim: GameSim, dt: number, t: number, heat: number): void {
    const wokX = sim.wokX;
    // sizzling steam from the wok while cooking
    this.steamAcc += dt;
    const steamRate = 0.11;
    while (this.steamAcc > steamRate) {
      this.steamAcc -= steamRate;
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 0.65;
      if (heat >= 0.985) {
        // 燶底: black smoke billowing up
        this.smoke.spawn(
          wokX + Math.cos(a) * r,
          WOK_RIM_Y - 0.1,
          Math.sin(a) * r * 0.6,
          (Math.random() - 0.5) * 0.5 + 0.25,
          1.1 + Math.random() * 0.9,
          (Math.random() - 0.5) * 0.3,
          1.6 + Math.random() * 0.6,
          2.2 + Math.random() * 1.2,
          0.06,
          0.05,
          0.07,
          2.4,
          0.78,
        );
      } else {
        const warm = 0.72 + heat * 0.26;
        this.smoke.spawn(
          wokX + Math.cos(a) * r,
          WOK_RIM_Y + 0.05,
          Math.sin(a) * r * 0.6,
          (Math.random() - 0.5) * 0.5 + 0.35,
          0.85 + Math.random() * 0.75 + heat * 0.6,
          (Math.random() - 0.5) * 0.3,
          1.1 + Math.random() * 0.6,
          1.1 + Math.random() * 0.8,
          warm,
          warm * 0.92,
          warm * 0.82,
          2.2,
          0.22 + heat * 0.12,
        );
      }
    }
    // stall vent steam
    const vent = this.kit.steamVents[Math.floor(t * 1.5) % this.kit.steamVents.length];
    this.emitAcc += dt;
    if (vent && this.emitAcc > 0.22) {
      this.emitAcc = 0;
      this.smoke.spawn(
        vent.x + (Math.random() - 0.5) * 0.15,
        vent.y,
        vent.z,
        (Math.random() - 0.5) * 0.25,
        0.5 + Math.random() * 0.4,
        0.1,
        1.8 + Math.random(),
        0.9 + Math.random() * 0.5,
        0.95,
        0.9,
        0.86,
        2.4,
        0.3,
      );
    }
    // sparse embers lifting off the burner
    if (heat > 0.5 && Math.random() < dt * (heat > 0.95 ? 26 : 9)) {
      this.particles.spawn(
        wokX + (Math.random() - 0.5) * 1.2,
        0.85 + Math.random() * 0.3,
        (Math.random() - 0.5) * 0.6,
        (Math.random() - 0.5) * 0.6,
        1.0 + Math.random() * 1.4,
        (Math.random() - 0.5) * 0.4,
        0.5 + Math.random() * 0.4,
        1.6 + Math.random() * 1.0,
        1.0,
        heat > 0.95 ? 0.35 : 0.72,
        0.22,
        1.8,
        0.5,
      );
    }
  }

  render(): void {
    if (this.contextLost) return;
    this.renderer.info.reset();
    this.renderer.render(this.scene, this.camera);
  }

  /* ------------------------------------------------------------------ debug / audit */

  diagnostics(): WorldDiagnostics {
    const info = this.renderer.info;
    return {
      calls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      programs: info.programs?.length ?? 0,
      dpr: this.renderer.getPixelRatio(),
      width: this.width,
      height: this.height,
      contextLost: this.contextLost,
      restores: this.restores,
      camera: {
        x: Number(this.camera.position.x.toFixed(3)),
        y: Number(this.camera.position.y.toFixed(3)),
        z: Number(this.camera.position.z.toFixed(3)),
        fov: Number(this.camera.fov.toFixed(2)),
      },
    };
  }

  poolStats(): { ingredientMeshes: number; visibleIngredientMeshes: number; activeParticles: number; activeSmoke: number; sceneChildren: number; wokVisible: boolean } {
    let visible = 0;
    for (const mesh of this.allIngredientMeshes) if (mesh.visible && mesh.count > 0) visible += 1;
    return {
      ingredientMeshes: this.allIngredientMeshes.length,
      visibleIngredientMeshes: visible,
      activeParticles: this.particles.activeCount(),
      activeSmoke: this.smoke.activeCount(),
      sceneChildren: this.scene.children.length,
      wokVisible: this.wok.group.visible,
    };
  }

  /** Screen position of the wok centre (for pointer tests / tutorials). */
  wokScreen(): WokScreen {
    const v = new THREE.Vector3(this.wok.group.position.x, WOK_RIM_Y, 0);
    v.project(this.camera);
    return {
      x: Math.round(((v.x + 1) / 2) * this.width),
      y: Math.round(((1 - v.y) / 2) * this.height),
      visible: v.z < 1 && Math.abs(v.x) <= 1.05 && Math.abs(v.y) <= 1.05,
    };
  }

  /** How many world units span the screen width at the wok plane (for 1:1 finger dragging). */
  viewHalfWidth(): number {
    const aspect = this.width / Math.max(1, this.height);
    const portrait = aspect < 0.6;
    const narrow = aspect < 0.9;
    return portrait ? 3.05 : narrow ? 4.65 : 6.2;
  }

  /** Read back every active ingredient's instanced-mesh matrix and compare with the sim. */
  ingredientAudit(sim: GameSim): IngredientAudit[] {
    const views = this.ingredientViews.get(sim.dish);
    const out: IngredientAudit[] = [];
    if (!views) return out;
    for (const p of sim.physics.pieces) {
      const view = views.get(p.kind);
      if (!view) continue;
      let rx = 0;
      let ry = 0;
      let rz = 0;
      let px = 0;
      let py = 0;
      let pz = 0;
      let scale = 0;
      if (p.group < view.mesh.count) {
        view.mesh.getMatrixAt(p.group, _m);
        _m.decompose(_p, _q, _s);
        _e.setFromQuaternion(_q, "XYZ");
        px = _p.x;
        py = _p.y;
        pz = _p.z;
        rx = _e.x;
        ry = _e.y;
        rz = _e.z;
        scale = _s.x;
      }
      const simRot = p.state === "ready" ? { rx: p.baseRx, ry: p.baseRy, rz: p.baseRz } : { rx: p.rx, ry: p.ry, rz: p.rz };
      const simPos = p.state === "ready" ? { x: sim.wokX + p.restX, y: p.restY, z: p.restZ } : { x: p.x, y: p.y, z: p.z };
      // the expected orientation includes the per-kind decorative base rotation
      const off = KIND_SPECS[p.kind].rot ?? [0, 0, 0];
      const ex = { rx: simRot.rx + off[0], ry: simRot.ry + off[1], rz: simRot.rz + off[2] };
      _e.set(ex.rx, ex.ry, ex.rz);
      const expectedQ = new THREE.Quaternion().setFromEuler(_e);
      const rotDot = Math.abs(expectedQ.dot(_q));
      // ready pieces carry a tiny jiggle so only position lag in x/z is compared for them
      const lag = p.state === "ready" ? Math.hypot(px - simPos.x, pz - simPos.z) : Math.hypot(px - simPos.x, py - simPos.y, pz - simPos.z);
      out.push({
        id: p.id,
        kind: p.kind,
        state: p.state,
        group: p.group,
        sim: { x: simPos.x, y: simPos.y, z: simPos.z, rx: ex.rx, ry: ex.ry, rz: ex.rz },
        render: { x: px, y: py, z: pz, rx, ry, rz, scale },
        rotDot: Number(rotDot.toFixed(5)),
        lag: Number(lag.toFixed(4)),
      });
    }
    return out;
  }

  dispose(): void {
    this.canvas.removeEventListener("webglcontextlost", this.onContextLost);
    this.canvas.removeEventListener("webglcontextrestored", this.onContextRestored);
    this.particles.dispose();
    this.smoke.dispose();
    this.wokGlowMat.dispose();
    this.heatDiscMat.dispose();
    this.wokShadowMat.dispose();
    // dispose every geometry built for the diorama (materials/textures live in Mats)
    const geos = new Set<THREE.BufferGeometry>(this.sharedGeos);
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) geos.add(mesh.geometry);
    });
    for (const g of geos) g.dispose();
    this.mats.dispose();
    this.renderer.dispose();
  }
}

/** Convenience constant for the HUD / tests. */
export const WOK_REST_HEIGHT = WOK_REST_Y;
export const GOLDEN_DANGER_LINE = GOLDEN_HIGH;
