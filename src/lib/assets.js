/* 💼 総資産 = 個別株(参考株価・ドルは参考レートで円に) ＋ 🌳積立(基準価額)。図鑑の上・分析「全体」・ウィジェットで共用(2026-12末)
   今日の増減: 積立の基準価額は毎日夜に決まる。株の最新の取引日より前の値段のままなら、まだ今日のぶんに入れない(前の日のぶんを足してしまうため)
   ⚖️信用の建玉は含み損益だけが入る(lib/margin.js)。🏦借入は入れない(lib/loans.js・オーナー指定) */
import { summarize } from "./portfolio.js";
import { daySummary } from "./daily.js";

export function totalAssets({ stocks, quotes, fund, rate }) {
  const { list, missing, held } = summarize(stocks, quotes), days = daySummary(stocks, quotes);
  const usd = list.some((c) => c.currency === "USD"), noRate = usd && !rate;
  const sum = (arr, k) => arr.reduce((a, c) => a + (c.currency === "USD" ? (rate ? c[k] * rate : 0) : c[k]), 0);
  const last = days.reduce((a, d) => (d.date > a.date || (d.date === a.date && d.time > a.time) ? d : a), { date: "", time: "" });
  const stock = { value: sum(list, "value"), cost: sum(list, "cost"), pnl: sum(list, "pnl"), day: sum(days, "pnl"), base: sum(days, "base"), costBase: sum(list, "base"), build: sum(list, "build"), mPnl: sum(list, "mPnl") };
  const f = fund && fund.items.length ? fund : null, dayIn = !!f && !!f.date && f.date >= last.date;
  const value = stock.value + (f ? f.value : 0), cost = stock.cost + (f ? f.cost : 0), pnl = stock.pnl + (f ? f.pnl : 0);
  const day = stock.day + (dayIn ? f.dayPnl : 0), base = stock.base + (dayIn ? f.value - f.dayPnl : 0);
  return { value, cost, pnl, pct: stock.build + cost > 0 ? (pnl / (stock.build + cost)) * 100 : 0, day, dayPct: base > 0 ? (day / base) * 100 : 0, dayIn, date: last.date || (f ? f.date : ""), time: last.time, stock, fund: f ? f.value : 0, missing, held, noRate, any: list.length > 0 || !!f };
}
