/* 📚 調査記録の横断検索(2026-12・オーナー要望)
   全銘柄の 生態調査記録(タイトル・本文・差分)・クイックメモ・仮説など・卒業の学び を言葉で探す。
   端末の中だけで探す(通信しない・AIも使わない)。探しても鮮度・Lvは変わらない(不変条件3)。

   表記のゆれは同じものとして扱う: 全角/半角・大文字/小文字・ひらがな/カタカナ。
   空白で区切ると「すべて含む」(同じ1件の中に全部あるもの) */

export const FIND_KINDS = [
  { key: "note", icon: "🔬", label: "調査記録" },
  { key: "log", icon: "📝", label: "メモ" },
  { key: "base", icon: "🧩", label: "仮説・材料" },
  { key: "lesson", icon: "🎓", label: "学び" },
];

const DAKUTEN = /[\u3099\u309a]/;
/* 探すときの形にそろえる(濁点は分けて並べる=半角カナの「ｶﾞ」も「ガ」と同じになる) */
export const normText = (s) => String(s || "").normalize("NFKD").toLowerCase()
  .replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

export const termsOf = (q) => [...new Set(normText(q).split(/\s+/).filter(Boolean))];

/* 「か」で「が」に当たらないよう、当たった直後が濁点なら別の文字とみなす */
const indexFrom = (n, term, from) => {
  let i = n.indexOf(term, from);
  while (i >= 0 && DAKUTEN.test(n[i + term.length] || "")) i = n.indexOf(term, i + 1);
  return i;
};
export const hasTerm = (n, term) => indexFrom(n, term, 0) >= 0;

/* マークダウンの記号を落として読みやすくする(抜き出しの表示用) */
const plain = (s) => String(s || "")
  .replace(/^[ \t]*\|?[ \t]*:?-{2,}[-:| \t]*$/gm, "")
  .replace(/^[ \t]*#{1,6}[ \t]+/gm, "")
  .replace(/\*\*/g, "")
  .replace(/^[ \t]*\|[ \t]*|[ \t]*\|[ \t]*$/gm, "")
  .replace(/[ \t]*\|[ \t]*/g, " / ");

/* 探す対象を1件ずつに分ける。notesById = {銘柄id: 調査記録の配列} */
export function buildEntries(stocks, notesById) {
  const out = [];
  const add = (s, kind, id, label, date, title, text, extra) => {
    const body = plain(text).trim();
    if (!body && !title) return;
    out.push({ key: `${s.id}|${kind}|${id}`, stockId: s.id, kind, label, date: date || "", title: title || "", text: body, n: normText(`${title || ""}\n${body}`), ...extra });
  };
  (stocks || []).forEach((s) => {
    (notesById[s.id] || []).forEach((n, i) => add(s, "note", n.id || i, "調査記録", n.date, n.title,
      [n.diff && `前回との差分: ${n.diff}`, n.body].filter(Boolean).join("\n"), { noteId: n.id, ai: !!n.ai }));
    (s.logs || []).forEach((l, i) => add(s, "log", i, "クイックメモ", l.date, "", l.text));
    [["hypothesis", "マクロ仮説", s.hypothesis], ["bullets", "わざ（強気材料）", (s.bullets || []).join("\n")],
      ["risks", "じゃくてん（リスク）", (s.risks || []).join("\n")], ["triggers", "にげるタイミング", (s.triggers || []).join("\n")]]
      .forEach(([k, label, text]) => add(s, "base", k, label, "", "", text, { sec: k }));
    (s.graduations || []).forEach((g) => add(s, "lesson", g.id, "卒業で学んだこと", g.soldAt, "", g.lesson));
    add(s, "lesson", "now", "卒業で学んだこと", s.soldAt, "", s.lesson);
  });
  return out;
}

/* 探す。返り値は銘柄ごと: [{stockId, entries:[...], date}] 新しい記録がある銘柄から */
export function findEntries(entries, q, kind = "all") {
  const terms = termsOf(q);
  const counts = { all: 0 };
  if (!terms.length) return { terms, groups: [], counts };
  const by = new Map();
  entries.forEach((e) => {
    if (!terms.every((t) => hasTerm(e.n, t))) return;
    counts.all++; counts[e.kind] = (counts[e.kind] || 0) + 1;
    if (kind !== "all" && e.kind !== kind) return;
    if (!by.has(e.stockId)) by.set(e.stockId, []);
    by.get(e.stockId).push(e);
  });
  const groups = [...by].map(([stockId, list]) => {
    list.sort((a, b) => b.date.localeCompare(a.date));
    return { stockId, entries: list, date: list[0].date };
  }).sort((a, b) => b.date.localeCompare(a.date));
  return { terms, groups, counts };
}

/* 元の文章の中で言葉に当たる範囲 [[始まり, 終わり]](重なりはまとめる) */
export function hitRanges(text, terms) {
  const chars = [...String(text || "")];
  let n = "", pos = 0;
  const map = []; // そろえた文章の位置 → 元の文章の [始まり, 終わり]
  chars.forEach((c) => {
    const x = normText(c);
    for (let i = 0; i < x.length; i++) map.push([pos, pos + c.length]);
    n += x; pos += c.length;
  });
  const r = [];
  terms.forEach((t) => {
    for (let i = indexFrom(n, t, 0); i >= 0; i = indexFrom(n, t, i + t.length)) r.push([map[i][0], map[i + t.length - 1][1]]);
  });
  r.sort((a, b) => a[0] - b[0]);
  const out = [];
  r.forEach(([a, b]) => { const l = out[out.length - 1]; if (l && a <= l[1]) l[1] = Math.max(l[1], b); else out.push([a, b]); });
  return out;
}

/* 当たった所に印を付けた断片 [{t, hit}] */
export function markParts(text, terms, from = 0, to = String(text).length, ranges = hitRanges(text, terms)) {
  const parts = [];
  let p = from;
  ranges.forEach(([a, b]) => {
    if (b <= from || a >= to) return;
    if (a > p) parts.push({ t: text.slice(p, a), hit: false });
    parts.push({ t: text.slice(Math.max(a, from), Math.min(b, to)), hit: true });
    p = Math.min(b, to);
  });
  if (p < to) parts.push({ t: text.slice(p, to), hit: false });
  return parts;
}

/* 当たった所の前後を抜き出す。最大 max か所。more=ほかに当たった数 */
export function snippetsOf(text, terms, { max = 2, before = 24, after = 60 } = {}) {
  const ranges = hitRanges(text, terms);
  const wins = [];
  ranges.forEach(([a, b]) => {
    const l = wins[wins.length - 1];
    if (l && a <= l.to) { l.hits++; if (b > l.to) l.to = Math.min(text.length, b); return; }
    wins.push({ from: Math.max(l ? l.to : 0, a - before), to: Math.min(text.length, b + after), hits: 1 });
  });
  const shown = wins.slice(0, max);
  return {
    list: shown.map((w) => ({ parts: markParts(text, terms, w.from, w.to, ranges), head: w.from > 0, tail: w.to < text.length })),
    more: wins.slice(max).reduce((x, w) => x + w.hits, 0),
  };
}
