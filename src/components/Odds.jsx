/* 確率の一覧(2026-12末・オーナー要望「進化時や転生時の変化の確率を？で見られるように」)
   数字は抽選で実際に使っている定数から計算する(ここに直接書かない。定数を変えたら表示も変わる) */
import { Help } from "./ui.jsx";
import { EVO_FX_TIERS, EVO_FX, EVO_FX_TIER_NAME, EVO_KINDS, EVO_KIND_KEYS, evoPoolFor } from "../data/evolution.js";
import { REBORN_SPECIAL_RATE, REBORN_COST } from "../lib/reborn.js";
import { SPECIAL_RATE } from "../data/species.js";
import { SHINY_RATE } from "../data/constants.js";
import { getSpecials } from "../lib/specials.js";

const pct = (v) => `${+(v * 100).toFixed(v < 0.01 ? 2 : 1)}%`;
const TIER_COL = { ultra: "#ffd166", rare: "#7dd3fc", normal: "#c7cdec" };
const row = { display: "flex", justifyContent: "space-between", gap: 8, fontVariantNumeric: "tabular-nums" };

/* 演出の確率: 階級ごとに、中の種類と1種類あたりの確率 */
function FxOdds() {
  return EVO_FX_TIERS.map((t) => {
    const kinds = Object.keys(EVO_FX).filter((k) => EVO_FX[k].tier === t.key);
    return (
      <div key={t.key} data-odds={t.key} style={{ marginTop: 6 }}>
        <div style={{ ...row, color: TIER_COL[t.key], fontWeight: 700, fontSize: 11.5 }}><span>{EVO_FX_TIER_NAME[t.key]}</span><span>{pct(t.rate)}</span></div>
        <div style={{ color: "#aab2d5" }}>{kinds.map((k) => `${EVO_FX[k].icon}${EVO_FX[k].name}`).join("　")}{kinds.length > 1 ? `（${kinds.length}種類・1つあたり${pct(t.rate / kinds.length)}）` : ""}</div>
      </div>
    );
  });
}

export function EvoOdds({ stock }) {
  const pool = evoPoolFor(stock.type);
  return (
    <Help label="演出・かざりの確率" style={{ marginTop: 6 }}>
      <b style={{ color: "#f2f4ff" }}>進化したとき・デンセツの★が増えたとき（毎回引きます）</b>
      <FxOdds />
      <div style={{ marginTop: 8 }}><b style={{ color: "#f2f4ff" }}>かざり（はじめての進化で1回）</b><div style={row}><span>{pool.map((k) => EVO_KINDS[k].name).join("・")}</span><span>各{pct(1 / pool.length)}</span></div></div>
      <div style={{ marginTop: 8 }}><b style={{ color: "#f2f4ff" }}>そのほか</b>
        <div style={row}><span>✨いろちがい（調査・メモの保存ごと）</span><span>{pct(SHINY_RATE)}</span></div>
        <div style={row}><span>🌟とくべつキャラ（登録したときだけ・パックのある端末）</span><span>{pct(SPECIAL_RATE)}</span></div>
      </div>
      <div style={{ marginTop: 6, color: "#6b7394" }}>なごりは、いまより上の階級を引いたときに入れ替わります。確率は株価や売買では変わりません</div>
    </Help>
  );
}

export function RebornOdds({ stock }) {
  const others = getSpecials().filter((s) => s.key !== stock.special).length, sp = others ? REBORN_SPECIAL_RATE : 0;
  const n = stock.special ? EVO_KIND_KEYS.length : EVO_KIND_KEYS.length - 1;
  return (
    <Help label="転生の確率" style={{ marginTop: 6 }}>
      <b style={{ color: "#f2f4ff" }}>【進化】を引いたとき（{REBORN_COST}ポイント）</b>
      {sp > 0 && <div style={row}><span>🌟ユニークキャラ（{others}体のどれか）</span><span>{pct(sp)}</span></div>}
      <div style={row}><span>かざり（{stock.special ? "10種類のどれか" : "いまのかざり以外の9種類"}）</span><span>{pct(1 - sp)}（各{pct((1 - sp) / n)}）</span></div>
      <div style={{ marginTop: 8 }}><b style={{ color: "#f2f4ff" }}>【演出】を引いたとき（{REBORN_COST}ポイント・進化するときと同じ確率）</b></div>
      <FxOdds />
      <div style={{ marginTop: 6, color: "#6b7394" }}>レア以上なら、その なごり に替えるかを選べます。確率は株価や売買では変わりません</div>
    </Help>
  );
}
