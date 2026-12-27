/* 🌳 積立の大樹の育ち方 */
import assert from "node:assert/strict";
import { guardianOf, guardianTalk, heightOf, GROWTH } from "../src/lib/guardian.js";
assert.equal(guardianOf({ months: 0, money: 1e6 }), null);
for (let m = 1; m < 240; m++) assert.ok(heightOf(m) >= heightOf(m - 1)); assert.ok(heightOf(59) > heightOf(12) * 1.7);
const g = guardianOf({ months: 59, money: 2306321, regions: ["us", "us", "jp"], moves: 2 });
assert.deepEqual([g.gold, g.fruits, g.regions.length], [2, 7, 2]); assert.ok(g.has.chick && g.has.swing && !g.has.rope && !g.has.house);
assert.deepEqual(g.next.map((x) => [x.key, x.left]), [["rope", "あと1か月"], ["house", "入れたお金 231万円 / 300万円"]]);
assert.ok(guardianOf({ months: 60, money: 0 }).has.rope); assert.equal(guardianOf({ months: 999, money: 1e9 }).next.length, 0);
const words = [...GROWTH.map((x) => x.text), ...guardianTalk(guardianOf({ months: 200, money: 2e7, regions: ["us", "jp"], moves: 3 }), { funds: 2, since: "2022-02-08" })].join();
assert.doesNotMatch(words, /買い|売り|チャンス|利確|増やす|儲|もうけ|下が|上が/);
console.log("ok 大樹");
