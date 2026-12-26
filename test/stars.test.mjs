/* デンセツの★ と、絵の決まり(ST4とST5が同じ絵にならない・目を閉じても大きさが同じ・種族の格子が正しい) */
import assert from "node:assert/strict";
import { starsOfLevel, nextStarIn } from "../src/lib/stock.js";
import { SPECIES_POOL } from "../src/data/species.js";
import { EVO_KIND_KEYS } from "../src/data/evolution.js";
import { buildPixels, buildSpeciesPixels } from "../src/lib/sprites.js";
assert.deepEqual([1, 25, 26, 35, 36, 45, 46, 126].map(starsOfLevel), [0, 0, 0, 0, 1, 1, 2, 10]);
assert.deepEqual([26, 35, 36].map(nextStarIn), [10, 1, 10]);
let n = 0;
Object.entries(SPECIES_POOL).forEach(([type, pool]) => { assert.equal(pool.length, 6); pool.forEach((sp, i) => {
  sp.px.forEach((r) => assert.ok(r.length === 12 && /^[.bsaowyencgr]+$/.test(r), `${sp.name}: ${r}`));
  const at = (no, k) => JSON.stringify(buildSpeciesPixels(type, i, { stageNo: no, evoKind: k }).grid);
  const k = EVO_KIND_KEYS[n++ % EVO_KIND_KEYS.length], set = [2, 3, 4, 5].map((no) => at(no, k));
  assert.equal(new Set(set).size, 4, `${sp.name} ${k}: 段階ごとに姿が変わる`);
}); });
["1721", "7013", "RKLB"].forEach((code) => EVO_KIND_KEYS.forEach((evoPattern) => {
  const s = { code, name: code, type: "tech", logs: [], noteCount: 9, evoPattern };
  const a = buildPixels(s, false, { noAura: true }), b = buildPixels(s, false, { closed: true, noAura: true });
  assert.deepEqual([a.w, a.h], [b.w, b.h]); assert.notDeepEqual(a.grid, b.grid);
}));
console.log("ok stars / sprites");
