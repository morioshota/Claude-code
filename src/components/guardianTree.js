/* 🌳 積立の大樹の絵。顔のある守り神のような木を、1ドットずつ描く(モンスターと同じ、平塗り3〜4段＋濃い輪郭)。
   原点(0,0)=根もとの中央。yは上がマイナス。大きさは height(ドット)で決まり、模様の細かさは変えない=大きいほど描きこみが増える
   ⚠ すべて決まった乱数で描く(見るたびに形が変わらない)。目は小さな点(モンスターの描き直しのときのオーナー指摘: 大きく光る目は不気味) */
import { mulberry32 } from "../lib/util.js";

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), mul = (a, k) => a.map((v) => v * k);
const n2 = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const INK = hex("#2c1c14"), SNOW = hex("#f2f7fc");
const FRUIT = { jp: "#ff8fb0", us: "#e8483f", world: "#9b6bea", em: "#ff9d3d", dev: "#5cc98a", bond: "#9fb4d6", reit: "#f0cf4a", other: "#d6dbe8" };
const cache = new Map();

export function renderGuardian(g, season, closed = false) {
  const key = [g.height, g.fruits, g.gold, g.moves, g.regions.join(), Object.keys(g.has).join(), season.key, closed].join("|");
  if (cache.has(key)) return cache.get(key);
  const H = g.height, has = g.has, rng = mulberry32(77123), snow = season.key === "winter";
  const W = Math.ceil(H * 1.24) + 40, h = Math.ceil(H * 1.06) + 34, ax = W >> 1, ay = h - 24;
  const buf = new Uint8ClampedArray(W * h * 4), leaf = new Uint8Array(W * h);
  const put = (x, y, c, a = 255) => { x = Math.round(x) + ax; y = Math.round(y) + ay; if (x < 0 || y < 0 || x >= W || y >= h) return; const o = (y * W + x) * 4; if (a < 255 && buf[o + 3]) { for (let k = 0; k < 3; k++) buf[o + k] += (c[k] - buf[o + k]) * (a / 255); return; } buf[o] = c[0]; buf[o + 1] = c[1]; buf[o + 2] = c[2]; buf[o + 3] = a; };
  const each = (cx, cy, rx, ry, fn) => { for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) { const u = (x - cx) / rx, v = (y - cy) / ry, d = u * u + v * v; if (d <= 1) fn(x, y, u, v, d); } };
  const oval = (cx, cy, rx, ry, c) => each(cx, cy, Math.max(0.6, rx), Math.max(0.6, ry), (x, y) => put(x, y, c));
  const line = (x0, y0, x1, y1, r0, r1, col, bend = 0) => { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.2); for (let k = 0; k <= n; k++) { const t = k / n, r = r0 + (r1 - r0) * t; col(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * bend, r, t); } };
  /* 影 */
  each(H * 0.06, 2, H * 0.4, H * 0.105, (x, y, u, v, d) => put(x, y, [18, 24, 34], d > 0.75 ? 46 : 84));

  /* ---- 幹と根と枝 ---- */
  const k = Math.max(0, Math.min(1, (H - 45) / 110)), bw = H * (0.045 + 0.1 * k), trunkH = H * 0.5;
  const half = (t) => bw * (0.88 + 0.85 * Math.exp(-t * 6.5) + 0.22 * Math.max(0, t - 0.6) / 0.4 - 0.1 * Math.sin(t * 6));
  const B = hex("#8f6440"), bark = [mul(B, 0.5), mul(B, 0.72), B, mix(B, hex("#e2b683"), 0.55)];
  const wood = (x, y, s) => { // s: -1(左=影)〜1(右=光)
    const wave = Math.floor((x + Math.sin(y / 11) * 2.2 + n2(Math.floor(y / 17), 3) * 3) / 3.4), g1 = n2(wave, Math.floor(y / 13));
    const i = s > 0.42 ? 3 : s > -0.28 ? 2 : s > -0.72 ? 1 : 0; let c = bark[i]; if (g1 > 0.72) c = bark[Math.max(0, i - 1)]; else if (g1 < 0.1 && i < 3) c = bark[i + 1]; return c;
  };
  const limb = (x0, y0, x1, y1, r0, r1, bend) => { line(x0, y0, x1, y1, r0 + 1, r1 + 1, (x, y, r) => oval(x, y, r, r, INK), bend); line(x0, y0, x1, y1, r0, r1, (x, y, r) => each(x, y, Math.max(0.7, r), Math.max(0.7, r), (px, py, u, v) => put(px, py, wood(px, py, u * 0.6 - v * 0.8))), bend); };
  const roots = H < 60 ? [] : [[-2.15, 3, 0.32], [2.2, 2, 0.34], [-1.25, 9, 0.36], [1.3, 9, 0.36], [0.1, 10, 0.3]];
  roots.forEach(([x, y, r]) => limb(x * bw * 0.35, -bw * 0.35, x * bw, y * k, bw * r, bw * 0.08, -bw * 0.12));
  const br = H * 0.034;
  if (H > 90) { limb(bw * 0.5, -trunkH * 0.8, H * 0.39, -H * 0.455, br * 1.25, br * 0.6, H * 0.035); limb(-bw * 0.5, -trunkH * 0.78, -H * 0.4, -H * 0.465, br * 1.25, br * 0.6, H * 0.035); }
  for (let y = 0; y <= trunkH; y++) { const w = half(y / trunkH); for (let x = -Math.ceil(w); x <= w; x++) { const s = x / w; put(x, -y, Math.abs(x) > w - 1.1 ? INK : wood(x, -y, s)); } }

  /* ---- 葉 ---- */
  const L = hex(season.leaf), pal = [mul(L, 0.42), mul(L, 0.66), L, mix(L, hex(season.leafHi), 0.75)];
  const clumps = H < 62 ? [[0, -0.7, 0.2], [-0.15, -0.6, 0.15], [0.15, -0.6, 0.15]]
    : [[0, -0.83, 0.17], [-0.2, -0.78, 0.17], [0.2, -0.78, 0.17], [-0.37, -0.67, 0.15], [0.37, -0.67, 0.15], [-0.48, -0.555, 0.105], [0.48, -0.555, 0.105], [0, -0.67, 0.21], [-0.23, -0.62, 0.17], [0.23, -0.62, 0.17], [-0.37, -0.53, 0.115], [0.36, -0.53, 0.115], [-0.13, -0.52, 0.12], [0.14, -0.52, 0.12], [0, -0.55, 0.11]];
  const cl = clumps.map(([x, y, r]) => [x * H + (rng() - 0.5) * H * 0.025, y * H + (rng() - 0.5) * H * 0.025, r * H * (0.96 + rng() * 0.1)]);
  cl.forEach(([x, y, r]) => each(x, y, r + 1.4, r + 1.4, (px, py) => put(px, py, mul(pal[0], 0.55)))); // 外側の輪郭
  cl.forEach(([cx, cy, r], i) => {
    // 縁を葉の形にぎざぎざさせる
    each(cx, cy, r + 1, r + 1, (px, py, u, v, d) => {
      const a = Math.atan2(v, u), edge = 1 - 0.1 * n2(Math.floor(a * 7), i); if (Math.sqrt(d) > edge) return;
      const cell = n2(Math.floor(px / 3) + i, Math.floor(py / 2.4)), l = u * 0.5 - v * 0.85 + (cell - 0.5) * 0.5;
      let t = l > 0.62 ? 3 : l > 0.08 ? 2 : l > -0.5 ? 1 : 0, c = pal[t];
      if (Math.sqrt(d) > edge - 1.6 / r && v > -0.2) c = pal[0];
      if (snow && -v + (cell - 0.5) * 0.35 > 0.55) c = t > 2 ? SNOW : mix(SNOW, hex("#b9cde8"), 0.55);
      else if (season.key === "spring" && cell > 0.8) c = hex(cell > 0.9 ? "#ffd3e2" : "#ff9fc0");
      else if (has.gold && n2(Math.floor(px / 3) * 3, Math.floor(py / 3) + 9) > 0.93) c = hex("#ffd75e");
      put(px, py, c); { const o = (Math.round(py) + ay) * W + Math.round(px) + ax; if (o >= 0 && o < W * h) leaf[o] = 1 + t; }
    });
  });
  const leaves = buf.slice(); // 葉を描き終えたところ(光らせるのは、最後まで葉のまま見えている点だけ)
  if (H > 60) for (let y = -H * 0.47; y < -H * 0.4; y++) for (let x = -bw; x < bw; x++) { const o = ((Math.round(y) + ay) * W + Math.round(x) + ax) * 4; if (Math.abs(x) < half(0.85) - 1 && buf[o + 3] && y > -H * 0.45) put(x, y, bark[0], 80); } // 葉の落とす影

  /* ---- 実(持っているファンドの種類で色が変わる) ---- */
  const fr = Math.max(2, Math.min(5.5, H * 0.019)), cols = (g.regions.length ? g.regions : ["other"]).map((r) => hex(FRUIT[r] || FRUIT.other)), spots = [];
  for (let t = 0; t < 900 && spots.length < g.fruits + g.gold; t++) { const a = rng() * 6.283, q = Math.sqrt(rng()), x = Math.cos(a) * q * H * 0.46, y = -H * 0.64 + Math.sin(a) * q * H * 0.2; if (!cl.some((c) => Math.hypot(x - c[0], y - c[1]) < c[2] * 0.8)) continue; if (spots.some((s) => Math.hypot(s[0] - x, s[1] - y) < fr * 3.6)) continue; spots.push([x, y]); }
  spots.forEach(([x, y], i) => { const gold = i < g.gold, c = gold ? hex("#ffcf3f") : cols[i % cols.length], r = gold ? fr * 1.25 : fr; put(x, y - r - 1, INK); put(x, y - r - 2, INK); oval(x, y, r + 1, r + 1, INK); each(x, y, r, r, (px, py, u, v) => put(px, py, u * 0.5 - v * 0.8 > 0.45 ? mix(c, [255, 255, 255], 0.55) : u * 0.5 - v * 0.8 < -0.4 ? mul(c, 0.68) : c)); });

  /* ---- 顔 ---- */
  const fy = -H * 0.245, w = half(0.49) * 0.98, moss = hex(snow ? "#a9c4b0" : "#7fa858"), mossD = mul(moss, 0.62);
  if (has.face) {
    [-1, 1].forEach((s) => {
      const ex = s * w * 0.42, ey = fy;
      each(ex, ey, w * 0.24, w * 0.24, (x, y, u, v, d) => put(x, y, bark[1], d > 0.6 ? 90 : 190)); // くぼみ
      if (closed) line(ex - w * 0.15, ey, ex + w * 0.15, ey, 0.7, 0.7, (x, y) => oval(x, y, Math.max(0.6, w * 0.035), Math.max(0.6, w * 0.035), INK), w * 0.08);
      else { oval(ex, ey, Math.max(1, w * 0.1), Math.max(1.3, w * 0.14), INK); if (w > 16) oval(ex + w * 0.035, ey - w * 0.055, w * 0.035, w * 0.04, hex("#fff6dc")); }
      if (has.brow) { line(ex - s * w * 0.2, ey - w * 0.33, ex + s * w * 0.4, ey - w * 0.13, w * 0.09, w * 0.05, (x, y, r) => oval(x, y + 1, r + 1, r + 1, mul(mossD, 0.6)), -w * 0.17); line(ex - s * w * 0.2, ey - w * 0.33, ex + s * w * 0.4, ey - w * 0.13, w * 0.09, w * 0.05, (x, y, r) => each(x, y, r, r, (px, py, u, v) => put(px, py, v < -0.1 ? moss : mossD)), -w * 0.17); }
      else if (w > 12) line(ex - w * 0.13, ey - w * 0.24, ex + w * 0.13, ey - w * 0.24, 0.6, 0.6, (x, y) => oval(x, y, 0.8, 0.8, bark[0]), -w * 0.06);
      if (!has.beard) each(ex + s * w * 0.2, ey + w * 0.34, w * 0.13, w * 0.08, (x, y) => put(x, y, hex("#e58a6a"), 110));
    });
    // 鼻: 丸いこぶ
    const ny = fy + w * 0.3; oval(0, ny + 1, w * 0.19 + 1, w * 0.22 + 1, bark[0]); each(0, ny, w * 0.19, w * 0.22, (x, y, u, v) => put(x, y, u * 0.6 - v * 0.8 > 0.35 ? bark[3] : u * 0.6 - v * 0.8 > -0.4 ? bark[2] : bark[1]));
    // 口: ほほえみ
    const my = fy + w * 0.68; line(-w * 0.32, my - w * 0.03, w * 0.32, my - w * 0.03, 1, 1, (x, y, _, t) => oval(x, y, w * 0.03 + w * 0.05 * Math.sin(t * Math.PI), w * 0.03 + w * 0.05 * Math.sin(t * Math.PI), INK), w * 0.13);
    if (has.beard) { // こけのひげ
      for (let y = 0; y < w * 1.25; y++) { const q = y / (w * 1.25), ww = w * 0.62 * Math.sqrt(1 - q) * (0.9 + 0.12 * Math.sin(y * 0.7)); for (let x = -ww; x <= ww; x++) { if (y < w * 0.22 && Math.abs(x) < w * 0.3) continue; put(x, my + w * 0.02 + y, Math.abs(x) > ww - 1.2 ? mul(mossD, 0.6) : n2(Math.floor((x + Math.sin(y / 5) * 1.5) / 2.2), Math.floor(y / 9)) > 0.5 ? moss : mossD); } }
    }
    if (has.brow) [-1, 1].forEach((s) => { const y0 = fy + w * 0.52; line(s * w * 0.05, y0, s * w * 0.56, y0 + w * 0.12, w * 0.09, w * 0.03, (x, y, r) => oval(x, y + 0.8, r + 0.9, r + 0.9, mul(mossD, 0.6)), -w * 0.07); line(s * w * 0.05, y0, s * w * 0.56, y0 + w * 0.12, w * 0.09, w * 0.03, (x, y, r) => each(x, y, r, r, (px, py, u, v) => put(px, py, v < 0 ? moss : mossD)), -w * 0.07); });
  }

  /* ---- くらしのしるし ---- */
  const u = Math.max(0.55, H / 200); // 小物の大きさ
  if (has.ivy) for (let y = 4; y < trunkH * 0.86; y += 5 * Math.sqrt(u)) { const t = y / trunkH, x = -half(t) * (0.86 + 0.1 * Math.sin(y / 7)), f = n2(Math.floor(y), 5) > 0.7; oval(x, -y, 3 * u + 0.8, 2.4 * u + 0.8, mul(pal[0], 0.7)); oval(x, -y, 3 * u, 2.4 * u, n2(y, 1) > 0.5 ? pal[2] : pal[1]); if (f) { oval(x + 1, -y - 1, 2.1 * u, 2.1 * u, hex("#fff3f8")); put(x + 1, -y - 1, hex("#ffc94a")); } }
  if (has.rope) { const ry = -H * 0.075, wr = half(0.15) + 2, rr = 4.4 * u; for (let x = -wr; x <= wr; x++) { const y = ry + (1 - (x / wr) ** 2) * 6 * u; for (let q = -rr - 1; q <= rr + 1; q++) put(x, y + q, Math.abs(q) > rr ? INK : Math.floor((x + q) / (3.2 * u)) % 2 ? hex("#e9d49a") : hex("#c8a85f")); }
    [-0.55, 0, 0.55].forEach((p) => { const x = wr * p, y = ry + (1 - p * p) * 6 * u + rr; for (let q = 0; q < 15 * u; q++) { const o = Math.floor(q / (4 * u)) % 2 ? 2.4 * u : 0; for (let d = -2.6 * u; d <= 2.6 * u; d++) put(x + d + o, y + q, Math.abs(d) > 2 * u ? hex("#b8c2d4") : [255, 255, 255]); } }); }
  if (has.squirrel) { const x = w * 0.42, y = -H * 0.4, r = 7.5 * u; oval(x, y, r + 1.5, r * 1.12 + 1.5, bark[3]); oval(x, y, r, r * 1.12, hex("#24150f")); const c = hex("#c97a3c"); oval(x - r * 0.45, y - r * 0.1, r * 0.2, r * 0.32, c); oval(x + r * 0.45, y - r * 0.1, r * 0.2, r * 0.32, c); oval(x, y + r * 0.42, r * 0.62, r * 0.52, c); oval(x, y + r * 0.62, r * 0.3, r * 0.24, hex("#f6dfbd")); put(x - r * 0.28, y + r * 0.3, INK); put(x + r * 0.28, y + r * 0.3, INK); put(x, y + r * 0.52, INK); }
  if (has.swing) { const x = -H * 0.33, y0 = -H * 0.44, y1 = -H * 0.13, d = 8 * u; [-d, d].forEach((o) => { for (let y = y0; y < y1; y++) put(x + o, y, Math.floor(y / 2) % 2 ? hex("#d9c08a") : hex("#8d7445")); }); for (let q = 0; q < 3.4 * u + 1; q++) for (let o = -d - 3; o <= d + 3; o++) put(x + o, y1 + q, q < 1 ? hex("#d59a5c") : q > 3 * u ? INK : hex("#a5683a")); }
  const nest = has.nest ? [H * 0.36, -H * 0.485] : null;
  if (nest) { const [x, y] = nest, r = 12 * u;
    if (has.chick) [-0.5, 0.05, 0.58].forEach((o, i) => { const cx = x + o * r, cy = y - r * 0.5 - (i === 1 ? r * 0.14 : 0), q = r * 0.34; oval(cx, cy, q + 1, q + 1, INK); each(cx, cy, q, q, (a, b, c, d) => put(a, b, c * 0.5 - d * 0.8 < -0.35 ? hex("#dba62e") : hex("#ffe05c"))); put(cx - q * 0.4, cy - q * 0.1, INK); put(cx + q * 0.4, cy - q * 0.1, INK); oval(cx, cy + q * 0.3, Math.max(0.8, q * 0.28), Math.max(0.6, q * 0.2), hex("#f2762e")); });
    else if (has.egg) [-0.42, 0.05, 0.5].forEach((o) => { oval(x + o * r, y - r * 0.32, r * 0.25 + 1, r * 0.34 + 1, INK); oval(x + o * r, y - r * 0.32, r * 0.25, r * 0.34, hex("#eaf6ff")); });
    each(x, y, r + 1, r * 0.55 + 1, (a, b, c, d) => { if (d > -0.35) put(a, b, INK); }); each(x, y, r, r * 0.55, (a, b, c, d) => { if (d > -0.3) put(a, b, n2(Math.floor((a + b) / 2), Math.floor((a - b) / 2)) > 0.5 ? hex("#c69a5b") : hex("#8d6535")); }); }
  if (has.house) { const x = -H * 0.27, y = -H * 0.6, a = 17 * u, b = 15 * u; for (let q = 0; q <= b; q++) for (let o = -a; o <= a; o++) put(x + o, y - q, Math.abs(o) > a - 1 || q < 1 ? INK : Math.floor(q / (3 * u)) % 2 ? hex("#d9a868") : hex("#c08d4e")); for (let q = 0; q <= 13 * u; q++) { const ww = (a + 5 * u) * (1 - q / (13 * u)); for (let o = -ww; o <= ww; o++) put(x + o, y - b - q, Math.abs(o) > ww - 1.3 || q < 1 ? INK : snow && q > 4 * u ? SNOW : Math.floor(q / (2.6 * u)) % 2 ? hex("#c9483f") : hex("#a83530")); } oval(x + a * 0.35, y - b * 0.52, 4 * u, 4 * u, INK); oval(x + a * 0.35, y - b * 0.52, 3 * u, 3 * u, hex("#ffe08a")); for (let q = 0; q < b * 0.7; q++) for (let o = -a * 0.7; o <= -a * 0.18; o++) put(x + o, y - q, hex("#6b4023")); for (let q = 1; q < 4 * u; q++) for (let o = -a - 4 * u; o <= a + 4 * u; o++) put(x + o, y + q, q < 2 ? hex("#b57b45") : hex("#7c4f2b")); }
  if (has.lantern) { const x0 = -H * 0.38, x1 = H * 0.3, y0 = -H * 0.41; line(x0, y0, x1, y0, 0.6, 0.6, (x, y) => put(x, y, INK), H * 0.05); [0.14, 0.32, 0.68, 0.86].forEach((t, i) => { const x = x0 + (x1 - x0) * t, y = y0 + Math.sin(t * Math.PI) * H * 0.05 + 7 * u; oval(x, y, 5 * u + 1, 6 * u + 1, INK); each(x, y, 5 * u, 6 * u, (a, b, c, d) => put(a, b, Math.abs(d) > 0.78 ? INK : Math.floor(b / 2) % 2 ? hex(i % 2 ? "#ffd98a" : "#ff6a4d") : hex(i % 2 ? "#ffc552" : "#e8432f"))); }); }
  if (has.crown) [-0.2, -0.1, 0, 0.1, 0.2].forEach((o, i) => { const x = o * H, y = -H * (0.965 - Math.abs(o) * 0.35), r = (i === 2 ? 8 : 6) * u; for (let q = 0; q < 5; q++) { const a = (q / 5) * 6.283 - 1.57; oval(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.5 + 0.8, r * 0.5 + 0.8, hex("#a8507a")); } for (let q = 0; q < 5; q++) { const a = (q / 5) * 6.283 - 1.57; oval(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.48, r * 0.48, hex(i % 2 ? "#ffe3ef" : "#ffb3d1")); } oval(x, y, r * 0.34, r * 0.34, hex("#ffd24a")); });
  /* 足もと: ファンドの色の花・リバランスのきのこ */
  if (H > 60) g.regions.forEach((r, i) => { const c = hex(FRUIT[r] || FRUIT.other); for (let q = 0; q < 3; q++) { const a = 0.5 + ((i * 3 + q * 7) % 17) / 17 * 2.2, x = -Math.cos(a) * bw * (2.3 + (q % 2) * 0.5) * 1.05 + (i - 1) * 2, y = 4 + Math.sin(a) * 11 * k; for (let s = 0; s < 5 * u + 2; s++) put(x, y - s, hex("#3f7a45")); const f = 1.7 * u + 0.8, ty = y - 5 * u - 3; [[-f, 0], [f, 0], [0, -f], [0, f]].forEach(([p, s]) => oval(x + p, ty + s, f * 0.8, f * 0.8, c)); oval(x, ty, f * 0.55, f * 0.55, hex("#fff2b8")); } });
  for (let i = 0; i < g.moves; i++) { const x = [1.75, -1.7, 2.35, -2.3, 1.2, -1.1][i] * bw, y = [3, 5, 8, 1, 11, 12][i] * k, r = (5 - (i % 3) * 0.8) * u; for (let q = 0; q < r * 1.1; q++) for (let o = -r * 0.32; o <= r * 0.32; o++) put(x + o, y - q, hex("#f4e6cd")); each(x, y - r * 1.1, r + 1, r * 0.8 + 1, (a, b, c, d) => { if (d < 0.25) put(a, b, INK); }); each(x, y - r * 1.1, r, r * 0.8, (a, b, c, d) => { if (d < 0.1) put(a, b, hex(i % 2 ? "#e2a13a" : "#d94a42")); }); oval(x - r * 0.35, y - r * 1.35, r * 0.17, r * 0.14, [255, 255, 255]); oval(x + r * 0.35, y - r * 1.25, r * 0.17, r * 0.14, [255, 255, 255]); }

  const cv = document.createElement("canvas"); cv.width = W; cv.height = h;
  cv.getContext("2d").putImageData(new ImageData(buf, W, h), 0, 0);
  /* 最高値のあいだの光: 葉だけを明るい金色にした1枚(sheen。帯の形に切って流す)と、きらめきを置く所(stars) */
  const lit = new Uint8ClampedArray(W * h * 4), spot = [], gold = [hex("#d9b23c"), hex("#f2d457"), hex("#fff09a"), hex("#fffbe0")];
  for (let o = 0; o < W * h; o++) if (leaf[o] && [0, 1, 2].every((q) => buf[o * 4 + q] === leaves[o * 4 + q])) { const c = gold[leaf[o] - 1]; lit[o * 4] = c[0]; lit[o * 4 + 1] = c[1]; lit[o * 4 + 2] = c[2]; lit[o * 4 + 3] = 255; if (leaf[o] > 2) spot.push(o); }
  const sheen = document.createElement("canvas"); sheen.width = W; sheen.height = h; sheen.getContext("2d").putImageData(new ImageData(lit, W, h), 0, 0);
  const r2 = mulberry32(4242), stars = []; for (let t = 0; t < 600 && spot.length && stars.length < 34; t++) { const o = spot[Math.floor(r2() * spot.length)], x = o % W, y = Math.floor(o / W); if (stars.every((q) => Math.hypot(q.x - x, q.y - y) > H * 0.075)) stars.push({ x, y, at: r2(), big: r2() > 0.6 }); }
  const out = { cv, anchorX: ax, anchorY: ay, H, nest, sheen, stars };
  if (cache.size > 24) cache.clear();
  cache.set(key, out);
  return out;
}

/* 評価額が最高のあいだの、葉のきらきら。①こずえを包む光 ②葉の上をななめに流れる金色の光の帯 ③あちこちでまたたく星 ④葉から舞いあがる光のつぶ
   now=null は動かさない(動きを減らす設定)。part="leaf"(①②) / "star"(③④)。牧場では星を夜の暗さ・ぼかしのあとに描く */
const tmp = typeof document === "undefined" ? null : document.createElement("canvas");
export function drawTreeGlow(ctx, tree, x, y, z, now, part = "") {
  const { sheen, stars } = tree, W = sheen.width, h = sheen.height, cx0 = x + tree.anchorX * z, cy0 = y + (tree.anchorY - tree.H * 0.66) * z;
  ctx.save();
  if (part !== "star") {
    ctx.globalAlpha = 0.34; ctx.drawImage(sheen, x, y, W * z, h * z); ctx.globalAlpha = 1; // 葉ぜんたいを明るく
    if (now !== null) {
      if (tmp.width !== W || tmp.height !== h) { tmp.width = W; tmp.height = h; }
      const c = tmp.getContext("2d"), t = (now % 2800) / 2800, bw = W * 0.36, p = -bw + (W + h * 0.45 + bw * 2) * t;
      c.globalCompositeOperation = "copy"; c.drawImage(sheen, 0, 0); c.globalCompositeOperation = "destination-in";
      const g = c.createLinearGradient(p - bw, 0, p + bw * 0.9, h * 0.45); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(0.5, "rgba(0,0,0,1)"); g.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = g; c.fillRect(0, 0, W, h); ctx.drawImage(tmp, x, y, W * z, h * z);
    }
    const R = tree.H * 0.68 * z, k = now === null ? 0.22 : 0.2 + 0.07 * Math.sin(now / 700), g = ctx.createRadialGradient(cx0, cy0, R * 0.15, cx0, cy0, R);
    g.addColorStop(0, `rgba(255,226,120,${k})`); g.addColorStop(0.6, `rgba(255,214,90,${k * 0.6})`); g.addColorStop(1, "rgba(255,214,90,0)"); ctx.fillStyle = g; ctx.fillRect(cx0 - R, cy0 - R, R * 2, R * 2);
  }
  if (part !== "leaf") {
    const u = Math.max(1, Math.round(z * Math.max(1, tree.H / 210)));
    const star = (cx, cy, n, a) => { // 4方向にのびる光。中心ほど白い
      ctx.globalAlpha = a * 0.4; ctx.fillStyle = "#ffd84a"; const b = Math.max(1, Math.round(n * 0.45)); ctx.fillRect(cx - b * u, cy - b * u, (b * 2 + 1) * u, (b * 2 + 1) * u);
      ctx.globalAlpha = a; for (let q = n; q >= 0; q--) { ctx.fillStyle = q > n * 0.6 ? "#ffd84a" : q > n * 0.3 ? "#fff3a8" : "#ffffff"; [[q, 0], [-q, 0], [0, q], [0, -q]].forEach(([i, j]) => ctx.fillRect(cx + i * u, cy + j * u, u, u)); }
    };
    stars.forEach((s) => { const a = now === null ? 0.7 : Math.max(0, Math.sin(((now / (s.big ? 1800 : 1250) + s.at) % 1) * Math.PI * 2)); if (a > 0.08) star(Math.round(x + s.x * z), Math.round(y + s.y * z), Math.max(1, Math.round((s.big ? 7 : 4) * a)), Math.min(1, a * 1.4)); });
    if (now !== null) stars.forEach((s, i) => { if (i % 2) return; const t = (now / 3600 + s.at) % 1, a = Math.sin(t * Math.PI); ctx.globalAlpha = a; ctx.fillStyle = i % 4 ? "#fff6c4" : "#ffd84a"; const px = x + (s.x + Math.sin(t * 6 + i) * 5) * z, py = y + s.y * z - t * tree.H * 0.3 * z; ctx.fillRect(Math.round(px), Math.round(py), 2 * u, 2 * u); });
  }
  ctx.restore();
}
