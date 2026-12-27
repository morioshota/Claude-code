/* 保有資産の集計と、資産の推移の再現(2026-09末)
   方針(CLAUDE.md): 時価・含み損益は「事実の表示」。予測・売買推奨・良し悪しの判定はしない。
   為替換算はしない(円とドルは別々に集計する)。

   推移は「記録にある保有情報 × 過去の終値」からさかのぼって再現した試算:
   - 売買の記録(trades: 買い増し・一部売却。lib/lots.js)がある銘柄: 記録どおりに日ごとの株数・平均取得単価を再現する
   - 記録が無い保有中の銘柄: 購入日(buyDate)から今まで、今の株数・平均取得単価で持っていたものとして計算
     (購入日が未入力なら表示期間のはじめから持っていた扱い)
   - リリース(売却)済みの銘柄: 購入日〜売却日(soldAt)のあいだ、売却株数(無ければ株数)で持っていたものとして計算
   日々の記録を別に保存しないので、iPhoneとPCのどちらで開いても同じ推移になる(同期も不要)。 */

import { graduatesOf } from "./graduation.js";
import { holdingOf, pnlOf } from "./holdings.js";
import { marginLots, closedLots, lotPnl, lotRealized, marginRealizedOf } from "./margin.js";
import { fetchChart } from "./fundamentals.js";
import { hasTrades, replayTrades, stateAt, partialRealizedOf } from "./lots.js";
import { tradeOf, currencyOf } from "./trade.js";
import { dividendTotalOf } from "./dividends.js";

const curOfCode = (s) => (/^[0-9]/.test(String(s.code)) ? "JPY" : "USD");

/* ---- いまの保有資産(ヘッダーの集計) ---- */
export function summarize(stocks, quotes) {
  const by = {};
  let missing = 0;
  stocks.forEach((s) => {
    if (!holdingOf(s)) return;
    const p = pnlOf(s, quotes[s.id]);
    if (!p) { missing++; return; }
    const c = (by[p.currency] ||= { currency: p.currency, value: 0, cost: 0, pnl: 0, base: 0, build: 0, mPnl: 0, mN: 0, gain: 0, loss: 0, gainN: 0, lossN: 0, evenN: 0, n: 0 });
    c.value += p.value; c.cost += p.cost; c.pnl += p.pnl; c.base += p.base; c.n++;
    if (p.margin) { c.build += p.margin.build; c.mPnl += p.margin.pnl; c.mN++; } // ⚖️信用(建玉は評価額に入れない)
    if (p.pnl > 0) { c.gain += p.pnl; c.gainN++; } else if (p.pnl < 0) { c.loss += p.pnl; c.lossN++; } else c.evenN++;
  });
  const list = Object.values(by).sort((a, b) => (a.currency === "JPY" ? -1 : b.currency === "JPY" ? 1 : 0));
  list.forEach((c) => { c.pct = c.base ? (c.pnl / c.base) * 100 : 0; });
  return { list, missing, held: stocks.filter((s) => holdingOf(s)).length };
}

/* ---- 推移に載せる銘柄(保有中＋売却の記録がある卒業生) ---- */
export function positionsOf(stocks) {
  const out = [];
  // 卒業生は前回までの卒業(graduations)も1件ずつ(lib/graduation.js)。いま卒業中の銘柄は graduatesOf が含める
  [...stocks.filter((s) => s.status !== "sold"), ...graduatesOf(stocks)].forEach((s) => {
    // ⚖️信用の建玉は1つずつ別の行にする(建てた日〜返済した日)
    marginLots(s).forEach((l) => {
      if (l.closeDate ? true : s.status === "hold") out.push({ stock: s, shares: l.shares, avg: l.price, from: l.date || "", to: l.closeDate || "", sellPrice: Number(l.closePrice) || null, timeline: null, lot: l });
    });
    const shares0 = Number(s.status === "sold" ? (s.sellShares || s.shares) : s.shares);
    const avg = Number(s.avgPrice);
    const timeline = hasTrades(s) ? replayTrades(s.trades).timeline : null;
    if (!timeline && (!(shares0 > 0) || !(avg > 0))) return;
    if (timeline && !timeline.length) return;
    const from = timeline ? timeline[0].date : s.buyDate || "";
    if (s.status === "hold") out.push({ stock: s, shares: shares0, avg, from, to: "", timeline });
    else if (s.status === "sold" && s.soldAt) out.push({ stock: s, shares: shares0, avg, from, to: s.soldAt, sellPrice: Number(s.sellPrice) || null, timeline });
  });
  return out;
}

/* 表示期間の終値をまとめて取る。{ [stockId]: {currency, points:[[date, close]]} } */
export async function fetchCharts(positions, range, force) {
  positions = positions.filter((p, i) => positions.findIndex((q) => q.stock.id === p.stock.id) === i); // 現物と建玉で同じ株価を何度も取らない
  const res = await Promise.all(positions.map((p) => fetchChart(p.stock, range, { force }).catch(() => null)));
  const m = {};
  positions.forEach((p, i) => { if (res[i] && res[i].points && res[i].points.length) m[p.stock.id] = res[i]; });
  return m;
}

/* ある通貨の推移を組み立てる。
   返り値: { dates, points:[{date,value,cost,pnl,gain,loss,gainN,lossN,items:[{id,value,cost,pnl,pct}]}], events, assumed, skipped } */
/* 「全期間」の起点: いちばん早い購入日(売買の記録のはじめを含む)。無ければ null */
export function firstHoldDate(positions) {
  const ds = positions.map((p) => p.from).filter(Boolean).sort();
  return ds[0] || null;
}

/* 「全期間」で取りに行く足の長さ: 起点から今日までを覆う、いちばん短い期間(細かい足のほうが見やすい) */
export function rangeForSince(since) {
  if (!since) return "5y";
  const days = (Date.now() - new Date(since + "T00:00:00").getTime()) / 864e5 + 7;
  for (const [key, d] of [["1mo", 30], ["3mo", 90], ["6mo", 180], ["1y", 365], ["3y", 1095], ["5y", 1825], ["10y", 3650]]) if (days <= d) return key;
  return "max";
}

export function buildHistory(positions, charts, currency, since, until) {
  const pos = positions.filter((p) => charts[p.stock.id] && (charts[p.stock.id].currency || curOfCode(p.stock)) === currency);
  const dateSet = new Set();
  pos.forEach((p) => charts[p.stock.id].points.forEach(([d]) => dateSet.add(d)));
  let dates = [...dateSet].sort();
  // 全期間: 起点(最初の購入日)の直前の1点だけ残して、それより前は切る → グラフも内わけも「保有なし(0円)」から始まる
  if (since) { const k = dates.findIndex((d) => d >= since); if (k > 1) dates = dates.slice(k - 1); else if (k < 0) dates = dates.slice(-1); }
  // 期間指定の終わり(その日まで)
  if (until) dates = dates.filter((d) => d <= until);
  if (dates.length < 2) return null;
  const first = dates[0], last = dates[dates.length - 1];

  // 銘柄ごとに「その日までの最後の終値」を引けるようにしておく(銘柄ごとに間引き位置が違うため)
  const series = pos.map((p) => ({ ...p, pts: charts[p.stock.id].points }));

  // 売却で「含み損益 → 実現損益」に移った額(日付つき)。時価の変化の内わけで「値動きのぶん」と分けるのに使う
  //  一部売却: (売値 − その時点の平均)×株数 / 卒業(全部売却): (売却単価 − 平均)×株数。売却単価が未入力なら売却日の前の終値で見積もる
  const realizedEvents = [];
  series.forEach((p) => {
    if (p.timeline) p.timeline.forEach((st) => { if (st.trade.kind === "sell" && st.realized != null) realizedEvents.push({ id: p.stock.id, date: st.trade.date || "", amt: st.realized }); });
    if (p.to) {
      let sh = p.shares, av = p.avg;
      if (p.timeline) { let st = null; for (const t of p.timeline) { if (!t.date || t.date < p.to) st = t; else break; } if (!st || st.shares <= 0) return; sh = st.shares; av = st.avg; }
      let price = p.sellPrice;
      if (!price) { const before = p.pts.filter(([d]) => d < p.to); price = before.length ? before[before.length - 1][1] : null; }
      if (price) realizedEvents.push({ id: p.stock.id, date: p.to, amt: p.lot ? lotPnl(p.lot, price) - (Number(p.lot.cost) || 0) : (price - av) * sh });
    }
  });
  realizedEvents.sort((a, b) => a.date.localeCompare(b.date));
  let rk = 0, realizedCum = 0;

  const cursor = series.map(() => -1);
  const points = dates.map((d) => {
    while (rk < realizedEvents.length && realizedEvents[rk].date <= d) realizedCum += realizedEvents[rk++].amt;
    const items = [];
    let value = 0, cost = 0, base = 0, build = 0, gain = 0, loss = 0, gainN = 0, lossN = 0;
    series.forEach((p, k) => {
      while (cursor[k] + 1 < p.pts.length && p.pts[cursor[k] + 1][0] <= d) cursor[k]++;
      let sh = p.shares, av = p.avg;
      if (p.timeline) { // 売買の記録どおりに、その日の株数・平均取得単価を使う
        const st = stateAt(p.timeline, d);
        if (!st || st.shares <= 0) return;
        sh = st.shares; av = st.avg;
      } else if (p.from && d < p.from) return;
      if (p.to && d >= p.to) return;
      if (cursor[k] < 0) return; // まだ株価の無い日(上場前など)
      const close = p.pts[cursor[k]][1];
      const amt = av * sh, pl = p.lot ? lotPnl(p.lot, close) : close * sh - amt, v = p.lot ? pl : close * sh, c = p.lot ? 0 : amt; // ⚖️信用は評価額に含み損益だけ
      value += v; cost += c; base += amt; if (p.lot) build += amt;
      let it = items.find((x) => x.id === p.stock.id);
      if (!it) items.push(it = { id: p.stock.id, value: 0, cost: 0, base: 0, pnl: 0, close });
      it.value += v; it.cost += c; it.base += amt; it.pnl += pl; it.pct = (it.pnl / it.base) * 100;
    });
    items.forEach(({ pnl: pl }) => { if (pl > 0) { gain += pl; gainN++; } else if (pl < 0) { loss += pl; lossN++; } });
    return { date: d, value, cost, base, build, pnl: value - cost, realized: realizedCum, gain, loss, gainN, lossN, items };
  });

  // できごと: 期間内の購入日・売却日(自分の記録=事実)
  const events = [];
  series.forEach((p) => {
    if (p.timeline) {
      p.timeline.forEach((st) => {
        const t = st.trade;
        if (!t.date || t.date < first || t.date > last) return;
        events.push({ date: t.date, kind: t.kind, id: p.stock.id, name: p.stock.name, amount: t.price * t.shares, shares: t.shares,
          realized: t.kind === "sell" ? st.realized : null, label: t.initial ? "購入" : t.kind === "buy" ? "買い増し" : "一部売却" });
      });
    } else if (p.from && p.from >= first && p.from <= last) events.push({ date: p.from, kind: "buy", id: p.stock.id, name: p.stock.name, amount: p.avg * p.shares, label: p.lot ? "信用で買い" : "購入" });
    if (p.to && p.to >= first && p.to <= last) {
      const realized = p.lot ? lotRealized(p.lot) : p.sellPrice ? (p.sellPrice - p.avg) * p.shares : null;
      events.push({ date: p.to, kind: "sell", id: p.stock.id, name: p.stock.name, amount: (p.sellPrice || 0) * p.shares, realized, label: p.lot ? "信用の返済" : "売却（卒業）" });
    }
  });
  events.sort((a, b) => a.date.localeCompare(b.date));
  // イベントを載せる点(その日以降で最初の点)
  events.forEach((e) => { e.index = Math.max(0, dates.findIndex((d) => d >= e.date)); if (e.index < 0) e.index = dates.length - 1; });

  const assumed = series.filter((p) => !p.from).map((p) => p.stock.name); // 購入日が未入力=期間のはじめから保有扱い
  const skipped = positions.filter((p) => !charts[p.stock.id]).map((p) => p.stock.name); // 株価が取れなかった
  return { currency, dates, points, events, realizedEvents, assumed, skipped, stocks: Object.fromEntries(series.map((p) => [p.stock.id, p.stock])) };
}

/* 期間はじめ→ある日までの「時価の変化」を3つに分ける(必ず 時価の変化 = dCost + dMove + dExit になる):
   dCost … 投資額の増減(買った・売ったぶん。取得額ベース)
   dMove … 値動きのぶん(持っていた株の株価の変化。売った株は売値までの値動き)
   dExit … 売却で確定したぶん(含み損益が実現損益に移って時価から抜けた額 = −実現損益) */
export function flowBetween(a, b) {
  const dRealized = (b.realized || 0) - (a.realized || 0);
  const dPnl = b.pnl - a.pnl;
  return { dValue: b.value - a.value, dCost: b.cost - a.cost, dPnl, dRealized, dMove: dPnl + dRealized, dExit: -dRealized || 0 };
}


/* 銘柄ごとの「この期間の損益」(2026-12): 含み損益の増減 ＋ その間に確定した損益。
   全部足すと flowBetween の dMove(損益の合計)とぴったり同じになる。期間中に売り切った銘柄も1行として出る(sold) */
export function stockFlows(H, a, b) {
  const m = new Map();
  const add = (id, v) => m.set(id, (m.get(id) || 0) + v);
  b.items.forEach((it) => add(it.id, it.pnl));
  a.items.forEach((it) => add(it.id, -it.pnl));
  H.realizedEvents.forEach((e) => { if (e.date > a.date && e.date <= b.date) add(e.id, e.amt); });
  const held = new Set(b.items.map((it) => it.id));
  return [...m].map(([id, move]) => ({ id, move, sold: !held.has(id) }));
}

/* 指数との比較(2026-12): 「同じ日に同じ金額を指数に入れていたら」この期間の損益はいくらだったか。
   期間のはじめの時価ぶんを指数で持ち、買った日は その取得額を足し、売った日は 売却代金を引き出したとして計算する。
   (出し入れ = 取得額の増減 − 確定した損益。売却は 取得額＋利益 が手元に戻るため)
   指数の値は「その日までの最後の終値」。配当・手数料・税金は含めない。返り値は points と同じ並びの損益(計算できなければ null) */
export function benchmarkMoves(points, benchPts) {
  if (!benchPts || benchPts.length < 2) return null;
  let k = -1;
  const price = points.map((p) => { while (k + 1 < benchPts.length && benchPts[k + 1][0] <= p.date) k++; return k >= 0 ? benchPts[k][1] : benchPts[0][1]; });
  if (price.some((v) => !(v > 0))) return null;
  let units = points[0].value / price[0], paid = points[0].value;
  return points.map((p, i) => {
    if (i > 0) {
      const f = flowBetween(points[i - 1], p);
      const cash = Math.max(f.dCost - f.dRealized, -units * price[i]); // 持っているぶんより多くは引き出せない
      units += cash / price[i]; paid += cash;
    }
    return units * price[i] - paid;
  });
}

/* 株価チャートに重ねる「自分の売買」(2026-12)。前回までの卒業ぶんも含む。[{date, kind:"buy"|"sell", price, shares, label}] */
export function myTradesOf(stock) {
  const out = [];
  positionsOf([stock]).forEach((p) => {
    if (p.timeline) p.timeline.forEach((st) => { const t = st.trade; if (t.date) out.push({ date: t.date, kind: t.kind, price: Number(t.price), shares: Number(t.shares), label: t.initial ? "購入" : t.kind === "buy" ? "買い増し" : "一部売却" }); });
    else if (p.from) out.push({ date: p.from, kind: "buy", price: p.avg, shares: p.shares, label: p.lot ? "信用" : "購入" });
    if (p.to && p.sellPrice) out.push({ date: p.to, kind: "sell", price: p.sellPrice, shares: p.shares, label: p.lot ? "返済" : "売却" });
  });
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/* ---- 平均取得額(2026-11・オーナー選択「A」) ----
   始めて(いちばん早い購入日)から今日までの毎日について「その日に持っていた株の取得額」を足し、日数で割る。
   売って別の株を買い直しても分母が積み上がらない(「取得額の合計」はそうならず、物差しにならなかった＝オーナー指摘)。
   何も持っていない日は0円として数える。株価は使わない(購入日・売却日・📒売買の記録だけで決まる)。通貨ごと */
const DAY_MS = 864e5;
const dayNo = (d) => Math.floor(Date.parse(d) / DAY_MS);
export function avgCostOf(stocks, today) {
  const by = {}, noDate = [];
  const end = dayNo(today) + 1; // 今日まで(今日を含む)
  positionsOf(stocks).forEach((p) => {
    if (!p.from) { noDate.push(p.stock.name); return; }
    const c = (by[currencyOf(p.stock)] ||= { area: 0, start: Infinity });
    const stop = p.to ? Math.min(dayNo(p.to), end) : end; // 売却日は持っていない日として数える
    // 取得額が変わる区切り(売買の記録があればその日ごと)
    const steps = p.timeline
      ? p.timeline.filter((t) => t.date).map((t) => ({ d: dayNo(t.date), cost: t.shares * t.avg }))
      : [{ d: dayNo(p.from), cost: p.shares * p.avg }];
    steps.forEach((st, k) => {
      const a = st.d, b = Math.min(k + 1 < steps.length ? steps[k + 1].d : stop, stop);
      if (b > a) c.area += st.cost * (b - a);
    });
    c.start = Math.min(c.start, steps[0].d);
  });
  const out = {};
  Object.entries(by).forEach(([cur, c]) => {
    const days = Math.max(1, end - c.start);
    out[cur] = { avgCost: c.area / days, days, since: new Date(c.start * DAY_MS).toISOString().slice(0, 10) };
  });
  return { by: out, noDate };
}

/* ---- 通算損益(2026-11・オーナー要望「始めてから合計いくら増えたか」) ----
   通算損益 ＝ いま持っている株の含み損益 ＋ これまでに確定した損益(卒業・前回までの卒業・一部売却の実現損益)
   ％は「平均取得額比」＝ 通算損益 ÷ 平均取得額(始めてから今日までの、持っていた株の取得額の日々の平均)。通貨ごと(為替換算なし)。
   売却単価・平均取得単価が無い卒業生は計算できないので数えず、名前を返す(画面で「記録が足りない」と出す) */
const soldCostOfTrades = (trades) => {
  let shares = 0, avg = 0, cost = 0;
  [...(trades || [])].sort((a, b) => String(a.date || "").localeCompare(String(b.date || ""))).forEach((t) => {
    const q = Number(t.shares), pr = Number(t.price);
    if (!(q > 0) || !(pr > 0)) return;
    if (t.kind === "sell") { const sq = Math.min(q, shares); cost += sq * avg; shares -= sq; }
    else { avg = (avg * shares + pr * q) / (shares + q); shares += q; }
  });
  return cost;
};
export function totalsOf(stocks, quotes, today = new Date().toISOString().slice(0, 10)) {
  const by = {};
  const cur = (c) => (by[c] ||= { currency: c, unreal: 0, realized: 0, dividend: 0, costNow: 0, costSold: 0, holdN: 0, soldN: 0 });
  const missingQuote = [], missingSale = [];
  stocks.forEach((s) => {
    // 受け取った配当は銘柄に1本の一覧(卒業生・ウォッチ中の銘柄のぶんも数える)。graduatesOf の側では数えない
    const div = dividendTotalOf(s);
    if (div) cur(currencyOf(s)).dividend += div;
    if (s.status === "sold") return;
    const c = currencyOf(s);
    const p = pnlOf(s, quotes[s.id]);
    if (holdingOf(s)) {
      if (!p) { missingQuote.push(s.name); }
      else { const t = cur(p.currency); t.unreal += p.pnl; t.costNow += p.base; t.holdN++; }
    }
    if (closedLots(s).length) cur(c).realized += marginRealizedOf(s); // ⚖️返済ずみの建玉
    if (hasTrades(s)) { // いまの保有中の一部売却
      const r = partialRealizedOf(s);
      if (r) { const t = cur(c); t.realized += r; t.costSold += soldCostOfTrades(s.trades); }
    }
  });
  graduatesOf(stocks).forEach((g) => {
    const tr = tradeOf(g);
    if (tr.pnl === null) { missingSale.push(g.name); return; }
    const t = cur(tr.currency);
    t.realized += tr.pnl; t.soldN++;
    // 卒業で売った株の取得額＋その保有中に一部売却した株の取得額
    t.costSold += (tr.avg || 0) * (tr.shares || 0) + (hasTrades(g) ? soldCostOfTrades(g.trades) : 0);
  });
  // ％の分母は「平均取得額」(上の avgCostOf)。以前の「取得額の合計(持っている分＋売った分)」は買い替えのたびに積み上がるのでやめた
  const avg = avgCostOf(stocks, today);
  const list = Object.values(by).map((t) => {
    const pnl = t.unreal + t.realized + t.dividend;
    const a = avg.by[t.currency];
    return { ...t, pnl, avgCost: a ? a.avgCost : null, days: a ? a.days : null, since: a ? a.since : null,
      pct: a && a.avgCost > 0 ? (pnl / a.avgCost) * 100 : null };
  }).sort((a, b) => (a.currency === "JPY" ? -1 : b.currency === "JPY" ? 1 : 0));
  return { list, missingQuote, missingSale, noDate: avg.noDate };
}
