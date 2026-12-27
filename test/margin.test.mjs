// ⚖️信用取引(node test/margin.test.mjs): 建玉は総資産に入れず損益だけ・切り替えても損益と％は同じ・返済・推移
import assert from "node:assert/strict";
import { toMargin, closeLot, reopenLot, marginRealizedOf, addMonths, dueLots, interestOf, lotPnl, openLots } from "../src/lib/margin.js";
import { pnlOf, holdingOf, stopLossStateOf } from "../src/lib/holdings.js";
import { summarize, positionsOf, buildHistory, flowBetween, stockFlows, totalsOf } from "../src/lib/portfolio.js";
import { totalAssets } from "../src/lib/assets.js";
import { dayPnlOf } from "../src/lib/daily.js";
import { archiveGraduation, graduatesOf } from "../src/lib/graduation.js";
const q = { close: 1050, prevClose: 1030, currency: "JPY", date: "2026-12-24", time: "15:00" };
const spot = { id: "a", name: "A", code: "1111", status: "hold", shares: 1000, avgPrice: 1000, buyDate: "2026-06-01" }, mar = toMargin(spot);
// 切り替え: 100万円→105万円の株は、総資産に+5万円だけ
assert.deepEqual([mar.shares, mar.avgPrice, mar.margin.length, mar.margin[0].date], [undefined, undefined, 1, "2026-06-01"]);
const a = pnlOf(spot, q), b = pnlOf(mar, q);
assert.deepEqual([a.value, a.cost, a.pnl], [1050000, 1000000, 50000]); assert.deepEqual([b.value, b.cost, b.pnl, b.margin.build], [50000, 0, 50000, 1000000]); assert.equal(a.pct, b.pct);
assert.equal(dayPnlOf(spot, q).pnl, dayPnlOf(mar, q).pnl); assert.equal(dayPnlOf(spot, q).pct, dayPnlOf(mar, q).pct);
const T = (s) => totalAssets({ stocks: [s, { ...spot, id: "z" }], quotes: { a: q, z: q }, fund: null, rate: null });
assert.equal(T(mar).value, 1050000 + 50000); assert.equal(T(mar).pnl, T(spot).pnl); assert.equal(T(mar).pct, T(spot).pct); assert.equal(T(mar).stock.build, 1000000);
assert.equal(stopLossStateOf(mar, { ...q, close: 900 }), "over");
// 同じ銘柄に現物と信用の両方
const both = { ...spot, margin: [{ id: "m", date: "2026-07-01", side: "long", shares: 1000, price: 1100 }] }, p = pnlOf(both, q);
assert.deepEqual([p.value, p.cost, p.pnl, p.base], [1050000 - 50000, 1000000, 0, 2100000]); assert.equal(holdingOf(both).avg, 1050);
const c = summarize([both], { a: q }).list[0]; assert.deepEqual([c.value, c.build, c.mPnl, c.n], [1000000, 1100000, -50000, 1]);
// 売り建て(将来用の計算)
assert.equal(lotPnl({ side: "short", shares: 100, price: 1000 }, 900), 10000);
// 一部だけ返済 → 残りと返済ずみに分かれる。取り消すと元どおり
const part = closeLot(mar.margin, mar.margin[0].id, { date: "2026-09-01", price: 1200, shares: 400, cost: 3000 });
assert.deepEqual(part.map((l) => [l.shares, !!l.closeDate]), [[600, false], [400, true]]);
const s2 = { ...mar, margin: part }; assert.equal(marginRealizedOf(s2), 200 * 400 - 3000); assert.equal(pnlOf(s2, q).pnl, 30000);
assert.deepEqual(reopenLot(part, part[1].id), mar.margin);
// 📒売買の記録つきの保有: 買いごとに建玉、一部売却は古い順に返済
const tr = toMargin({ ...spot, trades: [{ id: "1", date: "2026-01-01", kind: "buy", shares: 100, price: 1000 }, { id: "2", date: "2026-02-01", kind: "buy", shares: 100, price: 1100 }, { id: "3", date: "2026-03-01", kind: "sell", shares: 150, price: 1200 }] });
assert.deepEqual(openLots(tr).map((l) => [l.shares, l.price]), [[50, 1100]]); assert.equal(marginRealizedOf(tr), 200 * 100 + 100 * 50);
// 推移: 切り替えても 含み損益・この期間の損益 は同じ。評価額は建玉のぶん少ない。足し算も合う
const pts = [["2026-05-20", 990], ["2026-06-01", 1000], ["2026-08-01", 1100], ["2026-09-01", 1200], ["2026-12-24", 1050]], H = (s) => buildHistory(positionsOf([s]), { a: { currency: "JPY", points: pts } }, "JPY", "2026-06-01");
const h1 = H(spot), h2 = H(mar); h1.points.forEach((x, i) => { const y = h2.points[i]; assert.equal(x.pnl, y.pnl); assert.equal(y.value, y.pnl); assert.equal(y.base, x.cost); assert.equal(y.cost, 0); });
const h3 = H(s2), f = flowBetween(h3.points[0], h3.points.at(-1)); assert.equal(f.dRealized, 77000); assert.equal(f.dMove, 107000); assert.equal(f.dValue, f.dCost + f.dPnl); assert.equal(stockFlows(h3, h3.points[0], h3.points.at(-1))[0].move, 107000); assert.equal(h3.points.at(-1).items.length, 1);
// 始めてからの損益・卒業・もう一度ウォッチ。二重に数えない
const tot = (s) => totalsOf([s], { a: q }, "2026-12-24"); assert.deepEqual([tot(s2).list[0].realized, tot(s2).list[0].unreal], [77000, 30000]);
const doneLots = closeLot(part, part[0].id, { date: "2026-10-01", price: 1100 }), sold = { ...mar, margin: doneLots, status: "sold", soldAt: "2026-10-01" };
assert.equal(tot(sold).list[0].realized, 137000); assert.deepEqual(tot(sold).missingSale, []);
const again = archiveGraduation(sold, { ...sold, status: "watch" }); assert.equal(again.margin, undefined); assert.equal(tot(again).list[0].realized, 137000); assert.equal(graduatesOf([again])[0].margin.length, 2);
// 期限と金利の目安
assert.equal(addMonths("2026-08-31", 6), "2027-02-28"); assert.equal(Math.round(interestOf({ date: "2026-01-01", shares: 1000, price: 1000, rate: 3.65 }, "2026-01-10")), 1000);
const due = { ...mar, margin: [{ ...mar.margin[0], due: "2027-01-10" }] }; assert.deepEqual(dueLots([due], "2026-12-27").map((x) => x.days), [14]); assert.equal(dueLots([due], "2026-11-01").length, 0); assert.equal(dueLots([sold], "2026-12-27").length, 0);
console.log("margin: ok");
