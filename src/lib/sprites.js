/* ドット絵生成: 姿は hashStr(証券コード) をシードに決定論的に抽選(CLAUDE.md不変条件1)
   格子は data/species.js(手描き)、塗りとかざりは lib/pixelart.js。
   進化装飾(evoPattern)と色違い(shiny)は「抽選結果をstockに永久保存」する方式で決定論を維持する。 */

import { INKS, CREATURE_LOOK, SPECIES_POOL } from "../data/species.js";
import { findSpecial, specialsVersion } from "./specials.js";
import { evoPoolFor, normEvo } from "../data/evolution.js";
import { calcLevel, stageOf } from "./stock.js";
import { hashStr, mulberry32, shade, hueShift } from "./util.js";
import { celShade, expandArt, wearEvo } from "./pixelart.js";

const WHITE = "#ffffff";
const ORB = [".cc.", "cwcc", "cccd", ".dd."]; // かざり「まわるほし」の玉(4×4。w=つや・d=かげ)
const STARDUST = ["#7dd3fc", "#c4b5fd", "#99f6e4"]; // その色(金・ピンクは おうごん・色違い と重なるので使わない)

/* ---- とくべつキャラ用の仕上げ(通常の種族は lib/pixelart.js) ----
   1) EPX/Scale2x で2倍拡大: 斜め線がなめらかにつながり24ドット相当の密度になる
   2) 3トーン陰影: 左上光源。上面・左面はハイライト、下面・右面と下半身は影
   3) アウトライン: シルエット外周に暗い縁取り(GBAスプライトの定番) */

const parseCol = (c) => {
  if (c[0] === "#") {
    const n = parseInt(c.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const m = c.match(/rgb\((\d+),(\d+),(\d+)\)/);
  return m ? [+m[1], +m[2], +m[3]] : [128, 128, 128];
};
const mixCol = (c, target, f) => {
  const a = parseCol(c);
  const v = a.map((x, i) => Math.round(x + (target[i] - x) * f));
  return `rgb(${v[0]},${v[1]},${v[2]})`;
};
const lum = (c) => { const [r, g, b] = parseCol(c); return (r * 3 + g * 6 + b) / 2550; };

const epx2 = (g) => {
  const h = g.length, w = g[0].length;
  const out = Array.from({ length: h * 2 }, () => new Array(w * 2).fill(null));
  const at = (y, x) => (y >= 0 && y < h && x >= 0 && x < w ? g[y][x] : null);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const P = g[y][x], A = at(y - 1, x), B = at(y, x + 1), C = at(y, x - 1), D = at(y + 1, x);
      out[y * 2][x * 2]         = C === A && C !== D && A !== B ? A : P;
      out[y * 2][x * 2 + 1]     = A === B && A !== C && B !== D ? B : P;
      out[y * 2 + 1][x * 2]     = D === C && D !== B && C !== A ? C : P;
      out[y * 2 + 1][x * 2 + 1] = B === D && B !== A && D !== C ? D : P;
    }
  }
  return out;
};

const shadeGrid = (g) => {
  const h = g.length, w = g[0].length;
  const at = (y, x) => (y >= 0 && y < h && x >= 0 && x < w ? g[y][x] : null);
  let top = h, bot = -1;
  g.forEach((row, y) => { if (row.some(Boolean)) { if (y < top) top = y; if (y > bot) bot = y; } });
  const span = Math.max(1, bot - top);
  const out = g.map((row) => [...row]);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = g[y][x];
      if (!c || lum(c) < 0.16) continue; // 目などの暗色はいじらない(潰れ防止)
      const openU = !at(y - 1, x), openL = !at(y, x - 1), openD = !at(y + 1, x), openR = !at(y, x + 1);
      let f = 0;
      if (openU) f += 0.42;
      if (openL) f += 0.18;
      if (openU && openL) f += 0.16; // 左上角のスペキュラ
      if (f > 0) { out[y][x] = mixCol(c, [255, 255, 255], Math.min(f, 0.62)); continue; }
      let d = 0;
      if (openD) d += 0.38;
      if (openR) d += 0.16;
      const rel = (y - top) / span;
      if (rel > 0.55) d += 0.28 * ((rel - 0.55) / 0.45); // 下半身は暗めにして丸みを出す
      if (d > 0) out[y][x] = mixCol(c, [10, 12, 24], Math.min(d, 0.55));
    }
  }
  return out;
};

const OUTLINE = "#10131f";
const outlineGrid = (grid) => {
  const g = padGrid(grid, 1, 1);
  const h = g.length, w = g[0].length;
  const src = g.map((r) => [...r]);
  const at = (y, x) => (y >= 0 && y < h && x >= 0 && x < w ? src[y][x] : null);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (src[y][x]) continue;
      if (at(y - 1, x) || at(y + 1, x) || at(y, x - 1) || at(y, x + 1)) g[y][x] = OUTLINE;
    }
  }
  return g;
};

const put = (g, y, x, col) => {
  if (y >= 0 && y < g.length && x >= 0 && x < g[0].length) g[y][x] = col;
};
const padGrid = (grid, top, side) => {
  const w = grid[0].length + side * 2;
  const empty = () => new Array(w).fill(null);
  const padded = grid.map((row) => [...new Array(side).fill(null), ...row, ...new Array(side).fill(null)]);
  return [...Array.from({ length: top }, empty), ...padded, empty()];
};
/* トリミングして、ついでに「左と上を何マス削ったか」も返す。
   きらめき(✦)の座標をトリミング後のグリッドに合わせ続けるために使う */
const trimGridInfo = (grid) => {
  let g = grid, dy = 0;
  while (g.length > 1 && !g[0].some(Boolean)) { g = g.slice(1); dy++; }
  while (g.length > 1 && !g[g.length - 1].some(Boolean)) g = g.slice(0, -1);
  const used = g[0].map((_, x) => g.some((row) => row[x]));
  let l = used.indexOf(true), r = used.lastIndexOf(true);
  if (l < 0) { l = 0; r = g[0].length - 1; }
  return { grid: g.map((row) => row.slice(l, r + 1)), dx: l, dy };
};
const trimGrid = (grid) => trimGridInfo(grid).grid;
const topRow = (g) => g.findIndex((r) => r.some(Boolean));
const bottomRow = (g) => g.length - 1 - [...g].reverse().findIndex((r) => r.some(Boolean));
const rowBounds = (row) => {
  const xs = row.map((c, i) => (c ? i : -1)).filter((i) => i >= 0);
  return xs.length ? [xs[0], xs[xs.length - 1]] : null;
};

/* 明るさだけ動かす(k>0で白へ、k<0で黒へ寄せる) */
const tone = (hex, k) => {
  const n = parseInt(hex.slice(1), 16), to = k > 0 ? 255 : 0, a = Math.abs(k);
  const ch = (v) => Math.round(v + (to - v) * a).toString(16).padStart(2, "0");
  return `#${ch((n >> 16) & 255)}${ch((n >> 8) & 255)}${ch(n & 255)}`;
};
const pickOf = (r, arr) => arr[Math.floor(r() * arr.length)];

/* 個体差(色だけ): 同じ種族が並んでも見分けられるように、体とアクセントの色あい・明るさを散らす。
   シードは「証券コード+:ind」の別系統なので、種族・模様・左右反転の抽選結果は変わらない */
function individualOf(seedSrc) {
  const r = mulberry32(hashStr(seedSrc + ":ind"));
  return {
    bodyHue: pickOf(r, [-42, -24, 0, 0, 24, 42]),
    bodyTone: pickOf(r, [-0.22, -0.1, 0, 0.12]),
    accentHue: pickOf(r, [-110, -60, 0, 0, 60, 110, 170]),
    accentTone: pickOf(r, [-0.25, -0.12, 0, 0.15]),
  };
}

/* 同じ個体・同じ段階なら描き直さない。姿に効く値だけをキーにする
   (opts.lowres は3D方式の名残で、いまはどちらでも同じ絵) */
const PIX_CACHE = new Map();
function buildPixels(stock, sleeping, opts = {}) {
  // opts.closed: 目を閉じた絵(まばたき用。眠っているときはいつも閉じる)
  const closed = !!opts.closed || !!sleeping;
  const noAura = !!opts.noAura;
  const key = [stock.code, stock.name, stock.type, calcLevel(stock), !!stock.shiny, stock.evoPattern || "", stock.special || "", specialsVersion(), !!sleeping, closed, noAura].join("|");
  const hit = PIX_CACHE.get(key);
  if (hit) return hit;
  const res = buildPixelsRaw(stock, sleeping, { closed, noAura });
  if (PIX_CACHE.size > 600) PIX_CACHE.clear();
  PIX_CACHE.set(key, res);
  return res;
}

function buildPixelsRaw(stock, sleeping, opts = {}) {
  const look = CREATURE_LOOK[stock.type] || CREATURE_LOOK.metal;
  const pool = SPECIES_POOL[stock.type] || SPECIES_POOL.metal;
  // opts.force: 種族図鑑・見本用に、抽選を使わず「この種族・この段階・この装飾」を素の配色で描く
  const force = opts.force || null;
  // シードは証券コード(なければ銘柄名)。内部IDは使わない:
  // IDはデータ初期化のたびに再発行されるが、コードなら「1721=同じ姿」が永久に保証される
  const seedSrc = String(stock.code || stock.name || "??").toUpperCase().trim();
  const rng = mulberry32(hashStr(seedSrc));
  const drawn = pool[Math.floor(rng() * pool.length)];
  const species = force ? pool[force.index] : drawn;
  let body = look.bodies[Math.floor(rng() * look.bodies.length)];
  let belly = look.belly, accent = look.accent;
  const ind = individualOf(seedSrc);
  if (force) body = look.bodies[0];
  else {
    body = tone(hueShift(body, ind.bodyHue), ind.bodyTone);
    accent = tone(hueShift(accent, ind.accentHue), ind.accentTone);
  }
  // 色違い(シャイニー): 当選時にstock.shinyへ永久保存される。配色を150度回した特別カラー
  const shiny = !force && !!stock.shiny;
  if (shiny) { body = hueShift(body, 150); belly = hueShift(belly, 150); accent = hueShift(accent, 150); }
  rng(); // 以前の「ぶち・しま」のくじ。絵には使わないが、次の左右反転の結果を変えないために引いておく
  const flip = force ? (rng(), false) : rng() < 0.35;          // 左右反転の個体
  // 特別キャラ(当選してstock.specialに保存済み)は種族の代わりにその姿で描く。
  // 固有の配色のまま(色違いのときだけ色相を回す)、左右反転・進化装飾はしない
  const special = force ? null : findSpecial(stock.special); // パックが無い端末では通常の種族で描く
  const stageNo = force ? (force.stageNo || 1) : stageOf(calcLevel(stock)).no;
  let evoKind = null, grid;
  if (special) {
    // 特別キャラ: 固有の配色と仕上げのまま(かざり・左右反転・個体差なし)
    const w = Math.max(...special.px.map((r) => r.length));
    grid = trimGrid(special.px.map((row) => [...row.padEnd(w, ".")].map((ch) => {
      if (ch === ".") return null;
      const c = special.pal[ch] || "#888888";
      return shiny ? hueShift(c, 150) : c;
    })));
    grid = special.raw ? padGrid(grid, 1, 1) : outlineGrid(shadeGrid(special.native ? grid : epx2(grid)));
  } else {
    let M = expandArt(species);
    if (flip) M = M.map((row) => [...row].reverse());
    // 固定色が主役の種族(パンダ・カメ等)でも銘柄ごとに見分けられるよう、色あいをほんの少しだけ散らす
    const flat = M.flat().filter((c) => c !== "."), own = flat.filter((c) => "bBdaA".includes(c)).length / flat.length;
    const inks = { b: body, s: belly, a: accent };
    Object.entries(INKS).forEach(([k, c]) => {
      let v = c;
      if (!force && own < 0.35 && "rnygcu".includes(k)) v = tone(hueShift(c, ind.bodyHue * 0.3), ind.bodyTone * 0.5);
      if (shiny && !"owm".includes(k)) v = hueShift(v, 150);
      inks[k] = v;
    });
    let dark = null;
    if (stageNo >= 2) {
      // かざり: 進化時に抽選して保存済み。保存がない(旧データ)場合はコードから決定論的に
      const evoPool = evoPoolFor(stock.type);
      evoKind = normEvo((force && force.evoKind) || stock.evoPattern || evoPool[hashStr(seedSrc + ":evo") % evoPool.length]);
      const eyes = [];
      M.forEach((row, y) => row.forEach((ch, x) => { if ("eRE".includes(ch)) eyes.push([x, y]); }));
      ({ M, dark } = wearEvo(M, evoKind, Math.min(stageNo - 1, 4), { eyes, side: !!species.side }));
    }
    grid = trimGrid(celShade(M, inks, { closed: !!opts.closed, dark }));
  }

  // ---- 光の粒(オーラ・色違い)は仕上げの後に✦(ダイヤ型)で描く:
  //      輪郭処理を通さないことで「浮いた四角」ではなく「光」に見える ----
  // ✦を打った位置を覚えておく。UI側(Creature)がここに動く光を重ねて「模様」ではなく
  // 「きらめき」に見せる。padGrid/trimGridでずれるので、その都度まとめて補正する
  const marks = [];
  const shiftMarks = (dx, dy) => marks.forEach((m) => { m.x += dx; m.y += dy; });
  const sparkle = (g, y, x, core, arm) => {
    put(g, y, x, core);
    [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([a, b]) => put(g, y + a, x + b, arm));
  };
  if (evoKind === "aura") {
    grid = padGrid(grid, 5, 5); shiftMarks(5, 5);
    const t = topRow(grid), b2 = bottomRow(grid);
    const tb = rowBounds(grid[t]) || [0, grid[0].length - 1];
    const bb = rowBounds(grid[b2]) || tb;
    const midY = Math.round((t + b2) / 2);
    const cx = Math.round((tb[0] + tb[1]) / 2);
    const level = Math.min(stageNo - 1, 4);
    // まわるほし(2026-11・3度目の見直し): またたく✦(キラキラ→色を変えた ほしくず)は「色が違うだけ」とオーナー指摘。
    // 効果そのものを変えた——小さな丸い星(玉)が体のまわりを回る。止め絵(牧場・一覧)では体のそばに浮かべ、
    // 生きている表示(Creature live)では opts.noAura でこの玉を消した絵を使い、回る玉を上から重ねる
    const spots = [[t - 1, tb[1] + 1], [midY, bb[0] - 5], [b2 - 4, bb[1] + 2], [t + 1, tb[0] - 5]];
    spots.slice(0, level).forEach(([y, x], i) => {
      const col = STARDUST[i % STARDUST.length];
      ORB.forEach((row, dy) => [...row].forEach((ch, dx) => { if (ch !== ".") put(grid, y + dy, x + dx, ch === "w" ? WHITE : ch === "d" ? shade(col, 0.6) : col); }));
      marks.push({ x, y, kind: "orbit", color: col });
    });
    const ta = trimGridInfo(grid); grid = ta.grid; shiftMarks(-ta.dx, -ta.dy);
  }
  if (shiny) {
    grid = padGrid(grid, 3, 3); shiftMarks(3, 3);
    const t = topRow(grid), b2 = bottomRow(grid);
    const tb = rowBounds(grid[t]) || [0, grid[0].length - 1];
    const bb = rowBounds(grid[b2]) || tb;
    sparkle(grid, t + 1, tb[1] + 3, WHITE, "#e9d5ff");
    marks.push({ x: tb[1] + 3, y: t + 1, kind: "shiny" });
    sparkle(grid, b2 - 2, bb[0] - 1, WHITE, "#e9d5ff");
    marks.push({ x: bb[0] - 1, y: b2 - 2, kind: "shiny" });
    const ts = trimGridInfo(grid); grid = ts.grid; shiftMarks(-ts.dx, -ts.dy);
  }
  // 回る玉を重ねる表示用: 止め絵の玉だけ消す(絵の大きさは変えない。まばたき用の絵とも同じ大きさになる)
  if (opts.noAura) marks.filter((m) => m.kind === "orbit").forEach((m) => { for (let dy = 0; dy < 4; dy++) for (let dx = 0; dx < 4; dx++) put(grid, m.y + dy, m.x + dx, null); });
  return { grid, w: grid[0].length, h: grid.length, speciesName: special ? special.name : species.name, special: !!special, sparkles: marks };
}

/* 図鑑・詳細用: SVGでドットを描く(カクカク保持) */

function spriteCanvasFor(stock, sleeping) {
  const { grid, w, h } = buildPixels(stock, sleeping);
  const S = 5, W = Math.max(132, w * S + 12), labelH = 20; // 2倍密度グリッドに合わせてセルを縮小(見かけの大きさは維持)
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = h * S + labelH;
  const ctx = cv.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  const ox = Math.floor((W - w * S) / 2);
  grid.forEach((row, y) => row.forEach((col, x) => {
    if (col) { ctx.fillStyle = col; ctx.fillRect(ox + x * S, y * S, S, S); }
  }));
  if (sleeping) { ctx.font = "15px sans-serif"; ctx.fillText("💤", ox + w * S - 8, 14); }
  const name = (stock.shiny ? "✨" : "") + (stock.name.length > 7 ? stock.name.slice(0, 6) + "…" : stock.name);
  ctx.font = "bold 13px sans-serif";
  ctx.textAlign = "center";
  const tw = Math.min(W - 2, ctx.measureText(name).width + 12);
  ctx.fillStyle = "rgba(10,13,28,.78)";
  ctx.fillRect((W - tw) / 2, h * S + 2, tw, 16);
  ctx.fillStyle = "#ffffff";
  ctx.fillText(name, W / 2, h * S + 14);
  return cv;
}

/* 種族そのものの見本(種族図鑑・開発用の見本シート)。個体差・模様・反転なしの素の姿 */
const SPECIES_CACHE = new Map();
function buildSpeciesPixels(type, index, { stageNo = 1, evoKind = null } = {}) {
  const key = `${type}|${index}|${stageNo}|${evoKind || ""}`;
  if (!SPECIES_CACHE.has(key)) SPECIES_CACHE.set(key, buildPixelsRaw({ type, code: `${type}:${index}`, name: "" }, false, { force: { index, stageNo, evoKind } }));
  return SPECIES_CACHE.get(key);
}
export { buildPixels, spriteCanvasFor, buildSpeciesPixels };
