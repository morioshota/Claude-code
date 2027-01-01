/* 💼 資産の推移(分析タブ)  2026-09末
   記録にある保有情報 × 過去の終値 から、評価額・投資額・含み損益の流れを再現して見せる(lib/portfolio.js)。

   ・3つの見方: 「評価額と投資額」「含み損益(＋と−の内訳)」「銘柄の積み上げ」
   ・グラフをなぞる/タップすると、その日の評価額・投資額・含み損益、＋と−の綱引きバー、銘柄ごとの内訳が出る
   ・期間のはじめからの「評価額の変化」を「投資額の増減(買った・売った)」と「含み損益の増減(値動き)」に分けて見せる
   ・買った日/売った日(自分の記録)をグラフの下に印で置く

   方針(CLAUDE.md): 事実の表示のみ。予測・良し悪しの判定・売買推奨はしない。
   ＋と−は赤/緑ではなく、評価を連想させない2色(空色/薄紫)で区別する。円に直すのは表示だけ(米国株のドル⇄円) */
import { useState, useEffect, useRef, useMemo } from "react";
import { TYPES } from "../data/constants.js";
import { CHART_RANGES, fetchChartSymbol } from "../lib/fundamentals.js";
import { fmtPct } from "../lib/holdings.js";
import { useUsdJpy, useUsMoney } from "../lib/fx.js";
import { ymd } from "../lib/util.js";
import { positionsOf, fetchCharts, buildHistory, flowBetween, stockFlows, benchmarkMoves, firstHoldDate, rangeForSince } from "../lib/portfolio.js";
import { niceTicks } from "./Analysis.jsx";
import { Help, Fit } from "./ui.jsx";
import { SectionFx, PAGE_FX_RANK } from "./SectionFx.jsx";
import { DayBar, SmallBtn, FoldBtn, Row, CurBtn, MARKET } from "./parts.jsx";

const PLUS = "#7dd3fc";   // 含み益の側
const MINUS = "#c4b5fd";  // 含み損の側
const GOLD = "#ffd166";   // 評価額
const COST = "#c7cdec";   // 投資額
const EXIT = "#a5b4fc";   // 売却で確定したぶん(含み損益→確定した損益。良し悪しの色ではない)
const mono = "'DotGothic16', ui-monospace, monospace";

const MODES = [
  { key: "value", label: "評価額と取得額" },
  { key: "total", label: "この期間の損益" }, // 含み損益＋確定した損益。買い足し・売却で段差が出ない(2026-12)
  { key: "pnl", label: "含み損益" },
  { key: "stack", label: "積み上げ" },
];

// 目盛り用の短い書式(円は万・億、ドルはk)
const fmtAxis = (v, cur) => {
  const a = Math.abs(v), s = v < 0 ? "-" : "";
  if (cur === "JPY") {
    if (a >= 1e8) return `${s}${+(a / 1e8).toFixed(2)}億`;
    if (a >= 1e4) return `${s}${+(a / 1e4).toFixed(a >= 1e6 ? 0 : 1)}万`;
    return `${s}${Math.round(a)}`;
  }
  if (a >= 1e6) return `${s}$${+(a / 1e6).toFixed(2)}M`;
  if (a >= 1e3) return `${s}$${+(a / 1e3).toFixed(1)}k`;
  return `${s}$${Math.round(a)}`;
};
const fmtDate = (d, long) => {
  const [y, m, dd] = String(d).split("-");
  return long ? `${y}/${Number(m)}` : `${Number(m)}/${Number(dd)}`;
};
// 資産の推移だけ「全期間」(持ち始めてから今まで)を足す。銘柄のチャート(Analysis)は従来の6つのまま
// 年初来(前の年の最後の終値から)・📅指定(開始日〜終了日)も資産の推移だけ(2026-10・オーナー要望)
const RANGES = [
  ...CHART_RANGES.slice(0, 3), { key: "ytd", label: "年初来" }, CHART_RANGES[3],
  ...CHART_RANGES.slice(4), { key: "all", label: "全期間" }, { key: "custom", label: "📅 期間指定" },
];
// 比べる指数(2026-12)。TOPIXそのものは取得元に無いので、連動するETFの値を使う
const BENCH = {
  JPY: [{ key: "^N225", label: "日経平均" }, { key: "1306.T", label: "TOPIX連動ETF" }],
  USD: [{ key: "^GSPC", label: "S&P500" }, { key: "^IXIC", label: "ナスダック総合" }],
};
const BENCH_COL = "#f9a8d4";
const isoDay = (t) => new Date(t + 9 * 3600e3).toISOString().slice(0, 10); // 日本時間の日付
const loadCustom = () => {
  try { const c = JSON.parse(localStorage.getItem("kabu-asset-custom") || "null"); if (c && c.from) return c; } catch (e) { /* 既定へ */ }
  return { from: isoDay(Date.now() - 365 * 864e5), to: isoDay(Date.now()) };
};
const fullDate = (d) => { const [y, m, dd] = String(d).split("-"); return `${y}/${Number(m)}/${Number(dd)}`; };

export function AssetHistory({ stocks, onSelect }) {
  const [range, setRange] = useState(() => { try { return localStorage.getItem("kabu-asset-range") || "1y"; } catch (e) { return "1y"; } });
  const [mode, setMode0] = useState(() => { try { const m = localStorage.getItem("kabu-asset-mode"); return MODES.some((x) => x.key === m) ? m : "value"; } catch (e) { return "value"; } });
  const setMode = (m) => { setMode0(m); try { localStorage.setItem("kabu-asset-mode", m); } catch (e) { /* 表示だけ */ } };
  // 銘柄の一覧で見るもの: "move"=この期間の損益 / "pnl"=含み損益 / "comp"=構成比
  const [listBy, setListBy0] = useState(() => { try { return localStorage.getItem("kabu-asset-list") || "move"; } catch (e) { return "move"; } });
  const setListBy = (k) => { setListBy0(k); try { localStorage.setItem("kabu-asset-list", k); } catch (e) { /* 表示だけ */ } };
  const [compBy, setCompBy] = useState(() => { try { return localStorage.getItem("kabu-asset-comp") || "stock"; } catch (e) { return "stock"; } });
  const [charts, setCharts] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const [cur, setCur] = useState("JPY");
  const [idx, setIdx] = useState(null); // なぞっている点(nullなら最新)
  // 銘柄ごとの棒の長さを何で決めるか: "pct"=含み損益率(既定。保有数の差に左右されない) / "amt"=金額(資産への効き方)
  const [barBy, setBarBy] = useState(() => { try { return localStorage.getItem("kabu-asset-bar") || "pct"; } catch (e) { return "pct"; } });
  const [flowOpen, setFlowOpen] = useState(false); // 期間の内わけ。ふだんは結果の2行だけ
  const boxRef = useRef(null);
  const svgRef = useRef(null);
  const [boxW, setBoxW] = useState(340);

  const positions = useMemo(() => positionsOf(stocks), [stocks]);
  const posSig = positions.map((p) => `${p.stock.id}:${p.shares}:${p.avg}:${p.from}:${p.to}`).join("|");
  const [custom, setCustom] = useState(loadCustom);
  const saveCustom = (c) => { setCustom(c); try { localStorage.setItem("kabu-asset-custom", JSON.stringify(c)); } catch (e) { /* 表示だけ */ } };
  const todayIso = isoDay(Date.now());
  const since = range === "all" ? firstHoldDate(positions)
    : range === "ytd" ? `${todayIso.slice(0, 4)}-01-01`
    : range === "custom" ? custom.from : null;
  const until = range === "custom" && custom.to && custom.to < todayIso ? custom.to : null;
  const fetchKey = range === "all" || range === "ytd" || range === "custom" ? rangeForSince(since) : range;

  useEffect(() => {
    let alive = true;
    setLoading(true);
    fetchCharts(positions, fetchKey, reload > 0).then((m) => { if (alive) { setCharts(m); setLoading(false); setIdx(null); } });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [posSig, fetchKey, reload]);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => setBoxW(Math.floor(el.clientWidth));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [charts]);

  const hists = useMemo(() => {
    if (!charts) return {};
    const out = {};
    ["JPY", "USD"].forEach((c) => { const h = buildHistory(positions, charts, c, since, until); if (h) out[c] = h; });
    return out;
  }, [charts, positions, since, until]);
  const curs = Object.keys(hists);
  // 指数との比較(この期間の損益の見方のときだけ取りに行く)。選んだ指数は通貨ごとに覚える。"off"=比べない
  const [benchSel, setBenchSel] = useState(() => { try { return { JPY: "^N225", USD: "^GSPC", ...JSON.parse(localStorage.getItem("kabu-asset-bench") || "{}") }; } catch (e) { return { JPY: "^N225", USD: "^GSPC" }; } });
  const [bench, setBench] = useState({}); // { "^N225|1y": 終値の点 | null }
  const bCur = hists[cur] ? cur : curs[0];
  const bSym = mode === "total" && bCur && BENCH[bCur] ? benchSel[bCur] : "off";
  const bKey = `${bSym}|${fetchKey}`;
  useEffect(() => {
    if (bSym === "off") return undefined;
    let alive = true;
    fetchChartSymbol(bSym, fetchKey, { force: reload > 0 }).then((d) => { if (alive) setBench((m) => ({ ...m, [`${bSym}|${fetchKey}`]: d ? d.points : null })); });
    return () => { alive = false; };
  }, [bSym, fetchKey, reload]);
  const chooseBench = (k) => { const n = { ...benchSel, [bCur]: k }; setBenchSel(n); try { localStorage.setItem("kabu-asset-bench", JSON.stringify(n)); } catch (e) { /* 表示だけ */ } };
  const cc = hists[cur] ? cur : curs[0];
  const H = cc ? hists[cc] : null;
  // 🇺🇸米国株のドル⇄円。過去のぶんも今のレートで直すだけ(計算はドルのまま・表示だけ)
  const fx = useUsdJpy(curs.includes("USD")), us = useUsMoney(fx), m$ = us.m, toYen = us.on && cc === "USD" ? fx.rate : 1;

  const box = { borderRadius: 14, padding: "12px 14px", marginBottom: 12 };
  const chip = (on, color) => ({
    all: "unset", cursor: "pointer", padding: "4px 10px", borderRadius: 8, fontSize: 12, fontWeight: 700, whiteSpace: "nowrap",
    border: `1px solid ${on ? color : "#2a3050"}`, background: on ? `${color}1f` : "transparent", color: on ? color : "#8b93b8",
  });

  const dateInput = { background: "#0b0e1d", border: "1px solid #2a3050", borderRadius: 8, color: "#eef1ff", padding: "5px 8px", fontSize: 16, outline: "none", colorScheme: "dark" };
  const header = (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <div style={{ fontSize: 13, color: GOLD, fontWeight: 700 }}>📈 個別株の推移</div>
        <div style={{ display: "flex", gap: 4 }}>
          {curs.length > 1 && curs.map((c) => (
            <button key={c} onClick={() => { setCur(c); setIdx(null); }} style={chip(cc === c, GOLD)}>{MARKET[c]}</button>
          ))}
          <SmallBtn disabled={loading} onClick={() => setReload((n) => n + 1)} title="株価を取り直す">🔄 更新</SmallBtn>
        </div>
      </div>
      {/* 7つを1列に等分(折り返すと「全期間」だけ2行目に残って半端に見えた) */}
      {/* 9つを5列×2段に(📅期間指定は2マスぶん)。1列だとスマホで文字が詰まりすぎた */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: 4, marginTop: 8 }}>
        {RANGES.map((r) => (
          <button key={r.key} onClick={() => { setRange(r.key); try { localStorage.setItem("kabu-asset-range", r.key); } catch (e) { /* 表示だけ */ } }}
            style={{ ...chip(range === r.key, GOLD), padding: "4px 0", textAlign: "center", ...(r.key === "custom" ? { gridColumn: "span 2" } : {}) }}>{r.label}</button>
        ))}
      </div>
      {range === "custom" && (
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", marginTop: 8, fontSize: 12, color: "#8b93b8" }}>
          <input type="date" value={custom.from} max={custom.to || todayIso} onChange={(e) => e.target.value && saveCustom({ ...custom, from: e.target.value })} style={dateInput} />
          〜
          <input type="date" value={custom.to} min={custom.from} max={todayIso} onChange={(e) => saveCustom({ ...custom, to: e.target.value || todayIso })} style={dateInput} />
          {firstHoldDate(positions) && (
            <button onClick={() => saveCustom({ ...custom, from: firstHoldDate(positions) })} style={{ ...chip(false, GOLD), fontSize: 10.5 }}>最初の購入日から</button>
          )}
          <button onClick={() => saveCustom({ ...custom, to: todayIso })} style={{ ...chip(false, GOLD), fontSize: 10.5 }}>今日まで</button>
        </div>
      )}
      {range === "all" && (
        <div style={{ fontSize: 10.5, color: "#8088ad", marginTop: 5 }}>
          {since ? <>全期間＝いちばん早い購入日（{fullDate(since)}）から今まで</> : "購入日の記録が無いため、5年ぶんを表示しています（購入日か📒売買の記録を入れると、持ち始めからになります）"}
        </div>
      )}
      {(range === "ytd" || range === "custom") && (
        <div style={{ fontSize: 10.5, color: "#8088ad", marginTop: 5 }}>
          {range === "ytd" ? "年初来＝去年の最後の取引日の終値から今日まで" : "開始日の前の取引日の終値を起点に、終了日までを表示します"}
          {fetchKey === "3y" || fetchKey === "5y" || fetchKey === "10y" || fetchKey === "max" ? "（1年より長い期間は週ごとの終値です）" : ""}
        </div>
      )}
    </>
  );

  if (positions.length === 0) {
    return (
      <SectionFx rank={PAGE_FX_RANK} color={GOLD} className="kzGlassPanel" style={box}>
        {header}
        <div style={{ fontSize: 12, color: "#8b93b8", lineHeight: 1.8, marginTop: 10 }}>
          保有中の銘柄に「株数」と「平均取得単価」を入れると、ここに資産の推移が出ます（銘柄の編集画面から。購入日も入れると、その日から数えます）。
        </div>
      </SectionFx>
    );
  }
  if (loading || !H) {
    return (
      <SectionFx rank={PAGE_FX_RANK} color={GOLD} className="kzGlassPanel" style={box}>
        {header}
        <div style={{ height: 200, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, color: "#8088ad", border: "1px dashed #262d4d", borderRadius: 10, marginTop: 10 }}>
          {loading ? "株価の履歴を集めています…" : "この期間の株価データを取得できませんでした"}
        </div>
      </SectionFx>
    );
  }

  /* ---- グラフの寸法 ---- */
  const pts = H.points;
  const n = pts.length;
  const W = Math.max(280, boxW), HH = 230, PADL = 6, PADR = 54, PADT = 14, PLOTB = HH - 46, LANE = HH - 34, AXIS = HH - 8;
  const plotR = W - PADR;
  const x = (i) => PADL + (i / Math.max(1, n - 1)) * (plotR - PADL);
  const long = ["3y", "5y", "10y", "max"].includes(fetchKey);
  const i0 = idx === null ? n - 1 : idx;
  const P = pts[i0];
  // 内わけの起点は表示期間のはじめの日。まだ何も持っていない日なら「0円から」になり、内わけの合計が上の評価額・含み損益と一致する。
  // ⚠ 以前は「最初に持っていた日」を起点にしていたため、その日の評価額・含み損益のぶんだけ上の数字と合わなかった(オーナー指摘)
  const P0 = pts[0];
  const fromZero = !P0.items.length;

  // この期間の損益: 期間のはじめを0とした「含み損益＋確定した損益」の増減
  const T0 = P0.pnl + P0.realized;
  const totalOf = (p) => p.pnl + p.realized - T0;
  const benchLine = mode === "total" && bSym !== "off" ? benchmarkMoves(pts, bench[bKey]) : null;
  const benchName = ((BENCH[cc] || []).find((b) => b.key === bSym) || {}).label;

  // 見方ごとの縦軸
  let lo, hi;
  if (mode === "value") { lo = Math.min(...pts.map((p) => Math.min(p.value, p.cost))); hi = Math.max(...pts.map((p) => Math.max(p.value, p.cost))); lo = Math.max(0, lo - (hi - lo) * 0.15); }
  else if (mode === "total") { const all = [...pts.map(totalOf), ...(benchLine || [])]; lo = Math.min(0, ...all); hi = Math.max(0, ...all); }
  else if (mode === "pnl") { lo = Math.min(0, ...pts.map((p) => p.loss)); hi = Math.max(0, ...pts.map((p) => p.gain)); }
  else { lo = 0; hi = Math.max(...pts.map((p) => p.value)); }
  const nt = niceTicks(lo * toYen, hi * toYen, 4), tk = { lo: nt.lo / toYen, hi: nt.hi / toYen, ticks: nt.ticks.map((v) => v / toYen) }; // 目盛りは、見ている通貨できりのいい数字に
  const span = tk.hi - tk.lo || 1;
  const y = (v) => PADT + (1 - (v - tk.lo) / span) * (PLOTB - PADT);
  const path = (get) => pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(get(p)).toFixed(1)}`).join("");
  const band = (top, bot) => `${path(top)}${pts.map((p, i) => `L${x(n - 1 - i).toFixed(1)},${y(bot(pts[n - 1 - i])).toFixed(1)}`).join("")}Z`;
  const gid = `kzAsset-${cc}`;

  // 銘柄の積み上げ: 並びは図鑑No.順で固定(色はタイプ色)
  const stackIds = mode === "stack" ? Object.values(H.stocks).sort((a, b) => (a.no || 0) - (b.no || 0)).map((s) => s.id) : [];
  const stackLayers = stackIds.map((id, k) => {
    const below = (p) => stackIds.slice(0, k).reduce((a, j) => a + ((p.items.find((it) => it.id === j) || {}).value || 0), 0);
    const top = (p) => below(p) + ((p.items.find((it) => it.id === id) || {}).value || 0);
    return { id, d: band(top, below), color: (TYPES[H.stocks[id].type] || {}).color || "#8b93b8" };
  });

  const pick = (e) => {
    const svg = svgRef.current; if (!svg) return;
    const r = svg.getBoundingClientRect();
    const i = Math.round(((e.clientX - r.left - PADL) / (plotR - PADL)) * (n - 1));
    setIdx(Math.max(0, Math.min(n - 1, i)));
  };
  const hasLot = pts.some((p) => p.build > 0); // ⚖️信用: 評価額には含み損益だけが入る
  const evAt = H.events.filter((e) => e.index === i0);
  const flow = flowBetween(P0, P);
  const dateTicks = [0, 0.33, 0.66, 1].map((f) => Math.round(f * (n - 1)));
  const tugTotal = P.gain - P.loss || 1;

  /* ---- 読み取り欄(なぞった日 or 最新) ---- */
  const readout = (
    <div data-asset-read style={{ marginTop: 4 }}>
      <DayBar date={P.date} latest={idx === null} onReset={() => setIdx(null)} note={`・${P.items.length}銘柄`} />
      <div style={{ display: "flex", flexWrap: "nowrap", alignItems: "baseline", gap: 14, marginTop: 2, minWidth: 0 }}>
        <span style={{ fontFamily: mono, fontSize: 22, lineHeight: "32px", color: "#f2f4ff", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{m$(P.value, cc)}</span>
        <span style={{ fontSize: 12, color: "#c7cdec", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>取得額 {m$(P.cost, cc)}</span>
      </div>
      {hasLot && <div style={{ fontSize: 12, color: "#c7cdec" }}>⚖️信用の建玉 {m$(P.build, cc)}<span style={{ fontSize: 10.5, color: "#8088ad" }}>（評価額には含み損益だけ）</span></div>}
      <div style={{ fontSize: 13, color: "#f2f4ff", marginTop: 2 }}>
        含み損益 <b style={{ fontFamily: mono, fontSize: 15, lineHeight: "22px", fontVariantNumeric: "tabular-nums" }}>{m$(P.pnl, cc, true)}</b>
        <span style={{ color: "#8b93b8" }}>（取得額比 {P.base ? fmtPct((P.pnl / P.base) * 100) : "—"}）</span>
      </div>
      {/* ＋と−の綱引きバー: 左が含み益の合計、右が含み損の合計。長さは金額の比 */}
      <div style={{ display: "flex", height: 10, borderRadius: 6, overflow: "hidden", marginTop: 8, background: "#1b2140" }}>
        <div style={{ width: `${(P.gain / tugTotal) * 100}%`, background: `linear-gradient(90deg, ${PLUS}66, ${PLUS})`, transition: "width .15s" }} />
        <div style={{ width: `${(-P.loss / tugTotal) * 100}%`, background: `linear-gradient(90deg, ${MINUS}, ${MINUS}66)`, transition: "width .15s" }} />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginTop: 4, fontVariantNumeric: "tabular-nums" }}>
        <span style={{ color: PLUS }}>＋ {m$(P.gain, cc)}<span style={{ color: "#8b93b8" }}>（{P.gainN}銘柄）</span></span>
        <span style={{ color: MINUS }}>− {m$(Math.abs(P.loss), cc)}<span style={{ color: "#8b93b8" }}>（{P.lossN}銘柄）</span></span>
      </div>
      {/* できごと欄: 高さを2行ぶんに固定して、買/売の日をなぞっても下のグラフが動かないようにする。
          同じ日に複数あれば1件目＋「ほか○件」 */}
      <div style={{ marginTop: 6, height: 34, overflow: "hidden", fontSize: 12, lineHeight: "17px", borderTop: "1px dashed rgba(255,255,255,.08)", paddingTop: 3 }}>
        {evAt.length === 0 ? (
          <span style={{ color: "#8088ad" }}>📝 この日のできごと：なし（買／売 の日をなぞると、その日の取引が出ます）</span>
        ) : (() => {
          const e = evAt[0];
          return (
            <span style={{ color: "#dfe4ff", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
              {evAt.length > 1 && <b style={{ color: "#ffd166" }}>{evAt.length}件 </b>}{e.kind === "buy" ? "📥" : "📤"} {e.label}：{e.name}（{e.shares ? `${e.shares.toLocaleString()}株・` : ""}{m$(e.amount, cc)}{e.kind === "sell" && e.realized != null ? `・確定した損益 ${m$(e.realized, cc, true)}` : ""}）
            </span>
          );
        })()}
      </div>
    </div>
  );

  /* ---- 評価額の変化の内訳(期間のはじめ → いまの日) ---- */
  // 物差しは「期間のはじめ→どの日までの変化でも、いちばん大きかった値」に固定する(銘柄ごとの棒と同じ考え方)。
  // ⚠ その日の3本の最大に合わせると、投資額が変わらなくても株価の動きで投資額の棒が伸び縮みして見えた(オーナー指摘)
  let flowMax = 1;
  pts.forEach((pt) => { const f = flowBetween(P0, pt); flowMax = Math.max(flowMax, Math.abs(f.dCost), Math.abs(f.dPnl), Math.abs(f.dRealized), Math.abs(f.dMove), Math.abs(f.dValue)); });
  // ％の物差し(2026-11・オーナー要望で％も併記): 評価額のブロックは「期間のはじめの評価額」、損益のブロックは「その日の投資額」に対する割合
  // 💰損益は「元本(その日の投資額)に対する割合」(2026-11・オーナー指定「損益のみ元本に対した比率で、他は今のまま」)。何の％か分かるよう「元本比」と書く
  // 2026-11 見直し(オーナー指摘「評価額ブロックの％が何に対してか分からない／含み損益の％が損益ブロックと違うのはおかしい」):
  //   ％の横に必ず物差しの名前を書く。評価額の増減は「はじめの評価額比」(期間のはじめの評価額から何％増えたか)、
  //   含み損益・確定した損益は どちらのブロックでも同じ「取得額比」(その日の取得額＝持っている株を買った金額)
  const pctOf = (v, base, label = "") => (base > 0 ? `${label}${fmtPct((v / base) * 100)}` : null);
  const flowRow = (label, v, color, sub, pct) => (
    <div style={{ display: "grid", gridTemplateColumns: "108px minmax(16px,1fr) 104px", alignItems: "center", gap: 8, fontSize: 12 }}>
      <span style={{ color: "#8b93b8", lineHeight: 1.25, whiteSpace: "nowrap" }}>{label}{sub && <span style={{ display: "block", fontSize: 10.5, color: "#8088ad", whiteSpace: "normal" }}>{sub}</span>}</span>
      <div style={{ position: "relative", height: 8 }}>
        <div style={{ position: "absolute", left: "50%", top: -2, bottom: -2, width: 1, background: "#3b4470" }} />
        <div style={{ position: "absolute", top: 0, bottom: 0, borderRadius: 4, background: color,
          left: v >= 0 ? "50%" : `${50 - (Math.abs(v) / flowMax) * 50}%`, width: `${(Math.abs(v) / flowMax) * 50}%` }} />
      </div>
      <span style={{ textAlign: "right", color: "#dfe4ff", fontFamily: mono, fontVariantNumeric: "tabular-nums", lineHeight: "16px" }}>
        {m$(v, cc, true)}
        {pct && <span style={{ display: "block", fontSize: 10.5, color: "#8b93b8" }}>{pct}</span>}
      </span>
    </div>
  );
  /* 2つの問いに分けて、どちらも「足し算」で合うようにする(利益は＋・損は−のまま読める)。
     ⚠ 以前は「評価額の変化＝①＋②＋③」に合わせるため、確定した利益をマイナスで出していた(ややこしい＝オーナー指摘)
       上: 評価額の変化            = 投資額の増減   ＋ 含み損益の増減
       下: 損益(株価の動きの成果) = 含み損益の増減 ＋ 確定した損益  (並びはオーナー指定) */
  const secTitle = (t, sub) => (
    <div style={{ fontSize: 12, color: "#c7cdec", fontWeight: 700 }}>{t}<span style={{ fontWeight: 400, color: "#8088ad", fontSize: 10.5 }}>　{sub}</span></div>
  );
  const sign = (v) => (v >= 0 ? PLUS : MINUS);
  const flowCard = i0 > 0 && P.items.length > 0 && (
    <div style={{ marginTop: 10, border: "1px solid #2a3050", borderRadius: 10, padding: "9px 11px", display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 6 }}>
      <div style={{ fontSize: 12, color: "#8b93b8" }}>
        🔀 {fromZero ? "保有なし（0円）" : fullDate(P0.date)} → {fullDate(P.date)}まで
        <div style={{ fontSize: 10.5, lineHeight: "16px", color: "#8088ad", ...(cc === "USD" ? { minHeight: 32 } : {}) }}>
          {fromZero
            ? "期間のはじめはまだ何も持っていないので、評価額・含み損益は上の数字と一致します"
            : <>期間のはじめ（{fullDate(P0.date)}）の評価額 {m$(P0.value, H.currency)}・含み損益 {m$(P0.pnl, H.currency, true)} からの変化です</>}
        </div>
      </div>
      {!flowOpen && <><Row label="評価額の変化">{m$(flow.dValue, H.currency, true)}</Row><div style={{ fontSize: 10.5, color: "#8088ad", textAlign: "right", marginTop: -4 }}>取得額の増減＋含み損益の増減</div>
      <Row label="この期間の損益" color={sign(flow.dMove)}>{`${m$(flow.dMove, H.currency, true)}（${pctOf(flow.dMove, P.base) || "—"}）`}</Row><div style={{ fontSize: 10.5, color: "#8088ad", textAlign: "right", marginTop: -4 }}>含み損益の増減＋確定した損益<br />％は取得額比</div></>}
      <FoldBtn open={flowOpen} label="内わけを見る" onClick={() => setFlowOpen(!flowOpen)} style={{ textAlign: "left", padding: "3px 0" }} />
      {flowOpen && <>      {secTitle("💼 評価額", "いまの株価×株数")}
      {flowRow("取得額の増減", flow.dCost, COST, "買った・売った株の取得額", pctOf(flow.dCost, P0.value, "はじめの評価額比 "))}
      {flowRow("＋ 含み損益の増減", flow.dPnl, sign(flow.dPnl), null, pctOf(flow.dPnl, P.base, "取得額比 "))}
      <div style={{ borderTop: "1px dashed #2a3050" }} />
      {flowRow("＝ 評価額の変化", flow.dValue, GOLD, null, pctOf(flow.dValue, P0.value, "はじめの評価額比 "))}
      <div style={{ height: 4 }} />
      {secTitle("💰 損益", "株価の動きで増えた・減ったぶん")}
      {flowRow("含み損益の増減", flow.dPnl, sign(flow.dPnl), "持っている株の評価", pctOf(flow.dPnl, P.base, "取得額比 "))}
      {flowRow("＋ 確定した損益", flow.dRealized, EXIT, flow.dRealized ? "売って確定" : "この間の売却なし", flow.dRealized ? pctOf(flow.dRealized, P.base, "取得額比 ") : null)}
      <div style={{ borderTop: "1px dashed #2a3050" }} />
      {flowRow("＝ この期間の損益", flow.dMove, sign(flow.dMove), null, pctOf(flow.dMove, P.base, "取得額比 "))}
      <Help label="評価額と損益のちがい・％の見方">
        売った株の損益は、売った時点で「確定した損益」になって手元のお金に移るので、評価額（持っている株）には入りません。
        そのため評価額の変化には含み損益の増減だけが入り、この期間の損益には確定したぶんも足しています。
        <br />％の見方：「取得額比」＝その日の取得額（{m$(P.cost, H.currency)}・持っている株を買った金額{hasLot ? "。信用の建玉も足した金額で割っています" : ""}）に対する割合（含み損益と同じ物差し）。「はじめの評価額比」＝期間のはじめの評価額{fromZero ? "（0円なので出しません）" : `（${m$(P0.value, H.currency)}）`}から何％増えた・減ったか。物差しが違うので、評価額のブロックの％どうしは足し算になりません。
      </Help></>}
    </div>
  );

  /* ---- 銘柄の一覧(2026-12: 「含み損益」と「構成比」の2つの一覧を1つにまとめ、「この期間の損益」を足した) ----
     1銘柄1段に 評価額・構成比・含み損益 をいつも出し、上の切り替えで 大きい数字・棒・並び を変える。
     棒の物差しは「表示期間の全部の日・全部の銘柄でいちばん大きい値」に固定する(％でも金額でも同じ)。
     ⚠ その日の最大に合わせると、いちばん大きい銘柄がどの日も右端に張り付き、日をまたいだ増減が見えなかった(オーナー指摘)
     ⚠ 含み損益の既定は％: 金額だと保有数の多い銘柄ほど長くなる(オーナーと相談して決定) */
  const moves = stockFlows(H, P0, P);
  const moveOf = Object.fromEntries(moves.map((m) => [m.id, m.move]));
  const itemOf = Object.fromEntries(P.items.map((it) => [it.id, it]));
  const comp = (it) => (P.value > 0 ? (it.value / P.value) * 100 : 0);
  const byType = listBy === "comp" && compBy === "type";
  let maxAbs = 1;
  if (listBy === "move") pts.forEach((pt) => stockFlows(H, P0, pt).forEach((m) => { maxAbs = Math.max(maxAbs, Math.abs(m.move)); }));
  else if (listBy === "pnl") { maxAbs = barBy === "pct" ? 0.01 : 1; pts.forEach((pt) => pt.items.forEach((it) => { maxAbs = Math.max(maxAbs, Math.abs(barBy === "pct" ? it.pct : it.pnl)); })); }
  else maxAbs = 100;
  let listRows;
  if (byType) {
    const m = {};
    P.items.forEach((it) => {
      const s = H.stocks[it.id] || {}, t = TYPES[s.type] || {};
      const o = (m[s.type] ||= { key: `t-${s.type}`, label: `${t.icon || ""} ${t.label || "その他"}`, color: t.color || "#8b93b8", value: 0, pnl: 0, cost: 0, n: 0 });
      o.value += it.value; o.pnl += it.pnl; o.cost += it.base; o.n++;
    });
    listRows = Object.values(m).map((o) => ({ ...o, w: comp(o), main: `${comp(o).toFixed(1)}%`, sub: `${o.n}銘柄・評価額 ${m$(o.value, cc)}・含み損益 ${m$(o.pnl, cc, true)}（${o.cost ? fmtPct((o.pnl / o.cost) * 100) : "—"}）` }));
  } else {
    const ids = listBy === "move" ? moves.map((m) => m.id) : P.items.map((it) => it.id);
    listRows = ids.map((id) => {
      const s = H.stocks[id] || {}, it = itemOf[id], mv = moveOf[id] || 0;
      const w = listBy === "move" ? mv : listBy === "pnl" ? (barBy === "pct" ? it.pct : it.pnl) : comp(it);
      const pnlTxt = it && `含み損益 ${m$(it.pnl, cc, true)}（${fmtPct(it.pct)}）`;
      return { key: id, id, label: s.name, color: (TYPES[s.type] || {}).color || "#8b93b8", w,
        main: listBy === "move" ? m$(mv, cc, true) : listBy === "pnl" ? (barBy === "pct" ? fmtPct(it.pct) : m$(it.pnl, cc, true)) : `${comp(it).toFixed(1)}%`,
        // 大きい数字に出したものは、下の行からは省く
        sub: !it ? "この期間に売却（確定した損益をふくむ）"
          : listBy === "pnl" ? `${barBy === "pct" ? m$(it.pnl, cc, true) : fmtPct(it.pct)}・評価額 ${m$(it.value, cc)}（全体の${comp(it).toFixed(1)}%）`
          : listBy === "comp" ? `評価額 ${m$(it.value, cc)}・${pnlTxt}`
          : `評価額 ${m$(it.value, cc)}（${comp(it).toFixed(1)}%）・${pnlTxt}` };
    });
  }
  listRows.sort((a, b) => b.w - a.w);
  const miniChip = (on, label, onClick) => <button key={label} onClick={onClick} style={{ ...chip(on, "#dfe4ff"), padding: "2px 9px", fontSize: 10.5 }}>{label}</button>;
  const setBar = (k) => { setBarBy(k); try { localStorage.setItem("kabu-asset-bar", k); } catch (e) { /* 表示だけ */ } };
  const setComp = (k) => { setCompBy(k); try { localStorage.setItem("kabu-asset-comp", k); } catch (e) { /* 表示だけ */ } };
  const centered = listBy !== "comp";
  const breakdown = (
    <div style={{ marginTop: 14 }}>
      <div style={{ fontSize: 12, color: "#c7cdec", fontWeight: 700, marginBottom: 6 }}>📋 銘柄ごと<span style={{ fontWeight: 400, fontSize: 10.5, color: "#8b93b8" }}>　{listBy === "move" ? `${fromZero ? "持ち始め" : fullDate(P0.date)} → ${fullDate(P.date)}` : `${fullDate(P.date)} 時点`}</span></div>
      <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginBottom: 6 }}>
        {[["move", "この期間の損益"], ["pnl", "含み損益"], ["comp", "構成比"]].map(([k, l]) => <button key={k} onClick={() => setListBy(k)} style={chip(listBy === k, GOLD)}>{l}</button>)}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, minHeight: 24, marginBottom: 6 }}>
        <span style={{ fontSize: 10.5, color: "#8b93b8" }}>
          {listBy === "move" ? <>合計 <b style={{ color: "#f2f4ff" }}>{m$(flow.dMove, cc, true)}</b>（上の「この期間の損益」と同じ）</> : listBy === "pnl" ? <>合計 <b style={{ color: "#f2f4ff" }}>{m$(P.pnl, cc, true)}</b></> : <>評価額 <b style={{ color: "#f2f4ff" }}>{m$(P.value, cc)}</b> のうち</>}
        </span>
        <span style={{ display: "flex", gap: 4, flexShrink: 0 }}>
          {listBy === "pnl" && <>{miniChip(barBy === "pct", "％", () => setBar("pct"))}{miniChip(barBy === "amt", "金額", () => setBar("amt"))}</>}
          {listBy === "comp" && <>{miniChip(compBy === "stock", "銘柄別", () => setComp("stock"))}{miniChip(compBy === "type", "タイプ別", () => setComp("type"))}</>}
        </span>
      </div>
      {listBy === "comp" && ( // 1本の帯で全体の割合を見せる
        <div style={{ display: "flex", height: 12, borderRadius: 6, overflow: "hidden", background: "#1b2140", marginBottom: 8 }}>
          {listRows.map((o, i) => <div key={o.key} title={`${o.label} ${o.main}`} style={{ width: `${o.w}%`, background: o.color, opacity: byType ? 0.9 : i % 2 ? 0.82 : 1, borderRight: "1px solid #0e1122" }} />)}
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)" }}>
        {listRows.map((o) => {
          const len = Math.min(1, Math.abs(o.w) / maxAbs);
          return (
            <div key={o.key} data-asset-row={o.id || o.key} onClick={() => o.id && onSelect && onSelect(o.id)} style={{ cursor: o.id ? "pointer" : "default", padding: "6px 0", borderTop: "1px solid #1a2038" }}>
              <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.15fr) minmax(50px,1fr) minmax(84px,auto)", alignItems: "center", gap: 8, fontSize: 13 }}>
                <span style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                  <span style={{ width: 7, height: 7, borderRadius: 2, flexShrink: 0, background: o.color }} />
                  <span style={{ color: "#f2f4ff", fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{o.label}</span>
                </span>
                <div style={{ position: "relative", height: 9, borderRadius: 4, background: centered ? "transparent" : "#1b2140" }}>
                  {centered && <div style={{ position: "absolute", left: "50%", top: -2, bottom: -2, width: 1, background: "#3b4470" }} />}
                  <div style={{ position: "absolute", top: 0, bottom: 0, borderRadius: 3, opacity: 0.9, background: centered ? (o.w >= 0 ? PLUS : MINUS) : o.color,
                    left: !centered ? 0 : o.w >= 0 ? "50%" : `${50 - len * 50}%`, width: `${Math.max(len * (centered ? 50 : 100), 0.8)}%` }} />
                </div>
                <b style={{ textAlign: "right", fontVariantNumeric: "tabular-nums", color: "#f2f4ff", whiteSpace: "nowrap" }}>{o.main}</b>
              </div>
              <div style={{ fontSize: 10.5, color: "#8b93b8", marginTop: 1, paddingLeft: 13, fontVariantNumeric: "tabular-nums", lineHeight: "16px", ...(cc === "USD" ? { minHeight: 32 } : {}) /* ドル⇄円で行数が変わっても動かない */ }}>{o.sub}</div>
            </div>
          );
        })}
      </div>
      <Help label="一覧の見方" style={{ marginTop: 4 }}>
        この期間の損益＝含み損益の増減＋その間に確定した損益。上から、増えた金額の大きい順です（おすすめ順ではありません）。
        棒の長さは、この期間でいちばん大きかった値をいっぱいとして、どの日を選んでも同じ物差しで比べられます。
        {hasLot && "信用の株は、評価額に含み損益だけを入れています。"}含み損益の％は保有数に左右されません（資産への効き方は「金額」で）。構成比は評価額に占める割合の事実で、偏りの良し悪しの判定はしていません。タップで銘柄の詳細へ。
      </Help>
    </div>
  );

  return (
    <SectionFx rank={PAGE_FX_RANK} color={GOLD} className="kzGlassPanel" style={box}>
      {header}
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,7fr) minmax(0,7fr) minmax(0,4.7fr) minmax(0,4.7fr)", gap: 4, marginTop: 8 }}>
        {MODES.map((m) => <button key={m.key} onClick={() => setMode(m.key)} style={{ ...chip(mode === m.key, "#dfe4ff"), padding: "4px 3px", textAlign: "center", boxSizing: "border-box", minWidth: 0 }}><Fit max={12}>{m.label}</Fit></button>)}
      </div>

      {cc === "USD" && us.can && <div data-hist-cur style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginTop: 9 }}><span style={{ fontSize: 10.5, color: "#8088ad" }}>円は、過去のぶんも今のレート（1ドル＝{fx.rate.toFixed(2)}円・{ymd(fx.date)} {fx.time}・遅延）で直した目安です</span><CurBtn us={us} /></div>}
      <div key="chart" className={us.cls(cc)}>
      <div ref={boxRef} className="kzChartGlass" style={{ marginTop: 10, "--kzChartCol": GOLD }}>
        <svg ref={svgRef} width={W} height={HH} viewBox={`0 0 ${W} ${HH}`}
          style={{ display: "block", touchAction: "pan-y", maxWidth: "100%", cursor: "crosshair" }}
          onPointerDown={pick} onPointerMove={(e) => { if (e.pointerType === "mouse" || e.buttons) pick(e); }}>
          <defs>
            <linearGradient id={`${gid}-v`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={GOLD} stopOpacity="0.28" /><stop offset="100%" stopColor={GOLD} stopOpacity="0" />
            </linearGradient>
            {/* 投資額の線より上=含み益の側、下=含み損の側 */}
            <clipPath id={`${gid}-above`}><path d={`${path((p) => p.cost)}L${x(n - 1)},0L${x(0)},0Z`} /></clipPath>
            <clipPath id={`${gid}-below`}><path d={`${path((p) => p.cost)}L${x(n - 1)},${HH}L${x(0)},${HH}Z`} /></clipPath>
          </defs>
          {tk.ticks.map((v) => (
            <g key={v}>
              <line x1={PADL} x2={plotR} y1={y(v)} y2={y(v)} stroke="#fff" strokeOpacity={v === 0 && (mode === "pnl" || mode === "total") ? 0.3 : 0.07} />
              <text x={plotR + 6} y={y(v) + 4} fontSize="10.5" fill="#7c84a8">{fmtAxis(v * toYen, toYen === 1 ? cc : "JPY")}</text>
            </g>
          ))}
          {dateTicks.map((i, k) => (
            <text key={k} x={x(i)} y={AXIS} fontSize="10.5" fill="#7c84a8" textAnchor={k === 0 ? "start" : k === dateTicks.length - 1 ? "end" : "middle"}>{fmtDate(pts[i].date, long)}</text>
          ))}

          {mode === "value" && (
            <g>
              <path d={`${path((p) => p.value)}L${x(n - 1)},${PLOTB}L${x(0)},${PLOTB}Z`} fill={`url(#${gid}-v)`} />
              <path d={band((p) => p.value, (p) => p.cost)} fill={PLUS} fillOpacity="0.28" clipPath={`url(#${gid}-above)`} />
              <path d={band((p) => p.value, (p) => p.cost)} fill={MINUS} fillOpacity="0.32" clipPath={`url(#${gid}-below)`} />
              <path d={path((p) => p.cost)} fill="none" stroke={COST} strokeWidth="1.4" strokeDasharray="5 4" />
              <path d={path((p) => p.value)} fill="none" stroke={GOLD} strokeWidth="2.2" strokeLinejoin="round" />
            </g>
          )}
          {mode === "total" && (
            <g>
              <path d={band((p) => Math.max(0, totalOf(p)), () => 0)} fill={PLUS} fillOpacity="0.28" />
              <path d={band(() => 0, (p) => Math.min(0, totalOf(p)))} fill={MINUS} fillOpacity="0.32" />
              {benchLine && <path data-bench d={benchLine.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("")} fill="none" stroke={BENCH_COL} strokeWidth="1.8" strokeDasharray="6 3" strokeLinejoin="round" />}
              <path d={path(totalOf)} fill="none" stroke="#f2f4ff" strokeWidth="2.2" strokeLinejoin="round" />
            </g>
          )}
          {mode === "pnl" && (
            <g>
              <path d={band((p) => p.gain, () => 0)} fill={PLUS} fillOpacity="0.35" />
              <path d={band(() => 0, (p) => p.loss)} fill={MINUS} fillOpacity="0.38" />
              <path d={path((p) => p.gain)} fill="none" stroke={PLUS} strokeWidth="1.2" />
              <path d={path((p) => p.loss)} fill="none" stroke={MINUS} strokeWidth="1.2" />
              <path d={path((p) => p.pnl)} fill="none" stroke="#f2f4ff" strokeWidth="2.2" strokeLinejoin="round" />
            </g>
          )}
          {mode === "stack" && stackLayers.map((L) => (
            <path key={L.id} d={L.d} fill={L.color} fillOpacity={P.items.some((it) => it.id === L.id) ? 0.5 : 0.25} stroke={L.color} strokeOpacity="0.9" strokeWidth="0.8" />
          ))}

          {/* できごとの印(買った日・売った日) */}
          <line x1={PADL} x2={plotR} y1={LANE} y2={LANE} stroke="#fff" strokeOpacity="0.06" />
          {H.events.map((e, k) => (
            <g key={k} onPointerDown={(ev) => { ev.stopPropagation(); setIdx(e.index); }} style={{ cursor: "pointer" }}>
              <circle cx={x(e.index)} cy={LANE} r="7" fill="#0e1122" stroke={e.kind === "buy" ? GOLD : COST} strokeWidth="1.3" />
              <text x={x(e.index)} y={LANE + 3.5} fontSize="9" textAnchor="middle" fill={e.kind === "buy" ? GOLD : COST}>{e.kind === "buy" ? "買" : "売"}</text>
            </g>
          ))}

          {/* なぞっている日 */}
          <line x1={x(i0)} x2={x(i0)} y1={PADT - 4} y2={PLOTB} stroke="#dfe4ff" strokeOpacity={idx === null ? 0.18 : 0.55} strokeDasharray="3 3" />
          {mode === "value" && <><circle cx={x(i0)} cy={y(P.cost)} r="3.5" fill={COST} /><circle cx={x(i0)} cy={y(P.value)} r="5" fill="#fff" stroke={GOLD} strokeWidth="2" /></>}
          {mode === "pnl" && <><circle cx={x(i0)} cy={y(P.gain)} r="3.5" fill={PLUS} /><circle cx={x(i0)} cy={y(P.loss)} r="3.5" fill={MINUS} /><circle cx={x(i0)} cy={y(P.pnl)} r="5" fill="#fff" stroke="#0e1122" strokeWidth="2" /></>}
          {benchLine && <circle cx={x(i0)} cy={y(benchLine[i0])} r="4" fill={BENCH_COL} />}
          {mode === "total" && <circle cx={x(i0)} cy={y(totalOf(P))} r="5" fill="#fff" stroke="#0e1122" strokeWidth="2" />}
          {mode === "stack" && <circle cx={x(i0)} cy={y(P.value)} r="5" fill="#fff" stroke={GOLD} strokeWidth="2" />}
        </svg>
      </div>
      {readout}
      {mode === "total" && (
        <div data-bench-box style={{ marginTop: 8, border: "1px solid #2a3050", borderRadius: 10, padding: "8px 11px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap", marginBottom: 6 }}>
            <span style={{ fontSize: 10.5, color: "#8b93b8", marginRight: 2 }}>指数と並べる</span>
            {[...(BENCH[cc] || []), { key: "off", label: "なし" }].map((b) => <button key={b.key} onClick={() => chooseBench(b.key)} style={{ ...chip(benchSel[cc] === b.key, b.key === "off" ? "#8b93b8" : BENCH_COL), padding: "2px 9px", fontSize: 10.5 }}>{b.label}</button>)}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: "3px 10px", fontSize: 12, color: "#c7cdec", fontVariantNumeric: "tabular-nums" }}>
            <span><b style={{ color: "#f2f4ff" }}>━</b> あなたの株（{fullDate(P.date)}まで）</span><b data-bench-mine style={{ color: "#f2f4ff" }}>{m$(totalOf(P), cc, true)}</b>
            {bSym !== "off" && <><span><b style={{ color: BENCH_COL }}>┅</b> 同じ日に同じ金額を{benchName}に入れていたら</span><b data-bench-value style={{ color: BENCH_COL }}>{benchLine ? m$(benchLine[i0], cc, true) : bench[bKey] === undefined ? "取得中…" : "取得できず"}</b></>}
          </div>
          {bSym !== "off" && (
            <Help label="指数との比べ方" style={{ marginTop: 3 }}>
              期間のはじめの評価額ぶんを指数で持っていたことにして、株を買った日には同じ金額を指数に足し、売った日には同じ金額を引き出した、として計算した試算です。
              配当・手数料・税金は、どちらにも入れていません（配当の多い株ほど、実際より低く出ます）。
            </Help>
          )}
          <div style={{ fontSize: 10.5, color: "#8088ad", marginTop: 2 }}>過去の値動きを並べた事実で、今後の成績や売買の推奨を示すものではありません</div>
        </div>
      )}
      {/* 凡例 */}
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", fontSize: 10.5, color: "#8b93b8", marginTop: 6 }}>
        {mode === "value" && <><span><b style={{ color: GOLD }}>━</b> 評価額</span><span><b style={{ color: COST }}>┅</b> 取得額</span><span><b style={{ color: PLUS }}>■</b> 取得額より上（含み益）</span><span><b style={{ color: MINUS }}>■</b> 取得額より下（含み損）</span></>}
        {mode === "pnl" && <><span><b style={{ color: PLUS }}>■</b> 含み益の合計</span><span><b style={{ color: MINUS }}>■</b> 含み損の合計</span><span><b style={{ color: "#f2f4ff" }}>━</b> 差し引き</span></>}
        {mode === "total" && <span><b style={{ color: "#f2f4ff" }}>━</b> この期間の損益（含み損益の増減＋確定した損益）。期間のはじめ＝0</span>}
        {mode === "stack" && <span>色＝銘柄のタイプ。積み上げた高さが評価額の合計</span>}
        {H.events.length > 0 && <span>買／売＝あなたが記録した購入・買い増し・売却（タップでその日へ）</span>}
      </div>

      {flowCard}
      {breakdown}
      </div>

      <div style={{ fontSize: 10.5, color: "#8088ad", marginTop: 8, lineHeight: 1.7 }}>
        過去の終値（遅延データ）からさかのぼって計算した<b>試算</b>で、良し悪しの判定や売買の推奨ではありません。
        {H.assumed.length > 0 && <> 購入日が未入力の銘柄（{H.assumed.join("・")}）は、表示期間のはじめから保有していたものとして計算しています。</>}
        {H.skipped.length > 0 && <> 株価を取得できなかった銘柄（{H.skipped.join("・")}）は含まれていません。</>}
      </div>
      <Help label="計算のしかた">
        記録した株数・平均取得単価・購入日・売却日・「📒 売買の記録」を、その日の終値に掛けて再現しています（平均取得単価は移動平均）。
        配当は入っていません（上の💰始めてからの損益に入ります）。為替の動きによる増減は入っていません。
      </Help>
    </SectionFx>
  );
}
