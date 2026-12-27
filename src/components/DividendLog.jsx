/* 💴 受け取った配当の記録(銘柄詳細・研究タブ②記録)  2026-12・オーナー要望
   受け取った日と受取額(税引き後)を1件ずつ記録する。合計は💰始めてからの損益に足される(lib/dividends.js)。
   方針(CLAUDE.md): 受け取った事実の記録のみ。利回りの判定・推奨はしない。研究Lv・鮮度にも関わらない */
import { useState } from "react";
import { btnStyle } from "./ui.jsx";
import { today, uid, ymd } from "../lib/util.js";
import { fmtMoney } from "../lib/holdings.js";
import { currencyOf } from "../lib/trade.js";
import { dividendsOf, dividendTotalOf, sharesOn, netDividend } from "../lib/dividends.js";

const mono = "'DotGothic16', ui-monospace, monospace";
const FOLD = 3;
const numOr = (v) => { const n = parseFloat(String(v).normalize("NFKC").replace(/,/g, "")); return Number.isFinite(n) && n > 0 ? n : null; };
const ACCOUNTS = [["tokutei", "特定口座"], ["nisa", "NISA"]];

export function DividendLog({ stock, onSave }) {
  const [form, setForm] = useState(null); // {date, amount, editId?, calc:null|{per, shares}}
  const [account, setAccount] = useState(() => { try { return localStorage.getItem("kabu-div-acct") || "tokutei"; } catch (e) { return "tokutei"; } });
  const [openAll, setOpenAll] = useState(false);
  const [err, setErr] = useState("");
  const cur = currencyOf(stock);
  const list = dividendsOf(stock);
  const all = Array.isArray(stock.dividends) ? stock.dividends : [];

  // 持ったことのない銘柄(ウォッチ中)には出さない
  if (stock.status === "watch" && !list.length && !(stock.graduations || []).length) return null;

  const open = () => { setErr(""); setForm({ date: today(), amount: "", calc: null }); };
  const edit = (d) => { setErr(""); setForm({ date: d.date, amount: String(d.amount), editId: d.id, calc: null }); };
  // 1株配当からの計算。結果は受取額の欄に入れる(あとから直せる)
  const setCalc = (calc, acct = account) => {
    const net = netDividend(numOr(calc.per), numOr(calc.shares), cur, acct);
    setForm((f) => ({ ...f, calc, ...(net ? { amount: String(net) } : {}) }));
  };
  const changeAccount = (a) => { setAccount(a); try { localStorage.setItem("kabu-div-acct", a); } catch (e) { /* 覚えられなくてもよい */ } setCalc(form.calc, a); };
  const submit = () => {
    const amount = numOr(form.amount);
    if (!form.date || !amount) { setErr("受け取った日と受取額を入れてください"); return; }
    if (form.date > today()) { setErr("受け取った日が未来になっています。受け取ってから記録してください"); return; }
    const d = { id: form.editId || uid(), date: form.date, amount };
    onSave([...all.filter((x) => x.id !== form.editId), d].sort((a, b) => String(a.date).localeCompare(String(b.date))));
    setForm(null);
  };
  const remove = (d) => {
    if (!window.confirm(`${ymd(d.date)} の配当 ${fmtMoney(Number(d.amount), cur)} の記録を消します。よろしいですか？`)) return;
    onSave(all.filter((x) => x.id !== d.id));
  };

  const input = { boxSizing: "border-box", width: "100%", background: "#0b0e1d", border: "1px solid #2a3050", borderRadius: 8, color: "#eef1ff", padding: "7px 9px", fontSize: 16, outline: "none" };
  const lab = { fontSize: 10.5, color: "#8b93b8", marginBottom: 3, display: "block" };
  const unit = cur === "JPY" ? "円" : "ドル";

  return (
    <div style={{ background: "#141830", border: "1px solid #262d4d", borderRadius: 12, padding: 14, marginBottom: 12 }}>
      <div style={{ fontFamily: mono, fontSize: 12, color: "#4ade80", letterSpacing: 2, marginBottom: 6 }}>💴 配当の記録<span style={{ fontFamily: "inherit", fontSize: 10, color: "#5b6284", letterSpacing: 0, marginLeft: 8 }}>受け取った配当・税引き後</span></div>
      <div style={{ fontSize: 12, color: "#c7cdec", marginBottom: 8 }}>
        {list.length ? <>受け取った合計 <b style={{ color: "#f2f4ff" }}>{fmtMoney(dividendTotalOf(stock), cur)}</b>（{list.length}回）</> : "まだ記録がありません"}
      </div>
      {!form && <button onClick={open} style={{ ...btnStyle("#4ade80"), padding: "7px 12px", fontSize: 12 }}>＋ 受け取った配当を記録</button>}

      {form && (
        <div style={{ background: "#0e1226", border: "1px solid #2a3050", borderRadius: 10, padding: 10, marginBottom: 4 }}>
          {form.editId && <div style={{ fontSize: 12, color: "#4ade80", fontWeight: 700, marginBottom: 8 }}>✏️ 記録を直す</div>}
          <label style={lab} htmlFor="kz-div-date">受け取った日</label>
          <input id="kz-div-date" style={input} type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          <label style={{ ...lab, marginTop: 8 }} htmlFor="kz-div-amount">受取額（税引き後・{unit}）</label>
          <input id="kz-div-amount" style={input} inputMode="decimal" placeholder={cur === "JPY" ? "例: 7970" : "例: 12.34"} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value, calc: null })} />

          {!form.calc ? (
            <button onClick={() => setCalc({ per: "", shares: String(sharesOn(stock, form.date) || "") })} style={{ all: "unset", cursor: "pointer", fontSize: 11.5, color: "#7dd3fc", padding: "8px 0 2px" }}>🧮 1株あたりの配当から計算する</button>
          ) : (
            <div style={{ borderTop: "1px dashed #2a3050", marginTop: 10, paddingTop: 8 }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <div><label style={lab} htmlFor="kz-div-per">1株の配当（税引き前・{unit}）</label><input id="kz-div-per" style={input} inputMode="decimal" value={form.calc.per} onChange={(e) => setCalc({ ...form.calc, per: e.target.value })} /></div>
                <div><label style={lab} htmlFor="kz-div-shares">対象の株数</label><input id="kz-div-shares" style={input} inputMode="decimal" value={form.calc.shares} onChange={(e) => setCalc({ ...form.calc, shares: e.target.value })} /></div>
              </div>
              <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
                {ACCOUNTS.map(([k, l]) => (
                  <button key={k} onClick={() => changeAccount(k)} style={{ all: "unset", cursor: "pointer", fontSize: 11.5, borderRadius: 999, padding: "4px 12px", border: `1px solid ${account === k ? "#4ade80" : "#2a3050"}`, color: account === k ? "#4ade80" : "#8b93b8" }}>{l}</button>
                ))}
              </div>
              <div style={{ fontSize: 10, color: "#5b6284", marginTop: 6, lineHeight: 1.6 }}>
                計算した額が上の「受取額」に入ります。税額は目安です（特定口座 20.315%{cur === "JPY" ? "、NISA 0%" : "と米国の10%、NISAは米国の10%だけ"}）。株数は配当の権利が決まった日の株数に、金額は証券会社の明細に合わせて直してください
              </div>
            </div>
          )}
          {err && <div style={{ fontSize: 11.5, color: "#fca5a5", marginTop: 6 }}>⚠ {err}</div>}
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            <button onClick={submit} style={{ all: "unset", cursor: "pointer", background: "#4ade80", color: "#03210f", fontWeight: 800, fontSize: 12, borderRadius: 8, padding: "8px 14px" }}>{form.editId ? "直す" : "記録する"}</button>
            <button onClick={() => setForm(null)} style={{ ...btnStyle("#8b93b8"), padding: "7px 12px", fontSize: 12 }}>やめる</button>
          </div>
        </div>
      )}

      {list.length > 0 && (
        <div style={{ marginTop: 6 }}>
          {(openAll ? list : list.slice(0, FOLD)).map((d) => (
            <div key={d.id} data-dividend style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 8, alignItems: "center", padding: "6px 0", borderBottom: "1px dashed #262d4d", fontSize: 12.5, color: "#dfe4ff" }}>
              <span><span style={{ fontFamily: mono, color: "#6b7394", marginRight: 8 }}>{ymd(d.date)}</span>{fmtMoney(Number(d.amount), cur)}</span>
              <span style={{ display: "flex", gap: 2 }}>
                <button onClick={() => edit(d)} title="この配当を直す" style={{ all: "unset", cursor: "pointer", color: "#8b93b8", fontSize: 13, padding: "2px 6px" }}>✏️</button>
                <button onClick={() => remove(d)} title="この配当を消す" style={{ all: "unset", cursor: "pointer", color: "#5b6284", fontSize: 14, padding: "2px 6px" }}>✕</button>
              </span>
            </div>
          ))}
          {list.length > FOLD && (
            <button onClick={() => setOpenAll((v) => !v)} style={{ all: "unset", cursor: "pointer", display: "block", width: "100%", textAlign: "center", fontSize: 11.5, color: "#ffd166", padding: "7px 0 2px" }}>
              {openAll ? "▲ たたむ（新しい3件だけ）" : `▼ すべて表示（ほか${list.length - FOLD}件・全${list.length}件）`}
            </button>
          )}
        </div>
      )}
      <div style={{ fontSize: 10, color: "#5b6284", marginTop: 8, lineHeight: 1.6 }}>
        ここの合計が、📊分析の「💰 始めてからの損益」に足されます。{cur === "USD" && "ドルの銘柄はドルで記録してください（円で受け取ったときは、そのときのレートでドルに直した額）。"}
      </div>
    </div>
  );
}
