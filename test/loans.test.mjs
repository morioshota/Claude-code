// 🏦借入(node test/loans.test.mjs)
import assert from "node:assert/strict";
import { newLoan, runLoan, loanState, loansSummary, normLoans, balanceLine, payBars, interestTo, whatIf, SLIDES } from "../src/lib/loans.js";
import { holidaysOf, nextBankDay } from "../src/lib/holidays.js";
import { mergeLoans } from "../src/lib/sync.js";
import { totalAssets } from "../src/lib/assets.js";
const L = (x = {}) => normLoans({ loans: [{ ...newLoan({ id: "a", name: "A", rate: 14.6, pay: 10000, day: 27, bal: 300000, date: "2026-10-01" }), ...x }] }).loans[0], ev = (...e) => e.map((x, i) => ({ id: `e${i}`, ...x })), kinds = (r) => r.steps.map((s) => [s.date, s.kind, s.bal]);
// 日割りの利息: 300,000×14.6%÷365=1日120円。26日で3,120円
let r = runLoan(L(), "2026-10-27"); assert.deepEqual(r.steps[1], { date: "2026-10-27", kind: "pay", amount: 10000, interest: 3120, principal: 6880, bal: 293120 }); assert.equal(r.next, "2026-11-27");
// 借り増しで返済額も増える
r = runLoan(L({ events: ev({ date: "2026-11-10", kind: "borrow", amount: 100000, pay: 15000 }) }), "2026-12-28"); assert.equal(r.steps[4].date, "2026-12-28"); assert.deepEqual([r.steps.length, r.pay, r.steps[3].amount], [5, 15000, 15000]); assert.equal(r.steps[3].bal, 393120 - (15000 - r.steps[3].interest));
// 一括返済で0になり、そのあとの返済は出ない。また借りたら次の返済日から
r = runLoan(L({ events: ev({ date: "2026-11-10", kind: "full" }) }), "2026-12-31"); assert.equal(r.bal, 0); assert.equal(r.next, null); assert.equal(r.steps.at(-1).kind, "full"); assert.equal(r.steps.at(-1).amount, 293120 + r.steps.at(-1).interest);
r = runLoan(L({ events: ev({ date: "2026-11-10", kind: "full" }, { date: "2027-02-01", kind: "borrow", amount: 50000 }) }), "2027-03-01"); assert.deepEqual(kinds(r).slice(-2).map((x) => x.slice(0, 2)), [["2027-02-01", "borrow"], ["2027-03-01", "pay"]]);
// 残高合わせは、同じ日の返済のあと
r = runLoan(L({ events: ev({ date: "2026-10-27", kind: "fix", amount: 293500 }) }), "2026-10-31"); assert.deepEqual(kinds(r).slice(1), [["2026-10-27", "pay", 293120], ["2026-10-27", "fix", 293500]]);
// 返済日を変えても、同じ月に2回返済しない。31=月末
r = runLoan(L({ day: 10, events: ev({ date: "2026-10-15", kind: "terms", day: 31 }) }), "2026-12-01"); assert.deepEqual(r.steps.filter((s) => s.kind === "pay").map((s) => s.date), ["2026-10-13", "2026-11-30"]);
// 予定: 合計=残高＋利息。最後の返済は残りだけ
let s = loanState(L(), "2026-10-01"); const pays = s.plan.filter((p) => p.kind === "pay"); assert.equal(s.end, pays.at(-1).date); assert.equal(pays.at(-1).bal, 0); assert.equal(pays.reduce((a, p) => a + p.amount, 0), 300000 + s.leftInterest); assert.ok(pays.at(-1).amount <= 10000);
// 返済額が利息より少ない → 終わらない(無限に回らない)
s = loanState(L({ pay: 2000 }), "2026-10-01"); assert.equal(s.end, null); assert.deepEqual(s.plan, []);
s = loanState(L({ rate: 0 }), "2026-10-01"); assert.equal(s.left, 30); assert.equal(s.leftInterest, 0);
// まとめ
const two = normLoans({ loans: [L(), L({ id: "b", name: "B", rate: 3, bal: 100000, day: 5 })] }), sum = loansSummary(two, "2026-10-01"); assert.equal(sum.bal, 400000); assert.equal(sum.pay, 20000); assert.equal(sum.next, "2026-10-05"); assert.deepEqual(sum.nextNames, ["B"]);
const line = balanceLine(sum, "2026-10-01"); assert.equal(line[0].bal, 400000); assert.equal(line.at(-1).bal, 0); assert.deepEqual(line[0].bals, [300000, 100000]);
assert.equal(sum.leftInterest, sum.items[0].leftInterest + sum.items[1].leftInterest);
// 銀行の休み(2026・2027年の祝日)。土日・年末年始は次の営業日
assert.deepEqual([...holidaysOf(2026)].sort().map((d) => d.slice(5)).join(), "01-01,01-12,02-11,02-23,03-20,04-29,05-03,05-04,05-05,05-06,07-20,08-11,09-21,09-22,09-23,10-12,11-03,11-23");
assert.deepEqual([...holidaysOf(2027)].sort().map((d) => d.slice(5)).join(), "01-01,01-11,02-11,02-23,03-21,03-22,04-29,05-03,05-04,05-05,07-19,08-11,09-20,09-23,10-11,11-03,11-23");
assert.equal(nextBankDay("2027-01-01"), "2027-01-04"); assert.equal(nextBankDay("2026-12-31"), "2027-01-04"); assert.equal(nextBankDay("2026-12-28"), "2026-12-28");
r = runLoan(L({ day: 1, date: "2026-08-01" }), "2026-09-30"); assert.deepEqual(r.steps.map((s) => s.date), ["2026-08-01", "2026-09-01"]); // 始めた日が休みの返済日でも、その月の返済を足さない
r = runLoan(L({ day: 31, date: "2026-11-30", shift: "none" }), "2027-01-31"); assert.deepEqual(r.steps.slice(1).map((s) => s.date), ["2026-12-31", "2027-01-31"]);
// 残高で返済額が変わる表・次の1回だけ違う額・利息のほうが多い月は利息のぶん
const P = SLIDES["paypay-yutori"].of; assert.deepEqual([3e4, 30001, 1e5, 2e5, 200001, 3e5, 1e6].map(P), [1000, 2000, 2000, 3500, 5000, 5000, 15500]);
r = runLoan(L({ rate: 15, day: 31, bal: 1e6, date: "2026-11-30", shift: "none", slide: "paypay-yutori", events: ev({ date: "2026-12-01", kind: "once", amount: 13000 }) }), "2027-02-28"); assert.deepEqual(r.steps.filter((s) => s.kind === "pay").map((s) => s.amount), [13000, 15500, 15500]);
assert.ok(loanState(L({ rate: 15, bal: 1e6, slide: "paypay-yutori" }), "2026-10-01").end);
// 返した中身: 足すと残高＋利息。空いた月も並ぶ
const bars = payBars(sum, "2026-10-01", "month"); assert.equal(bars.reduce((a, b) => a + b.principal, 0), 400000); assert.equal(bars.reduce((a, b) => a + b.interest, 0), sum.leftInterest); assert.equal(payBars(sum, "2026-10-01", "year").reduce((a, b) => a + b.principal, 0), 400000);
// 選んだ日までの利息の合計: 今日まで=払ったぶん / 先=今日から。最後の日なら これから払う利息 と同じ
{ const z = loansSummary(two, "2026-11-10"); assert.equal(interestTo(z, "2026-11-10", "2026-11-10"), z.interest); assert.equal(interestTo(z, "2026-11-10", "2999-12-31"), z.leftInterest); assert.equal(interestTo(z, "2026-11-10", "2026-11-30"), z.items[0].plan[0].interest); assert.ok(interestTo(z, "2026-11-10", "2026-10-06") < z.interest); }
// 試算: 多く返すと利息と回数が減る。元の計算は変わらない
for (const [h, v] of [["month", 5000], ["once", 100000]]) { const w = whatIf(L(), "2026-10-15", h, v); assert.ok(w.saved > 0 && w.fewer > 0 && w.end < w.before.end, h); assert.equal(w.before.leftInterest, loanState(L(), "2026-10-15").leftInterest); } assert.equal(whatIf(L(), "2026-10-15", "once", 9e9).left, 0);
// 同期: 両方の端末の記録が残る。総資産には関係しない
const B = { loans: [L()] }, m = mergeLoans(B, { loans: [L({ events: ev({ date: "2026-11-10", kind: "prepay", amount: 5000 }) })] }, { loans: [L({ pay: 12000, events: [{ id: "z", date: "2026-11-12", kind: "borrow", amount: 1000 }] })] }).loans[0]; assert.deepEqual([m.pay, m.events.length], [12000, 2]); assert.deepEqual(mergeLoans(B, { loans: [] }, B).loans, []);
assert.ok(!/loan/i.test(totalAssets.toString()));
console.log("loans: ok");
