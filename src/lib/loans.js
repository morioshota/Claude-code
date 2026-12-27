/* 🏦 借入の管理(カードローンなど)  2026-12末・オーナー要望
   ⚠ 株・積立とは混ぜない(オーナー指定): 総資産・損益・グラフ・図鑑・今日タブ・ウィジェットのどれにも入れない。分析の「借入」だけに出す
   保存 kabu-loans-v1 = { loans: [{ id, name, rate(年%), pay(毎月の返済額), day(返済日1〜31。31=月末), bal, date, events:[…], memo }] }
     bal / date … 記録を始めた日の残高。ここから先の毎月の返済は保存せず、設定から計算する(積立の毎月の設定と同じ考え方)
     events … { id, date, kind, amount?, rate?, pay?, day? }
       borrow=追加で借りた(返済額も変わったら pay を添える) / prepay=繰り上げ返済 / full=一括返済(残高0に) / fix=明細に合わせた残高 / terms=条件の変更(rate・pay・day)
   利息 = 残高×年率×日数÷365(日割り・円未満切り捨て)。返済は 利息→元金 の順に入れる。実際の請求とは少しずれるので「残高を合わせる」で直す
   方針: 事実と計算だけ。借りる・返すことを勧める言葉は書かない */
import { uid } from "./util.js";

export const LOANS_KEY = "kabu-loans-v1";
export const KINDS = { borrow: "追加で借りた", prepay: "繰り上げ返済", full: "一括返済", fix: "残高を合わせた", terms: "条件の変更" };
const DAY = 864e5, num = (v) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : 0; };
const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || "");
export function normLoans(d) {
  const loans = ((d && d.loans) || []).filter((l) => l && l.id && isDate(l.date)).map((l) => ({ ...l, name: String(l.name || "借入"), rate: num(l.rate), pay: num(l.pay), day: Math.min(31, Math.max(1, Math.round(num(l.day)) || 1)), bal: num(l.bal),
    events: (l.events || []).filter((e) => e && e.id && KINDS[e.kind] && isDate(e.date)).sort((a, b) => a.date.localeCompare(b.date)) }));
  return { loans };
}
export const hasLoans = (d) => !!d && Array.isArray(d.loans) && d.loans.length > 0;
export const newLoan = (x) => ({ id: uid(), events: [], ...x });

/* その月の返済日(31日の無い月は月末) */
const payDate = (y, m, day) => { const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); return new Date(Date.UTC(y, m, Math.min(day, last))).toISOString().slice(0, 10); };
const nextPay = (after, day) => { const [y, m] = after.split("-").map(Number); let d = payDate(y, m - 1, day); if (d <= after) d = payDate(y, m, day); return d; };

/* はじめの残高から until まで、日付順にたどる。steps: [{date, kind, amount, interest, principal, bal}] kind は KINDS か "pay"(毎月の返済) */
export function runLoan(loan, until, maxPays = 1200) {
  let { bal, rate, pay, day } = loan, last = loan.date, lastPay = loan.date, paidOnce = false, owed = 0, interest = 0, paid = 0, n = 0, stuck = false;
  const steps = [{ date: loan.date, kind: "start", bal }], ev = loan.events.filter((e) => e.date >= loan.date), far = until > "2100";
  const accrue = (d) => { owed += (bal * rate / 100 / 365) * Math.max(0, Math.round((Date.parse(d) - Date.parse(last)) / DAY)); last = d; };
  const take = (amount) => { // 利息→元金の順に入れる
    const i = Math.min(Math.floor(owed), amount), p = Math.min(amount - i, bal);
    owed -= i; bal -= p; interest += i; paid += i + p;
    return { amount: i + p, interest: i, principal: p };
  };
  // 次の返済日。返済日を変えた月に2回返済にならないよう、同じ月なら翌月へ
  const due = () => { if (!(bal > 0 && pay > 0) || n >= maxPays) return null; const d = nextPay(lastPay, day); return paidOnce && d.slice(0, 7) === lastPay.slice(0, 7) ? nextPay(d, day) : d; };
  for (;;) {
    const q = due(), e = ev[0], useEv = e && (!q || (e.kind === "fix" ? e.date < q : e.date <= q)), d = useEv ? e.date : q; // 残高合わせは、同じ日の返済のあと
    if (!d || d > until) break;
    accrue(d);
    if (!useEv) {
      const before = bal, t = take(Math.min(pay, bal + Math.floor(owed)));
      n++; lastPay = d; paidOnce = true; steps.push({ date: d, kind: "pay", ...t, bal });
      if (bal >= before && !ev.length) { stuck = true; if (far) break; }
      if (bal <= 0) owed = 0;
      continue;
    }
    ev.shift(); let t = {}; const was = bal;
    if (e.kind === "borrow") { bal += num(e.amount); t = { amount: num(e.amount) }; if (num(e.pay)) pay = num(e.pay); }
    else if (e.kind === "prepay") t = take(Math.min(num(e.amount), bal + Math.floor(owed)));
    else if (e.kind === "full") t = take(bal + Math.floor(owed));
    else if (e.kind === "fix") { t = { amount: num(e.amount) }; bal = num(e.amount); owed = 0; }
    else { if (e.rate !== undefined && e.rate !== "") rate = num(e.rate); if (num(e.pay)) pay = num(e.pay); if (num(e.day)) day = num(e.day); }
    if (bal <= 0) owed = 0; else if (was <= 0) { lastPay = d; paidOnce = false; } // 返し終わったあとに、また借りた
    steps.push({ date: d, kind: e.kind, id: e.id, ...t, bal });
  }
  if (!far) accrue(until);
  return { bal, rate, pay, day, interest, paid, accrued: Math.floor(owed), steps, stuck, next: due() };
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
  const thisMonth = open.flatMap((x) => (x.nextPay ? [x.nextPay.amount] : []));
  return { items, open, bal: sum(open, "bal"), pay: thisMonth.reduce((a, v) => a + v, 0), interest: sum(items, "interest"), next, nextNames: open.filter((x) => x.next === next).map((x) => x.loan.name),
    end: open.length && open.every((x) => x.end) ? open.map((x) => x.end).sort().pop() : null };
}

/* 残高の合計の推移(月ごと)。past=今日まで / 予定=今日より後(いまの条件のまま) */
export function balanceLine(sum, today) {
  const items = sum.items; if (!items.length) return [];
  const days = new Set([today]); items.forEach((x) => { x.steps.forEach((s) => days.add(s.date)); x.plan.forEach((s) => days.add(s.date)); });
  const at = (x, d) => { if (d < x.loan.date) return 0; let b = 0; for (const s of [...x.steps, ...x.plan]) { if (s.date > d) break; b = s.bal; } return b; };
  return [...days].sort().map((date) => ({ date, bal: items.reduce((a, x) => a + at(x, date), 0), future: date > today }));
}
