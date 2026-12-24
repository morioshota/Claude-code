/* 💴 受け取った配当の記録(2026-12・オーナー要望)
   stock.dividends = [{ id, date: "YYYY-MM-DD"(受け取った日), amount: 受取額(税引き後・その銘柄の通貨) }]
   - 銘柄に1本の一覧として持つ。卒業→再リリースしても移さない(lib/graduation.js の SALE_FIELDS に入れない)ので、二重に数えない
   - 通算損益(lib/portfolio.js の totalsOf)に「受け取った配当」として足す
   方針(CLAUDE.md): 受け取った事実の記録と計算のみ。利回りの良し悪しの判定・推奨はしない。研究Lv・鮮度・抽選にも関わらない */
import { currencyOf } from "./trade.js";
import { hasTrades, replayTrades, stateAt } from "./lots.js";

const ok = (d) => d && Number(d.amount) > 0 && /^\d{4}-\d{2}-\d{2}$/.test(d.date || "");
/* 新しい順 */
export const dividendsOf = (stock) => (Array.isArray(stock.dividends) ? stock.dividends : []).filter(ok)
  .sort((a, b) => b.date.localeCompare(a.date));
export const dividendTotalOf = (stock) => dividendsOf(stock).reduce((a, d) => a + Number(d.amount), 0);

/* 通貨ごと・年ごとの合計 { JPY: [{year, amount, n}] 新しい年から } */
export function dividendsByYear(stocks) {
  const by = {};
  stocks.forEach((s) => dividendsOf(s).forEach((d) => {
    const m = (by[currencyOf(s)] ||= {}), y = d.date.slice(0, 4);
    const r = (m[y] ||= { year: y, amount: 0, n: 0 });
    r.amount += Number(d.amount); r.n++;
  }));
  return Object.fromEntries(Object.entries(by).map(([c, m]) => [c, Object.values(m).sort((a, b) => b.year.localeCompare(a.year))]));
}

/* その日に持っていた株数(入力欄の初期値)。分からなければ null */
export function sharesOn(stock, date) {
  const inSpan = (s) => (!s.buyDate || s.buyDate <= date) && (!s.soldAt || date <= s.soldAt);
  const of = (s, sold) => {
    if (sold && s.soldAt && date > s.soldAt) return null;
    if (hasTrades(s)) { const st = stateAt(replayTrades(s.trades).timeline, date); return st && st.shares > 0 ? st.shares : null; }
    const n = Number(sold ? s.sellShares || s.shares : s.shares);
    return n > 0 && inSpan(sold ? s : { buyDate: s.buyDate }) ? n : null;
  };
  const now = stock.status === "watch" ? null : of(stock, stock.status === "sold");
  if (now) return now;
  for (const g of stock.graduations || []) { const n = of(g, true); if (n) return n; }
  return null;
}

/* 1株配当×株数 → 税引き後の受取額の目安。
   特定口座=国内 所得税15.315%＋住民税5%(それぞれ円未満切り捨て)／NISA=国内は非課税
   米国株はどちらも現地で10%引かれ、特定口座はその残りに国内の税がかかる */
export function netDividend(perShare, shares, currency, account) {
  const gross = perShare * shares;
  if (!(gross > 0)) return null;
  const nisa = account === "nisa";
  if (currency === "JPY") {
    const g = Math.floor(gross + 1e-6);
    return nisa ? g : g - Math.floor(g * 0.15315 + 1e-6) - Math.floor(g * 0.05 + 1e-6);
  }
  const rest = gross * 0.9;
  return Math.round((nisa ? rest : rest * (1 - 0.20315)) * 100) / 100;
}
