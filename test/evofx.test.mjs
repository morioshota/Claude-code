// 進化演出の種類と なごり(node test/evofx.test.mjs)
import assert from "node:assert/strict";
import { replayFxOf, rollEvoFx, applyEvoFxRoll, evoFxOf, EVO_FX } from "../src/data/evolution.js";

// 階級の確率は従来どおり(通常70/レア25/超レア5)、種類は階級の中から
const n = 200000, cnt = { normal: 0, rare: 0, ultra: 0 }, kinds = {};
for (let i = 0; i < n; i++) { const r = rollEvoFx(); cnt[r.tier]++; kinds[r.kind] = (kinds[r.kind] || 0) + 1; assert.equal(EVO_FX[r.kind].tier, r.tier); }
assert.ok(Math.abs(cnt.ultra / n - 0.05) < 0.005 && Math.abs(cnt.rare / n - 0.25) < 0.01);
assert.equal(Object.keys(kinds).length, Object.keys(EVO_FX).length);

const s0 = { code: "7203", noteCount: 1 };
const a = applyEvoFxRoll(s0, { tier: "normal", kind: "kirari" }, 2, "2026-11-14");
assert.equal(a.evoFx, undefined); assert.equal(evoFxOf(a), null); assert.equal(a.evoFxBest, "normal");
const b = applyEvoFxRoll(a, { tier: "rare", kind: "sakura" }, 3, "2026-11-15");
assert.equal(b.evoFx, "sakura"); assert.equal(b.evoFxLog.length, 2);
const c = applyEvoFxRoll(b, { tier: "rare", kind: "shabon" }, 4, "2026-11-16");
assert.equal(c.evoFx, "sakura", "同じ階級なら最初の なごり のまま");
const d = applyEvoFxRoll(c, { tier: "ultra", kind: "ougon" }, 5, "2026-11-17");
assert.equal(d.evoFx, "ougon"); assert.equal(d.evoFxBest, "ultra");
// 古いデータ(階級だけ保存)は証券コードから決定論的に
const old = { code: "6758", evoFxBest: "rare" };
assert.equal(evoFxOf(old), evoFxOf({ ...old })); assert.equal(EVO_FX[evoFxOf(old)].tier, "rare");
assert.equal(EVO_FX[evoFxOf({ code: "NVDA", evoFxBest: "ultra" })].tier, "ultra");
// 古いデータの子がレアをもう一度引いても、いまの なごり は変わらない
assert.equal(applyEvoFxRoll(old, { tier: "rare", kind: "inazuma" }, 3, "x").evoFx, evoFxOf(old));
// もう一度見るとき: 記録があるステージはその演出、記録が無い昔の進化は なごり の演出、なごりも無ければ通常
const mix = { code: "1", evoFx: "niji", evoFxBest: "ultra", evoFxLog: [{ stage: 4, kind: "kirari" }] };
assert.deepEqual([2, 3, 4].map((n) => replayFxOf(mix, n).kind), ["niji", "niji", "kirari"]); assert.equal(replayFxOf(mix, 2).tier, "ultra");
assert.equal(replayFxOf(old, 3).kind, evoFxOf(old)); assert.equal(replayFxOf({ code: "1" }, 2).kind, "kirari");
// デンセツの★: 同じ抽選。★の記録は ST5 の再生に混ざらず、上の階級なら なごり も入れ替わる
const st = applyEvoFxRoll({ code: "1", evoFx: "sakura", evoFxBest: "rare", evoFxLog: [{ stage: 5, kind: "sakura" }] }, { tier: "ultra", kind: "ougon" }, 5, "x", 1);
assert.equal(st.evoFx, "ougon"); assert.equal(st.evoFxLog[1].star, 1); assert.equal(replayFxOf(st, 5).kind, "sakura");
assert.equal(applyEvoFxRoll(st, { tier: "normal", kind: "kirari" }, 5, "x", 2).evoFx, "ougon");
assert.notEqual(replayFxOf({ code: "1", evoFx: "niji", evoFxBest: "ultra", evoFxLog: [{ stage: 5, star: 1, kind: "sakura" }] }, 5).kind, "sakura");
// レア・超レアとも10種類。名前とマークはかぶらない。説明(なごり)がある
for (const t of ["rare", "ultra"]) { const l = Object.values(EVO_FX).filter((x) => x.tier === t); assert.equal(l.length, 10); assert.ok(l.every((x) => x.trace)); }
assert.equal(new Set(Object.values(EVO_FX).map((x) => x.name)).size, 21); assert.equal(new Set(Object.values(EVO_FX).map((x) => x.icon)).size, 21);
// ⚠ 種類を増やしても、古いデータの子の なごり は元の6種類のまま(勝手に変わらない)
for (let i = 0; i < 300; i++) { assert.ok(["ryusei", "sakura", "inazuma", "shabon"].includes(evoFxOf({ code: `c${i}`, evoFxBest: "rare" }))); assert.ok(["niji", "ougon"].includes(evoFxOf({ code: `c${i}`, evoFxBest: "ultra" }))); }
assert.deepEqual(["7203", "6758", "NVDA"].map((code) => evoFxOf({ code, evoFxBest: "rare" })), ["7203", "6758", "NVDA"].map((code) => { let h = 0; for (const c of code) h = (h * 31 + c.charCodeAt(0)) >>> 0; return ["ryusei", "sakura", "inazuma", "shabon"][h % 4]; }));
console.log("evofx: ok");

// 草カレンダーの連続日数(日付の計算が時差でずれないこと)
import { streaks } from "../src/lib/activity.js";
{
  const days = { "2026-11-10": 1, "2026-11-11": 2, "2026-11-12": 1, "2026-11-14": 1, "2026-11-15": 3 };
  const r = streaks(days, "2026-11-15");
  assert.equal(r.current, 2); assert.equal(r.max, 3);
  assert.equal(streaks(days, "2026-11-16").current, 2, "きょうまだでも昨日までの連続は続く");
  assert.equal(streaks(days, "2026-11-17").current, 0);
  console.log("streaks: ok");
}
