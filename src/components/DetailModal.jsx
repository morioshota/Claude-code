/* 銘柄詳細モーダル */

import { useState, useEffect, useRef } from "react";
import { TradeSummary } from "./Album.jsx";
import { TradeLog } from "./TradeLog.jsx";
import { DividendLog } from "./DividendLog.jsx";
import { MarginLog } from "./MarginLog.jsx";
import { toMargin } from "../lib/margin.js";
import { normText, hasTerm } from "../lib/find.js";
import { graduatesOf } from "../lib/graduation.js";
import { EarningsLog } from "./EarningsLog.jsx";
import { RebornSection, RebornChoice } from "./Reborn.jsx";
import { fetchEarnings, mergeAutoEarnings } from "../lib/earnings.js";
import { AnalysisPanel } from "./Analysis.jsx";
import { NoteItem } from "./notes.jsx";
import { Creature, RarityBadge, TypeChip, StatusBadge, Gauge, btnStyle, Overlay, Fit } from "./ui.jsx";
import { TYPES, RARITIES, STAGES } from "../data/constants.js";
import { starsOf, nextStarIn, STAR_STEP, calcLevel, calcCP, stageOf, rarityOf, urFxOf, freshInfo, speciesIndexOf } from "../lib/stock.js";
import { SPECIES_POOL } from "../data/species.js";
import { EVO_KINDS, EVO_FX, EVO_FX_TIER_NAME, replayFxOf, evoFxOf } from "../data/evolution.js";
import { currentEvoOf } from "../lib/reborn.js";
import { sfx } from "../lib/sound.js";
import { sceneUrl } from "../lib/scenery.js";
import { SectionFx } from "./SectionFx.jsx";
import { fetchQuote, jstOf, jstText } from "../lib/quotes.js";
import {
  holdingOf, pnlOf, moodOf, fmtMoney, fmtPct,
  stopLossRuleOf, stopLossStateOf, marginToStopLoss,
} from "../lib/holdings.js";
import { PlanSection } from "./PlanSection.jsx";
import { EvoCeremony, atStage } from "./fx.jsx";
import { EvoOdds } from "./Odds.jsx";
import { ymd } from "../lib/util.js";
import { useUs } from "../lib/fx.js";
import { CurBtn } from "./parts.jsx";

/* 参考株価と保有情報(表示のみ・推奨なし)。取得できないときは株価行を出さない。
   色付けや前日比・矢印などの演出は意図的に入れない(事実の提示のみ) */
function QuoteRow({ stock, compact }) {
  const [quote, setQuote] = useState(null);
  useEffect(() => {
    let alive = true;
    setQuote(null);
    fetchQuote(stock).then((q) => { if (alive) setQuote(q); });
    return () => { alive = false; };
  }, [stock.id, stock.code]);

  const holding = holdingOf(stock);
  const pnl = pnlOf(stock, quote);
  const mood = moodOf(pnl);
  const cur = quote?.currency || "JPY", us = useUs(cur), m = us.m, btn = cur === "USD" && <CurBtn small us={us} />; // ドル⇄円。1株の値段はドルのまま
  if (!quote && !holding) return null;

  const at = jstText(jstOf(quote)), jp = quote && quote.currency !== "JPY" ? "時刻は日本時間・" : ""; // 米国株も日本時間で
  const tile = { background: "rgba(10,13,28,.55)", border: "1px solid rgba(255,255,255,.1)", borderRadius: 10, padding: "7px 4px 6px", textAlign: "center", minWidth: 0 };
  const cap = { fontSize: 10.5, color: "#aab2d5" }, val = { fontWeight: 800, color: "#f2f4ff" }, small = { color: "#aab2d5" };
  const box = (label, main, ...subs) => (
    <div style={tile} className={us.cls(cur)}><div style={{ ...cap, display: "flex", justifyContent: "center", alignItems: "center", gap: 6, minHeight: 17 }}>{label}</div><Fit max={15} style={val}>{main}</Fit>{subs.filter(Boolean).map((x, i) => <Fit key={i} max={10.5} style={small}>{x}</Fit>)}</div>
  );
  // 📊分析タブ: 1行だけ(グラフと指標を上に出すため)。にげるラインは、超過・まもなくのときだけ
  if (compact) {
    const st = stopLossStateOf(stock, quote);
    return (
      <div style={{ marginTop: 10 }}>
        <div style={{ display: "grid", gridTemplateColumns: pnl ? "minmax(0,1fr) minmax(0,1.5fr)" : "minmax(0,1fr)", gap: 7 }}>
          {quote && box("参考株価", fmtMoney(quote.close, cur))}
          {pnl && box(<>含み損益（取得額比）{btn}</>, `${m(pnl.pnl, pnl.currency, true)}（${fmtPct(pnl.pct)}）`)}
        </div>
        {quote && <div style={{ fontSize: 10.5, color: "#8b93b8", marginTop: 4, textAlign: "center" }}>{at}・{jp}{quote.source}・売買判断には使用しないでください{us.can ? `・円は1ドル＝${us.fx.rate.toFixed(2)}円（遅延）で直した目安` : ""}</div>}
        {(st === "over" || st === "near") && <StopLossRow stock={stock} quote={quote} />}
      </div>
    );
  }
  return (
    <div style={{ marginTop: 12 }}>
      <div style={{ display: "grid", gridTemplateColumns: pnl ? "minmax(0,.9fr) minmax(0,1.05fr) minmax(0,1.05fr)" : "minmax(0,1fr)", gap: 7 }}>
        {quote && box("参考株価", fmtMoney(quote.close, cur), holding && `平均 ${fmtMoney(holding.avg, cur)}`, at)}
        {pnl && !holding.spot && box(<>⚖️ 信用の建玉{btn}</>, m(pnl.margin.build, pnl.currency), `${holding.shares.toLocaleString()}株`, "総資産には損益だけ")}
        {pnl && holding.spot && box(<>{holding.margin ? "評価額（現物）" : "評価額"}{btn}</>, m(pnl.spotValue, pnl.currency), `${holding.spot.shares.toLocaleString()}株`, holding.margin ? `⚖️ 信用 ${holding.margin.shares.toLocaleString()}株` : `取得額 ${m(pnl.cost, pnl.currency)}`)}
        {pnl && box("含み損益", m(pnl.pnl, pnl.currency, true), `取得額比 ${fmtPct(pnl.pct)}`, mood && `${mood.icon}${mood.label}`)}
      </div>
      {holding && !pnl && <div style={{ ...small, fontSize: 10.5, marginTop: 4, textAlign: "center" }}>保有 {holding.shares.toLocaleString()}株・平均 {fmtMoney(holding.avg, cur)}</div>}
      {quote && <div style={{ fontSize: 10.5, color: "#8b93b8", marginTop: 4, textAlign: "center" }}>{jp}{quote.source}・売買判断には使用しないでください{us.can ? `・円は1ドル＝${us.fx.rate.toFixed(2)}円（遅延）で直した目安` : ""}</div>}
      <StopLossRow stock={stock} quote={quote} />
    </div>
  );
}

/* にげるライン(損切りライン)の到達価格と現在地。
   オーナー自身が決めたルールへの到達を事実として伝えるだけで、売買の指示はしない */
function StopLossRow({ stock, quote }) {
  const rule = stopLossRuleOf(stock);
  const state = stopLossStateOf(stock, quote);
  if (!rule) return null;

  const cur = (quote && quote.currency) || "JPY";
  const margin = marginToStopLoss(stock, quote);
  const box = {
    over: { bg: "#2a1414", border: "#f8717188", color: "#fca5a5", icon: "🚨" },
    near: { bg: "#2e230e", border: "#fbbf2488", color: "#fcd34d", icon: "⚠️" },
    ok:   { bg: "#10142a", border: "#262d4d", color: "#8b93b8", icon: "🚪" },
  }[state || "ok"];

  return (
    <div style={{ background: box.bg, border: `1px solid ${box.border}`, borderRadius: 10, padding: "7px 10px", marginTop: 6 }}>
      <div style={{ fontSize: 12, color: box.color, lineHeight: 1.7 }}>
        {rule.kind === "price"
          ? <>{box.icon} 撤退ライン <b>{fmtMoney(rule.price, cur)}</b></>
          : <>{box.icon} にげるライン <b>{rule.pct}%</b> ＝ <b>{fmtMoney(rule.price, cur)}</b></>}
        {quote && <span style={{ color: "#8b93b8", display: "inline-block" }}>　現在 {fmtMoney(quote.close, cur)}</span>}
        {state === "over" && <b style={{ marginLeft: 6, display: "inline-block" }}>・超過中</b>}
        {state === "near" && margin !== null && <b style={{ marginLeft: 6 }}>・あと{margin.toFixed(1)}%</b>}
      </div>
      <div style={{ fontSize: 10.5, color: "#8088ad", marginTop: 3, lineHeight: 1.6 }}>
        {rule.kind === "price"
          ? "🧭つぎの一手に記録した、あなたが決めたラインです（判定は週足の終値で行う前提。ここでは遅延の参考株価と比べています）。実際の執行判断には使えません"
          : "あなたが決めたラインです（編集で変更できます）。株価は遅延データのため、実際の執行判断には使えません"}
      </div>
    </div>
  );
}

/* 説明欄の枠を光が走る。強さは研究レベル由来のレアリティ(1〜5)で変わる。
   位置はスクロールに連動する(cardfx.jsが --hp を書き込む) */
/* 研究タブの区切りの小見出し(①確認事項 ②記録 ③投資の根拠 ④その他) */
// グループごとの色(枠の光・小見出し)。②記録は生態調査記録の緑に合わせた(オーナー要望 2026-10)
const GROUP_COL = { check: "#ffd166", record: "#4ade80", thesis: "#60a5fa", other: "#c084fc" };

function GroupHead({ color, children }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, margin: "18px 2px 8px", fontSize: 12, fontWeight: 700, color, letterSpacing: 1 }}>
      {children}
      <span style={{ flex: 1, height: 1, background: `linear-gradient(90deg, ${color}66, transparent)` }} />
    </div>
  );
}

/* 📇 カードのうら面: この子との研究の歩み。自分の記録から分かる事実だけを並べる(評価・推奨はしない) */
function CardBack({ stock, notes, t, stage, lv, fresh, onReplay }) {
  const fmt = (d) => (d ? `${d.slice(0, 4)}/${+d.slice(5, 7)}/${+d.slice(8, 10)}` : null);
  const sp = stock.special ? null : SPECIES_POOL[speciesIndexOf(stock).type][speciesIndexOf(stock).index];
  // 出会った日: 登録日(2026-11以降の登録で保存)。無ければ、残っているいちばん古い記録の日付
  const dates = [...(stock.logs || []).map((l) => l.date), ...(notes || []).map((n) => n.date), ...(stock.trades || []).map((x) => x.date), stock.buyDate].filter(Boolean).sort();
  const met = stock.createdAt ? fmt(stock.createdAt) : dates[0] ? `${fmt(dates[0])}（いちばん古い記録）` : "記録なし";
  const fxLog = Array.isArray(stock.evoFxLog) ? stock.evoFxLog : [];
  const trace = evoFxOf(stock);
  const rows = [
    ["しゅぞく", stock.special ? "🌟 とくべつ" : sp ? sp.name : "—"],
    ["であった日", met],
    ["研究レベル", `Lv.${lv}（ST${stage.no} ${stage.name}${starsOf(stock) ? `★${starsOf(stock)}` : ""}）`],
    ["生態調査記録", `${stock.noteCount || 0}件`],
    ["クイックメモ", `${(stock.logs || []).length}件`],
    ["さいごに調べた日", stock.lastResearch ? `${fmt(stock.lastResearch)}${fresh && fresh.days !== null ? `（${fresh.days}日前）` : ""}` : "まだ"],
    stage.no >= 2 && !stock.special ? ["しんかのかざり", (EVO_KINDS[currentEvoOf(stock)] || {}).name || "—"] : null,
    stock.rebornCount ? ["転生", `${stock.rebornCount}回${stock.rebornAt ? `（さいご ${fmt(stock.rebornAt)}）` : ""}`] : null,
    // 進化のときに引いた演出(2026-11: 「しんか演出のさいこう」が分かりにくいとオーナー指摘→履歴と なごり で出す)
    fxLog.length ? ["しんかの演出", fxLog.map((x) => `${x.star ? `★${x.star}` : x.reborn ? `転生${x.reborn}` : `ST${x.stage}`} ${(EVO_FX[x.kind] || {}).name || "?"}${EVO_FX[x.kind] && EVO_FX[x.kind].tier !== "normal" ? `（${EVO_FX_TIER_NAME[EVO_FX[x.kind].tier]}）` : ""}`).join("・")]
      : stock.evoFxBest ? ["しんかの演出", `いちばん良かったのは ${EVO_FX_TIER_NAME[stock.evoFxBest] || stock.evoFxBest}${trace ? `（${EVO_FX[trace].name}）` : ""}`] : null,
    stock.evoFxBest ? ["演出のなごり", trace ? `${EVO_FX[trace].icon} ${EVO_FX[trace].name}: ${EVO_FX[trace].trace}` : "なし（レア以上の演出を引くと付きます）"] : null,
    stock.shiny ? ["いろちがい", stock.shinyAt ? `✨ ${fmt(stock.shinyAt)} に当選` : "✨"] : null,
    stock.lastTriggerCheck ? ["さいごの点検", fmt(stock.lastTriggerCheck)] : null,
    stock.status === "sold" && stock.soldAt ? ["そつぎょう", fmt(stock.soldAt)] : null,
  ].filter(Boolean);
  return (
    <div className="kzFlipIn" style={{ position: "relative", zIndex: 1, paddingRight: 24, paddingBottom: 22 }}>
      <div style={{ fontSize: 12, color: t.color, fontWeight: 700, marginBottom: 6 }}>📇 研究の歩み — {stock.name}</div>
      <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "3px 12px", fontSize: 12 }}>
        {rows.map(([k, v]) => (
          <div key={k} style={{ display: "contents" }}>
            <span style={{ color: "#8b93b8" }}>{k}</span>
            <span style={{ color: "#f2f4ff", fontFamily: "'DotGothic16', monospace" }}>{v}</span>
          </div>
        ))}
      </div>
      {/* 育った姿のならび。2段階目からは、押すと進化の場面をもう一度見られる */}
      {!stock.special && (
        <div style={{ marginTop: 12 }}>
          <div style={{ fontFamily: "'DotGothic16', monospace", fontSize: 12, color: "#c7cdec", marginBottom: 6 }}>🎞 育った姿{stage.no >= 2 ? "（タップで進化の場面をもう一度）" : ""}</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0,1fr))", gap: 5 }}>
            {STAGES.map((x) => {
              const got = x.no <= stage.no, rep = replayFxOf(stock, x.no);
              const play = got && x.no >= 2 ? () => onReplay({ stock: atStage(stock, x.no), stage: x, tier: rep.tier, kind: rep.kind, replay: true }) : undefined;
              return (
                <button key={x.no} data-grow={x.no} disabled={!play} onClick={play} style={{ appearance: "none", font: "inherit", color: "inherit", padding: "6px 2px 4px", borderRadius: 10, border: `1px solid ${got ? `${t.color}66` : "#252b48"}`, background: "rgba(10,13,28,.6)", cursor: play ? "pointer" : "default", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", gap: 3, minHeight: 74 }}>
                  {got ? <Creature stock={atStage(stock, x.no)} size={44} shadow={false} /> : <span style={{ fontSize: 18, color: "#3f4666" }}>？</span>}
                  <span style={{ fontSize: 10.5, color: got ? "#c7cdec" : "#8088ad" }}>{x.name}</span>
                  {/* どの演出が流れるか(押す前に分かるように) */}
                  <span data-fx={play ? rep.kind : undefined} title={play ? EVO_FX[rep.kind].name : undefined} style={{ fontSize: 12, lineHeight: 1, height: 12 }}>{play ? EVO_FX[rep.kind].icon : ""}</span>
                </button>
              );
            })}
          </div>
          {/* ★が増えたとき・転生したときの演出も、もう一度見られる */}
          {fxLog.some((x) => (x.star || x.reborn) && EVO_FX[x.kind]) && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginTop: 6 }}>
              {fxLog.filter((x) => (x.star || x.reborn) && EVO_FX[x.kind]).map((x) => (
                <button key={x.star ? `s${x.star}` : `r${x.reborn}`} data-star-fx={x.star} data-reborn-fx={x.reborn} title={EVO_FX[x.kind].name} onClick={() => onReplay({ stock, stage, tier: EVO_FX[x.kind].tier, kind: x.kind, star: x.star, reborn: !!x.reborn, replay: true })} style={{ appearance: "none", font: "inherit", cursor: "pointer", padding: "5px 10px", borderRadius: 999, border: "1px solid #ffd16666", background: "rgba(10,13,28,.6)", color: "#ffd166", fontSize: 12 }}>{x.star ? `★${x.star}` : `🔮${x.reborn}`} {EVO_FX[x.kind].icon}</button>
              ))}
            </div>
          )}
          {stage.no >= 2 && STAGES.some((x) => x.no >= 2 && x.no <= stage.no && !replayFxOf(stock, x.no).logged) && <div style={{ fontSize: 10.5, color: "#8088ad", marginTop: 5 }}>2026年11月14日より前の進化は、どの演出だったかの記録が無いので、{trace ? "いま残っている なごり の演出" : "通常の演出"}で再生します</div>}
        </div>
      )}
      <EvoOdds stock={stock} />
      <div style={{ fontSize: 10.5, color: "#8088ad", marginTop: 6 }}>研究の積み重ねの記録です。銘柄の良し悪しとは関係ありません</div>
    </div>
  );
}

function DetailModal({ stock, notes, notesLoading, onClose, onUpdate, onDelete, onLog, onOpenNoteEditor, onOpenAi, onDeleteNote, onSaveFundamentals, onSaveTrades, onPatch, focus }) {
  const t = TYPES[stock.type] || TYPES.metal;
  const rank = rarityOf(stock);
  const r = RARITIES.find((x) => x.key === rank) || RARITIES[0];
  const lv = calcLevel(stock);
  const stage = stageOf(lv);
  const cp = calcCP(stock);
  const fresh = freshInfo(stock);
  const [logText, setLogText] = useState("");
  // 🗓決算日の自動取り込み: 詳細を開いたら(どのタブでも)Yahooから取り、見つかった日だけ書き足す(端末キャッシュは1日)
  useEffect(() => {
    if (!onPatch) return undefined;
    let alive = true;
    fetchEarnings(stock).then((api) => {
      if (!alive) return;
      const next = mergeAutoEarnings(stock, api);
      if (next) onPatch(stock.id, { earnings: next });
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stock.id, stock.code]);
  const [logEdit, setLogEdit] = useState(null); // {i: logsの添字, text}
  // クイックメモの直し・消し(鮮度は更新しない=不変条件3。書いた日付はそのまま)
  const saveLogEdit = () => {
    if (!logEdit) return;
    const text = logEdit.text.trim();
    if (!text) return;
    onPatch(stock.id, { logs: stock.logs.map((l, i) => (i === logEdit.i ? { ...l, text } : l)) });
    setLogEdit(null);
  };
  const removeLog = (i) => {
    const l = stock.logs[i];
    if (!window.confirm(`${ymd(l.date)} のメモを消します。よろしいですか？\n「${l.text}」`)) return;
    onPatch(stock.id, { logs: stock.logs.filter((_, k) => k !== i) });
    if (logEdit && logEdit.i === i) setLogEdit(null);
  };
  const [flash, setFlash] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [replay, setReplay] = useState(null); // 進化の場面のもう一度再生
  const [back, setBack] = useState(false); // 📇 カードのうら面(研究の歩み)を見ているか
  const [tab, setTab] = useState("research"); // 'research'|'analysis'
  const small = tab === "analysis" && !back; // 分析タブではヘッダーを小さくする(2026-12)
  // 上のヘッダーの高さが変わるので、タブを替えたら先頭へ戻す(途中のままだと、どこを見ているか分からなくなる)
  const chooseTab = (k) => { if (k === tab) return; setTab(k); const box = bodyRef.current && bodyRef.current.closest("[data-overlay]"); if (box) box.scrollTop = 0; };

  // 📚 横断検索から来たとき: 当たった所まで動かして、しばらく印を付ける(focus = {kind, noteId, terms})
  const bodyRef = useRef(null);
  useEffect(() => {
    if (!focus || notesLoading || (focus.kind === "note" && !notes.length) || !bodyRef.current) return undefined;
    const sel = focus.kind === "note" ? `[data-find="note:${CSS.escape(String(focus.noteId))}"]` : `[data-find="${focus.kind}"]`;
    const roots = [...bodyRef.current.querySelectorAll(sel)];
    const has = (el) => { const n = normText(el.textContent); return focus.terms.some((x) => hasTerm(n, x)); };
    let el = null;
    for (const r of roots) { // 言葉を含むいちばん内側の要素(太字などの行の中の飾りは飛ばす)
      const inner = [...r.querySelectorAll("div, td")].filter(has);
      el = inner.find((x) => !inner.some((y) => y !== x && x.contains(y))) || (has(r) ? r : null);
      if (el) break;
    }
    el = el || roots[0];
    const box = el && el.closest("[data-overlay]");
    if (!box) return undefined;
    const go = () => { const b = box.getBoundingClientRect(), r = el.getBoundingClientRect(); box.scrollTop += r.top - b.top - b.height * 0.35; };
    go();
    el.classList.add("kzFindHit");
    const t2 = setTimeout(() => el.classList.remove("kzFindHit"), 4000);
    return () => { clearTimeout(t2); el.classList.remove("kzFindHit"); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, notesLoading, notes.length > 0]);

  const addLog = () => {
    if (!logText.trim()) return;
    onLog(stock.id, logText.trim());
    setLogText("");
    setFlash(true);
    setTimeout(() => setFlash(false), 1200);
  };

  const section = { background: "#141830", border: "1px solid #2a3050", borderRadius: 14, padding: 14, marginBottom: 12 };
  const h = { fontSize: 12, color: "#8b93b8", fontWeight: 700, marginBottom: 8 };
  const wrapFx = { borderRadius: 14, marginBottom: 12 }; // 部品(つぎの一手・決算日・売買の記録)を包む枠
  const sub = { fontFamily: "inherit", fontSize: 10.5, color: "#8088ad", letterSpacing: 0, marginLeft: 8 }; // 見出しの横の小さな説明

  return (
    <>
    {/* 🔮 えらんでいない転生先があれば、まずえらぶ(アプリを閉じて開き直しても出る)。
        ⚠ 詳細のOverlayの中に入れないこと: backdrop-filter のある要素の中では position:fixed が画面基準でなくなり、スクロールの上へ隠れる */}
    {replay && <EvoCeremony evo={replay} onDone={() => setReplay(null)} />}
    {onPatch && stock.rebornOffer && <RebornChoice stock={stock} onPatch={onPatch} />}
    {/* 閉じる・うら面のボタン(2026-11・オーナー指摘「上の方がボヤけて見づらい・押しづらい」「最初に開いたとき文字に被る」)。
        ⚠ Overlay の外に position:fixed で置く——Overlay の中の sticky は、iPhone(Safari)だと Overlay の余白(safe-area)のぶん
          さらに下で止まり、名前の行に被った。Overlay は backdrop-filter を持つので、中に fixed を置くと一緒にスクロールしてしまう。
        位置はカードの内側の右上(safe-area＋24px。カードの上端は safe-area＋14px)。カード側(ヘッダーの上の余白)はボタンの高さぶん空けてある */}
    <div style={{ position: "fixed", zIndex: 55, top: "calc(env(safe-area-inset-top, 0px) + 24px)", right: "max(22px, calc((100vw - 580px) / 2 + 12px))", display: "flex", gap: 8 }}>
      <button onClick={() => { setBack((v) => !v); sfx("flip"); }} title="カードを裏返す" className="kzTopBtn"
        style={{ height: 40, padding: "0 14px", borderRadius: 999, fontSize: 13, color: "#eef1ff", background: "rgba(14,17,34,.96)", border: "1px solid #3b4470", boxShadow: "0 4px 14px rgba(0,0,0,.5)", cursor: "pointer", whiteSpace: "nowrap" }}>
        🔄 {back ? "おもて" : "うら面"}
      </button>
      <button onClick={onClose} aria-label="閉じる" className="kzTopBtn"
        style={{ width: 40, height: 40, borderRadius: "50%", fontSize: 18, lineHeight: 1, color: "#eef1ff", background: "rgba(14,17,34,.96)", border: "1px solid #3b4470", boxShadow: "0 4px 14px rgba(0,0,0,.5)", cursor: "pointer" }}>
        ✕
      </button>
    </div>
    <Overlay onClose={onClose}>
      <div style={{
        background: "#0e1122", borderRadius: 18, overflow: "hidden",
        border: stage.no >= 4 ? "2px solid transparent" : `2px solid ${t.color}77`,
        backgroundImage: stage.no >= 4
          ? "linear-gradient(#0e1122,#0e1122), linear-gradient(120deg,#f0abfc,#ffd166,#4ade80,#60a5fa,#f0abfc)"
          : "none",
        backgroundOrigin: "border-box", backgroundClip: stage.no >= 4 ? "padding-box, border-box" : "border-box",
        boxShadow: rank >= 4 || stage.no >= 3 ? r.glow : "0 8px 40px rgba(0,0,0,.6)",
      }}>
        {/* ヘッダー */}
        <div style={{ background: `radial-gradient(90% 60% at 50% 26%, ${t.color}40 0%, transparent 70%), linear-gradient(180deg, ${t.dark}, #0e1122 92%)`, padding: `${back ? 64 : 18}px 16px 14px`, position: "relative" }}>
          {/* 🖼 タイプごとの風景(動かない絵)。キャラの足もとが地面に来る高さに合わせてある */}
          {!back && <div className="kzScene" style={{ position: "absolute", top: 0, left: 0, right: 0, height: small ? 96 : 278, opacity: small ? 0.4 : 1, pointerEvents: "none",
            backgroundImage: `linear-gradient(180deg, rgba(10,13,28,.5) 0%, rgba(10,13,28,.1) 26%, rgba(10,13,28,.55) 100%), url(${sceneUrl(stock.type)})`,
            WebkitMaskImage: "linear-gradient(#000 64%, transparent)", maskImage: "linear-gradient(#000 64%, transparent)",
            backgroundSize: "auto, cover", backgroundPosition: "center bottom" }} />}
          {/* デンセツはカードと同じ特別演出をヘッダーにも敷く(図鑑と詳細で見た目が揃うように) */}
          {rank >= 5 && (
            <div className={`kzUr kzUr-${urFxOf(stock)}`}
              style={{ position: "absolute", inset: 0, pointerEvents: "none", opacity: 0.5 }} />
          )}
          {back && <CardBack stock={stock} notes={notes} t={t} stage={stage} lv={lv} fresh={fresh} onReplay={setReplay} />}
          <div key={back ? "b" : "f"} className="kzFlipIn" style={{ display: back ? "none" : "block", position: "relative", zIndex: 1 }}>
            {small ? (
              <div data-hero="small" style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 52, paddingRight: 144 }}>
                <div style={{ flex: "0 0 48px" }}><Creature stock={stock} size={48} shadow={false} /></div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 15, fontWeight: 800, color: "#f2f4ff", lineHeight: 1.3, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{stock.name}</div>
                  <div style={{ fontSize: 12, color: "#aab2d5" }}>{stock.code}・Lv.{lv}</div>
                </div>
              </div>
            ) : (<>
            {/* 主役のキャラを大きく(2026-12)。数字はその下にまとめる */}
            <div style={{ position: "absolute", top: -4, left: -4, fontFamily: "'DotGothic16', monospace", lineHeight: 1.45, background: "rgba(10,13,28,.68)", borderRadius: 10, padding: "4px 10px 5px" }}>
              <div style={{ fontSize: 12, color: "#aab2d5" }}>No.{String(stock.no).padStart(3, "0")}</div>
              <RarityBadge rarity={rank} size={22} />
              <div style={{ fontSize: 10.5, color: "#c7cdec" }}>{r.name}</div>
            </div>
            <div style={{ display: "flex", justifyContent: "center", alignItems: "flex-end", height: 196, paddingTop: 40, boxSizing: "border-box", position: "relative" }}>
              <div style={{ position: "absolute", left: "50%", bottom: -8, width: 230, height: 46, transform: "translateX(-50%)", borderRadius: "50%", background: `radial-gradient(ellipse, ${t.color}55 0%, ${t.color}18 45%, transparent 70%)` }} />
              <div style={{
                filter: `drop-shadow(0 0 ${8 + stage.no * 4}px ${t.color}99)`, position: "relative",
                animation: flash ? "kzBounce .6s ease" : stage.no >= 4 ? "kzAura 2.4s ease-in-out infinite" : "none",
              }}>
                <Creature live={stock.status !== "sold"} stock={stock} size={118 + stage.no * 4} sleeping={!!(fresh && fresh.days !== null && fresh.days > 90)} />
              </div>
            </div>
            <div style={{ textAlign: "center", marginTop: 14 }}>
              <div style={{ fontSize: 22, fontWeight: 800, color: "#f2f4ff", lineHeight: 1.3, overflowWrap: "anywhere" }}>{stock.name}</div>
              <div style={{ fontSize: 12, color: "#aab2d5" }}>{stock.code}・{stock.market || "市場未設定"}</div>
              <div style={{ marginTop: 7, display: "flex", gap: 8, alignItems: "center", justifyContent: "center", flexWrap: "wrap" }}>
                <TypeChip typeKey={stock.type} small />
                <StatusBadge status={stock.status} />
                <span style={{ fontFamily: "'DotGothic16', monospace", fontSize: 12, color: stage.no >= 4 ? "#ffd166" : t.color }}>
                  {stage.no >= 4 ? "👑 " : ""}Lv.{lv} ST{stage.no}「{stage.name}」{starsOf(stock) > 0 && `★${starsOf(stock)}`}
                </span>
              </div>
            </div>
            </>)}
            <QuoteRow stock={stock} compact={small} />
          </div>
          {flash && (
            <div style={{ position: "absolute", top: 8, left: "50%", transform: "translateX(-50%)", fontFamily: "'DotGothic16', monospace", color: "#ffd166", fontSize: 15, textShadow: "0 0 10px rgba(255,209,102,.8)", animation: "kzRise 1.2s ease forwards" }}>
              ★ レベルアップ！ Lv.{lv} ★
            </div>
          )}
        </div>

        <div ref={bodyRef} style={{ padding: 16 }}>
          {/* タブ: 研究(記録・仮説) と 分析(指標・チャート) */}
          <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
            {[["research", "🔬 研究"], ["analysis", "📊 分析"]].map(([k, label]) => (
              <button key={k} onClick={() => chooseTab(k)} style={{
                all: "unset", cursor: "pointer", padding: "7px 16px", borderRadius: 10,
                fontFamily: "'DotGothic16', monospace", fontSize: 13, letterSpacing: 1,
                border: `1.5px solid ${tab === k ? t.color : "#252b48"}`,
                background: tab === k ? `${t.color}1a` : "transparent",
                color: tab === k ? t.color : "#8088ad",
              }}>{label}</button>
            ))}
          </div>

          {tab === "analysis" && (
            <AnalysisPanel stock={stock} onSaveFundamentals={onSaveFundamentals} rank={rank} />
          )}

          {tab === "research" && (<>
          {/* 並びはオーナー指定(2026-10): ①確認事項 ②記録 ③投資の根拠 ④その他 */}
          <GroupHead color={GROUP_COL.check}>① 確認事項</GroupHead>
          {/* 🧭 つぎの一手(チャットの株スキルで決めた計画の控え)。売却済みには出さない */}
          {/* 部品ごとの枠もほかの節と同じく、スクロールで枠の光が走るように SectionFx で包む(kzSecWrap=中の枠の下余白を外に出す) */}
          {stock.status !== "sold" && (
            <SectionFx rank={rank} color={GROUP_COL.check} style={wrapFx}>
              <PlanSection stock={stock} onSave={(plan) => onUpdate(plan ? { ...stock, plan } : (({ plan: _p, ...rest }) => rest)(stock))} />
            </SectionFx>
          )}
          {onPatch && (
            <SectionFx rank={rank} color={GROUP_COL.check} style={wrapFx}>
              <EarningsLog stock={stock} onSave={(earnings) => onPatch(stock.id, { earnings })} />
            </SectionFx>
          )}
          <GroupHead color={GROUP_COL.record}>② 記録</GroupHead>
          {/* 生態調査記録 */}
          <SectionFx rank={rank} color={GROUP_COL.record} style={{ ...section, border: "1px solid #2d5a3d" }}>
            <div style={{ ...h, color: "#4ade80" }}>🔬 生態調査記録<span style={sub}>投資メモの保管庫</span></div>
            <div style={{ display: "flex", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
              <button onClick={onOpenNoteEditor} style={{ ...btnStyle("#4ade80"), padding: "7px 12px", fontSize: 12 }}>＋ 記録を追加（＋3Lv）</button>
              <button onClick={onOpenAi} style={{ ...btnStyle("#c084fc"), padding: "7px 12px", fontSize: 12 }}>🤖 AIに下書きを頼む</button>
            </div>
            {notesLoading
              ? <div style={{ fontSize: 12, color: "#8088ad" }}>記録を読み込み中…</div>
              : notes.length === 0
                ? <div style={{ fontSize: 12, color: "#8088ad", lineHeight: 1.7 }}>まだ調査記録がありません。チャットで作った投資メモを貼り付けて、この銘柄の「生態」を記録しよう。</div>
                : [...notes].reverse().map((n, i) => (
                  <NoteItem key={n.id} note={n} index={i} total={notes.length} onDelete={onDeleteNote} defaultOpen={!!focus && focus.kind === "note" && focus.noteId === n.id} />
                ))}
          </SectionFx>

          {/* リリース済みなら卒業の売買の記録(事実)も記録に並べる */}
          {stock.status === "sold" && (
            <div data-find="lesson" style={{ marginBottom: 12 }}>
              <TradeSummary stock={stock} />
              <div style={{ fontSize: 10.5, color: "#8088ad", marginTop: 4 }}>編集は「✏️ カードを編集」か🎓アルバムから</div>
            </div>
          )}
          {/* 前回までの卒業(もう一度ウォッチ・保有している銘柄)。記録は🎓アルバムにも残る(lib/graduation.js) */}
          {(stock.graduations || []).length > 0 && (
            <div data-find="lesson" style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 12, color: GROUP_COL.record, margin: "0 0 6px 2px" }}>🎓 前回までの卒業（{stock.graduations.length}回）</div>
              {graduatesOf([stock]).filter((g) => g.gradOf).map((g) => (
                <div key={g.id} style={{ marginBottom: 8 }}><TradeSummary stock={g} /></div>
              ))}
              <div style={{ fontSize: 10.5, color: "#8088ad", marginTop: 4 }}>学びの編集は🎓アルバムから。調査記録・メモ・研究Lvはこの子にそのまま引き継いでいます</div>
            </div>
          )}
          {/* 売買の記録(買い増し・一部売却)。保有中は入力、卒業生は記録があれば表示だけ */}
          {onSaveTrades && (
            <SectionFx rank={rank} color={GROUP_COL.record} style={wrapFx}>
              <TradeLog stock={stock} onSave={(trades) => onSaveTrades(stock.id, trades)} />
            </SectionFx>
          )}
          {/* ⚖️ 信用の建玉。使っていない銘柄では1行だけ */}
          {onPatch && (stock.status === "hold" || (stock.margin || []).length > 0) && (
            <SectionFx rank={rank} color={GROUP_COL.record} style={wrapFx}>
              <MarginLog stock={stock} onSave={(margin) => onPatch(stock.id, { margin })} onConvert={() => onUpdate(toMargin(stock))} />
            </SectionFx>
          )}
          {/* 受け取った配当(💰始めてからの損益に足す)。売ったあとに届く配当もあるので、卒業生でも記録できる */}
          {onPatch && (
            <SectionFx rank={rank} color={GROUP_COL.record} style={wrapFx}>
              <DividendLog stock={stock} onSave={(dividends) => onPatch(stock.id, { dividends })} />
            </SectionFx>
          )}
          <GroupHead color={GROUP_COL.thesis}>③ 投資の根拠</GroupHead>
          <div data-find="base">
          {/* マクロ仮説 */}
          <SectionFx rank={rank} color={GROUP_COL.thesis} style={section}>
            <div style={h}>マクロ仮説<span style={sub}>とくせい</span></div>
            <div style={{ fontSize: 13, color: "#dfe4ff", lineHeight: 1.7 }}>
              {stock.hypothesis || <span style={{ color: "#8088ad" }}>未設定（編集から追加できます）</span>}
            </div>
          </SectionFx>

          {/* わざ・じゃくてん */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 12, marginBottom: 12 }}>
            <SectionFx rank={rank} color={GROUP_COL.thesis} style={{ ...section, marginBottom: 0 }}>
              <div style={h}>わざ<span style={sub}>強気材料</span></div>
              {stock.bullets.length === 0
                ? <div style={{ fontSize: 12, color: "#8088ad" }}>まだ覚えていない。リサーチで習得しよう</div>
                : stock.bullets.map((b, i) => (
                  <div key={i} style={{ fontSize: 13, color: "#fca5a5", padding: "4px 0", borderBottom: i < stock.bullets.length - 1 ? "1px dashed #262d4d" : "none" }}>🔥 {b}</div>
                ))}
            </SectionFx>
            <SectionFx rank={rank} color={GROUP_COL.thesis} style={{ ...section, marginBottom: 0 }}>
              <div style={h}>じゃくてん<span style={sub}>リスク</span></div>
              {stock.risks.length === 0
                ? <div style={{ fontSize: 12, color: "#8088ad" }}>未把握。弱点を知らないのは危険…</div>
                : stock.risks.map((b, i) => (
                  <div key={i} style={{ fontSize: 13, color: "#93c5fd", padding: "4px 0", borderBottom: i < stock.risks.length - 1 ? "1px dashed #262d4d" : "none" }}>⚠️ {b}</div>
                ))}
            </SectionFx>
          </div>

          {/* 見直しトリガー */}
          <SectionFx rank={rank} color={GROUP_COL.thesis} style={section}>
            <div style={h}>にげるタイミング<span style={sub}>前提が崩れる条件</span></div>
            {(!stock.triggers || stock.triggers.length === 0)
              ? <div style={{ fontSize: 12, color: "#8088ad" }}>未設定。「何が起きたら見直すか」を決めておくと安心</div>
              : stock.triggers.map((b, i) => (
                <div key={i} style={{ fontSize: 13, color: "#fcd34d", padding: "4px 0" }}>🚪 {b}</div>
              ))}
          </SectionFx>

          </div>

          <GroupHead color={GROUP_COL.other}>④ その他</GroupHead>
          {/* ステータス */}
          <SectionFx rank={rank} color={GROUP_COL.other} style={section}>
            <div style={h}>ステータス<span style={sub}>{stage.desc}</span></div>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
              <span style={{ fontFamily: "'DotGothic16', monospace", color: "#ffd166", fontSize: 16 }}>Lv.{lv}</span>
              <span style={{ fontFamily: "'DotGothic16', monospace", color: t.color, fontSize: 16 }}>CP {cp}</span>
            </div>
            <div style={{ display: "grid", gap: 8 }}>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "#aab2d5", marginBottom: 3 }}>
                  <span>研究度（調査{stock.noteCount || 0}・メモ{stock.logs.length}）</span>
                  <span>{stage.no < STAGES.length ? `次のステージまで あと${STAGES[stage.no].min - lv}Lv` : `つぎの★${starsOf(stock) + 1}まで あと${nextStarIn(lv)}Lv`}</span>
                </div>
                <Gauge value={stage.no < STAGES.length ? lv : STAR_STEP - nextStarIn(lv)} max={stage.no < STAGES.length ? STAGES[stage.no].min : STAR_STEP} color="#ffd166" />
              </div>
              {fresh && (
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "#aab2d5", marginBottom: 3 }}>
                    <span>{fresh.icon} 記録の鮮度: {fresh.label}</span>
                    <span>{fresh.days === null ? "調査記録なし" : `最終調査から${fresh.days}日`}</span>
                  </div>
                  <Gauge value={fresh.pct} max={100} color={fresh.color} />
                </div>
              )}
              <div>
                <div style={{ fontSize: 12, color: "#aab2d5", marginBottom: 3 }}>こうげき（強気材料 {stock.bullets.length}）</div>
                <Gauge value={stock.bullets.length} max={6} color="#f87171" />
              </div>
              <div>
                <div style={{ fontSize: 12, color: "#aab2d5", marginBottom: 3 }}>けいかい（リスク把握 {stock.risks.length}）</div>
                <Gauge value={stock.risks.length} max={6} color="#60a5fa" />
              </div>
            </div>
            <div style={{ fontSize: 10.5, color: "#8088ad", marginTop: 8 }}>
              ※ 調査記録は1件3Lv・メモは1件1Lv。Lv・CP・鮮度は研究の蓄積量と経過日数を表す指標です。投資判断の根拠にはなりません。
            </div>
          </SectionFx>

          {/* 🔮 転生(調査でためたポイントで姿を引き直す) */}
          {onPatch && stock.status !== "sold" && (
            <SectionFx rank={rank} color={GROUP_COL.other} style={wrapFx}>
              <RebornSection stock={stock} onPatch={(id, next) => onPatch(id, next, true)} />
            </SectionFx>
          )}
          {/* クイックメモ */}
          <SectionFx data-find="log" rank={rank} color={GROUP_COL.other} style={section}>
            <div style={h}>クイックメモ<span style={sub}>ひとこと記録・＋1Lv</span></div>
            <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
              <input
                value={logText}
                onChange={(e) => setLogText(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") addLog(); }}
                placeholder="例: 決算発表は8/8。進捗率をチェック予定"
                style={{ flex: 1, background: "#0b0e1d", border: "1px solid #2a3050", borderRadius: 8, color: "#eef1ff", padding: "8px 10px", fontSize: 13, outline: "none" }}
              />
              <button onClick={addLog} style={{ all: "unset", cursor: "pointer", background: "#ffd166", color: "#221a00", fontWeight: 800, fontSize: 12, borderRadius: 8, padding: "8px 12px", whiteSpace: "nowrap" }}>＋記録</button>
            </div>
            {stock.logs.length === 0
              ? <div style={{ fontSize: 12, color: "#8088ad" }}>記録なし</div>
              : stock.logs.map((l, i) => [l, i]).reverse().map(([l, i]) => (
                logEdit && logEdit.i === i ? (
                  <div key={i} style={{ padding: "6px 0", borderBottom: "1px dashed #262d4d" }}>
                    <div style={{ fontFamily: "'DotGothic16', monospace", fontSize: 12, color: "#8b93b8", marginBottom: 4 }}>{ymd(l.date) || "----"} のメモを直す</div>
                    <textarea value={logEdit.text} onChange={(e) => setLogEdit({ ...logEdit, text: e.target.value })} rows={2} autoFocus
                      style={{ boxSizing: "border-box", width: "100%", background: "#0b0e1d", border: "1px solid #ffd166", borderRadius: 8, color: "#eef1ff", padding: "7px 9px", fontSize: 16, outline: "none", resize: "vertical", fontFamily: "inherit" }} />
                    <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
                      <button onClick={saveLogEdit} style={{ all: "unset", cursor: "pointer", background: "#ffd166", color: "#221a00", fontWeight: 800, fontSize: 12, borderRadius: 8, padding: "6px 12px" }}>直す</button>
                      <button onClick={() => setLogEdit(null)} style={{ ...btnStyle("#8b93b8"), padding: "5px 10px", fontSize: 12 }}>やめる</button>
                    </div>
                  </div>
                ) : (
                  <div key={i} style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 6, alignItems: "start", fontSize: 13, color: "#c7cdec", padding: "6px 0", borderBottom: "1px dashed #262d4d", lineHeight: 1.6 }}>
                    <div style={{ minWidth: 0, overflowWrap: "anywhere" }}>
                      <span style={{ color: "#8b93b8", fontVariantNumeric: "tabular-nums", marginRight: 8 }}>{ymd(l.date) || "----"}</span>
                      {l.text}
                    </div>
                    {onPatch && (
                      <span style={{ display: "flex", gap: 2 }}>
                        <button onClick={() => setLogEdit({ i, text: l.text })} title="このメモを直す" className="kzHit" style={{ all: "unset", cursor: "pointer", color: "#8b93b8", fontSize: 13, padding: "0 5px" }}>✏️</button>
                        <button onClick={() => removeLog(i)} title="このメモを消す" className="kzHit" style={{ all: "unset", cursor: "pointer", color: "#8088ad", fontSize: 15, padding: "0 5px" }}>✕</button>
                      </span>
                    )}
                  </div>
                )
              ))}
          </SectionFx>

          {/* 操作(研究タブだけ。2026-12末) */}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {stock.status === "watch" && <button onClick={() => onUpdate({ ...stock, status: "hold" })} style={btnStyle("#4ade80")}>⭐ 保有にする</button>}
            {stock.status === "hold" && <button onClick={() => onUpdate({ ...stock, status: "sold" })} style={btnStyle("#9ca3af")}>🕊️ リリース（売却済みへ）</button>}
            {stock.status === "sold" && <button onClick={() => onUpdate({ ...stock, status: "watch" })} style={btnStyle("#60a5fa")}>👀 再ウォッチする</button>}
            <button onClick={() => onUpdate(stock, true)} style={btnStyle("#c084fc")}>✏️ 編集</button>
            {!confirmDelete
              ? <button onClick={() => setConfirmDelete(true)} style={btnStyle("#f87171")}>🗑️ 図鑑から削除</button>
              : <button onClick={() => onDelete(stock.id)} style={{ ...btnStyle("#f87171"), background: "#f87171", color: "#2a0505" }}>本当に削除する？（調査記録も消えます）</button>}
          </div>
          </>)}
        </div>
      </div>
    </Overlay>
    </>
  );
}

export { DetailModal };
