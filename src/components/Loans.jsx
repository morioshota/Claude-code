/* 🏦 分析タブの「借入」(2026-12末・オーナー要望)。株・積立とは混ぜず、ここだけで管理する(総資産・損益には入れない)。
   計算は lib/loans.js。方針: 事実と計算だけ。借りる・返すことを勧める言葉、良し悪しの色分けは付けない */
import { useEffect, useRef, useState } from "react";
import { Fit, Help, btnStyle } from "./ui.jsx";
import { Box, Row, Big, SmallBtn, FoldBtn } from "./parts.jsx";
import { today, uid, ymd } from "../lib/util.js";
import { fmtMoney } from "../lib/holdings.js";
import { newLoan, balanceLine, KINDS } from "../lib/loans.js";

export const LOAN = "#cbd5e1";
const yen = (v) => fmtMoney(v, "JPY"), ym = (d) => `${d.slice(0, 4)}年${+d.slice(5, 7)}月`;
const numOr = (v) => { const n = Number(String(v ?? "").normalize("NFKC").replace(/[,\s円%％]/g, "")); return v !== "" && v !== undefined && Number.isFinite(n) && n >= 0 ? n : null; };
const small = { fontSize: 10.5, color: "#8b93b8", lineHeight: 1.7 };
const field = { boxSizing: "border-box", width: "100%", minWidth: 0, background: "#12152a", border: "1px solid #2a3050", borderRadius: 10, color: "#eef1ff", padding: "9px 10px", fontSize: 16, outline: "none" };
const Field = ({ label, ...p }) => <label style={{ display: "block", minWidth: 0, marginTop: 8 }}><span style={{ ...small, display: "block" }}>{label}</span><input aria-label={label} style={field} {...p} /></label>;
const two = { display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 8, alignItems: "end" };
const dayText = (d) => (d === 31 ? "月末" : `${d}日`);

/* 残高の合計。実線=今日まで / 点線=いまの返済額のまま続けたとき */
function BalanceChart({ line, day }) {
  const box = useRef(null), [w, setW] = useState(300), H = 120;
  useEffect(() => { const el = box.current, f = () => setW(Math.max(200, Math.floor(el.clientWidth))); f(); const ro = new ResizeObserver(f); ro.observe(el); return () => ro.disconnect(); }, []);
  const t0 = Date.parse(line[0].date), t1 = Math.max(t0 + 864e5, Date.parse(line[line.length - 1].date)), max = Math.max(1, ...line.map((p) => p.bal)) * 1.08;
  const X = (d) => 1 + ((Date.parse(d) - t0) / (t1 - t0)) * (w - 2), Y = (v) => H - (v / max) * (H - 6);
  const path = (l) => l.map((p, i) => (i ? `H${X(p.date).toFixed(1)}V${Y(p.bal).toFixed(1)}` : `M${X(p.date).toFixed(1)} ${Y(p.bal).toFixed(1)}`)).join(""), past = line.filter((p) => !p.future), fut = [past[past.length - 1], ...line.filter((p) => p.future)];
  const man = (v) => (v >= 1e4 ? `${Math.round(v / 1e4).toLocaleString("ja-JP")}万` : `${Math.round(v)}`), top = max / 1.08, tx = X(day);
  return (
    <div ref={box}><svg width={w} height={H + 16} role="img" aria-label="借入の残高の推移" style={{ display: "block" }}>
      {[0.5, 1].map((k) => <g key={k}><line x1="0" x2={w} y1={Y(top * k)} y2={Y(top * k)} stroke="#252b48" strokeDasharray="2 4" /><text x={w - 2} y={Y(top * k) + 11} fontSize="10.5" fill="#8088ad" textAnchor="end">{man(top * k)}</text></g>)}
      {past.length > 1 && <path d={`${path(past)}V${H}H${X(past[0].date)}Z`} fill={LOAN} opacity=".18" />}
      <path d={path(past)} fill="none" stroke={LOAN} strokeWidth="2" /><path d={path(fut)} fill="none" stroke={LOAN} strokeWidth="1.6" strokeDasharray="4 3" opacity=".8" />
      <line x1={tx} x2={tx} y1="0" y2={H} stroke="#f2f4ff" opacity=".4" /><circle cx={tx} cy={Y(fut[0].bal)} r="3.5" fill="#f2f4ff" />
      <text x={tx < 40 ? 1 : tx > w - 40 ? w - 1 : tx} y={H + 13} fontSize="10.5" fill="#c7cdec" textAnchor={tx < 40 ? "start" : tx > w - 40 ? "end" : "middle"}>今日</text>
      {tx > 90 && <text x="1" y={H + 13} fontSize="10.5" fill="#8088ad">{ym(line[0].date)}</text>}{tx < w - 90 && <text x={w - 1} y={H + 13} fontSize="10.5" fill="#8088ad" textAnchor="end">{ym(line[line.length - 1].date)}</text>}
    </svg></div>
  );
}

/* 借入の登録・編集 */
function LoanForm({ loan, onSave, onCancel, onDelete }) {
  const [f, setF] = useState(loan ? { ...loan, day: loan.day === 31 ? "31" : String(loan.day) } : { name: "", bal: "", date: today(), rate: "", pay: "", day: "" }), [err, setErr] = useState("");
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = () => {
    const bal = numOr(f.bal), rate = numOr(f.rate), pay = numOr(f.pay), day = numOr(f.day);
    if (!String(f.name).trim() || !bal || rate === null || !pay || !day || day > 31 || !f.date) return setErr("名前・残高・金利・返済額・返済日（1〜31）を入れてください");
    if (f.date > today()) return setErr("日付が未来になっています");
    return onSave({ ...(loan || newLoan({})), name: String(f.name).trim(), bal, rate, pay, day: Math.round(day), date: f.date });
  };
  return (
    <div data-loan-form>
      <Field label="名前" placeholder="例: ○○カードローン" value={f.name} onChange={set("name")} />
      <div style={two}><Field label={loan ? "記録を始めた日の残高（円）" : "いまの残高（円）"} inputMode="decimal" value={f.bal} onChange={set("bal")} /><Field label={loan ? "記録を始めた日" : "残高を見た日"} type="date" value={f.date} onChange={set("date")} /></div>
      <div style={two}><Field label="金利（年%）" inputMode="decimal" placeholder="例: 14.5" value={f.rate} onChange={set("rate")} /><Field label="毎月の返済額（円）" inputMode="decimal" value={f.pay} onChange={set("pay")} /></div>
      <Field label="毎月の返済日（1〜31。31は月末）" inputMode="numeric" value={f.day} onChange={set("day")} />
      {loan && loan.events.length > 0 && <div style={small}>途中で変わった金利や返済額は、ここではなく「条件が変わった」で記録してください</div>}
      {err && <div style={{ fontSize: 12, color: "#fca5a5", marginTop: 6 }}>⚠ {err}</div>}
      <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}><button onClick={submit} style={btnStyle(LOAN)}>{loan ? "直す" : "登録する"}</button>{onCancel && <button onClick={onCancel} style={btnStyle("#8b93b8")}>やめる</button>}{onDelete && <button onClick={onDelete} style={{ ...btnStyle("#8b93b8"), marginLeft: "auto" }}>🗑 この借入を消す</button>}</div>
    </div>
  );
}

/* 返済・借り増しなどの記録 */
function EventForm({ kind, state, onSave, onCancel }) {
  const [f, setF] = useState({ date: today(), amount: "", pay: "", rate: "", day: "" }), [err, setErr] = useState("");
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value }), full = state.bal + state.accrued;
  const submit = () => {
    const e = { id: uid(), date: f.date, kind };
    if (!f.date || f.date < state.loan.date) return setErr(`${ymd(state.loan.date)} からあとの日付にしてください`);
    if (f.date > today()) return setErr("日付が未来になっています");
    if (["borrow", "prepay"].includes(kind)) { e.amount = numOr(f.amount); if (!e.amount) return setErr("金額を入れてください"); }
    if (kind === "fix") { e.amount = numOr(f.amount); if (e.amount === null) return setErr("残高を入れてください"); }
    const pay = numOr(f.pay); if (pay && ["borrow", "terms"].includes(kind)) e.pay = pay;
    if (kind === "terms") { const r = numOr(f.rate), d = numOr(f.day); if (r !== null) e.rate = r; if (d && d <= 31) e.day = Math.round(d); if (e.pay === undefined && e.rate === undefined && e.day === undefined) return setErr("変わったところを入れてください"); }
    return onSave(e);
  };
  return (
    <div data-loan-event style={{ background: "#0e1226", border: "1px solid #2a3050", borderRadius: 10, padding: "8px 10px 10px", marginTop: 8 }}>
      <div style={{ fontSize: 12, color: LOAN, fontWeight: 700 }}>{KINDS[kind]}</div>
      <Field label={kind === "terms" ? "変わった日" : kind === "borrow" ? "借りた日" : kind === "fix" ? "残高を見た日" : "返した日"} type="date" value={f.date} onChange={set("date")} />
      {kind !== "full" && kind !== "terms" && <Field label={{ borrow: "追加で借りた金額（円）", prepay: "返した金額（円）", fix: "明細の残高（円）" }[kind]} inputMode="decimal" value={f.amount} onChange={set("amount")} />}
      {kind === "full" && <div style={{ ...small, fontSize: 12, marginTop: 6 }}>残高を0円にします。いま返すときの目安は {yen(full)}（残高＋今日までの利息 {yen(state.accrued)}）。正しい金額は借入先で確かめてください</div>}
      {(kind === "borrow" || kind === "terms") && <Field label={`新しい毎月の返済額（円・今は${yen(state.pay)}。同じなら空欄）`} inputMode="decimal" value={f.pay} onChange={set("pay")} />}
      {kind === "terms" && <div style={two}><Field label={`新しい金利（年%・今は${state.rate}%）`} inputMode="decimal" value={f.rate} onChange={set("rate")} /><Field label={`新しい返済日（今は${dayText(state.day)}）`} inputMode="numeric" value={f.day} onChange={set("day")} /></div>}
      {err && <div style={{ fontSize: 12, color: "#fca5a5", marginTop: 6 }}>⚠ {err}</div>}
      <div style={{ display: "flex", gap: 8, marginTop: 10 }}><button onClick={submit} style={btnStyle(LOAN)}>記録する</button><button onClick={onCancel} style={btnStyle("#8b93b8")}>やめる</button></div>
    </div>
  );
}

function LoanCard({ x, onChange, onDelete }) {
  const [open, setOpen] = useState(false), [kind, setKind] = useState(null), [edit, setEdit] = useState(false), [all, setAll] = useState(false);
  const l = x.loan, hist = [...x.steps].reverse(), left = x.next ? Math.round((Date.parse(x.next) - Date.parse(today())) / 864e5) : null;
  const drop = (s) => { if (window.confirm(`${ymd(s.date)} の「${KINDS[s.kind]}」の記録を消します。よろしいですか？`)) onChange({ ...l, events: l.events.filter((e) => e.id !== s.id) }); };
  return (
    <Box color={LOAN} data-loan={l.name}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline" }}><b style={{ fontSize: 13, color: LOAN, minWidth: 0, overflowWrap: "anywhere" }}>{l.name}</b><span style={{ ...small, whiteSpace: "nowrap" }}>{x.done ? "返し終わり" : `年${x.rate}%`}</span></div>
      {x.done ? <div style={{ fontSize: 12, color: "#c7cdec", marginTop: 4 }}>{ymd(x.doneAt)} に返し終わりました。払った利息 {yen(x.interest)}（目安）</div> : (<>
        <Fit max={22} style={{ fontFamily: "'DotGothic16', ui-monospace, monospace", color: "#f2f4ff" }}>{yen(x.bal)}</Fit>
        <Row label="毎月の返済">{`${yen(x.pay)}（${dayText(x.day)}）`}</Row>
        <Row label="次の返済日">{x.next ? `${ymd(x.next)}（${left === 0 ? "今日" : `あと${left}日`}）` : "—"}</Row>
        {x.nextPay && <Row label="次の返済の内わけ">{`元金 ${yen(x.nextPay.principal)}・利息 ${yen(x.nextPay.interest)}`}</Row>}
        <Row label="返し終わる予定">{x.end ? `${ym(x.end)}（あと${x.left}回）` : "—"}</Row>
        <Row label="払った利息（記録してから）">{yen(x.interest)}</Row>
        {x.end && <Row label="これから払う利息">{yen(x.leftInterest)}</Row>}
        {!x.end && <div style={{ ...small, color: "#fcd34d" }}>いまの返済額では利息のほうが多く、残高が減らない計算です。金利と返済額が明細と合っているか確かめてください</div>}
      </>)}
      <FoldBtn open={open} label="返済・追加・変更を記録する" onClick={() => { setOpen(!open); setKind(null); setEdit(false); }} />
      {open && (<>
        {!edit && <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
          {[...(x.done ? [] : [["prepay", "繰り上げ返済"], ["full", "一括返済"]]), ["borrow", "追加で借りた"], ["fix", "残高を合わせる"], ["terms", "条件が変わった"]].map(([k, t]) => <SmallBtn key={k} color={kind === k ? "#ffd166" : LOAN} aria-pressed={kind === k} onClick={() => setKind(kind === k ? null : k)}>{t}</SmallBtn>)}
          <SmallBtn color="#8b93b8" onClick={() => { setKind(null); setEdit(true); }}>✏️ 登録を直す</SmallBtn>
        </div>}
        {kind && <EventForm key={kind} kind={kind} state={x} onCancel={() => setKind(null)} onSave={(e) => { onChange({ ...l, events: [...l.events, e] }); setKind(null); }} />}
        {edit && <LoanForm loan={l} onCancel={() => setEdit(false)} onSave={(n) => { onChange(n); setEdit(false); }} onDelete={() => { if (window.confirm(`「${l.name}」を記録ごと消します。よろしいですか？`)) onDelete(l.id); }} />}
        <div style={{ fontSize: 12, color: "#c7cdec", marginTop: 12 }}>これまでの記録</div>
        {(all ? hist : hist.slice(0, 4)).map((s, i) => (
          <div key={i} data-loan-step={s.kind} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 8, padding: "6px 0", borderBottom: "1px dashed #262d4d", fontSize: 12, color: "#dfe4ff" }}>
            <span>{ymd(s.date)}　{s.kind === "pay" ? "毎月の返済" : s.kind === "start" ? "記録を始めた" : KINDS[s.kind]}{s.principal !== undefined && <div style={small}>元金 {yen(s.principal)}・利息 {yen(s.interest)}</div>}</span>
            <span style={{ textAlign: "right" }}>{s.kind !== "start" && s.kind !== "terms" && s.kind !== "fix" ? yen(s.amount) : ""}<div style={small}>残高 {yen(s.bal)}{s.id && <button onClick={() => drop(s)} aria-label="この記録を消す" style={{ appearance: "none", border: 0, background: "none", font: "inherit", color: "#8b93b8", cursor: "pointer", padding: "2px 0 2px 8px" }}>✕</button>}</div></span>
          </div>
        ))}
        {hist.length > 4 && <FoldBtn open={all} label={`すべて表示（全${hist.length}件）`} onClick={() => setAll(!all)} />}
      </>)}
    </Box>
  );
}

export function LoansView({ data }) {
  const [adding, setAdding] = useState(false), [err, setErr] = useState(""), { loans, sum, save } = data, day = today();
  if (!sum) return null;
  const put = async (list) => { try { await save({ loans: list }); setErr(""); return true; } catch (e) { setErr("保存できませんでした。もう一度お試しください"); return false; } };
  const line = balanceLine(sum, day), items = [...sum.items].sort((a, b) => a.done - b.done);
  const add = adding || !sum.items.length;
  return (
    <div data-loans>
      {err && <div style={{ fontSize: 12, color: "#fca5a5", marginBottom: 8 }}>⚠ {err}</div>}
      {sum.items.length > 0 && <Box color={LOAN} data-loan-top>
        <Big label={`🏦 借入の残高${sum.open.length > 1 ? `（${sum.open.length}件の合計）` : ""}`}>{yen(sum.bal)}</Big>
        <Row label="次の返済日">{sum.next ? `${ymd(sum.next)}　${sum.nextNames.join("・")}` : "—"}</Row>
        <Row label="毎月の返済の合計">{yen(sum.pay)}</Row>
        <Row label="返し終わる予定">{sum.bal <= 0 ? "返し終わり" : sum.end ? ym(sum.end) : "—"}</Row>
        <Row label="払った利息（記録してから）">{yen(sum.interest)}</Row>
        <div style={{ fontSize: 10.5, color: "#8088ad", marginTop: 7, lineHeight: 1.6 }}>総資産・損益・グラフには入れていません。返済と利息は登録した条件から計算した目安です</div>
      </Box>}
      {sum.items.length > 0 && line.length > 1 && <Box title="📉 残高の推移" color={LOAN}><BalanceChart line={line} day={day} /><div style={{ fontSize: 10.5, color: "#8088ad", marginTop: 4 }}>点線は、いまの返済額のまま続けたときの計算です</div></Box>}
      {items.map((x) => <LoanCard key={x.loan.id} x={x} onChange={(n) => put(loans.loans.map((l) => (l.id === n.id ? n : l)))} onDelete={(id) => put(loans.loans.filter((l) => l.id !== id))} />)}
      <Box title={add ? "＋ 借入を登録する" : undefined} color={LOAN}>
        {add ? <>
          {!sum.items.length && <div style={{ fontSize: 12, color: "#c7cdec", lineHeight: 1.7 }}>カードローンなどの残高と返済を、株や積立とは別に管理します。毎月の返済は自動で計算します。</div>}
          <LoanForm onCancel={sum.items.length ? () => setAdding(false) : null} onSave={async (l) => { if (await put([...loans.loans, l])) setAdding(false); }} />
        </> : <button onClick={() => setAdding(true)} style={btnStyle(LOAN)}>＋ 借入を登録する</button>}
        <Help label="計算のしかた" style={{ marginTop: 8 }}>利息は「残高×年率×日数÷365」の日割りで計算し、毎月の返済は利息、元金の順に入れています。土日で返済日がずれるぶんなどは入っていないので、実際の明細とは少しずれます。ずれたときは「残高を合わせる」に明細の残高を入れると、そこから計算し直します。</Help>
      </Box>
    </div>
  );
}
