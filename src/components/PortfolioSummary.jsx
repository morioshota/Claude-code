/* 💼 保有資産のまとめ(図鑑のヘッダー)  2026-09末
   参考株価(遅延)×保有情報の事実を通貨ごとに集計する。為替換算・良し悪しの判定・推奨はしない。
   ＋と−は資産の推移(AssetHistory)と同じ2色(空色/薄紫)。タップで分析タブの推移へ */
import { useState } from "react";
import { Fit } from "./ui.jsx";
import { fmtMoney, fmtPct } from "../lib/holdings.js";
import { summarize } from "../lib/portfolio.js";
import { daySummary, dayTotalJpy, splitFresh, fmtDayPct } from "../lib/daily.js";
import { useUsdJpy, sumJpy, useUsMoney } from "../lib/fx.js";
import { totalAssets } from "../lib/assets.js";
import { Row, FoldBtn, CurBtn, glow, MARKET, STOCKS, FUND, TOTAL, signCol } from "./parts.jsx";
import { ymd, today } from "../lib/util.js";

const PLUS = "#7dd3fc", MINUS = "#c4b5fd";
/* 今日の列: 合計に入っているぶんは、＋−の色のまま数字をほんのり光らせる(動かさない)。入っていないぶんは灰色＋「前回」(2027-01・オーナー承認) */
const OFF = "#8b93b8";
const mono = "'DotGothic16', ui-monospace, monospace";

/* 折りたたんだときの表(💼保有資産・💰始めてからの損益で共用)。1列目は大きく、2・3列目は色つき＋小さい％。▼か、行き先の無い数字を押すと開く */
export function FoldRows({ top, heads, rows, onOpen, label, empty, note }) {
  return (
    <div data-fold style={{ borderRadius: 14, padding: "8px 12px 7px", marginBottom: 8, background: "#0e1122", border: "1.5px solid #2a3050" }}>
      {top}
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.2fr) minmax(0,1.15fr) minmax(0,1fr) 18px", gap: "5px 10px", alignItems: "end" }}>
        {heads.map((h) => <Fit key={h} max={10} style={{ color: "#8b93b8" }}>{h}</Fit>)}
        <button onClick={onOpen} aria-label={label} className="kzHit" style={{ all: "unset", cursor: "pointer", color: "#ffd166", fontSize: 12, textAlign: "right", padding: "2px 0 8px", margin: "-2px 0 -8px" }}>▼</button>
        {empty && <span style={{ gridColumn: "1 / -1", fontSize: 12, color: "#8088ad" }}>{empty}</span>}
        {rows.map((r) => r.cells.map((c, i) => (
          <div key={r.key + i} className={c.cls} data-cell={`${r.key}-${i}`} data-lit-day={c.lit || undefined} onClick={c.onClick || onOpen} style={{ cursor: "pointer", minWidth: 0, gridColumn: i === 2 ? "3 / 5" : undefined, color: c.color || "#f2f4ff", ...(c.lit ? { ...glow(c.color), fontWeight: 700 } : {}) }}>
            {c.top && <div style={{ display: "flex", alignItems: "center", gap: 4 }}><div style={{ flex: "0 1 auto", width: 62, minWidth: 0 }}><Fit max={10.5} style={{ color: "#c7cdec", fontWeight: 700 }}>{c.top}</Fit></div>{c.extra}</div>}
            <Fit max={i === 0 ? 16 : 12.5} style={i === 0 ? { fontFamily: mono } : undefined}>{c.main}</Fit>
            {c.sub && <Fit max={10.5} style={i === 0 ? { color: "#8b93b8" } : undefined}>{c.sub}</Fit>}
          </div>
        )))}
      </div>
      {note && <div style={{ fontSize: 10.5, color: "#8088ad", marginTop: 3 }}>{note}</div>}
    </div>
  );
}

export function PortfolioSummary({ stocks, quotes, onOpen, onOpenToday, fund, onOpenTotal, onOpenFund }) {
  const [open, setOpen] = useState(false); // くわしい内わけを開いているか
  const { list, missing, held } = summarize(stocks, quotes);
  const daySums = daySummary(stocks, quotes);
  const old = new Set(splitFresh(daySums).stale.map((d) => d.currency)); // 新しい取引がなく、今日の合計に入れていない市場
  const days = Object.fromEntries(daySums.map((d) => [d.currency, d]));
  // 円とドルの両方があるときだけ、参考レートで円にそろえた合計を出す(lib/fx.js)
  const both = list.some((c) => c.currency === "USD") && list.some((c) => c.currency === "JPY");
  const fx = useUsdJpy(list.some((c) => c.currency === "USD")), us = useUsMoney(fx), m = us.m;
  const comb = both && fx ? (() => {
    const pick = (k) => Object.fromEntries(list.map((c) => [c.currency, c[k]]));
    const value = sumJpy(pick("value"), fx.rate), cost = sumJpy(pick("cost"), fx.rate), pnl = sumJpy(pick("pnl"), fx.rate), base = sumJpy(pick("base"), fx.rate);
    return { value, cost, pnl, pct: base ? (pnl / base) * 100 : 0 };
  })() : null;
  const combDay = comb ? dayTotalJpy(daySums, fx.rate) : null;
  // 🌳積立を登録していれば、いちばん上に総資産(個別株＋積立)を1行
  const all = fund && fund.items.length ? totalAssets({ stocks, quotes, fund, rate: fx ? fx.rate : null }) : null;
  const inDay = (cur) => !old.has(cur) && !(cur === "USD" && all && all.noRate), many = list.length + (all ? 1 : 0) > 1; // 1つしか無いときは、光らせて区別する必要がない
  const dayCell = (d, cur, on) => ({ cls: us.cls(cur), main: m(d.pnl, cur, true), sub: `${fmtDayPct(d.pct)}${d.date ? `（${+d.date.slice(5, 7)}/${+d.date.slice(8, 10)}${on ? "" : "・前回"}）` : ""}`, color: on ? (d.pnl < 0 ? MINUS : PLUS) : OFF, lit: on && many, onClick: onOpenToday });
  const top = all && (
    <div data-total-line role="button" onClick={(e) => { e.stopPropagation(); onOpenTotal(); }} style={{ cursor: "pointer", display: "grid", gridTemplateColumns: "auto minmax(0,1fr) auto", gap: 10, alignItems: "baseline", paddingBottom: 6, marginBottom: 6, borderBottom: "1px solid #2a3050" }}>
      <span style={{ fontSize: 10.5, color: "#5eead4", fontWeight: 700 }}>{TOTAL}</span><Fit max={18} style={{ fontFamily: mono, color: "#f2f4ff" }}>{fmtMoney(all.value, "JPY")}</Fit>
      {daySums.length || !held ? <span data-total-day role="button" onClick={(e) => { e.stopPropagation(); onOpenToday(); }} style={{ fontSize: 10.5, color: "#8b93b8", textAlign: "right", whiteSpace: "nowrap" }}>{all.noRate ? "ドル株を除く " : "今日 "}<b style={{ fontSize: 13, color: signCol(all.day), ...glow(signCol(all.day)) }}>{fmtMoney(all.day, "JPY", true)}</b> ›</span> : <span style={{ fontSize: 10.5, color: "#8b93b8" }}>個別株＋積立 ›</span>}
    </div>
  );
  if (held === 0 && !all) return null;
  // 🌳 積立の行。基準価額は夜に決まるので、いつのぶんかを添える
  const fd = all ? { pct: fund.value > fund.dayPnl ? (fund.dayPnl / (fund.value - fund.dayPnl)) * 100 : 0 } : null;
  const fundRow = all && { key: "fund", cells: [
    { main: fmtMoney(fund.value, "JPY"), top: FUND, onClick: onOpenFund },
    { main: fmtMoney(fund.pnl, "JPY", true), sub: fmtPct(fund.cost > 0 ? (fund.pnl / fund.cost) * 100 : 0), color: fund.pnl >= 0 ? PLUS : MINUS, onClick: onOpenFund },
    dayCell({ pnl: fund.dayPnl, pct: fd.pct, date: fund.date }, "JPY", all.dayIn),
  ] };
  // ふだんは通貨ごとに1行(評価額・含み損益・今日)。▼で従来のくわしい表示
  if (!open) return (
    <FoldRows top={top} onOpen={() => setOpen(true)} label="保有資産をくわしく" heads={["評価額（参考）", "含み損益・取得額比", "📅 今日"]}
      empty={list.length || !held ? "" : "参考株価を取得中…"}
      rows={[...list.map((c) => { const d = days[c.currency]; return { key: c.currency, cells: [
        { cls: us.cls(c.currency), main: m(c.value, c.currency), top: all || list.length > 1 || c.currency === "USD" ? MARKET[c.currency] : "", extra: c.currency === "USD" && <CurBtn small us={us} />, onClick: onOpen },
        { cls: us.cls(c.currency), main: m(c.pnl, c.currency, true), sub: fmtPct(c.pct), color: c.pnl >= 0 ? PLUS : MINUS, onClick: onOpen },
        d ? dayCell(d, c.currency, inDay(c.currency)) : { main: "—", color: OFF, onClick: onOpenToday },
      ] }; }), ...(fundRow ? [fundRow] : [])]} />
  );
  /* 開いたとき: 個別株の合計(日本株＋米国株) → 日本株 → 米国株 → 積立。
     ⚠ 個別株の合計に積立は足さない(足したものは、いちばん上の総資産)。以前は「円とドルの合計」という名前で、総資産と紛らわしかった(オーナー指摘) */
  const block = ({ key, label, head, value, cur, pnl, pct, cost, day, extra, onClick, first }) => (
    <div key={key} data-asset-block={key} className={us.cls(cur)} onClick={(e) => { e.stopPropagation(); if (onClick) onClick(); }} style={{ cursor: "pointer", ...(first ? { marginTop: 2 } : { marginTop: 10, paddingTop: 9, borderTop: "1px dashed #2a3050" }) }}>
      <div style={{ fontSize: 12, color: "#c7cdec", fontWeight: 700 }}>{label} ›{head && <span style={{ marginLeft: 10 }}>{head}</span>}</div>
      <Fit max={18} style={{ fontFamily: mono, color: "#f2f4ff" }}>{m(value, cur)}</Fit>
      <Row label="含み損益（取得額比）" color={signCol(pnl)}>{`${m(pnl, cur, true)}（${fmtPct(pct)}）`}</Row>
      <Row label="取得額">{m(cost, cur)}</Row>
      {day && <Row lit={!day.off} label={`${day.label}${day.off ? "・前回" : ""}`} color={day.off ? OFF : signCol(day.pnl)}>{`${m(day.pnl, cur, true)}（${fmtDayPct(day.pct)}）`}</Row>}
      {extra}
    </div>
  );
  const mdOf = (d) => (d ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}` : ""), dayLabel = (d) => (d === today() ? "今日" : `${mdOf(d)} の増減`);
  const tug = (c) => (<>
    <div style={{ display: "flex", height: 7, borderRadius: 4, overflow: "hidden", marginTop: 6, background: "#1b2140" }}>
      <i style={{ width: `${(c.gain / (c.gain - c.loss || 1)) * 100}%`, background: PLUS }} /><i style={{ width: `${(-c.loss / (c.gain - c.loss || 1)) * 100}%`, background: MINUS }} />
    </div>
    <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "0 12px", fontSize: 12, marginTop: 3, color: "#8b93b8" }}>
      <span><b style={{ color: PLUS }}>含み益 {c.gainN}銘柄</b> {m(c.gain, c.currency, true)}</span><span><b style={{ color: MINUS }}>含み損 {c.lossN}銘柄</b> {m(c.loss, c.currency, true)}</span>
    </div>
  </>);
  return (
    <div data-open-assets style={{ marginBottom: 8, borderRadius: 14, padding: "10px 12px", background: "#0e1122", border: "1.5px solid #2a3050", fontVariantNumeric: "tabular-nums" }}>
      {top}
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: comb || list.length ? -24 : 0 }}><FoldBtn open onClick={() => setOpen(false)} style={{ padding: "2px 0 6px 12px", position: "relative", zIndex: 1 }} /></div>
      {list.length === 0 && held > 0 && <div style={{ fontSize: 12, color: "#8088ad", marginTop: 4 }}>参考株価を取得中…</div>}
      {comb && block({ key: "stocks", label: STOCKS, value: comb.value, cur: "JPY", pnl: comb.pnl, pct: comb.pct, cost: comb.cost, first: true, onClick: onOpen, day: combDay && { ...combDay, label: "直近の増減" },
        extra: <div style={{ fontSize: 10.5, color: "#8088ad", marginTop: 3, lineHeight: 1.6 }}>{MARKET.JPY}＋{MARKET.USD}・円換算{combDay ? `（${combDay.dates} の値動き）` : ""}。{combDay && combDay.note ? `${combDay.note}。` : ""}1ドル＝{fx.rate.toFixed(2)}円（{ymd(fx.date)} {fx.time}・遅延）で、取得額も今のレートで直した目安です</div> })}
      {list.map((c, i) => { const d = days[c.currency]; return block({ key: c.currency, label: MARKET[c.currency] || c.currency, head: c.currency === "USD" && <CurBtn us={us} />, value: c.value, cur: c.currency, pnl: c.pnl, pct: c.pct, cost: c.cost, first: !comb && i === 0, onClick: onOpen, day: d && { ...d, label: dayLabel(d.date), off: !inDay(c.currency) }, extra: <>{c.build > 0 && <><Row label="うち⚖️信用の含み損益" color={signCol(c.mPnl)}>{m(c.mPnl, c.currency, true)}</Row><Row label="⚖️信用の建玉（別）">{m(c.build, c.currency)}</Row></>}{tug(c)}</> }); })}
      {all && block({ key: "fund", label: FUND, value: fund.value, cur: "JPY", pnl: fund.pnl, pct: fund.cost > 0 ? (fund.pnl / fund.cost) * 100 : 0, cost: fund.cost, first: !list.length, onClick: onOpenFund, day: { pnl: fund.dayPnl, pct: fd.pct, label: dayLabel(fund.date), off: !all.dayIn } })}
      <div style={{ fontSize: 10.5, color: "#8088ad", marginTop: 8 }}>
        株価は遅延データ{!comb && fx ? `。円で見るときは1ドル＝${fx.rate.toFixed(2)}円（${ymd(fx.date)} ${fx.time}・遅延）で直した目安` : ""}{all ? "、積立は公表された基準価額" : ""}{missing > 0 ? `・株価未取得 ${missing}銘柄` : ""}{list.some((c) => c.build > 0) ? "。信用の建玉は評価額・取得額に入れず、含み損益だけを足しています" : ""}
      </div>
    </div>
  );
}
