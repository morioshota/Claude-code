/* 🖼 タイプごとの背景(2026-12・オーナー要望)
   図鑑カード・銘柄詳細・アルバムの写真に敷く、96×72ドットの風景。11タイプ×3つの時間帯(ひる/ゆうがた/よる)。
   - その場で描いて1枚の画像(dataURL)にし、タイプ×時間帯ごとに1回だけ作る=カードが何枚あっても最大11枚
   - ⚠ 動かさないこと。カードの演出を増やすと iPhone のメモリが足りなくなり真っ暗になった(CLAUDE.md「重さ対策」)
   - 位置はすべて固定の乱数で決まる(開くたびに変わらない)。変わるのは端末の時刻だけで、株価は一切関係しない(不変条件5)
   - 主役はキャラ。真ん中の下(x 30〜66・y 30〜62)は、にぎやかにしない */
import { hashStr, mulberry32 } from "./util.js";

export const SCENE_W = 96, SCENE_H = 72;
const GY = 54; // 地面の始まり

export const phaseOfHour = (h) => (h >= 7 && h < 16.5 ? "day" : (h >= 5 && h < 7) || (h >= 16.5 && h < 19) ? "dusk" : "night");
export const scenePhase = (d = new Date()) => phaseOfHour(d.getHours() + d.getMinutes() / 60);

const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const css = (c) => `rgb(${c.map((v) => Math.max(0, Math.min(255, Math.round(v)))).join(",")})`;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];

const SKY = {
  day: ["#4f97d6", "#79b8e8", "#a9d6f2", "#d6eefa"],
  dusk: ["#3d3275", "#8a4a86", "#e07a62", "#ffc27a"],
  night: ["#0b1030", "#141c48", "#212c62", "#34417c"],
};
/* 時間帯の光。物の色にこれを掛ける(遠い物ほど空の色に寄せる=空気の遠近) */
const LIGHT = { day: [1, 1, 1], dusk: [0.95, 0.68, 0.66], night: [0.42, 0.48, 0.74] };

function painter(type, phase, cv = document.createElement("canvas")) {
  cv.width = SCENE_W; cv.height = SCENE_H;
  const g = cv.getContext("2d");
  const rng = mulberry32(hashStr(`scene:${type}`));
  const sky = SKY[phase].map(hex), L = LIGHT[phase], night = phase === "night";
  const lit = (h, far = 0) => mix(hex(h).map((v, i) => v * L[i]), sky[2], far);
  const raw = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); };
  const P = {
    g, rng, phase, night, sky,
    R: (x, y, w, h, col, far) => raw(x, y, w, h, css(lit(col, far))),          // 光の当たる物
    E: (x, y, w, h, col) => raw(x, y, w, h, col),                                // 自分で光る物(色そのまま)
    /* 空: 4色をディザでつなぐ */
    skyFill(cols = sky, y1 = GY + 4) {
      for (let y = 0; y < y1; y++) for (let x = 0; x < SCENE_W; x++) {
        const t = (y / y1) * (cols.length - 1), i = Math.min(cols.length - 2, Math.floor(t));
        const up = t - i > (BAYER[y & 3][x & 3] + 0.5) / 16;
        raw(x, y, 1, 1, css(cols[i + (up ? 1 : 0)]));
      }
    },
    stars(n, y1 = 34) { for (let k = 0; k < n; k++) { const x = rng() * SCENE_W, y = rng() * y1, b = rng(); raw(x, y, 1, 1, b > 0.75 ? "#ffffff" : b > 0.4 ? "#b9c6f5" : "#6f7fc0"); } },
    disc(cx, cy, r, col) { for (let y = -r; y <= r; y++) { const w = Math.floor(Math.sqrt(r * r - y * y + r * 0.6)); raw(cx - w, cy + y, w * 2 + 1, 1, col); } },
    sun(x = 74, y = 13) {
      if (night) { P.disc(x, y, 5, "#f4efcf"); P.disc(x + 2, y - 1, 4, css(sky[1])); }
      else if (phase === "dusk") { P.disc(x, 38, 8, "#ffd98a"); P.disc(x, 38, 6, "#fff0b8"); }
      else { P.disc(x, y, 5, "#fff3b0"); P.disc(x, y, 4, "#fffbe0"); }
    },
    cloud(x, y, w) {
      const a = night ? "#2c3870" : phase === "dusk" ? "#f2a58c" : "#ffffff", b = night ? "#232d5e" : phase === "dusk" ? "#c97a86" : "#d3e8f6";
      raw(x + w * 0.25, y - 3, w * 0.35, 3, a); raw(x + w * 0.45, y - 2, w * 0.35, 3, a); raw(x, y, w, 2, a); raw(x + 1, y + 2, w - 3, 1, b);
    },
    /* なだらかな丘・山並み。f(x)=てっぺんのy */
    ridge(f, col, far = 0, hi = null) {
      for (let x = 0; x < SCENE_W; x++) { const y = Math.round(f(x)); P.R(x, y, 1, SCENE_H - y, col, far); if (hi) P.R(x, y, 1, 1, hi, far); }
    },
    ground(col, dark, light, n = 60) {
      P.R(0, GY, SCENE_W, SCENE_H - GY, col);
      for (let k = 0; k < n; k++) { const y = GY + Math.floor(Math.pow(rng(), 0.8) * (SCENE_H - GY)), w = 1 + Math.floor(rng() * (1 + (y - GY) / 4)); P.R(rng() * SCENE_W, y, w, 1, rng() > 0.5 ? dark : light); }
    },
    /* 建物: 左が明るく右が暗い2面＋窓。夜と夕方は窓がともる */
    bld(x, y, w, col, dark, { far = 0, win = "#5b7894", gap = 3, on = "#ffd98a", base = GY } = {}) {
      const h = base - y, s = Math.max(1, Math.round(w * 0.3));
      P.R(x, y, w - s, h, col, far); P.R(x + w - s, y, s, h, dark, far);
      if (win) for (let wy = y + 2; wy < base - 2; wy += gap) for (let wx = x + 1; wx < x + w - s - 1; wx += 2) {
        const o = rng() > 0.45;
        if (phase !== "day" && o) raw(wx, wy, 1, 1, far > 0.3 ? "#b08d62" : on); else P.R(wx, wy, 1, 1, win, far);
      }
    },
    tree(x, y, r, col = "#3f8f4a", hi = "#6bbb62") {
      P.R(x - 1, y - 3, 2, 4, "#6b4a30");
      for (const [dx, dy, q] of [[0, -r - 2, r], [-r * 0.7, -r * 0.6 - 2, r * 0.7], [r * 0.7, -r * 0.6 - 2, r * 0.7]]) P.disc(Math.round(x + dx), Math.round(y + dy), Math.max(1, Math.round(q)), css(lit(col)));
      P.disc(Math.round(x - r * 0.35), Math.round(y - r - 3), Math.max(1, Math.round(r * 0.45)), css(lit(hi)));
    },
    line(x0, y0, x1, y1, col, far = 0) { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let k = 0; k <= n; k++) P.R(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n, 1, 1, col, far); },
  };
  return { cv, P };
}

const wave = (a, b, c, d = 0) => (x) => a + Math.sin(x / b + d) * c + Math.sin(x / (b * 0.43) + d * 2.1) * c * 0.4;

const SCENES = {
  // 🚀 月面から見る宇宙(いつも星空。時間帯で空の色だけ変わる)
  cosmo(P) {
    const c = { day: ["#0d1238", "#1f2260", "#3d2f86", "#6a47a8"], dusk: ["#150d33", "#3a1c5c", "#75307e", "#b8528c"], night: ["#05071c", "#0c1036", "#191a52", "#2c2870"] }[P.phase];
    P.skyFill(c.map(hex)); P.stars(80, 52);
    P.disc(20, 17, 9, "#c9794f"); P.disc(18, 15, 7, "#e59a66"); P.disc(16, 13, 3, "#f6bd86");
    // 輪: だ円の手前半分は惑星の前、奥半分は惑星のうしろ(体に隠れる)
    for (let a = 0; a < 120; a++) { const t = (a / 120) * Math.PI * 2, ex = Math.cos(t) * 16, ey = Math.sin(t) * 3.4; if (ey < 0 && Math.abs(ex) < 9.5) continue; P.E(20 + ex, 17 + ey - ex * 0.22, 1, 1, ey >= 0 ? "#fbe7bd" : "#c9ae84"); }
    P.disc(77, 12, 3, "#7fb4e8"); P.disc(76, 11, 1, "#c4e2fb");
    P.night = false;
    const R = (x, y, w, h, col) => P.E(x, y, w, h, col);
    // ロケット
    R(80, 26, 4, 22, "#e8ecf6"); R(84, 26, 2, 22, "#aeb8d2"); R(81, 23, 3, 3, "#f0525e"); R(82, 21, 1, 2, "#f0525e"); R(78, 41, 2, 8, "#f0525e"); R(86, 41, 2, 8, "#b83a4c"); R(81, 31, 3, 3, "#58b7ea"); R(81, 48, 4, 2, "#5a6484");
    for (let x = 0; x < SCENE_W; x++) { const y = Math.round(51 + Math.sin(x / 14) * 1.6 + Math.sin(x / 5) * 0.7); R(x, y, 1, SCENE_H - y, "#8c8cb4"); R(x, y, 1, 1, "#d0d0ec"); }
    [[10, 58, 7], [70, 60, 9], [40, 67, 11], [88, 67, 5], [26, 55, 3]].forEach(([x, y, r]) => { R(x - r, y, r * 2, 2, "#65658f"); R(x - r + 1, y - 1, r * 2 - 2, 1, "#54547c"); R(x - r + 1, y + 2, r * 2 - 2, 1, "#b4b4d8"); });
  },
  // ⚙️ 製鉄所
  metal(P) {
    P.skyFill(); if (P.night) P.stars(30, 24); P.sun(16, 12); P.cloud(56, 12, 16);
    P.ridge(wave(44, 13, 3), "#6f8296", 0.45);
    [[4, 20, 5], [13, 14, 5], [84, 17, 6]].forEach(([x, y, w], i) => {
      P.R(x, y, w - 2, GY - y, "#a9b1bd"); P.R(x + w - 2, y, 2, GY - y, "#747e8d"); P.R(x, y + 3, w, 2, "#d0564c"); P.R(x, y + 9, w, 2, "#d0564c");
      for (let k = 0; k < 4; k++) P.disc(x + 3 + k * 4 + i, y - 3 - k * 2, 1 + Math.floor(k / 1.4), P.night ? "#3a456f" : P.phase === "dusk" ? "#b8809a" : "#eef3f8");
    });
    P.bld(20, 38, 22, "#7e8b9c", "#59657a", { gap: 4, on: "#ff9d4a" });
    for (let k = 0; k < 4; k++) { P.R(20 + k * 5, 35, 3, 3, "#8d99aa"); P.R(23 + k * 5, 36, 2, 2, "#657187"); }
    P.bld(60, 32, 22, "#8a7f7c", "#62595c", { gap: 5, on: "#ff9d4a" });
    P.E(64, 45, 10, 9, "#ff7a2e"); P.E(66, 47, 6, 7, "#ffc04d"); P.E(68, 49, 2, 5, "#fff2b8"); // 炉のあかり
    P.line(42, 36, 60, 36, "#59657a"); P.line(42, 38, 60, 38, "#59657a");
    P.ground("#6d7684", "#5b6473", "#848e9d", 26);
    for (let y = GY; y < SCENE_H; y += 6) P.R(0, y, SCENE_W, 1, "#565f6e");
    for (let k = -6; k <= 6; k++) P.line(48 + k * 7, GY, 48 + k * 15, SCENE_H - 1, "#565f6e");
  },
  // ⚡ 送電線と風車の丘
  spark(P) {
    P.skyFill(); if (P.night) P.stars(40, 30); P.sun(78, 12); P.cloud(8, 9, 18); P.cloud(50, 17, 13);
    P.ridge(wave(43, 15, 3, 1), "#7ba37f", 0.4); P.ridge(wave(49, 19, 3, 3), "#9aa552", 0.12, "#c2c46a");
    const pylon = (x, y, s, f) => { const b = y + 30 * s; P.line(x, y, x - 5 * s, b, "#5d6672", f); P.line(x, y, x + 5 * s, b, "#7b8592", f); for (const q of [0.2, 0.38, 0.6, 0.8]) P.R(x - 5 * s * q, y + 30 * s * q, 10 * s * q, 1, "#6c7682", f); P.R(x - 6 * s, y + 5 * s, 12 * s, 1, "#5d6672", f); P.R(x - 4 * s, y + 10 * s, 8 * s, 1, "#5d6672", f); };
    pylon(17, 14, 1.35, 0); pylon(48, 26, 0.75, 0.28); pylon(66, 32, 0.5, 0.45);
    const wire = (x0, y0, x1, y1, sag) => { for (let x = x0; x <= x1; x++) { const t = (x - x0) / (x1 - x0); P.R(x, y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * sag, 1, 1, "#4a5360", 0.15); } };
    wire(25, 21, 52, 30, 3); wire(9, 21, 44, 30, 4); wire(0, 15, 9, 21, 1); wire(52, 30, 69, 34, 1);
    const mill = (x, y, s) => { P.R(x, y, 1, GY - y, "#f0f4f8"); P.line(x, y, x, y - 9 * s, "#ffffff"); P.line(x, y, x - 8 * s, y + 5 * s, "#ffffff"); P.line(x, y, x + 8 * s, y + 5 * s, "#dfe7ee"); P.R(x - 1, y - 1, 2, 2, "#c5d0da"); };
    mill(83, 32, 1); mill(74, 39, 0.6);
    P.ground("#aa9f45", "#8b8338", "#d0c463", 80);
  },
  // 🏗 建てかけの街
  build(P) {
    P.skyFill(); if (P.night) P.stars(26, 22); P.sun(50, 11); P.cloud(62, 21, 13);
    [[0, 35, 10], [11, 40, 8], [36, 38, 9], [47, 42, 10], [58, 36, 8]].forEach(([x, y, w]) => P.bld(x, y, w, "#8ea3b8", "#73879d", { far: 0.42 }));
    // 骨組みのビル
    for (let k = 0; k < 5; k++) { P.R(68, 24 + k * 6, 24, 1, "#c96a3a"); P.R(68, 25 + k * 6, 24, 1, "#8f4527"); }
    for (let k = 0; k < 4; k++) P.R(68 + k * 7.6, 18 + (k % 2) * 3, 1, GY - 18, "#a9532e");
    P.R(69, 43, 6, 5, "#cfc3b0"); P.R(77, 43, 6, 5, "#cfc3b0"); P.R(69, 49, 22, 5, "#bcae98");
    // クレーン
    P.R(20, 10, 2, GY - 10, "#f2b632"); for (let y = 12; y < GY; y += 4) P.R(20, y, 2, 1, "#a87417");
    P.R(6, 11, 42, 1, "#f2b632"); P.R(6, 13, 42, 1, "#c48d1f"); for (let x = 7; x < 48; x += 3) P.R(x, 12, 1, 1, "#c48d1f");
    P.R(6, 13, 5, 4, "#77808d"); P.line(21, 6, 6, 11, "#8f6a1c"); P.line(21, 6, 46, 11, "#8f6a1c"); P.R(20, 6, 2, 5, "#f2b632");
    P.R(42, 14, 1, 10, "#59606c"); P.R(39, 24, 7, 2, "#c96a3a");
    if (P.phase !== "day") { P.E(20, 5, 2, 1, "#ff5a5a"); P.E(47, 11, 1, 1, "#ff5a5a"); }
    P.ground("#b08a5c", "#94714a", "#cba677", 90);
    for (let k = 0; k < 7; k++) { const x = k * 15 - 2; P.R(x, 55, 11, 2, k % 2 ? "#f2b632" : "#3c3f48"); P.R(x + 1, 57, 1, 3, "#7b8490"); P.R(x + 9, 57, 1, 3, "#7b8490"); }
  },
  // 🎮 遊園地
  play(P) {
    P.skyFill(); if (P.night) P.stars(34, 26); P.sun(52, 10); P.cloud(40, 20, 13);
    P.ridge(wave(46, 12, 2.4), "#86a6b8", 0.4);
    const cx = 19, cy = 27, r = 17, cols = ["#ff6f91", "#ffd166", "#7ad3f0", "#a78bfa", "#6fdc8c", "#ff9d5c"];
    P.line(cx, cy, cx - 9, GY, "#d5dbe8"); P.line(cx, cy, cx + 9, GY, "#aab3c6");
    for (let a = 0; a < 90; a++) P.R(cx + Math.cos(a * 0.0698) * r, cy + Math.sin(a * 0.0698) * r, 1, 1, "#f1f4fb");
    for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; if (k < 6) P.line(cx - Math.cos(a) * r, cy - Math.sin(a) * r, x, y, "#b4bdd0"); (P.phase === "day" ? P.R : P.E)(x - 1, y, 3, 3, cols[k % 6]); }
    // お城
    const cast = (x, y, w, c) => { P.R(x, y, w, GY - y, "#f3e3ee"); P.R(x + w - 2, y, 2, GY - y, "#cdb4cd"); for (let k = 0; k < w; k++) { const h = Math.min(k, w - 1 - k) * 2 + 1; P.R(x + k, y - h, 1, h, k < w / 2 ? c : "#8b4f9e"); } };
    cast(66, 28, 7, "#c06bd0"); cast(86, 30, 7, "#c06bd0"); P.R(70, 38, 18, GY - 38, "#ead3e4"); cast(75, 24, 9, "#e0609a"); P.R(77, 47, 5, 7, "#7a4a78");
    [[69, 33], [89, 35], [79, 31], [73, 43], [85, 43]].forEach(([x, y]) => (P.phase === "day" ? P.R(x, y, 1, 2, "#7f6a9a") : P.E(x, y, 1, 2, "#ffe08a")));
    for (let x = 34; x < 66; x++) { const y = 33 + Math.sin(((x - 34) / 32) * Math.PI) * 5; if (x % 4 === 0) (P.phase === "day" ? P.R : P.E)(x, y + 1, 2, 2, cols[(x / 4) % 6]); P.R(x, y, 1, 1, "#7f8aa3"); }
    for (let y = GY; y < SCENE_H; y++) { const s = 4 + (y - GY) * 0.5; for (let x = 0; x < SCENE_W; x++) { const o = (Math.floor((x - 48) / s + 100) + Math.floor(Math.sqrt(y - GY) * 1.6)) & 1; P.R(x, y, 1, 1, o ? "#e0a3c2" : "#c886ab"); } }
  },
  // 🚗 海ぞいの道
  drive(P) {
    P.skyFill(undefined, 42); if (P.night) P.stars(40, 28); P.sun(24, 13); P.cloud(56, 11, 18); P.cloud(8, 24, 11);
    P.ridge((x) => (x > 50 ? 42 - Math.max(0, 12 - Math.abs(x - 76) * 0.52) - Math.sin(x / 3) : 80), "#6f8fae", 0.35);
    P.R(0, 41, SCENE_W, 14, "#3f93c4"); for (let k = 0; k < 40; k++) P.R(P.rng() * 96, 42 + P.rng() * 11, 2 + P.rng() * 4, 1, P.rng() > 0.5 ? "#73bce0" : "#2f7bab");
    P.ridge((x) => 51 - Math.max(0, (x - 60) * 0.12), "#79a85a", 0, "#a5cd76");
    P.R(0, 53, SCENE_W, 19, "#59606e"); P.R(0, 53, SCENE_W, 1, "#e6eaf2"); P.R(0, 70, SCENE_W, 1, "#e6eaf2");
    for (let k = 0; k < 40; k++) P.R(P.rng() * 96, 55 + P.rng() * 14, 1, 1, P.rng() > 0.5 ? "#4c5260" : "#697180");
    for (let x = -4; x < 96; x += 16) P.R(x, 62, 9, 2, "#ffd166");
    P.R(0, 48, SCENE_W, 2, "#e8edf4"); P.R(0, 50, SCENE_W, 1, "#aab4c2"); for (let x = 3; x < 96; x += 10) P.R(x, 50, 2, 4, "#8a94a4");
    // しるべと街灯
    P.R(12, 26, 1, 24, "#77828f"); P.R(12, 26, 6, 1, "#77828f"); if (P.phase !== "day") { P.E(16, 27, 3, 1, "#fff0b0"); } else P.R(16, 27, 3, 1, "#cfd8e2");
    P.R(82, 30, 1, 20, "#77828f"); P.R(77, 27, 12, 7, "#2f7fd0"); P.R(78, 28, 10, 1, "#ffffff"); P.R(82, 29, 1, 4, "#ffffff"); P.R(81, 30, 3, 1, "#ffffff");
  },
  // 🍼 花の咲く草原と家
  life(P) {
    P.skyFill(); if (P.night) P.stars(36, 26); P.sun(76, 12); P.cloud(12, 11, 18); P.cloud(48, 19, 13);
    P.ridge(wave(40, 17, 4, 2), "#8cbfa0", 0.42); P.ridge(wave(47, 14, 3, 5), "#74b56c", 0.18, "#9dd488");
    // 家
    P.R(9, 38, 13, 14, "#f6ead2"); P.R(22, 38, 6, 14, "#d3c0a2"); for (let k = 0; k < 7; k++) { P.R(7 + k, 37 - k, 17 - k, 1, "#dc6b57"); P.R(24, 37 - k, 6 - k * 0.7, 1, "#a94a40"); }
    P.R(24, 28, 3, 5, "#b8a48c"); P.R(17, 45, 4, 7, "#8a5a3a"); (P.phase === "day" ? P.R(11, 42, 4, 4, "#86c3e0") : P.E(11, 42, 4, 4, "#ffe08a")); P.R(13, 42, 1, 4, "#f6ead2");
    P.tree(74, 53, 7); P.tree(88, 55, 5, "#58a04e", "#8ccc6e"); P.tree(34, 51, 3, "#58a04e", "#8ccc6e");
    P.ground("#69b558", "#549b48", "#8ed173", 90);
    for (let k = 0; k < 30; k++) { const x = P.rng() * 96, y = GY + 1 + P.rng() * 16; if (x > 32 && x < 64 && y < 66) continue; P.R(x, y + 1, 1, 2, "#3f8038"); P.R(x - 1, y, 3, 1, ["#ffffff", "#ffd4e2", "#ffe27a", "#f58fb0"][k % 4]); P.R(x, y - 1, 1, 1, "#ffffff"); P.R(x, y, 1, 1, "#ffd166"); }
  },
  // 💻 電脳の街
  tech(P) {
    const c = { day: ["#0f2f4e", "#17527a", "#2787a6", "#6fc6d4"], dusk: ["#1c1846", "#4a2670", "#94407f", "#ea7f7c"], night: ["#04101f", "#08203a", "#0d3553", "#155572"] }[P.phase];
    P.skyFill(c.map(hex)); if (P.phase !== "day") P.stars(30, 24);
    const T = (x, y, w, a, b, led) => { P.E(x, y, w, GY - y, a); P.E(x + w - 2, y, 2, GY - y, b); P.E(x, y, w - 2, 1, led); for (let wy = y + 3; wy < GY - 1; wy += 3) for (let wx = x + 1; wx < x + w - 3; wx += 2) if (P.rng() > 0.35) P.E(wx, wy, 1, 1, P.rng() > 0.8 ? "#ff7ac8" : P.rng() > 0.5 ? led : "#2c7f9c"); };
    [[26, 36, 8], [35, 40, 8], [44, 38, 7], [53, 41, 8], [62, 35, 7]].forEach(([x, y, w]) => { P.E(x, y, w, GY - y, css(mix(hex("#12405c"), hex(c[2]), 0.45))); });
    T(0, 24, 11, "#0f3550", "#0a2538", "#5ff0ff"); T(12, 14, 12, "#123f5e", "#0b2a42", "#5ff0ff"); T(70, 18, 11, "#123f5e", "#0b2a42", "#7dffc9"); T(82, 28, 14, "#0f3550", "#0a2538", "#5ff0ff");
    P.E(17, 6, 1, 8, "#5f8aa3"); P.E(17, 5, 1, 1, "#ff5f7a"); P.E(75, 10, 1, 8, "#5f8aa3"); P.E(75, 9, 1, 1, "#ff5f7a");
    P.E(0, GY, SCENE_W, SCENE_H - GY, "#0a2234");
    [0, 2, 5, 9, 14].forEach((y) => P.E(0, GY + y, SCENE_W, 1, y === 0 ? "#5ff0ff" : "#1d6f8a"));
    for (let k = -8; k <= 8; k++) { const n = SCENE_H - GY; for (let y = 1; y < n; y++) P.E(48 + k * (6 + y * 0.75), GY + y, 1, 1, "#1d6f8a"); }
    [[12, 59], [80, 63], [30, 68], [62, 56]].forEach(([x, y]) => { P.E(x, y, 2, 1, "#a8fbff"); });
  },
  // 💹 石造りの銀行と金貨
  money(P) {
    P.skyFill(); if (P.night) P.stars(34, 24); P.sun(82, 12); P.cloud(6, 14, 14); P.cloud(62, 23, 12);
    [[0, 34, 9], [10, 28, 9], [74, 30, 10], [85, 24, 11]].forEach(([x, y, w]) => P.bld(x, y, w, "#92a9a2", "#748b86", { far: 0.32 }));
    P.R(20, 32, 56, 3, "#efe9d8"); P.R(20, 35, 56, 1, "#b5ad97");
    for (let k = 0; k < 11; k++) { // 破風(下が広い三角)
      P.R(48 - k * 2.5, 21 + k, k * 5 + 1, 1, k < 2 ? "#fffaf0" : "#e4dcc6"); P.R(48 - k * 2.5, 21 + k, 2, 1, "#fffaf0"); }
    P.disc(48, 28, 2, P.phase === "day" ? "#e0b23c" : "#ffd166");
    P.R(22, 36, 52, 15, P.phase === "day" ? "#a99f88" : "#8f7a50"); if (P.phase !== "day") P.E(43, 39, 10, 12, "#f2b95c"); else P.R(43, 39, 10, 12, "#5f5240");
    for (let k = 0; k < 7; k++) { const x = 22 + k * 8; P.R(x, 36, 3, 15, "#f6f1e2"); P.R(x + 2, 36, 1, 15, "#c4bba4"); }
    [0, 1, 2].forEach((k) => P.R(18 - k * 2, 51 + k, 60 + k * 4, 1, k % 2 ? "#cfc6b0" : "#f0e9d8"));
    P.ground("#8fae72", "#779660", "#aac98a", 40); P.R(36, GY, 24, 18, "#d9cfb8"); for (let y = GY + 2; y < SCENE_H; y += 4) P.R(36, y, 24, 1, "#bcb198");
    const pile = (x, y, n) => { for (let r = 0; r < n; r++) for (let k = 0; k < (n - r) * 2; k++) { P.R(x - (n - r) * 2 + k * 2, y - r * 2, 2, 2, (k + r) % 2 ? "#ffd75e" : "#e8b33a"); P.R(x - (n - r) * 2 + k * 2, y - r * 2, 1, 1, "#fff3b8"); } };
    pile(12, 66, 5); pile(84, 67, 5);
  },
  // 🛒 商店街
  market(P) {
    P.skyFill(); if (P.night) P.stars(24, 18); P.sun(48, 12);
    [[36, 36, 7], [44, 40, 8], [53, 37, 7]].forEach(([x, y, w]) => P.bld(x, y, w, "#a99ab6", "#877a98", { far: 0.4 }));
    const shop = (x, w, y, wall, dk, a, b) => {
      P.R(x, y, w, GY - y, wall); P.R(x, y, w, 2, dk);
      for (let wx = x + 3; wx < x + w - 4; wx += 8) (P.phase === "day" ? P.R(wx, y + 5, 4, 5, "#8fc0dc") : P.E(wx, y + 5, 4, 5, "#ffd98a"));
      P.phase === "day" ? P.R(x + 2, 44, w - 4, 10, "#5b4656") : P.E(x + 2, 44, w - 4, 10, "#f0b060");
      for (let k = 0; k < w; k += 4) { P.R(x + k, 38, 2, 5, a); P.R(x + k + 2, 38, 2, 5, b); P.R(x + k, 43, 2, 1, a); }
      for (let k = 3; k < w - 4; k += 5) { P.R(x + k, 50, 4, 4, "#a8743f"); P.R(x + k, 48, 2, 2, "#f0645a"); P.R(x + k + 2, 48, 2, 2, k % 2 ? "#ffd166" : "#7dcf6a"); }
    };
    shop(0, 32, 19, "#e6cfb4", "#a8785a", "#e25b6e", "#fff4ec"); shop(64, 32, 15, "#d2c1dc", "#83699a", "#8a6be0", "#fff4ec");
    for (let x = 32; x < 64; x++) P.R(x, 24 + Math.sin(((x - 32) / 32) * Math.PI) * 4, 1, 1, "#6d6480");
    for (let k = 0; k < 5; k++) { const x = 35 + k * 6, y = 25 + Math.sin(((x - 32) / 32) * Math.PI) * 4; (P.phase === "day" ? P.R : P.E)(x, y, 3, 4, "#ff6b5e"); (P.phase === "day" ? P.R : P.E)(x, y + 1, 2, 2, "#ff9a7e"); P.R(x, y + 4, 3, 1, "#3c2f3f"); }
    P.R(0, GY, SCENE_W, 18, "#b9a7b8"); for (let r = 0; r < 5; r++) { P.R(0, GY + r * 4, SCENE_W, 1, "#9c8a9d"); for (let x = (r % 2) * 5 - 2; x < 96; x += 10) P.R(x, GY + r * 4, 1, 4, "#9c8a9d"); }
  },
  // 🧺 くだものの畑
  basket(P) {
    P.skyFill(); if (P.night) P.stars(34, 26); P.sun(20, 12); P.cloud(38, 10, 17); P.cloud(74, 19, 12);
    P.ridge(wave(39, 16, 3.5, 1), "#8fb48f", 0.42);
    P.ridge(() => 45, "#b7a75a", 0.15);
    for (let r = 0; r < 3; r++) for (let x = 0; x < 96; x++) { const y = 45 + r * 3; P.R(x, y, 1, 3, ["#a9c266", "#d9b95c", "#86ad58"][(Math.floor((x + r * 7) / 16) + r) % 3], 0.14); if ((x + r) % 3 === 0) P.R(x, y + 1, 1, 1, "#7d8f45", 0.14); }
    const fruit = (x, y, r) => { P.tree(x, y, r, "#4c8f45", "#7cbb5c"); for (let k = 0; k < 9; k++) P.R(x - r * 1.2 + P.rng() * r * 2.3, y - r * 2 + P.rng() * r * 1.5, 2, 2, k % 3 ? "#ef5b45" : "#ffb03a"); };
    fruit(12, 55, 8); fruit(85, 55, 9); fruit(68, 52, 4); fruit(31, 51, 4);
    P.ground("#8bb158", "#73974a", "#a9cc72", 80);
    const crate = (x, y) => { P.R(x, y, 13, 7, "#c98f4e"); P.R(x, y + 3, 13, 1, "#96642f"); P.R(x + 12, y, 1, 7, "#96642f"); for (let k = 0; k < 6; k++) { P.R(x + k * 2 + (k > 2 ? 1 : 0), y - 2, 2, 2, k % 2 ? "#ef5b45" : "#ffb03a"); P.R(x + k * 2 + (k > 2 ? 1 : 0), y - 2, 1, 1, "#ffe2b0"); } };
    crate(3, 63); crate(79, 64);
  },
};

const cache = new Map();
/* 背景のキャンバス(アルバムの写真用) */
export function sceneCanvas(type, phase = scenePhase()) {
  const key = `${SCENES[type] ? type : "metal"}:${phase}`;
  if (!cache.has(key)) {
    const [t] = key.split(":");
    const { cv, P } = painter(t, phase);
    SCENES[t](P);
    cache.set(key, { cv, url: "" });
  }
  return cache.get(key).cv;
}
/* 画面の無い所(サーバーのウィジェット用の絵=api/widget.js)で使う。[r,g,b] を左上から順に並べた配列。
   風景は四角形の塗り(fillRect)だけで描いているので、それだけを受ける小さな代わりのキャンバスで足りる */
export function scenePixels(type, phase) {
  const px = Array(SCENE_W * SCENE_H).fill([0, 0, 0]);
  const g = {
    fillStyle: "#000000",
    fillRect(x, y, w, h) {
      const c = g.fillStyle[0] === "#" ? hex(g.fillStyle) : g.fillStyle.match(/\d+/g).slice(0, 3).map(Number);
      for (let j = Math.max(0, y); j < Math.min(SCENE_H, y + h); j++) for (let i = Math.max(0, x); i < Math.min(SCENE_W, x + w); i++) px[j * SCENE_W + i] = c;
    },
  };
  const t = SCENES[type] ? type : "metal";
  SCENES[t](painter(t, phase, { getContext: () => g }).P);
  return px;
}
export function sceneUrl(type, phase = scenePhase()) {
  const cv = sceneCanvas(type, phase);
  const e = cache.get(`${SCENES[type] ? type : "metal"}:${phase}`);
  if (!e.url) e.url = cv.toDataURL("image/png");
  return e.url;
}
