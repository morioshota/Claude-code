// 調査記録の横断検索(node test/find.test.mjs)
import assert from "node:assert/strict";
import { buildEntries, findEntries, snippetsOf, hitRanges, termsOf } from "../src/lib/find.js";

const stocks = [
  { id: "a", name: "A", logs: [{ date: "2026-03-01", text: "ガイダンスは据え置き" }], hypothesis: "円安が追い風", bullets: ["受注残が過去最高"], risks: [], triggers: [] },
  { id: "b", name: "B", logs: [], graduations: [{ id: "g1", soldAt: "2026-05-01", lesson: "受注残だけで判断しない" }] },
];
const notes = { a: [{ id: "n1", date: "2026-02-01", title: "3Q決算", body: "# 見出し\n| 項目 | 値 |\n|---|---|\n| 受注残 | **1,200億円** |\nＡＩ需要とﾃﾞｰﾀｾﾝﾀｰ" }] };
const E = buildEntries(stocks, notes);
const ids = (q, k) => findEntries(E, q, k).groups.flatMap((g) => g.entries.map((e) => e.key));
assert.deepEqual(ids("受注残"), ["b|lesson|g1", "a|note|n1", "a|base|bullets"]); // 新しい順・種類をまたぐ
assert.deepEqual(ids("受注残", "note"), ["a|note|n1"]);
assert.equal(findEntries(E, "受注残").counts.all, 3);
assert.deepEqual(ids("ai"), ["a|note|n1"]);            // 全角・大文字
assert.deepEqual(ids("でーたせんたー"), ["a|note|n1"]); // 半角カナ・ひらがな
assert.deepEqual(ids("受注残　1,200"), ["a|note|n1"]); // 全角の空白で「すべて含む」
assert.deepEqual(ids("カイダンス"), []);               // 濁点ちがいは別の言葉
assert.deepEqual(ids("ガイダンス"), ["a|log|0"]);
assert.deepEqual(ids("  "), []);
// 印の位置は元の文章に合う
const txt = "前ﾃﾞｰﾀ後";
assert.deepEqual(hitRanges(txt, termsOf("データ")).map(([x, y]) => txt.slice(x, y)), ["ﾃﾞｰﾀ"]);
const long = "あ".repeat(100) + "円安" + "い".repeat(200) + "円安" + "う".repeat(200) + "円安";
const sn = snippetsOf(long, termsOf("円安"));
assert.equal(sn.list.length, 2); assert.equal(sn.more, 1);
assert.ok(sn.list[0].head && sn.list[0].tail && sn.list[0].parts.some((p) => p.hit && p.t === "円安"));
assert.ok(!E.find((e) => e.noteId === "n1").text.includes("---"));
console.log("find: ok");
