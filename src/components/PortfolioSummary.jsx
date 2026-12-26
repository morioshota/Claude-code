/* 💼 保有資産のまとめ(図鑑のヘッダー)  2026-09末
   参考株価(遅延)×保有情報の事実を通貨ごとに集計する。為替換算・良し悪しの判定・推奨はしない。
   ＋と−は資産の推移(AssetHistory)と同じ2色(空色/薄紫)。タップで分析タブの推移へ */
import { useState } from "react";
import { fmtMoney, fmtPct } from "../lib/holdings.js";
import { summarize } from "../lib/portfolio.js";
import { daySummary, fmtDayPct } from "../lib/daily.js";
import { useUsdJpy, sumJpy } from "../lib/fx.js";

const PLUS = "#7dd3fc", MINUS = "#c4b5fd";
const mono = "'DotGothic16', ui-monospace, monospace";

export function PortfolioSummary({ stocks, quotes, onOpen, onOpenToday }) {
  const [open, setOpen] = useState(false); // くわしい内わけを開いているか
  const { list, missing, held } = summarize(stocks, quotes);
  const days = Object.fromEntries(daySummary(stocks, quotes).map((d) => [d.currency, d]));
  // 円とドルの両方があるときだけ、参考レートで円にそろえた合計を出す(lib/fx.js)
  const both = list.some((c) => c.currency === "USD") && list.some((c) => c.currency === "JPY");
  const fx = useUsdJpy(both);
  const comb = both && fx ? (() => {
    const pick = (k) => Object.fromEntries(list.map((c) => [c.currency, c[k]]));
    const value = sumJpy(pick("value"), fx.rate), cost = sumJpy(pick("cost"), fx.rate), pnl = sumJpy(pick("pnl"), fx.rate);
    return { value, cost, pnl, pct: cost ? (pnl / cost) * 100 : 0 };
  })() : null;
  if (held === 0) return null;
  // ふだんは通貨ごとに1行(時価・含み損益・今日)。▼で従来のくわしい表示
  if (!open) return (
    <div style={{ borderRadius: 12, padding: "8px 12px 7px", marginBottom: 8, background: "#0e1122", border: "1.5px solid #252b48", fontVariantNumeric: "tabular-nums" }}>
      <div style={{ display: "grid", gridTemplateColumns: "1.15fr 1.15fr 1fr auto", gap: "2px 10px", alignItems: "baseline" }}>
        <span style={{ fontSize: 10, color: "#8b93b8" }}>💼 時価（参考）</span><span style={{ fontSize: 10, color: "#8b93b8" }}>含み損益・取得額比</span><span style={{ fontSize: 10, color: "#8b93b8" }}>📅 今日</span>
        <button onClick={() => setOpen(true)} aria-label="保有資産をくわしく" style={{ all: "unset", cursor: "pointer", color: "#ffd166", fontSize: 11, padding: "0 2px" }}>▼</button>
        {list.length === 0 && <span style={{ gridColumn: "1 / -1", fontSize: 11.5, color: "#5b6284" }}>参考株価を取得中…</span>}
        {list.map((c) => [
          <span key={c.currency + 1} onClick={onOpen} style={{ cursor: "pointer", fontFamily: mono, fontSize: 16, color: "#f2f4ff" }}>{fmtMoney(c.value, c.currency)}</span>,
          <span key={c.currency + 2} onClick={onOpen} style={{ cursor: "pointer", fontSize: 12, color: c.pnl >= 0 ? PLUS : MINUS }}>{fmtMoney(c.pnl, c.currency, true)}<span style={{ display: "block", fontSize: 10.5 }}>{fmtPct(c.pct)}</span></span>,
          <span key={c.currency + 3} onClick={onOpenToday} style={{ cursor: "pointer", gridColumn: "3 / 5", fontSize: 12, color: days[c.currency] && days[c.currency].pnl < 0 ? MINUS : PLUS }}>{days[c.currency] ? <>{fmtMoney(days[c.currency].pnl, c.currency, true)}<span style={{ display: "block", fontSize: 10.5 }}>{fmtDayPct(days[c.currency].pct)}</span></> : "—"}</span>,
        ])}
      </div>
    </div>
  );
  return (
    <div onClick={onOpen} role="button" title="分析タブで資産の推移を見る"
      style={{ marginBottom: 8, cursor: "pointer", borderRadius: 12, padding: "10px 12px", background: "#0e1122", border: "1.5px solid #252b48" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11, color: "#8b93b8" }}>
        <span style={{ fontFamily: mono, letterSpacing: 1 }}>💼 保有資産</span>
        <span style={{ fontSize: 10.5 }}>推移を見る ›<button onClick={(e) => { e.stopPropagation(); setOpen(false); }} style={{ all: "unset", cursor: "pointer", color: "#ffd166", marginLeft: 12, padding: "2px 4px" }}>▲ たたむ</button></span>
      </div>
      {list.length === 0 && <div style={{ fontSize: 11.5, color: "#5b6284", marginTop: 4 }}>参考株価を取得中…</div>}
      {list.map((c) => {
        const tug = c.gain - c.loss || 1;
        return (
          <div key={c.currency} style={{ marginTop: 6 }}>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "0 12px" }}>
              <span style={{ fontFamily: mono, fontSize: 20, color: "#f2f4ff", fontVariantNumeric: "tabular-nums" }}>{fmtMoney(c.value, c.currency)}</span>
              <span style={{ fontSize: 12.5, color: "#f2f4ff", fontVariantNumeric: "tabular-nums" }}>
                含み損益 <b>{fmtMoney(c.pnl, c.currency, true)}</b><span style={{ color: "#8b93b8" }}>（取得額比 {fmtPct(c.pct)}）</span>
              </span>
              <span style={{ fontSize: 11, color: "#8b93b8" }}>取得額 {fmtMoney(c.cost, c.currency)}</span>
            </div>
            {days[c.currency] && (
              <div onClick={(e) => { if (onOpenToday) { e.stopPropagation(); onOpenToday(); } }}
                style={{ fontSize: 12, color: "#dfe4ff", marginTop: 3, fontVariantNumeric: "tabular-nums" }}>
                📅 今日 <b>{fmtMoney(days[c.currency].pnl, c.currency, true)}</b>
                <span style={{ color: "#8b93b8" }}>（{fmtDayPct(days[c.currency].pct)}）＋{days[c.currency].upN}・−{days[c.currency].downN}銘柄 ›</span>
              </div>
            )}
            <div style={{ display: "flex", height: 7, borderRadius: 4, overflow: "hidden", marginTop: 6, background: "#1b2140" }}>
              <div style={{ width: `${(c.gain / tug) * 100}%`, background: PLUS }} />
              <div style={{ width: `${(-c.loss / tug) * 100}%`, background: MINUS }} />
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "2px 12px", fontSize: 11, marginTop: 4, fontVariantNumeric: "tabular-nums" }}>
              <span style={{ color: PLUS }}>含み益 {c.gainN}銘柄 <span style={{ color: "#8b93b8" }}>{fmtMoney(c.gain, c.currency, true)}</span></span>
              <span style={{ color: MINUS }}>含み損 {c.lossN}銘柄 <span style={{ color: "#8b93b8" }}>{fmtMoney(c.loss, c.currency, true)}</span></span>
              {c.evenN > 0 && <span style={{ color: "#8b93b8" }}>±0 {c.evenN}銘柄</span>}
            </div>
          </div>
        );
      })}
      {comb && (
        <div style={{ marginTop: 8, paddingTop: 6, borderTop: "1px dashed rgba(255,255,255,.1)" }}>
          <div style={{ fontSize: 10.5, color: "#8b93b8" }}>🌐 円とドルの合計（円換算・参考）</div>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "0 12px", fontVariantNumeric: "tabular-nums" }}>
            <span style={{ fontFamily: mono, fontSize: 17, color: "#f2f4ff" }}>{fmtMoney(comb.value, "JPY")}</span>
            <span style={{ fontSize: 12, color: "#f2f4ff" }}>含み損益 <b>{fmtMoney(comb.pnl, "JPY", true)}</b><span style={{ color: "#8b93b8" }}>（取得額比 {fmtPct(comb.pct)}）</span></span>
            <span style={{ fontSize: 11, color: "#8b93b8" }}>取得額 {fmtMoney(comb.cost, "JPY")}</span>
          </div>
          <div style={{ fontSize: 9.5, color: "#5b6284" }}>1ドル＝{fx.rate.toFixed(2)}円（{fx.date} {fx.time}・遅延）で換算。取得額も今のレートで換算した目安です</div>
        </div>
      )}
      <div style={{ fontSize: 9.5, color: "#5b6284", marginTop: 6 }}>
        参考株価（遅延）による集計・通貨ごと{both ? "（合計は参考レートで円換算）" : "（為替換算なし）"}{missing > 0 ? `・株価未取得 ${missing}銘柄` : ""}
      </div>
    </div>
  );
}
