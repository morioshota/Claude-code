/* 🎯今日のおねがい: 候補の選び方・かなった判定・記念日・言葉づかい・実績の進み具合 */
import assert from "node:assert/strict";
const ls = {}; globalThis.localStorage = { getItem: (k) => ls[k] ?? null, setItem: (k, v) => { ls[k] = v; } };
const { pickWish, wishDone, wishText, wishOfToday, anniversaries } = await import("../src/lib/wish.js");
const { achProgress, evalAchievements } = await import("../src/lib/stock.js");
const { today } = await import("../src/lib/util.js");
const now = today(), ago = (n) => new Date(Date.parse(now) - n * 864e5).toISOString().slice(0, 10);
const mk = (id, x = {}) => ({ id, name: id, code: id, type: "tech", status: "hold", logs: [], triggers: ["x"], lastTriggerCheck: ago(3), lastResearch: ago(5), ...x });
assert.equal(pickWish([], now), null);
assert.equal(pickWish([mk("s", { status: "sold" })], now), null);
assert.equal(pickWish([mk("a")], now).kind, "memo");
assert.deepEqual(pickWish([mk("a"), mk("b", { earnings: [{ date: ago(-3) }], lastTriggerCheck: "" })], now), { date: now, kind: "earnings", id: "b" });
assert.equal(pickWish([mk("a", { lastResearch: ago(40) })], now).kind, "quiet");
assert.equal(pickWish([mk("a", { lastTriggerCheck: ago(40) })], now).kind, "check");
assert.equal(pickWish([mk("a", { triggers: [] })], now).kind, "trigger");
// 株価・保有損益が変わっても、おねがいは同じ
assert.deepEqual(pickWish([mk("a"), mk("b")], now), pickWish([mk("a", { avgPrice: 9, shares: 1 }), mk("b", { avgPrice: 1e6, shares: 9 })], now));
const w = { date: now, kind: "check", id: "a" };
assert.equal(wishDone(w, mk("a", { lastResearch: now })), false); assert.equal(wishDone(w, mk("a", { lastTriggerCheck: now })), true);
assert.equal(wishDone({ ...w, kind: "memo" }, mk("a", { lastResearch: now })), true);
// その日のうちは変わらない。銘柄が消えたら選び直す
const first = wishOfToday([mk("a"), mk("b")]); assert.deepEqual(wishOfToday([mk("a", { lastResearch: now }), mk("b", { lastResearch: now })]), first);
assert.notEqual(wishOfToday([mk(first.id === "a" ? "b" : "a")]).id, first.id);
["earnings", "check", "quiet", "trigger", "memo"].forEach((kind) => { const t = wishText({ kind }, mk("a", { earnings: [{ date: ago(-3) }] })); assert.ok(t); assert.ok(!/買|売|利確|損切|チャンス/.test(t), t); });
assert.equal(anniversaries([mk("a", { createdAt: `${+now.slice(0, 4) - 2}${now.slice(4)}` }), mk("b", { createdAt: now })])[0].years, 2);
// 進み具合とバッジの判定が食いちがわない
for (const n of [0, 1, 9, 10, 11, 30]) {
  const st = Array.from({ length: n }, (_, i) => mk(`c${i}`, { type: ["tech", "life", "play"][i % 3], noteCount: i % 7, logs: Array(i % 5).fill({ date: "", text: "" }), plan: i % 2 ? {} : null, triggers: i % 3 ? ["x"] : [] }));
  const got = evalAchievements(st), p = achProgress(st, 3);
  Object.keys(p).filter((k) => k !== "stamps").forEach((k) => assert.equal(p[k].now >= p[k].goals[0], got.has(k), `${n}銘柄 ${k}: ${p[k].now}/${p[k].goals[0]}`));
}
console.log("ok wish / achievements");
