// この期間の損益(銘柄ごと)と、指数との比較(node test/flows.test.mjs)
import assert from "node:assert/strict";
import { positionsOf, buildHistory, flowBetween, stockFlows, benchmarkMoves } from "../src/lib/portfolio.js";

const near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${m}: ${a} != ${b}`);
const days = Array.from({ length: 40 }, (_, i) => new Date(Date.parse("2026-01-01") + i * 864e5).toISOString().slice(0, 10));
const px = (base, k) => days.map((d, i) => [d, Math.round((base + base * 0.2 * Math.sin(i / 5 + k)) * 100) / 100]);
const stocks = [
  { id: "a", name: "A", code: "1111", status: "hold", shares: 100, avgPrice: 1000 }, // はじめから保有
  { id: "b", name: "B", code: "2222", status: "hold", shares: 50, avgPrice: 2000, buyDate: days[10] }, // 途中で購入
  { id: "c", name: "C", code: "3333", status: "hold", trades: [ // 買い増しと一部売却
    { id: "1", date: "2025-06-01", kind: "buy", shares: 100, price: 500, initial: true }, { id: "2", date: days[8], kind: "buy", shares: 100, price: 600 }, { id: "3", date: days[20], kind: "sell", shares: 80, price: 700 }], shares: 120, avgPrice: 550 },
  { id: "d", name: "D", code: "4444", status: "sold", shares: 10, avgPrice: 3000, buyDate: days[3], soldAt: days[25], sellPrice: 3600 }, // 期間中に買って売り切り
];
const charts = Object.fromEntries([["a", 1000, 0], ["b", 2000, 1], ["c", 600, 2], ["d", 3200, 3]].map(([id, b, k]) => [id, { currency: "JPY", points: px(b, k) }]));
const H = buildHistory(positionsOf(stocks), charts, "JPY");
for (const [i, j] of [[0, 39], [0, 15], [5, 30], [12, 24], [0, 0]]) {
  const f = flowBetween(H.points[i], H.points[j]);
  near(stockFlows(H, H.points[i], H.points[j]).reduce((a, m) => a + m.move, 0), f.dMove, `合計 ${i}-${j}`);
}
const last = stockFlows(H, H.points[0], H.points[39]);
assert.deepEqual(last.filter((m) => m.sold).map((m) => [m.id, m.move]), [["d", 6000]]);

// 指数: 自分の株と同じ動きの指数なら、損益も同じになる(1銘柄を持ち続けたとき)
const solo = buildHistory(positionsOf([stocks[0]]), charts, "JPY");
benchmarkMoves(solo.points, charts.a.points).forEach((v, i) => near(v, flowBetween(solo.points[0], solo.points[i]).dMove, `同じ動き ${i}`));
// まったく動かない指数なら、買い足しても売っても損益は0
benchmarkMoves(H.points, days.map((d) => [d, 100])).forEach((v) => near(v, 0, "動かない指数"));
// 手計算: 0円から始め、10日目に10万円(50株×2000円)を入れて、指数が 100→110
const late = buildHistory(positionsOf([stocks[1]]), charts, "JPY");
const bench = days.map((d, i) => [d, i <= 10 ? 100 : 110]);
near(benchmarkMoves(late.points, bench)[39], 10000, "10万円が10%増");
assert.equal(benchmarkMoves(H.points, null), null);
console.log("flows: ok");
