/* 画面をそろえるための共通の形(2026-12末・オーナー要望「UIの統一」)。
   枠=Box / 数字の行=Row / 見ている日の帯=DayBar / 小さいボタン=SmallBtn(更新・最新に戻す・すべて見る…) / 開け閉め=FoldBtn(金の文字)。
   新しい画面はここから組む。見出しは太字13px、大きい数字だけドット文字 */
import { Fit } from "./ui.jsx";
import { SectionFx, PAGE_FX_RANK } from "./SectionFx.jsx";
import { ymd } from "../lib/util.js";

export const mono = "'DotGothic16', ui-monospace, monospace";
export const GOLD = "#ffd166", PLUS = "#7dd3fc", MINUS = "#c4b5fd", MUTED = "#8b93b8";
/* 資産の並びと印(2026-12末・オーナー要望): 💼総資産 ⊃ 📈個別株(🇯🇵日本株＋🇺🇸米国株) ＋ 🌳積立。どの画面もこの名前と印で */
export const MARKET = { JPY: "🇯🇵 日本株", USD: "🇺🇸 米国株" };
export const STOCKS = "📈 個別株の合計", FUND = "🌳 積立", TOTAL = "💼 総資産";
export const REGION_ICON = { jp: "🇯🇵", us: "🇺🇸", world: "🌍", dev: "🌐", em: "🌏", bond: "📄", reit: "🏢", other: "📦" };
export const signCol = (v) => (v >= 0 ? PLUS : MINUS); // ＋/−は空色/薄紫(赤緑にしない)

export const Box = ({ title, color, children, extra, ...rest }) => (
  <SectionFx rank={PAGE_FX_RANK} color={color} className="kzGlassPanel" style={{ borderRadius: 14, padding: "12px 14px", marginBottom: 12 }} {...rest}>
    {title && <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, minHeight: 28, marginBottom: 6 }}><span style={{ fontSize: 13, fontWeight: 700, color }}>{title}</span>{extra}</div>}
    {children}
  </SectionFx>
);
/* 合計に入っているものを光らせて目立たせる(今日タブ)。動かさない(重さ対策) */
export const LIT = { color: "#fff6d6", fontWeight: 700, textShadow: "0 0 5px rgba(255,209,102,.95), 0 0 13px rgba(255,209,102,.6)" };
/* 今日のぶんの数字を、＋−の色のままほんのり光らせる(図鑑の上・今日タブ) */
export const glow = (c) => ({ textShadow: `0 0 4px ${c}cc, 0 0 11px ${c}88` });
/* 🇺🇸 米国株のドル⇄円の切り替え(lib/fx.js の useUsMoney)。どこを押しても入れ替わる。押しやすいよう、見た目より広く反応する */
export const CurBtn = ({ us, small }) => us.can && (
  <button data-cur-btn aria-pressed={us.on} aria-label={us.on ? "米国株をドルで表示" : "米国株を円で表示"} onClick={(e) => { e.stopPropagation(); us.flip(); }} style={{ appearance: "none", border: 0, background: "none", font: "inherit", cursor: "pointer", flexShrink: 0, padding: "9px 7px", margin: "-9px -7px", lineHeight: 1 }}>
    <span style={{ display: "inline-flex", borderRadius: 999, border: `1px solid ${GOLD}77`, overflow: "hidden", fontSize: small ? 10 : 10.5, fontWeight: 700 }}>{[["$", !us.on], ["円", us.on]].map(([t, on]) => <i key={t} style={{ fontStyle: "normal", width: small ? 15 : 19, padding: "2.5px 0", textAlign: "center", color: on ? "#1a1405" : GOLD, background: on ? GOLD : "transparent", transition: "background .2s, color .2s" }}>{t}</i>)}</span>
  </button>
);
export const Row = ({ label, children, color = "#f2f4ff", lit = false, className }) => (
  <div style={{ display: "grid", gridTemplateColumns: "auto minmax(0,1fr)", gap: 8, alignItems: "baseline", fontSize: 13, marginTop: 3 }}>
    <span data-lit={lit || undefined} style={lit ? LIT : { color: MUTED }}>{label}</span><div data-row={label} className={className} style={{ textAlign: "right", minWidth: 0 }}><Fit max={13} style={{ color, fontWeight: 700, ...(lit ? glow(color) : {}) }}>{children}</Fit></div>
  </div>
);
/* 枠のいちばん上の大きい数字 */
export const Big = ({ label, children }) => <><div style={{ fontSize: 12, color: MUTED }}>{label}</div><Fit max={25} style={{ fontFamily: mono, color: "#f2f4ff" }}>{children}</Fit></>;
export const SmallBtn = ({ color = GOLD, style, ...rest }) => (
  <button {...rest} style={{ appearance: "none", font: "inherit", cursor: "pointer", flexShrink: 0, whiteSpace: "nowrap", fontSize: 12, fontWeight: 700, padding: "5px 11px", borderRadius: 999, border: `1px solid ${color}77`, background: `${color}14`, color, opacity: rest.disabled ? 0.5 : 1, ...style }} />
);
export const FoldBtn = ({ open, label, close = "たたむ", onClick, style, ...rest }) => (
  <button {...rest} aria-expanded={open} onClick={(e) => { e.stopPropagation(); onClick(); }} style={{ appearance: "none", font: "inherit", border: 0, background: "none", cursor: "pointer", color: GOLD, fontSize: 12, fontWeight: 700, padding: "9px 10px 5px 0", ...style }}>{open ? <>▲ {close}</> : <>▼ {label}</>}</button>
);
/* 見ている日と「最新に戻す」。出し入れしても高さが変わらないように、隠すときも場所は残す */
export const DayBar = ({ date, latest, onReset, note = "", text, label, back = "↩ 最新に戻す" }) => (
  <div data-day-bar style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, minHeight: 28, marginTop: 6 }}>
    <span style={{ fontSize: 13, color: latest ? MUTED : GOLD, fontWeight: 700 }}>📅 {text || ymd(date)}{label ?? (latest ? "（最新）" : " の状態")}{note}</span>
    <SmallBtn onClick={onReset} tabIndex={latest ? -1 : 0} style={{ visibility: latest ? "hidden" : "visible" }}>{back}</SmallBtn>
  </div>
);
