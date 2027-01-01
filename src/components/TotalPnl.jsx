/* 💰 始めてからの損益(分析タブの一番上・2026-11・オーナー要望)
   始めてから合計いくら増えた・減ったか = いま持っている株の含み損益 ＋ これまでに確定した損益 ＋ 受け取った配当(2026-12・税引き後)。
   ％は平均取得額比(始めてから今日まで、平均していくら株に入れていたかに対する割合)。通貨ごと・為替換算なし。
   方針(CLAUDE.md): 事実の集計のみ。良し悪しの判定・売買の推奨はしない。＋/−は空色/薄紫(赤緑にしない) */
import { useState } from "react";
import { totalsOf } from "../lib/portfolio.js";
import { dividendsByYear } from "../lib/dividends.js";
import { today, ymd } from "../lib/util.js";
import { useUsdJpy, sumJpy, useUsMoney } from "../lib/fx.js";
import { fmtMoney, fmtPct } from "../lib/holdings.js";
import { Help } from "./ui.jsx";
import { Box, Row, FoldBtn, CurBtn, MARKET, STOCKS } from "./parts.jsx";
import { SectionFx, PAGE_FX_RANK } from "./SectionFx.jsx";

const mono = "'DotGothic16', ui-monospace, monospace";
const PLUS = "#7dd3fc", MINUS = "#c4b5fd";

const fmtSince = (d) => { const [y, m, dd] = String(d).split("-"); return `${y}/${Number(m)}/${Number(dd)}`; };
const fmtSpan = (days) => { const m = Math.round(days / 30.44); return m >= 12 ? `${Math.floor(m / 12)}年${m % 12 ? `${m % 12}か月` : ""}` : m >= 1 ? `${m}か月` : `${days}日`; };

export function TotalPnl({ stocks, quotes, loading }) {
  const [open, setOpen] = useState(() => { try { return localStorage.getItem("kabu-total-open") === "1"; } catch (e) { return false; } });
  const [divOpen, setDivOpen] = useState(false);
  const years = dividendsByYear(stocks);
  const { list, missingQuote, missingSale, noDate } = totalsOf(stocks, quotes || {}, today());
  const both = list.some((t) => t.currency === "USD") && list.some((t) => t.currency === "JPY");
  const fx = useUsdJpy(list.some((t) => t.currency === "USD")), us = useUsMoney(fx);
  const comb = both && fx ? (() => {
    const pick = (k) => Object.fromEntries(list.map((t) => [t.currency, t[k] || 0]));
    const pnl = sumJpy(pick("pnl"), fx.rate), avgCost = sumJpy(pick("avgCost"), fx.rate);
    return { pnl, unreal: sumJpy(pick("unreal"), fx.rate), realized: sumJpy(pick("realized"), fx.rate), dividend: sumJpy(pick("dividend"), fx.rate), avgCost, pct: avgCost > 0 ? (pnl / avgCost) * 100 : null };
  })() : null;
  if (!list.length) return null;
  // ふだんは図鑑の上の保有資産と同じ形に折りたたむ(2026-12・オーナー要望)。開き方は端末ごとに覚える
  const fold = (v) => { setOpen(v); try { localStorage.setItem("kabu-total-open", v ? "1" : "0"); } catch (e) { /* 覚えられなくてもよい */ } };
  const sign = (v) => (v >= 0 ? PLUS : MINUS);
  if (!open) return (
    <Box color="#ffd166" data-life-pnl>
      {(comb ? [{ ...comb, currency: "JPY" }] : list).map((t) => <Row key={t.currency} label={<b style={{ color: "#f2f4ff" }}>💰 始めてからの損益</b>} color={sign(t.pnl)}>{us.m(t.pnl, t.currency, true)}</Row>)}
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "0 8px" }}>
        <FoldBtn open={false} label="内わけを見る" onClick={() => fold(true)} aria-label="始めてからの損益をくわしく" />
        <span style={{ fontSize: 10.5, color: "#8088ad" }}>含み損益＋確定した損益＋配当{comb ? "・円換算" : ""}</span>
      </div>
      {[loading && "株価を取得中…", !loading && missingQuote.length > 0 && `株価未取得 ${missingQuote.length}銘柄`, missingSale.length > 0 && `売却単価などが未入力の卒業生 ${missingSale.length}件`].filter(Boolean).map((x) => <div key={x} style={{ fontSize: 10.5, color: "#8088ad" }}>{x}</div>)}
    </Box>
  );
  return (
    <SectionFx rank={PAGE_FX_RANK} color="#ffd166" className="kzGlassPanel" style={{ borderRadius: 14, padding: "12px 14px", marginBottom: 12 }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 6 }}>
        <span style={{ flex: 1, minWidth: 0, fontSize: 13, color: "#ffd166", fontWeight: 700 }}>
          💰 始めてからの損益<span style={{ fontWeight: 400, fontSize: 10.5, color: "#8b93b8" }}>　（含み損益＋確定した損益＋配当）</span>
        </span>
        <FoldBtn open onClick={() => fold(false)} style={{ padding: "4px 2px", whiteSpace: "nowrap" }} />
      </div>
      {comb && (
        <div style={{ marginBottom: 10, paddingBottom: 10, borderBottom: "1px dashed #2a3050" }}>
          <div style={{ fontSize: 12, color: "#c7cdec", fontWeight: 700 }}>{STOCKS}（円換算・参考）</div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
            <span style={{ fontFamily: mono, fontSize: 22, color: "#f2f4ff", fontVariantNumeric: "tabular-nums" }}>{fmtMoney(comb.pnl, "JPY", true)}</span>
            {comb.pct !== null && <span style={{ fontSize: 13, color: sign(comb.pnl) }}>平均取得額比 {fmtPct(comb.pct)}</span>}
          </div>
          <div style={{ fontSize: 12, color: "#8b93b8", fontVariantNumeric: "tabular-nums" }}>
            含み損益 {fmtMoney(comb.unreal, "JPY", true)}・確定した損益 {fmtMoney(comb.realized, "JPY", true)}・配当 {fmtMoney(comb.dividend, "JPY", true)}・平均取得額 {fmtMoney(comb.avgCost, "JPY")}
          </div>
          <div style={{ fontSize: 10.5, color: "#8088ad" }}>1ドル＝{fx.rate.toFixed(2)}円（{ymd(fx.date)} {fx.time}・遅延）で換算。確定した損益・配当・取得額も今のレートで換算した目安で、売買したときのレートとは違います</div>
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 12 }}>
        {list.map((t) => (
          <div key={t.currency} data-life-cur={t.currency} className={us.cls(t.currency)}>
            {(list.length > 1 || t.currency === "USD") && <div style={{ fontSize: 12, color: "#c7cdec", fontWeight: 700 }}>{MARKET[t.currency]}{t.currency === "USD" && <span style={{ marginLeft: 10 }}><CurBtn us={us} /></span>}</div>}
            <div style={{ display: "flex", alignItems: "baseline", gap: "0 10px", flexWrap: "wrap", ...(t.currency === "USD" ? { flexDirection: "column", alignItems: "flex-start" } : {}) /* ドル⇄円で折り返しが変わらないように */ }}>
              <span style={{ fontFamily: mono, fontSize: 22, lineHeight: "32px", color: "#f2f4ff", fontVariantNumeric: "tabular-nums" }}>{us.m(t.pnl, t.currency, true)}</span>
              {t.pct !== null && <span style={{ fontSize: 13, color: sign(t.pnl) }}>平均取得額比 {fmtPct(t.pct)}</span>}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(96px,max-content)", gap: "2px 12px", fontSize: 12, color: "#8b93b8", marginTop: 4, fontVariantNumeric: "tabular-nums" }}>
              <span>含み損益（いま持っている{t.holdN}銘柄）</span><span style={{ textAlign: "right", color: "#dfe4ff" }}>{us.m(t.unreal, t.currency, true)}</span>
              <span>＋ 確定した損益（売却{t.soldN ? `・卒業${t.soldN}回` : ""}）</span><span style={{ textAlign: "right", color: "#dfe4ff" }}>{us.m(t.realized, t.currency, true)}</span>
              <span>＋ 受け取った配当（税引き後）</span><span data-total-dividend={t.currency} style={{ textAlign: "right", color: "#dfe4ff" }}>{us.m(t.dividend, t.currency, true)}</span>
              {t.avgCost !== null && <><span>平均取得額（{fmtSince(t.since)}から{fmtSpan(t.days)}の平均）</span><span style={{ textAlign: "right", color: "#dfe4ff" }}>{us.m(t.avgCost, t.currency)}</span></>}
            </div>
          </div>
        ))}
      </div>
      {Object.keys(years).length > 0 && (
        <div style={{ marginTop: 8, fontSize: 12 }}>
          <FoldBtn open={divOpen} label="年ごとの配当を見る" close="年ごとの配当をたたむ" onClick={() => setDivOpen((v) => !v)} />
          {divOpen && list.filter((t) => years[t.currency]).map((t) => years[t.currency].map((y) => (
            <div key={t.currency + y.year} style={{ display: "flex", justifyContent: "space-between", color: "#8b93b8", padding: "2px 0", fontVariantNumeric: "tabular-nums" }}>
              <span>{y.year}年{list.length > 1 ? (t.currency === "JPY" ? "・日本株" : "・米国株") : ""}（{y.n}回）</span><span style={{ color: "#dfe4ff" }}>{us.m(y.amount, t.currency)}</span>
            </div>
          )))}
        </div>
      )}
      <div style={{ fontSize: 10.5, color: "#8088ad", marginTop: 8, lineHeight: 1.6 }}>
        <Help label="計算のしかた">平均取得額＝始めてから今日まで、毎日「その日に持っていた株の取得額」を平均したもの（売って買い直しても積み上がりません。何も持っていない日は0円）。％は始めてからの合計で、1年あたりではありません。含み損益と確定した損益は税金を引く前、配当は税引き後の額です。配当は、銘柄の「💴 配当の記録」に入れたぶんだけが入ります。</Help>
        {noDate.length > 0 && <> 購入日が未入力の銘柄（{noDate.join("・")}）は平均取得額に入っていません。</>}
        含み損益は参考株価（遅延）で計算しています{loading ? "（株価を取得中…）" : ""}。
        {!loading && missingQuote.length > 0 && <> 株価を取得できなかった銘柄（{missingQuote.join("・")}）の含み損益は入っていません。</>}
        {missingSale.length > 0 && <> 売却単価か平均取得単価が未入力の卒業生（{missingSale.join("・")}）は入っていません（🎓アルバムの売買の記録から入れられます）。</>}
        {" "}事実の集計で、良し悪しの判定や売買の推奨ではありません。
      </div>
    </SectionFx>
  );
}
