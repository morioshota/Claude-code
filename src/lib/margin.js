/* ⚖️ 信用取引の建玉(たてぎょく)  2026-12末・オーナー要望
   stock.margin = [{ id, date, side:"long"|"short", shares, price, due, rate, closeDate, closePrice, cost }]
   - 1件=1つの建玉。closeDate があれば返済ずみ。一部だけ返したときは、返したぶんを別の1件に分ける(closeLot)
   - due=返済期限(""は無期限)、rate=金利(年%・任意)、cost=返済のときに引かれた諸経費(金利・手数料など。円/ドル)
   - いまの画面は買い(long)だけ。売り(short)は計算だけ先に用意してある
   数え方(オーナー承認): 建玉は借りて買った株なので 総資産・評価額には「含み損益だけ」を足し、建玉の金額は別に見せる。
   現物(stock.shares / avgPrice / trades)とは混ぜない=同じ銘柄に両方あってもよい。
   ％の分母は「現物の取得額＋信用の建玉」。だから現物⇄信用を切り替えても、含み損益と％は変わらない。
   ⚠ 追証・維持率は計算しない(株価が遅延データで、保証金も記録していないため)。売買の推奨・評価の言葉も書かない */
import { uid } from "./util.js";

export const DUE_DAYS = 30; // 返済期限がこの日数以内になったらお知らせに出す
const num = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; };
const byDate = (a, b) => String(a.date || "").localeCompare(String(b.date || ""));
export const dirOf = (l) => (l.side === "short" ? -1 : 1);
export const marginLots = (s) => (Array.isArray(s && s.margin) ? s.margin : []).filter((l) => l && num(l.shares) && num(l.price)).sort(byDate);
export const closedLots = (s) => marginLots(s).filter((l) => l.closeDate);
export const openLots = (s) => (s && s.status === "hold" ? marginLots(s).filter((l) => !l.closeDate) : []);
export const buildOf = (l) => num(l.shares) * num(l.price);
export const lotPnl = (l, price) => dirOf(l) * (price - num(l.price)) * num(l.shares);
/* 返済した建玉の確定した損益(諸経費を引いたあと)。返済の値段が無ければ null */
export const lotRealized = (l) => (l.closeDate && num(l.closePrice) ? lotPnl(l, num(l.closePrice)) - num(l.cost) : null);
export const marginRealizedOf = (s) => closedLots(s).reduce((a, l) => a + (lotRealized(l) || 0), 0);

/* いま持っている建玉のまとめ。無ければ null */
export function marginOf(s) {
  const lots = openLots(s);
  if (!lots.length) return null;
  const shares = lots.reduce((a, l) => a + num(l.shares), 0), build = lots.reduce((a, l) => a + buildOf(l), 0);
  return { shares, build, avg: build / shares, n: lots.length, lots };
}
/* 金利の目安: 建玉の金額×年率×日数÷365(買った日と返す日の両方を数える) */
export const interestOf = (l, day) => {
  const d = Math.round((Date.parse(day) - Date.parse(l.date)) / 864e5) + 1;
  return num(l.rate) && d > 0 ? (buildOf(l) * num(l.rate) / 100 / 365) * d : 0;
};
export const addMonths = (d, n) => {
  const [y, m, day] = d.split("-").map(Number), last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(day, last))).toISOString().slice(0, 10);
};
/* 返済する(一部だけなら2件に分ける) */
export function closeLot(list, id, { date, price, shares, cost = 0 }) {
  return list.flatMap((l) => {
    if (l.id !== id) return [l];
    const q = Math.min(num(shares) || num(l.shares), num(l.shares)), done = { closeDate: date, closePrice: price, cost: num(cost) };
    if (q >= num(l.shares)) return [{ ...l, ...done }];
    return [{ ...l, shares: num(l.shares) - q }, { ...l, id: uid(), shares: q, ...done, of: l.id }];
  });
}
/* 返済の記録を取り消す。分けた相手(同じ建玉の残り)がまだあれば1件に戻す */
export function reopenLot(list, id) {
  const t = list.find((l) => l.id === id);
  if (!t) return list;
  const mate = t.of && list.find((l) => l.id === t.of && !l.closeDate && l.price === t.price && l.date === t.date);
  if (mate) return list.filter((l) => l.id !== id).map((l) => (l.id === mate.id ? { ...l, shares: num(l.shares) + num(t.shares) } : l));
  return list.map((l) => { if (l.id !== id) return l; const { closeDate, closePrice, cost, ...rest } = l; return rest; });
}

/* 現物として登録していた保有を、信用の建玉に切り替える(まちがえて現物で入れていたとき用)。
   📒売買の記録があれば1回の買いを1つの建玉にし、一部売却は古い建玉から順に返済したことにする */
export function toMargin(stock) {
  const trades = Array.isArray(stock.trades) && stock.trades.length ? [...stock.trades].sort(byDate)
    : num(stock.shares) && num(stock.avgPrice) ? [{ date: stock.buyDate || "", kind: "buy", shares: num(stock.shares), price: num(stock.avgPrice) }] : [];
  let lots = [];
  trades.forEach((t) => {
    if (!num(t.shares) || !num(t.price)) return;
    if (t.kind !== "sell") { lots.push({ id: uid(), date: t.date || "", side: "long", shares: num(t.shares), price: num(t.price), due: "", rate: "" }); return; }
    let left = num(t.shares);
    for (const l of lots.filter((x) => !x.closeDate)) {
      if (left <= 0) break;
      const q = Math.min(left, l.shares); left -= q;
      lots = closeLot(lots, l.id, { date: t.date, price: num(t.price), shares: q });
    }
  });
  const { shares, avgPrice, trades: _t, ...rest } = stock;
  return { ...rest, margin: [...marginLots(stock), ...lots] };
}

/* 返済期限が近い(過ぎた)建玉。[{stock, lot, days}] 期限の早い順 */
export const dueLots = (stocks, day, within = DUE_DAYS) => stocks.flatMap((s) => openLots(s).filter((l) => l.due).map((lot) => ({ stock: s, lot, days: Math.round((Date.parse(lot.due) - Date.parse(day)) / 864e5) })))
  .filter((x) => x.days <= within).sort((a, b) => a.days - b.days);
