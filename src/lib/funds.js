/* 🌳 積立(投資信託)  2026-12末・オーナー要望
   個別銘柄(調べて育てる)とは別に、積立(続けて見守る)を持つ。保存は1つのキー kabu-funds-v1:
     { tx:[{id,date,fund,kind:"buy"|"sell"|"set",units,amount,avg?,cash?,how:"tsumitate"|"spot"|"rebalance",src:"csv"|"hand"}],
       plans:[{id,fund,amount,day,from:"YYYY-MM",to:"YYYY-MM"|""}], names:{fund:名前}, csvUntil:"YYYY-MM-DD" }
   - fund: m253425(三菱UFJ) / r100033(楽天) = 基準価額を自動で取れるもの。x:名前 = 取れないもの(取引の値段で見積もる)
   - 基準価額は1万口あたり。units は口数
   - kind "set" = いまの口数・平均取得価額に合わせる(手で始めるとき・ずれを直すとき)
   - 毎月の積立は保存せず、plans から毎回計算する(estimateTx)。CSVを読みこむと、その期間は実際の取引に置き換わる
   用語: 「入れたお金」= 買った金額 − 売った金額(リバランスでは増えない)。「取得額」= 持っているぶんを買った金額(移動平均)
   方針(CLAUDE.md): 事実と、自分で決めた積立の計算だけ。将来の予測・売買の推奨はしない。＋/−は空色/薄紫 */
import { hashStr } from "./util.js";

export const FUNDS_KEY = "kabu-funds-v1";
export const emptyFunds = () => ({ tx: [], plans: [], names: {}, csvUntil: "" });
export const hasFunds = (f) => !!f && ((f.tx || []).length > 0 || (f.plans || []).length > 0);
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/* 並びをいつも同じにする(同期で「並びだけ違う」を変更とみなさないため)。同じ日は 売る→買う→合わせる の順 */
const K = { sell: 0, buy: 1, set: 2 };
export const normFunds = (f) => {
  const g = { ...emptyFunds(), ...(f || {}) };
  return {
    tx: [...(g.tx || [])].sort((a, b) => cmp(a.date, b.date) || K[a.kind] - K[b.kind] || cmp(a.id, b.id)),
    plans: [...(g.plans || [])].sort((a, b) => cmp(a.from, b.from) || cmp(a.id, b.id)),
    names: Object.fromEntries(Object.entries(g.names || {}).sort((a, b) => cmp(a[0], b[0]))), csvUntil: g.csvUntil || "",
  };
};

/* ---------- 楽天証券の取引履歴CSV(投資信託) ---------- */
export const nfkc = (s) => String(s || "").normalize("NFKC").replace(/\s+/g, " ").trim();
export const nameKey = (s) => nfkc(s).toLowerCase().replace(/[\s・･\-‐–—―ー()（）[\]「」『』<>〈〉,.、。/&＆]/g, "");
export function parseCsv(text) {
  const rows = []; let row = [], cur = "", q = false;
  const s = String(text).replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && s[i + 1] === "\n") i++; row.push(cur); cur = ""; if (row.some((x) => x.trim())) rows.push(row); row = []; }
    else cur += c;
  }
  row.push(cur); if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}
/* 楽天のCSVは Shift_JIS。UTF-8 で保存し直したものも読めるように、まず UTF-8 で試す */
export const decodeCsv = (buf) => { try { return new TextDecoder("utf-8", { fatal: true }).decode(buf); } catch (e) { return new TextDecoder("shift_jis").decode(buf); } };
const num = (s) => { const m = /-?[\d,]+(\.\d+)?/.exec(nfkc(s)); return m ? Number(m[0].replace(/,/g, "")) : NaN; };
const day = (s) => { const m = /(\d{4})[/\-.年](\d{1,2})[/\-.月](\d{1,2})/.exec(nfkc(s)); return m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : ""; };
const COLS = { date: /^約定日/, name: /ファンド名|銘柄名|^銘柄$/, kind: /^(取引|売買)(区分|種別)?$/, how: /買付方法|買付区分|注文方法/, units: /数量|口数/, price: /単価|基準価額/, amount: /受渡金額|受付金額|約定金額/ };

/* → { rows:[{date,name,kind,how,units,amount}], skipped:{理由:件数} }。読めない形なら Error(画面にそのまま出す) */
export function readFundCsv(text) {
  const all = parseCsv(text);
  const at = all.findIndex((r) => { const h = r.map(nfkc); return h.some((x) => COLS.date.test(x)) && h.some((x) => COLS.name.test(x)); });
  if (at < 0) throw new Error("約定日・ファンド名の見出しが見つかりません。楽天証券の「取引履歴」→「投資信託」のCSVか確かめてください");
  const head = all[at].map(nfkc), col = {};
  Object.entries(COLS).forEach(([k, re]) => { col[k] = head.findIndex((x) => re.test(x)); });
  // 受渡金額と受付金額の両方があるときは、円の受渡金額を使う
  const yen = head.findIndex((x) => /受渡金額/.test(x)); if (yen >= 0) col.amount = yen;
  const lack = Object.entries({ kind: "取引", units: "数量", price: "単価" }).filter(([k]) => col[k] < 0).map(([, l]) => l);
  if (lack.length) throw new Error(`「${lack.join("」「")}」の列が見つかりません。投資信託の取引履歴のCSVか確かめてください（見出し：${head.join("／").slice(0, 160)}）`);
  const rows = [], skipped = {};
  const skip = (why) => { skipped[why] = (skipped[why] || 0) + 1; };
  all.slice(at + 1).forEach((r) => {
    const date = day(r[col.date]), name = nfkc(r[col.name]), kindS = nfkc(r[col.kind]), how = nfkc(col.how >= 0 ? r[col.how] : "");
    if (!date || !name) return skip("日付やファンド名の無い行");
    const kind = /解約|売却|償還|^売/.test(kindS) ? "sell" : /買|積立|再投資/.test(kindS) ? "buy" : "";
    if (!kind) return skip(`「${kindS || "空欄"}」の行`);
    const units = num(r[col.units]), price = num(r[col.price]), said = col.amount >= 0 ? nfkc(r[col.amount]) : "";
    if (!(units > 0) || !(price > 0)) return skip("口数や単価の無い行");
    // 金額: 「33,333(500)」のようにポイントが付くことがある。口数×単価に近いほうを採る(どちらも遠ければ口数×単価)
    const calc = (units * price) / 10000, nums = (said.match(/[\d,]+/g) || []).map((x) => Number(x.replace(/,/g, ""))).filter((x) => x > 0);
    const cand = [nums[0], (nums[0] || 0) + (nums[1] || 0)].filter((x) => x > 0 && Math.abs(x - calc) <= Math.max(20, calc * 0.005));
    const amount = cand.length ? cand.reduce((a, b) => (Math.abs(a - calc) <= Math.abs(b - calc) ? a : b)) : Math.round(calc);
    rows.push({ date, name, kind, how: /積立|つみたて/.test(how + kindS) ? "tsumitate" : "spot", units, amount });
  });
  if (!rows.length) throw new Error("取引の行がありませんでした");
  return { rows, skipped };
}

const ym = (d) => d.slice(0, 7);
export const addMonth = (m, n) => { const t = Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1 + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`; };

/* 読みこんだ行を今の記録に合わせる。idOf(名前)=fund の id。同じCSVを何度読んでも増えない(id を中身から作る)
   → { next, added, dropped(CSVの期間に重なる手入力), planNotes:[..] } */
export function importRows(state, rows, idOf) {
  const cur = normFunds(state), seen = {}, names = { ...cur.names };
  const tx = rows.map((r) => {
    const fund = idOf(r.name) || `x:${r.name}`; if (!names[fund]) names[fund] = r.name;
    const key = `${r.date}|${nameKey(r.name)}|${r.kind}|${r.units}|${r.amount}`; seen[key] = (seen[key] || 0) + 1;
    return { id: `c${hashStr(key).toString(36)}${hashStr(`${key}#`).toString(36)}-${seen[key]}`, date: r.date, fund, kind: r.kind, units: r.units, amount: r.amount, how: r.how, src: "csv" };
  });
  const ds = tx.map((t) => t.date).sort(), lo = ds[0], hi = ds[ds.length - 1];
  const kept = cur.tx.filter((t) => t.src === "csv" || t.date < lo || t.date > hi);
  const had = new Set(kept.map((t) => t.id)), fresh = tx.filter((t) => !had.has(t.id));
  let next = { ...cur, names, tx: [...kept, ...fresh], csvUntil: cur.csvUntil > hi ? cur.csvUntil : hi };
  const plan = hi >= cur.csvUntil ? plansFromTx(next) : { plans: next.plans, notes: [] };
  next = normFunds({ ...next, plans: plan.plans });
  return { next, added: fresh.length, dropped: cur.tx.length - kept.length, planNotes: plan.notes };
}

/* ふだんの約定日。休みの日は後ろへずれるだけなので、直近4か月の「その月のはじめの約定日」のうち、いちばん早い日 */
const usualDay = (own, m) => Math.min(...[0, -1, -2, -3].map((k) => own.filter((t) => ym(t.date) === addMonth(m, k)).map((t) => Number(t.date.slice(8))).sort((a, b) => a - b)[0]).filter(Boolean));
/* 直近の積立の取引から「毎月の設定」を作る・直す。金額が変わっていたら、前の設定を終了して新しい設定を足す */
function plansFromTx(state) {
  const tsu = state.tx.filter((t) => t.src === "csv" && t.kind === "buy" && t.how === "tsumitate");
  if (!tsu.length) return { plans: state.plans, notes: [] };
  const top = tsu.map((t) => ym(t.date)).sort().pop();
  const found = new Map();
  new Set(tsu.map((t) => t.fund)).forEach((fund) => {
    const own = tsu.filter((t) => t.fund === fund), m = own.map((t) => ym(t.date)).sort().pop();
    if (m < addMonth(top, -1)) return; // 先月も今月も買っていない = もう積み立てていない
    const last = own.filter((t) => ym(t.date) === m);
    found.set(fund, { amount: last.reduce((a, t) => a + t.amount, 0), day: usualDay(own, m), month: m });
  });
  const notes = [], plans = [];
  state.plans.forEach((p) => {
    if (p.to && p.to < top) return plans.push(p);
    const f = found.get(p.fund);
    // 口数の端数で数円ずれるので、少しの差は同じ金額とみなす
    if (f && Math.abs(f.amount - p.amount) <= Math.max(5, p.amount * 0.002)) { found.delete(p.fund); return plans.push(p); }
    if (p.from > top) return plans.push(p); // これから始まる設定はそのまま
    const own = tsu.filter((t) => t.fund === p.fund).map((t) => ym(t.date)).sort().pop();
    const to = f ? addMonth(f.month, -1) : own || top;
    if (to >= p.from) plans.push({ ...p, to });
    notes.push(f ? { fund: p.fund, was: p.amount, now: f.amount } : { fund: p.fund, was: p.amount, now: 0 });
  });
  found.forEach((f, fund) => {
    const amount = Math.abs(f.amount - Math.round(f.amount / 100) * 100) <= 5 ? Math.round(f.amount / 100) * 100 : f.amount;
    if (!notes.some((n) => n.fund === fund)) notes.push({ fund, was: 0, now: amount });
    plans.push({ id: `p${hashStr(`${fund}|${f.month}|${amount}`).toString(36)}`, fund, amount, day: f.day, from: f.month, to: "" });
  });
  return { plans, notes };
}

/* ---------- 基準価額 ---------- */
/* points: [["YYYY-MM-DD", 値段]] 古い順。d 以前でいちばん新しい値段の位置(-1=無い) */
const indexAt = (pts, d) => { let lo = 0, hi = pts.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (pts[m][0] <= d) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
export const navAt = (pts, d) => { const i = indexAt(pts || [], d); return i < 0 ? null : pts[i][1]; };
/* d 以降で最初の値段の日(積立日が休みなら次の営業日) */
export const navFrom = (pts, d) => { const i = indexAt(pts || [], d); if (i >= 0 && pts[i][0] === d) return pts[i]; return (pts || [])[i + 1] || null; };
/* 値段を取れないファンドは、自分の取引の値段をつないで見積もる */
export function pricesFor(state, px) {
  const out = {};
  new Set([...state.tx.map((t) => t.fund), ...state.plans.map((p) => p.fund)]).forEach((f) => {
    if (px[f] && px[f].length) { out[f] = px[f]; return; }
    const m = new Map(); state.tx.forEach((t) => { if (t.fund === f && t.units > 0 && (t.amount > 0 || t.avg > 0)) m.set(t.date, t.amount > 0 ? (t.amount / t.units) * 10000 : t.avg); });
    out[f] = [...m].sort((a, b) => cmp(a[0], b[0]));
  });
  return out;
}

/* 毎月の設定から、まだ記録に無い積立を計算する(目安)。CSVの最後の日・口数を合わせた日より後だけ */
export function estimateTx(state, prices, today) {
  const out = [];
  state.plans.forEach((p) => {
    const pts = prices[p.fund] || [];
    if (!pts.length || !(p.amount > 0)) return;
    const set = state.tx.filter((t) => t.fund === p.fund && t.kind === "set").map((t) => t.date).sort().pop() || "";
    const after = set > state.csvUntil ? set : state.csvUntil, end = p.to && p.to < ym(today) ? p.to : ym(today);
    for (let m = p.from; m <= end; m = addMonth(m, 1)) {
      const lastDay = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate();
      const d = `${m}-${String(Math.min(p.day, lastDay)).padStart(2, "0")}`;
      if (d > today) continue;
      let start = d;
      if (d <= after) {
        // CSVを保存したときに「注文ずみ・まだ約定していない」だったぶん: 積立日がCSVの最後の直前なのに、このファンドの取引がまだ無い → CSVの次の営業日に約定するとみなす
        const gap = (Date.parse(state.csvUntil || "2000-01-01") - Date.parse(d)) / 864e5, ago = new Date(Date.parse(d) - 5 * 864e5).toISOString().slice(0, 10);
        if (after !== state.csvUntil || gap > 6 || state.tx.some((t) => t.fund === p.fund && t.kind === "buy" && t.date >= ago)) continue;
        start = new Date(Date.parse(after) + 864e5).toISOString().slice(0, 10);
      }
      const hit = navFrom(pts, start); if (!hit || hit[0] > today) continue; // まだ値段が決まっていない
      out.push({ id: `e:${p.id}:${m}`, date: hit[0], fund: p.fund, kind: "buy", units: Math.floor((p.amount / hit[1]) * 10000), amount: p.amount, how: "tsumitate", src: "est" });
    }
  });
  return out;
}

/* ---------- 集計 ---------- */
/* 1件ずつ進める。h: {fund:{units,cost}} / flow: {in:入れたお金, realized:確定した損益} */
function step(h, flow, t) {
  const p = (h[t.fund] ||= { units: 0, cost: 0, realized: 0 });
  if (t.kind === "buy") { p.units += t.units; p.cost += t.amount; flow.in += t.amount; flow.peak = Math.max(flow.peak || 0, flow.in); return; }
  if (t.kind === "sell") {
    const u = Math.min(t.units, p.units), c = p.units > 0 ? (p.cost * u) / p.units : 0;
    if (t.units - p.units > 1) flow.short.add(t.fund); // 買った記録より多く売っている = 記録がはじめまで届いていない
    const got = t.units > 0 ? (t.amount * u) / t.units : 0; // 記録に無いぶんの売却は数えない
    p.units -= u; p.cost -= c; p.realized += got - c; flow.realized += got - c; flow.in -= got;
    if (p.units < 1) { p.units = 0; p.cost = 0; }
    return;
  }
  // set: はじめて置くぶんは「入れたお金」にも入れる(cash=実際に入れた金額が分かっていればそれ)。2回目からは口数のずれを直すだけ
  const cost = t.avg > 0 ? (t.avg * t.units) / 10000 : p.units > 0 ? (p.cost / p.units) * t.units : 0;
  if (!p.units && !p.cost) flow.in += t.cash >= 0 && t.cash !== undefined ? t.cash : cost;
  p.units = t.units; p.cost = cost; flow.peak = Math.max(flow.peak || 0, flow.in);
}
export const allTx = (state, prices, today) => normFunds({ tx: [...state.tx, ...estimateTx(state, prices, today)] }).tx.filter((t) => t.date <= today);

/* いまの状態。px={fund:points} */
export function fundSummary(stateIn, px, today) {
  const state = normFunds(stateIn), prices = pricesFor(state, px), tx = allTx(state, prices, today);
  const h = {}, flow = { in: 0, realized: 0, short: new Set() };
  tx.forEach((t) => step(h, flow, t));
  const month = ym(today), noPrice = [];
  const items = [...new Set([...Object.keys(h), ...state.plans.map((p) => p.fund)])].map((fund) => {
    const p = h[fund] || { units: 0, cost: 0, realized: 0 }, pts = prices[fund] || [], last = pts[pts.length - 1], prev = pts[pts.length - 2];
    const auto = !!(px[fund] && px[fund].length); if (p.units > 0 && !auto) noPrice.push(fund);
    const value = last ? (p.units * last[1]) / 10000 : p.cost;
    const bought = last ? tx.filter((t) => t.fund === fund && t.kind === "buy" && t.date === last[0]).reduce((a, t) => a + t.units, 0) : 0; // その日の値段で買ったぶんは、その日の増減に入らない
    const active = state.plans.filter((q) => q.fund === fund && q.from <= month && (!q.to || q.to >= month));
    return { fund, name: state.names[fund] || fund.replace(/^x:/, ""), units: p.units, cost: p.cost, value, pnl: value - p.cost, pct: p.cost > 0 ? (value / p.cost - 1) * 100 : 0, realized: p.realized, auto,
      nav: last ? last[1] : null, prevNav: auto && prev ? prev[1] : null, date: last ? last[0] : "", dayPnl: auto && prev ? ((p.units - bought) * (last[1] - prev[1])) / 10000 : 0, monthly: active.reduce((a, q) => a + q.amount, 0) };
  }).filter((x) => x.units > 0 || x.monthly > 0).sort((a, b) => b.value - a.value);
  const sum = (k) => items.reduce((a, x) => a + x[k], 0), date = items.filter((x) => x.auto).map((x) => x.date).sort().pop() || "";
  const months = new Set(tx.filter((t) => t.kind === "buy" && t.how === "tsumitate").map((t) => ym(t.date)));
  const value = sum("value");
  return { items, value, cost: sum("cost"), pnl: sum("pnl"), invested: flow.in, gain: value - flow.in, realized: flow.realized, date,
    dayPnl: items.filter((x) => x.date === date).reduce((a, x) => a + x.dayPnl, 0), months: months.size, monthsOld: [...months].filter((m) => m <= "2026-12").length, peakIn: flow.peak || 0, moves: new Set(tx.filter((t) => t.kind === "sell").map((t) => ym(t.date))).size, short: [...flow.short], noPrice, tx, since: tx.length ? tx[0].date : "" };
}

/* ある日の状態(グラフをなぞったとき)。値段も取引も、その日までのものだけで計算する */
export function fundAt(state, px, date) {
  const cut = Object.fromEntries(Object.entries(px).map(([f, pts]) => [f, pts.slice(0, indexAt(pts, date) + 1)]));
  const s = fundSummary(state, cut, date), month = {};
  s.tx.forEach((t) => { if (t.kind === "buy" && t.how === "tsumitate" && ym(t.date) === ym(date)) month[t.fund] = (month[t.fund] || 0) + t.amount; });
  return { ...s, items: s.items.filter((x) => x.units > 0).map((x) => ({ ...x, monthly: month[x.fund] || 0 })) };
}

/* 推移: [{date, value, cost, invested}]。since から(無ければ最初の取引から)。点は多くても max 個 */
export function fundHistory(stateIn, px, today, since = "", max = 260) {
  const state = normFunds(stateIn), prices = pricesFor(state, px), tx = allTx(state, prices, today);
  if (!tx.length) return [];
  const from = since > tx[0].date ? since : tx[0].date, set = new Set([from, ...tx.map((t) => t.date)]);
  Object.values(prices).forEach((pts) => pts.forEach(([d]) => set.add(d)));
  let dates = [...set].filter((d) => d >= from && d <= today).sort();
  const every = Math.ceil(dates.length / max); if (every > 1) dates = dates.filter((_, i) => i % every === 0 || i === dates.length - 1);
  const h = {}, flow = { in: 0, realized: 0, short: new Set() }; let k = 0;
  return dates.map((date) => {
    while (k < tx.length && tx[k].date <= date) step(h, flow, tx[k++]);
    let value = 0, cost = 0;
    Object.entries(h).forEach(([f, p]) => { cost += p.cost; if (p.units > 0) { const n = navAt(prices[f], date); value += n ? (p.units * n) / 10000 : p.cost; } });
    return { date, value, cost, invested: flow.in };
  });
}

/* 評価額がいちばん高かった日(🌳大樹の育ちに使う)。毎日の基準価額から数え直すので、保存しない。atPeak=いまがその最高(同じ値も含む) */
export function peakOf(state, px, today) {
  const l = fundHistory(state, px, today, "", Infinity), last = l[l.length - 1]; if (!last || !(last.value > 0)) return { peakValue: 0, peakDate: "", atPeak: false };
  const best = l.reduce((a, p) => (p.value > a.value + 0.5 ? p : a), l[0]);
  return { peakValue: best.value, peakDate: best.date, atPeak: last.value >= best.value - 0.5 };
}

/* ---------- 手の記録 ---------- */
const hid = () => `h${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const addTx = (state, list, names = {}) => normFunds({ ...state, names: { ...(state.names || {}), ...names }, tx: [...(state.tx || []), ...list.map((t) => ({ id: hid(), src: "hand", ...t }))] });
export const removeTx = (state, id) => normFunds({ ...state, tx: state.tx.filter((t) => t.id !== id) });
/* リバランス: 売って、同じ日に別のファンドを買う。口数は、その日の基準価額からの目安 */
export function rebalanceTx({ date, sell, buy, amount }, prices) {
  const u = (f) => { const n = navFrom(prices[f] || [], date) || [date, navAt(prices[f] || [], date)]; return n[1] ? Math.round((amount / n[1]) * 10000) : 0; };
  return [{ date, fund: sell, kind: "sell", units: u(sell), amount, how: "rebalance" }, { date, fund: buy, kind: "buy", units: u(buy), amount, how: "rebalance" }];
}
export const addPlan = (state, plan, names = {}) => normFunds({ ...state, names: { ...(state.names || {}), ...names }, plans: [...(state.plans || []), { id: hid(), to: "", ...plan }] });
/* 積立額の変更: from の月から新しい金額。前の設定はその前の月で終了(同じ月から始まっていた設定は、金額だけ直す) */
// day を渡すと積立日も変える(金額が同じでもよい)
export const changePlan = (state, id, amount, from, day0) => {
  const p = state.plans.find((x) => x.id === id); if (!p) return state;
  const day = day0 || p.day;
  if (from <= p.from) return normFunds({ ...state, plans: state.plans.map((x) => (x.id === id ? { ...x, amount, day } : x)) });
  return normFunds({ ...state, plans: [...state.plans.map((x) => (x.id === id ? { ...x, to: addMonth(from, -1) } : x)), { ...p, id: hid(), amount, day, from, to: "" }] });
};
export const endPlan = (state, id, to) => normFunds({ ...state, plans: state.plans.flatMap((p) => (p.id !== id ? [p] : to < p.from ? [] : [{ ...p, to }])) });

/* ---------- 何に投資しているか(名前から大まかに分ける) ---------- */
export const REGIONS = { jp: ["日本株", "#f472b6"], us: ["米国株", "#38bdf8"], world: ["全世界", "#a78bfa"], dev: ["先進国", "#34d399"], em: ["新興国", "#fb923c"], bond: ["債券", "#94a3b8"], reit: ["リート", "#facc15"], other: ["その他", "#cbd5e1"] };
export const regionOfName = (n) => {
  const s = nfkc(n).toLowerCase();
  if (/バランス|ゴールド|金価格|純金|コモディティ/.test(s)) return "other";
  if (/リート|reit/.test(s)) return "reit"; if (/債券|国債|社債|bond/.test(s)) return "bond";
  if (/全世界|オール・?カントリー|オルカン|acwi|\bvt\b/.test(s)) return "world"; if (/新興国|エマージング|インド|中国|ベトナム/.test(s)) return "em";
  if (/米国|全米|s&p|nasdaq|ナスダック|ダウ|sox|fang|\bv[ot][oi]\b/.test(s)) return "us"; if (/先進国|除く日本|kokusai/.test(s)) return "dev";
  if (/国内|日本|topix|トピックス|日経|jpx/.test(s)) return "jp"; return "other";
};
/* 個別銘柄: ETF(バスケット)は名前から。それ以外は、東証=日本株・ティッカー=米国株 */
export const regionOfStock = (s) => { const base = /^[0-9]/.test(String(s.code)) ? "jp" : "us"; if (s.type !== "basket") return base; const r = regionOfName(s.name); return r === "other" ? base : r; };
