/* 📱 iPhoneのホーム画面ウィジェットに出す中身(2026-12・オーナー要望)。api/widget.js がサーバーで計算する。
   方針(CLAUDE.md): 事実だけ。お知らせは「あなたが決めたラインに届いた」「決算まであと○日」まで。売買を勧める言葉は書かない */
import { holdingOf, stopLossStateOf, fmtMoney, fmtPct } from "./holdings.js";
import { summarize } from "./portfolio.js";
import { daySummary, splitFresh, fmtDayPct } from "./daily.js";
import { hasAim, aimStateOf } from "./aim.js";
import { nextEarningsOf } from "./earnings.js";
import { calcLevel, stageOf } from "./stock.js";
import { hashStr } from "./util.js";
import { totalAssets } from "./assets.js";

export const EARN_DAYS = 7; // 決算は7日前から知らせる(図鑑の📌と同じ)
const HOLD = "#ff9d8a", NEAR = "#fcd34d", AIM = "#5eead4", EARN = "#ffd166", PLUS = "#7dd3fc", MINUS = "#c4b5fd", ZERO = "#c9d0ee";
const signColor = (v) => (v > 0 ? PLUS : v < 0 ? MINUS : ZERO);
const md = (d) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const yen = (v, cur, signed) => (cur === "JPY" ? `${v < 0 ? "-" : signed && v > 0 ? "+" : ""}¥${Math.abs(Math.round(v)).toLocaleString("ja-JP")}` : fmtMoney(v, cur, signed));

/* 株価を取る銘柄: 保有中(株数あり)と、指値のあるウォッチ中 */
export const widgetTargets = (stocks) => stocks.filter((s) => holdingOf(s) || hasAim(s));

/* 日替わりの1匹。保有中から(いなければウォッチ中)、日付だけで決まる(株価は関係しない)。
   とくべつキャラの絵は端末にしか無いので、なるべくほかの子から選ぶ */
export function mascotOf(stocks, date) {
  const live = stocks.filter((s) => s.status === "hold");
  const from = live.length ? live : stocks.filter((s) => s.status === "watch");
  const plain = from.filter((s) => !s.special);
  const list = (plain.length ? plain : from).sort((a, b) => String(a.code || a.id).localeCompare(String(b.code || b.id)));
  if (!list.length) return null;
  // 1日ずつ順番に回す(毎日ちがう子になる)
  return list[(Math.floor(Date.parse(date) / 864e5) + hashStr("widget")) % list.length];
}

/* お知らせ。1件だけなら銘柄名つき、2件以上なら短く2つまで(大事な順) */
export function noticesOf(stocks, quotes, date) {
  const of = (f) => stocks.filter(f);
  const over = of((s) => stopLossStateOf(s, quotes[s.id]) === "over"), near = of((s) => stopLossStateOf(s, quotes[s.id]) === "near");
  const aim = (st) => of((s) => { const a = aimStateOf(s, quotes[s.id]); return a && a.state === st; });
  const hit = aim("hit"), close = aim("near");
  const earn = of((s) => s.status !== "sold").map((s) => ({ s, e: nextEarningsOf(s, date) })).filter((x) => x.e)
    .map((x) => ({ ...x, days: Math.round((Date.parse(x.e.date) - Date.parse(date)) / 864e5) })).filter((x) => x.days <= EARN_DAYS).sort((a, b) => a.days - b.days);
  const out = [];
  const add = (list, icon, label, color) => { if (list.length) out.push({ short: `${icon} ${label} ${list.length}件`, long: list.length === 1 ? `${icon} ${clip(list[0].name)} ${label}` : `${icon} ${label} ${list.length}件`, color }); };
  add(over, "⚠️", "ライン超過", HOLD);
  add(hit, "👀", "ねらいめ到達", AIM);
  add(near, "⚠️", "ライン間近", NEAR);
  if (earn.length) {
    const d = earn[0].days, n = earn.filter((x) => x.days === d).length, when = d === 0 ? "今日" : `まで${d}日`;
    out.push({ short: `🗓 決算${when}`, long: n === 1 ? `🗓 ${clip(earn[0].s.name)} 決算${when}` : `🗓 決算${when} ${n}件`, color: EARN });
  }
  add(close, "👀", "ねらいめ間近", AIM);
  if (!out.length) return [{ text: "お知らせなし", color: "#8b93b8" }];
  return out.length === 1 ? [{ text: out[0].long, color: out[0].color }] : out.slice(0, 2).map((n) => ({ text: n.short, color: n.color }));
}
const clip = (s) => { const c = [...String(s || "")]; return c.length > 8 ? `${c.slice(0, 7).join("")}…` : c.join(""); };

/* 表示する数字。円とドルの両方があるときは参考レートで円に直して足す(レートが無ければ円のぶんだけと明記) */
const clock = (jst, date) => `${jst.slice(0, 10) === date ? "" : `${md(jst.slice(0, 10))} `}${jst.slice(11)}`;
const FLAG = { JPY: "🇯🇵", USD: "🇺🇸" }; // 片方の市場だけの増減のときの印
export function widgetData(stocks, quotes, rate, date, fund = null) {
  const { list, missing, held } = summarize(stocks, quotes);
  const { fresh: days, stale } = splitFresh(daySummary(stocks, quotes));
  const usd = list.some((c) => c.currency === "USD"), jpy = list.some((c) => c.currency === "JPY");
  const both = usd && jpy, cur = jpy ? "JPY" : usd ? "USD" : "JPY";
  const sum = (arr, k) => arr.reduce((a, c) => a + (c.currency === cur ? c[k] : both && rate && c.currency === "USD" ? c[k] * rate : 0), 0);
  const notes = [];
  if (both && !rate) notes.push("円の株だけ");
  if (missing) notes.push(`${missing}銘柄 未取得`);
  const title = `保有資産${notes.length ? `（${notes.join("・")}）` : ""}`;
  const m = mascotOf(stocks, date);
  const base = { title, notices: noticesOf(stocks, quotes, date), mascot: m ? { name: m.name, stage: stageOf(calcLevel(m)).name } : null };
  if (fund && fund.items.length) { // 🌳積立があれば、個別株＋積立の総資産(2026-12末・オーナー指定)
    const a = totalAssets({ stocks, quotes, fund, rate }), why = [a.noRate && "ドル株を除く", missing && `${missing}銘柄 未取得`, fund.noPrice.length && "積立は目安"].filter(Boolean);
    return { ...base, title: `総資産${why.length ? `（${why.join("・")}）` : ""}`, value: yen(a.value, "JPY"),
      rows: [{ label: `${a.date && a.date !== date ? md(a.date) : "今日"}${FLAG[a.dayOnly] || ""}`, main: yen(a.day, "JPY", true), pct: fmtDayPct(a.dayPct), color: signColor(a.day) }, { label: "含み損益", main: yen(a.pnl, "JPY", true), pct: fmtPct(a.pct), color: signColor(a.pnl) }],
      time: a.jst ? clock(a.jst, date) : a.date ? md(a.date) : "" };
  }
  if (!held || !list.length) return { ...base, value: held ? "取得できません" : "保有の記録なし", rows: [], time: "" };
  const cost = sum(list, "base"), pnl = sum(list, "pnl"), dPnl = sum(days, "pnl"), dBase = sum(days, "base");
  const last = days.reduce((a, d) => ({ date: d.date > a.date ? d.date : a.date, jst: d.jst > a.jst ? d.jst : a.jst }), { date: "", jst: "" });
  const day = last.date === date ? "今日" : last.date ? md(last.date) : "今日";
  return {
    ...base,
    value: yen(sum(list, "value"), cur),
    rows: [
      ...(days.length ? [{ label: `${day}${stale.length && days.length === 1 ? FLAG[days[0].currency] || "" : ""}`, main: yen(dPnl, cur, true), pct: fmtDayPct(dBase ? (dPnl / dBase) * 100 : 0), color: signColor(dPnl) }] : []),
      { label: "含み損益", main: yen(pnl, cur, true), pct: fmtPct(cost ? (pnl / cost) * 100 : 0), color: signColor(pnl) },
    ],
    time: last.jst ? clock(last.jst, date) : "", // いちばん新しい株価の時刻(日本時間)
  };
}

/* 配置(2026-12末・オーナー要望「時刻は背景に重ならない左上へ」)。lines=左側に上から並べるもの。貼ってあるコードは並べるだけなので、ここを変えれば貼り直さずに配置も変わる
   1行={cells:[{t, size, color, bold?, width?, time?}], space?} / 余白={gap: 点数 | null(のびる余白)}。time=通信できず前回の内容を出すとき、コードが「⚠️ 前回」を付ける所
   title/time は、lines を知らない前のコード用(右上の時刻をやめて「総資産　遅延 09:50」にまとめる) */
const INK = "#f2f4ff", SUB = "#a3abcf";
export function widgetLayout(d) {
  const at = d.time ? `遅延 ${d.time}` : "", big = (t) => ({ cells: [{ t, size: 27, bold: true, color: INK }] });
  const lines = [
    ...(at ? [{ cells: [{ t: at, size: 10, color: SUB, time: true }] }, { gap: 5 }] : []),
    { cells: [{ t: d.title, size: 11, color: SUB }] }, big(d.value), { gap: null },
    ...d.rows.flatMap((r) => [{ space: 5, cells: [{ t: r.label, size: 12, color: SUB, width: 56 }, { t: r.main, size: 13, bold: true, color: r.color }, { t: r.pct, size: 11, color: r.color }] }, { gap: 2 }]),
    { gap: null }, { space: 9, cells: d.notices.map((n) => ({ t: n.text, size: 11, color: n.color })) },
  ];
  return { ...d, title: at ? `${d.title}　${at}` : d.title, time: "", lines };
}
