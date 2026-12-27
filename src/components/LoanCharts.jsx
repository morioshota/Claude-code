/* 🏦 借入のグラフと試算(2026-12末・オーナー要望「もっと分析できる作りに」)。借入の画面だけで使う
   色は借入ごとに登録した順で固定(並べ替えても変えない)。元金=灰・利息=金。良し悪しの色分け・返済を勧める言葉は付けない。
   なぞって見た数字は、グラフの下の高さの変わらない欄に出す */
import { useEffect, useMemo, useRef, useState } from "react";
import { Fit } from "./ui.jsx";
import { Box, DayBar, Row } from "./parts.jsx";
import { today, ymd } from "../lib/util.js";
import { fmtMoney } from "../lib/holdings.js";
import { balanceLine, payBars, whatIf, interestTo } from "../lib/loans.js";

export const LOAN = "#cbd5e1";
const COLS = ["#3987e5", "#d95926", "#199e70", "#c98500", "#d55181"], PRI = "#8a97bd", INT = "#ffd166";
export const colOf = (sum, id) => COLS[sum.items.findIndex((x) => x.loan.id === id)] || "#8b93b8";
const yen = (v) => fmtMoney(v, "JPY"), small = { fontSize: 10.5, color: "#8b93b8", lineHeight: 1.6 };
const ym = (d) => `${d.slice(0, 4)}年${+d.slice(5, 7)}月`, man = (v) => (v >= 1e4 ? `${Math.round(v / 1e4).toLocaleString("ja-JP")}万` : `${Math.round(v).toLocaleString("ja-JP")}`);
const Chips = ({ list, value, onChange }) => <span style={{ display: "flex", gap: 4, flexShrink: 0 }}>{list.map(([k, l]) => <button key={k} aria-pressed={value === k} onClick={() => onChange(k)} style={{ appearance: "none", font: "inherit", cursor: "pointer", fontSize: 12, padding: "4px 9px", borderRadius: 8, border: `1px solid ${value === k ? INT : "#2a3050"}`, background: value === k ? "#ffd1661f" : "transparent", color: value === k ? INT : "#8b93b8" }}>{l}</button>)}</span>;
const Dot = ({ c }) => <i style={{ display: "inline-block", width: 8, height: 8, borderRadius: 2, background: c, marginRight: 5, flexShrink: 0 }} />;
const useWidth = () => { const ref = useRef(null), [w, setW] = useState(300); useEffect(() => { const el = ref.current, f = () => setW(Math.max(200, Math.floor(el.clientWidth))); f(); const ro = new ResizeObserver(f); ro.observe(el); return () => ro.disconnect(); }, []); return [ref, w]; };
const drag = (f) => ({ onPointerDown: f, onPointerMove: (e) => { if (e.buttons || e.pointerType === "mouse") f(e); } });
const shift = (d, m) => { const [y, mo, da] = d.split("-").map(Number); return new Date(Date.UTC(y, mo - 1 + m, Math.min(da, 28))).toISOString().slice(0, 10); };

/* 選んだ時期までの利息の合計(オーナー要望)。先の時期=今日から / 今日まで=記録してから。行はいつも出す(高さを変えない) */
const SumRow = ({ sum, day, to }) => <div data-interest-to style={{ marginTop: 5, paddingTop: 3, borderTop: "1px dashed #2a3050" }}><Row label={to > day ? "今日からここまでの利息" : "ここまでに払った利息"} color={INT}>{yen(interestTo(sum, day, to))}</Row></div>;

/* 📉 残高の見通し: 借入ごとの積み上げ。今日より右は、いまの条件のまま続けたときの予定(うすい色) */
export function BalanceOutlook({ sum }) {
  const [box, w] = useWidth(), [range, setRange] = useState("3"), [at, setAt] = useState(null), day = today(), H = 150;
  const line = useMemo(() => balanceLine(sum, day, range === "all" ? "" : shift(day, range === "1" ? -6 : -12), range === "all" ? "9999" : shift(day, 12 * +range)), [sum, range, day]);
  if (line.length < 2) return null;
  const n = line.length, now = Math.max(0, line.findIndex((p) => p.date === day)), i = at === null ? now : Math.min(at, n - 1), P = line[i], base = line[now];
  const t0 = Date.parse(line[0].date), t1 = Math.max(t0 + 864e5, Date.parse(line[n - 1].date)), max = Math.max(1, ...line.map((p) => p.bal)) * 1.06, top = max / 1.06;
  const X = (d) => 1 + ((Date.parse(d) - t0) / (t1 - t0)) * (w - 2), Y = (v) => H - (v / max) * (H - 6);
  const cum = (p, k) => p.bals.slice(0, k + 1).reduce((a, v) => a + v, 0);
  // 段のついた形(返した日に下がる)
  const edge = (k, back) => { const pts = []; line.forEach((p, j) => { if (j) pts.push([X(p.date), Y(k < 0 ? 0 : cum(line[j - 1], k))]); pts.push([X(p.date), Y(k < 0 ? 0 : cum(p, k))]); }); return (back ? pts.reverse() : pts).map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`); };
  const touch = (e) => { const r = e.currentTarget.getBoundingClientRect(), t = t0 + ((e.clientX - r.left) / r.width) * (t1 - t0); let b = 0; line.forEach((p, j) => { if (Math.abs(Date.parse(p.date) - t) < Math.abs(Date.parse(line[b].date) - t)) b = j; }); setAt(b === now ? null : b); };
  const tx = X(day), diff = P.bal - base.bal, show = sum.items.filter((x, k) => line.some((p) => p.bals[k] > 0));
  return (
    <Box title="📉 残高の見通し" color={LOAN} data-loan-outlook extra={<Chips value={range} onChange={(v) => { setRange(v); setAt(null); }} list={[["1", "1年"], ["3", "3年"], ["all", "完済まで"]]} />}>
      <div ref={box}><svg width={w} height={H + 16} role="img" aria-label="借入の残高の見通し" {...drag(touch)} style={{ display: "block", touchAction: "pan-y", cursor: "crosshair" }}>
        {[0.5, 1].map((k) => <line key={k} x1="0" x2={w} y1={Y(top * k)} y2={Y(top * k)} stroke="#252b48" />)}
        {sum.items.map((x, k) => <path key={x.loan.id} d={`M${[...edge(k), ...edge(k - 1, true)].join("L")}Z`} fill={colOf(sum, x.loan.id)} stroke="#10142a" strokeWidth="1.5" />)}
        <rect x={tx} y="0" width={Math.max(0, w - tx)} height={H} fill="#10142a" opacity=".42" />
        {[0.5, 1].map((k) => <text key={k} x={w - 2} y={Y(top * k) + 12} fontSize="10.5" fill="#c7cdec" textAnchor="end" stroke="#10142a" strokeWidth="3" paintOrder="stroke">{man(top * k)}</text>)}
        <line x1={tx} x2={tx} y1="0" y2={H} stroke="#f2f4ff" strokeDasharray="2 3" opacity=".7" />
        <line x1={X(P.date)} x2={X(P.date)} y1="0" y2={H} stroke="#f2f4ff" /><circle cx={X(P.date)} cy={Y(P.bal)} r="4.5" fill="#f2f4ff" stroke="#10142a" strokeWidth="2" />
        <text x={Math.min(w - 14, Math.max(14, tx))} y={H + 13} fontSize="10.5" fill="#f2f4ff" textAnchor="middle">今日</text>
        {tx > 90 && <text x="1" y={H + 13} fontSize="10.5" fill="#8088ad">{ym(line[0].date)}</text>}{tx < w - 90 && <text x={w - 1} y={H + 13} fontSize="10.5" fill="#8088ad" textAnchor="end">{ym(line[n - 1].date)}</text>}
      </svg></div>
      <DayBar date={P.date} latest={i === now} label={i === now ? "（今日）" : P.future ? " の予定" : " の残高"} back="↩ 今日に戻す" onReset={() => setAt(null)} />
      <div data-loan-outlook-read>
        <Row label={<b style={{ color: "#f2f4ff" }}>残高の合計</b>}>{yen(P.bal)}</Row>
        {show.map((x) => <Row key={x.loan.id} label={<><Dot c={colOf(sum, x.loan.id)} />{x.loan.name}</>}>{yen(P.bals[sum.items.indexOf(x)])}</Row>)}
        <SumRow sum={sum} day={day} to={P.date} />
        <div style={{ ...small, textAlign: "right", minHeight: 17 }}>{i === now ? "なぞると、その日の残高が見られます" : `今日との差 ${fmtMoney(diff, "JPY", true)}`}</div>
      </div>
    </Box>
  );
}

/* 💴 返すお金の中身: 元金と利息。月ごと(前6か月〜先12か月)/年ごと。今より先は予定 */
export function PayBreakdown({ sum }) {
  const [box, w] = useWidth(), [by, setBy] = useState("month"), [at, setAt] = useState(null), day = today(), H = 120;
  const bars = useMemo(() => { const l = payBars(sum, day, by); if (by === "year") return l; const lo = shift(day, -5).slice(0, 7), hi = shift(day, 12).slice(0, 7); return l.filter((b) => b.key >= lo && b.key <= hi); }, [sum, by, day]);
  if (!bars.length) return null;
  const n = bars.length, now = Math.max(0, bars.findIndex((b) => b.now)), i = at === null ? now : Math.min(at, n - 1), B = bars[i];
  // 一括返済の月だけ飛び抜けて高いと、ほかの月が見えなくなる。2番目までの3倍で頭を切り、切った印と数字を出す
  const totals = bars.map((b) => b.principal + b.interest).sort((a, b) => b - a), lim = totals[1] > 0 ? Math.min(totals[0], totals[Math.min(2, n - 1)] * 3 || totals[0]) : totals[0], max = Math.max(1, lim) * 1.12;
  const step = w / n, bw = Math.max(2, Math.min(24, step - 2)), h = (v) => (Math.min(v, lim) / max) * (H - 4), name = (k) => (by === "year" ? `${k}年` : ym(`${k}-01`));
  const touch = (e) => { const r = e.currentTarget.getBoundingClientRect(), j = Math.max(0, Math.min(n - 1, Math.floor((e.clientX - r.left) / step))); setAt(j === now ? null : j); };
  const every = Math.ceil(n / Math.floor(w / (by === "year" ? 42 : 34))), tot = B.principal + B.interest;
  return (
    <Box title="💴 返すお金の中身" color={LOAN} data-loan-pays extra={<Chips value={by} onChange={(v) => { setBy(v); setAt(null); }} list={[["month", "月ごと"], ["year", "年ごと"]]} />}>
      <div style={{ ...small, display: "flex", gap: 14, marginBottom: 4 }}><span><Dot c={INT} />利息</span><span><Dot c={PRI} />元金（借入が減るぶん）</span></div>
      <div ref={box}><svg width={w} height={H + 16} role="img" aria-label="返すお金の元金と利息" {...drag(touch)} style={{ display: "block", touchAction: "pan-y", cursor: "crosshair" }}>
        {bars.map((b, j) => { const x = j * step + (step - bw) / 2, t = b.principal + b.interest, cut = t > lim, hi = h(b.interest), hp = Math.max(0, h(t) - hi); return (
          <g key={b.key} opacity={b.future ? 0.62 : 1}>{j === i && <rect x={j * step} y="0" width={step} height={H} fill="#f2f4ff" opacity=".12" />}
            <rect x={x} y={H - hi} width={bw} height={hi} fill={INT} />{hp > 1.5 && <rect x={x} y={H - hi - hp} width={bw} height={hp - 1.5} rx={Math.min(3, bw / 3)} fill={PRI} />}
            {cut && <path d={`M${x - 2} ${H - h(t) + 14}l${bw + 4} -5`} stroke="#10142a" strokeWidth="4" />}</g>); })}
        <line x1="0" x2={w} y1={H} y2={H} stroke="#3b4470" />
        {bars.map((b, j) => ((j - now) % every === 0 ? <text key={b.key} x={Math.min(w - 13, Math.max(13, j * step + step / 2))} y={H + 13} fontSize="10.5" fill={b.now ? "#f2f4ff" : "#8088ad"} textAnchor="middle">{by === "year" ? b.key : `${+b.key.slice(5)}月`}</text> : null))}
      </svg></div>
      <DayBar date="" text={name(B.key)} latest={i === now} label={i === now ? (by === "year" ? "（今年）" : "（今月）") : B.future ? " の予定" : ""} back="↩ 今に戻す" onReset={() => setAt(null)} />
      <div data-loan-pays-read>
        <Row label="返すお金">{yen(tot)}</Row>
        <Row label={<><Dot c={INT} />利息</>}>{`${yen(B.interest)}（${tot ? ((B.interest / tot) * 100).toFixed(1) : "0.0"}%）`}</Row>
        <Row label={<><Dot c={PRI} />元金</>}>{yen(B.principal)}</Row>
        <SumRow sum={sum} day={day} to={`${by === "year" ? `${B.key}-12` : B.key}-31`} />
      </div>
      {totals[0] > lim && <div style={{ ...small, marginTop: 4 }}>／ の印の棒は、とても大きいので途中を省いています</div>}
    </Box>
  );
}

/* ⚖ 借入ごとの重さ: 残高と利息を並べる。並びは登録した順(どれから返すべきかは書かない) */
export function LoanCompare({ sum }) {
  const l = sum.open, mi = (x) => (x.bal * x.rate) / 1200, tb = sum.bal || 1, ti = l.reduce((a, x) => a + mi(x), 0) || 1;
  if (l.length < 2) return null;
  const bar = (label, f, t) => (<div style={{ marginTop: 8 }}>
    <div style={{ ...small, display: "flex", justifyContent: "space-between" }}><span>{label}</span><span style={{ color: "#c7cdec" }}>{yen(t)}</span></div>
    <div style={{ display: "flex", gap: 2, height: 12, marginTop: 3 }}>{l.map((x) => <i key={x.loan.id} style={{ width: `${(f(x) / t) * 100}%`, background: colOf(sum, x.loan.id), borderRadius: 3 }} />)}</div>
  </div>);
  const cell = { textAlign: "right", minWidth: 0 }, grid = { display: "grid", gridTemplateColumns: "minmax(0,1.25fr) minmax(0,.7fr) minmax(0,1fr) minmax(0,1fr)", gap: 6, alignItems: "baseline" };
  return (
    <Box title="🏦 借入ごとの割合" color={LOAN} data-loan-compare>
      {bar("残高の合計", (x) => x.bal, tb)}{bar("1か月にかかる利息の合計（目安）", mi, ti)}
      <div style={{ ...grid, ...small, marginTop: 10 }}><span /><span style={cell}>金利</span><span style={cell}>残高の割合</span><span style={cell}>利息の割合</span></div>
      {l.map((x) => <div key={x.loan.id} style={{ ...grid, fontSize: 12, color: "#f2f4ff", padding: "4px 0", borderTop: "1px solid #1a2038" }}>
        <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}><Dot c={colOf(sum, x.loan.id)} />{x.loan.name}</span>
        <span style={cell}>{x.rate}%</span><span style={cell}>{((x.bal / tb) * 100).toFixed(1)}%</span><span style={cell}>{((mi(x) / ti) * 100).toFixed(1)}%<div style={small}>月 {yen(mi(x))}</div></span></div>)}
      <Row label="金利の平均（残高で重みづけ）">{sum.avgRate.toFixed(2)}%</Row>
    </Box>
  );
}

/* 🧮 返し方を変えたときの試算。保存しない */
export function LoanTry({ sum }) {
  const [id, setId] = useState(""), [how, setHow] = useState("month"), [amt, setAmt] = useState("10000"), l = sum.open.filter((x) => x.end), x = l.find((y) => y.loan.id === id) || l[0];
  const v = Number(String(amt).normalize("NFKC").replace(/[,\s円]/g, "")), r = useMemo(() => (x ? whatIf(x.loan, today(), how, v) : null), [x, how, v]);
  if (!x) return null;
  const field = { boxSizing: "border-box", width: "100%", minWidth: 0, background: "#12152a", border: "1px solid #2a3050", borderRadius: 10, color: "#eef1ff", padding: "9px 10px", fontSize: 16, outline: "none" };
  const g = { display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr) minmax(0,1fr)", gap: 6 }, tr = (a, b, c) => <div style={{ ...g, borderTop: "1px solid #1a2038", padding: "5px 0", alignItems: "baseline" }}><span style={{ fontSize: 12, color: "#8b93b8" }}>{a}</span>{[b, c].map((t, k) => <div key={k} style={{ textAlign: "right", minWidth: 0 }}><Fit max={13} style={{ color: k ? "#f2f4ff" : "#c7cdec", fontWeight: k ? 700 : 400 }}>{t}</Fit></div>)}</div>;
  return (
    <Box title="🧮 返し方を変えたら（試算）" color={LOAN} data-loan-try>
      {l.length > 1 && <select aria-label="試算する借入" value={x.loan.id} onChange={(e) => setId(e.target.value)} style={{ ...field, marginBottom: 8 }}>{l.map((y) => <option key={y.loan.id} value={y.loan.id}>{y.loan.name}（年{y.rate}%）</option>)}</select>}
      <div style={{ display: "grid", gridTemplateColumns: "auto minmax(0,1fr) auto", gap: 8, alignItems: "center" }}><Chips value={how} onChange={setHow} list={[["month", "毎月"], ["once", "今日1回"]]} /><input aria-label="多く返す金額（円）" inputMode="numeric" value={amt} onChange={(e) => setAmt(e.target.value)} style={field} /><span style={{ fontSize: 12, color: "#c7cdec" }}>円 多く返す</span></div>
      {r ? <div data-loan-try-out style={{ marginTop: 10 }}>
        <div style={{ ...g, ...small, textAlign: "right" }}><span /><span>いまのまま</span><span>試算</span></div>
        {tr("返し終わり", ym(r.before.end), r.left ? ym(r.end) : "今日")}{tr("あと何回", `${r.before.left}回`, `${r.left}回`)}{tr("これから払う利息", yen(r.before.leftInterest), yen(r.leftInterest))}
        <Row label="利息の差">{yen(r.saved)}</Row>
      </div> : <div style={{ ...small, marginTop: 8 }}>金額を入れると、いまの返し方との差を計算します</div>}
      <div style={{ ...small, marginTop: 6 }}>計算だけで、記録は変わりません。返し方を勧めるものではありません</div>
    </Box>
  );
}

/* 📅 これからの返済: 1件ずつの次の返済を日付順に */
export function NextPays({ sum }) {
  const l = sum.open.filter((x) => x.nextPay).sort((a, b) => a.next.localeCompare(b.next)), W = "日月火水木金土";
  if (!l.length) return null;
  return (
    <Box title="📅 次の返済" color={LOAN} data-loan-next>
      {l.map((x) => { const d = Math.round((Date.parse(x.next) - Date.parse(today())) / 864e5); return <div key={x.loan.id} style={{ display: "grid", gridTemplateColumns: "auto minmax(0,1fr) auto", gap: 10, padding: "7px 0", borderTop: "1px solid #1a2038", alignItems: "center" }}>
        <span style={{ fontSize: 13, color: "#f2f4ff", fontWeight: 700, minWidth: 74 }}>{+x.next.slice(5, 7)}/{+x.next.slice(8)}（{W[new Date(Date.parse(x.next)).getUTCDay()]}）<div style={small}>{d === 0 ? "今日" : `あと${d}日`}</div></span>
        <span style={{ fontSize: 12, color: "#c7cdec", minWidth: 0, overflowWrap: "anywhere" }}><Dot c={colOf(sum, x.loan.id)} />{x.loan.name}</span>
        <span style={{ textAlign: "right", fontSize: 13, color: "#f2f4ff", fontWeight: 700 }}>{yen(x.nextPay.amount)}<div style={{ ...small, fontWeight: 400 }}>うち利息 {yen(x.nextPay.interest)}</div></span></div>; })}
    </Box>
  );
}
