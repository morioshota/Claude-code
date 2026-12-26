/* 進化の場面(2026-12末・オーナー要望「種類ごとに演出そのものを変える。レアほど豪華に」)
   ドットの粗さをモンスターにそろえた小さな画面(1ドット=2px)に、時刻 t(秒)から毎回その場の絵を描く。
   粒の動きは番号から決まる(乱数を持たない)ので、もう一度見ても同じ場面になる。

   流れ: ①ため(全種類共通の入り口。光の色が 白→水色→金 と上がるほど期待できる)
         ②種類ごとの変身 ③お披露目(押すまで続く)
   ⚠ 種類・階級は evolution.js の抽選で先に決まっている。ここは見せ方だけ(確率・株価とは無関係) */

import { SCENES2 } from "./evoScenes2.js";

export const RAINBOW = ["#ff5d5d", "#ff9d3d", "#ffe04a", "#5de07a", "#4fc3ff", "#6f7dff", "#c77dff"];
const TAU = Math.PI * 2;
const rnd = (i, k = 0) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const seg = (t, a, b) => cl((t - a) / (b - a));       // a〜b を 0〜1 に
const out = (x) => 1 - Math.pow(1 - x, 3), inn = (x) => x * x * x;
const back = (x) => { const c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); }; // 行きすぎて戻る

/* 時間割(秒)。charge=ためが終わる / reveal=新しい姿が出る / cues=[秒, 音, ゆれ?] */
const C = { normal: 1.5, rare: 2.5, ultra: 3.2 };
export function planOf(kind, tier) {
  const c = C[tier];
  const beats = tier === "normal" ? [0.35, 0.95] : tier === "rare" ? [0.4, 1.1, 1.8] : [0.4, 1.1, 1.8, 2.5];
  const P = {
    kirari: { r: 0.9, cues: [[0, "evCharge"], [0.9, "evo"]] },
    ryusei: { r: 1.75, cues: [[0.1, "evWind"], [0.6, "evFall"], [1.75, "evBoom", 1], [1.95, "evoRare"]] },
    sakura: { r: 1.8, cues: [[0, "evWind"], [0.9, "evWind"], [1.8, "evoRare"], [2.3, "sparkle"]] },
    inazuma: { r: 1.9, cues: [[0.35, "evThunder"], [0.8, "evThunder"], [1.25, "evThunder", 1], [1.55, "evThunder", 1], [1.9, "evBoom", 1], [2.05, "evoRare"]] },
    shabon: { r: 2.2, cues: [[0.1, "evBubble"], [0.8, "evBubble"], [1.4, "evBubble"], [2.2, "evPop"], [2.5, "evoRare"]] },
    niji: { r: 3.1, cues: [[0, "evHush"], ...RAINBOW.map((_, i) => [0.95 + i * 0.2, `evRb${i}`]), [2.5, "evCharge"], [3.1, "evBoom", 1], [3.2, "evoUltra"], [4.1, "sparkle"], [4.7, "sparkle"]] },
    ougon: { r: 3.0, cues: [[0, "evHush"], [1.25, "evBoom", 1], [1.75, "evKnock", 1], [2.2, "evKnock", 1], [2.95, "evBoom", 1], [3.05, "evoUltra"], [4.35, "shiny"]] },
    hanabi: { r: 1.75, cues: [[0.05, "evRb4"], [0.35, "evPop"], [0.7, "evPop"], [0.95, "evFall"], [1.75, "evBoom", 1], [1.9, "evoRare"], [2.6, "sparkle"]] },
    yuki: { r: 2.05, cues: [[0, "evWind"], [0.55, "evCharge"], [1.25, "evPop"], [1.55, "evPop"], [1.8, "evKnock"], [2.05, "evBoom", 1], [2.15, "evoRare"], [2.7, "sparkle"]] },
    uzushio: { r: 2.0, cues: [[0, "evWind"], [0.6, "evBubble"], [1.0, "evBubble"], [1.3, "evCharge"], [2.0, "evBoom", 1], [2.15, "evoRare"]] },
    momiji: { r: 1.8, cues: [[0, "evWind"], [0.5, "evWind"], [1.0, "evCharge"], [1.8, "evoRare"], [2.4, "sparkle"]] },
    onpu: { r: 2.05, cues: [[0.4, "evRb0"], [0.75, "evRb2"], [1.1, "evRb4"], [1.45, "evRb5"], [1.75, "evRb6"], [2.05, "evoRare"], [2.5, "evRb2"], [2.9, "evRb4"], [3.3, "evRb6"]] },
    kusudama: { r: 1.85, cues: [[0.4, "evBoom"], [0.9, "evBeat1"], [1.4, "evBeat2"], [1.85, "evPop", 1], [1.9, "fanfare"], [2.5, "sparkle"]] },
    ginga: { r: 3.0, cues: [[0, "evHush"], [0.9, "evBoom"], [1.5, "evFall"], [2.62, "sparkle"], [3.0, "evBoom", 1], [3.1, "evoUltra"], [4.1, "sparkle"]] },
    ryujin: { r: 3.1, cues: [[0, "evHush"], [0.5, "evKnock"], [1.05, "evRoar", 1], [1.7, "evThunder"], [2.4, "evCharge"], [3.1, "evBoom", 1], [3.2, "evoUltra"], [3.9, "evRoar"]] },
    houou: { r: 2.9, cues: [[0, "evHush"], [0.9, "evWind"], [1.4, "evCry"], [1.9, "evWind"], [2.1, "evCharge"], [2.9, "evBoom", 1], [3.0, "evoUltra"], [3.9, "evCry"]] },
    tenkuu: { r: 3.0, cues: [[0, "evHush"], [1.15, "evBell"], [1.7, "evBell"], [2.25, "evBell"], [3.0, "evoUltra"], [3.8, "evBell"], [4.4, "sparkle"]] },
    takara: { r: 2.85, cues: [[0, "evHush"], [0.8, "evFall"], [1.15, "evBoom", 1], [1.5, "evKnock"], [1.95, "evKnock", 1], [2.4, "evKnock", 1], [2.85, "evBoom", 1], [2.95, "evoUltra"], [3.5, "sparkle"], [3.9, "sparkle"], [4.3, "sparkle"]] },
    mahou: { r: 3.0, cues: [[0, "evHush"], [0.85, "evRb0"], [1.3, "evRb2"], [1.7, "evRb4"], [2.25, "evCharge"], [3.0, "evBoom", 1], [3.1, "evoUltra"], [4.0, "shiny"]] },
    gorai: { r: 3.1, cues: [[0, "evHush"], [0.9, "evRb0"], [1.4, "evRb1"], [1.9, "evRb2"], [2.3, "evRb3"], [2.7, "evRb4"], [3.1, "evBell"], [3.2, "evoUltra"], [4.2, "sparkle"]] },
    tokei: { r: 3.0, cues: [[0, "evHush"], [0.9, "evTick"], [1.25, "evTick"], [1.55, "evTick"], [1.8, "evTick"], [1.98, "evTick"], [2.12, "evTick"], [2.24, "evTick"], [2.35, "evKnock"], [2.75, "evPop"], [3.0, "evBoom", 1], [3.1, "evoUltra"], [4.0, "evBell"]] },
  }[kind];
  return { charge: c, beats, reveal: c + P.r, cues: [...beats.map((b, i) => [b, `evBeat${Math.min(i, 3)}`]), ...P.cues.map(([s, n, q]) => [c + s, n, q])].sort((a, b) => a[0] - b[0]) };
}
/* ためのあいだの光の色(拍ごとに上がる) */
const beatColors = (tier) => (tier === "normal" ? ["#ffffff", "#ffffff"] : tier === "rare" ? ["#ffffff", "#7fd4ff", "#ffd166"] : ["#ffffff", "#7fd4ff", "#ffd166", "rainbow"]);
export const captionOf = (tier, plan, t, name) => {
  const n = plan.beats.filter((b) => t >= b).length;
  if (t >= plan.charge) return tier === "ultra" ? (t < plan.charge + 0.85 ? "………" : "こ、これは…！！") : "";
  return n >= 4 ? "ま、まさか…！？" : n >= 3 ? "おおっ…！？" : n === 2 && tier !== "normal" ? "ひかりが つよくなった…！" : `おや…？\n${name} のようすが…`;
};

/* 絵(canvas)を1色のシルエットにする */
const TINT = new WeakMap();
const tint = (cv, col) => {
  let m = TINT.get(cv); if (!m) TINT.set(cv, (m = new Map()));
  if (!m.has(col)) { const c = document.createElement("canvas"); c.width = cv.width; c.height = cv.height; const g = c.getContext("2d"); g.drawImage(cv, 0, 0); g.globalCompositeOperation = "source-in"; g.fillStyle = col; g.fillRect(0, 0, c.width, c.height); m.set(col, c); }
  return m.get(col);
};

/* s = { g, W, H, cx, gy(足もと), before, after(絵の canvas), kind, tier, color(タイプの色), variant } */
export function drawEvo(s, t, plan) {
  const { g, W, H, cx, gy, before, after, kind, tier } = s;
  g.clearRect(0, 0, W, H); g.imageSmoothingEnabled = false;
  const c = plan.charge, u = t - c, R = plan.reveal - c, a = t - plan.reveal; // a=お披露目からの秒
  const cy = gy - 34; // 体のまん中

  /* ---- 道具 ---- */
  const dot = (x, y, w, col, h = w) => { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), w, h); };
  const veil = (col, k) => { if (k > 0) { g.globalAlpha = cl(k); g.fillStyle = col; g.fillRect(0, 0, W, H); g.globalAlpha = 1; } };
  const disc = (x, y, r, col) => { g.fillStyle = col; for (let j = -Math.ceil(r); j <= r; j++) { const w = Math.sqrt(Math.max(0, r * r - j * j)); g.fillRect(Math.round(x - w), Math.round(y + j), Math.round(w * 2), 1); } };
  const ring = (x, y, rx, ry, col, th = 2) => { const n = Math.max(16, Math.round(rx * 5)); g.fillStyle = col; for (let i = 0; i < n; i++) g.fillRect(Math.round(x + Math.cos((i / n) * TAU) * rx), Math.round(y + Math.sin((i / n) * TAU) * ry), th, th); };
  const star = (x, y, r, col, core = "#ffffff") => { x = Math.round(x); y = Math.round(y); r = Math.round(r); if (r < 1) return dot(x, y, 1, col); dot(x - r, y, r * 2 + 1, col, 1); dot(x, y - r, 1, col, r * 2 + 1); if (r > 2) dot(x - 1, y - 1, 3, col); dot(x, y, 1, core); };
  const star5 = (x, y, r, col, rot = 0) => { g.fillStyle = col; g.beginPath(); for (let i = 0; i < 10; i++) { const q = rot - Math.PI / 2 + (i * Math.PI) / 5, d = i % 2 ? r * 0.45 : r; g.lineTo(Math.round(x + Math.cos(q) * d), Math.round(y + Math.sin(q) * d)); } g.fill(); };
  const petal = (x, y, i, q, big = 1) => { const f = Math.sin(q * 5 + i), col = ["#ffc2dc", "#ff9ec7", "#ffe3ef"][i % 3]; x = Math.round(x); y = Math.round(y); const w = 1 + big + (f > 0 ? 1 : 0); dot(x, y, w, col, 1 + big); dot(x + (f > 0 ? 1 : 0), y - 1, w - 1 || 1, col, 1); if (big) dot(x + w - 1, y + big, 1, "#e873a8"); };
  const bubble = (x, y, r, k = 1) => { g.globalAlpha = 0.18 * k; disc(x, y, r, "#bfe9ff"); g.globalAlpha = 0.95 * k; ring(x, y, r, r, "#d8f3ff", 1); if (r > 5) { ring(x, y, r - 1, r - 1, "rgba(214,160,255,.55)", 1); dot(x - r * 0.55, y - r * 0.55, Math.max(1, Math.round(r / 7)), "#ffffff", Math.max(1, Math.round(r / 5))); } g.globalAlpha = 1; };
  const rays = (n, rot, cols, k, len = H) => { g.globalAlpha = k; for (let i = 0; i < n; i++) { const q = rot + (i / n) * TAU, w = (TAU / n) * 0.32; g.fillStyle = cols[i % cols.length]; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(q - w) * len, cy + Math.sin(q - w) * len); g.lineTo(cx + Math.cos(q + w) * len, cy + Math.sin(q + w) * len); g.fill(); } g.globalAlpha = 1; };
  const bolt = (x0, y0, x1, y1, seed, w, col = "#fff7b0") => { let x = x0, y = y0; const n = 9; for (let i = 1; i <= n; i++) { const nx = x0 + ((x1 - x0) * i) / n + (i < n ? (rnd(seed, i) - 0.5) * 30 : 0), ny = y0 + ((y1 - y0) * i) / n; const st = Math.max(Math.abs(nx - x), Math.abs(ny - y)); for (let q = 0; q < st; q++) { const X = x + ((nx - x) * q) / st, Y = y + ((ny - y) * q) / st; dot(X - w, Y, w * 2 + 1, "#ffd93d", 1); dot(X - (w >> 1), Y, Math.max(1, w), col, 1); } x = nx; y = ny; if (i === 4 || i === 6) { const d = rnd(seed, i + 20) > 0.5 ? 1 : -1; for (let q = 0; q < 14; q++) dot(x + d * q, y + q * 0.8 + ((q >> 2) % 2) * 2, 1, "#ffe98a"); } } };
  // クリーチャー。dy=浮かせる / sx,sy=伸び縮み / col=シルエットの色 / k=その濃さ
  const body = (cv, { dx = 0, dy = 0, sx = 1, sy = 1, col = null, k = 1, z = s.z || 3, alpha = 1 } = {}) => {
    const w = cv.width * z * Math.abs(sx), h = cv.height * z * sy, x = Math.round(cx + dx - w / 2), y = Math.round(gy + dy - h);
    if (w < 1) return; g.globalAlpha = alpha;
    g.drawImage(cv, x, y, Math.round(w), Math.round(h));
    if (col) { g.globalAlpha = alpha * cl(k); g.drawImage(tint(cv, col), x, y, Math.round(w), Math.round(h)); }
    g.globalAlpha = 1;
  };
  const shadow = (k = 1, r = 30) => { g.globalAlpha = 0.35 * k; for (let j = -3; j <= 3; j++) { const w = r * Math.sqrt(1 - (j / 4) ** 2); g.fillStyle = "#000"; g.fillRect(Math.round(cx - w), gy + j, Math.round(w * 2), 1); } g.globalAlpha = 1; };
  const hue = (i) => RAINBOW[((Math.floor(i) % 7) + 7) % 7];
  // お披露目: 弾んで着地し、そのあとは小さく息をする
  const show = (o = {}) => { const p = back(seg(a, 0, 0.45)), idle = a > 0.6 ? Math.round(Math.abs(Math.sin(a * 2.6)) * 3) : 0; body(after, { sx: 0.6 + 0.4 * p, sy: (1.35 - 0.35 * p), dy: -idle, col: o.col || "#ffffff", k: 1 - seg(a, 0.05, 0.4), ...o.at }); };
  const burst = (n, col, sp, life = 1.1, size = 2) => { if (a < 0 || a > life) return; for (let i = 0; i < n; i++) { const q = rnd(i, 1) * TAU, v = sp * (0.4 + rnd(i, 2) * 0.8), d = v * out(a / life); const colr = Array.isArray(col) ? col[i % col.length] : col; if (rnd(i, 3) > a / life - 0.1) dot(cx + Math.cos(q) * d, cy + Math.sin(q) * d + a * a * 22, size, colr); } };
  const glitter = (n, cols, spread = 74) => { for (let i = 0; i < n; i++) { const ph = (a * (0.5 + rnd(i, 4) * 0.5) + rnd(i, 5)) % 1; star(cx + (rnd(i, 6 + Math.floor(a * 0.5 + rnd(i, 5))) - 0.5) * spread * 2, cy + (rnd(i, 7) - 0.62) * spread * 1.7, Math.sin(ph * Math.PI) * (2 + rnd(i, 8) * 2.5), cols[i % cols.length]); } };

  /* ---- ① ため ---- */
  if (u < 0) {
    const cols = beatColors(tier), n = plan.beats.filter((b) => t >= b).length, lv = cols[Math.max(0, n - 1)] || "#ffffff";
    const col = lv === "rainbow" ? hue(t * 14) : lv, p = t / c;
    veil("#05060f", 0.25 + 0.4 * p); shadow();
    if (n >= 3) rays(10, t * 0.7, lv === "rainbow" ? RAINBOW : [col], 0.1 + 0.16 * p, 150);
    plan.beats.forEach((b, i) => { const q = seg(t, b, b + 0.6); if (q > 0 && q < 1) { const cc = cols[i] === "rainbow" ? hue(i + q * 7) : cols[i]; ring(cx, cy, 14 + out(q) * (60 + i * 22), 14 + out(q) * (60 + i * 22), cc, q < 0.5 ? 3 : 1); } });
    // まわりから光の粒が集まる(段が上がるほど多い)
    for (let i = 0; i < 14 + n * 14; i++) { const q = (t * (0.9 + rnd(i, 1) * 0.7) + rnd(i, 2)) % 1, d = 96 * (1 - q) + 8, w = rnd(i, 3) * TAU + q * 1.4; dot(cx + Math.cos(w) * d, cy + Math.sin(w) * d, q > 0.6 ? 2 : 1, lv === "rainbow" ? hue(i) : i % 4 ? col : "#ffffff"); }
    const amp = 1 + n * 0.8 + p, last = plan.beats.reduce((m, b) => (t >= b ? b : m), -9), puff = Math.max(0, 1 - (t - last) / 0.25);
    body(before, { dx: Math.round(Math.sin(t * 62) * amp * p), sx: 1 + puff * 0.1, sy: 1 - puff * 0.08 + puff * puff * 0.1, col, k: 0.12 + 0.55 * p * p + puff * 0.4 });
    if (p > 0.9 && tier === "normal") veil("#ffffff", 0);
    return;
  }

  /* ---- ②③ 種類ごと ---- */
  if (SCENES2[kind]) { SCENES2[kind]({ g, W, H, cx, gy, cy, t, u, a, R, before, after, dot, veil, disc, ring, star, star5, bubble, rays, bolt, body, shadow, hue, show, glitter, seg, out, inn, back, rnd, TAU }); return; }
  if (kind === "kirari") {
    // ふつうの演出も5とおり(銘柄とステージで決まる): 0=くるくる回る / 1=光の柱 / 2=点滅 / 3=光のたまご / 4=体が光の粒にほどけて組み直される
    veil("#05060f", 0.55 * (1 - seg(a, 0, 0.5))); shadow();
    if (a >= 0) rays(9, a * 0.35, ["#ffffff"], 0.13 * seg(a, 0, 0.4), 130);
    const p = seg(u, 0, R);
    if (a < 0) {
      if (s.variant === 0) { const spin = Math.cos(p * p * 22); body(p > 0.55 ? after : before, { sx: Math.max(0.08, Math.abs(spin)), dy: -p * 16, col: "#ffffff", k: 0.35 + p * 0.65 }); for (let i = 0; i < 16; i++) { const w = (i / 16) * TAU + p * p * 14, r = 44 - p * 22; star(cx + Math.cos(w) * r, cy - p * 16 + Math.sin(w) * r * 0.45, 2, "#fff3b0"); } }
      else if (s.variant === 1) { const w = 4 + out(seg(p, 0, 0.5)) * 34; g.globalAlpha = 0.9; dot(cx - w, 0, Math.round(w * 2), "#fff8d6", gy); g.globalAlpha = 1; dot(cx - w * 0.6, 0, Math.round(w * 1.2), "#ffffff", gy); for (let i = 0; i < 22; i++) dot(cx + (rnd(i) - 0.5) * w * 2.4, gy - ((p * 1.6 + rnd(i, 2)) % 1) * gy, 2, "#ffe9a0", 5); body(p > 0.6 ? after : before, { col: p > 0.6 ? "#ffe08a" : "#ffd166", k: 1, alpha: 0.6 }); }
      else if (s.variant === 3) { const k = back(seg(p, 0, 0.4)), sh = p > 0.5 ? Math.sin(t * 60) * 2 : 0; body(before, { col: "#ffffff", k: 1, alpha: 1 - seg(p, 0.2, 0.4) }); for (let j = -44; j <= 44; j++) { const w = 34 * k * Math.sqrt(1 - (j / 45) ** 2) * (j < 0 ? 0.92 + j * 0.002 : 1); dot(cx - w + sh, cy + j * k, Math.max(1, w * 2), "#fff8e0", 2); dot(cx - w * 0.7 + sh, cy + j * k, Math.max(1, w * 0.4), "#ffffff", 2); if (Math.abs(j % 16) < 3) dot(cx - 6 + ((j * 7) % 22) + sh, cy + j * k, 6, s.color, 1); } if (p > 0.6) for (let q = 0; q < 60 * seg(p, 0.6, 1); q++) dot(cx - 30 + q + sh, cy + Math.sin(q * 1.4) * 5, 2, "#8a7a5a"); }
      else if (s.variant === 4) { const f = p < 0.5 ? before : after, d = Math.sin(p * Math.PI); body(f, { col: "#ffffff", k: 1, alpha: 1 - d }); for (let i = 0; i < 120; i++) { const w = rnd(i, 1) * TAU, x = (rnd(i, 2) - 0.5) * 60, y = -rnd(i, 3) * 66; dot(cx + x + Math.cos(w + p * 3) * d * 60, gy + y + Math.sin(w + p * 3) * d * 46 - d * 14, 3, i % 3 ? "#fff3b0" : "#ffffff"); } }
      else { const f = Math.floor(p * p * 16) % 2; body(f ? after : before, { col: "#ffffff", k: 1 }); ring(cx, cy, 46 - p * 20, 46 - p * 20, "#ffffff", 2); }
    } else { show(); burst(22, ["#ffffff", "#fff3b0", s.color], 74); glitter(5, ["#ffffff", "#fff3b0"]); }
    veil("#ffffff", a >= 0 ? 0.9 * (1 - seg(a, 0, 0.3)) : seg(u, R - 0.12, R) * 0.9);
    return;
  }

  if (kind === "ryusei") {
    // 夜になり、大きな流れ星が落ちてきて ぶつかる
    veil("#070a2a", 0.82 * seg(u, 0, 0.4));
    for (let i = 0; i < 46; i++) if (Math.sin(t * 3 + i) > -0.6) dot(rnd(i, 1) * W, rnd(i, 2) * gy * 0.95, rnd(i, 3) > 0.85 ? 2 : 1, i % 5 ? "#c9d6ff" : "#fff3b0");
    const meteor = (q, x0, y0, len, r, col) => { if (q <= 0 || q >= 1) return; const L = 1.35, x = x0 - q * len, y = y0 + (q * len) / L; for (let k = 26; k >= 0; k--) { const f = 1 - k / 26; dot(x + k * r * 0.75, y - (k * r * 0.75) / L, Math.max(1, Math.round(r * f)), f > 0.8 ? "#ffffff" : f > 0.45 ? col : "#5f79ff"); } star(x, y, r + 1, col); };
    for (let i = 0; i < 7; i++) meteor(seg(((t * 0.8 + i * 0.37) % 1.9), 0, 0.8), W * (0.5 + rnd(i, 9) * 0.8), gy * rnd(i, 8) * 0.5, 130, 2, "#bfe0ff");
    shadow();
    if (a < 0) {
      const q = inn(seg(u, 0.55, R)); // 本命
      body(before, { col: "#bcd0ff", k: 0.25 + q * 0.6, sy: 1 - q * 0.06 });
      if (u > 0.55) { const x = W * 1.25 + (cx - W * 1.25) * q, y = -50 + (cy + 50) * q; g.globalAlpha = 0.35 * q; disc(cx, cy, 20 + q * 60, "#ffd98a"); g.globalAlpha = 1; for (let k = 40; k >= 0; k--) { const f = 1 - k / 40; disc(x + k * 3.1, y - k * 2.5, 2 + f * 13, f > 0.85 ? "#ffffff" : f > 0.6 ? "#fff0a8" : f > 0.35 ? "#ffb347" : "#e0608a"); } star5(x, y, 17, "#ffe26b", t * 9); star5(x, y, 9, "#ffffff", t * 9); }
    } else {
      rays(12, a * 0.3, ["#ffe26b", "#8fb4ff"], 0.2 * seg(a, 0.1, 0.6), 160);
      const q = seg(a, 0, 0.9); if (q < 1) { ring(cx, gy, out(q) * 120, out(q) * 22, "#ffe9a0", 3); ring(cx, gy, out(q) * 90, out(q) * 15, "#ffffff", 2); }
      for (let i = 0; i < 16; i++) { const k = seg(a, 0, 0.7 + rnd(i) * 0.6); if (k < 1) { g.globalAlpha = 1 - k; disc(cx + (rnd(i, 1) - 0.5) * 60 * (1 + k * 1.6), gy - 4 - rnd(i, 2) * 26 * k, 5 + k * 9, i % 2 ? "#8c93b8" : "#c9cfe8"); g.globalAlpha = 1; } }
      show({ col: "#fff0a8" });
      for (let i = 0; i < 12; i++) { const v = 0.6 + rnd(i, 4) * 0.8, q2 = a / v; if (q2 < 1.6) star5(cx + (rnd(i, 5) - 0.5) * 190 * q2, gy - 6 - Math.abs(Math.sin(q2 * Math.PI)) * (70 * (q2 < 1 ? 1 : 0.35)), 5, i % 3 ? "#ffe26b" : "#ffffff", a * 6 + i); }
      glitter(9, ["#ffe26b", "#ffffff", "#bfe0ff"]);
    }
    veil("#ffffff", a >= 0 ? 1 - seg(a, 0, 0.35) : seg(u, R - 0.06, R)); return;
  }

  if (kind === "sakura") {
    // 花びらが渦を巻いて体を包み、つぼみになって開く
    veil("#3a1030", 0.62 * seg(u, 0, 0.5) * (1 - 0.45 * seg(a, 0, 0.8))); shadow();
    const wrap = seg(u, 0.1, 1.35), N = 130;
    const swirl = (front) => { for (let i = 0; i < N; i++) { const r0 = 60 + rnd(i, 1) * 130, r = r0 + (20 + rnd(i, 2) * 14 - r0) * out(wrap), w = rnd(i, 3) * TAU + u * (2 + 5 * wrap), y = cy + (rnd(i, 4) - 0.5) * 84 * (1 - wrap * 0.25); if ((Math.sin(w) > 0) === front) petal(cx + Math.cos(w) * r, y + Math.sin(w) * r * 0.28, i, u, 1); } };
    if (a < 0) {
      swirl(false); body(before, { col: "#ffc2dc", k: wrap * 0.9, dx: Math.sin(t * 40) * wrap });
      const b = back(seg(u, 1.0, 1.4)), sq = 1 + 0.06 * Math.sin(seg(u, 1.4, R) * Math.PI * 4); // つぼみ
      if (u > 1.0) { for (let k = 4; k >= 0; k--) { const r = (13 + k * 6) * b * sq; disc(cx, cy + 4 - (4 - k) * 3, r, ["#fff0f6", "#ffd3e5", "#ffb3d2", "#ff93bf", "#f277aa"][k]); } for (let i = 0; i < 5; i++) { const w = -Math.PI / 2 + (i - 2) * 0.5; for (let q = 8; q < 34 * b; q += 2) dot(cx + Math.cos(w) * q * 0.9, cy + 6 + Math.sin(w) * q, 1, "#e0608f"); } }
      swirl(true);
    } else {
      rays(10, a * 0.25, ["#ffb3d2", "#fff0f6"], 0.2 * seg(a, 0, 0.5), 160);
      const o = out(seg(a, 0, 0.7)); // 花が開く: 5枚の大きな花びらが広がって後ろへ
      g.globalAlpha = 0.9 * (1 - 0.55 * seg(a, 0.8, 2)); for (let i = 0; i < 5; i++) { const w = -Math.PI / 2 + (i * TAU) / 5, d = 34 * o; disc(cx + Math.cos(w) * d, cy + Math.sin(w) * d, 27 * o, "#ff9ec7"); disc(cx + Math.cos(w) * d * 1.05, cy + Math.sin(w) * d * 1.05, 20 * o, "#ffc9de"); } disc(cx, cy, 17 * o, "#ffe9a0"); g.globalAlpha = 1;
      show({ col: "#ffd3e5" });
      for (let i = 0; i < 90; i++) { const q = rnd(i, 1) * TAU, k = out(seg(a, 0, 1.1)), d = (30 + rnd(i, 2) * 130) * k; const fall = Math.max(0, a - 0.5) * (14 + rnd(i, 3) * 14); let y = cy + Math.sin(q) * d + fall; y = ((y + 20) % (H * 0.62)) - 8; petal(cx + Math.cos(q) * d + Math.sin(a * 1.6 + i) * 9, y, i, a, i % 3 ? 1 : 0); }
    }
    veil("#fff0f6", a >= 0 ? 0.95 * (1 - seg(a, 0, 0.35)) : seg(u, R - 0.08, R) * 0.95); return;
  }

  if (kind === "inazuma") {
    // 雷雲が立ちこめ、左・右・まん中と落ちて、最後の一撃で変わる
    const st = [0.35, 0.8, 1.25, 1.55, R], near = st.find((x) => u >= x && u < x + 0.2), k0 = near === undefined ? 0 : 1 - (u - near) / 0.2;
    veil("#0a0820", 0.8 * seg(u, 0, 0.3) * (1 - 0.25 * seg(a, 0.2, 1)));
    const cloud = seg(u, 0, 0.45); for (let i = 0; i < 26; i++) { const y = 10 + rnd(i, 2) * 44 - (1 - out(cloud)) * 90; disc(((rnd(i, 1) * W * 1.3 + t * (4 + i % 5)) % (W * 1.3)) - W * 0.15, y, 16 + rnd(i, 3) * 16, k0 > 0.4 ? "#7b78a8" : i % 2 ? "#2c2950" : "#3b3766"); }
    for (let i = 0; i < 44; i++) { const y = ((t * 3.2 + rnd(i, 1)) % 1) * gy; dot(rnd(i, 2) * W - y * 0.12, y, 1, "rgba(160,180,255,.55)", 6); } // 雨
    shadow();
    const x = near === st[0] ? cx - 62 : near === st[1] ? cx + 60 : cx;
    if (a < 0) { const alt = u > st[2] && Math.floor(u * 22) % 2; body(alt ? after : before, { col: k0 > 0 && near >= st[2] ? "#fff7b0" : "#8f8ad8", k: near >= st[2] ? k0 : 0.25, dx: near >= st[2] ? Math.sin(t * 90) * 3 : 0 }); }
    else { rays(8, Math.floor(a * 6) * 0.35, ["#ffe45c"], 0.14, 170); show({ col: "#fff7b0" }); burst(34, ["#ffe45c", "#ffffff", "#ffb800"], 110, 0.9, 2); }
    if (near !== undefined) { const big = near >= st[2] ? 3 : 1; bolt(x + (rnd(near * 9) - 0.5) * 60, 20, x, x === cx ? cy - 20 : gy, near * 31, near === R ? 5 : big); if (x !== cx || near === R) for (let i = 0; i < 10; i++) dot(x + (rnd(i, near * 7) - 0.5) * 60 * (1.3 - k0), gy - rnd(i, 3) * 20 * (1.2 - k0), 2, "#ffe98a"); }
    if (a > 0.3) for (let i = 0; i < 3; i++) if (Math.floor(a * 9 + i * 3) % 5 === 0) { const w = rnd(Math.floor(a * 9), i) * TAU; bolt(cx + Math.cos(w) * 26, cy + Math.sin(w) * 26, cx + Math.cos(w) * 58, cy + Math.sin(w) * 48, Math.floor(a * 9) + i, 0); } // 体のまわりの放電
    if (a > 1.1 && (a * 0.8) % 1 < 0.1) bolt(rnd(Math.floor(a * 0.8)) * W, 20, rnd(Math.floor(a * 0.8), 2) * W, gy * 0.7, Math.floor(a), 1);
    veil("#fffbe0", k0 * (near === R ? 0.95 : near >= st[2] ? 0.6 : 0.3)); return;
  }

  if (kind === "shabon") {
    // 大きなしゃぼん玉に入って空へ浮かび、中で姿がゆらいで、はじける
    veil("#0b2a4a", 0.5 * seg(u, 0, 0.4) * (1 - 0.4 * seg(a, 0, 0.6)));
    const small = (n, sp) => { for (let i = 0; i < n; i++) { const q = (t * sp * (0.5 + rnd(i, 1)) + rnd(i, 2)) % 1; bubble(rnd(i, 3) * W + Math.sin(t * 2 + i) * 6, gy + 60 - q * (gy + 90), 2 + rnd(i, 4) * 7, Math.min(1, u * 2)); } };
    small(24, 0.32);
    const gr = back(seg(u, 0.15, 0.75)), up = 46 * out(seg(u, 0.7, 1.9)), wob = Math.sin(t * 5) * 2.5;
    if (a < 0) {
      shadow(1 - up / 60, 30 - up * 0.2);
      const q = seg(u, 1.2, R), alt = q > 0 && Math.sin(q * q * 40) > 0.2 - q; body(alt ? after : before, { dy: -up - 4 * gr + wob, dx: Math.sin(t * 2.2) * 3, sx: 1 + Math.sin(t * 7) * 0.05 * gr, sy: 1 - Math.sin(t * 7) * 0.05 * gr, col: q > 0 ? hue(t * 9) : "#d8f3ff", k: q > 0 ? 0.35 + 0.5 * q : 0.15 });
      if (gr > 0) { const r = 52 * gr * (1 + 0.03 * Math.sin(t * 9) + q * 0.1); bubble(cx, cy - up + wob, r); for (let i = 0; i < 26; i++) { const w = (i / 26) * TAU + t; dot(cx + Math.cos(w) * (r - 3), cy - up + wob + Math.sin(w) * (r - 3), 2, hue(i / 4 + t * 4)); } }
    } else {
      const land = seg(a, 0, 0.42), fall = up * (1 - land * land), hop = land >= 1 ? Math.abs(Math.sin(seg(a, 0.42, 1.0) * Math.PI)) * 12 * (1 - seg(a, 0.42, 1.0)) : 0;
      rays(12, a * 0.3, ["#a5f3fc", "#e9d5ff", "#ffffff"], 0.17 * seg(a, 0, 0.5), 160); shadow();
      const sq = land >= 1 ? 1 - 0.16 * Math.max(0, 1 - (a - 0.42) / 0.16) * (a < 0.58 ? 1 : 0) : 1.05;
      body(after, { dy: -fall - hop - (a > 1.2 ? Math.round(Math.abs(Math.sin(a * 2.4)) * 3) : 0), sy: sq, sx: 2 - sq, col: "#e6fbff", k: 1 - seg(a, 0, 0.35) });
      const q = seg(a, 0, 0.55); if (q < 1) for (let i = 0; i < 44; i++) { const w = (i / 44) * TAU, d = 52 + out(q) * (26 + rnd(i) * 40); dot(cx + Math.cos(w) * d, cy - up + Math.sin(w) * d + q * q * 24, q < 0.5 ? 3 : 2, hue(i / 6)); }
      for (let i = 0; i < 12; i++) { const k = (a * 0.35 + rnd(i, 1)) % 1; bubble(cx + (rnd(i, 2) - 0.5) * 170 + Math.sin(a * 2 + i) * 5, gy + 10 - k * 190, 5 + rnd(i, 3) * 8, seg(a, 0, 0.6)); } glitter(6, ["#ffffff", "#a5f3fc", "#f0c8ff"]);
    }
    veil("#ffffff", a >= 0 ? 0.55 * (1 - seg(a, 0, 0.2)) : 0); return;
  }

  /* ---- 超レア: まず真っ暗になって、しずけさ ---- */
  const hush = seg(u, 0, 0.12);
  if (kind === "niji") {
    veil("#000000", 0.96 * hush * (1 - 0.5 * seg(a, 0, 0.5)));
    if (a < 0 && u < 0.95) { const p = Math.max(0, Math.sin(u * 14)); body(before, { col: "#ffffff", k: 1, alpha: 0.12 + p * 0.2 }); if (u > 0.55) star(cx, cy - 20, seg(u, 0.55, 0.8) * 16 * (1 - seg(u, 0.8, 0.95)), "#ffffff"); return; }
    const pull = inn(seg(u, 2.45, R)); // 7色が1本ずつ空にかかり、最後に体へ吸いこまれる
    const arc = (i, k, r, th, al = 1) => { if (k <= 0 || r <= 0) return; g.globalAlpha = al; g.fillStyle = RAINBOW[i]; const n = Math.round(r * 4), ox = cx, oy = gy + 24 * (1 - pull) + (cy - gy) * pull; for (let q = 0; q <= n * k; q++) { const w = Math.PI + (q / n) * Math.PI; g.fillRect(Math.round(ox + Math.cos(w) * r), Math.round(oy + Math.sin(w) * r), th, th); } g.globalAlpha = 1; };
    if (a < 0) {
      for (let i = 0; i < 7; i++) { const k = out(seg(u, 0.95 + i * 0.2, 1.25 + i * 0.2)); arc(i, k, (150 - i * 9) * (1 - pull), 9); if (k > 0 && k < 1) { const w = Math.PI + k * Math.PI; star(cx + Math.cos(w) * (150 - i * 9), gy + 24 + Math.sin(w) * (150 - i * 9), 7, "#ffffff"); } }
      const n = Math.floor(cl((u - 0.95) / 0.2, 0, 6)); shadow(); body(before, { col: RAINBOW[n], k: 0.85, dx: Math.sin(t * 60) * (1 + pull * 4), sy: 1 + pull * 0.12 });
      if (pull > 0) { for (let i = 0; i < 60; i++) { const w = rnd(i, 1) * TAU + pull * 4, d = 130 * (1 - ((pull + rnd(i, 2)) % 1)); dot(cx + Math.cos(w) * d, cy + Math.sin(w) * d, 3, hue(i)); } g.globalAlpha = 0.9; disc(cx, cy, pull * 52, "#ffffff"); g.globalAlpha = 1; }
    } else {
      rays(14, a * 0.55, RAINBOW, 0.42, H);
      for (let i = 0; i < 7; i++) arc(i, out(seg(a, 0.15 + i * 0.05, 0.75 + i * 0.05)), 128 - i * 7, 7);
      for (let j = 0; j < 3; j++) { const q = (a - j * 0.18) / 0.9; if (q > 0 && q < 1) for (let i = 0; i < 7; i++) ring(cx, cy, out(q) * (150 - i * 6), out(q) * (150 - i * 6), RAINBOW[i], 2); }
      // 花火
      for (let j = 0; j < 4; j++) { const T = a - 0.7 - j * 0.33, cyc = 1.4, q = ((T % cyc) + cyc) % cyc / 0.9, id = j * 10 + Math.floor(T / cyc); if (T > 0 && q < 1) { const fx = W * (0.14 + rnd(id, 1) * 0.72), fy = gy * (0.14 + rnd(id, 2) * 0.4); for (let i = 0; i < 26; i++) { const w = (i / 26) * TAU, d = out(q) * (i % 2 ? 34 : 22); if (q < 0.75 || i % 2) dot(fx + Math.cos(w) * d, fy + Math.sin(w) * d + q * q * 12, q < 0.6 ? 2 : 1, i % 2 ? hue(id + (i >> 2)) : "#ffffff"); } } }
      shadow(1, 34); body(after, { sx: 1.06, sy: 1.05, dy: 2 - Math.round(Math.abs(Math.sin(a * 2.6)) * 4) * (a > 0.6), col: hue(a * 8), k: 1 }); show({ col: hue(a * 16) });
      for (let i = 0; i < 80; i++) { const q = (a * (0.22 + rnd(i, 1) * 0.2) + rnd(i, 2)) % 1; if (a > rnd(i, 3) * 0.8) dot(rnd(i, 4) * W + Math.sin(a * 3 + i) * 8, q * H * 0.98 - 6, 3, hue(i), Math.sin(a * 9 + i) > 0 ? 2 : 4); }
      glitter(14, ["#ffffff", "#fff3b0", "#c9f0ff"], 88);
    }
    veil("#ffffff", a >= 0 ? 1 - seg(a, 0, 0.6) : seg(u, R - 0.2, R)); return;
  }

  if (kind === "ougon") {
    // 暗やみ → 黄金の大とびらが閉まる → 中からドン、ドン → 開いて光があふれ、王冠がおりてくる
    veil("#000000", 0.96 * hush * (1 - 0.35 * seg(a, 0.3, 1)));
    if (a < 0 && u < 0.9) { body(before, { col: "#ffd166", k: 1, alpha: 0.1 + 0.16 * Math.max(0, Math.sin(u * 14)) }); }
    const shut = inn(seg(u, 0.85, 1.25)), open = seg(a, -0.05, 0.75), leak = seg(u, 1.6, R), DW = 62, DH = 124, y0 = gy - DH + 12;
    if (a > -0.05) {
      rays(16, a * 0.4, ["#ffd166", "#fff3c4", "#f59e0b"], 0.42, H);
      g.globalAlpha = 0.5 * (1 - 0.6 * seg(a, 0.5, 1.6)); disc(cx, cy, 40 + out(open) * 60, "#fff3c4"); g.globalAlpha = 1;
      shadow(1, 34); body(after, { sx: 1.06, sy: 1.05, dy: 2 - Math.round(Math.abs(Math.sin(a * 2.6)) * 4) * (a > 0.6), col: "#ffe9a0", k: 1 }); show({ col: "#ffe08a" });
    }
    if (u > 0.85) { // とびら(左右)。閉まったあとは、ノックでふるえ、開くと手前へ倒れるように細くなる
      const knock = [1.75, 2.2].some((k) => u > k && u < k + 0.16) ? Math.sin(t * 95) * 3 : 0;
      if (leak > 0 && a < 0) { g.globalAlpha = 0.25 + 0.5 * leak; disc(cx, cy, 22 + leak * 62, "#ffd166"); g.globalAlpha = 1; }
      [-1, 1].forEach((d) => {
        const w = Math.round(DW * (1 - 0.78 * out(open))), gap = out(open) * 74 + (1 - shut) * (W / 2 + 10), x = d < 0 ? cx - gap - w : cx + gap; if (x > W || x + w < 0) return;
        const X = Math.round(x + knock), al = 1 - seg(a, 1.6, 2.4); if (al <= 0) return; g.globalAlpha = al;
        dot(X - 2, y0 - 2, w + 4, "#4a2c08", DH + 4); dot(X, y0, w, "#c8871c", DH); dot(X, y0, w, "#ffe08a", 3); dot(d < 0 ? X : X + w - 3, y0, 3, "#8a5510", DH); dot(d < 0 ? X + w - 3 : X, y0, 3, "#fff3c4", DH);
        for (let r = 0; r < 3; r++) { const py = y0 + 9 + r * 38, pw = Math.max(2, w - 16); dot(X + 8, py, pw, "#8a5510", 30); dot(X + 10, py + 2, Math.max(1, pw - 4), "#e9a92f", 26); dot(X + 10, py + 2, Math.max(1, pw - 4), "#ffd166", 2); if (w > 40) { star5(X + w / 2, py + 15, 9, "#fff3c4"); star5(X + w / 2, py + 15, 5, r === 1 ? "#e23c5a" : "#3b7cf0"); } }
        for (let i = 0; i < 6; i++) dot(d < 0 ? X + 2 : X + w - 5, y0 + 8 + i * 21, 3, "#ffe9a0"); if (w > 30) { disc(d < 0 ? X + w - 7 : X + 6, y0 + DH * 0.53, 4, "#8a5510"); disc(d < 0 ? X + w - 7 : X + 6, y0 + DH * 0.53 - 1, 3, "#fff3c4"); }
        g.globalAlpha = 1;
      });
      if (a < 0 && leak > 0) { const w = 1 + Math.round(leak * leak * 7); dot(cx - w, y0 - 6, w * 2, "#ffffff", DH + 10); rays(10, t * 0.8, ["#fff3c4"], 0.4 * leak, 60 + leak * 150); }
      if (shut >= 1 && u < 1.6) for (let i = 0; i < 18; i++) { const q = seg(u, 1.25, 1.6); disc(cx + (rnd(i, 1) - 0.5) * 170, gy + 8 - q * 16 * rnd(i, 2), 5 * (1 - q), "#8c7a52"); }
    }
    if (a >= 0) {
      for (let i = 0; i < 70; i++) { const q = (a * (0.3 + rnd(i, 1) * 0.25) + rnd(i, 2)) % 1, f = Math.abs(Math.sin(a * 7 + i)); if (a > 0.15 + rnd(i, 3) * 0.7) { const x = rnd(i, 4) * W, y = q * gy * 1.1 - 8, w = Math.max(1, Math.round(5 * f)); if (i % 3) { dot(x - w / 2, y, w, "#ffc53d", 5); if (w > 3) dot(x, y + 1, 1, "#fff3c4", 3); } else star(x, y, 2, "#fff3c4"); } } // 小判と光
      const down = seg(a, 0.7, 1.35), kr = down >= 1 ? 1 : 0; // 王冠
      if (a > 0.7 && a < 3.6) { const top = gy - after.height * (s.z || 3) - 4, y = -20 + (top + 20) * (1 - Math.pow(1 - down, 2)) + Math.sin(a * 3) * (1 - kr) * 2, al = 1 - seg(a, 3, 3.6); g.globalAlpha = al; const x = Math.round(cx - 13), Y = Math.round(y); g.fillStyle = "#4a2c08"; g.fillRect(x - 1, Y - 1, 28, 14); g.clearRect(x + 5, Y - 1, 4, 4); g.clearRect(x + 17, Y - 1, 4, 4); dot(x, Y + 6, 26, "#ffc53d", 6); [0, 11, 22].forEach((q) => { dot(x + q, Y, 4, "#ffd166", 7); dot(x + q, Y, 4, "#fff3c4", 2); }); dot(x, Y + 10, 26, "#c8871c", 2); dot(x + 11, Y + 6, 4, "#e23c5a", 4); dot(x + 3, Y + 7, 3, "#3b7cf0", 3); dot(x + 20, Y + 7, 3, "#3b7cf0", 3); g.globalAlpha = 1; if (kr) { const q = seg(a, 1.35, 1.9); if (q < 1) { ring(cx, top, out(q) * 60, out(q) * 24, "#fff3c4", 2); star(cx, top, 16 * (1 - q), "#ffffff"); } } }
      glitter(16, ["#ffd166", "#fff3c4", "#ffffff"], 88);
    }
    veil("#fff3c4", a >= 0 ? 0.95 * (1 - seg(a, 0, 0.5)) : seg(u, R - 0.1, R) * 0.6);
  }
}
