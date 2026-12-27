/* 🌳 積立の大樹(2026-12末・オーナー要望「村の中心のシンボル。顔のある守り神のような木が、どんどん大きくなり、期間や金額で変化する」)
   育ち方の決まりだけをここに置く(絵は components/guardianTree.js)。
   使うのは 積み立てた月数・評価額の最高(これまででいちばん高かった値)・持っているファンド・リバランスの回数。
   2026-12末にオーナー要望で「入れたお金」→「評価額の最高」に変更(資産が増えた実感のため)。⚠ 最高で見るので、相場が下がっても縮まない・枯れない・減らない。
   入れたお金のほうが多い時期は、そちらで数える(前からある飾りを減らさないため)。下がったことを絵や言葉にしない
   いまの評価額が最高のあいだだけ、葉がきらきら光る(glow)
   ⚠ 金額を増やすことを勧める言葉は書かない */
import { regionOfName } from "./funds.js";

/* 背の高さ: 評価額の最高で決まる(100万円177・300万円234・1000万円324・上限440)。大きくなるほど伸びはゆるやか。
   floor=2026年12月までの月数で決まっていた高さ(前の決まりで育った木を低くしない) */
export const heightOf = (money, floor = 0) => Math.round(Math.min(440, Math.max(34 + 34.5 * (Math.max(0, money) / 1e4) ** 0.308, floor > 0 ? 34 + 24 * Math.sqrt(floor) : 0)));
const man = (v) => `${Math.round(v / 1e4).toLocaleString("ja-JP")}万円`;
export const GROWTH = [
  { key: "sprout", by: "months", at: 1, icon: "🌱", name: "めばえ", text: "村のまんなかに、小さな木が根づいた" },
  { key: "face", by: "months", at: 6, icon: "👀", name: "めざめ", text: "木に顔があらわれて、村を見守りはじめた" },
  { key: "nest", by: "months", at: 12, icon: "🪺", name: "鳥の巣", text: "枝に小鳥が巣をつくった" },
  { key: "egg", by: "months", at: 18, icon: "🥚", name: "たまご", text: "巣にたまごが生まれた" },
  { key: "chick", by: "months", at: 24, icon: "🐣", name: "ひな", text: "たまごがかえって、ひなが顔を出した" },
  { key: "squirrel", by: "months", at: 30, icon: "🐿️", name: "リスのおうち", text: "幹のうろに、リスがすみついた" },
  { key: "brow", by: "months", at: 36, icon: "🕊️", name: "りっぱな まゆ", text: "こけのまゆ毛がのびた。小鳥がまわりを飛ぶようになった" },
  { key: "ivy", by: "months", at: 48, icon: "🌿", name: "つたと花", text: "幹につたがからまり、花がさいた" },
  { key: "rope", by: "months", at: 60, icon: "🎋", name: "しめ縄（5年）", text: "村のみんなが、守り神としてしめ縄をかけた" },
  { key: "beard", by: "months", at: 84, icon: "🧔", name: "長いひげ（7年）", text: "こけのひげが長くのびた" },
  { key: "light", by: "months", at: 120, icon: "✨", name: "光の玉（10年）", text: "夜になると、光の玉がただようようになった" },
  { key: "crown", by: "months", at: 180, icon: "👑", name: "花のかんむり（15年）", text: "こずえに大きな花のかんむりがひらいた" },
  { key: "swing", by: "money", at: 1e6, icon: "🪢", name: "ブランコ", text: "枝にブランコがさがった" },
  { key: "house", by: "money", at: 3e6, icon: "🏠", name: "ツリーハウス", text: "枝の上に小さな家が建った" },
  { key: "lantern", by: "money", at: 5e6, icon: "🏮", name: "ちょうちん", text: "お祭りのちょうちんがともった" },
  { key: "gold", by: "money", at: 1e7, icon: "🍂", name: "金の葉", text: "葉のあいだに、金色の葉がまじるようになった" },
];
export const FRUIT_STEP = 250000, GOLD_STEP = 1000000;
export function guardianOf({ months = 0, money = 0, regions = [], moves = 0, floor = 0, glow = false }) {
  if (!(months > 0)) return null;
  const val = { months, money }, got = GROWTH.filter((g) => val[g.by] >= g.at);
  const next = ["months", "money"].map((by) => GROWTH.find((g) => g.by === by && val[by] < g.at)).filter(Boolean)
    .map((g) => ({ ...g, rate: val[g.by] / g.at, left: g.by === "months" ? `あと${g.at - months}か月` : `評価額の最高 ${man(money)} / ${man(g.at)}` }));
  const gold = Math.min(8, Math.floor(money / GOLD_STEP));
  return { months, money, height: heightOf(money, floor), glow, got, has: Object.fromEntries(got.map((g) => [g.key, true])), next, regions: [...new Set(regions)], moves: Math.min(6, moves),
    fruits: Math.min(28, Math.floor(money / FRUIT_STEP) - gold), gold };
}
/* 積立の集計(fundSummary)から */
export const guardianFrom = (sum) => (sum ? guardianOf({ months: sum.months, money: Math.max(sum.peakIn, sum.peakValue || 0), floor: sum.monthsOld, glow: !!sum.priced && !!sum.atPeak, regions: sum.items.filter((x) => x.units > 0).map((x) => regionOfName(x.name)), moves: sum.moves }) : null);
/* 大樹のことば(事実と、続けてきたことへのねぎらいだけ。売買・増額をうながすことは言わない) */
export function guardianTalk(g, { funds = 0, since = "" } = {}) {
  if (!g.has.face) return ["…（すやすや）", "（葉っぱが ゆれている）"];
  const y = Math.floor(g.months / 12), m = g.months % 12, out = [`もう ${y ? `${y}年` : ""}${m ? `${m}か月` : ""}か。はやいのう`, "村のことは よう見えておるぞ", "ゆっくりで よいのじゃ", "きょうも よい風じゃ"];
  if (g.glow) out.push("きょうは 葉が きらきらしておるのう", "日の光が 気持ちよいわい");
  if (since) out.push(`${Number(since.slice(0, 4))}年${Number(since.slice(5, 7))}月の 小さな芽を おぼえておるよ`);
  if (funds > 1) out.push(`${funds}いろの花が 足もとに さいておる`);
  if (g.has.chick) out.push("ひなたちが にぎやかでのう"); if (g.has.squirrel) out.push("リスが くすぐったいわい"); if (g.moves) out.push(`植えかえも ${g.moves}回 見てきたのう`); if (g.has.rope) out.push("しめ縄が 似合うじゃろう");
  return out;
}
