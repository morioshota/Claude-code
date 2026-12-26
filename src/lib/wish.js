/* 🎯 今日のおねがい(2026-12・オーナー承認): 図鑑の子が、1日1つだけ研究のおねがいをする。
   かなえるとスタンプが1つ(1日1つ・activity.stamps に日付で保存。同期もされる)。
   ⚠ 中身は「調べる・書く・点検する」だけ。株価・含み損益は見ない。売買をうながす言葉は書かない(CLAUDE.md)。
   ⚠ できなくても何も減らない(連続が切れた等の言い方もしない) */
import { today, daysSince, hashStr } from "./util.js";
import { nextEarningsOf } from "./earnings.js";

const KEY = "kabu-wish";
const active = (stocks) => stocks.filter((s) => s.status !== "sold");
const until = (d, now) => Math.round((Date.parse(d) - Date.parse(now)) / 864e5);

/* その日の候補。上から順に、当てはまる最初の種類を使う(同じ種類に何匹もいれば日付でえらぶ) */
export function pickWish(stocks, now = today()) {
  const list = active(stocks);
  if (!list.length) return null;
  const near = list.filter((s) => { const e = nextEarningsOf(s, now); return e && until(e.date, now) <= 7 && s.lastResearch !== now; });
  const check = list.filter((s) => (s.triggers || []).length > 0 && (daysSince(s.lastTriggerCheck) === null || daysSince(s.lastTriggerCheck) >= 30));
  const quiet = list.filter((s) => s.lastResearch && daysSince(s.lastResearch) > 30);
  const noTrig = list.filter((s) => s.status === "hold" && !(s.triggers || []).length);
  const rest = list.filter((s) => s.lastResearch !== now);
  const kinds = [["earnings", near], ["check", check], ["quiet", quiet], ["trigger", noTrig]].filter(([, l]) => l.length);
  const h = hashStr(now + ":wish");
  // 決算が近い子がいればまずその子。あとは日替わり
  const [kind, l] = near.length ? ["earnings", near] : kinds.length ? kinds[h % kinds.length] : ["memo", rest.length ? rest : list];
  return { date: now, kind, id: l[(h >>> 5) % l.length].id };
}

/* 今日のおねがい(端末に覚えておき、その日のうちは変えない。銘柄が消えたら選び直す) */
export function wishOfToday(stocks, now = today()) {
  try {
    const w = JSON.parse(localStorage.getItem(KEY) || "null");
    if (w && w.date === now && active(stocks).some((s) => s.id === w.id)) return w;
  } catch (e) { /* 読めなければ選び直す */ }
  const w = pickWish(stocks, now);
  try { if (w) localStorage.setItem(KEY, JSON.stringify(w)); } catch (e) { /* 表示だけ */ }
  return w;
}

export function wishText(w, stock, now = today()) {
  if (!w || !stock) return "";
  const e = w.kind === "earnings" ? nextEarningsOf(stock, now) : null;
  return {
    earnings: e ? `決算が近いよ（${+e.date.slice(5, 7)}/${+e.date.slice(8, 10)}）。前のメモを読んで、確かめたいことを1行書いて！` : "確かめたいことを1行書いて！",
    check: "にげるタイミングの前提、いまも変わりないか点検して！",
    quiet: "さいきん会ってないね。ようすを見にきて、ひとことメモを残して！",
    trigger: "「にげるタイミング（前提が崩れる条件）」を1つ決めておいて！",
    memo: "今日の気づきを、ひとことメモに書いて！",
  }[w.kind];
}

/* かなったか: 行動そのもの(今日の記録・点検・条件の登録)で決まる */
export function wishDone(w, stock) {
  if (!w || !stock) return false;
  if (w.kind === "check") return stock.lastTriggerCheck === w.date;
  if (w.kind === "trigger") return (stock.triggers || []).length > 0;
  return stock.lastResearch === w.date;
}

/* 🎂 であって○年(登録日。無ければ残っているいちばん古いメモの日) */
export function anniversaries(stocks, now = today()) {
  return active(stocks).map((s) => {
    const met = s.createdAt || [...(s.logs || []).map((l) => l.date)].filter(Boolean).sort()[0];
    const y = met ? +now.slice(0, 4) - +met.slice(0, 4) : 0;
    return y > 0 && met.slice(5) === now.slice(5) ? { stock: s, years: y } : null;
  }).filter(Boolean);
}
