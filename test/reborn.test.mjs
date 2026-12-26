// 🔮 転生(lib/reborn.js)。node test/reborn.test.mjs
import assert from "node:assert/strict";
import { REBORN_COST, withRebornInit, rebornPointsOf, rebornStateOf, rollReborn, startReborn, previewReborn, settleReborn, currentEvoOf } from "../src/lib/reborn.js";
import { EVO_KIND_KEYS, normEvo } from "../src/data/evolution.js";

let passed = 0;
const t = (name, fn) => { fn(); passed++; console.log("✓", name); };
const st = (over = {}) => ({ id: "a", code: "1721", name: "A", type: "build", status: "hold", noteCount: 0, logs: [], ...over });
const memos = (n) => new Array(n).fill({ date: "", text: "x" });

t("前からいる銘柄は研究ぶんの半分を持つ。新しい銘柄(rebornSpent=0)は全部", () => {
  const old = withRebornInit(st({ noteCount: 5, logs: memos(6) })); // 研究ぶん 21 → 半分(切り上げ11)を使った扱い
  assert.equal(old.rebornSpent, 11);
  assert.equal(rebornPointsOf(old), 10);
  assert.equal(rebornPointsOf(st({ noteCount: 1, rebornSpent: 0 })), 3);
  assert.equal(withRebornInit(old), old); // 2回目は何もしない
});

t("ポイントは調査でだけ増え、使ってもLvは変わらない", () => {
  const s = st({ noteCount: 4, rebornSpent: 0 }); // 12pt
  assert.equal(rebornStateOf(s).ok, true);
  const s2 = startReborn(s, { evoPattern: "hat" });
  assert.equal(rebornPointsOf(s2), 12 - REBORN_COST);
  assert.equal(s2.noteCount, 4);
  assert.equal(rebornStateOf(s2).ok, false); // えらぶまで次は引けない
});

t("足りない・ステージ1・卒業生は転生できない", () => {
  assert.equal(rebornStateOf(st({ noteCount: 3, rebornSpent: 0 })).ok, false); // 9pt
  assert.equal(rebornStateOf(st({ noteCount: 0, logs: memos(2), rebornSpent: -20 })).ok, false); // ST1
  assert.equal(rebornStateOf(st({ noteCount: 9, rebornSpent: 0, status: "sold" })).ok, false);
});

t("かざりは今のもの以外の全種類から。パックが無ければユニークキャラは出ない", () => {
  const s = st({ noteCount: 4, evoPattern: "horns" });
  const seen = new Set();
  for (let i = 0; i < 400; i++) { const o = rollReborn(s, []); assert.ok(!o.special); seen.add(o.evoPattern); }
  assert.ok(!seen.has("horns"));
  assert.equal(seen.size, EVO_KIND_KEYS.length - 1);
});

t("パックがあれば25%でユニークキャラ。今のキャラは出ない", () => {
  const pack = [{ key: "x" }, { key: "y" }];
  assert.deepEqual(rollReborn(st({ noteCount: 4 }), pack, () => 0.1), { special: "x" });
  assert.ok(rollReborn(st({ noteCount: 4 }), pack, () => 0.9).evoPattern);
  assert.deepEqual(rollReborn(st({ noteCount: 4, special: "x" }), pack, () => 0.1), { special: "y" });
});

t("えらぶ: このまま=姿は変わらない / 転生先=かざりが変わる / ユニーク→元の種族にも戻れる", () => {
  const s = startReborn(st({ noteCount: 4, evoPattern: "horns", rebornSpent: 0 }), { evoPattern: "hat" });
  const keep = settleReborn(s, false);
  assert.equal(keep.evoPattern, "horns"); assert.equal(keep.rebornOffer, undefined); assert.equal(keep.rebornSpent, REBORN_COST);
  const go = settleReborn(s, true);
  assert.equal(go.evoPattern, "hat"); assert.equal(go.rebornCount, 1);
  const sp = settleReborn(startReborn(st({ noteCount: 4 }), { special: "x" }), true);
  assert.equal(sp.special, "x"); assert.ok(sp.specialAt);
  const back = settleReborn(startReborn(sp, { evoPattern: "wand" }), true);
  assert.equal(back.special, undefined); assert.equal(back.evoPattern, "wand");
  assert.equal(previewReborn(s).evoPattern, "hat");
});

t("古いかざりの名前は新しいかざりに読み替える", () => {
  assert.equal(normEvo("flame"), "wand"); assert.equal(normEvo("spikes"), "leaf"); assert.equal(normEvo("horns"), "horns");
  assert.equal(currentEvoOf(st({ evoPattern: "antenna" })), "halo");
});

console.log(`\n${passed} passed`);

// 2026-12末: 転生で演出も引く。すがた と なごり は別々に選べる
{
  const { evoFxOf, replayFxOf, applyEvoFxRoll } = await import("../src/data/evolution.js");
  const base = st({ noteCount: 4, evoPattern: "horns", rebornSpent: 0, evoFx: "sakura", evoFxBest: "rare" });
  const s = startReborn(base, { evoPattern: "hat", fx: { tier: "ultra", kind: "ryujin" } });
  assert.deepEqual([s.evoFxLog.length, s.evoFxLog[0].reborn, s.evoFxLog[0].kind], [1, 1, "ryujin"]);
  const pick = (a, b) => { const r = settleReborn(s, a, b); assert.equal(r.rebornOffer, undefined); return [r.evoPattern, evoFxOf(r), r.rebornCount || 0]; };
  assert.deepEqual(pick(false, false), ["horns", "sakura", 0]); assert.deepEqual(pick(true, false), ["hat", "sakura", 1]);
  assert.deepEqual(pick(false, true), ["horns", "ryujin", 1]); assert.deepEqual(pick(true, true), ["hat", "ryujin", 1]);
  assert.equal(replayFxOf(settleReborn(s, true, false), 3).kind, "sakura"); // 転生の記録は、進化の再生に混ざらない
  // 通常を引いたときは なごり は変わらない。レアへ自分で替えたあとは、次に超レアを引けば入れ替わる
  assert.equal(evoFxOf(settleReborn(startReborn(base, { evoPattern: "hat", fx: { tier: "normal", kind: "kirari" } }), true, true)), "sakura");
  const down = settleReborn(startReborn({ ...base, evoFx: "niji", evoFxBest: "ultra" }, { evoPattern: "hat", fx: { tier: "rare", kind: "yuki" } }), false, true);
  assert.deepEqual([evoFxOf(down), down.evoFxBest], ["yuki", "ultra"]);
  assert.equal(applyEvoFxRoll(down, { tier: "ultra", kind: "ginga" }, 5, "x").evoFx, "ginga"); assert.equal(applyEvoFxRoll(down, { tier: "rare", kind: "onpu" }, 5, "x").evoFx, "yuki");
  // 古い形の offer(演出なし)でも、そのまま選べる
  assert.equal(settleReborn(startReborn(base, { evoPattern: "hat" }), true, true).evoFx, "sakura");
  // 【演出】だけを引いたとき: 姿は(ユニークキャラも)変わらない
  const only = startReborn({ ...base, special: "x" }, { fx: { tier: "rare", kind: "momiji" } });
  assert.deepEqual([previewReborn(only).evoPattern, previewReborn(only).special], ["horns", "x"]);
  const o1 = settleReborn(only, true, true); assert.deepEqual([o1.evoPattern, o1.special, o1.evoFx], ["horns", "x", "momiji"]);
  const o2 = settleReborn(only, true, false); assert.deepEqual([o2.special, o2.evoFx, o2.rebornCount], ["x", "sakura", undefined]);
  console.log("ok reborn fx");
}
