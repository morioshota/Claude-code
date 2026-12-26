// 牧場の札が重ならず、画面からはみ出さない(node test/callouts.test.mjs)
import assert from "node:assert/strict";
import { drawCallouts } from "../src/components/ranchCinema.js";
const ctx = new Proxy({ measureText: (t) => ({ width: t.length * 11 }) }, { get: (o, k) => (k in o ? o[k] : () => {}), set: () => true });
let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
for (let n = 0; n < 300; n++) {
  const items = Array.from({ length: 3 + (n % 16) }, (_, i) => ({ x: rnd() * 380, y: 30 + rnd() * 520, title: "あ".repeat(2 + (i % 8)), sub: "ST5 デンセツ" }));
  for (const compact of [false, true]) {
    const p = drawCallouts(ctx, items, 380, 560, { compact });
    assert.ok(p.length > 0);
    p.forEach((a, i) => {
      assert.ok(a.x >= 0 && a.y >= 0 && a.y + a.h <= 560, "はみ出し");
      p.slice(i + 1).forEach((b) => assert.ok(!(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h), "重なり"));
    });
  }
}
console.log("callouts: ok");
