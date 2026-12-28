/* 💼 総資産 = 個別株(参考株価・ドルは参考レートで円に) ＋ 🌳積立(基準価額)。図鑑の上・分析「全体」・ウィジェットで共用(2026-12末)
   今日の増減: 積立の基準価額は毎日夜に決まる。株の最新の取引日より前の値段のままなら、まだ今日のぶんに入れない(前の日のぶんを足してしまうため)
   新しい取引のない市場(休み明けの米国株など)の増減も、今日には入れない(lib/daily.js の splitFresh)
   ⚖️信用の建玉は含み損益だけが入る(lib/margin.js)。🏦借入は入れない(lib/loans.js・オーナー指定) */
import { summarize } from "./portfolio.js";
import { daySummary, splitFresh } from "./daily.js";

export function totalAssets({ stocks, quotes, fund, rate }) {
  const { list, missing, held } = summarize(stocks, quotes), days = daySummary(stocks, quotes), { fresh, stale } = splitFresh(days);
  const usd = list.some((c) => c.currency === "USD"), noRate = usd && !rate;
  const sum = (arr, k) => arr.reduce((a, c) => a + (c.currency === "USD" ? (rate ? c[k] * rate : 0) : c[k]), 0);
  const last = days.reduce((a, d) => ({ date: d.date > a.date ? d.date : a.date, jst: d.jst > a.jst ? d.jst : a.jst }), { date: "", jst: "" }); // date=いちばん新しい取引日 / jst=いちばん新しい株価の日本時間
  const stock = { value: sum(list, "value"), cost: sum(list, "cost"), pnl: sum(list, "pnl"), day: sum(fresh, "pnl"), base: sum(fresh, "base"), costBase: sum(list, "base"), build: sum(list, "build"), mPnl: sum(list, "mPnl") };
  const f = fund && fund.items.length ? fund : null, dayIn = !!f && !!f.date && f.date >= last.date;
  const value = stock.value + (f ? f.value : 0), cost = stock.cost + (f ? f.cost : 0), pnl = stock.pnl + (f ? f.pnl : 0);
  const day = stock.day + (dayIn ? f.dayPnl : 0), base = stock.base + (dayIn ? f.value - f.dayPnl : 0);
  return { value, cost, pnl, pct: stock.build + cost > 0 ? (pnl / (stock.build + cost)) * 100 : 0, day, dayPct: base > 0 ? (day / base) * 100 : 0, dayIn, stale, dayOnly: stale.length && fresh.length === 1 && !dayIn ? fresh[0].currency : "", date: last.date || (f ? f.date : ""), jst: last.jst, stock, fund: f ? f.value : 0, missing, held, noRate, any: list.length > 0 || !!f };
}
