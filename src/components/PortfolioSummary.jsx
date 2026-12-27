/* 💼 保有資産のまとめ(図鑑のヘッダー)  2026-09末
   参考株価(遅延)×保有情報の事実を通貨ごとに集計する。為替換算・良し悪しの判定・推奨はしない。
   ＋と−は資産の推移(AssetHistory)と同じ2色(空色/薄紫)。タップで分析タブの推移へ */
import { useState } from "react";
import { Fit } from "./ui.jsx";
import { fmtMoney, fmtPct } from "../lib/holdings.js";
import { summarize } from "../lib/portfolio.js";
import { daySummary, dayTotalJpy, fmtDayPct } from "../lib/daily.js";
import { useUsdJpy, sumJpy } from "../lib/fx.js";
import { totalAssets } from "../lib/assets.js";
import { ymd } from "../lib/util.js";

const PLUS = "#7dd3fc", MINUS = "#c4b5fd";
const mono = "'DotGothic16', ui-monospace, monospace";

/* 折りたたんだときの表(💼保有資産・💰始めてからの損益で共用)。1列目は大きく、2・3列目は色つき＋小さい％。▼か、行き先の無い数字を押すと開く */
export function FoldRows({ top, heads, rows, onOpen, label, empty, note }) {
  return (
    <div data-fold style={{ borderRadius: 12, padding: "8px 12px 7px", marginBottom: 8, background: "#0e1122", border: "1.5px solid #252b48" }}>
      {top}
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.2fr) minmax(0,1.15fr) minmax(0,1fr) 18px", gap: "3px 10px", alignItems: "start" }}>
        {heads.map((h) => <Fit key={h} max={10} style={{ color: "#8b93b8" }}>{h}</Fit>)}
        <button onClick={onOpen} aria-label={label} style={{ all: "unset", cursor: "pointer", color: "#ffd166", fontSize: 12, textAlign: "right", padding: "2px 0 8px", margin: "-2px 0 -8px" }}>▼</button>
        {empty && <span style={{ gridColumn: "1 / -1", fontSize: 11.5, color: "#5b6284" }}>{empty}</span>}
        {rows.map((r) => r.cells.map((c, i) => (
          <div key={r.key + i} onClick={c.onClick || onOpen} style={{ cursor: "pointer", minWidth: 0, gridColumn: i === 2 ? "3 / 5" : undefined, color: c.color || "#f2f4ff" }}>
            <Fit max={i === 0 ? 16 : 12.5} style={i === 0 ? { fontFamily: mono } : undefined}>{c.main}</Fit>
            {c.sub && <Fit max={10.5}>{c.sub}</Fit>}
          </div>
        )))}
      </div>
      {note && <div style={{ fontSize: 9.5, color: "#5b6284", marginTop: 3 }}>{note}</div>}
    </div>
  );
}

export function PortfolioSummary({ stocks, quotes, onOpen, onOpenToday, fund, onOpenTotal }) {
  const [open, setOpen] = useState(false); // くわしい内わけを開いているか
  const { list, missing, held } = summarize(stocks, quotes);
  const daySums = daySummary(stocks, quotes);
  const days = Object.fromEntries(daySums.map((d) => [d.currency, d]));
  // 円とドルの両方があるときだけ、参考レートで円にそろえた合計を出す(lib/fx.js)
  const both = list.some((c) => c.currency === "USD") && list.some((c) => c.currency === "JPY");
  const fx = useUsdJpy(both || (!!fund && list.some((c) => c.currency === "USD")));
  const comb = both && fx ? (() => {
    const pick = (k) => Object.fromEntries(list.map((c) => [c.currency, c[k]]));
    const value = sumJpy(pick("value"), fx.rate), cost = sumJpy(pick("cost"), fx.rate), pnl = sumJpy(pick("pnl"), fx.rate);
    return { value, cost, pnl, pct: cost ? (pnl / cost) * 100 : 0 };
  })() : null;
  const combDay = comb ? dayTotalJpy(daySums, fx.rate) : null;
  // 🌳積立を登録していれば、いちばん上に総資産(個別株＋積立)を1行
  const all = fund && fund.items.length ? totalAssets({ stocks, quotes, fund, rate: fx ? fx.rate : null }) : null;
  const top = all && (
    <div data-total-line role="button" onClick={(e) => { e.stopPropagation(); onOpenTotal(); }} style={{ cursor: "pointer", display: "grid", gridTemplateColumns: "auto minmax(0,1fr) auto", gap: 10, alignItems: "baseline", paddingBottom: 6, marginBottom: 6, borderBottom: "1px solid #252b48" }}>
      <span style={{ fontSize: 10.5, color: "#5eead4", fontWeight: 700 }}>🌳 総資産</span><Fit max={18} style={{ fontFamily: mono, color: "#f2f4ff" }}>{fmtMoney(all.value, "JPY")}</Fit>
      <span style={{ fontSize: 10.5, color: "#8b93b8" }}>{all.noRate ? "ドル株を除く ›" : "個別株＋積立 ›"}</span>
    </div>
  );
  if (held === 0) return top ? <div style={{ borderRadius: 12, padding: "8px 12px 2px", marginBottom: 8, background: "#0e1122", border: "1.5px solid #252b48" }}>{top}</div> : null;
  // ふだんは通貨ごとに1行(評価額・含み損益・今日)。▼で従来のくわしい表示
  if (!open) return (
    <FoldRows top={top} onOpen={() => setOpen(true)} label="保有資産をくわしく" heads={[top ? "💼 個別株の評価額" : "💼 評価額（参考）", "含み損益・取得額比", "📅 今日"]}
      empty={list.length ? "" : "参考株価を取得中…"}
      rows={list.map((c) => { const d = days[c.currency]; return { key: c.currency, cells: [
        { main: fmtMoney(c.value, c.currency), onClick: onOpen },
        { main: fmtMoney(c.pnl, c.currency, true), sub: fmtPct(c.pct), color: c.pnl >= 0 ? PLUS : MINUS, onClick: onOpen },
        { main: d ? fmtMoney(d.pnl, c.currency, true) : "—", sub: d ? fmtDayPct(d.pct) : "", color: d && d.pnl < 0 ? MINUS : PLUS, onClick: onOpenToday },
      ] }; })} />
  );
  return (
    <div onClick={onOpen} role="button" title="分析タブで資産の推移を見る"
      style={{ marginBottom: 8, cursor: onOpen ? "pointer" : "default", borderRadius: 12, padding: "10px 12px", background: "#0e1122", border: "1.5px solid #252b48" }}>
      {top}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11, color: "#8b93b8" }}>
        <span style={{ fontFamily: mono, letterSpacing: 1 }}>💼 保有資産{all ? "（個別株）" : ""}</span>
        <span style={{ fontSize: 10.5 }}>{onOpen && "推移を見る ›"}<button onClick={(e) => { e.stopPropagation(); setOpen(false); }} style={{ all: "unset", cursor: "pointer", color: "#ffd166", marginLeft: 12, padding: "2px 4px" }}>▲ たたむ</button></span>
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
          {combDay && (
            <div data-comb-day onClick={(e) => { if (onOpenToday) { e.stopPropagation(); onOpenToday(); } }}
              style={{ fontSize: 12, color: "#dfe4ff", margin: "3px 0", fontVariantNumeric: "tabular-nums" }}>
              📅 今日 <b>{fmtMoney(combDay.pnl, "JPY", true)}</b>
              <span style={{ color: "#8b93b8" }}>（{fmtDayPct(combDay.pct)}）＋{combDay.upN}・−{combDay.downN}銘柄 ›</span>
              <div style={{ fontSize: 10.5, color: "#8b93b8" }}>{combDay.dates} の値動き</div>
            </div>
          )}
          <div style={{ fontSize: 9.5, color: "#5b6284" }}>1ドル＝{fx.rate.toFixed(2)}円（{ymd(fx.date)} {fx.time}・遅延）で換算。取得額も今のレートで換算した目安です</div>
        </div>
      )}
      <div style={{ fontSize: 9.5, color: "#5b6284", marginTop: 6 }}>
        参考株価（遅延）による集計・通貨ごと{both ? "（合計は参考レートで円換算）" : "（為替換算なし）"}{missing > 0 ? `・株価未取得 ${missing}銘柄` : ""}
      </div>
    </div>
  );
}
