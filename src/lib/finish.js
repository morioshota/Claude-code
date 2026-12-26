/* ドットの仕上げ(2026-12・オーナー要望「最新ドットゲームのようなクオリティに」)
   手描きの12px格子はそのまま使い、4倍の密度(幅48ドット級)に拡大して、
   ふくらみのある陰影・色相をずらした影・色つきの輪郭・光る目 を付ける。
   ⚠ 9月の3D部品モデルは「不気味」で撤回した。形と顔の配置(=愛嬌)は12px格子が正本で、ここでは仕上げだけを行うこと */

const hex2 = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
const parse = (c) => {
  if (c[0] === "#") { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  const m = c.match(/(\d+),\s*(\d+),\s*(\d+)/); return m ? [+m[1], +m[2], +m[3]] : [128, 128, 128];
};
const toHsl = (c) => {
  const [r, g, b] = parse(c).map((v) => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2;
  if (!d) return [240, 0, l];
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, d / (1 - Math.abs(2 * l - 1)), l];
};
const fromHsl = (h, s, l) => {
  const c = (1 - Math.abs(2 * l - 1)) * s, hh = (((h % 360) + 360) % 360) / 60, x = c * (1 - Math.abs((hh % 2) - 1)), m = l - c / 2;
  const [r, g, b] = hh < 1 ? [c, x, 0] : hh < 2 ? [x, c, 0] : hh < 3 ? [0, c, x] : hh < 4 ? [0, x, c] : hh < 5 ? [x, 0, c] : [c, 0, x];
  return `#${hex2((r + m) * 255)}${hex2((g + m) * 255)}${hex2((b + m) * 255)}`;
};
const toward = (h, to, k) => { const d = ((to - h + 540) % 360) - 180; return h + Math.max(-k, Math.min(k, d)); };

/* 1色から7段の色を作る: 0=輪郭 1=濃い影 2=影 3=地 4=明 5=光 6=つや。影は青紫へ、光は黄へ色相をずらす(手描きドットの定石) */
const RAMPS = new Map();
export function rampOf(c) {
  if (RAMPS.has(c)) return RAMPS.get(c);
  const [h, s0, l] = toHsl(c);
  let r;
  if (l < 0.22) r = ["#0b0e1c", "#1a203a", "#262e50", "#343e64", "#4d5987", "#7481b0", "#aab6dc"]; // 黒い部分も形が分かるように、青みのある明るめの黒
  else if (l > 0.93 || (s0 < 0.12 && l > 0.85)) r = ["#3a4068", "#b3bbdd", "#d5dbf0", "#f5f7ff", "#ffffff", "#ffffff", "#ffffff"]; // 白
  else {
    const s = s0 < 0.08 ? 0.1 : s0, cs = Math.min(1, s * 1.04), H = (k) => toward(h, 255, k), W = (k) => toward(h, 55, k);
    const warm = h > 12 && h < 75, q = warm ? 0.45 : 1; // 黄・だいだいは、ずらしすぎると影が真っ赤になる
    r = [fromHsl(H(34 * q), cs * 0.72, l * 0.25), fromHsl(H(26 * q), cs * (warm ? 0.7 : 0.82), l * (warm ? 0.6 : 0.52)), fromHsl(H(14 * q), cs * (warm ? 0.8 : 0.92), l * 0.79), fromHsl(h, cs, l),
      fromHsl(W(8), cs, l + (1 - l) * 0.24), fromHsl(W(14), cs, l + (1 - l) * 0.5), fromHsl(W(18), cs, l + (1 - l) * 0.78)];
  }
  RAMPS.set(c, r);
  return r;
}

const epx2 = (g) => {
  const h = g.length, w = g[0].length, out = Array.from({ length: h * 2 }, () => new Array(w * 2).fill(null));
  const at = (y, x) => (y >= 0 && y < h && x >= 0 && x < w ? g[y][x] : null);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const P = g[y][x], A = at(y - 1, x), B = at(y, x + 1), C = at(y, x - 1), D = at(y + 1, x);
    out[y * 2][x * 2] = C === A && C !== D && A !== B ? A : P;
    out[y * 2][x * 2 + 1] = A === B && A !== C && B !== D ? B : P;
    out[y * 2 + 1][x * 2] = D === C && D !== B && C !== A ? C : P;
    out[y * 2 + 1][x * 2 + 1] = B === D && B !== A && D !== C ? D : P;
  }
  return out;
};
/* ふちまでの距離(同じ same の中で)。2回なぞるだけの近似 */
const distOf = (h, w, same, inside) => {
  const D = Array.from({ length: h }, () => new Float32Array(w));
  const pass = (ys, xs, nb) => { for (const y of ys) for (const x of xs) {
    if (!inside(y, x)) continue;
    let m = D[y][x] || 99;
    for (const [dy, dx, c] of nb) { const v = same(y, x, y + dy, x + dx) ? (D[y + dy][x + dx] || 99) + c : c; if (v < m) m = v; }
    D[y][x] = m;
  } };
  const up = [...Array(h).keys()], lr = [...Array(w).keys()];
  pass(up, lr, [[-1, 0, 1], [0, -1, 1], [-1, -1, 1.4], [-1, 1, 1.4]]);
  pass([...up].reverse(), [...lr].reverse(), [[1, 0, 1], [0, 1, 1], [1, 1, 1.4], [1, -1, 1.4]]);
  return D;
};
const dome = (d, R) => { const k = 1 - Math.min(d, R) / R; return Math.sqrt(Math.max(0, 1 - k * k)) * R; };

const EYE_OPEN = [".kk.", "kWWk", "kWkk", "kkkk", "kiik", ".kk."];
const EYE_SHUT = ["....", "....", "....", "k..k", ".kk.", "...."];
const EYE_WIDE = ["......", ".kkkk.", "kWWkkk", "kWkkik", ".kkkk.", "......"]; // 横長の目(2マス)
const EYE_WSHUT = ["......", "......", "......", "kkkkkk", "......", "......"];
const EYE_DARK = [".WW.", "WWWW", "WkkW", "WkkW", ".WW.", "...."]; // 黒い毛の中の目(ひつじ・パンダ): 白目を付けて見えるように
const EYE_DSHUT = ["....", "....", "W..W", ".WW.", "....", "...."];
const EYE_GLOW = ["....", ".yy.", "yWWy", "yWWy", ".yy.", "...."]; // 黒いかぶとの中の、光る目
const EYE_GSHUT = ["....", "....", "....", "yyyy", "....", "...."];

/* 拡大後に描くかざり: 羽・光の輪・つえの星。shape(x,y)→段(0〜6) か null。behind=体のうしろ */
function paint(out, col, shape, behind) {
  const h = out.length, w = out[0].length, r = rampOf(col), hit = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const t = shape(x, y); if (t !== null) hit.push([y, x, t]); }
  const free = behind ? out.map((row) => row.map((c) => !c)) : null, set = new Set(hit.map(([y, x]) => y * w + x));
  const put = (y, x, c) => { if (y >= 0 && y < h && x >= 0 && x < w && (!free || free[y][x])) out[y][x] = c; };
  hit.forEach(([y, x]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([a, b]) => { if (!set.has((y + a) * w + x + b)) put(y + a, x + b, r[0]); }));
  hit.forEach(([y, x, t]) => put(y, x, r[t]));
}
function drawExtra(out, e, P) {
  const lv = e.level, X = (c) => c * HD + P;
  if (e.kind === "wings") {
    // つばさ: 上の羽ほど長く、外へ広がる(⚠ 長さをそろえて扇にすると貝がらに見えた)。羽と羽の境目は薄い藤色の線
    const body = out.map((row) => row.map(Boolean)), layer = out.map((row) => row.map(() => null));
    const sides = e.side ? [[Math.round((X(e.L) + X(e.R)) / 2) + e.side * 3, e.side, X(e.y) - 2]] : [[X(e.L) + 4, -1, X(e.y) + 1], [X(e.R) - 5, 1, X(e.y) + 1]];
    sides.forEach(([ax, d, ay]) => {
      const n = lv + 2, L = 9 + lv * 4.2;
      for (let k = 0; k < n; k++) {
        const q = k / (n - 1), a = (-22 + 74 * q) * Math.PI / 180, len = L * (0.5 + 0.5 * q), hw = 2.4 + lv * 0.35;
        const ux = Math.cos(a) * d, uy = -Math.sin(a), put = (y, x, c, over) => { if (y >= 0 && y < out.length && x >= 0 && x < out[0].length && (over || !layer[y][x])) layer[y][x] = c; };
        const hit = [];
        for (let y = 0; y < out.length; y++) for (let x = 0; x < out[0].length; x++) {
          const u = ((x - ax) * ux + (y - ay) * uy) / len, v = (x - ax) * Math.sin(a) * d + (y - ay) * Math.cos(a) - Math.max(0, u) * u * 2; // v>0 が羽の下がわ。先は少し下へ反る
          if (u < 0 || u > 1 || Math.abs(v) > hw * Math.sqrt(1 - Math.pow(Math.max(0, (u - 0.5) / 0.5), 2))) continue;
          hit.push([y, x, lv >= 4 && u > 0.86 ? "#ffd166" : v > hw * 0.4 ? "#c3cbe8" : v < -hw * 0.3 ? "#ffffff" : "#eaeefb"]);
        }
        hit.forEach(([y, x]) => [[1, 0], [0, 1], [0, -1], [-1, 0]].forEach(([b, c]) => put(y + b, x + c, "#8f99c4", false)));
        hit.forEach(([y, x, c]) => put(y, x, c, true));
      }
    });
    const lay = (y, x) => layer[y] && layer[y][x];
    layer.forEach((row, y) => row.forEach((c, x) => {
      if (body[y][x] && !e.side) return;
      if (c) out[y][x] = !lay(y - 1, x) || !lay(y + 1, x) || !lay(y, x - 1) || !lay(y, x + 1) ? "#3a4068" : c; // 外まわりだけ濃い輪郭
    }));
  } else if (e.kind === "halo") {
    const cx = X(e.x) + 1.5, cy = X(e.y) - 6 - lv * 0.5, rx = 6.5 + lv * 1.5, ry = 2.6 + lv * 0.35;
    const ring = (x, y) => { const q = Math.hypot((x - cx) / rx, (y - cy) / ry), inn = Math.hypot((x - cx) / (rx - 2.4), (y - cy) / (ry - 1.35)); return q <= 1 && inn > 1 ? (y > cy ? 5 : 3) : null; };
    paint(out, "#ffd166", ring, false);
    if (lv >= 4) [-1, 0, 1].forEach((k) => paint(out, "#ffd166", (x, y) => (Math.abs(x - cx - k * rx * 0.62) + Math.abs(y - (cy - ry - (k ? 3.5 : 5))) * 0.7 <= 1.6 ? 5 : null), false)); // 輪の上に3つの光
  } else if (e.kind === "wand") {
    const cx = X(e.x) + 1.5, cy = X(e.y) + 1.5, r0 = 4.6 + lv * 0.9;
    paint(out, "#ffd166", (x, y) => {
      const dx = x - cx, dy = y - cy, q = Math.hypot(dx, dy), a = ((Math.atan2(dx, -dy) / (Math.PI * 2 / 5)) % 1 + 1) % 1, k = Math.abs(a - 0.5) * 2; // k=1: 先 0: 谷
      const lim = r0 * (0.5 / (0.5 + 0.5 * Math.pow(1 - k, 0.8)));
      return q <= lim ? (dx + dy < -1.5 ? 5 : dx + dy > 3 ? 2 : 4) : null;
    }, false);
    if (lv >= 3) [[-1.2, -0.9], [1.2, -0.7], ...(lv >= 4 ? [[0.9, 1.2], [-0.2, -1.6]] : [])].forEach(([a, b]) => { const y = Math.round(cy + b * r0), x = Math.round(cx + a * r0); if (out[y] && x >= 0 && x < out[0].length) out[y][x] = "#ffffff"; });
  }
}

export const HD = 4; // 12px格子の1マスが何ドットになるか

/* low: 12px格子(色)。eyeCol: 目の色。返り値 { grid, ox, oy } … (x,y)マスの左上は (x*HD+ox, y*HD+oy) */
export function hdFinish(low, eyeCol, { closed = false, iris = "#5b6fd6", glow = false, body = [], mark = null, markCol = null, gem = false, extra = null } = {}) {
  const lh = low.length, lw = low[0].length, eyes = [];
  const base = low.map((r) => [...r]);
  low.forEach((r, y) => r.forEach((c, x) => {
    if (c !== eyeCol) return;
    const nb = [[0, -1], [0, 1], [-1, 0], [1, 0]].map(([a, b]) => low[y + a] && low[y + a][x + b]).filter((v) => v && v !== eyeCol);
    const cnt = {}; nb.forEach((v) => { cnt[v] = (cnt[v] || 0) + 1; });
    const fill = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0] || "#94a3b8";
    base[y][x] = fill;
    eyes.push({ x, y, dark: toHsl(fill)[2] < 0.22, n: 1 });
  }));
  // 横に2マス続く目は、ほかにも目があるときだけ1つの横長の目にする(2つ並んだ目=両目 とは区別する)
  if (eyes.length > 2) for (let i = eyes.length - 1; i > 0; i--) if (eyes[i].y === eyes[i - 1].y && eyes[i].x === eyes[i - 1].x + 1) { eyes[i - 1].n = 2; eyes.splice(i, 1); }
  let g = epx2(epx2(base));
  const P = 2, w = lw * HD + P * 2, h = lh * HD + P * 2;
  g = Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => (g[y - P] && g[y - P][x - P]) || null));
  const on = (y, x) => y >= 0 && y < h && x >= 0 && x < w && !!g[y][x];
  const D = distOf(h, w, (y, x, a, b) => on(a, b), on);
  const R = distOf(h, w, (y, x, a, b) => on(a, b) && g[a][b] === g[y][x], on);
  let H = D.map((r, y) => Array.from(r, (d, x) => (on(y, x) ? dome(d, 10) * 1.0 + dome(R[y][x], 5) * 0.55 : 0)));
  for (let n = 0; n < 2; n++) H = H.map((r, y) => r.map((v, x) => { if (!on(y, x)) return 0; let s = 0, k = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (on(y + a, x + b)) { s += H[y + a][x + b]; k++; } return s / k; }));
  let top = h, bot = 0; g.forEach((r, y) => { if (r.some(Boolean)) { top = Math.min(top, y); bot = y; } });
  const out = g.map((r) => r.map(() => null));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = g[y][x];
    if (!c) { // 輪郭: 隣の色の濃い色。黒一色より柔らかく、色の境目が濁らない
      const n = [[1, 0], [0, 1], [0, -1], [-1, 0]].map(([a, b]) => on(y + a, x + b) && g[y + a][x + b]).find(Boolean);
      if (n) out[y][x] = rampOf(n)[0];
      continue;
    }
    const hv = (a, b) => (on(a, b) ? H[a][b] : 0);
    const gx = (hv(y, x + 1) - hv(y, x - 1)) / 2, gy = (hv(y + 1, x) - hv(y - 1, x)) / 2, len = Math.hypot(gx, gy, 1.15);
    let v = (-gx * -0.45 + -gy * -0.72 + 1.15 * 0.55) / len;           // 左上からの光
    v -= 0.2 * Math.max(0, (y - top) / Math.max(1, bot - top) - 0.45); // 下がわは少し暗く
    let t = v > 0.93 ? 5 : v > 0.74 ? 4 : v > 0.36 ? 3 : v > 0.06 ? 2 : 1;
    // 色の境目の右下がわに、細い影(腹と体・かぶとと顔などの重なりが分かるように)
    const u = on(y - 1, x) && g[y - 1][x] !== c, l = on(y, x - 1) && g[y][x - 1] !== c;
    if ((u || l) && t > 2) t = 2;
    out[y][x] = rampOf(mark && body.includes(c) && mark({ x, y, d: D[y][x], w, h, top, bot, r: R[y][x], eyes }) ? markCol : c)[t];
  }
  if (extra) drawExtra(out, extra, P);
  // 目
  const put = (y, x, c) => { if (y >= 0 && y < h && x >= 0 && x < w) out[y][x] = c; };
  const ir = rampOf(iris);
  eyes.forEach(({ x, y, dark, n }) => {
    const art = n === 2 ? (closed ? EYE_WSHUT : EYE_WIDE) : dark && glow ? (closed ? EYE_GSHUT : EYE_GLOW) : dark ? (closed ? EYE_DSHUT : EYE_DARK) : closed ? EYE_SHUT : EYE_OPEN;
    art.forEach((row, dy) => [...row].forEach((ch, dx) => {
      if (ch === ".") return;
      put(y * HD + P + dy - 1, x * HD + P + dx + (n === 2 ? 1 : 0), ch === "k" ? "#151a30" : ch === "W" ? "#ffffff" : ch === "y" ? "#ffd166" : ir[3]);
    }));
  });
  // ひたいの宝石(デンセツだけ)。両目のまん中の上、体の中にあるときだけ
  if (gem && eyes.length > 1) {
    const cx = Math.round((Math.min(...eyes.map((e) => e.x)) + Math.max(...eyes.map((e) => e.x + e.n))) / 2 * HD) + P, ey = Math.min(...eyes.map((e) => e.y)) * HD + P;
    const cy = Math.max(ey - 6, (() => { for (let y = 0; y < h; y++) if (on(y, cx)) return y; return 0; })());
    [".gg.", "gWcg", "gccg", "gcdg", ".gg."].forEach((row, dy) => [...row].forEach((ch, dx) => { if (ch !== ".") put(cy + dy, cx - 2 + dx, { g: "#ffd166", W: "#ffffff", c: "#7dd3fc", d: "#3b82f6" }[ch]); }));
  }
  return { grid: out, ox: P, oy: P };
}
