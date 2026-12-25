import * as THREE from "three";
import { Mats } from "@/lib/scene/materials";
import { neonSignTexture, paintedSignTexture } from "@/lib/scene/textures";

/* ------------------------------------------------------------------ rig types */

export interface BulbRig {
  bulb: THREE.Mesh;
  glow: THREE.Sprite;
  phase: number;
  base: number;
}

export interface NeonRig {
  mesh: THREE.Mesh;
  glow: THREE.Sprite;
  mat: THREE.MeshBasicMaterial;
  phase: number;
  flicker: number;
  baseScale: number;
}

export interface FlameRig {
  mesh: THREE.Mesh;
  angle: number;
  radius: number;
  phase: number;
  hot: boolean;
}

export interface SwayRig {
  obj: THREE.Object3D;
  phase: number;
  amp: number;
  axis: "x" | "z" | "y";
}

export interface Kit {
  bulbs: BulbRig[];
  neons: NeonRig[];
  flames: FlameRig[];
  steamVents: THREE.Vector3[];
  sways: SwayRig[];
}

export function createKit(): Kit {
  return { bulbs: [], neons: [], flames: [], steamVents: [], sways: [] };
}

/* ------------------------------------------------------------------ helpers */

/** Cel-shaded mesh plus a dark back-face outline shell (cartoon 黑邊). */
export function outlined(geo: THREE.BufferGeometry, mat: THREE.Material, outline: THREE.Material, scale = 1.045): THREE.Group {
  const g = new THREE.Group();
  const mesh = new THREE.Mesh(geo, mat);
  g.add(mesh);
  const shell = new THREE.Mesh(geo, outline);
  shell.scale.setScalar(scale);
  g.add(shell);
  return g;
}

function box(w: number, h: number, d: number, mat: THREE.Material, outline: THREE.Material, outlineScale = 1.035): THREE.Group {
  return outlined(new THREE.BoxGeometry(w, h, d), mat, outline, outlineScale);
}

function cyl(rTop: number, rBot: number, h: number, seg: number, mat: THREE.Material, outline: THREE.Material, outlineScale = 1.05): THREE.Group {
  return outlined(new THREE.CylinderGeometry(rTop, rBot, h, seg), mat, outline, outlineScale);
}

/* ------------------------------------------------------------------ bulbs & neon */

/** A drooping string of warm bulbs across the stall front. */
export function addBulbString(
  kit: Kit,
  mats: Mats,
  from: THREE.Vector3,
  to: THREE.Vector3,
  count: number,
  sag: number,
  parent: THREE.Object3D,
): void {
  // sagging cable
  const curve = new THREE.CatmullRomCurve3([
    from.clone(),
    from.clone().lerp(to, 0.5).add(new THREE.Vector3(0, -sag, 0)),
    to.clone(),
  ]);
  const cableGeo = new THREE.TubeGeometry(curve, 16, 0.018, 5, false);
  const cable = new THREE.Mesh(cableGeo, mats.stoveDarkMat);
  parent.add(cable);

  const bulbGeo = new THREE.SphereGeometry(0.085, 12, 10);
  const socketGeo = new THREE.CylinderGeometry(0.032, 0.04, 0.08, 8);
  for (let i = 0; i < count; i += 1) {
    const t = (i + 0.5) / count;
    const p = curve.getPoint(t);
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.14, 5), mats.stoveDarkMat);
    wire.position.set(p.x, p.y - 0.07, p.z);
    parent.add(wire);
    const socket = new THREE.Mesh(socketGeo, mats.stoveDarkMat);
    socket.position.set(p.x, p.y - 0.15, p.z);
    parent.add(socket);
    const bulb = new THREE.Mesh(bulbGeo, mats.bulbMat);
    bulb.position.set(p.x, p.y - 0.25, p.z);
    parent.add(bulb);
    const glow = new THREE.Sprite(mats.glowSprite(0xffb347, 0.55));
    glow.position.set(p.x, p.y - 0.25, p.z + 0.05);
    glow.scale.setScalar(0.95);
    parent.add(glow);
    kit.bulbs.push({ bulb, glow, phase: i * 0.7, base: 0.55 });
  }
}

export interface NeonPlacement {
  text: string;
  opts: Parameters<typeof neonSignTexture>[1];
  pos: [number, number, number];
  width: number;
  height: number;
  glowColor: number;
  flicker?: number;
  rotY?: number;
  parent: THREE.Object3D;
}

export function addNeon(kit: Kit, mats: Mats, p: NeonPlacement): THREE.Group {
  const tex = neonSignTexture(p.text, p.opts);
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false });
  const geo = new THREE.PlaneGeometry(p.width, p.height);
  const mesh = new THREE.Mesh(geo, mat);
  const holder = new THREE.Group();
  holder.position.set(p.pos[0], p.pos[1], p.pos[2]);
  if (p.rotY) holder.rotation.y = p.rotY;

  // dark backing board so the tubes pop against the night sky
  const backing = new THREE.Mesh(
    new THREE.BoxGeometry(p.width * 1.04, p.height * 1.04, 0.08),
    mats.toon(0x1b1330),
  );
  backing.position.z = -0.06;
  holder.add(backing);

  mesh.position.z = 0.02;
  holder.add(mesh);

  const glow = new THREE.Sprite(mats.glowSprite(p.glowColor, 0.42));
  glow.scale.set(p.width * 1.55, p.height * 1.65, 1);
  glow.position.z = -0.12;
  holder.add(glow);

  p.parent.add(holder);
  kit.neons.push({ mesh, glow, mat, phase: Math.random() * 10, flicker: p.flicker ?? 0, baseScale: 1 });
  return holder;
}

/* ------------------------------------------------------------------ stall */

export function buildStall(mats: Mats, kit: Kit): THREE.Group {
  const g = new THREE.Group();

  const W = 10;
  const D = 2.6;
  const H = 3.3;
  const zC = -4.9;

  // main tin body
  const body = box(W, H, D, mats.tinMat, mats.outline, 1.02);
  body.position.set(0, H / 2, zC);
  g.add(body);

  // corner posts
  const postGeo = new THREE.BoxGeometry(0.16, H + 0.2, 0.16);
  for (const x of [-W / 2 + 0.08, W / 2 - 0.08]) {
    const post = outlined(postGeo, mats.woodDarkMat, mats.outline, 1.04);
    post.position.set(x, (H + 0.2) / 2, zC + D / 2 + 0.02);
    g.add(post);
  }

  // roof: sloping corrugated tin with a front awning
  const roofGeo = new THREE.BoxGeometry(W + 0.9, 0.14, D + 2.4);
  const roof = outlined(roofGeo, mats.tinDarkMat, mats.outline, 1.02);
  roof.position.set(0, H + 0.18, zC + 0.85);
  roof.rotation.x = 0.14;
  g.add(roof);

  // roof corrugation ridges
  const ridgeGeo = new THREE.BoxGeometry(0.09, 0.07, D + 2.3);
  for (let i = -9; i <= 9; i += 1) {
    const ridge = new THREE.Mesh(ridgeGeo, mats.roofMat);
    ridge.position.set(i * 0.56, H + 0.27 - 0.0, zC + 0.85);
    ridge.rotation.x = 0.14;
    g.add(ridge);
  }

  // striped awning valance along the front edge of the roof
  const awning = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.7, 0.55), mats.awningMat);
  awning.position.set(0, H - 0.1, zC + D / 2 + 1.95);
  awning.rotation.x = -0.18;
  g.add(awning);

  // serving window: warm glowing opening
  const winW = 4.3;
  const winH = 1.5;
  const winY = 2.08;
  const winZ = zC + D / 2 + 0.03;
  const win = new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), mats.windowGlowMat);
  win.position.set(-1.25, winY, winZ);
  g.add(win);
  // frame
  const frameTop = box(winW + 0.24, 0.14, 0.16, mats.woodDarkMat, mats.outline);
  frameTop.position.set(-1.25, winY + winH / 2 + 0.07, winZ);
  g.add(frameTop);
  const frameBot = box(winW + 0.5, 0.18, 0.6, mats.woodDarkMat, mats.outline);
  frameBot.position.set(-1.25, winY - winH / 2 - 0.09, winZ + 0.16);
  g.add(frameBot);
  for (const x of [-1.25 - winW / 2 - 0.08, -1.25 + winW / 2 + 0.08]) {
    const frameSide = box(0.14, winH + 0.2, 0.16, mats.woodDarkMat, mats.outline);
    frameSide.position.set(x, winY, winZ);
    g.add(frameSide);
  }

  // hanging roast meats silhouette in the window (叉燒 / 燒鵝)
  const meatBar = box(winW - 0.5, 0.06, 0.06, mats.ironDarkMat, mats.outline);
  meatBar.position.set(-1.25, winY + winH / 2 - 0.16, winZ + 0.08);
  g.add(meatBar);
  const duckMat = mats.toon(0xb23d20);
  const duckGeo = new THREE.SphereGeometry(0.2, 10, 8);
  duckGeo.scale(0.72, 1.5, 0.55);
  for (let i = 0; i < 4; i += 1) {
    const duck = new THREE.Mesh(duckGeo, i % 2 === 0 ? duckMat : mats.charsiuMat);
    duck.position.set(-2.7 + i * 0.62, winY + winH / 2 - 0.56, winZ + 0.1);
    g.add(duck);
    const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.28, 4), mats.ironDarkMat);
    hook.position.set(-2.7 + i * 0.62, winY + winH / 2 - 0.24, winZ + 0.1);
    g.add(hook);
  }
  // counter pots & bowls inside the window
  for (let i = 0; i < 3; i += 1) {
    const pot = cyl(0.24, 0.2, 0.2, 12, mats.steelMat, mats.outline);
    pot.position.set(-2.3 + i * 1.05, winY - winH / 2 + 0.12, winZ + 0.22);
    g.add(pot);
  }

  // painted sign 明記小炒 above the window
  const paintedTex = paintedSignTexture("明記小炒", "DAI PAI DONG · SINCE 1978");
  const painted = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 1.05),
    new THREE.MeshToonMaterial({ map: paintedTex, gradientMap: mats.gradient, emissive: 0x2a1e10 }),
  );
  painted.position.set(-1.25, H - 0.22, zC + D / 2 + 1.84);
  painted.rotation.x = -0.14;
  g.add(painted);

  // menu board on the right of the window
  const menu = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), mats.menuMat);
  menu.position.set(2.85, 2.12, winZ + 0.02);
  g.add(menu);
  const menuFrame = box(1.64, 1.64, 0.08, mats.woodDarkMat, mats.outline);
  menuFrame.position.set(2.85, 2.12, winZ - 0.02);
  g.add(menuFrame);

  // high counter shelf for the wok station (in front of the stall)
  const counter = box(W + 0.6, 0.12, 1.0, mats.counterMat, mats.outline);
  counter.position.set(0, 1.15, zC + D / 2 + 0.62);
  g.add(counter);
  for (const x of [-4.4, -2.2, 2.2, 4.4]) {
    const leg = cyl(0.05, 0.05, 1.12, 8, mats.steelMat, mats.outline);
    leg.position.set(x, 0.57, zC + D / 2 + 0.62);
    g.add(leg);
  }
  // bowls and beer bottles on the counter
  for (let i = 0; i < 5; i += 1) {
    const bowl = cyl(0.14, 0.09, 0.08, 10, mats.bowlWhiteMat, mats.outline);
    bowl.position.set(-4.3 + i * 0.34, 1.25, zC + D / 2 + 0.55);
    g.add(bowl);
  }
  for (const [x, mat] of [
    [4.0, mats.bottleGreenMat],
    [4.28, mats.bottleBrownMat],
    [3.72, mats.bottleGreenMat],
  ] as const) {
    const bottle = bottleMesh(mats, mat);
    bottle.position.set(x, 1.21, zC + D / 2 + 0.6);
    g.add(bottle);
  }

  // big wok-range flue / sign board above the roof carrying the main neon
  const board = box(4.9, 1.32, 0.18, mats.toon(0x1c1433), mats.outline);
  board.position.set(-0.4, H + 1.05, zC + 0.9);
  g.add(board);
  const boardSupports = [-1.9, 0.9];
  for (const x of boardSupports) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.0, 0.1), mats.ironDarkMat);
    s.position.set(x, H + 0.52, zC + 0.9);
    g.add(s);
  }

  // side neon poles
  const poleGeo = new THREE.CylinderGeometry(0.07, 0.09, 5.2, 8);
  for (const x of [-5.55, 5.55]) {
    const pole = outlined(poleGeo, mats.steelMat, mats.outline);
    pole.position.set(x, 2.6, -3.7);
    g.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.07, 0.07), mats.steelMat);
    arm.position.set(x + (x < 0 ? 0.42 : -0.42), 4.7, -3.7);
    g.add(arm);
  }

  // hanging lanterns at the roof corners
  for (const x of [-5.0, 5.0]) {
    const holder = new THREE.Group();
    holder.position.set(x, H + 0.05, -2.6);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.4, 5), mats.stoveDarkMat);
    cord.position.y = -0.2;
    holder.add(cord);
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), mats.basic(0xff5a3c));
    lantern.scale.set(1, 0.85, 1);
    lantern.position.y = -0.55;
    holder.add(lantern);
    const capT = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 8), mats.handleMat);
    capT.position.y = -0.33;
    holder.add(capT);
    const capB = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 8), mats.handleMat);
    capB.position.y = -0.77;
    holder.add(capB);
    const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.24, 6), mats.knobRedMat);
    tassel.position.y = -0.94;
    holder.add(tassel);
    const glow = new THREE.Sprite(mats.glowSprite(0xff5a3c, 0.5));
    glow.scale.setScalar(1.5);
    glow.position.y = -0.55;
    holder.add(glow);
    g.add(holder);
    kit.sways.push({ obj: holder, phase: x * 0.4, amp: 0.06, axis: "z" });
  }

  // bulb strings under the awning front edge
  addBulbString(kit, mats, new THREE.Vector3(-W / 2 - 0.3, H - 0.35, -2.55), new THREE.Vector3(0, H - 0.45, -2.55), 7, 0.32, g);
  addBulbString(kit, mats, new THREE.Vector3(0, H - 0.45, -2.55), new THREE.Vector3(W / 2 + 0.3, H - 0.35, -2.55), 7, 0.32, g);

  // steam vents on the counter pots
  kit.steamVents.push(new THREE.Vector3(-2.3, 1.45, zC + D / 2 + 0.24));
  kit.steamVents.push(new THREE.Vector3(-1.25, 1.45, zC + D / 2 + 0.24));

  return g;
}

/* ------------------------------------------------------------------ wok & stove */

export interface WokRig {
  group: THREE.Group;
  bowl: THREE.Mesh;
  tiltPivot: THREE.Group;
}

export function buildWok(mats: Mats): WokRig {
  const group = new THREE.Group();
  const tiltPivot = new THREE.Group();
  group.add(tiltPivot);

  // lathe profile: a big cast-iron wok, elliptical opening (z scaled 0.72)
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.7),
    new THREE.Vector2(0.3, 0.7),
    new THREE.Vector2(0.56, 0.735),
    new THREE.Vector2(0.82, 0.82),
    new THREE.Vector2(1.02, 0.93),
    new THREE.Vector2(1.12, 1.02),
    new THREE.Vector2(1.16, 1.055),
  ];
  const bowlGeo = new THREE.LatheGeometry(profile, 48);
  const bowlMat = new THREE.MeshToonMaterial({
    color: 0x2b2e38,
    gradientMap: mats.gradient,
    side: THREE.DoubleSide,
    emissive: 0x090a12,
  });
  const bowl = new THREE.Mesh(bowlGeo, bowlMat);
  bowl.scale.set(1, 1, 0.72);
  bowl.name = "wok-bowl";
  tiltPivot.add(bowl);

  // dark outline shell
  const shell = new THREE.Mesh(bowlGeo, mats.outline);
  shell.scale.set(1.04, 1.04, 0.75);
  tiltPivot.add(shell);

  // bright iron rim
  const rimGeo = new THREE.TorusGeometry(1.13, 0.045, 8, 48);
  const rim = new THREE.Mesh(rimGeo, mats.ironRimMat);
  rim.rotation.x = Math.PI / 2;
  rim.scale.set(1, 0.72, 1);
  rim.position.y = 1.04;
  tiltPivot.add(rim);

  // wooden handle with iron collar (right side)
  const handle = new THREE.Group();
  handle.position.set(1.06, 1.0, 0);
  handle.rotation.z = 0.24;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.16, 10), mats.ironRimMat);
  collar.rotation.z = Math.PI / 2;
  collar.position.x = 0.24;
  handle.add(collar);
  const stickGeo = new THREE.CylinderGeometry(0.075, 0.09, 0.95, 10);
  const stick = new THREE.Mesh(stickGeo, mats.handleMat);
  stick.rotation.z = Math.PI / 2;
  stick.position.x = 0.72;
  handle.add(stick);
  const stickOutline = new THREE.Mesh(stickGeo, mats.outline);
  stickOutline.rotation.z = Math.PI / 2;
  stickOutline.position.x = 0.72;
  stickOutline.scale.set(1.12, 1.02, 1.12);
  handle.add(stickOutline);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.06, 8), mats.ironRimMat);
  cap.rotation.z = Math.PI / 2;
  cap.position.x = 1.21;
  handle.add(cap);
  tiltPivot.add(handle);

  // two small rivets opposite the handle
  for (const z of [-0.35, 0.35]) {
    const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), mats.ironRimMat);
    rivet.position.set(-1.0, 0.98, z);
    tiltPivot.add(rivet);
  }

  return { group, bowl, tiltPivot };
}

export function buildStove(mats: Mats, kit: Kit): THREE.Group {
  const g = new THREE.Group();

  // stainless gas range body
  const body = box(2.5, 0.6, 1.7, mats.steelMat, mats.outline, 1.025);
  body.position.set(0, 0.3, 0);
  g.add(body);

  // darker front panel + legs
  const front = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.42), mats.stoveDarkMat);
  front.position.set(0, 0.3, 0.856);
  g.add(front);
  for (const x of [-1.1, 1.1]) {
    const leg = cyl(0.06, 0.07, 0.12, 8, mats.stoveDarkMat, mats.outline);
    leg.position.set(x, 0.04, 0.72);
    g.add(leg);
  }
  // red gas knobs
  for (const x of [-0.75, -0.35]) {
    const knob = cyl(0.1, 0.1, 0.08, 12, mats.knobRedMat, mats.outline);
    knob.rotation.x = Math.PI / 2;
    knob.position.set(x, 0.34, 0.88);
    g.add(knob);
  }
  // flame power dial plate
  const dial = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.16), mats.basic(0xffd27a));
  dial.position.set(0.62, 0.34, 0.87);
  g.add(dial);

  // cast-iron burner ring
  const ring = cyl(0.74, 0.8, 0.12, 28, mats.ironDarkMat, mats.outline);
  ring.position.set(0, 0.66, 0);
  g.add(ring);
  // pot supports
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    const prong = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.36), mats.ironMat);
    prong.position.set(Math.cos(a) * 0.62, 0.75, Math.sin(a) * 0.62);
    prong.rotation.y = -a;
    g.add(prong);
  }

  // gas jets + flames: a ring of blue tongues licking up around the wok's outer curve,
  // with shorter hot orange tongues at the burner throat
  const flameGeoBlue = new THREE.ConeGeometry(0.08, 0.28, 6, 1, true);
  flameGeoBlue.translate(0, 0.14, 0);
  const flameGeoHot = new THREE.ConeGeometry(0.065, 0.18, 6, 1, true);
  flameGeoHot.translate(0, 0.09, 0);
  const blueMat = mats.basic(0x2f6df2);
  const cyanMat = mats.basic(0x72d2ff);
  const hotMat = mats.basic(0xff7a26);

  const N = 20;
  for (let i = 0; i < N; i += 1) {
    const a = (i / N) * Math.PI * 2;
    const radius = 0.9;
    const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.07, 6), mats.ironRimMat);
    jet.position.set(Math.cos(a) * radius, 0.7, Math.sin(a) * radius * 0.72);
    g.add(jet);
    const flame = new THREE.Mesh(flameGeoBlue, i % 3 === 0 ? cyanMat : blueMat);
    flame.position.set(Math.cos(a) * radius, 0.71, Math.sin(a) * radius * 0.72);
    flame.rotation.z = -Math.cos(a) * 0.62;
    flame.rotation.x = Math.sin(a) * 0.62;
    g.add(flame);
    kit.flames.push({ mesh: flame, angle: a, radius, phase: i * 0.9, hot: false });
  }
  for (let i = 0; i < 10; i += 1) {
    const a = (i / 10) * Math.PI * 2 + 0.13;
    const radius = 0.58;
    const flame = new THREE.Mesh(flameGeoHot, hotMat);
    flame.position.set(Math.cos(a) * radius, 0.68, Math.sin(a) * radius * 0.72);
    flame.rotation.z = -Math.cos(a) * 0.3;
    flame.rotation.x = Math.sin(a) * 0.3;
    g.add(flame);
    kit.flames.push({ mesh: flame, angle: a, radius, phase: i * 1.3, hot: true });
  }

  return g;
}

export function buildGasCylinder(mats: Mats): THREE.Group {
  const g = new THREE.Group();
  const body = cyl(0.3, 0.3, 0.82, 16, mats.gasRedMat, mats.outline);
  body.position.y = 0.45;
  g.add(body);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mats.gasRedMat);
  dome.position.y = 0.86;
  g.add(dome);
  const collar = cyl(0.16, 0.2, 0.14, 12, mats.ironRimMat, mats.outline);
  collar.position.y = 1.06;
  g.add(collar);
  const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 8), mats.steelMat);
  valve.position.y = 1.18;
  g.add(valve);
  // hose
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 1.05, 0.1),
    new THREE.Vector3(0.55, 0.9, 0.35),
    new THREE.Vector3(1.15, 0.75, 0.25),
    new THREE.Vector3(1.4, 0.55, 0.35),
  ]);
  const hose = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.035, 6, false), mats.hoseMat);
  g.add(hose);
  return g;
}

/* ------------------------------------------------------------------ stools, tables, props */

export function buildStool(mats: Mats, color: "red" | "yellow" = "red"): THREE.Group {
  const g = new THREE.Group();
  const mat = color === "red" ? mats.stoolRedMat : mats.stoolYellowMat;
  const seat = cyl(0.26, 0.22, 0.07, 12, mat, mats.outline);
  seat.position.y = 0.46;
  g.add(seat);
  const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.075, 8), mats.stoveDarkMat);
  hole.position.y = 0.465;
  g.add(hole);
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.48, 6), mat);
    leg.position.set(Math.cos(a) * 0.2, 0.23, Math.sin(a) * 0.2);
    leg.rotation.z = -Math.cos(a) * 0.17;
    leg.rotation.x = Math.sin(a) * 0.17;
    g.add(leg);
  }
  return g;
}

export function bottleMesh(mats: Mats, mat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const bodyGeo = new THREE.CylinderGeometry(0.075, 0.08, 0.3, 10);
  const body = new THREE.Mesh(bodyGeo, mat);
  body.position.y = 0.15;
  g.add(body);
  const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.075, 0.14, 10), mat);
  shoulder.position.y = 0.37;
  g.add(shoulder);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.1, 8), mat);
  neck.position.y = 0.49;
  g.add(neck);
  const label = new THREE.Mesh(new THREE.CylinderGeometry(0.081, 0.081, 0.11, 10), mats.bowlWhiteMat);
  label.position.y = 0.16;
  g.add(label);
  return g;
}

export function buildFoldingTable(mats: Mats, metalStool: boolean, variant = 0): THREE.Group {
  const g = new THREE.Group();
  // round folding table top (wood)
  const top = cyl(0.8, 0.8, 0.06, 24, mats.woodMat, mats.outline);
  top.position.y = 0.74;
  g.add(top);
  // rim band
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.035, 6, 28), mats.ironRimMat);
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.73;
  g.add(band);
  // crossed folding legs
  for (const rot of [Math.PI / 4, -Math.PI / 4]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.98, 0.07), mats.steelMat);
    leg.position.y = 0.38;
    leg.rotation.y = rot;
    g.add(leg);
  }
  const legBar = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.05, 0.05), mats.steelMat);
  legBar.position.y = 0.28;
  g.add(legBar);

  // tabletop clutter: beer bottles, sauce bottles, chopstick cup, bowls
  const b1 = bottleMesh(mats, mats.bottleGreenMat);
  b1.position.set(-0.42 + variant * 0.05, 0.77, 0.12);
  g.add(b1);
  const b2 = bottleMesh(mats, variant % 2 === 0 ? mats.bottleBrownMat : mats.bottleGreenMat);
  b2.position.set(-0.25 + variant * 0.03, 0.77, -0.2);
  g.add(b2);
  const b3 = bottleMesh(mats, mats.bottleGreenMat);
  b3.position.set(0.38, 0.77, -0.3);
  g.add(b3);
  for (const [x, z, mat] of [
    [-0.05, -0.05, mats.sauceRedMat],
    [0.1, 0.05, mats.sauceDarkMat],
  ] as const) {
    const sauce = cyl(0.045, 0.055, 0.16, 8, mat, mats.outline);
    sauce.position.set(x, 0.85, z);
    g.add(sauce);
  }
  // chopstick cup
  const cup = cyl(0.07, 0.06, 0.16, 10, mats.bowlWhiteMat, mats.outline);
  cup.position.set(0.24, 0.85, 0.18);
  g.add(cup);
  for (let i = 0; i < 5; i += 1) {
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.3, 4), mats.handleMat);
    stick.position.set(0.24 + (i - 2) * 0.012, 1.0, 0.18 + (i % 2) * 0.015);
    stick.rotation.z = (i - 2) * 0.07;
    g.add(stick);
  }
  // plates/bowls
  for (let i = 0; i < 2; i += 1) {
    const bowl = cyl(0.16, 0.1, 0.07, 12, mats.bowlWhiteMat, mats.outline);
    bowl.position.set(0.42 - i * 0.34, 0.805, 0.28 - i * 0.5);
    g.add(bowl);
  }
  // dishes of food (small toon blobs)
  const plate = cyl(0.24, 0.2, 0.03, 16, mats.bowlWhiteMat, mats.outline);
  plate.position.set(-0.1, 0.785, 0.3);
  g.add(plate);
  const food = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 6), mats.shrimpMat);
  food.scale.set(1.2, 0.42, 1);
  food.position.set(-0.1, 0.83, 0.3);
  g.add(food);

  // stools around
  const angles = [0.4, 2.1, 3.7, 5.3];
  for (let i = 0; i < angles.length; i += 1) {
    if (i === 3 && metalStool) continue;
    const stool = buildStool(mats, (i + variant) % 2 === 0 ? "red" : "yellow");
    const a = angles[i] + variant * 0.3;
    stool.position.set(Math.cos(a) * 1.18, 0, Math.sin(a) * 1.18);
    stool.rotation.y = a;
    g.add(stool);
  }

  return g;
}

export function buildCrate(mats: Mats, color: "blue" | "red"): THREE.Group {
  const g = new THREE.Group();
  const mat = color === "blue" ? mats.crateBlueMat : mats.crateRedMat;
  const outer = box(0.62, 0.36, 0.44, mat, mats.outline);
  outer.position.y = 0.18;
  g.add(outer);
  // bottle necks peeking out
  for (let i = 0; i < 4; i += 1) {
    for (let j = 0; j < 3; j += 1) {
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.1, 6), mats.bottleGreenMat);
      neck.position.set(-0.21 + i * 0.14, 0.41, -0.13 + j * 0.13);
      g.add(neck);
    }
  }
  return g;
}

export function buildBucket(mats: Mats): THREE.Group {
  const g = new THREE.Group();
  const b = cyl(0.26, 0.2, 0.36, 14, mats.bucketMat, mats.outline);
  b.position.y = 0.18;
  g.add(b);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.025, 6, 18), mats.bucketMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.36;
  g.add(rim);
  // stacked bowls inside
  const stack = cyl(0.2, 0.17, 0.1, 12, mats.bowlWhiteMat, mats.outline);
  stack.position.y = 0.38;
  g.add(stack);
  return g;
}

export function buildStoolStack(mats: Mats): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i += 1) {
    const s = buildStool(mats, i % 2 === 0 ? "red" : "yellow");
    s.position.set(0, 0.13 + i * 0.09, 0);
    s.scale.setScalar(1 - i * 0.05);
    g.add(s);
  }
  return g;
}
