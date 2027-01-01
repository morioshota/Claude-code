/* 銘柄分析: 指標カード・株価チャート・市場の見方(第三者の評価)

   方針(CLAUDE.md): 表示するのは事実の数値のみ。
   - 「割安/割高」「買い時」等の判定・色分けは一切しない(数値の提示のみ)
   - チャートは単一色で描き、騰落の色分け・矢印は入れない
   - 目標株価とアナリスト評価は「第三者の意見」という事実として載せ、
     アプリからの推奨ではない旨を必ず併記する(2026-07オーナー承認) */

import { TotalPnl } from "./TotalPnl.jsx";
import { useState, useEffect, useRef } from "react";
import { Creature, TypeChip, btnStyle, Help, Fit } from "./ui.jsx";
import { AssetHistory } from "./AssetHistory.jsx";
import { SectionFx, PAGE_FX_RANK } from "./SectionFx.jsx";
import { fetchQuote } from "../lib/quotes.js";
import { earningsOf, fetchEarningsMoves, moveOf } from "../lib/earnings.js";
import { fmtMoney, fmtPct, stopLossRuleOf } from "../lib/holdings.js";
import { myTradesOf } from "../lib/portfolio.js";
import { TYPES } from "../data/constants.js";
import { SmallBtn } from "./parts.jsx";
import {
  METRIC_GROUPS, METRIC_BY_KEY, ALL_METRIC_KEYS, RATING_LABEL, CHART_RANGES,
  fetchFundamentals, fetchChart, mergeMetrics, fmtMetric, inputHintOf, parseManual, toManualInput,
} from "../lib/fundamentals.js";

/* ---- 株価チャート(単一色の折れ線。騰落の色分けはしない) ---- */

function PriceChart({ stock, color, reload }) {
  const [range, setRange] = useState("1y");
  const [data, setData] = useState(null);
  const [state, setState] = useState("loading"); // loading|ok|none
  const [hover, setHover] = useState(null);
  const svgRef = useRef(null);
  const forcedRef = useRef(0); // 「更新」1回につき1度だけキャッシュを無視する
  const boxRef = useRef(null);
  const [boxW, setBoxW] = useState(340);
  const [moves, setMoves] = useState({}); // 決算日をはさんだ値動き { [date]: {before, after} }
  const [pick, setPick] = useState(null); // 一覧でタップした決算日
  const [showList, setShowList] = useState(false);

  // 表示幅に合わせて実寸で描く(縮小表示だと文字が潰れるため)
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => setBoxW(Math.floor(el.clientWidth));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [state]);

  useEffect(() => {
    let alive = true;
    const force = reload > forcedRef.current;
    forcedRef.current = Math.max(forcedRef.current, reload);
    setState("loading");
    setHover(null);
    fetchChart(stock, range, { force }).then((d) => {
      if (!alive) return;
      setData(d);
      setState(d ? "ok" : "none");
    });
    return () => { alive = false; };
  }, [stock.id, stock.code, range, reload]);

  // 表示中の期間に入っている決算日(🗓決算日の欄 = stock.earnings)。値動きは日足から別に取る(チャートは間引いてあるため)
  const first = data && data.points.length ? data.points[0][0] : "", lastD = data && data.points.length ? data.points[data.points.length - 1][0] : "";
  const earnIn = earningsOf(stock).map((e) => e.date).filter((d) => d >= first && d <= lastD);
  const earnSig = earnIn.join(",");
  useEffect(() => {
    let alive = true;
    if (!earnSig) { setMoves({}); return undefined; }
    fetchEarningsMoves(stock, earnSig.split(","), { force: reload > 0 }).then((m) => { if (alive) setMoves(m); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stock.id, earnSig, reload]);

  const rangeBar = (
    <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
      {CHART_RANGES.map((r) => (
        <button key={r.key} onClick={() => setRange(r.key)} style={{
          all: "unset", cursor: "pointer", padding: "3px 10px", borderRadius: 8, fontSize: 12, fontWeight: 700,
          border: `1px solid ${range === r.key ? color : "#2a3050"}`,
          background: range === r.key ? `${color}1f` : "transparent",
          color: range === r.key ? color : "#8b93b8",
        }}>{r.label}</button>
      ))}
    </div>
  );

  if (state !== "ok" || !data) {
    return (
      <div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
          <span style={{ fontSize: 12, color: "#8b93b8", fontWeight: 700 }}>株価推移</span>
          {rangeBar}
        </div>
        <div style={{ height: 150, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, color: "#8088ad", border: "1px dashed #262d4d", borderRadius: 10 }}>
          {state === "loading" ? "読み込み中…" : "この銘柄の株価データは取得できませんでした"}
        </div>
      </div>
    );
  }

  /* ⚠ 以前は viewBox(600幅) を width:100% に縮めていたため、スマホでは文字が約5pxまで
     潰れて読めなかった。いまは実際の表示幅(ResizeObserver)で、そのままのピクセル寸法で描く */
  const pts = data.points;
  const W = Math.max(260, boxW), H = 210, PADL = 8, PADR = 58, PADT = 16, PADB = 26;
  const vals = pts.map((p) => p[1]);
  const lo0 = Math.min(...vals), hi0 = Math.max(...vals);
  const iLo = vals.indexOf(lo0), iHi = vals.indexOf(hi0);
  // 平均取得単価(保有時)。表示範囲の近くにあるときだけ範囲に含めて線を引く(遠いと線が潰れるため)
  const avg = stock.status === "hold" && Number(stock.avgPrice) > 0 ? Number(stock.avgPrice) : null;
  const span0 = hi0 - lo0 || hi0 * 0.02 || 1;
  const showAvg = avg !== null && avg > lo0 - span0 * 0.35 && avg < hi0 + span0 * 0.35;
  // 自分で決めた線(2026-12): 撤退ライン/にげるライン(保有中)と、指値(ウォッチ中)。表示範囲から遠いものは線を引かず、下に文字で出す
  const rule = stock.status === "hold" ? stopLossRuleOf(stock) : null;
  const myLines = [
    ...(rule ? [{ v: rule.price, label: rule.kind === "price" ? "撤退ライン" : `にげるライン ${rule.pct}%`, color: "#fca5a5" }] : []),
    ...(stock.status === "watch" && stock.plan && Array.isArray(stock.plan.entries) ? stock.plan.entries.filter((e) => Number(e.price) > 0).map((e) => ({ v: Number(e.price), label: `指値 ${e.label || ""}`.trim(), color: "#5eead4" })) : []),
  ].map((l) => ({ ...l, near: l.v > lo0 - span0 * 0.35 && l.v < hi0 + span0 * 0.35 }));
  const trades = myTradesOf(stock).filter((t) => t.date >= pts[0][0] && t.date <= pts[pts.length - 1][0] && t.price > 0);
  // 売買の値も範囲に入れる(遠すぎる値は上下の端に置く)
  const inR = [...(showAvg ? [avg] : []), ...myLines.filter((l) => l.near).map((l) => l.v), ...trades.map((t) => t.price).filter((v) => v > lo0 - span0 * 0.35 && v < hi0 + span0 * 0.35)];
  const lo1 = Math.min(lo0, ...inR), hi1 = Math.max(hi0, ...inR);
  const { ticks, lo, hi } = niceTicks(lo1, hi1, 4);
  const span = hi - lo || 1;
  const plotR = W - PADR, plotB = H - PADB;
  const x = (i) => PADL + (i / Math.max(1, pts.length - 1)) * (plotR - PADL);
  const y = (v) => PADT + (1 - (v - lo) / span) * (plotB - PADT);
  // 文字どうし・売買の丸と重ならない置き場所をさがす(高値→安値→決めた線の順に置く)
  const busy = [], wOf = (t) => [...t].reduce((a, c) => a + (c.charCodeAt(0) > 255 ? 10.5 : 6), 0);
  const place = (text, cands) => {
    const bw = wOf(text), boxes = cands.map(([cx, by]) => { const l = Math.max(PADL + 2, Math.min(plotR - bw - 2, cx - bw / 2)); return { l, r: l + bw, t: by - 10, b: by + 3 }; });
    const cost = (b) => busy.reduce((a, o) => a + Math.max(0, Math.min(b.r, o.r) - Math.max(b.l, o.l)) * Math.max(0, Math.min(b.b, o.b) - Math.max(b.t, o.t)), 0) + (b.t < 0 || b.b > plotB ? 400 : 0);
    const best = boxes.reduce((m, b) => (cost(b) < cost(m) - 1 ? b : m)); busy.push(best); return { x: best.l, y: best.b - 3 };
  };
  const line = pts.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p[1]).toFixed(1)}`).join(" ");
  const area = `${line} L${x(pts.length - 1).toFixed(1)},${plotB} L${x(0).toFixed(1)},${plotB} Z`;
  const jpy = data.currency === "JPY";
  const fmtAxis = (v) => (jpy ? Math.round(v).toLocaleString("ja-JP") : v.toLocaleString("en-US", { maximumFractionDigits: v < 10 ? 2 : 1 }));
  const fmtVal = (v) => (jpy ? `${Math.round(v).toLocaleString("ja-JP")}円` : `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
  const long = range === "3y" || range === "5y";
  const fmtDate = (d, full) => {
    const [yy, mm, dd] = String(d).split("-");
    if (full) return `${yy}/${Number(mm)}/${Number(dd)}`;
    return long ? `${yy}/${Number(mm)}` : `${Number(mm)}/${Number(dd)}`;
  };
  const dateTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(f * (pts.length - 1)));
  const last = pts[pts.length - 1];

  const onPointer = (e) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const rel = e.clientX - rect.left;
    const i = Math.round(((rel - PADL) / (plotR - PADL)) * (pts.length - 1));
    setHover(Math.max(0, Math.min(pts.length - 1, i)));
  };

  const h = hover !== null ? pts[hover] : null;
  // 決算日の横位置: 間引いた点のあいだを日付で按分する
  const tOf = (d) => Date.parse(d);
  const xOfDate = (d) => {
    const t = tOf(d);
    for (let i = 1; i < pts.length; i++) {
      if (pts[i][0] >= d) { const t0 = tOf(pts[i - 1][0]), t1 = tOf(pts[i][0]); return x(i - 1) + ((t - t0) / Math.max(1, t1 - t0)) * (x(i) - x(i - 1)); }
    }
    return x(pts.length - 1);
  };
  const tradeY = (t) => Math.max(PADT + 7, Math.min(plotB - 22, y(t.price)));
  trades.forEach((t) => { const cx = xOfDate(t.date), cy = tradeY(t); busy.push({ l: cx - 9, r: cx + 9, t: cy - 9, b: cy + 9 }); });
  const earnX = earnIn.map((d) => ({ d, x: xOfDate(d) }));
  // なぞっている所に近い決算日(12px以内)。無ければ一覧で選んだ日、それも無ければ最新の決算日
  const nearEarn = h ? earnX.reduce((best, e) => (Math.abs(e.x - x(hover)) < 12 && (!best || Math.abs(e.x - x(hover)) < Math.abs(best.x - x(hover))) ? e : best), null) : null;
  const focusEarn = (nearEarn && nearEarn.d) || (pick && earnIn.includes(pick) ? pick : null) || earnIn[earnIn.length - 1] || null;
  const shown = h || last;
  // なぞっている点の吹き出し。端では内側へ寄せる
  const tipW = 118, hx = h ? x(hover) : 0;
  const tipX = Math.max(PADL, Math.min(plotR - tipW, hx - tipW / 2));
  const mono = "'DotGothic16', ui-monospace, monospace";
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
        <div>
          <div style={{ fontSize: 12, color: "#8b93b8", fontWeight: 700 }}>
            株価推移 <span style={{ letterSpacing: 0, color: "#8088ad" }}>{h ? fmtDate(h[0], true) : `${fmtDate(last[0], true)} 時点`}</span>
          </div>
          <div style={{ fontFamily: mono, fontSize: 22, color: "#f2f4ff", lineHeight: 1.2, fontVariantNumeric: "tabular-nums" }}>
            {fmtVal(shown[1])}
          </div>
        </div>
        {rangeBar}
      </div>
      <div ref={boxRef} className="kzChartGlass" style={{ "--kzChartCol": color }}>
        <svg
          ref={svgRef} width={W} height={H} viewBox={`0 0 ${W} ${H}`}
          style={{ display: "block", touchAction: "pan-y", maxWidth: "100%" }}
          onPointerMove={onPointer} onPointerDown={onPointer} onPointerLeave={() => setHover(null)}
        >
          <defs>
            <linearGradient id={`kzChart-${stock.id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity="0.34" />
              <stop offset="70%" stopColor={color} stopOpacity="0.06" />
              <stop offset="100%" stopColor={color} stopOpacity="0" />
            </linearGradient>
            <filter id={`kzGlow-${stock.id}`} x="-5%" y="-20%" width="110%" height="140%">
              <feGaussianBlur stdDeviation="3" />
            </filter>
          </defs>
          {/* 横の目盛り(きりのいい値)。値は右側に出す */}
          {ticks.map((v) => (
            <g key={v}>
              <line x1={PADL} y1={y(v)} x2={plotR} y2={y(v)} stroke="#ffffff" strokeOpacity="0.07" strokeWidth="1" />
              {/* 最新値のラベルと重なる目盛りの数字は出さない */}
              {Math.abs(y(v) - y(last[1])) > 18 && (
                <text x={plotR + 8} y={y(v) + 4} fontSize="11" fill="#7c84a8" style={{ fontVariantNumeric: "tabular-nums" }}>{fmtAxis(v)}</text>
              )}
            </g>
          ))}
          {/* 縦の目盛り(日付) */}
          {dateTicks.map((i, k) => (
            <g key={k}>
              <line x1={x(i)} y1={PADT} x2={x(i)} y2={plotB} stroke="#ffffff" strokeOpacity="0.04" strokeWidth="1" />
              <text x={x(i)} y={H - 8} fontSize="11" fill="#7c84a8"
                textAnchor={k === 0 ? "start" : k === dateTicks.length - 1 ? "end" : "middle"}>{fmtDate(pts[i][0])}</text>
            </g>
          ))}
          {/* 平均取得単価(自分の記録=事実)。判定はせず、線と数値を置くだけ */}
          {showAvg && (
            <g>
              <line x1={PADL} y1={y(avg)} x2={plotR} y2={y(avg)} stroke="#c7cdec" strokeOpacity="0.55" strokeWidth="1" strokeDasharray="5 4" />
            </g>
          )}
          {/* 自分で決めた線。売買の指示ではなく、決めた値の位置だけ */}
          {myLines.filter((l) => l.near).map((l) => <line key={l.label} data-my-line x1={PADL} y1={y(l.v)} x2={plotR} y2={y(l.v)} stroke={l.color} strokeOpacity="0.6" strokeWidth="1" strokeDasharray="8 3" />)}
          {/* 決算日(自分の🗓決算日の欄=事実)。単色の点線と「決」。選んでいる日だけ少し濃く */}
          {earnX.map((e) => (
            <g key={e.d} pointerEvents="none">
              <line x1={e.x} y1={PADT} x2={e.x} y2={plotB} stroke="#ffd166" strokeOpacity={e.d === focusEarn ? 0.75 : 0.32} strokeWidth="1" strokeDasharray="2 3" />
              <rect x={e.x - 7} y={plotB - 15} width="14" height="14" rx="3" fill="#0b0e1d" stroke="#ffd166" strokeOpacity={e.d === focusEarn ? 0.9 : 0.45} />
              <text x={e.x} y={plotB - 4.5} textAnchor="middle" fontSize="9.5" fill="#ffd166" fillOpacity={e.d === focusEarn ? 1 : 0.7}>決</text>
            </g>
          ))}
          <path d={area} fill={`url(#kzChart-${stock.id})`} />
          {/* 線の下に同じ色のにじみを敷いて発光して見せる(単一色のまま) */}
          <path d={line} fill="none" stroke={color} strokeWidth="4" strokeOpacity="0.45" filter={`url(#kzGlow-${stock.id})`} />
          <path d={line} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
          {/* 期間の最高値・最安値(事実)。色は同じで、上下の区別は位置だけ */}
          {[[iHi, hi0, "高"], [iLo, lo0, "安"]].map(([i, v, lb]) => { const text = `${lb} ${fmtAxis(v)}`, up = [x(i), y(v) - 8], dn = [x(i), y(v) + 16], at = place(text, [...(lb === "高" ? [up, dn] : [dn, up]), ...[1, -1].flatMap((k) => [[x(i) + k * 42, y(v) + 4], [x(i) + k * 62, y(v) + 16], [x(i) + k * 62, y(v) - 8]])]); return (
            <g key={lb}>
              <circle cx={x(i)} cy={y(v)} r="3" fill="#0e1122" stroke="#dfe4ff" strokeWidth="1.3" />
              <text x={at.x} y={at.y} fontSize="10.5" fill="#dfe4ff"
                stroke="#0e1122" strokeWidth="3" strokeLinejoin="round" style={{ paintOrder: "stroke" }}>{text}</text>
            </g>
          ); })}
          {/* 線のラベルは折れ線より手前に(文字を横切って読めなくなるため)。線の左右・上下のうち、ほかの文字や丸と重ならない所へ */}
          {[...(showAvg ? [{ v: avg, label: "平均取得単価", color: "#c7cdec" }] : []), ...myLines.filter((l) => l.near)].sort((a, b) => b.v - a.v).map((l) => {
            const text = `${l.label} ${fmtAxis(l.v)}`, yy = y(l.v), at = place(text, [[PADL, yy - 5], [plotR, yy - 5], [PADL, yy + 13], [plotR, yy + 13], [(PADL + plotR) / 2, yy - 5], [(PADL + plotR) / 2, yy + 13]]);
            return <text key={l.label} x={at.x} y={at.y} fontSize="10.5" fill={l.color} stroke="#0e1122" strokeWidth="3.5" strokeLinejoin="round" style={{ paintOrder: "stroke" }}>{text}</text>;
          })}
          {/* 自分の売買(📒売買の記録・購入日・売却日)。約定した日と値段の位置に置く */}
          {trades.map((t, k) => {
            const cy = tradeY(t), col = t.kind === "buy" ? "#ffd166" : "#e2e8f0";
            return (
              <g key={k} data-my-trade={t.kind} pointerEvents="none">
                <circle cx={xOfDate(t.date)} cy={cy} r="8" fill="#0e1122" stroke={col} strokeWidth="1.5" />
                <text x={xOfDate(t.date)} y={cy + 3.5} textAnchor="middle" fontSize="9.5" fontWeight="700" fill={col}>{t.kind === "buy" ? "買" : "売"}</text>
              </g>
            );
          })}
          {/* 最新値: 右端のラベル */}
          <circle cx={x(pts.length - 1)} cy={y(last[1])} r="4" fill={color} />
          <circle cx={x(pts.length - 1)} cy={y(last[1])} r="8" fill={color} fillOpacity="0.22" className="kzChartPulse" />
          <rect x={plotR + 3} y={y(last[1]) - 10} width={PADR - 5} height="20" rx="5" fill={color} />
          <text x={plotR + 3 + (PADR - 5) / 2} y={y(last[1]) + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill="#0b0e1d">
            {fmtAxis(last[1])}
          </text>
          {h && (
            <g pointerEvents="none">
              <line x1={hx} y1={PADT} x2={hx} y2={plotB} stroke="#dfe4ff" strokeOpacity="0.5" strokeWidth="1" strokeDasharray="3 3" />
              <line x1={PADL} y1={y(h[1])} x2={plotR} y2={y(h[1])} stroke="#dfe4ff" strokeOpacity="0.25" strokeWidth="1" strokeDasharray="3 3" />
              <circle cx={hx} cy={y(h[1])} r="5" fill="#fff" stroke={color} strokeWidth="2" />
              <rect x={tipX} y={2} width={tipW} height="34" rx="8" fill="#0b0e1d" fillOpacity="0.9" stroke={color} strokeOpacity="0.6" />
              <text x={tipX + tipW / 2} y={15} textAnchor="middle" fontSize="10.5" fill="#8b93b8">{fmtDate(h[0], true)}</text>
              <text x={tipX + tipW / 2} y={30} textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#f2f4ff">{fmtVal(h[1])}</text>
            </g>
          )}
        </svg>
      </div>
      {(trades.length > 0 || myLines.some((l) => !l.near)) && (
        <div style={{ marginTop: 8, fontSize: 12, color: "#dfe4ff", lineHeight: 1.7, fontVariantNumeric: "tabular-nums" }}>
          {trades.slice(-4).map((t, k) => (
            <div key={k}><b style={{ color: t.kind === "buy" ? "#ffd166" : "#e2e8f0" }}>{t.kind === "buy" ? "買" : "売"}</b> <span style={{ color: "#8b93b8" }}>{fmtDate(t.date, true)}</span> {t.label} {t.shares.toLocaleString()}株 × {fmtVal(t.price)}{t.price < lo1 || t.price > hi1 ? <span style={{ fontSize: 10.5, color: "#8b93b8" }}>（値がグラフの外なので、端に表示）</span> : ""}</div>
          ))}
          {trades.length > 4 && <div style={{ fontSize: 10.5, color: "#8b93b8" }}>ほか{trades.length - 4}件（研究タブの📒売買の記録に全部あります）</div>}
          {myLines.filter((l) => !l.near).map((l) => <div key={l.label} style={{ fontSize: 10.5, color: "#8b93b8" }}>{l.label} {fmtVal(l.v)} は、この期間の値動きから離れているので線を出していません</div>)}
        </div>
      )}
      {earnIn.length > 0 && (() => {
        const fmtPctSigned = (p) => `${p > 0 ? "+" : p < 0 ? "−" : "±"}${Math.abs(p).toFixed(1)}%`;
        const fd = (d) => { const [, m, dd] = String(d).split("-"); return `${Number(m)}/${Number(dd)}`; };
        const mvText = (d) => {
          const m = moves[d], mv = moveOf(m);
          if (!m) return <span style={{ color: "#8088ad" }}>値動きを取得中…</span>;
          if (!mv) return <span style={{ color: "#8088ad" }}>{m.before ? "決算後の取引日がまだありません" : "前後の終値が取れませんでした"}</span>;
          return (
            <>
              <span style={{ color: "#8b93b8" }}>{fd(m.before[0])}</span> {fmtVal(m.before[1])} → <span style={{ color: "#8b93b8" }}>{fd(m.after[0])}</span> {fmtVal(m.after[1])}
              <b style={{ marginLeft: 6 }}>（{mv.diff > 0 ? "+" : mv.diff < 0 ? "−" : "±"}{fmtVal(Math.abs(mv.diff))}・{fmtPctSigned(mv.pct)}）</b>
            </>
          );
        };
        return (
          <div style={{ marginTop: 8, border: "1px solid #3a3320", borderRadius: 10, padding: "8px 10px" }}>
            {/* 高さを固定(なぞるたびに下の画面が上下しないように) */}
            <div style={{ fontSize: 12, color: "#dfe4ff", lineHeight: 1.6, minHeight: 40 }}>
              <span style={{ fontFamily: mono, color: "#ffd166", marginRight: 6 }}>決 {fmtDate(focusEarn, true)}</span>
              <span style={{ fontSize: 10.5, color: "#8b93b8" }}>決算をはさんだ値動き（前の取引日の終値 → 次の取引日の終値）</span>
              <div style={{ fontVariantNumeric: "tabular-nums" }}>{mvText(focusEarn)}</div>
            </div>
            <button onClick={() => setShowList((v) => !v)} style={{ all: "unset", cursor: "pointer", fontSize: 12, color: "#ffd166", marginTop: 4 }}>
              {showList ? "▲ 一覧をとじる" : `▼ この期間の決算 ${earnIn.length}回の値動きを一覧で見る`}
            </button>
            {showList && (
              <div style={{ marginTop: 6, display: "grid", gap: 2 }}>
                {[...earnIn].reverse().map((d) => {
                  const mv = moveOf(moves[d]);
                  return (
                    <div key={d} onClick={() => setPick(d)} style={{ display: "grid", gridTemplateColumns: "auto 1fr auto", gap: 8, alignItems: "baseline", cursor: "pointer", padding: "4px 6px", borderRadius: 6, fontSize: 12, background: d === focusEarn ? "rgba(255,209,102,.08)" : "transparent", fontVariantNumeric: "tabular-nums" }}>
                      <span style={{ fontFamily: mono, color: "#ffd166" }}>{fmtDate(d, true)}</span>
                      <span style={{ color: "#8b93b8", fontSize: 12, textAlign: "right" }}>{mv ? `${fmtVal(moves[d].before[1])} → ${fmtVal(moves[d].after[1])}` : "—"}</span>
                      <b style={{ color: "#dfe4ff", minWidth: 56, textAlign: "right" }}>{mv ? fmtPctSigned(mv.pct) : ""}</b>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}
      <div style={{ fontSize: 10.5, color: "#8088ad", marginTop: 4, lineHeight: 1.6 }}>
        {data.source ? `${data.source}・` : ""}終値ベース。グラフは事実の推移で、値上がり/値下がりの判定や売買の推奨はしていません
      </div>
      <Help label="グラフの見方">
        なぞると日付と終値が出ます。「買」「売」は、あなたが記録した売買の日と値段です。撤退ライン・にげるライン・指値は、あなたが決めた値の位置です（株価は遅延データのため、実際の執行判断には使えません）。
        「決」は🗓決算日の欄の日付です。決算をはさんだ値動きは日足の終値から計算した事実で、決算の良し悪しの判定ではありません。
      </Help>
    </div>
  );
}

/* きりのいい目盛り(例: 1,000 / 1,200 / 1,400…)。表示範囲も目盛りに合わせて少し広げる */
export function niceTicks(lo, hi, want = 4) {
  if (!(hi > lo)) { const d = Math.abs(hi) * 0.02 || 1; lo -= d; hi += d; }
  const raw = (hi - lo) / want;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) || 10 * mag;
  const a = Math.floor(lo / step) * step, b = Math.ceil(hi / step) * step;
  const ticks = [];
  for (let v = a; v <= b + step / 2; v += step) ticks.push(Number(v.toFixed(6)));
  return { ticks, lo: a, hi: b };
}

/* ---- 指標カード ---- */

function MetricCard({ metric, cell, currency, color }) {
  const text = cell ? fmtMetric(metric, cell.value, currency) : null;
  return (
    <div style={{
      background: "#10142a", border: "1px solid #2a3050", borderRadius: 10,
      padding: "9px 11px", borderLeft: `3px solid ${text ? color : "#2a3050"}`,
    }}>
      <div style={{ fontSize: 10.5, color: "#8b93b8", display: "flex", alignItems: "center", gap: 5 }}>
        {metric.label}
        {cell && cell.manual && <span style={{ fontSize: 10.5, color: "#fbbf24", border: "1px solid #fbbf2466", borderRadius: 4, padding: "0 3px" }}>手入力</span>}
      </div>
      <div style={{ fontFamily: "'DotGothic16', monospace", fontSize: text ? 19 : 14, color: text ? "#f2f4ff" : "#6f77a0", lineHeight: 1.35, marginTop: 1 }}>
        {text || "—"}
      </div>
      <div style={{ fontSize: 10.5, color: "#8088ad" }}>{metric.sub}</div>
    </div>
  );
}

/* ---- 手入力フォーム(決算メモから自分で入れる) ---- */

function ManualEditor({ stock, currency, onSave, onClose }) {
  const [draft, setDraft] = useState(() => {
    const cur = stock.fundamentals || {};
    const o = {};
    ALL_METRIC_KEYS.forEach((k) => { o[k] = toManualInput(METRIC_BY_KEY[k], cur[k]); });
    return o;
  });
  const input = { width: "100%", boxSizing: "border-box", background: "#0b0e1d", border: "1px solid #2a3050", borderRadius: 8, color: "#eef1ff", padding: "6px 8px", fontSize: 13, outline: "none" };

  const save = () => {
    const out = {};
    ALL_METRIC_KEYS.forEach((k) => {
      const raw = String(draft[k] ?? "").trim();
      if (raw === "") return;
      const v = parseManual(METRIC_BY_KEY[k], raw);
      if (v !== null) out[k] = v;
    });
    onSave(stock.id, out);
    onClose();
  };

  return (
    <div style={{ background: "#141830", border: "1px solid #3b4470", borderRadius: 14, padding: 14, marginBottom: 12 }}>
      <div style={{ fontSize: 12, color: "#fbbf24", fontWeight: 700, marginBottom: 4 }}>
        ✏️ 指標を手入力
      </div>
      <div style={{ fontSize: 10.5, color: "#8b93b8", lineHeight: 1.6, marginBottom: 10 }}>
        決算短信やリサーチで調べた値を入れると、自動取得より優先して表示されます。
        空欄にすると自動取得の値に戻ります（%は「10.2」のように書いてください）
      </div>
      {METRIC_GROUPS.map((g) => (
        <div key={g.key} style={{ marginBottom: 10 }}>
          <div style={{ fontSize: 10.5, color: "#8b93b8", marginBottom: 5 }}>{g.icon} {g.label}</div>
          <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))" }}>
            {g.metrics.map((m) => (
              <div key={m.key}>
                <label style={{ fontSize: 10.5, color: "#8b93b8", display: "block", marginBottom: 2 }}>
                  {m.label} <span style={{ color: "#4a5170" }}>{inputHintOf(m)}</span>
                </label>
                <input
                  style={input} inputMode="decimal" value={draft[m.key]}
                  onChange={(e) => setDraft((p) => ({ ...p, [m.key]: e.target.value }))}
                />
              </div>
            ))}
          </div>
        </div>
      ))}
      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        <button onClick={save} style={{ all: "unset", cursor: "pointer", background: "#4ade80", color: "#052e16", fontWeight: 800, borderRadius: 10, padding: "8px 18px", fontSize: 13 }}>保存する</button>
        <button onClick={onClose} style={{ ...btnStyle("#8b93b8"), padding: "8px 14px", fontSize: 12 }}>やめる</button>
      </div>
    </div>
  );
}

/* ---- 分析パネル(銘柄詳細の「📊 分析」タブ) ---- */

export function AnalysisPanel({ stock, onSaveFundamentals, rank = 0 }) {
  const t = TYPES[stock.type] || TYPES.metal;
  const [auto, setAuto] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [reload, setReload] = useState(0); // 🔄更新のたびに増やしてキャッシュを迂回する

  useEffect(() => {
    let alive = true;
    setLoading(true);
    fetchFundamentals(stock, { force: reload > 0 }).then((d) => {
      if (!alive) return;
      setAuto(d);
      setLoading(false);
    });
    return () => { alive = false; };
  }, [stock.id, stock.code, reload]);

  const currency = (auto && auto.currency) || (/^[0-9]/.test(String(stock.code)) ? "JPY" : "USD");
  const cells = mergeMetrics(auto, stock);
  const filled = ALL_METRIC_KEYS.filter((k) => cells[k]).length;
  const rating = auto && auto.analystRating ? RATING_LABEL[String(auto.analystRating).toLowerCase()] || auto.analystRating : null;
  const hasMarketView = auto && (Number.isFinite(auto.targetPrice) || rating);

  const section = { background: "#141830", border: "1px solid #2a3050", borderRadius: 14, padding: 14, marginBottom: 12 };
  const head = { fontSize: 12, color: "#8b93b8", fontWeight: 700, marginBottom: 10 };

  return (
    <div>
      {/* チャート。枠は研究タブと同じく、研究ステージに応じてスクロールで光る(2026-10) */}
      <SectionFx rank={rank} color={t.color} style={section}>
        <PriceChart stock={stock} color={t.color} reload={reload} />
      </SectionFx>

      {/* 指標カード */}
      {METRIC_GROUPS.map((g) => (
        <SectionFx key={g.key} rank={rank} color={t.color} style={section}>
          <div style={{ ...head, marginBottom: 8 }}>{g.icon} {g.label}</div>
          <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fill, minmax(112px, 1fr))" }}>
            {g.metrics.map((m) => (
              <MetricCard key={m.key} metric={m} cell={cells[m.key]} currency={currency} color={t.color} />
            ))}
          </div>
        </SectionFx>
      ))}

      {/* 市場の見方(第三者の評価)。アプリからの推奨ではないことを必ず明記する */}
      {hasMarketView && (
        <SectionFx rank={rank} color={t.color} style={{ ...section, border: "1px dashed #3b4470" }}>
          <div style={head}>👥 市場の見方（第三者の評価）</div>
          <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
            {Number.isFinite(auto.targetPrice) && (
              <div>
                <div style={{ fontSize: 10.5, color: "#8b93b8" }}>アナリスト目標株価（平均）</div>
                <div style={{ fontFamily: "'DotGothic16', monospace", fontSize: 18, color: "#c7cdec" }}>
                  {currency === "JPY" ? `${Math.round(auto.targetPrice).toLocaleString("ja-JP")}円` : `$${auto.targetPrice.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                </div>
              </div>
            )}
            {rating && (
              <div>
                <div style={{ fontSize: 10.5, color: "#8b93b8" }}>アナリスト評価</div>
                <div style={{ fontFamily: "'DotGothic16', monospace", fontSize: 18, color: "#c7cdec" }}>
                  {rating}
                  {Number.isFinite(auto.analystCount) && (
                    <span style={{ fontSize: 12, color: "#8b93b8", marginLeft: 6 }}>（{auto.analystCount}人）</span>
                  )}
                </div>
              </div>
            )}
          </div>
          <div style={{ fontSize: 10.5, color: "#8b93b8", lineHeight: 1.7, marginTop: 10, background: "#0b0e1d", borderRadius: 8, padding: "8px 10px" }}>
            ⚠️ これは<b style={{ color: "#c7cdec" }}>証券アナリストなど第三者の意見</b>であり、この図鑑からの売買推奨ではありません。
            外れることもよくあります。あなた自身の仮説と「にげるタイミング」で判断してください。
          </div>
        </SectionFx>
      )}

      {/* 手入力 */}
      {editing ? (
        <ManualEditor stock={stock} currency={currency} onSave={onSaveFundamentals} onClose={() => setEditing(false)} />
      ) : (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 12 }}>
          <button onClick={() => setEditing(true)} style={{ ...btnStyle("#fbbf24"), padding: "7px 12px", fontSize: 12 }}>✏️ 指標を手入力</button>
          <SmallBtn disabled={loading} onClick={() => setReload((n) => n + 1)} title="キャッシュを無視して取り直します">{loading ? "🔄 取得中…" : "🔄 更新"}</SmallBtn>
          <span style={{ fontSize: 10.5, color: "#8088ad" }}>
            {loading ? "指標を取得中…" : `${filled}/${ALL_METRIC_KEYS.length}項目を表示中${auto ? "" : "（自動取得なし・手入力のみ）"}`}
          </span>
        </div>
      )}

      <div style={{ fontSize: 10.5, color: "#8088ad", lineHeight: 1.7 }}>
        数値は{auto && auto.source ? `${auto.source}および` : ""}あなたの手入力によるもので、遅延・誤差があります。
        このアプリは指標の良し悪しを判定しません（割安・割高の色分けもしていません）。投資判断はご自身の責任でお願いします。
      </div>
    </div>
  );
}

/* ---- 分析ビュー(全銘柄の見比べ表) ---- */

// 見比べ表の列(2026-12: 横に長い表をやめ、3列ずつ切り替える。1画面に収まる)
const COMPARE_GROUPS = [
  { key: "value", label: "株価の指標", cols: ["per", "pbr", "dividendYield"] },
  { key: "earn", label: "収益性・財務", cols: ["roe", "operatingMargin", "equityRatio"] },
  { key: "target", label: "目標株価", cols: [] }, // 株価・目標株価・差。⚠ 並べ替えない(「おすすめ順」に見えるため)
];

export function AnalysisView({ stocks, onSelect }) {
  const actives = stocks.filter((s) => s.status !== "sold");
  const [rows, setRows] = useState({});
  const [quotes, setQuotes] = useState({}); // 参考株価(目標株価との差を出すため)
  const [loading, setLoading] = useState(true);
  const [sortKey, setSortKey] = useState("no");
  const [group, setGroup] = useState(() => { try { return localStorage.getItem("kabu-compare-group") || "value"; } catch (e) { return "value"; } });
  const grp = COMPARE_GROUPS.find((g) => g.key === group) || COMPARE_GROUPS[0];
  const chooseGroup = (k) => { setGroup(k); setSortKey("no"); try { localStorage.setItem("kabu-compare-group", k); } catch (e) { /* 表示だけ */ } };
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    Promise.all([
      Promise.all(actives.map((s) => fetchFundamentals(s, { force: reload > 0 }).catch(() => null))),
      Promise.all(actives.map((s) => fetchQuote(s, { force: reload > 0 }).catch(() => null))),
    ]).then(([res, qs]) => {
      if (!alive) return;
      const m = {}, q = {};
      actives.forEach((s, i) => { m[s.id] = res[i]; q[s.id] = qs[i]; });
      setRows(m);
      setQuotes(q);
      setLoading(false);
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actives.map((s) => s.id).join("|"), reload]);

  if (actives.length === 0) {
    return (
      <div>
      <TotalPnl stocks={stocks} quotes={quotes} loading={loading} />
      <AssetHistory stocks={stocks} onSelect={onSelect} />
      <div style={{ textAlign: "center", padding: "50px 20px", color: "#8088ad", border: "2px dashed #2a3050", borderRadius: 18, fontSize: 13, lineHeight: 2 }}>
        <div style={{ fontSize: 34, marginBottom: 8 }}>📊</div>
        まだ銘柄がありません。図鑑で登録すると、ここで指標を見比べられます
      </div>
      </div>
    );
  }

  const cellOf = (s, k) => {
    const merged = mergeMetrics(rows[s.id], s);
    return merged[k];
  };
  const sorted = [...actives].sort((a, b) => {
    if (sortKey === "no") return (a.no || 0) - (b.no || 0);
    const ca = cellOf(a, sortKey), cb = cellOf(b, sortKey);
    if (!ca && !cb) return 0;
    if (!ca) return 1;
    if (!cb) return -1;
    return cb.value - ca.value; // 大きい順(並べ替えは見比べのためで、良し悪しの評価ではない)
  });

  const th = { fontSize: 12, color: "#8b93b8", fontWeight: 700, padding: "8px 6px", textAlign: "right", verticalAlign: "bottom", lineHeight: 1.4 };
  const td = { padding: "7px 6px", textAlign: "right" };
  const val = { fontWeight: 700, color: "#dfe4ff" }, none = <span style={{ fontSize: 13, color: "#6f77a0" }}>—</span>;
  const isTarget = grp.key === "target";

  return (
    <div>
      <TotalPnl stocks={stocks} quotes={quotes} loading={loading} />
      <AssetHistory stocks={stocks} onSelect={onSelect} />
      <div style={{ display: "flex", gap: 10, alignItems: "center", margin: "18px 0 8px" }}>
        <div style={{ flex: 1, fontSize: 13, color: "#60a5fa", fontWeight: 700 }}>📊 見比べ表</div>
        <SmallBtn disabled={loading} onClick={() => setReload((n) => n + 1)} title="キャッシュを無視して取り直します">{loading ? "🔄 取得中…" : "🔄 更新"}</SmallBtn>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: 6, marginBottom: 8 }}>
        {COMPARE_GROUPS.map((g) => {
          const on = g.key === grp.key;
          return <button key={g.key} aria-pressed={on} onClick={() => chooseGroup(g.key)} style={{ all: "unset", cursor: "pointer", textAlign: "center", boxSizing: "border-box", padding: "7px 2px", borderRadius: 10, fontSize: 12, fontWeight: 700, whiteSpace: "nowrap", border: `1.5px solid ${on ? "#60a5fa" : "#252b48"}`, background: on ? "#60a5fa1f" : "transparent", color: on ? "#bfdbfe" : "#8b93b8" }}>{g.label}</button>;
        })}
      </div>
      <SectionFx rank={PAGE_FX_RANK} color="#60a5fa" style={{ border: "1px solid #2a3050", borderRadius: 14, background: "#10142a" }}>
        <table data-compare style={{ borderCollapse: "collapse", width: "100%", tableLayout: "fixed" }}>
          <colgroup><col style={{ width: "37%" }} /><col /><col /><col /></colgroup>
          <thead>
            <tr style={{ borderBottom: "1px solid #2a3050" }}>
              <th style={{ ...th, textAlign: "left", paddingLeft: 10, cursor: "pointer" }} onClick={() => setSortKey("no")}>銘柄</th>
              {grp.cols.map((k) => (
                <th key={k} style={{ ...th, cursor: "pointer", color: sortKey === k ? "#ffd166" : "#8b93b8" }} onClick={() => setSortKey(sortKey === k ? "no" : k)}>
                  {METRIC_BY_KEY[k].label}{sortKey === k ? "▼" : ""}
                </th>
              ))}
              {isTarget && <><th style={th}>今の株価</th><th style={th}>目標株価</th><th style={th}>差</th></>}
            </tr>
          </thead>
          <tbody>
            {sorted.map((s) => {
              const auto = rows[s.id];
              const currency = (auto && auto.currency) || (/^[0-9]/.test(String(s.code)) ? "JPY" : "USD");
              const q = quotes[s.id];
              const now = q && typeof q.close === "number" ? q.close : null;
              const tgt = auto && Number.isFinite(auto.targetPrice) ? auto.targetPrice : null;
              const gap = now !== null && tgt !== null ? tgt - now : null;
              return (
                <tr key={s.id} onClick={() => onSelect(s.id)} style={{ borderBottom: "1px solid #1b2138", cursor: "pointer" }}>
                  <td style={{ padding: "6px 4px 6px 10px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                      <Creature stock={s} size={26} shadow={false} />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: 13, color: "#f2f4ff", fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{s.name}</div>
                        <div style={{ fontSize: 10.5, color: "#8088ad" }}>{s.code}</div>
                      </div>
                    </div>
                  </td>
                  {grp.cols.map((k) => {
                    const cell = cellOf(s, k);
                    const txt = cell ? fmtMetric(METRIC_BY_KEY[k], cell.value, currency) : null;
                    return (
                      <td key={k} style={td}>
                        {txt ? <Fit max={13.5} style={val}>{txt}</Fit> : none}
                        {txt && cell.manual && <span style={{ fontSize: 10.5, color: "#fbbf24" }}>手入力</span>}
                      </td>
                    );
                  })}
                  {/* 色は付けない(＋/−で良し悪しに見せない) */}
                  {isTarget && <>
                    <td style={td}>{now !== null ? <Fit max={13.5} style={val}>{fmtMoney(now, currency)}</Fit> : none}</td>
                    <td style={td}>{tgt !== null ? <Fit max={13.5} style={val}>{fmtMoney(tgt, currency)}</Fit> : none}</td>
                    <td style={td}>{gap !== null ? <><Fit max={13.5} style={val}>{fmtMoney(gap, currency, true)}</Fit><Fit max={10.5} style={{ color: "#8b93b8" }}>{fmtPct((gap / now) * 100)}</Fit></> : none}</td>
                  </>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </SectionFx>
      {isTarget ? (
        <div style={{ fontSize: 10.5, color: "#8b93b8", lineHeight: 1.7, marginTop: 10, background: "#0b0e1d", borderRadius: 8, padding: "8px 10px" }}>
          ⚠️ 目標株価は<b style={{ color: "#c7cdec" }}>証券アナリストなど第三者の意見</b>（平均）で、この図鑑からの売買推奨ではありません。外れることもよくあります。
          「差」は、目標株価 − 今の参考株価（遅延）の金額と、今の株価に対する％です。
        </div>
      ) : (
        <Help label="表の見方" style={{ marginTop: 8 }}>
          見出しをタップすると数値の大きい順に並びます（もう一度押すと図鑑No.順）。取れない指標は「—」、あなたが入れた値には「手入力」と付きます。行をタップすると銘柄の詳細が開きます。
        </Help>
      )}
      <div style={{ fontSize: 10.5, color: "#8b93b8", marginTop: 8, lineHeight: 1.8 }}>
        並び順は数値の大小によるもので、銘柄の優劣やおすすめ順ではありません。
        指標はYahoo Financeの遅延データとあなたの手入力によるもので、誤差があります。
        このアプリは指標の良し悪しを判定しません。投資判断はご自身の責任でお願いします。
      </div>
    </div>
  );
}
