/* ドット絵の画風(2026-12末・オーナー指定「スーパーファミコンのRPGのようなドット」)
   幅24マス前後の手描き格子を、材質ごとに 光・地・影 の平らな塗り分け＋濃い輪郭 で仕上げる。
   ⚠ 決まり(どれもオーナー指摘で直した点。戻さないこと):
     - ぼかし・ふくらみの陰影・なめらかな拡大をしない(「立体的なところが不気味」)
     - 目は1〜2マスの点を基本に、種族ごとに形を変える。光の粒の入った大きな目を全員に付けない(「目が全員同じで不気味」)
     - 立派さは陰影ではなく、帯・金具・宝石・もようの描き込みで出す */
const parse = (c) => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const mix = (c, t, k) => "#" + parse(c).map((v, i) => Math.round(v + (parse(t)[i] - v) * k).toString(16).padStart(2, "0")).join("");
const LINE = "#17131f"; // 線・目

const TONES = new Map();
export const tonesOf = (c) => {
  if (TONES.has(c)) return TONES.get(c);
  const [r, g, b] = parse(c), l = (r * 3 + g * 6 + b) / 2550;
  const t = l < 0.2 ? { o: "#0b0c16", d: "#20233a", m: "#363b5a", h: "#626b98" } // 黒い部分も形が分かる明るさに
    : l > 0.93 ? { o: "#2b2b48", d: "#aab0d8", m: "#f2f4ff", h: "#ffffff" }
    : { o: mix(mix(c, "#1a0a20", 0.55), "#0c0610", 0.62), d: mix(c, "#3a1450", 0.36), m: c, h: mix(c, "#fff8d8", 0.5) };
  TONES.set(c, t);
  return t;
};

/* 種族データの行 → 格子。side=横向き(そのまま) / art=正面(左半分だけの行は左右対称。"左|右" はまん中でつなぐ) */
export function expandArt(sp) {
  let rows;
  if (sp.side) rows = sp.side;
  else {
    const half = Math.max(...sp.art.flatMap((r) => r.split("|").map((q) => q.length)));
    rows = sp.art.map((r) => { const [a, b] = r.split("|"), L = a.padStart(half, "."); return L + (b === undefined ? [...L].reverse().join("") : b.padEnd(half, ".")); });
  }
  const w = Math.max(...rows.map((r) => r.length));
  return rows.map((r) => [...r.padEnd(w, ".")]);
}

const SHADE = { d: "b", A: "a", S: "s", N: "n", W: "w", Y: "y", L: "l", V: "v", C: "c", P: "r" }; // 大文字など=その材質の影の色を直接置く
const FLAT = { J: ["r", "m"], X: ["y", "m"], Z: ["y", "h"] }; // 細い物(帯・輪)用: 自動の影を付けず、この段で塗る
const baseOf = (ch) => (ch === "B" ? "b" : SHADE[ch] || (FLAT[ch] && FLAT[ch][0]) || ch);
const EYES = "ekRE"; // e=目 k=線 R=赤い目 E=光る目

/* M: 記号の格子 / col: 記号→色 / dark: 影を強いる所(かざりのきわ) → 色の格子(まわり1マスに輪郭が付く) */
export function celShade(M, col, { closed = false, dark = null } = {}) {
  const h = M.length, w = M[0].length;
  const at = (y, x) => (M[y] && M[y][x] && M[y][x] !== "." && M[y][x] !== "_" ? baseOf(M[y][x]) : null);
  const out = Array.from({ length: h + 2 }, () => new Array(w + 2).fill(null));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ch = M[y][x];
    if (ch === "." || ch === "_") continue;
    const set = (c) => { out[y + 1][x + 1] = c; };
    if (ch === "k") { set(LINE); continue; }
    if (ch === "R" || ch === "E") { set(closed ? LINE : ch === "R" ? "#ff4a3d" : "#8df3ff"); continue; }
    if (ch === "e") { // 目を閉じる: いちばん下のマスだけ残して、上はまわりの色でふさぐ
      const below = M[y + 1] && M[y + 1][x] === "e", above = M[y - 1] && M[y - 1][x] === "e";
      const more = closed && (below || !above); // 1マスだけの目は、まぶたでふさぐ
      const n = more && ([at(y - 1, x), at(y, x - 1), at(y, x + 1)].find((v) => v && !EYES.includes(v) && v !== "w") || "b");
      set(more ? tonesOf(col[n])[below ? "m" : "d"] : LINE); continue;
    }
    const c = baseOf(ch), T = tonesOf(col[c]);
    if (FLAT[ch]) { set(T[FLAT[ch][1]]); continue; }
    if (ch !== c) { set(ch === "B" ? T.h : T.d); continue; }
    if (c === "p") { set(T.m); continue; }
    if (dark && dark[y][x]) { set(T.d); continue; }
    // 同じ材質がどこまで続くか。目・口・ほおは「顔の続き」とみなす
    const same = (a, b) => { const q = at(a, b); return q === c || (q !== null && (EYES + "pw").includes(q) && c !== "w" && (c === "b" || c === "s")); };
    let up = 0, dn = 0, lf = 0, rt = 0;
    while (up < 4 && same(y - up - 1, x)) up++;
    while (dn < 4 && same(y + dn + 1, x)) dn++;
    while (lf < 20 && same(y, x - lf - 1)) lf++;
    while (rt < 20 && same(y, x + rt + 1)) rt++;
    const W = lf + rt + 1, V = up + dn + 1;
    let t = "m";
    if (W + V > 4) {
      if (dn === 0 || (rt === 0 && W > 2) || (dn === 1 && rt < W * 0.45 && V > 4) || (rt === 1 && W > 9)) t = "d";
      else if ((up === 0 && rt > W * 0.3) || (up === 1 && lf > 0 && lf <= W * 0.3 && V > 4) || (lf === 1 && up < 3 && W > 6)) t = "h";
    }
    set(T[t]);
  }
  const src = out.map((r) => [...r]);
  for (let y = 0; y < h + 2; y++) for (let x = 0; x < w + 2; x++) {
    if (src[y][x] || (M[y - 1] && M[y - 1][x - 1] === "_")) continue; // _ = 輪の内側(輪郭を付けない)
    const n = [[1, 0], [0, 1], [0, -1], [-1, 0]].map(([a, b]) => at(y + a - 1, x + b - 1)).find(Boolean);
    if (n) out[y][x] = EYES.includes(n) ? LINE : tonesOf(col[n]).o;
  }
  return out;
}

/* ---- かざり(進化で付く身につける物)。4段階=ステージ2〜5。まん中合わせの半分書き、または "左|右" ---- */
const CENTER = { // 頭のてっぺんにのせる物。lift=頭との重なり(マイナスは浮かせる)
  halo: { lift: -2, art: [["XXX", "Z___", "ZZZ"], ["XXXX", "XX___", "Z____", "ZZZZ"], ["XXXXX", "XX____", "ZX____", "ZZZZZ"], ["Z", "X...Z", "", "XXXXXX", "XX_____", "ZX_____", "ZZZZZZ"]] },
  hat: { lift: 1, art: [["v", "vv", "yyy", "vvvv"], ["v", "vv", "vvv", "yyyy", "vvvvvv"], ["|.yy", "|vyy", "v|vv", "vv|v", "vvv", "vvvv", "yyyy", "vvvvvvv"], ["|..yy", "|.vyy", "|vvv", "vv|vv", "vvv|v", "vvvv", "vvyv", "vvvvv", "yyyyu", "vvvvvvvv", "yVVVVVVVV"]] },
  ribbon: { lift: 1, art: [["rr..", "rrry", "rr.."], ["rrr..", "rPrry", "rrrPy", "rr..."], ["rrrr..", "rrPrry", "rrPPry", "rrrrry", "rrr..."], [".rrrr..", "yrrPrry", "rrPPPry", "rrrPrru", "yrrrrry", ".rrr.yy", "..r.yy."]] },
  flower: { lift: 0, art: [[".ww", "wwy", "wwy", ".ww"], ["..rr", "rrrr", "rryy", "rryy", "rrrr", "l.rr"], ["...ww", "..www", ".wwyy", ".wwyy", "lwwww", "llwwl", ".lll."], ["....ww", "r...www", "rr..wwyy".slice(0, 8), "ryr.wwyy", "rrrlwwww", "lrrllwwl", ".llllll."]] },
  leaf: { lift: 0, art: [["|..ll", "|.lll", "|lll", "l|"], ["|..lll", "|.lllll", "|lllLl", "|lLll", "l|"], ["|...llll", "|.lllllll", "|lllllLll", "|lllLLll", "l|LLll", "l|"], ["ll...|...yll", "lll..|..lllll", "llll.|.lllLll", ".lLll|lllLlll", "..lLl|lLLlll", "...lL|Lll", "....l|l"]] },
};
const HORN = [["c..", "cc.", ".cc"], ["c...", "cc..", "ccC.", ".ccC"], ["yc...", "cc...", "ccC..", ".ccC.", ".cccC"], [".yy...", "ycc...", "ccC...", "ccC...", "cccCC.", ".ccccC", "..yyyy"]]; // 左の1本。右は反転
const WING = [ // 左の1枚。右端が体につく
  ["ww..", "wwWw", ".wwW", "..ww"],
  ["ww....", "www...", "wwWww.", ".wwWww", "..wwWw", "...www"],
  ["www.....", "wwww....", "wwWwww..", "wwwWwww.", ".wwwWwww", "..wwWwww", "...wwWww", "....www."],
  ["yww.......", "ywww......", "wwwwww....", "ywwWwwww..", "wwwwWwwww.", ".ywwwWwwww", "..wwwwWwww", "...ywwwWww", "....wwwwyy", "......yww."],
];
const WAND = [
  [".y.", "yyy", ".n.", ".n.", ".n."],
  ["..y..", "yyyyy", ".yyy.", "..n..", "..n..", "..n.."],
  ["...y...", "...y...", "yyywyyy", ".yyyyy.", ".yy.yy.", "...n...", "...n...", "...n...", "...n..."],
  ["....y....", "...yyy...", "yyywwyyyy", ".yywuuyy.", "..yuuyy..", ".yyy.yyy.", ".y..n..y.", "...yny...", "....n....", "....n....", "....n...."],
];

/* M(記号の格子)に、かざりと額当てを付けた新しい格子を返す。eyes=[[x,y]] / side=横向きか / level 1〜4 */
export function wearEvo(M0, kind, level, { eyes, side }) {
  const P = 13, h0 = M0.length, w0 = M0[0].length, W = w0 + P * 2, H = h0 + P;
  const M = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => (y >= P && x >= P && x < P + w0 ? M0[y - P][x - P] : ".")));
  const body = M.map((r) => r.map((c) => c !== ".")), dark = M.map((r) => r.map(() => false)), worn = M.map((r) => r.map(() => false));
  const ex = eyes.map(([x]) => x + P), ey = eyes.map(([, y]) => y + P);
  const x0 = ex.length ? Math.min(...ex) : P + (w0 >> 1) - 1, x1 = ex.length ? Math.max(...ex) : P + (w0 >> 1), y1 = ex.length ? Math.max(...ey) : P + (h0 >> 1), y0 = ex.length ? Math.min(...ey) : y1;
  const cx = (x0 + x1 + 1) / 2; // 頭のまん中(マスの境目)
  const faceR = ex.length && side ? cx > P + w0 / 2 : false; // 横向きで右を向いているか
  const topAt = (x) => { for (let y = 0; y < H; y++) if (body[y][x]) return y; return y0; };
  const mid = Math.round(cx), top = Math.min(topAt(mid - 1), topAt(mid));
  const put = (y, x, c, behind) => { if (y < 0 || y >= H || x < 0 || x >= W || c === "." || c === undefined || (behind && body[y][x])) return; M[y][x] = c; worn[y][x] = true; };
  const sprite = (rows, yy, xx, { flip, behind } = {}) => rows.forEach((r, y) => [...r].forEach((c, x) => put(yy + y, flip ? xx + r.length - 1 - x : xx + x, c, behind)));
  if (level >= 4 && ex.length) { // 額当て(デンセツ): 目の少し上に金の帯と宝石
    const y = Math.max(top + 1, y0 - 2), reach = side ? 3 : 14;
    let l = mid - 1, r = mid; const ok = (x) => body[y][x] && !"ekREy".includes(M[y][x]);
    while (mid - l < reach && ok(l - 1)) l--; while (r - mid < reach && ok(r + 1)) r++;
    for (let x = l; x <= r; x++) if (body[y][x]) put(y, x, "X");
    [[0, 0], [0, -1], [-1, 0], [-1, -1]].forEach(([a, b]) => put(y + a, mid + b, "u"));
  }
  if (CENTER[kind]) {
    const art = expandArt({ art: CENTER[kind].art[level - 1] });
    sprite(art.map((r) => r.join("")), top - art.length + CENTER[kind].lift, mid - art[0].length / 2);
  } else if (kind === "horns") {
    const a = HORN[level - 1], yy = Math.min(top + 3, y0 - 1); let l = mid - 1, r = mid;
    while (body[yy][l - 1]) l--; while (body[yy][r + 1]) r++;
    if (side) { l = Math.max(l, mid - 3); r = Math.min(r, mid + 2); }
    sprite(a, topAt(l + 1) - a.length + 2, l + 2 - a[0].length); sprite(a, topAt(r - 1) - a.length + 2, r - 1, { flip: true });
  } else if (kind === "wings") {
    const a = WING[level - 1], aw = a[0].length;
    if (side) sprite(a, Math.max(0, topAt(P + (w0 >> 1)) - a.length + 4 + level), faceR ? P + (w0 >> 1) - aw : P + (w0 >> 1), { flip: !faceR });
    else {
      const yy = Math.min(P + h0 - 3, y1 + 4); let l = mid - 1, r = mid;
      while (body[yy][l - 1]) l--; while (body[yy][r + 1]) r++;
      sprite(a, yy - a.length + 3, l + 1 - aw + 1, { behind: true }); sprite(a, yy - a.length + 3, r - 1, { flip: true, behind: true });
    }
  } else if (kind === "scarf") {
    const y = Math.min(P + h0 - 4, y1 + (side ? 3 : 4)); let l = mid - 1, r = mid;
    while (body[y][l - 1]) l--; while (body[y][r + 1]) r++;
    if (side) { l = Math.max(l, mid - 4); r = Math.min(r, mid + 4); }
    for (let x = l; x <= r; x++) { if (body[y][x]) put(y, x, level >= 2 && (x - l) % 4 === 3 ? "c" : "J"); if (body[y + 1][x]) put(y + 1, x, level >= 2 && (x - l) % 4 === 3 ? "C" : "P"); }
    const d = side && faceR ? -1 : 1, sx = d > 0 ? r : l; // なびく向き
    const tail = [["JJ", "JJ", ".P"], ["JJJ.", "PJJJ", "..cc"], ["JJJJ..", "PJJJJJ", "..cJJJ", "....cc"], ["JJJJJ...", "PJJJJJJJ", "..cPJJJJ", "...cPJJJ", ".....XXX"]][level - 1];
    sprite(tail, y, d > 0 ? sx + 1 : sx - tail[0].length, { flip: d < 0 });
    if (level >= 4) [[0, 0], [0, -1], [1, 0], [1, -1]].forEach(([a, b]) => put(y + a, mid + b, "y"));
  } else if (kind === "wand") {
    const a = WAND[level - 1], aw = a[0].length, yy = Math.min(P + h0 - 3, y1 + 5); let l = mid - 1, r = mid;
    while (body[yy][l - 1]) l--; while (body[yy][r + 1]) r++;
    const gx = faceR ? r + 1 - (aw >> 1) + 1 : l - 1 - (aw >> 1);
    sprite(a, yy - a.length + 2, gx, { flip: faceR });
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (body[y][x] && !worn[y][x] && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => worn[y + a] && worn[y + a][x + b])) dark[y][x] = true;
  return { M, dark };
}
