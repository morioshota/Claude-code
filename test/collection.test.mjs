/* 📖 コレクション図鑑の集計 */
import assert from "node:assert/strict";
import { collectionOf } from "../src/lib/collection.js";
import { settleReborn } from "../src/lib/reborn.js";
const st = (x) => ({ id: x.id || "a", code: "1301", type: "build", status: "hold", logs: [], noteCount: 0, ...x });
const keys = (m) => [...m.keys()].sort();

let c = collectionOf([]);
assert.deepEqual([c.got, c.total], [0, 66 + 10 + 21 + 5]);
c = collectionOf([st({ evoPattern: "hat" })]); // ルーキー: まだ かざり も演出も無い
assert.deepEqual([c.species.size, c.kinds.size, c.fx.size, c.ur.size], [1, 0, 0, 0]);
c = collectionOf([st({ noteCount: 3, evoPattern: "crest", status: "sold", evoFx: "niji", evoFxBest: "ultra", evoFxLog: [{ stage: 2, kind: "sakura" }, { stage: 3, kind: "niji" }] })]);
assert.deepEqual(keys(c.kinds), ["hat"]); // 古い名前も読み替える・卒業生も数える
assert.deepEqual(keys(c.fx), ["niji", "sakura"]);
c = collectionOf([st({ noteCount: 9 })]); assert.equal(c.ur.size, 1); assert.deepEqual(keys(c.fx), ["kirari"]);
// 転生で手放した かざり・とくべつキャラ も残る
let s = settleReborn(st({ noteCount: 3, evoPattern: "hat", rebornOffer: { special: "x" } }), true);
assert.deepEqual(s.pastEvo, ["hat"]);
c = collectionOf([s]); assert.deepEqual([keys(c.kinds), keys(c.special)], [["hat"], ["x"]]);
s = settleReborn({ ...s, rebornOffer: { evoPattern: "leaf" } }, true);
c = collectionOf([s]); assert.deepEqual([keys(c.kinds), keys(c.special)], [["hat", "leaf"], ["x"]]);
assert.equal(settleReborn(st({ noteCount: 3, evoPattern: "hat", rebornOffer: { evoPattern: "leaf" } }), false).pastEvo, undefined); // このままにした
console.log("ok コレクション");
