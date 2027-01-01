/* きょうの損益(「きょう」タブ・ヘッダー)  2026-09末・オーナー要望
   各銘柄の「前の取引日の終値 → 最新値」の差に株数を掛けた、その日の含み損益の増減(事実)。
   その日に買い増し・一部売却した株は、約定単価から数える(📒売買の記録。lib/lots.js):
     前日から持っていた株 … (最新値 − 前日終値) × 株数
     その日に買った株     … (最新値 − 買った単価) × 株数
     その日に売った株     … (売った単価 − 前日終値) × 株数
   方針(CLAUDE.md): 事実の表示のみ。赤/緑・矢印・「好調」等の評価はしない。株価は遅延データ */
import { holdingOf, pnlOf } from "./holdings.js";
import { hasTrades } from "./lots.js";
import { jstOf } from "./quotes.js";
import { marginLots, dirOf } from "./margin.js";

export function dayPnlOf(stock, quote) {
  const h = holdingOf(stock);
  if (!h || !quote || typeof quote.close !== "number" || typeof quote.prevClose !== "number") return null;
  const day = quote.date || "";
  const close = quote.close, prev = quote.prevClose;
  let pnl = 0, base = 0;
  const spot = h.spot; let startShares = spot ? spot.shares : 0;
  // ⚖️信用: 前日からの建玉は前日終値から、その日に建てたぶんは建てた値段から。その日に返済したぶんは返済の値段まで
  marginLots(stock).forEach((l) => {
    if (l.date > day || (l.closeDate && l.closeDate < day)) return;
    const from = l.date === day ? l.price : prev, to = l.closeDate === day ? l.closePrice || close : close;
    pnl += dirOf(l) * (to - from) * l.shares; base += from * l.shares;
  });
  if (!spot) { /* 信用だけ */ } else if (hasTrades(stock)) {
    const sorted = [...stock.trades].sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));
    let sh = 0;
    sorted.forEach((t) => {
      const q = Number(t.shares), p = Number(t.price);
      if (!(q > 0) || !(p > 0)) return;
      const today = t.date && t.date === day;
      if (t.date && t.date > day) return; // 最新値の日より後の記録(先日付)は数えない
      if (!today) { sh += t.kind === "sell" ? -Math.min(q, sh) : q; return; }
      if (t.kind === "buy") { pnl += (close - p) * q; base += p * q; }
      else { pnl += (p - prev) * q; }
    });
    startShares = Math.max(0, sh);
    // その日に売ったぶんは前日から持っていた株から出ていく
    const soldToday = sorted.filter((t) => t.date === day && t.kind === "sell").reduce((a, t) => a + Number(t.shares || 0), 0);
    const keep = Math.max(0, startShares - soldToday);
    pnl += (close - prev) * keep;
    base += prev * startShares;
  } else if (stock.buyDate && stock.buyDate === day) {
    pnl += (close - spot.avg) * spot.shares; base += spot.avg * spot.shares; startShares = 0; // きょう買った
  } else {
    pnl += (close - prev) * spot.shares; base += prev * spot.shares;
  }
  const total = pnlOf(stock, quote);
  return {
    currency: quote.currency || "JPY", pnl, base, pct: base ? (pnl / base) * 100 : 0,
    close, prev, change: close - prev, changePct: prev ? ((close - prev) / prev) * 100 : 0,
    shares: h.shares, value: total.value, margin: total.margin, total, date: day, jst: jstOf(quote),
  };
}

/* きょうの％は小さい値が多いので、1%未満は小数2けたまで出す */
export const fmtDayPct = (pct) => `${pct > 0 ? "+" : ""}${pct.toFixed(Math.abs(pct) < 1 ? 2 : 1)}%`;

/* 通貨ごとのまとめ */
export function daySummary(stocks, quotes) {
  const by = {};
  stocks.forEach((s) => {
    const d = dayPnlOf(s, quotes[s.id]);
    if (!d) return;
    const c = (by[d.currency] ||= { currency: d.currency, pnl: 0, base: 0, value: 0, total: 0, up: 0, down: 0, upN: 0, downN: 0, evenN: 0, n: 0, date: "", jst: "" });
    c.pnl += d.pnl; c.base += d.base;
    c.value += d.value; c.total += d.total ? d.total.pnl : 0; c.n++;
    if (d.pnl > 0) { c.up += d.pnl; c.upN++; } else if (d.pnl < 0) { c.down += d.pnl; c.downN++; } else c.evenN++;
    if (d.date > c.date) c.date = d.date;
    if (d.jst > c.jst) c.jst = d.jst;
  });
  const list = Object.values(by).sort((a, b) => (a.currency === "JPY" ? -1 : b.currency === "JPY" ? 1 : 0));
  // 割合の分母=前日終値で見た時価＋その日に買ったぶんの取得額(銘柄ごとの分母の合計)
  list.forEach((c) => { c.pct = c.base ? (c.pnl / c.base) * 100 : 0; });
  return list;
}

/* 「今日」の合計に入れる市場(2026-12末・オーナーと相談して決定): いちばん新しい取引日と、その前の日までに取引した市場だけ。
   火〜金の日中=日本＋前の晩の米国 / 土日=両方の金曜 / 月曜の日中・連休明け=日本だけ(金曜や休み前の米国の増減を、新しい週の「今日」に混ぜない)。
   日本の休み(大みそか・正月・祝日)に米国だけ開いた=米国だけ。同じ日付なら日本が先に開くので、日本のほうが古いのは日本が休みのときだけ。だから日本は1日前でも入れない(2027-01・オーナー指摘)
   入れない市場も、評価額・含み損益には入る。返り値: {fresh, stale} */
export function splitFresh(sums) {
  const last = sums.reduce((a, c) => (c.date > a ? c.date : a), ""), ok = (c) => !last || !c.date || Date.parse(last) - Date.parse(c.date) <= (c.currency === "JPY" ? 0 : 864e5);
  return { fresh: sums.filter(ok), stale: sums.filter((c) => !ok(c)) };
}
const md = (d) => (d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : "—"), NAME = { JPY: "日本", USD: "米国" };
/* 入れなかった市場の説明。「米国株は新しい取引がないため入れていません（最後は12/24）」 */
export const staleNote = (stale) => stale.map((c) => `${NAME[c.currency] || c.currency}株は新しい取引がないため、合計に入れていません（最後は${md(c.date)}）`).join("。");
/* 積立を今日の合計に入れていないときの説明。a=totalAssets の結果。日本が休みの日は基準価額も出ない */
export const fundNote = (a, fund) => (a.stale.some((c) => c.currency === "JPY" && fund.date >= c.date) ? `積立は新しい基準価額がないため、合計に入れていません（最後は${md(fund.date)}）` : "積立の新しい基準価額は夜に決まるため、まだ合計に入れていません");

/* 円とドルの両方があるときの、今日の合計(円換算・参考。2026-12末・オーナー要望)。sums=daySummary の結果
   ⚠ 日本と米国は取引の時間が違うので、同じ「今日」でも日付がずれる(日本の昼なら米国は前の晩のぶん)。dates(入れた市場の日付)を画面に必ず添えること。
   ドルの損益を今の参考レートで円に直すだけで、為替の動きによる増減は入らない */
export function dayTotalJpy(sums, rate) {
  const jp = sums.find((c) => c.currency === "JPY"), us = sums.find((c) => c.currency === "USD");
  if (!jp || !us || !(rate > 0)) return null;
  const { fresh, stale } = splitFresh([jp, us]), sum = (l, k, yen) => l.reduce((a, c) => a + c[k] * (yen && c.currency === "USD" ? rate : 1), 0);
  const pnl = sum(fresh, "pnl", true), base = sum(fresh, "base", true), all = [jp, us];
  return { pnl, base, pct: base ? (pnl / base) * 100 : 0, value: sum(all, "value", true), total: sum(all, "total", true), up: sum(fresh, "up", true), down: sum(fresh, "down", true),
    upN: sum(fresh, "upN"), downN: sum(fresh, "downN"), evenN: sum(fresh, "evenN"), n: sum(all, "n"), dates: fresh.map((c) => `${NAME[c.currency]} ${md(c.date)}`).join("・"), stale, note: staleNote(stale) };
}
