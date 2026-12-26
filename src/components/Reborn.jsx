/* 🔮 転生(銘柄詳細の④その他)  2026-11
   ゲージ(転生ポイント)と「転生する」ボタン、引いたあとの「このまま / 転生先にする」の選択。
   しくみと決まりは lib/reborn.js。研究の積み重ねで遊ぶ機能で、銘柄の良し悪し・株価とは無関係 */
import { useEffect, useState } from "react";
import { Creature, Gauge, Overlay, btnStyle } from "./ui.jsx";
import { REBORN_COST, rebornPointsOf, rebornStateOf, rollReborn, startReborn, previewReborn, settleReborn, currentEvoOf } from "../lib/reborn.js";
import { EVO_KINDS, EVO_FX, EVO_FX_TIER_NAME, evoFxOf, rollEvoFx } from "../data/evolution.js";
import { calcLevel, stageOf } from "../lib/stock.js";
import { EvoCeremony } from "./fx.jsx";
import { RebornOdds } from "./Odds.jsx";
import { getSpecials } from "../lib/specials.js";
import { sfx } from "../lib/sound.js";

const mono = "'DotGothic16', ui-monospace, monospace";
const COL = "#c084fc";

const justRolled = new Set(); // いま引いたばかりの銘柄(このときだけ演出の場面を流す。開き直したときは選ぶ画面だけ)

/* いまの姿のひとこと */
const lookText = (stock) => (stock.special ? "🌟 ユニークキャラ" : `かざり：${(EVO_KINDS[currentEvoOf(stock)] || {}).name || "—"}`);

export function RebornSection({ stock, onPatch }) {
  const pt = rebornPointsOf(stock);
  const state = rebornStateOf(stock);
  const hasPack = getSpecials().length > 0;
  const [charging, setCharging] = useState(null); // "look"=進化 | "fx"=演出

  // 先に【進化】か【演出】を選び、選んだほうだけを引く(2026-12末・オーナー要望)
  const start = (what) => {
    if (!state.ok || charging) return;
    setCharging(what);
    sfx("charge");
    // ため(0.9秒)のあとに引く。引いた時点でポイントを使い、転生先を銘柄に持たせる(えらぶまで残る)
    setTimeout(() => {
      justRolled.add(stock.id);
      onPatch(stock.id, startReborn(stock, what === "fx" ? { fx: rollEvoFx() } : rollReborn(stock, getSpecials())));
      setCharging(null);
    }, 900);
  };

  return (
    <div style={{ background: "#141830", border: "1px solid #3a2a55", borderRadius: 12, padding: 14, marginBottom: 12 }}>
      <div style={{ fontFamily: mono, fontSize: 12, color: "#8b93b8", letterSpacing: 2, marginBottom: 8 }}>
        🔮 転生<span style={{ fontFamily: "inherit", fontSize: 10, color: "#5b6284", letterSpacing: 0, marginLeft: 8 }}>調査でためたポイントで引き直す</span>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "#aab2d5", marginBottom: 3 }}>
        <span>転生ポイント（メモ+1・調査記録+3）</span>
        <span style={{ fontFamily: mono, color: pt >= REBORN_COST ? COL : "#aab2d5" }}>{pt} / {REBORN_COST}</span>
      </div>
      <Gauge value={Math.min(pt, REBORN_COST)} max={REBORN_COST} color={COL} />
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 10, flexWrap: "wrap" }}>
        {[["look", "🧬 進化を引く", "かざり"], ["fx", "🎆 演出を引く", "なごり"]].map(([k, label, sub]) => (
          <button key={k} data-reborn={k} onClick={() => start(k)} disabled={!state.ok || !!charging}
            style={{ ...btnStyle(COL), flex: "1 1 0", minWidth: 0, textAlign: "center", padding: "9px 4px", fontSize: 13, lineHeight: 1.5, whiteSpace: "nowrap", opacity: state.ok && (!charging || charging === k) ? 1 : 0.4, cursor: state.ok ? "pointer" : "default" }}>
            {charging === k ? "🔮 ……" : label}<span style={{ display: "block", fontSize: 10, fontWeight: 400, opacity: 0.8 }}>{sub}・{REBORN_COST}ポイント</span>
          </button>
        ))}
        <span style={{ flexBasis: "100%", fontSize: 11, color: "#8b93b8" }}>{state.ok ? `いま：${lookText(stock)}・${evoFxOf(stock) ? `なごり：${EVO_FX[evoFxOf(stock)].name}` : "なごりなし"}` : state.reason}</span>
      </div>
      <div style={{ fontSize: 10, color: "#5b6284", marginTop: 8, lineHeight: 1.7 }}>
        【進化】は、種族はそのままで、進化のかざりが別の種類に変わります{hasPack ? "（25%でユニークキャラが候補に出ます）" : ""}。
        【演出】は、進化の演出を引き、レア以上なら なごり を替えられます。
        引いたあと「このまま」か「新しいほう」かを選べます。どちらを選んでもポイントは使います。
        研究の積み重ねで遊ぶ機能で、銘柄の良し悪しや株価とは関係ありません。
        {(stock.rebornCount || 0) > 0 && ` これまでの転生：${stock.rebornCount}回`}
      </div>
      <RebornOdds stock={stock} />
    </div>
  );
}

/* 転生先をえらぶ(引いたあと必ず出る。外側タップでは閉じない=えらぶまで残る)。すがた と なごり は別々に選べる */
export function RebornChoice({ stock, onPatch }) {
  const offer = stock.rebornOffer;
  const [scene, setScene] = useState(() => justRolled.delete(stock.id) && !!offer);
  const [look, setLook] = useState(null), [fxPick, setFxPick] = useState(null); // null=まだ / false=このまま / true=新しいほう
  const [done, setDone] = useState(false);
  useEffect(() => { if (offer && !scene) sfx(offer.special ? "shiny" : "evo"); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!offer) return null;
  const { rebornOffer: _o, ...nowStock } = stock;
  const next = previewReborn(stock, offer);
  const cur = evoFxOf(stock), fx = offer.fx && EVO_FX[offer.fx.kind] ? offer.fx : null, canFx = !!fx && fx.tier !== "normal" && fx.kind !== cur;
  const hasLook = !!(offer.special || offer.evoPattern);
  if (scene) return <EvoCeremony evo={{ stock: { ...next, evoFx: !fx || fx.tier === "normal" ? stock.evoFx : fx.kind }, before: nowStock, stage: stageOf(calcLevel(stock)), tier: fx ? fx.tier : "normal", kind: fx ? fx.kind : "kirari", reborn: true, fxOnly: !hasLook }} onDone={() => setScene(false)} />;
  const ready = (!hasLook || look !== null) && (!canFx || fxPick !== null), nothing = !hasLook && !canFx; // nothing=通常か同じ演出で、選ぶものが無い
  const decide = () => {
    if (!ready || done) return;
    setDone(true); sfx(look || fxPick ? "evoRare" : "close");
    setTimeout(() => onPatch(stock.id, settleReborn(stock, !!look, !!fxPick), true), 250);
  };
  const card = (key, label, s, text, on, pick) => (
    <button key={key} data-pick={key} aria-pressed={on} onClick={() => { if (!done) { pick(); sfx("tap"); } }} style={{ appearance: "none", font: "inherit", cursor: "pointer", flex: "1 1 0", minWidth: 0, textAlign: "center", border: `2px solid ${on ? COL : "#2a3050"}`, borderRadius: 12, padding: "10px 6px", background: on ? "#24163c" : "#10142a" }}>
      <div style={{ fontSize: 11, color: on ? COL : "#8b93b8", fontWeight: 700, marginBottom: 14 }}>{on ? "✓ " : ""}{label}</div>
      <div style={{ display: "flex", justifyContent: "center", alignItems: "flex-end", minHeight: 84 }}><Creature stock={s} size={72} live /></div>
      <div style={{ fontFamily: mono, fontSize: 11, color: "#f2f4ff", marginTop: 8, lineHeight: 1.5 }}>{text}</div>
    </button>
  );
  const fxText = (k) => (k ? `${EVO_FX[k].icon} ${EVO_FX[k].name}（${EVO_FX_TIER_NAME[EVO_FX[k].tier]}）` : "なごりなし");
  const chosen = look ? next : nowStock;
  const head = { fontFamily: mono, fontSize: 12.5, color: "#dfe4ff", margin: "14px 0 7px" };
  return (
    <Overlay onClose={() => {}} z={80}>
      <div style={{ background: "#0e1122", border: `2px solid ${COL}88`, borderRadius: 18, padding: 16, marginTop: 24 }}>
        <div style={{ fontFamily: mono, fontSize: 15, color: COL, textAlign: "center" }}>🔮 {offer.special ? "ユニークキャラ が あらわれた！" : hasLook ? "あたらしい すがた が あらわれた！" : `${EVO_FX[fx.kind].icon} ${EVO_FX[fx.kind].name}（${EVO_FX_TIER_NAME[fx.tier]}）を引いた！`}</div>
        {hasLook && <div style={head}>{stock.name} の すがた</div>}
        {hasLook && <div style={{ display: "flex", gap: 10 }}>
          {card("look-now", "このまま", nowStock, lookText(nowStock), look === false, () => setLook(false))}
          {card("look-new", "転生先", { ...next, evoFx: stock.evoFx }, lookText(next), look === true, () => setLook(true))}
        </div>}
        {fx && <div style={head}>{stock.name} の なごり{canFx ? "" : <span style={{ fontSize: 11, color: "#8b93b8" }}>：{fx.tier === "normal" ? "今回の演出は「きらり」（通常）でした。" : "いまと同じ演出でした。"}いまのままです</span>}</div>}
        {canFx && (
          <div style={{ display: "flex", gap: 10 }}>
            {card("fx-now", "このまま", { ...chosen, evoFx: cur || undefined, evoFxBest: stock.evoFxBest }, fxText(cur), fxPick === false, () => setFxPick(false))}
            {card("fx-new", "引いた演出", { ...chosen, evoFx: fx.kind }, fxText(fx.kind), fxPick === true, () => setFxPick(true))}
          </div>
        )}
        {canFx && <div style={{ fontSize: 10.5, color: "#8b93b8", marginTop: 6, lineHeight: 1.6 }}>{fx.kind && EVO_FX[fx.kind].icon} {EVO_FX[fx.kind].trace}</div>}
        <button onClick={decide} disabled={!ready || done} style={{ appearance: "none", border: "none", font: "inherit", width: "100%", cursor: ready ? "pointer" : "default", marginTop: 14, padding: "12px 0", borderRadius: 10, background: ready ? COL : "#2a3050", color: ready ? "#1b0b2e" : "#8b93b8", fontWeight: 800, fontSize: 13.5 }}>{nothing ? "とじる" : ready ? "これで決定" : hasLook && canFx ? "それぞれ選んでください" : "どちらかを選んでください"}</button>
        <div style={{ fontSize: 10, color: "#5b6284", marginTop: 10, lineHeight: 1.6, textAlign: "center" }}>
          {nothing ? "" : "どちらを選んでも、"}ポイントはもう使っています。{offer.special ? "ユニークキャラの姿は、とくべつパックを読み込んだ端末でだけ見られます。" : ""}
        </div>
      </div>
    </Overlay>
  );
}
