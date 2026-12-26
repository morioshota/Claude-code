/* 📖 コレクション図鑑の集計(2026-12末・オーナー要望「獲得したモンスター・かざり・演出などを、それぞれの図鑑に」)
   保存データから毎回数える(卒業生も含む)。⚠ 遊びの指標。銘柄の良し悪しとは関係なく、集めるために銘柄を増やすことは勧めない
   転生で手放した かざり・とくべつキャラ は、stock.pastEvo / pastSpecial(settleReborn が控える)から数える */
import { calcLevel, stageOf, discoveredSpecies, SPECIES_TOTAL, urFxOf, UR_FX } from "./stock.js";
import { EVO_KINDS, EVO_KIND_KEYS, EVO_FX, evoFxOf, replayFxOf, normEvo } from "../data/evolution.js";
import { currentEvoOf } from "./reborn.js";

export const FX_KEYS = Object.keys(EVO_FX);
export const UR_NAMES = { spangle: ["きらめき", "✨"], ember: ["おき火", "🔥"], aurora: ["オーロラ", "🌌"], prism: ["虹のふち", "🌈"], rays: ["光条", "☀️"] };

export function collectionOf(stocks) {
  const kinds = new Map(), fx = new Map(), ur = new Map(), special = new Map();
  const add = (m, k, v, same) => { const l = m.get(k) || []; if (!l.some(same)) m.set(k, [...l, v]); };
  stocks.forEach((s) => {
    const no = stageOf(calcLevel(s)).no;
    const mine = (x) => x === s, mineFx = (x) => x.stock === s;
    // かざり: 付くのはステージ2から。とくべつキャラには付かない
    if (no >= 2 && !s.special) add(kinds, currentEvoOf(s), s, mine);
    (s.pastEvo || []).map(normEvo).forEach((k) => EVO_KINDS[k] && add(kinds, k, s, mine));
    // 演出: 進化・★・転生で引いた記録 → 記録の無い昔の進化は「育った姿」の再生と同じもの → いまの なごり
    (s.evoFxLog || []).forEach((x) => EVO_FX[x.kind] && add(fx, x.kind, { stock: s, stage: Number(x.stage) || no, star: x.star, reborn: x.reborn }, mineFx));
    for (let st = 2; st <= no; st++) add(fx, replayFxOf(s, st).kind, { stock: s, stage: st }, mineFx);
    if (evoFxOf(s)) add(fx, evoFxOf(s), { stock: s, stage: Math.max(2, no) }, mineFx);
    if (no >= 5) add(ur, urFxOf(s), s, mine);
    [s.special, ...(s.pastSpecial || [])].filter(Boolean).forEach((k) => add(special, k, s, mine));
  });
  const species = discoveredSpecies(stocks);
  return {
    species, kinds, fx, ur, special, shiny: stocks.filter((s) => s.shiny),
    got: species.size + kinds.size + fx.size + ur.size,
    total: SPECIES_TOTAL + EVO_KIND_KEYS.length + FX_KEYS.length + UR_FX.length,
  };
}
