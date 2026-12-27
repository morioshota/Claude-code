/* 🌳 積立の大樹の育ち方 */
import assert from "node:assert/strict";
import { guardianOf, guardianTalk, guardianFrom, heightOf, GROWTH } from "../src/lib/guardian.js";
import { fundSummary, peakOf } from "../src/lib/funds.js";
assert.equal(guardianOf({ months: 0, money: 1e6 }), null);
for (let v = 1e5; v < 4e7; v += 1e5) assert.ok(heightOf(v) >= heightOf(v - 1e5)); assert.deepEqual([1e6, 3e6, 1e7, 1e9].map((v) => heightOf(v)), [177, 234, 324, 440]);
assert.equal(heightOf(1e5, 59), 218); assert.ok(heightOf(3e6, 59) > 218); // 前の決まりで育った木より低くならない
const g = guardianOf({ months: 59, money: 2306321, regions: ["us", "us", "jp"], moves: 2 });
assert.deepEqual([g.gold, g.fruits, g.regions.length], [2, 7, 2]); assert.ok(g.has.chick && g.has.swing && !g.has.rope && !g.has.house);
assert.deepEqual(g.next.map((x) => [x.key, x.left]), [["rope", "あと1か月"], ["house", "評価額の最高 231万円 / 300万円"]]);
assert.ok(guardianOf({ months: 60, money: 0 }).has.rope); assert.equal(guardianOf({ months: 999, money: 1e9 }).next.length, 0);
const words = [...GROWTH.map((x) => x.text), ...guardianTalk(guardianOf({ months: 200, money: 2e7, regions: ["us", "jp"], moves: 3 }), { funds: 2, since: "2022-02-08" })].join();
assert.doesNotMatch(words, /買い|売り|チャンス|利確|増やす|儲|もうけ|下が|上が/);
assert.ok(guardianTalk(guardianOf({ months: 59, money: 3e6, glow: true })).some((x) => /きらきら/.test(x)));
// 評価額の最高: 上がって下がっても最高のまま・下がっているあいだは光らない・こえたらまた光る。入れたお金のほうが多ければそちら
{ const st = { tx: [{ id: "a", date: "2026-01-05", fund: "m1", kind: "buy", units: 1e6, amount: 1e6, how: "tsumitate" }], plans: [], names: { m1: "S&P500" } };
  const at = (list, d) => { const px = { m1: list }; return { ...fundSummary(st, px, d), ...peakOf(st, px, d), priced: true }; };
  const pts = [["2026-01-05", 10000], ["2026-03-02", 15000], ["2026-06-01", 9000]], up = guardianFrom(at(pts.slice(0, 2), "2026-03-02")), down = guardianFrom(at(pts, "2026-06-01")), next = guardianFrom(at([...pts, ["2026-09-01", 16000]], "2026-09-01"));
  assert.deepEqual([up.money, up.glow, up.has.swing], [1.5e6, true, true]); assert.deepEqual([down.money, down.glow, down.height, down.has.swing], [1.5e6, false, up.height, true]); assert.deepEqual([next.money, next.glow], [1.6e6, true]); assert.ok(next.height > up.height);
  assert.equal(at(pts, "2026-06-01").peakDate, "2026-03-02"); assert.equal(guardianFrom(at([["2026-01-05", 10000], ["2026-03-02", 8000]], "2026-03-02")).money, 1e6); assert.equal(guardianFrom({ ...at(pts.slice(0, 2), "2026-03-02"), priced: false }).glow, false); }
console.log("ok 大樹");
