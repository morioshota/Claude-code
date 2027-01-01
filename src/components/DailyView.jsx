/* 📅 きょう(その日の損益)  2026-09末・オーナー要望
   保有銘柄ごとの「前の取引日の終値 → 最新値」の損益(lib/daily.js)と、保有全体のその日の損益。
   開いたとき・🔄・表示中は3分ごとに取り直す(株価は遅延データ)。
   方針(CLAUDE.md): 事実の表示のみ。＋と−は赤/緑にせず空色/薄紫(資産の推移と同じ)。矢印・評価の言葉は使わない */
import { useState, useEffect, useRef } from "react";
import { Creature, Help, Fit } from "./ui.jsx";
import { SectionFx, PAGE_FX_RANK } from "./SectionFx.jsx";
import { TYPES } from "../data/constants.js";
import { rarityOf } from "../lib/stock.js";
import { fetchHeldQuotes, holdingOf, fmtMoney, fmtPct } from "../lib/holdings.js";
import { dayPnlOf, daySummary, dayTotalJpy, staleNote, fundNote, fmtDayPct } from "../lib/daily.js";
import { useUsdJpy, useUsMoney } from "../lib/fx.js";
import { ymd } from "../lib/util.js";
import { LIT, glow, CurBtn, SmallBtn, FoldBtn, Row, signCol, MARKET, STOCKS, FUND } from "./parts.jsx";
import { totalAssets } from "../lib/assets.js";
import { quoteAtText } from "../lib/quotes.js";

// 枠の光の色(今日のタブ)。銘柄ごとの行は、その銘柄のタイプ色と研究ステージで光る
const FX_COL = "#ffd166";

const PLUS = "#7dd3fc", MINUS = "#c4b5fd";
const mono = "'DotGothic16', ui-monospace, monospace";
// 既定は％(資産の推移と同じ考え方: 金額だと保有数の多い銘柄ほど大きくなり、値動きの比較にならない=オーナー要望で統一)
const SORTS = [["pct", "今日の％が大きい順"], ["pctLo", "今日の％が小さい順"], ["pnlHi", "今日の損益額が大きい順"], ["pnlLo", "今日の損益額が小さい順"], ["no", "図鑑No.順"]];
const md = (d) => { if (!d) return ""; const [, m, dd] = d.split("-"); return `${Number(m)}/${Number(dd)}`; };
const todayStr = () => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };

export function DailyView({ stocks, onSelect, onQuotes, fund = null, onFund }) {
  const [more, setMore] = useState(false); // 円・ドルごとのくわしい表示
  const [quotes, setQuotes] = useState({});
  const [loading, setLoading] = useState(true);
  const [at, setAt] = useState(null);
  const [sort, setSort] = useState(() => { try { return localStorage.getItem("kabu-daily-sort2") || "pct"; } catch (e) { return "pct"; } });
  const [barBy, setBarBy] = useState(() => { try { return localStorage.getItem("kabu-daily-bar") || "pct"; } catch (e) { return "pct"; } });
  const metric = (d) => (barBy === "pct" ? d.pct : d.pnl);
  const held = stocks.filter((s) => holdingOf(s));
  const sig = held.map((s) => `${s.id}:${s.shares}:${s.avgPrice}:${(s.trades || []).length}:${JSON.stringify(s.margin || "")}`).join("|");
  const busy = useRef(false);

  const load = async () => {
    if (busy.current) return;
    busy.current = true; setLoading(true);
    const m = await fetchHeldQuotes(stocks, { force: true });
    setQuotes(m); setAt(new Date()); setLoading(false); busy.current = false;
    if (onQuotes) onQuotes(m); // ヘッダー・図鑑カードも新しい値に
  };
  useEffect(() => {
    load();
    const id = setInterval(() => { if (document.visibilityState === "visible") load(); }, 3 * 60e3);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  const sums = daySummary(held, quotes);
  const fx = useUsdJpy(sums.some((c) => c.currency === "USD")), us = useUsMoney(fx), m = us.m, comb = fx && sums.length > 1 ? dayTotalJpy(sums, fx.rate) : null; // 円とドルの両方があるときだけ合計
  // 個別株＋積立の合計(総資産と同じ計算=lib/assets.js)。積立の基準価額が株の日付に追いつくまでは、合計に入れない
  const hasFund = !!fund && fund.items.length > 0, sumUp = hasFund ? sums.length > 0 || !held.length : sums.length > 1;
  const all = sumUp ? totalAssets({ stocks, quotes, fund, rate: fx ? fx.rate : null }) : null;
  const old = (cur) => !!all && all.stale.some((c) => c.currency === cur); // 新しい取引がなく、合計に入れていない市場
  const inDay = (cur) => !!all && !old(cur) && !(cur === "USD" && all.noRate); // 今日の合計に入っている市場=名前を光らせる
  const rows = held.map((s) => ({ s, d: dayPnlOf(s, quotes[s.id]) }));
  const cmp = {
    pnlHi: (a, b) => (b.d ? b.d.pnl : -Infinity) - (a.d ? a.d.pnl : -Infinity),
    pnlLo: (a, b) => (a.d ? a.d.pnl : Infinity) - (b.d ? b.d.pnl : Infinity),
    pct: (a, b) => (b.d ? b.d.pct : -Infinity) - (a.d ? a.d.pct : -Infinity),
    pctLo: (a, b) => (a.d ? a.d.pct : Infinity) - (b.d ? b.d.pct : Infinity),
    no: (a, b) => (a.s.no || 0) - (b.s.no || 0),
  }[sort];
  // 円とドルは混ぜずに並べる(円の銘柄→ドルの銘柄)
  const groups = ["JPY", "USD"].map((c) => ({ c, rows: rows.filter((r) => (r.d ? r.d.currency : /^[0-9]/.test(String(r.s.code)) ? "JPY" : "USD") === c).sort(cmp) })).filter((g) => g.rows.length);

  const box = { border: "1px solid #2a3050", borderRadius: 14, background: "linear-gradient(180deg,#121731,#0e1226)", padding: "14px 14px 12px", marginBottom: 12 };

  /* 1銘柄(1本のファンド)ぶんの枠。棒と同じもの(既定は％)を上に大きく、もう片方を下に小さく */
  // 今日の合計に入っているぶんの数字=＋−の色で光らせる / 入っていない前回のぶん=灰色
  const num = (pnl, on) => (on ? { color: signCol(pnl), ...glow(signCol(pnl)) } : { color: "#8b93b8" });
  const line = ({ key, rank, color, icon, name, sub, d, on, maxAbs, onClick, wrap }) => {
    const w = d ? (Math.abs(metric(d)) / maxAbs) * 50 : 0;
    return (
      <SectionFx key={key} data-day-row={key} rank={rank} color={color} style={{ cursor: "pointer", border: "1px solid #2a3050", borderRadius: 14, background: "#10142a", padding: "10px 12px" }} onClick={onClick}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {icon}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#f2f4ff", ...(wrap ? {} : { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }) }}>{name}</div>
            <div style={{ fontSize: 10.5, color: "#8b93b8" }}>{sub}</div>
          </div>
          <div data-day-num={on ? "on" : "off"} className={d ? us.cls(d.currency) : undefined} style={{ textAlign: "right", flexShrink: 0 }}>
            <div style={{ fontFamily: mono, fontSize: 16, lineHeight: "23px", color: "#f2f4ff", fontVariantNumeric: "tabular-nums", ...(d ? num(d.pnl, on) : {}) }}>{d ? (barBy === "pct" ? fmtDayPct(d.pct) : m(d.pnl, d.currency, true)) : "—"}</div>
            <div style={{ fontSize: 10.5, lineHeight: "16px", color: "#8b93b8", fontVariantNumeric: "tabular-nums" }}>{d ? (barBy === "pct" ? m(d.pnl, d.currency, true) : fmtDayPct(d.pct)) : loading ? "取得中" : "値段なし"}</div>
          </div>
        </div>
        {d && (<>
          <div style={{ position: "relative", height: 7, marginTop: 8 }}>
            <div style={{ position: "absolute", left: "50%", top: -2, bottom: -2, width: 1, background: "#3b4470" }} />
            <div style={{ position: "absolute", top: 0, bottom: 0, borderRadius: 4, background: d.pnl >= 0 ? PLUS : MINUS, opacity: on ? 1 : 0.4, left: d.pnl >= 0 ? "50%" : `${50 - w}%`, width: `${Math.max(w, 0.6)}%` }} />
          </div>
          <div className={us.cls(d.currency)} style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", flexDirection: d.currency === "USD" ? "column" : "row", gap: "0 8px", fontSize: 10.5, color: "#8b93b8", marginTop: 5, fontVariantNumeric: "tabular-nums" }}>
            <span>{d.margin ? `⚖️ 信用の建玉 ${m(d.margin.build, d.currency)}` : `評価額 ${m(d.value, d.currency)}`}</span>
            {d.total && <span>含み損益（買ってから） {m(d.total.pnl, d.currency, true)}（{fmtPct(d.total.pct)}）</span>}
          </div>
        </>)}
      </SectionFx>
    );
  };
  // 🌳 積立: 1つ前の基準価額 → 最新の基準価額(夜に決まる)。値段を自動で取れないファンドは「—」
  const fundRows = hasFund ? fund.items.filter((x) => x.units > 0).map((x, no) => ({ x, s: { no }, d: x.prevNav ? { currency: "JPY", pnl: x.dayPnl, pct: (x.nav / x.prevNav - 1) * 100, value: x.value, total: { pnl: x.pnl, pct: x.pct } } : null })).sort(cmp) : [];
  // くわしい表示の積立の段(株と同じ形)
  const fd = fundRows.map((r) => r.d).filter(Boolean), pick = (f) => fd.filter((d) => f(d.pnl)), add = (l) => l.reduce((a, d) => a + d.pnl, 0);
  const fundSum = fd.length ? { key: "fund", label: FUND, currency: "JPY", pnl: fund.dayPnl, pct: fund.value > fund.dayPnl ? (fund.dayPnl / (fund.value - fund.dayPnl)) * 100 : 0, value: fund.value, total: fund.pnl, n: fundRows.length, date: fund.date,
    up: add(pick((v) => v > 0)), down: add(pick((v) => v < 0)), upN: pick((v) => v > 0).length, downN: pick((v) => v < 0).length, evenN: pick((v) => v === 0).length } : null;
  const fundMax = Math.max(barBy === "pct" ? 0.01 : 1, ...fundRows.map((r) => (r.d ? Math.abs(metric(r.d)) : 0)));

  if (held.length === 0 && !hasFund) {
    return (
      <SectionFx rank={PAGE_FX_RANK} color={FX_COL} style={{ ...box, fontSize: 13, color: "#8b93b8", lineHeight: 1.8 }}>
        📅 保有中の銘柄に「株数」と「平均取得単価」を入れると、ここで銘柄ごとの今日の損益が見られます。
      </SectionFx>
    );
  }

  return (
    <div>
      {/* 保有全体のきょう */}
      <SectionFx rank={PAGE_FX_RANK} color={FX_COL} style={box}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 15, color: "#f2f4ff", fontWeight: 700 }}>📅 今日の損益</span>
          <SmallBtn onClick={load} disabled={loading}>{loading ? "🔄 取得中…" : "🔄 更新"}</SmallBtn>
        </div>
        {sums.length === 0 && held.length > 0 && <div style={{ fontSize: 12, color: "#8088ad", marginTop: 8 }}>{loading ? "株価を取得中…" : "株価を取得できませんでした"}</div>}
        {all && (<>
          <Fit max={25} style={{ fontFamily: mono, ...num(all.day, true) }}>{`${fmtMoney(all.day, "JPY", true)}（${fmtDayPct(all.dayPct)}）`}</Fit>
          <div style={{ fontSize: 10.5, color: "#8088ad", marginBottom: 5, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}><span>{[all.dayOnly ? `${all.dayOnly === "JPY" ? "日本" : "米国"}株だけ` : hasFund && all.dayIn ? "個別株＋積立の合計" : "個別株の合計", sums.length > 1 && (fx ? "円換算" : "ドルの株を除く")].filter(Boolean).join("・")}</span>{us.can && <span style={{ display: "inline-flex", alignItems: "center", gap: 6, whiteSpace: "nowrap" }}>米国株<CurBtn us={us} /></span>}</div>
          {sums.map((c) => <Row key={c.currency} className={us.cls(c.currency)} lit={inDay(c.currency)} label={`${MARKET[c.currency]}（${md(c.date)}${old(c.currency) ? "・前回" : ""}）`} color={old(c.currency) ? "#8b93b8" : signCol(c.pnl)}>{`${m(c.pnl, c.currency, true)}（${fmtDayPct(c.pct)}）`}</Row>)}
          {hasFund && <Row lit={all.dayIn} label={`${FUND}（${md(fund.date)}${all.dayIn ? "" : "・前回"}）`} color={all.dayIn ? signCol(fund.dayPnl) : "#8b93b8"}>{`${fmtMoney(fund.dayPnl, "JPY", true)}（${fmtDayPct(fund.value > fund.dayPnl ? (fund.dayPnl / (fund.value - fund.dayPnl)) * 100 : 0)}）`}</Row>}
          {all.stale.length > 0 && <div data-day-stale style={{ fontSize: 10.5, color: "#8088ad", marginTop: 3 }}>{staleNote(all.stale)}</div>}
          {hasFund && !all.dayIn && <div style={{ fontSize: 10.5, color: "#8088ad", marginTop: 3 }}>{fundNote(all, fund)}</div>}
          {sums.length > 0 && <FoldBtn open={more} label="くわしく見る" onClick={() => setMore(!more)} />}
        </>)}
        {(!all || more) && <>{[...(comb ? [{ ...comb, currency: "JPY", key: "comb", label: STOCKS }] : []), ...sums.map((c) => ({ ...c, key: c.currency, label: MARKET[c.currency] })), ...(all && fundSum ? [fundSum] : [])].map((c, i) => {
          const tug = c.up - c.down || 1;
          return (
            <div key={c.key} data-day-total={c.key} className={us.cls(c.currency)} style={i || all ? { marginTop: 10, paddingTop: 9, borderTop: "1px dashed #2a3050" } : { marginTop: 10 }}>
              <div style={{ fontSize: 12, color: "#8b93b8" }}>
                <b style={{ color: "#c7cdec" }}>{c.label}</b>　{c.key === "comb" ? `${c.n}銘柄・円換算` : c.key === "fund" ? `${c.n}本・${md(c.date)} の基準価額` : `${c.n}銘柄・${quoteAtText(c)}`}{!all && c.currency === "USD" && <span style={{ marginLeft: 10 }}><CurBtn us={us} /></span>}
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "0 12px" }}>
                <span style={{ fontFamily: mono, fontSize: 22, lineHeight: "32px", fontVariantNumeric: "tabular-nums", ...num(c.pnl, c.key === "fund" ? all.dayIn : c.key === "comb" || !old(c.key)) }}>{m(c.pnl, c.currency, true)}</span>
                <span style={{ fontSize: 13, color: "#c7cdec" }}>（{fmtDayPct(c.pct)}）</span>
              </div>
              <div style={{ fontSize: 12, color: "#8b93b8", marginTop: 2 }}>
                <span style={{ display: "inline-block" }}>評価額 {m(c.value, c.currency)}　</span><span style={{ display: "inline-block" }}>含み損益（買ってから） {m(c.total, c.currency, true)}</span>
              </div>
              <div style={{ opacity: (c.key === "fund" ? all.dayIn : c.key === "comb" || !old(c.key)) ? 1 : 0.4, display: "flex", height: 9, borderRadius: 5, overflow: "hidden", marginTop: 8, background: "#1b2140" }}>
                <div style={{ width: `${(c.up / tug) * 100}%`, background: PLUS }} />
                <div style={{ width: `${(-c.down / tug) * 100}%`, background: MINUS }} />
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", fontSize: 12, marginTop: 4, fontVariantNumeric: "tabular-nums" }}>
                <span style={{ color: PLUS }}>＋ {m(c.up, c.currency)}<span style={{ color: "#8b93b8" }}>（{c.upN}{c.key === "fund" ? "本" : "銘柄"}）</span></span>
                {c.evenN > 0 && <span style={{ color: "#8b93b8" }}>±0 {c.evenN}{c.key === "fund" ? "本" : "銘柄"}</span>}
                <span style={{ color: MINUS }}>− {m(Math.abs(c.down), c.currency)}<span style={{ color: "#8b93b8" }}>（{c.downN}{c.key === "fund" ? "本" : "銘柄"}）</span></span>
              </div>
              {c.key === "comb" && <div style={{ fontSize: 10.5, color: "#8088ad", marginTop: 4 }}>{MARKET.JPY}＋{MARKET.USD}（{c.dates} の値動き）。{c.note && `${c.note}。`}1ドル＝{fx.rate.toFixed(2)}円（{ymd(fx.date)} {fx.time}・遅延）で換算。為替の動きによる増減は入っていません</div>}
            </div>
          );
        })}</>}
      </SectionFx>

      {/* 銘柄ごと */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 8, flexWrap: "wrap" }}>
        <span style={{ display: "flex", gap: 4, alignItems: "center" }}>
          <span style={{ fontSize: 10.5, color: "#8b93b8" }}>棒</span>
          {[["pct", "％"], ["amt", "金額"]].map(([k, l]) => (
            <button key={k} onClick={() => { setBarBy(k); try { localStorage.setItem("kabu-daily-bar", k); } catch (er) { /* 表示だけ */ } }}
              style={{ all: "unset", cursor: "pointer", padding: "3px 10px", borderRadius: 8, fontSize: 12, fontWeight: 700,
                border: `1px solid ${barBy === k ? "#dfe4ff" : "#2a3050"}`, background: barBy === k ? "#dfe4ff1f" : "transparent", color: barBy === k ? "#dfe4ff" : "#8b93b8" }}>{l}</button>
          ))}
        </span>
        <select value={sort} onChange={(e) => { setSort(e.target.value); try { localStorage.setItem("kabu-daily-sort2", e.target.value); } catch (er) { /* 表示だけ */ } }}
          style={{ background: "#12152a", color: "#eef1ff", border: "1px solid #2a3050", borderRadius: 10, padding: "5px 8px", fontSize: 16, outline: "none" }}>
          {SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </div>
      {groups.map((g) => {
        const maxAbs = Math.max(barBy === "pct" ? 0.01 : 1, ...g.rows.map((r) => (r.d ? Math.abs(metric(r.d)) : 0)));
        return (
          <div key={g.c} style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 8, marginBottom: 12 }}>
            {groups.length + (fundRows.length ? 1 : 0) > 1 && <div style={{ fontSize: 12, ...(inDay(g.c) ? LIT : { color: "#8b93b8" }) }}>{MARKET[g.c]}{old(g.c) ? `（${md(sums.find((c) => c.currency === g.c).date)} の値動き）` : ""}{g.c === "USD" && <span style={{ marginLeft: 10 }}><CurBtn us={us} /></span>}</div>}
            {g.rows.map(({ s, d }) => line({ key: s.id, rank: rarityOf(s), color: (TYPES[s.type] || TYPES.metal).color, icon: <Creature stock={s} size={34} shadow={false} />, name: s.name, d, on: !old(g.c), maxAbs, onClick: () => onSelect(s.id),
              sub: <>{s.code}・{holdingOf(s).shares.toLocaleString()}株{d && <>・{fmtMoney(d.prev, d.currency)} → {fmtMoney(d.close, d.currency)}（{fmtDayPct(d.changePct)}）</>}</> }))}
          </div>
        );
      })}
      {fundRows.length > 0 && (
        <div data-day-funds style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 8, marginBottom: 12 }}>
          <div style={{ fontSize: 12, ...(all && all.dayIn ? LIT : { color: "#8b93b8" }) }}>{FUND}（{md(fund.date)} の基準価額）</div>
          {fundRows.map(({ x, d }) => line({ key: x.fund, rank: PAGE_FX_RANK, color: "#5eead4", icon: <span style={{ width: 34, textAlign: "center", fontSize: 22, flexShrink: 0 }}>🌳</span>, name: x.name, wrap: true, d, on: !all || all.dayIn, maxAbs: fundMax, onClick: onFund,
            sub: <>{Math.round(x.units).toLocaleString("ja-JP")}口{d && <>・{Math.round(x.prevNav).toLocaleString("ja-JP")}円 → {Math.round(x.nav).toLocaleString("ja-JP")}円</>}</> }))}
        </div>
      )}
      <div style={{ fontSize: 10.5, color: "#8088ad", lineHeight: 1.7 }}>
        株価はYahoo Financeの遅延データ、積立は公表された基準価額です{fx ? `。円に直すときは1ドル＝${fx.rate.toFixed(2)}円（${ymd(fx.date)} ${fx.time}・遅延）の目安で、1株の値段はドルのままです` : ""}{at ? `（最終取得 ${at.getHours()}:${String(at.getMinutes()).padStart(2, "0")}・表示中は3分ごとに更新）` : ""}。
        事実の表示で、良し悪しの判定や売買の推奨ではありません。
      </div>
      <Help label="計算のしかた">今日の損益＝（最新値 − 前の取引日の終値）× 株数。その日に買い増し・一部売却した株は約定単価から数えます（📒売買の記録）。個別株の合計は、ドルの損益を参考レートで円に直して足した目安です（為替の動きによる増減は入りません）。日本と米国は取引の時間が違うので、日本の昼に見ると米国株は前の晩の値動きです。合計に入れるのは、いちばん新しい取引日とその前の日までの市場だけです。月曜の昼や連休明けは、休み前の米国株の増減を入れず、日本株だけになります。反対に、日本が休みで米国だけ開いた日は、米国株だけになります。</Help>
    </div>
  );
}
