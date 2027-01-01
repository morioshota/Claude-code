/* 💱 円とドルの合計(2026-11・オーナー要望)
   参考の為替レート(Yahoo Finance の JPY=X ＝ 1ドルあたりの円・遅延)で、ドルの銘柄を円に直して足す。
   ⚠ 取得額・確定した損益も「今のレート」で換算するので、取得したときのレートとは違う＝あくまで参考の目安。画面にそう書くこと。
   レートが取れなければ合計は出さない(通貨ごとの表示はそのまま) */
import { useEffect, useState } from "react";
import { fetchSymbol, jstOf } from "./quotes.js";
import { fmtMoney } from "./holdings.js";

export const fetchUsdJpy = async (opts) => {
  const q = await fetchSymbol("JPY=X", opts);
  return q && q.close > 50 && q.close < 500 ? { rate: q.close, date: jstOf(q).slice(0, 10), time: jstOf(q).slice(11) } : null; // おかしな値は使わない
};

/* 画面で使う: { rate, date, time } か null。日時は日本時間 */
export function useUsdJpy(enabled = true) {
  const [fx, setFx] = useState(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    fetchUsdJpy().then((r) => { if (alive) setFx(r); }).catch(() => {});
    return () => { alive = false; };
  }, [enabled]);
  return fx;
}

/* 通貨ごとの値 {JPY: x, USD: y} を円にそろえて足す */
export const sumJpy = (byCur, rate) => Object.entries(byCur).reduce((a, [c, v]) => a + (c === "USD" ? v * rate : c === "JPY" ? v : 0), 0);

/* 🇺🇸 米国株の金額を ドル / 円 のどちらで見るか(2027-01・オーナー要望「サッと切り替え」)。どの画面のボタンを押しても、全部がその場で変わる。端末に覚える。
   円は今の参考レートで直しただけの目安。％は変わらない。1株の株価はドルのまま(実際の値段なので) */
const KEY = "kabu-us-yen", subs = new Set();
let yen = false, used = false;
try { yen = localStorage.getItem(KEY) === "1"; } catch (e) { /* 覚えられなくてもよい */ }
const flip = () => { yen = !yen; used = true; try { localStorage.setItem(KEY, yen ? "1" : "0"); } catch (e) { /* 表示だけ */ } subs.forEach((f) => f({})); };
/* fx=useUsdJpy の結果。返り値: can=切り替えられるか(レートがあるか) / on=円で表示中 / flip / m(値, 通貨, 符号)=金額の文字 / cls(通貨)=切り替えた瞬間だけふわっと出すクラス */
export const useUs = (cur) => useUsMoney(useUsdJpy(cur === "USD")); // 1銘柄の画面用(米国株のときだけレートを取る)
export function useUsMoney(fx) {
  const [, redraw] = useState(null);
  useEffect(() => { subs.add(redraw); return () => { subs.delete(redraw); }; }, []);
  const can = !!fx, on = can && yen;
  return { can, on, flip, fx, m: (v, cur, signed) => (on && cur === "USD" ? fmtMoney(v * fx.rate, "JPY", signed) : fmtMoney(v, cur, signed)), cls: (cur) => (cur === "USD" && used ? (on ? "kzCurA" : "kzCurB") : undefined) };
}
