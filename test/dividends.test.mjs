// 受け取った配当(node test/dividends.test.mjs)
import assert from "node:assert/strict";
import { dividendsOf, dividendsByYear, sharesOn, netDividend } from "../src/lib/dividends.js";
import { totalsOf } from "../src/lib/portfolio.js";
import { archiveGraduation, graduatesOf } from "../src/lib/graduation.js";

const div = (id, date, amount) => ({ id, date, amount });
const a = { id: "a", name: "A", code: "1111", status: "hold", shares: 100, avgPrice: 1000, buyDate: "2025-01-01", dividends: [div("1", "2025-06-20", 1000), div("2", "2026-06-20", 1200), div("x", "", 5)] };
const u = { id: "u", name: "U", code: "VOO", status: "hold", shares: 1, avgPrice: 100, buyDate: "2025-01-01", dividends: [div("3", "2026-03-01", 1.5)] };
const q = { a: { close: 1100, currency: "JPY" }, u: { close: 100, currency: "USD" } };
const [j, d] = totalsOf([a, u], q, "2026-12-31").list;
assert.equal(j.dividend, 2200); assert.equal(j.pnl, 10000 + 2200); assert.equal(d.pnl, 1.5);
assert.equal(j.pct, (12200 / j.avgCost) * 100);
assert.deepEqual(dividendsOf(a).map((x) => x.id), ["2", "1"]);
assert.deepEqual(dividendsByYear([a, u]).JPY.map((x) => [x.year, x.amount]), [["2026", 1200], ["2025", 1000]]);

// 卒業→もう一度ウォッチしても、配当は1回だけ数える
const sold = { ...a, status: "sold", soldAt: "2026-07-01", sellPrice: 1100 };
assert.equal(totalsOf([sold], {}, "2026-12-31").list[0].pnl, 12200);
const again = archiveGraduation(sold, { ...sold, status: "watch" });
assert.equal(totalsOf([again], {}, "2026-12-31").list[0].pnl, 12200);
assert.ok(graduatesOf([again]).every((g) => !g.dividends));

// その日の株数
assert.equal(sharesOn(a, "2025-03-31"), 100); assert.equal(sharesOn(a, "2024-03-31"), null);
assert.equal(sharesOn(again, "2026-03-31"), 100); assert.equal(sharesOn(again, "2026-08-01"), null);
const t = { ...a, trades: [{ id: "1", date: "2025-01-01", kind: "buy", shares: 100, price: 1000, initial: true }, { id: "2", date: "2025-05-01", kind: "buy", shares: 200, price: 1000 }] };
assert.equal(sharesOn(t, "2025-03-31"), 100); assert.equal(sharesOn(t, "2025-09-30"), 300);

// 税引き後の目安
assert.equal(netDividend(50, 100, "JPY", "tokutei"), 5000 - 765 - 250);
assert.equal(netDividend(50, 100, "JPY", "nisa"), 5000);
assert.equal(netDividend(1, 100, "USD", "nisa"), 90);
assert.equal(netDividend(1, 100, "USD", "tokutei"), 71.72);
assert.equal(netDividend(0, 100, "JPY", "nisa"), null);
console.log("dividends: ok");
