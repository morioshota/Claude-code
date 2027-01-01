/* 📊 分析タブの「全体｜個別株｜積立｜借入」(借入は Loans.jsx)(2026-12末・オーナー要望)
   全体: 個別株＋積立の総資産・割合・推移・何に投資しているか / 積立: 入れたお金と評価額・ファンド・毎月の設定・リバランス・CSV
   方針(CLAUDE.md): 事実の表示だけ。割合の良し悪し・将来の予測・売買の推奨は書かない。＋/−は空色/薄紫 */
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { TYPES } from "../data/constants.js";
import { Fit, Help, btnStyle } from "./ui.jsx";
import { Box, Row, Big, DayBar, SmallBtn, FoldBtn, REGION_ICON } from "./parts.jsx";
import { renderGuardian, drawTreeGlow } from "./guardianTree.js";
import { guardianFrom, guardianTalk, FRUIT_STEP } from "../lib/guardian.js";
import { sceneUrl } from "../lib/scenery.js";
import { seasonOf } from "./Ranch.jsx";
import { fmtMoney, fmtPct, holdingOf } from "../lib/holdings.js";
import { fmtDayPct, staleNote, fundNote } from "../lib/daily.js";
import { useUsdJpy, sumJpy } from "../lib/fx.js";
import { positionsOf, fetchCharts, buildHistory, firstHoldDate, rangeForSince, totalsOf } from "../lib/portfolio.js";
import { totalAssets } from "../lib/assets.js";
import { today } from "../lib/util.js";
import * as F from "../lib/funds.js";
import { findFunds, searchFund, fetchFundPrice } from "../lib/useFunds.js";

const mono = "'DotGothic16', ui-monospace, monospace";
const PLUS = "#7dd3fc", MINUS = "#c4b5fd", GOLD = "#ffd166", MINT = "#5eead4", GRAY = "#c7cdec";
const sign = (v) => (v > 0 ? PLUS : v < 0 ? MINUS : GRAY);
const yen = (v, s) => fmtMoney(v, "JPY", s);
const small = { fontSize: 10.5, color: "#8b93b8", lineHeight: 1.7 };
const field = { boxSizing: "border-box", width: "100%", minWidth: 0, background: "#12152a", border: "1px solid #2a3050", borderRadius: 10, color: "#eef1ff", padding: "9px 10px", fontSize: 16, outline: "none" };
const md = (d) => `${d.slice(0, 4)}/${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const ymText = (m) => `${m.slice(0, 4)}/${Number(m.slice(5, 7))}`;
const numOf = (s) => Number(String(s).normalize("NFKC").replace(/[,\s円¥口]/g, ""));

/* 面と線のグラフ。layers: [{label,color,values,dash,stack}]。stack は下から積み上げ。なぞった日の値を下の固定の欄に出す */
/* at=なぞっている点(null=最新)。親が持つ=グラフの外の数字も同じ日にそろえられる */
function AreaChart({ dates, layers, total, at: i, onAt: setI }) {
  const box = useRef(null), [w, setW] = useState(300), H = 150;
  useEffect(() => { const el = box.current, f = () => setW(Math.floor(el.clientWidth)); f(); if (typeof ResizeObserver === "undefined") return undefined; const ro = new ResizeObserver(f); ro.observe(el); return () => ro.disconnect(); }, []);
  const n = dates.length, at = i === null ? n - 1 : Math.min(i, n - 1);
  const tops = []; layers.forEach((l, k) => tops.push(l.values.map((v, j) => v + (l.stack && k ? tops[k - 1][j] : 0))));
  const max = Math.max(1, ...tops.flat()) * 1.06, t0 = Date.parse(dates[0]), t1 = Date.parse(dates[n - 1]) || t0 + 1;
  const X = (j) => ((Date.parse(dates[j]) - t0) / Math.max(1, t1 - t0)) * (w - 2) + 1, Y = (v) => H - (Math.max(0, v) / max) * (H - 6);
  const line = (a) => a.map((v, j) => `${j ? "L" : "M"}${X(j).toFixed(1)} ${Y(v).toFixed(1)}`).join("");
  const under = (k) => (layers[k].stack && k ? [...tops[k - 1]].map((v, j) => [j, v]).reverse().map(([j, v]) => `L${X(j).toFixed(1)} ${Y(v).toFixed(1)}`).join("") : `L${X(n - 1).toFixed(1)} ${H}L${X(0).toFixed(1)} ${H}`);
  const touch = (e) => { const r = e.currentTarget.getBoundingClientRect(), t = t0 + ((e.clientX - r.left) / r.width) * (t1 - t0); let b = 0; dates.forEach((d, j) => { if (Math.abs(Date.parse(d) - t) < Math.abs(Date.parse(dates[b]) - t)) b = j; }); setI(b); };
  const ticks = [0, 0.5, 1].map((k) => t0 + (t1 - t0) * k), man = (v) => (v >= 1e8 ? `${+(v / 1e8).toFixed(2)}億` : `${Math.round(v / 1e4).toLocaleString("ja-JP")}万`);
  return (
    <div ref={box}>
      <svg width={w} height={H + 16} onPointerDown={touch} onPointerMove={(e) => { if (e.buttons || e.pointerType === "mouse") touch(e); }} style={{ display: "block", touchAction: "pan-y", cursor: "crosshair" }}>
        {[0.5, 1].map((k) => <g key={k}><line x1="0" x2={w} y1={Y((max / 1.06) * k)} y2={Y((max / 1.06) * k)} stroke="#252b48" strokeDasharray="2 4" /><text x="2" y={Y((max / 1.06) * k) + 10} fontSize="9.5" fill="#8b93b8">{man((max / 1.06) * k)}</text></g>)}
        {layers.map((l, k) => <path key={l.label} d={`${line(tops[k])}${under(k)}Z`} fill={l.color} opacity={l.stack ? 0.42 : 0.15} />)}
        {layers.map((l, k) => <path key={l.label} d={line(tops[k])} fill="none" stroke={l.color} strokeWidth={l.dash ? 1.5 : 2} strokeDasharray={l.dash ? "4 3" : undefined} />)}
        <line x1={X(at)} x2={X(at)} y1="0" y2={H} stroke="#f2f4ff" opacity=".45" />
        {layers.map((l, k) => <circle key={l.label} cx={X(at)} cy={Y(tops[k][at])} r="3" fill={l.color} />)}
        {ticks.map((t, k) => <text key={k} x={k === 0 ? 1 : k === 1 ? w / 2 : w - 1} y={H + 12} fontSize="9.5" fill="#8b93b8" textAnchor={["start", "middle", "end"][k]}>{ymText(new Date(t).toISOString().slice(0, 7))}</text>)}
      </svg>
      <DayBar date={dates[at]} latest={at === n - 1} onReset={() => setI(null)} />
      <div data-chart-read style={{ display: "grid", gridTemplateColumns: `repeat(${layers.length + 1}, minmax(0,1fr))`, gap: 6, marginTop: 2 }}>
        {[["", ...total(at).slice(0, 2), "#f2f4ff", total(at)[2]], ...layers.map((l) => [l.dash ? "┅ " : "■ ", l.label, yen(l.values[at]), l.color])].map(([m, a, b, c, p]) => (
          <div key={a + m} style={{ minWidth: 0 }}><Fit max={10.5} style={{ color: m ? c : "#8b93b8" }}>{m}{a}</Fit><Fit max={12.5} style={{ color: "#f2f4ff", fontWeight: 700 }}>{b || "\u00a0"}</Fit>{p !== undefined && <Fit max={10.5} style={{ color: "#8b93b8" }}>{p ? `取得額比 ${p}` : "\u00a0"}</Fit>}</div>
        ))}
      </div>
    </div>
  );
}
const RANGES = [["1y", "1年", 365], ["3y", "3年", 1096], ["all", "全期間", 0]];
const Ranges = ({ value, onChange }) => <span style={{ display: "flex", gap: 4 }}>{RANGES.map(([k, l]) => <button key={k} aria-pressed={value === k} onClick={() => onChange(k)} style={{ appearance: "none", font: "inherit", cursor: "pointer", fontSize: 12, padding: "4px 9px", borderRadius: 8, border: `1px solid ${value === k ? GOLD : "#2a3050"}`, background: value === k ? "#ffd1661f" : "transparent", color: value === k ? GOLD : "#8b93b8" }}>{l}</button>)}</span>;
const sinceOf = (k) => { const d = RANGES.find((r) => r[0] === k)[2]; return d ? new Date(Date.parse(today()) - d * 864e5).toISOString().slice(0, 10) : ""; };

export function AssetTabs({ value, onChange }) {
  return (
    <div data-asset-tabs style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0,1fr))", gap: 6, marginBottom: 10 }}>
      {[["all", "全体"], ["stock", "個別株"], ["fund", "積立"], ["loan", "借入"]].map(([k, l]) => <button key={k} data-asset-tab={k} aria-pressed={value === k} onClick={() => onChange(k)} style={{ appearance: "none", font: "inherit", cursor: "pointer", padding: "9px 0", borderRadius: 10, fontSize: 13, fontWeight: 700, border: `1.5px solid ${value === k ? GOLD : "#252b48"}`, background: value === k ? "#ffd1661f" : "#0e1122", color: value === k ? GOLD : "#8b93b8" }}>{l}</button>)}
    </div>
  );
}

/* 含み損益の％(取得額比)。何も持っていない日は出さない */
const costPct = (value, cost) => (cost > 0 ? fmtPct((value / cost - 1) * 100) : "");

/* ================= 全体 ================= */
export function TotalView({ stocks, quotes, fund, onFund }) {
  const usd = stocks.some((s) => /^[^0-9]/.test(String(s.code || "")) && (holdingOf(s) || s.status === "sold"));
  const fx = useUsdJpy(usd), rate = fx ? fx.rate : null, sum = fund.sum, day = today();
  const a = totalAssets({ stocks, quotes, fund: sum, rate });
  const [mixBy, setMixBy] = useState("region"), [range, setRange] = useState("all"), [charts, setCharts] = useState(null), [at, setAt] = useState(null);
  useEffect(() => setAt(null), [range]);
  const pos = useMemo(() => positionsOf(stocks), [stocks]);
  const first = [firstHoldDate(pos), sum && sum.since].filter(Boolean).sort()[0] || "", since = sinceOf(range) > first ? sinceOf(range) : first, key = rangeForSince(since || null);
  const sig = pos.map((p) => `${p.stock.id}:${p.shares}:${p.from}:${p.to}`).join("|");
  useEffect(() => { let ok = true; setCharts(null); fetchCharts(pos, key).then((m) => { if (ok) setCharts(m); }); return () => { ok = false; }; }, [sig, key]); // eslint-disable-line react-hooks/exhaustive-deps
  const hist = useMemo(() => {
    if (!charts || !fund.funds) return null;
    const h = ["JPY", "USD"].map((c) => (c === "USD" && !rate ? null : buildHistory(pos, charts, c, since))).filter(Boolean), f = F.fundHistory(fund.funds, fund.px, day, since);
    const dates = [...new Set([...h.flatMap((x) => x.dates), ...f.map((p) => p.date)])].filter((d) => d >= since).sort(); if (dates.length < 2) return null;
    const walk = (pts, mul = 1) => { let k = -1; return dates.map((d) => { while (k + 1 < pts.length && pts[k + 1].date <= d) k++; return k < 0 ? 0 : pts[k].value * mul; }); };
    const st = h.map((x) => walk(x.points, x.currency === "USD" ? rate : 1));
    return { dates, stock: dates.map((_, j) => st.reduce((q, v) => q + v[j], 0)), fund: walk(f) };
  }, [charts, fund.funds, fund.px, rate, since]); // eslint-disable-line react-hooks/exhaustive-deps
  // 始めてからの損益: 個別株の始めてからの損益(含み＋確定＋配当) ＋ 積立(評価額−入れたお金)
  const tl = totalsOf(stocks, quotes, day).list, life = sumJpy(Object.fromEntries(tl.map((t) => [t.currency, t.pnl])), rate || 0) + (sum ? sum.gain : 0);
  // 何に投資しているか: 国・地域 / タイプ / 銘柄。図鑑の「パーティ分析」はここへまとめた(2026-12末・オーナー承認)
  const mix = {}, put = (key, label, color, v) => { if (v > 0) (mix[key] ||= { key, label, color, v: 0 }).v += v; };
  const region = (r, v) => put(r, `${REGION_ICON[r]} ${F.REGIONS[r][0]}`, F.REGIONS[r][1], v);
  stocks.forEach((s) => { const h = holdingOf(s), q = quotes[s.id]; if (!h || !h.spot || !q) return; const v = h.spot.shares * q.close * (q.currency === "USD" ? rate || 0 : 1), t = TYPES[s.type] || TYPES.metal;
    if (mixBy === "region") region(F.regionOfStock(s), v); else if (mixBy === "type") put(s.type, `${t.icon} ${t.label}`, t.color, v); else put(s.id, s.name, t.color, v); });
  (sum ? sum.items : []).forEach((x) => { if (mixBy === "region") region(F.regionOfName(x.name), x.value); else if (mixBy === "type") put("fund", "🌳 積立", MINT, x.value); else put(x.fund, x.name, MINT, x.value); });
  const mixes = Object.values(mix).sort((p, q) => q.v - p.v), mt = mixes.reduce((q, m) => q + m.v, 0) || 1;
  const sp = a.value > 0 ? (a.stock.value / a.value) * 100 : 0;
  return (<>
    <Box color={GOLD} data-total-view>
      <Big label="💼 総資産（個別株＋積立）">{yen(a.value)}</Big>
      <Row label={a.date && a.date !== day ? `${Number(a.date.slice(5, 7))}/${Number(a.date.slice(8))} の増減` : "今日"} lit color={sign(a.day)}>{yen(a.day, true)}（{fmtDayPct(a.dayPct)}）</Row>
      <Row label="含み損益（取得額比）" color={sign(a.pnl)}>{yen(a.pnl, true)}（{fmtPct(a.pct)}）</Row>
      {a.stock.build > 0 && <Row label="うち⚖️信用の含み損益" color={sign(a.stock.mPnl)}>{yen(a.stock.mPnl, true)}</Row>}
      <Row label="始めてからの損益" color={sign(life)}>{yen(life, true)}</Row>
      {a.fund > 0 ? (<>
        <div style={{ display: "flex", height: 13, borderRadius: 8, overflow: "hidden", margin: "11px 0 6px", background: MINT }}><i style={{ width: `${sp}%`, background: GOLD }} /></div>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 8 }}>
          <div><b style={{ fontSize: 12, color: GOLD }}>■ 📈 個別株 {sp.toFixed(1)}%</b><Fit max={13} style={{ color: "#f2f4ff" }}>{yen(a.stock.value)}</Fit></div>
          <div><b style={{ fontSize: 12, color: MINT }}>■ 🌳 積立 {(100 - sp).toFixed(1)}%</b><Fit max={13} style={{ color: "#f2f4ff" }}>{yen(a.fund)}</Fit></div>
        </div>
      </>) : <button onClick={onFund} style={{ ...btnStyle(MINT), marginTop: 10 }}>🌳 積立を登録する</button>}
      <div style={{ ...small, fontSize: 10.5, color: "#8088ad", marginTop: 8 }}>
        株価は遅延データ、積立は最新の基準価額（毎日夜に決まります）{a.stale.length ? `。今日の増減に、${staleNote(a.stale)}` : ""}{a.fund > 0 && !a.dayIn ? `。${fundNote(a, sum)}` : ""}{usd && rate ? `。1ドル＝${rate.toFixed(2)}円の参考レートで換算` : ""}{a.noRate ? "。レートを取れないため、ドルの株は入っていません" : ""}{a.missing ? `。株価を取れない${a.missing}銘柄は入っていません` : ""}{a.stock.build > 0 ? `。信用で買った金額（建玉 ${yen(a.stock.build)}）は入れず、含み損益だけを足しています` : ""}
      </div>
    </Box>
    <Box title="📈 全体の推移" color={GOLD} extra={<Ranges value={range} onChange={setRange} />}>
      {hist ? <AreaChart dates={hist.dates} at={at} onAt={setAt} total={(j) => ["総資産", yen(hist.stock[j] + hist.fund[j])]} layers={[{ label: "積立", color: MINT, values: hist.fund, stack: true }, { label: "個別株", color: GOLD, values: hist.stock, stack: true }]} /> : <div style={{ ...small, minHeight: 205 }}>{charts ? "表示できる記録がまだありません" : "読みこみ中…"}</div>}
      <Help label="計算のしかた">今の記録と過去の値段から計算した試算です。ドルの株は、過去のぶんも今のレートで換算しています。購入日が無い株は、期間のはじめから持っていたものとして計算します。</Help>
    </Box>
    {mixes.length > 0 && <Box title="🥧 何に投資しているか" color={GOLD} data-mix>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: 5, marginBottom: 9 }}>
        {[["region", "国・地域"], ["type", "タイプ"], ["item", "銘柄"]].map(([k, l]) => <button key={k} aria-pressed={mixBy === k} onClick={() => setMixBy(k)} style={{ appearance: "none", font: "inherit", cursor: "pointer", fontSize: 12, fontWeight: 700, padding: "6px 0", borderRadius: 8, border: `1px solid ${mixBy === k ? GOLD : "#2a3050"}`, background: mixBy === k ? "#ffd1661f" : "transparent", color: mixBy === k ? GOLD : "#8b93b8" }}>{l}</button>)}
      </div>
      {mixes.map((m) => <div key={m.key} data-mix-row={m.key} style={{ margin: "8px 0" }}>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto 48px", gap: 8, alignItems: "baseline", fontSize: 12 }}><span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{m.label}</span><span style={{ color: "#8b93b8" }}>{yen(m.v)}</span><b style={{ textAlign: "right", fontSize: 13 }}>{((m.v / mt) * 100).toFixed(1)}%</b></div>
        <i style={{ display: "block", height: 7, borderRadius: 4, background: "#1b2140", overflow: "hidden", marginTop: 3 }}><i style={{ display: "block", height: "100%", width: `${(m.v / mt) * 100}%`, background: m.color }} /></i>
      </div>)}
      <div style={{ ...small, fontSize: 10.5, color: "#8088ad" }}>{a.stock.build > 0 ? "信用で買った株は入れていません。" : ""}{mixBy === "region" ? "名前と証券コードからの大まかな分け方です（全世界の中にも米国株や日本株が入っています）。" : ""}割合の事実だけで、良し悪しの判定や推奨ではありません</div>
    </Box>}
  </>);
}

/* ================= 積立 ================= */
/* 大樹の枠: いまの姿・つぎの変化・これまでの変化。タップでひとこと */
const SEEN = "kabu-tree-seen";
/* 評価額が最高のあいだの、葉のきらきら(牧場と同じ絵)。画面の外・ほかの画面のときは止める */
function TreeGlow({ tree, z }) {
  const ref = useRef(null), W = tree.cv.width, H = tree.cv.height;
  useEffect(() => {
    const el = ref.current, ctx = el.getContext("2d"), calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches; let raf = 0, on = true, last = 0;
    const draw = (now) => { if (!calm && on) raf = requestAnimationFrame(draw); if (now - last < 60) return; last = now; ctx.clearRect(0, 0, W, H); drawTreeGlow(ctx, tree, 0, 0, 1, calm ? null : now); };
    const go = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); }; go();
    const io = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([e]) => { on = e.isIntersecting; if (on) go(); }); if (io) io.observe(el);
    return () => { on = false; cancelAnimationFrame(raf); if (io) io.disconnect(); };
  }, [tree, W, H]);
  return <canvas ref={ref} data-tree-glow width={W} height={H} style={{ position: "absolute", left: "50%", bottom: 0, width: Math.round(W * z), height: Math.round(H * z), transform: "translateX(-50%)", imageRendering: "pixelated", pointerEvents: "none" }} />;
}

function GuardianBox({ g, sum }) {
  const [say, setSay] = useState(""), [open, setOpen] = useState(false);
  const [fresh] = useState(() => { try { const old = JSON.parse(localStorage.getItem(SEEN) || "null"); return old ? g.got.filter((x) => !old.includes(x.key)).map((x) => x.key) : []; } catch (e) { return []; } }); // 前に見たときから増えたもの
  const keys = g.got.map((x) => x.key).join();
  useEffect(() => { if (sum.priced) try { localStorage.setItem(SEEN, JSON.stringify(keys.split(","))); } catch (e) { /* 表示だけ */ } }, [keys, sum.priced]);
  const season = seasonOf(new Date().getMonth() + 1);
  const pic = useMemo(() => { const r = renderGuardian(g, season); return { tree: r, src: r.cv.toDataURL(), w: r.cv.width, h: r.cv.height }; }, [g.height, g.fruits, g.gold, g.moves, g.regions.join(), keys, season.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const z = Math.min(1.5, 235 / pic.h), talk = () => { const l = guardianTalk(g, { funds: g.regions.length, since: sum.since }).filter((x) => x !== say); setSay(l[Math.floor(Math.random() * l.length)]); };
  return (
    <Box title="🌳 積立の大樹" color={MINT} data-guardian extra={<span style={{ fontSize: 12, fontWeight: 700, color: "#f2f4ff" }}>{Math.floor(g.months / 12) ? `${Math.floor(g.months / 12)}年` : ""}{g.months % 12 ? `${g.months % 12}か月` : ""}</span>}>
      <button onClick={talk} aria-label="大樹に話しかける" style={{ appearance: "none", padding: 0, cursor: "pointer", width: "100%", height: 262, position: "relative", overflow: "hidden", borderRadius: 14, border: "1px solid #2a3050", display: "flex", alignItems: "flex-end", justifyContent: "center", backgroundImage: `url(${sceneUrl("life")})`, backgroundSize: "cover", backgroundPosition: "50% 100%", imageRendering: "pixelated" }}>
        <img alt={`積立の大樹（${g.months}か月）`} src={pic.src} width={Math.round(pic.w * z)} height={Math.round(pic.h * z)} style={{ imageRendering: "pixelated", display: "block", maxWidth: "none", flexShrink: 0 }} />
        {g.glow && <TreeGlow tree={pic.tree} z={z} />}
        <span style={{ position: "absolute", left: 10, right: 10, top: 8, display: "flex", justifyContent: "center" }}><span style={{ background: "#fffef2", color: "#2b2416", border: "1.5px solid #6b5a36", borderRadius: 10, padding: "4px 10px", fontSize: 12, fontWeight: 700 }}>{say || "（タップで 話しかける）"}</span></span>
      </button>
      {sum.peakValue > 0 && <div data-tree-peak style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0 8px", fontSize: 12, marginTop: 8 }}><span style={{ color: g.glow ? GOLD : GRAY, fontWeight: 700 }}>{g.glow ? "✨ 評価額の最高を更新中" : "評価額の最高"}</span><span style={{ color: "#f2f4ff" }}>{yen(sum.peakValue)}<span style={{ color: "#8b93b8" }}>（{md(sum.peakDate)}）</span></span></div>}
      {g.next.map((x) => <div key={x.key} data-tree-next={x.by} style={{ marginTop: 9 }}>
        <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0 8px", fontSize: 12 }}><span style={{ color: GRAY }}>つぎ：{x.icon} {x.name}</span><span style={{ color: "#8b93b8" }}>{x.left}</span></div>
        <div style={{ height: 7, borderRadius: 4, background: "#1b2140", overflow: "hidden", marginTop: 3 }}><i style={{ display: "block", height: "100%", width: `${Math.min(100, x.rate * 100)}%`, background: x.by === "months" ? MINT : GOLD }} /></div>
      </div>)}
      <FoldBtn open={open} close="大樹の成長記録をたたむ" onClick={() => setOpen(!open)} label={<>大樹の成長記録（{g.got.length}）{fresh.length > 0 && <b style={{ marginLeft: 6, color: "#2a1a00", background: GOLD, borderRadius: 6, padding: "1px 6px", fontSize: 10.5 }}>NEW {fresh.length}</b>}</>} />
      {open && [...g.got].reverse().map((x) => <div key={x.key} style={{ display: "grid", gridTemplateColumns: "26px minmax(0,1fr)", gap: 6, padding: "6px 0", borderTop: "1px solid #2a3050", fontSize: 12 }}><span style={{ fontSize: 18 }}>{x.icon}</span><span><b style={{ color: "#f2f4ff" }}>{x.name}</b>{fresh.includes(x.key) && <b style={{ color: GOLD }}> NEW</b>}<br /><span style={{ color: "#8b93b8" }}>{x.text}</span></span></div>)}
      <Help label="大樹の育ち方">背の高さと、くだもの・ブランコなどの飾りは、これまででいちばん高かった評価額で育ちます。評価額が下がっても縮んだり減ったりせず、前の最高をこえると、また育ちはじめます。最高を更新しているあいだは、葉がきらきら光ります。鳥の巣やしめ縄などは、積み立てた月数でふえます。くだものは{Math.round(FRUIT_STEP / 1e4)}万円ごとに1つ、100万円ごとに金の実。実と花の色は持っているファンドの種類、きのこはリバランスした月の数です。入れたお金のほうが多い時期は、そちらで数えます。遊びのしるしなので、金額を増やすほど良いという意味ではありません。</Help>
    </Box>
  );
}

/* これまでの記録。開くと年ごと。長くなるので「たたむ」は見出しの横と、画面の下に浮かぶボタンの両方に出す */
function TxLog({ list, nameOf, how, onRemove }) {
  const [more, setMore] = useState(false), [year, setYear] = useState(null), [near, setNear] = useState(false), ref = useRef(null);
  useEffect(() => { if (!more || typeof IntersectionObserver === "undefined") { setNear(false); return undefined; } const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { rootMargin: "0px 0px -140px 0px" }); io.observe(ref.current); return () => io.disconnect(); }, [more]);
  const years = [...new Set(list.map((t) => t.date.slice(0, 4)))], openYear = year === null ? years[0] : year;
  const fold = () => { setMore(false); setYear(null); const y = ref.current.getBoundingClientRect().top + window.scrollY - 90; if (y < window.scrollY) window.scrollTo({ top: y }); };
  const btn = { appearance: "none", font: "inherit", cursor: "pointer", fontSize: 12, fontWeight: 700, padding: "5px 11px", borderRadius: 999, border: `1px solid ${GOLD}88`, background: "#ffd1661f", color: GOLD };
  const row = (t) => <div key={t.id} data-tx={t.kind} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto auto", gap: 8, alignItems: "center", padding: "6px 0", borderTop: "1px solid #2a3050", fontSize: 12 }}>
    <span style={{ minWidth: 0 }}><span style={small}>{md(t.date)}　{how(t)}</span><br />{nameOf(t.fund)}</span><b>{t.kind === "set" ? `${t.units.toLocaleString("ja-JP")}口` : `${t.kind === "sell" ? "−" : "＋"}${yen(t.amount)}`}</b>
    {t.src === "hand" ? <button aria-label="この記録を消す" onClick={() => onRemove(t)} style={{ appearance: "none", border: 0, background: "none", color: "#8b93b8", cursor: "pointer", padding: 6 }}>✕</button> : <span style={{ width: 8 }} />}
  </div>;
  return (
    <div ref={ref} data-tx-log>
      <Box title="📒 これまでの記録" color={MINT} extra={list.length > 5 ? <button onClick={() => (more ? fold() : setMore(true))} style={btn}>{more ? "▲ たたむ" : `すべて見る（${list.length}件）`}</button> : <span style={small}>{list.length}件</span>}>
        {!more ? list.slice(0, 5).map(row) : years.map((y) => { const l = list.filter((t) => t.date.startsWith(y)), on = y === openYear, put = l.filter((t) => t.kind === "buy").reduce((a, t) => a + t.amount, 0), out = l.filter((t) => t.kind === "sell").reduce((a, t) => a + t.amount, 0); return <div key={y}>
          <button data-tx-year={y} aria-expanded={on} onClick={() => setYear(on ? "" : y)} style={{ appearance: "none", font: "inherit", cursor: "pointer", width: "100%", display: "grid", gridTemplateColumns: "auto minmax(0,1fr) auto", gap: 8, alignItems: "baseline", textAlign: "left", padding: "10px 0", border: 0, borderTop: "1px solid #2a3050", background: "none", color: on ? GOLD : GRAY, fontSize: 13, fontWeight: 700 }}><span>{on ? "▼" : "▶"} {y}年</span><span style={{ ...small, textAlign: "right" }}>買い {yen(put)}{out ? `・売り ${yen(out)}` : ""}</span><span style={small}>{l.length}件</span></button>
          {on && l.map(row)}
        </div>; })}
      </Box>
      {more && near && createPortal(<button data-tx-fold onClick={fold} style={{ ...btn, position: "fixed", right: 14, bottom: "calc(env(safe-area-inset-bottom, 0px) + 84px)", zIndex: 29, background: "#2a2410", fontSize: 13, padding: "10px 16px", boxShadow: "0 4px 14px rgba(0,0,0,.55)" }}>▲ 記録をたたむ</button>, document.body)}
    </div>
  );
}

/* ファンドを名前で探して選ぶ */
function FundPick({ value, onPick, names, only }) {
  const [q, setQ] = useState(""), [list, setList] = useState(null), [err, setErr] = useState("");
  if (value) return <div style={{ ...field, fontSize: 13, display: "flex", justifyContent: "space-between", gap: 8 }}><span style={{ minWidth: 0 }}>{value.name}</span><button onClick={() => onPick(null)} aria-label="選び直す" style={{ appearance: "none", border: 0, background: "none", color: "#8b93b8", cursor: "pointer" }}>✕</button></div>;
  const go = async () => { setErr(""); try { const l = await searchFund(q); setList(l); } catch (e) { setErr(e.message); } };
  return (
    <div>
      {names.length > 0 && <select aria-label="持っているファンドから" value="" onChange={(e) => onPick(names.find((x) => x.id === e.target.value))} style={{ ...field, marginBottom: 6 }}><option value="">持っているファンドから選ぶ</option>{names.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}
      {!only && <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 6 }}><input aria-label="ファンドを探す" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") go(); }} placeholder="名前で探す（例：Slim 米国）" style={field} /><button onClick={go} disabled={!q.trim()} style={btnStyle(MINT)}>探す</button></div>}
      {err && <div style={{ ...small, color: "#fca5a5" }}>⚠ {err}</div>}
      {list && (list.length ? <div style={{ maxHeight: 190, overflowY: "auto", marginTop: 6 }}>{list.map((x) => <button key={x.id} onClick={() => onPick(x)} style={{ appearance: "none", font: "inherit", cursor: "pointer", display: "block", width: "100%", textAlign: "left", padding: "9px 10px", border: 0, borderBottom: "1px solid #2a3050", background: "#12152a", color: "#eef1ff", fontSize: 13 }}>{x.name}</button>)}</div> : <div style={small}>見つかりません。三菱UFJ（eMAXISなど）と楽天のファンドに対応しています</div>)}
    </div>
  );
}
const Field = ({ label, hint, children }) => <label style={{ display: "block", marginTop: 8 }}><span style={{ ...small, display: "block" }}>{label}</span>{children}{hint && <span style={{ ...small, fontSize: 10.5, color: "#8088ad" }}>{hint}</span>}</label>;
const Num = ({ label, value, onChange, ...p }) => <input aria-label={label} inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} style={{ ...field, textAlign: "right" }} {...p} />;

export function FundsView({ fund }) {
  const [life, setLife] = useState(false); // 始めてからの損益・入れたお金は、ふだんはたたむ(オーナー要望)
  const { funds, px, sum, save, reload, ready } = fund, day = today(), month = day.slice(0, 7);
  const [form, setForm] = useState(null), [f, setF] = useState({}), [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);
  const [csv, setCsv] = useState(null), [range, setRange] = useState("all"), file = useRef(null), [at, setAt] = useState(null);
  useEffect(() => setAt(null), [range]);
  const hist = useMemo(() => (funds ? F.fundHistory(funds, px, day, sinceOf(range)) : []), [funds, px, day, range]);
  const seen = at !== null && at < hist.length - 1 ? hist[at] : null; // グラフでなぞっている過去の日
  const past = useMemo(() => (seen ? F.fundAt(funds, px, seen.date) : null), [seen && seen.date, funds, px]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!funds || !sum) return null;
  const view = past || sum, guard = guardianFrom(sum);
  const has = F.hasFunds(funds), names = Object.entries(funds.names).map(([id, name]) => ({ id, name })), nameOf = (id) => funds.names[id] || id;
  const open = (k, init = {}) => { setForm(form === k ? null : k); setF({ date: day, from: F.addMonth(month, 1), day: "5", ...init }); setMsg(""); };
  const set = (k) => (v) => setF((o) => ({ ...o, [k]: v && v.target ? v.target.value : v }));
  const run = (fn) => async () => { setBusy(true); setMsg(""); try { await fn(); } catch (e) { setMsg(`⚠ ${e.message || "うまくいきませんでした"}`); } setBusy(false); };
  const commit = async (next, text) => { await save(next); setForm(null); setCsv(null); setMsg(`✓ ${text}`); };
  const need = (ok, text) => { if (!ok) throw new Error(text); };

  const onFile = async (e) => {
    const list = [...(e.target.files || [])]; e.target.value = ""; if (!list.length) return;
    await run(async () => {
      let next = funds, added = 0, dropped = 0, rows = [], skipped = {}, notes = [];
      const read = []; for (const x of list) read.push(F.readFundCsv(F.decodeCsv(await x.arrayBuffer())));
      const all = [...new Set(read.flatMap((r) => r.rows.map((y) => y.name)))], found = {};
      for (let i = 0; i < all.length; i += 80) Object.assign(found, await findFunds(all.slice(i, i + 80)));
      read.sort((p, q) => (p.rows.map((x) => x.date).sort()[0] < q.rows.map((x) => x.date).sort()[0] ? -1 : 1)).forEach((r) => {
        const o = F.importRows(next, r.rows, (nm) => (found[nm] ? found[nm].id : null)); next = o.next; added += o.added; dropped += o.dropped; rows = rows.concat(r.rows); notes = o.planNotes.length ? o.planNotes : notes;
        Object.entries(r.skipped).forEach(([k, v]) => { skipped[k] = (skipped[k] || 0) + v; });
      });
      const ds = rows.map((r) => r.date).sort();
      setCsv({ next, added, dropped, n: rows.length, from: ds[0], to: ds[ds.length - 1], skipped, notes, unknown: all.filter((x) => !found[x]), funds: all.length, check: F.fundSummary(next, px, day) });
    })();
  };
  const doSet = run(async () => {
    const units = numOf(f.units), avg = numOf(f.avg), cash = f.cash ? numOf(f.cash) : undefined;
    need(f.fund, "ファンドを選んでください"); need(units > 0, "口数を入れてください"); need(avg > 0 || sum.items.some((x) => x.fund === f.fund.id), "平均取得価額を入れてください"); need(cash === undefined || cash >= 0, "入れたお金は数字で入れてください");
    await commit(F.addTx(funds, [{ date: f.date, fund: f.fund.id, kind: "set", units, ...(avg > 0 ? { avg } : {}), ...(cash !== undefined ? { cash } : {}) }], { [f.fund.id]: f.fund.name }), "記録しました");
  });
  const doPlan = run(async () => { const amount = numOf(f.amount), d = numOf(f.day); need(f.fund, "ファンドを選んでください"); need(amount > 0, "金額を入れてください"); need(d >= 1 && d <= 31, "積立日は1〜31で入れてください"); await commit(F.addPlan(funds, { fund: f.fund.id, amount, day: d, from: f.from }, { [f.fund.id]: f.fund.name }), "毎月の設定を足しました"); });
  const doReb = run(async () => {
    const amount = numOf(f.amount); need(f.sell && f.buy, "売ったものと買ったものを選んでください"); need(f.sell.id !== f.buy.id, "同じファンドは選べません"); need(amount > 0, "金額を入れてください");
    const p = { ...px }; for (const id of [f.sell.id, f.buy.id]) if (!p[id] && /^[mr]\d+$/.test(id)) p[id] = await fetchFundPrice(id);
    const tx = F.rebalanceTx({ date: f.date, sell: f.sell.id, buy: f.buy.id, amount }, F.pricesFor(F.normFunds(funds), p)); need(tx.every((t) => t.units > 0), "基準価額を取れないため、記録できませんでした");
    const own = sum.items.find((x) => x.fund === f.sell.id); need(own && own.units >= tx[0].units - 1, "売った金額が、持っている評価額より大きくなっています");
    await commit(F.addTx(funds, tx, { [f.sell.id]: f.sell.name, [f.buy.id]: f.buy.name }), "リバランスを記録しました");
  });
  const doChange = run(async () => { const a = numOf(f.amount), d = numOf(f.day); need(a > 0, "金額を入れてください"); need(d >= 1 && d <= 31, "日にちは1〜31で入れてください"); await commit(F.changePlan(funds, f.id, a, f.from, d), "毎月の設定を変えました"); });
  const act = (label, k, c = MINT, init) => <button key={k} aria-expanded={form === k} onClick={() => open(k, init)} style={{ ...btnStyle(c), opacity: form && form !== k ? 0.6 : 1 }}>{label}</button>;
  const box = { marginTop: 10, padding: "10px 12px", borderRadius: 10, background: "#0b0e1f", border: "1px solid #2a3050" };
  const list = [...sum.tx].reverse();
  const HOW = { buy: (t) => (t.src === "est" ? "毎月の積立（目安）" : t.how === "tsumitate" ? "毎月の積立" : t.how === "rebalance" ? "🔁 リバランスで買い" : "買い"), sell: (t) => (t.how === "rebalance" ? "🔁 リバランスで売り" : "売り"), set: () => "✏️ 口数を合わせた" };

  return (<div data-funds>
    {has && <Box color={MINT}>
      <div>
        <div>
          <Big label="🌳 積立の評価額">{yen(sum.value)}</Big>
          {/* 楽天証券の「保有商品一覧」と同じ見方(オーナー要望) */}
          <Row label="含み損益（取得額比）" color={sign(sum.pnl)}>{`${yen(sum.pnl, true)}${sum.cost > 0 ? `（${costPct(sum.value, sum.cost)}）` : ""}`}</Row><Row label="取得額">{yen(sum.cost)}</Row>
          <Row label={sum.date ? `${Number(sum.date.slice(5, 7))}/${Number(sum.date.slice(8))} の増減` : "増減"} color={sign(sum.dayPnl)}>{`${yen(sum.dayPnl, true)}${sum.value - sum.dayPnl > 0 ? `（${fmtDayPct((sum.dayPnl / (sum.value - sum.dayPnl)) * 100)}）` : ""}`}</Row>
          <FoldBtn open={life} label="始めてからの損益を見る" onClick={() => setLife(!life)} />
          {life && <div data-fund-life style={{ paddingTop: 4, borderTop: "1px dashed #2a3050" }}>
            <Row label="始めてからの損益" color={sign(sum.gain)}>{yen(sum.gain, true)}</Row><Row label="入れたお金">{yen(sum.invested)}</Row>
          </div>}
        </div>
      </div>
      {!ready && <div style={{ ...small, color: "#fcd34d" }}>基準価額を読みこみ中…（取れるまでは目安です）</div>}
      {sum.short.length > 0 && <div style={{ ...small, color: "#fcd34d" }}>⚠ {sum.short.map(nameOf).join("・")} は、買った記録より多く売っています。もっと前からのCSVを読みこむと正しくなります</div>}
      {sum.noPrice.length > 0 && <div style={{ ...small, color: "#fcd34d" }}>⚠ {sum.noPrice.map(nameOf).join("・")} は基準価額を自動で取れないため、最後に取引した値段で計算しています</div>}
      <Help label="ことばの意味">「含み損益」は、いま持っているぶんの評価額と取得額の差です（楽天証券の保有商品一覧と同じ見方）。「入れたお金」は、買った金額から売った金額を引いたものです。リバランスは中で移すだけなので変わりません。「始めてからの損益」は評価額と入れたお金の差で、売って確定した損益も入っています（税金は引いていません）。利益の出たファンドを売って買い直すと、その利益のぶん取得額が増え、含み損益は小さくなります。日付のついた「増減」の％は、増減する前の評価額に対する割合です。</Help>
    </Box>}
    {has && hist.length > 1 && <Box title="📈 取得額と評価額" color={MINT} extra={<Ranges value={range} onChange={setRange} />}><AreaChart at={at} onAt={setAt} total={(j) => ["含み損益", yen(hist[j].value - hist[j].cost, true), costPct(hist[j].value, hist[j].cost)]} dates={hist.map((p) => p.date)} layers={[{ label: "評価額", color: MINT, values: hist.map((p) => p.value) }, { label: "取得額", color: GRAY, values: hist.map((p) => p.cost), dash: true }]} /></Box>}
    {has && <Box title="🌱 ファンド" color={MINT} data-fund-list extra={past ? <SmallBtn onClick={() => setAt(null)}>{md(seen.date)} ↩ 最新に戻す</SmallBtn> : <SmallBtn onClick={reload}>🔄 更新</SmallBtn>}>
      {past && !past.items.length && <div style={small}>この日は、まだ何も持っていませんでした</div>}
      {view.items.map((x) => <div key={x.fund} data-fund={x.fund} style={{ padding: "8px 0", borderTop: "1px solid #2a3050" }}>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,auto)", gap: 8, alignItems: "baseline" }}><b style={{ fontSize: 13 }}>{x.name}</b><b style={{ fontSize: 13 }}>{yen(x.value)}</b></div>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "0 8px", fontSize: 12, marginTop: 2 }}><span style={{ color: x.monthly ? "#86efac" : "#8b93b8" }}>{past ? (x.monthly ? `この月の積立 ${yen(x.monthly)}` : "この月の積立なし") : x.monthly ? `積立中・毎月${yen(x.monthly)}` : "積立は停止中・保有のみ"}</span><span style={{ color: sign(x.pnl) }}>{yen(x.pnl, true)}（{fmtPct(x.pct)}）</span></div>
        <div style={{ ...small, fontSize: 10.5 }}>{Math.round(x.units).toLocaleString("ja-JP")}口・取得額 {yen(x.cost)}{x.nav ? `・基準価額 ${Math.round(x.nav).toLocaleString("ja-JP")}円（${Number(x.date.slice(5, 7))}/${Number(x.date.slice(8))}）` : ""}</div>
      </div>)}
      {view.realized !== 0 && <Row label={past ? "この日までに確定した損益" : "これまでに確定した損益"} color={sign(view.realized)}>{yen(view.realized, true)}</Row>}
    </Box>}
    {guard && <GuardianBox key={sum.priced ? "p" : "w"} g={guard} sum={sum} />}
    <Box title={has ? "✏️ 記録する" : "🌳 積立をはじめて登録する"} color={MINT}>
      {!has && <div style={{ ...small, fontSize: 12, marginBottom: 8 }}>楽天証券の取引履歴のCSVを読みこむと、過去の積立・リバランス・金額の変更をまとめて再現します。CSVが無くても、今の口数から始められます。</div>}
      <input ref={file} type="file" multiple accept=".csv,text/csv,text/plain,application/vnd.ms-excel" aria-label="取引履歴のCSV" onChange={onFile} style={{ display: "none" }} />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
        <button disabled={busy} onClick={() => file.current.click()} style={btnStyle(GOLD)}>📥 CSVを読みこむ</button>
        {has && act("🔁 リバランス", "reb")}{act(has ? "✏️ 口数を合わせる" : "✏️ 今の口数から始める", "set")}{act("📅 毎月の設定を足す", "plan")}
      </div>
      <Help label="CSVの用意のしかた">パソコンの楽天証券で「マイメニュー」→「取引履歴」→「投資信託」を開き、期間を「すべて」にしてCSVを保存します（画面の名前は変わっていることがあります）。口座や取引の情報が入っているので、人に渡さないでください。読みこみはこの端末の中で行い、送るのはファンドの名前だけです（値段を調べるため）。同じCSVを何度読んでも二重にはなりません。</Help>
      {csv && <div data-csv-preview style={box}>
        <b style={{ fontSize: 13, color: GOLD }}>この内容で取りこみます</b>
        <div style={{ ...small, fontSize: 12, color: GRAY }}>
          {md(csv.from)}〜{md(csv.to)}・{csv.n}件（新しく足すのは{csv.added}件）・{csv.funds}本のファンド
          {csv.check.items.map((x) => <div key={x.fund}>・{x.name}：{Math.round(x.units).toLocaleString("ja-JP")}口{x.monthly ? `・毎月${yen(x.monthly)}` : ""}</div>)}
          <div>入れたお金：<b>{yen(csv.check.invested)}</b>　確定した損益：<b>{yen(csv.check.realized, true)}</b></div>
          {csv.notes.map((x) => <div key={x.fund} style={{ color: MINT }}>📅 {csv.next.names[x.fund]}：{x.was && x.now ? `毎月${yen(x.was)} → ${yen(x.now)} に変更` : x.now ? `毎月${yen(x.now)}の設定を作ります` : `毎月${yen(x.was)}の設定を終了にします`}</div>)}
          {csv.dropped > 0 && <div style={{ color: "#fcd34d" }}>この期間に手で入れた{csv.dropped}件は、CSVの内容に置き換えます</div>}
          {csv.unknown.length > 0 && <div style={{ color: "#fcd34d" }}>基準価額を自動で取れないファンド：{csv.unknown.join("・")}（取引の値段で計算します）</div>}
          {csv.check.short.length > 0 && <div style={{ color: "#fcd34d" }}>⚠ CSVの最初の日より前に買ったぶんがあるようです（{csv.check.short.map((x) => csv.next.names[x]).join("・")}）。期間を「すべて」にしたCSVを使ってください</div>}
          {Object.keys(csv.skipped).length > 0 && <div style={{ color: "#8b93b8" }}>読みとばした行：{Object.entries(csv.skipped).map(([k, v]) => `${k} ${v}件`).join("・")}</div>}
          <div style={{ color: "#8b93b8" }}>今の口数が証券会社の画面と合っているか、確かめてから取りこんでください</div>
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: 8 }}><button disabled={busy} onClick={run(() => commit(csv.next, `${csv.added}件を取りこみました`))} style={btnStyle("#4ade80")}>✓ 取りこむ</button><button onClick={() => setCsv(null)} style={btnStyle("#8b93b8")}>やめる</button></div>
      </div>}
      {form === "set" && <div style={box}>
        <FundPick value={f.fund} onPick={set("fund")} names={names} />
        <Field label="いまの口数" hint="Yahoo!ファイナンスの「保有数 42.56」は 425,600 口です"><Num label="いまの口数" value={f.units || ""} onChange={set("units")} placeholder="425600" /></Field>
        <Field label="平均取得価額（1万口あたり・円）"><Num label="平均取得価額" value={f.avg || ""} onChange={set("avg")} placeholder="27170" /></Field>
        <Field label="このファンドに入れたお金（分かれば・円）" hint="空欄なら、取得額（口数×平均取得価額）と同じとみなします。はじめて登録するときだけ使います"><Num label="入れたお金" value={f.cash || ""} onChange={set("cash")} /></Field>
        <Field label="いつの口数か"><input type="date" aria-label="いつの口数か" max={day} value={f.date} onChange={set("date")} style={field} /></Field>
        <button disabled={busy} onClick={doSet} style={{ ...btnStyle("#4ade80"), marginTop: 10 }}>記録する</button>
      </div>}
      {form === "plan" && <div style={box}>
        <FundPick value={f.fund} onPick={set("fund")} names={names} />
        <Field label="毎月の金額（円）"><Num label="毎月の金額" value={f.amount || ""} onChange={set("amount")} placeholder="20000" /></Field>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 8 }}><Field label="積立日"><Num label="積立日" value={f.day} onChange={set("day")} /></Field><Field label="いつから"><input type="month" aria-label="いつから" value={f.from} onChange={set("from")} style={field} /></Field></div>
        <button disabled={busy} onClick={doPlan} style={{ ...btnStyle("#4ade80"), marginTop: 10 }}>設定を足す</button>
      </div>}
      {form === "reb" && <div style={box}>
        <div style={small}>売ったもの</div><FundPick value={f.sell} onPick={set("sell")} names={names.filter((x) => sum.items.some((y) => y.fund === x.id && y.units > 0))} only />
        <div style={{ ...small, marginTop: 8 }}>買ったもの</div><FundPick value={f.buy} onPick={set("buy")} names={names} />
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 8 }}><Field label="金額（円）"><Num label="リバランスの金額" value={f.amount || ""} onChange={set("amount")} /></Field><Field label="日付"><input type="date" aria-label="リバランスの日付" max={day} value={f.date} onChange={set("date")} style={field} /></Field></div>
        <div style={small}>「入れたお金」は変わりません。口数は、その日の基準価額からの目安です（あとでCSVを読みこむと実際の数字に置き換わります）</div>
        <button disabled={busy} onClick={doReb} style={{ ...btnStyle("#4ade80"), marginTop: 8 }}>記録する</button>
      </div>}
      {msg && <div data-fund-msg style={{ ...small, fontSize: 12, marginTop: 8, color: msg[0] === "⚠" ? "#fca5a5" : "#86efac" }}>{msg}</div>}
    </Box>
    {funds.plans.length > 0 && <Box title="📅 毎月の積立設定" color={MINT}>
      {[...funds.plans].reverse().sort((p, q) => !!p.to - !!q.to).map((p) => { const over = p.to && p.to < month; return <div key={p.id} data-plan={p.fund} style={{ padding: "8px 0", borderTop: "1px solid #2a3050" }}>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 8, fontSize: 13 }}><b style={{ color: over ? "#8b93b8" : "#f2f4ff" }}>{nameOf(p.fund)}</b><b>{yen(p.amount)}</b></div>
        <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "2px 8px", alignItems: "center" }}><span style={small}>{ymText(p.from)}〜{p.to ? ymText(p.to) : ""}・毎月{p.day}日ごろに約定</span>
          {over ? <span style={small}>終了</span> : p.to ? <span style={small}>{ymText(p.to)}で終了</span> : <span style={{ display: "flex", gap: 6 }}>{act("変える", `chg${p.id}`, MINT, { id: p.id, amount: String(p.amount), day: String(p.day) })}<button disabled={busy} onClick={run(async () => { if (window.confirm(`「${nameOf(p.fund)}」の積立を、今月ぶんまでで終わりにします。よろしいですか？（持っているぶんはそのまま残ります）`)) await commit(F.endPlan(funds, p.id, month), "積立を止めました"); })} style={btnStyle("#8b93b8")}>止める</button></span>}
        </div>
        {form === `chg${p.id}` && <div style={box}><div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 8 }}><Field label="新しい金額（円）"><Num label="新しい金額" value={f.amount} onChange={set("amount")} /></Field><Field label="いつから"><input type="month" aria-label="変更する月" min={p.from} value={f.from} onChange={set("from")} style={field} /></Field></div><Field label="約定する日（毎月）" hint="海外のファンドは、積立日の次の営業日に約定します"><Num label="約定する日" value={f.day} onChange={set("day")} /></Field><button disabled={busy} onClick={doChange} style={{ ...btnStyle("#4ade80"), marginTop: 8 }}>変える</button></div>}
      </div>; })}
      <div style={{ ...small, fontSize: 10.5, color: "#8088ad" }}>この設定から、毎月の積立ぶんを自動で足します（口数は目安）。CSVを読みこむと、実際の数字に置き換わります</div>
    </Box>}
    {list.length > 0 && <TxLog list={list} nameOf={nameOf} how={(t) => HOW[t.kind](t)} onRemove={(t) => run(async () => { if (window.confirm("この記録を消します。よろしいですか？")) await commit(F.removeTx(funds, t.id), "消しました"); })()} />}
    <div style={{ ...small, fontSize: 10.5, color: "#8088ad", marginBottom: 12 }}>基準価額の出典：三菱UFJアセットマネジメント・楽天投信投資顧問。事実の集計で、売買の推奨や将来の予測ではありません</div>
  </div>);
}
