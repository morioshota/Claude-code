/* ⚖️ 信用取引の記録(銘柄詳細・研究タブ②記録)  2026-12末・オーナー要望
   建玉を1つずつ記録し、返済したら値段を入れて損益を確定する(数え方は lib/margin.js)。現物で登録していた保有の切り替えもここで。
   方針(CLAUDE.md): 事実の記録だけ。返済をすすめる・急がせる言葉は書かない。追証・維持率は出さない */
import { useEffect, useState } from "react";
import { btnStyle, Help } from "./ui.jsx";
import { FoldBtn, SmallBtn, signCol } from "./parts.jsx";
import { today, uid, ymd } from "../lib/util.js";
import { fmtMoney, spotOf } from "../lib/holdings.js";
import { fetchQuote } from "../lib/quotes.js";
import { currencyOf } from "../lib/trade.js";
import { useUs } from "../lib/fx.js";
import { openLots, closedLots, marginLots, marginOf, buildOf, lotPnl, lotRealized, interestOf, addMonths, closeLot, reopenLot, DUE_DAYS } from "../lib/margin.js";

const GREEN = "#4ade80";
const numOr = (v) => { const n = parseFloat(String(v ?? "").normalize("NFKC").replace(/,/g, "")); return Number.isFinite(n) && n >= 0 ? n : null; };
const input = { boxSizing: "border-box", width: "100%", minWidth: 0, background: "#0b0e1d", border: "1px solid #2a3050", borderRadius: 8, color: "#eef1ff", padding: "7px 9px", fontSize: 16, outline: "none" };
const lab = { fontSize: 10.5, color: "#8b93b8", margin: "8px 0 3px", display: "block" };
const Field = ({ label, ...p }) => <label style={{ minWidth: 0 }}><span style={lab}>{label}</span><input aria-label={label} style={input} {...p} /></label>;
const two = { display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 8 };

export function MarginLog({ stock, onSave, onConvert }) {
  const [quote, setQuote] = useState(null); // 参考株価(quotes.js のキャッシュに乗る)
  useEffect(() => { let ok = true; setQuote(null); fetchQuote(stock).then((q) => { if (ok) setQuote(q); }).catch(() => {}); return () => { ok = false; }; }, [stock.id, stock.code]); // eslint-disable-line react-hooks/exhaustive-deps
  const [form, setForm] = useState(null); // {mode:"add"|"edit"|"close", id?, …}
  const [err, setErr] = useState(""), [open, setOpen] = useState(false), [all, setAll] = useState(false);
  const list = marginLots(stock), live = openLots(stock), done = closedLots(stock).reverse(), m = marginOf(stock), spot = spotOf(stock);
  const cur = currencyOf(stock), us = useUs(cur), unit = cur === "JPY" ? "円" : "ドル", day = today(), price = quote && quote.close;
  if (stock.status !== "hold" && !list.length) return null;
  const small = { fontSize: 10.5, color: "#8b93b8", lineHeight: 1.6 };
  const box = { background: "#141830", border: "1px solid #2a3050", borderRadius: 14, padding: 14, marginBottom: 12 };
  const title = <span style={{ fontSize: 12, color: GREEN, fontWeight: 700 }}>⚖️ 信用取引<span style={{ fontSize: 10.5, color: "#8088ad", fontWeight: 400, marginLeft: 8 }}>借りて買った株（建玉）</span></span>;
  // 信用を使っていない銘柄では、1行だけ
  if (!list.length && !open) return <div data-margin style={{ ...box, padding: "8px 14px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>{title}<FoldBtn open={false} label="記録する" onClick={() => setOpen(true)} aria-label="信用取引を記録する" style={{ padding: "5px 0", whiteSpace: "nowrap" }} /></div>;

  const set = (p) => setForm((f) => ({ ...f, ...p })), start = (f) => { setErr(""); setForm(f); };
  const submit = () => {
    const shares = numOr(form.shares), pr = numOr(form.price);
    if (!form.date || !shares || !pr) { setErr("日付・株数・値段を入れてください"); return; }
    if (form.date > day) { setErr("日付が未来になっています"); return; }
    if (form.mode === "close") {
      const l = list.find((x) => x.id === form.id);
      if (shares > l.shares) { setErr(`この建玉は${l.shares.toLocaleString()}株です`); return; }
      if (form.date < l.date) { setErr("買った日より前になっています"); return; }
      onSave(closeLot(list, form.id, { date: form.date, price: pr, shares, cost: numOr(form.cost) || 0 }));
    } else {
      const lot = { side: "long", ...(list.find((x) => x.id === form.id) || { id: uid() }), date: form.date, shares, price: pr, due: form.due || "", rate: numOr(form.rate) || "" };
      onSave(form.id ? list.map((x) => (x.id === form.id ? lot : x)) : [...list, lot]);
    }
    setForm(null);
  };
  const remove = (l) => { if (window.confirm(`${ymd(l.date)} に買った ${l.shares.toLocaleString()}株の記録を消します。返済したときは「返済した」を使ってください。消してよろしいですか？`)) onSave(list.filter((x) => x.id !== l.id)); };
  const undo = (l) => { if (window.confirm("返済の記録を取り消して、持っている建玉に戻します。よろしいですか？")) onSave(reopenLot(list, l.id)); };
  const convert = () => { if (window.confirm(`${stock.name} の現物 ${spot.shares.toLocaleString()}株（平均 ${fmtMoney(spot.avg, cur)}）を、信用の建玉に切り替えます。\n\n総資産に入るのは含み損益だけになり、株を買った金額のぶん、総資産と取得額が減ります。含み損益は変わりません。\n\nよろしいですか？`)) onConvert(); };
  const formBox = form && (
    <div data-margin-form style={{ background: "#0e1226", border: "1px solid #2a3050", borderRadius: 10, padding: 10, marginTop: 8 }}>
      <div style={{ fontSize: 12, color: GREEN, fontWeight: 700 }}>{{ add: "＋ 信用で買った株", edit: "✏️ 建玉を直す", close: "返済した（売って返した）" }[form.mode]}</div>
      <Field label={form.mode === "close" ? "返済した日" : "買った日"} type="date" value={form.date} onChange={(e) => set({ date: e.target.value })} />
      <div style={two}>
        <Field label={form.mode === "close" ? "返済した株数" : "株数"} inputMode="decimal" value={form.shares} onChange={(e) => set({ shares: e.target.value })} />
        <Field label={form.mode === "close" ? `売った値段（1株・${unit}）` : `買った値段（1株・${unit}）`} inputMode="decimal" value={form.price} onChange={(e) => set({ price: e.target.value })} />
      </div>
      {form.mode === "close" ? (<>
        <Field label={`金利・手数料など（引かれた合計・${unit}）`} inputMode="decimal" value={form.cost} onChange={(e) => set({ cost: e.target.value })} />
        <div style={{ ...small, marginTop: 4 }}>{form.guess ? `最初に入っているのは、金利だけの目安です。` : ""}証券会社の明細の金額に直してください</div>
      </>) : (<>
        <div style={two}>
          <Field label="返済期限（空欄=無期限）" type="date" value={form.due} onChange={(e) => set({ due: e.target.value })} />
          <Field label="金利（年%・任意）" inputMode="decimal" placeholder="例: 2.8" value={form.rate} onChange={(e) => set({ rate: e.target.value })} />
        </div>
        <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
          <SmallBtn color={GREEN} onClick={() => form.date && set({ due: addMonths(form.date, 6) })}>買った日の6か月後（制度信用）</SmallBtn><SmallBtn color="#8b93b8" onClick={() => set({ due: "" })}>無期限</SmallBtn>
        </div>
      </>)}
      {err && <div style={{ fontSize: 12, color: "#fca5a5", marginTop: 6 }}>⚠ {err}</div>}
      <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
        <button onClick={submit} style={{ appearance: "none", border: 0, font: "inherit", cursor: "pointer", background: GREEN, color: "#03210f", fontWeight: 800, fontSize: 12, borderRadius: 8, padding: "8px 14px" }}>{form.mode === "edit" ? "直す" : "記録する"}</button>
        <button onClick={() => setForm(null)} style={{ ...btnStyle("#8b93b8"), padding: "7px 12px", fontSize: 12 }}>やめる</button>
      </div>
    </div>
  );
  const pnlText = (v) => <b style={{ color: signCol(v) }}>{us.m(v, cur, true)}</b>;
  return (
    <div data-margin style={box}>
      {title}
      {m && <div style={{ fontSize: 12, color: "#c7cdec", margin: "6px 0 2px" }}>建玉 <b style={{ color: "#f2f4ff" }}>{us.m(m.build, cur)}</b>（{m.shares.toLocaleString()}株・平均 {fmtMoney(m.avg, cur)}）{price && <span style={{ display: "inline-block" }}>含み損益 {pnlText(m.lots.reduce((a, l) => a + lotPnl(l, price), 0))}</span>}</div>}
      {!list.length && <div style={{ ...small, fontSize: 12, marginTop: 6 }}>借りて買った株を、買った回ごとに記録します。総資産には含み損益だけが入ります。</div>}
      {live.map((l) => {
        const left = l.due ? Math.round((Date.parse(l.due) - Date.parse(day)) / 864e5) : null, near = left !== null && left <= DUE_DAYS, rate = interestOf(l, day);
        return (
          <div key={l.id} data-lot style={{ padding: "9px 0", borderBottom: "1px dashed #262d4d" }}>
            <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0 8px", fontSize: 13, color: "#dfe4ff" }}>
              <span>{l.date ? ymd(l.date) : "日付なし"}　{Number(l.shares).toLocaleString()}株 × {fmtMoney(Number(l.price), cur)}</span>{price && pnlText(lotPnl(l, price))}
            </div>
            <div style={small}>
              <span style={near ? { color: "#fcd34d", fontWeight: 700 } : undefined}>返済期限 {l.due ? `${ymd(l.due)}（${left >= 0 ? `あと${left}日` : `${-left}日過ぎ`}）` : "無期限"}</span>{rate > 0 && `・金利の目安 ${fmtMoney(rate, cur)}`}
            </div>
            <div style={{ display: "flex", gap: 6, marginTop: 6, alignItems: "center" }}>
              <SmallBtn color={GREEN} onClick={() => start({ mode: "close", id: l.id, date: day, shares: String(l.shares), price: price ? String(price) : "", cost: rate ? String(cur === "JPY" ? Math.round(rate) : rate.toFixed(2)) : "", guess: rate > 0 })}>返済した</SmallBtn>
              <SmallBtn color="#8b93b8" onClick={() => start({ mode: "edit", id: l.id, date: l.date, shares: String(l.shares), price: String(l.price), due: l.due || "", rate: String(l.rate || "") })}>直す</SmallBtn>
              <SmallBtn color="#8b93b8" onClick={() => remove(l)} aria-label="この建玉の記録を消す">消す</SmallBtn>
            </div>
            {form && form.id === l.id && formBox}
          </div>
        );
      })}
      {stock.status === "hold" && !(form && form.mode === "add") && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
          <button onClick={() => start({ mode: "add", date: day, shares: "", price: "", due: "", rate: "" })} style={{ ...btnStyle(GREEN), padding: "7px 12px", fontSize: 12 }}>＋ 信用で買った</button>
          {spot && <button onClick={convert} style={{ ...btnStyle("#ffd166"), padding: "7px 12px", fontSize: 12 }}>🔁 いまの保有を信用に切り替える</button>}
        </div>
      )}
      {form && form.mode === "add" && formBox}
      {done.length > 0 && (
        <div style={{ marginTop: 10 }}>
          <div style={{ fontSize: 12, color: "#c7cdec" }}>返済ずみ（{done.length}件）　確定した損益 {pnlText(done.reduce((a, l) => a + (lotRealized(l) || 0), 0))}</div>
          {(all ? done : done.slice(0, 2)).map((l) => (
            <div key={l.id} data-lot-done style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 8, padding: "6px 0", borderBottom: "1px dashed #262d4d", fontSize: 12, color: "#dfe4ff" }}>
              <span>{ymd(l.closeDate)}　{Number(l.shares).toLocaleString()}株<div style={small}>{fmtMoney(Number(l.price), cur)} → {fmtMoney(Number(l.closePrice), cur)}{l.cost ? `・諸経費 ${fmtMoney(l.cost, cur)}` : ""}</div></span>
              <span style={{ textAlign: "right" }}>{pnlText(lotRealized(l) || 0)}{stock.status === "hold" && <div><button onClick={() => undo(l)} style={{ appearance: "none", border: 0, background: "none", font: "inherit", cursor: "pointer", color: "#8b93b8", fontSize: 10.5, padding: "4px 0" }}>取り消す</button></div>}</span>
            </div>
          ))}
          {done.length > 2 && <FoldBtn open={all} label={`すべて表示（ほか${done.length - 2}件）`} onClick={() => setAll(!all)} />}
        </div>
      )}
      <Help label="信用取引の数え方" style={{ marginTop: 6 }}>
        借りて買った株なので、総資産と評価額には含み損益だけを足し、買った金額（建玉）は別に見せます。含み損益の％は、現物の取得額と信用の建玉を合わせた金額で割っています。金利は、返済したときに入れた金額だけを損益から引きます。追証や保証金の維持率は計算しません（株価が遅延データで、保証金も記録していないため）。証券会社の画面で確かめてください。
      </Help>
    </div>
  );
}
