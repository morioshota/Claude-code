/* 🌳 積立: CSV・毎月の設定・リバランス・集計・ファンド名の照合・同期の合わせ方 */
import assert from "node:assert/strict";
import * as F from "../src/lib/funds.js";
import { findFund, searchFunds, thinPoints } from "../api/fund.js";
import { mergeFunds } from "../src/lib/sync.js";
let n = 0; const t = (name, f) => { f(); n++; console.log("✓", name); };
const HEAD = `"約定日","受渡日","ファンド名","分配金","口座","取引","買付方法","数量［口］","単価","経費","為替レート","受付金額[現地通貨]","受渡金額/(ポイント利用)[円]","決済通貨"`;
const row = (d, name, kind, how, units, price, amt) => `"${d}","${d}","${name}","再投資型","NISA","${kind}","${how}","${units}","${price}","0","-","-","${amt}","円"`;
const SP = "ｅＭＡＸＩＳ　Ｓｌｉｍ　米国株式（Ｓ＆Ｐ５００）", VTI = "楽天・全米株式インデックス・ファンド(楽天・VTI)";
const idOf = (x) => { const f = findFund(x); return f && f.id; };
const flat = (nav, from = "2024-01-01", days = 900) => Array.from({ length: days }, (_, i) => [new Date(Date.parse(from) + i * 864e5).toISOString().slice(0, 10), nav]);

t("ファンド名: 全角・愛称つきでも見つかる。似た名前と取り違えない", () => {
  assert.equal(idOf(SP), "m253266"); assert.equal(idOf(VTI), "r100033");
  assert.equal(idOf("eMAXIS Slim 全世界株式(オール・カントリー)"), "m253425"); assert.notEqual(idOf("eMAXIS Slim 全世界株式(除く日本)"), "m253425");
  assert.equal(idOf("eMAXIS Slim 国内株式(TOPIX)"), "m252634"); assert.equal(idOf("eMAXIS Slim 新興国株式インデックス"), "m252878");
  assert.equal(idOf("どこにもないファンド"), null); assert.equal(searchFunds("オルカン")[0].id, "m253425");
});
const csv = [HEAD, row("2024/1/9", VTI, "買付", "積立", "10,000", "20,000", "20,000"), row("2024/2/8", VTI, "買付", "積立", "10,000", "20,000", "19,500(500)"),
  row("2024/3/8", VTI, "解約", "-", "10,000", "30,000", "30,000"), row("2024/3/8", SP, "買付", "スポット", "10,000", "30,000", "30,000"),
  row("2024/3/11", SP, "買付", "積立", "10,000", "30,000", "30,000"), row("2024/3/11", VTI, "分配金", "-", "0", "0", "0")].join("\r\n");
const parsed = F.readFundCsv(csv), one = F.importRows(null, parsed.rows, idOf);
t("CSV: ポイント利用・解約・積立/スポットを読む。Shift_JISも読む。別のCSVは断る", () => {
  assert.equal(parsed.rows.length, 5); assert.equal(parsed.rows[1].amount, 20000); assert.equal(parsed.rows[2].kind, "sell"); assert.equal(parsed.rows[4].how, "tsumitate");
  assert.deepEqual(parsed.skipped, { "「分配金」の行": 1 });
  assert.equal(F.decodeCsv(new Uint8Array([0x96, 0xf1, 0x92, 0xe8, 0x93, 0xfa])), "約定日");
  assert.throws(() => F.readFundCsv("a,b\n1,2"), /見出しが見つかりません/);
});
t("リバランスしても「入れたお金」は増えない。確定した損益は移動平均", () => {
  const s = F.fundSummary({ ...one.next, plans: [] }, { r100033: flat(30000), m253266: flat(30000) }, "2024-03-31");
  assert.equal(s.invested, 70000); // 20,000×2 ＋ 新しく入れた30,000
  assert.equal(s.realized, 10000); assert.equal(s.value, 90000); assert.equal(s.cost, 80000); assert.equal(s.gain, 20000);
  assert.equal(s.months, 3);
});
t("同じCSVを読み直しても増えない。毎月の設定を作り、金額の変更も見つける", () => {
  const again = F.importRows(one.next, parsed.rows, idOf); assert.equal(again.added, 0); assert.deepEqual(again.next, one.next);
  assert.deepEqual(one.next.plans.map((p) => [p.fund, p.amount, p.day, p.from, p.to]), [["r100033", 20000, 8, "2024-02", ""], ["m253266", 30000, 11, "2024-03", ""]]);
  const more = F.readFundCsv([HEAD, row("2024/4/9", SP, "買付", "積立", "15,000", "30,000", "45,000"), row("2024/5/9", SP, "買付", "積立", "15,000", "30,000", "45,000")].join("\n"));
  const p = F.importRows(one.next, more.rows, idOf).next.plans;
  assert.deepEqual(p.map((x) => [x.fund, x.amount, x.from, x.to]), [["r100033", 20000, "2024-02", "2024-02"], ["m253266", 30000, "2024-03", "2024-04"], ["m253266", 45000, "2024-05", ""]]);
});
t("毎月の積立は設定から計算し、CSVのある期間は二重に数えない。額の変更・停止もできる", () => {
  let s = { ...one.next, plans: one.next.plans.filter((p) => p.fund === "m253266") }; const px = { r100033: flat(30000), m253266: flat(30000) };
  const est = (x, d) => F.estimateTx(F.normFunds(x), px, d).map((e) => [e.date, e.amount]);
  assert.deepEqual(est(s, "2024-05-10"), [["2024-04-11", 30000]]);
  s = F.changePlan(s, s.plans[0].id, 50000, "2024-05"); assert.deepEqual(est(s, "2024-06-30"), [["2024-04-11", 30000], ["2024-05-11", 50000], ["2024-06-11", 50000]]);
  s = F.endPlan(s, s.plans.find((p) => !p.to).id, "2024-05"); assert.equal(est(s, "2024-08-30").length, 2);
  assert.equal(F.estimateTx(F.normFunds({ plans: [{ id: "p", fund: "f", amount: 100, day: 31, from: "2024-02", to: "" }] }), { f: flat(100) }, "2024-02-29")[0].date, "2024-02-29");
});
t("手で始める: 今の口数・平均取得価額と入れたお金。口数を合わせても入れたお金は変わらない", () => {
  let s = F.addTx(F.emptyFunds(), [{ date: "2024-03-01", fund: "m253266", kind: "set", units: 420000, avg: 27000, cash: 1000000 }], { m253266: "S&P" }); const px = { m253266: flat(44000) };
  let x = F.fundSummary(s, px, "2024-03-31"); assert.equal(Math.round(x.cost), 1134000); assert.equal(x.invested, 1000000); assert.equal(x.value, 1848000);
  s = F.addTx(s, [{ date: "2024-04-01", fund: "m253266", kind: "set", units: 430000 }]); x = F.fundSummary(s, px, "2024-04-30"); assert.equal(x.invested, 1000000); assert.equal(x.items[0].units, 430000);
  s = F.addTx(s, F.rebalanceTx({ date: "2024-04-10", sell: "m253266", buy: "m253425", amount: 440000 }, { ...px, m253425: flat(22000) })); x = F.fundSummary(s, { ...px, m253425: flat(22000) }, "2024-04-30");
  assert.equal(x.invested, 1000000); assert.deepEqual(x.items.map((i) => i.units), [330000, 200000]);
});
t("記録がはじめまで届いていない・値段が取れないファンドは知らせる", () => {
  const s = { tx: [{ id: "1", date: "2024-01-05", fund: "x:昔のファンド", kind: "buy", units: 10000, amount: 10000 }, { id: "2", date: "2024-02-05", fund: "x:昔のファンド", kind: "sell", units: 30000, amount: 36000 }, { id: "3", date: "2024-03-05", fund: "x:別", kind: "buy", units: 10000, amount: 5000 }] };
  const x = F.fundSummary(s, {}, "2024-04-01"); assert.deepEqual(x.short, ["x:昔のファンド"]); assert.equal(x.realized, 2000); assert.deepEqual(x.noPrice, ["x:別"]); assert.equal(x.value, 5000);
});
t("推移と、その日の増減(その日に買ったぶんは入れない)", () => {
  const px = { f: [["2024-01-04", 10000], ["2024-01-05", 11000], ["2024-01-09", 12000]] }, s = { tx: [{ id: "1", date: "2024-01-04", fund: "f", kind: "buy", units: 10000, amount: 10000 }, { id: "2", date: "2024-01-09", fund: "f", kind: "buy", units: 10000, amount: 12000 }] };
  assert.deepEqual(F.fundHistory(s, px, "2024-01-31").map((p) => [p.value, p.invested]), [[10000, 10000], [11000, 10000], [24000, 22000]]); { const h = F.fundHistory(s, px, "2024-01-31").pop(), n = F.fundSummary(s, px, "2024-01-31"); assert.equal(h.cost, n.cost); } assert.equal(F.fundSummary(s, px, "2024-01-31").dayPnl, 1000);
  assert.equal(thinPoints("x\n基準日,a\n2024/01/04,10000,1\n2024/01/05,10100").length, 2);
});
t("同期: 2台で足した取引はどちらも残り、消したものは消える。並びが違っても同じとみなす", () => {
  const B = F.addTx(F.emptyFunds(), [{ id: "a", date: "2024-01-01", fund: "f", kind: "buy", units: 1, amount: 1 }]);
  const L = F.addTx(B, [{ id: "l", date: "2024-01-03", fund: "f", kind: "buy", units: 1, amount: 1 }]), R = F.removeTx(F.addTx(B, [{ id: "r", date: "2024-01-02", fund: "f", kind: "buy", units: 1, amount: 1 }]), "a");
  assert.deepEqual(mergeFunds(B, L, R).tx.map((x) => x.id), ["r", "l"]); assert.deepEqual(mergeFunds(B, L, R), mergeFunds(B, R, L));
});
t("CSVを保存した日に、まだ約定していない積立は、値段が決まったら1回だけ足す", () => {
  const wk = (from, n) => flat(30000, from, n).filter(([d]) => ![0, 6].includes(new Date(d).getUTCDay())), TP = "eMAXIS Slim 国内株式(TOPIX)", ids = { [F.nfkc(SP)]: "sp", [TP]: "tp" };
  // 実際の例: TOPIXは12/25(金)に約定、S&P500は12/28(月)に約定の予定
  const a = F.importRows(null, F.readFundCsv([HEAD, row("2026/11/25", TP, "買付", "積立", "10,000", "30,000", "30,000"), row("2026/11/26", SP, "買付", "積立", "3,333", "30,000", "10,000"), row("2026/12/25", TP, "買付", "積立", "10,000", "30,000", "30,000")].join("\n")).rows, (x) => ids[x]).next;
  const est = (s, end, n = 60) => { const px = { sp: wk("2026-11-02", n).filter(([d]) => d <= end), tp: wk("2026-11-02", n).filter(([d]) => d <= end) }; return F.estimateTx(s, px, end).map((e) => [e.date, e.fund, e.amount]); };
  assert.deepEqual(est(a, "2026-12-27"), []); assert.deepEqual(est(a, "2026-12-28"), [["2026-12-28", "sp", 10000]]);
  // 積立日(26日)がCSVの最後の日と同じでも、まだなら落とさない(4/25が日曜 → TOPIXは4/26、S&P500は4/27)
  const b = F.importRows(null, F.readFundCsv([HEAD, row("2027/3/25", TP, "買付", "積立", "10,000", "30,000", "30,000"), row("2027/3/26", SP, "買付", "積立", "3,333", "30,000", "10,000"), row("2027/4/26", TP, "買付", "積立", "10,000", "30,000", "30,000")].join("\n")).rows, (x) => ids[x]).next;
  assert.deepEqual(b.plans.map((p) => [p.fund, p.day]).sort(), [["sp", 26], ["tp", 25]]);
  assert.deepEqual(est(b, "2027-04-27", 200), [["2027-04-27", "sp", 10000]]);
});
t("分け方", () => {
  assert.deepEqual(["eMAXIS Slim 米国株式(S&P500)", "eMAXIS Slim 全世界株式(オール・カントリー)", "eMAXIS Slim 国内株式(TOPIX)", "eMAXIS Slim 新興国株式インデックス", "eMAXIS Slim 先進国株式インデックス(除く日本)", "楽天・全米株式インデックス・ファンド"].map(F.regionOfName), ["us", "world", "jp", "em", "dev", "us"]);
 
});
console.log(`${n}件 OK`);
