/**
 * КОНТУР — движок «растер → вектор».
 * Три режима: трассировка контуров (median-cut + marching half-edges + RDP),
 * мозаика (прямоугольники с продольным слиянием), встраивание (base64 <image>).
 * Всё считается локально, без сети.
 */

export type Mode = "trace" | "mosaic" | "embed";

export interface Options {
  mode: Mode;
  colors: number; // 2..12
  detail: number; // ширина сетки сэмпла, px
  epsilon: number; // допуск RDP, единиц сетки
  smooth: boolean; // гладкие квадратичные кривые
  cell: number; // размер ячейки мозаики, px сетки
  background: boolean; // подложка под прозрачные области
}

export interface Source {
  name: string;
  type: string;
  bytes: ArrayBuffer | null;
  img: HTMLImageElement;
  w: number;
  h: number;
  objectUrl: string | null;
}

export interface Result {
  svg: string;
  preview: string;
  layers: number;
  nodes: number;
  palette: string[];
  gw: number;
  gh: number;
  srcBytes: number;
  svgBytes: number;
  capped: boolean;
  ms: number;
}

export const DEFAULT_OPTIONS: Options = {
  mode: "trace",
  colors: 6,
  detail: 180,
  epsilon: 1.2,
  smooth: true,
  cell: 6,
  background: false,
};

/* ------------------------------------------------------------------ utils */

const r1 = (v: number) => Math.round(v * 10) / 10;
const hex = (c: number[]) =>
  "#" + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");

export function bytesLabel(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "0 Б";
  if (n < 1024) return `${n} Б`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} КБ`;
  return `${(n / 1048576).toFixed(2)} МБ`;
}

export function toBase64(buf: ArrayBuffer): string {
  const b = new Uint8Array(buf);
  let s = "";
  const chunk = 0x8000;
  for (let i = 0; i < b.length; i += chunk) {
    s += String.fromCharCode.apply(null, Array.from(b.subarray(i, i + chunk)) as unknown as number[]);
  }
  return btoa(s);
}

function extFromName(name: string): string {
  const m = /\.([a-z0-9]+)$/i.exec(name);
  return m ? m[1].toLowerCase() : "";
}

export const FORMAT_LIST = [
  "PNG", "JPG", "JPEG", "WEBP", "GIF", "BMP", "AVIF", "TIFF", "TIF", "ICO", "SVG", "WBMP",
];

/* ------------------------------------------------------------------ source */

export async function loadSource(input: File | Blob | string, name?: string): Promise<Source> {
  let url = "";
  let objectUrl: string | null = null;
  let bytes: ArrayBuffer | null = null;
  let type = "";

  if (typeof input === "string") {
    url = input;
    if (input.startsWith("data:")) {
      const header = input.slice(5, input.indexOf(",") > 0 ? input.indexOf(",") : undefined);
      type = (header.split(";")[0] || "").trim();
      bytes = await (await fetch(input)).arrayBuffer();
    } else {
      const clean = input.split("?")[0];
      const m = /\.([a-z0-9]+)$/i.exec(clean);
      type = m ? `image/${m[1].toLowerCase() === "jpg" ? "jpeg" : m[1].toLowerCase()}` : "";
    }
  } else {
    type = input.type || "";
    bytes = await input.arrayBuffer();
    objectUrl = URL.createObjectURL(input);
    url = objectUrl;
    if (!name) name = input instanceof File ? input.name : "вставленное-изображение";
  }

  const img = new Image();
  img.decoding = "async";
  img.src = url;
  await new Promise<void>((resolve, reject) => {
    if (img.complete && img.naturalWidth > 0) return resolve();
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("Браузер не смог декодировать этот файл"));
  });

  return {
    name: name || "изображение",
    type: type || (extFromName(name || "") ? `image/${extFromName(name || "")}` : "image/png"),
    bytes,
    img,
    w: img.naturalWidth || 512,
    h: img.naturalHeight || 512,
    objectUrl,
  };
}

/* ------------------------------------------------------------------ sample */

function sample(src: Source, gridW: number) {
  const gw = Math.max(8, Math.min(560, Math.round(gridW)));
  const gh = Math.max(1, Math.min(560, Math.round((gw * src.h) / Math.max(1, src.w))));
  const canvas = document.createElement("canvas");
  canvas.width = gw;
  canvas.height = gh;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.clearRect(0, 0, gw, gh);
  ctx.drawImage(src.img, 0, 0, gw, gh);
  return { data: ctx.getImageData(0, 0, gw, gh), gw, gh, canvas };
}

/* -------------------------------------------------------------- median cut */

type RGB = [number, number, number];

function boxRange(box: RGB[]) {
  let r0 = 255, g0 = 255, b0 = 255, r1v = 0, g1v = 0, b1v = 0;
  for (const [r, g, b] of box) {
    if (r < r0) r0 = r; if (r > r1v) r1v = r;
    if (g < g0) g0 = g; if (g > g1v) g1v = g;
    if (b < b0) b0 = b; if (b > b1v) b1v = b;
  }
  const rr = r1v - r0, gr = g1v - g0, br = b1v - b0;
  const ch: 0 | 1 | 2 = rr >= gr && rr >= br ? 0 : gr >= br ? 1 : 2;
  return { range: Math.max(rr, gr, br), ch };
}

function medianCut(data: Uint8ClampedArray, count: number): RGB[] {
  const total = data.length / 4;
  const stride = Math.max(1, Math.floor(total / 24000));
  const pool: RGB[] = [];
  for (let i = 0; i < total; i += stride) {
    const o = i * 4;
    if (data[o + 3] < 24) continue;
    pool.push([data[o], data[o + 1], data[o + 2]]);
  }
  if (pool.length === 0) return [[243, 240, 230]];

  let boxes: RGB[][] = [pool];
  while (boxes.length < count) {
    let bi = -1, best = 0;
    for (let i = 0; i < boxes.length; i++) {
      if (boxes[i].length < 2) continue;
      const { range } = boxRange(boxes[i]);
      const score = range * Math.log2(boxes[i].length + 2);
      if (range > 0 && score > best) { best = score; bi = i; }
    }
    if (bi < 0) break;
    const box = boxes[bi];
    const { ch } = boxRange(box);
    box.sort((a, b) => a[ch] - b[ch]);
    const mid = box.length >> 1;
    boxes.splice(bi, 1, box.slice(0, mid), box.slice(mid));
  }

  return boxes
    .filter((b) => b.length)
    .map((b) => {
      let r = 0, g = 0, bl = 0;
      for (const [pr, pg, pb] of b) { r += pr; g += pg; bl += pb; }
      return [r / b.length, g / b.length, bl / b.length] as RGB;
    });
}

function nearest(palette: RGB[], r: number, g: number, b: number): number {
  let bi = 0, bd = Infinity;
  for (let i = 0; i < palette.length; i++) {
    const [pr, pg, pb] = palette[i];
    const d = (pr - r) * (pr - r) + (pg - g) * (pg - g) + (pb - b) * (pb - b);
    if (d < bd) { bd = d; bi = i; }
  }
  return bi;
}

/* ------------------------------------------------- контурная трассировка */

type Pt = { x: number; y: number };

function traceMask(mask: Uint8Array, w: number, h: number): Pt[][] {
  const starts = new Map<number, number[]>();
  const ex: number[] = [], ey: number[] = [], tx: number[] = [], ty: number[] = [];
  const add = (sx: number, sy: number, ax: number, ay: number) => {
    const id = sy * (w + 1) + sx;
    let list = starts.get(id);
    if (!list) { list = []; starts.set(id, list); }
    list.push(ex.length);
    ex.push(sx); ey.push(sy); tx.push(ax); ty.push(ay);
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!mask[y * w + x]) continue;
      // обход так, чтобы заливка оставалась слева от направления
      if (y === 0 || !mask[(y - 1) * w + x]) add(x + 1, y, x, y);         // верх
      if (x === w - 1 || !mask[y * w + x + 1]) add(x + 1, y + 1, x + 1, y); // право
      if (y === h - 1 || !mask[(y + 1) * w + x]) add(x, y + 1, x + 1, y + 1); // низ
      if (x === 0 || !mask[y * w + x - 1]) add(x, y, x, y + 1);           // лево
    }
  }

  const used = new Uint8Array(ex.length);
  const loops: Pt[][] = [];

  for (let i = 0; i < ex.length; i++) {
    if (used[i]) continue;
    const loop: Pt[] = [];
    let cur = i;
    while (cur >= 0 && !used[cur]) {
      used[cur] = 1;
      const sx = ex[cur], sy = ey[cur], ax = tx[cur], ay = ty[cur];
      loop.push({ x: sx, y: sy });
      const dx = ax - sx, dy = ay - sy;
      const endId = ay * (w + 1) + ax;
      const cands = starts.get(endId);
      let next = -1, bestScore = Infinity;
      if (cands) {
        for (const c of cands) {
          if (used[c]) continue;
          const cdx = ex[c] - ax, cdy = ey[c] - ay;
          const cross = dx * cdy - dy * cdx; // <0 — поворот влево на экране
          if (cross < bestScore) { bestScore = cross; next = c; }
        }
      }
      cur = next;
    }
    if (loop.length >= 4) loops.push(loop);
  }
  return loops;
}

function rdp(pts: Pt[], eps: number): Pt[] {
  if (pts.length < 4) return pts;
  const arr = pts.concat([pts[0]]);
  if (eps <= 0.05) return arr.slice(0, -1);
  const keep = new Uint8Array(arr.length);
  keep[0] = 1;
  keep[arr.length - 1] = 1;
  const stack: number[][] = [[0, arr.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    if (b - a < 2) continue;
    const ax = arr[a].x, ay = arr[a].y, bx = arr[b].x, by = arr[b].y;
    const dx = bx - ax, dy = by - ay;
    const len = Math.hypot(dx, dy);
    let maxD = -1, idx = -1;
    for (let i = a + 1; i < b; i++) {
      const px = arr[i].x - ax, py = arr[i].y - ay;
      const d = len < 1e-9 ? Math.hypot(px, py) : Math.abs(px * dy - py * dx) / len;
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > eps && idx > 0) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  const out: Pt[] = [];
  for (let i = 0; i < arr.length - 1; i++) if (keep[i]) out.push(arr[i]);
  return out;
}

function area(pts: Pt[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
}

function toPath(pts: Pt[], smooth: boolean, sx: number, sy: number): { d: string; nodes: number } {
  const P = pts.map((p) => ({ x: r1(p.x * sx), y: r1(p.y * sy) }));
  if (!smooth || P.length < 4) {
    let d = `M${P[0].x} ${P[0].y}`;
    for (let i = 1; i < P.length; i++) d += `L${P[i].x} ${P[i].y}`;
    return { d: d + "Z", nodes: P.length };
  }
  const n = P.length;
  const mid = (a: Pt, b: Pt) => ({ x: r1((a.x + b.x) / 2), y: r1((a.y + b.y) / 2) });
  let m = mid(P[n - 1], P[0]);
  let d = `M${m.x} ${m.y}`;
  let nodes = 1;
  for (let i = 0; i < n; i++) {
    const c = P[i];
    const nx = mid(c, P[(i + 1) % n]);
    d += `Q${c.x} ${c.y} ${nx.x} ${nx.y}`;
    nodes += 2;
  }
  return { d: d + "Z", nodes };
}

/* ------------------------------------------------------------------ build */

function doc(w: number, h: number, ow: number, oh: number, body: string[]) {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${w} ${h}" width="${ow}" height="${oh}" fill-rule="nonzero">\n` +
    body.join("\n") +
    `\n</svg>`
  );
}

function withPreview(svg: string, strokeWidth: number) {
  const pathCount = (svg.match(/<path /g) || []).length;
  const rectCount = (svg.match(/<rect class="mz"/g) || []).length;
  const pStep = pathCount ? Math.min(80, 1600 / pathCount) : 80;
  const rStep = rectCount ? Math.min(18, 1200 / rectCount) : 18;
  const huge = rectCount > 2500;
  let i = 0;
  let j = 0;
  return svg
    .replace(/<path fill="(#[0-9a-fA-F]{3,8})"/g, (_m, c: string) => {
      const delay = Math.round(i++ * pStep);
      return `<path class="pl" pathLength="1000" stroke="${c}" stroke-width="${strokeWidth}" style="animation-delay:${delay}ms" fill="${c}"`;
    })
    .replace(/<rect class="mz"/g, () => {
      const delay = Math.round(j++ * rStep);
      return `<rect class="mz" style="animation-delay:${delay}ms${huge ? ";animation:none" : ""}"`;
    });
}

function encodeSource(src: Source): { data: string; mime: string } {
  const mime = src.type && src.type.startsWith("image/") ? src.type : "image/png";
  if (src.bytes && src.bytes.byteLength > 0 && !src.type.includes("svg")) {
    return { data: `data:${mime};base64,${toBase64(src.bytes)}`, mime };
  }
  const c = document.createElement("canvas");
  const max = 1600;
  const scale = Math.min(1, max / Math.max(src.w, src.h));
  c.width = Math.max(1, Math.round(src.w * scale));
  c.height = Math.max(1, Math.round(src.h * scale));
  const ctx = c.getContext("2d")!;
  ctx.drawImage(src.img, 0, 0, c.width, c.height);
  return { data: c.toDataURL("image/png"), mime: "image/png" };
}

export async function convert(src: Source, opt: Options): Promise<Result> {
  const t0 = performance.now();
  const { data, gw, gh } = sample(src, opt.detail);
  const px = data.data;
  const ow = src.w, oh = src.h;
  const sx = ow / gw, sy = oh / gh;
  const body: string[] = [];
  let nodes = 0;
  let capped = false;

  if (opt.mode === "embed") {
    const { data: uri } = encodeSource(src);
    body.push(
      `  <image x="0" y="0" width="${ow}" height="${oh}" preserveAspectRatio="none" href="${uri}" xlink:href="${uri}"/>`
    );
    const svg = doc(ow, oh, ow, oh, body);
    const srcSize = src.bytes?.byteLength ?? uri.length;
    return {
      svg,
      preview: svg.replace("<image ", '<image class="pl" style="animation-delay:120ms" '),
      layers: 1,
      nodes: 1,
      palette: [],
      gw, gh,
      srcBytes: srcSize,
      svgBytes: new TextEncoder().encode(svg).length,
      capped: false,
      ms: performance.now() - t0,
    };
  }

  if (opt.mode === "mosaic") {
    const palette = medianCut(px, opt.colors);
    const cell = Math.max(2, Math.round(opt.cell));
    const cols = Math.ceil(gw / cell), rows = Math.ceil(gh / cell);
    capped = cols * rows > 9000;
    const grid = new Int16Array(cols * rows);
    const alpha = new Uint8Array(cols * rows);
    for (let cy = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        let r = 0, g = 0, b = 0, n = 0, a = 0;
        for (let y = cy * cell; y < Math.min(gh, (cy + 1) * cell); y++) {
          for (let x = cx * cell; x < Math.min(gw, (cx + 1) * cell); x++) {
            const o = (y * gw + x) * 4;
            if (px[o + 3] < 24) continue;
            r += px[o]; g += px[o + 1]; b += px[o + 2]; n++;
            a += px[o + 3];
          }
        }
        const i = cy * cols + cx;
        if (!n) { grid[i] = -1; alpha[i] = 0; continue; }
        grid[i] = nearest(palette, r / n, g / n, b / n);
        alpha[i] = 255;
      }
    }
    if (opt.background) body.push(`  <rect x="0" y="0" width="${ow}" height="${oh}" fill="#F3F0E6"/>`);
    let mz = 0;
    for (let cy = 0; cy < rows; cy++) {
      let cx = 0;
      while (cx < cols) {
        const i = cy * cols + cx;
        if (alpha[i] === 0) { cx++; continue; }
        const color = grid[i];
        let run = 1;
        while (cx + run < cols && alpha[i + run] === 1 && grid[i + run] === color) run++;
        const x0 = cx * cell, y0 = cy * cell, w0 = run * cell;
        body.push(
          `  <rect class="mz" x="${r1(x0 * sx)}" y="${r1(y0 * sy)}" width="${r1(w0 * sx)}" height="${r1(cell * sy)}" fill="${hex(palette[color])}"/>`
        );
        mz++;
        nodes++;
        cx += run;
      }
    }
    const svg = doc(ow, oh, ow, oh, body);
    return {
      svg,
      preview: withPreview(svg, Math.max(0.05, ow / 430)),
      layers: palette.length,
      nodes,
      palette: palette.map(hex),
      gw, gh,
      srcBytes: src.bytes?.byteLength ?? 0,
      svgBytes: new TextEncoder().encode(svg).length,
      capped,
      ms: performance.now() - t0,
    };
  }

  /* ------------------------------------------------------- трассировка */
  const palette = medianCut(px, Math.max(2, opt.colors));
  const idx = new Int16Array(gw * gh).fill(-1);
  for (let i = 0; i < gw * gh; i++) {
    const o = i * 4;
    if (px[o + 3] < 24) continue;
    idx[i] = nearest(palette, px[o], px[o + 1], px[o + 2]);
  }

  type Shape = { fill: string; d: string; a: number; n: number };
  const shapes: Shape[] = [];

  for (let ci = 0; ci < palette.length; ci++) {
    const mask = new Uint8Array(gw * gh);
    let on = 0;
    for (let i = 0; i < gw * gh; i++) if (idx[i] === ci) { mask[i] = 1; on++; }
    if (!on) continue;
    const loops = traceMask(mask, gw, gh);
    for (const loop of loops) {
      const simplified = rdp(loop, opt.epsilon);
      if (simplified.length < 3) continue;
      const a = area(simplified);
      if (a < 0.7) continue;
      const { d, nodes: n } = toPath(simplified, opt.smooth, sx, sy);
      shapes.push({ fill: hex(palette[ci]), d, a, n });
    }
  }

  shapes.sort((p, q) => q.a - p.a);
  const MAX = 1400;
  if (shapes.length > MAX) { shapes.length = MAX; capped = true; }

  if (opt.background) body.push(`  <rect x="0" y="0" width="${ow}" height="${oh}" fill="#F3F0E6"/>`);
  for (const s of shapes) {
    body.push(`  <path fill="${s.fill}" d="${s.d}"/>`);
    nodes += s.n;
  }

  const svg = doc(ow, oh, ow, oh, body);
  const usedColors = new Set(shapes.map((s) => s.fill));
  return {
    svg,
    preview: withPreview(svg, Math.max(0.05, ow / 430)),
    layers: shapes.length,
    nodes,
    palette: [...usedColors],
    gw, gh,
    srcBytes: src.bytes?.byteLength ?? 0,
    svgBytes: new TextEncoder().encode(svg).length,
    capped,
    ms: performance.now() - t0,
  };
}

export function downloadSvg(svg: string, name: string) {
  const base = (name || "kontur").replace(/\.[a-z0-9]+$/i, "").replace(/[^\wа-яА-ЯёЁ-]+/g, "-") || "kontur";
  const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${base}.svg`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}
