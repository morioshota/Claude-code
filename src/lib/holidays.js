/* 銀行の休み(土日・祝日・12/31〜1/3)と、休みなら次の営業日へ。祝日は今の法律の決まりから計算する(2022年以降用。特別な年の移動は入れない) */
const DAY = 864e5, iso = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10), cache = {};
const nthMon = (y, m, n) => iso(y, m, 1 + ((8 - new Date(Date.UTC(y, m - 1, 1)).getUTCDay()) % 7) + (n - 1) * 7);
const dow = (d) => new Date(Date.parse(d)).getUTCDay(), add = (d, n) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);
export function holidaysOf(y) {
  if (cache[y]) return cache[y];
  const eq = (base) => Math.floor(base + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4)); // 春分・秋分(1980〜2099年)
  const s = new Set([iso(y, 1, 1), nthMon(y, 1, 2), iso(y, 2, 11), iso(y, 2, 23), iso(y, 3, eq(20.8431)), iso(y, 4, 29), iso(y, 5, 3), iso(y, 5, 4), iso(y, 5, 5), nthMon(y, 7, 3), iso(y, 8, 11), nthMon(y, 9, 3), iso(y, 9, eq(23.2488)), nthMon(y, 10, 2), iso(y, 11, 3), iso(y, 11, 23)]);
  const base = [...s].sort();
  base.forEach((d) => { const t = add(d, 2); if (s.has(t) && !s.has(add(d, 1)) && dow(add(d, 1)) !== 0) s.add(add(d, 1)); }); // 祝日にはさまれた日
  base.forEach((d) => { if (dow(d) === 0) { let t = add(d, 1); while (s.has(t)) t = add(t, 1); s.add(t); } }); // 振替休日
  return (cache[y] = s);
}
export const isBankHoliday = (d) => { const w = dow(d), md = d.slice(5); return w === 0 || w === 6 || md === "12-31" || (md >= "01-01" && md <= "01-03") || holidaysOf(+d.slice(0, 4)).has(d); };
export const nextBankDay = (d) => { while (isBankHoliday(d)) d = add(d, 1); return d; };
