/* 🏦 借入の管理(カードローンなど)  2026-12末・オーナー要望
   ⚠ 株・積立とは混ぜない(オーナー指定): 総資産・損益・グラフ・図鑑・今日タブ・ウィジェットのどれにも入れない。分析の「借入」だけに出す
   保存 kabu-loans-v1 = { loans: [{ id, name, rate(年%), pay(毎月の返済額), day(返済日1〜31。31=月末), bal, date, events:[…], shift("next"=銀行の休みなら次の営業日・既定 / "none"=休みでもその日), slide(残高で返済額が変わる契約の表。SLIDES) }] }
     bal / date … 記録を始めた日の残高。ここから先の毎月の返済は保存せず、設定から計算する(積立の毎月の設定と同じ考え方)
     events … { id, date, kind, amount?, rate?, pay?, day? }
       borrow=追加で借りた(返済額も変わったら pay を添える) / prepay=繰り上げ返済 / full=一括返済(残高0に) / fix=明細に合わせた残高 / terms=条件の変更(rate・pay・day) / once=次の返済の1回だけ金額が違う
   利息 = 残高×年率×日数÷365(日割り・円未満切り捨て)。返済は 利息→元金 の順に入れる。実際の請求とは少しずれるので「残高を合わせる」で直す
   方針: 事実と計算だけ。借りる・返すことを勧める言葉は書かない */
import { uid } from "./util.js";
import { nextBankDay } from "./holidays.js";

export const LOANS_KEY = "kabu-loans-v1";
export const KINDS = { borrow: "追加で借りた", prepay: "繰り上げ返済", full: "一括返済", fix: "残高を合わせた", terms: "条件の変更", once: "次の1回だけ金額が違う" };
/* 残高で毎月の返済額が決まる表。of(前の日の残高)→返済額。利息のほうが多い月は、利息のぶんを払う */
export const SLIDES = { "paypay-yutori": { label: "PayPay銀行 ゆとりコースの表", of: (b) => (b <= 3e4 ? 1000 : b <= 1e5 ? 2000 : b <= 2e5 ? 3500 : 3500 + Math.ceil((b - 2e5) / 1e5) * 1500) } };
const DAY = 864e5, num = (v) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : 0; };
const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || "");
export function normLoans(d) {
  const loans = ((d && d.loans) || []).filter((l) => l && l.id && isDate(l.date)).map((l) => ({ ...l, name: String(l.name || "借入"), rate: num(l.rate), pay: num(l.pay), day: Math.min(31, Math.max(1, Math.round(num(l.day)) || 1)), bal: num(l.bal), shift: l.shift === "none" ? "none" : "next", slide: SLIDES[l.slide] ? l.slide : "",
    events: (l.events || []).filter((e) => e && e.id && KINDS[e.kind] && isDate(e.date)).sort((a, b) => a.date.localeCompare(b.date)) }));
  return { loans };
}
export const hasLoans = (d) => !!d && Array.isArray(d.loans) && d.loans.length > 0;
export const newLoan = (x) => ({ id: uid(), events: [], ...x });

/* その月の返済日(31日の無い月は月末) */
const payDate = (y, m, day) => { const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); return new Date(Date.UTC(y, m, Math.min(day, last))).toISOString().slice(0, 10); };
const nextPay = (after, day) => { const [y, m] = after.split("-").map(Number); let d = payDate(y, m - 1, day); if (d <= after) d = payDate(y, m, day); return d; };

/* はじめの残高から until まで、日付順にたどる。steps: [{date, kind, amount, interest, principal, bal}] kind は KINDS か "pay"(毎月の返済)
   more = { extra, from } … from より後の毎月の返済に extra 円を足した試算 */
export function runLoan(loan, until, more = null, maxPays = 1200) {
  let { bal, rate, pay, day, slide } = loan, last = loan.date, lastDue = loan.date, paidOnce = false, owed = 0, interest = 0, paid = 0, n = 0, stuck = false, once = 0;
  const steps = [{ date: loan.date, kind: "start", bal }], ev = loan.events.filter((e) => e.date >= loan.date), far = until > "2100";
  const accrue = (d) => { owed += (bal * rate / 100 / 365) * Math.max(0, Math.round((Date.parse(d) - Date.parse(last)) / DAY)); last = d; };
  const take = (amount) => { // 利息→元金の順に入れる
    const i = Math.min(Math.floor(owed), amount), p = Math.min(amount - i, bal);
    owed -= i; bal -= p; interest += i; paid += i + p;
    return { amount: i + p, interest: i, principal: p };
  };
  const payNow = () => (slide && SLIDES[slide] ? SLIDES[slide].of(bal) : pay);
  // 次の返済日。plan=契約の日(毎月の数え方はこちら) / real=銀行の休みを避けた実際の日。返済日を変えた月に2回返済にならないよう、同じ月なら翌月へ
  const due = () => { if (!(bal > 0 && payNow() > 0) || n >= maxPays) return null; let d = nextPay(lastDue, day); if (paidOnce && d.slice(0, 7) === lastDue.slice(0, 7)) d = nextPay(d, day); return { plan: d, real: loan.shift === "none" ? d : nextBankDay(d) }; };
  for (;;) {
    const q = due(), e = ev[0], useEv = e && (!q || (e.kind === "fix" ? e.date < q.real : e.date <= q.real)), d = useEv ? e.date : q && q.real; // 残高合わせは、同じ日の返済のあと
    if (!d || d > until) break;
    accrue(d);
    if (!useEv) {
      const before = bal, base = once || (slide ? Math.max(payNow(), Math.floor(owed)) : pay), t = take(Math.min(base + (more && d > more.from ? more.extra : 0), bal + Math.floor(owed)));
      n++; once = 0; lastDue = q.plan; paidOnce = true; steps.push({ date: d, kind: "pay", ...t, bal });
      if (bal >= before && !ev.length) { stuck = true; if (far) break; }
      if (bal <= 0) owed = 0;
      continue;
    }
    ev.shift(); let t = {}; const was = bal;
    if (e.kind === "borrow") { bal += num(e.amount); t = { amount: num(e.amount) }; if (num(e.pay)) { pay = num(e.pay); slide = ""; } }
    else if (e.kind === "prepay") t = take(Math.min(num(e.amount), bal + Math.floor(owed)));
    else if (e.kind === "full") t = take(bal + Math.floor(owed));
    else if (e.kind === "fix") { t = { amount: num(e.amount) }; bal = num(e.amount); owed = 0; }
    else if (e.kind === "once") { once = num(e.amount); t = { amount: once }; }
    else { if (e.rate !== undefined && e.rate !== "") rate = num(e.rate); if (num(e.pay)) { pay = num(e.pay); slide = ""; } if (num(e.day)) day = num(e.day); }
    if (bal <= 0) owed = 0; else if (was <= 0) { lastDue = d; paidOnce = false; } // 返し終わったあとに、また借りた
    steps.push({ date: d, kind: e.kind, id: e.id, ...t, bal });
  }
  if (!far) accrue(until);
  const q = due();
  return { bal, rate, pay: payNow(), day, slide, interest, paid, accrued: Math.floor(owed), steps, stuck, next: q ? q.real : null };
}

/* 1件のいまの状態と、いまの条件のまま続けたときの予定 */
export function loanState(loan, today) {
  const now = runLoan(loan, today < loan.date ? loan.date : today);
  const out = { loan, ...now, done: now.bal <= 0 };
  if (out.done) { const z = [...now.steps].reverse().find((s) => s.kind !== "terms"); return { ...out, doneAt: z ? z.date : today, plan: [], end: null, left: 0, leftInterest: 0 }; }
  const all = runLoan(loan, "2999-12-31"), plan = all.steps.filter((s) => s.date > today), pays = plan.filter((s) => s.kind === "pay");
  const ok = all.bal <= 0 && !all.stuck && pays.length > 0;
  return { ...out, plan: ok ? plan : [], end: ok ? pays[pays.length - 1].date : null, left: pays.length, leftInterest: ok ? all.interest - now.interest : null, nextPay: pays[0] || null };
}

/* 全部のまとめ */
export function loansSummary(data, today) {
  const items = normLoans(data).loans.map((l) => loanState(l, today)), open = items.filter((x) => !x.done), sum = (l, k) => l.reduce((a, x) => a + (x[k] || 0), 0);
  const next = open.map((x) => x.next).filter(Boolean).sort()[0] || null;
  return { items, open, bal: sum(open, "bal"), pay: sum(open, "pay"), leftInterest: open.every((x) => x.end) ? sum(open, "leftInterest") : null,
    avgRate: sum(open, "bal") > 0 ? open.reduce((a, x) => a + x.bal * x.rate, 0) / sum(open, "bal") : 0, interest: sum(items, "interest"), next, nextNames: open.filter((x) => x.next === next).map((x) => x.loan.name),
    end: open.length && open.every((x) => x.end) ? open.map((x) => x.end).sort().pop() : null };
}

const balOn = (x, d) => { if (d < x.loan.date) return 0; let b = 0; for (const s of [...x.steps, ...x.plan]) { if (s.date > d) break; b = s.bal; } return b; };
/* 残高の推移(借入ごと)。from〜to のあいだで動いた日と、今日・両はし。bals は items と同じ並び。今日より後は いまの条件のまま続けたときの予定 */
export function balanceLine(sum, today, from = "", to = "9999") {
  const items = sum.items; if (!items.length) return [];
  const all = new Set([today]); items.forEach((x) => [...x.steps, ...x.plan].forEach((s) => all.add(s.date)));
  let days = [...all].sort(); const lo = from > days[0] ? from : days[0], hi = to < days[days.length - 1] ? to : days[days.length - 1];
  days = [...new Set([lo, ...days.filter((d) => d >= lo && d <= hi), hi])].sort();
  return days.map((date) => { const bals = items.map((x) => balOn(x, date)); return { date, bals, bal: bals.reduce((a, v) => a + v, 0), future: date > today }; });
}

/* 選んだ日までの利息の合計。今日より後の日=今日のあとから その日までに払う予定 / 今日まで=記録を始めてから その日までに払ったぶん */
export const interestTo = (sum, today, to) => sum.items.reduce((a, x) => a + (to > today ? x.plan : x.steps).reduce((q, s) => q + (s.date <= to ? s.interest || 0 : 0), 0), 0);

/* 返したお金の中身(元金・利息)。by="month"|"year"。[{key, principal, interest, future}] 期間のあいだが空いた月・年も0で埋める */
export function payBars(sum, today, by) {
  const n = by === "year" ? 4 : 7, m = {};
  sum.items.forEach((x) => [...x.steps, ...x.plan].forEach((s) => { if (s.principal === undefined) return; const o = (m[s.date.slice(0, n)] ||= { principal: 0, interest: 0 }); o.principal += s.principal; o.interest += s.interest; }));
  const keys = Object.keys(m).sort(); if (!keys.length) return [];
  const out = [], now = today.slice(0, n), next = (k) => (by === "year" ? String(+k + 1) : k.slice(5) === "12" ? `${+k.slice(0, 4) + 1}-01` : `${k.slice(0, 5)}${String(+k.slice(5) + 1).padStart(2, "0")}`);
  for (let k = keys[0]; k <= keys[keys.length - 1]; k = next(k)) out.push({ key: k, ...(m[k] || { principal: 0, interest: 0 }), future: k > now, now: k === now });
  return out;
}

/* 返し方を変えたときの試算。how="month"(毎月 amount 円多く返す) / "once"(今日 amount 円をまとめて返す)。いまのままとの差だけを返す(勧めない) */
export function whatIf(loan, today, how, amount) {
  const a = loanState(loan, today); if (a.done || !a.end || !(amount > 0)) return null;
  const alt = how === "once" ? { ...loan, events: [...loan.events, { id: "try", date: today, kind: "prepay", amount }] } : loan, all = runLoan(alt, "2999-12-31", how === "month" ? { extra: amount, from: today } : null);
  const plan = all.steps.filter((s) => s.date > today && s.kind === "pay"), end = plan.length ? plan[plan.length - 1].date : today, leftInterest = all.interest - a.interest;
  return { end, left: plan.length, leftInterest, saved: a.leftInterest - leftInterest, fewer: a.left - plan.length, before: a };
}
