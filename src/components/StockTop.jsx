/* 💼 個別株の評価額(分析「個別株」のいちばん上)。「全体」「積立」と同じ形=大きい数字＋行(2026-12末・UIの統一)。
   円とドルの両方があれば参考レートで円にそろえた合計を出し、通貨ごとの内わけはたたんでおく。事実だけ・判定なし */
import { useState } from "react";
import { fmtMoney, fmtPct } from "../lib/holdings.js";
import { summarize } from "../lib/portfolio.js";
import { daySummary, dayTotalJpy, splitFresh, fmtDayPct } from "../lib/daily.js";
import { useUsdJpy, sumJpy, useUsMoney } from "../lib/fx.js";
import { ymd, today } from "../lib/util.js";
import { Box, Row, Big, FoldBtn, CurBtn, MARKET, STOCKS, GOLD, PLUS, MINUS, MUTED, signCol } from "./parts.jsx";

const md = (d) => (d ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}` : "");

export function StockTop({ stocks, quotes }) {
  const [open, setOpen] = useState(false);
  const { list, missing, held } = summarize(stocks, quotes), days = daySummary(stocks, quotes);
  const both = list.length > 1, fx = useUsdJpy(list.some((c) => c.currency === "USD")), us = useUsMoney(fx), m = us.m;
  if (!held) return null;
  if (!list.length) return <Box color={GOLD}><div style={{ fontSize: 12, color: MUTED }}>参考株価を取得中…</div></Box>;
  const dayOf = Object.fromEntries(days.map((d) => [d.currency, d]));
  const old = new Set(splitFresh(days).stale.map((d) => d.currency)); // 新しい取引がなく、合計に入れていない市場=灰色＋「前回」
  const dayRow = (d, cur, label, off) => d && <Row lit={!off} label={`${label}${off ? "・前回" : ""}`} color={off ? MUTED : signCol(d.pnl)}>{`${m(d.pnl, cur, true)}（${fmtDayPct(d.pct)}）`}</Row>;
  const dayLabel = (d) => (d && d.date === today() ? "今日" : `${md(d && d.date)} の増減`);
  // ⚖️信用: 評価額には含み損益だけ。建玉(借りて買った金額)は別に見せる
  const margin = (build, pnl, cur) => build > 0 && <div data-margin-rows style={{ marginTop: 6, paddingTop: 4, borderTop: "1px dashed #2a3050" }}>
    <Row label="うち⚖️信用の含み損益" color={signCol(pnl)}>{m(pnl, cur, true)}</Row><Row label="⚖️信用の建玉">{m(build, cur)}</Row>
    <div style={{ fontSize: 10.5, color: "#8088ad", textAlign: "right" }}>建玉（借りて買った金額）は評価額・取得額に入れていません。％は取得額と建玉の合計で割っています</div>
  </div>;
  const one = (c) => (<>
    <Row label="含み損益（取得額比）" color={signCol(c.pnl)}>{`${m(c.pnl, c.currency, true)}（${fmtPct(c.pct)}）`}</Row>
    <Row label="取得額">{m(c.cost, c.currency)}</Row>
    {dayRow(dayOf[c.currency], c.currency, dayLabel(dayOf[c.currency]), old.has(c.currency))}
    {margin(c.build, c.mPnl, c.currency)}
  </>);
  const tug = (c) => (<>
    <div style={{ display: "flex", height: 8, borderRadius: 4, overflow: "hidden", marginTop: 7, background: "#1b2140" }}>
      <i style={{ width: `${(c.gain / (c.gain - c.loss || 1)) * 100}%`, background: PLUS }} /><i style={{ width: `${(-c.loss / (c.gain - c.loss || 1)) * 100}%`, background: MINUS }} />
    </div>
    <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "0 10px", fontSize: 12, marginTop: 3, color: MUTED }}>
      <span><b style={{ color: PLUS }}>含み益 {c.gainN}銘柄</b> {m(c.gain, c.currency, true)}</span><span><b style={{ color: MINUS }}>含み損 {c.lossN}銘柄</b> {m(c.loss, c.currency, true)}</span>
    </div>
  </>);
  const note = <div style={{ fontSize: 10.5, color: "#8088ad", marginTop: 7, lineHeight: 1.6 }}>
    株価は遅延データ{fx ? `。1ドル＝${fx.rate.toFixed(2)}円（${ymd(fx.date)} ${fx.time}・遅延）で換算した目安で、取得額も今のレートで直しています` : ""}{missing ? `。株価を取れない${missing}銘柄は入っていません` : ""}
  </div>;
  if (!both || !fx) return <Box color={GOLD} data-stock-top>{list.map((c, i) => <div key={c.currency} className={us.cls(c.currency)} style={i ? { marginTop: 12, paddingTop: 10, borderTop: "1px dashed #2a3050" } : undefined}><Big label={<>{both ? MARKET[c.currency] : "📈 個別株の評価額"}{c.currency === "USD" && <span style={{ marginLeft: 10 }}><CurBtn us={us} /></span>}</>}>{m(c.value, c.currency)}</Big>{one(c)}{tug(c)}</div>)}{note}</Box>;
  const pick = (k) => sumJpy(Object.fromEntries(list.map((c) => [c.currency, c[k]])), fx.rate);
  const pnl = pick("pnl"), cost = pick("cost"), base = pick("base"), day = dayTotalJpy(days, fx.rate);
  return (
    <Box color={GOLD} data-stock-top>
      <Big label={`${STOCKS}（円換算）`}>{fmtMoney(pick("value"), "JPY")}</Big>
      <Row label="含み損益（取得額比）" color={signCol(pnl)}>{`${fmtMoney(pnl, "JPY", true)}（${base ? fmtPct((pnl / base) * 100) : "—"}）`}</Row>
      <Row label="取得額">{fmtMoney(cost, "JPY")}</Row>
      {day && <div data-comb-day>{dayRow(day, "JPY", "直近の増減")}<div style={{ fontSize: 10.5, color: "#8088ad", textAlign: "right" }}>{day.dates} の値動き{day.note && <><br />{day.note}</>}</div></div>}
      {margin(pick("build"), pick("mPnl"), "JPY")}
      <FoldBtn open={open} label="日本株・米国株に分けて見る" onClick={() => setOpen(!open)} aria-label={open ? "たたむ" : "保有資産をくわしく"} />
      {open && list.map((c) => <div key={c.currency} data-stock-cur={c.currency} className={us.cls(c.currency)} style={{ marginTop: 4, paddingTop: 7, paddingBottom: 6, borderTop: "1px dashed #2a3050" }}><Row label={<b style={{ color: "#f2f4ff" }}>{MARKET[c.currency]}{c.currency === "USD" && <span style={{ marginLeft: 10 }}><CurBtn us={us} /></span>}</b>}>{m(c.value, c.currency)}</Row>{one(c)}{tug(c)}</div>)}
      {note}
    </Box>
  );
}
