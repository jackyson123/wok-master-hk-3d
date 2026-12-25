import * as THREE from "three";

const CJK_STACK =
  '"Noto Sans HK", "PingFang HK", "Microsoft JhengHei", "Noto Sans CJK TC", "Noto Sans CJK SC", sans-serif';

function canvas(w: number, h: number): { c: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d") as CanvasRenderingContext2D;
  return { c, ctx };
}

function finish(c: HTMLCanvasElement, repeat?: [number, number]): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  t.needsUpdate = true;
  return t;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 3-step cel-shading ramp shared by every MeshToonMaterial. */
export function toonGradientMap(steps = 3): THREE.DataTexture {
  const data = new Uint8Array(steps * 4);
  for (let i = 0; i < steps; i += 1) {
    const v = Math.round(255 * ((i + 1) / steps));
    data[i * 4] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(data, steps, 1, THREE.RGBAFormat);
  t.minFilter = THREE.NearestFilter;
  t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

/* ------------------------------------------------------------------ particle sprites */

const cache = new Map<string, THREE.Texture>();

function cached(key: string, make: () => THREE.Texture): THREE.Texture {
  const hit = cache.get(key);
  if (hit) return hit;
  const t = make();
  cache.set(key, t);
  return t;
}

export function glowTexture(): THREE.Texture {
  return cached("glow", () => {
    const S = 128;
    const { c, ctx } = canvas(S, S);
    const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.25, "rgba(255,255,255,0.72)");
    g.addColorStop(0.55, "rgba(255,255,255,0.24)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    return finish(c);
  });
}

export function starTexture(): THREE.Texture {
  return cached("star", () => {
    const S = 64;
    const { c, ctx } = canvas(S, S);
    const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.3, "rgba(255,255,255,0.8)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = "rgba(255,255,255,0.65)";
    ctx.beginPath();
    ctx.ellipse(S / 2, S / 2, S / 2, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(S / 2, S / 2, 2.2, S / 2, 0, 0, Math.PI * 2);
    ctx.fill();
    return finish(c);
  });
}

export function smokeTexture(): THREE.Texture {
  return cached("smoke", () => {
    const S = 128;
    const { c, ctx } = canvas(S, S);
    const r = mulberry(4242);
    for (let i = 0; i < 14; i += 1) {
      const x = S / 2 + (r() - 0.5) * S * 0.4;
      const y = S / 2 + (r() - 0.5) * S * 0.4;
      const rad = S * (0.16 + r() * 0.24);
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, "rgba(255,255,255,0.24)");
      g.addColorStop(0.6, "rgba(255,255,255,0.08)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, S, S);
    }
    return finish(c);
  });
}

export function blobShadowTexture(): THREE.Texture {
  return cached("blob", () => {
    const S = 128;
    const { c, ctx } = canvas(S, S);
    const g = ctx.createRadialGradient(S / 2, S / 2, 4, S / 2, S / 2, S / 2);
    g.addColorStop(0, "rgba(6,8,20,0.72)");
    g.addColorStop(0.55, "rgba(6,8,20,0.4)");
    g.addColorStop(1, "rgba(6,8,20,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    return finish(c);
  });
}

/* ------------------------------------------------------------------ night backdrop */

export function skyTexture(): THREE.Texture {
  return cached("sky", () => {
    const W = 1024;
    const H = 512;
    const { c, ctx } = canvas(W, H);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#05081f");
    g.addColorStop(0.32, "#12153f");
    g.addColorStop(0.56, "#2c1e55");
    g.addColorStop(0.74, "#5a2a55");
    g.addColorStop(0.87, "#9c433f");
    g.addColorStop(1, "#3a1e2c");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const r = mulberry(99173);
    // stars
    for (let i = 0; i < 320; i += 1) {
      const x = r() * W;
      const y = r() * H * 0.56;
      const s = r() < 0.12 ? 2.2 : 1 + r() * 0.9;
      ctx.globalAlpha = 0.35 + r() * 0.65;
      ctx.fillStyle = r() < 0.2 ? "#ffe9c9" : "#dbe6ff";
      ctx.beginPath();
      ctx.arc(x, y, s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // moon
    const mx = W * 0.76;
    const my = H * 0.2;
    const halo = ctx.createRadialGradient(mx, my, 6, mx, my, 120);
    halo.addColorStop(0, "rgba(255,244,214,0.5)");
    halo.addColorStop(0.35, "rgba(255,230,180,0.16)");
    halo.addColorStop(1, "rgba(255,230,180,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(mx - 130, my - 130, 260, 260);
    ctx.fillStyle = "#fff3d0";
    ctx.beginPath();
    ctx.arc(mx, my, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(230,205,160,0.5)";
    ctx.beginPath();
    ctx.arc(mx - 8, my - 5, 6, 0, Math.PI * 2);
    ctx.arc(mx + 9, my + 7, 4.5, 0, Math.PI * 2);
    ctx.fill();
    // soft clouds
    for (let i = 0; i < 9; i += 1) {
      const x = r() * W;
      const y = H * (0.45 + r() * 0.3);
      const rad = 70 + r() * 110;
      const cg = ctx.createRadialGradient(x, y, 0, x, y, rad);
      cg.addColorStop(0, "rgba(90,60,120,0.16)");
      cg.addColorStop(1, "rgba(90,60,120,0)");
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.ellipse(x, y, rad * 1.7, rad * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    return finish(c);
  });
}

export function cityTexture(): THREE.Texture {
  return cached("city", () => {
    const W = 2048;
    const H = 512;
    const { c, ctx } = canvas(W, H);
    ctx.clearRect(0, 0, W, H);
    const r = mulberry(7311);
    let x = -20;
    while (x < W) {
      const w = 46 + r() * 96;
      const h = 110 + r() * 300;
      const top = H - h;
      const tone = 14 + Math.floor(r() * 14);
      ctx.fillStyle = `rgb(${tone},${tone + 4},${tone + 22})`;
      ctx.fillRect(x, top, w, h);
      // roof details / water tanks
      if (r() < 0.5) ctx.fillRect(x + w * 0.2, top - 14, w * 0.24, 14);
      if (r() < 0.35) ctx.fillRect(x + w * 0.62, top - 26, 5, 26);
      // lit windows
      const cols = Math.max(2, Math.floor(w / 15));
      const rows = Math.max(2, Math.floor(h / 20));
      for (let cx = 0; cx < cols; cx += 1) {
        for (let cy = 0; cy < rows; cy += 1) {
          if (r() < 0.34) {
            const warm = r() < 0.72;
            ctx.fillStyle = warm
              ? `rgba(255,${170 + Math.floor(r() * 50)},${70 + Math.floor(r() * 50)},${0.5 + r() * 0.45})`
              : `rgba(${110 + Math.floor(r() * 60)},${200 + Math.floor(r() * 40)},255,${0.4 + r() * 0.4})`;
            ctx.fillRect(x + 5 + cx * 14, top + 8 + cy * 19, 7, 10);
          }
        }
      }
      // a few rooftop neon signs
      if (r() < 0.22) {
        const nc = ["#ff4f9e", "#3dffd0", "#ffb347", "#ff5a3c"][Math.floor(r() * 4)];
        ctx.save();
        ctx.shadowColor = nc;
        ctx.shadowBlur = 18;
        ctx.strokeStyle = nc;
        ctx.lineWidth = 4;
        ctx.strokeRect(x + 8, top + 18 + r() * 40, w - 16, 14 + r() * 16);
        ctx.restore();
      }
      x += w + 2 + r() * 10;
    }
    // haze at the base
    const hz = ctx.createLinearGradient(0, H - 120, 0, H);
    hz.addColorStop(0, "rgba(10,8,30,0)");
    hz.addColorStop(1, "rgba(10,8,30,0.85)");
    ctx.fillStyle = hz;
    ctx.fillRect(0, H - 120, W, 120);
    return finish(c);
  });
}

/* ------------------------------------------------------------------ surfaces */

export function pavementTexture(): THREE.Texture {
  return cached("pavement", () => {
    const S = 512;
    const { c, ctx } = canvas(S, S);
    ctx.fillStyle = "#2c3140";
    ctx.fillRect(0, 0, S, S);
    const r = mulberry(5511);
    // paving slabs
    for (let ty = 0; ty < 4; ty += 1) {
      for (let tx = 0; tx < 4; tx += 1) {
        const shade = 38 + Math.floor(r() * 14);
        ctx.fillStyle = `rgb(${shade},${shade + 5},${shade + 18})`;
        ctx.fillRect(tx * 128 + 3, ty * 128 + 3, 122, 122);
        for (let i = 0; i < 12; i += 1) {
          ctx.fillStyle = `rgba(${r() < 0.5 ? "220,225,255" : "8,10,20"},${0.03 + r() * 0.05})`;
          ctx.beginPath();
          ctx.ellipse(tx * 128 + r() * 128, ty * 128 + r() * 128, 6 + r() * 22, 3 + r() * 10, r() * 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.strokeStyle = "rgba(10,12,22,0.85)";
    ctx.lineWidth = 5;
    for (let i = 0; i <= 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * 128, 0);
      ctx.lineTo(i * 128, S);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * 128);
      ctx.lineTo(S, i * 128);
      ctx.stroke();
    }
    // wet sheen streaks
    for (let i = 0; i < 8; i += 1) {
      const x = r() * S;
      const g = ctx.createLinearGradient(x, 0, x + 60, S);
      g.addColorStop(0, "rgba(255,190,120,0)");
      g.addColorStop(0.5, `rgba(255,190,120,${0.04 + r() * 0.05})`);
      g.addColorStop(1, "rgba(255,190,120,0)");
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, 70, S);
    }
    return finish(c, [5, 4]);
  });
}

export function tinTexture(): THREE.Texture {
  return cached("tin", () => {
    const S = 256;
    const { c, ctx } = canvas(S, S);
    for (let x = 0; x < S; x += 1) {
      const k = Math.sin((x / 16) * Math.PI * 2) * 0.5 + 0.5;
      const r = Math.round(22 + k * 40);
      const g = Math.round(120 + k * 62);
      const b = Math.round(88 + k * 42);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(x, 0, 1, S);
    }
    const r = mulberry(8821);
    for (let i = 0; i < 26; i += 1) {
      ctx.fillStyle = `rgba(${r() < 0.5 ? "170,120,60" : "10,40,34"},${0.06 + r() * 0.12})`;
      ctx.beginPath();
      ctx.ellipse(r() * S, r() * S, 4 + r() * 18, 3 + r() * 12, r() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // seam lines
    ctx.fillStyle = "rgba(6,26,22,0.55)";
    ctx.fillRect(0, 0, S, 5);
    ctx.fillRect(0, S - 6, S, 6);
    return finish(c, [2, 1]);
  });
}

export function woodTexture(): THREE.Texture {
  return cached("wood", () => {
    const S = 256;
    const { c, ctx } = canvas(S, S);
    ctx.fillStyle = "#b9793f";
    ctx.fillRect(0, 0, S, S);
    const r = mulberry(3391);
    for (let i = 0; i < 46; i += 1) {
      ctx.strokeStyle = `rgba(${r() < 0.5 ? "90,48,20" : "236,190,120"},${0.12 + r() * 0.2})`;
      ctx.lineWidth = 1 + r() * 3;
      ctx.beginPath();
      const y = r() * S;
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(S * 0.3, y + (r() - 0.5) * 18, S * 0.6, y + (r() - 0.5) * 18, S, y + (r() - 0.5) * 10);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(60,30,12,0.55)";
    ctx.lineWidth = 4;
    for (let i = 0; i <= 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * 64, 0);
      ctx.lineTo(i * 64, S);
      ctx.stroke();
    }
    return finish(c, [1, 1]);
  });
}

export function awningTexture(): THREE.Texture {
  return cached("awning", () => {
    const W = 256;
    const H = 128;
    const { c, ctx } = canvas(W, H);
    for (let i = 0; i < 8; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? "#d9342b" : "#f6e2bd";
      ctx.fillRect((i * W) / 8, 0, W / 8, H);
    }
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "rgba(255,220,170,0.25)");
    g.addColorStop(1, "rgba(20,8,16,0.32)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    return finish(c, [3, 1]);
  });
}

export function menuBoardTexture(): THREE.Texture {
  return cached("menu", () => {
    const W = 512;
    const H = 512;
    const { c, ctx } = canvas(W, H);
    ctx.fillStyle = "#ffe9be";
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "#b3261e";
    ctx.lineWidth = 14;
    ctx.strokeRect(12, 12, W - 24, H - 24);
    ctx.fillStyle = "#b3261e";
    ctx.font = `900 62px ${CJK_STACK}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("明記小炒", W / 2, 74);
    ctx.fillStyle = "#3a1d12";
    ctx.font = `700 34px ${CJK_STACK}`;
    const items: [string, string][] = [
      ["揚州炒飯", "48"],
      ["乾炒牛河", "52"],
      ["避風塘炒蟹", "168"],
      ["豉椒炒蜆", "68"],
      ["椒鹽鮮魷", "78"],
      ["凍檸茶", "14"],
      ["藍妹啤酒", "22"],
    ];
    items.forEach(([name, price], i) => {
      const y = 148 + i * 48;
      ctx.textAlign = "left";
      ctx.fillStyle = "#3a1d12";
      ctx.fillText(name, 44, y);
      ctx.textAlign = "right";
      ctx.fillStyle = "#b3261e";
      ctx.fillText(`$${price}`, W - 44, y);
    });
    ctx.strokeStyle = "rgba(179,38,30,0.35)";
    ctx.lineWidth = 3;
    for (let i = 0; i < items.length; i += 1) {
      const y = 170 + i * 48;
      ctx.beginPath();
      ctx.moveTo(44, y);
      ctx.lineTo(W - 44, y);
      ctx.stroke();
    }
    return finish(c, [1, 1]);
  });
}

export function paintedSignTexture(text: string, sub?: string): THREE.Texture {
  return cached(`paint:${text}:${sub ?? ""}`, () => {
    const W = 512;
    const H = 192;
    const { c, ctx } = canvas(W, H);
    ctx.fillStyle = "#123c2f";
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "#f0d9a6";
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, W - 20, H - 20);
    ctx.fillStyle = "#f7e7bd";
    ctx.font = `900 108px ${CJK_STACK}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, W / 2, sub ? H / 2 - 14 : H / 2 + 4);
    if (sub) {
      ctx.font = `700 30px ${CJK_STACK}`;
      ctx.fillStyle = "#ffcf6b";
      ctx.fillText(sub, W / 2, H - 34);
    }
    return finish(c);
  });
}

/* ------------------------------------------------------------------ neon signs */

export interface NeonSignOpts {
  vertical?: boolean;
  color: string;
  color2?: string;
  border?: string;
  bg?: string | null;
  fontSize?: number;
  sub?: string;
  subColor?: string;
  pad?: number;
}

function drawNeonText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  size: number,
  weight = 900,
): void {
  ctx.save();
  ctx.font = `${weight} ${size}px ${CJK_STACK}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.shadowColor = color;
  ctx.shadowBlur = size * 0.32;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(4, size * 0.14);
  ctx.strokeText(text, x, y);
  ctx.shadowBlur = size * 0.14;
  ctx.strokeText(text, x, y);
  ctx.shadowBlur = size * 0.06;
  ctx.strokeStyle = "rgba(255,255,255,0.95)";
  ctx.lineWidth = Math.max(1.5, size * 0.05);
  ctx.strokeText(text, x, y);
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.restore();
}

export function neonSignTexture(text: string, opts: NeonSignOpts): THREE.Texture {
  const vertical = opts.vertical ?? false;
  return cached(`neon:${text}:${vertical ? "v" : "h"}:${opts.color}:${opts.color2 ?? ""}:${opts.border ?? ""}:${opts.sub ?? ""}`, () => {
    const chars = Array.from(text);
    const size = opts.fontSize ?? (vertical ? 92 : 104);
    const pad = opts.pad ?? 26;
    const W = vertical ? size + pad * 2 + 18 : chars.length * size * 1.02 + pad * 2;
    const H = vertical ? chars.length * size * 1.06 + pad * 2 + (opts.sub ? 34 : 0) : size + pad * 2 + (opts.sub ? 40 : 0);
    const { c, ctx } = canvas(Math.round(W), Math.round(H));
    ctx.clearRect(0, 0, W, H);

    if (opts.bg) {
      ctx.save();
      ctx.shadowColor = opts.bg;
      ctx.shadowBlur = 22;
      ctx.fillStyle = opts.bg;
      roundRect(ctx, 4, 4, W - 8, H - 8, 18);
      ctx.fill();
      ctx.restore();
    }

    const border = opts.border ?? opts.color;
    ctx.save();
    ctx.strokeStyle = border;
    ctx.shadowColor = border;
    ctx.shadowBlur = 20;
    ctx.lineWidth = 6;
    roundRect(ctx, 9, 9, W - 18, H - 18, 16);
    ctx.stroke();
    ctx.stroke();
    ctx.shadowBlur = 4;
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.lineWidth = 2;
    roundRect(ctx, 9, 9, W - 18, H - 18, 16);
    ctx.stroke();
    ctx.restore();

    if (vertical) {
      chars.forEach((ch, i) => {
        drawNeonText(ctx, ch, W / 2, pad + size * 0.56 + i * size * 1.06, opts.color, size);
      });
      if (opts.sub) drawNeonText(ctx, opts.sub, W / 2, H - pad - 8, opts.subColor ?? opts.color, 26, 800);
    } else {
      chars.forEach((ch, i) => {
        drawNeonText(
          ctx,
          ch,
          pad + size * 0.51 + i * size * 1.02,
          pad + size * 0.54,
          i % 2 === 1 && opts.color2 ? opts.color2 : opts.color,
          size,
        );
      });
      if (opts.sub) drawNeonText(ctx, opts.sub, W / 2, H - pad - 10, opts.subColor ?? opts.color, 30, 800);
    }
    return finish(c);
  });
}
