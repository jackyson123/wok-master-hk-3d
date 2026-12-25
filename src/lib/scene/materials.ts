import * as THREE from "three";
import {
  awningTexture,
  blobShadowTexture,
  cityTexture,
  glowTexture,
  menuBoardTexture,
  pavementTexture,
  skyTexture,
  smokeTexture,
  starTexture,
  tinTexture,
  toonGradientMap,
  woodTexture,
} from "@/lib/scene/textures";

/**
 * Shared cel-shading material library. Every prop in the dai pai dong reuses these
 * instances so the program / texture count stays low and nothing is created per frame.
 */
export class Mats {
  readonly gradient = toonGradientMap(3);

  readonly outline = new THREE.MeshBasicMaterial({ color: 0x160e1c, side: THREE.BackSide });

  readonly skyTex = skyTexture();
  readonly cityTex = cityTexture();
  readonly pavementTex = pavementTexture();
  readonly tinTex = tinTexture();
  readonly woodTex = woodTexture();
  readonly awningTex = awningTexture();
  readonly menuTex = menuBoardTexture();
  readonly glowTex = glowTexture();
  readonly starTex = starTexture();
  readonly smokeTex = smokeTexture();
  readonly blobTex = blobShadowTexture();

  /* hero materials */
  readonly ironMat: THREE.MeshToonMaterial;
  readonly ironDarkMat: THREE.MeshToonMaterial;
  readonly ironRimMat: THREE.MeshToonMaterial;
  readonly handleMat: THREE.MeshToonMaterial;
  readonly steelMat: THREE.MeshToonMaterial;
  readonly stoveDarkMat: THREE.MeshToonMaterial;
  readonly knobRedMat: THREE.MeshToonMaterial;
  readonly gasRedMat: THREE.MeshToonMaterial;
  readonly hoseMat: THREE.MeshToonMaterial;

  /* stall */
  readonly tinMat: THREE.MeshToonMaterial;
  readonly tinDarkMat: THREE.MeshToonMaterial;
  readonly roofMat: THREE.MeshToonMaterial;
  readonly woodMat: THREE.MeshToonMaterial;
  readonly woodDarkMat: THREE.MeshToonMaterial;
  readonly awningMat: THREE.MeshToonMaterial;
  readonly menuMat: THREE.MeshToonMaterial;
  readonly counterMat: THREE.MeshToonMaterial;
  readonly windowGlowMat: THREE.MeshBasicMaterial;
  readonly bulbMat: THREE.MeshBasicMaterial;
  readonly creamMat: THREE.MeshToonMaterial;

  /* tables / stools / props */
  readonly stoolRedMat: THREE.MeshToonMaterial;
  readonly stoolYellowMat: THREE.MeshToonMaterial;
  readonly bottleGreenMat: THREE.MeshToonMaterial;
  readonly bottleBrownMat: THREE.MeshToonMaterial;
  readonly sauceRedMat: THREE.MeshToonMaterial;
  readonly sauceDarkMat: THREE.MeshToonMaterial;
  readonly crateBlueMat: THREE.MeshToonMaterial;
  readonly crateRedMat: THREE.MeshToonMaterial;
  readonly bucketMat: THREE.MeshToonMaterial;
  readonly bowlWhiteMat: THREE.MeshToonMaterial;

  /* ingredients */
  readonly riceMat: THREE.MeshToonMaterial;
  readonly shrimpMat: THREE.MeshToonMaterial;
  readonly charsiuMat: THREE.MeshToonMaterial;
  readonly scallionMat: THREE.MeshToonMaterial;
  readonly noodleMat: THREE.MeshToonMaterial;
  readonly beefMat: THREE.MeshToonMaterial;
  readonly onionMat: THREE.MeshToonMaterial;
  readonly crabMat: THREE.MeshToonMaterial;
  readonly crabShellMat: THREE.MeshToonMaterial;
  readonly garlicMat: THREE.MeshToonMaterial;
  readonly chiliMat: THREE.MeshToonMaterial;

  private toonCache = new Map<string, THREE.MeshToonMaterial>();
  private basicCache = new Map<string, THREE.MeshBasicMaterial>();
  private spriteCache = new Map<string, THREE.SpriteMaterial>();
  private allMats: THREE.Material[] = [];
  private allTex: THREE.Texture[] = [];

  constructor() {
    this.tinTex.repeat.set(2, 1);
    this.woodTex.repeat.set(1, 1);
    this.pavementTex.repeat.set(5, 4);

    const toon = (color: number, opts?: { map?: THREE.Texture; emissive?: number; side?: THREE.Side }) => {
      const m = new THREE.MeshToonMaterial({
        color,
        gradientMap: this.gradient,
        map: opts?.map ?? null,
        emissive: opts?.emissive ?? 0x000000,
        side: opts?.side ?? THREE.FrontSide,
      });
      this.allMats.push(m);
      return m;
    };

    this.ironMat = toon(0x34363f);
    this.ironDarkMat = toon(0x20212a);
    this.ironRimMat = toon(0x414658);
    this.handleMat = toon(0x9b5f30, { map: this.woodTex });
    this.steelMat = toon(0xa7b0ba);
    this.stoveDarkMat = toon(0x2c303a);
    this.knobRedMat = toon(0xe23b2e);
    this.gasRedMat = toon(0xd14a2e);
    this.hoseMat = toon(0x2b2b30);

    this.tinMat = toon(0xffffff, { map: this.tinTex });
    this.tinDarkMat = toon(0x1d6b56);
    this.roofMat = toon(0x1f7f62);
    this.woodMat = toon(0xffffff, { map: this.woodTex });
    this.woodDarkMat = toon(0x6f4526);
    this.awningMat = toon(0xffffff, { map: this.awningTex });
    this.menuMat = toon(0xffffff, { map: this.menuTex });
    this.counterMat = toon(0xcfd6dc);
    this.windowGlowMat = new THREE.MeshBasicMaterial({ color: 0xffc46b, toneMapped: false });
    this.bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff1b8, toneMapped: false });
    this.creamMat = toon(0xffe7b6);
    this.allMats.push(this.windowGlowMat, this.bulbMat);

    this.stoolRedMat = toon(0xe23f33);
    this.stoolYellowMat = toon(0xf2b233);
    this.bottleGreenMat = toon(0x2a8a54);
    this.bottleBrownMat = toon(0x7a4a22);
    this.sauceRedMat = toon(0xc23127);
    this.sauceDarkMat = toon(0x3a2418);
    this.crateBlueMat = toon(0x2f62b5);
    this.crateRedMat = toon(0xc4362c);
    this.bucketMat = toon(0x2f9e8c);
    this.bowlWhiteMat = toon(0xf7f0df);

    this.riceMat = toon(0xffeec4, { emissive: 0x2a2214 });
    this.shrimpMat = toon(0xff6f45, { emissive: 0x2a1008 });
    this.charsiuMat = toon(0xb83a1e, { emissive: 0x220a04 });
    this.scallionMat = toon(0x4fc23a, { emissive: 0x0a2006 });
    this.noodleMat = toon(0xf0c069, { emissive: 0x2a1c0a });
    this.beefMat = toon(0x7e4428, { emissive: 0x1a0c06 });
    this.onionMat = toon(0xf0d8b0, { emissive: 0x201a0e });
    this.crabMat = toon(0xff5a1a, { emissive: 0x2a0e04 });
    this.crabShellMat = toon(0xffe9cf, { emissive: 0x241a10 });
    this.garlicMat = toon(0xffe7a0, { emissive: 0x201a0e });
    this.chiliMat = toon(0xe02a1e, { emissive: 0x280604 });

    this.allTex.push(
      this.skyTex,
      this.cityTex,
      this.pavementTex,
      this.tinTex,
      this.woodTex,
      this.awningTex,
      this.menuTex,
      this.glowTex,
      this.starTex,
      this.smokeTex,
      this.blobTex,
      this.gradient,
    );
  }

  private hex(c: number): string {
    return c.toString(16).padStart(6, "0");
  }

  /** Cached cel-shaded flat material. */
  toon(color: number, opts?: { map?: THREE.Texture; emissive?: number }): THREE.MeshToonMaterial {
    const key = `${this.hex(color)}:${opts?.map ? opts.map.uuid : ""}:${opts?.emissive ?? ""}`;
    const hit = this.toonCache.get(key);
    if (hit) return hit;
    const mat = new THREE.MeshToonMaterial({
      color,
      gradientMap: this.gradient,
      map: opts?.map ?? null,
      emissive: opts?.emissive ?? 0x000000,
    });
    this.toonCache.set(key, mat);
    this.allMats.push(mat);
    return mat;
  }

  /** Cached unlit material (glowing neon tubes, windows, lamps). */
  basic(color: number): THREE.MeshBasicMaterial {
    const key = this.hex(color);
    const hit = this.basicCache.get(key);
    if (hit) return hit;
    const mat = new THREE.MeshBasicMaterial({ color, toneMapped: false });
    this.basicCache.set(key, mat);
    this.allMats.push(mat);
    return mat;
  }

  glowSprite(color: number, opacity: number, map: THREE.Texture = this.glowTex): THREE.SpriteMaterial {
    const key = `${this.hex(color)}:${opacity}:${map.uuid}`;
    const hit = this.spriteCache.get(key);
    if (hit) return hit;
    const mat = new THREE.SpriteMaterial({
      map,
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.spriteCache.set(key, mat);
    this.allMats.push(mat);
    return mat;
  }

  blobSpriteMaterial(opacity: number): THREE.SpriteMaterial {
    const key = `blob:${opacity}`;
    const hit = this.spriteCache.get(key);
    if (hit) return hit;
    const mat = new THREE.SpriteMaterial({
      map: this.blobTex,
      color: 0x05060f,
      transparent: true,
      opacity,
      depthWrite: false,
      toneMapped: false,
    });
    this.spriteCache.set(key, mat);
    this.allMats.push(mat);
    return mat;
  }

  dispose(): void {
    for (const m of this.allMats) m.dispose();
    for (const t of this.allTex) t.dispose();
    this.allMats = [];
    this.allTex = [];
  }
}
