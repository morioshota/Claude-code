/* 進化の場面 その2(2026-12末・オーナー要望「種類が少なく、最終的にみんな同じ演出になりかねない」で追加)
   レア6・超レア8。道具(dot, disc …)は evoScenes.js の drawEvo から受け取る。書き方の決まりも同じ:
   u=ためが終わってからの秒 / R=新しい姿が出る時刻 / a=お披露目からの秒(出る前はマイナス)。乱数は持たない(rnd は番号から決まる) */

/* 文字の格子で描く小さな絵。pal=記号→色 */
const spr = (dot, rows, pal, x, y, z = 1, flip = false) => rows.forEach((r, j) => [...r].forEach((c, i) => { if (pal[c]) dot(x + (flip ? r.length - 1 - i : i) * z, y + j * z, z, pal[c]); }));

const DRAGON = [
  "....y.....y.......", "...yy....yy.......", "...gyy..gyy.......", "....ggg.ggg..r....", "..ccgggggggg.rr...", ".cggggggggggggr...",
  "cggggwkgggggggg...", "ggggggkgggggggggr.", "gyggggggggggggggg.", "gggggggggggcggggr.", ".wrwrwrgggccgggg..", "..rrrrrrrcccggggr.", ".wrwrwrccccggggg..", "..ccccccccgggggg..", "..y..y...ggggggr..",
];
const DRAGON_PAL = { g: "#2fa86a", c: "#e9f2b0", y: "#ffd166", w: "#ffffff", k: "#17131f", r: "#ff7a45" };
const CRANE = ["......kk..........", ".....www.........r", "...wwwwww......www", "kkwwwwwwwwwwwwwww.", ".kkwwwwwwwwwww....", "...kwwwwwww.......", "......wwww........", "........www......."];
const LEAF = ["...x...", ".x.x.x.", "xxxxxxx", ".xxxxx.", "x.xxx.x", "...y...", "...y..."];
const NOTE = ["..xx", "..xxx", "..x.x", "..x..", "xxx..", "xxx.."], NOTE2 = ["..xxxxx", "..xxxxx", "..x...x", "..x...x", "xxx.xxx", "xxx.xxx"];
const GEM = [".xxxxx.", "xwwxxxx", "xwxxxxd", ".xxxxd.", "..xxd..", "...d..."];
const BELL = ["...yy...", "..yyyy..", ".yhyyyg.", ".yhyyyg.", "yyhyyygg", "yyyyyygg", "gggggggg", "...oo..."];
const GEMS = [["#ff5d7a", "#a81e44"], ["#4fc3ff", "#1d63b8"], ["#5de07a", "#1c7f45"], ["#c77dff", "#6a2fb0"], ["#ffd166", "#b8801f"]];

/* 1つの場面 = (道具) => 描く。true を返さなくてよい */
export const SCENES2 = {
  /* ---------------- レア ---------------- */
  // はなび: 体が導火線のように光り、花火玉になって打ち上がる → 夜空いっぱいに開き、中から新しい姿が降りてくる
  hanabi({ W, cx, gy, cy, t, u, a, R, dot, veil, disc, ring, star, body, shadow, hue, seg, out, inn, rnd, TAU, before, after, glitter }) {
    veil("#060a24", 0.8 * seg(u, 0, 0.35));
    const boom = (x, y, q, size, id, big) => { if (q <= 0 || q >= 1) return; const n = big ? 64 : 28; for (let ringNo = big ? 3 : 2; ringNo > 0; ringNo--) for (let i = 0; i < n; i++) { const w = (i / n) * TAU + ringNo, d = out(q) * size * (ringNo / (big ? 3 : 2)); if (q < 0.7 || (i + Math.floor(t * 20)) % 2) { dot(x + Math.cos(w) * d, y + Math.sin(w) * d + q * q * 22, big && q < 0.5 ? 3 : 2, q > 0.75 ? "#c98a3a" : ["#ffffff", hue(id), hue(id + 3)][ringNo - 1]); if (q < 0.75) for (let m = 1; m < (big ? 7 : 4); m++) dot(x + Math.cos(w) * d * (1 - m * 0.05), y + Math.sin(w) * d * (1 - m * 0.05) + q * q * 22 * (1 - m * 0.1), 1, i % 2 ? "#ffe9a0" : hue(id + ringNo)); if (big && i % 2 && q > 0.15) dot(x + Math.cos(w) * d * 0.86, y + Math.sin(w) * d * 0.86 + q * q * 18, 1, "#ffe9a0"); } } };
    [[0.05, 0.22, 0.32], [0.35, 0.8, 0.24], [0.7, 0.16, 0.2]].forEach(([at, x, y], i) => { const k = seg(u, at, at + 0.3); if (k > 0 && k < 1) for (let j = 0; j < 8; j++) dot(W * x, gy - (gy - gy * y) * out(k) + j * 4, j ? 1 : 2, "#ffe9a0"); boom(W * x, gy * y, seg(u, at + 0.3, at + 1.2), 46, i * 2 + 1); });
    const top = gy * 0.34;
    if (a < 0) {
      const k = inn(seg(u, 0.95, R - 0.12)); shadow(1 - k);
      if (k <= 0) { body(before, { col: "#ffb347", k: 0.3 + 0.6 * seg(u, 0.3, 0.9), dx: Math.sin(t * 70) * 2, sy: 1 - 0.18 * seg(u, 0.6, 0.95), sx: 1 + 0.12 * seg(u, 0.6, 0.95) }); for (let i = 0; i < 20; i++) { const q = (t * 3 + rnd(i)) % 1; dot(cx + (rnd(i, 1) - 0.5) * 50 * q, gy - q * 30, 2, i % 2 ? "#ffd166" : "#ffffff"); } }
      else { const y = cy + (top - cy) * k; for (let i = 0; i < 34; i++) if (y + 8 + i * 4 < gy) dot(cx + Math.sin(i * 1.3 + t * 40) * (i * 0.28), y + 8 + i * 4, i < 12 ? 3 : 2, i < 8 ? "#ffffff" : i < 20 ? "#ffd166" : "#ff8f3d"); disc(cx, y, 9 * (1 - k * 0.4), "#ffffff"); star(cx, y, 15, "#ffe9a0"); }
    } else {
      boom(cx, top + 10, seg(a, 0, 1.9), 118, 0, true); boom(cx, top + 10, seg(a, 0.12, 1.5), 74, 4, true);
      for (let j = 0; j < 4; j++) { const T = a - 0.9 - j * 0.42, n = Math.floor(T / 1.7); if (T > 0) boom(W * (0.12 + rnd(n * 9 + j, 1) * 0.76), gy * (0.12 + rnd(n * 9 + j, 2) * 0.34), (T % 1.7) / 1.1, 38, n + j * 2); }
      const land = seg(a, 0.12, 0.62), y = (top + 34 - gy) * (1 - land * land); shadow(land);
      body(after, { dy: y - (a > 1.2 ? Math.round(Math.abs(Math.sin(a * 2.6)) * 3) : 0), sy: land >= 1 && a < 0.76 ? 0.84 : 1, sx: land >= 1 && a < 0.76 ? 1.14 : 1, col: "#fff3c4", k: 1 - seg(a, 0.1, 0.5) });
      if (land >= 1) { const q = seg(a, 0.62, 1); if (q < 1) ring(cx, gy, out(q) * 80, out(q) * 14, "#ffe9a0", 2); } glitter(6, ["#ffffff", "#ffd166", "#7fd4ff"]);
    }
    veil("#ffffff", a >= 0 ? 0.9 * (1 - seg(a, 0, 0.22)) : 0);
  },

  // ゆきのけっしょう: 吹雪 → 体が氷の柱にとじこめられる → ひびが3回 → くだけ散って、大きな結晶が背に咲く
  yuki({ W, H, cx, gy, cy, t, u, a, R, g, dot, veil, body, shadow, seg, out, back, rnd, TAU, before, show, glitter }) {
    veil("#0d2a52", 0.7 * seg(u, 0, 0.4) * (1 - 0.35 * seg(a, 0, 0.8)));
    const wind = a < 0 ? 1 : 1 - seg(a, 0, 0.8) * 0.85;
    for (let i = 0; i < 110; i++) { const sp = 0.5 + rnd(i, 1), x = (((rnd(i, 2) * W + t * 150 * sp * wind + Math.sin(t * 2 + i) * 6) % (W + 20)) + W + 20) % (W + 20) - 10, y = ((rnd(i, 3) * H + t * 46 * sp) % H); dot(x, y, i % 4 ? 1 : 2, i % 3 ? "#ffffff" : "#bfe0ff", 1); if (wind > 0.7 && i % 3 === 0) dot(x - 5, y - 1, 5, "rgba(255,255,255,.35)", 1); }
    const flake = (x, y, r, col, rot, th = 2) => { for (let i = 0; i < 6; i++) { const w = rot + (i * TAU) / 6; for (let q = 0; q < r; q += 1) dot(x + Math.cos(w) * q, y + Math.sin(w) * q, th, col); [0.45, 0.72].forEach((f) => { for (const s of [-1, 1]) for (let q = 0; q < r * 0.28; q++) dot(x + Math.cos(w) * r * f + Math.cos(w + s * 1.05) * q, y + Math.sin(w) * r * f + Math.sin(w + s * 1.05) * q, th, col); }); } };
    for (let x = 0; x < W; x += 3) dot(x, gy + 5 - Math.round((3 + Math.sin(x * 0.2) * 2 + Math.sin(x * 0.07) * 3) * seg(u, 0.2, 1.2)), 3, "#eaf4ff", 9);
    const ice = back(seg(u, 0.55, 0.95)), crack = [1.25, 1.55, 1.8].filter((k) => u > k).length;
    if (a < 0) {
      shadow(); body(before, { col: "#bfe0ff", k: 0.3 + 0.55 * seg(u, 0.4, 1), dx: ice > 0 && crack && (u % 0.3) < 0.1 ? Math.sin(t * 90) * 2 : 0 });
      if (ice > 0) {
        const w = 40, h = Math.round(92 * ice); g.globalAlpha = 0.55; g.fillStyle = "#9fd8ff"; g.beginPath(); g.moveTo(cx - w, gy + 4); g.lineTo(cx - w - 5, gy - h * 0.62); g.lineTo(cx - w * 0.45, gy - h); g.lineTo(cx + w * 0.3, gy - h * 0.94); g.lineTo(cx + w + 5, gy - h * 0.55); g.lineTo(cx + w - 2, gy + 4); g.fill();
        g.globalAlpha = 0.8; for (let q = 0; q < h * 0.8; q++) { dot(cx - w + 6 + q * 0.12, gy - 4 - q, 3, "#e6f7ff", 1); dot(cx + w - 14 + q * 0.06, gy - 4 - q * 0.62, 2, "#ffffff", 1); } g.globalAlpha = 1;
        for (let c = 0; c < crack; c++) for (let b = 0; b < 4 + c; b++) { let x = cx + (rnd(c, 1) - 0.5) * 30, y = cy - 10 + c * 14; const w0 = (b / (4 + c)) * TAU + c; for (let q = 0; q < 10 + c * 8; q++) { x += Math.cos(w0 + (rnd(b * 9 + (q >> 2), c) - 0.5) * 1.6) * 1.6; y += Math.sin(w0 + (rnd(b * 9 + (q >> 2), c) - 0.5) * 1.6) * 1.6; dot(x, y, c === 2 ? 2 : 1, "#ffffff"); } }
      }
    } else {
      const o = out(seg(a, 0, 0.8)); g.globalAlpha = 0.85 * (1 - 0.35 * seg(a, 1, 2.4)); flake(cx, cy, 88 * o, "#9fd8ff", a * 0.12, 3); flake(cx, cy, 50 * o, "#ffffff", a * 0.12 + 0.52, 2); g.globalAlpha = 1;
      shadow(); show({ col: "#e6f7ff" });
      const q = seg(a, 0, 1); if (q < 1) for (let i = 0; i < 46; i++) { const w = rnd(i, 1) * TAU, d = out(q) * (40 + rnd(i, 2) * 90), x = cx + Math.cos(w) * d, y = cy + Math.sin(w) * d + q * q * 60, s = 2 + Math.floor(rnd(i, 3) * 5 * (1 - q * 0.6)); dot(x, y, s, i % 2 ? "#9fd8ff" : "#e6f7ff"); dot(x, y, Math.max(1, s >> 1), "#ffffff", 1); }
      for (let i = 0; i < 7; i++) { const k = (a * 0.16 + rnd(i, 4)) % 1; flake(rnd(i, 5) * W + Math.sin(a + i) * 8, k * gy, 6 + rnd(i, 6) * 4, "#dff1ff", a * 0.6 + i, 1); } glitter(7, ["#ffffff", "#bfe0ff"]);
    }
    veil("#ffffff", a >= 0 ? 0.9 * (1 - seg(a, 0, 0.28)) : crack && [1.25, 1.55, 1.8].some((k) => u > k && u < k + 0.06) ? 0.35 : 0);
  },

  // うずしお: 水がせり上がって海の底へ → 渦に飲まれ → 水柱を割って飛び出す
  uzushio({ W, H, cx, gy, cy, t, u, a, R, g, dot, veil, bubble, body, shadow, seg, out, inn, rnd, TAU, before, after, glitter }) {
    const lv = a < 0 ? out(seg(u, 0, 0.75)) : 1 - out(seg(a, 0, 0.9)), y0 = gy + 14 - lv * (gy + 30);
    veil("#052a4a", 0.35 * lv + 0.12);
    if (lv > 0.01) { g.globalAlpha = 0.72; for (let x = 0; x < W; x += 3) { const y = Math.round(y0 + Math.sin(x * 0.09 + t * 5) * 4 + Math.sin(x * 0.04 - t * 3) * 3); dot(x, y, 3, "#1668a8", H - y); } g.globalAlpha = 1; for (let x = 0; x < W; x += 3) { const y = Math.round(y0 + Math.sin(x * 0.09 + t * 5) * 4 + Math.sin(x * 0.04 - t * 3) * 3); dot(x, y - 2, 3, "#ffffff", 2); dot(x, y, 3, "#7fd4ff", 3); }
      for (let i = 0; i < 6; i++) { g.globalAlpha = 0.12 * lv; g.fillStyle = "#cfeeff"; g.beginPath(); const x = W * (0.05 + i * 0.18) + Math.sin(t + i) * 8; g.moveTo(x, y0); g.lineTo(x + 14, y0); g.lineTo(x + 46, H); g.lineTo(x + 6, H); g.fill(); g.globalAlpha = 1; }
      for (let i = 0; i < 18; i++) { const q = (t * 0.5 + rnd(i, 1)) % 1, y = H - q * (H - y0); if (y > y0) bubble(rnd(i, 2) * W + Math.sin(t * 3 + i) * 4, y, 1.5 + rnd(i, 3) * 4, lv); } }
    const spin = seg(u, 0.6, R);
    const whirl = (front) => { if (spin <= 0) return; for (let k = 0; k < 9; k++) { const y = gy + 6 - k * 13, r = (18 + k * 6.5) * (0.4 + 0.6 * spin), n = 40; for (let i = 0; i < n; i++) { const w = (i / n) * TAU + t * (9 - k * 0.4) + k; if ((Math.sin(w) > 0) !== front || (i + k) % 5 === 0) continue; dot(cx + Math.cos(w) * r, y + Math.sin(w) * r * 0.24, i % 3 ? 2 : 3, i % 7 === 0 ? "#ffffff" : k % 2 ? "#7fd4ff" : "#2f9be0"); } } };
    if (a < 0) { shadow(1 - lv); whirl(false); body(before, { sx: spin > 0 ? Math.max(0.12, Math.abs(Math.cos(spin * spin * 20))) : 1, dy: -10 * lv - 14 * spin + Math.sin(t * 4) * 2, col: "#9fe3ff", k: 0.2 + 0.7 * spin }); whirl(true); }
    else {
      const p = seg(a, 0, 1.1), pil = Math.sin(Math.min(1, p * 1.15) * Math.PI) * 150; // 水柱
      if (p < 1) for (let x = -26; x <= 26; x += 3) { const h = pil * (1 - (Math.abs(x) / 34) ** 2) * (0.86 + rnd(x + 40, Math.floor(t * 12)) * 0.2); dot(cx + x, gy + 6 - h, 3, Math.abs(x) < 12 ? "#d8f3ff" : "#4fb8f0", h); dot(cx + x, gy + 4 - h, 3, "#ffffff", 4); }
      const jump = Math.sin(seg(a, 0, 0.95) * Math.PI) * 74; shadow(1 - jump / 90); body(after, { dy: -jump - (a > 1.3 ? Math.round(Math.abs(Math.sin(a * 2.4)) * 3) : 0), col: "#d8f3ff", k: 1 - seg(a, 0.05, 0.5), sy: jump > 6 ? 1.08 : a < 1.1 ? 0.88 : 1, sx: a > 0.95 && a < 1.1 ? 1.1 : 1 });
      for (let i = 0; i < 60; i++) { const v = rnd(i, 1), q = (a - rnd(i, 2) * 0.3) / (0.9 + v * 0.5); if (q > 0 && q < 1) { const x = cx + (rnd(i, 3) - 0.5) * 210 * q, y = gy - Math.sin(q * Math.PI) * (50 + v * 90); dot(x, y, 2, i % 3 ? "#9fe3ff" : "#ffffff", 3); } }
      for (let j = 0; j < 3; j++) for (let x = 0; x < W; x += 2) { const y = gy + 8 + j * 9 + Math.sin(x * 0.12 + t * (2.4 - j * 0.5) + j * 2) * 2; if ((x + j * 7 + Math.floor(t * 9)) % 16 < 11) dot(x, y, 2, j ? "#4fb8f0" : "#d8f3ff", 1); } glitter(8, ["#ffffff", "#9fe3ff", "#bff5e6"]);
    }
    veil("#d8f3ff", a >= 0 ? 0.85 * (1 - seg(a, 0, 0.25)) : seg(u, R - 0.1, R) * 0.85);
  },

  // もみじ: 秋の色になり、木の葉の竜巻に巻き上げられて姿が変わり、赤と金の葉が舞う
  momiji({ W, cx, gy, cy, t, u, a, R, dot, veil, rays, body, shadow, seg, out, rnd, TAU, before, after, glitter }) {
    const cols = ["#e5482f", "#f08a24", "#ffc53d", "#b8301f", "#ffdf7a"], leaf = (x, y, i, q, z = 1) => { const f = Math.cos(q * 6 + i) > 0; spr(dot, z > 0 ? LEAF : ["xx", "xx"], { x: cols[i % 5], y: "#7a3b12" }, Math.round(x) - 3, Math.round(y) - 3, 1, f); };
    veil("#4a1c08", 0.5 * seg(u, 0, 0.4)); for (let i = 0; i < 70; i++) dot(rnd(i, 1) * W, gy + 4 + rnd(i, 2) * 26, 3, cols[i % 5], 2);
    const up = seg(u, 0.35, R), lift = a < 0 ? up * 40 : 40 * (1 - seg(a, 0, 0.5) ** 2), fade = a < 0 ? 1 : 1 - seg(a, 0, 0.7), grow = out(seg(u, 0.1, 0.8));
    const funnel = (front) => { if (fade <= 0) return; for (let i = 0; i < 90; i++) { const h = rnd(i, 1), y = gy + 6 - ((h + t * 0.5) % 1) * 158 * grow, k = (gy + 6 - y) / 158, r = (8 + k * 62) * (1 + (1 - fade) * 2), w = rnd(i, 2) * TAU + t * (10 - k * 4); if ((Math.sin(w) > 0) !== front) continue; const x = cx + Math.cos(w) * r + Math.sin(t * 2 + k * 3) * 6; if (i % 3) leaf(x, y + Math.sin(w) * r * 0.2, i, t); else dot(x, y + Math.sin(w) * r * 0.2, 5, "rgba(255,230,190,.55)", 1); } };
    if (a >= 0) rays(11, a * 0.25, ["#ffc53d", "#ff7a45"], 0.2 * seg(a, 0, 0.5), 160);
    shadow(1 - lift / 70); funnel(false);
    if (a < 0) body(up > 0.55 && Math.floor(u * 18) % 2 ? after : before, { dy: -lift, sx: up > 0 ? Math.max(0.12, Math.abs(Math.cos(up * up * 24))) : 1, col: "#ffc53d", k: up * 0.8 });
    else body(after, { dy: -lift - (a > 1 ? Math.round(Math.abs(Math.sin(a * 2.6)) * 3) : 0), sy: a > 0.5 && a < 0.64 ? 0.85 : 1, sx: a > 0.5 && a < 0.64 ? 1.12 : 1, col: "#fff0c4", k: 1 - seg(a, 0, 0.4) });
    funnel(true);
    if (a > 0) for (let i = 0; i < 40; i++) { const q = (a * (0.16 + rnd(i, 3) * 0.12) + rnd(i, 4)) % 1; if (a > rnd(i, 5) * 0.8) leaf(rnd(i, 6) * W + Math.sin(a * 2 + i) * 14, q * gy * 1.12 - 8, i, a); }
    if (a > 0.4) glitter(6, ["#ffdf7a", "#ffffff"]);
    veil("#ffe9b0", a >= 0 ? 0.9 * (1 - seg(a, 0, 0.3)) : seg(u, R - 0.08, R) * 0.9);
  },

  // おんがく: スポットライトと五線譜。拍に合わせてはね、最後の一音で変わる
  onpu({ W, H, cx, gy, cy, t, u, a, R, g, dot, veil, body, shadow, hue, seg, out, rnd, before, after, ring, show, glitter }) {
    veil("#140a30", 0.82 * seg(u, 0, 0.3));
    const on = seg(u, 0.05, 0.3), T = a < 0 ? u : a + 100, bt = a < 0 ? [0.4, 0.75, 1.1, 1.45, 1.75].filter((k) => u >= k).pop() ?? -9 : Math.floor(a / 0.42) * 0.42, since = a < 0 ? u - bt : a - bt, pul = Math.max(0, 1 - since / 0.3);
    [[-0.05, "#ff7ac8", 0], [1.05, "#6fd6ff", 2], [0.5, "#ffe26b", 4]].forEach(([x, c, k]) => { g.globalAlpha = (0.2 + 0.12 * pul) * on; g.fillStyle = c; const q = cx + Math.sin(T * 1.7 + k) * (a < 0 ? 40 * (1 - seg(u, 1, R)) : 46); g.beginPath(); g.moveTo(W * x - 3, -4); g.lineTo(W * x + 3, -4); g.lineTo(q + 34, gy + 6); g.lineTo(q - 34, gy + 6); g.fill(); g.globalAlpha = 1; });
    for (let i = 0; i < 24; i++) { const h = Math.round((8 + 34 * Math.abs(Math.sin(T * 5 + i * 1.7)) * (0.5 + 0.5 * pul)) * on), x = (i / 24) * W; for (let q = 0; q < h; q += 4) dot(x + 1, gy + 44 - q, Math.floor(W / 24) - 2, hue(i / 3.5 + q / 20), 3); } // 音の大きさの棒
    const staff = (x) => cy - 26 + Math.sin(x * 0.045 + T * 2.2) * 13; for (let l = 0; l < 5; l++) for (let x = 0; x < W * out(seg(u, 0.1, 0.8)); x += 2) dot(x, staff(x) + l * 7 - 14, 2, "rgba(255,255,255,.42)", 1);
    for (let i = 0; i < 9; i++) { const x = (((i / 9) * (W + 30) - T * 46) % (W + 30) + W + 30) % (W + 30) - 15; if (x < W * seg(u, 0.1, 0.8)) spr(dot, i % 3 ? NOTE : NOTE2, { x: hue(i) }, Math.round(x), Math.round(staff(x) + ((i * 5) % 4) * 7 - 16 - pul * 4)); }
    shadow();
    if (a < 0) { const hop = Math.abs(Math.sin(Math.min(1, since / 0.3) * Math.PI)) * 16, last = u > 1.75; body(last && Math.floor(u * 24) % 2 ? after : before, { dy: -hop, sy: 1 - 0.12 * pul, sx: last ? Math.cos(since * 24) || 0.1 : 1 + 0.12 * pul, col: hue(bt * 9), k: 0.25 + 0.4 * pul + (last ? 0.3 : 0) }); if (bt > 0) ring(cx, gy, 20 + since * 170, (20 + since * 170) * 0.2, hue(bt * 9), 2); }
    else { show({ col: "#fff3c4", at: a > 0.6 ? { dy: -pul * 7, sy: 1 - pul * 0.06 } : {} }); ring(cx, gy, 20 + since * 150, (20 + since * 150) * 0.2, hue(Math.floor(a / 0.42)), 2);
      for (let i = 0; i < 26; i++) { const w = rnd(i, 1) * 6.28, q = seg(a, 0, 1.2 + rnd(i, 2) * 0.6); if (q < 1) spr(dot, i % 2 ? NOTE : NOTE2, { x: hue(i) }, Math.round(cx + Math.cos(w) * out(q) * (50 + rnd(i, 3) * 80)), Math.round(cy + Math.sin(w) * out(q) * 80 - q * 20)); } glitter(8, ["#ff7ac8", "#6fd6ff", "#ffe26b"]); }
    veil("#ffffff", a >= 0 ? 0.9 * (1 - seg(a, 0, 0.25)) : seg(u, R - 0.05, R) * 0.9);
  },

  // くすだま: 金のくす玉がおりてきて、ゆれて、ぱかっと割れる
  kusudama({ W, H, cx, gy, cy, t, u, a, R, g, dot, veil, disc, rays, body, shadow, hue, seg, out, back, rnd, after, before, show, glitter }) {
    veil("#3a0a1e", 0.5 * seg(u, 0, 0.3)); for (let i = 0; i < 12; i++) { const x = i * (W / 11), d = 12 + Math.sin((i / 11) * Math.PI) * 14; dot(x - W / 22, d - 10, Math.ceil(W / 11), i % 2 ? "#ffffff" : "#e23c4a", 9); } // 紅白の幕
    const y0 = cy - 72, y = -60 + (y0 + 60) * back(seg(u, 0.05, 0.7)), swing = u > 0.7 && a < 0 ? Math.sin((u - 0.7) * 11) * 9 * (u > 1.35 ? 1.6 : 1) : 0, op = a < 0 ? 0 : out(seg(a, 0, 0.4)), r = 34;
    if (a >= 0) rays(12, a * 0.3, ["#ffd166", "#ff8fa8"], 0.24 * seg(a, 0, 0.4), 170);
    shadow(); if (a < 0) body(before, { dy: -Math.abs(Math.sin(u * 8)) * 6, col: "#ffd166", k: 0.15 + 0.3 * seg(u, 1, R), dx: 0 }); else show({ col: "#fff3c4" });
    const X = cx + swing; if (a < 1.8) { g.globalAlpha = 1 - seg(a, 1.2, 1.8); dot(X, 0, 1, "#ffe9a0", Math.max(0, y - r));
      [-1, 1].forEach((d) => { const q = op * 1.15, ox = X + d * op * 30, oy = y - op * 8; for (let j = -r; j <= r; j++) for (let i = 0; i <= Math.sqrt(r * r - j * j); i += 1) { const px = d * i, py = j, rx = px * Math.cos(d * q) - py * Math.sin(d * q), ry = px * Math.sin(d * q) + py * Math.cos(d * q); const e = i > Math.sqrt(r * r - j * j) - 2.5; dot(ox + rx, oy + ry, op > 0 ? 2 : 1, e ? "#a86a12" : (i + j + 200) % 14 < 2 ? "#fff3c4" : d < 0 ? "#ffc53d" : "#e9a92f"); } });
      if (a < 0) { dot(X - 1, y - r, 2, "#a86a12", r * 2); for (let k = 0; k < 3; k++) { const c = ["#e23c4a", "#ffffff", "#3b7cf0"][k]; for (let q = 0; q < 26; q++) dot(X - 8 + k * 7 + Math.sin(q * 0.3 + t * 6) * 2, y + r + q, 3, c, 1); } } g.globalAlpha = 1; }
    if (a >= 0) { const L = 74 * out(seg(a, 0.05, 0.5)), al = 1 - seg(a, 2.6, 3.2); if (al > 0) { g.globalAlpha = al; const bw = L * 1.1; dot(cx - bw / 2, y + 2, bw, "#ffffff", 21); dot(cx - bw / 2, y + 2, bw, "#e23c4a", 2); dot(cx - bw / 2, y + 21, bw, "#e23c4a", 2); g.fillStyle = "#c22338"; g.font = "bold 16px 'DotGothic16', monospace"; g.textAlign = "center"; if (L > 66) g.fillText("祝・進化", cx, y + 18); g.textAlign = "start"; g.globalAlpha = 1; }
      if (a < 1.9) for (let i = 0; i < 14; i++) { const w = -Math.PI / 2 + (i / 13 - 0.5) * 3, l = out(seg(a, 0, 0.7)) * (60 + rnd(i) * 50), dr = seg(a, 0.6, 2) * 60; for (let q = 4; q < l; q += 2) dot(cx + Math.cos(w) * q + Math.sin(q * 0.25 + a * 5) * 3, y + Math.sin(w) * q * 0.7 + (q / 60) ** 2 * 20 + dr, 2, hue(i)); } // 紙テープ
      for (let i = 0; i < 90; i++) { const q = a * (0.2 + rnd(i, 1) * 0.16) + rnd(i, 2) * 0.2; if (a > rnd(i, 3) * 0.5) dot(cx + (rnd(i, 4) - 0.5) * W * 1.1 * Math.min(1, 0.3 + a) + Math.sin(a * 4 + i) * 6, y + ((q * H * 0.9) % (H - y)), 3, i % 5 ? hue(i) : "#fff3c4", Math.sin(a * 10 + i) > 0 ? 2 : 4); } glitter(7, ["#ffd166", "#ffffff"]); }
    veil("#ffffff", a >= 0 ? 0.75 * (1 - seg(a, 0, 0.2)) : 0);
  },

  /* ---------------- 超レア(0〜0.85秒は まっくら) ---------------- */
  // ぎんが: ブラックホールに吸いこまれ、宇宙が1点に。ビッグバンで銀河が生まれる
  ginga({ W, H, cx, gy, cy, t, u, a, R, g, dot, veil, disc, ring, star, body, hue, seg, out, inn, back, rnd, TAU, before, show, after, glitter }) {
    veil("#02020c", 0.97 * seg(u, 0, 0.12) * (1 - 0.06 * seg(a, 0, 0.6)));
    const pull = seg(u, 0.9, 2.5), gone = u > 2.55 && a < 0;
    if (!gone) for (let i = 0; i < 130; i++) { const w = rnd(i, 1) * TAU + (a < 0 ? pull * pull * 5 : a * 0.05), d0 = 20 + rnd(i, 2) * 220, d = a < 0 ? d0 * (1 - inn(pull)) : d0; if (d > 6) dot(cx + Math.cos(w) * d, cy + Math.sin(w) * d, rnd(i, 3) > 0.85 ? 2 : 1, ["#ffffff", "#bcd0ff", "#ffe9b0", "#e8b8ff"][i % 4]); }
    if (a < 0) {
      const r = 34 * back(seg(u, 0.9, 1.4)) * (1 - inn(seg(u, 2.2, 2.55)));
      if (r > 0) { const disk = (front) => { for (let i = 0; i < 150; i++) { const w = (i / 150) * TAU + t * 5 + rnd(i, 2), q = r * (1.15 + rnd(i, 1) * 1.1); if ((Math.sin(w) > 0) !== front) continue; dot(cx + Math.cos(w) * q, cy + Math.sin(w) * q * 0.3, 2, ["#ffffff", "#ffd98a", "#ff8f5a", "#c77dff"][Math.floor(rnd(i, 1) * 4)]); } }; disk(false); disc(cx, cy, r, "#000000"); ring(cx, cy, r + 1, r + 1, "#ffe9b0", 2); const s = 1 - inn(seg(u, 1.4, 2.4)); body(before, { sx: s * Math.max(0.15, Math.abs(Math.cos(pull * pull * 16))), sy: s, dy: -34 * (1 - s), dx: Math.sin(pull * 14) * 26 * s * pull, col: "#c77dff", k: 0.3 + 0.6 * pull }); disk(true); }
      else if (u < 0.9) body(before, { col: "#ffffff", k: 1, alpha: 0.12 + 0.12 * Math.sin(u * 14) });
      if (gone) star(cx, cy, 2 + 12 * Math.max(0, Math.sin((u - 2.55) * 14)), "#ffffff");
    } else {
      const o = out(seg(a, 0, 1.2)); // うずまき銀河
      for (let i = 0; i < 420; i++) { const k = Math.sqrt(rnd(i, 1)), arm = (i % 3) * (TAU / 3), w = arm + k * 4.6 - a * 0.5 + (rnd(i, 2) - 0.5) * 0.7, d = k * 120 * o; dot(cx + Math.cos(w) * d, cy + Math.sin(w) * d * 0.72, rnd(i, 3) > 0.8 ? 3 : 2, k < 0.25 ? "#fff3c4" : ["#ff9ed8", "#9db7ff", "#c77dff", "#7fe6ff"][i % 4]); }
      g.globalAlpha = 0.35; disc(cx, cy, 40 * o, "#ffe9b0"); g.globalAlpha = 1; for (let j = 0; j < 3; j++) { const q = seg(a, j * 0.12, 0.8 + j * 0.12); if (q > 0 && q < 1) ring(cx, cy, out(q) * 180, out(q) * 180, ["#ffffff", "#ff9ed8", "#7fe6ff"][j], 3); }
      const pl = (front) => [[64, 9, "#ff9d5c", 1.1, 0], [86, 6, "#7fd4ff", -0.8, 2], [76, 5, "#b6f58c", 0.95, 4]].forEach(([r, s, c, v, p]) => { const w = a * v + p; if ((Math.sin(w) > 0) !== front) return; const x = cx + Math.cos(w) * r * o, y = cy + Math.sin(w) * r * 0.32 * o; disc(x, y, s, c); disc(x - s * 0.3, y - s * 0.3, s * 0.45, "#ffffff88"); if (s === 9) { for (let i = -16; i <= 16; i++) dot(x + i, y + i * 0.25, 1, "#ffe9b0", 2); } });
      pl(false); show({ col: "#ffffff", at: { sx: 1, sy: 1 } }); pl(true); for (let i = 0; i < 4; i++) { const q = (a * 0.7 + i * 0.27) % 1; for (let k = 0; k < 14; k++) dot(W * (0.2 + i * 0.3) - q * 130 + k * 2, gy * 0.05 * (i + 1) + q * 110 - k * 1.6, k ? 1 : 2, "#ffffff"); } glitter(14, ["#ffffff", "#ff9ed8", "#7fe6ff"], 90);
    }
    veil("#ffffff", a >= 0 ? 1 - seg(a, 0, 0.6) : gone ? seg(u, R - 0.08, R) : 0);
  },

  // りゅうじん: 雷雲のなかで目が光り、大きな竜が空をめぐって、宝玉をさずける
  ryujin({ W, H, cx, gy, cy, t, u, a, R, g, dot, veil, disc, ring, star, rays, bolt, body, shadow, hue, seg, out, inn, rnd, TAU, before, show, glitter }) {
    veil("#050a18", 0.95 * seg(u, 0, 0.12) * (1 - 0.35 * seg(a, 0, 0.8)));
    const cl2 = seg(u, 0.7, 1.1); for (let i = 0; i < 26; i++) disc((((rnd(i, 1) * W * 1.3 + t * (5 + i % 4)) % (W * 1.3)) - W * 0.15), 6 + rnd(i, 2) * 34 - (1 - cl2) * 80, 15 + rnd(i, 3) * 15, a >= 0 ? (i % 2 ? "#e6c878" : "#fff0c0") : i % 2 ? "#1d2c40" : "#2a3d55");
    if (u > 0.5 && u < 1.15) { const k = Math.min(1, (u - 0.5) * 5) * (u > 0.75 && u < 0.82 ? 0 : 1); [-22, 14].forEach((x) => { g.globalAlpha = k; dot(cx + x, 46, 10, "#ffd93d", 4); dot(cx + x + 3, 45, 4, "#ff5d2d", 6); g.globalAlpha = 1; }); }
    // 竜の通り道: 画面を大きくめぐり、最後は体のまわりを回る
    const pos = (q) => { if (q < 0) return [-60, 40]; const k = Math.min(1, q / 2.0), rx = W * 0.62 * (1 - k) + 74 * k, ry = 92 * (1 - k) + 46 * k, w = Math.PI + q * 2.9; return [cx + Math.cos(w) * rx, cy - 34 * (1 - k) + Math.sin(w) * ry + (1 - k) * 20]; };
    const time = u - 1.0, dragon = (front) => { if (time < 0) return; for (let i = 62; i >= 0; i--) { const q = time - i * 0.016; if (q < 0) continue; const [x, y] = pos(q), w = Math.PI + q * 2.9; if ((Math.sin(w) > 0) !== front) continue; const r = i < 4 ? 8 : 9 * (1 - i / 74); disc(x, y, r + 1, "#0e3b2a"); disc(x, y, r, i % 4 < 2 ? "#2fa86a" : "#46c987"); disc(x, y + r * 0.45, r * 0.5, "#e9f2b0"); if (i % 4 === 0) { dot(x - 2, y - r - 4, 4, "#ff7a45", 4); dot(x - 1, y - r - 6, 2, "#ffd166", 3); } if (i === 14 || i === 38) { dot(x - 6, y + r, 3, "#2fa86a", 7); dot(x + 4, y + r, 3, "#2fa86a", 7); dot(x - 8, y + r + 6, 7, "#ffd166", 2); dot(x + 2, y + r + 6, 7, "#ffd166", 2); } } const [hx, hy] = pos(time), w = Math.PI + time * 2.9; if ((Math.sin(w) > 0) === front) spr(dot, DRAGON, DRAGON_PAL, Math.round(hx) - 18, Math.round(hy) - 18, 2, -Math.sin(w) > 0); };
    if (a >= 0) rays(14, a * 0.35, ["#ffd166", "#7dffb8", "#fff3c4"], 0.3 * seg(a, 0, 0.5), H);
    dragon(false); shadow();
    const orb = seg(u, 2.35, R); if (a < 0) { body(before, { col: "#7dffb8", k: u < 0.9 ? 1 : 0.2 + orb * 0.75, alpha: u < 0.9 ? 0.12 : 1, dy: -6 * orb, dx: orb > 0 ? Math.sin(t * 70) * 2 * orb : 0 }); if (orb > 0) { const y = 40 + (cy - 40) * inn(orb); g.globalAlpha = 0.4; disc(cx, y, 20 + Math.sin(t * 20) * 3, "#ffe9a0"); g.globalAlpha = 1; disc(cx, y, 10, "#ffd166"); disc(cx - 3, y - 3, 4, "#ffffff"); for (let i = 0; i < 10; i++) dot(cx + Math.cos(t * 9 + i) * 17, y + Math.sin(t * 9 + i) * 17, 2, "#fff3c4"); } }
    else show({ col: "#e6ffd0" });
    dragon(true);
    if (u > 1.1 && a < 0 && (u * 2.4) % 1 < 0.14) bolt(W * rnd(Math.floor(u * 2.4), 1), 20, W * rnd(Math.floor(u * 2.4), 2), gy, Math.floor(u * 2.4), 1); if (a >= 0) { const q = seg(a, 0, 0.8); if (q < 1) { ring(cx, cy, out(q) * 170, out(q) * 170, "#ffd166", 4); ring(cx, cy, out(q) * 130, out(q) * 130, "#7dffb8", 3); } for (let i = 0; i < 50; i++) { const k = (a * 0.3 + rnd(i, 7)) % 1; dot(rnd(i, 8) * W + Math.sin(a * 2 + i) * 6, gy + 30 - k * (gy + 30), 2, i % 3 ? "#ffd166" : "#c9ffe0", 3); } glitter(12, ["#ffd166", "#ffffff", "#7dffb8"], 88); }
    veil("#fffbe0", a >= 0 ? 1 - seg(a, 0, 0.5) : u > 1.1 && (u * 2.4) % 1 < 0.05 ? 0.4 : seg(u, R - 0.08, R));
  },

  // ほうおう: 七色の鳥が舞いおり、つばさで包みこむ。開くと、新しい姿の背に大きなつばさ
  houou({ W, H, cx, gy, cy, t, u, a, R, g, dot, veil, disc, ring, star, rays, body, shadow, hue, seg, out, inn, rnd, TAU, before, show, glitter }) {
    veil("#1a0410", 0.95 * seg(u, 0, 0.12) * (1 - 0.3 * seg(a, 0, 0.8)));
    // 羽1枚ずつの つばさ。spread 0=とじる 1=ひらく
    const wing = (x, y, d, spread, size, al = 1) => { g.globalAlpha = al; for (let layer = 0; layer < 2; layer++) for (let k = 0; k < 9; k++) { const w = (-1.25 + (k / 8) * (0.5 + 1.75 * spread)) , L = size * (1 - k * 0.055) * (layer ? 0.6 : 1), n = Math.round(L / 2); for (let q = 0; q < n; q++) { const f = q / n, r = (layer ? 3.2 : 3.6) * (f > 0.8 ? 1 - (f - 0.8) * 3 : 1) * (size / 80), px = x + d * Math.cos(w) * L * f, py = y + Math.sin(w) * L * f + f * f * 14; const c = layer ? (f > 0.75 ? "#fff3c4" : "#ffd166") : f > 0.86 ? "#fff3c4" : f > 0.7 ? RB[(k + 1) % 7] : f > 0.35 ? "#ff8f3d" : "#e5383b"; dot(px - r, py - r, Math.max(1, Math.round(r * 2)), c); } } g.globalAlpha = 1; };
    const RB = [0, 1, 2, 3, 4, 5, 6].map((i) => hue(i));
    const bird = (x, y, flap, size) => { const sp = 0.5 + 0.5 * Math.sin(flap); for (let k = 0; k < 7; k++) for (let q = 0; q < 26; q++) dot(x + (k - 3) * q * 0.55 + Math.sin(q * 0.3 + t * 5 + k) * 2, y + 10 + q * 2.1, q > 21 ? 4 : 2, q > 21 ? RB[k] : q % 3 ? "#ff8f3d" : "#ffd166"); wing(x - 4, y, -1, sp, size); wing(x + 4, y, 1, sp, size); disc(x, y + 2, 10, "#e5383b"); disc(x, y + 4, 6, "#ffd166"); disc(x, y - 13, 7, "#ff8f3d"); dot(x - 2, y - 12, 4, "#fff3c4", 5); dot(x - 5, y - 15, 2, "#17131f"); dot(x + 3, y - 15, 2, "#17131f"); [-4, 0, 4].forEach((q, i) => { dot(x + q - 1, y - 27 + Math.abs(q), 2, RB[i * 2], 8); disc(x + q, y - 28 + Math.abs(q), 2, "#ffd166"); }); };
    for (let i = 0; i < 40; i++) { const k = (t * 0.25 + rnd(i, 1)) % 1; if (u > 0.5) dot(rnd(i, 2) * W + Math.sin(t * 2 + i) * 8, gy + 20 - k * (gy + 20), 2, i % 2 ? "#ff8f3d" : "#ffd166"); }
    const come = out(seg(u, 0.85, 2.0)), wrap = seg(u, 2.05, 2.6);
    if (a < 0) {
      g.globalAlpha = 0.4 * come; disc(cx, cy - 20, 70, "#ff8f3d"); g.globalAlpha = 1; shadow(); body(before, { col: "#ffd166", k: u < 0.9 ? 1 : 0.2 + wrap * 0.8, alpha: u < 0.9 ? 0.12 : 1 });
      if (u > 0.85) { const y = -70 + (cy - 62 + 70) * come; if (wrap <= 0) bird(cx + Math.sin(u * 5) * 26 * (1 - come), y, u * 13, 78); else { bird(cx, y + wrap * 12, -1.57 + (1 - wrap) * 3, 84); const sz = 84; g.globalAlpha = out(wrap); for (let k = 0; k < 8; k++) [-1, 1].forEach((d) => { for (let q = 0; q < 34; q++) { const f = q / 34; dot(cx + d * (44 - f * 40 - k * 1.5) * (1.3 - wrap * 0.3), cy - 48 + k * 9 + f * 34, 5, f > 0.85 ? RB[k % 7] : k % 2 ? "#ff8f3d" : "#e5383b", 4); } }); g.globalAlpha = 1; } }
    } else {
      rays(16, a * 0.4, ["#ffd166", "#ff8f3d", "#fff3c4"], 0.4, H); const o = out(seg(a, 0, 0.6)), fl = 0.72 + 0.28 * Math.sin(a * 2.2 + 1.5); wing(cx - 8, cy + 6, -1, o * fl, 104 * (0.5 + 0.5 * o)); wing(cx + 8, cy + 6, 1, o * fl, 104 * (0.5 + 0.5 * o)); shadow(); show({ col: "#fff3c4" });
      const q = seg(a, 0, 0.8); if (q < 1) ring(cx, cy, out(q) * 170, out(q) * 170, "#ffd166", 4);
      for (let i = 0; i < 34; i++) { const k = (a * (0.15 + rnd(i, 3) * 0.1) + rnd(i, 4)) % 1; if (a > rnd(i, 5) * 0.8) { const x = rnd(i, 6) * W + Math.sin(a * 1.7 + i) * 16, y = k * H * 0.9 - 10, d = Math.cos(a * 1.7 + i) > 0 ? 1 : -1; for (let q2 = 0; q2 < 9; q2++) dot(x + q2 * d, y + q2 * 0.5, q2 > 1 && q2 < 7 ? 3 : 1, q2 > 6 ? "#fff3c4" : RB[i % 7]); } } glitter(12, ["#ffd166", "#ffffff"], 90);
    }
    veil("#ffe9b0", a >= 0 ? 1 - seg(a, 0, 0.55) : seg(u, R - 0.12, R));
  },

  // てんくう: 雲がひらいて光の階段がおり、鐘が3度鳴る。天の神殿で生まれ変わる
  tenkuu({ W, H, cx, gy, cy, t, u, a, R, g, dot, veil, disc, ring, rays, body, seg, out, rnd, TAU, before, show, shadow, glitter }) {
    if (u < 0.85) { veil("#02040f", 0.96 * seg(u, 0, 0.12)); body(before, { col: "#ffffff", k: 1, alpha: 0.12 + 0.1 * Math.sin(u * 14) }); return; }
    const day = out(seg(u, 0.9, 1.9)); veil("#02040f", 0.96 * seg(u, 0, 0.12) * (1 - day)); veil("#5aa9ff", 0.78 * day); veil("#ffe9c0", 0.22 * day);
    const beam = (x, w0, w1, al) => { g.globalAlpha = al; g.fillStyle = "#fffbe0"; g.beginPath(); g.moveTo(x - w0, 0); g.lineTo(x + w0, 0); g.lineTo(x + w1, gy + 20); g.lineTo(x - w1, gy + 20); g.fill(); g.globalAlpha = 1; };
    beam(cx, 6 + 22 * day, 10 + 44 * day, 0.25 + 0.4 * day); beam(cx, 2 + 8 * day, 4 + 22 * day, 0.6 * day + 0.2);
    const cloud = (y, n, spread, col, sd) => { for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * (W + 40) - 20, o = x < cx ? -1 : 1; disc(x + o * spread + Math.sin(t * 0.8 + i + sd) * 3, y + rnd(i, sd) * 12, 13 + rnd(i, sd + 1) * 13, col); } };
    // 神殿の柱
    const pil = out(seg(u, 1.3, 2.0)); if (pil > 0) [-1, 1].forEach((d) => [70, 92].forEach((q, i) => { const x = cx + d * q - 6, h = (112 - i * 14) * pil, y = gy + 8 - h; dot(x, y, 12, i ? "#e3dcc8" : "#fff8e6", h); for (let k = 2; k < 12; k += 4) dot(x + k, y + 6, 1, "#c9b98e", h - 6); dot(x - 3, y - 5, 18, "#ffd166", 5); dot(x - 3, y - 7, 18, "#fff3c4", 2); dot(x - 3, gy + 4, 18, "#ffd166", 4); }));
    cloud(gy + 26, 16, 0, "#ffffff", 3); cloud(gy + 40, 14, 0, "#dcebff", 5); dot(0, gy + 48, W, "#dcebff", H - gy);
    cloud(-2, 13, day * 60, "#ffffff", 7); cloud(-12, 13, day * 40, "#dcebff", 9);
    const rung = [1.15, 1.7, 2.25], last = rung.filter((k) => u >= k).pop(); if (u > 0.95) [-1, 1].forEach((d) => { const sw = last && a < 0 ? Math.sin((u - last) * 16) * 5 * Math.max(0, 1 - (u - last) / 0.5) : a >= 0 ? Math.sin(a * 5) * 4 : 0, y = -40 + 66 * out(seg(u, 0.95, 1.15)); dot(cx + d * 52, 0, 1, "#c8871c", y); spr(dot, BELL, { y: "#ffc53d", h: "#fff3c4", g: "#c8871c", o: "#8a5510" }, Math.round(cx + d * 52 - 12 + sw), Math.round(y), 3); });
    rung.forEach((k) => { const q = seg(u, k, k + 0.6); if (q > 0 && q < 1) { ring(cx - 52, 40, q * 70, q * 70, "#fff3c4", 2); ring(cx + 52, 40, q * 70, q * 70, "#fff3c4", 2); } });
    const up = seg(u, 1.2, R); if (a < 0) body(before, { dy: -26 * out(up), col: u < 0.9 ? "#ffffff" : "#fffbe0", k: u < 0.9 ? 1 : up * 0.95, alpha: u < 0.9 ? 0.12 + 0.1 * Math.sin(u * 14) : 1 });
    else { rays(16, a * 0.22, ["#fff3c4", "#ffffff"], 0.4, H); for (let j = 0; j < 3; j++) ring(cx, cy, 58 + j * 9 + Math.sin(a * 2 + j) * 2, 58 + j * 9 + Math.sin(a * 2 + j) * 2, ["#ffd166", "#fff3c4", "#ffffff"][j], j ? 1 : 3); for (let i = 0; i < 16; i++) { const w = (i / 16) * TAU + a * 0.4; for (let q = 78; q < 78 + (i % 2 ? 8 : 16); q++) dot(cx + Math.cos(w) * q, cy + Math.sin(w) * q, 2, "#ffd166"); } show({ col: "#ffffff", at: { dy: -26 * (1 - out(seg(a, 0, 1))) - Math.round(Math.abs(Math.sin(a * 2)) * 4) } }); }
    if (u > 1.3) for (let i = 0; i < 30; i++) { const k = (t * (0.1 + rnd(i, 3) * 0.08) + rnd(i, 4)) % 1, x = rnd(i, 5) * W + Math.sin(t * 1.4 + i) * 18, y = k * H * 0.85 - 8, d = Math.cos(t * 1.4 + i) > 0 ? 1 : -1; for (let q = 0; q < 8; q++) dot(x + q * d, y + q * 0.4, q > 1 && q < 6 ? 3 : 1, q % 3 ? "#ffffff" : "#e6eeff"); }
    if (a >= 0) glitter(14, ["#ffffff", "#ffd166", "#fff3c4"], 90); veil("#ffffff", a >= 0 ? 1 - seg(a, 0, 0.6) : seg(u, R - 0.2, R));
  },

  // たからばこ: 空から巨大な宝箱。3度ゆれ、すきまから光がもれて…開くと宝石の噴水
  takara({ W, H, cx, gy, cy, t, u, a, R, g, dot, veil, disc, ring, star, rays, body, hue, seg, out, inn, back, rnd, TAU, before, after, show, shadow, glitter }) {
    veil("#0a0510", 0.95 * seg(u, 0, 0.12) * (1 - 0.35 * seg(a, 0, 0.6)));
    const fall = inn(seg(u, 0.8, 1.15)), kn = [1.5, 1.95, 2.4], kI = kn.filter((k) => u >= k).length, since = kI ? u - kn[kI - 1] : 9, sh = since < 0.3 && a < 0 ? Math.sin(since * 80) * (1.5 + kI * 1.6) * (1 - since / 0.3) : 0, hopY = since < 0.24 && a < 0 ? Math.sin((since / 0.24) * Math.PI) * (3 + kI * 3) : 0;
    const op = out(back(seg(a, 0, 0.35))), CW = 92, CH = 40, x = Math.round(cx - CW / 2 + sh), y = Math.round(gy + 6 - CH - (1 - fall) * 260 - hopY);
    if (a < 0 && fall < 1) { shadow(fall, 20 + 26 * fall); body(before, { col: "#ffd166", k: u < 0.8 ? 1 : 0.2, alpha: u < 0.8 ? 0.12 + 0.1 * Math.sin(u * 14) : 1, sy: 1 - 0.3 * seg(u, 1.02, 1.15) }); }
    if (a >= 0) { rays(18, a * 0.45, ["#ffd166", "#ff9ed8", "#7fe6ff", "#fff3c4"], 0.38, H); g.globalAlpha = 0.75; g.fillStyle = "#fff3c4"; g.beginPath(); g.moveTo(cx - 34, y + 4); g.lineTo(cx + 34, y + 4); g.lineTo(cx + 90 * op, 0); g.lineTo(cx - 90 * op, 0); g.fill(); g.globalAlpha = 1; }
    if (u > 0.8) {
      const box = (yy, h, lid) => { dot(x - 2, yy - 2, CW + 4, "#2a1408", h + 4); dot(x, yy, CW, "#a8482a", h); dot(x, yy, CW, "#d06a3c", 4); for (let q = 8; q < CW; q += 14) dot(x + q, yy, 1, "#6e2a18", h); [0, CW - 9].forEach((q) => { dot(x + q, yy, 9, "#ffc53d", h); dot(x + q, yy, 2, "#fff3c4", h); dot(x + q + 7, yy, 2, "#b8801f", h); }); dot(x, lid ? yy + h - 4 : yy, CW, "#ffc53d", 4); dot(x, lid ? yy + h - 1 : yy + 3, CW, "#b8801f", 1); };
      if (a < 0) { const leak = kI / 3; if (leak > 0) { g.globalAlpha = 0.25 * kI; disc(cx + sh, y - 2, 30 + kI * 16, "#ffe9a0"); g.globalAlpha = 1; for (let i = 0; i < 6 + kI * 5; i++) { const w = -Math.PI * rnd(i, kI), L = (20 + rnd(i, 2) * 40) * leak; for (let q = 0; q < L; q += 2) dot(cx + sh + (rnd(i, 3) - 0.5) * 70 + Math.cos(w) * q, y - 2 + Math.sin(w) * q, 2, i % 2 ? "#fff3c4" : hue(i)); } } box(y, CH, false); const gap = Math.round(leak * 4 + (since < 0.25 ? 3 : 0)); box(y - 24 - gap, 22, true); if (gap) dot(x, y - gap, CW, "#ffffff", gap); dot(cx - 8 + sh, y - 6, 16, "#ffd166", 16); dot(cx - 6 + sh, y - 4, 12, "#b8801f", 12); dot(cx - 2 + sh, y - 1, 4, "#2a1408", 6); }
      else { // ひらいたふた(後ろ)→新しい姿→箱の前がわ
        dot(x - 2, y - 40 * op - 2, CW + 4, "#2a1408", 40 * op + 2); dot(x, y - 40 * op, CW, "#7a2f1c", 40 * op); dot(x, y - 40 * op, CW, "#ffc53d", 5); [0, CW - 9].forEach((q) => dot(x + q, y - 40 * op, 9, "#e9a92f", 40 * op));
        const j = seg(a, 0.05, 0.6); body(after, { dy: -34 - Math.sin(j * Math.PI) * 46 - (a > 0.8 ? Math.round(Math.abs(Math.sin(a * 2.6)) * 4) : 0), col: "#fff3c4", k: 1 - seg(a, 0.05, 0.5) });
        for (let i = 0; i < 34; i++) spr(dot, GEM, { x: GEMS[i % 5][0], d: GEMS[i % 5][1], w: "#ffffff" }, Math.round(x + 4 + rnd(i, 1) * (CW - 14)), Math.round(y - 6 + rnd(i, 2) * 8)); box(y, CH, false); dot(cx - 8, y + 2, 16, "#ffd166", 14); dot(cx - 2, y + 6, 4, "#2a1408", 6);
        for (let i = 0; i < 46; i++) { const T = 1.5 + rnd(i, 3) * 0.8, q = ((a + rnd(i, 4) * T) % T) / T; if (a < rnd(i, 4) * 0.25) continue; const vx = (rnd(i, 5) - 0.5) * 210, px = cx + vx * q, py = y - 10 - Math.sin(q * Math.PI) * (80 + rnd(i, 6) * 90) + q * 50; spr(dot, GEM, { x: GEMS[i % 5][0], d: GEMS[i % 5][1], w: "#ffffff" }, Math.round(px), Math.round(py)); }
        for (let i = 0; i < 24; i++) spr(dot, GEM, { x: GEMS[(i + 2) % 5][0], d: GEMS[(i + 2) % 5][1], w: "#ffffff" }, Math.round(cx + (rnd(i, 8) - 0.5) * 190), Math.round(gy + 8 + rnd(i, 9) * 14)); }
      if (fall >= 1 && u < 1.6) { const q = seg(u, 1.15, 1.6); for (let i = 0; i < 16; i++) { g.globalAlpha = 1 - q; disc(cx + (i - 7.5) * 9 * (1 + q), gy + 8 - rnd(i) * 16 * q, 6 + q * 6, "#9a8a78"); g.globalAlpha = 1; } }
    }
    if (a >= 0) glitter(16, ["#ffffff", "#ffd166", "#ff9ed8", "#7fe6ff"], 90); veil("#fff3c4", a >= 0 ? 1 - seg(a, 0, 0.45) : seg(u, R - 0.05, R) * 0.8);
  },

  // まほうじん: 床・頭上・背後に魔法陣がひとつずつ描かれ、輪が体を通りぬけると姿が変わる
  mahou({ W, H, cx, gy, cy, t, u, a, R, g, dot, veil, ring, star, rays, body, seg, out, rnd, TAU, before, after, show, shadow, glitter, hue }) {
    veil("#08031c", 0.96 * seg(u, 0, 0.12) * (1 - 0.1 * seg(a, 0, 0.8)));
    const circle = (x, y, r, flat, rot, draw, c1, c2) => { if (draw <= 0) return; const P = (w, q) => [x + Math.cos(w) * q, y + Math.sin(w) * q * flat], arc = (q, col, th) => { const n = Math.round(q * 5); for (let i = 0; i < n * draw; i++) { const [X, Y] = P(rot + (i / n) * TAU, q); dot(X, Y, th, col); } }; arc(r, c1, 2); arc(r * 0.84, c1, 1); arc(r * 0.42, c2, 1);
      for (let k = 0; k < 2; k++) for (let i = 0; i < 3; i++) { const [ax, ay] = P(-rot + (i / 3) * TAU + k * (TAU / 6), r * 0.84), [bx, by] = P(-rot + ((i + 1) / 3) * TAU + k * (TAU / 6), r * 0.84), n = r * 1.5; for (let q = 0; q < n * draw; q++) dot(ax + ((bx - ax) * q) / n, ay + ((by - ay) * q) / n, 1, c2); }
      for (let i = 0; i < 12; i++) if (i / 12 < draw) { const [X, Y] = P(rot * 1.0 + (i / 12) * TAU, r * 0.925); dot(X - 1, Y - 1, 3, "#ffffff", 1); dot(X, Y - 2, 1, "#ffffff", 4); if (i % 2) dot(X + 1, Y + 1, 2, c1, 1); } };
    const V = "#c77dff", B = "#7fe6ff", Y = "#ffd166", d1 = out(seg(u, 0.85, 1.35)), d2 = out(seg(u, 1.3, 1.75)), d3 = out(seg(u, 1.7, 2.15)), scan = seg(u, 2.25, R);
    circle(cx, cy, 86, 1, t * 0.5, d3, Y, V); circle(cx, gy + 2, 66, 0.26, t * 0.9, d1, V, B);
    for (let i = 0; i < 40 * d1; i++) { const k = (t * 0.6 + rnd(i, 1)) % 1, w = rnd(i, 2) * TAU; dot(cx + Math.cos(w) * 62, gy + Math.sin(w) * 16 - k * 120, 1, i % 2 ? V : B, 5); }
    shadow();
    if (a < 0) { if (scan <= 0) body(before, { col: u < 0.85 ? "#ffffff" : V, k: u < 0.85 ? 1 : 0.3 + 0.2 * Math.sin(t * 9), alpha: u < 0.85 ? 0.12 + 0.1 * Math.sin(u * 14) : 1, dy: -8 * d2 }); else { const line = gy + 4 - scan * 112; g.save(); g.beginPath(); g.rect(0, 0, W, line); g.clip(); body(before, { dy: -8, col: V, k: 0.7 }); g.restore(); g.save(); g.beginPath(); g.rect(0, line, W, H); g.clip(); body(after, { dy: -8, col: "#ffffff", k: 0.75 }); g.restore(); circle(cx, line, 56, 0.24, -t * 4, 1, Y, "#ffffff"); g.globalAlpha = 0.5; dot(cx - 56, line - 2, 112, "#ffffff", 4); g.globalAlpha = 1; } }
    else { rays(12, a * 0.4, [V, B, Y], 0.32, H); circle(cx, cy, 86 + 34 * out(seg(a, 0, 0.6)), 1, t * 0.5, 1, Y, V); circle(cx, cy, 60, 1, -t * 0.8, 1, B, "#ffffff"); show({ col: "#ffffff" }); for (let i = 0; i < 5; i++) { const w = a * 0.9 + (i / 5) * TAU, x = cx + Math.cos(w) * 72, y = cy + Math.sin(w) * 20 - 6; circle(x, y, 11, 1, a * 3, 1, hue(i), "#ffffff"); star(x, y, 4, hue(i)); } const q = seg(a, 0, 0.8); if (q < 1) { ring(cx, cy, out(q) * 170, out(q) * 170, V, 4); ring(cx, cy, out(q) * 120, out(q) * 120, B, 3); } glitter(14, ["#ffffff", V, B, Y], 90); }
    circle(cx, cy - 58, 48, 0.26, -t * 1.1, a < 0 ? d2 : 1 - seg(a, 0, 0.5), B, V);
    veil("#ffffff", a >= 0 ? 0.95 * (1 - seg(a, 0, 0.5)) : seg(u, R - 0.06, R));
  },

  // ごらいこう: 夜明け前の富士。朝日がのぼりきった瞬間に、後光とともに
  gorai({ W, H, cx, gy, cy, t, u, a, R, g, dot, veil, disc, ring, star, rays, body, shadow, seg, out, rnd, TAU, before, show, glitter }) {
    const k = seg(u, 0.85, R), dawn = a >= 0 ? 1 : k, y1 = gy + 4, band = Math.ceil(y1 / 26); const mixc = (p, q, f) => `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * f)).join(",")})`;
    if (u < 0.85) veil("#000000", 0.96 * seg(u, 0, 0.12)); else for (let i = 0; i < 26; i++) { const f = i / 25, night = [10 + f * 20, 12 + f * 22, 44 + f * 40], red = [90 + f * 165, 24 + f * 120, 70 + f * 10], gold = [255, 120 + f * 110, 60 + f * 110], c = dawn < 0.6 ? mixc(night, red, dawn / 0.6) : mixc(red, gold, (dawn - 0.6) / 0.4); g.globalAlpha = Math.min(1, (u - 0.85) * 4); dot(0, i * band, W, c, band); g.globalAlpha = 1; }
    if (u > 0.85) {
      if (dawn < 0.7) for (let i = 0; i < 40; i++) { g.globalAlpha = 1 - dawn / 0.7; dot(rnd(i, 1) * W, rnd(i, 2) * gy * 0.7, 1, "#ffffff"); g.globalAlpha = 1; }
      const sy = a >= 0 ? cy - 10 : gy + 34 - out(k) * (gy + 44 - cy), sr = 46; if (dawn > 0.25) { g.globalAlpha = 0.25; disc(cx, sy, sr + 16 + Math.sin(t * 3) * 3, "#ffe9a0"); g.globalAlpha = 1; } if (a >= 0) { rays(20, a * 0.12, ["#ff5a3c", "#ffd166"], 0.5, H); } disc(cx, sy, sr, "#ff4a2e"); disc(cx, sy, sr - 5, "#ff6a3c"); disc(cx - 4, sy - 6, sr - 16, "#ff9a5c");
      const mc = dawn < 0.6 ? "#1a1a3c" : "#5a2c5e", snow = dawn < 0.6 ? "#7f8bc0" : "#ffe3d8", drop = a >= 0 ? 46 * out(seg(a, 0, 0.7)) : 0; for (let x = 0; x < W; x += 2) { const d = Math.abs(x - cx) / (W * 0.62), h = Math.max(0, 98 * Math.pow(1 - Math.min(1, d), 1.7) - (d < 0.07 ? (0.07 - d) * 90 : 0)), top = gy + 6 - h + drop; dot(x, top, 2, mc, gy + 8 - top); if (h > 56) dot(x, top, 2, snow, Math.max(2, h - 62 + ((x >> 2) % 3) * 6)); }
      for (let r = 0; r < 3; r++) for (let i = -1; i < W / 26 + 1; i++) { const x = i * 28 + (r % 2) * 14 + Math.sin(t * 0.8 + r) * 4, y = gy + 18 + r * 12; [12, 8, 4].forEach((q, j) => disc(x, y, q, j % 2 ? "#ffffff" : dawn < 0.6 ? "#4a5a9c" : "#ff9a7a")); } // 青海波の雲
      dot(0, gy + 52, W, dawn < 0.6 ? "#1a2148" : "#a8405a", H - gy);
      for (let i = 0; i < 4; i++) { const q = ((t * 0.13 + i * 0.27) % 1), x = W + 20 - q * (W + 60), y = gy * (0.14 + i * 0.07) + Math.sin(t * 2 + i) * 4; if (dawn > 0.4) spr(dot, Math.sin(t * 7 + i) > 0 ? CRANE : [...CRANE].reverse(), { w: "#ffffff", k: "#2a2238", r: "#e23c3c" }, Math.round(x), Math.round(y), 1, true); }
    }
    shadow(); if (a < 0) body(before, { col: u < 0.85 ? "#ffffff" : dawn < 0.6 ? "#1a1a3c" : "#7a2440", k: u < 0.85 ? 1 : 0.85, alpha: u < 0.85 ? 0.12 + 0.1 * Math.sin(u * 14) : 1 });
    else { show({ col: "#ffe9a0" }); const q = seg(a, 0, 0.9); if (q < 1) { ring(cx, cy, out(q) * 180, out(q) * 180, "#fff3c4", 4); ring(cx, cy, out(q) * 130, out(q) * 130, "#ffd166", 3); } for (let i = 0; i < 60; i++) { const f = (a * (0.16 + rnd(i, 4) * 0.12) + rnd(i, 5)) % 1; if (a > rnd(i, 6) * 0.7) dot(rnd(i, 7) * W + Math.sin(a * 2 + i) * 9, f * gy * 1.2 - 6, 3, i % 3 ? "#ffd166" : "#fff3c4", Math.sin(a * 8 + i) > 0 ? 2 : 3); } glitter(12, ["#fff3c4", "#ffffff"], 90); }
    veil("#fff3c4", a >= 0 ? 1 - seg(a, 0, 0.6) : seg(u, R - 0.15, R) * 0.9);
  },

  // ときのとびら: 大時計の針がどんどん速くなり…時間が止まる。色が消えたあと、時計がくだけて動きだす
  tokei({ W, H, cx, gy, cy, t, u, a, R, g, dot, veil, disc, ring, star, rays, body, shadow, seg, out, inn, rnd, TAU, before, after, show, glitter }) {
    veil("#060814", 0.96 * seg(u, 0, 0.12) * (1 - 0.12 * seg(a, 0, 0.8)));
    const stop = 2.35, run = Math.min(u, stop) - 0.9, frozen = u > stop && a < 0, on = out(seg(u, 0.85, 1.3)), GOLD = frozen ? "#9a9aa8" : "#ffd166", LT = frozen ? "#e6e6ee" : "#fff3c4", DK = frozen ? "#55555f" : "#a86a12", spin = run > 0 ? run * 0.8 + run * run * run * 5 : 0, ang = a >= 0 ? -a * 1.6 : spin;
    const gear = (x, y, r, rot, n, col, dk) => { g.globalAlpha = on; for (let i = 0; i < n; i++) { const w = rot + (i / n) * TAU; for (let q = r - 1; q < r + 5; q++) dot(x + Math.cos(w) * q - 1, y + Math.sin(w) * q - 1, 4, col); } disc(x, y, r, col); disc(x, y, r - 4, dk); for (let i = 0; i < 4; i++) { const w = rot + (i * TAU) / 4; for (let q = 0; q < r - 2; q++) dot(x + Math.cos(w) * q - 1, y + Math.sin(w) * q - 1, 3, col); } disc(x, y, 4, col); g.globalAlpha = 1; };
    const brk = a >= 0 ? out(seg(a, 0, 0.9)) : 0; gear(cx - 82, gy - 96, 22, ang, 12, DK, "#1a1420"); gear(cx + 84, gy - 14, 26, -ang * 0.8, 14, DK, "#1a1420"); gear(cx + 78, gy - 118, 15, ang * 1.3, 9, DK, "#1a1420"); gear(cx - 86, gy + 2, 17, -ang * 1.1, 10, DK, "#1a1420");
    if (a >= 0) rays(14, -a * 0.35, ["#ffd166", "#7fe6ff"], 0.34, H);
    const r = 74 * on; if (r > 2) { g.globalAlpha = a >= 0 ? 0.92 : 1; disc(cx, cy, r + 6, DK); disc(cx, cy, r + 4, GOLD); disc(cx, cy, r, frozen ? "#2a2a34" : "#1c2348"); ring(cx, cy, r - 5, r - 5, LT, 1); for (let i = 0; i < 12; i++) { const w = (i / 12) * TAU - Math.PI / 2, q = r - 12; if (i % 3 === 0) { dot(cx + Math.cos(w) * q - 3, cy + Math.sin(w) * q - 3, 7, GOLD); dot(cx + Math.cos(w) * q - 1, cy + Math.sin(w) * q - 1, 3, LT); } else dot(cx + Math.cos(w) * q - 1, cy + Math.sin(w) * q - 1, 3, LT); }
      const hand = (w, L, th, c) => { for (let q = -8; q < L; q++) dot(cx + Math.cos(w - Math.PI / 2) * q - th / 2, cy + Math.sin(w - Math.PI / 2) * q - th / 2, q > L - 6 ? th - 1 : th, c); }; hand(ang * 0.35, r * 0.52, 5, GOLD); hand(ang * 2.4, r * 0.78, 3, LT); disc(cx, cy, 5, GOLD); g.globalAlpha = 1; }
    shadow(); if (a < 0) { const f = u > 1.6 && u < stop && Math.floor(run * run * 14) % 2; body(f ? after : before, { col: frozen ? "#8f8f9c" : u < 0.85 ? "#ffffff" : "#ffd166", k: frozen ? 0.85 : u < 0.85 ? 1 : 0.2 + 0.5 * seg(u, 1.4, stop), alpha: u < 0.85 ? 0.12 + 0.1 * Math.sin(u * 14) : 1 }); if (frozen) { for (let i = 0; i < 40; i++) dot(rnd(i, 1) * W, rnd(i, 2) * gy * 1.1, 2, "#b8b8c4"); const c = seg(u, R - 0.28, R); if (c > 0) for (let b = 0; b < 9; b++) { let x = cx, y = cy; const w0 = (b / 9) * TAU; for (let q = 0; q < 70 * c; q++) { const w = w0 + (rnd(b * 7 + (q >> 3), 4) - 0.5) * 1.5; x += Math.cos(w) * 1.7; y += Math.sin(w) * 1.7; dot(x, y, 2, "#ffffff"); } } } }
    else { show({ col: "#fff3c4" }); const q = seg(a, 0, 1.1); if (q < 1) for (let i = 0; i < 60; i++) { const w = rnd(i, 1) * TAU, d = 30 + out(q) * (50 + rnd(i, 2) * 130), s = 2 + Math.floor(rnd(i, 3) * 6 * (1 - q)); dot(cx + Math.cos(w) * d, cy + Math.sin(w) * d + q * q * 40, s, i % 3 ? "#bcd8ff" : "#ffffff", Math.max(1, s - 2)); } if (q < 1) ring(cx, cy, out(q) * 170, out(q) * 170, "#7fe6ff", 4);
      g.fillStyle = "#ffe9a0"; g.font = "bold 12px 'DotGothic16', monospace"; ["Ⅰ", "Ⅱ", "Ⅲ", "Ⅳ", "Ⅴ", "Ⅵ", "Ⅶ", "Ⅷ"].forEach((c, i) => { const w = -a * 0.7 + (i / 8) * TAU; g.fillText(c, Math.round(cx + Math.cos(w) * 92 - 5), Math.round(cy + Math.sin(w) * 92 + 4)); }); glitter(14, ["#ffd166", "#ffffff", "#7fe6ff"], 88); }
    veil("#ffffff", a >= 0 ? 1 - seg(a, 0, 0.45) : u > stop && u < stop + 0.08 ? 0.7 : 0);
  },
};
