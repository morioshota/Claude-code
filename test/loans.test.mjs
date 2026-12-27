// 🏦借入(node test/loans.test.mjs)
import assert from "node:assert/strict";
import { newLoan, runLoan, loanState, loansSummary, normLoans, balanceLine } from "../src/lib/loans.js";
import { mergeLoans } from "../src/lib/sync.js";
import { totalAssets } from "../src/lib/assets.js";
const L = (x = {}) => normLoans({ loans: [{ ...newLoan({ id: "a", name: "A", rate: 14.6, pay: 10000, day: 27, bal: 300000, date: "2026-10-01" }), ...x }] }).loans[0], ev = (...e) => e.map((x, i) => ({ id: `e${i}`, ...x })), kinds = (r) => r.steps.map((s) => [s.date, s.kind, s.bal]);
// 日割りの利息: 300,000×14.6%÷365=1日120円。26日で3,120円
let r = runLoan(L(), "2026-10-27"); assert.deepEqual(r.steps[1], { date: "2026-10-27", kind: "pay", amount: 10000, interest: 3120, principal: 6880, bal: 293120 }); assert.equal(r.next, "2026-11-27");
// 借り増しで返済額も増える
r = runLoan(L({ events: ev({ date: "2026-11-10", kind: "borrow", amount: 100000, pay: 15000 }) }), "2026-12-27"); assert.deepEqual([r.steps.length, r.pay, r.steps[3].amount], [5, 15000, 15000]); assert.equal(r.steps[3].bal, 393120 - (15000 - r.steps[3].interest));
// 一括返済で0になり、そのあとの返済は出ない。また借りたら次の返済日から
r = runLoan(L({ events: ev({ date: "2026-11-10", kind: "full" }) }), "2026-12-31"); assert.equal(r.bal, 0); assert.equal(r.next, null); assert.equal(r.steps.at(-1).kind, "full"); assert.equal(r.steps.at(-1).amount, 293120 + r.steps.at(-1).interest);
r = runLoan(L({ events: ev({ date: "2026-11-10", kind: "full" }, { date: "2027-02-01", kind: "borrow", amount: 50000 }) }), "2027-03-01"); assert.deepEqual(kinds(r).slice(-2).map((x) => x.slice(0, 2)), [["2027-02-01", "borrow"], ["2027-02-27", "pay"]]);
// 残高合わせは、同じ日の返済のあと
r = runLoan(L({ events: ev({ date: "2026-10-27", kind: "fix", amount: 293500 }) }), "2026-10-31"); assert.deepEqual(kinds(r).slice(1), [["2026-10-27", "pay", 293120], ["2026-10-27", "fix", 293500]]);
// 返済日を変えても、同じ月に2回返済しない。31=月末
r = runLoan(L({ day: 10, events: ev({ date: "2026-10-15", kind: "terms", day: 31 }) }), "2026-12-01"); assert.deepEqual(r.steps.filter((s) => s.kind === "pay").map((s) => s.date), ["2026-10-10", "2026-11-30"]);
// 予定: 合計=残高＋利息。最後の返済は残りだけ
let s = loanState(L(), "2026-10-01"); const pays = s.plan.filter((p) => p.kind === "pay"); assert.equal(s.end, pays.at(-1).date); assert.equal(pays.at(-1).bal, 0); assert.equal(pays.reduce((a, p) => a + p.amount, 0), 300000 + s.leftInterest); assert.ok(pays.at(-1).amount <= 10000);
// 返済額が利息より少ない → 終わらない(無限に回らない)
s = loanState(L({ pay: 2000 }), "2026-10-01"); assert.equal(s.end, null); assert.deepEqual(s.plan, []);
s = loanState(L({ rate: 0 }), "2026-10-01"); assert.equal(s.left, 30); assert.equal(s.leftInterest, 0);
// まとめ
const two = normLoans({ loans: [L(), L({ id: "b", name: "B", rate: 3, bal: 100000, day: 5 })] }), sum = loansSummary(two, "2026-10-01"); assert.equal(sum.bal, 400000); assert.equal(sum.pay, 20000); assert.equal(sum.next, "2026-10-05"); assert.deepEqual(sum.nextNames, ["B"]);
const line = balanceLine(sum, "2026-10-01"); assert.equal(line[0].bal, 400000); assert.equal(line.at(-1).bal, 0);
// 同期: 両方の端末の記録が残る。総資産には関係しない
const B = { loans: [L()] }, m = mergeLoans(B, { loans: [L({ events: ev({ date: "2026-11-10", kind: "prepay", amount: 5000 }) })] }, { loans: [L({ pay: 12000, events: [{ id: "z", date: "2026-11-12", kind: "borrow", amount: 1000 }] })] }).loans[0]; assert.deepEqual([m.pay, m.events.length], [12000, 2]); assert.deepEqual(mergeLoans(B, { loans: [] }, B).loans, []);
assert.ok(!/loan/i.test(totalAssets.toString()));
console.log("loans: ok");
